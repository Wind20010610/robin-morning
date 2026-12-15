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
//   beginDay(W, state, day, ctx0, rng, fx);          // 那一天第一次打開
//   const o = openAt(W, state, day, ctx, deviceId);  // 每次打開：這次多出幾處動靜、哪隻傳說現身
//   for (const s of o.stirs) { const st = drawStir(W, state, ctx, makeRng(slotSeed(deviceId, day.date, s.key)), s); ... }
//   const enc = startEncounter(W, state, st, {nectar}, fx);
//   while (...) { const item = pickItem(W, state, enc); const r = throwOnce(W, state, enc, {item, timing}, rng, fx); ... }
//   finishEncounter(W, state, enc, caught, ctx, rng, fx);
//   ※ 「重開同一個時辰看到同一個」（v0 第 3 節）：drawStir 用此刻的 ctx（天氣、氣溫、月相…）抽，seed 只固定隨機數、不固定 ctx；
//     同一個時辰晴→雨再抽一次，同一處動靜多半會換成另一隻（world.test.mjs 1b：28 天裡 25 天不同）。
//     所以三、10 的畫面要在**第一次打開**那一刻就把每一處動靜 drawStir 的結果（種、大小、異色…）存進存檔，之後只讀存檔、不重抽。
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

export const ENGINE = "world.js 2026-12-08 v1";
export const SLOTS = ["dawn", "day", "dusk", "night"];
const CATS = ["clear", "cloudy", "fog", "rain", "storm"];
const TIERS = ["common", "uncommon", "rare"];

// 資料裡沒有數字、sim.py 用假設值的（三、5 回報列為資料缺口；之後寫進 species.json 就自動改讀資料）。
export const DEFAULTS = {
  dupe: { shard: 0.10, nectar: 0.20 },             // 重複抓到給碎片／花蜜的機率（sim.py P.dupe_shard／dupe_nectar，假設）
  skills: { sense: 1.5, linger: 0.8, trail: 1, nectar: 1, soothe: 1.2, shardDays: 3, reveal: 1.5 }, // rules.skills 只有說明文字：沒收過 ×1.5、逃走 ×0.8、多記 1 次蹤跡、每天 1 滴、
  //   同族收服 ×1.2（三、12）、每 3 天 1 片碎片（三、12）、雨夜抽級少見與稀有 ×1.5（三、12）
  dayStartMin: 600,                                 // 晝的起點 10:00（rules.slots.dawnUntil 是字串，下面會讀它）
  offSlotWeight: 0.15,                              // 不在牠 where.slot 的時辰也抽得到，權重乘這個數（2026-12-15 起時辰不再擋出沒；
  //   數字寫在 rules.slots.offSlotWeight，這裡只給讀不到時用：手機快取的舊 species.json 配新 world.js 也不會 NaN）
  push: { from: 420, to: 1410, step: 30 },          // 稀有現身推播（三、13，編輯部自訂）：只在 07:00–23:30 的整點與半點（半小時接力的格），
  //   一個時辰最多一則；照三、5 驗過的模型（sim_player.mjs 檔頭 --push），所以這三個數字跟模擬共用 pushTick
  arrive: { until: 1410, skew: 1 },                // 動靜陸續來（2026-12-15）：數字寫在 rules.stirs.arrive，這裡只給讀不到時用（手機快取的舊 species.json 配新 world.js）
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
  const ow = Number(R.slots.offSlotWeight);
  W.offSlot = Number.isFinite(ow) && ow > 0 ? ow : DEFAULTS.offSlotWeight; // 時辰只決定常不常見，不決定出不出得來（2026-12-15）
  // 動靜
  W.stirs = Object.entries(R.stirs.perSlot).map(([k, v]) => [+k, v]).sort((a, b) => a[0] - b[0]);
  W.migStirs = Object.entries(R.migration.perSlot).map(([k, v]) => [+k, v]).sort((a, b) => a[0] - b[0]);
  W.migDays = new Set(R.migration.days);
  W.migW = R.migration.migrantWeight;
  W.wcHold = R.stirs.weatherChangeHoldHours ?? 1;
  W.wcMax = R.stirs.weatherChangeMaxPerSlot ?? null;
  W.wcAdd = R.stirs.weatherChange ?? 1;
  W.wcP = R.stirs.weatherChangeChance ?? 1; // 天氣一變多一處是抽的（2026-12-11 起，不再一定多）
  const AR = R.stirs.arrive || {}; // 動靜陸續來（2026-12-15）：來的時刻＝時辰起點＋(終點−起點)×亂數^skew，終點＝時辰終點與 until 較早的那個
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
    };
  });
  W.byId = Object.fromEntries(W.sp.map((o) => [o.id, o]));
  W.lines = {};
  for (const o of W.sp) if (o.line) (W.lines[o.line] ||= []).push(o);
  for (const ln in W.lines) W.lines[ln].sort((a, b) => a.stage - b.stage);
  W.legends = W.sp.filter((o) => o.rarity === "legendary");
  W.ambers = W.sp.filter((o) => o.rarity === "amber");
  W.eggs = W.sp.filter((o) => o.egg && o.stage === 1);
  W.allForms = [];
  for (const o of W.sp) for (const [key] of o.forms) W.allForms.push([o.id, key]);
  // 先抽級再抽種：每個（級、時辰、季節、天氣類別）能出的種類（不含要看此刻才知道的條件）。
  //   時辰不篩（2026-12-15 起）：四個時辰同一份名單，不在牠 where.slot 的時辰由 weightOf 乘 W.offSlot；鍵照舊帶時辰，別處照用。
  W.static = {};
  for (const t of TIERS) for (const se of Object.keys(R.seasons)) for (const c of CATS) {
    const list = W.sp.filter((o) => o.rarity === t && o.season.has(se) && wxOk(W, c, o.weather));
    for (const sl of SLOTS) W.static[`${t}|${sl}|${se}|${c}`] = list;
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
  const vm = extra.viennaMinute ?? (((Math.floor(t) % 60) + 60) % 60); // t 可以是負的（昨天留下來的那一處，openAt）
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
    eggs: [],       // 每顆蛋經歷了幾次遭遇
    amber: [],      // 琥珀復原的日序
    letter: { key: null, prog: 0, done: false },
    legend: { hit: {}, lastQ: {} }, // 這一片中過沒（oncePerRun）、最後一天符合的日序
    today: null,    // 今天的進度：{ n, date, done: {時辰: 打開過}, given: {時辰: 陸續來的給到第幾處}, widx: {時辰: 天氣一變的下一個編號}, evDone: [分鐘], music: bool, rolled: {"id|時辰": true},
                    //   n0: {時辰: 這個時辰抽到幾處（第一次打開記下，之後不重抽）}, prev: 昨天還沒給完的（{ date, done, given, n }，今天第一次打開給完就變 null） }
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
  if (!o || !o.skill) return null;
  return o.skill === "soothe" ? `soothe:${o.family}` : o.skill;
}
/** 這一種現身時，隨行裡有沒有同族的安撫（meet.js 拿來讓緊張少一級）。 */
export function soothed(W, state, id) {
  const o = W.byId[id];
  return !!o && inParty(state, `soothe:${o.family}`);
}

// ───────────── 一天開始 ─────────────
/** 那一天第一次打開（就地改 state）：夥伴的花蜜、蛋送來、琥珀復原、傳說「一片」的界線、今天的進度歸零。
 *  ctx＝第一次打開的此刻（琥珀復原出的形態看它）。 */
export function beginDay(W, state, d, ctx, rng, fx) {
  const prevN = state.today ? state.today.n : null;
  // 昨天開過的時辰、最後一次開之後才來的（動靜陸續來，2026-12-15）：留到今天第一次打開一併給（openAt）；隔了一天以上就不等了。
  //   舊版的昨天（沒有 given）是一次給齊的，沒有要留的
  const y = state.today;
  const prev = y && y.n === d.n - 1 && y.given ? { date: y.date, done: { ...y.done }, given: { ...y.given }, n: { ...(y.n0 || {}) } } : null;
  state.today = { n: d.n, date: d.date, done: {}, n0: {}, given: {}, widx: {}, evDone: [], music: false, rolled: {}, prev };
  if (inParty(state, "nectar")) state.items.nectar += W.skillNum.nectar;
  // 找碎片（三、12）：從 startN 起每 shardDays 天一片（跳過沒開的日子也補上，跟蛋同一種算法）
  if (inParty(state, "shard")) {
    const sd = W.skillNum.shardDays, f0 = prevN == null ? d.n : prevN + 1;
    let k = 0;
    for (let n = Math.max(f0, state.startN + 1); n <= d.n; n++) if ((n - state.startN) % sd === 0) k++;
    if (k) addShards(W, state, k, fx);
  }
  // 蛋：從 startN 起每 everyDays 天一顆（跳過沒開的日子也補上）
  const every = W.R.eggs.everyDays;
  const from = prevN == null ? d.n : prevN + 1;
  for (let n = Math.max(from, state.startN + 1); n <= d.n; n++) if ((n - state.startN) % every === 0) { state.eggs.push(0); fx?.push({ t: "egg" }); }
  // 琥珀
  state.amber.sort((a, b) => a - b);
  while (state.amber.length && state.amber[0] <= d.n) {
    state.amber.shift();
    const left = W.ambers.filter((o) => !owned(state, o.id));
    const o = rng.choice(left.length ? left : W.ambers);
    obtain(W, state, o, "amber", ctx, rng, fx, d.n);
  }
  // 傳說：連成一片的窗口中過一次就不再抽；隔了 runBreakDays 整天沒有符合的才算下一片
  for (const o of W.legends) {
    if (d.legendSlots[o.id].length) {
      const lq = state.legend.lastQ[o.id];
      if (lq == null || d.n - lq >= 1 + W.runBreak) state.legend.hit[o.id] = false;
      state.legend.lastQ[o.id] = d.n;
    }
  }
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

/** 一個時辰窗外有幾處動靜（遷徙日用 migration.perSlot）。rng 用 makeRng(slotSeed(device, date, slot))。 */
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

/** 這個時辰的 n 處各在哪一刻來（2026-12-15 起陸續來；rules.stirs.arrive）：時辰起點到 min(時辰終點, until) 之間，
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

/** 打開的這一刻（就地改 state.today）：這個時辰抽到的幾處（stirCount）是陸續來的（arrivals），已經來了、還沒給過的這次給
 *  （2026-12-15 起；之前是第一次打開一次給齊）；來了就等到時辰結束。今天開過的較早時辰、最後一次開之後才來的，也這次一併給
 *  （key 照原時辰，`${原時辰}:${i}`；沒開過的時辰照舊過了就走）；昨天的也是（今天第一次打開，見 beginDay 的 prev）。之前天氣一變、在這個時辰裡的，各抽一次
 *  （rules.stirs.weatherChangeChance，種子 `${時辰}:wc:${分鐘}`），中了多一處（不在這個時辰的就過了；抽過就記進 evDone、重開不重抽）；
 *  再看哪隻傳說這一段抽中現身（不占原本的動靜；照舊是這個時辰第一次在窗口裡打開時抽一次）。
 *  回 { slot, stirs: [{ slot, kind: "base"（陸續來的）|"weather"（天氣一變多的）, i, key, music, from: 牠是哪個時辰來的,
 *    ctx?: 留下來的那一處來的那一刻的 ctx（drawStir 照它抽：時辰、天氣、星空都照牠來的時候） }], weather: 天氣一變多的處數, base: 這次給的陸續那幾處的處數（含較早時辰留下來的）,
 *  next: 這個時辰下一處可能來的時刻（陸續來的下一處或下一次天氣一變；沒有＝null）, legends: [id] }。
 *  陸續來的第 i 處 key＝`${時辰}:${i}`、天氣一變的第 j 處 key＝`${時辰}:w${j}`；每一處用 makeRng(slotSeed(deviceId, date, key)) 交給 drawStir。 */
export function openAt(W, state, d, ctx, deviceId) {
  const td = state.today;
  const sl = ctx.slot;
  const given = (td.given ||= {}), widx = (td.widx ||= {}), n0 = (td.n0 ||= {});
  const first = !td.done[sl];
  td.done[sl] = true;
  // 這個時辰抽到幾處：第一次打開記下，之後照記的（驗收台途中改遷徙日也不會多給）；舊存檔沒記的照算
  const nOf = (a) => n0[a] ?? (n0[a] = stirCount(W, makeRng(slotSeed(deviceId, d.date, a)), d.mig));
  const n = nOf(sl);
  const at = arrivals(W, d, deviceId, sl, n);
  const g0 = given[sl] ?? (first ? 0 : n); // 舊存檔：打開過、沒有 given 的時辰是一次給齊的
  let g = g0;
  while (g < n && at[g] <= ctx.t) g++;
  given[sl] = g;
  const got = []; // [kind, i, key, 哪個時辰的, 留下來的那一處來的時刻（相對今天 00:00）或 null]
  // 昨天開過的時辰、最後一次開之後才來的（beginDay 記的 prev）：今天第一次打開一併給，key＝`${昨天日期}:${時辰}:${i}`
  if (td.prev) {
    const pv = td.prev;
    td.prev = null;
    for (const a of SLOTS) {
      if (!pv.done[a]) continue;
      const na = pv.n?.[a] ?? stirCount(W, makeRng(slotSeed(deviceId, pv.date, a)), isMigrationDay(W, pv.date));
      const ata = arrivals(W, d, deviceId, a, na, pv.date);
      for (let i = pv.given[a] ?? na; i < na; i++) got.push(["base", i, `${pv.date}:${a}:${i}`, a, ata[i] - 1440, pv.date]);
    }
  }
  // 今天開過的較早時辰，最後一次開之後才來的：不走，這次一併給（2026-12-15；沒開過的時辰照舊過了就走）
  for (const a of SLOTS) {
    if (a === sl) break;
    if (!td.done[a]) continue;
    const na = nOf(a);
    const ga = given[a] ?? na, ata = arrivals(W, d, deviceId, a, na);
    let k = ga;
    while (k < na && ata[k] <= ctx.t) { got.push(["base", k, `${a}:${k}`, a, ata[k]]); k++; }
    given[a] = k;
  }
  for (let i = g0; i < g; i++) got.push(["base", i, `${sl}:${i}`, sl, null]);
  const base = got.length;
  let wcn = 0;
  for (const te of d.events) {
    if (te <= ctx.t && !td.evDone.includes(te)) {
      td.evDone.push(te);
      if (slotOf(d.b, te) === sl && makeRng(slotSeed(deviceId, d.date, `${sl}:wc:${te}`)).random() < W.wcP) {
        for (let k = 0; k < W.wcAdd; k++) { const j = widx[sl] || 0; widx[sl] = j + 1; got.push(["weather", j, `${sl}:w${j}`, sl, null]); }
        wcn += W.wcAdd;
      }
    }
  }
  const stirs = got.map(([kind, i, key, from, at0, pvDate]) => {
    const music = sl === "night" && at0 == null && !td.music; // 曲子那一處只給今晚自己的（較早時辰、昨天留下來的不算）
    if (music) td.music = true;
    const o = { slot: sl, kind, i, key, music, from };
    if (at0 != null) { // 留下來的：照牠來的那一刻抽（天氣、星空、時辰）；昨天的，季節、月份、遷徙日照昨天
      const c = (o.ctx = makeCtx(W, d, at0, { musicKey: ctx.musicKey }));
      c.slot = from;
      if (pvDate) { c.month = +pvDate.slice(5, 7); c.season = W.seasonOf[c.month]; c.mig = isMigrationDay(W, pvDate); }
    }
    return o;
  });
  let next = g < n ? at[g] : null;
  for (const te of d.events) if (te > ctx.t && slotOf(d.b, te) === sl && (next == null || te < next)) next = te;
  const legends = [];
  for (const o of W.legends) {
    const rk = `${o.id}|${sl}`;
    if (d.legendSlots[o.id].includes(sl) && !td.rolled[rk] && !(W.oncePerRun && state.legend.hit[o.id]) && legendMomentOk(W, o, ctx)) {
      td.rolled[rk] = true;
      if (makeRng(slotSeed(deviceId, d.date, `${sl}:legend:${o.id}`)).random() < o.chance) {
        state.legend.hit[o.id] = true;
        legends.push(o.id);
      }
    }
  }
  return { slot: sl, stirs, weather: wcn, base, next, legends };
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

function weightOf(W, state, ctx, o) {
  let w = o.slot.has(ctx.slot) ? 1 : W.offSlot; // 牠常出來的時辰 ×1，其他時辰也抽得到、只是少（2026-12-15）
  if (o.stage === 3) w *= W.R.pick.stage3Appear;
  if (ctx.mig && o.migrant) w *= W.migW;
  if (inParty(state, "sense") && !owned(state, o.id)) w *= W.skillNum.sense;
  return w;
}

function pickW(rng, cands, wf) {
  const ws = cands.map(wf);
  const tot = ws.reduce((a, b) => a + b, 0);
  if (tot <= 0) return null;
  let r = rng.random() * tot;
  for (let i = 0; i < cands.length; i++) { r -= ws[i]; if (r < 0) return cands[i]; }
  return cands[cands.length - 1];
}

/** 這一刻出得來嗎（生態鏈、星座高度、月相、雨後、維也納鐘點）。 */
export function dynOk(W, state, o, ctx) {
  if (o.drawnBy.length && !o.drawnBy.some((x) => owned(state, x))) return false;
  if (o.star && altOf(W, ctx, o.star) < W.R.star.altitude) return false;
  if (o.moon && !A.moonIs(o.moon, ctx.moonAge, W.moon)) return false;
  if (o.after && !ctx.after) return false;
  if (o.vienna && !ctx.vienna) return false;
  return true;
}

/** 抽級（rules.tiers）。隨行有雨夜現形、此刻是夜裡又下雨（雨、雷雨）：少見與稀有各 ×reveal（三、12）。 */
export function drawTier(W, rng, state = null, ctx = null) {
  const r = rng.random(), t = W.R.tiers;
  const k = state && ctx && ctx.slot === "night" && (ctx.cat === "rain" || ctx.cat === "storm") && inParty(state, "reveal") ? W.skillNum.reveal : 1;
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

/** 抽一處動靜是哪一種：先抽級；夜裡第一處（music）先看今日曲目；再從這一刻出得來的那一級照權重抽，沒有就往下一級。
 *  回 { id, tier, music: 曲子招來的 bool, fork: 音叉一線 bool, shiny, size: giant|palm|null, habitat } 或 null（這一刻什麼都出不來）。
 *  不改 state。 */
export function drawStir(W, state, ctx, rng, stir = {}) {
  if (stir.ctx) ctx = stir.ctx; // 較早時辰、昨天留下來的那一處：照牠來的那一刻抽（openAt 給的）
  const tier = drawTier(W, rng, state, ctx);
  let o = null, viaMusic = false;
  if (stir.music) {
    const mc = musicCands(W, ctx.musicKey, tier).filter((x) => !x.drawnBy.length || x.drawnBy.some((y) => owned(state, y)));
    if (mc.length) {
      o = pickW(rng, mc, (x) => (inParty(state, "sense") && !owned(state, x.id) ? W.skillNum.sense : 1));
      viaMusic = true;
    }
  }
  if (!o) {
    const down = tier === "rare" ? ["rare", "uncommon", "common"] : tier === "uncommon" ? ["uncommon", "common"] : ["common"];
    for (const t of down) {
      const cands = W.static[`${t}|${ctx.slot}|${ctx.season}|${ctx.cat}`].filter((x) => dynOk(W, state, x, ctx));
      if (cands.length) { o = pickW(rng, cands, (x) => weightOf(W, state, ctx, x)); if (o) break; }
    }
  }
  if (!o) return null;
  const shiny = rng.random() < W.R.shiny.rate;
  const r = rng.random(), I = W.R.individual;
  const size = r < I.giant ? "giant" : r < I.giant + I.palm ? "palm" : null;
  const habitat = o.habitat.length ? o.habitat[Math.floor(rng.random() * o.habitat.length)] : null;
  return { id: o.id, tier: o.rarity, music: viaMusic, fork: viaMusic && ctx.musicKey == null, shiny, size, habitat };
}

/** 傳說現身的那一處（不閃、大小照抽）。 */
export function legendStir(W, id, rng) {
  const r = rng.random(), I = W.R.individual;
  return { id, tier: "legendary", legend: true, shiny: false, size: r < I.giant ? "giant" : r < I.giant + I.palm ? "palm" : null, habitat: null };
}

// ───────────── 收服 ─────────────
/** 一次拋出的收服機率。tier 是稀有度；item：bronze／silver／gold；nectar：撒了幾口（≤ nectarMax）；timing：抓準時機；
 *  meetIdx：傳說第幾次見面（0 起算＝已留的蹤跡數，封頂在 meetingCatch 最後一格）。沒有必中：什麼情形都照乘法算、封頂 catch.cap（2026-12-11）。 */
export function catchProbability(W, { tier, item = "bronze", nectar = 0, timing = false, meetIdx = null, soothe = false }) {
  const C = W.catch;
  let base;
  if (tier === "legendary") {
    base = W.meet[Math.min(meetIdx ?? 0, W.meet.length - 1)];
  } else base = C.base[tier];
  const nn = Math.min(C.nectarMax, nectar);
  const p = base * C.item[item] * C.nectar ** nn * (timing ? C.timing : 1) * (soothe ? W.skillNum.soothe : 1); // soothe：隨行有同族的安撫（三、12）
  return Math.min(C.cap, p);
}

/** 逃走機率（隨行有 linger 就 ×0.8）。 */
export function fleeProbability(W, state, tier) {
  return W.flee[tier] * (inParty(state, "linger") ? W.skillNum.linger : 1);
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
  const enc = { id: o.id, tier: o.rarity, legend, isNew, shiny: !!stir.shiny, size: stir.size || null, nectar: nn, meetIdx: null, last: false };
  if (legend) {
    const idx = Math.min(state.traces[o.id] || 0, W.meet.length - 1);
    enc.meetIdx = idx;
    enc.last = idx >= W.meet.length - 1;
    fx?.push({ t: "legend_meet", id: o.id, idx, last: enc.last, isNew, gold: state.items.gold > 0 });
  }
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
export function throwOnce(W, state, enc, { item = "bronze", timing = false }, rng, fx) {
  if (item !== "bronze" && !(state.items[item] > 0)) item = "bronze";
  if (item !== "bronze") {
    state.items[item] -= 1;
    fx?.push({ t: item + "_used", id: enc.id, tier: enc.tier, legend: enc.legend, isNew: enc.isNew });
  }
  const p = catchProbability(W, { tier: enc.tier, item, nectar: enc.nectar, timing, meetIdx: enc.meetIdx, soothe: soothed(W, state, enc.id) });
  if (rng.random() < p) return "caught";
  if (rng.random() < fleeProbability(W, state, enc.tier)) return "fled";
  return "stay";
}

/** 遭遇結束（就地改 state）：抓到＝異色碎片／第一次異色給金笛、收進圖鑑（重複變靈露與碎片／花蜜、進化、形態）、委託信進度；
 *  傳說逃走＝留一次蹤跡（隨行有 trail 多一次）。之後一律：琥珀、蛋的遭遇數與孵化。n＝今天的日序。 */
export function finishEncounter(W, state, enc, caught, ctx, rng, fx, n) {
  const o = W.byId[enc.id];
  if (caught) {
    fx?.push({ t: "caught", id: o.id, tier: o.rarity, isNew: !owned(state, o.id), shiny: enc.shiny, size: enc.size });
    if (enc.shiny) {
      addShards(W, state, 1, fx);
      if (!state.firstShiny) { state.firstShiny = true; state.items.gold += 1; fx?.push({ t: "gold_got", src: "shiny" }); }
    }
    obtain(W, state, o, "catch", ctx, rng, fx, n);
    letterCheck(W, state, o, enc.size, ctx, fx);
  } else if (enc.legend) {
    state.traces[o.id] = (state.traces[o.id] || 0) + 1 + (inParty(state, "trail") ? W.skillNum.trail : 0);
    fx?.push({ t: "trace", id: o.id, n: state.traces[o.id] });
  }
  afterEncounter(W, state, ctx, rng, fx, n);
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

/** 收到一隻（就地改 state）：新的進圖鑑；重複的變那條線一滴靈露，野外抓到的重複再有機率給碎片、花蜜；
 *  形態看此刻；有進化線、不是進化來的就試著進化（W.autoEvolve）。 */
export function obtain(W, state, o, via, ctx, rng, fx, n) {
  state.count[o.id] = (state.count[o.id] || 0) + 1;
  if (!owned(state, o.id)) {
    state.got[o.id] = { n, via };
    fx?.push({ t: "new", id: o.id, via, rarity: o.rarity, skill: o.skill });
  } else {
    if (o.line) state.drops[o.line] = (state.drops[o.line] || 0) + 1;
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
/** 研究滿的種類 id：收到 ≥3、在兩種天氣類別遇過、遇過（傳說要留過蹤跡）、有形態的收齊形態。 */
export function researchFull(W, state) {
  const out = [];
  for (const o of W.sp) {
    if ((state.count[o.id] || 0) < 3 || (state.seen[o.id] || []).length < 2) continue;
    if (o.rarity === "legendary" && !(state.traces[o.id] > 0)) continue;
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
