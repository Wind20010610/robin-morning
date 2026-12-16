// 百靈誌規則引擎的確定性單元測（三、5，2026-12-08）。跑法：bun scripts/bailing/world.test.mjs（全過 exit 0）
import { readFileSync } from "node:fs";
import * as E from "../../assets/bailing/world.js";

const here = decodeURIComponent(new URL(".", import.meta.url).pathname);
const D = JSON.parse(readFileSync(here + "../../assets/bailing/species.json", "utf8"));
const W = E.prepare(D);
let fail = 0, pass = 0;
function ok(cond, msg) { if (cond) { pass++; console.log("  ✓ " + msg); } else { fail++; console.log("  ✗ " + msg); } }
const near = (a, b) => Math.abs(a - b) < 1e-9;
const fixed = (v) => ({ random: () => v, int: () => 0, uniform: (a) => a, choice: (x) => x[0] });

const hours = Array.from({ length: 72 }, (_, g) => ({ code: g % 24 >= 15 && g % 24 < 19 ? 61 : 1, temp: 20, precip: 0, visibility: 20000, cape: 0 }));
const mkDay = (date, n) => E.dayWorld(W, { date, n, rise: 370, set: 1050, nextRise: 371, hours, rainDays3: [true, false, false] });

const dateOfN = (n) => new Date(Date.UTC(2026, 1, 1) + (n - 1) * 864e5).toISOString().slice(0, 10); // 第 1 天＝2026-02-01（不是遷徙日的日子）
const dayCache = new Map();
const dayOf = (n) => { if (!dayCache.has(n)) dayCache.set(n, mkDay(dateOfN(n), n)); return dayCache.get(n); };
const fresh = (d) => { const s = E.newState(0); s.got.zucker1 = { n: 0, via: "catch" }; E.beginDay(W, s, d, E.makeCtx(W, d, 450), fixed(0.5), null); return s; };
const openAtT = (s, n, t, dev, mk = {}) => { const d = dayOf(n); if (!s.today || s.today.n !== n) E.beginDay(W, s, d, E.makeCtx(W, d, Math.min(t, 1439)), fixed(0.5), null); return E.openNow(W, s, d, E.makeCtx(W, d, t, mk), dev, dayOf); };
const ents = (o) => [...new Set(o.stirs.map((x) => x.key.replace(/\.\d+$/, "")))];

console.log("1 同一支手機、同一刻打開一樣；不同手機不一樣");
{
  ok(E.slotSeed("dev-a", "2026-12-08", "dusk") === E.slotSeed("dev-a", "2026-12-08", "dusk"), "slotSeed 同輸入同值");
  ok(E.slotSeed("dev-a", "2026-12-08", "dusk") !== E.slotSeed("dev-b", "2026-12-08", "dusk"), "slotSeed 不同手機不同值");
  const roll = (dev, n, t) => {
    const d = dayOf(n), s = fresh(d), ctx = E.makeCtx(W, d, t, { musicKey: "debussy" });
    const o = E.openNow(W, s, d, ctx, dev, dayOf);
    return JSON.stringify([o.stirs.map((x) => x.key), o.stirs.map((x) => E.drawStir(W, s, ctx, E.makeRng(E.stirSeed(dev, d, x)), x))]);
  };
  let same = true, diff = 0;
  for (let n = 1; n <= 28; n++) for (const t of [480, 700, 1050, 1300]) {
    if (roll("dev-a", n, t) !== roll("dev-a", n, t)) same = false;
    if (roll("dev-a", n, t) !== roll("dev-b", n, t)) diff++;
  }
  ok(same, "112 個（日×時刻）兩次重抽：場數、種類、異色、大小全一樣");
  ok(diff > 100, `換一支手機，112 個裡有 ${diff} 個不一樣`);
}

console.log("1c 來的時鐘（2026-12-15，rules.arrive）：平均 meanHours 一場、一直走；只給來了還不到 stayHours 的、最多最新 cap 場");
{
  // 第一次用：當作 firstBackMin 分鐘前開過一次
  let firstOk = true, firstN = 0;
  for (let k = 0; k < 200; k++) {
    const d = dayOf(3), s = fresh(d), T = d.n * 1440 + 700;
    const o = E.openNow(W, s, d, E.makeCtx(W, d, 700), "dev-f" + k, dayOf);
    firstN += ents(o).length;
    if (o.stirs.some((x) => x.at <= 700 - Math.min(W.arr.back, W.arr.stay) || x.at > 700) || s.arrive.last !== T || !(s.arrive.nxt > T)) firstOk = false;
  }
  ok(firstOk, "第一次打開：給的都在此刻往回 min(firstBackMin, stayHours) 之內；時鐘記到此刻、下一場在此刻之後");
  const wantFirst = W.arr.stay / W.arr.meanMin;
  ok(Math.abs(firstN / 200 - wantFirst) < 0.4, `第一次打開平均 ${(firstN / 200).toFixed(2)} 場（只算來了還不到四小時的：${W.arr.stay / 60}÷${W.arr.meanMin / 60}＝${wantFirst.toFixed(2)}）`);
  // 勤開（每 10 分鐘）：一天約 24/meanHours 場時鐘來的；同一刻再開沒有新的；next 在此刻之後
  let clock = 0, wx = 0, groups = 0, animals = 0, againOk = true, nextOk = true, keyOk = true;
  const s = fresh(dayOf(1)), seen = new Set(), days = 60;
  for (let n = 1; n <= days; n++) for (let t = 420; t < 1860; t += 10) {
    const o = openAtT(s, n, t, "dev-c");
    for (const e of ents(o)) { groups++; if (seen.has(e)) keyOk = false; seen.add(e); if (e.startsWith("a")) clock++; else wx++; }
    animals += o.stirs.length;
    if (o.next != null && o.next <= t) nextOk = false;
    if (E.openNow(W, s, dayOf(n), E.makeCtx(W, dayOf(n), t), "dev-c", dayOf).stirs.length) againOk = false;
  }
  const perDay = clock / days, want = 1440 / W.arr.meanMin;
  ok(Math.abs(perDay - want) < 0.9, `每 10 分鐘開一次：時鐘一天來 ${perDay.toFixed(2)} 場（平均 ${W.arr.meanMin / 60} 小時一場＝${want}）`);
  ok(wx > 0 && wx / days < 2.01, `天氣一變多的 ${(wx / days).toFixed(2)} 場／天（測試天氣一天兩次天氣一變，各 ${W.arr.wcP}）`);
  const g = animals / groups, gw = W.arr.group.reduce((a, p, i) => a + p * (i + 1), 0);
  ok(Math.abs(g - gw) < 0.05, `一場平均 ${g.toFixed(3)} 隻（設定 ${gw.toFixed(2)}）`);
  ok(againOk && nextOk && keyOk, "同一刻再開沒有新的；next 一定在此刻之後；每一場只給一次");
  // 隔三天才開：只給來了還不到 stayHours 的（更早的走掉了）；時鐘一直照走、場號連著往下，跟什麼時候打開無關
  let stayOk = true, contOk = true, cNone = 0;
  for (let k = 0; k < 50; k++) {
    const dev = "dev-cap" + k, s2 = fresh(dayOf(5));
    openAtT(s2, 5, 600, dev);
    const kBefore = s2.arrive.k, T = 8 * 1440 + 600;
    const o = openAtT(s2, 8, 600, dev);
    if (o.stirs.some((x) => x.abs <= T - W.arr.stay || x.abs > T) || ents(o).length > W.arr.cap) stayOk = false;
    const bases = ents(o).filter((e) => e.startsWith("a")).map((e) => +e.slice(1));
    if (bases.length && bases[bases.length - 1] !== s2.arrive.k - 1) contOk = false; // 給的是最後來的那幾場
    if (!bases.length) cNone++;
    if (s2.arrive.k - kBefore < 20 || !(s2.arrive.nxt > T) || s2.arrive.nxt - T > 48 * 60) contOk = false; // 三天裡的場照樣走過去（平均約 43 場）
    // 同一支手機、同一條時鐘：中間有沒有多開幾次，第幾場在哪一刻來都一樣
    const s3 = fresh(dayOf(5));
    openAtT(s3, 5, 600, dev);
    for (const [n, t] of [[6, 700], [7, 1300], [7, 1600]]) openAtT(s3, n, t, dev);
    const o3 = openAtT(s3, 8, 600, dev);
    if (JSON.stringify(o3.stirs.map((x) => [x.key, x.abs])) !== JSON.stringify(o.stirs.map((x) => [x.key, x.abs])) || s3.arrive.k !== s2.arrive.k || s3.arrive.nxt !== s2.arrive.nxt) contOk = false;
  }
  ok(stayOk, `隔三天才開：給的都是來了還不到 ${W.arr.stay / 60} 小時的，最多 ${W.arr.cap} 場`);
  ok(contOk, `時鐘一直照走：三天裡的場號照樣往下（${cNone} 台這一刻剛好沒有），中間多開幾次，第幾場在哪一刻來都一樣`);
  // 一次最多給最新的 cap 場（平均間隔調短，四小時裡一定超過 cap 場）
  {
    const D2 = JSON.parse(JSON.stringify(D)); D2.rules.arrive.meanHours = 0.25;
    const W2 = E.prepare(D2);
    let capOk = true, n = 0;
    for (let k = 0; k < 30; k++) {
      const s4 = fresh(dayOf(5)), d = dayOf(5);
      E.openNow(W2, s4, d, E.makeCtx(W2, d, 500), "dev-c2" + k, dayOf);
      const o = E.openNow(W2, s4, d, E.makeCtx(W2, d, 900), "dev-c2" + k, dayOf);
      const es = ents(o), last = es.filter((e) => e.startsWith("a")).map((e) => +e.slice(1));
      n += es.length;
      if (es.length !== W2.arr.cap || !o.left.length || last[last.length - 1] !== s4.arrive.k - 1 || o.left.some((e) => es.includes(e))) capOk = false;
    }
    ok(capOk, `四小時裡來了超過 ${W2.arr.cap} 場：只給最新的 ${W2.arr.cap} 場，其餘算走掉了（left）`);
  }
  // 時間倒回去：什麼都不給，天氣一變也不重擲
  const s3 = fresh(dayOf(2)), a1 = ents(openAtT(s3, 2, 1300, "dev-back"));
  const back = openAtT(s3, 2, 900, "dev-back"), fwd = ents(openAtT(s3, 2, 1310, "dev-back"));
  ok(back.stirs.length === 0 && !fwd.some((e) => a1.includes(e)) && s3.arrive.last === 2 * 1440 + 1310, "時間倒回去打開：什麼都不給；再往前走也不重給、不重擲");
  // 午夜到天亮前：夜屬於傍晚那一天；那一晚第一場的第一隻先看曲子（一晚一次）
  let musicOk = true, mN = 0;
  for (let k = 0; k < 60; k++) {
    const dev = "dev-m" + k, s4 = fresh(dayOf(10));
    openAtT(s4, 10, 1000, dev);
    const o = openAtT(s4, 10, 1440 + 120, dev, { musicKey: "debussy" }); // 隔天 02:00，遊戲日期還是第 10 天
    if (o.slot !== "night") musicOk = false;
    const o2 = openAtT(s4, 10, 1440 + 300, dev, { musicKey: "debussy" });
    const all = [...o.stirs, ...o2.stirs]; // 那一晚看到的第一隻帶曲子，之後不再帶
    if (all.length) { mN++; if (!all[0].music || all.slice(1).some((x) => x.music)) musicOk = false; }
  }
  ok(musicOk && mN > 20, `過午夜的夜（${mN} 支手機有東西）：那一晚看到的第一隻帶曲子，同一晚之後不再帶`);
}

console.log("1d 傳說（2026-12-15）：窗口裡每天擲一次，中了偏早來、待到那個時辰結束；連成一片的中過一次就不再擲");
{
  const D1 = JSON.parse(JSON.stringify(D));
  for (const s of D1.species) if (s.rarity === "legendary") s.chance = 1;
  const W1 = E.prepare(D1);
  const dOf = (date, n) => E.dayWorld(W1, { date, n, rise: 400, set: 1050, nextRise: 401, hours, rainDays3: [true, false, false] });
  const s = E.newState(0), d1 = dOf("2026-12-21", 100), d2 = dOf("2026-12-22", 101);
  const dmap = { 100: d1, 101: d2 }, dof = (n) => dmap[n] || dOf(`2026-12-${n - 79}`, n);
  E.beginDay(W1, s, d1, E.makeCtx(W1, d1, 450), fixed(0.5), null);
  const o0 = E.openNow(W1, s, d1, E.makeCtx(W1, d1, 450), "dev-L", dof);
  const p = s.legend.pend.find((x) => x.id === "alraune");
  const [lo, hi] = E.slotRange(d1, "night");
  ok(!o0.legends.includes("alraune") && p && p.at >= 100 * 1440 + lo && p.at <= 100 * 1440 + Math.min(hi, 1410) && p.until === 100 * 1440 + hi, "冬至那天：擲中、在夜的時辰裡某一刻來（最晚 23:30），待到夜結束；早上打開還沒有牠");
  const tIn = p.at - 100 * 1440 + 1;
  const o1 = E.openNow(W1, s, d1, E.makeCtx(W1, d1, tIn), "dev-L", dof);
  ok(o1.legends.includes("alraune") && !s.legend.pend.some((x) => x.id === "alraune"), "來了以後打開：遇見（只給一次）");
  E.beginDay(W1, s, d2, E.makeCtx(W1, d2, 450), fixed(0.5), null);
  E.openNow(W1, s, d2, E.makeCtx(W1, d2, 450), "dev-L", dof);
  ok(!s.legend.pend.some((x) => x.id === "alraune") && s.legend.hit.alraune, "隔天還在同一片窗口：中過了，不再擲");
  // 沒打開就錯過：擲中的過了那個時辰就走
  const s2 = E.newState(0);
  E.beginDay(W1, s2, d1, E.makeCtx(W1, d1, 450), fixed(0.5), null);
  E.openNow(W1, s2, d1, E.makeCtx(W1, d1, 450), "dev-L2", dof);
  E.beginDay(W1, s2, d2, E.makeCtx(W1, d2, 600), fixed(0.5), null);
  const late = E.openNow(W1, s2, d2, E.makeCtx(W1, d2, 600), "dev-L2", dof);
  ok(!late.legends.includes("alraune") && s2.legend.hit.alraune, "冬至那晚沒打開，隔天早上才開：牠已經走了（擲中就算，這一片不再擲）");
  // 好幾天沒開：沒打開的日子也擲（補擲），種子是裝置＋日期＋傳說 id
  const s3 = E.newState(0); s3.legend.day = 97;
  const asked = new Set();
  E.beginDay(W1, s3, d1, E.makeCtx(W1, d1, 450), fixed(0.5), null);
  E.rollLegends(W1, s3, d1, "dev-L3", (n) => { asked.add(n); return dof(n); });
  ok(s3.legend.day === 100 && asked.has(97) && asked.has(98) && asked.has(99) && !asked.has(96), "上次看到第 97 天、第 100 天才開：第 97 天重看（窗口可能是之後的預報才有）、補擲第 98、99 天（再加今天）");
  // chance 照資料：用正式的 chance，很多支手機在同一天擲，中的比例接近 chance
  const o = W.byId.alraune, N = 2000;
  let hit = 0;
  for (let k = 0; k < N; k++) { const st = E.newState(0); E.rollLegends(W, st, E.dayWorld(W, { date: "2026-12-21", n: 100, rise: 400, set: 1050, nextRise: 401, hours, rainDays3: [false, false, false] }), "dev-c" + k, null); if (st.legend.pend.some((x) => x.id === "alraune")) hit++; }
  ok(Math.abs(hit / N - o.chance) < 0.04, `冬至那天 ${N} 支手機擲 alraune：${(100 * hit / N).toFixed(1)}% 中（chance ${o.chance}）`);
}

console.log("1d2 看天氣的傳說：窗口之後的預報才出現也照擲，一天只擲一次（2026-12-15 審查第 3 項）");
{
  // legwx 的情境：A＝07:30 的預報就有傍晚雷雨；B＝07:30 的預報沒有、18:30 的預報才有。每一支手機擲中與否、來的時刻要一樣
  const mk = (storm) => Array.from({ length: 72 }, (_, g) => ({ code: storm && g % 24 >= 17 ? 95 : 1, temp: 28, precip: storm && g % 24 >= 17 ? 5 : 0, visibility: 20000, cape: storm ? 2000 : 0 }));
  const day = (storm) => E.dayWorld(W, { date: "2026-07-15", n: 100, rise: 320, set: 1130, nextRise: 321, hours: mk(storm), rainDays3: [false, false, false] });
  const fire = W.legends.find((o) => o.window === "summerStorm");
  const dS = day(true), dC = day(false);
  const pendOf = (s) => JSON.stringify(s.legend.pend.filter((x) => x.id === fire.id));
  // 擲出來的那一筆：還在 pend 裡的、或這次打開已經來了（legendWhen）的
  const rec = (s, o) => JSON.stringify([!!s.legend.hit[fire.id], s.legend.pend.find((x) => x.id === fire.id) || (o && o.legendWhen[fire.id] ? { id: fire.id, ...o.legendWhen[fire.id] } : null)]);
  let hitA = 0, diff = 0, twice = 0, pushDiff = 0, back = 0;
  const N = 2000;
  for (let i = 0; i < N; i++) {
    const dev = "lw-" + i;
    const a = E.newState(0); E.beginDay(W, a, dS, E.makeCtx(W, dS, 450), E.makeRng(1), null); E.openNow(W, a, dS, E.makeCtx(W, dS, 450), dev, () => dS);
    const b = E.newState(0); E.beginDay(W, b, dC, E.makeCtx(W, dC, 450), E.makeRng(1), null); E.openNow(W, b, dC, E.makeCtx(W, dC, 450), dev, () => dC);
    if (b.legend.lastQ[fire.id] != null || b.legend.pend.some((x) => x.id === fire.id)) diff++; // 07:30 還沒有窗口：還沒擲
    // 推播：18:30 在存檔副本上先算（看到窗口、擲一次），不動存檔；19:00 真的打開，結果一樣
    const c = E.cloneState(b), oc = E.openNow(W, c, dS, E.makeCtx(W, dS, 1110), dev, () => dS);
    const ob = E.openNow(W, b, dS, E.makeCtx(W, dS, 1140), dev, () => dS);
    if (!!a.legend.hit[fire.id]) hitA++;
    if (rec(a, null) !== rec(b, ob)) diff++;
    if (rec(c, oc) !== rec(b, ob)) pushDiff++;
    // 同一天再開幾次：不再擲（pend 不多一筆、擲過沒中的不會變中）
    const before = pendOf(a) + a.legend.hit[fire.id];
    for (const t of [1200, 1300]) E.openNow(W, a, dS, E.makeCtx(W, dS, t), dev, () => dS);
    if (a.legend.pend.filter((x) => x.id === fire.id).length > 1 || (!a.legend.hit[fire.id] && before.endsWith("true")) || (a.legend.hit[fire.id] && before.endsWith("false"))) twice++;
    // 時間倒回去（前一天）：不擲
    const z = E.cloneState(a), dP = E.dayWorld(W, { date: "2026-07-14", n: 99, rise: 320, set: 1130, nextRise: 321, hours: mk(true), rainDays3: [false, false, false] });
    const lq = z.legend.lastQ[fire.id];
    E.rollLegends(W, z, dP, dev, () => dP);
    if (z.legend.lastQ[fire.id] !== lq) back++;
  }
  ok(Math.abs(hitA / N - fire.chance) < 0.04, `${fire.id}（chance ${fire.chance}）：一早預報就有雷雨，${N} 支手機 ${(100 * hitA / N).toFixed(1)}% 擲中`);
  ok(diff === 0, `預報到傍晚才有雷雨：07:30 那次不擲，18:30 以後窗口出現才擲；每一支手機擲中與否、來的時刻都跟一早就有雷雨一樣（${diff} 支不同）`);
  ok(pushDiff === 0, `推播在存檔副本上先看到窗口、擲一次：跟之後真的打開擲的一樣（${pushDiff} 支不同）`);
  ok(twice === 0, `同一天再開幾次：一隻只擲一次（${twice} 支多擲）`);
  ok(back === 0, `時間倒回去：不擲（${back} 支擲了）`);
}

console.log("1e 舊存檔（2026-12-15 前，上一版的時辰內陸續來）：留下來的照舊給完，之後只走新的時鐘");
{
  const d = dayOf(12), yd = dayOf(11);
  // 今天開過晨、晨抽到 3 處、給了 1 處：此刻（晝）把晨已經來了的那幾處給完
  const s = fresh(d);
  Object.assign(s.today, { done: { dawn: true }, n0: { dawn: 3 }, given: { dawn: 1 }, widx: {}, evDone: [], rolled: {}, prev: null });
  const at = E.arrivals(W, d, "dev-o", "dawn", 3);
  const c = E.legacyCarry(W, s, d, E.makeCtx(W, d, 900), "dev-o");
  ok(c.map((x) => x.key).join() === ["dawn:1", "dawn:2"].filter((k, i) => at[i + 1] <= 900).join() && c.every((x) => x.ctx && x.ctx.slot === "dawn"), `今天開過的晨，之後才來的 ${c.length} 處照舊給（key、來的那一刻照上一版）`);
  ok(!("given" in s.today) && E.legacyCarry(W, s, d, E.makeCtx(W, d, 950), "dev-o").length === 0, "給過就拿掉上一版的欄位，不會再給第二次");
  // 昨天開過夜、夜抽到 2 處、給了 0 處：今天第一次打開全部給
  const s2 = fresh(yd);
  Object.assign(s2.today, { done: { night: true }, n0: { night: 2 }, given: { night: 0 } });
  const c2 = E.legacyCarry(W, s2, d, E.makeCtx(W, d, 450), "dev-o");
  ok(c2.map((x) => x.key).join() === `${yd.date}:night:0,${yd.date}:night:1` && c2.every((x) => x.ctx.t < 0), "昨天開過的夜，之後才來的 2 處，今天第一次打開一併給");
  // 新版的存檔（沒有 given）：沒有要給的
  ok(E.legacyCarry(W, fresh(d), d, E.makeCtx(W, d, 900), "dev-o").length === 0, "新版的存檔：legacyCarry 什麼都不給");
}

console.log("1b 同一隻，牠來的那一刻天氣不一樣（預報改了）：引擎不替畫面記，給出來那一刻就要把抽到的存起來");
{
  const roll = (n, cat) => {
    const d = dayOf(n), s = fresh(d);
    const ctx = E.makeCtx(W, d, 1050, { musicKey: "debussy" });
    const o = E.openNow(W, s, d, ctx, "dev-a", dayOf);
    return JSON.stringify(o.stirs.map((x) => E.drawStir(W, s, ctx, E.makeRng(E.stirSeed("dev-a", d, x)), { ...x, ctx: { ...x.ctx, cat } })));
  };
  let n = 0, same = true, diff = 0;
  for (let k = 30; k <= 57; k++) {
    if (roll(k, "clear") !== roll(k, "clear")) same = false;
    if (roll(k, "clear") !== "[]") { n++; if (roll(k, "clear") !== roll(k, "rain")) diff++; }
  }
  ok(same, "同一個 ctx 重抽兩次完全一樣（28 天）");
  ok(n > 0 && diff > 0, `晴→雨重抽：有東西的 ${n} 天裡 ${diff} 天抽到不一樣的 → 不能靠重抽，畫面要在給出來那一刻存下來`);
}

console.log("2 catchProbability 手算值（rules.catch／flee／legendary，2026-12-15）");
{
  ok(near(E.catchProbability(W, { tier: "common", item: "bronze" }), 0.085), "常見銅鈴 0.085");
  ok(near(E.catchProbability(W, { tier: "uncommon", item: "silver" }), 0.12), "少見銀環 0.075×1.6＝0.12");
  ok(near(E.catchProbability(W, { tier: "rare", item: "gold", timing: true, nectar: 2 }), 0.06 * 2.5 * 1.2 * 1.2 * 1.3), "稀有金笛＋抓準時機＋兩口花蜜＝0.2808");
  ok(near(E.catchProbability(W, { tier: "rare", item: "gold", timing: true, nectar: 5 }), 0.2808), "花蜜超過 nectarMax 只算兩口");
  ok(near(E.catchProbability(W, { tier: "legendary", item: "bronze", meetIdx: 0 }), 0.2), "傳說初遇銅鈴 0.2");
  ok(near(E.catchProbability(W, { tier: "legendary", item: "silver", meetIdx: 1 }), 0.56), "傳說第二次銀環 0.35×1.6＝0.56");
  ok(near(E.catchProbability(W, { tier: "legendary", item: "gold", meetIdx: 2 }), 0.95), "傳說第三次（留 2 個蹤跡）帶金笛＝0.5×2.5，依 cap 0.95 封頂（沒有必中）");
  ok(W.maxThrows === 3, "每次遇見最多拋 3 次（rules.catch.maxThrows）");
  ok(near(E.fleeProbability(W, { party: [] }, "common"), 0.35) && near(E.fleeProbability(W, { party: [] }, "legendary"), 0.5), "逃走：常見 0.35、傳說 0.5");
  ok(near(E.fleeProbability(W, { party: ["linger"] }, "rare"), 0.44), "linger：稀有逃走 0.55×0.8");
}

console.log("3 進化 6／18 滴；重複收到照階給 1／2／3 滴");
{
  const s = E.newState(0), d = mkDay("2026-04-10", 1);
  E.beginDay(W, s, d, E.makeCtx(W, d, 450), fixed(0.5), null);
  const ctx = E.makeCtx(W, d, 700), fx = [], r = fixed(0.99);
  const f1 = W.byId.fuenfton1, f2 = W.byId.fuenfton2;
  ok(f1.evolve.drops === 3 && f2.evolve.drops === 6, "fuenfton 線：1→2 要 3 滴、2→3 要 6 滴（species.json，2026-12-16 晚起）");
  ok(JSON.stringify(W.dropsByStage) === "[1,2,3]", "重複收到：第一／二／三階給 1／2／3 滴（rules.evolve.dropsByStage）");
  E.obtain(W, s, f1, "catch", ctx, r, fx, 1);
  for (let i = 0; i < 2; i++) E.obtain(W, s, f1, "catch", ctx, r, fx, 1);
  ok(!s.got.fuenfton2 && s.drops.fuenfton === 2, "第一階重複兩次：2 滴，還沒進化");
  E.obtain(W, s, f1, "catch", ctx, r, fx, 1);
  ok(!!s.got.fuenfton2 && s.got.fuenfton2.via === "evolve" && s.drops.fuenfton === 0, "第 3 滴：進化成 fuenfton2，靈露歸零");
  for (let i = 0; i < 2; i++) E.obtain(W, s, f2, "catch", ctx, r, fx, 1);
  ok(!s.got.fuenfton3 && s.drops.fuenfton === 4, "第二階重複兩次：一次 2 滴，4 滴，還沒到第三階");
  E.obtain(W, s, f2, "catch", ctx, r, fx, 1);
  ok(!!s.got.fuenfton3 && s.drops.fuenfton === 0, "第 6 滴：進化成 fuenfton3");
  E.obtain(W, s, W.byId.fuenfton3, "catch", ctx, r, fx, 1);
  ok(s.drops.fuenfton === 3, "第三階重複收到：3 滴");
  const s2 = E.newState(0); s2.got.fuenfton1 = { n: 0, via: "catch" }; s2.drops.fuenfton = 3;
  const W2 = E.prepare(D, { autoEvolve: false });
  ok(E.evolveReady(W2, s2, "fuenfton") === "fuenfton2", "app（長按進化）：evolveReady 回 fuenfton2");
  ok(E.evolve(W2, s2, "fuenfton", ctx, r, [], 2) === "fuenfton2" && s2.drops.fuenfton === 0, "evolve() 進化一次、扣 3 滴");
  // 舊存檔照 6／18 攢的靈露比新門檻多：一次扣一階，剩的留著，不會變負數
  const s3 = E.newState(0); s3.got.fuenfton1 = { n: 0, via: "catch" }; s3.drops.fuenfton = 10;
  ok(E.evolve(W2, s3, "fuenfton", ctx, r, [], 2) === "fuenfton2" && s3.drops.fuenfton === 7, "舊存檔 10 滴：進化一次剩 7 滴");
  ok(E.evolveReady(W2, s3, "fuenfton") === "fuenfton3" && E.evolve(W2, s3, "fuenfton", ctx, r, [], 2) === "fuenfton3" && s3.drops.fuenfton === 1, "剩 7 滴夠第二階：再進化一次剩 1 滴");
  ok(E.evolveReady(W2, s3, "fuenfton") == null, "三階都有了：不再進化");
}

console.log("4 傳說：第三次起帶金笛最有把握但不是必中；之前金笛留著");
{
  const s = E.newState(0), d = mkDay("2026-12-21", 1);
  E.beginDay(W, s, d, E.makeCtx(W, d, 450), fixed(0.5), null);
  const ctx = E.makeCtx(W, d, 1300);
  s.items.gold = 1; s.items.silver = 1;
  const e0 = E.startEncounter(W, s, { id: "alraune" }, ctx, {}, []);
  ok(E.pickItem(W, s, e0) === "silver", "初遇（0 個蹤跡）：預設拿銀環，金笛留著（legendaryGold: last）");
  s.traces.alraune = 2;
  const e2 = E.startEncounter(W, s, { id: "alraune" }, ctx, {}, []);
  ok(e2.last && E.pickItem(W, s, e2) === "gold", "留了 2 個蹤跡：預設拿金笛");
  const pg = E.catchProbability(W, { tier: "legendary", item: "gold", meetIdx: 2 });
  ok(pg === W.catch.cap && pg < 1, `第三次帶金笛：0.5×2.5 封頂在 ${W.catch.cap}（沒有必中）`);
  ok(E.throwOnce(W, s, e2, { item: "gold", timing: false }, fixed(0.9999), []) !== "caught" && s.items.gold === 0, "帶金笛那一拋：亂數差就收不到（不保底），金笛照樣用掉");
  s.items.gold = 1;
  ok(E.throwOnce(W, s, e2, { item: "gold", timing: false }, fixed(0.5), []) === "caught", "帶金笛那一拋：亂數在 95% 以內就收到");
  const fx = [];
  E.finishEncounter(W, s, { ...e0, id: "schwan" }, false, ctx, fixed(0.9), fx, 1);
  ok(s.traces.schwan === 1, "逃走留一次蹤跡");
  s.party = ["trail"];
  E.finishEncounter(W, s, { ...e0, id: "schwan" }, false, ctx, fixed(0.9), fx, 1);
  ok(s.traces.schwan === 3, "隨行有 trail：逃走多記一次");
}

console.log("5 存檔是普通物件、world.js 不碰瀏覽器與時鐘");
{
  const s = E.newState(0), d = mkDay("2026-06-01", 1);
  E.beginDay(W, s, d, E.makeCtx(W, d, 450), fixed(0.5), null);
  E.obtain(W, s, W.byId.fuenfton1, "catch", E.makeCtx(W, d, 700), fixed(0.5), [], 1);
  ok(JSON.stringify(JSON.parse(JSON.stringify(s))) === JSON.stringify(s), "state JSON 來回一樣");
  const src = readFileSync(here + "../../assets/bailing/world.js", "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  const bad = ["Math.random", "Date.now", "new Date", "localStorage", "document.", "window.", "fetch(", "require(", "process."].filter((x) => src.includes(x));
  ok(bad.length === 0, "world.js 沒有 " + (bad.join("、") || "Math.random／Date.now／localStorage／document／fetch／require"));
  ok(!/\d\.\d/.test(src.replace(/DEFAULTS = \{[\s\S]*?\n\};/, "").replace(/1779033703|3432918353|2246822507|3266489909|0x6d2b79f5|4294967296/g, "")), "除了 DEFAULTS（資料缺口），world.js 裡沒有寫死的小數規則值");
}

console.log("6 推播的偷看：不改真的 state，偷看到的＝真的打開；p＝0 跟不給 --push 逐位相同");
{
  const s = E.newState(0), d = mkDay("2026-03-10", 3);
  E.beginDay(W, s, d, E.makeCtx(W, d, 450), fixed(0.5), null);
  s.items.gold = 2; s.got.zucker1 = { n: 0, via: "catch" };
  const rng = E.makeRng(12345); rng.random(); rng.random();
  const look = (st, rg) => {
    const out = [];
    for (const t of [700, 1060, 1300]) {
      const ctx = E.makeCtx(W, d, t);
      const o = E.openNow(W, st, d, ctx, "dev-p", (n) => (n === d.n ? d : null));
      for (const x of o.stirs) {
        const z = E.drawStir(W, st, ctx, E.makeRng(E.slotSeed("dev-p", d.date, x.seed)), x);
        if (!z) continue;
        out.push(z.id);
        const enc = E.startEncounter(W, st, z, ctx, { nectar: 2 }, []);
        let r, k = 0; do { r = E.throwOnce(W, st, enc, { item: E.pickItem(W, st, enc), timing: rg.random() < 0.5 }, rg, []); k++; } while (r === "stay" && k < W.maxThrows);
        if (r === "stay") r = "fled";
        E.finishEncounter(W, st, enc, r === "caught", ctx, rg, [], 3);
        out.push(r);
      }
      out.push(...o.legends);
    }
    return out;
  };
  const before = JSON.stringify(s), rs = rng.state();
  const peeked = look(E.cloneState(s), E.makeRng(rng.state()));
  ok(JSON.stringify(s) === before && rng.state() === rs, "在副本上偷看三個時辰（含收服）之後，真的 state 與玩家亂數一點都沒動");
  const real = look(s, rng);
  ok(peeked.length > 0 && JSON.stringify(peeked) === JSON.stringify(real), `偷看到的跟真的打開一模一樣（${peeked.length} 筆：種類與收服結果）`);
  const a = E.makeRng(99); a.random(); const b = E.makeRng(a.state());
  ok([1, 2, 3].every(() => a.random() === b.random()), "makeRng(rng.state()) 接著抽出同一串");
  const wx = here + "../../../../接力單_附件/種類表_1207/評估_1207/data_v2/taichung_hf_v2_2023_2025.json";
  const run = (extra) => {
    const p = Bun.spawnSync([process.execPath, here + "sim_player.mjs", "--species", here + "../../assets/bailing/species.json", "--weather", wx, "--runs", "4", "--json-only", ...extra]);
    const T = JSON.parse(p.stdout.toString());
    for (const k of ["meta", "push_per_month", "push_opened_per_month"]) delete T[k];
    return JSON.stringify(T);
  };
  ok(run(["--push", "0"]) === run([]), "sim_player --push 0 與不給 --push：輸出逐位相同（4 輪）");
}

console.log("7 隨行專長（三、12）：安撫同族、找碎片、雨夜現形");
{
  const sp = W.sp.find((o) => o.skill === "soothe" && o.rarity !== "legendary");
  const kin = W.sp.find((o) => o.family === sp.family && o.rarity === "common" && o.id !== sp.id);
  const other = W.sp.find((o) => o.family !== sp.family && o.rarity === "common");
  // 2026-12-16 晚起每一種都有自己的招，共用專長全停（partyKey 回空）；安撫的機制還在，用一份拿掉自己招的資料測
  ok(E.partyKey(W, sp.id) === null, "真的種類表：有自己那一招的，partyKey 是空的（不再帶共用專長）");
  const Dk = JSON.parse(JSON.stringify(D)); for (const x of Dk.species) if (x.rarity !== "legendary") delete x.move;
  const Wk = E.prepare(Dk);
  ok(E.partyKey(Wk, sp.id) === `soothe:${sp.family}`, `沒有自己的招時（退路）：安撫記成 soothe:${sp.family}`);
  const s = E.newState(0); s.party = [E.partyKey(Wk, sp.id)];
  ok(E.soothed(Wk, s, kin.id) && !E.soothed(Wk, s, other.id), "soothed：同族算、別族不算");
  const p0 = E.catchProbability(W, { tier: "common" }), p1 = E.catchProbability(W, { tier: "common", soothe: true });
  ok(near(p1, Math.min(W.catch.cap, p0 * 1.2)), `安撫：常見收服 ${p0.toFixed(3)} → ${p1.toFixed(3)}（×1.2，封頂 cap）`);
  const t = E.newState(0); t.party = ["shard"];
  let sum = 0;
  for (let n = 1; n <= 9; n++) { const before = t.items.shards + t.items.silver * W.R.silverRing.shards; E.beginDay(W, t, mkDay("2026-02-" + String(n).padStart(2, "0"), n), null, fixed(0.5), null); sum += t.items.shards + t.items.silver * W.R.silverRing.shards - before; }
  ok(sum === 3, `找碎片：連開 9 天拿到 ${sum} 片（每 3 天 1 片）`);
  const u = E.newState(0); u.today = { n: 3 };
  E.beginDay(W, u, mkDay("2026-02-09", 9), null, fixed(0.5), null);
  ok(u.items.shards === 0, "沒帶找碎片的：開門不給碎片");
  const v = E.newState(0); v.today = { n: 0 }; v.party = ["shard"];
  E.beginDay(W, v, mkDay("2026-02-07", 7), null, fixed(0.5), null);
  ok(v.items.shards + v.items.silver * W.R.silverRing.shards === 2, "找碎片：隔了 7 天才開，補上中間的 2 片");
  const T = W.R.tiers, r = T.rare * 1.2; // 落在 rare 與 rare×1.5 之間
  const rain = { slot: "night", cat: "rain" }, dry = { slot: "night", cat: "clear" }, day = { slot: "day", cat: "rain" };
  const w = E.newState(0); w.party = ["reveal"];
  ok(E.drawTier(W, fixed(r), w, rain) === "rare" && E.drawTier(W, fixed(r), w, dry) !== "rare" && E.drawTier(W, fixed(r), w, day) !== "rare" && E.drawTier(W, fixed(r), E.newState(0), rain) !== "rare",
    "雨夜現形：只有夜裡下雨、有帶牠，稀有的門檻才 ×1.5");
  ok(E.drawTier(W, fixed(r)) === E.drawTier(W, fixed(r), E.newState(0), rain), "drawTier 不給 state／ctx 照舊");
}

console.log("機率化（2026-12-11）：收服機率每一種情形都在 0 和 1 之間；拋一次一定要抽亂數");
{
  let n = 0, bad = [];
  for (const tier of ["common", "uncommon", "rare", "legendary"]) for (const item of ["bronze", "silver", "gold"]) for (const nectar of [0, 1, 2, 3])
    for (const timing of [false, true]) for (const meetIdx of [null, 0, 1, 2, 5]) for (const soothe of [false, true]) {
      const p = E.catchProbability(W, { tier, item, nectar, timing, meetIdx, soothe }); n++;
      if (!(p > 0 && p < 1)) bad.push(`${tier}/${item}/${nectar}/${timing}/${meetIdx}/${soothe}=${p}`);
    }
  ok(bad.length === 0, `${n} 種組合都 0＜p＜1${bad.length ? "；不合：" + bad.slice(0, 5).join("、") : ""}`);
  const fb = [];
  for (const tier of ["common", "uncommon", "rare", "legendary"]) for (const party of [[], ["linger"]]) {
    const sf = E.newState(0); sf.party = party; const q = E.fleeProbability(W, sf, tier);
    if (!(q > 0 && q < 1)) fb.push(`${tier}/${party.join("") || "—"}=${q}`);
  }
  ok(fb.length === 0, `逃走機率每一級、有沒有 linger 都 0＜p＜1${fb.length ? "；不合：" + fb.join("、") : ""}`);
  const s = E.newState(0), d = mkDay("2026-12-21", 1), ctx = E.makeCtx(W, d, 1300);
  E.beginDay(W, s, d, E.makeCtx(W, d, 450), fixed(0.5), null);
  let calls = 0; const spy = { random: () => { calls++; return 0.99999; } };
  s.traces.alraune = 5; s.items.gold = 1;
  const e = E.startEncounter(W, s, { id: "alraune" }, ctx, {}, []);
  E.throwOnce(W, s, e, { item: "gold", timing: true }, spy, []);
  ok(calls >= 1, "傳說第三次以後帶金笛、抓準時機：也要抽亂數才定收不收得到");
}
{
  // 天氣一變：上次打開到這次之間的每一次，各抽一次（rules.arrive.weatherChangeChance），不是一定多一場；重開不重抽
  const t = 900, N = 400; let add = 0, same = true;
  for (let k = 0; k < N; k++) {
    const s = E.newState(0), d = mkDay("2026-12-21", 1), dof = (n) => (n === d.n ? d : null);
    d.events = [t - 30];
    E.beginDay(W, s, d, E.makeCtx(W, d, 450), fixed(0.5), null);
    E.openNow(W, s, d, E.makeCtx(W, d, t - 60), "dev-" + k, dof);
    const o = E.openNow(W, s, d, E.makeCtx(W, d, t), "dev-" + k, dof);
    add += o.weather;
    if (E.openNow(W, s, d, E.makeCtx(W, d, t + 5), "dev-" + k, dof).weather !== 0) same = false;
  }
  const f = add / N;
  ok(W.arr.wcP > 0 && W.arr.wcP < 1 && Math.abs(f - W.arr.wcP) < 0.07 && add > 0 && add < N, `天氣一變多一場：${N} 支手機裡 ${add} 支多了（${(100 * f).toFixed(0)}%，設定 ${100 * W.arr.wcP}%）——有多有不多`);
  ok(same, "同一個天氣一變，再開不再抽第二次");
}

console.log("時辰不擋出沒、條件全軟（2026-12-15）：每一種在每個時辰都抽得到，合牠時機的比較多");
{
  // 結構：不管時辰、季節、天氣，候選名單都有牠（條件只改權重；傳說、琥珀不走這條路）
  let miss = [];
  for (const o of W.sp) {
    if (o.rarity === "legendary" || o.rarity === "amber") continue;
    for (const sl of E.SLOTS) for (const se of ["spring", "summer", "autumn", "winter"]) for (const c of ["clear", "cloudy", "fog", "rain", "storm"]) {
      if (!W.static[`${o.rarity}|${sl}|${se}|${c}`].includes(o)) miss.push(`${o.id}/${sl}/${se}/${c}`);
    }
  }
  ok(miss.length === 0, `每一種在每個時辰、季節、天氣都在候選名單裡${miss.length ? "；缺：" + miss.slice(0, 5).join("、") : ""}`);
  ok(W.pk.off > 0 && W.pk.off < 1, `有一項不合的權重 ×${W.pk.off}：大於 0（抽得到）、小於 1（比較少）`);
  // 抽：挑一種只在一個時辰、沒有其他條件的常見種，在別的時辰抽也抽得到，但比牠的時辰少
  const o = W.sp.find((x) => x.rarity === "common" && x.slot.size === 1 && !x.star && !x.moon && !x.after && !x.vienna && !x.drawnBy.length && x.season.has("winter") && x.weather.has("clear"));
  const own = [...o.slot][0], off = E.SLOTS.find((x) => x !== own);
  const d = mkDay("2026-12-21", 1), base = E.makeCtx(W, d, 700), s = E.newState(0);
  const hits = (sl) => { let n = 0; for (let k = 0; k < 20000; k++) { const r = E.drawStir(W, s, { ...base, slot: sl, season: "winter", cat: "clear", mig: false }, E.makeRng(k + 1)); if (r && r.id === o.id) n++; } return n; };
  const a = hits(own), b = hits(off);
  ok(b > 0 && b < a, `${o.id}（只在${own}）：${own} 抽 2 萬次中 ${a} 次、${off} 中 ${b} 次——別的時辰也有，只是少`);
  // 季節不合也抽得到，只是少
  const q = W.sp.find((x) => x.rarity === "common" && !x.season.has("winter") && x.season.has("summer") && x.slot.has("day") && x.weather.has("clear") && !x.star && !x.moon && !x.after && !x.vienna && !x.drawnBy.length);
  const hq = (se) => { let n = 0; for (let k = 0; k < 20000; k++) { const r = E.drawStir(W, s, { ...base, slot: "day", season: se, cat: "clear", mig: false }, E.makeRng(k + 1)); if (r && r.id === q.id) n++; } return n; };
  const qs = hq("summer"), qw = hq("winter");
  ok(qw > 0 && qw < qs, `${q.id}（夏有、冬沒有）：夏天抽 2 萬次中 ${qs} 次、冬天 ${qw} 次——季節不合也有，只是少`);
}

console.log("研究滿放寬（2026-12-15 深夜，rules.research.count；引擎規格_研究滿.md）：數字一律從 rules 讀");
{
  const C = D.rules.research.count, isFull = (o, st) => E.researchFull(W, st).includes(o.id);
  const rars = [...new Set(W.sp.map((o) => o.rarity))];
  ok(rars.every((r) => Number.isInteger(C[r]) && C[r] >= 1), `W.sp 出現的稀有度（${rars.join("、")}）每個都有次數（${rars.map((r) => r + C[r]).join(" ")}）；漏鍵會變成「次數永遠夠」`);
  const mk = (o, n, wx, extra = {}) => { const st = E.newState(0); st.count[o.id] = n; st.seen[o.id] = wx.slice(); Object.assign(st, extra); return st; };
  const finish = (o, st) => { for (const [k] of o.forms) st.forms[`${o.id}:${k}`] = 1; return st; };
  for (const r of ["common", "uncommon", "rare"]) {
    const o = W.sp.find((x) => x.rarity === r && !x.forms.length), n = C[r];
    ok(isFull(o, mk(o, n, ["clear", "rain"])), `${r}（${o.id}）收到 ${n} 次、兩種天氣：研究滿（剛好在門檻上）`);
    ok(!isFull(o, mk(o, n - 1, ["clear", "rain"])), `${r}：差一次（${n - 1}）不滿`); // 少見、稀有只要 1 隻（12-16 晚）：差一次＝沒收到
    ok(!isFull(o, mk(o, n, ["clear"])), `${r}：次數夠、只遇過一種天氣不滿`);
    const f = W.sp.find((x) => x.rarity === r && x.forms.length);
    if (f) ok(!isFull(f, mk(f, n, ["clear", "rain"])) && isFull(f, finish(f, mk(f, n, ["clear", "rain"]))), `${r}（${f.id}）有形態：沒收齊不滿、收齊才滿`);
  }
  const L = W.sp.filter((x) => x.rarity === "legendary");
  ok(L.every((o) => isFull(o, mk(o, C.legendary, []))), `傳說 ${L.length} 隻：收到 ${C.legendary} 次就滿，不看天氣、不看蹤跡`);
  ok(L.every((o) => !isFull(o, mk(o, C.legendary - 1, ["clear", "rain"], { traces: { [o.id]: 3 } }))), "傳說：沒收到（只有蹤跡、天氣）不滿");
  const Am = W.sp.filter((x) => x.rarity === "amber"), a0 = Am.find((x) => !x.forms.length), na = C.amber;
  ok(Am.every((o) => isFull(o, finish(o, mk(o, na, [])))), `古生靈 ${Am.length} 隻：收到 ${na} 次（形態有的收齊）、沒遇過任何天氣也滿`);
  ok(!isFull(a0, mk(a0, na - 1, [])), "古生靈：差一次不滿");
  const am = Am.find((x) => x.forms.length);
  if (am) ok(!isFull(am, mk(am, na, [])), `古生靈（${am.id}）有形態：沒收齊不滿`);
  // 舊存檔原本研究滿的不倒退：舊規則（收到 ≥3、兩種天氣、傳說要蹤跡、形態齊）判滿的，新規則一定也滿
  const oldFull = (o, st) => (st.count[o.id] || 0) >= 3 && (st.seen[o.id] || []).length >= 2 && !(o.rarity === "legendary" && !(st.traces[o.id] > 0)) && !o.forms.some(([k]) => st.forms[`${o.id}:${k}`] === undefined);
  let nOld = 0, back = 0;
  for (const o of W.sp) for (const n of [0, 1, 2, 3, 4, 9]) for (const wx of [[], ["clear"], ["clear", "rain"]]) for (const tr of [0, 2]) for (const fm of [false, true]) {
    const st = mk(o, n, wx, { traces: { [o.id]: tr } }); if (fm) finish(o, st);
    if (oldFull(o, st)) { nOld++; if (!isFull(o, st)) back++; }
  }
  ok(nOld > 0 && back === 0, `舊規則判滿的 ${nOld} 種組合，新規則下倒退 ${back} 個`);
}

console.log("研究滿次數的退路：rules.research.count 不見或漏鍵，照 DEFAULTS.researchCount 判");
{
  const D2 = JSON.parse(JSON.stringify(D)); delete D2.rules.research.count;
  const W2 = E.prepare(D2), DC = E.DEFAULTS.researchCount;
  const o = W2.sp.find((x) => x.rarity === "uncommon" && !x.forms.length), st = E.newState(0);
  st.count[o.id] = DC.uncommon; st.seen[o.id] = ["clear", "rain"];
  let thrown = false, res = [];
  try { res = E.researchFull(W2, st); } catch { thrown = true; }
  ok(!thrown && res.includes(o.id), `沒有 count 表：不丟錯，少見收到 ${DC.uncommon} 次照預設判滿`);
  st.count[o.id] = DC.uncommon - 1;
  ok(!E.researchFull(W2, st).includes(o.id), "沒有 count 表：差一次不滿");
  const D3 = JSON.parse(JSON.stringify(D)); delete D3.rules.research; ok(E.prepare(D3).researchCount.amber === DC.amber, "連 rules.research 都沒有也行");
}

console.log(`\n${pass} 過、${fail} 沒過`);
process.exit(fail ? 1 : 0);
