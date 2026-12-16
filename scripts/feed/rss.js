// RSS 2.0 / RSS 1.0(RDF) 共用抽取器（Worker 沒有 DOMParser）：回 [{title, link, description, date}]。
// 對應 wire.py items_of：欄位取第一個同名子元素；date = pubDate 或 dc:date。
import { unescapeHtml } from "./util.js";

const ITEM = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
const FIELD = /<(?:[\w.-]+:)?(title|link|description|pubDate|date)\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:[\w.-]+:)?\1>)/gi;
const CDATA = /<!\[CDATA\[([\s\S]*?)\]\]>/g;

// XML 層：CDATA 原樣，其餘做 XML 實體還原（同 ElementTree 的 .text）
function xmlText(raw) {
  if (raw == null) return "";
  let out = "", last = 0, m;
  CDATA.lastIndex = 0;
  while ((m = CDATA.exec(raw))) {
    out += xmlUnescape(raw.slice(last, m.index)) + m[1];
    last = m.index + m[0].length;
  }
  return out + xmlUnescape(raw.slice(last));
}
function xmlUnescape(s) {
  return s.includes("&") ? s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m) => unescapeHtml(m)) : s;
}

export function itemsOf(xml) {
  const out = [];
  let im;
  ITEM.lastIndex = 0;
  while ((im = ITEM.exec(xml))) {
    const f = {};
    let fm;
    FIELD.lastIndex = 0;
    while ((fm = FIELD.exec(im[1]))) {
      const k = fm[1]; // 同名只取第一個；date 的來源：pubDate 優先，否則 dc:date
      if (f[k] === undefined) f[k] = xmlText(fm[2]);
    }
    f.date = f.pubDate || f.date || "";
    out.push({ title: f.title ?? "", link: (f.link ?? "").trim(), description: f.description ?? "", date: f.date ?? "" });
  }
  return out;
}
