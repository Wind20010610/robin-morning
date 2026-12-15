// 動靜待四小時（社長 12-15 晚「可以改成不要一直等嗎」→ 點「四小時」）與 2026-12-15 第一輪審查第 1、4 項的測試。
// 跑法：bun scripts/bailing/stay.test.mjs（全過 exit 0）。假 localStorage／fetch／window 照 game.test.mjs（天氣用固定檔 fixtures/wx_2026-12-08.json）。
// 1. 推播先算不改結果（審查第 1 項）：同一支手機、同一串打開時刻，有沒有在每次打開前先跑 pushPlan，給出來的 (key, 級別, 種類) 逐筆相同（報紙沒到、報紙到了兩種）。
// 2. 首頁小鏡看一眼不吃掉動靜（審查第 4 項）：07:30 首頁看一眼、09:00 進觀測鏡，還沒滿四小時的都還在；滿了的不在。
// 3. 規則：超過四小時的不給；看到沒點、沒拋完先走開的，都從牠來的那一刻算滿四小時就消失；舊存檔上一版留下來的不設期限、升級前給的照舊。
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
let paper = null; // (date) → music.json 的內容；null＝404
globalThis.window = {};
globalThis.localStorage = new FakeLS();
globalThis.fetch = async (url) => {
  const u = String(url);
  if (u.endsWith("/species.json")) return { ok: true, status: 200, json: async () => JSON.parse(SPECIES) };
  const m = /\/content\/issues\/(\d{4}-\d{2}-\d{2})\/music\.json$/.exec(u);
  if (m) { const j = paper ? paper(m[1]) : null; return j ? { ok: true, status: 200, json: async () => j } : { ok: false, status: 404, json: async () => ({}) }; }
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
const settle = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0)); };
const addDays = (d, n) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10) + n)).toISOString().slice(0, 10);
const absOf = (date, minutes) => Math.round(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / 864e5) * 1440 + minutes; // 日曆日＋分鐘 → 絕對分鐘
async function device(id, ls = new FakeLS()) {
  for (const k of Object.keys(window)) delete window[k];
  globalThis.localStorage = ls;
  LS().setItem(K.device, id);
  G.reload();
  await G.ready();
}
let STAY = 240;

console.log("1. 推播先算不改結果：有沒有在每次打開前先跑 pushPlan，給出來的 (key, 級別, 種類) 逐筆相同（審查第 1 項）");
{
  const OPENS = [450, 760, 1100, 1290], DAYS = 3, N = 60;
  const run = async (dev, push) => {
    await device(dev);
    const given = [], seen = new Set();
    let pins = 0;
    for (let d = 0; d < DAYS; d++) for (const m of OPENS) {
      at(addDays("2026-12-08", d), m);
      if (push) { const p = await G.pushPlan(); if (p) pins += p.at.length; }
      await G.look();
      await settle();
      for (const r of Object.values(raw().slots)) for (const x of r.stirs) if (x.tier && !seen.has(`${r.date}|${x.key}`)) { seen.add(`${r.date}|${x.key}`); given.push([x.key, x.tier, x.id]); }
    }
    return { given, pins };
  };
  for (const [label, pp] of [["報紙沒到（曲子那一隻保留）", null], ["報紙到了（夜裡第一隻由曲子招來）", (d) => ({ column: "music", date: d, title: "測試", topic_key: "music:beethoven-op67" })]]) {
    paper = pp;
    let diffDev = 0, nA = 0, rA = 0, nB = 0, rB = 0, pins = 0, music = 0;
    for (let i = 0; i < N; i++) {
      const dev = "stay-peek-" + i;
      const A = await run(dev, false);
      const B = await run(dev, true);
      pins += B.pins;
      if (JSON.stringify(A.given) !== JSON.stringify(B.given)) diffDev++;
      for (const g of A.given) { nA++; if (g[1] === "rare") rA++; }
      for (const g of B.given) { nB++; if (g[1] === "rare") rB++; }
      music += Object.values(raw().slots).flatMap((r) => r.stirs).filter((x) => x.music).length;
    }
    console.log(`   ${label}：${N} 支 × ${DAYS} 天 × ${OPENS.length} 次；只開 ${nA} 隻（稀有 ${(100 * rA / nA).toFixed(2)}%）、先算推播 ${nB} 隻（稀有 ${(100 * rB / nB).toFixed(2)}%），登記推播 ${pins} 則，曲子招來 ${music} 隻`);
    ok(pins > 0, `${label}：有登記到推播（不然等於沒驗）`);
    ok(diffDev === 0 && nA === nB && rA === rB, `${label}：每一支手機給出來的 (key, 級別, 種類) 逐筆相同（${diffDev} 支不同）`);
  }
  paper = null;
}

console.log("2. 首頁小鏡看一眼不吃掉動靜（審查第 4 項）：07:30 首頁看一眼、09:00 進觀測鏡");
{
  let devs = 0, waiting = 0, kept = 0, wantKept = 0, wrong = 0, leftAt13 = 0, meetGone = 0;
  for (let i = 0; i < 30; i++) {
    await device("stay-glance-" + i);
    STAY = G.world().arr.stay;
    at("2026-12-07", 1290); await G.look(); // 前一晚 21:30 開過
    at("2026-12-08", 450); const a = await G.look(); // 07:30 首頁小鏡看一眼（不處理）
    const w = a.stirs.filter((x) => x.status === "wait");
    if (w.length) devs++;
    waiting += w.length;
    const recAt = Object.fromEntries(Object.values(raw().slots).flatMap((r) => r.stirs.map((x) => [`${r.date}|${x.key}`, x.at])));
    at("2026-12-08", 540); const b = await G.look(); // 09:00 進觀測鏡
    const T9 = absOf("2026-12-08", 540);
    for (const x of w) {
      const should = T9 < recAt[x.uid] + STAY, is = b.stirs.some((y) => y.uid === x.uid && y.status === "wait");
      if (should) wantKept++;
      if (is) kept++;
      if (should !== is) wrong++;
    }
    at("2026-12-08", 780); const c = await G.look(); // 13:00：07:30 給的都來了超過四小時
    leftAt13 += c.stirs.filter((y) => w.some((x) => x.uid === y.uid)).length;
    if (w.length && G.meet(w[0].uid) !== null) meetGone++;
  }
  ok(devs > 20 && waiting > 0, `${devs} 支手機 07:30 有動靜（共 ${waiting} 隻，沒處理）`);
  ok(wrong === 0 && kept === wantKept && kept > 0, `09:00 進觀測鏡：還沒滿四小時的 ${kept}／${wantKept} 隻都還在，滿了的不在（${wrong} 隻不對；換了時辰也不影響）`);
  ok(leftAt13 === 0 && meetGone === 0, `13:00 再看：07:30 給的都來了超過四小時，一隻都不在（${leftAt13}），也遇不到（meet 回 null；${meetGone} 次遇得到）`);
}

console.log("3. 規則：超過四小時的不給；看到沒點、沒拋完的，滿四小時就消失");
{
  let opens = 0, tooOld = 0, seenGone = 0, seenStay = 0, thrownGone = 0, thrownTried = 0, nextOk = true;
  for (let i = 0; i < 40; i++) {
    await device("stay-rule-" + i);
    at("2026-12-08", 300); await G.look(); // 先開一次（12-08 05:00 屬於 12-07 的夜）
    at("2026-12-08", 1000); // 隔了 11 小時才開
    const sc = await G.look();
    opens++;
    const T = absOf("2026-12-08", 1000);
    const recs = Object.values(raw().slots).flatMap((r) => r.stirs.filter((x) => x.date === "2026-12-08" && Number.isFinite(x.at)));
    tooOld += recs.filter((x) => x.at <= T - STAY || x.at > T).length;
    const w = sc.stirs.filter((x) => x.status === "wait" && !x.legend);
    if (sc.next != null) { const leave = recs.filter((x) => x.status === "wait").map((x) => x.at + STAY - absOf("2026-12-08", 0)); if (leave.some((e) => e > 1000 && e < sc.next - 1e-9)) nextOk = false; }
    if (!w.length) continue;
    // 沒拋完先走開：拋一次（還在）就走開
    const t0 = w[0];
    const m = G.meet(t0.uid);
    let r = null;
    if (m) { r = G.throwBell(t0.uid, { item: "bronze" }); G.leave(t0.uid); }
    const thrown = r && r.result === "stay";
    if (thrown) thrownTried++;
    // 每一隻走的那一刻前一分鐘還在、到了就不在
    const recOf = (uid) => Object.values(raw().slots).flatMap((q) => q.stirs.map((x) => ({ uid: `${q.date}|${x.key}`, x }))).find((y) => y.uid === uid).x;
    for (const s of w) {
      const x = recOf(s.uid);
      if (x.status !== "wait") continue;
      const leaveMin = x.at + STAY - absOf("2026-12-08", 0);
      if (leaveMin - 1 > 1000 && leaveMin - 1 < 1439) { at("2026-12-08", Math.floor(leaveMin - 1)); if ((await G.look()).stirs.some((y) => y.uid === s.uid)) seenStay++; else seenStay -= 1000; }
      at("2026-12-08", Math.min(1439, Math.ceil(leaveMin)));
      const sc2 = await G.look();
      if (!sc2.stirs.some((y) => y.uid === s.uid) && G.meet(s.uid) === null) { seenGone++; if (thrown && s.uid === t0.uid) thrownGone++; }
      else seenGone -= 1000;
    }
  }
  ok(tooOld === 0, `隔 11 小時才開（${opens} 支）：給的都是來了還不到四小時的（${tooOld} 隻超過）`);
  ok(seenStay > 0 && seenGone > 0, `看到沒點的：走的前一分鐘還在（${seenStay} 隻），滿四小時那一刻起不在、也遇不到（${seenGone} 隻）`);
  ok(thrownTried > 0 && thrownGone === thrownTried, `沒拋完先走開的：一樣從牠來的那一刻算，滿四小時就不在（${thrownGone}／${thrownTried} 隻）`);
  ok(nextOk, "look() 的 next 不晚於還在的那幾隻最早走的那一刻（觀測鏡、首頁小鏡到時候會再看一次）");
}

console.log("4. 舊存檔：上一版留下來的不設期限；升級前給出來的照舊只在那個時辰");
{
  const fx0 = JSON.parse(readFileSync(here + "fixtures/old_save_120_sameday.json", "utf8"));
  for (const k of Object.keys(window)) delete window[k];
  globalThis.localStorage = new FakeLS();
  for (const [k, v] of Object.entries(fx0.ls)) LS().setItem(k, v);
  G.reload(); await G.ready();
  at("2026-12-08", 1000); const a = await G.look();
  const carry = Object.values(raw().slots).flatMap((r) => r.stirs.filter((x) => x.carry).map((x) => `${r.date}|${x.key}`));
  at("2026-12-08", 1300); const b = await G.look(); // 換了時辰、過了五小時
  ok(carry.length > 0 && carry.every((u) => a.stirs.some((x) => x.uid === u)) && carry.every((u) => b.stirs.some((x) => x.uid === u)),
    `上一版留下來的 ${carry.length} 隻：第一次打開給完，換了時辰、過了四小時都還在（不設期限）`);
  // 升級前就給出來、沒處理的（紀錄上沒有 at）：照舊只在那個時辰看得到，換了時辰不再出現、也不重給
  let n = 0, inSlot = 0, outSlot = 0, dupes = 0;
  for (let i = 0; i < 30 && n < 10; i++) {
    await device("stay-old-" + i);
    at("2026-12-08", 620); const a0 = await G.look(); // 晝
    const w = a0.stirs.filter((x) => x.status === "wait" && !x.legend);
    if (!w.length) continue;
    const sv = raw();
    for (const r of Object.values(sv.slots)) for (const x of r.stirs) if (w.some((y) => y.uid === `${r.date}|${x.key}`)) delete x.at; // 當成升級前給的
    LS().setItem(K.save, JSON.stringify(sv));
    G.reload(); await G.ready();
    n++;
    at("2026-12-08", 900); const a1 = await G.look(); // 同一個時辰、過了四小時多
    inSlot += w.filter((x) => a1.stirs.some((y) => y.uid === x.uid)).length;
    at("2026-12-08", 1300); const b1 = await G.look(); // 夜
    outSlot += w.filter((x) => b1.stirs.some((y) => y.uid === x.uid) || G.meet(x.uid) !== null).length;
    const keys = Object.values(raw().slots).flatMap((r) => r.stirs.map((x) => `${r.date}|${x.key}`));
    dupes += keys.length - new Set(keys).size;
  }
  ok(n > 5 && inSlot > 0 && outSlot === 0 && dupes === 0, `升級前就給出來、沒處理的（${n} 支）：同一個時辰還看得到（${inSlot} 隻），換了時辰不再出現、也遇不到（${outSlot} 隻），沒有重給（${dupes}）`);
}

console.log("5. 遭遇一開始就算數：跨過走的那一刻，撒花蜜再拋、不撒直接拋，都拋得到、做得完；傳說照常留蹤跡（第二輪審查 High）");
{
  const base = absOf("2026-12-08", 0);
  const playOut = (uid) => { let r, g = 0; do r = G.throwBell(uid, { item: "gold", timing: true }); while (r && !r.done && ++g < 200); return r; };
  const withNectar = (n) => { const sv = raw(); sv.state.items.nectar = n; LS().setItem(K.save, JSON.stringify(sv)); G.reload(); };
  // 一般動靜：開始遭遇在走之前，過了 stayHours 才撒花蜜算帳（leave 再 meet）／不撒直接拋
  for (const mode of ["nectar", "plain"]) {
    let tries = 0, okN = 0, nectarOk = 0;
    for (let i = 0; i < 12; i++) {
      await device("stay-edge-" + mode + i);
      at("2026-12-08", 600); await G.look();
      const x = Object.values(raw().slots).flatMap((r) => r.stirs).find((y) => y.status === "wait" && Number.isFinite(y.at) && !y.legend);
      if (!x) continue;
      const uid = `${x.date}|${x.key}`, leaveAt = x.at + STAY, m1 = Math.floor(leaveAt - 2 - base), m2 = Math.ceil(leaveAt + 1 - base);
      if (m1 < 600 || m2 > 1439) continue;
      withNectar(3); await G.ready();
      at("2026-12-08", m1 - 1); if (!G.meet(uid, { nectar: 0 })) continue;
      tries++;
      at("2026-12-08", m2); // 已經跨過走的那一刻
      let m2r = true;
      if (mode === "nectar") { G.leave(uid); m2r = !!G.meet(uid, { nectar: 1 }); }
      const before = raw().state.items.nectar, r = playOut(uid);
      if (r && r.done && m2r) { okN++; if (mode === "plain" || G.dex(x.id).count > 0 || r.result === "fled") nectarOk++; }
    }
    ok(tries > 5 && okN === tries, `一般動靜跨過走的那一刻，${mode === "nectar" ? "撒花蜜算帳再拋" : "沒撒花蜜直接拋"}：${okN}／${tries} 次都拋得到、做得完（收或逃）`);
  }
  // 花蜜照扣：撒 1 口，算帳以後少 1 個
  {
    let tries = 0, deducted = 0;
    for (let i = 0; i < 12; i++) {
      await device("stay-edge-nec" + i);
      at("2026-12-08", 600); await G.look();
      const x = Object.values(raw().slots).flatMap((r) => r.stirs).find((y) => y.status === "wait" && Number.isFinite(y.at) && !y.legend);
      if (!x) continue;
      const uid = `${x.date}|${x.key}`, leaveAt = x.at + STAY, m1 = Math.floor(leaveAt - 2 - base), m2 = Math.ceil(leaveAt + 1 - base);
      if (m1 < 600 || m2 > 1439) continue;
      withNectar(3); await G.ready();
      at("2026-12-08", m1 - 1); if (!G.meet(uid, { nectar: 0 })) continue;
      tries++;
      at("2026-12-08", m2); G.leave(uid); const m = G.meet(uid, { nectar: 1 });
      if (m && m.nectar === 1 && G.items().nectar === 2) deducted++;
    }
    ok(tries > 5 && deducted === tries, `跨過走的那一刻撒 1 口花蜜：遭遇帶著 1 口、花蜜 3 → 2（${deducted}／${tries}）`);
  }
  // 寬限不能白續（第三輪審查）：跨過走的那一刻，沒撒花蜜的 leave→meet 照看走了沒，回 null
  {
    let tries = 0, refused = 0;
    for (let i = 0; i < 12; i++) {
      await device("stay-edge-renew" + i);
      at("2026-12-08", 600); await G.look();
      const x = Object.values(raw().slots).flatMap((r) => r.stirs).find((y) => y.status === "wait" && Number.isFinite(y.at) && !y.legend);
      if (!x) continue;
      const uid = `${x.date}|${x.key}`, leaveAt = x.at + STAY, m1 = Math.floor(leaveAt - 2 - base), m2 = Math.ceil(leaveAt + 1 - base);
      if (m1 < 600 || m2 > 1439) continue;
      at("2026-12-08", m1 - 1); if (!G.meet(uid, { nectar: 0 })) continue;
      tries++;
      at("2026-12-08", m2); G.leave(uid);
      if (G.meet(uid, { nectar: 0 }) === null) refused++;
    }
    ok(tries > 5 && refused === tries, `跨過走的那一刻不撒花蜜就 leave 再 meet：照「走了」不給（${refused}／${tries}）`);
  }
  // 傳說：擲中、待到 until，跨過 until 才撒花蜜再拋；／不撒直接拋
  for (const mode of ["nectar", "plain"]) {
    await device("stay-edge-legend");
    at("2026-12-08", 600); await G.look();
    const sv = raw(), id = "feuervogel", T0 = base + 700, until = base + 760;
    sv.state.legend.pend = [{ id, at: T0, until }]; sv.state.legend.hit[id] = true; sv.state.items.nectar = 3;
    LS().setItem(K.save, JSON.stringify(sv)); G.reload(); await G.ready();
    at("2026-12-08", 710); const r0 = await G.look();
    const sx = r0.stirs.find((y) => y.legend && y.id === id);
    at("2026-12-08", 758); const m0 = sx && G.meet(sx.uid, { nectar: 0 });
    at("2026-12-08", 762); // 過了 until
    let m = true; if (mode === "nectar" && m0) { G.leave(sx.uid); m = G.meet(sx.uid, { nectar: 1 }); }
    const r = m0 && m ? playOut(sx.uid) : null, st = raw().state;
    ok(!!m0 && !!m && r && r.done && ((st.traces[id] || 0) > 0 || st.got[id] !== undefined), `傳說跨過 until，${mode === "nectar" ? "撒花蜜算帳再拋" : "不撒直接拋"}：拋得到、做得完，留了蹤跡或收到（蹤跡 ${st.traces[id] || 0}）`);
    if (mode === "nectar") ok(G.items().nectar === 2, "傳說：花蜜照扣（3 → 2）");
  }
  // 沒有這一對（leave 後 1 分鐘內的 meet）的、還沒開始的動靜：過了四小時照樣不給
  await device("stay-edge-fresh"); at("2026-12-08", 600); await G.look();
  const y = Object.values(raw().slots).flatMap((r) => r.stirs).find((z) => z.status === "wait" && Number.isFinite(z.at) && !z.legend);
  at("2026-12-08", Math.ceil(y.at + STAY + 1 - base));
  ok(G.meet(`${y.date}|${y.key}`, { nectar: 0 }) === null, "還沒開始的動靜：過了四小時 meet 回 null（照規則）");
}

console.log(`\n${pass} 過、${fail} 沒過`);
process.exit(fail ? 1 : 0);
