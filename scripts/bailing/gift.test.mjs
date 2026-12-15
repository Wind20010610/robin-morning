// 傳說寶箱（rules.gift；社長 12-15 晚「1/6號跟6/10送大家必中傳說的寶箱」，點「丙 一打開就送到」「不含限定、開沒有的」）的測試。
// 跑法：bun scripts/bailing/gift.test.mjs（全過 exit 0）。照 引擎規格_寶箱.md 第 8 條（「推播先算等於打開」不測：寶箱不加推播）。
import { readFileSync } from "node:fs";

const here = decodeURIComponent(new URL(".", import.meta.url).pathname);
const SPECIES = readFileSync(here + "../../assets/bailing/species.json", "utf8");
const WX = JSON.parse(readFileSync(here + "fixtures/wx_2026-12-08.json", "utf8"));

class FakeLS {
  constructor() { this.m = new Map(); }
  get length() { return this.m.size; }
  key(i) { return [...this.m.keys()][i] ?? null; }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
}
globalThis.window = {};
globalThis.localStorage = new FakeLS();
globalThis.fetch = async (url) => {
  const u = String(url);
  if (u.endsWith("/species.json")) return { ok: true, status: 200, json: async () => JSON.parse(SPECIES) };
  if (/\/music\.json$/.test(u)) return { ok: false, status: 404, json: async () => ({}) };
  if (u.startsWith("https://api.open-meteo.com/")) return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(WX)) };
  throw new Error("沒想到的 fetch " + u);
};

const G = await import("../../assets/bailing/game.js");
const K = G.KEYS;
let fail = 0, pass = 0;
function ok(cond, msg) { if (cond) { pass++; console.log("  ✓ " + msg); } else { fail++; console.log("  ✗ " + msg); } }
const LS = () => globalThis.localStorage;
const raw = () => JSON.parse(LS().getItem(K.save));
const at = (date, minutes) => { window.__blNow = { date, minutes }; };
const addDays = (d, n) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10) + n)).toISOString().slice(0, 10);
async function device(id, ls = new FakeLS()) {
  for (const k of Object.keys(window)) delete window[k];
  globalThis.localStorage = ls;
  LS().setItem(K.device, id);
  G.reload();
  await G.ready();
}
const Wd = () => G.world();
const R = JSON.parse(SPECIES).rules.gift;
const LEG = JSON.parse(SPECIES).species.filter((o) => o.rarity === "legendary");
const POOL = LEG.filter((o) => !R.exclude.includes(o.window)).map((o) => o.id);
const indOf = (uid) => Object.values(raw().dex).flatMap((e) => [...(e.keep || []), ...(e.shiny || [])]).find((x) => x.uid === uid) || null;
const grant = (ids) => { window.__blGrant = { ids }; G.house(); };

console.log("0. 資料：rules.gift");
ok(JSON.stringify(R.days) === JSON.stringify(["01-06", "06-10"]), `送的日子 ${R.days.join("、")}`);
ok(R.exclude.length === 14 && R.exclude.every((w) => LEG.some((o) => o.window === w)) && POOL.length === 10, `限定 ${R.exclude.length} 個窗口都是傳說的窗口；能送的 ${POOL.length} 隻：${POOL.join("、")}`);

console.log("1. 一年剛好兩天會送（每天 12:00 進觀測鏡）");
{
  await device("gift-year");
  const got = [];
  for (let k = 0; k < 365; k++) { const d = addDays("2027-01-01", k); at(d, 720); const r = G.gift(); if (r) got.push(d); }
  ok(JSON.stringify(got) === JSON.stringify(["2027-01-06", "2027-06-10"]), `2027 年送了 ${got.length} 次：${got.join("、")}`);
  ok(JSON.stringify(raw().state.gifts) === JSON.stringify(["2027-01-06", "2027-06-10"]), "存檔 state.gifts 記下那兩天");
}

console.log("2. 看打開那一刻的日曆日：00:30 已算新的一天");
{
  await device("gift-0030");
  at("2027-01-06", 30);
  const r = G.gift();
  ok(r && r.date === "2027-01-06" && G.clock().date === "2027-01-05", `01-06 00:30（遊戲日期還是 ${G.clock().date} 的夜）：送到 ${r && r.id}`);
  await device("gift-0030b");
  at("2027-01-05", 1435);
  const a = G.gift();
  at("2027-01-07", 30);
  const b = G.gift();
  ok(a === null && b === null && (raw()?.state.gifts || []).length === 0, "01-05 23:55、01-07 00:30（遊戲日期還是 01-06 的夜）：都不送");
}

console.log("3. 只限當天：那天沒進觀測鏡就沒有；首頁小鏡看一眼不算");
{
  await device("gift-miss");
  at("2027-01-05", 1200); await G.look();
  at("2027-01-07", 480); await G.look();
  const r = G.gift();
  ok(r === null && raw().state.gifts.length === 0, "01-06 整天沒開，01-07 再進觀測鏡：不補送");
  await device("gift-lens");
  const n0 = LEG.reduce((s, o) => s + (raw()?.state.count[o.id] || 0), 0);
  at("2027-06-10", 450); await G.look(); // 首頁小鏡看一眼（只有 look）
  const n1 = LEG.reduce((s, o) => s + (raw().state.count[o.id] || 0), 0);
  ok(raw().state.gifts.length === 0 && n1 === n0, "06-10 07:30 首頁小鏡看一眼：還沒送（要進觀測鏡）");
  at("2027-06-10", 1300);
  const r2 = G.gift();
  ok(r2 && raw().state.gifts[0] === "2027-06-10", `同一天 21:40 進觀測鏡：送到 ${r2 && r2.id}`);
}

console.log("4. 一天只送一次、重開不重給；直接給、via gift、不算琥珀");
{
  await device("gift-once");
  at("2027-01-06", 600);
  const r = G.gift();
  const c1 = raw().state.count[r.id];
  const again = G.gift();
  G.reload(); await G.ready();
  at("2027-01-06", 1300);
  const again2 = G.gift();
  ok(r && again === null && again2 === null && raw().state.count[r.id] === c1 && raw().state.gifts.length === 1, `送到 ${r.id} 以後，同一天再叫、重開 app 再叫都不再送（count ${c1}，gifts ${raw().state.gifts.length}）`);
  const ind = indOf(r.uid);
  ok(ind && ind.via === "gift" && ind.date === "2027-01-06" && raw().state.got[r.id].via === "gift" && r.isNew && r.fx.some((e) => e.t === "gift" && e.id === r.id),
    `個體 ${r.uid} via "${ind && ind.via}"、got.via "${raw().state.got[r.id].via}"，fx 有 gift、new`);
  const am = G.amber();
  ok(!am.revived.some((x) => x.uid === r.uid) && !am.today.some((x) => x.uid === r.uid), "不算琥珀復原（amber().revived／today 沒有牠）");
  ok(Wd().byId[r.id].rarity === "legendary" && POOL.includes(r.id), `送的是傳說、在能送的 10 隻裡（${r.id}）`);
}

console.log("5. 池子：扣掉限定；只從還沒收過的抽；10 隻都收過了從這 10 隻抽、照重複處理");
{
  const seen = new Map();
  let notPool = 0;
  for (let i = 0; i < 300; i++) {
    await device("gift-pool-" + i);
    at("2027-01-06", 600);
    const r = G.gift();
    if (!POOL.includes(r.id)) notPool++;
    seen.set(r.id, (seen.get(r.id) || 0) + 1);
  }
  const lo = Math.min(...POOL.map((id) => seen.get(id) || 0)), hi = Math.max(...POOL.map((id) => seen.get(id) || 0));
  ok(notPool === 0 && seen.size === 10 && lo >= 12 && hi <= 50, `300 支手機：都在 10 隻裡（${notPool} 次不在），10 隻都送過（每隻 ${lo}～${hi} 次，均勻約 30）`);
  // 收過其中 7 隻：只送沒收過的 3 隻
  let wrong = 0;
  const have = POOL.slice(0, 7);
  for (let i = 0; i < 60; i++) {
    await device("gift-have-" + i);
    at("2027-01-05", 600); grant(have);
    at("2027-01-06", 600);
    const r = G.gift();
    if (!r || have.includes(r.id) || !r.isNew) wrong++;
  }
  ok(wrong === 0, `收過 7 隻的 60 支手機：送的都是沒收過的那 3 隻（${wrong} 次不是）`);
  // 10 隻都收過：從這 10 隻抽，照重複處理（count 加一、不算新的；個體照樣 via gift）
  let dupOk = 0;
  for (let i = 0; i < 20; i++) {
    await device("gift-all-" + i);
    at("2027-01-05", 600); grant(POOL);
    const c0 = { ...raw().state.count };
    at("2027-06-10", 600);
    const r = G.gift();
    if (r && POOL.includes(r.id) && !r.isNew && raw().state.count[r.id] === c0[r.id] + 1 && indOf(r.uid)?.via === "gift") dupOk++;
  }
  ok(dupOk === 20, `10 隻都收過的 20 支手機：照樣送一隻、算重複（${dupOk}／20）`);
  // 同一支手機、同一天：種子是 裝置＋gift|日期，換一份存檔再開還是同一隻
  await device("gift-seed"); at("2027-01-06", 600); const a = G.gift();
  await device("gift-seed"); at("2027-01-06", 1400); const b = G.gift();
  ok(a && b && a.id === b.id, `同一支手機、同一天、不同時刻（全新存檔）：都是 ${a && a.id}`);
}

console.log("6. 舊存檔（沒有 gifts 欄）：讀得進來、補空的、照送，收藏一樣不少");
{
  const fx0 = JSON.parse(readFileSync(here + "fixtures/old_save_120_sameday.json", "utf8"));
  for (const k of Object.keys(window)) delete window[k];
  globalThis.localStorage = new FakeLS();
  for (const [k, v] of Object.entries(fx0.ls)) LS().setItem(k, v);
  const old = JSON.parse(fx0.ls[K.save]);
  G.reload(); await G.ready();
  at("2027-01-06", 600);
  const r = G.gift();
  const sv = raw();
  const lost = Object.keys(old.state.got).filter((id) => !sv.state.got[id]);
  ok(!("gifts" in old.state) && r && JSON.stringify(sv.state.gifts) === '["2027-01-06"]' && lost.length === 0,
    `舊存檔沒有 gifts：01-06 照送 ${r && r.id}，gifts 記上；原本收過的 ${Object.keys(old.state.got).length} 種一樣不少`);
  G.reload(); await G.ready();
  ok(G.gift() === null, "重開以後同一天不再送");
}

console.log(`\n${pass} 過、${fail} 沒過`);
process.exit(fail ? 1 : 0);
