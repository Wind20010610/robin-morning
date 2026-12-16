#!/usr/bin/env bun
// 百靈誌「經 game.js 的模擬玩家」（三、10 驗算員，2026-12-08，編輯部自訂）。
// 跟 sim_player.mjs 比：sim_player 直接呼叫 world.js；這支驅動 app 真正走的接線層 assets/bailing/game.js
// （假 localStorage、假時鐘 window.__blNow、假 fetch 回傳那一天前後 5 天 120 筆逐時天氣），
// 玩家習慣照 sim_player：每天 07:30 一定開、另外 3–5 次在 07:00–23:30 均勻亂數、每一拋抓準時機 50%、花蜜撒滿（nectarMax）、
// 道具用 game.js 的預設（pickItem）、沒有推播（push＝0）、靈露夠就馬上長按進化（sim_player 是 autoEvolve）。
//
// bun scripts/bailing/game_sim.mjs --weather <taichung_hf_v2_2023_2025.json> [--runs 50] [--seed 1207] [--prob] [--json-only]
//    [--music-canon <music-canon.md>] [--music on|off]
//   --prob：給 precipitation_probability 欄（app 真的有；sim_player 沒給。預設不給，才跟 sim_player 比得準）
//   今日曲目（三、11 底層員加，12-08）：每天從 music-canon.md 的 100 首同權重抽一首（玩家亂數同一個位置，跟 sim_player 第 86–89 行一樣），
//   用覆寫點 window.__blMusic 餵 topic_key（game.js 自己 musicKeyOf）。--music off：不餵、報紙一律 404
//   ＝每晚「曲子那一處」都保留不用（等於三、10 的 MUSIC_HOLD），拿來對照。canon 路徑預設同 sim_player。
// 輸出一個 JSON（鍵名同 sim_player，另加 extra{}：game.js 才有的計數）。不判達標。

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as A from "./../../assets/bailing/astro.js";
import * as E from "./../../assets/bailing/world.js";

const t0 = performance.now();
const args = { runs: 50, seed: 1207, prob: false, jsonOnly: false, music: "on",
  musicCanon: "/Users/wind0610/Desktop/知更鳥/robin-morning/editorial/music-canon.md" };
const av = process.argv.slice(2);
for (let i = 0; i < av.length; i++) {
  const a = av[i], v = av[i + 1];
  if (a === "--weather") { args.weather = v; i++; }
  else if (a === "--runs") { args.runs = +v; i++; }
  else if (a === "--seed") { args.seed = +v; i++; }
  else if (a === "--prob") args.prob = true;
  else if (a === "--json-only") args.jsonOnly = true;
  else if (a === "--music-canon") { args.musicCanon = v; i++; }
  else if (a === "--music") { args.music = v; i++; }
  else { console.error("不認得的參數 " + a); process.exit(2); }
}
if (!args.weather) { console.error("要給 --weather"); process.exit(2); }
if (!["on", "off"].includes(args.music)) { console.error("--music 只能 on／off"); process.exit(2); }

// ───── 今日曲目：music-canon.md 的 100 首（topic_key 原樣；作曲家鍵由 game.js 換） ─────
const CANON = [...readFileSync(args.musicCanon, "utf8").matchAll(/^\|\s*(\d+)\s*\|[^|]*\|\s*(music:[a-z0-9\-]+)\s*\|/gm)].map((m) => m[2]);
if (CANON.length !== 100) throw new Error("music-canon 應有 100 首，讀到 " + CANON.length);

// ───── 天氣資料 ─────
const H = JSON.parse(readFileSync(args.weather, "utf8")).hourly;
const NH = H.time.length, ND = NH / 24;
if (NH % 24 || !H.time[0].endsWith("T00:00")) throw new Error("天氣檔要從 00:00 起、整天");
const DATES = [];
for (let i = 0; i < ND; i++) DATES.push(H.time[i * 24].slice(0, 10));

// ───── 假環境 ─────
let LS = new Map();
globalThis.localStorage = {
  getItem: (k) => (LS.has(k) ? LS.get(k) : null),
  setItem: (k, v) => { LS.set(k, String(v)); },
  removeItem: (k) => { LS.delete(k); },
  key: (i) => [...LS.keys()][i] ?? null,
  get length() { return LS.size; },
};
globalThis.window = { __blNow: null };
const CUR = { start: null, d: 0, idx0: 0 }; // 目前的遊戲日期偏移 d：天氣取資料集第 (idx0 + d) % ND 天
const SPECIES_PATH = fileURLToPath(new URL("../../assets/bailing/species.json", import.meta.url));
let fetchCalls = 0, musicFetches = 0;
globalThis.fetch = async (url) => {
  url = String(url);
  if (url.startsWith("https://api.open-meteo.com/")) {
    fetchCalls++;
    // 以「今天」(CUR.d) 為中心，前 2 天到後 2 天（共 5 天 120 筆），時間字串換成遊戲的日曆日期，值取資料集（輪著用）
    const time = [], wc = [], temp = [], pre = [], prob = [], vis = [], cape = [];
    for (let k = -2; k <= 2; k++) {
      const date = A.addDays(CUR.start, CUR.d + k);
      const di = (((CUR.idx0 + CUR.d + k) % ND) + ND) % ND;
      for (let h = 0; h < 24; h++) {
        const g = di * 24 + h;
        time.push(`${date}T${String(h).padStart(2, "0")}:00`);
        wc.push(H.weather_code[g]); temp.push(H.temperature_2m[g]); pre.push(H.precipitation[g]);
        prob.push(args.prob ? H.precipitation_probability[g] : null); vis.push(H.visibility?.[g] ?? null); cape.push(H.cape?.[g] ?? null);
      }
    }
    return { ok: true, status: 200, json: async () => ({
      hourly: { time, weather_code: wc, temperature_2m: temp, precipitation: pre, precipitation_probability: prob, visibility: vis, cape },
    }) };
  }
  // 報紙古典欄：一律 404（今日曲目用 __blMusic 餵；--music off 時就是「報紙一直沒抓到」）
  if (/\/content\/issues\//.test(url)) { musicFetches++; return { ok: false, status: 404, json: async () => ({}) }; }
  // species.json（game.js 用 import.meta.url 的 file:// 網址抓）
  return { ok: true, status: 200, json: async () => JSON.parse(readFileSync(url.startsWith("file:") ? fileURLToPath(url) : SPECIES_PATH, "utf8")) };
};

const G = await import("./../../assets/bailing/game.js");
await G.ready();
const W = G.world();
const SP = W.sp;

// ───── 一輪 ─────
const NDAY = 1095;
const DAYN = (date) => Math.round(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / 864e5);

async function oneRun(rn) {
  const y0 = +DATES[0].slice(0, 4) + (rn % 3);
  const idx0 = DATES.indexOf(`${y0}-01-01`);
  const start = `${y0}-01-01`;
  CUR.start = start; CUR.idx0 = idx0; CUR.d = 0;
  const dev = `sim-${args.seed}-${rn}`;
  LS = new Map();
  LS.set("rm.bailing.device", dev);
  G.reload();
  const R = {
    enc_day: new Int32Array(NDAY), catch_day: new Int32Array(NDAY), new_day: new Int32Array(NDAY),
    rare_enc_m: new Int32Array(36), rare_catch_m: new Int32Array(36), enc_tier: { common: 0, uncommon: 0, rare: 0 },
    ev_seen: 0, leg_app: {}, leg_meet: {}, letter_offer: {}, letter_ok: {},
    yr: [0, 1, 2].map(() => ({ gold_used: 0, gold_letter: 0, gold_shiny: 0 })), first_third: new Set(),
    x: { skip: 0, none: 0, slot_mismatch: 0, base_total: 0, evolve_now: 0, music_night_stirs: 0, stay_throws: 0, music_called: 0, music_fork: 0 },
  };
  const rng = E.makeRng(E.xmur3(`player|${args.seed}|${rn}`)());
  const inc = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };
  let d = 0, y = 0, m = 0, offerWeek = null;

  function eat(fx) {
    for (const e of fx) {
      if (e.t === "new") R.new_day[d]++;
      else if (e.t === "form") R.new_day[d]++;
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
  }

  // 靈露夠了就長按進化（sim_player 是 autoEvolve）
  function evolveAll() {
    let any = true;
    while (any) {
      any = false;
      for (const o of SP) {
        if (!o.line || !o.evolve) continue;
        if (G.canEvolve(o.id)) { const r = G.evolveNow(o.id); if (r) { eat(r.fx); R.x.evolve_now++; any = true; } }
      }
    }
  }

  function encounter(s) {
    R.enc_day[d]++;
    if (!s.legend) {
      R.enc_tier[s.tier]++;
      if (s.tier === "rare") R.rare_enc_m[m]++;
    } else (R.leg_app[s.id] ||= []).push(d);
    const me = G.meet(s.uid, { nectar: W.catch.nectarMax });
    if (!me) return;
    eat(me.fx);
    let r;
    // 每一拋的 fx 都要收：throwBell 回的 fx 只有「這一拋」的事件（銀環／金笛用掉是在第一拋），不是檔頭寫的「整串」
    do { r = G.throwBell(s.uid, { timing: rng.random() < 0.5 }); if (r) { eat(r.fx); if (r.result === "stay") R.x.stay_throws++; } } while (r && r.result === "stay");
    evolveAll();
  }

  for (d = 0; d < NDAY; d++) {
    y = Math.floor(d / 365); m = Math.min(35, Math.floor(d * 36 / NDAY));
    CUR.d = d;
    const date = A.addDays(start, d);
    const week = E.letterWeek(date), year = +date.slice(0, 4);
    const wk = `${year}-${week}`;
    if (wk !== offerWeek) { offerWeek = wk; inc(R.letter_offer, W.LETTERS[week - 1].id); }
    const tk = CANON[rng.int(CANON.length)]; // 今日曲目（跟 sim_player 同一個亂數位置）
    globalThis.window.__blMusic = args.music === "on" ? tk : null;
    const k = 3 + rng.int(3);
    const opens = [450];
    for (let j = 0; j < k; j++) opens.push(rng.uniform(420, 1410));
    opens.sort((a, b) => a - b);
    E.wanderToday(W, rng);
    const seenUid = new Set();
    let first = true;
    for (const t of opens) {
      globalThis.window.__blNow = { date, minutes: Math.floor(t) };
      const sc = await G.look();
      if (first) { first = false; eat(sc.fx); evolveAll(); }
      for (const s of sc.stirs) {
        if (s.status !== "wait" || seenUid.has(s.uid)) continue;
        seenUid.add(s.uid);
        encounter(s);
      }
    }
    // 一天結束：從存檔讀今天的時辰紀錄（game.js 才有：抽不出來的）。2026-12-15 起動靜照來的時鐘、不分時辰給，slot_n／slot_zero 拿掉（sim_player 同）
    const sv = JSON.parse(LS.get("rm.bailing.save"));
    for (const sl of E.SLOTS) {
      const rec = sv.slots[`${date}|${sl}`];
      if (!rec) continue;
      for (const x of rec.stirs) {
        if (x.kind === "weather") { R.ev_seen++; if (x.status === "skip") R.x.skip++; }
        if (x.status === "none") R.x.none++;
        if (x.kind === "base") R.x.base_total++;
      }
      if (sl === "night" && rec.stirs.some((x) => x.music)) R.x.music_night_stirs++;
      for (const x of rec.stirs) if (x.music) { if (x.fork) R.x.music_fork++; else R.x.music_called++; }
    }
  }
  const dd = DAYN(start);
  const dxs = Object.fromEntries(G.dexAll().map((e) => [e.id, e]));
  R.got_day = SP.map((o) => (dxs[o.id].firstN != null ? dxs[o.id].firstN - dd : null));
  R.forms = {};
  for (const e of Object.values(dxs)) for (const k2 of e.forms.got) R.forms[`${e.id}:${k2}`] = 1;
  return R;
}

// ───── 統計（逐字照 sim_player.mjs targets()） ─────
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
function median(xs) {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b), n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}
const BIG = 1e9;
const nul = (x) => (x >= 1e8 || Number.isNaN(x) ? null : x);
function longestZero(arr) { let best = 0, cur = 0; for (const x of arr) { cur = x === 0 ? cur + 1 : 0; if (cur > best) best = cur; } return best; }
const sum = (a) => { let s = 0; for (const x of a) s += x; return s; };

function targets(runs) {
  const n = runs.length, T = {};
  T.catch_day = mean(runs.map((r) => sum(r.catch_day) / NDAY));
  T.enc_day = mean(runs.map((r) => sum(r.enc_day) / NDAY));
  const et = { common: 0, uncommon: 0, rare: 0 };
  for (const r of runs) for (const k in et) et[k] += r.enc_tier[k];
  const tot = et.common + et.uncommon + et.rare;
  T.tier_share = { common: et.common / tot, uncommon: et.uncommon / tot, rare: et.rare / tot };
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
  T.rare_catch_month = mean(runs.map((r) => sum(r.rare_catch_m) / 36));
  T.gold_used_year = mean(runs.map((r) => sum(r.yr.map((x) => x.gold_used)) / 3));
  T.gold_got_year = mean(runs.map((r) => sum(r.yr.map((x) => x.gold_letter + x.gold_shiny)) / 3));
  T.extra = {
    wc_skipped_per_day: mean(runs.map((r) => r.x.skip / NDAY)), none_per_day: mean(runs.map((r) => r.x.none / NDAY)),
    base_stirs_per_day: mean(runs.map((r) => r.x.base_total / NDAY)), evolve_now_per_run: mean(runs.map((r) => r.x.evolve_now)),
    nights_with_music_stir: mean(runs.map((r) => r.x.music_night_stirs / NDAY)),
    music_called_per_day: mean(runs.map((r) => r.x.music_called / NDAY)), music_fork_per_day: mean(runs.map((r) => r.x.music_fork / NDAY)), music_fetches: musicFetches, stay_throws_per_day: mean(runs.map((r) => r.x.stay_throws / NDAY)), weather_fetches: fetchCalls,
  };
  return T;
}

const runs = [];
for (let r = 0; r < args.runs; r++) {
  runs.push(await oneRun(r));
  if (!args.jsonOnly && (r + 1) % 5 === 0) console.error(`  …${r + 1}/${args.runs} 輪，${((performance.now() - t0) / 1000).toFixed(0)} 秒`);
}
const T = targets(runs);
T.meta = { runs: args.runs, seed: args.seed, via: "game.js", prob: args.prob, music: args.music, engine: E.ENGINE, game: G.status().game, speciesCount: SP.length, elapsedMs: Math.round(performance.now() - t0) };
process.stdout.write(JSON.stringify(T) + "\n");
