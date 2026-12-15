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

console.log("1 同一支手機、同一天、同一個時辰重開一樣；不同手機不一樣");
{
  ok(E.slotSeed("dev-a", "2026-12-08", "dusk") === E.slotSeed("dev-a", "2026-12-08", "dusk"), "slotSeed 同輸入同值");
  ok(E.slotSeed("dev-a", "2026-12-08", "dusk") !== E.slotSeed("dev-b", "2026-12-08", "dusk"), "slotSeed 不同手機不同值");
  const roll = (dev, date, t) => {
    const s = E.newState(0); s.got.zucker1 = { n: 0, via: "catch" };
    const d = mkDay(date, 5);
    E.beginDay(W, s, d, E.makeCtx(W, d, 450), fixed(0.5), null);
    const ctx = E.makeCtx(W, d, t, { musicKey: "debussy" });
    const o = E.openAt(W, s, d, ctx, dev);
    return JSON.stringify([o.base, o.stirs.map((x) => E.drawStir(W, s, ctx, E.makeRng(E.slotSeed(dev, date, x.key)), x))]);
  };
  let same = true, diff = 0;
  for (let k = 1; k <= 28; k++) {
    const date = `2026-02-${String(k).padStart(2, "0")}`;
    for (const t of [480, 700, 1050, 1300]) {
      if (roll("dev-a", date, t) !== roll("dev-a", date, t)) same = false;
      if (roll("dev-a", date, t) !== roll("dev-b", date, t)) diff++;
    }
  }
  ok(same, "112 個（日×時辰）兩次重抽：處數與種類、異色、大小全一樣");
  ok(diff > 40, `換一支手機，112 個裡有 ${diff} 個抽到的不一樣`);
}

console.log("1c 動靜陸續來（2026-12-15）：開得再勤，一個時辰陸續來的也就是那幾處；剛開是靜的，之後可能有；看過以後才來的等下次打開");
{
  const fresh = (d) => { const s = E.newState(0); s.got.zucker1 = { n: 0, via: "catch" }; E.beginDay(W, s, d, E.makeCtx(W, d, 450), fixed(0.5), null); return s; };
  const baseKeys = (o) => o.stirs.filter((x) => x.kind === "base").map((x) => x.key);
  let sumOk = true, keyOk = true, rangeOk = true, nextOk = true, againOk = true, early = 0, total = 0, slots = 0;
  for (let k = 1; k <= 28; k++) {
    const date = `2026-02-${String(k).padStart(2, "0")}`, d = mkDay(date, 5);
    for (const sl of E.SLOTS) {
      const [lo, end] = E.slotRange(d, sl), hi = Math.min(end, 1410);
      const n = E.stirCount(W, E.makeRng(E.slotSeed("dev-a", date, sl)), d.mig);
      const at = E.arrivals(W, d, "dev-a", sl, n);
      if (at.some((x) => x < lo || x > hi)) rangeOk = false;
      const s1 = fresh(d), k1 = []; // 勤開：每 10 分鐘開一次
      for (let t = lo; t < end; t += 10) {
        const o = E.openAt(W, s1, d, E.makeCtx(W, d, t), "dev-a");
        k1.push(...baseKeys(o));
        if (o.next != null && o.next <= t) nextOk = false;
        if (baseKeys(E.openAt(W, s1, d, E.makeCtx(W, d, t), "dev-a")).length) againOk = false; // 同一刻再開：沒有新的
      }
      const k2 = baseKeys(E.openAt(W, fresh(d), d, E.makeCtx(W, d, end - 1), "dev-a")); // 時辰快結束時開一次
      if (k1.length !== n || k2.length !== n) sumOk = false;
      if (k1.join() !== k2.join()) keyOk = false;
      early += E.openAt(W, fresh(d), d, E.makeCtx(W, d, lo), "dev-a").base; // 時辰一開始就開
      total += n; slots++;
    }
  }
  ok(rangeOk, "每一處來的時刻都在時辰起點到 min(時辰終點, 23:30) 之間");
  ok(sumOk, `${slots} 個時辰：每 10 分鐘開一次，陸續來的加起來＝時辰快結束時開一次＝stirCount（一共 ${total} 處）`);
  ok(keyOk, "陸續來的每一處 key（種子）跟什麼時候開無關");
  ok(againOk && nextOk, "同一刻再開不會多；next 一定在此刻之後");
  ok(total > 0 && early < total * 0.2, `時辰一開始就開，只看得到 ${early}／${total} 處（其餘陸續來）`);
  // 開過的時辰、最後一次開之後才來的：不走，下次打開（下一個時辰）一併給；沒開過的時辰照舊過了就走
  let carryOk = true, keptAll = true, lost = true, carried = 0;
  for (let k = 1; k <= 28; k++) {
    const date = `2026-03-${String(k).padStart(2, "0")}`, d = mkDay(date, 5), s = fresh(d);
    const N = Object.fromEntries(E.SLOTS.map((sl) => [sl, E.stirCount(W, E.makeRng(E.slotSeed("dev-c", date, sl)), d.mig)]));
    const keys = [];
    const take = (t) => keys.push(...baseKeys(E.openAt(W, s, d, E.makeCtx(W, d, t), "dev-c")));
    take(E.slotRange(d, "dawn")[0]); // 晨一開始就開（多半還沒來）
    const nDawn = keys.length;
    take(E.slotRange(d, "day")[0] + 60); // 晝開一次：晨後來才到的一併給
    if (keys.filter((x) => x.startsWith("dawn:")).length !== N.dawn) carryOk = false;
    carried += N.dawn - nDawn;
    take(E.slotRange(d, "night")[0] + 10); // 暮沒開；夜開一次
    if (keys.some((x) => x.startsWith("dusk:"))) lost = false;
    if (keys.filter((x) => x.startsWith("day:")).length !== N.day) keptAll = false;
    if (new Set(keys).size !== keys.length) carryOk = false;
  }
  ok(carryOk && carried > 0, `晨一開始就開、之後才來的 ${carried} 處，到晝打開時一併給（28 天，沒有重複）`);
  ok(keptAll, "晝開過一次，之後才來的到夜打開時一併給");
  ok(lost, "暮一次都沒開：暮的動靜照舊過了就走，不留到夜");
  // 昨天開過的時辰、最後一次開之後才來的：今天第一次打開一併給；隔兩天就不等了
  let yOk = true, yN = 0, skipOk = true;
  for (let k = 1; k <= 27; k++) {
    const date = `2026-04-${String(k).padStart(2, "0")}`, nd = `2026-04-${String(k + 1).padStart(2, "0")}`;
    const d1 = mkDay(date, 10 + k), d2 = mkDay(nd, 11 + k), s = fresh(d1);
    const nNight = E.stirCount(W, E.makeRng(E.slotSeed("dev-y", date, "night")), d1.mig);
    const got1 = baseKeys(E.openAt(W, s, d1, E.makeCtx(W, d1, E.slotRange(d1, "night")[0]), "dev-y")).length; // 夜一開始就開
    const s2 = E.cloneState(s);
    E.beginDay(W, s, d2, E.makeCtx(W, d2, 450), fixed(0.5), null);
    const o = E.openAt(W, s, d2, E.makeCtx(W, d2, 450), "dev-y");
    const fromY = baseKeys(o).filter((x) => x.startsWith(date + ":night:"));
    if (fromY.length !== nNight - got1) yOk = false;
    yN += fromY.length;
    if (baseKeys(E.openAt(W, s, d2, E.makeCtx(W, d2, 460), "dev-y")).some((x) => x.startsWith(date + ":"))) yOk = false; // 只給一次
    const d3 = mkDay(`2026-05-${String(k).padStart(2, "0")}`, 13 + k); // 隔了兩天才開
    E.beginDay(W, s2, d3, E.makeCtx(W, d3, 450), fixed(0.5), null);
    if (baseKeys(E.openAt(W, s2, d3, E.makeCtx(W, d3, 450), "dev-y")).some((x) => x.startsWith(date + ":"))) skipOk = false;
  }
  ok(yOk && yN > 0, `夜一開始就開、之後才來的 ${yN} 處，隔天第一次打開一併給（只給一次）`);
  ok(skipOk, "隔了兩天才開：昨天以前的不等");
  // 舊存檔（上線當天）：這個時辰已經照舊版一次給齊（done 有、given 沒有），不再多給
  const d = mkDay("2026-02-03", 5), s = fresh(d);
  s.today.done.day = true; delete s.today.given;
  ok(baseKeys(E.openAt(W, s, d, E.makeCtx(W, d, 900), "dev-a")).length === 0, "舊存檔打開過的時辰不會再給一次");
}

console.log("1b 同一個時辰、同一處動靜，天氣中途變了：引擎不替畫面記，第一次打開就要把抽到的存起來");
{
  // 種類是用「此刻的 ctx」抽的（天氣、氣溫、月相都進去）；seed 只固定隨機數，不固定 ctx。
  // 所以同一個時辰裡先晴後雨再開一次，若畫面重抽，同一處動靜可能換成另一隻。v0 第 3 節要的是「重開看到同一個」→ 三、10 必須在第一次打開把抽到的存進存檔。
  const roll = (date, cat) => {
    const s = E.newState(0); s.got.zucker1 = { n: 0, via: "catch" };
    const d = mkDay(date, 5);
    E.beginDay(W, s, d, E.makeCtx(W, d, 450), fixed(0.5), null);
    const ctx = { ...E.makeCtx(W, d, 1050, { musicKey: "debussy" }), cat };
    const o = E.openAt(W, s, d, ctx, "dev-a");
    return JSON.stringify(o.stirs.map((x) => E.drawStir(W, s, ctx, E.makeRng(E.slotSeed("dev-a", date, x.key)), x)));
  };
  let n = 0, same = true, diff = 0;
  for (let k = 1; k <= 28; k++) {
    const date = `2026-03-${String(k).padStart(2, "0")}`;
    if (roll(date, "clear") !== roll(date, "clear")) same = false;
    if (roll(date, "clear") !== "[]") { n++; if (roll(date, "clear") !== roll(date, "rain")) diff++; }
  }
  ok(same, "同一個 ctx 重抽兩次完全一樣（28 天）");
  ok(n > 0 && diff > 0, `同一時辰晴→雨重抽：有動靜的 ${n} 天裡 ${diff} 天抽到不一樣的 → 不能靠重抽，畫面要在第一次打開存下來`);
}

console.log("2 catchProbability 手算值");
{
  ok(near(E.catchProbability(W, { tier: "common", item: "bronze" }), 0.6), "常見銅鈴 0.6");
  ok(near(E.catchProbability(W, { tier: "uncommon", item: "silver" }), 0.64), "少見銀環 0.4×1.6＝0.64");
  ok(near(E.catchProbability(W, { tier: "rare", item: "gold", timing: true, nectar: 2 }), 0.2 * 2.5 * 1.2 * 1.2 * 1.3), "稀有金笛＋抓準時機＋兩口花蜜＝0.936（還沒到 cap）");
  ok(near(E.catchProbability(W, { tier: "rare", item: "gold", timing: true, nectar: 5 }), 0.936), "花蜜超過 nectarMax 只算兩口");
  ok(near(E.catchProbability(W, { tier: "uncommon", item: "gold", timing: true, nectar: 2 }), 0.95), "少見金笛＋時機＋兩口＝1.87，依 cap 0.95 封頂");
  ok(near(E.catchProbability(W, { tier: "legendary", item: "bronze", meetIdx: 0 }), 0.05), "傳說初遇銅鈴 0.05");
  ok(near(E.catchProbability(W, { tier: "legendary", item: "silver", meetIdx: 1 }), 0.24), "傳說第二次銀環 0.15×1.6＝0.24");
  ok(near(E.catchProbability(W, { tier: "legendary", item: "gold", meetIdx: 2 }), 0.875), "傳說第三次（留 2 個蹤跡）帶金笛＝0.35×2.5＝0.875（沒有必中）");
  ok(near(E.fleeProbability(W, { party: ["linger"] }, "rare"), 0.48), "linger：稀有逃走 0.6×0.8");
}

console.log("3 進化 3／5 滴");
{
  const s = E.newState(0), d = mkDay("2026-04-10", 1);
  E.beginDay(W, s, d, E.makeCtx(W, d, 450), fixed(0.5), null);
  const ctx = E.makeCtx(W, d, 700), fx = [], r = fixed(0.99);
  const f1 = W.byId.fuenfton1;
  ok(f1.evolve.drops === 3 && W.byId.fuenfton2.evolve.drops === 5, "fuenfton 線：1→2 要 3 滴、2→3 要 5 滴（species.json）");
  E.obtain(W, s, f1, "catch", ctx, r, fx, 1);
  E.obtain(W, s, f1, "catch", ctx, r, fx, 1); E.obtain(W, s, f1, "catch", ctx, r, fx, 1);
  ok(!s.got.fuenfton2 && s.drops.fuenfton === 2, "重複兩次：2 滴，還沒進化");
  E.obtain(W, s, f1, "catch", ctx, r, fx, 1);
  ok(!!s.got.fuenfton2 && s.got.fuenfton2.via === "evolve" && s.drops.fuenfton === 0, "第 3 滴：進化成 fuenfton2，靈露歸零");
  for (let i = 0; i < 4; i++) E.obtain(W, s, f1, "catch", ctx, r, fx, 1);
  ok(!s.got.fuenfton3, "再 4 滴：還沒到第三階");
  E.obtain(W, s, f1, "catch", ctx, r, fx, 1);
  ok(!!s.got.fuenfton3 && s.drops.fuenfton === 0, "第 5 滴：進化成 fuenfton3");
  const s2 = E.newState(0); s2.got.fuenfton1 = { n: 0, via: "catch" }; s2.drops.fuenfton = 3;
  const W2 = E.prepare(D, { autoEvolve: false });
  ok(E.evolveReady(W2, s2, "fuenfton") === "fuenfton2", "app（長按進化）：evolveReady 回 fuenfton2");
  ok(E.evolve(W2, s2, "fuenfton", ctx, r, [], 2) === "fuenfton2" && s2.drops.fuenfton === 0, "evolve() 進化一次、扣 3 滴");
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
  ok(Math.abs(pg - 0.875) < 1e-9 && E.catchProbability(W, { tier: "legendary", item: "gold", meetIdx: 2, timing: true }) === W.catch.cap, `第三次帶金笛：0.35×2.5＝${pg}，抓準時機到上限 ${W.catch.cap}（沒有必中）`);
  ok(E.throwOnce(W, s, e2, { item: "gold", timing: false }, fixed(0.9999), []) !== "caught" && s.items.gold === 0, "帶金笛那一拋：亂數差就收不到（不保底），金笛照樣用掉");
  s.items.gold = 1;
  ok(E.throwOnce(W, s, e2, { item: "gold", timing: false }, fixed(0.5), []) === "caught", "帶金笛那一拋：亂數在 87.5% 以內就收到");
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
      const o = E.openAt(W, st, d, ctx, "dev-p");
      for (const x of o.stirs) {
        const z = E.drawStir(W, st, ctx, E.makeRng(E.slotSeed("dev-p", d.date, x.key)), x);
        if (!z) continue;
        out.push(z.id);
        const enc = E.startEncounter(W, st, z, ctx, { nectar: 2 }, []);
        let r; do r = E.throwOnce(W, st, enc, { item: E.pickItem(W, st, enc), timing: rg.random() < 0.5 }, rg, []); while (r === "stay");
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
  ok(E.partyKey(W, sp.id) === `soothe:${sp.family}`, `partyKey：安撫記成 soothe:${sp.family}`);
  const s = E.newState(0); s.party = [E.partyKey(W, sp.id)];
  ok(E.soothed(W, s, kin.id) && !E.soothed(W, s, other.id), "soothed：同族算、別族不算");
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
  // 天氣一變：那個時辰抽一次（weatherChangeChance），不是一定多一處；重開不重抽
  const t = 900, N = 400; let add = 0, same = true;
  for (let k = 0; k < N; k++) {
    const s = E.newState(0), d = mkDay("2026-12-21", 1);
    d.events = [t - 30];
    E.beginDay(W, s, d, E.makeCtx(W, d, 450), fixed(0.5), null);
    const ctx = E.makeCtx(W, d, t), o = E.openAt(W, s, d, ctx, "dev-" + k);
    add += o.weather;
    if (E.openAt(W, s, d, ctx, "dev-" + k).weather !== 0) same = false;
  }
  const f = add / N;
  ok(W.wcP > 0 && W.wcP < 1 && Math.abs(f - W.wcP) < 0.07 && add > 0 && add < N, `天氣一變多一處：${N} 支手機裡 ${add} 支多了（${(100 * f).toFixed(0)}%，設定 ${100 * W.wcP}%）——有多有不多`);
  ok(same, "同一個天氣一變，重開不再抽第二次");
}

console.log("時辰不擋出沒（2026-12-15）：每一種在每個時辰都抽得到，牠常出來的時辰比較多");
{
  // 結構：季節、天氣合的時候，四個時辰的候選名單都有牠（傳說、琥珀不走這條路）
  let miss = [];
  for (const o of W.sp) {
    if (o.rarity === "legendary" || o.rarity === "amber") continue;
    for (const sl of E.SLOTS) for (const se of o.season) for (const c of ["clear", "cloudy", "fog", "rain", "storm"]) {
      if (!E.wxOk(W, c, o.weather)) continue;
      if (!W.static[`${o.rarity}|${sl}|${se}|${c}`].includes(o)) miss.push(`${o.id}/${sl}/${se}/${c}`);
    }
  }
  ok(miss.length === 0, `每一種在季節天氣合的時候，四個時辰都在候選名單裡${miss.length ? "；缺：" + miss.slice(0, 5).join("、") : ""}`);
  ok(W.offSlot > 0 && W.offSlot < 1, `不在牠時辰的權重 ${W.offSlot}：大於 0（抽得到）、小於 1（比較少）`);
  // 抽：挑一種只在一個時辰、沒有其他條件的常見種，在別的時辰抽也抽得到，但比牠的時辰少
  const o = W.sp.find((x) => x.rarity === "common" && x.slot.size === 1 && !x.star && !x.moon && !x.after && !x.vienna && !x.drawnBy.length && x.season.has("winter") && x.weather.has("clear"));
  const own = [...o.slot][0], off = E.SLOTS.find((x) => x !== own);
  const d = mkDay("2026-12-21", 1), base = E.makeCtx(W, d, 700), s = E.newState(0);
  const hits = (sl) => { let n = 0; for (let k = 0; k < 20000; k++) { const r = E.drawStir(W, s, { ...base, slot: sl, season: "winter", cat: "clear", mig: false }, E.makeRng(k + 1)); if (r && r.id === o.id) n++; } return n; };
  const a = hits(own), b = hits(off);
  ok(b > 0 && b < a, `${o.id}（只在${own}）：${own} 抽 2 萬次中 ${a} 次、${off} 中 ${b} 次——別的時辰也有，只是少`);
}

console.log(`\n${pass} 過、${fail} 沒過`);
process.exit(fail ? 1 : 0);
