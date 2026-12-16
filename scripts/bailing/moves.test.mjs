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

console.log("13 傳說新招（真資料 WR，2026-12-16 晚）：24 隻各一個別隻做不到的專長，每一招都要在引擎做錯時失敗");
{
  const LG = WR.sp.filter((o) => o.rarity === "legendary"), NLg = WR.sp.filter((o) => o.rarity !== "legendary");
  const NEWK = ["encore", "amp", "sky", "recall", "stay", "meet", "share", "refund", "bell", "hatch", "amberNow", "dawnGift"];
  // ── 資料 ──
  ok(LG.length === 24 && LG.every((o) => o.move && o.move.key === "lg_" + o.id && WR.moves[o.move.key].legend === o.id), "24 隻傳說的招 key 都是 lg_<id>");
  const kindsLg = new Set(LG.map((o) => WR.moves[o.move.key].kind));
  ok(NEWK.every((k) => kindsLg.has(k)), "新種類（" + NEWK.join("、") + "）傳說都有用到");
  ok(NLg.every((o) => !NEWK.includes(WR.moves[o.move.key].kind)), "新種類只出現在傳說，其餘 476 種沒有");
  ok(LG.every((o) => !/[0-9]/.test(WR.moves[o.move.key].desc)) && LG.every((o) => /有時|偶爾|常常/.test(WR.moves[o.move.key].desc)), "傳說說明沒有阿拉伯數字、都寫明有時／偶爾／常常");
  ok(LG.every((o) => WR.moves[o.move.key].say.includes("{名}")), "傳說發動那一行都含 {名}");
  ok(LG.every((o) => o.move.p > 0 && o.move.p < 1), "傳說每一招都是機率（不保底）");

  // ── 共用的小工具 ──
  const hoursRain = Array.from({ length: 72 }, () => ({ code: 61, temp: 12, precip: 2, visibility: 8000, cape: 0 }));
  const mkDay = (hh) => E.dayWorld(WR, { date: "2026-02-10", n: 10, rise: 370, set: 1050, nextRise: 371, hours: hh, rainDays3: [false, false, false] });
  const dayC = mkDay(hours), dayRn = mkDay(hoursRain);
  const cxR = (d, t, extra = {}) => ({ ...E.makeCtx(WR, d, t), ...extra });
  const DAYc = cxR(dayC, 700), NIGHTc = cxR(dayC, 1300), RAINc = cxR(dayRn, 700);
  ok(DAYc.slot === "day" && DAYc.cat === "clear" && NIGHTc.slot === "night" && RAINc.cat === "rain", "（前提）測試的此刻：白天晴、夜、白天雨");
  const mR = (by) => ({ by, key: WR.byId[by].move.key, p: WR.byId[by].move.p });
  const sR = (...ids) => { const s = E.newState(0); s.moves = ids.map(mR); s.today = { date: "2026-02-10", n: 10, done: {}, music: false }; return s; };
  const hasLine = (res, key) => !!(res && (res.moves || []).some((x) => x.key === key));
  const mvFx = (fx, key, pred) => fx.some((e) => e.t === "move" && e.key === key && (!pred || pred(e)));
  const com = WR.sp.find((o) => o.rarity === "common" && !o.line);
  const mkEnc = (st, ctx = DAYc, id = com.id, opts = {}, fx = []) => E.startEncounter(WR, st, { id }, ctx, opts, fx);
  const countRng = (v) => { const r = { n: 0, random: () => { r.n++; return v; }, int: () => 0, state: () => 0 }; return r; };

  // ── encore 謝幕 ──
  {
    const enc = mkEnc(sR("schwan")), fx = [];
    ok(E.encore(WR, sR("schwan"), enc, YES(), fx) === true && mvFx(fx, "lg_schwan"), "謝幕：擲中回 true、寫那一行");
    ok(E.encore(WR, sR("schwan"), enc, NO(), []) === false, "謝幕：沒擲中不發動");
    ok(E.encore(WR, sR(), enc, YES(), []) === false && E.encore(WR, sR("schwan"), enc, null, []) === false, "謝幕：沒帶、沒給 mr 不發動");
    const lg = mkEnc(sR("schwan"), DAYc, "feuervogel");
    ok(lg.legend === true && E.encore(WR, sR("schwan"), lg, YES(), []) === false, "謝幕：傳說逃走不重來（傳說不發動）");
  }

  // ── amp 火舌 ──
  {
    const lcFx = [];
    const r1 = E.lastChance(WR, sR("feuervogel", "pfingsttaube"), mkEnc(sR()), seq(0.999, 0, 0), lcFx);
    ok(r1 && r1.key === "lg_feuervogel" && mvFx(lcFx, "lg_pfingsttaube", (e) => e.as === "lastChance") && mvFx(lcFx, "lg_feuervogel"), "火舌：別隻沒中，火舌中、再擲中了 → 中了＋多一行（as＝被幫的那一招）");
    ok(E.lastChance(WR, sR("feuervogel", "pfingsttaube"), mkEnc(sR()), seq(0.999, 0, 0.999), []) === false, "火舌：再擲那一招還是沒中 → 沒中");
    ok(E.lastChance(WR, sR("feuervogel", "pfingsttaube"), mkEnc(sR()), seq(0.999, 0.999, 0), []) === false, "火舌：火舌自己沒擲中 → 不再擲、沒中");
    ok(E.lastChance(WR, sR("feuervogel"), mkEnc(sR()), seq(0.999, 0, 0), []) === false, "沒帶火舌：沒中就是沒中");
    // 自己那一招不幫：別人的招 by 是火舌自己（編出來的存檔）→ 不替自己再擲
    const own = sR("pfingsttaube"); own.moves.unshift({ by: "pfingsttaube", key: "lg_feuervogel", p: 0.45 });
    ok(E.lastChance(WR, own, mkEnc(sR()), seq(0.999, 0, 0), []) === false, "火舌：by 是火舌自己的那一招不幫");
    // 亂數取用數：沒帶火舌跟以前一樣（只取擲的那一個），帶了火舌才多取
    const a = countRng(0.999); E.drawStir(WR, sR("leviathan"), DAYc, fixed(0.99), {}, a);
    const b = countRng(0.999); E.drawStir(WR, sR("leviathan", "pfingsttaube"), DAYc, fixed(0.99), {}, b);
    ok(a.n === 1 && b.n === 2, `沒帶火舌：這一處的招亂數取 ${a.n} 個（＝只擲利維坦）；帶了才多取火舌那 1 個（${b.n}）`);
    let same = 0;
    for (let k = 0; k < 100; k++) {
      const seed = E.slotSeed("dev-13", "2026-02-10", "k" + k);
      const x = E.drawStir(WR, sR(), NIGHTc, E.makeRng(seed), {}), y = E.drawStir(WR, sR("goldhahn", "pummerin", "einhorn"), NIGHTc, E.makeRng(seed), {}, NO());
      if (JSON.stringify(x) === JSON.stringify(y)) same++;
    }
    ok(same === 100, `沒帶火舌：同一串亂數下 drawStir 的結果跟沒帶招一樣（${same}／100）`);
    // drawStir：利維坦沒中、火舌中、再擲中 → 這一處改成雨，多一行火舌
    const ds = E.drawStir(WR, sR("leviathan", "pfingsttaube"), DAYc, fixed(0.99), {}, seq(0.999, 0, 0));
    ok(ds.ctx && ds.ctx.cat === "rain" && hasLine(ds, "lg_leviathan") && hasLine(ds, "lg_pfingsttaube"), "火舌：抽種時利維坦沒中、火舌幫中了 → 改成雨、多一行火舌");
    const dn = E.drawStir(WR, sR("leviathan", "pfingsttaube"), DAYc, fixed(0.99), {}, seq(0.999, 0.999, 0.999));
    ok(!dn.ctx && !hasLine(dn, "lg_pfingsttaube"), "火舌：火舌也沒擲中 → 不改、不寫那一行");
  }

  // ── sky 改此刻 ──
  {
    const rain = E.drawStir(WR, sR("leviathan"), DAYc, fixed(0.99), {}, YES());
    ok(rain.ctx && rain.ctx.cat === "rain" && hasLine(rain, "lg_leviathan"), "暴雨利維坦：晴天擲中 → res.ctx.cat 是 rain、寫那一行");
    ok(!E.drawStir(WR, sR("leviathan"), DAYc, fixed(0.99), {}, NO()).ctx, "利維坦：沒擲中不改");
    const wet = E.drawStir(WR, sR("leviathan"), RAINc, fixed(0.99), {}, YES()), wet2 = E.drawStir(WR, sR("leviathan"), cxR(dayRn, 700, { cat: "storm" }), fixed(0.99), {}, YES());
    ok(!wet.ctx && !hasLine(wet, "lg_leviathan") && !wet2.ctx, "利維坦：已經下雨（含雷雨）不擲、不寫");
    const cnt = countRng(0); E.drawStir(WR, sR("leviathan"), RAINc, fixed(0.99), {}, cnt);
    ok(cnt.n === 0, "利維坦：已經下雨連亂數都不取");
    const spr = E.drawStir(WR, sR("hirsch"), DAYc, fixed(0.99), {}, YES());
    ok(spr.ctx && spr.ctx.season === "spring" && DAYc.season !== "spring" && hasLine(spr, "lg_hirsch"), "春分白鹿：此刻改成春天、寫那一行");
    ok(!E.drawStir(WR, sR("hirsch"), cxR(dayC, 700, { season: "spring" }), fixed(0.99), {}, YES()).ctx, "白鹿：已經是春天不擲");
    const nt = E.drawStir(WR, sR("johannisfeuer"), DAYc, fixed(0.99), {}, YES());
    ok(nt.ctx && nt.ctx.slot === "night" && hasLine(nt, "lg_johannisfeuer"), "聖約翰火蛾后：白天改成夜、寫那一行");
    ok(!E.drawStir(WR, sR("johannisfeuer"), NIGHTc, fixed(0.99), {}, YES()).ctx, "火蛾后：已經是夜不擲");
    const orig = JSON.stringify(DAYc); ok(JSON.stringify(DAYc) === orig && !Object.is(rain.ctx, DAYc), "改此刻是複製一份，不動原本的 ctx");
    const mu = E.drawStir(WR, sR("kindergeige"), { ...DAYc, musicKey: null }, fixed(0.99), {}, YES());
    ok(mu.music === true && hasLine(mu, "lg_kindergeige"), "神童小提琴王：曲子招來的那一隻（res.music 為真）、寫那一行");
    const mu0 = E.drawStir(WR, sR("kindergeige"), { ...DAYc, musicKey: "zz_no_such_composer" }, fixed(0.99), {}, YES());
    ok(mu0 && mu0.music === false && !hasLine(mu0, "lg_kindergeige"), "小提琴王：抽不到曲子那一隻 → 不寫那一行");
    const mu1 = E.drawStir(WR, sR("kindergeige"), { ...DAYc, musicKey: null }, fixed(0.99), { music: true }, YES());
    const cm = countRng(0); const mu2 = E.drawStir(WR, sR("kindergeige"), { ...DAYc, musicKey: null }, fixed(0.99), { music: true }, cm);
    ok(!hasLine(mu1, "lg_kindergeige") && !hasLine(mu2, "lg_kindergeige") && cm.n === 0, "小提琴王：本來就是曲子招來的不擲（連亂數都不取）");
    ok(!E.drawStir(WR, sR("kindergeige"), { ...DAYc, musicKey: null }, fixed(0.99), {}, NO()).music, "小提琴王：沒擲中不招");
  }

  // ── recall 逃走過的回來 ──
  {
    const base = E.drawStir(WR, sR(), DAYc, fixed(0.99), {});
    const X = WR.sp.find((o) => o.rarity === "common" && o.id !== base.id), LGd = WR.sp.find((o) => o.rarity === "legendary"), AM = WR.sp.find((o) => o.rarity === "amber");
    const withSeen = (...ids) => { const s = sR("allerseelen"); for (const i of ids) s.seen[i] = ["clear"]; return s; };
    const rc = E.drawStir(WR, withSeen(X.id), DAYc, fixed(0.99), {}, YES());
    ok(rc.id === X.id && hasLine(rc, "lg_allerseelen"), `萬靈白蛾后：換成遇過沒收過的（${X.id}）、寫那一行`);
    ok(E.drawStir(WR, withSeen(X.id), DAYc, fixed(0.99), {}, NO()).id === base.id, "萬靈：沒擲中不換");
    const s2 = withSeen(X.id); s2.got[X.id] = { n: 0, via: "catch" };
    ok(E.drawStir(WR, s2, DAYc, fixed(0.99), {}, YES()).id === base.id, "萬靈：收過的不換");
    ok(E.drawStir(WR, withSeen(LGd.id), DAYc, fixed(0.99), {}, YES()).id === base.id && E.drawStir(WR, withSeen(AM.id), DAYc, fixed(0.99), {}, YES()).id === base.id, "萬靈：遇過的傳說、古生靈不算");
    const e0 = E.drawStir(WR, sR("allerseelen"), DAYc, fixed(0.99), {}, YES());
    ok(e0.id === base.id && !hasLine(e0, "lg_allerseelen"), "萬靈：沒有遇過沒收過的 → 不發動、不寫那一行");
  }

  // ── stay 多待 ──
  {
    const n1 = E.drawStir(WR, sR("sternfalter"), NIGHTc, fixed(0.99), {}, YES());
    ok(n1.stay === WR.moves.lg_sternfalter.minutes && hasLine(n1, "lg_sternfalter"), `夜之后星蛾：夜裡 r.stay＝${n1.stay} 分鐘、寫那一行`);
    ok(E.drawStir(WR, sR("sternfalter"), DAYc, fixed(0.99), {}, YES()).stay === undefined, "星蛾：白天不發動");
    ok(E.drawStir(WR, sR("sternfalter"), NIGHTc, fixed(0.99), {}, NO()).stay === undefined, "星蛾：沒擲中不發動");
  }

  // ── meet 當最後一次見面 ──
  {
    const L = WR.meet.length - 1, fx = [];
    const enc = mkEnc(sR("einhorn"), DAYc, "feuervogel", { mr: YES() }, fx);
    const lm = fx.find((e) => e.t === "legend_meet");
    ok(enc.meetIdx === L && enc.last === true && lm.idx === L && lm.last === true && mvFx(fx, "lg_einhorn"), "平安夜獨角獸：遇到傳說 enc.meetIdx 變最後一格、legend_meet fx 也跟著改、寫那一行");
    const fx0 = [], e0 = mkEnc(sR("einhorn"), DAYc, "feuervogel", { mr: NO() }, fx0);
    ok(e0.meetIdx === 0 && !e0.last && fx0.find((e) => e.t === "legend_meet").idx === 0, "獨角獸：沒擲中照蹤跡數");
    const e1 = mkEnc(sR("einhorn"), DAYc, com.id, { mr: YES() }, []);
    ok(e1.meetIdx === null && !e1.boosts.length, "獨角獸：不是傳說不發動");
    const sT = sR("einhorn"); sT.traces.feuervogel = 9; const fxT = [];
    mkEnc(sT, DAYc, "feuervogel", { mr: YES() }, fxT);
    ok(!mvFx(fxT, "lg_einhorn"), "獨角獸：本來就是最後一次不擲、不寫");
    const rp = mkEnc(sR(), DAYc, "feuervogel", { boosts: enc.boosts }, []);
    ok(rp.meetIdx === L && rp.last, "獨角獸：照遇見時記下的重播（enc.boosts），換了隨行也一樣");
    const pe = E.catchProbability(WR, { tier: "legendary", meetIdx: enc.meetIdx });
    ok(pe === WR.meet[L], "最後一次見面的收服底＝meetingCatch 最後一格");
  }

  // ── boost：allDay、timing ──
  {
    const st = sR("meiyu"), fx = [];
    const e1 = mkEnc(st, RAINc, com.id, { mr: YES() }, fx);
    ok(e1.mc === 1.5 && st.today.allDay && st.today.allDay.lg_meiyu === true && mvFx(fx, "lg_meiyu"), "梅霖白龍：下雨擲中 → 這一場 ×1.5、state.today.allDay 記著");
    const fxB = [], e2 = mkEnc(st, DAYc, com.id, { mr: NO() }, fxB);
    ok(e2.mc === 1.5 && e2.boosts.some((b) => b.key === "lg_meiyu"), "梅霖白龍：同一天下一場（不下雨、擲不中）也照算、不再擲");
    const cnt = countRng(0.999); mkEnc(st, DAYc, com.id, { mr: cnt }, []);
    ok(cnt.n === 0, "梅霖白龍：已經發動的那一天，下一場連亂數都不取");
    const st2 = sR("meiyu"); st2.today = { date: "2026-02-11", n: 11, done: {}, music: false };
    ok(mkEnc(st2, DAYc, com.id, { mr: NO() }, []).mc === 1, "梅霖白龍：換一天沒了");
    ok(mkEnc(sR("meiyu"), DAYc, com.id, { mr: YES() }, []).mc === 1, "梅霖白龍：不下雨第一次不發動");
    const sa = sR("alraune");
    const ea = mkEnc(sa, DAYc, com.id, { mr: YES() }, []), eb = mkEnc(sa, DAYc, com.id, { mr: NO() }, []);
    ok(ea.mf === 0.5 && eb.mf === 0.5 && sa.today.allDay.lg_alraune === true, "曼德拉草王：擲中今天整天都比較不逃（第二場不擲也照算）");
    const eg = mkEnc(sR("gepard"), DAYc, com.id, { mr: YES() }, []), eh = mkEnc(sR("gepard"), DAYc, com.id, { mr: NO() }, []);
    ok(eg.autoT === true && !eh.autoT, "獵戶流星豹：擲中 enc.autoT；沒中沒有");
    const er = mkEnc(sR(), DAYc, com.id, { boosts: eg.boosts }, []);
    ok(er.autoT === true, "獵戶流星豹：照記下的重播");
    // 火舌幫 boost 中了：寫成 as boost、記進 boosts
    const fa = [], ea2 = mkEnc(sR("gepard", "pfingsttaube"), DAYc, com.id, { mr: seq(0.999, 0, 0) }, fa);
    ok(ea2.autoT === true && mvFx(fa, "lg_pfingsttaube", (e) => e.as === "boost") && ea2.boosts.some((b) => b.key === "lg_pfingsttaube"), "火舌幫遇見時的招中了：寫成 as boost、記進 enc.boosts");
  }

  // ── bell、refund、free、bonus、hold.noCount ──
  {
    const stB = sR("pummerin"), eB = mkEnc(stB), fxB = [];
    E.throwOnce(WR, stB, eB, { item: "bronze", mr: YES() }, fixed(0.999), fxB);
    const pg = E.catchProbability(WR, { tier: eB.tier, item: "gold", nectar: eB.nectar, meetIdx: eB.meetIdx, mult: 1 }), pb = E.catchProbability(WR, { tier: eB.tier, item: "bronze", nectar: eB.nectar, meetIdx: eB.meetIdx, mult: 1 });
    ok(pg > pb && eB.lastP === pg && mvFx(fxB, "lg_pummerin"), `新年鐘聲：銅鈴那一拋 lastP＝金笛的收服率（${eB.lastP.toFixed(3)}，銅鈴本來 ${pb.toFixed(3)}）`);
    const stN = sR("pummerin"), eN = mkEnc(stN); E.throwOnce(WR, stN, eN, { item: "bronze", mr: NO() }, fixed(0.999), []);
    ok(eN.lastP === pb, "新年鐘聲：沒擲中照銅鈴");
    const stS = sR("pummerin"); stS.items.silver = 1; const eS = mkEnc(stS); E.throwOnce(WR, stS, eS, { item: "silver", mr: YES() }, fixed(0.999), []);
    ok(eS.lastP === E.catchProbability(WR, { tier: eS.tier, item: "silver", nectar: eS.nectar, meetIdx: eS.meetIdx, mult: 1 }), "新年鐘聲：拋銀環不發動");
    // refund
    const stR = sR("donauweibchen"); stR.items.gold = 1; const eR = mkEnc(stR), fxR = [];
    const rr = E.throwOnce(WR, stR, eR, { item: "gold", mr: YES() }, fixed(0.999), fxR);
    ok(rr === "stay" && stR.items.gold === 1 && mvFx(fxR, "lg_donauweibchen") && fxR.some((e) => e.t === "gold_got"), "多瑙水后：金笛沒收到 → 補回 1 個、寫那一行");
    const stR0 = sR("donauweibchen"); stR0.items.gold = 1; E.throwOnce(WR, stR0, mkEnc(stR0), { item: "gold", mr: NO() }, fixed(0.999), []);
    ok(stR0.items.gold === 0, "水后：沒擲中金笛就是用掉了");
    const stRb = sR("donauweibchen"); stRb.items.gold = 1; const fxb = [];
    E.throwOnce(WR, stRb, mkEnc(stRb), { item: "bronze", mr: YES() }, fixed(0.999), fxb);
    ok(stRb.items.gold === 1 && !mvFx(fxb, "lg_donauweibchen"), "水后：拋的是銅鈴不發動（不憑空多金笛）");
    const stRc = sR("donauweibchen"); stRc.items.gold = 1; E.throwOnce(WR, stRc, mkEnc(stRc), { item: "gold", mr: YES() }, fixed(0), []);
    ok(stRc.items.gold === 0, "水后：金笛收到了不補");
    // free、bonus
    const stF = sR(); stF.items.gold = 2; const fxF = [];
    E.throwOnce(WR, stF, mkEnc(stF), { item: "gold", free: true }, fixed(0.999), fxF);
    ok(stF.items.gold === 2 && !fxF.some((e) => e.t === "gold_used"), "free：那一拋不扣道具、沒有 gold_used");
    const stF0 = sR(); stF0.items.gold = 2; E.throwOnce(WR, stF0, mkEnc(stF0), { item: "gold" }, fixed(0.999), []);
    ok(stF0.items.gold === 1, "沒給 free：照扣");
    const e1 = mkEnc(sR()), e2 = mkEnc(sR());
    E.throwOnce(WR, sR(), e1, { item: "bronze" }, fixed(0.999), []); E.throwOnce(WR, sR(), e2, { item: "bronze", bonus: 2 }, fixed(0.999), []);
    ok(e2.lastP === Math.min(WR.catch.cap, e1.lastP * 2) && e2.lastP > e1.lastP, `bonus：另乘 ${(e2.lastP / e1.lastP).toFixed(2)} 倍（${e1.lastP.toFixed(3)} → ${e2.lastP.toFixed(3)}）`);
    // hold.noCount：game 層退回拋數看 fx 有這一招、參數在
    const stH = sR("goldhahn"), fxH = [];
    const rh = E.throwOnce(WR, stH, mkEnc(stH), { item: "bronze", mr: YES() }, seq(0.999, 0), fxH);
    ok(rh === "stay" && mvFx(fxH, "lg_goldhahn", (e) => !e.as) && WR.moves.lg_goldhahn.noCount === true && WR.moves[fxH.find((e) => e.t === "move").key].kind === "hold", "金雞：要逃那一下被拉住，fx 有 hold 那一招（game.js 照 noCount 退回拋數）");
    const rhL = E.throwOnce(WR, sR("goldhahn"), mkEnc(sR()), { item: "bronze", mr: YES(), last: true }, seq(0.999, 0), []);
    ok(rhL === "fled", "金雞：最後一拋不擲（拋滿了怎樣都會走）");
    ok(E.throwOnce(WR, sR("goldhahn"), mkEnc(sR()), { item: "bronze", mr: NO() }, seq(0.999, 0), []) === "fled", "金雞：沒擲中照逃");
  }

  // ── leap、kin、share ──
  {
    const line3 = Object.values(WR.lines).find((l) => l.length >= 3), s1 = line3[0];
    const run = (mr) => { const st = sR("karpfen"), fx = [], enc = mkEnc(st, DAYc, s1.id, {}, fx); E.finishEncounter(WR, st, enc, true, DAYc, fixed(0.999), fx, 10, mr); return { st, fx }; };
    const a = run(seq(0, 0));
    ok(a.st.got[line3[1].id]?.via === "evolve" && a.st.got[line3[2].id]?.via === "evolve" && a.fx.filter((e) => e.t === "evolve").length === 2, `龍門鯉王：中了跳兩階（${s1.id} → ${line3[1].id} → ${line3[2].id}）、兩條 evolve fx`);
    const b = run(seq(0, 0.999));
    ok(b.st.got[line3[1].id] && !b.st.got[line3[2].id] && b.fx.filter((e) => e.t === "evolve").length === 1, "鯉王：leap 沒擲中只跳一階");
    const c = run(seq(0.999, 0));
    ok(!c.st.got[line3[1].id] && c.fx.filter((e) => e.t === "evolve").length === 0, "鯉王：evolveNow 沒擲中不進化、也不跳");
    // kin
    const fam = {};
    for (const y of WR.sp) if (y.rarity !== "legendary" && y.rarity !== "amber" && (!y.line || y.stage === 1)) (fam[y.family] ||= []).push(y);
    const grp = Object.values(fam).find((g) => g.length >= 2), o = grp[0];
    const kinRun = (own) => { const st = sR("frostwolf"), fx = []; for (const y of own) st.got[y.id] = { n: 0, via: "catch" }; const enc = mkEnc(st, DAYc, o.id, {}, fx); E.finishEncounter(WR, st, enc, true, DAYc, fixed(0.999), fx, 10, YES()); return { st, fx }; };
    const k1 = kinRun([]);
    const via = Object.entries(k1.st.got).filter(([, v]) => v.via === "pack").map(([id]) => WR.byId[id]);
    ok(via.length === 1 && via[0].id !== o.id && via[0].family === o.family && (!via[0].line || via[0].stage === 1) && via[0].rarity !== "legendary" && k1.fx.some((e) => e.t === "pack" && e.id === via[0].id) && !k1.st.got[o.id].via.includes("pack"), `北風霜狼：跟來同族沒收過的第一階（${via[0] && via[0].id}，同族 ${o.family}）`);
    const k2 = kinRun(grp.slice(1));
    ok(Object.values(k2.st.got).every((v) => v.via !== "pack") && k2.st.count[o.id] === 2 && k2.fx.some((e) => e.t === "pack" && e.id === o.id), "霜狼：同族都收過了 → 照舊再來一隻同一種");
    const k3 = (() => { const st = sR("frostwolf"), fx = []; const enc = mkEnc(st, DAYc, o.id, {}, fx); E.finishEncounter(WR, st, enc, true, DAYc, fixed(0.999), fx, 10, NO()); return st; })();
    ok(Object.keys(k3.got).length === 1, "霜狼：沒擲中不跟來");
    // share
    const ln = (id) => WR.byId[id].line, A1 = WR.sp.find((x) => x.rarity === "common" && x.line), A2 = WR.sp.find((x) => x.rarity === "common" && x.line && x.line !== A1.line);
    const shareRun = (mr, dupe = true) => { const st = sR("martinsgans", A1.id, A2.id); if (dupe) st.got[com.id] = { n: 0, via: "catch" }; const fx = [], enc = mkEnc(st, DAYc, com.id, {}, fx); E.finishEncounter(WR, st, enc, true, DAYc, fixed(0.999), fx, 10, mr); return { st, fx }; };
    const sh = shareRun(YES());
    ok(sh.st.drops[ln(A1.id)] === 1 && sh.st.drops[ln(A2.id)] === 1 && Object.keys(sh.st.drops).length === 2 && mvFx(sh.fx, "lg_martinsgans"), "聖馬丁斗篷鵝：收到重複，隊上別隻的線各加 1 滴、別的線都沒加");
    ok(Object.keys(shareRun(NO()).st.drops).length === 0, "斗篷鵝：沒擲中不分");
    ok(Object.keys(shareRun(YES(), false).st.drops).length === 0, "斗篷鵝：第一次收到（不是重複）不分");
    const solo = sR("martinsgans"); solo.got[com.id] = { n: 0, via: "catch" }; const fxS = [];
    E.finishEncounter(WR, solo, mkEnc(solo, DAYc, com.id, {}, fxS), true, DAYc, fixed(0.999), fxS, 10, YES());
    ok(Object.keys(solo.drops).length === 0 && !mvFx(fxS, "lg_martinsgans"), "斗篷鵝：隊上沒有別隻有進化線的 → 不發動、不寫");
  }

  // ── hatch、amberNow、dawnGift ──
  {
    const endRun = (ids, setup, mr = YES()) => { const st = sR(...ids); setup(st); const fx = [], enc = mkEnc(st, DAYc, com.id, {}, fx); E.finishEncounter(WR, st, enc, false, DAYc, fixed(0.999), fx, 10, mr); return { st, fx }; };
    const via = (st, v) => Object.values(st.got).filter((x) => x.via === v).length;
    const base = endRun([], (s) => { s.eggs = [0]; });
    ok(base.st.eggs.length === 1 && via(base.st, "hatch") === 0, "（前提）沒帶棕枝：一顆蛋只多經歷一次，沒孵");
    const h = endRun(["palmbuschen"], (s) => { s.eggs = [0]; });
    ok(h.st.eggs.length === 0 && via(h.st, "hatch") === 1 && mvFx(h.fx, "lg_palmbuschen") && h.fx.some((e) => e.t === "hatch"), "凱旋棕枝王：有蛋時當場孵出 → eggs 少一顆、收進一隻 via hatch");
    const h2 = endRun(["palmbuschen"], (s) => { s.eggs = [0, 0]; });
    ok(h2.st.eggs.length === 1 && via(h2.st, "hatch") === 1, "棕枝王：一次只孵一顆");
    const h0 = endRun(["palmbuschen"], () => {});
    ok(via(h0.st, "hatch") === 0 && !mvFx(h0.fx, "lg_palmbuschen"), "棕枝王：沒有蛋不發動、不寫");
    ok(endRun(["palmbuschen"], (s) => { s.eggs = [0]; }, NO()).st.eggs.length === 1, "棕枝王：沒擲中不孵");
    const ab = endRun([], (s) => { s.amber = [500]; });
    ok(ab.st.amber.length === 1 && via(ab.st, "amber") === 0, "（前提）沒帶神木王：琥珀還在等");
    const am = endRun(["nebelzypresse"], (s) => { s.amber = [500, 700]; });
    ok(am.st.amber.length === 1 && am.st.amber[0] === 700 && via(am.st, "amber") === 1 && mvFx(am.fx, "lg_nebelzypresse"), "霧林神木王：state.amber 少一塊（最早那塊）、收進一隻 via amber");
    const a0 = endRun(["nebelzypresse"], () => {});
    ok(via(a0.st, "amber") === 0 && !mvFx(a0.fx, "lg_nebelzypresse"), "神木王：沒有琥珀不發動");
    ok(endRun(["nebelzypresse"], (s) => { s.amber = [500]; }, NO()).st.amber.length === 1, "神木王：沒擲中不醒");
    // dawnGift
    const st = sR("kamel"), fx = [];
    E.dawnGift(WR, st, YES(), fx, 10);
    ok(st.items.gold === 1 && st.items.silver === 1 && st.items.nectar === 1 && st.today.news.length === 1 && st.today.news[0].key === "lg_kamel" && st.today.news[0].by === "kamel" && mvFx(fx, "lg_kamel"), "三博士星駝：金笛、銀環、花蜜各加 1、state.today.news 有一筆");
    const sN = sR("kamel"); E.dawnGift(WR, sN, NO(), [], 10);
    ok(sN.items.gold === 0 && !sN.today.news, "星駝：沒擲中沒禮物、沒有 news");
    const cnt = countRng(0); E.dawnGift(WR, sR("goldhahn", "einhorn"), cnt, [], 10);
    ok(cnt.n === 0, "星駝：沒帶的人一個亂數都不取");
    // argus 12-16 晚：同一個日序、往回改的日序都不再送；隔天照常
    const sD = sR("kamel");
    E.dawnGift(WR, sD, YES(), [], 10); E.dawnGift(WR, sD, YES(), [], 10); E.dawnGift(WR, sD, YES(), [], 9);
    ok(sD.items.gold === 1 && sD.dawnN === 10, "星駝：同一天、手機時間往回改都不再送（state.dawnN）");
    E.dawnGift(WR, sD, YES(), [], 11);
    ok(sD.items.gold === 2, "星駝：隔天照常擲");
    // argus 12-16 晚：照記下的重播（可能是前一天那一處）只加這一場，不替今天記整天
    const sP = sR(), eP = mkEnc(sP, DAYc, com.id, { boosts: [{ by: "meiyu", key: "lg_meiyu" }] }, []);
    ok(eP.mc === 1.5 && !(sP.today.allDay && sP.today.allDay.lg_meiyu), "梅霖白龍：重播只加這一場，不寫 state.today.allDay");
    // argus 12-16 晚：火舌幫撈回金笛，那一行歸「撈回金笛」（牠留下或逃走後一起寫）
    const sF = sR("pfingsttaube", "donauweibchen"); sF.items.gold = 1;
    const eF = mkEnc(sF, DAYc, com.id, { mr: NO() }, []), fxF = [];
    E.throwOnce(WR, sF, eF, { item: "gold", mr: seq(0.999, 0, 0, 0.999), last: false }, seq(0.999, 0.999), fxF);
    ok(sF.items.gold === 1 && fxF.some((e) => e.t === "move" && e.key === "lg_pfingsttaube" && e.as === "refund") && mvFx(fxF, "lg_donauweibchen"), "火舌幫撈回金笛：金笛回來、火舌那一行 as＝refund");
  }

  // ── game 層：stir.mt 只增不減、謝幕歸零後招種子不重複 ──
  {
    const WXg = JSON.parse(readFileSync(here + "fixtures/wx_2026-12-08.json", "utf8"));
    const SPg = JSON.parse(RAW);
    for (const s of SPg.species) if (s.id === "schwan") s.move.p = 0.9; // 謝幕調高，讓這條路一定跑到（只在這個測試裡）
    class FakeLS2 { constructor() { this.m = new Map(); } get length() { return this.m.size; } key(i) { return [...this.m.keys()][i] ?? null; } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } }
    globalThis.window = {};
    globalThis.localStorage = new FakeLS2();
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.endsWith("/species.json")) return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(SPg)) };
      if (/music\.json$/.test(u)) return { ok: false, status: 404, json: async () => ({}) };
      if (u.startsWith("https://api.open-meteo.com/")) return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(WXg)) };
      throw new Error("沒想到的 fetch " + u);
    };
    const G = await import("../../assets/bailing/game.js");
    const K = G.KEYS, at = (date, minutes) => { window.__blNow = { date, minutes }; };
    const recOf = (key) => { const sv = JSON.parse(localStorage.getItem(K.save)); for (const r of Object.values(sv.slots)) for (const x of r.stirs) if (x.key === key) return x; return null; };
    let stirsN = 0, monotone = true, encores = 0, goodAfter = 0, badAfter = 0, twice = 0;
    for (let k = 0; k < 60 && encores < 4; k++) {
      for (const x of Object.keys(window)) delete window[x];
      globalThis.localStorage = new FakeLS2();
      localStorage.setItem(K.device, `mt-${k}`);
      G.reload(); await G.ready();
      at("2026-12-07", 1200); await G.look();
      window.__blGrant = { ids: ["schwan"] }; G.house(); G.setParty(["schwan"]);
      at("2026-12-08", 450);
      const sc = await G.look();
      for (const s of sc.stirs.filter((x) => x.status === "wait" && !x.legend)) {
        const mm = G.meet(s.uid, { nectar: 0 });
        if (!mm) continue;
        stirsN++;
        let calls = 0, enc = 0, pend = false;
        for (let i = 0; i < 30; i++) {
          const before = recOf(s.key), thrown0 = before ? before.thrown || 0 : 0;
          const out = G.throwBell(s.uid, { item: "bronze" });
          if (!out) break;
          calls++;
          const rec = recOf(s.key);
          if (!rec || rec.mt !== calls) monotone = false; // 每拋 +1（不是拋數：謝幕把拋數歸零後還是接著走）
          if (out.fx.some((e) => e.t === "move" && e.key === "lg_schwan")) { enc++; if (out.result === "stay" && rec.thrown === 0 && rec.mt === calls && thrown0 >= 1) { encores++; pend = true; continue; } }
          if (pend && rec) { if (rec.thrown === 1 && rec.mt === calls && rec.mt > rec.thrown) goodAfter++; else badAfter++; pend = false; }
          if (out.done) break;
        }
        if (enc > 1) twice++;
      }
    }
    ok(stirsN > 0 && monotone, `game.js throwBell：stir.mt 每拋剛好加一、只增不減（${stirsN} 處）`);
    ok(encores > 0, `謝幕在 game 層有跑到：中了 stir.thrown 歸零、整場重來（${encores} 次）`);
    ok(goodAfter > 0 && badAfter === 0, `謝幕歸零後下一拋：拋數從 1 重算、招種子的 mt 繼續往上，不跟前面重複（${goodAfter} 次、錯 ${badAfter}）`);
    ok(twice === 0, "謝幕一處只擲一次（同一處沒有兩次謝幕）");
  }
}

console.log(`\n${pass} 過、${fail} 沒過`);
process.exit(fail ? 1 : 0);
