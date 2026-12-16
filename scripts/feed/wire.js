// 外電：wire.py 的 clean / first_sentence / tw / read 移植（中央社、BBC 中文、法廣；德國之聲 12-16 社長決定不要）。
import { itemsOf } from "./rss.js";
import { unescapeHtml, isoTW } from "./util.js";

export const SOURCES = [
  ["中央社", "https://feeds.feedburner.com/rsscna/intworld", 5, ""],
  ["BBC", "https://feeds.bbci.co.uk/zhongwen/trad/rss.xml", 2, "words"],
  ["法廣", "https://www.rfi.fr/tw/rss", 2, "words"],
];
const WORDS = [
  [/特朗普（川普）/g, "川普"], [/特朗普/g, "川普"], [/普京/g, "普丁"], [/澤連斯基/g, "澤倫斯基"], [/內塔尼亞胡/g, "納坦雅胡"],
  [/意大利/g, "義大利"], [/悉尼/g, "雪梨"], [/新西蘭/g, "紐西蘭"],
  [/宇航員|航天員/g, "太空人"], [/空間站/g, "太空站"], [/首腦(?=會議|峰會|會談)/g, "領袖"],
  [/報道/g, "報導"], [/視頻/g, "影片"], [/信息(?=技術|安全|科技|產業)/g, "資訊"], [/信息/g, "訊息"],
  [/(?<![人際關係社交])網絡/g, "網路"], [/軟件/g, "軟體"], [/互聯網/g, "網際網路"], [/人工智能/g, "人工智慧"], [/服務器/g, "伺服器"],
  [/導彈/g, "飛彈"], [/短信/g, "簡訊"], [/出租車/g, "計程車"],
  [/製裁/g, "制裁"],
];
export const MAX_ITEMS = 12, WINDOW_MS = 26 * 3600e3, LEAD_MAX = 70;
const NON_WORD = /[^\p{L}\p{N}_]/gu;
const QMAP = { "“": "「", "”": "」", "‘": "『", "’": "』" };

export function quotes(s) {
  const n = Math.floor((s.split('"').length - 1) / 2) * 2;
  let out = "", opening = true, k = 0;
  for (const ch of s) {
    if (ch === '"' && k < n) { out += opening ? "「" : "」"; opening = !opening; k++; } else out += ch;
  }
  return out.replace(/[“”‘’]/g, (c) => QMAP[c]);
}
export function balanced(s) {
  for (const [o, c] of [["「", "」"], ["『", "』"]]) if (s.split(o).length > s.split(c).length) s += c;
  return s;
}
export function clean(s) {
  s = unescapeHtml((s || "").replace(/<[^>]+>/g, ""));
  return quotes(s.replace(/\s+/g, " ").trim());
}
export function firstSentence(s) {
  s = clean(s).replace(/^（中央社[^）]*）/, "");
  const m = /^(.+?[。！？][」』）]*)/.exec(s);
  if (m) s = m[1];
  if (s.length > LEAD_MAX) s = s.slice(0, LEAD_MAX - 1).replace(/[，、；：「『]+$/, "") + "…";
  return balanced(s);
}
export function tw(s, how) {
  if (!how) return s;
  for (const [rx, b] of WORDS) s = s.replace(rx, b);
  return s.replaceAll("臺", "台");
}

// 一個來源的 feed 本文 → 該來源取 take 則（已套用詞）。now 為毫秒。
export function readFeed(xml, { name, take, how }, now) {
  const got = [], seen = new Set();
  for (const it of itemsOf(xml)) {
    const t = clean(it.title), d = Date.parse(it.date);
    if (!t || !it.link.startsWith("https://") || Number.isNaN(d) || now - d > WINDOW_MS || d - now > 3600e3) continue;
    const key = t.replace(NON_WORD, "");
    if (seen.has(key)) continue;
    seen.add(key);
    const lead = firstSentence(it.description);
    got.push({ src: name, title: tw(t, how), lead: lead ? tw(lead, how) : "", url: it.link, time: isoTW(d), _ms: d });
  }
  got.sort((a, b) => b._ms - a._ms);
  return got.slice(0, take).map(({ _ms, ...r }) => r);
}

// 多來源合併去重（標題前 14 字）、取前 MAX_ITEMS
export function merge(lists) {
  const keys = new Set(), out = [];
  for (const i of lists.flat().sort((a, b) => (a.time < b.time ? 1 : a.time > b.time ? -1 : 0))) {
    const k = [...i.title.replace(NON_WORD, "")].slice(0, 14).join("");
    if (keys.has(k)) continue;
    keys.add(k); out.push(i);
  }
  return out.slice(0, MAX_ITEMS);
}
