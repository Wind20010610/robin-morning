// 共用小工具：台灣時間字串、HTML/XML 實體、繁體用詞（舊 wire.py / outdoor.py 移植）
export const TW_MS = 8 * 3600e3;

export function isoTW(ms) { // Python _iso：+08:00、精度到分
  return new Date(ms + TW_MS).toISOString().slice(0, 16) + "+08:00";
}

const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", mdash: "—", ndash: "–",
  ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’", laquo: "«", raquo: "»", copy: "©", middot: "·" };

export function unescapeHtml(s) {
  if (!s.includes("&")) return s;
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      try { return String.fromCodePoint(n); } catch { return m; }
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
}

// 2026/11/24 21:00(:00) 與 2026-11-24T21:00(:00)，台灣時間、無時區 → 毫秒，或 null
export const SLASHED = /(\d{4})\/(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/;
export const DASHED = /(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/;
export function whenTW(text, re) {
  const m = re.exec(String(text ?? ""));
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map((x) => (x == null ? 0 : +x));
  const ms = Date.UTC(y, mo - 1, d, h, mi, s) - TW_MS;
  const t = new Date(ms + TW_MS);
  if (t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d || h > 23 || mi > 59) return null;
  return ms;
}
export function stampTW(text, re) {
  const ms = whenTW(text, re);
  return ms == null ? null : isoTW(ms);
}

export function b64ToUtf8(b64) {
  const bin = atob(b64);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new TextDecoder("utf-8").decode(u8);
}
