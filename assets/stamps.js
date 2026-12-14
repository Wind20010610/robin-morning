// 郵票冊 (Briefmarken; app.js viewStamps, viewSaved): the day's postage stamp. A day whose paper was read to the end
// (digestDone) has earned its stamp; a day missed is an empty perforated slot, so the album shows where the holes are.
// The stamp is a sheet of light paper, perforated by a CSS mask (style.css .stamp .sp), with a thin frame holding
// the day's picture: the opening picture of the first article from a picture column (art, architecture, photo) or with
// an artwork hero, else the first article with a picture at all, else the robin crest. Lettered like an engraved stamp,
// in Latin only (the owner, 2026-11-06: no Chinese on the stamp): the number top left, the year top right, the
// issuer's name ROTKEHLCHENS MORGENBLATT in spaced capitals under the picture, the German weekday and the Viennese
// day (6. XI.) along the foot. A hash of the date picks one of six frames and one of five paper tints and leans the
// stamp a degree or so, so no two days in the album look alike. The margin keeps its light paper in dark mode: it is
// a stamp on a dark album page.
import { esc, fmtDate, roman, ROBIN_PATHS, MON_DE, issueNr } from "./util.js";
import { feastOf } from "./feasts.js";
import { wachsMark } from "./wachs.js";
import { calm, tiltGrant, shine } from "./motion.js";
import { rzMarked, rzPostmark } from "./radetzky.js"; // 新年拍手的小金戳（規格 12-14）

// Which picture the day's stamp carries (the owner, 2026-11-08: 所有郵票要挑那期好看的照片，不要足球那類的): a painting
// first, then an engraving, a portrait, a photograph — and never the sports, news and clinical columns, whose pictures
// are a coach at a press conference or a gum. The picture columns and the verse's paintings get a little extra; among
// equals the first in the issue's order wins. Nothing suitable → the robin crest (stampHtml).
const NO_STAMP = new Set(["football", "tactics", "news", "perio", "fm-watch", "cosmere-watch", "obituary", "serial"]);
const KIND_SCORE = { artwork: 6, illustration: 4, portrait: 3, photo: 3, map: 2, document: 1 };
const PICTURE = new Set(["artwork", "architecture", "art", "photo", "city"]);
export function stampPicture(issue) {
  let best = null, bestScore = 0;
  for (const a of issue?.articles || []) {
    if (!a?.hero?.src || NO_STAMP.has(a.column)) continue;
    const score = (KIND_SCORE[a.hero.kind] ?? 2) + (PICTURE.has(a.column) ? 2 : a.column === "devotion" ? 1 : 0);
    if (score > bestScore) { best = a; bestScore = score; }
  }
  return best;
}
// djb2 over the date, then murmur's final mix: the same day always gets the same stamp, and neighbouring days (which
// differ in their last character only) do not walk through the frames in order.
function hash(s) {
  let h = 5381;
  for (const c of String(s)) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
}

// The frames, drawn in an 86 × 92 box laid over the picture (one unit is one hundredth of the stamp's width).
const W = 86, H = 80;
const rect = (i, cls = "") => `<rect${cls ? ` class="${cls}"` : ""} x="${i}" y="${i}" width="${W - 2 * i}" height="${H - 2 * i}"/>`;
// A wave round the frame: an even number of bumps a side, so the phase meets itself at each corner.
function wave(i, a = .9) {
  const side = (len, ux, uy, nx, ny) => {
    const n = 2 * Math.round(len / 8.6), L = len / n;
    let d = "";
    for (let k = 0; k < n; k++) { const s = k % 2 ? a : -a; d += ` q${(ux * L / 2 + nx * s).toFixed(2)} ${(uy * L / 2 + ny * s).toFixed(2)} ${(ux * L).toFixed(2)} ${(uy * L).toFixed(2)}`; }
    return d;
  };
  const w = W - 2 * i, h = H - 2 * i;
  return `<path d="M${i} ${i}${side(w, 1, 0, 0, 1)}${side(h, 0, 1, -1, 0)}${side(w, -1, 0, 0, -1)}${side(h, 0, -1, 1, 0)}Z"/>`;
}
// A laurel sprig growing out of a corner along the diagonal: a stem, two leaves either side, one at the tip.
const sprig = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M0 0L6.2 6.2"/><ellipse class="leaf" cx="4.3" cy="1.9" rx="2.1" ry=".85" transform="rotate(45 4.3 1.9)"/><ellipse class="leaf" cx="1.9" cy="4.3" rx="2.1" ry=".85" transform="rotate(45 1.9 4.3)"/><ellipse class="leaf" cx="7.4" cy="7.4" rx="2.1" ry=".85" transform="rotate(45 7.4 7.4)"/></g>`;
// 創刊紀念郵票's frame: the outer rule, the Secession band, a hairline, laurel in all four corners — the picture sits inside
// it all (style.css .stamp.erst .fr img).
const ERST_FRAME = () => rect(.6) + rect(2.4, "band") + rect(4.8, "thin") + sprig(5.8, 5.8, 0) + sprig(W - 5.8, 5.8, 90) + sprig(W - 5.8, H - 5.8, 180) + sprig(5.8, H - 5.8, 270);
const FRAMES = [
  () => rect(.6), // plain
  () => rect(.6) + rect(3, "thin"), // double rule
  () => rect(1.2, "dots"), // dotted
  () => wave(1.6), // wavy
  () => rect(.6) + sprig(1.6, 1.6, 0) + sprig(W - 1.6, 1.6, 90) + sprig(W - 1.6, H - 1.6, 180) + sprig(1.6, H - 1.6, 270), // laurel corners
  () => rect(.5) + rect(2.6, "band"), // chequer: the Secession checker as a dashed band
];

// 期數紀念 (Jubiläumsausgabe): No. 100, 500 and 1000 each get a jubilee masthead (app.js masthead) and a commemorative
// stamp — the day's own stamp with a gold seal pressed on its corner (stampHtml). Keyed by the issue number, which is
// scripts/common.py issue_number (days since config.json launch_date 2026-10-11, plus one), so the days follow from it:
// No. 100 is 2027-01-18, No. 500 2028-02-22, No. 1000 2029-07-06. As with No. 1, the milestone outranks a feast that
// falls on its day: one stamp a day. `line` opens the front page's card (app.js festBox), as a feast's does.
const MILESTONES = { 100: ["第一百期", "Hundertste Ausgabe"], 500: ["第五百期", "Fünfhundertste Ausgabe"], 1000: ["第一千期", "Tausendste Ausgabe"] };
export function milestoneOf(no) {
  const m = MILESTONES[Number(no)];
  return m ? { key: "ms", no: Number(no), zh: m[0], name: m[1], line: `今天是${m[0]}` } : null;
}
// The commemorative stamp a day's paper earns, by name (the front page's card, the finish line, the toast): the
// milestone first, else the day's feast.
export const keepsakeOf = (issue) => milestoneOf(issue?.no) || feastOf(issue?.date);

// `earned`: the stamp in colour; otherwise the empty slot, which `open` marks as today's (still to be read). `href`
// makes the tile a link; without it the slot is a plain span. `i` staggers the entrance (style.css), `size` a width
// in px for a stamp outside the album's grid.
export function stampHtml(issue, { earned = false, open = false, href = null, i = 0, size = 0, bird = false } = {}) {
  const date = issue?.date || "", [y, m, d] = date.split("-").map(Number);
  // 創刊紀念郵票 (the owner, 2026-11-08: 特別浮誇好看): No. 1 has its own issue — gold-foil paper with a sheen, a huge
  // faint 1 behind the picture, band and laurel round it, ERSTAUSGABE on a wine ribbon under the picture and the
  // issuer's name along the foot; it stands straight and glows, at the album's ordinary size (style.css .stamp.erst).
  const erst = Number(issue?.no) === 1;
  // 期數紀念郵票 (milestoneOf): the day's ordinary stamp — its frame and paper by the date, as every day — standing straight
  // and glowing, a gold seal with the number and Jubiläum pressed on the picture's corner, the milestone's name on the
  // ribbon and the issuer's along the foot (style.css .stamp.ms).
  const ms = milestoneOf(issue?.no);
  // 紀念郵票 (feasts.js; the owner, 2026-11-08): Christmas, New Year, Easter and the other days carry the painting chosen for
  // the day, their own paper and ribbon (style.css .stamp.fest-<key>), the day's German name on the ribbon; they stand
  // straight like the first issue's.
  const fest = erst || ms ? null : feastOf(date);
  const gala = erst || Boolean(fest);
  // 新年拍手（radetzky.js）：那年整首拍完、指揮至少點過一次頭，元旦郵票的畫面右上多蓋一個小金戳 Radetzky <年>；郵票本身不變
  const rz = earned && fest?.key === "newyear" && rzMarked(y);
  // 跨年倒蠟 (wachs.js): the 12-31 stamp, once the wax was poured on this phone — the shape on an oval, its German name
  // on the ribbon and the issuer's along the foot, as a jubilee stamp has them
  const wx = erst || ms || fest ? null : wachsMark(date);
  const h = hash(date), frame = gala ? 4 : h % 6, tint = erst ? 5 : fest ? 0 : (h >>> 8) % 5, tilt = gala || ms ? 0 : (((h >>> 16) % 5) - 2) * .6;
  const day = Number.isFinite(d) ? `${d}. ${roman(m)}.` : "", wd = date ? fmtDate(date, "de").split(",")[0] : "";
  const label = [date && fmtDate(date, "short"), issue?.no && `第 ${issue.no} 期`, fest && `${fest.zh}紀念郵票`, ms && `${ms.zh}紀念郵票`, rz && `蓋了 Radetzky ${y} 金戳`, earned ? "已蓋郵票" : open ? "今天還沒讀完" : "錯過，留白"].filter(Boolean).join("・");
  const style = `--i:${i}${earned ? `;--tilt:${tilt}deg` : ""}${size > 0 ? `;width:${size}px` : ""}`;
  const tag = href ? `a href="${esc(href)}"` : `span role="img"`; // a role, or the span's aria-label is not read out
  let inner;
  if (earned) {
    const hero = fest?.pic || stampPicture(issue)?.hero;
    const pos = fest?.pic?.position ? ` style="object-position:${esc(fest.pic.position)}"` : "";
    const art = hero?.src ? `<img src="${esc(hero.thumb || hero.src)}" alt=""${pos} loading="lazy" decoding="async" referrerpolicy="no-referrer">`
      : `<svg class="bird" viewBox="0 0 64 64" aria-hidden="true">${ROBIN_PATHS}</svg>`;
    const seal = ms ? `<span class="ms-seal" aria-hidden="true"><b>${ms.no}</b><i>Jubiläum</i></span>` : wx ? wx.seal : "";
    inner = `<span class="no">No. ${esc(issue?.no ?? "")}</span><span class="yr">${esc(Number.isFinite(y) ? y : "")}</span>
      <span class="fr">${art}<svg class="bd" viewBox="0 0 ${W} ${H}" aria-hidden="true">${gala ? ERST_FRAME() : FRAMES[frame]()}</svg></span>${seal}${rz ? rzPostmark(y) : ""}
      <span class="name">${erst ? "Erstausgabe" : ms ? esc(ms.name) : fest ? esc(fest.name) : wx ? esc(wx.de) : "Rotkehlchens Morgenblatt"}</span>
      <span class="foot"><i>${gala || ms || wx ? "Rotkehlchens Morgenblatt" : esc(wd)}</i><b>${esc(day)}</b></span>${bird ? `<svg class="perch" viewBox="0 0 64 64" aria-hidden="true">${ROBIN_PATHS}</svg>` : ""}`;
  } else {
    inner = `<span class="no">No. ${esc(issue?.no ?? "")}</span><span class="miss"><b>${esc(day)}</b>${fest ? `<small>${esc(fest.name)}</small>` : ms ? "<small>Jubiläum</small>" : open ? "<small>Heute</small>" : erst ? "<small>Erstausgabe</small>" : ""}</span>`;
  }
  return `<${tag} class="stamp ${earned ? `earned f${frame} t${tint}` : `slot${open ? " open" : ""}`}${erst ? " erst" : ""}${ms ? " ms" : ""}${wx && earned ? " wx" : ""}${fest ? ` fest fest-${fest.key}` : ""}" style="${style}" aria-label="${esc(label)}${erst ? "・創刊紀念郵票" : ""}"><span class="sp">${inner}</span></${href ? "a" : "span"}>`;
}

// ═══════ #/stamps/album and #/stamp/<date>: the album on the coin room's stand, taken up close (宮殿穿堂 一、7 完整版) ═══════
// The owner, 2026-11-30: 「我房間每個點進去的子畫面都要重新設計 也要是流暢查看」. The album page is the green album lying open on
// the stand in 錢幣陳列室 (muenzkabinett.album, the room's tap opens #/stamps/album), seen close enough that one leaf fills the
// phone: the green leather round it with its gilt fillet, the cream paper, BRIEFMARKEN in gilt at the head, and the printed
// frames, three by three (編輯部自訂: the room's album has 3 × 3 a page; one leaf at a time, so a stamp is still about the
// width the old page gave it). Nothing here is a picture of the room: the page is drawn (no render, nothing under assets/palace).
// - What is where (編輯部自訂): the front leaves are the contents — 郵票冊, the one line on how a stamp is earned, the tally
//   (集了…張，缺…格・找到…隻知更鳥) and a month index, the newest year first; then a leaf a nine days, every published issue in
//   its frame as before (a day read through its stamp, today still open in gold dashes, a day missed an empty frame with its
//   date), each month starting on a new leaf, the newest first, as the old page and the room's album have them (turning on
//   goes back in time); at the back the 閱讀年鑑 (讀完, 約, 最長連續, 收藏) and 各欄. The album opens on the newest leaf, the
//   one after the contents (on the contents while there is no stamp yet): from the room's stand always, from a stamp just
//   looked at on the leaf that holds it, back from elsewhere where it was left; #/stats on the 閱讀年鑑.
// - Turning: a finger across the leaf turns it on its spine (left edge) as far as the finger goes, let go past a third (or
//   flicked) and it goes over, else it falls back; to the right the leaf before comes back down. 目錄 (bottom right) riffles to
//   the contents, a month there riffles to its first leaf, 最新 back to the newest. Up steps back (走路規格 第二節), the key
//   bottom left too; down does nothing (no 下拉更新: the page stops its touchstart, as #/medals/box does).
// - A stamp tapped opens #/stamp/<date>, and the stamp rises from its frame to the middle of the stand, the paper card with
//   its issue line under it; coming back it settles into its frame again. Today's open frame opens today's issue, a column
//   in 各欄 its column, as before. The tap that opens a stamp asks for the motion sensor (motion.js tiltGrant), as before.
// Only the leaves a step either side are drawn; the pictures of a leaf are fetched (no referrer) and shown once decoded,
// those two leaves further on fetched ahead. Only transform and opacity move: the leaf turning is a rotateY on its own layer,
// its light and the shadow it casts two gradients' opacity. No filter (the stamps' drop shadow and sepia are a box shadow
// and a wash here), no blend mode, no keydown; every listener on the page itself, let go when it is left. Nothing is stored
// (the leaf left is kept in memory only); the keys the album reads (digest.done, birds, read, saved) are unchanged.
const ALB = "pl-muenzkabinett-alb", STP = "pl-muenzkabinett-stp";
const ZH_MON = ["一月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"];
const PER = 9; // the printed frames of a leaf
const BOOK = { w: 388, h: 512 }; // the open album at --u = 1px: the cover, the leaf (372 × 500) 10 in from the spine side, 6 from the others
const BACK_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>`;
const ROMAN_N = (n) => [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]]
  .reduce((s, [v, r]) => { while (n >= v) { s += r; n -= v; } return s; }, "");
// stampHtml's pictures held back (data-src, no lazy loading): they go in when the leaf is in the page, and show once decoded
const lazyPics = (h, cls) => h.replace(/<img src="/g, `<img class="${cls}" data-src="`).replace(/\sloading="lazy"/g, "");
// the picture a day's stamp carries, as stampHtml picks it (for fetching a leaf's pictures before the leaf is made)
function picOf(issue) {
  const ms = milestoneOf(issue?.no), fest = Number(issue?.no) === 1 || ms ? null : feastOf(issue?.date);
  const h = fest?.pic || stampPicture(issue)?.hero;
  return h?.src ? h.thumb || h.src : null;
}

const STYLE = `
.${ALB}, .${STP} { position: relative; overflow: hidden; outline: none; touch-action: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; contain: strict; color: #e9d6ad;
  height: calc(100vh - var(--nav-h) - var(--dock-h) - env(safe-area-inset-bottom));
  background: radial-gradient(85% 52% at 50% 38%, rgba(255, 186, 112, .17), rgba(255, 186, 112, 0) 72%), linear-gradient(rgba(16, 6, 2, .5), rgba(12, 4, 1, .8)), url(assets/shelf/gen_wood.png) 0 0 / 380px auto, #2a120a; }
@supports (height: 100svh) { .${ALB}, .${STP} { height: calc(100svh - var(--nav-h) - var(--dock-h) - env(safe-area-inset-bottom)); } }
html:has(.${ALB}), html:has(.${ALB}) body, html:has(.${STP}), html:has(.${STP}) body { background: #1d0c05; }
.${ALB}-sr { position: absolute; width: 1px; height: 1px; margin: 0; padding: 0; border: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.${ALB}-book { position: absolute; left: 0; top: 0; width: calc(var(--u) * 388); height: calc(var(--u) * 512); }
.${ALB}-leaves { position: absolute; inset: 0; perspective: calc(var(--u) * 1500); perspective-origin: 50% 50%; } /* the leaves' own parent, or their turn is drawn flat */
.${ALB}-cover { position: absolute; inset: 0; border-radius: calc(var(--u) * 3);
  background: linear-gradient(90deg, rgba(18, 22, 6, .62), rgba(18, 22, 6, .16) calc(var(--u) * 9), rgba(18, 22, 6, 0) calc(var(--u) * 16)), linear-gradient(160deg, rgba(104, 114, 60, .76), rgba(68, 78, 34, .86) 60%, rgba(52, 60, 26, .9)), url(assets/shelf/leather.jpg) 0 0 / 260px auto, #4b5528;
  box-shadow: 0 calc(var(--u) * 14) calc(var(--u) * 30) rgba(0, 0, 0, .6), 0 calc(var(--u) * 3) calc(var(--u) * 6) rgba(0, 0, 0, .45); }
.${ALB}-cover::after { content: ""; position: absolute; left: calc(var(--u) * 12.6); top: calc(var(--u) * 2.6); right: calc(var(--u) * 2.6); bottom: calc(var(--u) * 2.6); border: 1px solid rgba(222, 186, 104, .5); }
.${ALB}-block, .${ALB}-leaf { position: absolute; left: calc(var(--u) * 10); top: calc(var(--u) * 6); width: calc(var(--u) * 372); height: calc(var(--u) * 500); }
.${ALB}-block { background: #ddd1ba; }
.${ALB}-leaf { transform-origin: 0 50%; will-change: transform; }
.${ALB}-paper { position: absolute; inset: 0; color: #3b2f21; background: radial-gradient(120% 85% at 60% 28%, rgba(255, 251, 242, .55), rgba(255, 251, 242, 0) 60%), #ece2cf; }
.${ALB}-paper::before { content: ""; position: absolute; inset: 0; pointer-events: none; background: url(assets/shelf/gen_grain.png) 0 0 / 150px 150px; opacity: .07; }
.${ALB}-paper::after { content: ""; position: absolute; inset: 0; z-index: 2; pointer-events: none;
  background: linear-gradient(90deg, rgba(74, 50, 22, .34), rgba(74, 50, 22, .1) calc(var(--u) * 7), rgba(74, 50, 22, 0) calc(var(--u) * 24)), radial-gradient(140% 100% at 56% 30%, rgba(120, 84, 40, 0) 58%, rgba(120, 84, 40, .14)); }
.${ALB}-shade, .${ALB}-dim { position: absolute; inset: 0; z-index: 4; pointer-events: none; opacity: 0; }
.${ALB}-shade { background: linear-gradient(90deg, rgba(48, 30, 12, .2), rgba(48, 30, 12, .42)); }
.${ALB}-dim { background: linear-gradient(90deg, rgba(26, 14, 4, .62), rgba(26, 14, 4, .24) 45%, rgba(26, 14, 4, 0) 85%); }
.${ALB}-head, .${ALB}-body { position: absolute; left: calc(var(--u) * 24); right: calc(var(--u) * 16); text-align: center; }
.${ALB}-head { top: calc(var(--u) * 15); }
.${ALB}-body { top: calc(var(--u) * 34); }
.${ALB}-foil, .${ALB}-title { color: #a5803c; background: linear-gradient(100deg, #8a6528 0%, #d6b462 30%, #9a7431 52%, #e2c67e 76%, #957030 100%); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; }
.${ALB}-foil { display: block; font: 600 calc(var(--u) * 10)/1.2 var(--latin); letter-spacing: .52em; padding-left: .52em; text-transform: uppercase; }
.${ALB}-mon { display: flex; align-items: baseline; gap: calc(var(--u) * 8); margin: calc(var(--u) * 11) 0 0; text-align: left; }
.${ALB}-mon span { font: 600 calc(var(--u) * 15)/1.2 var(--serif); letter-spacing: .06em; color: #3b2f21; }
.${ALB}-mon i { font: italic 500 calc(var(--u) * 14.5)/1.2 var(--latin); color: #8a6c33; }
.${ALB}-mon b { margin-left: auto; font: 500 calc(var(--u) * 13)/1.2 var(--latin); letter-spacing: .04em; color: #7a6548; font-variant-numeric: lining-nums tabular-nums; }
.${ALB}-rule { display: block; height: calc(var(--u) * 2.4); margin-top: calc(var(--u) * 6); border-top: 1px solid rgba(140, 108, 56, .55); border-bottom: 1px solid rgba(140, 108, 56, .3); }
.${ALB}-grid { position: absolute; left: calc(var(--u) * 24); top: calc(var(--u) * 76); width: calc(var(--u) * 332); display: grid; grid-template-columns: repeat(3, 1fr); gap: calc(var(--u) * 8); }
.${ALB}-cell { position: relative; height: calc(var(--u) * 124); }
.${ALB}-cell::before, .${ALB}-cell::after { content: ""; position: absolute; pointer-events: none; }
.${ALB}-cell::before { inset: 0; border: 1px solid rgba(140, 108, 56, .42); }
.${ALB}-cell::after { inset: calc(var(--u) * 2.6); border: 1px solid rgba(140, 108, 56, .24); }
.${ALB}-cell > .stamp { position: absolute; left: calc(var(--u) * 6); top: calc(var(--u) * 6); width: calc(var(--u) * 93.3); z-index: 1; }
.${ALB}-folio { position: absolute; left: 0; right: 0; bottom: calc(var(--u) * 11); text-align: center; font: italic 500 calc(var(--u) * 11)/1 var(--latin); letter-spacing: .1em; color: #9a8263; }
.${ALB}-title { margin: calc(var(--u) * 10) 0 0; font: 600 calc(var(--u) * 30)/1.15 var(--serif); letter-spacing: .34em; padding-left: .34em; }
.${ALB}-note { margin: calc(var(--u) * 12) calc(var(--u) * 4) 0; font: 400 calc(var(--u) * 12.5)/1.7 var(--serif); color: #5b4c38; }
.${ALB}-tally { margin: calc(var(--u) * 10) 0 0; font: 400 calc(var(--u) * 12.5)/1.5 var(--serif); color: #4a3c2a; }
.${ALB}-tally b { margin: 0 .08em; font: 600 calc(var(--u) * 21)/1 var(--latin); color: #8a6c33; font-variant-numeric: lining-nums tabular-nums; }
.${ALB}-sec { display: flex; align-items: center; justify-content: center; gap: calc(var(--u) * 8); margin: calc(var(--u) * 16) 0 0; color: #6b573b; }
.${ALB}-sec::before, .${ALB}-sec::after { content: ""; flex: 1; border-top: 1px solid rgba(140, 108, 56, .45); }
.${ALB}-sec span { font: 600 calc(var(--u) * 12.5)/1 var(--serif); letter-spacing: .3em; padding-left: .3em; }
.${ALB}-sec i { font: italic 500 calc(var(--u) * 13)/1 var(--latin); color: #8a6c33; }
.${ALB}-sec small { font: 400 calc(var(--u) * 10.5)/1 var(--serif); letter-spacing: .06em; color: #8a7658; }
.${ALB}-year { margin: calc(var(--u) * 10) 0 0; }
.${ALB}-year > b { display: block; text-align: left; font: 600 calc(var(--u) * 15)/1 var(--latin); letter-spacing: .1em; color: #8a6c33; }
.${ALB}-months { display: grid; grid-template-columns: repeat(6, 1fr); gap: calc(var(--u) * 4); margin-top: calc(var(--u) * 6); }
.${ALB}-mo { position: relative; display: grid; place-content: center; justify-items: center; gap: calc(var(--u) * 3); box-sizing: border-box; height: calc(var(--u) * 40); margin: 0; padding: 0; border: 1px solid rgba(140, 108, 56, .42); border-radius: 0; background: rgba(255, 252, 244, .35); color: #3b2f21; font: inherit; -webkit-tap-highlight-color: transparent; }
.${ALB}-mo b { font: 600 calc(var(--u) * 11.5)/1 var(--serif); letter-spacing: .04em; }
.${ALB}-mo span { font: 500 calc(var(--u) * 11.5)/1 var(--latin); color: #8a6c33; font-variant-numeric: lining-nums tabular-nums; }
.${ALB}-mo i { position: absolute; left: 0; bottom: 0; height: calc(var(--u) * 2); width: calc(var(--p, 0) * 100%); background: #b8954c; }
.${ALB}-mo.${ALB}-now { border-color: #b8954c; box-shadow: inset 0 0 0 1px rgba(184, 149, 76, .5); }
.${ALB}-mo.${ALB}-off { background: none; opacity: .35; }
.${ALB}-ttl { margin: calc(var(--u) * 12) 0 0; font: 600 calc(var(--u) * 20)/1.2 var(--serif); letter-spacing: .3em; padding-left: .3em; color: #3b2f21; }
.${ALB}-de { display: block; margin-top: calc(var(--u) * 2); font: italic 500 calc(var(--u) * 13.5)/1.2 var(--latin); color: #8a6c33; }
.${ALB}-stats { display: grid; grid-template-columns: repeat(4, 1fr); margin: calc(var(--u) * 14) 0 0; border-top: 1px solid rgba(140, 108, 56, .55); border-bottom: 1px solid rgba(140, 108, 56, .55); }
.${ALB}-stat { display: grid; justify-items: center; gap: calc(var(--u) * 4); padding: calc(var(--u) * 10) 0; }
.${ALB}-stat + .${ALB}-stat { border-left: 1px solid rgba(140, 108, 56, .3); }
.${ALB}-stat span { font: 400 calc(var(--u) * 11)/1 var(--serif); letter-spacing: .08em; color: #6b573b; }
.${ALB}-stat b { font: 600 calc(var(--u) * 28)/1 var(--latin); color: #8a6c33; font-variant-numeric: lining-nums tabular-nums; }
.${ALB}-bars { margin-top: calc(var(--u) * 8); text-align: left; }
.${ALB}-bar { position: relative; display: flex; align-items: baseline; gap: calc(var(--u) * 8); height: calc(var(--u) * 24); color: #3b2f21; text-decoration: none; -webkit-tap-highlight-color: transparent; }
.${ALB}-bar span { flex: 1; font: 400 calc(var(--u) * 12.5)/calc(var(--u) * 20) var(--serif); }
.${ALB}-bar b { font: 500 calc(var(--u) * 12.5)/1 var(--latin); color: #7a6548; font-variant-numeric: lining-nums tabular-nums; }
.${ALB}-bar > i { position: absolute; left: 0; right: 0; bottom: calc(var(--u) * 3); height: calc(var(--u) * 1.6); background: rgba(140, 108, 56, .16); }
.${ALB}-bar > i > i { position: absolute; left: 0; top: 0; bottom: 0; width: calc(var(--p, 0) * 100%); background: #b8954c; }
.${ALB}-ghost .${ALB}-paper::after { background: linear-gradient(90deg, rgba(74, 50, 22, .34), rgba(74, 50, 22, 0) calc(var(--u) * 24)); }
.${ALB}-back, .${STP}-back { z-index: 6; }
.${ALB}-plate { position: absolute; left: 50%; bottom: 12px; z-index: 5; display: flex; align-items: center; height: 26px; padding: 0 20px; transform: translateX(-50%); border-radius: 2px; white-space: nowrap; background: var(--sc-brass-bg);
  box-shadow: inset 0 1px 1px rgba(255, 235, 190, .45), inset 0 -1px 1px rgba(60, 35, 5, .5), 0 2px 5px rgba(0, 0, 0, .55); }
.${ALB}-plate::before, .${ALB}-plate::after { content: ""; position: absolute; top: 50%; width: 5px; height: 5px; margin-top: -2.5px; border-radius: 50%; background: radial-gradient(circle at 35% 35%, #fbe7a6, #8a6220 70%); box-shadow: 0 0 0 .5px rgba(60, 35, 5, .6); }
.${ALB}-plate::before { left: 7px; }
.${ALB}-plate::after { right: 7px; }
.${ALB}-plate b { font: 600 13px/1 var(--sc-caps); letter-spacing: .16em; color: #4b3410; text-shadow: 0 1px 0 rgba(255, 240, 200, .45); }
.${ALB}-plate b i { font-style: normal; }
.${ALB}-plate .${ALB}-zh { font: 600 12px/1 var(--serif); letter-spacing: .2em; }
.${ALB}-toc { position: absolute; right: 4px; bottom: 5px; z-index: 6; height: 44px; min-width: 56px; margin: 0; padding: 0 10px 0 calc(10px + .24em); border: 0; background: none; color: #c9a75a; font: 600 13.5px/1 var(--serif); letter-spacing: .24em; -webkit-tap-highlight-color: transparent; }
/* the stamps on the album and held up: stampHtml as everywhere, without its filters (a box shadow and a wash instead) */
:is(.${ALB}, .${STP}) .stamp { isolation: isolate; }
:is(.${ALB}, .${STP}) .stamp.stamp.stamp, :is(.${ALB}, .${STP}) .stamp.stamp .fr img, .${ALB} a.stamp:active .sp { filter: none; }
.${ALB} .stamp .sp { animation: none; }
.${ALB} .stamp.earned::before { content: ""; position: absolute; inset: 1.5% 1.5% 0; z-index: -1; box-shadow: 0 1px 2px rgba(58, 40, 16, .38); }
.${ALB} .stamp.earned:is(.erst, .ms, .fest)::before { box-shadow: 0 1px 3px rgba(58, 40, 16, .4), 0 0 calc(var(--u) * 9) rgba(214, 165, 66, .55); }
:is(.${ALB}, .${STP}) .stamp.earned:not(.erst):not(.fest) .fr::after { content: ""; position: absolute; left: 4.5cqw; top: 4.5cqw; width: 77cqw; height: 71cqw; background: rgba(150, 104, 46, .1); pointer-events: none; }
.${ALB} .stamp.slot { color: #9c8b70; }
.${ALB} .stamp.slot .sp { border: 0; }
.${ALB} .stamp.slot.open { color: #8a6c33; }
.${ALB} .stamp.slot.open .sp { border: 1.5px dashed #b8954c; }
.${ALB}-pic, .${STP}-pic { opacity: 0; }
.${ALB}-pic.pl-muenzkabinett-in, .${STP}-pic.pl-muenzkabinett-in { opacity: 1; }
/* #/stamp/<date>: the stamp held up over the stand, its card under it */
.${STP}-stage { position: absolute; left: 0; right: 0; top: max(64px, calc(env(safe-area-inset-top) + 6px)); bottom: 56px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 22px; --k: 262px;
  --w: min(74vw, 300px, calc((100vh - var(--nav-h) - var(--dock-h) - env(safe-area-inset-bottom) - max(64px, calc(env(safe-area-inset-top) + 6px)) - var(--k)) / 1.2)); }
@supports (height: 100svh) { .${STP}-stage { --w: min(74vw, 300px, calc((100svh - var(--nav-h) - var(--dock-h) - env(safe-area-inset-bottom) - max(64px, calc(env(safe-area-inset-top) + 6px)) - var(--k)) / 1.2)); } }
.${STP}-credited .${STP}-stage { --k: 316px; } /* the card under the stamp (and the key under it) kept clear: a feast's picture credit is up to three lines more */
.${STP}-lift { position: relative; flex: none; width: var(--w); }
.${STP}-big { position: relative; }
.${STP}-big::before { content: ""; position: absolute; left: 4%; right: 4%; top: 6%; bottom: -1%; z-index: 0; pointer-events: none; box-shadow: 0 22px 34px rgba(0, 0, 0, .55), 0 6px 10px rgba(0, 0, 0, .35); }
.${STP}-big .stamp { position: relative; z-index: 1; rotate: 0deg; }
.${STP} .stamp:is(.erst, .ms, .fest)::before { content: ""; position: absolute; inset: 2%; z-index: -1; box-shadow: 0 0 22px rgba(214, 165, 66, .55); }
.${STP}-big.shiny { transform: perspective(720px) rotateY(calc(var(--gx, 0) * 10deg)) rotateX(calc(var(--gy, 0) * -10deg)); transition: transform .6s cubic-bezier(.2, .7, .2, 1); will-change: transform; }
.${STP}-big.shiny.lit { transition-duration: .12s; }
.${STP}-big.shiny .stamp { touch-action: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; cursor: grab; }
.${STP}-big.shiny.held .stamp { cursor: grabbing; }
.${STP}-big.lit .stamp .glare { opacity: 1; transition-duration: .15s; }
.${STP}-big.lit .stamp { --s-gold: #B8892E; }
.${STP}-big .flakes { top: 50%; z-index: 4; }
.${STP}-card { position: relative; flex: none; box-sizing: border-box; width: min(calc(var(--w) + 34px), 92vw); padding: 14px 18px 16px; text-align: center; color: #3b2f21;
  background: radial-gradient(120% 90% at 50% 20%, rgba(255, 251, 242, .5), rgba(255, 251, 242, 0) 65%), #ece2cf; box-shadow: 0 10px 24px rgba(0, 0, 0, .5), 0 2px 4px rgba(0, 0, 0, .35); }
.${STP}-card::before, .${STP}-card::after { content: ""; position: absolute; pointer-events: none; }
.${STP}-card::before { inset: 5px; border: 1px solid rgba(140, 108, 56, .45); }
.${STP}-card::after { inset: 8px; border: 1px solid rgba(140, 108, 56, .25); }
.${STP}-line { display: grid; justify-items: center; gap: 3px; margin: 0; }
.${STP}-line b { font: 600 24px/1.1 var(--latin); letter-spacing: .04em; color: #2a241c; }
.${STP}-line span { font: 400 13px/1.5 var(--serif); letter-spacing: .05em; color: #5b4c38; }
.${STP}-line i { font: italic 500 14.5px/1.3 var(--latin); color: #8a6c33; }
.${STP}-credit { margin: 6px 0 0; font: 400 11px/1.55 var(--serif); color: #7a6a52; }
.${STP}-go { position: relative; z-index: 1; display: inline-block; margin-top: 12px; padding: 9px 20px 9px calc(20px + .24em); border-radius: 2px; color: #ecd28c; font: 600 13px/1 var(--serif); letter-spacing: .24em; text-decoration: none;
  background: linear-gradient(rgba(104, 114, 60, .78), rgba(58, 66, 28, .9)), url(assets/shelf/leather.jpg) 0 0 / 200px auto, #4b5528; box-shadow: inset 0 0 0 1px rgba(222, 186, 104, .55), 0 2px 4px rgba(0, 0, 0, .3); -webkit-tap-highlight-color: transparent; }
.${STP}-hole { display: block; width: 92px; height: 110px; margin: 6px auto 0; border: 1px solid rgba(140, 108, 56, .42); box-shadow: inset 0 0 0 3px #ece2cf, inset 0 0 0 4px rgba(140, 108, 56, .24); }
.${STP}-empty p { margin: 12px 0 6px; font: 400 14px/1.6 var(--serif); color: #4a3c2a; }
.${STP}-empty a { position: relative; z-index: 1; color: #8a6c33; font: 600 13px/1 var(--serif); letter-spacing: .1em; }
.${STP}-gala .${STP}-big { perspective: 1000px; }
.${STP}-gala .${STP}-big .stamp { z-index: 2; transform-style: preserve-3d; }
.${STP}-sun { position: absolute; left: 50%; top: 50%; width: 170%; aspect-ratio: 1; translate: -50% -50%; border-radius: 50%; z-index: 0; pointer-events: none; opacity: .5;
  background: repeating-conic-gradient(from 0deg, color-mix(in srgb, var(--foil-hi) 70%, transparent) 0 4deg, transparent 4deg 12deg);
  -webkit-mask: radial-gradient(circle, #000 0 10%, transparent 60%); mask: radial-gradient(circle, #000 0 10%, transparent 60%); }
.${STP}-ring { position: absolute; inset: 0; z-index: 1; border: 2px solid var(--foil); opacity: 0; pointer-events: none; }
.${STP}-glint { position: absolute; inset: 0; z-index: 3; overflow: hidden; pointer-events: none; }
.${STP}-glint > i { position: absolute; top: 0; bottom: 0; left: 0; width: 60%; opacity: 0; transform: translateX(-120%); background: linear-gradient(115deg, rgba(255, 246, 214, 0) 20%, rgba(255, 246, 214, .5) 50%, rgba(255, 246, 214, 0) 80%); }
@media (prefers-reduced-motion: no-preference) {
  .${STP}-gala .${STP}-big .stamp { animation: erst-turn 1.5s cubic-bezier(.2, .85, .25, 1) both; }
  .${STP}-sun { animation: esun-wake 1.6s .5s ease-out both, esun 60s 2.1s linear infinite; }
  .${STP}-ring { animation: erst-ring 1.4s 1s cubic-bezier(.15, .7, .3, 1) both; }
  .${STP}-glint > i { animation: ${STP}-glint 1.3s 1.15s ease-in-out both; }
  .${STP}-in .stamp { animation: ${STP}-in .7s cubic-bezier(.2, 1.2, .3, 1) both; }
  @keyframes ${STP}-glint { 0% { opacity: 0; transform: translateX(-120%); } 15%, 85% { opacity: 1; } 100% { opacity: 0; transform: translateX(220%); } }
  @keyframes ${STP}-in { from { opacity: 0; transform: scale(.86); } }
}
`;
if (typeof document !== "undefined" && !document.querySelector(`style[data-${ALB}]`)) {
  const s = document.createElement("style"); s.setAttribute(`data-${ALB}`, ""); s.textContent = STYLE; document.head.append(s);
}

// ——— the leaves ———
// `m` (app.js viewStamps): pubs (the published issues, newest first), done (the dates stamped), today (the current issue's
// date), birds (the robins found), got, missed, nums (the yearbook's four numbers), cols (各欄: { c, r, t, name }, most read
// first), issue (an issue with its articles in the paper's order), from (the address left for this one), hash.
function albumPages(m) {
  const months = [];
  for (const i of m.pubs) { const ym = i.date.slice(0, 7), last = months[months.length - 1]; if (last?.ym === ym) last.list.push(i); else months.push({ ym, list: [i] }); }
  for (const mo of months) mo.got = mo.list.filter((i) => m.done.has(i.date)).length;
  const years = [...new Set(months.map((x) => x.ym.slice(0, 4)))].reverse(), pages = [];
  pages.push({ kind: "toc", key: "toc:0", years: years.slice(0, 2), first: true });
  for (let k = 2; k < years.length; k += 3) pages.push({ kind: "toc", key: `toc:${k}`, years: years.slice(k, k + 3) });
  for (const mo of months) for (let k = 0, n = Math.ceil(mo.list.length / PER); k < n; k++) pages.push({ kind: "mon", key: `mon:${mo.ym}:${k}`, mo, items: mo.list.slice(k * PER, (k + 1) * PER) });
  const cols = m.cols || [];
  pages.push({ kind: "yb", key: "yb:0", cols: cols.slice(0, 10), first: true });
  for (let k = 10; k < cols.length; k += 16) pages.push({ kind: "yb", key: `yb:${k}`, cols: cols.slice(k, k + 16) });
  return pages;
}
const foil = `<b class="${ALB}-foil">Briefmarken</b>`;
function monHtml(D, p) {
  const m = D.m, [y, mo] = p.mo.ym.split("-").map(Number), cells = [];
  for (let c = 0; c < PER; c++) {
    const i = p.items[c];
    if (!i) { cells.push(`<div class="${ALB}-cell" aria-hidden="true"></div>`); continue; }
    const earned = m.done.has(i.date), open = !earned && i.date === m.today;
    const h = stampHtml(m.issue(i), { earned, open, href: earned ? `#/stamp/${i.date}` : open ? `#/issue/${i.date}` : null, bird: m.birds.has(i.date) });
    cells.push(`<div class="${ALB}-cell" data-d="${esc(i.date)}">${lazyPics(h, `${ALB}-pic`)}</div>`);
  }
  return `<header class="${ALB}-head">${foil}<p class="${ALB}-mon"><span>${y} 年 ${mo} 月</span><i>${esc(MON_DE[mo - 1])}</i><b aria-label="這個月 ${p.mo.got} 張，共 ${p.mo.list.length} 天">${p.mo.got}／${p.mo.list.length}</b></p><i class="${ALB}-rule"></i></header>
    <div class="${ALB}-grid">${cells.join("")}</div>`;
}
function tocHtml(D, p) {
  const m = D.m, now = String(m.today || "").slice(0, 7);
  const top = !p.first ? "" : `<h2 class="${ALB}-title">郵票冊</h2><p class="${ALB}-note">每天把整份報紙讀完，就蓋出那天的郵票；錯過的日子就留一格空白。</p>`
    + (m.got ? `<p class="${ALB}-tally">集了 <b>${m.got}</b> 張，缺 <b>${m.missed}</b> 格${m.birds.size ? `・找到 <b>${m.birds.size}</b> 隻知更鳥` : ""}</p>` : `<p class="${ALB}-tally">第一張郵票等你今天讀完。</p>`);
  const cell = (y, k) => {
    const ym = `${y}-${String(k + 1).padStart(2, "0")}`, x = D.byYm.get(ym);
    if (!x) return `<span class="${ALB}-mo ${ALB}-off" aria-hidden="true"><b>${ZH_MON[k]}</b></span>`;
    return `<button class="${ALB}-mo${ym === now ? ` ${ALB}-now` : ""}" type="button" data-go="${x.at}" style="--p:${(x.got / x.n).toFixed(3)}" aria-label="${y} 年 ${k + 1} 月，${x.got}／${x.n}"><b>${ZH_MON[k]}</b><span>${x.got}／${x.n}</span><i></i></button>`;
  };
  const years = p.years.map((y) => `<div class="${ALB}-year"><b>${y}</b><div class="${ALB}-months">${ZH_MON.map((_, k) => cell(y, k)).join("")}</div></div>`).join("");
  return `<header class="${ALB}-head">${foil}</header><div class="${ALB}-body">${top}${years ? `<p class="${ALB}-sec"><span>目錄</span><i>Inhalt</i></p>${years}` : ""}</div>`;
}
function ybHtml(D, p) {
  const n = D.m.nums || { read: 0, time: ["0", "分鐘"], best: 0, fav: 0 };
  const stat = (k, v, u) => `<div class="${ALB}-stat"><span>${k}</span><b>${esc(v)}</b><span>${u}</span></div>`;
  const top = !p.first ? "" : `<h2 class="${ALB}-ttl">閱讀年鑑</h2><i class="${ALB}-de">Jahrbuch</i>
    <div class="${ALB}-stats">${stat("讀完", n.read, "篇")}${stat("約", n.time[0], n.time[1])}${stat("最長連續", n.best, "天")}${stat("收藏", n.fav, "篇")}</div>`;
  const bars = p.cols.map((x) => `<a class="${ALB}-bar" href="#/column/${esc(x.c)}" style="--p:${x.t ? (x.r / x.t).toFixed(3) : 0}"><span>${esc(x.name)}</span><b>${x.r} / ${x.t}</b><i><i></i></i></a>`).join("");
  return `<header class="${ALB}-head">${foil}</header><div class="${ALB}-body">${top}${p.cols.length ? `<p class="${ALB}-sec"><span>各欄</span><i>Rubriken</i><small>讀過 / 刊出</small></p><div class="${ALB}-bars">${bars}</div>` : ""}</div>`;
}
const zOf = (k) => 3 * (5000 - k); // the leaf before lies over this one, this one over the next
function leafLabel(D, k) {
  const p = D.pages[k];
  return p.kind === "mon" ? `${p.mo.ym.slice(0, 4)} 年 ${Number(p.mo.ym.slice(5))} 月` : p.kind === "toc" ? "目錄" : "閱讀年鑑";
}
function leafHtml(D, k, turned) {
  const p = D.pages[k], body = p.kind === "mon" ? monHtml(D, p) : p.kind === "toc" ? tocHtml(D, p) : ybHtml(D, p);
  return `<section class="${ALB}-leaf" data-p="${k}" aria-label="第 ${k + 1} 頁，${esc(leafLabel(D, k))}" style="z-index:${zOf(k)}${turned ? ";transform:rotateY(-90deg);opacity:0" : ""}"><div class="${ALB}-paper">${body}<span class="${ALB}-folio" aria-hidden="true">— ${k + 1} —</span></div><i class="${ALB}-shade" aria-hidden="true"></i><i class="${ALB}-dim" aria-hidden="true"></i></section>`;
}

let drawn = null; // the album just drawn (stampsAlbumHtml), for wireStampsAlbum
let mem = null; // the leaf on screen when the album was left (its key), for coming back to it
let lifted = null; // the stamp tapped in the album: its date and box, for #/stamp/<date> to rise from
let putBack = null; // the stamp held up when its page was left: its date and box, for the album to settle it into its frame
let alive = null; // the album or stamp page on screen

function startAt(D) {
  const { m, pages } = D, from = String(m.from || "");
  if (/^#\/stats/.test(String(m.hash || ""))) return D.yb;
  const st = /^#\/stamp\/(\d{4}-\d{2}-\d{2})/.exec(from);
  if (st) { const k = pages.findIndex((p) => p.kind === "mon" && p.items.some((i) => i.date === st[1])); if (k >= 0) return k; }
  if (mem && from && from !== "#/stamps") { const k = pages.findIndex((p) => p.key === mem); if (k >= 0) return k; }
  return m.got ? D.newest : 0; // no stamp yet: the contents, which say how one is earned
}

// #/stamps/album: the album, open on startAt's leaf, that leaf and the one either side drawn
export function stampsAlbumHtml(m) {
  const pages = albumPages(m), byYm = new Map();
  pages.forEach((p, k) => { if (p.kind === "mon" && !byYm.has(p.mo.ym)) byYm.set(p.mo.ym, { at: k, got: p.mo.got, n: p.mo.list.length }); });
  const mons = pages.map((p, k) => (p.kind === "mon" ? k : -1)).filter((k) => k >= 0);
  const D = { m, pages, byYm, newest: mons.length ? mons[0] : 0, yb: pages.findIndex((p) => p.kind === "yb") };
  D.at = startAt(D);
  drawn = D;
  const plate = m.got ? `Briefmarken<i> · </i>${ROMAN_N(m.got)}` : `<span class="${ALB}-zh">還沒有郵票</span>`;
  const leaves = [D.at - 1, D.at, D.at + 1].filter((k) => k >= 0 && k < pages.length).map((k) => leafHtml(D, k, k < D.at)).join("");
  return `<div class="${ALB}" tabindex="-1" aria-label="郵票冊，左右滑翻頁">
    <h1 class="${ALB}-sr">郵票冊</h1><p class="${ALB}-sr" aria-live="polite" data-live></p>
    <div class="${ALB}-book"><i class="${ALB}-cover" aria-hidden="true"></i><i class="${ALB}-block" aria-hidden="true"></i><div class="${ALB}-leaves">${leaves}</div></div>
    <a class="sc-back ${ALB}-back" data-back href="#/stamps" aria-label="返回">${BACK_SVG}</a>
    <span class="${ALB}-plate" aria-hidden="true"><b>${plate}</b></span>
    <button class="${ALB}-toc" type="button" aria-label="翻到目錄">目錄</button>
    <button class="${ALB}-sr" type="button" data-turn="-1">上一頁</button><button class="${ALB}-sr" type="button" data-turn="1">下一頁</button></div>`;
}

// pictures: a leaf's put in once it is in the page and shown once decoded; the next leaves' fetched ahead
const AHEAD = new Map();
function fetchAhead(url) {
  if (!url || AHEAD.has(url) || typeof Image === "undefined") return;
  const im = new Image(); im.referrerPolicy = "no-referrer"; im.decoding = "async"; im.src = url;
  AHEAD.set(url, im);
  if (AHEAD.size > 60) AHEAD.delete(AHEAD.keys().next().value);
}
function showPics(el) {
  for (const im of el.querySelectorAll("img[data-src]")) {
    const u = im.dataset.src; im.removeAttribute("data-src");
    im.referrerPolicy = "no-referrer"; im.src = u;
    (im.decode ? im.decode() : Promise.resolve()).then(() => { if (im.isConnected) im.classList.add("pl-muenzkabinett-in"); }, () => {});
  }
}

// Wire the album stampsAlbumHtml drew. Returns the function that lets it go (app.js cleanup).
export function wireStampsAlbum(root) {
  alive?.stop?.();
  const D = drawn;
  if (!root || !D) return () => {};
  const book = root.querySelector(`.${ALB}-book`), box = root.querySelector(`.${ALB}-leaves`), block = root.querySelector(`.${ALB}-block`);
  const live = root.querySelector("[data-live]"), toc = root.querySelector(`.${ALB}-toc`);
  const S = { root, i: D.at, leaves: new Map(), moving: false, off: false, L: null, nb: 0 };
  alive = S;
  const prep = (el) => { el.$sh = el.querySelector(`.${ALB}-shade`); el.$dim = el.querySelector(`.${ALB}-dim`); showPics(el); };
  for (const el of box.children) { S.leaves.set(Number(el.dataset.p), el); prep(el); }
  const probe = document.createElement("i"); probe.style.cssText = "position:absolute;top:0;height:env(safe-area-inset-top);visibility:hidden";
  root.append(probe); const TOP = Math.max(64, probe.offsetHeight + 6); probe.remove();
  const BAR = 56; // the back key, the brass and 目錄 under the album
  const layout = () => {
    const w = root.clientWidth || 402, h = root.clientHeight || 782;
    const s = Math.max(0.5, Math.min((w - 14) / BOOK.w, (h - TOP - BAR - 6) / BOOK.h, 1.3));
    const x = (w - BOOK.w * s) / 2, y = TOP + Math.max(0, (h - TOP - BAR - BOOK.h * s) / 2);
    book.style.cssText = `--u:${s.toFixed(4)}px;left:${x.toFixed(1)}px;top:${y.toFixed(1)}px`;
    S.L = { s, W: 372 * s };
  };
  layout();

  // ——— a leaf's angle on its spine: 0 lying flat, 90 standing up (turned away, out of sight) ———
  const setAngle = (el, a) => {
    if (!el) return;
    el.style.transform = a > 0.01 ? `rotateY(${(-a).toFixed(2)}deg)` : "";
    el.style.opacity = a >= 89.9 ? "0" : "";
    if (el.$sh) el.$sh.style.opacity = a > 0.01 ? (Math.sin((a * Math.PI) / 180) * 0.8).toFixed(3) : "0";
  };
  const setDim = (el, v) => { if (el?.$dim) el.$dim.style.opacity = v > 0.001 ? v.toFixed(3) : "0"; };
  const ensure = (k) => {
    if (k < 0 || k >= D.pages.length) return null;
    let el = S.leaves.get(k);
    if (el) return el;
    const t = document.createElement("div"); t.innerHTML = leafHtml(D, k, k < S.i); el = t.firstElementChild;
    el.inert = true; el.setAttribute("aria-hidden", "true");
    box.append(el); S.leaves.set(k, el); prep(el);
    return el;
  };
  const ahead = () => { for (const k of [S.i + 2, S.i - 2, S.i + 3]) { const p = D.pages[k]; if (p?.kind === "mon") for (const i of p.items) if (D.m.done.has(i.date)) fetchAhead(picOf(D.m.issue(i))); } };
  // at rest on leaf S.i: the one either side kept (the one before turned up), the others let go; the neighbours made a moment later
  function settle() {
    for (const [k, el] of S.leaves) {
      if (k < S.i - 1 || k > S.i + 1) { el.remove(); S.leaves.delete(k); continue; }
      el.style.visibility = ""; setAngle(el, k < S.i ? 90 : 0); setDim(el, 0);
      const cur = k === S.i; el.inert = !cur; el.setAttribute("aria-hidden", String(!cur));
    }
    mem = D.pages[S.i]?.key;
    const onToc = D.pages[S.i]?.kind === "toc";
    toc.textContent = onToc ? "最新" : "目錄"; toc.setAttribute("aria-label", onToc ? "翻到最新一頁" : "翻到目錄");
    if (live) live.textContent = `第 ${S.i + 1} 頁，共 ${D.pages.length} 頁，${leafLabel(D, S.i)}`;
    const after = D.pages.length - 1 - S.i, n = Math.min(4, Math.ceil(after / 6)); // the leaves still to come, as the edge of the block
    block.style.boxShadow = Array.from({ length: n }, (_, j) => `${j + 1}px ${(j + 1) * 0.6}px 0 ${j % 2 ? "#e6dbc6" : "#cbbd9f"}`).join(",") || "none";
    clearTimeout(S.nb);
    S.nb = setTimeout(() => { if (S.off || S.moving || p) return; ensure(S.i + 1); ensure(S.i - 1); ahead(); }, 80);
  }

  // ——— turning ———
  const ease = "cubic-bezier(.25,.6,.3,1)";
  function animateTurn(el, under, a0, a1, ms, done, delay = 0) {
    if (!el) { done(); return; }
    if (!ms) { setAngle(el, a1); setDim(under, 0); done(); return; }
    el.style.opacity = "";
    const N = 8, kf = [], ks = [], kd = [];
    for (let j = 0; j <= N; j++) {
      const a = a0 + ((a1 - a0) * j) / N;
      kf.push({ transform: `rotateY(${(-a).toFixed(2)}deg)`, opacity: a >= 89.9 ? 0 : 1 });
      ks.push({ opacity: Math.sin((a * Math.PI) / 180) * 0.8 });
      kd.push({ opacity: 1 - a / 90 });
    }
    const o = { duration: ms, delay, easing: ease, fill: "both" };
    const an = [el.animate(kf, o), el.$sh?.animate(ks, o), under?.$dim?.animate(kd, o)].filter(Boolean);
    Promise.all(an.map((x) => x.finished)).then(() => { if (S.off) return; setAngle(el, a1); setDim(under, 0); an.forEach((x) => x.cancel()); done(); }, () => {});
  }
  // finish a turn the finger began (q: dir 1 on, -1 back; prog 0…1 of the way; end: the last leaf, only lifted a little)
  function finishTurn(q, go, v = 0) {
    const el = S.leaves.get(q.k), under = q.under >= 0 ? S.leaves.get(q.under) : null;
    const a0 = q.end ? 10 * q.prog : q.dir > 0 ? 90 * q.prog : 90 * (1 - q.prog);
    const a1 = q.end ? 0 : (q.dir > 0) === go ? 90 : 0;
    const ms = calm() ? 0 : Math.round(Math.max(150, Math.min(420, (420 * Math.abs(a1 - a0)) / 90 / (1 + v))));
    S.moving = true;
    animateTurn(el, under, a0, a1, ms, () => { S.moving = false; if (go && !q.end) S.i += q.dir; settle(); });
  }
  function setUp(q) { // the leaf the turn moves and the one under it
    if (q.dir > 0) {
      q.k = S.i; q.under = S.i + 1;
      if (!ensure(S.i + 1)) { q.under = -1; q.end = true; }
    } else {
      q.k = S.i - 1; q.under = S.i;
      if (!ensure(S.i - 1)) return false;
      const el = S.leaves.get(q.k); el.style.visibility = "";
    }
    return true;
  }
  function turn(dir) { // a whole turn (the buttons read out to a screen reader)
    if (S.moving || S.off) return;
    const q = { dir, prog: 0 };
    if (!setUp(q) || q.end) return;
    finishTurn(q, true);
  }
  // a riffle to leaf k: the leaves in between go by as two blank ones, then k lies open
  function jump(k) {
    if (S.moving || S.off || k === S.i || k < 0 || k >= D.pages.length) return;
    if (Math.abs(k - S.i) === 1) { turn(k - S.i); return; }
    const fwd = k > S.i, cur = S.leaves.get(S.i);
    for (const [j, el] of S.leaves) if (j !== S.i) el.style.visibility = "hidden";
    const tgt = ensure(k); tgt.style.visibility = ""; setAngle(tgt, fwd ? 0 : 90);
    if (calm()) { S.i = k; settle(); return; }
    S.moving = true;
    const ghosts = [1, 2].map((n) => {
      const g = document.createElement("div"); g.className = `${ALB}-leaf ${ALB}-ghost`; g.setAttribute("aria-hidden", "true");
      g.innerHTML = `<div class="${ALB}-paper"></div><i class="${ALB}-shade"></i>`; g.$sh = g.querySelector(`.${ALB}-shade`);
      g.style.zIndex = String(fwd ? zOf(S.i) - n : zOf(S.i) + n); setAngle(g, fwd ? 0 : 90); box.append(g);
      return g;
    });
    const seq = fwd ? [cur, ...ghosts] : [...ghosts, tgt];
    let left = seq.length;
    seq.forEach((el, n) => animateTurn(el, null, fwd ? 0 : 90, fwd ? 90 : 0, 300, () => {
      if (--left) return;
      ghosts.forEach((g) => g.remove()); S.moving = false; S.i = k; settle();
    }, n * 75));
  }

  // ——— the finger ———
  let p = null, swallow = false, raf = 0, want = 0;
  const frame = () => {
    raf = 0;
    if (!p || p.mode !== "x" || p.k === undefined) return;
    const a = p.end ? 10 * want : p.dir > 0 ? 90 * want : 90 * (1 - want);
    setAngle(S.leaves.get(p.k), a);
    if (p.under >= 0) setDim(S.leaves.get(p.under), p.end ? 0 : 1 - a / 90);
  };
  const onDown = (e) => {
    if (e.button > 0 || !e.isPrimary) return;
    p = { x: e.clientX, y: e.clientY, id: e.pointerId, mode: "", vx: 0, lx: e.clientX, lt: performance.now(), prog: 0, under: -1 };
  };
  const onMove = (e) => {
    if (!p || e.pointerId !== p.id) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y, now = performance.now();
    if (!p.mode) {
      if (Math.hypot(dx, dy) < 9) return;
      p.mode = S.moving ? "none" : Math.abs(dx) > Math.abs(dy) * 1.1 ? "x" : "y";
      try { root.setPointerCapture(e.pointerId); } catch { /* gone */ }
      if (p.mode === "x") { clearTimeout(S.nb); p.dir = dx < 0 ? 1 : -1; if (!setUp(p)) p.mode = "none"; }
    }
    p.vx = (e.clientX - p.lx) / Math.max(1, now - p.lt); p.lx = e.clientX; p.lt = now;
    if (p.mode !== "x") return;
    p.prog = Math.max(0, Math.min(1, (-p.dir * dx) / (S.L.W * 0.8)));
    want = p.prog;
    if (!raf) raf = requestAnimationFrame(frame);
  };
  const onUp = (e) => {
    if (!p || e.pointerId !== p.id) return;
    const q = p; p = null;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (!q.mode) return; // a tap: the click does it
    swallow = true; setTimeout(() => { swallow = false; }, 0);
    if (q.mode === "y") { if (e.clientY - q.y < -60 && !S.moving) setTimeout(() => root.querySelector("[data-back]")?.click(), 0); return; } // up steps back (社長 12-05 退回改往上滑)
    if (q.mode !== "x") return;
    const fling = Math.abs(q.vx) > 0.35 && Math.sign(q.vx) === -q.dir;
    finishTurn(q, !q.end && (q.prog > 0.32 || (q.prog > 0.04 && fling)), Math.abs(q.vx));
  };
  const onCancel = (e) => { if (p && e.pointerId === p.id) { const q = p; p = null; if (raf) { cancelAnimationFrame(raf); raf = 0; } if (q.mode === "x") finishTurn(q, false); } };
  const onClick = (e) => {
    if (swallow) { e.preventDefault(); e.stopPropagation(); return; }
    const t = e.target;
    if (t.closest("[data-back]")) return;
    if (S.moving) { e.preventDefault(); e.stopPropagation(); return; }
    if (t.closest(`.${ALB}-toc`)) { e.preventDefault(); jump(D.pages[S.i]?.kind === "toc" ? D.newest : 0); return; }
    const go = t.closest("[data-go]"); if (go) { e.preventDefault(); jump(Number(go.dataset.go)); return; }
    const tn = t.closest("[data-turn]"); if (tn) { e.preventDefault(); turn(Number(tn.dataset.turn)); return; }
    const st = t.closest('a.stamp[href^="#/stamp/"]');
    if (st) { lifted = { date: st.closest("[data-d]")?.dataset.d, r: st.getBoundingClientRect(), t: performance.now() }; tiltGrant(); } // 郵票反光: the tap that opens a stamp may ask for the motion sensor
  };
  const onTouch = (e) => e.stopPropagation(); // a swipe down here is not 下拉更新 (pull.js listens on document)
  root.addEventListener("pointerdown", onDown);
  root.addEventListener("pointermove", onMove);
  root.addEventListener("pointerup", onUp);
  root.addEventListener("pointercancel", onCancel);
  root.addEventListener("click", onClick, true);
  root.addEventListener("touchstart", onTouch, { passive: true });
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => { if (!root.isConnected) { S.stop(); return; } layout(); }) : null;
  ro?.observe(root);
  const gone = root.parentNode && typeof MutationObserver === "function" ? new MutationObserver(() => { if (!root.isConnected) S.stop(); }) : null;
  gone?.observe(root.parentNode, { childList: true });

  settle();
  // back from the stamp held up: it settles into its frame
  const back = putBack; putBack = null;
  if (back && performance.now() - back.t < 2500 && !calm()) {
    const st = S.leaves.get(S.i)?.querySelector(`.${ALB}-cell[data-d="${back.date}"] > .stamp`);
    if (st) {
      const r = st.getBoundingClientRect(), b = back.r, cell = st.parentElement;
      const dx = b.left + b.width / 2 - (r.left + r.width / 2), dy = b.top + b.height / 2 - (r.top + r.height / 2);
      cell.style.zIndex = "3";
      st.animate([{ transform: `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) scale(${(b.width / r.width).toFixed(4)})` }, { transform: "none" }], { duration: 440, easing: "cubic-bezier(.3,.7,.2,1)" })
        .finished.then(() => { cell.style.zIndex = ""; }, () => { cell.style.zIndex = ""; });
    }
  }
  S.stop = () => {
    if (S.off) return; S.off = true;
    clearTimeout(S.nb); if (raf) cancelAnimationFrame(raf);
    root.removeEventListener("pointerdown", onDown); root.removeEventListener("pointermove", onMove); root.removeEventListener("pointerup", onUp);
    root.removeEventListener("pointercancel", onCancel); root.removeEventListener("click", onClick, true); root.removeEventListener("touchstart", onTouch);
    ro?.disconnect(); gone?.disconnect();
    if (alive === S) alive = null;
  };
  S.turn = turn; S.jump = jump; S.pages = D.pages.length;
  root.focus({ preventScroll: true });
  return S.stop;
}

// #/stamp/<date>: the stamp held up over the stand (`issue` with its articles in order, or null: no stamp in that frame yet)
export function stampsCloseHtml(issue, date, { bird = false } = {}) {
  const back = `<a class="sc-back ${STP}-back" data-back href="#/stamps/album" aria-label="返回">${BACK_SVG}</a>`;
  if (!issue) return `<div class="${STP} ${STP}-none" data-date="${esc(date)}"><h1 class="${ALB}-sr">郵票冊</h1><div class="${STP}-stage"><div class="${STP}-card ${STP}-empty"><i class="${STP}-hole" aria-hidden="true"></i><p>這一格還沒有郵票。</p><a href="#/stamps/album">回郵票冊</a></div></div>${back}</div>`;
  // 創刊紀念郵票 opens with a show (the owner, 2026-11-08: 點開來個特效): it turns in out of the dark like a coin, a glint runs
  // across it, a ring of light goes out, a sunburst wakes behind it and keeps turning, gold flakes fall (app.js goldRain);
  // 期數紀念郵票 and 紀念郵票 the same, the milestone ahead of a feast on its day, as on the stamp itself
  const erst = Number(issue.no) === 1, ms = milestoneOf(issue.no), fest = erst || ms ? null : feastOf(date), gala = erst || Boolean(fest || ms);
  const show = gala ? `<i class="${STP}-sun" aria-hidden="true"></i><i class="${STP}-ring" aria-hidden="true"></i>` : "";
  return `<div class="${STP}${gala ? ` ${STP}-gala` : ""}${fest?.pic ? ` ${STP}-credited` : ""}" data-date="${esc(date)}">
    <h1 class="${ALB}-sr">郵票 ${esc(issueNr(issue.no))}</h1>
    <div class="${STP}-stage"><div class="${STP}-lift"><div class="${STP}-big">${show}${lazyPics(stampHtml(issue, { earned: true, bird }), `${STP}-pic`)}${gala ? `<i class="${STP}-glint" aria-hidden="true"><i></i></i>` : ""}</div></div>
      <div class="${STP}-card"><p class="${STP}-line"><b>${esc(issueNr(issue.no))}</b><span>${esc(fmtDate(date))}${fest || ms ? `・${esc((ms || fest).zh)}紀念郵票` : ""}</span><i>${esc(fmtDate(date, "de"))}</i></p>${fest?.pic ? `<p class="${STP}-credit">${esc(fest.pic.credit)}</p>` : ""}
      <a class="${STP}-go" href="#/issue/${esc(date)}">看這一期</a></div></div>${back}</div>`;
}

// Wire it: the rise from the album, 郵票反光 (motion.js shine), the show, and the ways back (the key, up, a tap on the stand).
// `rain`: app.js goldRain; `back`: one step back (history, or the album when opened cold). Returns the function that lets go.
export function wireStampsClose(root, { rain = null, back = null } = {}) {
  alive?.stop?.();
  if (!root) return () => {};
  const S = { off: false, swallow: false };
  alive = S;
  const date = root.dataset.date, lift = root.querySelector(`.${STP}-lift`), big = root.querySelector(`.${STP}-big`), card = root.querySelector(`.${STP}-card`);
  const gala = root.classList.contains(`${STP}-gala`);
  if (big) showPics(big);
  const from = lifted && lifted.date === date && performance.now() - lifted.t < 2500 ? lifted.r : null;
  lifted = null;
  if (lift && from && !gala && !calm()) { // from its frame in the album, up to here
    const r = lift.getBoundingClientRect(), dx = from.left + from.width / 2 - (r.left + r.width / 2), dy = from.top + from.height / 2 - (r.top + r.height / 2);
    lift.animate([{ transform: `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) scale(${(from.width / r.width).toFixed(4)})` }, { transform: "none" }], { duration: 460, easing: "cubic-bezier(.2,.8,.2,1)" });
    card?.animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 380, delay: 200, easing: "ease-out", fill: "backwards" });
  } else if (big && !gala) big.classList.add(`${STP}-in`);
  const stopShine = big ? shine(big) : () => {};
  const rainT = gala && rain && big ? setTimeout(() => { if (!S.off) rain(big); }, 1050) : 0;
  const goBack = () => { if (back) back(); else root.querySelector("[data-back]")?.click(); };
  let p = null;
  const onDown = (e) => { p = e.button > 0 || e.target.closest(".stamp, a, button") ? null : { x: e.clientX, y: e.clientY, id: e.pointerId }; };
  const onUp = (e) => {
    if (!p || e.pointerId !== p.id) return;
    const q = p; p = null; const dx = e.clientX - q.x, dy = e.clientY - q.y;
    if (Math.hypot(dx, dy) < 9) return; // a tap: the click does it
    S.swallow = true; setTimeout(() => { S.swallow = false; }, 0);
    if (dy < -60 && -dy > Math.abs(dx)) goBack(); // up steps back
  };
  // a tap on the stand (not the stamp, not a link) puts it back, as closing a thing held up to look at
  const onClick = (e) => { if (S.swallow) { e.preventDefault(); e.stopPropagation(); return; } if (e.target.closest("a, button, .stamp")) return; goBack(); };
  const onTouch = (e) => e.stopPropagation(); // no 下拉更新 here
  root.addEventListener("pointerdown", onDown);
  root.addEventListener("pointerup", onUp);
  root.addEventListener("click", onClick, true);
  root.addEventListener("touchstart", onTouch, { passive: true });
  S.stop = () => {
    if (S.off) return; S.off = true;
    clearTimeout(rainT); stopShine();
    root.removeEventListener("pointerdown", onDown); root.removeEventListener("pointerup", onUp); root.removeEventListener("click", onClick, true); root.removeEventListener("touchstart", onTouch);
    if (lift && lift.isConnected && date) putBack = { date, r: lift.getBoundingClientRect(), t: performance.now() };
    if (alive === S) alive = null;
  };
  return S.stop;
}
// The page on screen, if any (a measuring probe turns the album's leaves with it).
export const stampsLive = () => alive;
