const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");
const Engine = require("./calculator-engine.js");

test("basic arithmetic and operator precedence", () => {
  assert.equal(Engine.evaluateExpression("2+3×4"), 14);
  assert.equal(Engine.evaluateExpression("(2+3)×4"), 20);
  assert.equal(Engine.evaluateExpression("10÷4"), 2.5);
  assert.equal(Engine.evaluateExpression("0.1+0.2"), 0.3);
  assert.equal(Engine.evaluateExpression("-5+12"), 7);
});

test("scientific operations in DEG and RAD", () => {
  assert.equal(Engine.evaluateExpression("5^2"), 25);
  assert.equal(Engine.evaluateExpression("√(144)"), 12);
  assert.equal(Engine.evaluateExpression("2^3^2"), 512);
  assert.equal(Engine.evaluateExpression("sin(30)", { angleMode: "DEG" }), 0.5);
  assert.equal(Engine.evaluateExpression("cos(60)", { angleMode: "DEG" }), 0.5);
  assert.equal(Engine.evaluateExpression("tan(45)", { angleMode: "DEG" }), 1);
  assert.equal(Engine.evaluateExpression("log(1000)"), 3);
  assert.equal(Engine.evaluateExpression("sin(π÷2)", { angleMode: "RAD" }), 1);
  assert.equal(Engine.evaluateExpression("2sin(30)", { angleMode: "DEG" }), 1);
});

test("smart percentage and error handling", () => {
  assert.equal(Engine.evaluateExpression("200+10%"), 220);
  assert.equal(Engine.evaluateExpression("200-15%"), 170);
  assert.equal(Engine.evaluateExpression("50%"), 0.5);
  assert.throws(() => Engine.evaluateExpression("5÷0"), /divide by zero/i);
  assert.throws(() => Engine.evaluateExpression("√(-9)"), /negative/i);
  assert.throws(() => Engine.evaluateExpression("log(0)"), /domain/i);
});

test("smart delete removes whole tokens", () => {
  assert.equal(Engine.smartBackspace("2+sin("), "2+");
  assert.equal(Engine.smartBackspace("√("), "0");
  assert.equal(Engine.smartBackspace("12+Ans"), "12+");
  assert.equal(Engine.smartBackspace("123"), "12");
  assert.equal(Engine.smartBackspace("9"), "0");
});

test("voice spoken expression parser", () => {
  const p1 = Engine.parseSpokenExpression("twenty five times four plus ten equals");
  assert.equal(p1.expression, "25×4+10");
  assert.equal(p1.shouldEvaluate, true);
  assert.equal(Engine.evaluateExpression(p1.expression), 110);

  const p2 = Engine.parseSpokenExpression("square root of 144");
  assert.equal(p2.expression, "√(144)");
  assert.equal(Engine.evaluateExpression(p2.expression), 12);

  const p3 = Engine.parseSpokenExpression("20 percent of 500");
  assert.equal(p3.expression, "20%×500");
  assert.equal(Engine.evaluateExpression(p3.expression), 100);

  const p4 = Engine.parseSpokenExpression("sin 30 plus cos 60");
  assert.equal(p4.expression, "sin(30)+cos(60)");
  assert.equal(Engine.evaluateExpression(p4.expression, { angleMode: "DEG" }), 1);
});

test("percentage and discount helpers", () => {
  const disc = Engine.calculateDiscount(1000, 20, 18);
  assert.equal(disc.saved, 200);
  assert.equal(disc.afterDiscount, 800);
  assert.equal(disc.taxAmount, 144);
  assert.equal(disc.finalPrice, 944);

  const pctOf = Engine.calculatePercentageOf(15, 240);
  assert.equal(pctOf.result, 36);
  assert.equal(pctOf.ratioPercent, 6.25);

  const pctChg = Engine.calculatePercentageChange(200, 250);
  assert.equal(pctChg.diff, 50);
  assert.equal(pctChg.percentChange, 25);
});

test("calculation insights summary", () => {
  const now = new Date("2026-12-11T10:00:00Z").getTime();
  const yesterday = now - 30 * 60 * 60 * 1000;
  const insights = Engine.computeInsights(
    [
      { expression: "2+2", result: "4", category: "basic", timestamp: now - 1000 },
      { expression: "sin(30)", result: "0.5", category: "scientific", timestamp: now - 2000 },
      { expression: "20%×500", result: "100", category: "voice", timestamp: yesterday }
    ],
    now
  );

  assert.equal(insights.total, 3);
  assert.equal(insights.today, 2);
  assert.equal(insights.scientific, 1);
  assert.equal(insights.special, 1);
});

test("Hinglish voice math phrases parse accurately", () => {
  const h1 = Engine.parseSpokenExpression("500 ka 20 pratishat kitna");
  assert.equal(h1.expression, "20%×500");
  assert.equal(h1.shouldEvaluate, true);
  assert.equal(Engine.evaluateExpression(h1.expression), 100);

  const h2 = Engine.parseSpokenExpression("12 guna 5 jod 8");
  assert.equal(h2.expression, "12×5+8");
  assert.equal(Engine.evaluateExpression(h2.expression), 68);
});

test("every getElementById reference in app.js exists in index.html", () => {
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  const appJs = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  const matches = [...appJs.matchAll(/getElementById\("([^"]+)"\)/g)];
  assert.ok(matches.length > 20);
  for (const match of matches) {
    const id = match[1];
    assert.ok(html.includes(`id="${id}"`), `Missing id="${id}" in index.html`);
  }
});

