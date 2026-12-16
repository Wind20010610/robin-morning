// 百靈誌的規則引擎（三、5，2026-12-08，編輯部自訂）。
// 規則全部從 species.json 的 rules／windows／species／letters 讀；數字不寫死（例外見 DEFAULTS，資料裡沒有數字的才放那裡）。
// 照 評估_1207/sim.py 的 Run 改寫：sim.py 只留作對數字的參照（oracle），這一份是 app 自己用的抽籤程式，
// 三、10／11／12 的畫面直接引用、不重寫；scripts/bailing/sim_player.mjs 用同一份無頭跑三年。
//
// ── 硬條件 ──
// 純函式：不碰 DOM、localStorage、fetch、Date.now()、Math.random()；時間與亂數一律從參數進來。瀏覽器與 bun 共用。
// 亂數：makeRng(seed)（mulberry32）；slotSeed(deviceId, dateStr, slotKey)（xmur3）＝同一支手機、同一天、同一個時辰
//   重開抽到的一模一樣，不同手機不一樣（v0 第 3 節）。
// 存檔狀態（newState()）是可 JSON.stringify 的普通物件；引擎不自己存、不自己讀。
//   下面標「就地改 state」的函式會直接改傳進來的 state（為了三年 × 200 輪跑得動）；要保留舊的先 cloneState()。
// fx：多數函式收一個陣列 fx，把發生的事（收到新的、進化、金笛用掉、委託信完成…）依序 push 進去，
//   畫面拿來播動畫，sim_player 拿來統計。不需要就傳 null。
//
// ── 呼叫順序（app 與 sim_player 一樣）──
//   const W = prepare(speciesJson);                 // 一次
//   const day = dayWorld(W, dayInput);              // 每天一次（世界層，跟玩家無關）
//   const carry = legacyCarry(W, state, day, ctx, deviceId); // 舊存檔第一次打開：上一版留下來的動靜（2026-12-15 前的存檔才有；要在 beginDay 之前）
//   beginDay(W, state, day, ctx0, rng, fx);          // 那一天第一次打開
//   const o = openNow(W, state, day, ctx, deviceId, dayOf); // 每次打開：來的時鐘走到此刻，來了還不到 stayHours 的每一場各幾隻、哪隻傳說在（2026-12-15 起）
//   for (const s of o.stirs) { const st = drawStir(W, state, ctx, makeRng(stirSeed(deviceId, day, s)), s); ... } // s.ctx＝牠來的那一刻（drawStir 照它抽）
//   const enc = startEncounter(W, state, st, {nectar}, fx);
//   while (...) { const item = pickItem(W, state, enc); const r = throwOnce(W, state, enc, {item, timing}, rng, fx); ... } // 最多 W.maxThrows 拋（呼叫的人管）
//   finishEncounter(W, state, enc, caught, ctx, rng, fx);
//   dayOf(n)＝第 n 天（日序，同 dayInput.n）的 dayWorld：天氣一變、遷徙日、沒打開的日子的傳說擲骰要看；app 拿得到天氣的只有前後幾天，其餘照保守天氣。
//   ※ 「重開看到同一個」（v0 第 3 節）：drawStir 用給它的 ctx（天氣、氣溫、月相…）抽，seed 只固定隨機數、不固定 ctx；
//     晴→雨再抽一次，同一隻多半會換成另一隻（world.test.mjs 1b）。openNow 給的每一隻都帶 ctx＝牠來的那一刻（2026-12-15 待四小時起），
//     所以什麼時候打開、推播有沒有先算，抽到的都一樣；畫面仍要在給出來的那一刻把 drawStir 的結果存進存檔（預報會改），之後只讀存檔、不重抽。
//
// ── dayWorld 的輸入 dayInput ──
//   { date: "YYYY-MM-DD",          // 台灣日期（夜算傍晚那一天，rules.slots.nightDate）
//     n: 整數,                     // 單調遞增的日序（app 用 epoch 日；模擬用第幾天）；蛋、琥珀、傳說「一片」看它
//     rise, set: 分鐘,             // 當天台中日出日落（午夜後分鐘；astro.sunRiseSet 或 wetter.js sunTimes 換算）
//     nextRise: 分鐘,              // 隔天日出（夜的時辰算到隔天晨起點）
//     hours: 72 筆逐時天氣，從「昨天 00:00」排到「明天 23:00」（今天 h 點＝hours[24+h]），每筆
//            { code: WMO 天氣碼, temp: °C, precip: mm, visibility: m, cape: J/kg, precipProb?: % }
//     rainDays3?: [今天, 明天, 後天 有沒有雨]  // plumRain 用；app 用每日預報，模擬用實際逐時
//   }
//   ※ app 的天氣抓取（wetter.js）要另外多抓 visibility、cape、precipitation 三個逐時欄位（報告 v2「還要注意的」最後一點）：
//     台中的預報碼幾乎沒有霧和雷雨，霧與雷雨靠 rules.weather 的 fogProxy／stormProxy 看這三欄；沒抓的話
//     feuervogel、qualle3、qualle2 霧紗、l25 會變成收不到、做不到。downpour 要 precipitation_probability（沒有就退回「每小時都有降雨量」）。
//
// ── 一次打開的此刻 ctx（makeCtx 組，或呼叫的人自己組成同樣的形狀）──
//   { t: 台灣分鐘（0–1439）, slot: "dawn"|"day"|"dusk"|"night", season, month, cat: 天氣類別, temp,
//     jd: 儒略日 UT, moonAge: 天, after: 雨後 bool, vienna: 維也納整點後 N 分內 bool, mig: 遷徙日 bool,
//     musicKey: 今日曲目作曲家鍵（musicKeyOf 從 topic_key 換；沒對上＝null，由音叉一線回應）,
//     starAlt?: {星座: 高度°}（沒給就用 jd 現算） }

import * as A from "./astro.js";

export const ENGINE = "world.js 2026-12-16 v6（傳說做別隻做不到的事）";
export const SLOTS = ["dawn", "day", "dusk", "night"];
const CATS = ["clear", "cloudy", "fog", "rain", "storm"];
const TIERS = ["common", "uncommon", "rare"];

// 資料裡沒有數字、sim.py 用假設值的（三、5 回報列為資料缺口；之後寫進 species.json 就自動改讀資料）。
export const DEFAULTS = {
  researchCount: { common: 3, uncommon: 1, rare: 1, legendary: 1, amber: 3 }, // 研究滿要收到幾次（species.json rules.research.count 是正本，這裡只是退路）
  dupe: { shard: 0.10, nectar: 0.20 },             // 重複抓到給碎片／花蜜的機率（sim.py P.dupe_shard／dupe_nectar，假設）
  skills: { sense: 1.5, linger: 0.8, trail: 1, nectar: 1, soothe: 1.2, shardDays: 3, reveal: 1.5 }, // rules.skills 只有說明文字：沒收過 ×1.5、逃走 ×0.8、多記 1 次蹤跡、每天 1 滴、
  //   同族收服 ×1.2（三、12）、每 3 天 1 片碎片（三、12）、雨夜抽級少見與稀有 ×1.5（三、12）
  dayStartMin: 600,                                 // 晝的起點 10:00（rules.slots.dawnUntil 是字串，下面會讀它）
  push: { from: 420, to: 1410, step: 30 },          // 稀有現身推播（三、13，編輯部自訂）：只在 07:00–23:30 的整點與半點（半小時接力的格），
  //   一個時辰最多一則；照三、5 驗過的模型（sim_player.mjs 檔頭 --push），所以這三個數字跟模擬共用 pushTick
  arrive: { until: 1410, skew: 1 },                // 上一版的「時辰內陸續來」（rules.stirs.arrive）：只剩 legacyCarry 用
  // 來的時鐘（2026-12-15 起，rules.arrive）與條件變軟（rules.pick）：數字寫在 species.json，這裡只給讀不到時用（手機快取的舊 species.json 配新 world.js）
  clock: { meanHours: 1.68, stayHours: 4, migrationRate: 1.5, cap: 6, firstBackMin: 600, weatherChangeChance: 0.75, group: [0.85, 0.15], legendUntil: 1410, legendSkew: 2 },
  clockCatchUpDays: 31,                             // 時鐘很久沒走（存檔停在這麼多天以前）：從那天 00:00 重新起算，免得一場一場算好幾年份（照日曆日對齊，同一天裡推播先算與真的打開跳到同一處）
  pick: { offWeight: 0.15, progress: { new: 3, open: 3, done: 0.3 }, stage2Appear: 0.15, stage3Appear: 0.12 },
  legendCatchUpDays: 31,                            // 好幾天沒開：傳說最多往回補擲這麼多天（再早的一片早就斷了；免得一年沒開要算一年份的天）
  weatherBackDays: 3,                               // 天氣一變最多往回看幾個日曆天（app 的天氣快取只有前兩天）
};

// ───────────── 亂數 ─────────────
/** xmur3 雜湊：字串 → 產生 uint32 的函式。 */
export function xmur3(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return function () {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
}

/** 同一支手機、同一天、同一個時辰（或時辰裡的第幾處）→ 同一個種子。 */
export function slotSeed(deviceId, dateStr, slotKey) {
  return xmur3(`${deviceId}|${dateStr}|${slotKey}`)();
}

/** mulberry32 種子亂數：{ random() ∈ [0,1), int(n) ∈ [0,n), uniform(a,b), choice(arr) }。 */
export function makeRng(seed) {
  let a = seed >>> 0;
  const random = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    random,
    int: (n) => Math.floor(random() * n),
    uniform: (lo, hi) => lo + (hi - lo) * random(),
    choice: (arr) => arr[Math.floor(random() * arr.length)],
    state: () => a >>> 0, // 目前的內部狀態：makeRng(rng.state()) 從這裡接著抽出一模一樣的一串（偷看用）
  };
}

// ───────────── 準備（species.json → 查表） ─────────────
/** 把 species.json（已合併好覆寫）整理成引擎用的查表 W。opts.autoEvolve：靈露一夠就自動進化（模擬用；app 是長按進化，給 false）。 */
export function prepare(data, opts = {}) {
  const R = data.rules;
  const W = { data, R, WIN: data.windows, STARS: data.stars, LETTERS: data.letters, SETS: data.sets || [], FAMILIES: Object.keys(data.families || {}) };
  W.autoEvolve = opts.autoEvolve !== false;
  W.lat = R.star.lat; W.lon = R.star.lon;
  W.seasonOf = {};
  for (const [s, ms] of Object.entries(R.seasons)) for (const m of ms) W.seasonOf[m] = s;
  // 天氣碼 → 類別
  W.catTable = [];
  for (const c of CATS) for (const [a, b] of R.weather[c] || []) W.catTable.push([a, b, c]);
  W.catOther = R.weather.other;
  W.stormAsRain = R.weather.stormCountsAsRain !== false;
  W.stormPx = R.weather.stormProxy || null;
  W.fogPx = R.weather.fogProxy || null;
  // 時辰
  W.dawnStart = R.slots.dawnStartMin;
  W.dayStart = parseHM(R.slots.dawnUntil, DEFAULTS.dayStartMin);
  W.duskHalf = R.slots.duskHalfMin;
  // 條件變軟（2026-12-15，rules.pick）：時辰、季節、天氣、星座、月相、雨後、整點、生態鏈都只改權重（weightOf）
  const pos = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
  const PK = R.pick || {}, PD = DEFAULTS.pick;
  W.pk = { off: pos(PK.offWeight, PD.offWeight), prog: { ...PD.progress, ...(PK.progress || {}) }, st2: pos(PK.stage2Appear, PD.stage2Appear), st3: pos(PK.stage3Appear, PD.stage3Appear) };
  // 來的時鐘（2026-12-15，rules.arrive；openNow）：讀不到或不合理的數字用 DEFAULTS.clock，免得平均間隔是 0 或 NaN
  const CK = R.arrive || {}, CD = DEFAULTS.clock, wcp = Number(CK.weatherChangeChance);
  W.arr = {
    meanMin: pos(CK.meanHours, CD.meanHours) * 60, stay: pos(CK.stayHours, CD.stayHours) * 60, migRate: pos(CK.migrationRate, CD.migrationRate), cap: Math.max(1, Math.floor(pos(CK.cap, CD.cap))),
    back: pos(CK.firstBackMin, CD.firstBackMin), wcP: Number.isFinite(wcp) && wcp >= 0 ? wcp : CD.weatherChangeChance,
    group: Array.isArray(CK.group) && CK.group.length ? CK.group.map(Number) : CD.group,
    legUntil: parseHM(CK.legendUntil, CD.legendUntil), legSkew: pos(CK.legendSkew, CD.legendSkew),
  };
  // 動靜：perSlot、arrive（上一版的時辰內陸續來）只剩 legacyCarry 用；天氣一變的判法（hold、一個時辰最多幾次）dayWorld 照用
  W.stirs = Object.entries(R.stirs.perSlot || { 0: 1 }).map(([k, v]) => [+k, v]).sort((a, b) => a[0] - b[0]);
  W.migStirs = Object.entries(R.migration.perSlot || { 0: 1 }).map(([k, v]) => [+k, v]).sort((a, b) => a[0] - b[0]);
  W.migDays = new Set(R.migration.days);
  W.migW = R.migration.migrantWeight;
  W.wcHold = R.stirs.weatherChangeHoldHours ?? 1;
  W.wcMax = R.stirs.weatherChangeMaxPerSlot ?? null;
  const AR = R.stirs.arrive || {};
  W.arrUntil = parseHM(AR.until, DEFAULTS.arrive.until);
  W.arrSkew = Number(AR.skew) > 0 ? Number(AR.skew) : DEFAULTS.arrive.skew;
  // 月相
  W.moon = R.moon;
  W.jdEpoch = A.jdOfIso(R.moon.epochNewMoon);
  // 種類
  const SP = data.species;
  W.sp = SP.map((s, k) => {
    const w = s.where || {};
    return {
      k, id: s.id, family: s.family, rarity: s.rarity, stage: s.stage || 1, line: s.line || null,
      slot: new Set(w.slot || []), weather: new Set(w.weather || []), season: new Set(w.season || []),
      habitat: w.habitat || [], star: s.star || null, moon: s.moon || null, after: !!s.afterRain, vienna: !!s.viennaHour,
      drawnBy: s.drawnBy || [], migrant: !!s.migrant, music: s.music || [], egg: !!s.egg, skill: s.skill || null,
      forms: (s.forms || []).map((f) => [f.key, f.when]), evolve: s.evolve || null, window: s.window || null, chance: s.chance ?? 0,
      boost: pos(s.condBoost, 1), // 此刻全合牠的時機，抽種權重 ×這個數（assemble.py 從合時機的比例換算，封頂 10）
    };
  });
  W.byId = Object.fromEntries(W.sp.map((o) => [o.id, o]));
  // 專長（2026-12-16 晚起一種一個，編輯部自訂）：每一種在 species.json 有自己的 move（照牠的出處，越稀有做的事越大），傳說也是；
  //   rules.skills.<專長>.move 的讀法留著當退路（種類表 12-16 晚起不再寫）。W.moves＝key → 招（kind、條件 when、參數、字）；o.move＝這一種隨行時帶的招 { key, p }（0＜p＜1 才算）
  W.moves = {};
  const SKM = R.skills || {};
  for (const [k, v] of Object.entries(SKM)) { const mv = v && typeof v === "object" ? v.move : null; if (mv && mv.key && mv.kind) W.moves[mv.key] = { ...mv, skill: k }; }
  for (const s of SP) if (s.move && s.move.key && s.move.kind) W.moves[s.move.key] = { ...s.move, owner: s.id, ...(s.rarity === "legendary" ? { legend: s.id } : {}) };
  for (const o of W.sp) {
    const own = SP[o.k].move, mv = own && own.key ? own : o.skill && SKM[o.skill] && typeof SKM[o.skill] === "object" ? SKM[o.skill].move : null;
    const p = !mv ? NaN : typeof mv.p === "number" ? mv.p : Number((mv.p || {})[o.rarity === "amber" ? "rare" : o.rarity]);
    o.move = mv && W.moves[mv.key] && p > 0 && p < 1 ? { key: mv.key, p } : null;
  }
  W.lines = {};
  for (const o of W.sp) if (o.line) (W.lines[o.line] ||= []).push(o);
  for (const ln in W.lines) W.lines[ln].sort((a, b) => a.stage - b.stage);
  W.legends = W.sp.filter((o) => o.rarity === "legendary");
  W.ambers = W.sp.filter((o) => o.rarity === "amber");
  // 傳說寶箱（rules.gift，2026-12-15）：每年送的日子（MM-DD）、只送一次的日子（once，YYYY-MM-DD，2026-12-16 加）、能送的傳說（扣掉 exclude 那幾個窗口的限定傳說）
  const GF = R.gift || {};
  W.gift = { days: Array.isArray(GF.days) ? GF.days : [], once: Array.isArray(GF.once) ? GF.once : [], pool: W.legends.filter((o) => !(GF.exclude || []).includes(o.window)) };
  // 研究滿的次數（rules.research.count）：表不見或某個稀有度漏了，用 DEFAULTS.researchCount 的數字，免得 researchFull 丟錯或「次數永遠夠」
  const RC = (R.research && R.research.count) || {};
  W.researchCount = Object.fromEntries(Object.entries(DEFAULTS.researchCount).map(([k, d]) => [k, Number.isInteger(RC[k]) && RC[k] >= 1 ? RC[k] : d]));
  W.eggs = W.sp.filter((o) => o.egg && o.stage === 1);
  W.allForms = [];
  for (const o of W.sp) for (const [key] of o.forms) W.allForms.push([o.id, key]);
  // 先抽級再抽種：每個（級、時辰、季節、天氣類別）能抽的種類。2026-12-15 起條件只改權重（weightOf），每個鍵都是那一級全部的種；
  //   鍵照舊帶時辰、季節、天氣，別處（game.js forced）照用。
  W.static = {};
  for (const t of TIERS) {
    const list = W.sp.filter((o) => o.rarity === t);
    for (const se of Object.keys(R.seasons)) for (const c of CATS) for (const sl of SLOTS) W.static[`${t}|${sl}|${se}|${c}`] = list;
  }
  // 今日曲目：作曲家鍵（長的先比）；對不上的由 rules.music.fallback（音叉一線）照級回應
  W.musicKeys = [...new Set(W.sp.flatMap((o) => o.music))].sort((a, b) => b.length - a.length);
  W.musicFallback = {};
  for (const id of R.music.fallback || []) { const o = W.byId[id]; if (o) W.musicFallback[o.rarity] = [o]; }
  W.musicByKey = new Map();
  // 收服
  W.catch = R.catch; W.flee = R.flee; W.itemUse = R.itemUse || null;
  W.meet = R.legendary.meetingCatch; // 傳說每一次見面的底（沒有保底：第三次帶金笛也照一般算法，封頂 catch.cap；2026-12-11）
  W.runBreak = R.legendary.runBreakDays ?? 1; W.oncePerRun = R.legendary.oncePerRun !== false;
  W.dupe = { ...DEFAULTS.dupe, ...(R.dupe || {}) };
  W.skillNum = { ...DEFAULTS.skills };
  const mt = Number(R.catch.maxThrows);
  W.maxThrows = Number.isFinite(mt) && mt >= 1 ? Math.floor(mt) : Infinity; // 一次遇見最多拋幾次（2026-12-15；呼叫 throwOnce 的人管：game.js throwBell、sim_player）
  W.dropsByStage = Array.isArray(R.evolve && R.evolve.dropsByStage) ? R.evolve.dropsByStage : null; // 重複收到給幾滴靈露（照第幾階）
  return W;
}

function parseHM(s, dflt) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s || "");
  return m ? +m[1] * 60 + +m[2] : dflt;
}

// ───────────── 天氣 ─────────────
/** WMO 天氣碼 → 類別（只看碼）。 */
export function catOfCode(W, code) {
  for (const [a, b, c] of W.catTable) if (a <= code && code <= b) return c;
  return W.catOther;
}

/** 一小時的天氣 → 類別：先看雷雨（碼或 cape＋降雨量），再看霧（碼或能見度），最後照天氣碼。 */
export function classifyHour(W, h) {
  const c = catOfCode(W, h.code);
  if (c === "storm") return c;
  if (W.stormPx && h.cape != null && h.cape >= W.stormPx.capeMin && (h.precip ?? 0) >= W.stormPx.precipMinMm) return "storm";
  if (c === "fog") return c;
  if (W.fogPx && h.visibility != null && h.visibility < W.fogPx.visibilityMaxM) return "fog";
  return c;
}

/** 這個天氣類別合不合 allowed（寫了 rain 的，雷雨也算）。 */
export function wxOk(W, cat, allowed) {
  const has = (x) => (allowed instanceof Set ? allowed.has(x) : allowed.includes(x));
  return has(cat) || (W.stormAsRain && cat === "storm" && has("rain"));
}

const isRain = (c) => c === "rain" || c === "storm";

// ───────────── 時辰 ─────────────
/** [晨、晝、暮、夜] 的起點（午夜後分鐘）。 */
export function slotBounds(W, rise, set) {
  return [rise + W.dawnStart, W.dayStart, set - W.duskHalf, set + W.duskHalf];
}

export function slotOf(bounds, t) {
  if (t < bounds[1]) return "dawn";
  if (t < bounds[2]) return "day";
  if (t < bounds[3]) return "dusk";
  return "night";
}

/** 那一天是不是遷徙日（rules.migration.days，"MM-DD"）。 */
export function isMigrationDay(W, dateStr) {
  return W.migDays.has(dateStr.slice(5));
}

/** 委託信的週次：(一年第幾天−1)÷7＋1，第 53 週用第 52 週（rules.letters）。 */
export function letterWeek(dateStr) {
  return Math.min(Math.floor((A.dayOfYear(dateStr) - 1) / 7) + 1, 52);
}

// ───────────── 每天的世界 ─────────────
/** 一天的世界（跟玩家無關）：時辰界線、天氣類別、天氣一變的時刻、各傳說今天符合的時辰。輸入見檔頭。 */
export function dayWorld(W, inp) {
  const date = inp.date, month = +date.slice(5, 7);
  const d = { date, n: inp.n, mmdd: date.slice(5), month, year: +date.slice(0, 4), season: W.seasonOf[month], week: letterWeek(date) };
  d.rise = inp.rise; d.set = inp.set;
  d.b = slotBounds(W, inp.rise, inp.set);
  d.mig = isMigrationDay(W, date);
  d.jd0 = A.jdLocalMidnight(date);
  d.hours = inp.hours;
  d.cat = inp.hours.map((h) => classifyHour(W, h));
  d.rain = d.cat.map(isRain);
  d.temp = inp.hours.map((h) => h.temp);
  const T = (h) => 24 + h; // 今天 h 點在 hours 裡的位置
  const b = d.b;
  const nb0 = inp.nextRise + W.dawnStart;
  d.nightEnd = 1440 + nb0; // 夜的終點（相對今天 00:00）：隔天晨的起點
  const rng = (a, z) => { const o = []; for (let h = a; h < z; h++) o.push(h); return o; };
  // 各時辰涵蓋的整點（相對今天 00:00；夜延伸到隔天晨起點）
  d.slotHours = {
    dawn: rng(Math.floor(b[0] / 60), 10),
    day: rng(10, Math.floor((b[2] - 1) / 60) + 1),
    dusk: rng(Math.floor(b[2] / 60), Math.floor((b[3] - 1) / 60) + 1),
    night: [...rng(Math.floor(b[3] / 60), 24), ...rng(0, Math.floor((nb0 - 1) / 60) + 1).map((h) => h + 24)],
  };
  // 天氣一變：雨↔不是雨（雷雨算雨），新的狀態連續撐滿 hold 小時，撐滿那一刻多一處；晨起點以前的不算；一個時辰最多 wcMax 處
  const hold = W.wcHold;
  let ev = [];
  for (let h = 1; h < 24; h++) {
    const g = T(h);
    if (d.rain[g] !== d.rain[g - 1]) {
      let ok = true;
      for (let j = 0; j < hold; j++) if (d.rain[g + j] !== d.rain[g]) { ok = false; break; }
      if (ok) {
        const te = hold === 1 ? h * 60 : (h + hold) * 60;
        if (te >= b[0]) ev.push(te);
      }
    }
  }
  if (W.wcMax != null) {
    const cnt = {}; const keep = [];
    for (const te of ev) { const s = slotOf(b, te); if ((cnt[s] || 0) < W.wcMax) { cnt[s] = (cnt[s] || 0) + 1; keep.push(te); } }
    ev = keep;
  }
  d.events = ev;
  d.rainDays3 = inp.rainDays3 || null;
  // 傳說今天符合的時辰
  d.legendSlots = {};
  for (const o of W.legends) d.legendSlots[o.id] = legendSlotsOfDay(W, o, d);
  return d;
}

function inDates(mmdd, ranges) {
  return ranges.some(([a, z]) => a <= mmdd && mmdd <= z);
}

/** 一隻傳說在這一天哪些時辰段符合窗口（windows 的欄位決定判法；跟 sim.py QUAL 同一套）。回時辰陣列。 */
export function legendSlotsOfDay(W, o, d) {
  const w = W.WIN[o.window];
  const s = new Set();
  if (!w) return [];
  if (w.months && !w.months.includes(d.month)) return [];
  const hrs = (sl) => d.slotHours[sl].map((h) => 24 + h);
  const slots = w.slot || [];
  if (w.moon) {
    const age = A.moonAge(d.jd0 + 1, W.jdEpoch, W.moon.synodicDays); // 那一夜的代表時刻：當晚午夜
    if (A.moonIs(w.moon, age, W.moon)) slots.forEach((x) => s.add(x));
  } else if (w.precipProbMinAllNight != null) {
    // 整晚每小時降雨機率 ≥ 門檻；沒有機率欄位時退回「那晚每小時都有降雨量」（sim.py 的代替法）
    for (const sl of slots) {
      const hs = hrs(sl);
      const all = hs.every((g) => { const h = d.hours[g]; return h.precipProb != null ? h.precipProb >= w.precipProbMinAllNight : (h.precip ?? 0) > 0; });
      if (all && hs.some((g) => d.rain[g])) s.add(sl);
    }
  } else if (w.forecastRainDays != null) {
    const r = d.rainDays3 || [];
    let ok = r.length >= w.forecastRainDays;
    for (let i = 0; i < w.forecastRainDays && ok; i++) ok = !!r[i];
    if (ok) slots.forEach((x) => s.add(x));
  } else if (w.tempMaxC != null) {
    for (const sl of slots) if (hrs(sl).some((g) => d.temp[g] <= w.tempMaxC)) s.add(sl);
  } else if (w.weather) {
    for (const sl of slots) if (hrs(sl).some((g) => w.weather.includes(d.cat[g]))) s.add(sl);
  } else if (w.dates) {
    if (inDates(d.mmdd, w.dates)) slots.forEach((x) => s.add(x));
  } else if (w.slotsByDate) {
    (w.slotsByDate[d.mmdd] || []).forEach((x) => s.add(x));
  } else if (w.easterOffsetDays != null) {
    if (d.date === A.addDays(A.easter(d.year), w.easterOffsetDays)) slots.forEach((x) => s.add(x));
  }
  return SLOTS.filter((x) => s.has(x));
}

/** 傳說現身的那一刻還要成立的天氣條件（雷雨、寒流氣溫、豪雨的雨）。 */
export function legendMomentOk(W, o, ctx) {
  const w = W.WIN[o.window] || {};
  if (w.weather && !w.weather.includes(ctx.cat)) return false;
  if (w.tempMaxC != null && !(ctx.temp <= w.tempMaxC)) return false;
  return true;
}

// ───────────── 此刻 ─────────────
/** 組一次打開的此刻 ctx（形狀見檔頭）。extra 可給 musicKey、viennaMinute（沒給＝台灣分鐘，兩地分鐘永遠相同）、starAlt。 */
export function makeCtx(W, d, t, extra = {}) {
  const h = Math.floor(t / 60), g = 24 + h;
  const jd = d.jd0 + t / 1440;
  // 雨後：此刻不是雨，而且最近 hours 小時內有一個整點從雨變不是雨
  const ah = W.R.afterRain.hours;
  let after = false;
  if (!d.rain[g]) {
    for (let kk = h - ah + 1; kk <= h; kk++) {
      if (d.rain[24 + kk - 1] && !d.rain[24 + kk] && t - kk * 60 >= 0 && t - kk * 60 < ah * 60) { after = true; break; }
    }
  }
  const vm = extra.viennaMinute ?? (((Math.floor(t) % 60) + 60) % 60); // t 可以是負的（舊存檔昨天留下來的那一處，legacyCarry）
  return {
    t, slot: slotOf(d.b, t), season: d.season, month: d.month, cat: d.cat[g], temp: d.temp[g], jd,
    moonAge: A.moonAge(jd, W.jdEpoch, W.moon.synodicDays), after, vienna: vm < W.R.viennaHour.minutes, mig: d.mig,
    musicKey: extra.musicKey === undefined ? null : extra.musicKey, starAlt: extra.starAlt || {},
  };
}

function altOf(W, ctx, star) {
  let a = ctx.starAlt[star];
  if (a == null) {
    const s = W.STARS[star];
    a = ctx.starAlt[star] = A.starAltitude(s.ra_h, s.dec, ctx.jd, W.lat, W.lon);
  }
  return a;
}

/** 今日曲目的 topic_key（"music:..." 或去掉前綴的）→ 作曲家鍵（最長的前綴）；對不上回 null（音叉一線回應）。 */
export function musicKeyOf(W, topicKey) {
  const tk = String(topicKey || "").replace(/^music:/, "");
  return W.musicKeys.find((m) => tk.startsWith(m)) ?? null;
}

// ───────────── 存檔狀態 ─────────────
/** 新玩家的存檔（普通物件）。startN＝第一天的日序（蛋從這天起算）。 */
export function newState(startN = 0) {
  return {
    v: 1,
    startN,
    got: {},        // id → { n: 第一次收到的日序, via: catch|evolve|hatch|amber }
    count: {},      // id → 收到幾次（含重複、進化、孵蛋、琥珀）
    forms: {},      // "id:key" → 日序
    seen: {},       // id → 遇過的天氣類別陣列（遇見＝有這個鍵）
    drops: {},      // 進化線 → 靈露滴數
    items: { gold: 0, silver: 0, shards: 0, nectar: 0 },
    firstShiny: false,
    traces: {},     // 傳說 id → 蹤跡數
    party: [],      // 隨行夥伴的專長（sense／linger／trail／nectar／shard／reveal；安撫寫成 "soothe:<族>"，見 partyKey；誰隨行是玩家的事）
    moves: [],      // 隨行夥伴的絕技 [{ by: 那一隻的種 id, key, p }]（partyMoves；跟 party 一起由呼叫的人照隨行的種重算，2026-12-16）
    marks: {},      // 萬靈燭光點過燭的種 id → { key, by }（下次遇到同一種，第一拋用掉）
    eggs: [],       // 每顆蛋經歷了幾次遭遇
    amber: [],      // 琥珀復原的日序
    gifts: [],      // 傳說寶箱領過的日子（"YYYY-MM-DD"，日曆日；rules.gift，2026-12-15）
    letter: { key: null, prog: 0, done: false },
    legend: { hit: {}, lastQ: {}, day: null, pend: [] }, // 這一片中過沒（oncePerRun，擲中就算）、最後一天符合的日序（＝那一天這隻擲過了）、看到哪一天了、
                    //   擲中了還沒見到的 [{ id, at, until }]（絕對分鐘＝日序×1440＋分鐘；到了、還沒過 until 打開就遇見）
    arrive: null,   // 來的時鐘（2026-12-15，openNow）：{ last: 上次打開的絕對分鐘, nxt: 下一場來的絕對分鐘（待四小時起不再停；W2b 存檔的 null＝停著，從 last 接著走）, k: 下一場是第幾場 }；
                    //   null＝還沒用過，第一次打開當作 rules.arrive.firstBackMin 分鐘前開過一次
    today: null,    // 今天的進度：{ n, date, done: {時辰: 打開過}, music: 今晚的曲子那一隻給過了沒 }
                    //   （2026-12-15 前的存檔還有 given／n0／widx／evDone／rolled／prev：legacyCarry 讀完上一版留下來的就拿掉）
  };
}

export function cloneState(s) {
  return JSON.parse(JSON.stringify(s));
}

const owned = (s, id) => s.got[id] !== undefined;
const inParty = (s, sk) => s.party.includes(sk);
/** 隨行的那一種在 state.party 裡記成什麼：專長；安撫只對同族，記成 "soothe:<族>"（三、12）。 */
export function partyKey(W, id) {
  const o = W.byId[id];
  if (!o || !o.skill || o.move) return null; // 2026-12-16 晚起一種一個專長：有自己那一招的，不再帶共用專長（留住、安撫……全停）
  return o.skill === "soothe" ? `soothe:${o.family}` : o.skill;
}
/** 這一種現身時，隨行裡有沒有同族的安撫（meet.js 拿來讓緊張少一級）。 */
export function soothed(W, state, id) {
  const o = W.byId[id];
  return !!o && inParty(state, `soothe:${o.family}`);
}

// ───────────── 隨行絕技（2026-12-16，編輯部自訂：一隻一招、各級都有招、三隻都算、發動時寫一行） ─────────────
// 每一招都是擲到才發動（0＜p＜1，不保底）。亂數不跟抽種、遭遇那一串共用：呼叫的人另給一串 mr（game.js：裝置＋那一處 key＋":move…" 的種子），
// 沒給 mr（測試、模擬）就不發動，原本那一串一個數都不多取。發動了推 fx { t: "move", key, by, id }，game.js 補上那一行字。
/** 隨行的種 → state.moves：每一種帶自己的招（W.byId[id].move）；同一招（同 key）取機率高的那一隻，不疊。 */
export function partyMoves(W, ids) {
  const best = new Map();
  for (const id of Array.isArray(ids) ? ids : []) {
    const o = W.byId[id], mv = o && o.move;
    if (!mv) continue;
    const had = best.get(mv.key);
    if (!had || mv.p > had.p) best.set(mv.key, { by: id, key: mv.key, p: mv.p });
  }
  return [...best.values()];
}
/** 隨行的招裡這一類的：[{ m: state.moves 那一筆, d: W.moves 的招 }]；種類表拿掉了的招、機率不在 0 和 1 之間的略過。 */
function movesOf(W, state, kind) {
  const out = [];
  for (const m of (state && state.moves) || []) {
    const d = W.moves && m ? W.moves[m.key] : null;
    if (d && d.kind === kind && m.p > 0 && m.p < 1) out.push({ m, d });
  }
  return out;
}
/** 擲一招（2026-12-16 晚）：中了回 true。隨行有火舌（amp，別隻帶的）時，這一招沒中，火舌再擲一次、中了這一招再擲一次；
 *  靠火舌中的把火舌那一招交給 sink（寫那一行）。沒帶火舌的人跟以前一樣只取一個數。 */
function hit(W, state, mr, m, sink) {
  if (mr.random() < m.p) return true;
  for (const { m: a } of movesOf(W, state, "amp")) {
    if (a.by === m.by) continue;
    if (mr.random() < a.p && mr.random() < m.p) { sink?.(a); return true; }
    return false;
  }
  return false;
}
/** 遭遇結束時給東西（gift、三博士星駝共用）：items＝{ nectar, shards, gold, silver, egg, amber } 各幾個。 */
function giveItems(W, state, it, fx, n) {
  const k = (v) => (Number.isFinite(+v) && +v >= 1 ? Math.floor(+v) : 0);
  if (k(it.nectar)) state.items.nectar += k(it.nectar);
  if (k(it.shards)) addShards(W, state, k(it.shards), fx);
  for (let j = 0; j < k(it.gold); j++) { state.items.gold += 1; fx?.push({ t: "gold_got", src: "move" }); }
  if (k(it.silver)) { state.items.silver += k(it.silver); fx?.push({ t: "silver_got", n: k(it.silver) }); }
  for (let j = 0; j < k(it.egg); j++) { state.eggs.push(0); fx?.push({ t: "egg" }); }
  for (let j = 0; j < k(it.amber); j++) { state.amber.push(n + W.R.amber.reviveDays); fx?.push({ t: "amber_found", due: n + W.R.amber.reviveDays }); }
}
const wetCat = (ctx) => ctx.cat === "rain" || ctx.cat === "storm";
/** 招的條件（when）此刻合不合。x＝{ ctx, o: 這一隻, isNew, music }。family:"same"＝跟帶招的那一隻同族。 */
function moveWhen(W, d, m, x) {
  const w = d.when || {};
  if (w.family === "same" && (!x.o || !W.byId[m.by] || W.byId[m.by].family !== x.o.family)) return false;
  if (w.wet && !wetCat(x.ctx)) return false;
  if (w.nightOrWet && !(x.ctx.slot === "night" || wetCat(x.ctx))) return false;
  if (Array.isArray(w.slot) && !w.slot.includes(x.ctx.slot)) return false;
  if (w.isNew && !x.isNew) return false;
  if (w.vienna && !x.ctx.vienna) return false;
  if (w.music && !x.music) return false;
  return true;
}
const moveFx = (m, id, extra) => ({ t: "move", key: m.key, by: m.by, id, ...(extra || {}) });

// ───────────── 一天開始 ─────────────
/** 那一天第一次打開（就地改 state）：夥伴的花蜜、蛋送來、琥珀復原、今天的進度歸零。
 *  ctx＝第一次打開的此刻（琥珀復原出的形態看它）。傳說的擲骰在 openNow（rollLegends）。 */
export function beginDay(W, state, d, ctx, rng, fx) {
  const prevN = state.today ? state.today.n : null;
  state.today = { n: d.n, date: d.date, done: {}, music: false };
  if (inParty(state, "nectar")) state.items.nectar += W.skillNum.nectar;
  // 找碎片（三、12）：從 startN 起每 shardDays 天一片（跳過沒開的日子也補上，跟蛋同一種算法）
  if (inParty(state, "shard")) {
    const sd = W.skillNum.shardDays, f0 = prevN == null ? d.n : prevN + 1;
    let k = 0;
    for (let n = Math.max(f0, state.startN + 1); n <= d.n; n++) if ((n - state.startN) % sd === 0) k++;
    if (k) addShards(W, state, k, fx);
  }
  // 蛋：每天 rules.eggs.perDay 的機率一顆（2026-12-15 起；跳過沒開的日子也補擲）；舊資料只有 everyDays 的照舊每幾天一顆
  const E = W.R.eggs, from = prevN == null ? d.n : prevN + 1;
  for (let n = Math.max(from, state.startN + 1); n <= d.n; n++) {
    if (E.perDay ? rng.random() < E.perDay : (n - state.startN) % E.everyDays === 0) { state.eggs.push(0); fx?.push({ t: "egg" }); }
  }
  // 琥珀
  state.amber.sort((a, b) => a - b);
  while (state.amber.length && state.amber[0] <= d.n) {
    state.amber.shift();
    obtain(W, state, pickAmber(W, state, rng), "amber", ctx, rng, fx, d.n);
  }
}

/** 琥珀復原成哪一種：沒收過的權重 ×rules.amber.newWeight（2026-12-15 起，不保證）；沒有 newWeight 的舊資料照舊沒收過的優先。 */
export function pickAmber(W, state, rng) {
  const nw = W.R.amber.newWeight;
  if (nw) return pickW(rng, W.ambers, (o) => (owned(state, o.id) ? 1 : nw));
  const left = W.ambers.filter((o) => !owned(state, o.id));
  return rng.choice(left.length ? left : W.ambers);
}

/** 傳說寶箱（rules.gift，社長 12-15 晚）：date（"YYYY-MM-DD"，打開那一刻的日曆日）是不是送的日子（每年的 days，或只送一次的 once）。 */
export function giftDay(W, date) {
  const d = String(date);
  return W.gift.days.includes(d.slice(5)) || W.gift.once.includes(d);
}
/** 寶箱送哪一隻：W.gift.pool（扣掉限定的）裡還沒收過的均勻抽；都收過了就從整個池子均勻抽（照重複處理）。 */
export function pickGift(W, state, rng) {
  const left = W.gift.pool.filter((o) => !owned(state, o.id));
  const c = left.length ? left : W.gift.pool;
  return c.length ? c[Math.floor(rng.random() * c.length)] : null;
}
/** 開寶箱（就地改 state）：date 是送的日子、還沒領過，就記進 state.gifts、直接收一隻（via "gift"，不經遭遇；fx 先推 { t: "gift", id }）。
 *  rng 由呼叫的人用 makeRng(slotSeed(deviceId, "gift", date)) 給（種子＝裝置＋gift|日期）。回送的那一種，或 null。 */
export function openGift(W, state, date, ctx, rng, fx, n) {
  if (!Array.isArray(state.gifts)) state.gifts = [];
  if (!giftDay(W, date) || state.gifts.includes(date)) return null;
  const o = pickGift(W, state, rng);
  if (!o) return null;
  state.gifts.push(date);
  fx?.push({ t: "gift", id: o.id, date });
  obtain(W, state, o, "gift", ctx, rng, fx, n);
  return o;
}

/** 這一天溜出溫室沒有（rules.wander.perDay）；不影響收集，給畫面用。 */
export function wanderToday(W, rng) {
  return rng.random() < W.R.wander.perDay;
}

// ───────────── 動靜 ─────────────
function drawN(rng, table) {
  const r = rng.random();
  let acc = 0;
  for (const [n, p] of table) { acc += p; if (r < acc) return n; }
  return table[table.length - 1][0];
}

/** 上一版（2026-12-15 前）一個時辰窗外有幾處動靜（遷徙日用 migration.perSlot）：只剩 legacyCarry 用。rng 用 makeRng(slotSeed(device, date, slot))。 */
export function stirCount(W, rng, mig) {
  return drawN(rng, mig ? W.migStirs : W.stirs);
}

/** 這一天 slot 時辰的起訖（分鐘，相對這一天 00:00；夜到隔天晨的起點）。 */
export function slotRange(d, slot) {
  const b = d.b;
  if (slot === "dawn") return [b[0], b[1]];
  if (slot === "day") return [b[1], b[2]];
  if (slot === "dusk") return [b[2], b[3]];
  return [b[3], d.nightEnd ?? b[3] + 720];
}

/** 上一版（2026-12-15 前）這個時辰的 n 處各在哪一刻來（rules.stirs.arrive；只剩 legacyCarry 用）：時辰起點到 min(時辰終點, until) 之間，
 *  起點＋長度×亂數^skew（skew 大於 1＝多半早來、少數晚到），由早到晚排好。
 *  種子（裝置、日期、`${時辰}:arrive`）：同一支手機同一天固定，跟什麼時候打開無關。 */
export function arrivals(W, d, deviceId, slot, n, date = d.date) {
  if (!n) return [];
  const [lo, end] = slotRange(d, slot); // 昨天的（date 給昨天）借今天的日出日落算，差一兩分鐘，只拿來抽那一處用的時刻
  const hi = Math.min(end, W.arrUntil) > lo ? Math.min(end, W.arrUntil) : end;
  const r = makeRng(slotSeed(deviceId, date, `${slot}:arrive`));
  const out = [];
  for (let i = 0; i < n; i++) out.push(lo + Math.pow(r.random(), W.arrSkew) * (hi - lo));
  return out.sort((a, b) => a - b);
}

// ───────────── 來的時鐘（2026-12-15 起，rules.arrive；社長 12-15「不是某個時辰有怪就不會再有怪」「我不要常常打開都沒東西」；
//               12-15 晚「可以改成不要一直等嗎」，看了五種待法點「四小時」） ─────────────
// 絕對分鐘＝日序 n×1440＋那天 00:00 起的分鐘（過午夜的夜，game.js 的 t 會 >1440，換算出來跟日曆的一樣）。
// 每支手機一條時鐘：兩場之間隔 −ln(1−u)×平均（那個日曆天是遷徙日就快 migrationRate 倍；u 用裝置＋第幾場的種子），一直照走、不因為沒打開而停；
// 打開那一刻只給來了還不到 stayHours 的（超過的算走掉了，不給、不抽種），一次最多給最新的 cap 場。
// 時鐘只照「第幾場」一場接一場往下算（很久沒開也是快轉過去，不從打開那一刻重起）：第幾場在哪一刻來，跟什麼時候打開無關，推播先算的才跟真的打開是同一場。
// 是哪一種：照牠來的那一刻抽（openNow 給的 ctx；級別與種類只看裝置＋這一場的 key＋來的那一刻，跟哪個時辰打開、推播有沒有先算都無關）。
// 跟模擬（百靈誌500_1215/sim 的 nbOpen，stay 4）同一套，只是亂數全部換成裝置＋穩定鍵的種子。

/** 第 k 場跟前一場（絕對分鐘 from）隔幾分鐘。 */
function gapAfter(W, deviceId, k, from, dayOf) {
  const u = makeRng(slotSeed(deviceId, "arrive", `gap:${k}`)).random();
  const dd = dayOf ? dayOf(Math.floor(from / 1440)) : null;
  return (-Math.log(1 - u) * W.arr.meanMin) / (dd && dd.mig ? W.arr.migRate : 1);
}

/** 第一次用（存檔裡沒有時鐘）：當作 rules.arrive.firstBackMin 分鐘前開過一次（就地改 state.arrive）。 */
export function arriveInit(W, state, T, deviceId, dayOf) {
  const last = T - W.arr.back;
  state.arrive = { last, nxt: last + gapAfter(W, deviceId, 0, last, dayOf), k: 0 };
  return state.arrive;
}

/** 時鐘走到絕對分鐘 T（就地改 state.arrive）：回這次要給的場 [{ key, kind: base（時鐘來的）|weather（天氣一變多的）, at }]，照來的先後。
 *  時鐘一場接一場走（第 k 場 key＝`a${k}`），上次打開以後、而且來了還不到 stayHours（at > T−stay）的才給；更早的照樣走過去（第幾場照算），只是不給。
 *  再看同一段時間裡的每一次天氣一變（dayOf(日曆日).events），各以 weatherChangeChance 的機率多一場（種子：裝置＋那天日期＋`wc:${分鐘}`，key＝`w${日序}.${分鐘}`）。
 *  兩種合起來超過 cap 場只給最新的 cap 場，其餘的算走掉了（回傳陣列的 left＝走掉的那幾場的 key）。
 *  時鐘很久沒走（停在 DEFAULTS.clockCatchUpDays 天以前）：從那天 00:00 起重新算（照日曆日對齊）。
 *  時間倒回去（T 比上次早）什麼都不給，也不往回改 last（天氣一變不重擲）。 */
export function arriveTo(W, state, T, deviceId, dayOf) {
  const P = W.arr;
  const A = state.arrive && typeof state.arrive === "object" && Number.isFinite(state.arrive.last) ? state.arrive : arriveInit(W, state, T, deviceId, dayOf);
  if (!Number.isInteger(A.k) || A.k < 0) A.k = 0;
  if (!Number.isFinite(A.nxt)) A.nxt = A.last + gapAfter(W, deviceId, A.k, A.last, dayOf); // W2b 停著的時鐘（null）、存檔壞了：從上次打開那一刻接著走（跟這次什麼時候打開無關）
  const far = (Math.floor(T / 1440) - DEFAULTS.clockCatchUpDays) * 1440;
  if (A.nxt < far) A.nxt = far + gapAfter(W, deviceId, A.k, far, dayOf);
  const from = Math.max(A.last, T - P.stay); // 上次打開以前的給過了；來了滿 stayHours 的走掉了
  let out = [];
  while (A.nxt <= T) {
    if (A.nxt > from) out.push({ key: `a${A.k}`, kind: "base", at: A.nxt });
    A.k++;
    A.nxt += gapAfter(W, deviceId, A.k, A.nxt, dayOf);
  }
  const iT = Math.floor(T / 1440);
  for (let i = Math.max(Math.floor(from / 1440), iT - DEFAULTS.weatherBackDays); i <= iT; i++) {
    const dd = dayOf ? dayOf(i) : null;
    if (!dd) continue;
    for (const te of dd.events) {
      const at = i * 1440 + te;
      if (at > from && at <= T && makeRng(slotSeed(deviceId, dd.date, `wc:${te}`)).random() < P.wcP) out.push({ key: `w${i}.${te}`, kind: "weather", at });
    }
  }
  out.sort((a, b) => a.at - b.at);
  const left = out.length > P.cap ? out.slice(0, out.length - P.cap).map((e) => e.key) : [];
  if (left.length) out = out.slice(out.length - P.cap);
  A.last = Math.max(A.last, T);
  out.left = left;
  return out;
}

/** 絕對分鐘 a 是哪一天（夜過午夜、天亮前算前一天）的第幾分鐘：回 { d: 那一天的世界, t: 那天 00:00 起的分鐘（過午夜的夜 >1440） }；
 *  d0＝手上已有的那一天，其餘找 dayOf；找不到回 null。 */
export function momentOf(W, a, d0, dayOf) {
  const get = (n) => (d0 && n === d0.n ? d0 : dayOf ? dayOf(n) : null);
  let i = Math.floor(a / 1440), t = a - i * 1440;
  const di = get(i);
  if (!di) return null;
  if (t < di.b[0]) { i -= 1; t += 1440; }
  const dg = get(i);
  return dg ? { d: dg, t } : null;
}

/** 一隻動靜的抽籤種子（drawStir 用 makeRng(stirSeed(…))；game.js、sim_player 共用）：openNow 給的照 s.sd（裝置＋這一場的 key＋牠來的那個日曆日，
 *  跟什麼時候打開無關）；舊存檔上一版留下來的（legacyCarry，沒有 sd）照舊用打開那天的日期＋key。 */
export function stirSeed(deviceId, d, s) {
  return slotSeed(deviceId, s.sd ?? d.date, s.seed ?? s.key);
}
/** 同一隻抽種時絕技的種子（drawStir 的 mr；2026-12-16）：stirSeed 那一串另起，沒帶招的人抽到的跟以前一樣。 */
export function moveSeed(deviceId, d, s) {
  return slotSeed(deviceId, s.sd ?? d.date, `${s.seed ?? s.key}:move`);
}

/** 一場幾隻（rules.arrive.group：85% 一隻、15% 兩隻）；種子：裝置＋這一場的 key。 */
function groupSize(W, deviceId, key) {
  let r = makeRng(slotSeed(deviceId, "arrive", `${key}:n`)).random(), n = 1;
  const G = W.arr.group;
  for (let j = 0; j < G.length && r > G[j]; j++) { r -= G[j]; n = j + 2; }
  return n;
}

/** 傳說擲骰（就地改 state.legend）：從上次看到的那一天起到 d 這一天，窗口有開的日子每隻各擲一次 chance（種子：裝置＋那天日期＋`legend:${id}`）。
 *  每一隻記「那一天擲過沒」（lastQ[id]＝那一天的日序）：等牠的窗口在那一天第一次出現（看天氣的＝那一刻的預報有那種天氣）才擲，一天只擲一次；
 *  今天、上次看到的那一天每次打開都重看（2026-12-15 審查第 3 項：原本一天第一次打開就把每一隻都擲完，那時預報沒有雷雨、之後才有的，那天就不擲）。
 *  什麼時候打開、推播有沒有先算，擲的種子都一樣，所以同一天結果一樣（窗口的時辰跟著預報變的，挑的時辰可能不同，推播靠釘子）。
 *  連成一片的窗口中過一次就不再擲（擲中就算，沒看到也算）；隔了 runBreakDays 整天沒有符合的才算下一片。
 *  中了：那天窗口的時辰裡挑一個（不看此刻過了沒），在時辰起點＋u^legendSkew×(min(時辰終點, legendUntil)−起點) 來（偏早），待到那個時辰結束（state.legend.pend）。
 *  第一次（新玩家、2026-12-15 前的存檔）從 d 這一天起；好幾天沒開，最多往回補 DEFAULTS.legendCatchUpDays 天（dayOf 給那幾天的世界）。 */
export function rollLegends(W, state, d, deviceId, dayOf) {
  const L = state.legend;
  L.hit ||= {}; L.lastQ ||= {};
  if (!Array.isArray(L.pend)) L.pend = [];
  const i0 = L.day == null ? d.n : L.day > d.n ? d.n + 1 : Math.max(L.day, d.n - DEFAULTS.legendCatchUpDays); // 上次看到的那一天也重看（窗口可能是之後的預報才有）；時間倒回去不擲
  for (let i = i0; i <= d.n; i++) {
    const di = i === d.n ? d : dayOf ? dayOf(i) : null;
    if (!di) continue;
    for (const o of W.legends) {
      const sl = di.legendSlots[o.id] || [];
      if (!sl.length) continue;
      const lq = L.lastQ[o.id];
      if (lq != null && lq >= i) continue; // 這一天這隻擲過了（或還沒中、或中過了這一片不再擲）
      if (lq == null || i - lq >= 1 + W.runBreak) L.hit[o.id] = false;
      L.lastQ[o.id] = i;
      if (W.oncePerRun && L.hit[o.id]) continue;
      const r = makeRng(slotSeed(deviceId, di.date, `legend:${o.id}`));
      let by = null;
      if (r.random() >= o.chance) {
        // 隨行的「追蹤傳說」（legendRoll，2026-12-16）：沒擲中的那一天再替你擲一次（自己的種子；沒帶的人那一天照舊）
        for (const { m } of movesOf(W, state, "legendRoll")) {
          const t = makeRng(slotSeed(deviceId, di.date, `legend:${o.id}:${m.key}`));
          if (hit(W, state, t, m, null) && t.random() < o.chance) { by = m; break; } // 火舌也幫得上（沒帶火舌的人取數跟以前一樣）
        }
        if (!by) continue;
      }
      L.hit[o.id] = true;
      const a = sl[Math.floor(r.random() * sl.length)], [lo, hi] = slotRange(di, a);
      const hiA = lo < W.arr.legUntil ? Math.min(hi, W.arr.legUntil) : hi;
      L.pend.push({ id: o.id, at: i * 1440 + lo + Math.pow(r.random(), W.arr.legSkew) * (hiA - lo), until: i * 1440 + hi, ...(by ? { by: by.by, mv: by.key } : {}) });
    }
  }
  if (L.day == null || d.n > L.day) L.day = d.n;
}

/** 打開的這一刻（就地改 state：today.done、today.music、arrive、legend）：傳說擲到今天、時鐘走到此刻，來了還不到 stayHours 的每一場各幾隻。
 *  回 { slot, stirs: [{ slot, kind: base|weather, i: 這一場的第幾隻, key: `${場的 key}.${i}`, music, at: 這一場來的時刻（同 ctx.t 的算法）, abs: 同一刻的絕對分鐘,
 *                       ctx: 牠來的那一刻的 ctx（drawStir 照它抽；musicKey 照這次打開的）, sd, seed（stirSeed 用） }],
 *       weather: 天氣一變多的場數, left: [超過 cap、算走掉的場 key], legends: [到了、還沒走的傳說 id（多出來的一處，不占場）], legendWhen: { id: { at: 來的, until: 待到的（絕對分鐘） } },
 *       next: 下一個可能有新東西的時刻（同 ctx.t 的算法）|null }。
 *  種類由呼叫的人 drawStir：makeRng(stirSeed(deviceId, d, s))，種子＝裝置＋`arrive:${來的那個日曆日序}`＋key，ctx＝s.ctx（牠來的那一刻），
 *  所以什麼時候打開、推播有沒有先算，同一隻抽到的級別與種類都一樣。
 *  夜裡那一晚第一場的第一隻帶 music（一晚一次，today.music；夜屬於傍晚那一天；看的是打開那一刻在不在夜裡＝夜裡看到的第一隻）。
 *  給過就不再給：呼叫的人要當場把抽到的存起來。 */
export function openNow(W, state, d, ctx, deviceId, dayOf) {
  const td = state.today, base = d.n * 1440, T = base + ctx.t;
  td.done[ctx.slot] = true;
  rollLegends(W, state, d, deviceId, dayOf);
  const evs = arriveTo(W, state, T, deviceId, dayOf);
  const stirs = [];
  for (const e of evs) {
    const n = groupSize(W, deviceId, e.key);
    const mo = momentOf(W, e.at, d, dayOf);
    const actx = mo ? makeCtx(W, mo.d, mo.t, { musicKey: ctx.musicKey }) : ctx; // 找不到那一天的世界（測試沒給 dayOf）才退回打開那一刻
    for (let j = 0; j < n; j++) {
      const music = j === 0 && ctx.slot === "night" && !td.music;
      if (music) td.music = true;
      const key = `${e.key}.${j}`;
      stirs.push({ slot: ctx.slot, kind: e.kind, i: j, key, music, at: e.at - base, abs: e.at, ctx: actx, sd: `arrive:${Math.floor(e.at / 1440)}`, seed: key });
    }
  }
  const L = state.legend, legends = [], legendWhen = {};
  L.pend = L.pend.filter((x) => {
    if (x.at > T) return true;
    if (T < x.until && !legends.includes(x.id)) { legends.push(x.id); legendWhen[x.id] = { at: x.at, until: x.until, ...(x.by ? { by: x.by, mv: x.mv } : {}) }; }
    return false;
  });
  let nx = state.arrive.nxt;
  for (const x of L.pend) if (nx == null || x.at < nx) nx = x.at;
  const ci = Math.floor(T / 1440), dc = ci === d.n ? d : dayOf ? dayOf(ci) : null;
  if (dc) for (const te of dc.events) { const a = ci * 1440 + te; if (a > T && (nx == null || a < nx)) nx = a; }
  return { slot: ctx.slot, stirs, weather: evs.filter((e) => e.kind === "weather").length, left: evs.left || [], legends, legendWhen, next: nx == null ? null : nx - base };
}

/** 2026-12-15 前的存檔第一次打開（就地改 state.today；要在 beginDay 之前叫）：上一版「時辰內陸續來」留下來、還沒給的那幾處照舊給完——
 *  今天開過的時辰到此刻為止來了的、昨天開過的時辰全部（上一版今天第一次打開會一併給）；之後拿掉上一版的欄位，接新的時鐘（openNow）。
 *  回 [{ slot, kind: "base", i, key（上一版的 key）, music: false, from: 牠是哪個時辰來的, ctx: 牠來的那一刻（drawStir 照它抽）, seed: key, carry: true }]。
 *  carry＝上一版留下來的：不設四小時的期限（game.js 照舊給完，之後一直在，直到處理掉或那天的紀錄清掉）。 */
export function legacyCarry(W, state, d, ctx, deviceId) {
  const y = state.today;
  if (!y || !y.given || typeof y.given !== "object") return [];
  const out = [];
  const one = (a, i, key, at, date) => {
    const c = makeCtx(W, d, at, { musicKey: ctx.musicKey });
    c.slot = a;
    if (date) { c.month = +date.slice(5, 7); c.season = W.seasonOf[c.month]; c.mig = isMigrationDay(W, date); }
    out.push({ slot: ctx.slot, kind: "base", i, key, music: false, from: a, ctx: c, seed: key, carry: true });
  };
  const done = y.done || {}, n0 = y.n0 || {};
  if (y.n === d.n) {
    for (const a of SLOTS) {
      if (!done[a]) continue;
      const na = n0[a] ?? stirCount(W, makeRng(slotSeed(deviceId, d.date, a)), d.mig);
      const at = arrivals(W, d, deviceId, a, na);
      for (let k = y.given[a] ?? na; k < na && at[k] <= ctx.t; k++) one(a, k, `${a}:${k}`, at[k]);
    }
  } else if (y.n === d.n - 1) {
    for (const a of SLOTS) {
      if (!done[a]) continue;
      const na = n0[a] ?? stirCount(W, makeRng(slotSeed(deviceId, y.date, a)), isMigrationDay(W, y.date));
      const at = arrivals(W, d, deviceId, a, na, y.date);
      for (let i = y.given[a] ?? na; i < na; i++) one(a, i, `${y.date}:${a}:${i}`, at[i] - 1440, y.date);
    }
  }
  for (const k of ["given", "n0", "widx", "evDone", "rolled", "prev"]) delete y[k];
  return out;
}

/** 稀有現身推播（三、13）：這一天 slot 時辰裡可以推的那幾格（DEFAULTS.push：07:00–23:30 的整點、半點，落在這個時辰裡），只留 > after 的。 */
export function pushTicks(W, d, slot, after = -Infinity) {
  const P = DEFAULTS.push, out = [];
  for (let t = Math.ceil(P.from / P.step) * P.step; t <= P.to; t += P.step) if (t > after && slotOf(d.b, t) === slot) out.push(t);
  return out;
}

/** 這支手機這一天 slot 時辰「推播那一刻」：在 pushTicks 裡用（裝置、日期、slot:push）的種子挑一格；沒有可推的格回 null。
 *  手機（game.js pushPlan）與模擬（sim_player.mjs --push）用同一支，偷看的那一刻才跟三、5 驗過的一樣。 */
export function pushTick(W, d, deviceId, slot, after = -Infinity) {
  const ts = pushTicks(W, d, slot, after);
  if (!ts.length) return null;
  return ts[Math.floor(makeRng(slotSeed(deviceId, d.date, `${slot}:push`)).random() * ts.length)];
}

/** 抽種的權重（2026-12-15 起條件全部變軟，rules.pick）：此刻全合牠的時機（matchOf）×condBoost，有一項不合 ×offWeight；
 *  生態鏈的前置一種都還沒收到再 ×offWeight；第二、三階 ×stage2Appear、×stage3Appear；遷徙日候鳥 ×migrantWeight；隨行找新剪影、沒收過 ×1.5；
 *  進度：沒收過 ×progress.new、收過但那條線還沒收齊 ×progress.open、收齊了（或單階收過）×progress.done。 */
export function weightOf(W, state, ctx, o) {
  const P = W.pk;
  let w = matchOf(W, o, ctx) ? o.boost : P.off;
  if (o.drawnBy.length && !o.drawnBy.some((x) => owned(state, x))) w *= P.off;
  if (o.stage === 2) w *= P.st2;
  if (o.stage === 3) w *= P.st3;
  if (ctx.mig && o.migrant) w *= W.migW;
  if (inParty(state, "sense") && !owned(state, o.id)) w *= W.skillNum.sense;
  const G = P.prog;
  w *= !owned(state, o.id) ? G.new : o.line && W.lines[o.line].some((x) => !owned(state, x.id)) ? G.open : G.done;
  return w;
}

/** 這一刻合不合牠的時機：時辰、季節、天氣、星座高度、月相、雨後、維也納整點（不看生態鏈）。沒寫的那一項算合。 */
export function matchOf(W, o, ctx) {
  return (!o.slot.size || o.slot.has(ctx.slot)) && (!o.season.size || o.season.has(ctx.season)) && (!o.weather.size || wxOk(W, ctx.cat, o.weather)) && condOk(W, o, ctx);
}

/** 星座高度、月相、雨後、維也納整點合不合（不看時辰、季節、天氣、生態鏈）。 */
export function condOk(W, o, ctx) {
  if (o.star && altOf(W, ctx, o.star) < W.R.star.altitude) return false;
  if (o.moon && !A.moonIs(o.moon, ctx.moonAge, W.moon)) return false;
  if (o.after && !ctx.after) return false;
  if (o.vienna && !ctx.vienna) return false;
  return true;
}

function pickW(rng, cands, wf) {
  const ws = cands.map(wf);
  const tot = ws.reduce((a, b) => a + b, 0);
  if (tot <= 0) return null;
  let r = rng.random() * tot;
  for (let i = 0; i < cands.length; i++) { r -= ws[i]; if (r < 0) return cands[i]; }
  return cands[cands.length - 1];
}

/** 這一刻合不合（生態鏈、星座高度、月相、雨後、維也納鐘點）。2026-12-15 起抽種不再用它擋（條件只改權重，weightOf）；
 *  畫面（game.js sky、驗收台 forced）拿它說「此刻合時機」。 */
export function dynOk(W, state, o, ctx) {
  if (o.drawnBy.length && !o.drawnBy.some((x) => owned(state, x))) return false;
  return condOk(W, o, ctx);
}

/** 少見與稀有的倍數（隨行有雨夜現形、此刻是夜裡又下雨）；drawTier 與 game.js likelyNow 共用，不抽亂數。 */
export function tierK(W, state = null, ctx = null) {
  return state && ctx && ctx.slot === "night" && (ctx.cat === "rain" || ctx.cat === "storm") && inParty(state, "reveal") ? W.skillNum.reveal : 1;
}

/** 抽級（rules.tiers）。隨行有雨夜現形、此刻是夜裡又下雨（雨、雷雨）：少見與稀有各 ×reveal（三、12）。 */
export function drawTier(W, rng, state = null, ctx = null) {
  const r = rng.random(), t = W.R.tiers;
  const k = tierK(W, state, ctx);
  if (r < t.rare * k) return "rare";
  if (r < (t.rare + t.uncommon) * k) return "uncommon";
  return "common";
}

function musicCands(W, key, tier) {
  const mk = key ?? "\u0000none";
  let m = W.musicByKey.get(mk);
  if (!m) {
    m = {};
    for (const t of TIERS) m[t] = key == null ? (W.musicFallback[t] || []) : W.sp.filter((o) => o.rarity === t && o.music.includes(key));
    W.musicByKey.set(mk, m);
  }
  return m[tier];
}

/** 抽一隻是哪一種：先抽級；夜裡第一場的第一隻（music）先看今日曲目；再從那一級全部的種類照權重抽（weightOf：條件只改權重），沒有就往下一級。
 *  回 { id, tier, music: 曲子招來的 bool, fork: 音叉一線 bool, shiny, size: giant|palm|null, habitat } 或 null（這一刻什麼都出不來）。
 *  不改 state。 */
export function drawStir(W, state, ctx, rng, stir = {}, mr = null) {
  if (stir.ctx) ctx = stir.ctx; // 照牠來的那一刻抽（openNow、legacyCarry 給的）
  // 傳說的「改此刻」（sky，2026-12-16 晚）：抽級之前先擲，中了這一處照改過的此刻抽（複製一份，不動同一場別隻的）；
  //   set.cat＝當成那種天氣（暴雨利維坦）、set.slot＝當成那個時辰（聖約翰火蛾后）、set.season＝當成那個季節（春分白鹿）、
  //   set.music＝當成今天曲子招來的那一隻（神童小提琴王）。已經是那樣的不擲。
  let sky = null, tuned = null, skyCtx = false;
  if (mr && state && (state.moves || []).length) {
    for (const { m, d } of movesOf(W, state, "sky")) {
      const set = d.set || {};
      const same = (set.cat && (set.cat === "rain" ? wetCat(ctx) : ctx.cat === set.cat)) || (set.slot && ctx.slot === set.slot) || (set.season && ctx.season === set.season) || (set.music && (stir.music || tuned));
      if (same || !(set.cat || set.slot || set.season || set.music)) continue;
      const lines = [];
      if (!hit(W, state, mr, m, (a) => lines.push({ by: a.by, key: a.key }))) continue;
      const { music, ...rest } = set;
      if (Object.keys(rest).length) { ctx = { ...ctx, ...rest }; skyCtx = true; }
      if (music) { tuned = [...lines, { by: m.by, key: m.key }]; continue; } // 曲子那一條真的抽到了才寫那一行
      (sky ||= []).push(...lines, { by: m.by, key: m.key });
    }
  }
  const tier = drawTier(W, rng, state, ctx);
  let o = null, viaMusic = false;
  if (stir.music || tuned) {
    const mc = musicCands(W, ctx.musicKey, tier).filter((x) => !x.drawnBy.length || x.drawnBy.some((y) => owned(state, y)));
    if (mc.length) {
      o = pickW(rng, mc, (x) => (inParty(state, "sense") && !owned(state, x.id) ? W.skillNum.sense : 1));
      viaMusic = true;
    }
  }
  if (!o) {
    const down = tier === "rare" ? ["rare", "uncommon", "common"] : tier === "uncommon" ? ["uncommon", "common"] : ["common"];
    for (const t of down) {
      const cands = W.static[`${t}|${ctx.slot}|${ctx.season}|${ctx.cat}`];
      if (cands.length) { o = pickW(rng, cands, (x) => weightOf(W, state, ctx, x)); if (o) break; }
    }
  }
  if (!o) return null;
  const shiny = rng.random() < W.R.shiny.rate;
  const r = rng.random(), I = W.R.individual;
  const size = r < I.giant ? "giant" : r < I.giant + I.palm ? "palm" : null;
  const habitat = o.habitat.length ? o.habitat[Math.floor(rng.random() * o.habitat.length)] : null;
  const res = { id: o.id, tier: o.rarity, music: viaMusic, fork: viaMusic && ctx.musicKey == null, shiny, size, habitat };
  if (mr && state && (state.moves || []).length) drawMoves(W, state, ctx, mr, res, viaMusic);
  if (tuned && viaMusic && !stir.music) (sky ||= []).push(...tuned);
  if (sky) res.moves = [...sky, ...(res.moves || [])];
  if (skyCtx) res.ctx = ctx; // 改過的此刻：game.js 存進那一處（遭遇、研究的天氣、形態都照它）
  return res;
}

const TIER_RANK = { common: 1, uncommon: 2, rare: 3 };
/** 抽種時的絕技（就地改 r，發動的記在 r.moves：[{ by, key }]，呼叫的人存在那一處的紀錄上、遇見時寫那一行）：
 *  tierUp＝換成高一級的（只在那一刻那一級的池子裡照 weightOf 重抽；曲子招來的不換）、newDraw＝這一隻收過了就換成同一級還沒收過的（同上）、
 *  shiny＝變異色、size＝變巨型或掌心。池子空的就不發動。 */
function drawMoves(W, state, ctx, mr, r, viaMusic) {
  const got = [];
  const pool = (t, pred) => (W.static[`${t}|${ctx.slot}|${ctx.season}|${ctx.cat}`] || []).filter(pred);
  const swap = (o) => { r.id = o.id; r.tier = o.rarity; r.habitat = o.habitat.length ? o.habitat[mr.int(o.habitat.length)] : null; };
  const x = { ctx, o: W.byId[r.id], isNew: !owned(state, r.id), music: viaMusic };
  const sink = (a) => got.push({ by: a.by, key: a.key });
  if (!viaMusic) {
    for (const { m, d } of movesOf(W, state, "tierUp")) {
      if (!TIER_RANK[d.to] || (TIER_RANK[r.tier] || 9) >= TIER_RANK[d.to] || !moveWhen(W, d, m, x) || !hit(W, state, mr, m, sink)) continue;
      const o = pickW(mr, pool(d.to, () => true), (y) => weightOf(W, state, ctx, y));
      if (o) { swap(o); got.push({ by: m.by, key: m.key }); }
    }
    for (const { m, d } of movesOf(W, state, "newDraw")) {
      if (!owned(state, r.id) || !moveWhen(W, d, m, x) || !hit(W, state, mr, m, sink)) continue;
      const o = pickW(mr, pool(r.tier, (y) => !owned(state, y.id)), (y) => weightOf(W, state, ctx, y));
      if (o) { swap(o); got.push({ by: m.by, key: m.key }); }
    }
    // 萬靈白蛾后（recall）：換成遇過、還沒收到的那幾種之一（不看此刻的時辰、季節、天氣；傳說、古生靈不算）
    for (const { m } of movesOf(W, state, "recall")) {
      const back = W.sp.filter((y) => y.rarity !== "legendary" && y.rarity !== "amber" && y.id !== r.id && state.seen && state.seen[y.id] && !owned(state, y.id));
      if (!back.length || !hit(W, state, mr, m, sink)) continue;
      swap(back[mr.int(back.length)]); got.push({ by: m.by, key: m.key });
      break;
    }
  }
  for (const { m, d } of movesOf(W, state, "shiny")) {
    if (r.shiny || !moveWhen(W, d, m, x) || !hit(W, state, mr, m, sink)) continue;
    r.shiny = true; got.push({ by: m.by, key: m.key });
  }
  for (const { m, d } of movesOf(W, state, "size")) {
    if (r.size || !moveWhen(W, d, m, x) || !hit(W, state, mr, m, sink)) continue;
    r.size = mr.int(2) ? "giant" : "palm"; got.push({ by: m.by, key: m.key });
  }
  // 夜之后星蛾（stay）：這一處多待 d.minutes 分鐘才走（game.js alive／leaveAt 加上 stir.stay）
  for (const { m, d } of movesOf(W, state, "stay")) {
    if (r.stay || !(d.minutes > 0) || !moveWhen(W, d, m, x) || !hit(W, state, mr, m, sink)) continue;
    r.stay = Math.floor(d.minutes); got.push({ by: m.by, key: m.key });
  }
  if (got.length) r.moves = got;
}

/** 傳說現身的那一處（不閃、大小照抽）。 */
export function legendStir(W, id, rng) {
  const r = rng.random(), I = W.R.individual;
  return { id, tier: "legendary", legend: true, shiny: false, size: r < I.giant ? "giant" : r < I.giant + I.palm ? "palm" : null, habitat: null };
}

// ───────────── 收服 ─────────────
/** 一次拋出的收服機率。tier 是稀有度；item：bronze／silver／gold；nectar：撒了幾口（≤ nectarMax）；timing：抓準時機；
 *  meetIdx：傳說第幾次見面（0 起算＝已留的蹤跡數，封頂在 meetingCatch 最後一格）。沒有必中：什麼情形都照乘法算、封頂 catch.cap（2026-12-11）。 */
export function catchProbability(W, { tier, item = "bronze", nectar = 0, timing = false, meetIdx = null, soothe = false, mult = 1 }) {
  const C = W.catch;
  let base;
  if (tier === "legendary") {
    base = W.meet[Math.min(meetIdx ?? 0, W.meet.length - 1)];
  } else base = C.base[tier];
  const nn = Math.min(C.nectarMax, nectar);
  const p = base * C.item[item] * C.nectar ** nn * (timing ? C.timing : 1) * (soothe ? W.skillNum.soothe : 1) * (mult > 0 ? mult : 1); // soothe：隨行有同族的安撫（三、12）；mult：絕技（2026-12-16）
  return Math.min(C.cap, p);
}

/** 逃走機率（隨行有 linger 就 ×0.8；mult：絕技，例如曼德拉草的尖叫，2026-12-16）。 */
export function fleeProbability(W, state, tier, mult = 1) {
  return W.flee[tier] * (inParty(state, "linger") ? W.skillNum.linger : 1) * (mult > 0 ? mult : 1);
}

/** 遭遇開始（就地改 state）：記遇見與天氣、撒花蜜（玩家要撒幾口由 opts.nectar 給，封頂 nectarMax 與手上的）、
 *  定這次道具的預設用法。回 enc（之後 pickItem／throwOnce／finishEncounter 都拿它）。 */
export function startEncounter(W, state, stir, ctx, opts = {}, fx) {
  const o = W.byId[stir.id];
  const legend = o.rarity === "legendary";
  const isNew = !owned(state, o.id);
  const seen = (state.seen[o.id] ||= []);
  if (!seen.includes(ctx.cat)) seen.push(ctx.cat);
  const nn = Math.min(W.catch.nectarMax, state.items.nectar, opts.nectar ?? 0);
  state.items.nectar -= nn;
  const enc = { id: o.id, tier: o.rarity, legend, isNew, shiny: !!stir.shiny, size: stir.size || null, nectar: nn, meetIdx: null, last: false, mc: 1, mf: 1, bonusT: 0, mark: null };
  if (legend) {
    const idx = Math.min(state.traces[o.id] || 0, W.meet.length - 1);
    enc.meetIdx = idx;
    enc.last = idx >= W.meet.length - 1;
    enc.lm = { t: "legend_meet", id: o.id, idx, last: enc.last, isNew, gold: state.items.gold > 0 };
    fx?.push(enc.lm);
  }
  // 絕技（2026-12-16）：遇見那一刻擲 boost（這一場收服 ×catch、逃走 ×flee、多 throws 拋；opts.mr＝那一處固定的種子），擲中的記在 enc.boosts。
  //   opts.boosts（[{ by, key }]）＝這一處第一次遇見時記下的：照它重播、不再擲（走開再回來、換了隨行的順序或組成都同一個結果，刷不了）。
  //   萬靈燭光點過燭的種：這一場第一拋用掉（throwOnce）
  //   傳說的（2026-12-16 晚）：boost 的 timing＝這一場每一拋都算抓準時機（獵戶流星豹）、allDay＝擲中後今天整天每一場都照算（梅霖白龍、曼德拉草王，
  //   記在 state.today.allDay）；meet＝遇到傳說，這一場當成最後一次見面（平安夜獨角獸）；amp＝火舌替別隻再擲一次的那一行。都記在 enc.boosts 照重播。
  const boost = (m, d, replay = false) => {
    if (d.catch > 0) enc.mc *= d.catch;
    if (d.flee > 0) enc.mf *= d.flee;
    if (d.throws >= 1) enc.bonusT += Math.floor(d.throws);
    if (d.timing) enc.autoT = true;
    if (d.allDay && state.today && !replay) (state.today.allDay ||= {})[m.key] = true; // 重播（可能是前一天那一處）只加這一場，不替今天記
    fx?.push(moveFx(m, o.id));
  };
  const meetUp = (m) => {
    const L = W.meet.length - 1;
    enc.meetIdx = L; enc.last = true;
    if (enc.lm) { enc.lm.idx = L; enc.lm.last = true; }
    fx?.push(moveFx(m, o.id));
  };
  const rec = (m) => enc.boosts.push({ by: m.by, key: m.key });
  enc.boosts = [];
  if (Array.isArray(opts.boosts)) {
    for (const m of opts.boosts) {
      const d = m && W.moves ? W.moves[m.key] : null;
      if (!d) continue;
      if (d.kind === "boost") boost(m, d, true);
      else if (d.kind === "meet" && legend) meetUp(m);
      else if (d.kind === "amp") fx?.push(moveFx(m, o.id, { as: "boost" }));
      else continue;
      rec(m);
    }
  } else if (opts.mr) {
    const x = { ctx, o, isNew, music: !!stir.music };
    const sink = (a) => { fx?.push(moveFx(a, o.id, { as: "boost" })); rec(a); };
    for (const { m, d } of movesOf(W, state, "boost")) {
      const on = d.allDay && state.today && state.today.allDay && state.today.allDay[m.key]; // 今天已經發動過：照算、不再擲
      if (!on && (!moveWhen(W, d, m, x) || !hit(W, state, opts.mr, m, sink))) continue;
      boost(m, d); rec(m);
    }
    if (legend && !enc.last) for (const { m } of movesOf(W, state, "meet")) {
      if (!hit(W, state, opts.mr, m, sink)) continue;
      meetUp(m); rec(m); break;
    }
  }
  const mk = !legend && state.marks ? state.marks[o.id] : null;
  if (mk && W.moves && W.moves[mk.key]) enc.mark = mk;
  // 道具預設用法（rules.itemUse）：bestInHand＝手上最好的、silver＝銀環；new＝還沒收過、any＝都算
  const use = W.itemUse;
  if (use) {
    const wants = (tb) => { const v = (tb || {})[o.rarity]; return v === "any" || (v === "new" && isNew); };
    let wb = wants(use.bestInHand), ws = wants(use.silver);
    if (legend && use.legendaryGold === "last" && !enc.last) { ws = wb || ws; wb = false; } // 金笛留到第三次見面（最後一格，金笛最有用的那一次）
    enc.wantBest = wb; enc.wantSilver = ws;
  }
  return enc;
}

/** 這一拋預設拿哪一樣（玩家可以自己換）。手上沒有就往下一樣；銅鈴不限量。 */
export function pickItem(W, state, enc) {
  const it = state.items;
  if (W.itemUse) {
    const rank = W.itemUse.rank || ["gold", "silver", "bronze"];
    if (enc.wantBest) { for (const x of rank) if (x === "bronze" || it[x] > 0) return x; }
    if ((enc.wantBest || enc.wantSilver) && it.silver > 0) return "silver";
    return W.itemUse.default || "bronze";
  }
  // 舊規則（沒有 itemUse）：傳說與稀有先用金笛，稀有與少見再用銀環
  if ((enc.tier === "legendary" || enc.tier === "rare") && it.gold > 0) return "gold";
  if ((enc.tier === "rare" || enc.tier === "uncommon") && it.silver > 0) return "silver";
  return "bronze";
}

/** 拋一次（就地改 state：用掉那一樣道具）：回 "caught"｜"fled"｜"stay"。timing＝玩家抓準時機沒有。
 *  亂數用兩次：先判收服、沒中再判逃走（跟 sim.py 同序）。 */
export function throwOnce(W, state, enc, { item = "bronze", timing = false, mr = null, last = false, free = false, bonus = 1 }, rng, fx) {
  if (item !== "bronze" && !(state.items[item] > 0)) item = "bronze";
  // free＝火鳥的羽毛那一拋：不耗道具；bonus＝那一拋另外的倍數（game.js 照火鳥那一招給）
  if (item !== "bronze" && !free) {
    state.items[item] -= 1;
    fx?.push({ t: item + "_used", id: enc.id, tier: enc.tier, legend: enc.legend, isNew: enc.isNew });
  }
  const sink = (a) => fx?.push(moveFx(a, enc.id, { as: "timing" }));
  // 絕技（2026-12-16）：遇見時擲中的倍數（enc.mc）；抓準時機那一拋的 timing 招；點過燭的第一拋（用掉就熄）。mr＝這一拋自己的種子（game.js：第幾拋）
  let mult = (enc.mc > 0 ? enc.mc : 1) * (bonus > 0 ? bonus : 1);
  if (mr && timing) for (const { m, d } of movesOf(W, state, "timing")) if (hit(W, state, mr, m, sink)) { mult *= d.catch > 0 ? d.catch : 1; fx?.push(moveFx(m, enc.id)); }
  // 普默林鐘靈（bell）：拋的是黃銅鈴，這一拋照 d.as（金笛）算
  let eff = item;
  if (mr && item === "bronze") for (const { m, d } of movesOf(W, state, "bell")) if (hit(W, state, mr, m, sink)) { eff = d.as || "gold"; fx?.push(moveFx(m, enc.id)); break; }
  if (enc.mark) {
    const d = W.moves[enc.mark.key];
    if (d) { mult *= d.catch > 0 ? d.catch : 1; fx?.push(moveFx(enc.mark, enc.id, { back: true })); }
    if (state.marks) delete state.marks[enc.id];
    enc.mark = null;
  }
  const p = catchProbability(W, { tier: enc.tier, item: eff, nectar: enc.nectar, timing, meetIdx: enc.meetIdx, soothe: soothed(W, state, enc.id), mult });
  enc.lastP = p;
  if (rng.random() < p) return "caught";
  // 多瑙水后（refund）：用掉的金笛沒收到，從河裡撈回來（同一拋只一次）
  if (mr && item === "gold" && !free) for (const { m } of movesOf(W, state, "refund")) if (hit(W, state, mr, m, (a) => fx?.push(moveFx(a, enc.id, { as: "refund" })))) { state.items.gold += 1; fx?.push(moveFx(m, enc.id)); fx?.push({ t: "gold_got", src: "move" }); break; }
  if (rng.random() < fleeProbability(W, state, enc.tier, enc.mf)) {
    // hold：要逃的那一下被拉住（最後一拋不擲：拋滿了怎樣都會走，game.js 管）；金雞（d.noCount）連這一拋都不算，game.js 照 fx 退回拋數
    if (mr && !last) for (const { m } of movesOf(W, state, "hold")) if (hit(W, state, mr, m, (a) => fx?.push(moveFx(a, enc.id, { as: "hold" })))) { fx?.push(moveFx(m, enc.id)); return "stay"; }
    return "fled";
  }
  return "stay";
}

/** 拋滿了還沒收到（game.js throwBell 判的）：隨行的 lastChance 擲一次，中了回 true（牠多留一拋；一處只擲一次由呼叫的人管）。 */
export function lastChance(W, state, enc, mr, fx) {
  if (!mr) return false;
  // 中了回那一招 { by, key }（火鳥那一招有 free／catch：game.js 讓多的那一拋不耗道具、另乘 catch）
  for (const { m } of movesOf(W, state, "lastChance")) if (hit(W, state, mr, m, (a) => fx?.push(moveFx(a, enc.id, { as: "lastChance" })))) { fx?.push(moveFx(m, enc.id)); return { by: m.by, key: m.key }; }
  return false;
}

/** 遭遇結束（就地改 state）：抓到＝異色碎片／第一次異色給金笛、收進圖鑑（重複變靈露與碎片／花蜜、進化、形態）、委託信進度；
 *  傳說逃走＝留一次蹤跡（隨行有 trail 多一次）。之後一律：琥珀、蛋的遭遇數與孵化。n＝今天的日序。 */
export function finishEncounter(W, state, enc, caught, ctx, rng, fx, n, mr = null) {
  const o = W.byId[enc.id];
  if (caught) {
    // 絕技 mask：收到那一刻變異色（d.shinyKind＝哪一種異色，game.js 照它改個體）；傳說不閃，不發動
    if (mr && !enc.shiny && !enc.legend) for (const { m, d } of movesOf(W, state, "mask")) if (hit(W, state, mr, m, (a) => fx?.push(moveFx(a, o.id, { as: "mask" })))) { enc.shiny = true; enc.maskKind = d.shinyKind || null; fx?.push(moveFx(m, o.id)); break; }
    const had = owned(state, o.id);
    fx?.push({ t: "caught", id: o.id, tier: o.rarity, isNew: !owned(state, o.id), shiny: enc.shiny, size: enc.size });
    if (enc.shiny) {
      addShards(W, state, 1, fx);
      if (!state.firstShiny) { state.firstShiny = true; state.items.gold += 1; fx?.push({ t: "gold_got", src: "shiny" }); }
    }
    obtain(W, state, o, "catch", ctx, rng, fx, n);
    letterCheck(W, state, o, enc.size, ctx, fx);
    if (mr) caughtMoves(W, state, o, had, ctx, mr, fx, n);
  } else if (enc.legend) {
    state.traces[o.id] = (state.traces[o.id] || 0) + 1 + (inParty(state, "trail") ? W.skillNum.trail : 0);
    fx?.push({ t: "trace", id: o.id, n: state.traces[o.id] });
  } else if (mr) {
    // 絕技 mark：逃走的（傳說除外）點一盞燭，下次遇到同一種第一拋用掉
    for (const { m } of movesOf(W, state, "mark")) if (hit(W, state, mr, m, (a) => fx?.push(moveFx(a, o.id, { as: "mark" })))) { (state.marks ||= {})[o.id] = { key: m.key, by: m.by }; fx?.push(moveFx(m, o.id)); break; }
  }
  afterEncounter(W, state, ctx, rng, fx, n);
  if (mr) giftMoves(W, state, o, ctx, mr, fx, n, !!caught);
}

/** 收到以後的絕技：evolveNow＝這一階的下一階還沒有，當場進化（不扣靈露）；pack＝同伴跟來、多收一隻同種（via "pack"；傳說不算）；
 *  dupeDrop＝收到重複的，那條線多 drops 滴靈露（滿了照常自動進化）。 */
function caughtMoves(W, state, o, had, ctx, mr, fx, n) {
  const sink = (as) => (a) => fx?.push(moveFx(a, o.id, { as }));
  const nextOf = (x) => (x && x.line ? W.lines[x.line].find((y) => y.stage === x.stage + 1) : null);
  for (const { m, d } of movesOf(W, state, "evolveNow")) {
    const nx = nextOf(o);
    if (!nx || owned(state, nx.id) || !hit(W, state, mr, m, sink("evolveNow"))) continue;
    fx?.push(moveFx(m, o.id, { to: nx.id }));
    fx?.push({ t: "evolve", from: o.id, to: nx.id });
    obtain(W, state, nx, "evolve", ctx, mr, fx, n);
    // 龍門鯉王（d.leap）：再擲一次，中了一口氣跳到再下一階
    const n2 = d.leap > 0 ? nextOf(nx) : null;
    if (n2 && !owned(state, n2.id) && mr.random() < d.leap) {
      fx?.push(moveFx(m, nx.id, { to: n2.id }));
      fx?.push({ t: "evolve", from: nx.id, to: n2.id });
      obtain(W, state, n2, "evolve", ctx, mr, fx, n);
    }
    break;
  }
  for (const { m, d } of movesOf(W, state, "pack")) {
    if (o.rarity === "legendary" || !hit(W, state, mr, m, sink("pack"))) continue; // 傳說不成群
    // 北風霜狼（d.kin）：跟來的是同一族還沒收過的（第一階或單獨一種；傳說、古生靈不算）；沒有就照舊同一種
    const kin = d.kin ? W.sp.filter((y) => y.family === o.family && y.rarity !== "legendary" && y.rarity !== "amber" && (!y.line || y.stage === 1) && !owned(state, y.id)) : [];
    const t = kin.length ? kin[mr.int(kin.length)] : o;
    fx?.push(moveFx(m, t.id));
    fx?.push({ t: "pack", id: t.id });
    obtain(W, state, t, "pack", ctx, mr, fx, n);
    break;
  }
  for (const { m, d } of movesOf(W, state, "dupeDrop")) {
    if (!had || !o.line || !(d.drops >= 1) || !hit(W, state, mr, m, sink("dupeDrop"))) continue;
    state.drops[o.line] = (state.drops[o.line] || 0) + Math.floor(d.drops);
    fx?.push(moveFx(m, o.id));
    if (W.autoEvolve) while (evolveReady(W, state, o.line)) evolve(W, state, o.line, ctx, mr, fx, n);
    break;
  }
  // 聖馬丁斗篷鵝（share）：收到重複的（傳說除外），隊上另外幾隻有進化線的，各自那條線多 d.drops 滴
  for (const { m, d } of movesOf(W, state, "share")) {
    if (!had || o.rarity === "legendary" || !(d.drops >= 1)) continue;
    const lines = [...new Set((state.moves || []).filter((x) => x.by !== m.by).map((x) => W.byId[x.by] && W.byId[x.by].line).filter(Boolean))];
    if (!lines.length || !hit(W, state, mr, m, sink("share"))) continue;
    fx?.push(moveFx(m, o.id));
    for (const ln of lines) {
      state.drops[ln] = (state.drops[ln] || 0) + Math.floor(d.drops);
      if (W.autoEvolve) while (evolveReady(W, state, ln)) evolve(W, state, ln, ctx, mr, fx, n);
    }
    break;
  }
}

/** 遭遇結束的絕技 gift（收到、逃走都算）：items＝{ nectar, shards, gold, silver, egg, amber } 各幾個。 */
function giftMoves(W, state, o, ctx, mr, fx, n, caught) {
  const sink = (a) => fx?.push(moveFx(a, o.id, { as: "gift" }));
  for (const { m, d } of movesOf(W, state, "gift")) {
    if (!moveWhen(W, d, m, { ctx, o, isNew: false, music: false }) || !hit(W, state, mr, m, sink)) continue;
    fx?.push(moveFx(m, o.id, { caught }));
    giveItems(W, state, d.items || {}, fx, n);
  }
  // 凱旋棕枝王（hatch）：苔巢裡有蛋，當場孵出最早那一顆；霧林神木王（amberNow）：等著復原的琥珀，最早那一塊當場醒來
  if (state.eggs.length) for (const { m } of movesOf(W, state, "hatch")) {
    if (!hit(W, state, mr, m, sink)) continue;
    state.eggs.shift();
    const h = pickW(mr, W.eggs, (x) => (owned(state, x.id) ? 1 : W.R.eggs.newWeight));
    fx?.push(moveFx(m, h.id));
    fx?.push({ t: "hatch", id: h.id });
    obtain(W, state, h, "hatch", ctx, mr, fx, n);
    break;
  }
  if (state.amber.length) for (const { m } of movesOf(W, state, "amberNow")) {
    if (!hit(W, state, mr, m, sink)) continue;
    state.amber.sort((a, b) => a - b);
    state.amber.shift();
    const a = pickAmber(W, state, mr);
    fx?.push(moveFx(m, a.id));
    obtain(W, state, a, "amber", ctx, mr, fx, n);
    break;
  }
}

/** 三博士星駝（dawnGift）：那一天第一次打開時擲（game.js look()，自己的種子），中了送 items，那一行記在 state.today.news，當天第一場遭遇寫出來。 */
export function dawnGift(W, state, rng, fx, n) {
  if (Number.isFinite(state.dawnN) && n <= state.dawnN) return; // 一個日序只擲一次（手機時間來回改也不再送）
  state.dawnN = n;
  const news = (a) => { if (state.today) (state.today.news ||= []).push({ by: a.by, key: a.key }); };
  for (const { m, d } of movesOf(W, state, "dawnGift")) {
    if (!hit(W, state, rng, m, news)) continue;
    giveItems(W, state, d.items || {}, fx, n);
    fx?.push(moveFx(m, null));
    news(m);
  }
}

/** 天鵝湖月鵝（encore）：生靈逃走了（拋滿或逃掉；傳說除外），擲中就整場重來（拋數歸零由 game.js 做；一處一次由呼叫的人管）。 */
export function encore(W, state, enc, mr, fx) {
  if (!mr || enc.legend) return false;
  for (const { m } of movesOf(W, state, "encore")) if (hit(W, state, mr, m, (a) => fx?.push(moveFx(a, enc.id, { as: "encore" })))) { fx?.push(moveFx(m, enc.id)); return true; }
  return false;
}

/** 每次遭遇（含傳說）之後：偶爾撿到琥珀；身上的蛋都多經歷一次，滿了孵化（沒收過的 ×newWeight）。 */
export function afterEncounter(W, state, ctx, rng, fx, n) {
  const R = W.R;
  if (rng.random() < R.amber.perEncounter) { state.amber.push(n + R.amber.reviveDays); fx?.push({ t: "amber_found", due: n + R.amber.reviveDays }); }
  if (state.eggs.length) {
    state.eggs = state.eggs.map((e) => e + 1);
    while (state.eggs.length && state.eggs[0] >= R.eggs.hatchAfterEncounters) {
      state.eggs.shift();
      const o = pickW(rng, W.eggs, (x) => (owned(state, x.id) ? 1 : R.eggs.newWeight));
      fx?.push({ t: "hatch", id: o.id });
      obtain(W, state, o, "hatch", ctx, rng, fx, n);
    }
  }
}

/** 碎片：湊滿 silverRing.shards 片換一個銀環。 */
export function addShards(W, state, k, fx) {
  state.items.shards += k;
  while (state.items.shards >= W.R.silverRing.shards) {
    state.items.shards -= W.R.silverRing.shards;
    state.items.silver += 1;
    fx?.push({ t: "silver_made" });
  }
}

/** 這一刻是哪個形態（species.forms 的 when：季節、天氣、時辰、月相；第一個對上的）。 */
export function formOf(W, o, ctx) {
  for (const [key, when] of o.forms) {
    if (when.season && !when.season.includes(ctx.season)) continue;
    if (when.weather && !wxOk(W, ctx.cat, when.weather)) continue;
    if (when.slot && !when.slot.includes(ctx.slot)) continue;
    if (when.moon && !A.moonIs(when.moon, ctx.moonAge, W.moon)) continue;
    return key;
  }
  return null;
}

/** 收到一隻（就地改 state）：新的進圖鑑；重複的變那條線的靈露（照牠第幾階幾滴），野外抓到的重複再有機率給碎片、花蜜；
 *  形態看此刻；有進化線、不是進化來的就試著進化（W.autoEvolve）。 */
export function obtain(W, state, o, via, ctx, rng, fx, n) {
  state.count[o.id] = (state.count[o.id] || 0) + 1;
  if (!owned(state, o.id)) {
    state.got[o.id] = { n, via };
    fx?.push({ t: "new", id: o.id, via, rarity: o.rarity, skill: o.skill });
  } else {
    if (o.line) state.drops[o.line] = (state.drops[o.line] || 0) + (W.dropsByStage ? W.dropsByStage[o.stage - 1] ?? 1 : 1); // 第一／二／三階給 1／2／3 滴（rules.evolve.dropsByStage）
    if (via === "catch") {
      if (rng.random() < W.dupe.shard) addShards(W, state, 1, fx);
      if (rng.random() < W.dupe.nectar) state.items.nectar += 1;
    }
  }
  if (o.forms.length) {
    const fk = formOf(W, o, ctx);
    const key = `${o.id}:${fk}`;
    if (fk && state.forms[key] === undefined) { state.forms[key] = n; fx?.push({ t: "form", id: o.id, key: fk }); }
  }
  if (o.line && via !== "evolve" && W.autoEvolve) {
    let ln;
    while ((ln = evolveReady(W, state, o.line))) evolve(W, state, o.line, ctx, rng, fx, n);
  }
}

/** 這條線現在能進化嗎：回要進化成的那一階 id，或 null。先補還沒有的第三階（已有第二階），再補第二階。 */
export function evolveReady(W, state, line) {
  const L = W.lines[line];
  if (!L || L.length < 2) return null;
  const [s1, s2, s3] = L;
  const dr = state.drops[line] || 0;
  if (s3 && owned(state, s2.id) && !owned(state, s3.id) && dr >= s2.evolve.drops) return s3.id;
  if (owned(state, s1.id) && !owned(state, s2.id) && dr >= s1.evolve.drops) return s2.id;
  return null;
}

/** 進化一次（就地改 state；app 長按時叫它）。回進化成的 id 或 null。 */
export function evolve(W, state, line, ctx, rng, fx, n) {
  const to = evolveReady(W, state, line);
  if (!to) return null;
  const L = W.lines[line];
  const from = L[L.findIndex((x) => x.id === to) - 1];
  state.drops[line] -= from.evolve.drops;
  fx?.push({ t: "evolve", from: from.id, to });
  obtain(W, state, W.byId[to], "evolve", ctx, rng, fx, n);
  return to;
}

/** 委託信（就地改 state）：只算抓到的；照週次的那一封的 goal（族、稀有度、天氣、時辰、大小、隻數）；完成給 rules.letters.reward。 */
export function letterCheck(W, state, o, size, ctx, fx) {
  const date = state.today ? state.today.date : null;
  if (!date) return;
  const wk = letterWeek(date);
  const key = `${date.slice(0, 4)}-${wk}`;
  const L = state.letter;
  if (L.key !== key) { L.key = key; L.prog = 0; L.done = false; }
  if (L.done) return;
  const letter = W.LETTERS[wk - 1];
  const g = letter.goal;
  if (g.family && o.family !== g.family) return;
  if (g.rarity && o.rarity !== g.rarity) return;
  if (g.weather && !wxOk(W, ctx.cat, g.weather)) return;
  if (g.slot && !g.slot.includes(ctx.slot)) return;
  if (g.size && size !== g.size) return;
  L.prog += 1;
  if (L.prog >= (g.count || 1)) {
    L.done = true;
    fx?.push({ t: "letter_done", id: letter.id });
    const rw = W.R.letters.reward;
    if (rw === "gold" || rw === "silver") { state.items[rw] += 1; fx?.push({ t: rw + "_got", src: "letter" }); }
  }
}

/** 這一週的委託信（照日期）。 */
export function letterOfDate(W, dateStr) {
  return W.LETTERS[letterWeek(dateStr) - 1];
}

// ───────────── 圖鑑的查詢 ─────────────
/** 研究滿的種類 id（2026-12-15 深夜放寬，rules.research.count；引擎規格_研究滿.md）：
 *  傳說收到 count.legendary 次就滿，不看天氣、蹤跡、形態；古生靈（amber）不看天氣（野外遇不到）；
 *  其餘收到 ≥ count[稀有度]、在兩種天氣類別遇過；有形態的（傳說除外）收齊形態。 */
export function researchFull(W, state) {
  const C = W.researchCount;
  const out = [];
  for (const o of W.sp) {
    if ((state.count[o.id] || 0) < C[o.rarity]) continue;
    if (o.rarity === "legendary") { out.push(o.id); continue; }
    if (o.rarity !== "amber" && (state.seen[o.id] || []).length < 2) continue;
    if (o.forms.some(([key]) => state.forms[`${o.id}:${key}`] === undefined)) continue;
    out.push(o.id);
  }
  return out;
}

/** 族印：每一族（不含傳說）收齊了沒。回 { family: { have, total, done } }。 */
export function sealProgress(W, state) {
  const out = {};
  for (const f of W.FAMILIES) {
    const mem = W.sp.filter((o) => o.family === f && o.rarity !== "legendary");
    const have = mem.filter((o) => owned(state, o.id)).length;
    out[f] = { have, total: mem.length, done: have === mem.length };
  }
  return out;
}

/** 套組：每一組收齊了沒。回 { setId: { have, total, done } }。 */
export function setProgress(W, state) {
  const out = {};
  for (const s of W.SETS) {
    const have = s.members.filter((id) => owned(state, id)).length;
    out[s.id] = { have, total: s.members.length, done: have === s.members.length };
  }
  return out;
}
