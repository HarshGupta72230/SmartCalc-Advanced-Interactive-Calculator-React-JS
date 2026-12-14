(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.CalcEngine = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const FUNCTION_TOKENS = ["sin(", "cos(", "tan(", "log(", "ln(", "abs(", "√(", "sqrt("];
  const WORD_TOKENS = ["Ans", "pi"];

  function cleanNumber(num) {
    if (!Number.isFinite(num)) return num;
    if (Math.abs(num) < 1e-12) return 0;
    const rounded = Number(num.toPrecision(12));
    return Object.is(rounded, -0) ? 0 : rounded;
  }

  function formatNumber(num) {
    if (!Number.isFinite(num)) return "Error";
    const cleaned = cleanNumber(num);
    if (Math.abs(cleaned) >= 1e12 || (cleaned !== 0 && Math.abs(cleaned) < 1e-9)) {
      return cleaned.toExponential(6).replace(/\.?0+e/, "e");
    }
    return String(cleaned);
  }

  function smartBackspace(expr) {
    if (!expr || expr === "0") return "0";
    for (const token of FUNCTION_TOKENS) {
      if (expr.endsWith(token)) {
        const next = expr.slice(0, -token.length);
        return next.length ? next : "0";
      }
    }
    for (const token of WORD_TOKENS) {
      if (expr.endsWith(token)) {
        const next = expr.slice(0, -token.length);
        return next.length ? next : "0";
      }
    }
    const next = expr.slice(0, -1);
    return next.length ? next : "0";
  }

  function normalizeExpression(raw) {
    let expr = String(raw || "")
      .replace(/×/g, "*")
      .replace(/÷/g, "/")
      .replace(/−/g, "-")
      .replace(/√\(/g, "sqrt(")
      .replace(/√([0-9.]+)/g, "sqrt($1)")
      .replace(/π/g, "pi")
      .replace(/\s+/g, "");

    // Auto-close missing right parentheses
    let balance = 0;
    for (const ch of expr) {
      if (ch === "(") balance++;
      else if (ch === ")" && balance > 0) balance--;
    }
    if (balance > 0) expr += ")".repeat(balance);
    return expr;
  }

  function tokenize(expr) {
    const tokens = [];
    let i = 0;
    while (i < expr.length) {
      const ch = expr[i];
      if (/\d|\./.test(ch)) {
        let numStr = "";
        let dotCount = 0;
        while (i < expr.length && /[\d.]/.test(expr[i])) {
          if (expr[i] === ".") dotCount++;
          if (dotCount > 1) throw new Error("Invalid number format");
          numStr += expr[i++];
        }
        if (numStr === ".") throw new Error("Invalid decimal");
        tokens.push({ type: "number", value: parseFloat(numStr) });
        continue;
      }

      if (/[a-zA-Z]/.test(ch)) {
        let ident = "";
        while (i < expr.length && /[a-zA-Z]/.test(expr[i])) {
          ident += expr[i++];
        }
        const lower = ident.toLowerCase();
        if (["sin", "cos", "tan", "log", "ln", "sqrt", "abs"].includes(lower)) {
          tokens.push({ type: "func", value: lower });
        } else if (lower === "pi" || lower === "e" || lower === "ans") {
          tokens.push({ type: "const", value: lower });
        } else {
          throw new Error("Unknown symbol: " + ident);
        }
        continue;
      }

      if ("+-*/^()%".includes(ch)) {
        tokens.push({ type: "op", value: ch });
        i++;
        continue;
      }

      throw new Error("Unsupported character: " + ch);
    }

    // Insert implicit multiplication tokens where mathematically natural
    const withImplicit = [];
    for (let j = 0; j < tokens.length; j++) {
      const curr = tokens[j];
      const prev = withImplicit[withImplicit.length - 1];
      if (prev) {
        const prevEndsValue =
          prev.type === "number" ||
          prev.type === "const" ||
          (prev.type === "op" && (prev.value === ")" || prev.value === "%"));
        const currStartsValue =
          curr.type === "number" ||
          curr.type === "const" ||
          curr.type === "func" ||
          (curr.type === "op" && curr.value === "(");

        if (prevEndsValue && currStartsValue) {
          withImplicit.push({ type: "op", value: "*" });
        }
      }
      withImplicit.push(curr);
    }

    return withImplicit;
  }

  function evaluateExpression(rawExpr, options = {}) {
    const angleMode = options.angleMode === "RAD" ? "RAD" : "DEG";
    const ansValue = Number.isFinite(options.ans) ? options.ans : 0;

    const normalized = normalizeExpression(rawExpr);
    if (!normalized) {
      throw new Error("Empty expression");
    }

    const tokens = tokenize(normalized);
    let pos = 0;

    function peek() {
      return tokens[pos];
    }

    function consume() {
      return tokens[pos++];
    }

    function applyTrig(fn, val) {
      const radians = angleMode === "DEG" ? (val * Math.PI) / 180 : val;
      if (fn === "sin") return cleanNumber(Math.sin(radians));
      if (fn === "cos") return cleanNumber(Math.cos(radians));
      if (fn === "tan") {
        const cosVal = cleanNumber(Math.cos(radians));
        if (cosVal === 0) throw new Error("Tangent undefined");
        return cleanNumber(Math.tan(radians));
      }
      throw new Error("Unknown trig function");
    }

    // Grammar:
    // expr -> term ((+|-) term)*  [handles smart additive percentage like 200 + 10%]
    // term -> power ((*|/) power)*
    // power -> unary (^ power)?
    // unary -> (+|-) unary | postfix
    // postfix -> primary (%)*
    // primary -> number | const | func '(' expr ')' | '(' expr ')'

    function parseExpr() {
      let left = parseTerm();
      while (peek() && peek().type === "op" && (peek().value === "+" || peek().value === "-")) {
        const op = consume().value;
        const rightMeta = parseTermWithPercentFlag();
        if (rightMeta.isDirectPercent) {
          const pctAmount = (left * rightMeta.rawPercentValue) / 100;
          left = op === "+" ? left + pctAmount : left - pctAmount;
        } else {
          left = op === "+" ? left + rightMeta.value : left - rightMeta.value;
        }
      }
      return left;
    }

    function parseTermWithPercentFlag() {
      // Detect simple "<num>%" used directly after + or - (e.g. 200 + 10%)
      const startPos = pos;
      if (
        tokens[startPos] &&
        tokens[startPos].type === "number" &&
        tokens[startPos + 1] &&
        tokens[startPos + 1].type === "op" &&
        tokens[startPos + 1].value === "%" &&
        (!tokens[startPos + 2] ||
          (tokens[startPos + 2].type === "op" &&
            ["+", "-", ")"].includes(tokens[startPos + 2].value)))
      ) {
        const rawPct = tokens[startPos].value;
        pos += 2;
        return { value: rawPct / 100, isDirectPercent: true, rawPercentValue: rawPct };
      }
      return { value: parseTerm(), isDirectPercent: false, rawPercentValue: 0 };
    }

    function parseTerm() {
      let left = parsePower();
      while (peek() && peek().type === "op" && (peek().value === "*" || peek().value === "/")) {
        const op = consume().value;
        const right = parsePower();
        if (op === "*") {
          left *= right;
        } else {
          if (right === 0) throw new Error("Cannot divide by zero");
          left /= right;
        }
      }
      return left;
    }

    function parsePower() {
      const base = parseUnary();
      if (peek() && peek().type === "op" && peek().value === "^") {
        consume();
        const exponent = parsePower();
        const res = Math.pow(base, exponent);
        if (!Number.isFinite(res)) throw new Error("Result out of range");
        return res;
      }
      return base;
    }

    function parseUnary() {
      if (peek() && peek().type === "op" && (peek().value === "+" || peek().value === "-")) {
        const op = consume().value;
        const val = parseUnary();
        return op === "-" ? -val : val;
      }
      return parsePostfix();
    }

    function parsePostfix() {
      let val = parsePrimary();
      while (peek() && peek().type === "op" && peek().value === "%") {
        consume();
        val = val / 100;
      }
      return val;
    }

    function parsePrimary() {
      const tok = peek();
      if (!tok) throw new Error("Incomplete expression");

      if (tok.type === "number") {
        consume();
        return tok.value;
      }

      if (tok.type === "const") {
        consume();
        if (tok.value === "pi") return Math.PI;
        if (tok.value === "e") return Math.E;
        return ansValue;
      }

      if (tok.type === "func") {
        const fn = consume().value;
        if (!peek() || peek().type !== "op" || peek().value !== "(") {
          throw new Error("Expected '(' after " + fn);
        }
        consume();
        const arg = parseExpr();
        if (!peek() || peek().type !== "op" || peek().value !== ")") {
          throw new Error("Missing ')'");
        }
        consume();

        if (fn === "sin" || fn === "cos" || fn === "tan") return applyTrig(fn, arg);
        if (fn === "sqrt") {
          if (arg < 0) throw new Error("Cannot take √ of negative number");
          return Math.sqrt(arg);
        }
        if (fn === "log") {
          if (arg <= 0) throw new Error("log domain error");
          return Math.log10(arg);
        }
        if (fn === "ln") {
          if (arg <= 0) throw new Error("ln domain error");
          return Math.log(arg);
        }
        if (fn === "abs") return Math.abs(arg);
      }

      if (tok.type === "op" && tok.value === "(") {
        consume();
        const val = parseExpr();
        if (!peek() || peek().type !== "op" || peek().value !== ")") {
          throw new Error("Missing ')'");
        }
        consume();
        return val;
      }

      throw new Error("Unexpected token");
    }

    const result = parseExpr();
    if (pos < tokens.length) {
      throw new Error("Invalid syntax");
    }
    if (!Number.isFinite(result)) {
      throw new Error("Math error");
    }
    return cleanNumber(result);
  }

  // Spoken Math Parser (supports English + common Hinglish math speech)
  const NUMBER_WORDS = {
    zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
    ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
    seventeen: 17, eighteen: 18, nineteen: 19,
    twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90
  };

  function wordsToNumbers(phrase) {
    const words = phrase.split(/\s+/).filter(Boolean);
    const out = [];
    let current = 0;
    let total = 0;
    let building = false;

    function flush() {
      if (building) {
        out.push(String(total + current));
        current = 0;
        total = 0;
        building = false;
      }
    }

    for (const w of words) {
      if (Object.prototype.hasOwnProperty.call(NUMBER_WORDS, w)) {
        current += NUMBER_WORDS[w];
        building = true;
      } else if (w === "hundred") {
        current = (building ? current || 1 : 1) * 100;
        building = true;
      } else if (w === "thousand") {
        total += (building ? current || 1 : 1) * 1000;
        current = 0;
        building = true;
      } else if (w === "million") {
        total += (building ? current || 1 : 1) * 1000000;
        current = 0;
        building = true;
      } else {
        flush();
        out.push(w);
      }
    }
    flush();
    return out.join(" ");
  }

  function parseSpokenExpression(transcript) {
    if (!transcript || !transcript.trim()) {
      return { expression: "", shouldEvaluate: false };
    }

    let text = transcript.toLowerCase().trim();
    const shouldEvaluate = /\b(equals?|equal to|calculate|kitna|barabar|answer)\b/.test(text);

    text = text
      .replace(/^(what is|calculate|compute|solve|evaluate)\s+/g, "")
      .replace(/\b(equals?|equal to|calculate|kitna|barabar|answer)\b/g, "")
      .replace(/,/g, "");

    text = wordsToNumbers(text);

    // Handle percentage phrases like "20 percent of 500" or "500 ka 20 pratishat" -> "20%×500"
    text = text.replace(/(\d+(?:\.\d+)?)\s*(?:percent|pratishat|%)\s+of\s+/g, "$1%×");
    text = text.replace(/(\d+(?:\.\d+)?)\s+ka\s+(\d+(?:\.\d+)?)\s*(?:percent|pratishat|%)/g, "$2%×$1");

    const replacements = [
      [/\b(?:square root of|under root of|under root|sqrt of|vargmul)\s+([^\s]+)/g, "√($1)"],
      [/\b([0-9.]+)\s+(?:squared|square|varg)\b/g, "($1)^2"],
      [/\b([0-9.]+)\s+cubed\b/g, "($1)^3"],
      [/\b(?:to the power of|to the power|power of|power|raised to|ki ghat)\b/g, "^"],
      [/\b(?:multiplied by|multiply by|times|into|guna)\b/g, "×"],
      [/\b(?:divided by|divide by|over|bhag|bhaag)\b/g, "÷"],
      [/\b(?:plus|add|jod|jama)\b/g, "+"],
      [/\b(?:minus|subtract|ghata)\b/g, "-"],
      [/\b(?:sine|sin)\s+([^\s+\-×÷^()]+)/g, "sin($1)"],
      [/\b(?:cosine|cos)\s+([^\s+\-×÷^()]+)/g, "cos($1)"],
      [/\b(?:tangent|tan)\s+([^\s+\-×÷^()]+)/g, "tan($1)"],
      [/\b(?:logarithm|log)\s+([^\s+\-×÷^()]+)/g, "log($1)"],
      [/\b(?:natural log|ln)\s+([^\s+\-×÷^()]+)/g, "ln($1)"],
      [/\b(?:open bracket|open parenthesis|left bracket)\b/g, "("],
      [/\b(?:close bracket|close parenthesis|right bracket)\b/g, ")"],
      [/\b(?:point|dot|dashamlav)\b/g, "."],
      [/\b(?:percent(?:age)?|pratishat)\b/g, "%"],
      [/\bpi\b/g, "π"]
    ];

    for (const [pattern, target] of replacements) {
      text = text.replace(pattern, target);
    }

    // Also allow x between numbers like "12 x 5"
    text = text.replace(/(\d|\))\s*x\s*(\d|\()/g, "$1×$2");
    text = text.replace(/\s*\.\s*/g, ".");
    text = text.replace(/\s+/g, "");
    text = text.replace(/\*/g, "×").replace(/\//g, "÷");

    return {
      expression: text,
      shouldEvaluate
    };
  }

  function calculateDiscount(price, discountRate, taxRate = 0) {
    const p = Math.max(0, Number(price) || 0);
    const d = Math.max(0, Math.min(100, Number(discountRate) || 0));
    const t = Math.max(0, Number(taxRate) || 0);

    const saved = cleanNumber((p * d) / 100);
    const afterDiscount = cleanNumber(p - saved);
    const taxAmount = cleanNumber((afterDiscount * t) / 100);
    const finalPrice = cleanNumber(afterDiscount + taxAmount);

    return {
      saved,
      afterDiscount,
      taxAmount,
      finalPrice
    };
  }

  function calculatePercentageOf(percent, total) {
    const x = Number(percent) || 0;
    const y = Number(total) || 0;
    const result = cleanNumber((x / 100) * y);
    const ratioPercent = y === 0 ? 0 : cleanNumber((x / y) * 100);
    return { result, ratioPercent };
  }

  function calculatePercentageChange(fromVal, toVal) {
    const from = Number(fromVal) || 0;
    const to = Number(toVal) || 0;
    const diff = cleanNumber(to - from);
    const percentChange = from === 0 ? (to === 0 ? 0 : null) : cleanNumber((diff / Math.abs(from)) * 100);
    return { diff, percentChange };
  }

  function computeInsights(records, nowMs = Date.now()) {
    const list = Array.isArray(records) ? records : [];
    const startOfToday = new Date(nowMs);
    startOfToday.setHours(0, 0, 0, 0);
    const todayStartMs = startOfToday.getTime();

    const breakdown = {
      basic: 0,
      scientific: 0,
      voice: 0,
      percentage: 0
    };

    let todayCount = 0;
    for (const item of list) {
      if (item.timestamp >= todayStartMs) {
        todayCount++;
      }
      const cat = item.category || "basic";
      if (Object.prototype.hasOwnProperty.call(breakdown, cat)) {
        breakdown[cat]++;
      } else {
        breakdown.basic++;
      }
    }

    let topCategory = null;
    let topCount = 0;
    for (const [cat, count] of Object.entries(breakdown)) {
      if (count > topCount) {
        topCount = count;
        topCategory = cat;
      }
    }

    return {
      total: list.length,
      today: todayCount,
      scientific: breakdown.scientific,
      special: breakdown.voice + breakdown.percentage,
      breakdown,
      topCategory,
      recent: list.slice(0, 6)
    };
  }

  return {
    cleanNumber,
    formatNumber,
    smartBackspace,
    normalizeExpression,
    evaluateExpression,
    parseSpokenExpression,
    calculateDiscount,
    calculatePercentageOf,
    calculatePercentageChange,
    computeInsights
  };
});

