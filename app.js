(function () {
  "use strict";

  const Engine = window.CalcEngine;
  const STORAGE_KEYS = {
    theme: "calcpulse.theme",
    history: "calcpulse.history",
    insights: "calcpulse.insights",
    angle: "calcpulse.angle",
    mode: "calcpulse.mode"
  };

  const state = {
    expression: "0",
    lastResult: 0,
    justEvaluated: false,
    hasError: false,
    mode: loadStorage(STORAGE_KEYS.mode, "standard"),
    angleMode: loadStorage(STORAGE_KEYS.angle, "DEG"),
    theme: loadInitialTheme(),
    history: loadJsonStorage(STORAGE_KEYS.history, []),
    insights: loadJsonStorage(STORAGE_KEYS.insights, []),
    lastInputSource: "basic",
    isListening: false
  };

  const els = {
    html: document.documentElement,
    themeBtn: document.getElementById("btn-theme"),
    themeIcon: document.getElementById("theme-icon"),
    themeLabel: document.getElementById("theme-label"),
    shortcutsBtn: document.getElementById("btn-shortcuts"),
    shortcutsModal: document.getElementById("shortcuts-modal"),
    closeShortcutsBtn: document.getElementById("btn-close-shortcuts"),

    tabStandard: document.getElementById("tab-standard"),
    tabScientific: document.getElementById("tab-scientific"),
    scientificPad: document.getElementById("scientific-pad"),
    angleBtn: document.getElementById("btn-angle"),
    displayModeBadge: document.getElementById("display-mode-badge"),
    displayAnsBadge: document.getElementById("display-ans-badge"),

    voiceBtn: document.getElementById("btn-voice"),
    voicePanel: document.getElementById("voice-panel"),
    voiceWave: document.getElementById("voice-wave"),
    voiceStatusText: document.getElementById("voice-status-text"),
    voiceTranscript: document.getElementById("voice-transcript"),
    voiceCloseBtn: document.getElementById("btn-voice-close"),
    voiceManualInput: document.getElementById("voice-manual-input"),
    voiceParseBtn: document.getElementById("btn-voice-parse"),

    expressionDisplay: document.getElementById("expression-display"),
    livePreview: document.getElementById("live-preview"),
    copyResultBtn: document.getElementById("btn-copy-result"),
    copyLabel: document.getElementById("copy-label"),

    sideTabs: Array.from(document.querySelectorAll(".side-tab")),
    panels: {
      history: document.getElementById("panel-history"),
      percentage: document.getElementById("panel-percentage"),
      insights: document.getElementById("panel-insights")
    },
    historyBadge: document.getElementById("history-count-badge"),
    historySearch: document.getElementById("history-search"),
    clearHistoryBtn: document.getElementById("btn-clear-history"),
    historyList: document.getElementById("history-list"),

    subTabs: Array.from(document.querySelectorAll(".sub-tab")),
    pctViews: {
      discount: document.getElementById("pct-discount-view"),
      of: document.getElementById("pct-of-view"),
      change: document.getElementById("pct-change-view")
    },

    discPrice: document.getElementById("disc-price"),
    discRate: document.getElementById("disc-rate"),
    discTax: document.getElementById("disc-tax"),
    discFinal: document.getElementById("disc-final"),
    discSaved: document.getElementById("disc-saved"),
    discTaxAmt: document.getElementById("disc-tax-amt"),
    discCopyBtn: document.getElementById("btn-disc-copy"),
    discUseBtn: document.getElementById("btn-disc-use"),

    pctOfX: document.getElementById("pct-of-x"),
    pctOfY: document.getElementById("pct-of-y"),
    pctOfResult: document.getElementById("pct-of-result"),
    pctWhatPct: document.getElementById("pct-what-pct"),
    pctOfCopyBtn: document.getElementById("btn-pct-of-copy"),
    pctOfUseBtn: document.getElementById("btn-pct-of-use"),

    pctFrom: document.getElementById("pct-from"),
    pctTo: document.getElementById("pct-to"),
    pctChangeResult: document.getElementById("pct-change-result"),
    pctChangeDiff: document.getElementById("pct-change-diff"),
    pctChangeCopyBtn: document.getElementById("btn-pct-change-copy"),
    pctChangeUseBtn: document.getElementById("btn-pct-change-use"),

    statTotal: document.getElementById("stat-total"),
    statToday: document.getElementById("stat-today"),
    statSci: document.getElementById("stat-sci"),
    statSpecial: document.getElementById("stat-special"),
    statTopMode: document.getElementById("stat-top-mode"),
    insightsBars: document.getElementById("insights-bars"),
    resetInsightsBtn: document.getElementById("btn-reset-insights"),
    recentActivityList: document.getElementById("recent-activity-list"),

    toast: document.getElementById("toast")
  };

  let toastTimer = null;
  let recognition = null;

  function loadStorage(key, fallback) {
    try {
      return localStorage.getItem(key) || fallback;
    } catch {
      return fallback;
    }
  }

  function saveStorage(key, val) {
    try {
      localStorage.setItem(key, val);
    } catch {
      // Ignore storage quota errors
    }
  }

  function loadJsonStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function loadInitialTheme() {
    const saved = loadStorage(STORAGE_KEYS.theme, "");
    if (saved === "light" || saved === "dark") return saved;
    if (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) {
      return "light";
    }
    return "dark";
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.add("hidden");
    }, 2000);
  }

  async function copyText(text, triggerBtn) {
    const value = String(text);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        fallbackCopy(value);
      }
    } catch {
      fallbackCopy(value);
    }

    if (triggerBtn) {
      triggerBtn.classList.add("copied");
      const prevLabel = triggerBtn === els.copyResultBtn ? els.copyLabel.textContent : null;
      if (prevLabel !== null) els.copyLabel.textContent = "Copied!";
      setTimeout(() => {
        triggerBtn.classList.remove("copied");
        if (prevLabel !== null) els.copyLabel.textContent = "Copy";
      }, 1300);
    }
    showToast("Copied: " + value);
  }

  function fallbackCopy(text) {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    document.body.removeChild(area);
  }

  function applyTheme(theme) {
    state.theme = theme === "light" ? "light" : "dark";
    els.html.setAttribute("data-theme", state.theme);
    saveStorage(STORAGE_KEYS.theme, state.theme);
    if (state.theme === "dark") {
      els.themeIcon.textContent = "☀️";
      els.themeLabel.textContent = "Light";
    } else {
      els.themeIcon.textContent = "🌙";
      els.themeLabel.textContent = "Dark";
    }
  }

  function applyMode(mode) {
    state.mode = mode === "scientific" ? "scientific" : "standard";
    saveStorage(STORAGE_KEYS.mode, state.mode);
    const isSci = state.mode === "scientific";
    els.scientificPad.classList.toggle("hidden", !isSci);
    els.tabStandard.classList.toggle("active", !isSci);
    els.tabScientific.classList.toggle("active", isSci);
    els.tabStandard.setAttribute("aria-selected", String(!isSci));
    els.tabScientific.setAttribute("aria-selected", String(isSci));
  }

  function applyAngleMode(angleMode) {
    state.angleMode = angleMode === "RAD" ? "RAD" : "DEG";
    saveStorage(STORAGE_KEYS.angle, state.angleMode);
    els.angleBtn.textContent = state.angleMode;
    els.displayModeBadge.textContent = state.angleMode;
    renderDisplay();
  }

  function isOperatorChar(ch) {
    return ["+", "-", "×", "÷", "^"].includes(ch);
  }

  function detectCategory(expr, source) {
    if (source === "voice") return "voice";
    if (/(sin|cos|tan|log|ln|√|\^|π|abs|\be\b)/.test(expr)) return "scientific";
    if (expr.includes("%")) return "percentage";
    return "basic";
  }

  function appendToken(token) {
    if (state.hasError) {
      state.expression = "0";
      state.hasError = false;
    }

    const isOp = isOperatorChar(token);
    const isDigitOrDot = /^[\d.]$/.test(token);

    if (state.justEvaluated) {
      if (isOp) {
        state.justEvaluated = false;
      } else if (isDigitOrDot || token === "π" || token === "e" || token === "Ans" || token.endsWith("(")) {
        state.expression = "0";
        state.justEvaluated = false;
      } else {
        state.justEvaluated = false;
      }
    }

    if (state.expression === "0") {
      if (token === ".") {
        state.expression = "0.";
      } else if (isOp && token !== "-") {
        state.expression = "0" + token;
      } else if (token === ")") {
        return;
      } else {
        state.expression = token;
      }
      renderDisplay();
      return;
    }

    // Prevent consecutive binary operators (replace trailing operator instead)
    const lastChar = state.expression.slice(-1);
    if (isOp && isOperatorChar(lastChar)) {
      state.expression = state.expression.slice(0, -1) + token;
      renderDisplay();
      return;
    }

    // Prevent multiple decimals in the active number segment
    if (token === ".") {
      const parts = state.expression.split(/[+\-×÷^()%]/);
      if (parts[parts.length - 1].includes(".")) return;
      if (parts[parts.length - 1] === "") {
        state.expression += "0.";
        renderDisplay();
        return;
      }
    }

    state.expression += token;
    renderDisplay();
  }

  function clearAll() {
    state.expression = "0";
    state.justEvaluated = false;
    state.hasError = false;
    state.lastInputSource = "basic";
    renderDisplay();
  }

  function handleBackspace() {
    if (state.hasError) {
      clearAll();
      return;
    }
    state.justEvaluated = false;
    state.expression = Engine.smartBackspace(state.expression);
    renderDisplay();
  }

  function handleNegate() {
    if (state.hasError) return;
    if (state.expression === "0") return;
    if (state.expression.startsWith("-(") && state.expression.endsWith(")")) {
      state.expression = state.expression.slice(2, -1);
    } else if (state.expression.startsWith("-") && !/[+×÷^]/.test(state.expression.slice(1))) {
      state.expression = state.expression.slice(1);
    } else {
      state.expression = "-(" + state.expression + ")";
    }
    state.justEvaluated = false;
    renderDisplay();
  }

  function wrapCurrentExpression(prefix, suffix) {
    if (state.hasError) return;
    if (state.expression === "0" && prefix === "1/(") {
      return;
    }
    state.expression = prefix + state.expression + suffix;
    state.justEvaluated = false;
    renderDisplay();
  }

  function recordCalculation(expr, formattedResult, category) {
    const entry = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      expression: expr,
      result: formattedResult,
      angleMode: state.angleMode,
      category,
      timestamp: Date.now()
    };

    state.history.unshift(entry);
    if (state.history.length > 100) state.history.length = 100;
    saveStorage(STORAGE_KEYS.history, JSON.stringify(state.history));

    state.insights.unshift({
      expression: expr,
      result: formattedResult,
      category,
      timestamp: entry.timestamp
    });
    if (state.insights.length > 500) state.insights.length = 500;
    saveStorage(STORAGE_KEYS.insights, JSON.stringify(state.insights));

    renderHistory();
    renderInsights();
  }

  function evaluateCurrent() {
    if (state.hasError) return;
    const rawExpr = state.expression;
    try {
      const value = Engine.evaluateExpression(rawExpr, {
        angleMode: state.angleMode,
        ans: state.lastResult
      });
      const formatted = Engine.formatNumber(value);
      const category = detectCategory(rawExpr, state.lastInputSource);

      state.lastResult = value;
      state.expression = formatted;
      state.justEvaluated = true;
      state.hasError = false;
      state.lastInputSource = "basic";

      if (rawExpr !== formatted) {
        recordCalculation(rawExpr, formatted, category);
      }
      renderDisplay();
    } catch (err) {
      state.hasError = true;
      state.justEvaluated = false;
      els.expressionDisplay.textContent = err.message || "Error";
      els.expressionDisplay.classList.add("error-text");
      els.livePreview.textContent = rawExpr;
    }
  }

  function renderDisplay() {
    els.expressionDisplay.classList.remove("error-text");
    els.expressionDisplay.textContent = state.expression;
    els.displayAnsBadge.textContent = "Ans: " + Engine.formatNumber(state.lastResult);

    if (state.justEvaluated) {
      els.livePreview.textContent = "= " + state.expression;
      return;
    }

    try {
      const previewVal = Engine.evaluateExpression(state.expression, {
        angleMode: state.angleMode,
        ans: state.lastResult
      });
      const formatted = Engine.formatNumber(previewVal);
      els.livePreview.textContent = formatted !== state.expression ? "= " + formatted : "";
    } catch {
      els.livePreview.textContent = "";
    }
  }

  function getActiveCopyTarget() {
    if (state.hasError) return "";
    if (!state.justEvaluated && els.livePreview.textContent.startsWith("= ")) {
      return els.livePreview.textContent.slice(2);
    }
    return state.expression;
  }

  function formatRelativeTime(ts) {
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 60) return "Just now";
    if (diffSec < 3600) return Math.floor(diffSec / 60) + "m ago";
    if (diffSec < 86400) return Math.floor(diffSec / 3600) + "h ago";
    return Math.floor(diffSec / 86400) + "d ago";
  }

  function renderHistory() {
    const query = (els.historySearch.value || "").trim().toLowerCase();
    els.historyBadge.textContent = String(state.history.length);

    const filtered = state.history.filter(
      (item) =>
        !query ||
        item.expression.toLowerCase().includes(query) ||
        item.result.toLowerCase().includes(query)
    );

    els.historyList.innerHTML = "";
    if (!filtered.length) {
      const empty = document.createElement("li");
      empty.className = "history-empty";
      empty.textContent = query
        ? "No matching calculations found."
        : "No calculations saved yet. Solve an expression to build history!";
      els.historyList.appendChild(empty);
      return;
    }

    for (const item of filtered) {
      const li = document.createElement("li");
      li.className = "history-item";
      li.title = "Click to load expression into calculator";

      const main = document.createElement("div");
      main.className = "history-main";

      const exprDiv = document.createElement("div");
      exprDiv.className = "history-expr";
      exprDiv.textContent = item.expression;

      const resDiv = document.createElement("div");
      resDiv.className = "history-res";
      resDiv.textContent = "= " + item.result;

      main.appendChild(exprDiv);
      main.appendChild(resDiv);

      const meta = document.createElement("div");
      meta.className = "history-meta";

      const tag = document.createElement("span");
      tag.className = "history-tag";
      tag.textContent = item.category;

      const useResBtn = document.createElement("button");
      useResBtn.className = "mini-icon-btn";
      useResBtn.type = "button";
      useResBtn.title = "Insert result";
      useResBtn.textContent = "Use";
      useResBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        useValueInCalculator(item.result);
      });

      const copyBtn = document.createElement("button");
      copyBtn.className = "mini-icon-btn";
      copyBtn.type = "button";
      copyBtn.title = "Copy result";
      copyBtn.textContent = "⧉";
      copyBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        copyText(item.result, copyBtn);
      });

      const delBtn = document.createElement("button");
      delBtn.className = "mini-icon-btn";
      delBtn.type = "button";
      delBtn.title = "Remove from history";
      delBtn.textContent = "✕";
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        state.history = state.history.filter((entry) => entry.id !== item.id);
        saveStorage(STORAGE_KEYS.history, JSON.stringify(state.history));
        renderHistory();
      });

      meta.appendChild(tag);
      meta.appendChild(useResBtn);
      meta.appendChild(copyBtn);
      meta.appendChild(delBtn);

      li.appendChild(main);
      li.appendChild(meta);

      li.addEventListener("click", () => {
        state.expression = item.expression;
        state.justEvaluated = false;
        state.hasError = false;
        if (item.angleMode && item.angleMode !== state.angleMode) {
          applyAngleMode(item.angleMode);
        } else {
          renderDisplay();
        }
        showToast("Loaded from history");
      });

      els.historyList.appendChild(li);
    }
  }

  function useValueInCalculator(val) {
    const cleanVal = String(val).replace(/^\+/, "");
    if (state.expression === "0" || state.justEvaluated || state.hasError) {
      state.expression = cleanVal;
      state.justEvaluated = false;
      state.hasError = false;
    } else {
      state.expression += cleanVal;
    }
    renderDisplay();
    showToast("Inserted " + cleanVal);
  }

  function renderInsights() {
    const summary = Engine.computeInsights(state.insights);
    els.statTotal.textContent = String(summary.total);
    els.statToday.textContent = String(summary.today);
    els.statSci.textContent = String(summary.scientific);
    els.statSpecial.textContent = String(summary.special);

    if (summary.topCategory) {
      const label = summary.topCategory.charAt(0).toUpperCase() + summary.topCategory.slice(1);
      els.statTopMode.textContent = "Top: " + label;
    } else {
      els.statTopMode.textContent = "No activity yet";
    }

    els.insightsBars.innerHTML = "";
    const categories = [
      { key: "basic", label: "Basic" },
      { key: "scientific", label: "Scientific" },
      { key: "voice", label: "Voice" },
      { key: "percentage", label: "Percentage" }
    ];
    const maxCount = Math.max(1, ...Object.values(summary.breakdown));

    for (const cat of categories) {
      const count = summary.breakdown[cat.key] || 0;
      const pct = Math.round((count / maxCount) * 100);

      const row = document.createElement("div");
      row.className = "bar-row";

      const name = document.createElement("span");
      name.textContent = cat.label;

      const track = document.createElement("div");
      track.className = "bar-track";
      const fill = document.createElement("div");
      fill.className = "bar-fill";
      fill.style.width = pct + "%";
      track.appendChild(fill);

      const val = document.createElement("span");
      val.style.textAlign = "right";
      val.textContent = String(count);

      row.appendChild(name);
      row.appendChild(track);
      row.appendChild(val);
      els.insightsBars.appendChild(row);
    }

    els.recentActivityList.innerHTML = "";
    if (!summary.recent.length) {
      const li = document.createElement("li");
      li.className = "history-empty";
      li.textContent = "No recent calculation activity yet.";
      els.recentActivityList.appendChild(li);
      return;
    }

    for (const act of summary.recent) {
      const li = document.createElement("li");
      li.className = "activity-item";

      const expr = document.createElement("span");
      expr.className = "activity-expr";
      expr.textContent = act.expression + " = " + act.result;

      const time = document.createElement("span");
      time.className = "activity-time";
      time.textContent = formatRelativeTime(act.timestamp);

      li.appendChild(expr);
      li.appendChild(time);
      els.recentActivityList.appendChild(li);
    }
  }

  // Percentage & Discount Calculations
  function updateDiscountUI() {
    const res = Engine.calculateDiscount(
      els.discPrice.value,
      els.discRate.value,
      els.discTax.value
    );
    els.discFinal.textContent = Engine.formatNumber(res.finalPrice);
    els.discSaved.textContent = Engine.formatNumber(res.saved);
    els.discTaxAmt.textContent = Engine.formatNumber(res.taxAmount);
  }

  function updatePercentageOfUI() {
    const res = Engine.calculatePercentageOf(els.pctOfX.value, els.pctOfY.value);
    els.pctOfResult.textContent = Engine.formatNumber(res.result);
    els.pctWhatPct.textContent = Engine.formatNumber(res.ratioPercent) + "%";
  }

  function updatePercentageChangeUI() {
    const res = Engine.calculatePercentageChange(els.pctFrom.value, els.pctTo.value);
    const diffSign = res.diff > 0 ? "+" : "";
    els.pctChangeDiff.textContent = diffSign + Engine.formatNumber(res.diff);
    if (res.percentChange === null) {
      els.pctChangeResult.textContent = "N/A";
    } else {
      const pctSign = res.percentChange > 0 ? "+" : "";
      els.pctChangeResult.textContent = pctSign + Engine.formatNumber(res.percentChange) + "%";
    }
  }

  // Voice Input Logic
  function applySpokenText(transcript) {
    const parsed = Engine.parseSpokenExpression(transcript);
    if (!parsed.expression) {
      showToast("Could not detect math in speech");
      return;
    }

    // Switch to scientific mode automatically if expression uses scientific tokens
    if (/(sin|cos|tan|log|ln|√|\^|π)/.test(parsed.expression) && state.mode !== "scientific") {
      applyMode("scientific");
    }

    state.expression = parsed.expression;
    state.justEvaluated = false;
    state.hasError = false;
    state.lastInputSource = "voice";
    els.voiceTranscript.textContent = `"${transcript}" → ${parsed.expression}`;

    if (parsed.shouldEvaluate) {
      evaluateCurrent();
    } else {
      renderDisplay();
    }
  }

  function setListeningState(listening) {
    state.isListening = listening;
    els.voiceBtn.classList.toggle("listening", listening);
    els.voiceBtn.setAttribute("aria-pressed", String(listening));
    els.voiceWave.classList.toggle("active", listening);
    els.voiceBtn.querySelector(".voice-btn-text").textContent = listening ? "Listening" : "Voice";
  }

  function toggleVoiceInput() {
    els.voicePanel.classList.remove("hidden");
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRec) {
      setListeningState(false);
      els.voiceStatusText.textContent = "Speech mic unsupported in this browser — type spoken math below";
      els.voiceManualInput.focus();
      return;
    }

    if (state.isListening && recognition) {
      recognition.stop();
      setListeningState(false);
      els.voiceStatusText.textContent = "Voice paused";
      return;
    }

    try {
      recognition = new SpeechRec();
      recognition.lang = "en-US";
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setListeningState(true);
        els.voiceStatusText.textContent = "Listening… speak a math expression";
      };

      recognition.onresult = (event) => {
        let interim = "";
        let finalText = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const chunk = event.results[i][0].transcript;
          if (event.results[i].isFinal) finalText += chunk;
          else interim += chunk;
        }
        if (interim) {
          els.voiceTranscript.textContent = "Hearing: " + interim;
        }
        if (finalText.trim()) {
          applySpokenText(finalText.trim());
        }
      };

      recognition.onerror = (event) => {
        setListeningState(false);
        els.voiceStatusText.textContent =
          event.error === "not-allowed"
            ? "Microphone access denied — type spoken math below"
            : "Voice unavailable (" + event.error + ") — type spoken math below";
      };

      recognition.onend = () => {
        setListeningState(false);
        if (els.voiceStatusText.textContent.startsWith("Listening")) {
          els.voiceStatusText.textContent = "Done listening — click Voice to speak again";
        }
      };

      recognition.start();
    } catch {
      setListeningState(false);
      els.voiceStatusText.textContent = "Could not start mic — type spoken math below";
    }
  }

  function flashButtonForKey(selector) {
    const btn = document.querySelector(selector);
    if (!btn) return;
    btn.classList.add("key-pressed");
    setTimeout(() => btn.classList.remove("key-pressed"), 140);
  }

  function handleKeyboard(e) {
    const targetTag = (e.target && e.target.tagName) || "";
    const isTypingInField = targetTag === "INPUT" || targetTag === "TEXTAREA";

    if (e.key === "Escape") {
      if (!els.shortcutsModal.classList.contains("hidden")) {
        els.shortcutsModal.classList.add("hidden");
        return;
      }
      if (!isTypingInField) {
        clearAll();
        flashButtonForKey('[data-action="all-clear"]');
      }
      return;
    }

    if (isTypingInField) return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c") {
      const selected = window.getSelection ? window.getSelection().toString() : "";
      if (!selected) {
        e.preventDefault();
        copyText(getActiveCopyTarget(), els.copyResultBtn);
      }
      return;
    }

    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const key = e.key;
    if (/^[0-9.]$/.test(key)) {
      e.preventDefault();
      appendToken(key);
      flashButtonForKey(`[data-value="${key}"]`);
      return;
    }

    const opMap = {
      "+": "+",
      "-": "-",
      "*": "×",
      x: "×",
      X: "×",
      "/": "÷",
      "^": "^",
      "(": "(",
      ")": ")",
      "%": "%"
    };

    if (Object.prototype.hasOwnProperty.call(opMap, key)) {
      e.preventDefault();
      const mapped = opMap[key];
      appendToken(mapped);
      flashButtonForKey(`[data-value="${mapped}"]`);
      return;
    }

    if (key === "Enter" || key === "=") {
      e.preventDefault();
      evaluateCurrent();
      flashButtonForKey('[data-action="equals"]');
      return;
    }

    if (key === "Backspace") {
      e.preventDefault();
      handleBackspace();
      flashButtonForKey('[data-action="backspace"]');
      return;
    }

    if (key === "Delete") {
      e.preventDefault();
      clearAll();
      flashButtonForKey('[data-action="all-clear"]');
      return;
    }

    const lower = key.toLowerCase();
    const fnShortcuts = {
      s: "sin(",
      c: "cos(",
      t: "tan(",
      l: "log(",
      r: "√(",
      p: "π"
    };

    if (Object.prototype.hasOwnProperty.call(fnShortcuts, lower)) {
      e.preventDefault();
      if (state.mode !== "scientific") applyMode("scientific");
      const token = fnShortcuts[lower];
      appendToken(token);
      flashButtonForKey(`[data-value="${token}"]`);
      return;
    }

    if (lower === "v") {
      e.preventDefault();
      toggleVoiceInput();
    } else if (lower === "d") {
      e.preventDefault();
      applyTheme(state.theme === "dark" ? "light" : "dark");
    } else if (key === "?") {
      e.preventDefault();
      els.shortcutsModal.classList.toggle("hidden");
    }
  }

  function bindEvents() {
    els.themeBtn.addEventListener("click", () => {
      applyTheme(state.theme === "dark" ? "light" : "dark");
    });

    els.shortcutsBtn.addEventListener("click", () => {
      els.shortcutsModal.classList.remove("hidden");
    });

    els.closeShortcutsBtn.addEventListener("click", () => {
      els.shortcutsModal.classList.add("hidden");
    });

    els.shortcutsModal.addEventListener("click", (e) => {
      if (e.target === els.shortcutsModal) {
        els.shortcutsModal.classList.add("hidden");
      }
    });

    els.tabStandard.addEventListener("click", () => applyMode("standard"));
    els.tabScientific.addEventListener("click", () => applyMode("scientific"));

    els.angleBtn.addEventListener("click", () => {
      applyAngleMode(state.angleMode === "DEG" ? "RAD" : "DEG");
    });

    els.voiceBtn.addEventListener("click", toggleVoiceInput);
    els.voiceCloseBtn.addEventListener("click", () => {
      if (state.isListening && recognition) recognition.stop();
      setListeningState(false);
      els.voicePanel.classList.add("hidden");
    });

    els.voiceParseBtn.addEventListener("click", () => {
      applySpokenText(els.voiceManualInput.value);
    });

    els.voiceManualInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        applySpokenText(els.voiceManualInput.value);
      }
    });

    els.copyResultBtn.addEventListener("click", () => {
      const target = getActiveCopyTarget();
      if (target) copyText(target, els.copyResultBtn);
    });

    document.querySelectorAll(".calc-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const action = btn.dataset.action;
        const value = btn.dataset.value;
        if (action === "token" && value) appendToken(value);
        else if (action === "all-clear") clearAll();
        else if (action === "backspace") handleBackspace();
        else if (action === "negate") handleNegate();
        else if (action === "equals") evaluateCurrent();
        else if (action === "square") wrapCurrentExpression("(", ")^2");
        else if (action === "reciprocal") wrapCurrentExpression("1/(", ")");
        else if (action === "abs") wrapCurrentExpression("abs(", ")");
        else if (action === "ans") appendToken("Ans");
      });
    });

    // Side panel switching
    els.sideTabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        const target = tab.dataset.panel;
        els.sideTabs.forEach((t) => {
          const active = t === tab;
          t.classList.toggle("active", active);
          t.setAttribute("aria-selected", String(active));
        });
        Object.entries(els.panels).forEach(([key, panel]) => {
          panel.classList.toggle("hidden", key !== target);
        });
      });
    });

    els.historySearch.addEventListener("input", renderHistory);
    els.clearHistoryBtn.addEventListener("click", () => {
      state.history = [];
      saveStorage(STORAGE_KEYS.history, "[]");
      renderHistory();
      showToast("History cleared");
    });

    // Percentage sub-tabs
    els.subTabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        const mode = tab.dataset.pctMode;
        els.subTabs.forEach((t) => t.classList.toggle("active", t === tab));
        Object.entries(els.pctViews).forEach(([key, view]) => {
          view.classList.toggle("hidden", key !== mode);
        });
      });
    });

    document.querySelectorAll(".preset-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        els.discRate.value = chip.dataset.disc;
        updateDiscountUI();
      });
    });

    [els.discPrice, els.discRate, els.discTax].forEach((input) => {
      input.addEventListener("input", updateDiscountUI);
    });

    els.discCopyBtn.addEventListener("click", () => {
      copyText(els.discFinal.textContent, els.discCopyBtn);
    });

    els.discUseBtn.addEventListener("click", () => {
      const expr = `${els.discPrice.value}-${els.discRate.value}%`;
      recordCalculation(expr, els.discFinal.textContent, "percentage");
      useValueInCalculator(els.discFinal.textContent);
    });

    [els.pctOfX, els.pctOfY].forEach((input) => {
      input.addEventListener("input", updatePercentageOfUI);
    });

    els.pctOfCopyBtn.addEventListener("click", () => {
      copyText(els.pctOfResult.textContent, els.pctOfCopyBtn);
    });

    els.pctOfUseBtn.addEventListener("click", () => {
      const expr = `${els.pctOfX.value}%×${els.pctOfY.value}`;
      recordCalculation(expr, els.pctOfResult.textContent, "percentage");
      useValueInCalculator(els.pctOfResult.textContent);
    });

    [els.pctFrom, els.pctTo].forEach((input) => {
      input.addEventListener("input", updatePercentageChangeUI);
    });

    els.pctChangeCopyBtn.addEventListener("click", () => {
      copyText(els.pctChangeResult.textContent, els.pctChangeCopyBtn);
    });

    els.pctChangeUseBtn.addEventListener("click", () => {
      const expr = `${els.pctTo.value}-${els.pctFrom.value}`;
      recordCalculation(expr, els.pctChangeDiff.textContent, "percentage");
      useValueInCalculator(els.pctChangeDiff.textContent);
    });

    els.resetInsightsBtn.addEventListener("click", () => {
      state.insights = [];
      saveStorage(STORAGE_KEYS.insights, "[]");
      renderInsights();
      showToast("Insights reset");
    });

    document.addEventListener("keydown", handleKeyboard);
  }

  function init() {
    applyTheme(state.theme);
    applyMode(state.mode);
    applyAngleMode(state.angleMode);
    updateDiscountUI();
    updatePercentageOfUI();
    updatePercentageChangeUI();
    renderHistory();
    renderInsights();
    renderDisplay();
    bindEvents();
  }

  init();
})();

