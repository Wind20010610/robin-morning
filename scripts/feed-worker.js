// robin-feed：不用 AI 的搬家工作（外電、出門前），取代舊 GitHub Actions 的 wire.py 與 outdoor.py。
// 綁 KV 「NEST」（與 robin-nest 同一個命名空間，key 一律 feed: 開頭）。只設一個 */5 cron，依分鐘輪流、一次只做一件，
// 所以每件都獨享一次 invocation 的 10 ms CPU 與 50 個子請求（KV 讀寫也算子請求）。
// 打包：~/.bun/bin/bun build scripts/feed-worker.js --target=browser --format=esm --outfile=<單檔>，貼到儀表板。
// 讀取由 robin-nest 的 GET /feed/<名> 代送（白名單：wire、outdoor），這裡不開對外讀取。
import { WINDOW_MS, SOURCES as WIRE_SOURCES, readFeed, merge } from "./feed/wire.js";
import { TW_MS, isoTW } from "./feed/util.js";
import { parseAirlist, station } from "./feed/outdoor-air.js";
import { parseCwa } from "./feed/outdoor-cwa.js";
import { parseNcdr } from "./feed/outdoor-ncdr.js";
import { parseNds } from "./feed/outdoor-nds.js";

export const UA = "RobinMorningBot/1.0";
export const KEYS = { wire: "feed:wire", outdoor: "feed:outdoor" };

// 每 5 分鐘一格，每半小時一輪：第 0 格（:00／:30）外電、第 3 格（:15／:45）出門前。其餘格不做事。
// KV 寫入估算（每天）：外電 48 + 出門前 48 = 96 次，加上讀取各 48 次；免費額度寫 1,000／天，robin-nest 自己另算。
export const SLOTS = { 0: "wire", 3: "outdoor" };
export function slotOf(ms) {
  const minute = new Date(ms + TW_MS).getUTCMinutes();
  return SLOTS[Math.floor(minute / 5) % 6] ?? null;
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
  await run.kvPut(KEYS.wire, data);
  return { wrote: true, failed, count: data.items.length };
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
  await run.kvPut(KEYS.outdoor, data); // 每次都寫（含產出時間）；App 以 fetched 超過 3 小時判「抓不到」
  return { wrote: true, sections: Object.fromEntries(names.map((k) => [k, data[k].ok ? "ok" : data[k].stale ? "kept" : "none"])) };
}

export const JOBS = { wire: runWire, outdoor: runOutdoor };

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
