// 出門前・天氣特報：中央氣象署 .js（變數字面量）。js_to_json 為 outdoor.py 逐字元轉換器的忠實移植（量 CPU 用），
// jsVarsFast 是備案（針對 `var X = {...}` 用括號配對後直接 JSON.parse，單引號少時更快）。
export const COUNTY = "66";
const TOWNS = {
  "6600100": "中區", "6600200": "東區", "6600300": "南區", "6600400": "西區", "6600500": "北區", "6600600": "西屯區",
  "6600700": "南屯區", "6600800": "北屯區", "6600900": "豐原區", "6601000": "東勢區", "6601100": "大甲區", "6601200": "清水區",
  "6601300": "沙鹿區", "6601400": "梧棲區", "6601500": "后里區", "6601600": "神岡區", "6601700": "潭子區", "6601800": "大雅區",
  "6601900": "新社區", "6602000": "石岡區", "6602100": "外埔區", "6602200": "大安區", "6602300": "烏日區", "6602400": "大肚區",
  "6602500": "龍井區", "6602600": "霧峰區", "6602700": "太平區", "6602800": "大里區", "6602900": "和平區",
};
const TOWN_ORDER = Object.fromEntries(Object.values(TOWNS).map((n, i) => [n, i]));
const CWA_KEPT = ["W21", "W23", "W25", "W26", "W27", "W28", "W29"];
const CWA_NAMES = { W21: "颱風警報", W23: "熱帶性低氣壓特報", W25: "陸上強風特報", W27: "濃霧特報", W28: "低溫特報", W29: "高溫資訊" };
const RAIN = { 1: "大雨", 2: "豪雨", 3: "大豪雨", 4: "超大豪雨" };
const LIGHTS = { 1: "黃色", 2: "橙色", 3: "紅色" };
const LIGHTED = ["W25", "W28", "W29"];
import { SLASHED, stampTW } from "./util.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);

export function jsToJson(text) {
  const out = [];
  let i = 0;
  const n = text.length;
  while (i < n) {
    const c = text[i];
    if (c === "'" || c === '"') {
      let j = i + 1, buf = "";
      while (j < n && text[j] !== c) {
        if (text[j] === "\\" && j + 1 < n) {
          const e = text[j + 1];
          if (e === "u" && /^[0-9a-fA-F]{4}$/.test(text.slice(j + 2, j + 6))) {
            buf += String.fromCharCode(parseInt(text.slice(j + 2, j + 6), 16)); j += 6; continue;
          }
          buf += e === "n" ? "\n" : e === "t" ? "\t" : e === "r" ? "\r" : e;
          j += 2;
        } else { buf += text[j]; j++; }
      }
      out.push(JSON.stringify(buf));
      i = j + 1;
    } else if (c === "/" && text[i + 1] === "/") {
      const j = text.indexOf("\n", i); i = j < 0 ? n : j;
    } else if (c === "/" && text[i + 1] === "*") {
      const j = text.indexOf("*/", i + 2); i = j < 0 ? n : j + 2;
    } else if (c === "}" || c === "]") {
      while (out.length && /^\s+$/.test(out[out.length - 1])) out.pop();
      if (out.length && out[out.length - 1] === ",") out.pop();
      out.push(c); i++;
    } else { out.push(c); i++; }
  }
  return out.join("");
}

// Python raw_decode 等價：從 start 起解析一個 JSON 值（括號/字串配對找尾端，再 JSON.parse）
function rawDecode(s, start) {
  const open = s[start];
  if (open !== "{" && open !== "[") { // 純量到 ; 或換行為止
    const m = /^[^;\n]+/.exec(s.slice(start, start + 200));
    return JSON.parse(m ? m[0].trim() : "");
  }
  let depth = 0, inStr = false;
  for (let k = start; k < s.length; k++) {
    const ch = s[k];
    if (inStr) { if (ch === "\\") k++; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') inStr = true;
    else if (ch === "{" || ch === "[") depth++;
    else if (ch === "}" || ch === "]") { if (--depth === 0) return JSON.parse(s.slice(start, k + 1)); }
  }
  throw new Error("unterminated literal");
}
export function jsVars(text) {
  const s = jsToJson(text), found = {};
  const re = /\bvar\s+(\w+)\s*=\s*/g;
  let m;
  while ((m = re.exec(s))) {
    try { found[m[1]] = rawDecode(s, re.lastIndex); } catch { /* 略過 */ }
  }
  return found;
}
// 備案：不經逐字元轉換；僅在檔內沒有單引號字串／註解時可靠，供比較 CPU
export function jsVarsFast(text) {
  const found = {}, re = /\bvar\s+(\w+)\s*=\s*/g;
  let m;
  while ((m = re.exec(text))) {
    try { found[m[1]] = rawDecode(text.replace(/,(\s*[}\]])/g, "$1").slice(0), re.lastIndex); } catch { /* */ }
  }
  return found;
}

export const townsOrder = (names) => [...new Set(names)].sort((a, b) => (TOWN_ORDER[a] ?? 99) - (TOWN_ORDER[b] ?? 99));

export function parseCwa(taiwanJs, townsJs, contentJs, infoJs = null) {
  const county = jsVars(taiwanJs).WarnTown, towns = jsVars(townsJs).WarnTown, content = jsVars(contentJs).WarnContent;
  if (!isObj(county) || !isObj(county[COUNTY])) throw new Error("Warning_Taiwan.js has no Taichung");
  if (!isObj(towns) || !Object.keys(towns).some((k) => k.startsWith(COUNTY))) throw new Error("Warning_66.js has no districts");
  if (!isObj(content)) throw new Error("Warning_Content.js has no WarnContent");
  const levels = infoJs ? jsVars(infoJs).WarnLevel || {} : {};
  const ours = Object.keys(towns).filter((t) => t.startsWith(COUNTY));
  const codes = [...new Set(Object.values(county[COUNTY]).filter(Array.isArray).flat())];
  const brokenDown = new Set(Object.values(county).filter(isObj).flatMap((p) => Object.values(p).filter(Array.isArray).flat()).map((c) => String(c).split("-")[0]));
  const text = (key) => { const c = content[key]; return isObj(c) && isObj(c.C) ? c.C : {}; };
  const entry = (base, n, c, areas, whole) => {
    let named = isObj(levels) ? levels[base] : null;
    named = isObj(named) ? named[n] : null;
    named = isObj(named) ? named.C : null;
    const name = base === "W26" ? `${named || RAIN[n] || "大雨"}特報` : c.title || CWA_NAMES[base] || base;
    let light = null;
    if (LIGHTED.includes(base)) { const m = /[黃橙紅]色/.exec(named || ""); light = m ? m[0] : LIGHTS[n] || null; }
    return { name, level: light, code: n ? `${base}-${n}` : base, areas, whole, issued: stampTW(c.issued, SLASHED), validto: stampTW(c.validto, SLASHED) };
  };
  const items = [];
  for (const code of codes) {
    const [base, , n = ""] = String(code).split(/(-)/);
    if (!CWA_KEPT.includes(base)) continue;
    const areas = townsOrder(ours.filter((t) => Array.isArray(towns[t]) && towns[t].includes(code)).map((t) => TOWNS[t] ?? t));
    const c = (Object.keys(text(base)).length && text(base)) || (base === "W21" ? text("TY_WARN") : {});
    items.push(entry(base, n, c, areas, areas.length ? areas.length === ours.length : null));
  }
  if (!brokenDown.has("W21")) {
    const c = Object.keys(text("W21")).length ? text("W21") : text("TY_WARN");
    if (String(c.title || "").includes("陸上")) items.push(entry("W21", "", c, [], null));
  }
  const rank = (x) => { const r = CWA_KEPT.indexOf(x.code.split("-")[0]); return r < 0 ? 99 : r; };
  const grade = (x) => { const g = x.code.split("-")[1]; return /^\d+$/.test(g || "") ? +g : 0; };
  items.sort((a, b) => rank(a) - rank(b) || grade(b) - grade(a));
  return items;
}
