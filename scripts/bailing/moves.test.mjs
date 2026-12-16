// 隨行絕技（2026-12-16，編輯部自訂）的單元測：每一類招擲到才發動（假的 mr 固定 0＝一定中、0.999＝一定不中）、沒帶招或沒給 mr 時跟以前一模一樣、
// 疊起來收服仍封頂、逃走仍大於 0、舊種類表（沒有招）照常、推播偷看與真的打開抽到同一隻（含抽種時的招）。跑法：bun scripts/bailing/moves.test.mjs
import { readFileSync } from "node:fs";
import * as E from "../../assets/bailing/world.js";

const here = decodeURIComponent(new URL(".", import.meta.url).pathname);
const RAW = readFileSync(here + "../../assets/bailing/species.json", "utf8");
const DR = JSON.parse(RAW);
const WR = E.prepare(DR); // 真正的種類表（2026-12-16 晚起：每一種自己一招，共用專長不帶招）
// 引擎的招照舊測：測試自己的一份資料，補回 12-16 那七種共用專長的招、拿掉常見～稀有自己的招（＝c6aa66ba 那時的樣子），招的機制跟資料分開
const SKILL_MOVES = {"soothe": {"key": "vouch", "zh": "同族作保", "kind": "boost", "when": {"family": "same"}, "catch": 1.5, "p": {"common": 0.05, "uncommon": 0.1, "rare": 0.2}, "desc": "遇見同族時，有時替你作保：這一場比較好收", "say": "{名}替你作保，牠靠過來了"}, "nectar": {"key": "sip", "zh": "順手採蜜", "kind": "gift", "items": {"nectar": 1}, "p": {"common": 0.05, "uncommon": 0.1, "rare": 0.2}, "desc": "遭遇結束時，有時多採回一口花蜜", "say": "{名}順手採回一口花蜜"}, "shard": {"key": "glint", "zh": "撿到亮的", "kind": "gift", "items": {"shards": 1}, "p": {"common": 0.03, "uncommon": 0.06, "rare": 0.12}, "desc": "遭遇結束時，有時多撿到一片碎片", "say": "{名}在草裡撿到一片碎片"}, "reveal": {"key": "unveil", "zh": "現形", "kind": "tierUp", "when": {"nightOrWet": true}, "to": "uncommon", "p": {"common": 0.02, "uncommon": 0.04, "rare": 0.08}, "desc": "夜裡或下雨時，常見的有時換成少見的", "say": "{名}讓一隻少見的現了形"}, "linger": {"key": "tug", "zh": "拉一把", "kind": "hold", "p": {"common": 0.05, "uncommon": 0.1, "rare": 0.2}, "desc": "牠要逃的那一下，有時被拉住沒逃", "say": "{名}拉了一把，牠沒走"}, "sense": {"key": "lure", "zh": "引新客", "kind": "newDraw", "p": {"common": 0.02, "uncommon": 0.04, "rare": 0.08}, "desc": "來的那一隻，有時換成還沒收過的", "say": "{名}引來一位新客"}, "trail": {"key": "track", "zh": "追蹤傳說", "kind": "legendRoll", "p": {"common": 0.1, "uncommon": 0.2, "rare": 0.4}, "desc": "傳說的窗口那天，有時多替你找一次", "say": "{名}循著蹤跡，把牠帶來了"}};
const D = JSON.parse(RAW);
for (const [k, m] of Object.entries(SKILL_MOVES)) if (D.rules.skills[k]) D.rules.skills[k].move = m;
for (const s of D.species) if (s.rarity !== "legendary") delete s.move;
// 傳說的招也凍在 12-16 晚改版前的樣子（legend_moves_1216.json）：舊的招種機制照舊測；新的傳說招在第 13 節用真資料測
const LG16 = JSON.parse(readFileSync(here + "legend_moves_1216.json", "utf8"));
for (const s of D.species) if (s.rarity === "legendary" && LG16[s.id]) s.move = LG16[s.id];
const W = E.prepare(D);
let fail = 0, pass = 0;
function ok(cond, msg) { if (cond) { pass++; console.log("  ✓ " + msg); } else { fail++; console.log("  ✗ " + msg); } }
const fixed = (v) => ({ random: () => v, int: () => 0, uniform: (a) => a, choice: (x) => x[0], state: () => 0 });
const seq = (...vs) => { let i = 0; return { random: () => vs[Math.min(i++, vs.length - 1)], int: () => 0, state: () => 0 }; };
const YES = () => fixed(0), NO = () => fixed(0.999);
const hours = Array.from({ length: 72 }, () => ({ code: 1, temp: 20, precip: 0, visibility: 20000, cape: 0 }));
const day = E.dayWorld(W, { date: "2026-02-10", n: 10, rise: 370, set: 1050, nextRise: 371, hours, rainDays3: [false, false, false] });
const ctxAt = (t, extra = {}) => ({ ...E.makeCtx(W, day, t), ...extra });
const NIGHT = ctxAt(1300), DAWN = ctxAt(400), DAY = ctxAt(700);
const st0 = (moves = []) => { const s = E.newState(0); s.moves = moves; return s; };
const mv = (by) => ({ by, key: W.byId[by].move.key, p: W.byId[by].move.p });
const SPID = Object.fromEntries(D.species.map((s) => [s.id, s]));
const firstOf = (pred) => W.sp.find(pred);

console.log("1 測試用的舊資料：24 隻傳說各一招、七種專長各一招三級，字都有");
{
  const KINDS = new Set(["boost", "gift", "tierUp", "hold", "newDraw", "legendRoll", "lastChance", "timing", "dupeDrop", "shiny", "size", "mark", "evolveNow", "pack", "mask"]);
  const L = W.sp.filter((o) => o.rarity === "legendary");
  ok(L.length === 24 && L.every((o) => o.move && W.moves[o.move.key].legend === o.id), "24 隻傳說都有自己的招");
  ok(new Set(L.map((o) => o.move.key)).size === 24, "24 招的 key 都不一樣");
  ok(Object.values(W.moves).every((d) => KINDS.has(d.kind)), "每一招的類別引擎都認得");
  ok(Object.values(W.moves).every((d) => d.zh && d.desc && d.say), "每一招都有名字、說明、發動那一行");
  ok(Object.values(W.moves).every((d) => [...d.desc].length <= 40), `說明都在 40 字內（圖鑑便條兩行；最長 ${Math.max(...Object.values(W.moves).map((d) => [...d.desc].length))} 字）`);
  const sk = Object.values(W.moves).filter((d) => d.skill);
  ok(sk.length === 7 && sk.every((d) => d.p.common > 0 && d.p.common < d.p.uncommon && d.p.uncommon < d.p.rare && d.p.rare < 1), "七種專長的招：常見＜少見＜稀有，都在 0 和 1 之間");
  const noMove = W.sp.filter((o) => o.skill && !o.move);
  ok(noMove.length === 0, `有專長的種都帶一招（${noMove.length} 種沒有）`);
  ok(W.sp.filter((o) => o.move).every((o) => o.move.p > 0 && o.move.p < 1), "每一種的機率都在 0 和 1 之間（不保底）");
  const am = W.sp.find((o) => o.rarity === "amber" && o.move);
  ok(!am || am.move.p === W.moves[am.move.key].p.rare, "古生靈照稀有那一級");
  const sch = W.byId.schwan;
  ok(sch.move.key === "curtain" && sch.skill === "linger", "傳說不用專長那一招（天鵝湖月鵝帶謝幕，不帶拉一把）");
}

console.log("2 partyMoves：同一招取機率高的、不疊；查不到的種略過");
{
  const c = firstOf((o) => o.rarity === "common" && o.skill === "linger"), r = firstOf((o) => o.rarity === "rare" && o.skill === "linger");
  const pm = E.partyMoves(W, [c.id, r.id, "nope", "feuervogel"]);
  ok(pm.length === 2 && pm.find((x) => x.key === "tug").by === r.id && pm.find((x) => x.key === "tug").p === r.move.p, "兩隻拉一把：留稀有那一隻的機率");
  ok(E.partyMoves(W, []).length === 0 && E.partyMoves(W, null).length === 0, "沒有隨行：沒有招");
}

console.log("3 沒帶招、或沒給 mr：抽種、遭遇、拋、結束跟以前一模一樣（原本那一串一個數都不多取）");
{
  let same = 0, tot = 0;
  const all = E.partyMoves(W, ["goldhahn", "einhorn", "johannisfeuer"]);
  for (let k = 0; k < 200; k++) {
    const seed = E.slotSeed("dev-m", "2026-02-10", "k" + k);
    const a = E.drawStir(W, st0(), NIGHT, E.makeRng(seed), {});
    const b = E.drawStir(W, st0(all), NIGHT, E.makeRng(seed), {}); // 有招、沒給 mr
    const c = E.drawStir(W, st0(), NIGHT, E.makeRng(seed), {}, E.makeRng(seed + 1)); // 給 mr、沒帶招
    const d = E.drawStir(W, st0(all), NIGHT, E.makeRng(seed), {}, NO()); // 有招、都沒中
    tot++;
    if (JSON.stringify(a) === JSON.stringify(b) && JSON.stringify(a) === JSON.stringify(c) && JSON.stringify(a) === JSON.stringify(d)) same++;
  }
  ok(same === tot, `抽種 ${tot} 次：一樣 ${same} 次`);
  const run = (moves, mrOn) => {
    const s = st0(moves); s.got.feuervogel = { n: 0, via: "catch" };
    const fx = [], o = firstOf((x) => x.rarity === "common");
    const enc = E.startEncounter(W, s, { id: o.id }, DAY, { mr: mrOn ? NO() : null }, fx);
    const rng = E.makeRng(99);
    const res = [];
    for (let i = 0; i < 3; i++) res.push(E.throwOnce(W, s, enc, { item: "bronze", timing: true, mr: mrOn ? NO() : null }, rng, fx));
    E.finishEncounter(W, s, enc, false, DAY, rng, fx, 10, mrOn ? NO() : null);
    return JSON.stringify([res, fx, s.items, s.marks, rng.random()]);
  };
  ok(run([], false) === run(E.partyMoves(W, ["schwan", "alraune", "pfingsttaube", "allerseelen", "meiyu"]), true), "遭遇三拋＋結束：招都沒中時，結果、事件、道具、之後的亂數都跟沒帶一樣");
}

console.log("4 抽種時的招");
{
  // tierUp：金雞只在清晨，換成稀有（重抽在那一刻稀有的池子裡）
  const base = E.drawStir(W, st0(), DAWN, fixed(0.99), {});
  ok(base.tier === "common", "（前提）固定亂數抽到常見");
  const up = E.drawStir(W, st0([mv("goldhahn")]), DAWN, fixed(0.99), {}, YES());
  ok(up.tier === "rare" && W.byId[up.id].rarity === "rare" && up.moves?.[0]?.key === "crow" && up.moves[0].by === "goldhahn", `金雞：清晨常見換成稀有（${up.id}）`);
  const upDay = E.drawStir(W, st0([mv("goldhahn")]), DAY, fixed(0.99), {}, YES());
  ok(upDay.tier === "common" && !upDay.moves, "金雞：白天不發動");
  const nf = E.drawStir(W, st0([mv("sternfalter")]), NIGHT, fixed(0.99), {}, YES());
  ok(nf.tier === "rare" && nf.moves?.[0]?.key === "starfire", "夜之后星蛾：夜裡換成稀有");
  const rv = firstOf((o) => o.rarity === "common" && o.skill === "reveal");
  const un = E.drawStir(W, st0([mv(rv.id)]), NIGHT, fixed(0.99), {}, YES());
  ok(un.tier === "uncommon" && un.moves?.[0]?.key === "unveil", "現形（常見帶的）：夜裡常見換成少見");
  const rareUp = E.drawStir(W, st0([mv(rv.id)]), NIGHT, fixed(0.001), {}, YES());
  ok(rareUp.tier === "rare" && !rareUp.moves, "現形：本來就稀有的不換");
  const mus = E.drawStir(W, st0([mv("goldhahn")]), { ...DAWN, musicKey: null }, fixed(0.99), { music: true }, YES());
  ok(!mus.moves, "曲子招來的那一隻不換");
  // newDraw：收過的換成同一級沒收過的（常見只留一種沒收過）
  const left = firstOf((o) => o.rarity === "common");
  const s = st0([mv("sternschnuppe")]);
  for (const o of W.sp) if (o.rarity === "common" && o.id !== left.id) s.got[o.id] = { n: 0, via: "catch" };
  const b0 = E.drawStir(W, s, DAWN, fixed(0.99), {});
  const nd = E.drawStir(W, s, DAWN, fixed(0.99), {}, YES());
  ok(b0.id !== left.id && nd.id === left.id && nd.moves?.[0]?.key === "wish", `流星螢：收過的 ${b0.id} 換成沒收過的 ${nd.id}`);
  s.got[left.id] = { n: 0, via: "catch" };
  const b2 = E.drawStir(W, s, DAWN, fixed(0.99), {});
  const nd2 = E.drawStir(W, s, DAWN, fixed(0.99), {}, YES());
  ok(nd2.id === b2.id && !nd2.moves, "常見全收過了：池子空，不發動、不寫那一行");
  // shiny、size
  const sh = E.drawStir(W, st0([mv("einhorn")]), DAY, fixed(0.99), {}, YES());
  ok(sh.shiny === true && sh.moves?.[0]?.key === "horn", "獨角獸：變異色");
  const sz = E.drawStir(W, st0([mv("johannisfeuer")]), NIGHT, fixed(0.99), {}, YES());
  ok((sz.size === "giant" || sz.size === "palm") && sz.moves?.[0]?.key === "baldmountain", `火蛾后：夜裡變大小（${sz.size}）`);
  const szd = E.drawStir(W, st0([mv("johannisfeuer")]), DAY, fixed(0.99), {}, YES());
  ok(!szd.size && !szd.moves, "火蛾后：白天不發動");
}

console.log("5 遇見時的招（boost）");
{
  const enc = (by, ctx, o, extra = {}, mr = YES()) => { const s = st0(by.map(mv)); Object.assign(s, extra); const fx = []; const e = E.startEncounter(W, s, { id: o.id, music: !!extra.music }, ctx, { mr }, fx); return { e, fx, s }; };
  const com = firstOf((o) => o.rarity === "common");
  const RAIN = { ...DAY, cat: "rain" };
  let r = enc(["leviathan"], RAIN, com);
  ok(r.e.mc === 1.5 && r.fx.some((x) => x.t === "move" && x.key === "wave"), "利維坦：下雨收服 ×1.5、推一筆 move");
  ok(enc(["leviathan"], DAY, com).e.mc === 1, "利維坦：沒下雨不發動");
  ok(enc(["leviathan"], RAIN, com, {}, NO()).e.mc === 1, "利維坦：沒擲中不發動");
  ok(enc(["alraune"], DAY, com).e.mf === W.moves.scream.flee, "曼德拉草：逃走 ×0.3");
  ok(enc(["gepard"], DAY, com).e.bonusT === 1, "流星豹：多一拋");
  ok(enc(["hirsch"], DAY, com).e.mc === 1.5, "白鹿：沒收過的 ×1.5");
  ok(enc(["hirsch"], DAY, com, { got: { [com.id]: { n: 0, via: "catch" } } }).e.mc === 1, "白鹿：收過的不發動");
  ok(enc(["pummerin"], { ...DAY, vienna: true }, com).e.mc === 2 && enc(["pummerin"], { ...DAY, vienna: false }, com).e.mc === 1, "鐘靈：維也納整點後才 ×2");
  const sz = firstOf((o) => o.rarity === "common" && o.skill === "soothe");
  const same = firstOf((o) => o.family === sz.family && o.id !== sz.id), other = firstOf((o) => o.family !== sz.family);
  ok(enc([sz.id], DAY, same).e.mc === 1.5 && enc([sz.id], DAY, other).e.mc === 1, "同族作保：只對同族");
  const rec = enc(["gepard", "alraune"], DAY, com);
  ok(JSON.stringify(rec.e.boosts) === JSON.stringify([{ by: "gepard", key: "sprint" }, { by: "alraune", key: "scream" }]), "擲中的記在 enc.boosts");
  const rp = (() => { const s = st0([]); const e = E.startEncounter(W, s, { id: com.id }, DAY, { mr: YES(), boosts: rec.e.boosts }, []); return e; })();
  ok(rp.bonusT === 1 && rp.mf === W.moves.scream.flee, "照記下的重播：沒帶牠們也照算、不再擲");
  const none = (() => { const s = st0([mv("gepard")]); return E.startEncounter(W, s, { id: com.id }, DAY, { mr: YES(), boosts: [] }, []); })();
  ok(none.bonusT === 1 - 1 && none.boosts.length === 0, "第一次沒擲中（記成空的）：之後帶了也不會再擲");
  const s = st0([mv("kindergeige")]); const fx = [];
  ok(E.startEncounter(W, s, { id: com.id, music: true }, DAY, { mr: YES() }, fx).mc === 2 && E.startEncounter(W, st0([mv("kindergeige")]), { id: com.id }, DAY, { mr: YES() }, []).mc === 1, "神童：曲子招來的才 ×2");
}

console.log("6 拋的時候的招");
{
  const com = firstOf((o) => o.rarity === "common");
  const go = (moves, opts, rng, extra) => { const s = st0(moves); Object.assign(s, extra || {}); const fx = []; const e = E.startEncounter(W, s, { id: com.id }, DAY, {}, []); const res = E.throwOnce(W, s, e, { item: "bronze", ...opts }, rng, fx); return { res, fx, e, s }; };
  const p0 = E.catchProbability(W, { tier: "common", timing: true });
  let r = go([mv("pfingsttaube")], { timing: true, mr: YES() }, fixed(0.999));
  ok(Math.abs(r.e.lastP - Math.min(W.catch.cap, p0 * 2)) < 1e-12 && r.fx.some((x) => x.key === "tongues"), "火冠鴿：抓準時機那一拋收服 ×2");
  r = go([mv("pfingsttaube")], { timing: false, mr: YES() }, fixed(0.999));
  ok(!r.fx.some((x) => x.t === "move"), "火冠鴿：沒抓準時機不發動");
  r = go([mv("schwan")], { mr: YES() }, seq(0.999, 0));
  ok(r.res === "stay" && r.fx.some((x) => x.key === "curtain"), "月鵝：要逃的那一下留下來");
  r = go([mv("schwan")], { mr: YES(), last: true }, seq(0.999, 0));
  ok(r.res === "fled" && !r.fx.some((x) => x.t === "move"), "月鵝：最後一拋不擲（拋滿了怎樣都會走）");
  r = go([mv("schwan")], { mr: NO() }, seq(0.999, 0));
  ok(r.res === "fled", "月鵝：沒擲中照樣逃");
  const e = E.startEncounter(W, st0([mv("feuervogel")]), { id: com.id }, DAY, {}, []);
  const fx = [];
  ok(E.lastChance(W, st0([mv("feuervogel")]), e, YES(), fx)?.key === "feather" && fx[0].key === "feather", "火鳥：拋滿了多一拋（回中的那一招）");
  ok(E.lastChance(W, st0([mv("feuervogel")]), e, NO(), []) === false && E.lastChance(W, st0(), e, YES(), []) === false && E.lastChance(W, st0([mv("feuervogel")]), e, null, []) === false, "火鳥：沒擲中、沒帶、沒給 mr 都不發動");
  // mark：逃走點燭 → 下次第一拋 ×2、用掉
  const s = st0([mv("allerseelen")]);
  const e1 = E.startEncounter(W, s, { id: com.id }, DAY, {}, []);
  const f1 = [];
  E.finishEncounter(W, s, e1, false, DAY, fixed(0.999), f1, 10, YES());
  ok(s.marks[com.id]?.key === "candle" && f1.some((x) => x.key === "candle" && !x.back), "白蛾后：逃走時點燭");
  s.moves = []; // 白蛾后不隨行了也照算（燭已經點了）
  const e2 = E.startEncounter(W, s, { id: com.id }, DAY, {}, []);
  const f2 = [];
  E.throwOnce(W, s, e2, { item: "bronze" }, fixed(0.999), f2);
  ok(Math.abs(e2.lastP - E.catchProbability(W, { tier: "common" }) * 2) < 1e-12 && f2.some((x) => x.key === "candle" && x.back) && !s.marks[com.id], "下次遇到同一種：第一拋 ×2，燭用掉");
  E.throwOnce(W, s, e2, { item: "bronze" }, fixed(0.999), []);
  ok(Math.abs(e2.lastP - E.catchProbability(W, { tier: "common" })) < 1e-12, "第二拋照常");
  const sl = st0([mv("allerseelen")]);
  const el = E.startEncounter(W, sl, { id: "feuervogel" }, DAY, {}, []);
  E.finishEncounter(W, sl, el, false, DAY, fixed(0.999), [], 10, YES());
  ok(!sl.marks.feuervogel, "傳說逃走不點燭");
}

console.log("7 收到以後、結束時的招");
{
  const fin = (moves, id, caught, extra) => { const s = st0(moves); Object.assign(s, extra || {}); const fx = []; const e = E.startEncounter(W, s, { id }, DAY, {}, []); E.finishEncounter(W, s, e, caught, DAY, fixed(0.999), fx, 10, YES()); return { s, fx, e }; };
  const st1 = firstOf((o) => o.line && o.stage === 1 && W.lines[o.line].length >= 2);
  let r = fin([mv("karpfen")], st1.id, true);
  const nx = W.lines[st1.line][1];
  ok(r.s.got[nx.id]?.via === "evolve" && r.fx.some((x) => x.t === "move" && x.key === "dragongate" && x.to === nx.id) && r.fx.some((x) => x.t === "evolve" && x.to === nx.id), `龍門鯉王：收到 ${st1.id} 當場進化成 ${nx.id}`);
  r = fin([mv("karpfen")], st1.id, true, { got: { [nx.id]: { n: 0, via: "catch" } } });
  ok(!r.fx.some((x) => x.t === "move"), "龍門鯉王：下一階已經有了不發動");
  const com = firstOf((o) => o.rarity === "common");
  r = fin([mv("frostwolf")], com.id, true);
  ok(r.s.count[com.id] === 2 && r.fx.some((x) => x.t === "pack"), "霜狼：多收一隻同種");
  r = fin([mv("frostwolf")], "schwan", true);
  ok(r.s.count.schwan === 1 && !r.fx.some((x) => x.t === "pack"), "霜狼：傳說不成群");
  r = fin([mv("faschingsmaske")], "schwan", true);
  ok(!r.e.shiny && !r.fx.some((x) => x.t === "move"), "金假面：傳說不閃");
  r = fin([mv("faschingsmaske")], com.id, true);
  ok(r.e.shiny === true && r.e.maskKind === "goldleaf" && r.fx.find((x) => x.t === "caught").shiny === true, "金假面：收到那一刻變金箔異色");
  ok(r.s.items.gold === 1, "金假面：第一次異色照常送金笛");
  const lineSp = firstOf((o) => o.line && o.stage === 1);
  r = fin([mv("martinsgans")], lineSp.id, true, { got: { [lineSp.id]: { n: 0, via: "catch" } } });
  const base = fin([], lineSp.id, true, { got: { [lineSp.id]: { n: 0, via: "catch" } } });
  ok((r.s.drops[lineSp.line] || 0) === (base.s.drops[lineSp.line] || 0) + 1 || Object.keys(r.s.got).length > Object.keys(base.s.got).length, "斗篷鵝：收到重複的多一滴靈露（滿了照常進化）");
  r = fin([mv("martinsgans")], lineSp.id, true);
  ok(!r.fx.some((x) => x.t === "move"), "斗篷鵝：新收的不發動");
  r = fin([mv("meiyu")], com.id, false);
  ok(!r.fx.some((x) => x.t === "move") && r.s.items.nectar === 0, "梅霖白龍：沒下雨不發動");
  const s = st0([mv("meiyu")]); const fx = [];
  const e = E.startEncounter(W, s, { id: com.id }, { ...DAY, cat: "rain" }, {}, []);
  E.finishEncounter(W, s, e, false, { ...DAY, cat: "rain" }, fixed(0.999), fx, 10, YES());
  ok(s.items.nectar === 2 && fx.some((x) => x.key === "plumrain"), "梅霖白龍：下雨時逃走也多兩口花蜜");
  r = fin([mv("donauweibchen")], com.id, true);
  ok(r.s.items.gold === 1 && r.fx.some((x) => x.t === "gold_got" && x.src === "move"), "多瑙水后：一支金笛");
  r = fin([mv("kamel")], com.id, false);
  ok(r.s.items.gold === 1 && r.s.items.silver === 1 && r.s.items.nectar === 1, "星駝：金笛、銀環、花蜜各一");
  r = fin([mv("palmbuschen")], com.id, false);
  ok(r.s.eggs.length === 1 && r.s.eggs[0] === 0 && r.fx.some((x) => x.t === "egg"), "棕枝王：一顆蛋（這一次遭遇不算進牠的經歷）");
  r = fin([mv("nebelzypresse")], com.id, false);
  ok(r.s.amber.length === 1 && r.fx.some((x) => x.t === "amber_found"), "神木王：一塊琥珀（照琥珀規則幾天後復原）");
  const sh = firstOf((o) => o.rarity === "common" && o.skill === "shard");
  r = fin([mv(sh.id)], com.id, true);
  ok(r.s.items.shards + r.s.items.silver * W.R.silverRing.shards >= 1 && r.fx.some((x) => x.key === "glint"), "撿到亮的：多一片碎片");
}

console.log("8 追蹤傳說：沒擲中的那一天多擲一次（自己的種子）；沒帶的人那一天照舊");
{
  const hits = (moves) => {
    let n = 0, by = 0;
    for (let k = 0; k < 40; k++) {
      const s = st0(moves);
      const d = E.dayWorld(W, { date: "2026-12-24", n: 100, rise: 400, set: 1030, nextRise: 401, hours, rainDays3: [false, false, false] });
      E.rollLegends(W, s, d, "dev-t" + k, null);
      n += s.legend.pend.length; by += s.legend.pend.filter((x) => x.by).length;
    }
    return { n, by };
  };
  const a = hits([]), b = hits([{ by: "feuervogel", key: "track", p: 0.999 }]);
  ok(b.n >= a.n && b.by === b.n - a.n && b.by > 0, `平安夜 40 支手機：沒帶 ${a.n} 次、帶了 ${b.n} 次（多的 ${b.by} 次記著是誰找來的）`);
}

console.log("9 疊起來：收服仍封頂、逃走仍大於 0");
{
  for (const tier of ["common", "uncommon", "rare", "legendary"]) {
    const p = E.catchProbability(W, { tier, item: "gold", nectar: 2, timing: true, meetIdx: 9, soothe: true, mult: 2 * 2 * 2 * 1.5 * 1.5 });
    ok(p <= W.catch.cap && p > 0, `${tier}：金笛＋花蜜＋時機＋安撫＋鐘靈×燭光×火舌×利維坦×作保 → ${p.toFixed(3)}（封頂 ${W.catch.cap}）`);
  }
  const s = st0(); s.party = ["linger"];
  ok(E.fleeProbability(W, s, "common", W.moves.scream.flee) > 0, "曼德拉草＋留住：逃走仍大於 0");
}

console.log("10 舊種類表（沒有招）、存檔裡有種類表拿掉的招：照常、不丟錯");
{
  const old = JSON.parse(RAW);
  for (const k of Object.keys(old.rules.skills)) if (old.rules.skills[k] && typeof old.rules.skills[k] === "object") delete old.rules.skills[k].move;
  for (const s of old.species) delete s.move;
  const W0 = E.prepare(old);
  ok(Object.keys(W0.moves).length === 0 && W0.sp.every((o) => !o.move) && E.partyMoves(W0, ["feuervogel"]).length === 0, "舊種類表：沒有招、partyMoves 空的");
  const s = st0([{ by: "feuervogel", key: "gone", p: 0.5 }, { by: "x", key: "feather", p: 0.5 }]);
  let threw = null;
  try {
    E.drawStir(W0, s, NIGHT, fixed(0.5), {}, YES());
    const e = E.startEncounter(W0, s, { id: "feuervogel" }, DAY, { mr: YES() }, []);
    E.throwOnce(W0, s, e, { item: "bronze", timing: true, mr: YES() }, fixed(0.999), []);
    E.finishEncounter(W0, s, e, true, DAY, fixed(0.999), [], 10, YES());
    E.drawStir(W, s, NIGHT, fixed(0.5), {}, YES());
  } catch (err) { threw = err; }
  ok(threw === null, "存檔裡的招種類表沒有了：略過、不丟錯");
}

// ───────── game.js：推播偷看與真的打開同一隻（隊伍帶抽種時的招）、遇見回那一行、舊存檔補上 moves ─────────
console.log("11 game.js：抽種時的招，推播偷看釘的那一隻＝真的打開那一隻；遇見回那一行；舊存檔補上 moves");
{
  const WX = JSON.parse(readFileSync(here + "fixtures/wx_2026-12-08.json", "utf8"));
  const SP = JSON.parse(RAW); // 測試用：把這幾招的機率調高，讓這條路一定跑到（只在這個測試裡）
  // 抽種時的招（2026-12-16 晚起傳說的「改此刻」：雨、春、夜）調高；遇見時的招一半一半，換隨行再遇見才看得出有沒有重擲
  for (const s of SP.species) if (["leviathan", "hirsch", "johannisfeuer"].includes(s.id)) s.move.p = 0.9;
  for (const s of SP.species) if (["gepard", "alraune"].includes(s.id)) s.move.p = 0.5;
  class FakeLS { constructor() { this.m = new Map(); } get length() { return this.m.size; } key(i) { return [...this.m.keys()][i] ?? null; } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } }
  globalThis.window = {};
  globalThis.localStorage = new FakeLS();
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.endsWith("/species.json")) return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(SP)) };
    if (/music\.json$/.test(u)) return { ok: false, status: 404, json: async () => ({}) };
    if (u.startsWith("https://api.open-meteo.com/")) return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(WX)) };
    throw new Error("沒想到的 fetch " + u);
  };
  const G = await import("../../assets/bailing/game.js");
  const K = G.KEYS;
  const DATE = "2026-12-08";
  const at = (date, minutes) => { window.__blNow = { date, minutes }; };
  const toMin = (m) => +m.slice(0, 2) * 60 + +m.slice(2);
  const BASE = Math.round(Date.UTC(2026, 11, 8) / 864e5) * 1440; // DATE 那天 00:00 的絕對分鐘
  let devs = 0, recsN = 0, withMv = 0, bad = 0, lines = 0, named = 0, swaps = 0, reroll = 0;
  for (let k = 0; k < 40; k++) {
    for (const x of Object.keys(window)) delete window[x];
    globalThis.localStorage = new FakeLS();
    localStorage.setItem(K.device, `mv-${k}`);
    G.reload(); await G.ready();
    at("2026-12-07", 1200); await G.look();
    window.__blGrant = { ids: ["leviathan", "hirsch", "johannisfeuer", "gepard", "alraune", "einhorn"] }; G.house();
    G.setParty(k % 2 ? ["gepard", "alraune", "einhorn"] : ["leviathan", "hirsch", "johannisfeuer"]);
    if (k === 0) G.rename("einhorn", "小白");
    at(DATE, 450);
    const p = await G.pushPlan();
    if (!p || !p.at.length) continue;
    devs++;
    const pins = JSON.parse(localStorage.getItem(K.save)).pins.slots;
    const snap = new Map(); for (const [k2, v] of localStorage.m) snap.set(k2, v);
    for (const a of p.at) {
      globalThis.localStorage = new FakeLS(); for (const [k2, v] of snap) localStorage.m.set(k2, v);
      G.reload(); await G.ready();
      at(DATE, toMin(a.m) + 1);
      const sc = await G.look();
      for (const w of pins[a.slot].recs) {
        recsN++;
        if (w.moves) withMv++;
        const got = sc.stirs.find((s) => s.key === w.key);
        const T = BASE + toMin(a.m) + 1, due = w.legend ? w.at <= T && T < w.until : w.at <= T && T < w.at + 240; // 推的那一隻到時還在不在（待四小時）
        // 到時還在的（超過一個時辰 cap 場、算走掉的不在：那是來的時鐘的事，跟招無關）就要是同一隻、同樣的異色與大小
        if (due && got && (got.id !== w.id || !!got.shiny !== !!w.shiny || got.size !== w.size)) bad++;
        if (got && got.status === "wait") {
          const m = G.meet(got.uid, { nectar: 0 });
          if (w.moves && m && m.moves.length) { lines++; if (m.moves.every((x) => x.say && !x.say.includes("{名}"))) named++; }
          G.leave(got.uid);
          const pt = G.party(); G.setParty([...pt].reverse().slice(0, 2)); // 換隨行的順序與組成再遇見：遇見時的招照第一次記下的
          const m2 = G.meet(got.uid, { nectar: 0 });
          if (m && m2) { swaps++; if (JSON.stringify(m.moves.map((x) => x.key)) !== JSON.stringify(m2.moves.map((x) => x.key))) reroll++; }
          G.leave(got.uid); G.setParty(pt);
        }
      }
    }
  }
  ok(devs > 0 && recsN > 0 && withMv > 0, `這條路有跑到：${devs} 支手機、釘了 ${recsN} 隻、其中 ${withMv} 隻是招換來的`);
  ok(bad === 0, `推播釘的那一隻＝到時打開那一隻（${bad} 次不對）`);
  ok(lines > 0 && named === lines, `遇見時回那一行、{名} 都換成名字（${named}／${lines}）`);
  ok(swaps > 0 && reroll === 0, `走開、換隨行的順序與組成再遇見：招一樣（${swaps} 次裡 ${reroll} 次變了）`);
  // 舊存檔：沒有 moves、marks → 讀進來照隨行補上
  const sv = JSON.parse(localStorage.getItem(K.save));
  delete sv.state.moves; delete sv.state.marks;
  localStorage.setItem(K.save, JSON.stringify(sv));
  G.reload(); await G.ready();
  G.setParty(G.party()); // 存一次
  const sv2 = JSON.parse(localStorage.getItem(K.save));
  ok(Array.isArray(sv2.state.moves) && sv2.state.moves.length === G.party().length && G.party().length > 0 && sv2.state.marks && typeof sv2.state.marks === "object", "舊存檔（沒有 moves、marks）：讀進來照隨行補上");
  ok(G.moveOf("feuervogel").zh === "火鳥的羽毛" && G.moveOf(SP.species.find((x) => x.rarity === "common").id).zh, "圖鑑用的 moveOf：傳說、常見都拿得到自己那一招");
}

console.log("12 真的種類表（2026-12-16 晚起一種一個專長）：每一種自己一招、越稀有能用的招越大、共用專長不再帶");
{
  const ALLOW = { common: ["gift", "boost", "timing", "mark", "size"], uncommon: ["gift", "boost", "timing", "mark", "size", "hold", "newDraw", "dupeDrop"] };
  ALLOW.rare = [...ALLOW.uncommon, "tierUp", "pack", "lastChance", "evolveNow", "shiny"]; ALLOW.amber = ALLOW.rare;
  const NL = WR.sp.filter((o) => o.rarity !== "legendary"), L = WR.sp.filter((o) => o.rarity === "legendary");
  ok(NL.length === 476 && NL.every((o) => o.move && o.move.key === "sp_" + o.id && WR.moves[o.move.key].owner === o.id && !WR.moves[o.move.key].legend), `非傳說 ${NL.length} 種都有自己那一招（key＝sp_種 id）`);
  ok(L.every((o) => o.move && WR.moves[o.move.key].legend === o.id), "24 隻傳說照舊各有自己那一招");
  ok(new Set(WR.sp.map((o) => o.move.key)).size === WR.sp.length, `${WR.sp.length} 招的 key 都不一樣`);
  ok(Object.values(WR.moves).every((d) => !d.skill), "種類表不再有共用專長的招（rules.skills 只剩名字）");
  const bad = NL.filter((o) => !ALLOW[o.rarity].includes(WR.moves[o.move.key].kind));
  ok(bad.length === 0, `越稀有能用的招越大：常見只做小事、傳說專用的金假面與追蹤傳說只有傳說有（不合 ${bad.map((o) => o.id).join("、") || "0"}）`);
  ok(WR.sp.every((o) => o.move.p > 0 && o.move.p < 1), "每一招都是機率（0 和 1 之間），不保底");
  const T = Object.values(WR.moves);
  ok(T.every((d) => d.zh && d.desc && d.say && d.say.includes("{名}") || d.legend), "非傳說每一招都有名字、說明、發動那一行（含 {名}）");
  ok(T.every((d) => [...d.desc].length <= 40), `說明都在 40 字內（最長 ${Math.max(...T.map((d) => [...d.desc].length))} 字）`);
  ok(T.filter((d) => d.kind === "mark").every((d) => d.sayBack) && T.filter((d) => d.kind === "evolveNow").every((d) => d.say.includes("{to}")), "記號類有回來那一行、當場進化寫得出變成誰");
  ok(new Set(T.map((d) => d.zh)).size === T.length, "500 個專長名不重複");
  const NLm = NL.map((o) => WR.moves[o.move.key]);
  ok(NLm.every((d) => /有時|偶爾|常常/.test(d.desc)), "非傳說每一招的說明都寫明是「有時／偶爾」（只用機率，不讀成每次都會）");
  ok(!NLm.some((d) => ["tierUp", "newDraw"].includes(d.kind) && d.when && d.when.music), "換種的招不配「曲子招來」（曲子招來的那一隻引擎不換種，配了永遠不發動）");
  ok(WR.sp.every((o) => E.partyKey(WR, o.id) === null), "共用專長全停：每一種 partyKey 都是空的（留住、安撫、採花蜜……不再生效）");
  // 舊存檔：game.js 載入時照隨行的種重算 state.party，帶的是 nectar 的那隻現在什麼都不加
  const nec = W.sp.find((o) => o.skill === "nectar" && o.rarity === "common");
  const s = E.newState(0); s.party = [nec.id].map((id) => E.partyKey(WR, id)).filter(Boolean); const n0 = s.items.nectar;
  E.beginDay(WR, s, E.dayWorld(WR, { date: "2026-12-20", n: 5, rise: 400, set: 1030, nextRise: 401, hours, rainDays3: [false, false, false] }), E.makeCtx(WR, day, 450), fixed(0.5), null);
  ok(s.party.length === 0 && s.items.nectar === n0, "舊存檔隨行有「會採花蜜」那一種：重算後不再每天多一口花蜜");
}

console.log(`\n${pass} 過、${fail} 沒過`);
process.exit(fail ? 1 : 0);
