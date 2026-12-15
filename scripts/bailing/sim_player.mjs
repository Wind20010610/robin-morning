#!/usr/bin/env bun
// 百靈誌「模擬玩家」（三、5，2026-12-08，編輯部自訂）：用 app 自己的抽籤程式 assets/bailing/world.js 無頭跑三年 × N 輪，
// 印一個 JSON（鍵名照 評估_1207/sim.py targets() 的 T；不判達標，判達標是 verify_bailing.py 的事；sim.py 的 10**9 這裡是 null）。
//
// bun scripts/bailing/sim_player.mjs --species <species.json> --weather <taichung_hf_v2_2023_2025.json> \
//    [--runs 200] [--seed 1207] [--scheme A|B] [--override 覆寫.json] [--music-canon <music-canon.md>] [--push <0..1>] [--json-only]
//
// 這裡只放「玩家的習慣」（不屬於規則）：每天 07:30 一定開，另外 3–5 次在 07:00–23:30 均勻亂數；每一拋抓準時機 50%；
// 花蜜有就撒兩口；B 方案的隨行夥伴怎麼挑（sense／linger 收到就帶；nectar 收到就帶，收到稀有的 trail 換掉 nectar）。
// 第 r 輪從 2023+(r mod 3) 年 1 月 1 日起，三年天氣輪著用（跟 sim.py 一樣；最後一天接回第一天）。
// --push p：稀有／傳說現身推播「看到就來開」的機率（預設 0；模型是編輯部自訂，v0「稀有與傳說現身那則推播」，怎麼推是三、13 的事）：
//   每一天，玩家自己會開的那幾次以外，沒有自己會開的時辰在「時辰 ∩ 07:00–23:30」的整點半點裡挑一格（world.js pushTick，三、13 起），在存檔副本上偷看那一刻打開會遇到什麼；
//   有稀有或傳說就算發了一則推播，玩家以機率 p 在那一刻真的打開（跟其他開法一樣處理）。自己會開的時辰不推。
//   推播的亂數另一條，p＝0 時結果跟沒有 --push 逐位相同。

import { readFileSync } from "node:fs";
import * as A from "../../assets/bailing/astro.js";
import * as E from "../../assets/bailing/world.js";

const t0 = performance.now();
const args = { runs: 200, seed: 1207, scheme: "A", push: 0, jsonOnly: false,
  musicCanon: "/Users/wind0610/Desktop/知更鳥/robin-morning/editorial/music-canon.md" };
const av = process.argv.slice(2);
for (let i = 0; i < av.length; i++) {
  const a = av[i], v = av[i + 1];
  if (a === "--species") { args.species = v; i++; }
  else if (a === "--weather") { args.weather = v; i++; }
  else if (a === "--runs") { args.runs = +v; i++; }
  else if (a === "--seed") { args.seed = +v; i++; }
  else if (a === "--scheme") { args.scheme = v; i++; }
  else if (a === "--override") { args.override = v; i++; }
  else if (a === "--music-canon") { args.musicCanon = v; i++; }
  else if (a === "--push") { args.push = +v; i++; }
  else if (a === "--json-only") args.jsonOnly = true;
  else { console.error("不認得的參數 " + a); process.exit(2); }
}
if (!args.species || !args.weather) { console.error("要給 --species 與 --weather"); process.exit(2); }

// ───── 種類表＋覆寫（跟 sim.py 同格式：逐層合併，值 null 刪鍵，鍵前加 = 整個換掉） ─────
const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
function deepMerge(a, b) {
  for (const [k, v] of Object.entries(b)) {
    if (v === null) delete a[k];
    else if (isObj(v) && isObj(a[k]) && !k.startsWith("=")) deepMerge(a[k], v);
    else a[k.replace(/^=/, "")] = v;
  }
  return a;
}
const D = JSON.parse(readFileSync(args.species, "utf8"));
if (args.override) {
  const O = JSON.parse(readFileSync(args.override, "utf8"));
  deepMerge(D.rules, O.rules || {});
  deepMerge(D.windows, O.windows || {});
  const byId = Object.fromEntries(D.species.map((s) => [s.id, s]));
  for (const [i, p] of Object.entries(O.species || {})) deepMerge(byId[i], p);
  const byL = Object.fromEntries(D.letters.map((l) => [l.id, l]));
  for (const [i, p] of Object.entries(O.letters || {})) deepMerge(byL[i], p);
}
const W = E.prepare(D, { autoEvolve: true });
const SP = W.sp;

// ───── 天氣 → 每天的世界（跟玩家無關，先算好） ─────
const H = JSON.parse(readFileSync(args.weather, "utf8")).hourly;
const NH = H.time.length;
if (NH % 24 || !H.time[0].endsWith("T00:00")) throw new Error("天氣檔要從 00:00 起、整天");
const ND = NH / 24;
// 不給 precipProb：downpour 用「每小時都有降雨量」代替（跟 sim.py 一樣）；app 實際用預報的降雨機率
const REC = H.time.map((_, g) => ({ code: H.weather_code[g], temp: H.temperature_2m[g], precip: H.precipitation[g], visibility: H.visibility?.[g], cape: H.cape?.[g] }));
const RAINH = REC.map((h) => { const c = E.classifyHour(W, h); return c === "rain" || c === "storm"; });
const DATES = [], RISE = [], SET = [], RAINDAY = [];
for (let i = 0; i < ND; i++) {
  const date = H.time[i * 24].slice(0, 10);
  DATES.push(date);
  const [r, s] = A.sunRiseSet(date, W.lat, W.lon);
  RISE.push(r); SET.push(s);
  RAINDAY.push(RAINH.slice(i * 24, (i + 1) * 24).some(Boolean));
}
const DAYS = [];
for (let i = 0; i < ND; i++) {
  const hours = [];
  for (let g = (i - 1) * 24; g < (i + 2) * 24; g++) hours.push(REC[((g % NH) + NH) % NH]);
  DAYS.push(E.dayWorld(W, { date: DATES[i], n: 0, rise: RISE[i], set: SET[i], nextRise: RISE[(i + 1) % ND], hours,
    rainDays3: [RAINDAY[i], RAINDAY[(i + 1) % ND], RAINDAY[(i + 2) % ND]] }));
}

// ───── 今日曲目：music-canon.md 的 100 首每首同權重（作曲家鍵，對不上＝null） ─────
const canon = readFileSync(args.musicCanon, "utf8");
const CANON = [...canon.matchAll(/^\|\s*(\d+)\s*\|[^|]*\|\s*(music:[a-z0-9\-]+)\s*\|/gm)].map((m) => E.musicKeyOf(W, m[2]));
if (CANON.length !== 100) throw new Error("music-canon 應有 100 首，讀到 " + CANON.length);

// ───── 一輪 ─────
const B = args.scheme === "B";
const NDAY = 1095;

function oneRun(r) {
  const y0 = +DATES[0].slice(0, 4) + (r % 3);
  const st = DATES.indexOf(`${y0}-01-01`);
  const dev = `sim-${args.seed}-${r}`;
  // G＝這一輪玩家的全部（存檔、玩家亂數、統計、夥伴習慣）；推播「偷看」時整份複製一份去跑，跑完丟掉
  const mkRec = () => ({
    enc_day: new Int32Array(NDAY), catch_day: new Int32Array(NDAY), new_day: new Int32Array(NDAY),
    rare_enc_m: new Int32Array(36), rare_catch_m: new Int32Array(36), enc_tier: { common: 0, uncommon: 0, rare: 0 },
    slot_n: [0, 0, 0, 0, 0, 0, 0, 0], ev_seen: 0, leg_app: {}, leg_meet: {}, letter_offer: {}, letter_ok: {},
    yr: [0, 1, 2].map(() => ({ gold_used: 0, gold_letter: 0, gold_shiny: 0 })), first_third: new Set(),
    push_m: new Int32Array(36), push_open_m: new Int32Array(36),
  });
  let G = { S: E.newState(0), rng: E.makeRng(E.xmur3(`player|${args.seed}|${r}`)()), R: mkRec(), trailTaken: false };
  const REAL = G;
  // 推播的決定（玩家看到推播開不開、挑哪一刻）用另一條亂數：p＝0 時玩家亂數一個都沒多用，結果跟沒有 --push 逐位相同
  const prng = E.makeRng(E.xmur3(`push|${args.seed}|${r}`)());
  let d = 0, y = 0, m = 0, offerWeek = null;
  const inc = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };

  function eat(fx) {
    const { S, R } = G;
    for (const e of fx) {
      if (e.t === "new") {
        R.new_day[d]++;
        if (B) { // 玩家的習慣：帶哪幾隻夥伴
          const sk = e.skill, p = S.party, add = (x) => { if (!p.includes(x)) p.push(x); };
          if (sk === "trail" && e.rarity === "rare" && !G.trailTaken) { const i = p.indexOf("nectar"); if (i >= 0) p.splice(i, 1); add("trail"); G.trailTaken = true; }
          else if (sk === "sense" || sk === "linger") add(sk);
          else if (sk === "nectar" && !G.trailTaken) add("nectar");
        }
      } else if (e.t === "form") R.new_day[d]++;
      else if (e.t === "caught") { R.catch_day[d]++; if (e.tier === "rare") R.rare_catch_m[m]++; }
      else if (e.t === "gold_used") R.yr[y].gold_used++;
      else if (e.t === "gold_got") R.yr[y][e.src === "letter" ? "gold_letter" : "gold_shiny"]++;
      else if (e.t === "letter_done") inc(R.letter_ok, e.id);
      else if (e.t === "legend_meet" && e.last) {
        const g = e.gold ? "gold" : "nogold";
        inc(R.leg_meet, "third_" + g);
        if (e.isNew) {
          inc(R.leg_meet, "third_" + g + "_new");
          if (!R.first_third.has(e.id)) { R.first_third.add(e.id); inc(R.leg_meet, "first_third_" + g); }
        }
      }
    }
    fx.length = 0;
  }

  function encounter(st, ctx, fx) {
    const { S, R, rng } = G;
    R.enc_day[d]++;
    if (!st.legend) {
      R.enc_tier[st.tier]++;
      if (st.tier === "rare") R.rare_enc_m[m]++;
    } else (R.leg_app[st.id] ||= []).push(d);
    const enc = E.startEncounter(W, S, st, ctx, { nectar: W.catch.nectarMax }, fx);
    let res;
    do {
      const item = E.pickItem(W, S, enc);
      const timing = rng.random() < 0.5;
      res = E.throwOnce(W, S, enc, { item, timing }, rng, fx);
    } while (res === "stay");
    E.finishEncounter(W, S, enc, res === "caught", ctx, rng, fx, d);
    eat(fx);
  }

  // 打開一次（這一刻的動靜、天氣一變多的、傳說現身都照常處理）；回這次遇到的級別
  function doOpen(day, t, musicKey, fx) {
    const ctx = E.makeCtx(W, day, t, { musicKey });
    const o = E.openAt(W, G.S, day, ctx, dev);
    G.R.ev_seen += o.weather;
    const tiers = [];
    for (const s of o.stirs) {
      const st2 = E.drawStir(W, G.S, ctx, E.makeRng(E.slotSeed(dev, day.date, s.key)), s);
      if (st2) { tiers.push(st2.tier); encounter(st2, s.ctx || ctx, fx); } // 較早時辰留下來的：照牠來的那一刻（跟 game.js 一樣）
    }
    for (const id of o.legends) { tiers.push("legendary"); encounter(E.legendStir(W, id, E.makeRng(E.slotSeed(dev, day.date, `${o.slot}:legend-size:${id}`))), ctx, fx); }
    return tiers;
  }

  // 推播的偷看：存檔、玩家亂數、夥伴習慣整份複製一份，在副本上照真的打開跑一次（後面幾處的種類會受前面抓到的影響，所以連收服也照跑），
  // 統計寫進丟掉的那份；真的 state、亂數、傳說「一片」的抽籤都沒動。同一個 slotSeed，所以偷看到的＝真的打開會看到的。
  function peek(day, t, musicKey) {
    const keep = G;
    G = { S: E.cloneState(keep.S), rng: E.makeRng(keep.rng.state()), R: mkRec(), trailTaken: keep.trailTaken };
    const tiers = doOpen(day, t, musicKey, []);
    G = keep;
    return tiers;
  }

  const fx = [];
  for (d = 0; d < NDAY; d++) {
    const { S, R, rng } = G;
    y = Math.floor(d / 365); m = Math.min(35, Math.floor(d * 36 / NDAY));
    const base = DAYS[(st + d) % ND];
    const day = { ...base, n: d };
    const wk = `${day.year}-${day.week}`;
    if (wk !== offerWeek) { offerWeek = wk; inc(R.letter_offer, W.LETTERS[day.week - 1].id); }
    const musicKey = CANON[rng.int(CANON.length)];
    const k = 3 + rng.int(3);
    const opens = [450];
    for (let j = 0; j < k; j++) opens.push(rng.uniform(420, 1410));
    opens.sort((a, b) => a - b);
    if (!day.mig) for (const sl of E.SLOTS) R.slot_n[E.stirCount(W, E.makeRng(E.slotSeed(dev, day.date, sl)), false)]++;
    E.wanderToday(W, rng);
    E.beginDay(W, S, day, E.makeCtx(W, day, opens[0], { musicKey }), rng, fx);
    eat(fx);
    // 沒有自己會開的時辰：推播的那一刻（時辰 ∩ 07:00–23:30 裡均勻挑一刻）。推播亂數另一條，偷看不吃玩家亂數
    const own = new Set(opens.map((t) => E.slotOf(day.b, t)));
    const plan = opens.map((t) => ({ t, push: false }));
    // 推的那一刻用 world.js pushTick（手機 game.js pushPlan 同一支：07:00–23:30 的整點半點、裝置種子挑一格；三、13 起，之前是均勻挑一刻）
    E.SLOTS.forEach((sl) => {
      if (own.has(sl)) return;
      const t = E.pushTick(W, day, dev, sl);
      if (t != null) plan.push({ t, push: true, coin: prng.random() });
    });
    plan.sort((a, b) => a.t - b.t);
    for (const p of plan) {
      if (!p.push) { doOpen(day, p.t, musicKey, fx); continue; }
      const tiers = peek(day, p.t, musicKey);
      if (!tiers.some((x) => x === "rare" || x === "legendary")) continue;
      R.push_m[m]++; // 發了一則推播
      if (p.coin < args.push) { R.push_open_m[m]++; doOpen(day, p.t, musicKey, fx); }
    }
  }
  const { S, R } = REAL;
  R.got_day = SP.map((o) => (S.got[o.id] ? S.got[o.id].n : null));
  R.forms = S.forms;
  return R;
}

// ───── 統計（照 sim.py targets()） ─────
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
function median(xs) {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b), n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}
const BIG = 1e9;
const nul = (x) => (x >= 1e8 || Number.isNaN(x) ? null : x);
function longestZero(arr) {
  let best = 0, cur = 0;
  for (const x of arr) { cur = x === 0 ? cur + 1 : 0; if (cur > best) best = cur; }
  return best;
}
const sum = (a) => { let s = 0; for (const x of a) s += x; return s; };

function targets(runs) {
  const n = runs.length, T = {};
  T.catch_day = mean(runs.map((r) => sum(r.catch_day) / NDAY));
  T.enc_day = mean(runs.map((r) => sum(r.enc_day) / NDAY));
  const et = { common: 0, uncommon: 0, rare: 0 };
  for (const r of runs) for (const k in et) et[k] += r.enc_tier[k];
  const tot = et.common + et.uncommon + et.rare;
  T.tier_share = { common: et.common / tot, uncommon: et.uncommon / tot, rare: et.rare / tot };
  const sn = [0, 0, 0, 0, 0, 0, 0, 0];
  for (const r of runs) r.slot_n.forEach((v, i) => (sn[i] += v));
  T.slot_zero = sn[0] / Math.max(1, sum(sn));
  T.ev_seen_day = mean(runs.map((r) => r.ev_seen / NDAY));
  T.got = Object.fromEntries(SP.map((o) => [o.id, runs.filter((r) => r.got_day[o.k] != null).length / n]));
  T.forms = Object.fromEntries(W.allForms.map(([id, key]) => [`${id}:${key}`, runs.filter((r) => r.forms[`${id}:${key}`] !== undefined).length / n]));
  const off = {}, ok = {};
  for (const r of runs) {
    for (const [k, v] of Object.entries(r.letter_offer)) off[k] = (off[k] || 0) + v;
    for (const [k, v] of Object.entries(r.letter_ok)) ok[k] = (ok[k] || 0) + v;
  }
  T.letters = Object.fromEntries(W.LETTERS.map((l) => [l.id, off[l.id] ? (ok[l.id] || 0) / off[l.id] : 0]));
  T.letters_run = Object.fromEntries(W.LETTERS.map((l) => [l.id, runs.filter((r) => (r.letter_ok[l.id] || 0) > 0).length / n]));
  const doneDay = (r, mem) => { let mx = 0; for (const o of mem) { const v = r.got_day[o.k]; if (v == null) return null; if (v > mx) mx = v; } return mx; };
  T.tier_done = {};
  for (const t of ["common", "uncommon", "rare"]) {
    const mem = SP.filter((o) => o.rarity === t);
    const ds = runs.map((r) => doneDay(r, mem));
    T.tier_done[t] = [nul(median(ds.map((x) => (x == null ? BIG : x)))), ds.filter((x) => x == null).length / n,
      mean(mem.map((o) => median(runs.map((r) => r.got_day[o.k] ?? NDAY))))];
  }
  const single = SP.filter((o) => o.rarity === "rare" && !o.line);
  T.single_rare_avg = mean(single.map((o) => T.got[o.id]));
  T.uncommon_below = SP.filter((o) => o.rarity === "uncommon" && T.got[o.id] < T.single_rare_avg).map((o) => [T.got[o.id], o.id]).sort((a, b) => a[0] - b[0]);
  T.leg_med = Object.fromEntries(W.legends.map((o) => [o.id, nul(median(runs.map((r) => r.got_day[o.k] ?? BIG)))]));
  const lm = (k) => sum(runs.map((r) => r.leg_meet[k] || 0));
  const tg = lm("third_gold_new"), tn = lm("third_nogold_new");
  T.third_gold_new = tg / Math.max(1, tg + tn);
  T.third_meet_new = tg + tn;
  const fg = lm("first_third_gold"), fn = lm("first_third_nogold");
  T.first_third_gold = fg / Math.max(1, fg + fn);
  T.first_third_n = fg + fn;
  const ag = lm("third_gold"), an = lm("third_nogold");
  T.third_gold_all = ag / Math.max(1, ag + an);
  T.new_per_year = [0, 1, 2].map((y) => mean(runs.map((r) => sum(r.new_day.subarray(y * 365, (y + 1) * 365)))));
  T.dry_med = [0, 1, 2].map((y) => median(runs.map((r) => longestZero(r.new_day.subarray(y * 365, (y + 1) * 365)))));
  T.leg_per_month = mean(runs.map((r) => sum(Object.values(r.leg_app).map((v) => v.length)) / 36));
  T.rare_enc_month = mean(runs.map((r) => sum(r.rare_enc_m) / 36));
  T.rare_catch_month = mean(runs.map((r) => sum(r.rare_catch_m) / 36)); // 只算野外遭遇抓到的稀有（不含進化、孵蛋、琥珀）
  T.push_per_month = mean(runs.map((r) => sum(r.push_m) / 36)); // 發了幾則推播（不管玩家有沒有開）
  T.push_opened_per_month = mean(runs.map((r) => sum(r.push_open_m) / 36)); // 其中玩家真的開了幾次
  T.gold_used_year =mean(runs.map((r) => sum(r.yr.map((x) => x.gold_used)) / 3));
  T.gold_got_year = mean(runs.map((r) => sum(r.yr.map((x) => x.gold_letter + x.gold_shiny)) / 3));
  return T;
}

const runs = [];
for (let r = 0; r < args.runs; r++) runs.push(oneRun(r));
const T = targets(runs);
const elapsedMs = Math.round(performance.now() - t0);
T.meta = { runs: args.runs, seed: args.seed, scheme: args.scheme, engine: E.ENGINE, speciesCount: SP.length, elapsedMs, push: args.push, pushImplemented: true };
process.stdout.write(JSON.stringify(T) + "\n");
if (!args.jsonOnly) {
  const ts = T.tier_share, pc = (x) => (100 * x).toFixed(1);
  const worst = Object.entries(T.got).sort((a, b) => a[1] - b[1]).slice(0, 6).map(([i, v]) => `${i} ${(100 * v).toFixed(0)}%`).join("、");
  const td = Object.entries(T.tier_done).map(([t, c]) => `${t} ${c[0] == null ? "—" : Math.round(c[0]) + " 天"}（沒收齊 ${(100 * c[1]).toFixed(0)}%）`).join("／");
  console.error(`${args.scheme}：${args.runs} 輪，${(elapsedMs / 1000).toFixed(1)} 秒（${E.ENGINE}）`);
  console.error(`1 一天收到 ${T.catch_day.toFixed(2)} 隻（遇見 ${T.enc_day.toFixed(2)}）；級別 ${pc(ts.common)}／${pc(ts.uncommon)}／${pc(ts.rare)}%；時辰 0 處 ${(100 * T.slot_zero).toFixed(0)}%；天氣一變一天 ${T.ev_seen_day.toFixed(2)} 處`);
  console.error(`2 最難的種類 ${worst}`);
  console.error(`3 收齊中位數 ${td}；單階稀有平均 ${(100 * T.single_rare_avg).toFixed(0)}%`);
  console.error(`4 第三次見面有金笛 ${(100 * T.third_gold_new).toFixed(0)}%（${T.third_meet_new} 次）；金笛一年得 ${T.gold_got_year.toFixed(1)}、用 ${T.gold_used_year.toFixed(1)}`);
  console.error(`5 新格第 1／2／3 年 ${T.new_per_year.map((x) => x.toFixed(1)).join("／")}；最長沒新格中位數 ${T.dry_med.join("／")} 天；傳說每月 ${T.leg_per_month.toFixed(2)} 次；稀有每月遇見 ${T.rare_enc_month.toFixed(2)}、收到 ${T.rare_catch_month.toFixed(2)}`);
}
