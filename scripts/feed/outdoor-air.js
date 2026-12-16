// 出門前・空氣：臺灣大道（142）單站。檔名小時＝資料小時−1；沒出時回 200 的 HTML "Oops" 頁。
import { SLASHED, whenTW, isoTW, TW_MS } from "./util.js";

export const AIR_URL = (sid, stamp) => `https://airtw.moenv.gov.tw/json/airlist/airlist_${sid}_${stamp}.json`;
const BANDS = [[50, "良好"], [100, "普通"], [150, "對敏感族群不健康"], [200, "對所有族群不健康"], [300, "非常不健康"]];

export function number(v) {
  const s = String(v ?? "").trim();
  return /^\d+(\.\d+)?$/.test(s) ? Math.round(parseFloat(s)) : null;
}
export function aqiLevel(aqi) {
  if (aqi == null) return null;
  for (const [top, w] of BANDS) if (aqi <= top) return w;
  return "危害";
}
// 站檔本文 → 欄位合併後的物件；非站檔 JSON 回 null
export function parseAirlist(text) {
  let rows;
  try { rows = JSON.parse(text.replace(/^﻿/, "")); } catch { return null; }
  if (!Array.isArray(rows)) return null;
  const f = {};
  for (const r of rows) if (r && typeof r === "object" && !Array.isArray(r)) Object.assign(f, r);
  return "AQI" in f || "date" in f ? f : null;
}
export function station(sid, name, f, hourMs) {
  const aqi = number(f.AQI);
  const t = whenTW(f.date, SLASHED) ?? hourMs;
  const type = [...new Set(String(f.sitetype ?? "").split("/").map((p) => p.trim()).filter(Boolean))].join("/") || null;
  return { id: sid, name, type, aqi, level: aqiLevel(aqi), time: isoTW(t) };
}
export function parseAir(text, nowMs = Date.now()) {
  const f = parseAirlist(text);
  return f && station(142, "臺灣大道", f, Math.floor((nowMs + TW_MS) / 3600e3) * 3600e3 - TW_MS);
}
