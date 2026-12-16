// robin-feed（scripts/feed-worker.js）：假的 fetch（回放 Cloudflare 臺北機房 12-16 的探測本文樣本）、假的 KV，不連網。
// 跑法：~/.bun/bin/bun scripts/feed_worker.test.mjs [探測檔.json]
//   樣本在 scripts/feed/fixtures/probe-min.json（探測本文裁小，外電每家 3–5 則）；時鐘固定在探測當下。
//
// 每天的 KV 寫入估算（免費額度：寫 1,000／天、讀 100,000／天；robin-nest 自己另算）：
//   外電每半小時 1 次寫（:00、:30）＝48；足球原稿（:05、:35）內容有變才寫，至多 48；出門前每半小時 1 次寫（:15、:45）＝48；合計至多 144 寫／天。
//   足球原稿每次子請求：2 抓＋KV 讀寫 2＝4（遇防火牆各再重試 1 次，至多 6）。
//   讀：每次執行各 1 次＝96／天。子請求每次：外電 4 來源 + KV 讀寫 2 ＝ 6；出門前 空氣 1–4 + CWA 3–4 + DGPA 1 + KV 2 ＝ 7–11
//   （CWA 失敗改走 NCDR 再 +1；遇防火牆各再重試 1 次），都遠低於 50。
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as F from "./feed-worker.js";
import { outdoorLines } from "../assets/outdoor.js";

const PROBE = process.argv[2] || fileURLToPath(new URL("./feed/fixtures/probe-min.json", import.meta.url));
const probe = JSON.parse(readFileSync(PROBE, "utf8"));
const NOW = Date.parse(probe.generatedAt);
const bodies = new Map(probe.results.map((r) => [r.url, r]));

const say = console.log.bind(console);
let pass = 0, fail = 0;
const ok = (c, name) => { if (c) pass++; else { fail++; say("沒過：" + name); } };

// 假 fetch：照網址回放探測本文；over 可蓋掉個別網址：{ 子字串: {status, body} | "throw" }；log 記每一次呼叫
function fakeFetch(over = {}, log = []) {
  return async (url) => {
    log.push(url);
    for (const [k, v] of Object.entries(over)) {
      if (!url.includes(k)) continue;
      if (v === "throw") throw new Error("network down");
      if (typeof v === "function") { const r = v(log.filter((u) => u.includes(k)).length); if (r) return new Response(r.body ?? "", { status: r.status, headers: r.headers }); continue; }
      return new Response(v.body ?? "", { status: v.status, headers: v.headers });
    }
    const r = bodies.get(url);
    if (!r) return new Response("not in probe: " + url, { status: 404 });
    return new Response(r.body, { status: r.status, headers: r.lastModified ? { "last-modified": r.lastModified } : {} });
  };
}
function kv(init = {}, { failGet = false } = {}) {
  const m = new Map(Object.entries(init).map(([k, v]) => [k, JSON.stringify(v)])), puts = [];
  return { m, puts, NEST: {
    async get(k, t) { if (failGet) throw new Error("KV down"); const v = m.get(k); return v == null ? null : t === "json" ? JSON.parse(v) : v; },
    async put(k, v) { puts.push(k); m.set(k, v); },
  } };
}
const saved = () => {}; console.error = saved; console.log = saved; // 工作程式的記錄不印
const run = (store, over, now = NOW) => { const log = []; const r = F.makeRun(store.NEST ? store : { NEST: store }, now, fakeFetch(over, log)); r.log = log; return r; };
const keys = (o) => Object.keys(o).join(",");

// ---- 輪流排程 ----
{
  const t0 = Date.UTC(2026, 11, 16, 0, 0) - 8 * 3600e3; // 台灣 00:00
  const count = { wire: 0, fb_raw: 0, outdoor: 0, none: 0 };
  for (let i = 0; i < 288; i++) { const j = F.slotOf(t0 + i * 300e3); count[j ?? "none"]++; }
  ok(count.wire === 48 && count.fb_raw === 48 && count.outdoor === 48 && count.none === 144, "一天 288 格：外電 48、足球原稿 48、出門前 48");
  ok(F.slotOf(t0) === "wire" && F.slotOf(t0 + 30 * 60e3) === "wire" && F.slotOf(t0 + 15 * 60e3) === "outdoor" && F.slotOf(t0 + 45 * 60e3) === "outdoor", ":00/:30 外電、:15/:45 出門前");
  ok(F.slotOf(t0 + 5 * 60e3) === "fb_raw" && F.slotOf(t0 + 35 * 60e3) === "fb_raw", ":05/:35 足球原稿（早於 robin-nest 的 :12/:42 AI 那一輪）");
  ok(F.slotOf(t0 + 10 * 60e3) === null && F.slotOf(t0 + 20 * 60e3) === null, "其他格不做事");
  // runSlot 一次只做一件，且不做的格零子請求
  const s = kv(); const log = [];
  ok((await F.runSlot(s.NEST ? s : { NEST: s }, t0 + 10 * 60e3, fakeFetch({}, log))) === null && log.length === 0, "空格不抓不寫");
  const r = await F.runSlot(s, NOW - (((NOW + 8 * 3600e3) / 60e3) % 30) * 60e3 + 0, fakeFetch({}, log)); // 對齊到半點
  ok(r && r.job === "wire", "對齊半點 → 外電");
}

// ---- 外電 ----
let wire1;
{
  const s = kv(), r = run(s);
  const res = await F.runWire(r);
  const d = JSON.parse(s.m.get("feed:wire"));
  wire1 = d;
  ok(res.wrote && s.puts.join() === "feed:wire", "只寫 feed:wire 一次");
  ok(keys(d) === "updated,items" && /^\d{4}-\d{2}-\d{2}T\d{2}:(00|30)\+08:00$/.test(d.updated), "外電：updated 為半點整、形狀 {updated,items}");
  ok(d.items.length <= 12 && d.items.length > 0, "外電：最多 12 則");
  ok(d.items.every((i) => keys(i) === "src,title,lead,url,time,came" && i.url.startsWith("https://")), "外電：每則欄位 src,title,lead,url,time,came");
  const per = {}; for (const i of d.items) per[i.src] = (per[i.src] || 0) + 1;
  ok(per["中央社"] <= 5 && (per["BBC"] || 0) <= 2 && (per["法廣"] || 0) <= 2, "外電：各家則數上限 5/2/2");
  ok(d.items.every((i) => NOW - Date.parse(i.time) <= 26 * 3600e3), "外電：26 小時窗");
  ok(new Set(d.items.map((i) => i.title.replace(/[^\p{L}\p{N}_]/gu, "").slice(0, 14))).size === d.items.length, "外電：標題前 14 字不重複");
  ok(d.items.every((i, k) => k === 0 || d.items[k - 1].time >= i.time), "外電：新到舊");
  ok(d.items.every((i) => i.came === d.updated), "外電：新稿 came＝當半點");
  ok(!d.items.some((i) => i.src === "德國之聲"), "外電：輸出裡沒有德國之聲");
  ok(d.items.every((i) => ["中央社", "BBC", "法廣"].includes(i.src)), "外電：來源只有中央社、BBC、法廣");
  ok(!d.items.some((i) => /[特朗普]{3}|視頻|信息/.test(i.title)), "用詞表已套用（沒有 特朗普／視頻／信息）");
  ok(r.used === 5 && r.log.length === 3, `外電子請求 5（3 抓 + KV 讀寫），實際 ${r.used}`);
}
// came 保留、單一來源失敗沿用上一版
{
  const old = structuredClone(wire1);
  old.items.forEach((i) => { i.came = "2026-12-16T09:00+08:00"; });
  const s = kv({ "feed:wire": old }), r = run(s, { "feeds.bbci.co.uk/zhongwen": { status: 500 }, "rfi.fr": "throw" });
  await F.runWire(r);
  const d = JSON.parse(s.m.get("feed:wire"));
  const was = (src) => old.items.filter((i) => i.src === src).map((i) => i.url).join();
  ok(d.items.filter((i) => i.src === "BBC").map((i) => i.url).join() === was("BBC") && was("BBC") !== "", "BBC 失敗：沿用上一版的 BBC 稿");
  ok(d.items.filter((i) => i.src === "法廣").length === old.items.filter((i) => i.src === "法廣").length && was("法廣") !== "", "法廣連線失敗：沿用上一版");
  ok(d.items.every((i) => i.came === "2026-12-16T09:00+08:00"), "同一則 came 不變");
  ok(d.items.filter((i) => i.src === "中央社").length > 0, "其餘來源照常更新");
}
{ // 超過時窗的上一版稿不再沿用
  const old = structuredClone(wire1);
  old.items.forEach((i) => { if (i.src === "BBC") i.time = "2026-12-14T08:00+08:00"; });
  const s = kv({ "feed:wire": old }); await F.runWire(run(s, { "feeds.bbci.co.uk/zhongwen": { status: 500 } }));
  ok(!JSON.parse(s.m.get("feed:wire")).items.some((i) => i.src === "BBC"), "過了 26 小時窗的舊稿不沿用");
}
{ // 全部失敗：不寫；上一版原樣；回應是錯誤頁也算失敗
  const s = kv({ "feed:wire": wire1 });
  await F.runWire(run(s, { "feedburner": "throw", "rfi.fr": { status: 200, body: "<html>Oops</html>" }, "bbci.co.uk/zhongwen": { status: 503 } }));
  const s2 = kv(); const res2 = await F.runWire(run(s2, { "feedburner": "throw", "bbci.co.uk/zhongwen": "throw", "rfi.fr": "throw" }));
  ok(res2.wrote === false && s2.puts.length === 0, "全部失敗且無上一版：不寫入、不覆蓋成空的");
}
{ // KV 讀不到：整次中止，不寫
  const s = kv({}, { failGet: true }); let threw = false;
  try { await F.runWire(run(s)); } catch { threw = true; }
  ok(threw && s.puts.length === 0, "KV 讀取失敗：中止、不覆蓋");
}

// ---- 出門前 ----
let out1;
{
  const s = kv(), r = run(s);
  const res = await F.runOutdoor(r);
  const d = JSON.parse(s.m.get("feed:outdoor"));
  out1 = d;
  ok(res.wrote && s.puts.join() === "feed:outdoor", "只寫 feed:outdoor 一次");
  ok(keys(d) === "updated,air,alerts,closure", "出門前：頂層 updated,air,alerts,closure");
  ok(keys(d.air) === "ok,fetched,source,stations" && d.air.ok && d.air.stations.length === 1, "空氣：只有臺灣大道一站");
  ok(keys(d.air.stations[0]) === "id,name,type,aqi,level,time" && d.air.stations[0].name === "臺灣大道" && d.air.stations[0].id === 142, "空氣：站欄位照舊");
  ok(keys(d.alerts) === "ok,fetched,source,modified,items" && d.alerts.source === "中央氣象署", "特報：欄位 ok,fetched,source,modified,items");
  ok(d.alerts.items.every((i) => keys(i) === "name,level,code,areas,whole,issued,validto"), "特報：每筆欄位照舊");
  ok(keys(d.closure) === "ok,fetched,source,date,updated,taichung" && d.closure.date === "2026-12-16", "停班停課：欄位照舊");
  ok(r.used === 8 && r.log.length === 6, `出門前子請求 8（6 抓 + KV 讀寫），實際 ${r.used}`);
  // App 實際讀得懂：outdoor.js 的 outdoorLines
  const L = outdoorLines(d, "臺灣大道", NOW);
  ok(L.air.state === "data" && L.alerts.state !== "fail" && L.closure.state !== "fail", "App outdoorLines：三部分都不是「抓不到」");
  ok(outdoorLines(d, "臺灣大道", NOW + 3.5 * 3600e3).air.state === "fail", "超過 3 小時 App 判抓不到");
}
{ // 空氣：最新一小時還沒出（404／Oops）→ 往前一小時
  const urls = probe.results.filter((r) => r.name.startsWith("air_142_back")).map((r) => r.url);
  const s = kv(), r = run(s, { [urls[0]]: { status: 200, body: "<html>Oops</html>" } });
  await F.runOutdoor(r);
  const d = JSON.parse(s.m.get("feed:outdoor"));
  ok(d.air.ok && r.log.filter((u) => u.includes("airlist")).length === 2, "空氣：Oops 頁往前一小時再抓（共 2 次）");
  const s2 = kv(), r2 = run(s2, { airlist: { status: 404 } });
  await F.runOutdoor(r2);
  ok(r2.log.filter((u) => u.includes("airlist")).length === 4 && !JSON.parse(s2.m.get("feed:outdoor")).air.ok, "空氣：連 4 小時都沒有 → 這區塊讀不到（最多 4 次請求）");
}
{ // 單一區塊失敗：沿用上一版並標 stale；沒有上一版就 {ok:false,fetched:null}
  const s = kv({ "feed:outdoor": out1 }), r = run(s, { "dgpa.gov.tw": "throw", airlist: { status: 500 } });
  await F.runOutdoor(r);
  const d = JSON.parse(s.m.get("feed:outdoor"));
  ok(d.closure.ok === false && d.closure.stale === true && d.closure.fetched === out1.closure.fetched, "停班停課失敗：沿用上一版、標 stale");
  ok(d.air.stale === true && d.air.stations[0].aqi === out1.air.stations[0].aqi, "空氣失敗：沿用上一版、標 stale");
  ok(d.alerts.ok === true, "特報不受影響");
  const s2 = kv(); await F.runOutdoor(run(s2, { "dgpa.gov.tw": { status: 500 } }));
  const e = JSON.parse(s2.m.get("feed:outdoor")).closure;
  ok(keys(e) === "ok,fetched" && e.ok === false && e.fetched === null, "無上一版：{ok:false,fetched:null}");
  ok(outdoorLines(JSON.parse(s.m.get("feed:outdoor")), "臺灣大道", NOW + 1 * 3600e3).closure.state !== "fail", "App：stale 區塊 3 小時內仍可用");
}
{ // 氣象署失敗（檔案太舊）→ 改走民生示警平台
  const s = kv(), old = "Wed, 16 Dec 2026 02:00:00 GMT";
  const r = run(s, { "Warning_Taiwan.js": { status: 200, body: "var WarnTown={};", headers: { "last-modified": old } } });
  await F.runOutdoor(r);
  const d = JSON.parse(s.m.get("feed:outdoor"));
  ok(d.alerts.ok && d.alerts.source === "民生示警平台" && keys(d.alerts) === "ok,fetched,source,items", "CWA 檔過舊 → 改走 NCDR");
  ok(r.log.some((u) => u.includes("ncdr")), "有去抓 NCDR");
}
{ // 防火牆 403 重試一次
  const s = kv(), r = run(s, { "dgpa.gov.tw": (n) => (n === 1 ? { status: 403, body: "Request Rejected" } : null) });
  const t0 = Date.now(); await F.runOutdoor(r);
  ok(JSON.parse(s.m.get("feed:outdoor")).closure.ok && r.log.filter((u) => u.includes("dgpa")).length === 2 && Date.now() - t0 >= 900 && r.used === 9, "403 擋：隔 1 秒重試一次並計入子請求");
}
{ // 子請求上限：第 49 次起丟錯
  const r = F.makeRun({ NEST: kv().NEST }, NOW, fakeFetch()); let n = 0, err = null;
  try { for (; n < 60; n++) await r.get("https://example.invalid/" + n); } catch (e) { err = e; }
  ok(n === 48 && err && /子請求/.test(err.message), "子請求第 49 次丟錯（上限 48）");
}
{ // 預設匯出：scheduled 走 ctx.waitUntil；不做事的格不碰 KV
  const s = kv(); const ps = [];
  await F.default.scheduled({ scheduledTime: Date.UTC(2026, 11, 16, 0, 10) - 8 * 3600e3 }, { NEST: s.NEST }, { waitUntil: (p) => ps.push(p) });
  await Promise.all(ps);
  ok(ps.length === 1 && s.puts.length === 0, "scheduled：空格什麼都不寫");
}

// ---- 上一版裡已拿掉的來源（德國之聲）：不沿用、不寫回 ----
{
  const old = structuredClone(wire1);
  old.items.push({ src: "德國之聲", title: "舊稿", lead: "", url: "https://www.dw.com/zh/x", time: "2026-12-16T17:00+08:00", came: "2026-12-16T17:00+08:00" });
  const s = kv({ "feed:wire": old }); await F.runWire(run(s, { "feeds.bbci.co.uk/zhongwen": { status: 500 } }));
  const d = JSON.parse(s.m.get("feed:wire"));
  ok(!d.items.some((i) => i.src === "德國之聲" || i.url.includes("dw.com")), "上一版有德國之聲的稿：這次寫入濾掉");
  ok(d.items.some((i) => i.src === "BBC"), "（其餘來源失敗時的沿用照舊）");
}

// ---- App 退回舊檔的規則：站上舊檔（service worker 可能回搬家前的舊複本）不得蓋過手上較新的資料 ----
{
  const src = readFileSync(fileURLToPath(new URL("../assets/app.js", import.meta.url)), "utf8");
  const fresherWire = new Function(src.match(/function fresherWire[^\n]*/)[0] + "; return fresherWire;")();
  ok(fresherWire({ updated: "2026-12-16T18:00+08:00" }, { updated: "2026-12-16T17:30+08:00" }) === true, "舊檔比手上新 → 用");
  ok(fresherWire({ updated: "2026-12-10T08:00+08:00" }, { updated: "2026-12-16T17:30+08:00" }) === false, "舊檔比手上舊 → 不用");
  ok(fresherWire({ updated: "2026-12-16T17:30+08:00" }, { updated: "2026-12-16T17:30+08:00" }) === false, "同時間 → 不用（不重畫、不寫回）");
  ok(fresherWire({}, { updated: "2026-12-16T17:30+08:00" }) === false, "舊檔沒有 updated → 不用");
  const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString();
  ok(fresherWire({ updated: ago(2) }, null) === true && fresherWire({ updated: ago(25) }, undefined) === true, "手上什麼都沒有、舊檔 26 小時內 → 用");
  ok(fresherWire({ updated: ago(27) }, null) === false && fresherWire({ updated: "2026-12-10T08:00+08:00" }, null) === false, "手上什麼都沒有、舊檔超過 26 小時 → 不用（當沒有外電）");
  ok(fresherWire({}, null) === false && fresherWire({ updated: ago(2) }, {}) === true, "舊檔沒有 updated → 不用；手上的資料沒有 updated 視同沒有");
  ok(src.includes("feed.catch(() => getJSON(\"content/wire.json\", { fresh: true }).then((f) => { if (!fresherWire(f, lastWire))"), "fillWire 退回檔經過 fresherWire");
}
{ // 內容沒變且上次寫入不到 60 分鐘：不寫；滿 60 分鐘才補寫一次（外電、出門前）
  const half = (ms) => Math.floor((ms + 8 * 3600e3) / 1800e3) * 1800e3 - 8 * 3600e3;
  for (const [name, fn] of [["外電", F.runWire], ["出門前", F.runOutdoor]]) {
    const s = kv(), t0 = half(NOW); await fn(run(s, {}, t0)); const n0 = s.puts.length;
    await fn(run(s, {}, t0 + 15 * 60e3)); await fn(run(s, {}, t0 + 30 * 60e3));
    ok(n0 === 1 && s.puts.length === 1, `${name}：內容沒變、不到 60 分鐘：不再寫`);
    await fn(run(s, {}, t0 + 60 * 60e3)); ok(s.puts.length === 2, `${name}：滿 60 分鐘補寫一次（fetched／updated 更新）`);
  }
}
{ // 號外帶與足球分頁改讀 Worker（app.js extraFeeds、fillWire 的足球段）
  const src = readFileSync(fileURLToPath(new URL("../assets/app.js", import.meta.url)), "utf8");
  const body = src.match(/function extraFeeds[\s\S]*?\n}\n/)[0];
  let stored = null;
  const mk = (S, getJSON, fetchFn) => new Function("getJSON", "within", "S", "fetch", "store", body + "; return extraFeeds;")(getJSON, () => ({}), S, fetchFn, { get: () => stored });
  const resp = (v, status = 200) => async (url) => { const x = v[Object.keys(v).find((k) => String(url).endsWith(k))]; if (x === undefined || x === "down") throw new Error("down"); return new Response(JSON.stringify(x), { status }); };
  const news = { updated: "n", items: [{ id: "news:1", kind: "news", title: "甲" }] }, barca = { updated: "b", items: [{ id: "barca:1", kind: "barca", title: "乙" }], trikot: { read: true, matches: [1] } };
  const file = { updated: "f", items: [{ id: "old", kind: "news", title: "舊" }] };
  const cfg = { nest: { api: "https://nest.example" } };
  let calls = []; const gj = (v) => async (u) => { calls.push(u); return v; };
  let x = await mk({}, gj(file), resp({ "/feed/extra_news": news, "/feed/extra_barca": barca }))(Promise.resolve(cfg));
  ok(x.items.map((i) => i.id).join() === "news:1,barca:1" && x.trikot.read === true && calls[0] === "content/extra.json", "兩邊都讀到：items 接起來、球衣取 extra_barca 的；舊檔一開始就發");
  x = await mk({}, gj(file), resp({ "/feed/extra_news": news, "/feed/extra_barca": { error: "no data yet" } }))(Promise.resolve(cfg));
  ok(x.items.length === 1 && x.items[0].id === "news:1" && x.trikot === undefined, "extra_barca 還沒有值（404 形狀）：只用 extra_news，不穿球衣");
  x = await mk({}, gj(file), resp({ "/feed/extra_news": news, "/feed/extra_barca": { trikot: { read: true, matches: [] } } }))(Promise.resolve(cfg));
  ok(x.items.length === 1 && x.trikot.read === true, "extra_barca 只有 trikot（沒有 items）：球衣照用、items 只有新聞");
  x = await mk({}, gj(file), async (u) => (String(u).endsWith("extra_barca") ? new Response("{}", { status: 404 }) : new Response(JSON.stringify({ updated: "n", items: [] }), { status: 200 })))(Promise.resolve(cfg));
  ok(Array.isArray(x.items) && x.items.length === 0, "extra_news 答了空清單：算答覆，不退回舊檔");
  x = await mk({}, gj(file), resp({ "/feed/extra_news": "down", "/feed/extra_barca": "down" }))(Promise.resolve(cfg));
  ok(x === file, "兩邊都讀不到：退回 content/extra.json");
  x = await mk({}, gj(null), resp({ "/feed/extra_news": "down", "/feed/extra_barca": "down" }))(Promise.resolve(cfg));
  ok(x === null, "兩邊與舊檔都讀不到：沒有東西（不當錯誤）");
  x = await mk({}, gj(file), resp({ "/feed/extra_news": { items: "x" }, "/feed/extra_barca": [] }))(Promise.resolve(cfg));
  ok(x === file, "形狀不對的回答不算答覆");
  let late; const cfgLate = new Promise((r) => { late = r; }); const pending = mk({}, gj(file), resp({ "/feed/extra_news": news, "/feed/extra_barca": barca }))(cfgLate);
  setTimeout(() => late(cfg), 30); x = await pending; ok(x.items.length === 2, "冷啟動時 config 還沒回來：等它（地址從 cfgP 來），不是直接走退路");
  stored = cfg.nest.api; const never = new Promise(() => {});
  x = await Promise.race([mk({}, gj(file), resp({ "/feed/extra_news": news, "/feed/extra_barca": barca }))(never), new Promise((r) => setTimeout(() => r("waited"), 300))]);
  ok(x !== "waited" && x.items.length === 2, "上次記下 Worker 位址：與 config 同時發出，config 還沒回來也不用等它"); stored = null;
  x = await mk({ cfg }, gj(file), resp({ "/feed/extra_news": news, "/feed/extra_barca": barca }))(undefined); ok(x.items.length === 2, "沒傳 cfgP（重畫時）：用 S.cfg 的地址");
  x = await mk({}, gj(file), resp({}))(Promise.reject(new Error("cfg down"))); ok(x === file, "config 讀不到又沒有 S.cfg：退回舊檔");
  ok(/const loadExtra = \(cfgP\) => Promise\.race\(\[\n  extraFeeds\(cfgP\)/.test(src) && src.includes("const EXTRA_WAIT = 5000;") && src.includes("loadExtra(cfgP), //"), "loadExtra：仍在同一個 5 秒 race 裡、loadData 把 config 的 promise 傳進去");
  ok(src.includes("fetch(`${S.cfg.nest.api}/feed/football`, { cache: \"no-cache\", ...within(4000) })") && src.includes("fbFeed.catch(() => getJSON(\"content/football.json\", { fresh: true }).then((f) => { if (!fresherWire(f, lastFb))"), "足球分頁：先讀 /feed/football，退回舊檔要過 fresherWire");
  ok(src.includes('.then((f) => { if (!Array.isArray(f?.items)) throw new Error("shape"); return f; })'), "足球：items 是陣列（含空的）就算答覆");
}
{ // outdoor.js 的 fetchOutdoor：真的匯入，換掉 fetch
  const O = await import("../assets/outdoor.js");
  const realFetch = globalThis.fetch;
  const shaped = (updated) => ({ updated, air: { ok: true }, alerts: { ok: true }, closure: { ok: true } });
  const answer = (map) => async (url) => { const v = map[Object.keys(map).find((k) => String(url).includes(k))]; if (v === undefined || v === "down") throw new Error("down"); return new Response(JSON.stringify(v.body ?? v), { status: v.status ?? 200 }); };
  O.setOutdoorFeed("https://nest.example/");
  globalThis.fetch = answer({ "/feed/outdoor": shaped("2026-12-16T18:00+08:00") });
  ok((await O.fetchOutdoor()).updated === "2026-12-16T18:00+08:00", "Worker 有答覆 → 用");
  globalThis.fetch = answer({ "/feed/outdoor": {}, "content/outdoor.json": shaped("2026-12-10T08:00+08:00") });
  ok((await O.fetchOutdoor()).updated === "2026-12-16T18:00+08:00", "Worker 回 {}（形狀不對）→ 讀舊檔，但舊檔比手上舊 → 仍用手上的");
  globalThis.fetch = answer({ "/feed/outdoor": { status: 200, body: [] }, "content/outdoor.json": shaped("2026-12-17T08:00+08:00") });
  ok((await O.fetchOutdoor()).updated === "2026-12-17T08:00+08:00", "Worker 回空陣列 → 讀舊檔；舊檔較新 → 用舊檔");
  globalThis.fetch = answer({ "/feed/outdoor": "down", "content/outdoor.json": "down" });
  ok((await O.fetchOutdoor()).updated === "2026-12-16T18:00+08:00", "兩邊都讀不到 → 手上的（App 仍以 fetched 超過 3 小時判抓不到）");
  O.setOutdoorFeed("");
  globalThis.fetch = realFetch;
}

// ---- 足球原稿（fb_raw）----
{
  const rss = (items) => `<?xml version="1.0"?><rss version="2.0"><channel><title>x</title>${items.map((i) => `<item><title>${i.t}</title><link>${i.l}</link><description>${i.d ?? ""}</description><pubDate>${new Date(i.at).toUTCString()}</pubDate></item>`).join("")}</channel></rss>`;
  const H = 3600e3, BBC = "feeds.bbci.co.uk/sport/football", MD = "mundodeportivo.com/rss/futbol";
  const bbc = [
    { t: "Liverpool beat Spurs", l: "https://www.bbc.com/sport/football/articles/a1", d: "&lt;p&gt;Liverpool won &amp; how.&lt;/p&gt; Second sentence.", at: NOW - 1 * H },
    { t: "Arsenal v Chelsea - live", l: "https://www.bbc.com/sport/football/live/x2", at: NOW - 2 * H },
    { t: "Man City v United", l: "https://www.bbc.com/sport/football/articles/live/b2", at: NOW - 2 * H },
    { t: "Old news", l: "https://www.bbc.com/sport/football/articles/old", at: NOW - 27 * H },
    { t: "Dup", l: "https://www.bbc.com/sport/football/articles/a1", at: NOW - 3 * H },
    { t: "Not https", l: "http://www.bbc.com/sport/football/articles/h", at: NOW - 3 * H },
    ...[3, 4, 5, 6, 7, 8, 9].map((k) => ({ t: "Story " + k, l: "https://www.bbc.com/sport/football/articles/s" + k, at: NOW - k * H })),
  ];
  const md = [{ t: "El Barça, en directo", l: "https://www.mundodeportivo.com/futbol/a", at: NOW - H }, { t: "Flick habla", l: "https://www.mundodeportivo.com/futbol/fc-barcelona/flick", d: "Rueda de prensa", at: NOW - 2 * H }, { t: "Partido", l: "https://www.mundodeportivo.com/futbol/fc-barcelona/partido-minuto-a-minuto-1", at: NOW - H }];
  const over = (extra = {}) => ({ [BBC]: { status: 200, body: rss(bbc) }, [MD]: { status: 200, body: rss(md) }, ...extra });
  const s = kv(), r = run(s, over());
  const res = await F.runFbRaw(r);
  const d = JSON.parse(s.m.get("feed:fb_raw"));
  ok(res.wrote && s.puts.join() === "feed:fb_raw" && r.used === 4, `足球原稿：寫 feed:fb_raw 一次，子請求 4（2 抓＋KV 讀寫），實際 ${r.used}`);
  ok(keys(d) === "updated,items,window,failed" && d.failed.length === 0, "足球原稿：形狀 {updated,items,window,failed}");
  ok(d.items.every((i) => keys(i) === "src,title,desc,url,time" && i.url.startsWith("https://")), "足球原稿：每則欄位 src,title,desc,url,time（送模型前的樣子）");
  ok(d.items.filter((i) => i.src === "BBC").length === 6 && d.items.filter((i) => i.src === "世界體育報").length === 1, "各取最新 6 則；世界體育報濾掉 en directo 與 minuto-a-minuto 網址");
  ok(d.items.some((i) => i.title === "Liverpool beat Spurs") && !d.items.some((i) => /live$/.test(i.title) || i.url.includes("/live/")), "Liverpool 不是直播頁、/live/ 的濾掉（網址也濾）");
  ok(!d.items.some((i) => i.title === "Old news" || i.title === "Dup" || i.title === "Not https"), "超過 26 小時、重複網址、非 https 都不收");
  ok(d.items.find((i) => i.title === "Liverpool beat Spurs").desc === "Liverpool won & how. Second sentence.", "desc 是 clean 過的全文（去標籤、還原實體），不是第一句");
  ok(d.items.every((i, k) => k === 0 || d.items[k - 1].time >= i.time), "新到舊");
  ok(d.window.includes("https://www.bbc.com/sport/football/articles/s9") && !d.items.some((i) => i.url.endsWith("/s9")) && !d.window.includes("https://www.bbc.com/sport/football/articles/old"), "window 是窗口內全部網址（含沒取的第 7 則以後），不含超時的");
  ok(r.log.every((u) => u.includes("bbci") || u.includes("mundodeportivo")), "只抓兩個足球 feed");
  // 內容沒變不寫
  const r2 = run(s, over()); const res2 = await F.runFbRaw(r2);
  ok(res2.wrote === false && s.puts.length === 1, "內容沒變：不再寫（只讀）");
  // 一個來源失敗：沿用上一版該來源；failed 記名
  const s3 = kv({ "feed:fb_raw": d }), r3 = run(s3, over({ [BBC]: { status: 500 } })); await F.runFbRaw(r3);
  const d3 = JSON.parse(s3.m.get("feed:fb_raw"));
  ok(d3.failed.join() === "BBC" && d3.items.filter((i) => i.src === "BBC").map((i) => i.url).join() === d.items.filter((i) => i.src === "BBC").map((i) => i.url).join(), "BBC 失敗：沿用上一版的 BBC 稿、failed 記 BBC");
  // 全部失敗：不寫
  const s4 = kv({ "feed:fb_raw": d }), r4 = run(s4, over({ [BBC]: "throw", [MD]: { status: 200, body: "<html>Oops</html>" } })); const res4 = await F.runFbRaw(r4);
  ok(res4.wrote === false && s4.puts.length === 0, "全部失敗：不寫、沿用上一版");
  const s5 = kv(); await F.runFbRaw(run(s5, { [BBC]: "throw", [MD]: "throw" })); ok(s5.puts.length === 0, "全部失敗且無上一版：不寫");
  // 兩邊都讀到但一則都沒有：寫（讓 robin-nest 知道窗口空了），第二次就不寫
  const s6 = kv(); await F.runFbRaw(run(s6, over({ [BBC]: { status: 200, body: rss([]) }, [MD]: { status: 200, body: rss([]) } }))); ok(s6.puts.length === 1 && JSON.parse(s6.m.get("feed:fb_raw")).items.length === 0, "讀到但沒有條目：寫一次空的");
  // User-Agent
  const seen = []; const r7 = F.makeRun(kv(), NOW, async (url, init) => { seen.push(init.headers["User-Agent"]); return new Response(rss([]), { status: 200 }); }); await F.runFbRaw(r7);
  ok(seen.length === 2 && seen.every((u) => u === "RobinMorningBot/1.0"), "User-Agent 用 RobinMorningBot/1.0");
  // runSlot 在 :05 做這件事
  const t5 = Date.UTC(2026, 11, 16, 0, 5) - 8 * 3600e3, s8 = kv();
  const o8 = await F.runSlot(s8, t5, async (url) => new Response(rss([]), { status: 200 })); ok(o8 && o8.job === "fb_raw", "runSlot 在 :05 做足球原稿");
}
say(`feed_worker.test: ${pass} 過、${fail} 沒過`);
process.exit(fail ? 1 : 0);
