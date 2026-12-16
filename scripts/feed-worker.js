// robin-feed：不用 AI 的搬家工作（外電、足球原稿、出門前），取代舊 GitHub Actions 的 wire.py、football.py 的抓取段與 outdoor.py。
// 綁 KV 「NEST」（與 robin-nest 同一個命名空間，key 一律 feed: 開頭）。只設一個 */5 cron，依分鐘輪流、一次只做一件，
// 所以每件都獨享一次 invocation 的 10 ms CPU 與 50 個子請求（KV 讀寫也算子請求）。
// 打包：~/.bun/bin/bun build scripts/feed-worker.js --target=browser --format=esm --outfile=<單檔>，貼到儀表板。
// 讀取由 robin-nest 的 GET /feed/<名> 代送（白名單見 nest-worker.js FEEDS），這裡不開對外讀取。
// 足球原稿（fb_raw）只是給 robin-nest 翻譯用的半成品：robin-nest 的 AI 那一輪（12,42 分）會讀它，所以排在 :05／:35，比 AI 那一輪早。
import { WINDOW_MS, SOURCES as WIRE_SOURCES, readFeed, merge } from "./feed/wire.js";
import { FB_SOURCES, FB_MAX, readFootball } from "./feed/football.js";
import { TW_MS, isoTW } from "./feed/util.js";
import { parseAirlist, station } from "./feed/outdoor-air.js";
import { parseCwa } from "./feed/outdoor-cwa.js";
import { parseNcdr } from "./feed/outdoor-ncdr.js";
import { parseNds } from "./feed/outdoor-nds.js";
import { readMatches, derbyTitle } from "./feed/barca.js";
import { untilOf } from "./nest-ai.js";

export const UA = "RobinMorningBot/1.0";
export const KEYS = { wire: "feed:wire", outdoor: "feed:outdoor", fb_raw: "feed:fb_raw", barca: "feed:extra_barca" };

// 每 5 分鐘一格，每半小時一輪：第 0 格（:00／:30）外電、第 1 格（:05／:35）足球原稿、第 3 格（:15／:45）出門前。第 4 格（:20／:50）巴薩（球衣與贏皇馬號外）。其餘格不做事。
// KV 寫入估算（每天）：外電 48 + 出門前 48 + 足球原稿至多 48（內容有變才寫）= 至多 144 次，巴薩每小時至多 1 次寫（內容有變才多寫）＝再 24～48，加上讀取各 48 次；免費額度寫 1,000／天，robin-nest 自己另算。
export const SLOTS = { 0: "wire", 1: "fb_raw", 3: "outdoor", 4: "barca" };
export function slotOf(ms) {
  const minute = new Date(ms + TW_MS).getUTCMinutes();
  return SLOTS[Math.floor(minute / 5) % 6] ?? null;
}

// KV 免費方案每天只能寫 1,000 次（三個 Worker 共用）：內容（不含 updated、fetched 這兩個每次都變的時間）沒變，
// 且上一版寫入距今不到 60 分鐘，就不寫；所以每件最多每 60 分鐘多寫一次。出門前 App 以 fetched 超過 3 小時判「抓不到」，60 分鐘夠用。
const KEEP_FRESH_MS = 60 * 60e3;
const stable = (v) => JSON.stringify(v, (k, x) => (k === "updated" || k === "fetched" ? undefined : x));
export function sameAsKept(before, data, now) {
  const at = Date.parse(before?.updated);
  return Boolean(before) && !Number.isNaN(at) && now - at < KEEP_FRESH_MS && stable(before) === stable(data);
}
const MAX_SUBREQUESTS = 48; // 平台上限 50，留 2 的餘裕
const PER_REQUEST_MS = 15000;
const CWA_MAX_AGE_MS = 3 * 3600e3;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 一次執行的環境：fetch 與 KV 都經過這裡，數子請求。
export function makeRun(env, now, fetchFn = (...a) => globalThis.fetch(...a)) {
  let used = 0;
  const spend = () => { if (++used > MAX_SUBREQUESTS) throw new Error("子請求用完"); };
  const blocked = (status, body) => status === 403 || body.slice(0, 600).includes("Request Rejected") || body.slice(0, 600).includes("requested URL was rejected");
  return {
    now, env, get used() { return used; },
    // GET：防火牆擋（403／"Request Rejected"）隔 1 秒再試一次；其餘狀態原樣回傳。網路錯誤與逾時會丟出。
    async get(url, accept = "*/*") {
      let r;
      for (let attempt = 1; attempt <= 2; attempt++) {
        spend();
        const res = await fetchFn(url, { headers: { "User-Agent": UA, Accept: accept }, redirect: "follow", signal: AbortSignal.timeout(PER_REQUEST_MS) });
        const body = await res.text();
        r = { status: res.status, headers: res.headers, body };
        if (!blocked(res.status, body)) return r;
        if (attempt === 1) await sleep(1000);
      }
      return r;
    },
    // 帶自訂標頭的 GET（football-data 用）：不重試、不跟轉址（金鑰標頭不能帶去別的網域；Workers 不開相容旗標就不收 "error"，用 "manual"：3xx 原樣回來，當非 200 處理）——它的 403 是方案沒權限，重試只多燒一個子請求；一樣計入子請求。網路錯誤與逾時會丟出。
    async getKeyed(url, headers) {
      spend();
      const res = await fetchFn(url, { headers: { "User-Agent": UA, Accept: "application/json", ...headers }, redirect: "manual", signal: AbortSignal.timeout(PER_REQUEST_MS) });
      return { status: res.status, body: await res.text() };
    },
    async kvGet(key) { spend(); return (await env.NEST.get(key, "json")) ?? null; }, // 讀不到（丟錯）就讓整次中止，不覆蓋
    async kvPut(key, value) { spend(); await env.NEST.put(key, JSON.stringify(value)); },
  };
}

// ---- 外電（wire.py）-------------------------------------------------------------------------------------------------

export async function runWire(run) {
  const now = run.now;
  const before = (await run.kvGet(KEYS.wire)) ?? { items: [] };
  // 上一版只認現有來源的稿：已拿掉的來源（德國之聲）的舊稿不沿用、不寫回
  const names = new Set(WIRE_SOURCES.map((x) => x[0]));
  const beforeItems = (Array.isArray(before.items) ? before.items : []).filter((i) => i && names.has(i.src));
  const items = [], failed = [];
  for (const [name, url, take, how] of WIRE_SOURCES) {
    try {
      const { status, body } = await run.get(url, "application/rss+xml, application/xml, text/xml");
      if (status !== 200) throw new Error(`HTTP ${status}`);
      if (!/<(?:rss|rdf:RDF)\b/i.test(body.slice(0, 2000))) throw new Error("not a feed"); // 錯誤頁當作失敗，沿用上一版
      items.push(...readFeed(body, { name, take, how }, now));
    } catch (e) {
      failed.push(name);
      console.error(`${name}: ${e.message || e}`);
      items.push(...beforeItems.filter((i) => i && i.src === name && now - Date.parse(i.time) <= WINDOW_MS));
    }
  }
  const out = merge([items]);
  if (!out.length) { console.error("no items from any source; feed:wire left as it was"); return { wrote: false, failed }; }
  const stampMs = Math.floor((now + TW_MS) / 1800e3) * 1800e3 - TW_MS; // 半小時整
  const stamp = isoTW(stampMs);
  const was = new Map(beforeItems.filter((i) => i && i.url).map((i) => [i.url, i.came || ""]));
  const data = { updated: stamp, items: out.map((i) => ({ ...i, came: was.has(i.url) ? was.get(i.url) : stamp })) };
  if (sameAsKept(before, data, now)) return { wrote: false, failed, count: data.items.length };
  await run.kvPut(KEYS.wire, data);
  return { wrote: true, failed, count: data.items.length };
}

// ---- 足球原稿（football.py 的 read()）--------------------------------------------------------------------------------
// 寫進 feed:fb_raw：{updated, items:[{src,title,desc,url,time}…≤12], window:[窗口內全部網址], failed:[這次讀不到的來源]}。
// items 是各來源取最新 6 則後合併（新到舊）；window 與 failed 給 robin-nest 修剪 tried 用（舊程式的規則原樣）。
// 讀不到的來源沿用上一版該來源的條目（窗口內）；全部讀不到就不寫；內容（不含 updated）沒變也不寫。
export async function runFbRaw(run) {
  const now = run.now;
  const before = (await run.kvGet(KEYS.fb_raw)) ?? {};
  const beforeItems = Array.isArray(before.items) ? before.items.filter((i) => i && i.url && i.src) : [];
  const fresh = [], windowUrls = [], failed = [];
  for (const [name, url, take] of FB_SOURCES) {
    try {
      const { status, body } = await run.get(url, "application/rss+xml, application/xml, text/xml");
      if (status !== 200) throw new Error(`HTTP ${status}`);
      if (!/<(?:rss|rdf:RDF)\b/i.test(body.slice(0, 2000))) throw new Error("not a feed");
      const got = readFootball(body, name, now);
      windowUrls.push(...got.map((i) => i.url));
      fresh.push(...got.slice(0, take));
    } catch (e) {
      failed.push(name);
      console.error(`${name}: ${e.message || e}`);
      fresh.push(...beforeItems.filter((i) => i.src === name && now - Date.parse(i.time) <= WINDOW_MS));
    }
  }
  if (failed.length === FB_SOURCES.length) { console.error("no football feed read; feed:fb_raw left as it was"); return { wrote: false, failed }; }
  fresh.sort((a, b) => (a.time < b.time ? 1 : a.time > b.time ? -1 : 0));
  const body = { items: fresh.slice(0, FB_MAX), window: [...new Set(windowUrls)], failed };
  const same = JSON.stringify({ items: before.items, window: before.window, failed: before.failed }) === JSON.stringify(body);
  if (same) return { wrote: false, failed, count: body.items.length };
  await run.kvPut(KEYS.fb_raw, { updated: isoTW(now), ...body });
  return { wrote: true, failed, count: body.items.length };
}

// ---- 出門前（outdoor.py）--------------------------------------------------------------------------------------------

const AIR_SOURCE = "環境部空氣品質監測網", CWA_SOURCE = "中央氣象署", NCDR_SOURCE = "民生示警平台", DGPA_SOURCE = "行政院人事行政總處";
const AIR_STATION = [142, "臺灣大道"]; // App 只讀這一站（outdoor-card.js AIR_STATION）
const AIR_BACK = 3; // 檔名小時＝資料小時−1；沒出時回 200 的 "Oops" HTML，往前最多 3 小時
const CWA = "https://www.cwa.gov.tw/Data/js/";
const CWA_FILES = { taiwan: "warn/Warning_Taiwan.js", towns: "warn/Warning_66.js", content: "warn/Warning_Content.js", info: "info/Info_Warning.js" };
const NCDR_URL = "https://alerts.ncdr.nat.gov.tw/server/v1/Alerts/Search/immediate?county=" + encodeURIComponent("臺中市");
const DGPA_URL = "https://www.dgpa.gov.tw/typh/daily/nds.html";
const hourStamp = (ms) => new Date(ms + TW_MS).toISOString().replace(/[-T:]/g, "").slice(0, 10); // YYYYMMDDHH（台灣時間）

async function readAir(run) {
  const now = run.now, [sid, name] = AIR_STATION;
  const newest = Math.floor((now + TW_MS) / 3600e3) * 3600e3 - TW_MS;
  for (let back = 0; back <= AIR_BACK; back++) {
    const hour = newest - back * 3600e3;
    const { status, body } = await run.get(`https://airtw.moenv.gov.tw/json/airlist/airlist_${sid}_${hourStamp(hour - 3600e3)}.json`);
    if (status === 404) continue;
    if (status !== 200) throw new Error(`air HTTP ${status}`);
    const f = parseAirlist(body);
    if (f === null) continue; // 還沒出：前一小時
    if (String(f.county || "臺中市").replace("台", "臺") !== "臺中市") throw new Error(`the file is for ${f.county}`);
    return { ok: true, fetched: isoTW(now), source: AIR_SOURCE, stations: [station(sid, name, f, hour)] };
  }
  throw new Error(`no file in the last ${AIR_BACK + 1} hours`);
}

async function readCwa(run) {
  const now = run.now, text = {}, mod = {};
  for (const [key, path] of Object.entries(CWA_FILES)) {
    let r;
    try { r = await run.get(CWA + path); } catch (e) { if (key === "info") continue; throw e; }
    if (r.status !== 200) { if (key === "info") continue; throw new Error(`${path}: HTTP ${r.status}`); }
    text[key] = r.body;
    const m = Date.parse(r.headers.get("last-modified") || "");
    mod[key] = Number.isNaN(m) ? null : m;
  }
  for (const key of ["taiwan", "towns", "content"]) { // Info_Warning.js 是代碼表，偶爾才改
    if (mod[key] == null) throw new Error(`${CWA_FILES[key]}: no Last-Modified`);
    if (now - mod[key] > CWA_MAX_AGE_MS) throw new Error(`${CWA_FILES[key]}: Last-Modified ${isoTW(mod[key])}, more than 3 hours old`);
  }
  const items = parseCwa(text.taiwan, text.towns, text.content, text.info);
  return { ok: true, fetched: isoTW(now), source: CWA_SOURCE, modified: isoTW(mod.content), items };
}
async function readNcdr(run) {
  const { status, body } = await run.get(NCDR_URL);
  if (status !== 200) throw new Error(`HTTP ${status}`);
  return { ok: true, fetched: isoTW(run.now), source: NCDR_SOURCE, items: parseNcdr(JSON.parse(body.replace(/^﻿/, "")), run.now) };
}
async function readAlerts(run) {
  try { return await readCwa(run); } catch (e) { console.error(`alerts: CWA files not read (${e.message || e}); trying ${NCDR_SOURCE}`); }
  return readNcdr(run);
}
async function readClosure(run) {
  const { status, body } = await run.get(DGPA_URL);
  if (status !== 200) throw new Error(`HTTP ${status}`);
  return { ok: true, fetched: isoTW(run.now), source: DGPA_SOURCE, ...parseNds(body) };
}
// 這次讀不到的區塊：沿用上一版的資料，標 ok:false、stale:true；沒有可沿用的就是 {ok:false, fetched:null}
function kept(b) {
  return b && typeof b === "object" && (b.ok || b.stale) && b.fetched ? { ...b, ok: false, stale: true } : { ok: false, fetched: null };
}

export async function runOutdoor(run) {
  const before = (await run.kvGet(KEYS.outdoor)) ?? {};
  const jobs = { air: readAir, alerts: readAlerts, closure: readClosure };
  const names = Object.keys(jobs);
  const got = await Promise.allSettled(names.map((k) => jobs[k](run)));
  const data = { updated: isoTW(run.now) };
  names.forEach((k, i) => {
    if (got[i].status === "fulfilled") data[k] = got[i].value;
    else { console.error(`${k}: ${got[i].reason?.message || got[i].reason}`); data[k] = kept(before[k]); }
  });
  if (sameAsKept(before, data, run.now)) return { wrote: false, sections: Object.fromEntries(names.map((k) => [k, data[k].ok ? "ok" : data[k].stale ? "kept" : "none"])) };
  await run.kvPut(KEYS.outdoor, data); // 內容有變、或距上次寫入滿 60 分鐘才寫（含產出時間）；App 以 fetched 超過 3 小時判「抓不到」
  return { wrote: true, sections: Object.fromEntries(names.map((k) => [k, data[k].ok ? "ok" : data[k].stale ? "kept" : "none"])) };
}

// ---- 巴薩（football-data.org v4：球衣資料與「贏皇馬」號外）----------------------------------------------------------
// 寫進 feed:extra_barca：{updated, items:[號外…], trikot:{fetched, matches:[…]}}。金鑰在 env.FOOTBALL_DATA_KEY（Worker 秘密），絕不寫進紀錄或 KV。
// 每輪只發 1 個請求（teams/81/matches，UTC 今天−20 天到＋10 天）；讀不到就只記一行、不寫、保留上一版。子請求：1 抓＋KV 讀寫 2＝3。
const BARCA_KEEP_MS = 8 * 864e5, DAY_MS = 864e5;
const day = (ms) => new Date(ms).toISOString().slice(0, 10);
export async function runBarca(run) {
  const key = run.env.FOOTBALL_DATA_KEY;
  if (!key) { console.log("barca: 金鑰未設（FOOTBALL_DATA_KEY）"); return { wrote: false, skipped: "no key" }; }
  const now = run.now, safe = (x) => String(x ?? "").split(String(key)).join("***").slice(0, 120);
  const url = `https://api.football-data.org/v4/teams/81/matches?dateFrom=${day(now - 20 * DAY_MS)}&dateTo=${day(now + 10 * DAY_MS)}`;
  let json;
  try {
    const { status, body } = await run.getKeyed(url, { "X-Auth-Token": String(key) });
    if (status !== 200) {
      let msg = ""; try { msg = JSON.parse(body)?.message ?? ""; } catch { msg = body; }
      throw new Error(`HTTP ${status} ${safe(msg)}`);
    }
    json = JSON.parse(body);
  } catch (e) { console.error(`barca: ${safe(e && e.message || e)}`); return { wrote: false, failed: true }; }
  let read;
  try { read = readMatches(json, now); } catch (e) { console.error(`barca: 形狀不對（${safe(e.message)}）`); return { wrote: false, failed: true }; }
  console.log("barca 對手：" + (read.rows.map((r) => `${r.opp}→${r.name}`).join("、") || "（沒有）"));
  const before = await run.kvGet(KEYS.barca);
  const kept = (Array.isArray(before?.items) ? before.items : []).filter((x) => x && typeof x.id === "string" && now - Date.parse(x.at) <= BARCA_KEEP_MS);
  const have = new Set(kept.map((x) => x.id)), items = kept.slice();
  for (const d of read.derbies) {
    const id = "barca:" + d.id;
    if (have.has(id)) continue; // 做過的不重做，at、until 照舊
    // at ＝第一次做出來的時刻（之後不動）；until 只由 at 決定
    items.push({ id, kind: "barca", how: "derby", title: derbyTitle(d), url: "", at: isoTW(now), until: isoTW(untilOf(now)) });
    have.add(id);
  }
  items.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  const data = { updated: isoTW(now), items, trikot: { fetched: isoTW(now), matches: read.rows } };
  if (sameAsKept(before, data, now)) return { wrote: false, matches: read.rows.length, items: items.length };
  await run.kvPut(KEYS.barca, data);
  return { wrote: true, matches: read.rows.length, items: items.length };
}

export const JOBS = { wire: runWire, fb_raw: runFbRaw, outdoor: runOutdoor, barca: runBarca };

export async function runSlot(env, scheduledMs = Date.now(), fetchFn) {
  const job = slotOf(scheduledMs);
  if (!job) return null;
  const run = makeRun(env, Date.now(), fetchFn);
  try {
    const r = await JOBS[job](run);
    console.log(`${job}: ${JSON.stringify(r)}; subrequests ${run.used}`);
    return { job, ...r, used: run.used };
  } catch (e) {
    console.error(`${job}: ${e && e.stack || e}`);
    return { job, error: String(e && e.message || e), used: run.used };
  }
}

export default {
  async scheduled(event, env, ctx) { ctx.waitUntil(runSlot(env, event.scheduledTime ?? Date.now())); },
  async fetch() { return new Response("robin-feed", { status: 404 }); },
};
