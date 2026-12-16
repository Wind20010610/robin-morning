// 百靈誌圖鑑的純函式（分頁、搜尋、最近收到、可以進化、上一步疊、小格四態、研究清單）。不碰 DOM、不碰 game.js；
// 資料都由 book.js 傳進來，所以 bun 直接讀 species.json 就能測（scripts/bailing/book_index.test.mjs）。
// 規格：圖鑑好用_規格.md（編輯部自訂，2026-12-15）。

export const WX1 = { clear: "晴", cloudy: "陰", fog: "霧", rain: "雨", storm: "雷雨" }; // 郵戳、速寫頁、研究清單的天氣
export const CATS = ["clear", "cloudy", "fog", "rain", "storm"];

// ——— 小格四態（2.1）：只看 dex().view，不自己算次數（次數規則只在 world.js 一處） ———
export const VIEW_OF_STATE = { none: "silhouette", seen: "sketch", got: "engraving", full: "plate" };
/** none 沒遇過／seen 遇過沒收／got 收到／full 研究滿。收到的傳說在研究滿放寬後就是 full。 */
export function cellState(d) {
  if (!d) return "none";
  if (d.view === "plate") return "full";
  if (d.got) return "got";
  if (d.seen) return "seen";
  return "none";
}
const STATE_SAY = { none: "還沒遇見", seen: "遇過", got: "收到了", full: "研究滿" };
export const cellAria = (st, zh) => `${zh}，${STATE_SAY[st]}`;

// ——— 族紙分頁（3.0）：資料決定頁數，不寫死 ———
export const LINES_PER_PAGE = 5; // 一張進化線 5 條
export const SOLO_PER_PAGE = 12; // 一張不進化 3 欄×4 列
const chunk = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
/** { lines: [[{ line, ids }×≤5]…], solo: [[id×≤12]…] }。進化線＝同族、同 line 的種（species.json 順序，第一次出現的位置排）；其餘（含傳說、琥珀）一格一種。 */
export function paginateFamily(species, fam) {
  const lines = new Map(), solo = [];
  for (const s of species) {
    if (s.family !== fam) continue;
    if (s.line) { const L = lines.get(s.line); if (L) L.ids.push(s.id); else lines.set(s.line, { line: s.line, ids: [s.id] }); } else solo.push(s.id);
  }
  return { lines: chunk([...lines.values()], LINES_PER_PAGE), solo: chunk(solo, SOLO_PER_PAGE) };
}
export const famKey = (fam, n) => `fam:${fam}:${n}`;
/** 每族的紙：[{ key, fam, type: "lines"|"solo", n（同類第幾張，從 1）, rows }]，進化線在前、不進化在後。 */
export function familyLeaves(species, fam) {
  const p = paginateFamily(species, fam), out = [];
  p.lines.forEach((rows, i) => out.push({ type: "lines", n: i + 1, rows }));
  p.solo.forEach((rows, i) => out.push({ type: "solo", n: i + 1, rows }));
  return out.map((x, j) => ({ ...x, fam, key: famKey(fam, j + 1) }));
}
/** 快捲條那一格：由紙的 key 找它屬於哪一段（toc／族 id／hs）。傳說、古生靈不在這一欄。 */
export function sectionOfKey(key) {
  if (/^(p1|evo|p2|pt)$/.test(key)) return "toc";
  if (/^hs:|^set$/.test(key)) return "hs";
  const m = /^fam:([^:]+):/.exec(key);
  return m ? m[1] : null;
}

// ——— 搜尋（3.1） ———
const ART_DE = new Set(["der", "die", "das", "den", "dem", "des", "ein", "eine", "einen", "einem", "einer"]);
const MARKS = /[̀-ͯ]/g;
/** 兩種寫法：strip（去變音，ü→u）與 expand（ä→ae、ö→oe、ü→ue）；ß→ss。 */
export function foldText(s) {
  const base = String(s ?? "").toLowerCase().replace(/ß/g, "ss");
  const strip = base.normalize("NFD").replace(MARKS, "");
  const expand = base.replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").normalize("NFD").replace(MARKS, "");
  return [strip, expand];
}
const words = (t) => t.split(/[^a-z0-9]+/).filter(Boolean);
const noArticle = (de) => { const w = String(de ?? "").trim().split(/\s+/); return w.length > 1 && ART_DE.has(w[0].toLowerCase()) ? w.slice(1).join(" ") : String(de ?? ""); };
const hasCJK = (q) => /[㐀-鿿豈-﫿]/.test(q);
const STATE_ORDER = { full: 0, got: 0, seen: 1, none: 2 };
/** 找名字。ctx＝{ species, dex(id)→dex }。中文 1 字起找、拉丁字母 2 字起找。
 *  回 [{ id, tier（0 中文全等…4 德／拉丁包含）, kind: "zh"|"de"|"la" }]，最多 limit 筆。 */
export function searchSpecies(ctx, q, limit = 20) {
  const raw = String(q ?? "").trim();
  if (!raw) return [];
  const out = [];
  if (hasCJK(raw)) {
    ctx.species.forEach((s, j) => {
      const zh = s.zh || "", at = zh.indexOf(raw);
      if (at < 0) return;
      out.push({ id: s.id, tier: zh === raw ? 0 : at === 0 ? 1 : 2, kind: "zh", j });
    });
  } else {
    const [qs, qe] = foldText(raw).map((t) => t.replace(/\s+/g, " ").trim());
    if (qs.replace(/[^a-z]/g, "").length < 2) return [];
    ctx.species.forEach((s, j) => {
      let best = null;
      for (const [kind, text] of [["de", noArticle(s.de)], ["la", s.latin]]) {
        const t = foldText(text);
        for (const [qq, tt] of [[qs, t[0]], [qe, t[1]]]) {
          if (!tt.includes(qq)) continue;
          const tier = words(tt).some((w) => w.startsWith(qq)) || tt.startsWith(qq) ? 3 : 4;
          if (!best || tier < best.tier) best = { id: s.id, tier, kind, j };
        }
      }
      if (best) out.push(best);
    });
  }
  const so = (x) => STATE_ORDER[cellState(ctx.dex(x.id))] ?? 2;
  out.sort((a, b) => a.tier - b.tier || so(a) - so(b) || a.j - b.j);
  return out.slice(0, limit).map(({ id, tier, kind }) => ({ id, tier, kind }));
}

// ——— 最近收到（3.6） ———
/** 每一種取代表、留著、異色裡 date＋hm 最晚的那一隻當時間；由新到舊取 n 種（同一種只出一次）；沒有 date 的排最後。 */
export function recentGot(dexList, n = 10) {
  const rows = [];
  dexList.forEach((d, j) => {
    if (!d || !d.got) return;
    let t = "";
    for (const x of [d.rep, ...(d.keep || []), ...(d.shiny || [])]) if (x && x.date) { const s = `${x.date} ${x.hm || ""}`; if (s > t) t = s; }
    rows.push({ id: d.id, t, j });
  });
  rows.sort((a, b) => (a.t === b.t ? a.j - b.j : !a.t ? 1 : !b.t ? -1 : a.t < b.t ? 1 : -1));
  return rows.slice(0, n).map((x) => x.id);
}
/** 近況小格的名字斷行（58 寬放 4 個 12px 字）：≤4 字一行、5 字 2＋3、6 字 3＋3。 */
export function splitName(zh) {
  const a = [...String(zh ?? "")];
  if (a.length <= 4) return [a.join("")];
  const h = a.length === 5 ? 2 : Math.ceil(a.length / 2);
  return [a.slice(0, h).join(""), a.slice(h).join("")];
}

// ——— 可以進化了（3.5） ———
/** 收到、而且 canEvolve(id) 有值的種，species.json 順序。 */
export function evolvables(species, dex, canEvolve) {
  const out = [];
  for (const s of species) { const d = dex(s.id); if (d && d.got) { const to = canEvolve(s.id); if (to) out.push({ id: s.id, to }); } }
  return out;
}
/** 最快能進化的那一隻：收到、need 不是 null、下一階沒收的裡 need−drops 最小（跟種頁 evoTail 的「再收 N 隻」同算法）。沒有就 null。 */
export function fastestEvolve(species, dex) {
  let best = null;
  for (const s of species) {
    const d = dex(s.id), to = s.evolve?.to;
    if (!d || !d.got || !to || d.need === null || d.need === undefined) continue;
    const nx = dex(to);
    if (nx && nx.got) continue;
    const left = Math.max(0, d.need - (d.drops || 0));
    if (!best || left < best.left) best = { id: s.id, to, left };
  }
  return best;
}

// ——— 此刻多半會來（3.8） ———
/** list＝G.likelyNow().list（[{ id, p }]，由大到小）；濾掉收到的，前 n 種畫成小格，其餘只寫數。 */
export function likelyView(list, dex, n = 5) {
  const rest = (list || []).filter((x) => !(dex(x.id) || {}).got);
  return { total: (list || []).length, ids: rest.slice(0, n).map((x) => x.id), left: rest.length };
}

// ——— 上一步疊（3.9） ———
export const BACK_MAX = 30;
export const makeBack = (max = BACK_MAX) => ({ max, items: [] });
const same = (a, b) => a.id === b.id && (a.id === "toc" ? a.key === b.key && Math.abs((a.off || 0) - (b.off || 0)) < 8 : Math.abs((a.top || 0) - (b.top || 0)) < 8);
/** 記一步；跟疊頂同一處不重記；滿了丟最舊的。回 true＝真的記了。 */
export function pushBack(st, step) {
  if (!step || !step.id) return false;
  const top = st.items[st.items.length - 1];
  if (top && same(top, step)) return false;
  st.items.push(step);
  if (st.items.length > st.max) st.items.shift();
  return true;
}
/** 取一步；valid(step)＝假的（那一頁、那張紙找不到）就丟掉再取下一步。疊空回 null。 */
export function popBack(st, valid = () => true) {
  while (st.items.length) { const s = st.items.pop(); if (valid(s)) return s; }
  return null;
}

// ——— 研究清單（3.10；照 world.js researchFull） ———
/** [{ ok, t, now }]。次數 N 讀 rules.research.count[稀有度]；傳說只有一行；古生靈不列天氣。勾不勾照 d.research 的旗子。
 *  rules.research.count 這張表不存在時（引擎還沒合進來）用舊規矩的 3，字跟 game.js 那時的 `count >= 3` 一致。 */
export function researchItems(sp, d, rules) {
  const r = d.research || {}, out = [], tbl = rules?.research?.count;
  if (sp.rarity === "legendary") return [{ ok: !!r.full, t: "收到就研究滿", now: "收到了" }];
  const n = tbl ? tbl[sp.rarity] : 3;
  out.push({ ok: !!r.count, t: n === 1 ? "收到 1 隻" : `收到 ${n} 隻（含重複）`, now: `現在 ${d.count} 隻` }); // 只要 1 隻時「含重複」說不通
  if (sp.rarity !== "amber") {
    const wx = CATS.filter((c) => (d.weathers || []).includes(c)).map((c) => WX1[c]);
    out.push({ ok: !!r.weathers, t: "在兩種不同的天氣遇過", now: wx.length ? `遇過：${wx.join("、")}` : "還沒遇過" });
  }
  if (d.forms && d.forms.all.length) out.push({ ok: !!r.forms, t: "收齊形態", now: `收了 ${d.forms.got.length}／${d.forms.all.length} 種` });
  return out;
}
