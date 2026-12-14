// 跨年倒蠟 (assets/wachs.js) checks: the date window by the issue on the front page, a year's shape always the same and
// twenty years in a row all different, no bad omen, Latin letters only on the 12-31 stamp, no <text> in any drawing.
// Run: bun scripts/check_wachs.mjs (or node). Exits 1 on the first failed group.
import { readFileSync } from "node:fs";

// The modules read localStorage only when called; a small one in memory stands in for the phone's.
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k),
  clear: () => mem.clear(), key: (i) => [...mem.keys()][i] ?? null, get length() { return mem.size; },
};
globalThis.matchMedia ??= () => ({ matches: false });

const { SHAPES, shapeFor, wachsYear, wachsHtml, wachsMark, pouredOf, wireWachs } = await import("../assets/wachs.js");
const { stampHtml } = await import("../assets/stamps.js");

let bad = 0;
const check = (name, ok, more = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${more ? `：${more}` : ""}`); if (!ok) bad++; };

// ——— 1. The date window ———
// The front page shows the newest issue already out (app.js isPublished: an earlier date, or today's from the publish
// time). Taiwan time throughout; publish at 07:30 (450).
const PUB = 450;
const at = (iso) => ({ date: iso.slice(0, 10), minutes: Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16)) });
const frontAt = (issues, now) => [...issues].sort().reverse().find((d) => d < now.date || (d === now.date && now.minutes >= PUB)) || null;
const ALL = ["2026-12-30", "2026-12-31", "2027-01-01"], LATE = ALL.slice(0, 2); // LATE: the 01-01 paper not out yet
const cases = [
  ["2026-12-30T23:59", ALL, 0],
  ["2026-12-31T07:29", ALL, 0],
  ["2026-12-31T07:30", ALL, 2026],
  ["2026-12-31T21:00", ALL, 2026],
  ["2027-01-01T00:30", ALL, 2026],
  ["2027-01-01T07:29", ALL, 2026],
  ["2027-01-01T07:30", ALL, 0],
  // the 01-01 paper running late keeps the card until it comes out: here at 09:00
  ["2027-01-01T07:30", LATE, 2026, "元旦那期還沒出"],
  ["2027-01-01T08:00", LATE, 2026, "元旦那期 09:00 才出"],
  ["2027-01-01T09:00", ALL, 0, "元旦那期 09:00 出了"],
];
for (const [t, issues, want, note] of cases) {
  const now = at(t), front = frontAt(issues, now), got = wachsYear(front);
  check(`日期窗 ${t.replace("T", " ")}${note ? `（${note}）` : ""}`, got === want, `首頁=${front} → ${got || "沒有"}`);
}
// The 01-01 issue holding only the serial (written ahead, it is in the index from the evening before): from 07:30 it is
// the front page all the same (app.js publishedIssues goes by the date alone), and the card goes with the 12-31 paper.
{
  const issues = [{ date: "2026-12-31", articles: [{ column: "news" }, { column: "serial" }] }, { date: "2027-01-01", articles: [{ column: "serial" }] }];
  const now = at("2027-01-01T08:00"), front = issues.find((i) => i.date === frontAt(issues.map((x) => x.date), now)), h = wachsHtml(front);
  check("日期窗 2027-01-01 08:00（元旦那期只有連載，空殼期）", front.date === "2027-01-01" && h === "", `首頁=${front.date} → ${h ? "有入口" : "沒有"}`);
}
// an archive or any other issue: never
check("日期窗 其他日子的期別都沒有", ["2026-12-30", "2027-01-01", "2026-06-30", "2026-12-24"].every((d) => wachsYear(d) === 0));
// The year is the 12-31 paper's, whatever the phone's clock says: after midnight the card still belongs to 2026.
{
  const RealDate = Date, fake = (iso) => { const off = RealDate.parse(`${iso}:00+08:00`) - RealDate.now(); globalThis.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + off); } static now() { return RealDate.now() + off; } }; };
  fake("2027-01-01T00:30");
  const h = wachsHtml({ date: "2026-12-31" });
  globalThis.Date = RealDate;
  check("過了午夜，入口的年份仍是 12-31 那期的", /data-wx="2026"/.test(h));
}

// ——— 2. A year's shape ———
check("約 20 組形狀，鍵不重複", SHAPES.length === 20 && new Set(SHAPES.map((s) => s.k)).size === 20, `${SHAPES.length} 組`);
let same = true;
for (let y = 1990; y <= 2200; y++) if (shapeFor(y) !== shapeFor(y) || shapeFor(y) !== shapeFor(String(y)) || !shapeFor(y)) same = false;
check("同一年份永遠是同一個形狀", same);
let distinct = true, where = "";
for (let y = 2000; y <= 2200; y++) {
  const run = new Set(Array.from({ length: 20 }, (_, i) => shapeFor(y + i).k));
  if (run.size !== 20) { distinct = false; where = `${y}–${y + 19}`; break; }
}
check("任何連續 20 年都不重複", distinct, where);
check("2026 起的 20 年", true, Array.from({ length: 20 }, (_, i) => `${2026 + i} ${shapeFor(2026 + i).de}`).join("、"));

// ——— 3. No bad omen ———
const BAD = /schlange|besen|kreuz|apfel|drache|pfeife|pilz|glocke|schmetterling|sarg|totenkopf|pistole|messer|schwert|spinne|katze|ratte|wolke|teufel|hexe|eule|ruine/i;
const GRIM = /neid|missgunst|streit|zank|krank|leid|unglück|verlust|tod|trenn|gerücht|vorsicht|krise|betrug|verrat|sorge|ärger|kummer|gefahr|pech/i;
check("沒有壞兆頭的形狀", SHAPES.every((s) => !BAD.test(`${s.k} ${s.de}`)), SHAPES.filter((s) => BAD.test(`${s.k} ${s.de}`)).map((s) => s.de).join("、"));
check("德文解法沒有凶字", SHAPES.every((s) => !GRIM.test(s.read)), SHAPES.filter((s) => GRIM.test(s.read)).map((s) => s.read).join(" / "));
check("中文祝福不說「明年」（過了午夜會指錯年）", SHAPES.every((s) => !s.bless.includes("明年")));
check("每組都有德文名、解法、中文名、祝福和線刻", SHAPES.every((s) => /^Eine? [A-ZÄÖÜ][a-zäöüß]+$/.test(s.de) && s.read && s.zh && s.bless && s.o?.length));

// ——— 4. The 12-31 stamp: Latin letters only ———
const issue = { date: "2026-12-31", no: 82, articles: [] };
const visible = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, " ").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const LATIN = /^[\p{Script=Latin}\d\s.,·:;'’\-–()]*$/u;
let latin = true, shown = true, bad4 = "";
for (const s of SHAPES) {
  localStorage.setItem("rm.wachs", JSON.stringify({ 2026: s.k }));
  const html = stampHtml(issue, { earned: true }), text = visible(html);
  if (!LATIN.test(text)) { latin = false; bad4 = text; }
  if (!html.includes("wx-seal") || !text.includes(s.de) || !/class="stamp [^"]*\bwx\b/.test(html)) shown = false;
}
check("郵票上只有拉丁字母（20 組都試）", latin, bad4);
check("倒過以後，12-31 的郵票印上形狀和德文名", shown);
localStorage.setItem("rm.wachs", JSON.stringify({ 2026: "vogel" }));
check("其他日子的郵票不受影響", !stampHtml({ date: "2026-12-30", no: 81, articles: [] }, { earned: true }).includes("wx-seal") && !stampHtml({ date: "2027-12-31", no: 447, articles: [] }, { earned: true }).includes("wx-seal"));
localStorage.removeItem("rm.wachs");
check("沒倒過，12-31 是平常的郵票", !stampHtml(issue, { earned: true }).includes("wx-seal") && wachsMark("2026-12-31") === null && pouredOf(2026) === null);

// ——— 5. No <text> in any drawing ———
const src = readFileSync(new URL("../assets/wachs.js", import.meta.url), "utf8");
localStorage.setItem("rm.wachs", JSON.stringify({ 2026: "ring" }));
const drawn = [wachsHtml({ date: "2026-12-31" }), wachsMark("2026-12-31").seal, stampHtml(issue, { earned: true })].join("");
localStorage.removeItem("rm.wachs");
const fresh = wachsHtml({ date: "2026-12-31" });
check("SVG 裡沒有 <text>", !/<(text|tspan)\b/i.test(src) && !/<(text|tspan)\b/i.test(drawn + fresh));
check("入口倒前、倒後都畫得出來", /wx-vig/.test(fresh) && /wx-got/.test(drawn));

// ——— 6. The pour, through the page's own handlers ———
// A small stand-in for the page's elements (each selector its own element) and for the clock (timers run on demand).
let clock = 0, page = null;
const queue = [], realTimeout = globalThis.setTimeout, realClear = globalThis.clearTimeout;
globalThis.setTimeout = (f, ms = 0) => queue.push({ f, t: clock + ms });
globalThis.clearTimeout = (id) => { if (queue[id - 1]) queue[id - 1].f = null; };
const run = (ms) => {
  const end = clock + ms;
  for (let due; (due = queue.filter((x) => x.f && x.t <= end).sort((a, b) => a.t - b.t)[0]);) { const f = due.f; due.f = null; clock = due.t; f(); }
  clock = end;
};
const el = () => {
  const kids = new Map(), on = {}, cls = new Set(), attrs = {};
  const e = {
    dataset: {}, style: {}, textContent: "", open: false, innerHTML: "", children: [{ textContent: "" }, { textContent: "" }],
    classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c) },
    setAttribute: (k, v) => { attrs[k] = v; }, hasAttribute: (k) => k in attrs,
    querySelector: (sel) => { if (!kids.has(sel)) kids.set(sel, el()); return kids.get(sel); },
    addEventListener: (t, f) => (on[t] ||= []).push(f),
    fire: (t, ev = {}) => (on[t] || []).forEach((f) => f({ type: t, preventDefault() {}, ...ev })),
    setPointerCapture: (id) => { e.captured = id; },
    showModal: () => { e.open = true; }, close: () => { e.open = false; e.fire("close"); }, remove() {},
  };
  return e;
};
globalThis.document = { createElement: el, body: { append: (d) => { page = d; } }, querySelector: () => null };
const tapCard = (dry) => {
  const b = el();
  b.dataset.wx = wachsHtml({ date: "2026-12-31" }).match(/data-wx="(\d+)"/)[1];
  wireWachs({ querySelector: () => b }, dry);
  b.fire("click");
  return [page, page.querySelector(".wx-body"), page.querySelector(".wx-spoon")];
};
const kept = () => localStorage.getItem("rm.wachs");
{
  localStorage.removeItem("rm.wachs");
  const [d, body, spoon] = tapCard();
  const melt = d.dataset.st;
  body.fire("pointerdown", { pointerId: 1, clientY: 100 }); // pressed while the wax still melts
  const caught = body.captured === 1;
  body.fire("pointermove", { pointerId: 1, clientY: 120 }); // melting: the spoon stays
  const still = !spoon.style.transform;
  run(3600);
  const ready = d.dataset.st;
  body.fire("pointermove", { pointerId: 1, clientY: 130 }); // ready, but the spoon still on its way over the basin (1 s)
  const glide = !d.classList.contains("drag") && !spoon.style.transform;
  run(1000);
  body.fire("pointermove", { pointerId: 1, clientY: 150 }); // the first move with the spoon over the basin: the drag starts here
  body.fire("pointerdown", { pointerId: 2, clientY: 0 }); // a second finger: moves, lets go — nothing
  body.fire("pointermove", { pointerId: 2, clientY: 400 });
  body.fire("pointerup", { pointerId: 2, clientY: 400 });
  const second = d.dataset.st === "ready" && kept() === null && d.classList.contains("drag");
  body.fire("pointermove", { pointerId: 1, clientY: 220 }); // 70 down from 150: a little over half
  const tilt = spoon.style.transform || "";
  body.fire("pointermove", { pointerId: 1, clientY: 280 }); // 130 down: in it goes
  const poured = d.dataset.st, w = JSON.parse(kept() || "null");
  check("化蠟時按下，進 ready 後拖得動", melt === "melt" && caught && still && ready === "ready" && poured === "pour" && w?.["2026"] === "vogel",
    `${melt}→${ready}→${poured}，capture=${caught}，紀錄=${kept()}`);
  check("湯匙到位前不跟手（不會瞬移）", glide);
  check("拖曳從湯匙到位後第一次移動算起；第二根手指改不了起點、也放不掉", /rotate\(-22\.00deg\)/.test(tilt) && second, tilt);
  body.fire("pointerup", { pointerId: 1, clientY: 280 });
  d.close();
}
{
  // 「手指往下一拖」comes up only with the spoon over the basin: the moment it is there, a drag pours.
  localStorage.removeItem("rm.wachs");
  const [d, body] = tapCard(), caps = d.querySelector(".wx-caps").children[0], step = d.querySelector(".wx-top .n");
  run(3600);
  const atReady = caps.textContent;
  let waited = 0, early = "";
  while (!caps.textContent.startsWith("手指往下一拖") && waited < 3000) { if (!early && step.textContent !== "1 / 3") early = `${waited} ms 時步驟已是「${step.textContent}」`; run(10); waited += 10; }
  check("步驟數「2 / 3」和「手指往下一拖」同時換上", !early && step.textContent === "2 / 3", early || `換字時步驟「${step.textContent}」`);
  body.fire("pointerdown", { pointerId: 1, clientY: 100 });
  body.fire("pointermove", { pointerId: 1, clientY: 240 });
  check("「手指往下一拖」換上的那一刻就拖得動", atReady.startsWith("先在燭火上") && caps.textContent.startsWith("手指往下一拖") && d.dataset.st === "pour",
    `ready 時字幕「${atReady}」，再 ${waited} ms 換字，拖了以後 ${d.dataset.st}`);
  body.fire("pointerup", { pointerId: 1, clientY: 240 });
  d.close();
}
{
  localStorage.removeItem("rm.wachs");
  const [d, body] = tapCard(true); // ?preview
  run(3600 + 1000);
  body.fire("pointerdown", { pointerId: 1, clientY: 100 });
  body.fire("pointermove", { pointerId: 1, clientY: 240 });
  run(1600 + 2800 + 500);
  const done = d.dataset.st;
  d.close();
  const [d2] = tapCard(true), again = d2.dataset.st;
  d2.close();
  const mm = globalThis.matchMedia;
  globalThis.matchMedia = () => ({ matches: true }); // reduced motion: the tap pours
  const [d3] = tapCard(true), calmDone = d3.dataset.st;
  d3.close();
  globalThis.matchMedia = mm;
  check("?preview 照常能倒，但不寫 rm.wachs、不印郵票、可以重玩", done === "done" && calmDone === "done" && again === "melt" && kept() === null && wachsMark("2026-12-31") === null,
    `${done}／再開 ${again}／減少動態 ${calmDone}，紀錄=${kept()}`);
}
globalThis.setTimeout = realTimeout; globalThis.clearTimeout = realClear;

console.log(bad ? `\n${bad} 項沒過` : "\n全部通過");
process.exit(bad ? 1 : 0);
