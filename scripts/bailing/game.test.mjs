// 百靈誌接線層 game.js 的單元測（三、10，2026-12-08，編輯部自訂）。跑法：bun scripts/bailing/game.test.mjs（全過 exit 0）
// 用一個假的 localStorage、假的 fetch（species.json 從磁碟讀、天氣用固定檔 fixtures/wx_2026-12-08.json，可以切成沒網路）、
// 假的 window（只放 __blNow／__blWx／__blForce 覆寫點）。時間一律用 __blNow 定住，結果每次一樣。
// 三、11 加：報紙古典欄 content/issues/<日期>/music.json 的假回應（paper(date) 決定：物件＝200、null＝404；paperGate 可以讓它晚到），
// 覆寫點 __blMusic／__blMig／__blLetter／__blAmber，與 14～19 段。
import { readFileSync } from "node:fs";

const here = decodeURIComponent(new URL(".", import.meta.url).pathname);
const SPECIES = readFileSync(here + "../../assets/bailing/species.json", "utf8");
const SP = JSON.parse(SPECIES); // 種數、傳說數、族數、套組數都從這裡數，不寫死（擴種時不用回來改）
const N_LEGEND = SP.species.filter((x) => x.rarity === "legendary").length, N_FAM = Object.keys(SP.families).length, N_SETS = SP.sets.length;
const WX = JSON.parse(readFileSync(here + "fixtures/wx_2026-12-08.json", "utf8"));

class FakeLS {
  constructor(readOnly = false) { this.m = new Map(); this.readOnly = readOnly; }
  get length() { return this.m.size; }
  key(i) { return [...this.m.keys()][i] ?? null; }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { if (this.readOnly) throw new Error("QuotaExceededError（私密模式）"); this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
}

let net = true, wxCalls = 0, spCalls = 0, muCalls = 0;
let paper = () => null;      // 日期 → music.json 內容（null＝404）
let paperGate = null;        // 有給（promise）就等它才回：曲子晚到
globalThis.window = {};
globalThis.localStorage = new FakeLS();
globalThis.fetch = async (url) => {
  const u = String(url);
  if (u.endsWith("/species.json")) { spCalls++; return { ok: true, status: 200, json: async () => JSON.parse(SPECIES) }; }
  const pm = /\/content\/issues\/(\d{4}-\d{2}-\d{2})\/music\.json$/.exec(u);
  if (pm) {
    muCalls++;
    if (paperGate) await paperGate;
    if (!net) throw new TypeError("Load failed");
    const j = paper(pm[1]);
    return j ? { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(j)) } : { ok: false, status: 404, json: async () => ({}) };
  }
  if (u.startsWith("https://api.open-meteo.com/")) {
    wxCalls++;
    if (!net) throw new TypeError("Load failed");
    return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(WX)) };
  }
  throw new Error("沒想到的 fetch " + u);
};

const G = await import("../../assets/bailing/game.js");
const K = G.KEYS;

let fail = 0, pass = 0;
function ok(cond, msg) { if (cond) { pass++; console.log("  ✓ " + msg); } else { fail++; console.log("  ✗ " + msg); } }
const LS = () => globalThis.localStorage;
const at = (date, minutes) => { window.__blNow = { date, minutes }; };
const clearOv = () => { for (const k of ["__blNow", "__blWx", "__blForce", "__blMoon", "__blMusic", "__blMig", "__blLetter", "__blAmber"]) delete window[k]; };
const raw = () => JSON.parse(LS().getItem(K.save));
const addDays = (d, n) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10) + n)).toISOString().slice(0, 10);
const sig = (s) => JSON.stringify(s.map((x) => [x.key, x.id, x.tier, x.shiny, x.size, x.form, x.habitat, x.temper, x.legend]));
// 2026-12-15 待四小時起：畫面上的是「還在的」，前一次給的可能已經走了（滿四小時）、也可能多了新來的，所以照 uid 比
const sigMap = (list) => new Map(list.map((x) => [x.uid, sig([x])]));
/** now 裡原本就在的（同 uid）一處都沒換。 */
const unchanged = (now, before) => { const b = sigMap(before); return now.every((x) => !b.has(x.uid) || b.get(x.uid) === sig([x])); };
/** now 的每一處都是原本就在的，而且沒換（沒有新來的）。 */
const onlyOld = (now, before) => { const b = sigMap(before); return now.every((x) => b.has(x.uid) && b.get(x.uid) === sig([x])); };

async function fresh(device, { readOnly = false, keep = false } = {}) {
  clearOv();
  if (!keep) globalThis.localStorage = new FakeLS(readOnly);
  if (device) { const r = LS().readOnly; LS().readOnly = false; LS().setItem(K.device, device); LS().readOnly = r; }
  G.reload();
  await G.ready();
}
async function reopen() { G.reload(); await G.ready(); }

// 每個時辰挑一刻（12-08 台中日出 06:28、日落 17:09：晨 05:58–10:00、晝 10:00–16:24、暮 16:24–17:54、夜 17:54–隔天 05:58）
const MOMENTS = [420, 720, 1030, 1200];
const START = "2026-12-07";
let cursor = 0; // 往後找動靜時從哪一格接著找（每格＝一天的一個時辰）
const momentOf = (k) => ({ date: addDays(START, Math.floor(k / 4)), minutes: MOMENTS[k % 4] });

/** 從 cursor 往後一個時辰一個時辰打開，直到有還在等的動靜；回 { sc, s, date, minutes }。 */
async function nextWaiting(limit = 400) {
  for (let j = 0; j < limit; j++) {
    const m = momentOf(cursor++);
    at(m.date, m.minutes);
    const sc = await G.look();
    const s = sc.stirs.find((x) => x.status === "wait");
    if (s) return { sc, s, ...m };
  }
  throw new Error("找不到動靜");
}

/** 一次完整遭遇（拿 item、抓準時機）直到收到或逃走。回最後一拋的結果。 */
function playOut(uid, item, nectar = 0) {
  const m = G.meet(uid, { nectar });
  if (!m) throw new Error("meet 回 null");
  let r, guard = 0;
  do r = G.throwBell(uid, { item, timing: true }); while (r.result === "stay" && ++guard < 200);
  return { m, r };
}

/** 給存檔加道具（測試的佈置：改 localStorage 再重開）。 */
async function grant(itemsAdd) {
  if (!LS().getItem(K.save)) { at(START, 300); await G.look(); } // 還沒存過：先開一次（12-07 05:00 屬於 12-06 的夜，不占後面要找的時辰）
  const s = raw();
  for (const [k, v] of Object.entries(itemsAdd)) s.state.items[k] = (s.state.items[k] || 0) + v;
  LS().setItem(K.save, JSON.stringify(s));
  await reopen();
}

/** 收到一隻指定的種（__blForce 指定 id，金笛＋時機；逃走就再找下一處）。回那一拋的結果。 */
async function catchOne(id) {
  for (let k = 0; k < 20; k++) {
    window.__blForce = { id };
    const { s } = await nextWaiting();
    if (s.id !== id) throw new Error(`__blForce 沒作用：要 ${id}，抽到 ${s.id}`);
    const { r } = playOut(s.uid, "gold");
    if (r.caught) return r;
  }
  throw new Error("收不到 " + id);
}

console.log("1 同一個時辰重開，動靜一樣（存檔裡讀，不重抽）");
{
  await fresh("test-dev-0001");
  const { sc, date, minutes } = await nextWaiting();
  at(date, minutes + 15);
  const b = (await G.look()).stirs;
  await reopen();
  at(date, minutes + 25);
  const c = (await G.look()).stirs;
  const kept = c.filter((x) => sc.stirs.some((y) => y.uid === x.uid)).length;
  ok(unchanged(b, sc.stirs) && unchanged(c, sc.stirs) && unchanged(c, b) && kept > 0, `${date} ${sc.slot}：${sc.stirs.length} 處，同一個時辰再開兩次（含重開 app），還在的 ${kept} 處一模一樣`);
  ok(spCalls === 1, `species.json 只抓了 ${spCalls} 次（重開 app 不重抓）`);
  const s0 = raw().slots[`${sc.date}|${sc.slot}`];
  ok(s0 && s0.stirs.every((x) => x.status !== "wait" || (x.id && x.tier && x.ctx && "shiny" in x && "size" in x && "form" in x && "habitat" in x && "legend" in x)),
    "存檔裡每一處都記了種、級別、大小、異色、形態、棲地、是不是傳說與抽的那一刻");
}

console.log("1b 同一個時辰中途天氣變了：已存的不變");
{
  await fresh("test-dev-0002");
  const { sc, date, minutes } = await nextWaiting();
  const before = sig(sc.stirs);
  const other = sc.wx.cat === "rain" ? "clear" : "rain";
  window.__blWx = other;
  at(date, minutes + 20);
  const sc2 = await G.look();
  ok(sc2.wx.cat === other, `__blWx＝${other}：此刻的天氣類別變了（原本 ${sc.wx.cat}）`);
  ok(unchanged(sc2.stirs, sc.stirs) && sc2.stirs.some((x) => sc.stirs.some((y) => y.uid === x.uid)) && before === sig(sc.stirs), `原本的 ${sc.stirs.length} 處（還在的）一處都沒換（種、大小、異色、形態、脾氣）`);
  // 對照：同一處拿雨天的 ctx 重抽，有時候會換成別隻（world.test 1b）——所以不能靠重抽，這裡驗的是「讀存檔」
}

console.log("2 存檔壞了不被蓋掉");
{
  for (const bad of ["{壞掉的 JSON", JSON.stringify({ v: 99, state: {} }), "[]"]) {
    await fresh("test-dev-0003");
    LS().setItem(K.save, bad);
    await reopen();
    const { s } = await nextWaiting();
    playOut(s.uid, "bronze");
    await G.look();
    await reopen();
    await G.look();
    const backups = [...LS().m.keys()].filter((k) => k.startsWith(K.bad));
    ok(LS().getItem(K.save) === bad && G.status().blocked && backups.length === 1 && LS().getItem(backups[0]) === bad,
      `${bad.slice(0, 18)}…：原鍵沒被改、備份一份（${backups[0]}）、照玩、重開兩次備份還是一份`);
  }
  // 舊存檔少了 world.js 後來的欄位：補上，原有的照留
  await fresh("test-dev-0004");
  await nextWaiting();
  const s = raw();
  delete s.state.legend; s.state.eggs = [2]; s.state.letter = { key: "2026-49", prog: 1, done: false }; s.future = { keep: 1 };
  LS().setItem(K.save, JSON.stringify(s));
  await reopen();
  await G.look();
  const s2 = raw();
  ok(!G.status().blocked && s2.state.legend && s2.state.eggs[0] === 2 && s2.state.letter.prog === 1 && s2.future && s2.future.keep === 1,
    "少了 legend 的舊存檔照讀：補上預設，蛋、委託信進度、不認得的欄位照留");
}

console.log("3 首頁「一眼」紀錄");
{
  await fresh("test-dev-0005");
  const { sc, s } = await nextWaiting();
  const g = JSON.parse(LS().getItem(K.glance));
  ok(JSON.stringify(Object.keys(g)) === JSON.stringify(["date", "slot", "until", "waiting", "next", "rise", "set"]) && g.date === sc.date && g.slot === sc.slot && g.until === sc.until && g.waiting === sc.waiting
    && g.next === sc.next && g.rise === Math.round(sc.wx.rise) && g.set === Math.round(sc.wx.set),
    `glance＝${JSON.stringify(g)}，跟這次打開一致（rise／set＝那天日出日落）`);
  playOut(s.uid, "bronze");
  const g2 = JSON.parse(LS().getItem(K.glance));
  ok(g2.waiting === sc.waiting - 1, `處理完一處：waiting ${sc.waiting}→${g2.waiting}`);
  at("2026-12-09", 120); // 過午夜：屬於 12-08 的夜
  const sn = await G.look();
  const gn = JSON.parse(LS().getItem(K.glance));
  ok(sn.date === "2026-12-08" && sn.slot === "night" && sn.t === 1560 && gn.date === "2026-12-08" && gn.until === 1440 + 388 - 30,
    `12-09 02:00 → 遊戲日期 ${sn.date}、${sn.slot}、t=${sn.t}；glance.until=${gn.until}（12-09 日出 06:28 前 30 分＝1440＋358）`);
}

console.log("4 __blNow：時鐘與時辰");
{
  await fresh("test-dev-0006");
  const cases = [["2026-12-08", 720, "2026-12-08", "day", 720], ["2026-12-08", 360, "2026-12-08", "dawn", 360], ["2026-12-08", 350, "2026-12-07", "night", 1790], ["2026-12-08", 1000, "2026-12-08", "dusk", 1000], ["2026-12-08", 1100, "2026-12-08", "night", 1100]];
  for (const [d, m, gd, slot, t] of cases) {
    at(d, m);
    const sc = await G.look();
    ok(sc.date === gd && sc.slot === slot && sc.t === t && sc.cal.date === d && sc.cal.minutes === m, `${d} ${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")} → ${sc.date} ${sc.slot} t=${sc.t}`);
  }
  at("2026-12-08", 720);
  const ck = G.clock();
  ok(ck.date === "2026-12-08" && ck.slot === "day" && ck.until === 984, `clock()：${ck.slot} 到 ${ck.until}（日落 17:09 前 45 分＝16:24）`);
}

console.log("5 __blWx：蓋掉此刻這個整點的天氣");
{
  await fresh("test-dev-0007");
  at("2026-12-08", 720);
  const real = (await G.look()).wx.cat;
  window.__blWx = "storm";
  at("2026-12-08", 1200);
  const sc = await G.look();
  const rec = raw().slots[`2026-12-08|night`], T5 = Math.round(Date.UTC(2026, 11, 8) / 864e5) * 1440 + 1200;
  const thisHour = rec.stirs.filter((x) => x.ctx && Number.isFinite(x.at) && Math.floor(x.at / 60) === Math.floor(T5 / 60));
  ok(sc.wx.cat === "storm" && rec.stirs.every((x) => !x.ctx || !Number.isFinite(x.at) || Math.abs((x.at - x.ctx.t) / 1440 - Math.round((x.at - x.ctx.t) / 1440)) < 1e-9) && thisHour.every((x) => x.ctx.cat === "storm"),
    `中午是 ${real}；設 storm 後此刻 ${sc.wx.cat}；每一處照牠來的那一刻抽，這個整點來的 ${thisHour.length} 處用 storm 抽（2026-12-15 待四小時起）`);
  window.__blMoon = 14.8;
  at("2026-12-08", 1205);
  const sm = await G.look();
  ok(Math.abs(sm.wx.moonAge - 14.8) < 1e-9, `__blMoon＝14.8：此刻月齡 ${sm.wx.moonAge}`);
  delete window.__blMoon;
  delete window.__blWx;
  at("2026-12-08", 1210);
  const sc2 = await G.look();
  ok(sc2.wx.cat !== "storm" || real === "storm", `拿掉 __blWx 回到真的（${sc2.wx.cat}）`);
}

console.log("6 __blForce：只改下一處新抽的");
{
  await fresh("test-dev-0008");
  const f = { tier: "rare", shiny: true };
  window.__blForce = f;
  const a = await nextWaiting();
  const first = a.sc.stirs[0];
  ok(first.tier === "rare" && first.shiny && first.forced, `下一處：${first.id}（${first.tier}，異色 ${first.shiny}）`);
  ok(a.sc.stirs.slice(1).every((x) => !x.forced), `同一次打開的其他 ${a.sc.stirs.length - 1} 處沒被改`);
  const b = await nextWaiting();
  ok(b.sc.stirs.every((x) => !x.forced), "同一個 __blForce 物件不再用第二次");
  window.__blForce = { id: "schwan" };
  const c = await nextWaiting();
  ok(c.sc.stirs[0].id === "schwan" && c.sc.stirs[0].legend && c.sc.stirs[0].tier === "legendary", "給 id（傳說滿月鵝）：照 id，走傳說");
  window.__blForce = { tier: "uncommon", shiny: false };
  const d = await nextWaiting();
  ok(d.sc.stirs[0].tier === "uncommon" && d.sc.stirs[0].shiny === null, `只給 tier：${d.sc.stirs[0].id}（少見、不異色）`);
}

console.log("7 一次完整遭遇 → 收到 → 圖鑑變銅版");
{
  await fresh("test-dev-0009");
  cursor = 0;
  await grant({ gold: 60, nectar: 4 });
  const id = "fuenfton1";
  ok(G.dex(id).view === "silhouette", "還沒遇過：剪影");
  window.__blForce = { id };
  const { s } = await nextWaiting();
  ok(s.trace && s.trace.known === false && s.isNew, `蹤跡先行：${s.trace.kind}（還不認得）`);
  const m = G.meet(s.uid, { nectar: 2 });
  ok(m && m.nectar === 2 && G.items().nectar === 2 && G.dex(id).view === "sketch", "開始遭遇、撒兩口花蜜：圖鑑變速寫（遇過）");
  let r, n = 0;
  do r = G.throwBell(s.uid, { item: "gold", timing: true }); while (r.result === "stay" && ++n < 50);
  ok(r.done && (r.caught ? r.shakes === 3 : r.shakes === 1 || r.shakes === 2), `拋到結束：${r.result}，搖 ${r.shakes} 下，拋了 ${r.throws} 次`);
  let rr = r;
  if (!r.caught) rr = await catchOne(id); // 逃走了就再找一隻
  const d = G.dex(id);
  ok(d.view === "engraving" && d.got && d.count === 1, `收到：圖鑑變銅版（count ${d.count}）`);
  ok(rr.fx.some((e) => e.t === "caught" && e.indiv) && rr.fx.some((e) => e.t === "new" && e.id === id), "fx 有 caught（帶個體）與 new");
  ok(rr.indiv && /^\d{4}-\d{2}-\d{2}$/.test(rr.indiv.date) && /^\d{2}:\d{2}$/.test(rr.indiv.hm) && rr.indiv.wx && typeof rr.indiv.temper === "string" && d.rep && d.rep.uid === rr.indiv.uid,
    `個體：郵戳 ${rr.indiv.date} ${rr.indiv.hm} ${rr.indiv.wx} ${rr.indiv.temp}°C、脾氣「${rr.indiv.temper}」、大小 ${rr.indiv.size}；是代表`);
  ok(G.dex(id).trace.known === true, "收到以後蹤跡認得了");
  ok(Object.values(raw().slots).some((rec) => rec.stirs.some((x) => x.status === "caught" && x.id === id)), "那一處在存檔裡標成收到");
}

console.log("8 重複收到給靈露、滴數到了能進化、進化後新的一頁");
{
  const id = "fuenfton1", to = "fuenfton2";
  const drops = [];
  for (let k = 0; k < 6; k++) {
    const r = await catchOne(id);
    const e = r.fx.find((x) => x.t === "drop");
    drops.push(e ? e.n : null);
  }
  const d = G.dex(id);
  ok(JSON.stringify(drops) === "[1,2,3,4,5,6]" && d.drops === 6 && d.need === 6, `六次重複收到（第一階一次 1 滴）：靈露 ${drops.join("→")} 滴（要 ${d.need}）`);
  ok(G.canEvolve(id) === to && d.evolveTo === to, `能進化成 ${to}`);
  ok(G.dex(to).view === "silhouette" && G.canEvolve(to) === null, `${to} 還沒有、自己不能進化`);
  const ev = G.evolveNow(id);
  ok(ev && ev.to === to && ev.fx.some((e) => e.t === "evolve" && e.from === id && e.to === to) && ev.fx.some((e) => e.t === "new" && e.id === to), "長按進化：fx 有 evolve 與 new");
  const d2 = G.dex(to);
  ok(d2.view === "engraving" && d2.rep && d2.rep.via === "evolve" && G.dex(id).drops === 0 && G.canEvolve(id) === null, `新的一頁 ${d2.zh}：銅版，代表是進化來的；靈露歸零`);
  ok(G.dex(id).count === 7 && G.dex(id).keep.length <= 1, `原本那一種收到 ${G.dex(id).count} 次，只留代表＋最新一隻（keep ${G.dex(id).keep.length}）`);
}

console.log("9 代表、取名");
{
  const id = "fuenfton1";
  const d = G.dex(id);
  const other = d.keep[0];
  ok(other && G.setRep(id, other.uid) && G.dex(id).rep.uid === other.uid, "換代表");
  const nm = G.rename(id, "  小五音、會吹第一個音的那一隻啊啊  ");
  await reopen();
  ok(nm === "小五音、會吹第一個音的那一隻".slice(0, 12) && G.dex(id).rep.name === nm && [...nm].length === G.NAME_MAX, `取名存起來、重開還在、最多 ${G.NAME_MAX} 字：「${nm}」`);
  ok(G.rename(id, "   ") === null && G.dex(id).rep.name === undefined, "空白＝拿掉名字");
}

console.log("10 傳說逃走留蹤跡、蛋孵化、琥珀：照存、不丟例外");
{
  await fresh("test-dev-0010");
  cursor = 0;
  let traced = null;
  for (let k = 0; k < 15 && !traced; k++) {
    window.__blForce = { id: "frostwolf" };
    const { s } = await nextWaiting();
    const { m, r } = playOut(s.uid, "bronze");
    if (k === 0) ok(m.fx.some((e) => e.t === "legend_meet" && e.id === "frostwolf"), "傳說現身：fx 有 legend_meet");
    if (r.fled) traced = r;
  }
  ok(traced && traced.fx.some((e) => e.t === "trace" && e.id === "frostwolf") && raw().state.traces.frostwolf >= 1 && G.dex("frostwolf").legendTraces >= 1,
    `傳說逃走：fx 有 trace，存檔 traces.frostwolf＝${raw().state.traces.frostwolf}`);
  // 蛋：存檔裡放一顆經歷過 4 次遭遇的蛋，再一次遭遇就孵
  const s = raw(); s.state.eggs = [4]; LS().setItem(K.save, JSON.stringify(s));
  await reopen();
  const { s: st } = await nextWaiting();
  const { r } = playOut(st.uid, "bronze");
  const h = r.fx.find((e) => e.t === "hatch");
  ok(h && r.made.some((x) => x.via === "hatch" && x.id === h.id) && raw().state.eggs.length === 0 && G.dex(h.id).count >= 1, `第 5 次遭遇孵出 ${h && h.id}：做成個體（via hatch）`);
  // 琥珀：存檔裡放一塊今天到期的琥珀、今天還沒開過 → 那天第一次打開復原
  const s3 = raw();
  const m = momentOf(cursor);
  s3.state.today = null;
  s3.state.amber = [Math.round(Date.UTC(+m.date.slice(0, 4), +m.date.slice(5, 7) - 1, +m.date.slice(8, 10)) / 864e5)];
  LS().setItem(K.save, JSON.stringify(s3));
  await reopen();
  at(m.date, m.minutes);
  const sc = await G.look();
  const nw = sc.fx.find((e) => e.t === "new" && e.via === "amber");
  ok(nw && G.dex(nw.id).rep && G.dex(nw.id).rep.via === "amber", `琥珀復原：${nw && nw.id} 進圖鑑（個體 via amber）`);
  // 蛋送來（2026-12-15 起每天 1/7，不保底）：往後一天一天開，40 天內會送來（照裝置、日期的種子）
  const eggs0 = raw().state.eggs.length;
  let eggDay = null;
  for (let k = 1; k <= 40 && eggDay == null; k++) {
    at(addDays(m.date, k), 450);
    if ((await G.look()).fx.some((e) => e.t === "egg")) eggDay = k;
  }
  ok(eggDay != null && raw().state.eggs.length === eggs0 + 1, `蛋每天 1/7：往後第 ${eggDay} 天送來一顆（fx egg，存檔 eggs ${eggs0}→${raw().state.eggs.length}）`);
}

console.log("11 沒網路也開得起來");
{
  await fresh("test-dev-0011");
  net = false;
  let sc = null, r = null, err = null;
  try { ({ sc } = await nextWaiting()); r = playOut(sc.stirs.find((x) => x.status === "wait").uid, "bronze").r; } catch (e) { err = e; }
  ok(!err && sc && sc.wx.offline === true && sc.wx.source === "offline" && sc.wx.cat === "cloudy" && sc.wx.temp === 20 && r && r.done,
    `一份天氣都沒有：照開、照抽、照收（保守天氣 ${sc && sc.wx.cat} ${sc && sc.wx.temp}°C；${sc && sc.date} ${sc && sc.slot} 的一處 ${r && r.result}）`);
  net = true;
  await fresh("test-dev-0012");
  at("2026-12-08", 720);
  await G.look();
  const c = JSON.parse(LS().getItem(K.wx));
  c.at -= 3 * 3600e3; LS().setItem(K.wx, JSON.stringify(c));
  await reopen();
  net = false;
  const calls = wxCalls;
  const sc2 = await G.look();
  ok(sc2.wx.source === "stale" && sc2.wx.offline === false && wxCalls === calls + 1, `快取舊了、沒網路：用最後一份（${sc2.wx.source}，${sc2.wx.cat}）`);
  await G.look();
  ok(wxCalls === calls + 1, "抓不到以後 5 分鐘內不再試");
  net = true;
}

console.log("12 天氣接得對：筆數、日出日落、快取");
{
  await fresh("test-dev-0013");
  at("2026-12-08", 720);
  const calls = wxCalls;
  const sc = await G.look();
  ok(sc.wx.source === "live" && sc.wx.filled === 0 && sc.wx.rise === 388 && sc.wx.set === 1029, `抓到：72 個整點都有（補 ${sc.wx.filled}）、日出 ${sc.wx.rise}、日落 ${sc.wx.set}（daily 06:28／17:09）`);
  const H = WX.hourly, i = H.time.indexOf("2026-12-08T12:00");
  ok(sc.wx.code === H.weather_code[i] && sc.wx.temp === H.temperature_2m[i], `此刻 12:00：代碼 ${sc.wx.code}、${sc.wx.temp}°C 跟固定檔同一筆`);
  at("2026-12-08", 800);
  const sc2 = await G.look();
  ok(sc2.wx.source === "cache" && wxCalls === calls + 1, "一小時內再開：用快取、不重抓");
  at("2026-12-09", 720);
  const sc3 = await G.look();
  ok(sc3.wx.source === "live" && wxCalls === calls + 2, "換日：重抓");
}

console.log("13 私密模式（寫不進去）照玩");
{
  await fresh(null, { readOnly: true });
  let err = null, r = null;
  try {
    const { s } = await nextWaiting();
    r = playOut(s.uid, "bronze").r;
  } catch (e) { err = e; }
  ok(!err && r && r.done && G.status().saved === false && LS().m.size === 0, `照玩（${r && r.result}），只是不記（saved=${G.status().saved}，localStorage 空的）`);
}

// ───────────── 三、11 ─────────────
const settle = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0)); };
const BEET = "music:beethoven-op67";
const PAPER = (key, title = "測試曲名") => (d) => ({ column: "music", date: d, title, topic_key: key });

/** 從 from 起一天一天在 20:00（夜）打開，直到那一晚有原本就有的動靜；回 { sc, date }。 */
async function nightWithStirs(from, limit = 60, more = false) {
  const nb = (sc) => sc.stirs.filter((x) => x.kind === "base").length;
  for (let k = 0; k < (more ? 400 : limit); k++) {
    const date = addDays(from, k);
    if (more) { // 要一晚：20:00 已經有、20:15 還沒多、23:30 前又陸續來一處（2026-12-15 起動靜陸續來）。先在存檔副本上看過再還原
      const snap = LS().getItem(K.save);
      const ids = (sc) => sc.stirs.filter((x) => x.kind === "base").map((x) => x.uid);
      at(date, 1200); const u1 = ids(await G.look());
      at(date, 1215); const u2 = ids(await G.look());
      at(date, 1410); const u3 = ids(await G.look());
      if (snap == null) LS().removeItem(K.save); else LS().setItem(K.save, snap);
      await reopen();
      if (!(u1.length > 0 && u2.every((u) => u1.includes(u)) && u3.some((u) => !u1.includes(u)))) continue; // 20:15 沒有新來的、23:30 前有新來的（照 uid 比：前面的可能滿四小時走了）
    }
    at(date, 1200);
    const sc = await G.look();
    if (sc.stirs.some((x) => x.kind === "base")) return { sc, date };
  }
  throw new Error("找不到有動靜的夜");
}

console.log("14 今日曲目：報紙還沒到先保留、到了才招、對不上由音叉一線回應、晚到不換已存的");
{
  // a. 報紙 404：這一晚沒有曲子招來的、也沒有音叉頂上去；「曲子那一處」沒用掉
  await fresh("test-dev-0014");
  paper = () => null;
  const calls0 = muCalls;
  const a = await nightWithStirs("2026-12-01", 60, true);
  await settle();
  ok(a.sc.music.state === "wait" && a.sc.stirs.every((x) => !x.music && !x.fork && x.tune === null) && raw().state.today.music === false && muCalls > calls0,
    `${a.date} 夜：報紙 404（state ${a.sc.music.state}），${a.sc.stirs.length} 處都不是曲子／音叉，today.music 仍是 false（保留）`);
  const n404 = muCalls;
  at(a.date, 1205); await G.look(); await settle();
  ok(muCalls === n404, "抓不到以後 5 分鐘內不再試");
  const before = sig(a.sc.stirs);
  // b. 同一晚報紙到了：已存的不換；之後新多出來的那一處由曲子招來
  paper = PAPER(BEET, "貝多芬《第五號交響曲》");
  await reopen(); // 重開 app（記憶體裡「剛失敗」的紀錄清掉）
  at(a.date, 1210);
  const b1 = await G.look();
  await settle();
  const b2 = await G.look();
  ok(onlyOld(b2.stirs, a.sc.stirs) && before === sig(a.sc.stirs) && b2.music.state === "match" && b2.music.comp === "beethoven" && b2.music.title === "貝多芬《第五號交響曲》" && raw().state.today.music === false,
    `報紙後來抓到了（${b1.music.state}→${b2.music.state}／${b2.music.comp}）：已存的 ${b2.stirs.length} 處一處都沒換，曲子那一處還留著`);
  ok(JSON.parse(LS().getItem(K.music))[a.date].key === BEET, `快取 rm.bailing.music[${a.date}] 記下 topic_key 與曲名`);
  // 同一晚之後又陸續來了一處（a 挑的那一晚 20:15 以後、23:30 以前一定還有）
  await reopen();
  let b3 = null, neu = [];
  for (let t = 1220; t <= 1410 && !neu.length; t += 5) {
    at(a.date, t);
    b3 = await G.look();
    neu = b3.stirs.filter((x) => !a.sc.stirs.some((y) => y.uid === x.uid));
  }
  const f = neu[0];
  const Wd = G.world();
  ok(unchanged(b3.stirs, a.sc.stirs) && raw().state.today.music === true && f
    && (f.music ? !f.fork && f.tune && f.tune.key === BEET && f.tune.comp === "beethoven" && Wd.byId[f.id].music.includes("beethoven")
      : f.tier === "rare" && !Wd.sp.some((o) => o.rarity === "rare" && o.music.includes("beethoven"))),
    `新多出的第一處 ${f && f.id}（${f && f.tier}）：${f && f.music ? "曲子招來（tune " + f.tune.key + "）" : "那一級沒有貝多芬的樂靈，照常抽"}；曲子那一處用掉了`);
  ok(neu.slice(1).every((x) => !x.music), "同一晚只有一處是曲子招來的");
  // c. 離線重開：用快取，不再抓
  net = false;
  const c0 = muCalls;
  await reopen();
  at(a.date, 1230);
  const c1 = await G.look();
  ok(c1.music.state === "match" && c1.music.source === "paper" && G.music().key === BEET && muCalls === c0, `沒網路重開：曲子照快取（${c1.music.comp}），沒有再抓`);
  net = true;
}

console.log("14b 對不上的曲子由音叉一線回應；抓取中先保留；__blMusic 覆寫");
{
  await fresh("test-dev-0015");
  paper = PAPER("music:nobody-op1");
  // 先在白天開一次，讓報紙抓進來（07:30 以後）
  at("2026-12-01", 600); await G.look(); await settle();
  let fork = null;
  for (let k = 0; k < 30 && !fork; k++) {
    const date = addDays("2026-12-01", k);
    at(date, 600); await G.look(); await settle(); // 那一天白天先開
    at(date, 1200);
    const sc = await G.look();
    if (sc.stirs.some((x) => x.music)) fork = { sc, date };
  }
  const fb = G.world().R.music.fallback;
  const f0 = fork.sc.stirs.find((x) => x.music); // 2026-12-15 起：夜裡那一晚第一場的第一隻（不管是白天就來了、夜裡才看到）
  ok(fork.sc.music.state === "fork" && f0.music && f0.fork && fb.includes(f0.id) && f0.tune && f0.tune.key === "music:nobody-op1" && f0.tune.comp === null,
    `${fork.date} 夜：報紙到了但沒有作曲家對得上（state fork）→ 第一處由音叉一線回應：${f0.id}（music ${f0.music}、fork ${f0.fork}）`);
  ok(fork.sc.stirs.filter((x) => x.music).length === 1, "音叉只回應一處");
  const m = G.meet(f0.uid);
  ok(m && m.music && m.fork && m.tune.key === "music:nobody-op1", "meet() 也帶 music／fork／tune（畫面分得出曲子招來與音叉）");
  G.leave(f0.uid);
  // 抓取中（報紙晚到）：開的那一刻還沒到 → 保留；到了不換已存的
  await fresh("test-dev-0016");
  paper = PAPER(BEET);
  let release; paperGate = new Promise((r) => { release = r; });
  const g = await nightWithStirs("2026-12-01");
  const gs = sig(g.sc.stirs);
  ok(g.sc.music.state === "wait" && g.sc.music.pending === true && g.sc.stirs.every((x) => !x.music) && raw().state.today.music === false,
    `${g.date} 夜：報紙還在抓（pending）→ ${g.sc.stirs.length} 處照一般抽，曲子那一處保留`);
  release(); paperGate = null; await settle();
  at(g.date, 1215);
  const g2 = await G.look();
  ok(g2.music.state === "match" && unchanged(g2.stirs, g.sc.stirs) && gs === sig(g.sc.stirs), "抓到以後重看：曲子到了（match），已存的一處都沒換");
  // __blMusic：覆寫今天的 topic_key（不抓網路）
  await fresh("test-dev-0017");
  paper = () => { throw new Error("不該抓"); };
  window.__blMusic = "music:nobody-op9";
  const c0 = muCalls;
  const o = await nightWithStirs("2026-12-01");
  const o0 = o.sc.stirs.find((x) => x.music);
  ok(muCalls === c0 && o.sc.music.source === "override" && o.sc.music.state === "fork" && o0.fork && o0.tune.key === "music:nobody-op9",
    `__blMusic="music:nobody-op9"：沒有抓報紙，當今天的曲子（${o.sc.music.state}），${o0.id} 由音叉回應`);
  window.__blMusic = BEET;
  ok(G.music().state === "match" && G.music().comp === "beethoven" && G.music().source === "override", "__blMusic 換成貝多芬：music() 立刻照新的（之後新抽的才用）");
  ok(unchanged((await G.look()).stirs, o.sc.stirs), "覆寫換了，已存的不換");
}

console.log("14c 報紙 07:30 才出刊：那天的晨不去抓");
{
  paper = PAPER(BEET);
  await fresh("test-dev-0023");
  await settle();
  const c0 = muCalls;
  at("2026-12-15", 420); await G.look(); await settle();
  ok(muCalls === c0 && G.music().date === "2026-12-15" && G.music().state === "wait", "12-15 07:00（晨，遊戲日期 12-15）：沒去抓報紙");
  at("2026-12-15", 455); await G.look(); await settle();
  ok(muCalls === c0 + 1 && G.music().state === "match", "07:35：抓了一次，今日曲目到了");
  at("2026-12-16", 120); await G.look(); await settle();
  ok(muCalls === c0 + 1 && G.music().date === "2026-12-15" && G.music().state === "match", "12-16 02:00（屬於 12-15 的夜）：用 12-15 的報紙（快取，不再抓）");
}

console.log("15 遷徙日");
{
  await fresh("test-dev-0018");
  at("2026-12-08", 720);
  const m1 = G.migration();
  ok(m1.today === false && m1.next === "2026-12-22" && m1.days.length === 4, `12-08 不是遷徙日，下一個 ${m1.next}`);
  at("2026-12-22", 720);
  ok(G.migration().today && !G.migration().forced && G.migration().next === "2027-03-20", "12-22 是（真的），下一個 2027-03-20");
  at("2026-12-08", 720);
  const plain = (await G.look()).stirs.filter((x) => x.kind === "base").length;
  await fresh("test-dev-0018");
  at("2026-12-08", 720);
  window.__blMig = true;
  const sc = await G.look();
  const base = raw().slots[`${sc.date}|${sc.slot}`].stirs.filter((x) => x.kind === "base").length;
  ok(G.migration().today && G.migration().forced && sc.mig === true && base >= plain && base > 0, `__blMig=true：今天當遷徙日（forced），第一次打開來了 ${base} 隻（同一支手機不是遷徙日 ${plain} 隻；遷徙日來得快 1.5 倍）`);
  delete window.__blMig;
  ok(G.migration().today === false, "拿掉 __blMig 回到真的");
}

console.log("16 學會委託信");
{
  await fresh("test-dev-0019");
  cursor = 0;
  await grant({ gold: 40 });
  at("2026-12-08", 720);
  const L = G.letter();
  const data = JSON.parse(SPECIES);
  ok(L.week === 49 && L.id === "l49" && L.text === data.letters[48].text && L.done === false && L.reward === "gold" && L.society && L.society.zh,
    `12-08 第 ${L.week} 週：${L.id}，信文照 species.json，寄信的是 ${L.society.zh}，還沒完成`);
  window.__blLetter = { done: true };
  const r = await catchOne("fuenfton1");
  const ld = r.fx.find((e) => e.t === "letter_done");
  const gg = r.fx.find((e) => e.t === "gold_got" && e.src === "letter");
  ok(ld && ld.id === "l49" && ld.week === 49 && ld.text === L.text && ld.reward === "gold" && gg, `__blLetter={done:true}：收到就達成，fx letter_done（第 ${ld && ld.week} 週、信文、reward gold）＋gold_got(letter)`);
  await reopen();
  const L2 = G.letter();
  ok(L2.done === true && L2.id === ld.id, `重開還記得：${L2.id} 已完成`);
  const r2 = await catchOne("fuenfton1");
  ok(!r2.fx.some((e) => e.t === "letter_done"), "同一個 __blLetter 物件不再用第二次、已完成的信不再給");
}

console.log("17 琥珀：撿到就送學會、到期復原");
{
  await fresh("test-dev-0020");
  cursor = 0;
  window.__blAmber = { revive: true }; // 沒有在學會的琥珀：不用掉
  const { s, date } = await nextWaiting();
  ok(G.amber().pending.length === 0 && G.amber().revived.length === 0, "一開始：學會裡沒有琥珀");
  window.__blAmber = { find: true };
  const { r } = playOut(s.uid, "bronze");
  const af = r.fx.find((e) => e.t === "amber_found");
  const A1 = G.amber();
  ok(af && A1.pending.length === 1 && A1.pending[0].due === af.date && A1.pending[0].days === 3 && A1.reviveDays === 3,
    `__blAmber={find:true}：這次遭遇撿到琥珀（${r.result}），送去學會，${af && af.date} 復原（還有 ${A1.pending[0] && A1.pending[0].days} 天）`);
  await reopen();
  ok(G.amber().pending.length === 1, "重開還在學會");
  window.__blAmber = { revive: true };
  at(date, 1439);
  const sc = await G.look();
  const nw = sc.fx.find((e) => e.t === "new" && e.via === "amber");
  const A2 = G.amber();
  ok(nw && A2.pending.length === 0 && A2.revived.length === 1 && A2.revived[0].id === nw.id && A2.today.length === 1 && A2.kinds.find((k) => k.id === nw.id).got,
    `__blAmber={revive:true}：下一次 look() 馬上復原成 ${nw && nw.id}（look().fx 有 new via amber；amber().revived／today 有牠）`);
  // 真的到期：放一塊三天後到期的，跳到那天第一次打開
  const sv = raw(); const n0 = sv.state.today.n; sv.state.amber = [n0 + 3]; LS().setItem(K.save, JSON.stringify(sv));
  await reopen();
  ok(G.amber().pending[0].due === addDays(sv.state.today.date, 3), `學會說 ${G.amber().pending[0].due} 復原`);
  at(addDays(sv.state.today.date, 3), 720);
  const sc3 = await G.look();
  const nw3 = sc3.fx.find((e) => e.t === "new" && e.via === "amber");
  ok(nw3 && nw3.id !== nw.id && G.amber().pending.length === 0 && G.amber().revived.length === 2, `到那天第一次打開就復原成 ${nw3 && nw3.id}（照 world.js beginDay，沒收過的優先）`);
}

console.log("18 傳說與追蹤");
{
  await fresh("test-dev-0021");
  cursor = 8; // 從 12-09 07:00 往後找（2026-12-15 起時間倒回去不會來新的：要在下面先打開的 12-08 20:00 之後）
  at("2026-12-08", 1200);
  await G.look();
  const Ls = G.legends();
  const by = Object.fromEntries(Ls.map((x) => [x.id, x]));
  ok(Ls.length === N_LEGEND && Ls.every((x) => x.meets === 0 && x.traces === 0 && x.nextIdx === 0 && x.nextP === 0.2 && !("sure" in x)), `${N_LEGEND} 隻（species.json 數的），都還沒遇過：下次 20%；沒有「必收」欄`);
  ok(by.einhorn.kind === "date" && by.einhorn.next.date === "2026-12-24" && by.einhorn.open.length === 0, `平安夜獨角獸：今天不開，下一次 ${by.einhorn.next.date}（${by.einhorn.next.slots}）`);
  ok(by.sternschnuppe.next.date === "2026-12-13" && by.alraune.next.date === "2026-12-21" && by.pummerin.next.date === "2026-12-31" && by.goldhahn.next.date === "2027-03-28",
    `流星螢 ${by.sternschnuppe.next.date}、曼德拉草王 ${by.alraune.next.date}、普默林 ${by.pummerin.next.date}、金雞（復活節）${by.goldhahn.next.date}`);
  ok(by.schwan.kind === "moon" && by.schwan.next && by.sternfalter.next && by.frostwolf.kind === "weather" && by.frostwolf.next === null && by.leviathan.next === null,
    `滿月鵝下一次 ${by.schwan.next.date}、新月星蛾 ${by.sternfalter.next.date}（月相算得出）；看天氣的（寒流、豪雨）不給下一次`);
  window.__blMoon = 14.8;
  ok(G.legends().find((x) => x.id === "schwan").open.includes("night"), "__blMoon=14.8（滿月）：滿月鵝的窗口今天開（夜）");
  delete window.__blMoon;
  let fled = 0;
  for (let k = 0; k < 20 && fled < 2; k++) {
    window.__blForce = { id: "frostwolf" };
    const { s } = await nextWaiting();
    const { r } = playOut(s.uid, "bronze");
    if (r.fled) fled++;
    else if (r.caught) break;
  }
  const fw = G.legends().find((x) => x.id === "frostwolf");
  ok(fw.meets >= fled && fw.meets >= 1 && fw.traces === fled && fw.nextIdx === Math.min(fled, 2) && fw.nextP === [0.2, 0.35, 0.5][Math.min(fled, 2)] && !("sure" in fw),
    `北風霜狼：遇過 ${fw.meets} 次、蹤跡 ${fw.traces}、下次第 ${fw.nextIdx} 格 ${fw.nextP}`);
  await reopen();
  ok(G.legends().find((x) => x.id === "frostwolf").meets === fw.meets, "遇過幾次存在存檔裡（重開還在）");
}

console.log("19 天象：月相、頭頂的星座、星夜獸");
{
  await fresh("test-dev-0022");
  at("2026-12-09", 30); // 12-08 的夜，00:30
  const k1 = G.sky();
  const ori = k1.stars.find((x) => x.key === "Ori");
  ok(k1.stars.length === Object.keys(SP.stars).length && k1.night && ori.up && ori.alt >= k1.minAlt && k1.up.includes("Ori"), `12-09 00:30：獵戶座 ${ori.alt}° 在頭頂；頭頂的：${k1.up.join("、")}`);
  const hund = k1.astra.find((x) => x.id === "hund3");
  ok(hund && hund.star === "Ori" && hund.up === true && hund.starZh === "獵戶座", `獵戶星犬：星座在頭頂（此刻出得來 ${hund.now}，還看季節天氣）`);
  at("2026-12-08", 720);
  const k2 = G.sky();
  ok(!k2.stars.find((x) => x.key === "Ori").up && !k2.astra.find((x) => x.id === "hund3").now, `12-08 中午：獵戶座 ${k2.stars.find((x) => x.key === "Ori").alt}°，獵戶星犬出不來`);
  ok(typeof k2.moon.age === "number" && k2.moon.name && k2.moon.lit >= 0 && k2.moon.lit <= 1, `12-08 月齡 ${k2.moon.age} 天：${k2.moon.name}（亮 ${k2.moon.lit}）`);
  window.__blMoon = 14.8;
  const k3 = G.sky();
  ok(k3.moon.full && k3.moon.phase === "full" && k3.moon.name === "滿月" && k3.moonKin.find((x) => x.id === "eule3").ok && !k3.moonKin.find((x) => x.id === "schwarze_katze").ok,
    "__blMoon=14.8：滿月；滿月大梟的月相對了、新月黑貓不對");
  window.__blMoon = 0.5;
  const k4 = G.sky();
  ok(k4.moon.new && k4.moon.name === "新月" && k4.moonKin.find((x) => x.id === "schwarze_katze").ok, "__blMoon=0.5：新月；新月黑貓的月相對了");
  window.__blMoon = 4;
  const k5 = G.sky();
  ok(k5.moon.name === "眉月" && k5.moonKin.find((x) => x.id === "eule2").ok && k5.moonKin.find((x) => x.id === "eule2").form === "waxing", "__blMoon=4：眉月；弦月梟出得來的月相、形態上弦");
  delete window.__blMoon;
}

console.log("20 水池圖鑑與夥伴（三、12）：隨行、蛋、套組族印、存檔（溫室不住生靈，社長 12-09 22:5x）");
{
  await fresh("test-dev-0031");
  at("2026-12-08", 720);
  const h0 = G.house();
  ok(h0.party.length === 0 && h0.eggs.length === 0 && h0.sets.length === N_SETS && h0.seals.length === N_FAM && !("residents" in h0) && !("stray" in h0), `新玩家：沒人隨行、沒蛋；${N_SETS} 套組、${N_FAM} 族印（species.json 數的）；沒有住民與溜出`);
  ok(typeof G.stray === "undefined" && typeof G.strayBack === "undefined", "溜出溫室拿掉了（沒有 stray／strayBack）");
  window.__blGrant = { ids: ["fuenfton1", "frosch2", "eule3", "nacht2", "molch2"], eggs: [1, 4] };
  const h1 = G.house();
  ok(G.dex("frosch2").got && G.dex("frosch2").rep && h1.eggs.map((e) => e.n).join() === "4,1", "__blGrant：五種收到（圖鑑有代表那一隻）、兩顆蛋（經歷多的排前面：再一次遭遇就孵）");
  ok(G.house().eggs.length === 2, "__blGrant 同一個物件只用一次");
  const set = G.setParty(["frosch2", "eule3", "frosch2", "hund3", "fuenfton1", "nacht2"]);
  ok(set.join() === "frosch2,eule3,fuenfton1", `setParty：去重、只留收到過的、最多三隻 → ${set.join("、")}`);
  const st = JSON.parse(LS().getItem(K.save));
  ok(st.house.party.join() === set.join() && st.state.party.join() === set.map((id) => { const x = G.species(id); return x.skill === "soothe" ? `soothe:${x.family}` : x.skill; }).join(), `存檔：house.party 與 state.party（專長，安撫帶族 ${st.state.party.join("、")}）一起存`);
  G.reload(); await G.ready();
  ok(G.party().join() === set.join() && G.house().party.join() === set.join(), "重開讀回同樣三隻隨行");
  ok(G.setParty([]).length === 0 && JSON.parse(LS().getItem(K.save)).state.party.length === 0, "setParty([])：不帶了，專長也清掉");
  ok(Array.isArray(G.eggs()) && G.eggs().every((e) => e.need === G.speciesData().rules.eggs.hatchAfterEncounters), "eggs()：每顆蛋經歷幾次、要幾次");
}

console.log("21 傳說便條（G.legendWeek，社長 12-11 勾選觀測鏡便條）：今天起七天、只列還有機會的、中過的那一片不列");
{
  await fresh("test-dev-0032");
  const fmt = () => G.legendWeek().map((x) => `${x.window}:${x.days.map((d) => d.date.slice(5) + "/" + d.slots.join("+")).join(",")}`).join(" ");
  at("2026-12-11", 13 * 60); await G.look();
  const w0 = G.legendWeek();
  ok(fmt().includes("meteor:12-13/night,12-14/night") && w0.every((x) => x.line && !/[a-z]/i.test(x.line)), `12-11 白天：流星雨 12/13、12/14 夜兩夜併成一段；出沒句是中文、不寫名字 → ${fmt()}`);
  ok(!fmt().includes("solstice") && !fmt().includes("fullMoon"), "七天以外（冬至 12/21、滿月 12/23）不列");
  // 2026-12-15 起傳說每天擲一次（今天第一次 look() 擲）：先佈置成「12-13 已經擲過、沒中」，再佈置「擲中、還沒來」
  const n13 = Math.round(Date.UTC(2026, 11, 13) / 864e5), met = G.legends().find((l) => l.window === "meteor").id;
  { const sv = raw(); sv.state.legend.day = n13; sv.state.legend.lastQ[met] = n13; LS().setItem(K.save, JSON.stringify(sv)); await reopen(); }
  at("2026-12-13", 21 * 60); await G.look();
  ok(fmt().includes("meteor:12-14/night") && !fmt().includes("12-13/night"), `12-13 夜裡打開過、今天擲過沒中：只剩 12/14 → ${fmt()}`);
  { const sv = raw(); sv.state.legend.hit[met] = true; sv.state.legend.pend = [{ id: met, at: n13 * 1440 + 23 * 60, until: n13 * 1440 + 1800 }]; LS().setItem(K.save, JSON.stringify(sv)); await reopen(); }
  ok(fmt().includes("meteor:12-13/night") && !fmt().includes("12-14"), `擲中、還沒來（23:00 才來）：列今晚，這一片的 12/14 不再列 → ${fmt()}`);
  { const sv = raw(); sv.state.legend.hit[met] = false; sv.state.legend.pend = []; LS().setItem(K.save, JSON.stringify(sv)); await reopen(); }
  at("2026-12-14", 60); await G.look();
  ok(G.clock().date === "2026-12-13" && fmt().includes("meteor:12-14/night"), "12-14 凌晨一點還算 12-13 的夜（遊戲日期）");
  at("2026-12-18", 10 * 60); await G.look();
  ok(/solstice:12-21\/night,12-22\/night/.test(fmt()) && /christmasEve:12-24\/dusk\+night/.test(fmt()), `12-18：冬至兩夜、平安夜（第七天為止） → ${fmt()}`);
  const ws = G.legendWeek().map((x) => x.days[0].date + x.days[0].slots[0]);
  ok(ws.every((v, i) => i === 0 || ws[i - 1].slice(0, 10) <= v.slice(0, 10)), "照第一個時候排");
  // 中過的那一片不列：把平安夜當成這一片已經現身過
  const sv = JSON.parse(LS().getItem(K.save));
  const xmas = G.legends().find((l) => l.window === "christmasEve").id;
  sv.state.legend.hit[xmas] = true; sv.state.legend.lastQ[xmas] = Math.round(Date.UTC(2026, 11, 24) / 864e5);
  LS().setItem(K.save, JSON.stringify(sv)); await reopen();
  at("2026-12-24", 21 * 60); await G.look();
  ok(!fmt().includes("christmasEve"), `平安夜黃昏已經現身過：同一片（當夜、隔天清晨）不再列 → ${fmt()}`);
  // 圖鑑傳說星曆用 legends().run：跟便條同一套規矩，便條上有的那一段＝run；中過的平安夜，run 跳到明年
  const agree = () => {
    const wk = G.legendWeek(), bad = [];
    for (const lg of G.legends()) {
      const seg = wk.find((x) => x.id === lg.id), end = addD(G.clock().date, 7);
      const inWk = (lg.run || []).filter((x) => x.date < end); // 便條只看七天；星曆那一片可能跨出第七天
      if (seg && JSON.stringify(seg.days) !== JSON.stringify(inWk)) bad.push(`${lg.window}:便條${JSON.stringify(seg.days)}≠星曆${JSON.stringify(inWk)}`);
      if (!seg && inWk.length) bad.push(`${lg.window}:便條沒有、星曆在七天內 ${inWk[0].date}`);
    }
    return bad;
  };
  const addD = (d, k) => new Date(Date.parse(d + "T00:00:00Z") + k * 864e5).toISOString().slice(0, 10);
  const xr = G.legends().find((l) => l.id === xmas).run;
  ok(xr && xr[0].date === "2027-12-24", `星曆：平安夜這一片已經現身過，下一次跳到明年 → ${JSON.stringify(xr && xr[0])}`);
  const allBad = [];
  for (const [d, t] of [["2026-12-24", 21 * 60], ["2026-12-11", 13 * 60], ["2026-12-13", 21 * 60], ["2026-12-18", 10 * 60], ["2026-12-31", 7 * 60]]) {
    at(d, t); await G.look(); allBad.push(...agree().map((x) => `${d}：${x}`));
  }
  ok(allBad.length === 0, `五個時刻，便條與星曆說的下一次都一樣${allBad.length ? "；不合：" + allBad.slice(0, 3).join("；") : ""}`);

  // 寫法（G.legendWhen，便條與星曆共用）
  const W1 = (d) => G.legendWhen(d), W2 = (d, t) => G.legendWhen(d, t);
  const cases = [
    [W1([{ date: "2026-12-13", slots: ["night"] }, { date: "2026-12-14", slots: ["night"] }]), "12/13（日）、12/14（一）夜裡"],
    [W2([{ date: "2026-12-13", slots: ["night"] }, { date: "2026-12-14", slots: ["night"] }], "2026-12-13"), "今天、明天夜裡"],
    [W1([{ date: "2026-12-24", slots: ["dusk", "night"] }, { date: "2026-12-25", slots: ["dawn"] }]), "12/24（四）黃昏到12/25（五）清晨"],
    [W1(["2027-03-19", "2027-03-20", "2027-03-21", "2027-03-22"].map((date) => ({ date, slots: ["dawn", "dusk"] }))), "3/19（五）～3/22（一）清晨和黃昏"],
    [W1([{ date: "2026-12-23", slots: ["night"] }, { date: "2026-12-24", slots: ["night"] }, { date: "2026-12-25", slots: ["night"] }]), "12/23（三）～12/25（五）夜裡"],
  ];
  const wrong = cases.filter(([got, want]) => got !== want).map(([got, want]) => `「${got}」應為「${want}」`);
  ok(wrong.length === 0, `寫法五種都對（流星雨、今天明天、平安夜跨夜、春分四天兩個時辰、滿月三夜）${wrong.length ? "；" + wrong.join("；") : ""}`);
}

// ───────────── 動靜陸續來（2026-12-15）：推播釘子與留下來的那一隻不重給 ─────────────
{
  console.log("\n動靜陸續來 × 推播釘子（2026-12-15 待四小時起：還沒來的不提早給；來了給的就是釘的那一隻；滿四小時就走）");
  const D = "2026-12-08", D1 = "2026-12-09", BEGIN = { day: 600, dusk: 985, night: 1075 };
  const sigOne = (x) => JSON.stringify([x.key, x.id, x.tier, x.shiny, x.size, x.form, x.habitat, x.temper]);
  const dayBase = Math.round(Date.UTC(2026, 11, 8) / 864e5) * 1440;
  let tried = 0, early = 0, wrong = 0, dup = 0;
  for (let k = 0; k < 400 && tried < 3; k++) {
    await fresh("carrypin" + k);
    at(D, 400); await G.look();
    await G.pushPlan();
    const pins = raw().pins?.slots || {};
    const sl = Object.keys(pins).find((x) => BEGIN[x] && pins[x].recs.some((r) => !r.legend && /^a\d/.test(r.key) && r.at > dayBase + BEGIN[x]));
    if (!sl) continue;
    const want = pins[sl].recs.filter((r) => !r.legend && /^a\d/.test(r.key) && r.at > dayBase + BEGIN[sl]); // 那個時辰開頭還沒來的
    tried++;
    at(D, BEGIN[sl]); await G.look();
    const keys0 = Object.values(raw().slots).flatMap((r) => r.stirs.map((x) => x.key));
    early += want.filter((r) => keys0.includes(r.key)).length;
    for (const w of want) { // 牠來了以後、還在的時候打開
      at(D, Math.min(1439, Math.ceil(w.at - dayBase) + 1)); await G.look();
      const got = Object.values(raw().slots).flatMap((r) => r.stirs).filter((x) => x.key === w.key);
      if (got.length !== 1 || sigOne(got[0]) !== sigOne(w)) wrong++;
    }
    at(D1, 420); await G.look();
    const all = Object.values(raw().slots).flatMap((r) => r.stirs.map((x) => x.key));
    dup += want.filter((r) => all.filter((x) => x === r.key).length !== 1).length;
  }
  ok(tried === 3 && early === 0, `推播釘的那一隻，還沒來就先開了那個時辰：不提早給（試 ${tried} 台、提早給 ${early} 隻）`);
  ok(tried === 3 && wrong === 0 && dup === 0, `牠來了以後打開：給的就是釘的那一隻、只給一次，隔天也不重給（不同 ${wrong} 隻、重給 ${dup} 隻）`);

  // 釘的那一隻當天沒去看、隔天早上才開（離牠來超過四小時）：牠走了，不給
  let tried2 = 0, given2 = 0;
  for (let k = 0; k < 400 && tried2 < 3; k++) {
    await fresh("carrypin2-" + k);
    at(D, 400); await G.look();
    await G.pushPlan();
    const pins = raw().pins?.slots || {};
    const recs = Object.values(pins).flatMap((p) => p.recs).filter((r) => !r.legend && Number.isFinite(r.at) && r.at < dayBase + 1440 + 420 - 240);
    if (!recs.length) continue;
    tried2++;
    at(D1, 420); const sc = await G.look();
    given2 += recs.filter((r) => sc.stirs.some((x) => x.key === r.key) || Object.values(raw().slots).some((q) => q.stirs.some((x) => x.key === r.key))).length;
  }
  ok(tried2 === 3 && given2 === 0, `釘的那一隻當天沒去看、隔天早上才開：牠來了超過四小時，走了，不給（試 ${tried2} 台、給了 ${given2} 隻）`);

  // 新版的釘子 key（a3.1、w20795.420.0）載入時不動；底下兩段是舊版釘子
  const sid = Object.values((await (async () => { await fresh("sidpick"); return G.world(); })()).byId).find((o) => o.rarity === "common").id;
  // 2026-12-15 前算好的釘子：天氣一變那一處的 key 是 \`${時辰}:${編號}\`，載入時換成 \`${時辰}:w0\`
  await fresh("oldwxpin");
  at(D, 400); await G.look();
  const sv = raw();
  sv.pins = { date: D, slots: { dusk: { recs: [{ key: "dusk:2", i: 2, kind: "weather", id: "x", status: "wait", date: D }] } } };
  LS().setItem(K.save, JSON.stringify(sv));
  await reopen();
  at(D, 410); await G.look();
  ok(raw().pins?.slots?.dusk?.recs?.[0]?.key === "dusk:w0", "舊版算好的天氣一變釘子，載入後 key 換成 dusk:w0");

  // 舊版已經開過那個時辰、天氣那一處用舊 key 給了：釘子照留舊 key，上線後同一時辰再開不再放第二隻
  await fresh("oldwxpin2");
  at(D, 400); await G.look();
  const sv2 = raw();
  const old = { key: "dusk:2", i: 2, kind: "weather", id: sid, tier: "common", status: "wait", date: D };
  sv2.pins = { date: D, slots: { dusk: { recs: [{ ...old }] } } };
  sv2.slots[`${D}|dusk`] = { date: D, slot: "dusk", at: 1000, wc: 1, stirs: [{ ...old }] };
  sv2.state.today.done.dusk = true;
  LS().setItem(K.save, JSON.stringify(sv2));
  await reopen();
  at(D, 1050); await G.look();
  const r2 = raw().slots[`${D}|dusk`];
  ok(raw().pins?.slots?.dusk?.recs?.[0]?.key === "dusk:2" && r2.stirs.filter((x) => x.key === "dusk:2").length === 1,
    "舊版已給過的天氣那一處，釘子照留舊 key，上線後同一時辰再開不重給");

  // 新版的釘子 key（a3.1、w20795.420.0）載入時不動
  await fresh("newpin");
  at(D, 400); await G.look();
  const sv3 = raw();
  sv3.pins = { date: D, slots: { dusk: { t: 1050, recs: [{ key: "w20795.420.0", i: 0, kind: "weather", id: sid, status: "wait", date: D }, { key: "a3.1", i: 1, kind: "base", id: sid, status: "wait", date: D }] } } };
  LS().setItem(K.save, JSON.stringify(sv3));
  await reopen();
  at(D, 410); await G.look();
  ok(raw().pins.slots.dusk.recs.map((x) => x.key).join() === "w20795.420.0,a3.1", "新版釘子的 key 載入後原樣");
}

// ───────────── 一次遇見最多拋 3 次（rules.catch.maxThrows，2026-12-15） ─────────────
{
  console.log("\n一次遇見最多拋 3 次");
  await fresh("maxthrow");
  cursor = 0;
  let fled3 = 0, over = 0, carried = 0;
  for (let k = 0; k < 30 && fled3 < 2; k++) {
    const { s } = await nextWaiting();
    if (!G.meet(s.uid, { nectar: 0 })) continue;
    let r = G.throwBell(s.uid, { item: "bronze", timing: false }), n = 1;
    if (r.result !== "stay") continue;
    r = G.throwBell(s.uid, { item: "bronze", timing: false }); n++;
    if (r.result !== "stay") continue;
    await reopen(); // 走開、重開 app：拋過幾次記在那一隻的紀錄上
    if (!G.meet(s.uid, { nectar: 0 })) continue;
    r = G.throwBell(s.uid, { item: "bronze", timing: false }); n++;
    carried++;
    if (r.result === "stay") over++;
    if (r.result === "fled") fled3++;
  }
  ok(carried > 0 && over === 0 && fled3 > 0, `拋了兩次、重開 app 再拋第三次：沒收到就走了（${carried} 隻裡 ${fled3} 隻第三拋走掉、${over} 隻還能再拋）`);
}

// ───────────── 舊存檔（120 種時代、上一版「時辰內陸續來」，3131b062 的 game.js 產生的 fixtures） ─────────────
{
  console.log("\n舊存檔：讀進來、開幾次、存回去，收藏與道具一樣不少；上一版留下來的照舊給完");
  const tally = (sv) => ({
    got: Object.keys(sv.state.got), items: sv.state.items, drops: sv.state.drops, traces: sv.state.traces, eggs: sv.state.eggs.length,
    party: (sv.house && sv.house.party) || [], dex: Object.fromEntries(Object.entries(sv.dex || {}).map(([id, e]) => [id, (e.keep || []).length + (e.shiny || []).length])),
  });
  const notLess = (a, b) => {
    const bad = [];
    for (const id of a.got) if (!b.got.includes(id)) bad.push("got:" + id);
    for (const [k, v] of Object.entries(a.items)) if ((b.items[k] ?? 0) < v) bad.push(`items.${k} ${v}→${b.items[k]}`);
    for (const [k, v] of Object.entries(a.drops)) if ((b.drops[k] ?? 0) < v) bad.push(`drops.${k} ${v}→${b.drops[k]}`);
    for (const [k, v] of Object.entries(a.traces)) if ((b.traces[k] ?? 0) < v) bad.push(`traces.${k}`);
    if (b.eggs < a.eggs) bad.push(`eggs ${a.eggs}→${b.eggs}`);
    for (const id of a.party) if (!b.party.includes(id)) bad.push("party:" + id);
    for (const [id, n] of Object.entries(a.dex)) if ((b.dex[id] ?? 0) < n) bad.push(`dex.${id} ${n}→${b.dex[id]}`);
    return bad;
  };
  // app 一打開先算推播（pushPlan，任何一頁），再進溫室打開（look）：兩種先後都走一遍
  for (const [file, opens, label0] of [
    ["old_save_120_sameday.json", [["2026-12-08", 1000], ["2026-12-08", 1100], ["2026-12-08", 1300]], "上線當天、今天已開過（晨、晝）"],
    ["old_save_120_nextday.json", [["2026-12-08", 450], ["2026-12-08", 900], ["2026-12-08", 1250]], "隔天第一次打開（昨晚還有沒來的）"],
  ]) for (const pushFirst of [false, true]) {
    const label = label0 + (pushFirst ? "，先算推播" : "");
    const fx0 = JSON.parse(readFileSync(here + "fixtures/" + file, "utf8"));
    clearOv();
    globalThis.localStorage = new FakeLS();
    for (const [k, v] of Object.entries(fx0.ls)) LS().setItem(k, v);
    const old = JSON.parse(fx0.ls[K.save]), before = tally(old);
    const oldKeys = Object.values(old.slots).flatMap((r) => r.stirs.map((x) => `${r.date}|${x.key}`));
    G.reload(); await G.ready();
    ok(G.status().ready && !G.status().blocked && raw().v === old.v, `${label}：讀得進來（存檔版本 ${old.v} 沒升）`);
    // 上一版留下來、還沒給的（照舊版的 key）：第一次打開一併給（第一次打開都在那幾個開過的時辰結束以後，所以全部都來了）
    const y = old.state.today, carryN = Object.keys(y.done || {}).filter((a) => y.done[a]).reduce((n, a) => n + Math.max(0, (y.n0[a] ?? 0) - (y.given[a] ?? 0)), 0);
    at(...opens[0]);
    if (pushFirst) await G.pushPlan();
    await G.look();
    const s1 = raw();
    const newKeys = Object.values(s1.slots).flatMap((r) => r.stirs.map((x) => `${r.date}|${x.key}`));
    const legacy = newKeys.filter((k) => !oldKeys.includes(k) && /\|(\d{4}-\d\d-\d\d:)?(dawn|day|dusk|night):\d+$/.test(k));
    ok(legacy.length === carryN && new Set(newKeys).size === newKeys.length && !("given" in s1.state.today) && s1.state.arrive && Number.isFinite(s1.state.arrive.last),
      `${label}：第一次打開，上一版還沒給的 ${legacy.length}／${carryN} 隻照舊給（${y.date} ${JSON.stringify(y.given)}）；沒有重複；接上新的時鐘`);
    for (const m of opens.slice(1)) { at(...m); if (pushFirst) await G.pushPlan(); await G.look(); }
    G.reload(); await G.ready();
    const sN = raw(), allKeys = Object.values(sN.slots).flatMap((r) => r.stirs.map((x) => (/^[aw]\d/.test(x.key) ? x.key : `${r.date}|${x.key}`)));
    ok(new Set(allKeys).size === allKeys.length, `${label}：開了 ${opens.length} 次，沒有同一隻給兩次（共 ${allKeys.length} 隻）`);
    const bad = notLess(before, tally(sN));
    ok(bad.length === 0, `${label}：開了 ${opens.length} 次、存回去：收藏、個體、道具、靈露、蹤跡、蛋、隨行一樣不少${bad.length ? "；少了：" + bad.join("、") : ""}`);
  }
}

console.log("研究滿放寬：dex() 的 research 旗子（次數從 rules.research.count 讀；2026-12-15 深夜）");
{
  const C = SP.rules.research.count, pick = (r, forms) => SP.species.find((x) => x.rarity === r && !!(x.forms || []).length === forms);
  const put = async (id, count, seen, extra = {}) => { // 造一個「這一種收到 count 次、遇過 seen 天氣」的存檔
    await fresh("dex-dev-" + id + count + seen.length);
    at(START, 420); await G.look();
    const sv = raw(); const st = sv.state;
    st.count[id] = count; st.got[id] = { n: 1, via: "catch" }; st.seen[id] = seen.slice();
    for (const [k, v] of Object.entries(extra)) st[k] = { ...st[k], ...v };
    LS().setItem(K.save, JSON.stringify(sv)); await reopen();
    return G.dex(id);
  };
  const u = pick("uncommon", false), n = C.uncommon;
  let d = await put(u.id, n, ["clear", "rain"]);
  ok(d.research.count && d.research.weathers && d.research.full && d.view === "plate", `少見（${u.id}）收到 ${n} 次、兩種天氣：count 真、full 真、view plate`);
  d = await put(u.id, n - 1, ["clear", "rain"]);
  ok(!d.research.count && !d.research.full && d.view === "engraving", `少見：收到 ${n - 1} 次：count 假、full 假、view engraving`);
  const c = pick("common", false);
  d = await put(c.id, C.common, ["clear", "rain"]);
  const d2 = await put(c.id, C.common - 1, ["clear", "rain"]);
  ok(d.research.full && !d2.research.count && !d2.research.full, `常見（${c.id}）收到 ${C.common} 次滿、${C.common - 1} 次不滿`);
  const L = SP.species.find((x) => x.rarity === "legendary");
  d = await put(L.id, C.legendary, []);
  ok(d.research.full && d.view === "plate" && d.research.count && d.research.trace === null && d.research.weathers === null && d.research.forms === null,
    `傳說（${L.id}）收到 ${C.legendary} 次、沒有天氣沒有蹤跡：full 真、view plate、trace／weathers／forms 都是 null`);
  d = await put(L.id, C.legendary, ["clear", "rain"], { traces: { [L.id]: 3 } });
  ok(d.research.full && d.research.trace === null, "傳說：有蹤跡也不多出蹤跡那一格（trace 還是 null）");
  const A9 = pick("amber", false);
  d = await put(A9.id, C.amber, []);
  ok(d.research.weathers === null && d.research.full && d.view === "plate", `古生靈（${A9.id}）收到 ${C.amber} 次、沒遇過天氣：weathers null、full 真`);
  d = await put(A9.id, C.amber - 1, []);
  ok(d.research.weathers === null && !d.research.full, `古生靈：收到 ${C.amber - 1} 次不滿`);
}

console.log("G.likelyNow（圖鑑好用_規格 3.8）：純讀——不抽、不寫存檔、不看等著的動靜");
{
  const E = await import("../../assets/bailing/world.js");
  const W0 = E.prepare(JSON.parse(SPECIES)), snap = () => JSON.stringify([...LS().m.entries()]);
  const sigOf = (sc) => sig(sc.stirs);
  const moments = [["2026-12-08", 450], ["2026-12-08", 760], ["2026-12-08", 1100], ["2026-12-09", 1290]];
  let samePure = true, sameLook = true, nList = 0;
  for (const [dt, mi] of moments) {
    await fresh("lk-dev"); at(dt, mi);
    const base = await G.look(); const s0 = sigOf(base);
    await fresh("lk-dev"); at(dt, mi);
    const b4 = snap(); const l1 = G.likelyNow(); const l2 = G.likelyNow(); nList += l1.list.length;
    if (snap() !== b4) samePure = false;               // 整個 localStorage（所有鍵）一個字都沒變
    if (JSON.stringify(l1) !== JSON.stringify(l2)) samePure = false; // 同一刻兩次一樣
    const sc = await G.look();
    if (sigOf(sc) !== s0) sameLook = false;             // 呼叫過 likelyNow 再 look()，結果跟沒呼叫過逐筆一樣
  }
  ok(samePure && nList > 0, `呼叫前後 localStorage 所有鍵不變、同一刻兩次一樣（4 個時刻，共 ${nList} 筆）`);
  ok(sameLook, "先呼叫 likelyNow 再 look()：給出的（key、級、種…）跟沒呼叫過逐筆一樣（4 個時刻）");
  await fresh("lk-dev"); at("2026-12-08", 760);
  const r = G.likelyNow();
  const basic = (o) => (!o.slot.size || o.slot.has(r.slot)) && (!o.season.size || o.season.has(r.season)) && (!o.weather.size || E.wxOk(W0, r.cat, o.weather));
  ok(r.list.every((x) => { const o = W0.byId[x.id]; return o.rarity !== "legendary" && o.rarity !== "amber" && basic(o); }), "沒有傳說、琥珀；每一筆的時辰、季節、天氣都對得上（matchOf）");
  const plain = W0.sp.filter((o) => o.rarity !== "legendary" && o.rarity !== "amber" && basic(o) && !o.star && !o.moon && !o.after && !o.vienna && !o.drawnBy.length);
  ok(plain.length > 0 && plain.every((o) => r.list.some((x) => x.id === o.id)), `沒有星座、月相、雨後、整點、生態鏈限制又對得上的 ${plain.length} 種全在清單裡`);
  ok(r.list.every((x, i) => i === 0 || r.list[i - 1].p >= x.p) && r.list.every((x) => x.p > 0 && x.p < 1), "照 p 由大到小，每個 p 在 0～1 之間");
  const tot = {}; for (const x of r.list) tot[W0.byId[x.id].rarity] = (tot[W0.byId[x.id].rarity] || 0) + x.p;
  ok(Object.entries(tot).every(([t, v]) => v <= SP.rules.tiers[t] + 1e-9 || t === "common"), "每一級的 p 加起來不超過那一級的機率");
  const lk = (cat) => { window.__blWx = cat; return JSON.stringify(G.likelyNow().list); };
  ok(lk("clear") !== lk("rain") && G.likelyNow().cat === "rain", "__blWx 改天氣：清單跟著換");
  // 等著的動靜不洩漏：有動靜在等的存檔 vs 一樣收藏、沒開過的存檔，清單一模一樣
  // 重開以後天氣快取還沒讀（兩邊都照陰天算），所以能比：一邊存檔裡有動靜等著，一邊是沒開過的新手機，收藏一樣
  await fresh("lk-dev"); at("2026-12-08", 760); const sc2 = await G.look();
  const waiting = sc2.stirs.filter((x) => x.status === "wait").length;
  await reopen(); at("2026-12-08", 760); const withStirs = JSON.stringify(G.likelyNow());
  await fresh("lk-dev-other"); at("2026-12-08", 760);
  ok(waiting > 0 && JSON.stringify(G.likelyNow()) === withStirs, `存檔裡有 ${waiting} 隻等著，跟沒開過的新手機（收藏一樣）清單一模一樣——看不出等著的是誰`);
}

console.log(`\n${pass} 過、${fail} 沒過`);
process.exit(fail ? 1 : 0);
