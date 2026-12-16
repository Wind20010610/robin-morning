// robin-feed（scripts/feed-worker.js）：假的 fetch（回放 Cloudflare 臺北機房 12-16 的探測本文樣本）、假的 KV，不連網。
// 跑法：~/.bun/bin/bun scripts/feed_worker.test.mjs [探測檔.json]
//   樣本在 scripts/feed/fixtures/probe-min.json（探測本文裁小，外電每家 3–5 則）；時鐘固定在探測當下。
//
// 每天的 KV 寫入估算（免費額度：寫 1,000／天、讀 100,000／天；robin-nest 自己另算）：
//   外電每半小時 1 次寫（:00、:30）＝48；出門前每半小時 1 次寫（:15、:45）＝48；合計 96 寫／天，約 10%。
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
  const count = { wire: 0, outdoor: 0, none: 0 };
  for (let i = 0; i < 288; i++) { const j = F.slotOf(t0 + i * 300e3); count[j ?? "none"]++; }
  ok(count.wire === 48 && count.outdoor === 48 && count.none === 192, "一天 288 格：外電 48、出門前 48");
  ok(F.slotOf(t0) === "wire" && F.slotOf(t0 + 30 * 60e3) === "wire" && F.slotOf(t0 + 15 * 60e3) === "outdoor" && F.slotOf(t0 + 45 * 60e3) === "outdoor", ":00/:30 外電、:15/:45 出門前");
  ok(F.slotOf(t0 + 5 * 60e3) === null && F.slotOf(t0 + 20 * 60e3) === null, "其他格不做事");
  // runSlot 一次只做一件，且不做的格零子請求
  const s = kv(); const log = [];
  ok((await F.runSlot(s.NEST ? s : { NEST: s }, t0 + 5 * 60e3, fakeFetch({}, log))) === null && log.length === 0, "空格不抓不寫");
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
  await F.default.scheduled({ scheduledTime: Date.UTC(2026, 11, 16, 0, 5) - 8 * 3600e3 }, { NEST: s.NEST }, { waitUntil: (p) => ps.push(p) });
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
say(`feed_worker.test: ${pass} 過、${fail} 沒過`);
process.exit(fail ? 1 : 0);
