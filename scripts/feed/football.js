// 足球原稿（舊 scripts/football.py 的 read()）：BBC Sport 與世界體育報（巴薩）兩個 RSS，抽出條目、濾掉直播頁，
// 形狀照舊程式送給模型前的樣子：{src, title, desc, url, time}。翻譯在 robin-nest（scripts/nest-ai.js），這裡不碰 AI。
// 與外電 readFeed 三處不同（舊程式原樣）：去重用網址、desc 是 clean 過的全文（不是第一句）、不套繁體用詞表。
import { itemsOf } from "./rss.js";
import { isoTW } from "./util.js";
import { clean, WINDOW_MS } from "./wire.js";

// [顯示名, feed, 取最新幾則]
export const FB_SOURCES = [
  ["BBC", "https://feeds.bbci.co.uk/sport/football/rss.xml", 6],
  ["世界體育報", "https://www.mundodeportivo.com/rss/futbol/fc-barcelona.xml", 6],
];
export const FB_MAX = 12;
// 整字比對：Liverpool 不是 live。直播頁換標題後網址不變（舊程式 2026-11-26 的教訓），所以網址也要濾。
const LIVE = /\b(?:en directo|en vivo|minuto a minuto|live)\b/i;
const LIVE_URL = /\/live\/|[/-](?:directo|en-vivo|minuto-a-minuto)(?=[/.-]|$)/i;

// 一個來源的 feed 本文 → 窗口內（26 小時）的全部條目，新到舊。取前幾則由呼叫端做（窗口全表要留給 tried 修剪用）。
export function readFootball(xml, name, now) {
  const got = [], seen = new Set();
  for (const it of itemsOf(xml)) {
    const t = clean(it.title), d = Date.parse(it.date), link = it.link;
    if (!t || !link.startsWith("https://") || Number.isNaN(d) || now - d > WINDOW_MS || d - now > 3600e3) continue;
    if (LIVE.test(t) || LIVE_URL.test(link) || seen.has(link)) continue;
    seen.add(link);
    got.push({ src: name, title: t, desc: clean(it.description), url: link, time: isoTW(d), _ms: d });
  }
  got.sort((a, b) => b._ms - a._ms);
  return got.map(({ _ms, ...r }) => r);
}
