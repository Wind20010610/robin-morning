import { objectURL, paintedImage, painted, hasObject, fieldArt } from "./objects.js";
// 百靈誌樣張「30 秒遭遇頁」（#/bailing/try；編輯部自訂，2026-12-07）。
// 劇本照 Gemini 第三輪第五節（借玩法），數字照《百靈誌_系統設計_v0》第 5、6、8 節；字照種類表（下面 SP）。
// 只有這個檔、try.css、sw.js 的 SHELL 與 app.js drawRoute 的一行屬於這頁；class 前綴 bl-，儲存鍵 rm.bailing.。
// 圖：畫師的分層在 art/<畫法>/{molch2,scene,page}/，還沒交的用 art/_stub/ 的灰色替身（READY 那張表決定）。
// 動畫只動 transform 與 opacity；prefers-reduced-motion 時直接切換。離開這頁（app.js 的 cleanup）時拆掉所有監聽、
// 計時器、動畫，關掉 AudioContext。
// 生靈（molch2）的圖一律經 art.js 讀（三、10 起；新舊兩種 manifest 都對）；場景、紙、molch3 剪影照這裡原本的讀法。
import { artInfo, artEl, artSrcs, layerUrl, decodeUrls, decodeEl, oilFile, SHINY as SHINY_COLOR } from "./art.js";

// 抄自 sp4 1afd2e5 assets/bailing/species.json：molch2、families.pluvia、rarity uncommon＝少見（v0 第 4 節）。
// 種類表定稿、整套做的時候改讀那份檔，這裡不再抄。
const SP = Object.freeze({
  zh: "赤紋雨蠑螈",
  de: "Der Rotgestreifte Regenmolch",
  latin: "Salamandra pluvialis",
  family: { zh: "雨水鱗靈", de: "Regenschupper" },
  rarity: "少見",
  length_cm: 18,
  source: "老普林尼在《博物志》裡記下一個說法：火蠑螈冷得能把火撲滅。他自己並不全信。後來有人猜，是牠躲在潮濕的柴堆裡，柴一丟進火爐，牠就從火裡爬了出來。",
  tempers: ["逢雨便出", "愛躲苔下", "看人不眨眼"],
});
// v0 第 5、6 節（sp4 rules.catch 同一組數字）。樣張的結果是劇本定的（第一次一定掙脫、第二次收服），
// 這組數字只用來決定共鳴環亮不亮、穩不穩。
const CATCH = { base: 0.4, bronze: 1, silver: 1.6, timing: 1.3, nectar: 1.2, nectarMax: 2, cap: 0.95 };

// 哪幾份畫師的圖已經交了（true＝用 art/<畫法>/<部分>/ 的檔與 manifest.json；false＝用 art/_stub/ 的替身）。
// molch3 只有甲 kupfer 畫剪影，兩種畫法的「下一階」都用它。
const READY = {
  kupfer: { molch2: true, scene: true, page: true },
  oel: { molch2: true, scene: true, page: true },
  molch3: true, // kupfer/molch3/silhouette.svg 23:18 交了（1200×900，直接放進頁面 next 框；它沒有 manifest，也用不到）
};
const STYLES = ["kupfer", "oel"]; // 甲、乙
const KEY = "rm.bailing.try.style";
export const VIEWS = [["sketch", "速寫"], ["engraving", "銅版"], ["plate", "典藏"], ["shiny", "異色"]];
export const SHINY = Object.entries(SHINY_COLOR).map(([k, c]) => [`shiny-${k}`, c]); // 月光白→金箔→青花（色票只寫在 art.js；這個舊形狀留給還在 import 的人）

// 版面（舞台座標：寬 402、從頁頂安全區往下算；社長的 iPhone 是 402×874、上 62／下 34）。
// 可點的東西都在舞台 y 638 以上（＝畫面 CSS y 700，留給播放列與 home 條），避開左下 x 4～48。
const W = 402;
export const SCOPE = { x: 11, y: 50, d: 380, lens: 340 };
export const LENS = { x: SCOPE.x + (SCOPE.d - SCOPE.lens) / 2, y: SCOPE.y + (SCOPE.d - SCOPE.lens) / 2 };
export const RADAR = { x: 83, y: 438, w: 236, h: 72, cells: [26, 92, 158], cy: 10, cs: 52 };
export const SLOT_C = { x: 201, y: 576 }; // 中間那格（手上的那一樣）的中心
export const SLOT_S = { x: 292, y: 604 }; // 銀響環收在托上的位置
export const BELL_SIDE = { x: 344, y: 612 }; // 換上銀環時，鈴退到托的右邊
export const HOVER = { x: 201, y: LENS.y + 96 }; // 拋出去的鈴懸在哪
export const NEED_H = 748; // 舞台要放得下的高度
// 圖鑑頁：畫師的紙（1200×1800）縮成寬 372 的一張卡（底在 y 604），放在頁頂銅牌下面；「再來一次」銅牌整塊放在卡的下面
// （608～638，仍在舞台 y 640＝畫面 CSS y 702 以上）
export const SHEET = { x: 15, y: 46, w: 372 };
export const AGAIN = { w: 168, h: 30, y: 608 };
// 蠑螈那一框下緣三樣東西的位置（相對 creature 框：蠟印中心離左邊、身長脾氣離左邊、郵戳左上角離右下角）
export const UNDER = { kupfer: { seal: 38.2, cap: 75, pm: [-66, -51] }, oel: { seal: 16, cap: 52, pm: [-68, -62] } };

const RM = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

// ——— 小工具 ———
const rnd = (a, b) => a + Math.random() * (b - a);
const f1 = (v) => Math.round(v * 10) / 10;
export function twToday() { // 台灣時間今天，2026.12.07
  const d = new Date(Date.now() + 8 * 3600e3);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}.${p(d.getUTCMonth() + 1)}.${p(d.getUTCDate())}`;
}
function readStyle() { try { const v = localStorage.getItem(KEY); return STYLES.includes(v) ? v : "kupfer"; } catch { return "kupfer"; } }
function saveStyle(v) { try { localStorage.setItem(KEY, v); } catch { /* 私密模式：只是不記 */ } }
function seeded(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// 一圈不規則的點連成平滑的閉合路徑（蠟印外緣）
export function blobPath(cx, cy, r, n, amp, seed) {
  const R = seeded(seed), pts = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, rr = r + (R() - 0.5) * 2 * amp + amp * 0.6 * Math.sin(a * 3 + 1.3); pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]); }
  let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    d += `C${f1(p1[0] + (p2[0] - p0[0]) / 6)} ${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)} ${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])} ${f1(p2[1])}`;
  }
  return d + "Z";
}
export const polar = (cx, cy, r, a) => [f1(cx + r * Math.cos(a)), f1(cy + r * Math.sin(a))];

// ——— 器物（自己用 SVG 畫；兩種畫法共用同一套） ———
// 共用的漸層：放在頁面裡一個不佔位的 <svg>，其他行內 SVG 用 url(#bl-…) 指過去。
export function defsSvg() {
  const st = (o, c, a = 1) => `<stop offset="${o}" stop-color="${c}"${a < 1 ? ` stop-opacity="${a}"` : ""}/>`;
  return `<svg class="bl-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>
<linearGradient id="bl-brassA" x1="0" y1="0" x2="1" y2="1">${st(0, "#3b2608")}${st(0.14, "#7d571c")}${st(0.27, "#cfa14a")}${st(0.35, "#f8e3a0")}${st(0.42, "#dcb05a")}${st(0.56, "#7a531a")}${st(0.68, "#a87b30")}${st(0.8, "#ecc979")}${st(0.9, "#9a6d26")}${st(1, "#3a2507")}</linearGradient>
<linearGradient id="bl-brassB" x1="1" y1="0" x2="0" y2="1">${st(0, "#fff3c8", 0)}${st(0.3, "#fff3c8", 0.55)}${st(0.38, "#fff3c8", 0)}${st(0.62, "#2a1a05", 0)}${st(0.74, "#2a1a05", 0.5)}${st(0.86, "#2a1a05", 0)}</linearGradient>
<linearGradient id="bl-brassH" x1="0" y1="0" x2="1" y2="0">${st(0, "#2c1b06")}${st(0.1, "#6e4b17")}${st(0.24, "#c4943f")}${st(0.31, "#f4d88e")}${st(0.35, "#fff4cc")}${st(0.41, "#e0b45c")}${st(0.58, "#8d6220")}${st(0.74, "#b98a38")}${st(0.84, "#e6c271")}${st(0.93, "#7a541a")}${st(1, "#2a1905")}</linearGradient>
<linearGradient id="bl-brassV" x1="0" y1="0" x2="0" y2="1">${st(0, "#f6dc98")}${st(0.16, "#dcb060")}${st(0.48, "#a27530")}${st(0.8, "#6e4a17")}${st(1, "#3e290a")}</linearGradient>
<linearGradient id="bl-brassD" x1="0" y1="0" x2="1" y2="1">${st(0, "#1e1204")}${st(0.4, "#5a3c10")}${st(0.6, "#8a6324")}${st(1, "#26180a")}</linearGradient>
<linearGradient id="bl-bevel" x1="0" y1="0" x2="0" y2="1">${st(0, "#fff2c4", 0.9)}${st(0.45, "#fff2c4", 0.05)}${st(0.55, "#1c1003", 0.05)}${st(1, "#1c1003", 0.9)}</linearGradient>
<radialGradient id="bl-screw" cx=".36" cy=".3" r=".78">${st(0, "#fff3c6")}${st(0.25, "#dcb260")}${st(0.65, "#7a5419")}${st(1, "#2b1a05")}</radialGradient>
<radialGradient id="bl-garnet" cx=".38" cy=".32" r=".7">${st(0, "#ffb3a6")}${st(0.3, "#c0273a")}${st(0.75, "#5e0614")}${st(1, "#2a0208")}</radialGradient>
<radialGradient id="bl-sapphire" cx=".38" cy=".32" r=".7">${st(0, "#cfe1ff")}${st(0.3, "#3a64c0")}${st(0.75, "#122a66")}${st(1, "#060f2a")}</radialGradient>
<linearGradient id="bl-ebony" x1="0" y1="0" x2="1" y2="0">${st(0, "#070504")}${st(0.28, "#33261b")}${st(0.4, "#75604a")}${st(0.5, "#2a1f16")}${st(1, "#050302")}</linearGradient>
<linearGradient id="bl-silver" x1="0" y1="0" x2="1" y2="1">${st(0, "#fbfcff")}${st(0.18, "#c9cfd8")}${st(0.36, "#767d88")}${st(0.5, "#eef2f7")}${st(0.6, "#ffffff")}${st(0.78, "#8b929c")}${st(1, "#40464e")}</linearGradient>
<linearGradient id="bl-silverB" x1="1" y1="0" x2="0" y2="1">${st(0, "#ffffff", 0)}${st(0.32, "#ffffff", 0.7)}${st(0.4, "#ffffff", 0)}${st(0.7, "#20242a", 0)}${st(0.8, "#20242a", 0.45)}${st(0.9, "#20242a", 0)}</linearGradient>
<radialGradient id="bl-silverBall" cx=".35" cy=".3" r=".8">${st(0, "#ffffff")}${st(0.3, "#d5dae2")}${st(0.7, "#7d848e")}${st(1, "#3d434b")}</radialGradient>
<linearGradient id="bl-glass" x1="0" y1="0" x2="1" y2="0">${st(0, "#ffffff", 0.3)}${st(0.12, "#ffffff", 0.07)}${st(0.5, "#e8f2ec", 0.03)}${st(0.84, "#ffffff", 0.08)}${st(1, "#ffffff", 0.32)}</linearGradient>
<linearGradient id="bl-nectar" x1="0" y1="0" x2="0" y2="1">${st(0, "#ffd06a")}${st(0.28, "#e0901f")}${st(0.7, "#93460a")}${st(1, "#4a1c02")}</linearGradient>
<radialGradient id="bl-nectarGlow" cx=".5" cy=".55" r=".5">${st(0, "#ffe6a0", 0.85)}${st(0.45, "#f7b84a", 0.35)}${st(1, "#e08a20", 0)}</radialGradient>
<radialGradient id="bl-caustic" cx=".5" cy=".5" r=".5">${st(0, "#ffc860", 0.55)}${st(1, "#ffc860", 0)}</radialGradient>
<linearGradient id="bl-cork" x1="0" y1="0" x2="1" y2="0">${st(0, "#6a4220")}${st(0.35, "#b58556")}${st(0.6, "#9b6c40")}${st(1, "#563519")}</linearGradient>
<radialGradient id="bl-wax" cx=".42" cy=".4" r=".62">${st(0, "#b52630")}${st(0.55, "#8a101a")}${st(0.86, "#5c0810")}${st(1, "#360307")}</radialGradient>
<radialGradient id="bl-waxHi" cx=".3" cy=".24" r=".5">${st(0, "#ffc2b8", 0.6)}${st(1, "#ffc2b8", 0)}</radialGradient>
<linearGradient id="bl-waxRim" x1="0" y1="0" x2="1" y2="1">${st(0, "#e0525b")}${st(0.4, "#9a1520")}${st(1, "#3a0408")}</linearGradient>
<linearGradient id="bl-waxPit" x1="0" y1="0" x2="1" y2="1">${st(0, "#3c0309")}${st(0.5, "#6e0b14")}${st(1, "#8f1821")}</linearGradient>
<linearGradient id="bl-gold" x1="0" y1="0" x2="1" y2="1">${st(0, "#fff6e0")}${st(0.28, "#eac06a")}${st(0.52, "#a9711d")}${st(0.78, "#f3d58f")}${st(1, "#6f420c")}</linearGradient>
<radialGradient id="bl-ringGlow" cx=".5" cy=".5" r=".5">${st(0, "#e9b45a", 0)}${st(0.78, "#e9b45a", 0)}${st(0.9, "#f1c97a", 0.6)}${st(0.95, "#fbe6bb", 0.25)}${st(1, "#e9b45a", 0)}</radialGradient>
<radialGradient id="bl-star" cx=".5" cy=".5" r=".5">${st(0, "#fffaf0")}${st(0.25, "#f8e2a8")}${st(0.6, "#d39a3a", 0.55)}${st(1, "#b47a22", 0)}</radialGradient>
<radialGradient id="bl-velvet" cx=".5" cy=".25" r=".85">${st(0, "#5c1724")}${st(0.55, "#3a0c16")}${st(1, "#1a0409")}</radialGradient>
<radialGradient id="bl-lensVig" cx=".5" cy=".5" r=".5">${st(0, "#000", 0)}${st(0.72, "#000", 0)}${st(0.92, "#0c0703", 0.38)}${st(1, "#0c0703", 0.78)}</radialGradient>
<linearGradient id="bl-lensHi" x1="0" y1="0" x2="1" y2="1">${st(0, "#fffaf0", 0.32)}${st(0.35, "#fffaf0", 0.04)}${st(0.5, "#fffaf0", 0)}</linearGradient>
<filter id="bl-ink" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.6" xChannelSelector="R" yChannelSelector="G" result="d"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.2 1.75" result="m"/><feComposite in="d" in2="m" operator="in"/></filter>
<linearGradient id="bl-giltA" x1="0" y1="0" x2="1" y2="1">${st(0, "#4a2a06")}${st(0.12, "#8a5a14")}${st(0.24, "#c8902c")}${st(0.33, "#f0cc7c")}${st(0.38, "#fff6dc")}${st(0.44, "#e8be66")}${st(0.56, "#9a6618")}${st(0.68, "#c08a2a")}${st(0.8, "#f2d48a")}${st(0.9, "#a8741f")}${st(1, "#4a2c08")}</linearGradient>
<linearGradient id="bl-giltH" x1="0" y1="0" x2="1" y2="0">${st(0, "#3a2005")}${st(0.1, "#7c4e10")}${st(0.22, "#c48c2a")}${st(0.3, "#efcb7a")}${st(0.34, "#fff7e0")}${st(0.4, "#e6bb62")}${st(0.57, "#93601a")}${st(0.72, "#bd8628")}${st(0.83, "#ecc978")}${st(0.92, "#865814")}${st(1, "#341d04")}</linearGradient>
<linearGradient id="bl-giltLine" x1="0" y1="0" x2="1" y2="1">${st(0, "#8a5a14")}${st(0.3, "#d9a441")}${st(0.5, "#f6dca0")}${st(0.7, "#c8922e")}${st(1, "#7a4c10")}</linearGradient>
<linearGradient id="bl-flow" x1="0" y1="0" x2="1" y2="0">${st(0, "#fff3d0", 0)}${st(0.35, "#f6d98f", 0.35)}${st(0.5, "#fffaf0", 0.85)}${st(0.65, "#f6d98f", 0.35)}${st(1, "#fff3d0", 0)}</linearGradient>
<filter id="bl-hammer" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".12" numOctaves="2" seed="5" result="n"/><feDiffuseLighting in="n" surfaceScale="2.2" diffuseConstant="1.08" lighting-color="#fff2d6" result="d"><feDistantLight azimuth="235" elevation="50"/></feDiffuseLighting><feComposite in="SourceGraphic" in2="d" operator="arithmetic" k1="1.12" k2="0" k3="0" k4="0" result="m"/><feSpecularLighting in="n" surfaceScale="2.2" specularConstant=".85" specularExponent="24" lighting-color="#fff6dc" result="s"><feDistantLight azimuth="235" elevation="54"/></feSpecularLighting><feComposite in="s" in2="SourceAlpha" operator="in" result="s2"/><feComposite in="m" in2="s2" operator="arithmetic" k1="0" k2="1" k3=".5" k4="0" result="o"/><feComposite in="o" in2="SourceAlpha" operator="in"/></filter>
<filter id="bl-hammerFine" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".21" numOctaves="2" seed="8" result="n"/><feDiffuseLighting in="n" surfaceScale="1.25" diffuseConstant="1.04" lighting-color="#fff2d6" result="d"><feDistantLight azimuth="235" elevation="56"/></feDiffuseLighting><feComposite in="SourceGraphic" in2="d" operator="arithmetic" k1="1.06" k2="0" k3="0" k4="0" result="m"/><feSpecularLighting in="n" surfaceScale="1.25" specularConstant=".5" specularExponent="26" lighting-color="#fff6dc" result="s"><feDistantLight azimuth="235" elevation="58"/></feSpecularLighting><feComposite in="s" in2="SourceAlpha" operator="in" result="s2"/><feComposite in="m" in2="s2" operator="arithmetic" k1="0" k2="1" k3=".45" k4="0" result="o"/><feComposite in="o" in2="SourceAlpha" operator="in"/></filter>
<filter id="bl-nap" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85 .35" numOctaves="2" seed="9"/><feColorMatrix type="matrix" values="0 0 0 0 .1  0 0 0 0 .02  0 0 0 0 .03  0 0 0 .5 -.12"/><feComposite in2="SourceGraphic" operator="in"/></filter>
</defs></svg>`;
}
// 螺絲：頭、一字槽、槽邊的亮線
function screw(cx, cy, r, rot) {
  const a = (rot * Math.PI) / 180, dx = Math.cos(a) * r * 0.78, dy = Math.sin(a) * r * 0.78;
  return `<circle cx="${cx}" cy="${cy}" r="${f1(r * 1.32)}" fill="#2a1905" opacity=".55"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#bl-screw)"/><circle cx="${cx}" cy="${cy}" r="${f1(r - 0.4)}" fill="none" stroke="#fff0c0" stroke-opacity=".35" stroke-width=".5"/>`
    + `<line x1="${f1(cx - dx)}" y1="${f1(cy - dy)}" x2="${f1(cx + dx)}" y2="${f1(cy + dy)}" stroke="#2a1704" stroke-width="${f1(r * 0.32)}" stroke-linecap="round"/><line x1="${f1(cx - dx + 0.5)}" y1="${f1(cy - dy + 0.6)}" x2="${f1(cx + dx + 0.5)}" y2="${f1(cy + dy + 0.6)}" stroke="#ffe9b0" stroke-opacity=".5" stroke-width=".45"/>`;
}
// 觀測鏡的銅框（380×380，鏡片半徑 170）
export function bezelSvg() {
  if (hasObject("bezel")) return painted("bezel", "bl-bezel", 380, 380);
  const C = 190;
  let knurl = "", knurlHi = "", rosette = "", beads = "";
  for (let i = 0; i < 200; i++) {
    const a = (i / 200) * Math.PI * 2, b = a + Math.PI / 200;
    const [x0, y0] = polar(C, C, 185.6, a), [x1, y1] = polar(C, C, 189.6, a);
    const [u0, v0] = polar(C, C, 185.6, b), [u1, v1] = polar(C, C, 189.6, b);
    knurl += `M${x0} ${y0}L${x1} ${y1}`; knurlHi += `M${u0} ${v0}L${u1} ${v1}`;
  }
  for (let i = 0; i < 72; i++) { const [x, y] = polar(C, C, 176.5, (i / 72) * Math.PI * 2); rosette += `<circle cx="${x}" cy="${y}" r="8.2"/>`; }
  for (let i = 0; i < 110; i++) { const [x, y] = polar(C, C, 167.8, (i / 110) * Math.PI * 2); beads += `<circle cx="${x}" cy="${y}" r="1.05"/>`; }
  let screws = "", jewels = "";
  [45, 135, 225, 315].forEach((deg, i) => { const [x, y] = polar(C, C, 176.5, (deg * Math.PI) / 180); screws += `<circle cx="${x}" cy="${y}" r="8.4" fill="url(#bl-brassD)"/>` + screw(x, y, 5.6, 20 + i * 47); });
  [0, 90, 180, 270].forEach((deg) => {
    const a = (deg * Math.PI) / 180, [x, y] = polar(C, C, 176.5, a);
    jewels += `<g transform="translate(${x} ${y}) rotate(${deg + 90})"><path d="M0 -10 C4 -6 6 -3 6 0 C6 3 4 6 0 10 C-4 6 -6 3 -6 0 C-6 -3 -4 -6 0 -10Z" fill="url(#bl-brassD)" stroke="#f3d690" stroke-opacity=".55" stroke-width=".6"/><ellipse rx="3.6" ry="5.4" fill="url(#bl-garnet)"/><ellipse cx="-1.1" cy="-1.9" rx="1.1" ry="1.5" fill="#fff" opacity=".7"/></g>`;
  });
  return `<svg class="bl-bezel" viewBox="0 0 380 380" aria-hidden="true">
<defs><clipPath id="bl-band"><path d="M190 1.5A188.5 188.5 0 1 1 189.9 1.5ZM190 18A172 172 0 1 0 190.1 18Z" clip-rule="evenodd"/></clipPath></defs>
<path d="M190 0A190 190 0 1 1 189.99 0ZM190 20A170 170 0 1 0 190.01 20Z" fill="url(#bl-giltA)" fill-rule="evenodd" filter="url(#bl-hammer)"/>
<path d="M190 0A190 190 0 1 1 189.99 0ZM190 20A170 170 0 1 0 190.01 20Z" fill="url(#bl-brassB)" fill-rule="evenodd" opacity=".5"/>
<path d="${knurl}" stroke="#2a1704" stroke-opacity=".7" stroke-width=".9"/><path d="${knurlHi}" stroke="#fff0c0" stroke-opacity=".38" stroke-width=".6"/>
<circle cx="190" cy="190" r="189.3" fill="none" stroke="#1c1003" stroke-width="1.2"/>
<circle cx="190" cy="190" r="185" fill="none" stroke="#2a1704" stroke-opacity=".6" stroke-width=".7"/><circle cx="190" cy="190" r="184.4" fill="none" stroke="#fff0c0" stroke-opacity=".45" stroke-width=".5"/>
<g clip-path="url(#bl-band)"><g fill="none" stroke="#3b2306" stroke-opacity=".34" stroke-width=".45">${rosette}</g><g fill="none" stroke="#fff3c8" stroke-opacity=".2" stroke-width=".35" transform="translate(.5 .6)">${rosette}</g></g>
<circle cx="190" cy="190" r="170.6" fill="none" stroke="#2a1704" stroke-opacity=".65" stroke-width=".8"/><circle cx="190" cy="190" r="171.2" fill="none" stroke="#fff0c0" stroke-opacity=".4" stroke-width=".5"/>
<circle cx="190" cy="190" r="168" fill="none" stroke="url(#bl-brassD)" stroke-width="4.2"/>
<g fill="#f6dc98" opacity=".75">${beads}</g>
<circle cx="190" cy="190" r="165.7" fill="none" stroke="#0e0802" stroke-width="1.2"/><circle cx="190" cy="190" r="166.6" fill="none" stroke="#ffe7a8" stroke-opacity=".5" stroke-width=".6"/>
<path d="M58 112A150 150 0 0 1 112 58" fill="none" stroke="#fffbe8" stroke-opacity=".75" stroke-width="2.2" stroke-linecap="round" transform="translate(-14 -14) scale(1.07)"/>
${screws}${jewels}
</svg>`;
}
// 鏡片上的玻璃：邊緣暗角、銅框落在玻璃上的影子、左上的反光
export function glassSvg() {
  return `<svg class="bl-glass" viewBox="0 0 340 340" aria-hidden="true">
<circle cx="170" cy="170" r="170" fill="url(#bl-lensVig)"/>
<g opacity=".4">${paintedImage("glint",30,10,118,82)}</g>
<path d="M170 0A170 170 0 0 0 0 170A170 170 0 0 1 170 8A170 170 0 0 1 340 170A170 170 0 0 0 170 0Z" fill="#0a0602" opacity=".5"/>
<path d="M36 128C54 66 112 26 176 22C120 40 70 84 52 144C46 140 40 134 36 128Z" fill="url(#bl-lensHi)"/>
<path d="M246 40C262 46 278 58 288 70C286 74 282 76 278 74C268 62 256 52 242 46C242 42 244 40 246 40Z" fill="#fff" opacity=".16"/>
<circle cx="170" cy="170" r="169.2" fill="none" stroke="#fff3d6" stroke-opacity=".28" stroke-width="1"/>
</svg>`;
}
// 三格剪影雷達的銅板（236×72）
export function radarSvg() {
  let wins = "";
  RADAR.cells.forEach((x) => { wins += `<rect x="${x - 3}" y="${RADAR.cy - 3}" width="${RADAR.cs + 6}" height="${RADAR.cs + 6}" rx="7" fill="url(#bl-brassD)"/><rect x="${x - 1.2}" y="${RADAR.cy - 1.2}" width="${RADAR.cs + 2.4}" height="${RADAR.cs + 2.4}" rx="6" fill="#0c0703"/><rect x="${x - 3}" y="${RADAR.cy - 3}" width="${RADAR.cs + 6}" height="${RADAR.cs + 6}" rx="7" fill="none" stroke="url(#bl-bevel)" stroke-width="1.2" transform="rotate(180 ${x + RADAR.cs / 2} ${RADAR.cy + RADAR.cs / 2})"/>`; });
  const scroll = (x, flip) => `<g transform="translate(${x} 36) scale(${flip ? -1 : 1} 1)" fill="none" stroke-linecap="round"><path d="M0 -14C-8 -14 -10 -4 -4 -2C0 -1 1 -6 -2 -7M0 14C-8 14 -10 4 -4 2C0 1 1 6 -2 7M-6 0H6" stroke="#3b2306" stroke-opacity=".7" stroke-width=".9"/><path d="M0 -14C-8 -14 -10 -4 -4 -2C0 -1 1 -6 -2 -7M0 14C-8 14 -10 4 -4 2C0 1 1 6 -2 7M-6 0H6" stroke="#fff3c8" stroke-opacity=".35" stroke-width=".5" transform="translate(.5 .6)"/></g>`;
  if (hasObject("radar")) return painted("radar","bl-radar-plate",236,72,wins);
  return `<svg class="bl-radar-plate" viewBox="0 0 236 72" aria-hidden="true">
<rect x="0" y="0" width="236" height="72" rx="10" fill="url(#bl-brassA)"/>
<rect x="0" y="0" width="236" height="72" rx="10" fill="url(#bl-brassB)" opacity=".6"/>
<rect x=".6" y=".6" width="234.8" height="70.8" rx="9.6" fill="none" stroke="url(#bl-bevel)" stroke-width="1.4"/>
<rect x="5.5" y="5.5" width="225" height="61" rx="6.5" fill="none" stroke="#3b2306" stroke-opacity=".6" stroke-width=".7"/><rect x="6.1" y="6.2" width="225" height="61" rx="6.5" fill="none" stroke="#fff3c8" stroke-opacity=".35" stroke-width=".45"/>
${wins}${screw(12.5, 36, 4.2, 30)}${screw(223.5, 36, 4.2, 110)}${scroll(10.5, false)}${scroll(225.5, true)}
</svg>`;
}
// 每一格上面的玻璃反光
export const cellGlass = `<svg class="bl-cell-glass" viewBox="0 0 52 52" aria-hidden="true"><path d="M3 18C6 9 13 4 24 3C14 7 8 12 6 22Z" fill="#fff" opacity=".22"/><rect x=".5" y=".5" width="51" height="51" rx="5.5" fill="none" stroke="#000" stroke-opacity=".7"/></svg>`;
// 托盤：黃銅框、酒紅絨布（340×100）
export function traySvg() {
  if (hasObject("tray")) return painted("tray", "bl-tray-svg", 340, 100);
  return `<svg class="bl-tray-svg" viewBox="0 0 340 100" aria-hidden="true">
<rect x="0" y="10" width="340" height="88" rx="10" fill="#120804" opacity=".55"/>
<rect x="0" y="6" width="340" height="88" rx="10" fill="url(#bl-brassA)"/><rect x="0" y="6" width="340" height="88" rx="10" fill="url(#bl-brassB)" opacity=".55"/>
<rect x=".6" y="6.6" width="338.8" height="86.8" rx="9.6" fill="none" stroke="url(#bl-bevel)" stroke-width="1.3"/>
<rect x="9" y="15" width="322" height="70" rx="5" fill="url(#bl-velvet)"/><rect x="9" y="15" width="322" height="70" rx="5" filter="url(#bl-nap)" fill="#000"/>
<rect x="9" y="15" width="322" height="70" rx="5" fill="none" stroke="#0c0204" stroke-width="2.2"/><path d="M14 16H326" stroke="#000" stroke-opacity=".6" stroke-width="5"/>
<rect x="7.4" y="13.4" width="325.2" height="73.2" rx="6" fill="none" stroke="url(#bl-bevel)" stroke-width="1" transform="rotate(180 170 50)"/>
<ellipse cx="${SLOT_S.x - 31}" cy="70" rx="34" ry="11" fill="#000" opacity=".45"/>
${screw(7.5, 50, 3.4, 15)}${screw(332.5, 50, 3.4, 75)}
</svg>`;
}
// 雨露花蜜小瓶（56×104）：軟木塞、封蠟、麻繩、銅頸圈、玻璃（折射、高光）、琥珀液面
export function vialSvg() {
  if (hasObject("nectar")) return painted("nectar", "bl-vial-svg", 56, 104, '<g class="bl-liq"><ellipse cx="28" cy="62" rx="13" ry="3" fill="#ffeb9a" opacity=".23"/><path d="M21 65Q27 71 33 64" fill="none" stroke="#fff0b3" opacity=".65" stroke-width="1.4"/></g>' );
  const body = "M21 31L21 40C21 46 4 50 4 70C4 90 16 101 28 101C40 101 52 90 52 70C52 50 35 46 35 40L35 31Z";
  const inner = "M23 41C23 47 7 51 7 70C7 88 17 98.4 28 98.4C39 98.4 49 88 49 70C49 51 33 47 33 41Z";
  let pores = ""; const R = seeded(7); for (let i = 0; i < 14; i++) pores += `<circle cx="${f1(20 + R() * 16)}" cy="${f1(7 + R() * 12)}" r="${f1(0.35 + R() * 0.5)}"/>`;
  return `<svg class="bl-vial-svg" viewBox="0 0 56 104" aria-hidden="true"><defs><clipPath id="bl-vialIn"><path d="${inner}"/></clipPath></defs>
<ellipse cx="28" cy="101.5" rx="22" ry="3.2" fill="#000" opacity=".5"/>
<ellipse cx="30" cy="102" rx="20" ry="4" fill="url(#bl-caustic)" class="bl-caus"/>
<path d="${body}" fill="#0d1410" opacity=".22"/>
<g clip-path="url(#bl-vialIn)"><g class="bl-liq"><rect x="0" y="57" width="56" height="50" fill="url(#bl-nectar)"/><ellipse cx="28" cy="80" rx="20" ry="17" fill="url(#bl-nectarGlow)"/><ellipse cx="28" cy="57.2" rx="24" ry="2.6" fill="#ffe7a6" opacity=".9"/><path d="M8 57.6Q28 60.4 48 57.6" fill="none" stroke="#fff6d8" stroke-width=".7" opacity=".9"/><circle cx="20" cy="76" r="1.3" fill="none" stroke="#fff3c0" stroke-width=".5" opacity=".8"/><circle cx="33" cy="68" r=".9" fill="none" stroke="#fff3c0" stroke-width=".45" opacity=".7"/><circle cx="26" cy="88" r="1.7" fill="none" stroke="#fff3c0" stroke-width=".5" opacity=".6"/><ellipse cx="34" cy="93" rx="9" ry="3" fill="#3a1602" opacity=".35"/></g></g>
<path d="${body}" fill="url(#bl-glass)"/>
<path d="${body}" fill="none" stroke="#1c140c" stroke-opacity=".7" stroke-width="1.2"/>
<path d="M10 62C9 74 12 86 19 93" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".55"/><path d="M12.5 56C14 53 17 51 20 50" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".7"/>
<path d="M46 66C47 76 45 84 41 90" fill="none" stroke="#fff" stroke-width=".9" stroke-linecap="round" opacity=".35"/><circle cx="16" cy="58" r="1.3" fill="#fff" opacity=".9"/>
<path d="M23.4 32V40.5M32.6 32V40.5" stroke="#fff" stroke-opacity=".35" stroke-width=".7"/>
<rect x="18" y="23" width="20" height="9" rx="1.6" fill="url(#bl-brassH)"/><path d="M18 25.6H38M18 29.4H38" stroke="#3b2306" stroke-opacity=".6" stroke-width=".5"/><path d="M18 26.2H38" stroke="#fff3c8" stroke-opacity=".45" stroke-width=".4"/>
<path d="M19.5 7C19.5 4 23 2.6 28 2.6C33 2.6 36.5 4 36.5 7V23H19.5Z" fill="url(#bl-cork)"/><g fill="#4a2c12" opacity=".7">${pores}</g>
<path d="M18.6 9C18.6 4.4 23 2 28 2C33 2 37.4 4.4 37.4 9C37.4 11 36.6 12.6 35.8 13.2C35.4 15.8 35 18.6 34 18.6C33 18.6 33 15 32.4 13.8C30 14.4 25 14.4 22.6 13.8C22.2 15.4 21.8 16.6 21 16.6C20 16.6 19.8 14 19.4 12.6C18.8 11.8 18.6 10.4 18.6 9Z" fill="url(#bl-wax)"/>
<path d="M21.4 6.6C23 4.6 26 3.8 29 3.9" fill="none" stroke="#ffc9bf" stroke-width=".9" stroke-linecap="round" opacity=".65"/>
<path d="M17.6 21.4C22 22.6 34 22.6 38.4 21.4M17.8 23.2C22 24.4 34 24.4 38.2 23.2" fill="none" stroke="#c9b28a" stroke-width=".9"/><path d="M17.6 21.9C22 23.1 34 23.1 38.4 21.9" fill="none" stroke="#5a4426" stroke-width=".35" opacity=".8"/>
<path d="M38 22.4C42 24 43 28 41 31.6C40 33.4 41.6 35.6 43.4 34.6" fill="none" stroke="#c9b28a" stroke-width=".85" stroke-linecap="round"/>
</svg>`;
}
// 黃銅鈴（90×120）：烏木柄、銅頸圈、鈴身、刻花、鈴舌
export function bellSvg() {
  if (hasObject("bronze")) return painted("bronze", "bl-bell-svg", 90, 120);
  const body = "M30 43C28 58 24 74 16 92C12 100 8 104 6 108C6 111 12 113.4 45 113.4C78 113.4 84 111 84 108C82 104 78 100 74 92C66 74 62 58 60 43Z";
  const eng = (d) => `<path d="${d}" fill="none" stroke="#2e1a03" stroke-opacity=".82" stroke-width=".78" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#fff2c4" stroke-opacity=".42" stroke-width=".4" stroke-linecap="round" transform="translate(.45 .55)"/>`;
  let petals = ""; for (let i = 0; i < 8; i++) petals += `<ellipse cx="45" cy="74.4" rx="1.9" ry="4.4" transform="rotate(${i * 45} 45 79)"/>`;
  const vine = "M45 67C39 63 31 66 31.5 73C32 78.5 38 79.5 39.5 75.5C40.6 72.6 37.6 70.6 35.8 72.6M45 67C51 63 59 66 58.5 73C58 78.5 52 79.5 50.5 75.5C49.4 72.6 52.4 70.6 54.2 72.6M45 90C37 93 27 91 24.6 98M45 90C53 93 63 91 65.4 98M29 84C26 86 24.4 89 25 92M61 84C64 86 65.6 89 65 92M45 60V63.4";
  return `<svg class="bl-bell-svg" viewBox="0 0 90 120" aria-hidden="true">
<ellipse cx="45" cy="115.6" rx="38" ry="4.4" fill="#000" opacity=".5"/>
<path d="${body}" fill="url(#bl-giltH)" filter="url(#bl-hammerFine)"/>
<path d="${body}" fill="url(#bl-brassB)" opacity=".3"/>
${eng("M29.6 50.5Q45 54 60.4 50.5")}${eng("M28.9 54.2Q45 57.8 61.1 54.2")}${eng("M9.4 101Q45 108.4 80.6 101")}${eng("M8 104.6Q45 111.6 82 104.6")}
${eng(vine)}<g fill="none" stroke="#3a2205" stroke-opacity=".7" stroke-width=".55">${petals}</g><circle cx="45" cy="79" r="1.6" fill="#3a2205" opacity=".75"/>
<path d="M34.4 47C33 62 30 80 22 98" fill="none" stroke="#fffbe8" stroke-width="2.8" stroke-linecap="round" opacity=".55"/><path d="M36.4 48C35.6 58 34 66 31.6 74" fill="none" stroke="#fff" stroke-width="1" stroke-linecap="round" opacity=".7"/>
<path d="M67 60C69 72 72 82 77 92" fill="none" stroke="#fff3c8" stroke-width="1.1" stroke-linecap="round" opacity=".3"/>
<ellipse cx="45" cy="109.4" rx="38.6" ry="4.6" fill="#1d1205"/><path d="M6.6 109.6C12 113.6 78 113.6 83.4 109.6" fill="none" stroke="#ffe6a0" stroke-width=".9" opacity=".8"/>
<circle cx="47" cy="113" r="4.6" fill="url(#bl-screw)"/><circle cx="45.6" cy="111.6" r="1.2" fill="#fff" opacity=".6"/>
<ellipse cx="45" cy="43.6" rx="16.4" ry="3.6" fill="url(#bl-brassH)"/><ellipse cx="45" cy="42.4" rx="15" ry="2.4" fill="none" stroke="#fff3c8" stroke-opacity=".5" stroke-width=".5"/>
<rect x="38.6" y="35" width="12.8" height="8" rx="2" fill="url(#bl-brassH)"/><path d="M38.6 37.6H51.4M38.6 40.6H51.4" stroke="#3a2205" stroke-opacity=".6" stroke-width=".5"/>
<path d="M40.2 35C39.6 28 39.4 22 41 16.6H49C50.6 22 50.4 28 49.8 35Z" fill="url(#bl-ebony)"/><path d="M42.6 19C42 24 42 29 42.6 33.6" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width=".9" stroke-linecap="round"/>
<ellipse cx="45" cy="16.4" rx="6.4" ry="2.1" fill="url(#bl-brassH)"/>
<circle cx="45" cy="9.4" r="6.6" fill="url(#bl-screw)"/><circle cx="43" cy="7.4" r="1.8" fill="#fff" opacity=".7"/><circle cx="45" cy="9.4" r="6.6" fill="none" stroke="#2a1704" stroke-opacity=".5" stroke-width=".6"/>
</svg>`;
}
// 銀響環（64×64）：銀圈（管狀的明暗）、鏨花帶、頂上一顆藍寶石、裡面掛三顆小響鈴
export function silverSvg() {
  if (hasObject("silver")) return painted("silver", "bl-silver-svg", 64, 64);
  let jingles = "";
  [242, 270, 298].forEach((deg, i) => {
    const a = (deg * Math.PI) / 180, [x, y] = polar(32, 30, 17.2, a), by = y + (i === 1 ? 7.4 : 6);
    jingles += `<path d="M${x} ${y}V${f1(by - 3)}" stroke="#8d949e" stroke-width=".8"/><circle cx="${x}" cy="${f1(by)}" r="3.4" fill="url(#bl-silverBall)"/><path d="M${f1(x - 2)} ${f1(by + 0.9)}H${f1(x + 2)}" stroke="#2a2e34" stroke-width=".7" stroke-linecap="round"/><circle cx="${f1(x - 1.1)}" cy="${f1(by - 1.2)}" r=".75" fill="#fff" opacity=".9"/>`;
  });
  return `<svg class="bl-silver-svg" viewBox="0 0 64 64" aria-hidden="true">
<ellipse cx="32" cy="60" rx="22" ry="2.8" fill="#000" opacity=".4"/>
${jingles}
<circle cx="32" cy="30" r="21" fill="none" stroke="#30353d" stroke-width="8.6"/>
<circle cx="32" cy="30" r="21" fill="none" stroke="url(#bl-silver)" stroke-width="7.2"/>
<circle cx="32" cy="30" r="22.4" fill="none" stroke="url(#bl-silverB)" stroke-width="2.2" opacity=".9"/>
<circle cx="32" cy="30" r="19.4" fill="none" stroke="#252a31" stroke-opacity=".5" stroke-width="1.2"/>
<circle cx="32" cy="30" r="21" fill="none" stroke="#2b3038" stroke-opacity=".38" stroke-width=".5" stroke-dasharray="2.6 1.4"/>
<circle cx="32" cy="30" r="23.6" fill="none" stroke="#1e2228" stroke-opacity=".6" stroke-width=".5"/><circle cx="32" cy="30" r="18.4" fill="none" stroke="#1e2228" stroke-opacity=".6" stroke-width=".5"/>
<path d="M14.2 22A19.6 19.6 0 0 1 24.6 11.6" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".95"/><path d="M46 46A19.6 19.6 0 0 1 38 49.6" fill="none" stroke="#fff" stroke-width=".8" stroke-linecap="round" opacity=".45"/>
<g transform="translate(32 6.2)"><circle r="4" fill="url(#bl-silverBall)"/><circle r="2.6" fill="url(#bl-sapphire)"/><circle cx="-.9" cy="-1" r=".7" fill="#fff" opacity=".85"/></g>
</svg>`;
}
// 黃金共鳴環（200×200）
export function ringSvg() {
  if (hasObject("ring")) return `<svg viewBox="0 0 200 200" aria-hidden="true">${paintedImage("ring",9,9,182,182)}</svg>`;
  let ticks = "";
  for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2, [x0, y0] = polar(100, 100, i % 4 ? 85.6 : 83.4, a), [x1, y1] = polar(100, 100, 88.6, a); ticks += `M${x0} ${y0}L${x1} ${y1}`; }
  let diamonds = "";
  [0, 90, 180, 270].forEach((deg) => { const [x, y] = polar(100, 100, 92, (deg * Math.PI) / 180); diamonds += `<path d="M${x} ${f1(y - 4)}L${f1(x + 2.6)} ${y}L${x} ${f1(y + 4)}L${f1(x - 2.6)} ${y}Z" fill="url(#bl-gold)" transform="rotate(${deg + 90} ${x} ${y})"/>`; });
  return `<svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="89.4" fill="none" stroke="url(#bl-gold)" stroke-width="1.8"/><circle cx="100" cy="100" r="82.6" fill="none" stroke="url(#bl-gold)" stroke-width=".7" opacity=".85"/>
<path d="${ticks}" stroke="#f1cf85" stroke-width=".7" opacity=".85"/>${diamonds}
<circle cx="100" cy="100" r="95" fill="none" stroke="#fbe6bb" stroke-width=".5" stroke-dasharray="1.5 6" opacity=".8"/></svg>`;
}
export const ringGlowSvg = `<svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="100" fill="url(#bl-ringGlow)"/></svg>`;
// 細金星（四角星＋光芒）
export const starSvg = painted("star","bl-oil-star",60,60) || `<svg viewBox="-30 -30 60 60" aria-hidden="true"><circle r="16" fill="url(#bl-star)"/><path d="M0 -29L3 -3L29 0L3 3L0 29L-3 3L-29 0L-3 -3Z" fill="#f8e2a8"/><path d="M0 -20L1.4 -1.4L20 0L1.4 1.4L0 20L-1.4 1.4L-20 0L-1.4 -1.4Z" fill="#fffaf0"/><path d="M0 -14L1.2 -1.2L14 0L1.2 1.2L0 14L-1.2 1.2L-14 0L-1.2 -1.2Z" fill="#fff" transform="rotate(45)"/></svg>`;
// 深紅蠟印（120×120）：不規則的蠟緣、厚度、壓下去的凹面、珠邊、水滴裡盤著一隻蠑螈（雨滴印，sp4 families.pluvia.seal.look）
export function sealSvg(id) {
  if (hasObject("wax-pluvia")) return painted("wax-pluvia", "bl-seal-svg", 120, 120, "", id ? `id="${id}"` : "");
  const outer = blobPath(60, 60, 53, 34, 3.4, 11), lip = blobPath(60, 61.6, 51.6, 34, 3.2, 11);
  let pearls = ""; for (let i = 0; i < 40; i++) { const [x, y] = polar(60, 60, 33.6, (i / 40) * Math.PI * 2); pearls += `<circle cx="${x}" cy="${y}" r="1.25"/>`; }
  const drop = "M60 33C66 44 77 55 77 68C77 79.4 69.4 87 60 87C50.6 87 43 79.4 43 68C43 55 54 44 60 33Z";
  const newt = "M60.6 47.6C67.6 50 71.4 57.6 69.4 65.2C67.4 72.6 59.6 76.6 53.6 73C48.6 70 49.2 63 54.6 61.8C58.6 60.9 61.2 64.6 58.6 67.2";
  const legs = "M64.6 52.6L68.6 49.8M66.8 56.8L71 57.6M51.6 69.4L47.8 71.6M54.4 74.4L52.8 78.4";
  const emb = (d, w, extra = "") => `<path d="${d}" fill="none" stroke="#300207" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" transform="translate(-.8 -.8)" ${extra}/><path d="${d}" fill="none" stroke="#e1616a" stroke-opacity=".75" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" transform="translate(.7 .7)" ${extra}/><path d="${d}" fill="none" stroke="#9a1822" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
  return `<svg class="bl-seal-svg" viewBox="0 0 120 120" aria-hidden="true"${id ? ` id="${id}"` : ""}>
<path d="${outer}" fill="#1c0204" opacity=".5" transform="translate(2.4 3.2)"/>
<path d="${lip}" fill="#4a050b"/>
<path d="${outer}" fill="url(#bl-wax)"/>
<path d="${outer}" fill="url(#bl-waxHi)"/>
<circle cx="60" cy="60" r="40.6" fill="none" stroke="url(#bl-waxRim)" stroke-width="6.4"/>
<circle cx="60" cy="60" r="37.4" fill="url(#bl-waxPit)"/>
<circle cx="60" cy="60" r="37.4" fill="none" stroke="#2a0206" stroke-width="1.4" opacity=".8"/>
<g fill="#b4313b" opacity=".85">${pearls}</g><g fill="#ff9a9f" opacity=".35" transform="translate(-.4 -.4)">${pearls}</g>
${emb(drop, 2.2)}${emb(newt, 3.4)}${emb(legs, 1.6)}<circle cx="61.4" cy="47.4" r="2.6" fill="#9a1822" stroke="#300207" stroke-width=".6"/>
<path d="M28 34C34 24 46 17.6 58 17" fill="none" stroke="#ffd0c8" stroke-width="1.8" stroke-linecap="round" opacity=".55"/>
<path d="M90 92C84 99 74 103.6 64 104" fill="none" stroke="#1c0204" stroke-width="1.6" stroke-linecap="round" opacity=".4"/>
</svg>`;
}
// 郵戳（日期、台中・微雨、首次收錄；照 brief 的格式 2026.12.07・台中・微雨・首次收錄）
export function postmarkSvg(date) {
  return `<svg class="bl-pm-svg" viewBox="0 0 120 120" role="img" aria-label="${date}・台中・微雨・首次收錄"><defs>
<path id="bl-pmTop" d="M24 62A36 36 0 0 1 96 62"/><path id="bl-pmBot" d="M22 60A38 38 0 0 0 98 60"/></defs>
<g filter="url(#bl-ink)" fill="#2b2440" stroke="#2b2440">
${paintedImage("postmark",1,1,118,118) || '<circle cx="60" cy="60" r="52" fill="none" stroke-width="2.6"/><circle cx="60" cy="60" r="47" fill="none" stroke-width=".9"/>'}
<path d="M14 47H106M14 73H106" stroke-width="1.1" fill="none"/>
<text x="60" y="66.4" text-anchor="middle" stroke="none" font-family="'Old Standard TT', 'Cormorant Garamond', serif" font-size="15.4" letter-spacing=".4">${date}</text>
<text stroke="none" font-family="'Noto Serif TC', serif" font-size="12" font-weight="600" letter-spacing="3"><textPath href="#bl-pmTop" xlink:href="#bl-pmTop" startOffset="50%" text-anchor="middle">台中・微雨</textPath></text>
<text stroke="none" font-family="'Noto Serif TC', serif" font-size="11" font-weight="600" letter-spacing="2.4" dy="9"><textPath href="#bl-pmBot" xlink:href="#bl-pmBot" startOffset="50%" text-anchor="middle">首次收錄</textPath></text>
<path d="M4 34C10 30 16 38 22 34" fill="none" stroke-width=".9" opacity=".0"/>
</g></svg>`;
}
// 刻字銅牌（再來一次）
export function plaqueSvg(text, w, h) {
  const fs = 17;
  if (hasObject("plaque")) return `<svg class="bl-plaque-svg" viewBox="0 0 ${w} ${h}" aria-hidden="true">
${paintedImage("plaque",0,-h*.52,w,h*2.04,"stretch")}
<text x="${w / 2}" y="${h / 2 + fs * .36}" text-anchor="middle" font-family="'Shippori Mincho B1','Noto Serif TC',serif" font-weight="700" font-size="${fs}" letter-spacing="5" stroke="#f6dfad" stroke-opacity=".75" stroke-width="1.4" paint-order="stroke" fill="#301903">${text}</text></svg>`;
  return `<svg class="bl-plaque-svg" viewBox="0 0 ${w} ${h}" aria-hidden="true">
<path d="M8 0H${w - 8}L${w} 8V${h - 8}L${w - 8} ${h}H8L0 ${h - 8}V8Z" fill="#120804" opacity=".5" transform="translate(1.4 2.4)"/>
<path d="M8 0H${w - 8}L${w} 8V${h - 8}L${w - 8} ${h}H8L0 ${h - 8}V8Z" fill="url(#bl-brassV)"/>
<path d="M8 0H${w - 8}L${w} 8V${h - 8}L${w - 8} ${h}H8L0 ${h - 8}V8Z" fill="url(#bl-brassB)" opacity=".45"/>
<path d="M8.4 .8H${w - 8.4}L${w - 0.8} 8.4V${h - 8.4}L${w - 8.4} ${h - 0.8}H8.4L.8 ${h - 8.4}V8.4Z" fill="none" stroke="url(#bl-bevel)" stroke-width="1.2"/>
<path d="M12 5H${w - 12}L${w - 5} 12V${h - 12}L${w - 12} ${h - 5}H12L5 ${h - 12}V12Z" fill="none" stroke="#3b2306" stroke-opacity=".6" stroke-width=".6"/>
${screw(14, h / 2, 3.2, 30)}${screw(w - 14, h / 2, 3.2, 100)}
<text x="${w / 2}" y="${h / 2 + fs * 0.36 + 0.9}" text-anchor="middle" font-family="'Shippori Mincho B1', 'Noto Serif TC', serif" font-weight="700" font-size="${fs}" letter-spacing="6" fill="#fff3c8" opacity=".55">${text}</text>
<text x="${w / 2}" y="${h / 2 + fs * 0.36}" text-anchor="middle" font-family="'Shippori Mincho B1', 'Noto Serif TC', serif" font-weight="700" font-size="${fs}" letter-spacing="6" fill="#33200a">${text}</text>
</svg>`;
}
// 甲｜乙 小銅牌（78×34）
const stylePlateSvg = `<svg class="bl-sp-svg" viewBox="0 0 78 34" aria-hidden="true">
<path d="M5 0H73L78 5V29L73 34H5L0 29V5Z" fill="#120804" opacity=".5" transform="translate(1 1.8)"/>
<path d="M5 0H73L78 5V29L73 34H5L0 29V5Z" fill="url(#bl-brassV)"/><path d="M5 0H73L78 5V29L73 34H5L0 29V5Z" fill="url(#bl-brassB)" opacity=".5"/>
<path d="M5.3 .7H72.7L77.3 5.3V28.7L72.7 33.3H5.3L.7 28.7V5.3Z" fill="none" stroke="url(#bl-bevel)" stroke-width="1"/>
<path d="M39 7V27" stroke="#3b2306" stroke-opacity=".7" stroke-width=".8"/><path d="M39.6 7V27" stroke="#fff3c8" stroke-opacity=".4" stroke-width=".5"/>
<g class="bl-sp-k"><text x="20.5" y="23.4" text-anchor="middle" font-family="'Shippori Mincho B1', 'Noto Serif TC', serif" font-weight="700" font-size="16" fill="#fff3c8" opacity=".5">典</text><text class="bl-sp-t" x="20.5" y="22.6" text-anchor="middle" font-family="'Shippori Mincho B1', 'Noto Serif TC', serif" font-weight="700" font-size="16">典</text></g>
<g class="bl-sp-o"><text x="57.5" y="23.4" text-anchor="middle" font-family="'Shippori Mincho B1', 'Noto Serif TC', serif" font-weight="700" font-size="16" fill="#fff3c8" opacity=".5">金</text><text class="bl-sp-t" x="57.5" y="22.6" text-anchor="middle" font-family="'Shippori Mincho B1', 'Noto Serif TC', serif" font-weight="700" font-size="16">金</text></g>
</svg>`;
// 關閉：圓銅鈕、刻一個 ✕
export const closeSvg = painted("close","bl-x-svg",34,34) || `<svg class="bl-x-svg" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17.6" cy="18.6" r="15" fill="#120804" opacity=".5"/><circle cx="17" cy="17" r="15" fill="url(#bl-brassA)"/><circle cx="17" cy="17" r="15" fill="none" stroke="url(#bl-bevel)" stroke-width="1.1"/><circle cx="17" cy="17" r="11.2" fill="url(#bl-brassD)" opacity=".55"/><circle cx="17" cy="17" r="11.2" fill="none" stroke="#fff3c8" stroke-opacity=".4" stroke-width=".5"/>
<path d="M12.4 12.4L21.6 21.6M21.6 12.4L12.4 21.6" stroke="#fff3c8" stroke-opacity=".55" stroke-width="1.8" stroke-linecap="round" transform="translate(.4 .6)"/><path d="M12.4 12.4L21.6 21.6M21.6 12.4L12.4 21.6" stroke="#2a1704" stroke-width="1.8" stroke-linecap="round"/></svg>`;

// ——— 維也納的流金（brief「維也納的流金感」）：金是錘紋金箔，光從邊緣流過去。流光是預先畫好的一條光帶，
// 整層只動 transform／opacity；錘紋（bl-hammer）是靜態的，跟流光分在不同的層，流光動時不重算濾鏡。
// 觀測鏡框上的一段光弧（380×380，跟框同一個圓心；整片繞圓心轉）
export const flowSvg = (() => {
  const a0 = (-128 * Math.PI) / 180, a1 = (-52 * Math.PI) / 180;
  const [ox0, oy0] = polar(190, 190, 189, a0), [ox1, oy1] = polar(190, 190, 189, a1), [ix1, iy1] = polar(190, 190, 171, a1), [ix0, iy0] = polar(190, 190, 171, a0);
  const [hx0, hy0] = polar(190, 190, 184.4, a0 + 0.18), [hx1, hy1] = polar(190, 190, 184.4, a1 - 0.18);
  return `<svg class="bl-flow-svg" viewBox="0 0 380 380" aria-hidden="true"><path d="M${ox0} ${oy0}A189 189 0 0 1 ${ox1} ${oy1}L${ix1} ${iy1}A171 171 0 0 0 ${ix0} ${iy0}Z" fill="url(#bl-flow)"/><path d="M${hx0} ${hy0}A184.4 184.4 0 0 1 ${hx1} ${hy1}" fill="none" stroke="url(#bl-flow)" stroke-width="1.6"/></svg>`;
})();
// 鈴身上掠過的一道光（跟 bellSvg 同一個 viewBox，疊在上面；只有光帶在動）
export const bellSheenSvg = `<svg class="bl-sheen-svg" viewBox="0 0 90 120" aria-hidden="true"><defs><clipPath id="bl-bellClip"><path d="M30 43C28 58 24 74 16 92C12 100 8 104 6 108C6 111 12 113.4 45 113.4C78 113.4 84 111 84 108C82 104 78 100 74 92C66 74 62 58 60 43Z"/></clipPath></defs><g clip-path="url(#bl-bellClip)"><g class="bl-sheen-band"><rect x="-30" y="30" width="26" height="100" fill="url(#bl-flow)" transform="skewX(-18)"/></g></g></svg>`;
// 月桂葉（一片）：葉形、中肋
const leaf = (x, y, rot, len = 9, wd = 3.4) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(rot)})"><path d="M0 0C${f1(wd)} ${f1(-len * 0.3)} ${f1(wd * 0.9)} ${f1(-len * 0.75)} 0 ${f1(-len)}C${f1(-wd * 0.9)} ${f1(-len * 0.75)} ${f1(-wd)} ${f1(-len * 0.3)} 0 0Z"/><path d="M0 -.6V${f1(-len + 1)}" stroke="#5a3608" stroke-opacity=".55" stroke-width=".45" fill="none"/></g>`;
// 銀響環的托：鍍金的叉形小座，兩臂托住環的下緣，臂上兩對月桂（80×64，環心在 40,30）
export function holderSvg() {
  if (hasObject("holder")) return `<svg class="bl-holder-svg" viewBox="0 0 80 64" aria-hidden="true">${paintedImage("holder",13,31,54,31)}</svg>`;
  const arm = "M40 54C35 54 28 53.6 23.6 49.6C21.6 47.8 20.4 46 20.2 44.4L18 45.6C18.6 48 20 50.4 22.4 52.4C27.4 56.4 34.6 57.4 40 57.4C45.4 57.4 52.6 56.4 57.6 52.4C60 50.4 61.4 48 62 45.6L59.8 44.4C59.6 46 58.4 47.8 56.4 49.6C52 53.6 45 54 40 54Z";
  return `<svg class="bl-holder-svg" viewBox="0 0 80 64" aria-hidden="true">
<ellipse cx="40" cy="62.2" rx="17" ry="2.4" fill="#000" opacity=".5"/>
<g filter="url(#bl-hammerFine)" fill="url(#bl-giltH)">
<path d="${arm}"/><path d="M37.4 56.6H42.6L43.6 59.4H36.4Z"/><ellipse cx="40" cy="60.4" rx="12.4" ry="2.6"/>
<circle cx="19.2" cy="44.8" r="2.4"/><circle cx="60.8" cy="44.8" r="2.4"/>
${leaf(28, 54.6, -64, 8, 2.8)}${leaf(28.6, 55.4, -112, 7, 2.6)}${leaf(52, 54.6, 64, 8, 2.8)}${leaf(51.4, 55.4, 112, 7, 2.6)}
</g>
<path d="M23 50.6C28 55 36 55.8 40 55.8C44 55.8 52 55 57 50.6" fill="none" stroke="#fff6dc" stroke-opacity=".6" stroke-width=".6"/>
<ellipse cx="40" cy="59.8" rx="10" ry="1.2" fill="none" stroke="#fff6dc" stroke-opacity=".55" stroke-width=".5"/>
</svg>`;
}
// 蠟印旁的金飾：分離派會館圓頂那種金月桂，兩枝從下方繞上來、底下一個小結（150×150，圓心 75,75 對蠟印中心）
export function laurelSvg() {
  if (hasObject("laurel")) return painted("laurel", "bl-laurel-svg", 150, 150);
  let leaves = "";
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const a = Math.PI / 2 + side * (0.32 + i * 0.205), r = 63;
      const x = 75 + r * Math.cos(a), y = 75 + r * Math.sin(a), tang = (a * 180) / Math.PI + (side > 0 ? -90 : 90) + 180;
      leaves += leaf(x, y, tang - side * 32, 11 - i * 0.35, 3.8) + leaf(x, y, tang + side * 34, 10 - i * 0.35, 3.4);
      if (i % 3 === 1) { const [bx, by] = polar(75, 75, r + 6.4, a + side * 0.05); leaves += `<circle cx="${bx}" cy="${by}" r="1.7"/>`; }
    }
  }
  const stems = [-1, 1].map((side) => { const a0 = Math.PI / 2 + side * 0.22, a1 = Math.PI / 2 + side * (0.32 + 8 * 0.205 + 0.14); const [x0, y0] = polar(75, 75, 63, a0), [x1, y1] = polar(75, 75, 63, a1); return `<path d="M${x0} ${y0}A63 63 0 0 ${side > 0 ? 1 : 0} ${x1} ${y1}" fill="none" stroke="url(#bl-giltLine)" stroke-width="1.4"/>`; }).join("");
  return `<svg class="bl-laurel-svg" viewBox="0 0 150 150" aria-hidden="true">${stems}<g fill="url(#bl-giltA)" filter="url(#bl-hammerFine)">${leaves}<path d="M68 136C71 133 79 133 82 136L79 140C77 138.6 73 138.6 71 140Z"/><path d="M73 138L66 147L70 147.6L75 140ZM77 138L84 147L80 147.6L75 140Z"/></g></svg>`;
}

// 書桌：深金褐的木紋（靜態，一張圖）
export const WOOD = objectURL("scene-desk") || "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="402" height="874" viewBox="0 0 402 874"><filter id="w" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".004 .09" numOctaves="4" seed="7"/><feColorMatrix type="matrix" values="0 0 0 0 .1  0 0 0 0 .05  0 0 0 0 .02  1.6 -.6 0 0 -.18"/></filter><filter id="v" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".0025 .012" numOctaves="2" seed="21"/><feColorMatrix type="matrix" values="0 0 0 0 .55  0 0 0 0 .3  0 0 0 0 .12  0 0 0 1.4 -.55"/></filter><filter id="p" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9 .03" numOctaves="2" seed="3"/><feColorMatrix type="matrix" values="0 0 0 0 .03  0 0 0 0 .01  0 0 0 0 0  0 0 0 1 -.4"/></filter><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".06"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient><rect width="402" height="874" fill="#3b2411"/><rect width="402" height="874" filter="url(#v)"/><rect width="402" height="874" filter="url(#w)"/><rect width="402" height="874" filter="url(#p)"/><g><rect y="0" width="402" height="218" fill="url(#s)"/><rect y="218" width="402" height="218" fill="url(#s)"/><rect y="436" width="402" height="218" fill="url(#s)"/><rect y="654" width="402" height="220" fill="url(#s)"/></g><path d="M0 218.5H402M0 436.5H402M0 654.5H402" stroke="#120802" stroke-width="1.4" opacity=".8"/><path d="M0 220H402M0 438H402M0 656H402" stroke="#c99a5a" stroke-width=".6" opacity=".22"/></svg>`);

// ——— 聲音：Web Audio 合成，第一次點擊後才開 ———
export function makeAudio() {
  let ctx = null, out = null, noise = null;
  const AC = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
  const unlock = () => {
    if (!AC) return;
    if (!ctx) {
      try { ctx = new AC(); } catch { return; }
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
      out = ctx.createGain(); out.gain.value = 0.8; out.connect(comp); comp.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
  };
  const ok = () => ctx && ctx.state !== "closed";
  const env = (g, t, a, peak, dec, end = 0.0001) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(end, t + a + dec); };
  const tone = (type, f0, f1v, t, a, peak, dec, dest = out, detune = 0) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1v && f1v !== f0) o.frequency.exponentialRampToValueAtTime(f1v, t + a + dec * 0.8); o.detune.value = detune;
    env(g, t, a, peak, dec); o.connect(g); g.connect(dest); o.start(t); o.stop(t + a + dec + 0.05); return o;
  };
  const hiss = (t, dur, type, f0, f1v, q, peak, a = 0.01) => {
    const s = ctx.createBufferSource(); s.buffer = noise; const b = ctx.createBiquadFilter(); b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); if (f1v) b.frequency.exponentialRampToValueAtTime(f1v, t + dur);
    const g = ctx.createGain(); env(g, t, a, peak, dur); s.connect(b); b.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + a + dur + 0.05);
  };
  const bell = (t, f, parts, peak, decay) => { parts.forEach(([r, g, d], i) => { tone("sine", f * r, 0, t, 0.004, peak * g, decay * d, out, i % 2 ? 4 : -3); }); };
  const S = {
    rustle() { const t = ctx.currentTime; for (let i = 0; i < 4; i++) hiss(t + i * 0.085 + Math.random() * 0.03, 0.09 + Math.random() * 0.06, "bandpass", 2600 + Math.random() * 2400, 0, 0.9, 0.22 + Math.random() * 0.12, 0.006); },
    shaa() { const t = ctx.currentTime; hiss(t, 0.42, "bandpass", 700, 4800, 0.9, 0.5, 0.03); hiss(t + 0.05, 0.3, "highpass", 3000, 7000, 0.5, 0.12, 0.02); },
    call(angry) { // 清脆帶點濕潤水韻的低音短鳴
      const t = ctx.currentTime, f = angry ? 250 : 200;
      const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      o.type = "triangle"; o.frequency.setValueAtTime(f * 1.25, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.08); o.frequency.exponentialRampToValueAtTime(f * 0.72, t + 0.42);
      lp.type = "lowpass"; lp.frequency.setValueAtTime(1600, t); lp.frequency.exponentialRampToValueAtTime(500, t + 0.45); lp.Q.value = 6;
      lfo.frequency.value = 17; lg.gain.value = f * 0.05; lfo.connect(lg); lg.connect(o.frequency);
      env(g, t, 0.02, 0.55, 0.46); o.connect(lp); lp.connect(g); g.connect(out); o.start(t); lfo.start(t); o.stop(t + 0.55); lfo.stop(t + 0.55);
      tone("sine", 1400, 620, t + 0.03, 0.004, 0.18, 0.07); tone("sine", 980, 520, t + 0.3, 0.004, 0.1, 0.06);
    },
    whoosh() { const t = ctx.currentTime; hiss(t, 0.34, "bandpass", 420, 2200, 1.1, 0.35, 0.05); },
    shimmer() { const t = ctx.currentTime; [1568, 1976, 2349, 2794, 3136].forEach((f, i) => tone("sine", f, 0, t + i * 0.06, 0.006, 0.06, 0.5)); hiss(t, 0.6, "highpass", 6000, 9000, 0.4, 0.05, 0.1); },
    hum(last) { // 嗡：銅鈴的不和諧泛音、兩兩相差幾音分的拍頻
      const t = ctx.currentTime; bell(t, 196, [[1, 0.5, 1.6], [2.0, 0.26, 1.2], [2.42, 0.2, 1.0], [3.01, 0.12, 0.8], [4.17, 0.08, 0.6], [5.43, 0.05, 0.5]], last ? 0.4 : 0.34, 1.2);
      hiss(t, 0.02, "highpass", 2500, 0, 0.7, 0.25, 0.002); tone("sine", 392, 0, t + 0.12, 0.004, 0.05, 0.4);
    },
    snap() { const t = ctx.currentTime; hiss(t, 0.05, "highpass", 1400, 0, 0.6, 0.9, 0.002); tone("square", 900, 120, t, 0.002, 0.25, 0.06); tone("sine", 90, 50, t, 0.004, 0.6, 0.12); hiss(t + 0.03, 0.25, "bandpass", 5000, 2500, 1.2, 0.12, 0.01); },
    ding() { // 叮——喀噠，再加鋼片琴般的和弦（G 大調，像《魔笛》帕帕基諾的鐘琴）
      const t = ctx.currentTime; bell(t, 1318.5, [[1, 0.5, 2.2], [2.76, 0.2, 1.2], [5.4, 0.1, 0.7], [8.93, 0.05, 0.4]], 0.32, 1);
      [[0.42, 1800], [0.5, 1150]].forEach(([d, f]) => hiss(t + d, 0.03, "bandpass", f, 0, 4, 0.7, 0.002));
      tone("sine", 160, 90, t + 0.5, 0.003, 0.3, 0.07);
      [783.99, 987.77, 1174.66, 1567.98, 1975.53].forEach((f, i) => { const tt = t + 0.62 + i * 0.07; tone("sine", f, 0, tt, 0.003, 0.22, 1.5); tone("sine", f * 4, 0, tt, 0.002, 0.03, 0.25); tone("sine", f * 2.01, 0, tt, 0.003, 0.04, 0.6); });
    },
    knock() { const t = ctx.currentTime; tone("sine", 150, 52, t, 0.003, 0.9, 0.16); hiss(t, 0.07, "lowpass", 380, 0, 0.7, 0.7, 0.002); hiss(t + 0.01, 0.12, "bandpass", 700, 400, 1, 0.12, 0.01); },
    pour() { const t = ctx.currentTime; for (let i = 0; i < 4; i++) tone("sine", 640 + i * 90, 1180 + i * 120, t + 0.12 + i * 0.11, 0.004, 0.12, 0.08); tone("sine", 2637, 0, t, 0.003, 0.05, 0.35); hiss(t + 0.1, 0.4, "bandpass", 1200, 900, 3, 0.05, 0.05); },
    tink() { const t = ctx.currentTime; tone("sine", 2637, 0, t, 0.003, 0.14, 0.45); tone("sine", 3520, 0, t + 0.05, 0.003, 0.1, 0.4); tone("sine", 4186, 0, t + 0.1, 0.003, 0.06, 0.35); },
    ping(strong) { const t = ctx.currentTime; tone("sine", strong ? 2093 : 1760, 0, t, 0.003, strong ? 0.16 : 0.05, strong ? 0.5 : 0.25); },
    sniff() { const t = ctx.currentTime; for (let i = 0; i < 3; i++) hiss(t + i * 0.16, 0.07, "bandpass", 1800, 1300, 2.2, 0.12, 0.02); },
  };
  return {
    unlock,
    play(name, ...args) { if (!ok() || ctx.state !== "running") return; try { S[name](...args); } catch { /* a node the browser refused: silence */ } },
    close() { if (ctx && ctx.state !== "closed") ctx.close().catch(() => {}); ctx = null; },
  };
}

// ——— 震動：iPhone 沒有 navigator.vibrate；iOS 18 起，在使用者手勢裡點一下隱藏的 <input type="checkbox" switch> 的
// label 會輕震一下（計時器觸發的那幾下多半震不到，紀錄裡照實寫）。
// 有 vibrate 的瀏覽器（Android）在使用者還沒真的點過畫面前不准震，Chrome 還會記一筆錯誤，所以先看 userActivation。
export const canVibrate = () => typeof navigator.vibrate === "function" && (!navigator.userActivation || navigator.userActivation.hasBeenActive);
export function makeHaptic(label) {
  return () => {
    try { if (typeof navigator.vibrate === "function") { if (canVibrate()) navigator.vibrate(14); return; } } catch { /* ignore */ }
    try { label.click(); } catch { /* ignore */ }
  };
}

// ——— 頁面 ———
export function mountTry() {
  const root = document.createElement("section");
  root.className = "bl-try";
  root.setAttribute("aria-label", "百靈誌");
  root.style.opacity = "0";
  let style = readStyle();
  root.dataset.style = style;
  const date = twToday();
  root.innerHTML = `${defsSvg()}
<div class="bl-desk" style="background-image:url('${WOOD}')"></div><div class="bl-lamp"></div>
<div class="bl-stage"><div class="bl-world">
  <div class="bl-scope" style="left:${SCOPE.x}px;top:${SCOPE.y}px;width:${SCOPE.d}px;height:${SCOPE.d}px">
    <div class="bl-lens" style="left:${LENS.x - SCOPE.x}px;top:${LENS.y - SCOPE.y}px;width:${SCOPE.lens}px;height:${SCOPE.lens}px">
      <div class="bl-scene">
        <img class="bl-s-bg" alt="" data-art="scene:bg.svg">
        <div class="bl-rainw bl-rain-a"><div class="bl-rain"><img alt="" data-art="scene:rain.svg"><img alt="" data-art="scene:rain.svg"></div></div>
        <div class="bl-rainw bl-rain-b"><div class="bl-rain"><img alt="" data-art="scene:rain.svg"><img alt="" data-art="scene:rain.svg"></div></div>
        <div class="bl-dripw"><img class="bl-drip-hang" alt="" data-art="scene:drip.svg"><img class="bl-drip-fall" alt="" data-art="scene:drip.svg"></div>
        <div class="bl-cr" aria-hidden="true"><div class="bl-cr-move"><img class="bl-cr-shadow" alt="" data-art="molch2:shadow.svg"><div class="bl-cr-gait">
          <div class="bl-cr-tail"><img alt="" data-art="molch2:tail.svg"><img class="bl-hot" alt="" data-art="molch2:tail.svg"></div>
          <div class="bl-cr-body"><img alt="" data-art="molch2:body.svg"><img class="bl-hot" alt="" data-art="molch2:body.svg"></div>
          <div class="bl-cr-head"><div class="bl-cr-throat"><img alt="" data-art="molch2:head.svg"><img alt="" data-art="molch2:eyes.svg"><img class="bl-cr-lids" alt="" data-art="molch2:lids.svg"></div></div>
        </div></div></div>
        <div class="bl-mossw"><div class="bl-moss-a"><div class="bl-moss-b"><img alt="" data-art="scene:moss.svg"></div></div></div>
        <i class="bl-glint" aria-hidden="true"></i>
        <div class="bl-ring" aria-hidden="true"><div class="bl-ring-pulse"><div class="bl-ring-glow">${ringGlowSvg}</div><div class="bl-ring-wob">${ringSvg()}</div></div></div>
        <i class="bl-ripple" aria-hidden="true"></i><i class="bl-ripple" aria-hidden="true"></i>
        <button type="button" class="bl-mossbtn" aria-label="晃動的苔蘚"></button>
      </div>
      ${glassSvg()}
    </div>
    ${bezelSvg()}
    <div class="bl-flow">${flowSvg}</div>
  </div>
  <div class="bl-radar" style="left:${RADAR.x}px;top:${RADAR.y}px;width:${RADAR.w}px;height:${RADAR.h}px" aria-hidden="true">
    ${radarSvg()}
    ${RADAR.cells.map((x, i) => `<div class="bl-cell${i === 1 ? " bl-cell-mid" : ""}" style="left:${x}px;top:${RADAR.cy}px;width:${RADAR.cs}px;height:${RADAR.cs}px"><div class="bl-cell-in"><img class="bl-cell-paper" alt="" data-art="page:paper.svg">${i === 1 ? `<i class="bl-cell-plate"></i><img class="bl-cell-glow" alt="" data-art="molch2:silhouette.svg"><img class="bl-cell-sil" alt="" data-art="molch2:silhouette.svg">` : ""}</div>${cellGlass}</div>`).join("")}
  </div>
  <div class="bl-tray">
    <div class="bl-tray-bed" style="left:31px;top:${SLOT_C.y - 30}px">${traySvg()}</div>
    <button type="button" class="bl-vial" aria-label="雨露花蜜" style="left:${68 - 28}px;top:${SLOT_C.y - 50}px"><span class="bl-vial-in">${vialSvg()}</span></button>
    <div class="bl-slot bl-slot-bell is-active" data-item="bell" role="button" aria-label="黃銅鈴" style="left:${SLOT_C.x - 45}px;top:${SLOT_C.y - 62}px;width:90px;height:120px"><div class="bl-fly"><div class="bl-bob"><div class="bl-shake">${bellSvg()}${bellSheenSvg}</div></div></div></div>
    <div class="bl-holder" style="left:${SLOT_S.x - 40}px;top:${SLOT_S.y - 32}px">${holderSvg()}</div>
    <div class="bl-slot bl-slot-silver" data-item="silver" role="button" aria-label="銀響環" style="left:${SLOT_S.x - 32}px;top:${SLOT_S.y - 32}px;width:64px;height:64px"><i class="bl-halo"></i><div class="bl-fly"><div class="bl-bob"><div class="bl-shake">${silverSvg()}</div></div></div></div>
  </div>
  <div class="bl-fx" aria-hidden="true"><div class="bl-seal"><div class="bl-laurel">${laurelSvg()}</div>${sealSvg()}</div></div>
  <div class="bl-page" hidden>
    <div class="bl-veil"></div>
    <div class="bl-sheet">
      <img class="bl-paper" alt="" data-art="page:paper.svg">
      <div class="bl-pg">
        <div class="bl-plate"><img class="bl-pv bl-pv-a" alt="${SP.zh}"><img class="bl-pv bl-pv-b" alt=""></div>
        <div class="bl-tabs" role="tablist">${VIEWS.map(([k, label]) => `<button type="button" role="tab" class="bl-tab" data-view="${k}">${label}${k === "shiny" ? '<i class="bl-swatch"></i>' : ""}</button>`).join("")}</div>
        <div class="bl-cap"><p><b>身長</b><span>${SP.length_cm} cm</span></p><p><b>脾氣</b><span class="bl-temper"></span></p></div>
        <div class="bl-pm">${postmarkSvg(date)}</div>
        <div class="bl-pseal"><div class="bl-laurel">${laurelSvg()}</div>${sealSvg()}</div>
        <div class="bl-ttl"><h2 class="bl-zh">${SP.zh}</h2><p class="bl-de">${SP.de}</p><p class="bl-la">${SP.latin}</p><p class="bl-fam"><span>${SP.family.zh}</span><span class="bl-dot">·</span><span class="bl-famde">${SP.family.de}</span><span class="bl-rar">${SP.rarity}</span></p></div>
        <p class="bl-src">${SP.source}</p>
        <div class="bl-next" aria-label="下一階：還沒見過"><img alt="" data-art="molch3:silhouette.svg"></div>
        <span class="bl-next-q" aria-hidden="true">？？？</span>
      </div>
    </div>
    <button type="button" class="bl-again" aria-label="再來一次" style="width:${AGAIN.w}px;height:${AGAIN.h}px;margin-left:${-AGAIN.w / 2}px">${plaqueSvg("再來一次", AGAIN.w, AGAIN.h)}</button>
  </div>
</div></div>
<div class="bl-top">
  <div class="bl-sp">${stylePlateSvg}<button type="button" class="bl-sp-b" data-style="kupfer" aria-label="宮廷油畫"></button><button type="button" class="bl-sp-b" data-style="oel" aria-label="金箔異色"></button></div>
  <button type="button" class="bl-x" aria-label="關閉">${closeSvg}</button>
</div>
<label class="bl-hap" aria-hidden="true"><input type="checkbox" switch tabindex="-1"></label>
<i class="bl-probe" aria-hidden="true"></i>`;

  const $ = (s) => root.querySelector(s), $$ = (s) => [...root.querySelectorAll(s)];
  const stage = $(".bl-stage"), world = $(".bl-world"), scene = $(".bl-scene"), cr = $(".bl-cr"), move = $(".bl-cr-move"), gait = $(".bl-cr-gait");
  const head = $(".bl-cr-head"), tail = $(".bl-cr-tail"), throat = $(".bl-cr-throat"), lids = $(".bl-cr-lids");
  const ring = $(".bl-ring"), pulse = $(".bl-ring-pulse"), glow = $(".bl-ring-glow");
  const mossw = $(".bl-mossw"), mossBtn = $(".bl-mossbtn"), glint = $(".bl-glint");
  const tray = $(".bl-tray"), vial = $(".bl-vial"), liq = $(".bl-liq");
  const slots = { bell: $(".bl-slot-bell"), silver: $(".bl-slot-silver") };
  const fx = $(".bl-fx"), seal = $(".bl-seal"), page = $(".bl-page"), mid = $(".bl-cell-mid"), sheet = $(".bl-sheet"), veil = $(".bl-veil"), againBtn = $(".bl-again");
  const ripples = $$(".bl-ripple");
  const audio = makeAudio(), buzz = makeHaptic($(".bl-hap"));

  // 計時器、畫格、動畫都登記起來，離開時一次拆光
  let dead = false;
  const timers = new Set(), frames = new Set(), anims = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); if (!dead) fn(); }, ms); timers.add(id); return id; };
  const wait = (ms) => new Promise((res) => later(res, RM ? Math.min(ms, 120) : ms));
  const raf = (fn) => { const id = requestAnimationFrame((t) => { frames.delete(id); if (!dead) fn(t); }); frames.add(id); return id; };
  // 動畫跑完：自己把最後一格的值寫進 style 再拿掉動畫。不用 commitStyles()——WebKit（iPhone Safari）上它有時不報錯、
  // 卻寫回動畫開始前的值（圖鑑頁的身長脾氣、出處那段就這樣停在 opacity 0）。
  const KF_SKIP = new Set(["offset", "easing", "composite"]);
  function play(el, kf, opt) {
    if (!el || dead) return Promise.resolve();
    const o = typeof opt === "number" ? { duration: opt } : { ...opt };
    if (RM) { o.duration = 1; o.delay = 0; o.easing = "linear"; }
    o.fill = "forwards";
    let a;
    try { a = el.animate(kf, o); } catch { return Promise.resolve(); }
    anims.add(a);
    const end = Array.isArray(kf) ? kf[kf.length - 1] : null; // 這頁的動畫都用陣列寫
    return a.finished.then(() => {
      anims.delete(a); if (dead) return;
      if (!end) return; // 不是陣列：留著 fill
      for (const p in end) if (!KF_SKIP.has(p)) el.style[p] = String(end[p]);
      a.cancel();
    }, () => { anims.delete(a); });
  }
  const set = (el, tf, op) => { if (tf != null) el.style.transform = tf; if (op != null) el.style.opacity = String(op); };

  // ——— 圖：畫師的或替身 ———
  const man = new Map(); // `${style}:${part}` → manifest
  const partDir = (s, part) => (part === "molch3" ? (READY.molch3 ? "kupfer/molch3" : "_stub/molch3") : READY[s]?.[part] ? `${s}/${part}` : `_stub/${part}`);
  async function manifest(s, part) {
    const k = `${s}:${part}`;
    if (!man.has(k)) man.set(k, fetch(new URL(`./art/${partDir(s, part)}/manifest.json`, import.meta.url)).then((r) => (r.ok ? r.json() : {})).catch(() => ({})));
    return man.get(k);
  }
  // manifest 的 bytes 有的寫 "body.svg"、有的寫 "scene/bg.svg"，兩種都認；沒有 bytes 就當全交了
  const has = (m, file, part) => !m?.bytes || [file, `${part}/${file}`].some((k) => Object.prototype.hasOwnProperty.call(m.bytes, k));
  const urlOf = (s, part, file, m) => {
    const painted = fieldArt(part + "/" + file); if (painted) return painted;
    const dir = partDir(s, part);
    const real = !dir.startsWith("_stub") && has(m, file, part);
    return new URL(`./art/${real ? dir : `_stub/${part}`}/${file}`, import.meta.url).href;
  };
  let M = { molch2: {}, scene: {}, page: {}, molch3: {} }, A = null; // A＝molch2 這種畫法的圖資訊（art.js artInfo）
  async function loadStyle(s) {
    const [info,sc,pg] = await Promise.all([artInfo("molch2"),manifest("kupfer","scene"),manifest("kupfer","page")]);
    return { info, molch2:{...info.manifest, pivots:info.pivots, viewBox:info.viewBox}, scene:sc, page:pg, molch3:{} }; // 下一階剪影照頁面 next 框擺，不讀它的 manifest
  }
  // 早期試玩入口繼續保留兩個展示鈕，分別是新典藏與金箔異色。
  const sampleArt = (info, img, file, mode) => {
    if (file === "silhouette.svg") return oilFile("molch2","silhouette");
    const part = file.slice(0,-4);
    if (!info.order.includes(part)) { img.hidden=true; img.style.display="none"; return null; }
    img.dataset.blOilPart=part;
    if (info.clips?.[part]) { img.style.clipPath=info.clips[part];img.style.webkitClipPath=info.clips[part]; }
    return layerUrl(info,part,mode);
  };
  async function applyStyle(s, first) {
    const mm = await loadStyle(s);
    if (dead) return;
    const srcs = new Map();
    const mode = { view:"plate", shiny:s === "oel" ? "gold" : "" };
    $$("img[data-art]").forEach(img=>{
      const [part,file] = img.dataset.art.split(":");
      const src = part === "molch2" ? sampleArt(mm.info,img,file,mode)
        : part === "molch3" ? oilFile("molch3","silhouette") : urlOf("kupfer",part,file,mm[part]);
      if(src)srcs.set(img,src);
    });
    // 雷達中格翻開後的典藏：art.js 給的新元素（新格式是幾層疊起來的 <div>）
    const cellPlate = artEl(mm.info,mode); cellPlate.classList.add("bl-cell-plate");
    // 一次最多解 4 張（art.js 的隊；畫師的圖一張幾百 KB；同時要太多，預覽用的小伺服器會斷線）
    await Promise.race([Promise.all([decodeUrls([...srcs.values()]), decodeEl(cellPlate)]), new Promise((r) => later(r, first ? 4000 : 2600))]);
    if (dead || s !== style) return;
    M = mm; A = mm.info;
    srcs.forEach((src, img) => { if (img.src !== src) img.src = src; });
    const oldPlate = mid.querySelector(".bl-cell-plate");
    if (oldPlate) { cellPlate.style.opacity = oldPlate.style.opacity; oldPlate.replaceWith(cellPlate); }
    layout();
    showView(view, true);
  }

  // ——— 版面：舞台縮放、鏡片裡的場景座標、蠑螈與苔蘚的位置 ———
  let k = 1, geo = null;
  function fit() {
    const st = parseFloat(getComputedStyle(stage).top) || 0;
    const sb = $(".bl-probe").getBoundingClientRect().height || 0;
    const vw = root.clientWidth || innerWidth, vh = root.clientHeight || innerHeight;
    k = Math.min(1, vw / W, (vh - st - sb) / NEED_H);
    stage.style.transform = `translateX(-50%) scale(${k})`;
    stage.style.height = `${(vh - st) / k}px`;
    // 圖鑑頁的暗幕蓋滿整個螢幕（連頁頂安全區）；卡和銅牌照舞台座標擺
    const up = st / k, full = vh / k;
    page.style.top = `${f1(-up)}px`; page.style.height = `${f1(full)}px`;
    sheet.style.top = `${f1(up + SHEET.y)}px`;
    againBtn.style.top = `${f1(up + AGAIN.y)}px`;
  }
  const pick = (v, n) => (Array.isArray(v) && v.length >= n && v.every((x) => Number.isFinite(x)) ? v : null);
  function layout() {
    const L = SCOPE.lens, sm = M.scene || {}, cm = M.molch2 || {};
    const svb = pick(sm.viewBox, 2) || [1200, 1200], s = L / Math.max(svb[0], svb[1]);
    const ox = (L - svb[0] * s) / 2, oy = (L - svb[1] * s) / 2;
    scene.style.cssText = `left:${ox}px;top:${oy}px;width:${svb[0] * s}px;height:${svb[1] * s}px`;
    const P = (x, y) => [x * s, y * s];
    const cvb = pick(cm.viewBox, 2) || [1200, 900], bb = pick(cm.bbox, 4) || [0, 0, cvb[0], cvb[1]];
    const pv = cm.pivots || {}, ph = pick(pv.head, 2) || [bb[0] + (bb[2] - bb[0]) * 0.25, (bb[1] + bb[3]) / 2], pt = pick(pv.tail, 2) || [bb[0] + (bb[2] - bb[0]) * 0.7, (bb[1] + bb[3]) / 2];
    const eye = pick(cm.eye, 2) || [ph[0] - 60, ph[1] - 20];
    // 蠑螈整張圖（1200×900）放在場景 manifest 的 stage 方框裡；舊格式（stand 長方形）照外框寬 ×1.08 擺
    const sg = sm.stage, okStage = sg && [sg.x, sg.y, sg.w].every(Number.isFinite);
    let a, left, top;
    if (okStage) { a = (sg.w * s) / cvb[0]; left = sg.x * s; top = sg.y * s; }
    else {
      const stand = pick(sm.stand, 4) || [170, 760, 760, 880];
      const [sx0, sy0] = P(stand[0], stand[1]), [sx1, sy1] = P(stand[2], stand[3]);
      a = ((sx1 - sx0) * 1.08) / (bb[2] - bb[0]);
      left = (sx0 + sx1) / 2 - ((bb[0] + bb[2]) / 2) * a; top = sy1 + (sy1 - sy0) * 0.05 - bb[3] * a;
    }
    const cw = cvb[0] * a, ch = cvb[1] * a;
    cr.style.cssText = `left:${f1(left)}px;top:${f1(top)}px;width:${f1(cw)}px;height:${f1(ch)}px`;
    head.style.transformOrigin = `${f1(ph[0] * a)}px ${f1(ph[1] * a)}px`;
    throat.style.transformOrigin = `${f1(ph[0] * a)}px ${f1(ph[1] * a)}px`;
    tail.style.transformOrigin = `${f1(pt[0] * a)}px ${f1(pt[1] * a)}px`;
    gait.style.transformOrigin = `${f1(((bb[0] + bb[2]) / 2) * a)}px ${f1(bb[3] * a)}px`;
    // 苔蘚：新格式 moss {pivot, bbox}；舊格式 moss 是外框陣列、mossBase 是根部
    const mo = sm.moss && !Array.isArray(sm.moss) ? sm.moss : {};
    const mossBox = pick(mo.bbox, 4) || pick(sm.moss, 4) || [828, 820, 1044, 914];
    const mossBase = pick(mo.pivot, 2) || pick(sm.mossBase, 2) || [(mossBox[0] + mossBox[2]) / 2, mossBox[3] - 30];
    const [mx0, my0] = P(mossBox[0], mossBox[1]), [mx1, my1] = P(mossBox[2], mossBox[3]), [mbx, mby] = P(mossBase[0], mossBase[1]);
    mossw.style.transformOrigin = `${f1(mbx)}px ${f1(mby)}px`;
    const pad = 18;
    mossBtn.style.cssText = `left:${f1(mx0 - pad)}px;top:${f1(my0 - pad - 10)}px;width:${f1(mx1 - mx0 + pad * 2)}px;height:${f1(my1 - my0 + pad * 2)}px`;
    glint.style.cssText = `left:${f1((mx0 + mx1) / 2)}px;top:${f1(my0 + 8)}px`;
    // 共鳴環：圍著身體外框的中心
    const bcx = left + ((bb[0] + bb[2]) / 2) * a, bcy = top + ((bb[1] + bb[3]) / 2) * a, rd = (bb[2] - bb[0]) * a * 1.12;
    ring.style.cssText = `left:${f1(bcx - rd / 2)}px;top:${f1(bcy - rd / 2)}px;width:${f1(rd)}px;height:${f1(rd)}px;${ring.style.opacity ? `opacity:${ring.style.opacity};` : ""}${ring.style.transform ? `transform:${ring.style.transform};` : ""}`;
    const ex = left + eye[0] * a, ey = top + eye[1] * a;
    ripples.forEach((r) => { r.style.left = `${f1(ex)}px`; r.style.top = `${f1(ey)}px`; });
    // 雷達格：照外框把生靈放大到填滿那一格
    const fitBox = (img, b, vb, w, h, fill) => { const sc = Math.min((w * fill) / (b[2] - b[0]), (h * fill) / (b[3] - b[1])); img.style.cssText = `position:absolute;left:${f1(w / 2 - ((b[0] + b[2]) / 2) * sc)}px;top:${f1(h / 2 - ((b[1] + b[3]) / 2) * sc)}px;width:${f1(vb[0] * sc)}px;height:${f1(vb[1] * sc)}px;${img.style.opacity ? `opacity:${img.style.opacity};` : ""}`; };
    mid.querySelectorAll(".bl-cell-sil, .bl-cell-glow, .bl-cell-plate").forEach((img) => fitBox(img, bb, cvb, RADAR.cs, RADAR.cs, 0.92));
    // 圖鑑頁：全照畫師 page manifest 的方框（creature／title／text／next）
    const pm = M.page || {}, pvb = pick(pm.viewBox, 2) || [1200, 1800], ps = SHEET.w / pvb[0];
    const R = (r, d) => { const o = r && [r.x, r.y, r.w, r.h].every(Number.isFinite) ? r : d; return { x: o.x * ps, y: o.y * ps, w: o.w * ps, h: o.h * ps }; };
    const rc = R(pm.creature, { x: 150, y: 196, w: 900, h: 675 }), rt = R(pm.title, { x: 190, y: 930, w: 820, h: 250 });
    const rx = R(pm.text, { x: 190, y: 1250, w: 520, h: 380 }), rn = R(pm.next, { x: 776, y: 1300, w: 240, h: 180 });
    const box = (el, r) => { el.style.left = `${f1(r.x)}px`; el.style.top = `${f1(r.y)}px`; el.style.width = `${f1(r.w)}px`; el.style.height = `${f1(r.h)}px`; };
    sheet.style.left = `${SHEET.x}px`; sheet.style.width = `${SHEET.w}px`; sheet.style.height = `${f1(pvb[1] * ps)}px`;
    box($(".bl-plate"), rc); box($(".bl-ttl"), rt); box($(".bl-next"), rn);
    $(".bl-next").style.setProperty("--bl-oil-next", `url("${objectURL("nextframe")}")`);
    const tabs = $(".bl-tabs"); tabs.style.left = `${f1(rc.x)}px`; tabs.style.width = `${f1(rc.w)}px`; tabs.style.top = `${f1(rc.y + 8)}px`;
    // 甲：蠟印（含月桂，半徑約 31）整塊收在內框線（frame.inner）裡、身長脾氣讓到它右邊、郵戳往下讓開後腳；
    // 出處那段的下緣停在內框左下角的角花上面（角花約 62 單位見方）。乙照原本。
    const fi = pick(pm.frame?.inner, 4), U = UNDER[fi ? "kupfer" : "oel"];
    if (fi) rx.h = Math.min(rx.h, (fi[3] - 62) * ps - rx.y);
    box($(".bl-src"), rx);
    const cap = $(".bl-cap"); cap.style.left = `${f1(rc.x + U.cap)}px`; cap.style.top = `${f1(rc.y + rc.h - 40)}px`;
    const pmk = $(".bl-pm"); pmk.style.left = `${f1(rc.x + rc.w + U.pm[0])}px`; pmk.style.top = `${f1(rc.y + rc.h + U.pm[1])}px`;
    const psl = $(".bl-pseal"); psl.style.left = `${f1(rc.x + U.seal - 25)}px`; psl.style.top = `${f1(rc.y + rc.h - 16 - 25)}px`;
    const nf = pm.next?.frame, q = $(".bl-next-q");
    q.style.left = `${f1(nf && Number.isFinite(nf.cx) ? nf.cx * ps : rn.x + rn.w / 2)}px`;
    q.style.top = `${f1(nf && Number.isFinite(nf.cy + nf.ry) ? (nf.cy + nf.ry) * ps + 5 : rn.y + rn.h + 6)}px`;
    // 字的顏色：乙的紙是深色漆底（manifest textColor），甲是墨色
    const tc = pm.textColor || {};
    sheet.style.setProperty("--bl-ink-t", tc.title || pm.ink || "#24170b");
    sheet.style.setProperty("--bl-ink-b", tc.body || pm.ink || "#3d2c1c");
    // 雷達格的底紙：取頁面上蠑螈那一框的紙
    const sc2 = RADAR.cs / (rc.h / ps);
    root.querySelectorAll(".bl-cell-paper").forEach((img) => { img.style.cssText = `left:${f1(RADAR.cs / 2 - (rc.x / ps + rc.w / ps / 2) * sc2)}px;top:${f1(RADAR.cs / 2 - (rc.y / ps + rc.h / ps / 2) * sc2)}px;width:${f1(pvb[0] * sc2)}px;height:${f1(pvb[1] * sc2)}px`; });
    // 舞台座標（給拋鈴、金線、花蜜滴用）
    const sceneX = LENS.x + ox, sceneY = LENS.y + oy;
    const hx = left + ph[0] * a;
    geo = {
      body: { x: sceneX + bcx, y: sceneY + bcy, w: (bb[2] - bb[0]) * a, h: (bb[3] - bb[1]) * a },
      head: { x: sceneX + hx - (bb[2] - bb[0]) * a * 0.12, y: sceneY + top + ph[1] * a },
      moss: { x: sceneX + (mx0 + mx1) / 2, y: sceneY + (my0 + my1) / 2 },
      from: { x: (mx0 + mx1) / 2 - hx, y: 0 }, // 從苔蘚後面出來：頭先從苔蘚那裡探出來，整隻往左爬到站位
      hover: { x: HOVER.x - (sceneX + bcx), y: HOVER.y - (sceneY + bcy) }, // 懸空的鈴，相對身體中心
    };
    if (phase === "page") fitText();
  }
  // 圖鑑頁的字放不下就縮一點（要先看得見才量得到）
  function fitText() {
    const shrink = (el, max, min, wMax) => { let f = max; el.style.fontSize = `${f}px`; while (f > min && (el.scrollHeight > el.clientHeight + 1 || (wMax && el.scrollWidth > wMax))) { f -= 0.25; el.style.fontSize = `${f}px`; } };
    const src = $(".bl-src"), ttl = $(".bl-ttl");
    shrink(src, 12, 10, 0);
    // 乙的漆牌兩端有金飾，德文名留在中間七成五
    const de = $(".bl-de"); de.style.fontSize = ""; const wDe = ttl.clientWidth * (style === "oel" ? 0.74 : 0.98);
    let f = style === "oel" ? 12 : 13; de.style.fontSize = `${f}px`; while (f > 10.5 && de.offsetWidth > wDe + 0.5) { f -= 0.25; de.style.fontSize = `${f}px`; }
  }

  // ——— 狀態 ———
  let phase = "idle", tries = 0, nectar = 0, active = "bell", view = "engraving", shinyAt = 0, hot = false;
  const ringState = (st) => { ring.classList.remove("is-wild", "is-tight", "is-calm"); if (st) ring.classList.add(`is-${st}`); };
  // 收服機率（v0 第 5 節）：只拿來決定環的亮度
  const chance = (timed) => Math.min(CATCH.cap, CATCH.base * (active === "silver" ? CATCH.silver : CATCH.bronze) * (timed ? CATCH.timing : 1) * CATCH.nectar ** nectar);

  // ——— 活著：眨眼、苔蘚亂晃 ———
  function blinkLoop() {
    later(() => {
      if (root.classList.contains("is-met") && phase !== "busy") { set(lids, null, 1); later(() => set(lids, null, 0), 130); if (Math.random() < 0.25) later(() => { set(lids, null, 1); later(() => set(lids, null, 0), 110); }, 260); }
      blinkLoop();
    }, rnd(2200, 5200));
  }
  function mossLoop() {
    later(() => {
      if (phase === "idle" && !RM) { const s = rnd(1.6, 3.4) * (Math.random() < 0.5 ? -1 : 1); play(mossw, [{ transform: "rotate(0deg)" }, { transform: `rotate(${s}deg) skewX(${-s * 0.6}deg)` }, { transform: `rotate(${-s * 0.55}deg)` }, { transform: `rotate(${s * 0.25}deg)` }, { transform: "rotate(0deg)" }], { duration: rnd(380, 620), easing: "ease-out" }); if (Math.random() < 0.35) audio.play("rustle"); }
      mossLoop();
    }, rnd(1300, 3600));
  }

  // 還沒現身時點到別處：苔蘚抖一下、沙沙一聲（沒有字的提示）
  const nudge = () => { if (phase !== "idle") return; audio.play("rustle"); play(mossw, [{ transform: "rotate(0deg)" }, { transform: "rotate(-4deg) skewX(3deg)" }, { transform: "rotate(3deg)" }, { transform: "rotate(0deg)" }], { duration: 480, easing: "ease-out" }); };
  // ——— 一、現身 ———
  async function meet() {
    if (phase !== "idle") return;
    phase = "busy";
    audio.play("rustle"); later(() => audio.play("shaa"), 90); buzz();
    play(mossw, [{ transform: "rotate(0deg)" }, { transform: "rotate(-6deg) skewX(4deg)" }, { transform: "rotate(4deg)" }, { transform: "rotate(-1.5deg)" }, { transform: "rotate(0deg)" }], { duration: 640, easing: "ease-out" });
    root.classList.add("is-met");
    const g = geo.from;
    set(move, `translate(${f1(g.x)}px, ${f1(g.y)}px) scale(.84)`, 0);
    gait.classList.add("is-walking");
    await play(move, [{ transform: `translate(${f1(g.x)}px, ${f1(g.y)}px) scale(.84)`, opacity: 0 }, { transform: `translate(${f1(g.x * 0.8)}px, ${f1(g.y * 0.7)}px) scale(.88)`, opacity: 1, offset: 0.18 }, { transform: "translate(0px, 0px) scale(1)", opacity: 1 }], { duration: 1350, easing: "cubic-bezier(.32,.6,.32,1)" });
    gait.classList.remove("is-walking");
    if (dead) return;
    // 回頭看你
    await play(head, [{ transform: "rotate(0deg)" }, { transform: "rotate(8deg) scale(1.02)" }, { transform: "rotate(5deg) scale(1.01)" }], { duration: 520, easing: "cubic-bezier(.3,.7,.3,1)" });
    if (dead) return;
    audio.play("call"); buzzLater();
    ripples.forEach((r, i) => play(r, [{ transform: "translate(-50%,-50%) scale(.3)", opacity: 0.95 }, { transform: "translate(-50%,-50%) scale(1.8)", opacity: 0 }], { duration: 900, delay: i * 220, easing: "ease-out" }));
    set(lids, null, 1); later(() => set(lids, null, 0), 140);
    ringState("wild");
    set(ring, "scale(1.35)", 0);
    play(ring, [{ transform: "scale(1.35)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }], { duration: 640, easing: "cubic-bezier(.2,.8,.2,1)" });
    set(glow, null, 0.55);
    tray.classList.add("is-on"); // 托盤上的三樣東西一直擺著，現身之後才拿得起來
    await play(tray, [{ transform: "translateY(0px)" }, { transform: "translateY(-5px)", offset: 0.4 }, { transform: "translateY(0px)" }], { duration: 520, delay: 200, easing: "ease-out" });
    if (dead) return;
    phase = "ready";
  }
  // 計時器觸發的震動（iPhone 多半震不到；Android 的 vibrate 照震）
  const buzzLater = () => { try { if (typeof navigator.vibrate === "function") { if (canVibrate()) navigator.vibrate(10); } else buzz(); } catch { /* ignore */ } };

  // ——— 二、按住鈴：環一縮一放 ———
  let hold = null;
  const PERIOD = 1150;
  function startHold(e, slot) {
    if (phase !== "ready" || slot.dataset.item !== active) return;
    e.preventDefault();
    try { slot.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    hold = { id: e.pointerId, y0: e.clientY, t0: performance.now(), bright: 0, peaked: false, slot };
    slot.classList.add("is-held");
    ring.classList.add("is-charging");
    const step = (t) => {
      if (!hold) return;
      const ph = ((t - hold.t0) / PERIOD) % 1, c = Math.cos(ph * Math.PI * 2);
      const sc = RM ? 1 : 0.79 + 0.21 * c; // 1 → 0.58 → 1
      hold.bright = (1 - c) / 2;
      pulse.style.transform = `scale(${sc.toFixed(3)})`;
      glow.style.opacity = (0.25 + 0.75 * hold.bright).toFixed(3);
      if (hold.bright > 0.96 && !hold.peaked) { hold.peaked = true; audio.play("ping", false); }
      if (hold.bright < 0.5) hold.peaked = false;
      raf(step);
    };
    raf(step);
  }
  function moveHold(e) { if (hold && e.pointerId === hold.id && hold.y0 - e.clientY > 38) endHold(e, true); }
  function endHold(e, release) {
    if (!hold || (e && e.pointerId !== hold.id)) return;
    const h = hold; hold = null;
    h.slot.classList.remove("is-held");
    ring.classList.remove("is-charging");
    if (!release) { pulse.style.transform = ""; set(glow, null, 0.55); return; }
    const timed = h.bright > 0.8 && performance.now() - h.t0 > 220;
    throwIt(h.slot, timed, h.bright);
  }

  // 金線：從身上抽出來，收進懸空的鈴
  function threads(n, from, to, out) {
    for (let i = 0; i < n; i++) {
      const el = document.createElement("i"); el.className = "bl-thread"; fx.append(el);
      const sx = out ? to.x : from.x + rnd(-0.42, 0.42) * from.w, sy = out ? to.y : from.y + rnd(-0.35, 0.3) * from.h;
      const ang = out ? rnd(0, Math.PI * 2) : 0, dist = out ? rnd(60, 120) : 0;
      const ex = out ? to.x + Math.cos(ang) * dist : to.x, ey = out ? to.y + Math.sin(ang) * dist : to.y;
      const rot = (Math.atan2(ey - sy, ex - sx) * 180) / Math.PI, len = rnd(34, 74);
      el.style.width = `${f1(len)}px`;
      const tf = (x, y, s) => `translate(${f1(x - len / 2)}px, ${f1(y)}px) rotate(${f1(rot)}deg) scaleX(${s})`;
      set(el, tf(sx, sy, 0.2), 0);
      play(el, [{ transform: tf(sx, sy, 0.2), opacity: 0 }, { transform: tf(sx + (ex - sx) * 0.35, sy + (ey - sy) * 0.35, 1), opacity: 1, offset: 0.35 }, { transform: tf(ex, ey, 0.3), opacity: 0 }], { duration: out ? rnd(340, 480) : rnd(520, 760), delay: out ? 0 : i * 32, easing: out ? "cubic-bezier(.1,.7,.3,1)" : "cubic-bezier(.5,0,.6,1)" }).then(() => el.remove());
    }
  }
  function stars(at) {
    [[-40, -26, 1], [40, -16, 0.85], [2, 42, 0.7]].forEach(([dx, dy, s], i) => {
      const el = document.createElement("i"); el.className = "bl-star"; el.innerHTML = starSvg; fx.append(el);
      const tf = (sc, r) => `translate(${f1(at.x + dx - 30)}px, ${f1(at.y + dy - 30)}px) rotate(${r}deg) scale(${sc})`;
      set(el, tf(0, 0), 0);
      play(el, [{ transform: tf(0.1, 0), opacity: 0 }, { transform: tf(1.25 * s, 30), opacity: 1, offset: 0.35 }, { transform: tf(0.2, 60), opacity: 0 }], { duration: 820, delay: i * 95, easing: "cubic-bezier(.2,.8,.3,1)" }).then(() => el.remove());
    });
  }

  // ——— 三、拋出、搖、掙脫或收服 ———
  async function throwIt(slot, timed, bright) {
    phase = "busy";
    tries++;
    const win = tries >= 2; // 劇本：第一次一定掙脫，之後收服
    const fly = slot.querySelector(".bl-fly"), bob = slot.querySelector(".bl-bob"), shake = slot.querySelector(".bl-shake");
    const sc = slot.dataset.item === "silver" ? 1.5 : 1; // 銀環換到中間時放大
    const dx = (HOVER.x - SLOT_C.x) / sc, dy = (HOVER.y - SLOT_C.y) / sc; // 銀環的格子放大了 sc 倍，位移跟著除回來
    buzz();
    audio.play(timed ? "ping" : "whoosh", true); if (timed) audio.play("whoosh");
    if (timed) play(glow, [{ opacity: 1 }, { opacity: 0.4 }], { duration: 420 });
    pulse.style.transform = "";
    set(fly, null, null);
    await play(fly, [{ transform: "translate(0px,0px) rotate(0deg)" }, { transform: `translate(${f1(dx * 0.45)}px, ${f1(dy * 0.55 - 40 / sc)}px) rotate(-16deg)`, offset: 0.55 }, { transform: `translate(${f1(dx)}px, ${f1(dy)}px) rotate(0deg) scale(${0.8 / sc})` }], { duration: 480, easing: "cubic-bezier(.25,.6,.3,1)" });
    if (dead) return;
    bob.classList.add("is-hover");
    // 化成金線收進鈴
    audio.play("shimmer");
    const at = { x: HOVER.x, y: HOVER.y + 22 }, body = geo.body, hv = geo.hover;
    threads(16, body, at, false);
    play(ring, [{ transform: "scale(1)", opacity: 1 }, { transform: `translate(${f1(hv.x)}px, ${f1(hv.y)}px) scale(.08)`, opacity: 0 }], { duration: 620, easing: "cubic-bezier(.6,0,.7,1)" });
    await play(move, [{ transform: "translate(0px,0px) scale(1)", opacity: 1 }, { transform: `translate(${f1(hv.x * 0.3)}px, ${f1(hv.y * 0.3)}px) scale(.7)`, opacity: 0.85, offset: 0.4 }, { transform: `translate(${f1(hv.x)}px, ${f1(hv.y + 20)}px) scale(.06)`, opacity: 0 }], { duration: 700, easing: "cubic-bezier(.55,0,.7,1)" });
    if (dead) return;
    root.classList.add("is-in");
    const rock = (amp, ms) => play(shake, [{ transform: "rotate(0deg)" }, { transform: `rotate(${-amp}deg)` }, { transform: `rotate(${amp * 0.8}deg)` }, { transform: `rotate(${-amp * 0.4}deg)` }, { transform: "rotate(0deg)" }], { duration: ms, easing: "ease-in-out" });
    await wait(320);
    audio.play("hum"); buzzLater(); await rock(15, 500); if (dead) return;
    await wait(520);
    audio.play("hum"); buzzLater(); await rock(15, 500); if (dead) return;
    if (!win) {
      await wait(360);
      // 啪：金絲震開，牠跳出來，赤紋亮一層，環更緊
      audio.play("snap"); buzzLater();
      play(shake, [{ transform: "rotate(0deg) scale(1)" }, { transform: "rotate(24deg) scale(1.16)" }, { transform: "rotate(-14deg) scale(1.04)" }, { transform: "rotate(0deg) scale(1)" }], { duration: 340, easing: "ease-out" });
      threads(12, null, at, true);
      root.classList.remove("is-in");
      set(move, `translate(${f1(hv.x)}px, ${f1(hv.y + 20)}px) scale(.1)`, 0);
      hot = true; root.classList.add("is-hot");
      play(move, [{ transform: `translate(${f1(hv.x)}px, ${f1(hv.y + 20)}px) scale(.1)`, opacity: 0 }, { transform: "translate(0px, -14px) scale(1.07)", opacity: 1, offset: 0.65 }, { transform: "translate(0px, 0px) scale(1)", opacity: 1 }], { duration: 460, easing: "cubic-bezier(.2,.8,.3,1)" });
      ringState("tight");
      set(ring, null, 0);
      await play(ring, [{ transform: `translate(${f1(hv.x)}px, ${f1(hv.y)}px) scale(.1)`, opacity: 0 }, { transform: "scale(1.06)", opacity: 1, offset: 0.7 }, { transform: "scale(1)", opacity: 1 }], { duration: 480, easing: "cubic-bezier(.2,.8,.3,1)" });
      if (dead) return;
      set(glow, null, 0.35);
      audio.play("call", true);
      play(head, [{ transform: "rotate(5deg) scale(1.01)" }, { transform: "rotate(11deg) scale(1.03)" }, { transform: "rotate(7deg) scale(1.02)" }], { duration: 300, easing: "ease-out" });
      bob.classList.remove("is-hover");
      await play(fly, [{ transform: `translate(${f1(dx)}px, ${f1(dy)}px) rotate(0deg) scale(${0.8 / sc})` }, { transform: "translate(0px,0px) rotate(0deg) scale(1)" }], { duration: 520, easing: "cubic-bezier(.3,.7,.3,1)" });
      if (dead) return;
      root.classList.add("is-hint"); // 花蜜瓶與銀環輕輕亮一下（沒有字）
      phase = "ready";
      return;
    }
    await wait(720); // 停住讓人屏息的半秒多
    audio.play("hum", true); buzzLater(); await rock(12, 560); if (dead) return;
    await wait(240);
    // 叮——喀噠
    audio.play("ding"); buzzLater();
    play(shake, [{ transform: "scale(1)" }, { transform: "scale(.93)" }, { transform: "scale(1.03)" }, { transform: "scale(1)" }], { duration: 260 });
    later(() => stars(at), 380);
    root.classList.remove("is-hint");
    await wait(1250);
    // 叩：深紅蠟印蓋下
    const sealAt = { x: HOVER.x, y: HOVER.y + 10 };
    seal.style.left = `${sealAt.x - 46}px`; seal.style.top = `${sealAt.y - 46}px`;
    set(seal, "scale(2.3) rotate(-14deg)", 0);
    await play(seal, [{ transform: "scale(2.3) rotate(-14deg)", opacity: 0 }, { transform: "scale(1) rotate(-8deg)", opacity: 1 }], { duration: 170, easing: "cubic-bezier(.6,0,.9,.5)" });
    if (dead) return;
    audio.play("knock"); buzzLater();
    play(seal, [{ transform: "scale(1.07,.93) rotate(-8deg)" }, { transform: "scale(1) rotate(-8deg)" }], { duration: 180, easing: "ease-out" });
    play(world, [{ transform: "translate(0,0)" }, { transform: "translate(1.5px,2.5px)" }, { transform: "translate(-1px,-1px)" }, { transform: "translate(0,0)" }], { duration: 200 });
    await wait(720);
    // 鈴與蠟印收進雷達中格
    const cx = RADAR.x + RADAR.cells[1] + RADAR.cs / 2, cy = RADAR.y + RADAR.cy + RADAR.cs / 2;
    bob.classList.remove("is-hover");
    play(fly, [{ transform: `translate(${f1(dx)}px, ${f1(dy)}px) scale(${0.8 / sc})`, opacity: 1 }, { transform: `translate(${f1((cx - SLOT_C.x) / sc)}px, ${f1((cy - SLOT_C.y) / sc)}px) scale(${0.18 / sc})`, opacity: 0 }], { duration: 620, easing: "cubic-bezier(.5,0,.4,1)" });
    await play(seal, [{ transform: "scale(1) rotate(-8deg)", opacity: 1 }, { transform: `translate(${f1(cx - sealAt.x)}px, ${f1(cy - sealAt.y)}px) scale(.34) rotate(0deg)`, opacity: 0.9, offset: 0.85 }, { transform: `translate(${f1(cx - sealAt.x)}px, ${f1(cy - sealAt.y)}px) scale(.3) rotate(0deg)`, opacity: 0 }], { duration: 640, easing: "cubic-bezier(.5,0,.4,1)" });
    if (dead) return;
    await reveal();
  }

  // ——— 四、雷達中格褪墨翻開，展開圖鑑頁 ———
  async function reveal() {
    const sil = mid.querySelector(".bl-cell-sil"), gl = mid.querySelector(".bl-cell-glow"), pl = mid.querySelector(".bl-cell-plate"), inn = mid.querySelector(".bl-cell-in");
    mid.classList.add("is-open");
    play(gl, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 });
    await play(sil, [{ opacity: 1 }, { opacity: 0 }], { duration: 520, easing: "ease-in" });
    set(pl, null, 1);
    await play(inn, [{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], { duration: 170, easing: "ease-in" });
    await play(inn, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 190, easing: "ease-out" });
    if (dead) return;
    root.querySelector(".bl-temper").textContent = SP.tempers[Math.floor(Math.random() * SP.tempers.length)];
    view = "engraving"; shinyAt = 0; root.querySelector(".bl-swatch").style.background = "";
    await showView(view, true);
    if (dead) return;
    const from = cellTf();
    set(sheet, from, 0.4); set(veil, null, 0); set(againBtn, null, 0);
    const kids = [...root.querySelectorAll(".bl-pg > *")];
    kids.forEach((el) => set(el, null, 0));
    page.hidden = false;
    fitText();
    audio.play("shaa");
    root.classList.add("is-page");
    play(veil, [{ opacity: 0 }, { opacity: 1 }], { duration: 520, easing: "ease-out" });
    await play(sheet, [{ transform: from, opacity: 0.4 }, { transform: "translate(0px,0px) scale(1,1)", opacity: 1 }], { duration: 640, easing: "cubic-bezier(.2,.8,.2,1)" });
    if (dead) return;
    kids.forEach((el, i) => play(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay: i * 60, easing: "ease-out" }));
    play(againBtn, [{ transform: "translateY(-6px)", opacity: 0 }, { transform: "translateY(0px)", opacity: 1 }], { duration: 420, delay: 380, easing: "ease-out" });
    phase = "page";
  }
  // 卡從雷達中格長出來／收回去：卡中心對到那一格中心，縮成那一格大小
  const cellTf = () => {
    const w = SHEET.w, h = sheet.offsetHeight || SHEET.w * 1.5;
    const cx = RADAR.x + RADAR.cells[1] + RADAR.cs / 2, cy = RADAR.y + RADAR.cy + RADAR.cs / 2;
    const dx = cx - (SHEET.x + w / 2), dy = cy - (SHEET.y + h / 2);
    return `translate(${f1(dx)}px, ${f1(dy)}px) scale(${f1((RADAR.cs / w) * 1000) / 1000}, ${f1((RADAR.cs / h) * 1000) / 1000})`;
  };

  // 圖鑑頁上的圖：速寫・銅版・典藏・異色（異色點一次換一色）；art.js 說這一種沒有的看法不出那籤。
  // 每換一次都拿 art.js 的新元素換掉後面那張（同一個 <img> 只改 # 不會重畫），再照舊兩張交叉淡入（只動 opacity）。
  const viewOk = (k2) => !!A && A.views.includes(k2);
  let pvFront = "a", pvSeq = 0;
  async function showView(v, instant) {
    const tabs = root.querySelectorAll(".bl-tab");
    const shinyKeys = A ? A.shiny : [];
    tabs.forEach((t) => { const k2 = t.dataset.view; t.hidden = k2 === "shiny" ? !shinyKeys.length : !viewOk(k2); });
    if (v === "shiny" ? !shinyKeys.length : !viewOk(v)) v = ["engraving", "plate", "sketch"].find(viewOk) || "plate";
    view = v;
    const want = { view: v, alt: SP.zh };
    if (v === "shiny") { const k2 = shinyKeys[shinyAt % shinyKeys.length]; want.view = "plate"; want.shiny = k2; root.querySelector(".bl-swatch").style.background = SHINY_COLOR[k2]; }
    tabs.forEach((t) => { const on = t.dataset.view === v; t.classList.toggle("is-on", on); t.setAttribute("aria-selected", String(on)); });
    if (!A) return;
    const backK = pvFront === "a" ? "b" : "a";
    const front = root.querySelector(`.bl-pv-${pvFront}`), back = root.querySelector(`.bl-pv-${backK}`);
    const my = ++pvSeq; // 還在解碼的上一次點擊就作廢（最後點的那一籤說了算）
    if (front.dataset.blArt === artSrcs(A, want).join(" ")) return;
    const el = artEl(A, want);
    el.classList.add("bl-pv", `bl-pv-${instant ? pvFront : backK}`);
    await decodeEl(el);
    if (dead || my !== pvSeq) return;
    const still = (e) => { try { e.getAnimations?.().forEach((a) => a.cancel()); } catch { /* ignore */ } };
    if (instant) { still(front); still(back); front.replaceWith(el); set(el, null, 1); set(back, null, 0); return; }
    set(el, null, 0);
    back.replaceWith(el);
    front.setAttribute("aria-hidden", "true");
    play(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 360 });
    play(front, [{ opacity: 1 }, { opacity: 0 }], { duration: 360 });
    pvFront = backK;
  }

  // ——— 安撫、換環 ———
  async function feed() {
    if (phase !== "ready" || nectar >= CATCH.nectarMax) return;
    phase = "busy";
    nectar++;
    buzz(); audio.play("pour");
    const tip = { x: 68 + 10, y: SLOT_C.y - 46 }, to = geo.head;
    play(vial.querySelector(".bl-vial-in"), [{ transform: "translate(0,0) rotate(0deg)" }, { transform: "translate(6px,-16px) rotate(-30deg)", offset: 0.4 }, { transform: "translate(6px,-16px) rotate(-30deg)", offset: 0.7 }, { transform: "translate(0,0) rotate(0deg)" }], { duration: 900, easing: "ease-in-out" });
    for (let i = 0; i < 5; i++) {
      const d = document.createElement("i"); d.className = "bl-drop"; fx.append(d);
      const mx = (tip.x + to.x) / 2 + rnd(-10, 10), my = Math.min(tip.y, to.y) - rnd(50, 80);
      const tf = (x, y, s) => `translate(${f1(x - 4)}px, ${f1(y - 4)}px) scale(${s})`;
      set(d, tf(tip.x, tip.y, 0.4), 0);
      play(d, [{ transform: tf(tip.x, tip.y, 0.4), opacity: 0 }, { transform: tf(mx, my, 1), opacity: 1, offset: 0.5 }, { transform: tf(to.x + rnd(-8, 8), to.y + rnd(-4, 8), 0.6), opacity: 0 }], { duration: 640, delay: 260 + i * 70, easing: "cubic-bezier(.3,.4,.6,1)" }).then(() => d.remove());
    }
    play(liq, [{ transform: `scaleY(${nectar === 1 ? 1 : 0.62})` }, { transform: `scaleY(${nectar === 1 ? 0.62 : 0.3})` }], { duration: 700, delay: 200, easing: "ease-in-out" });
    await wait(700);
    // 低頭嗅
    audio.play("sniff");
    await play(head, [{ transform: "rotate(5deg) scale(1.01)" }, { transform: "rotate(-11deg)", offset: 0.3 }, { transform: "rotate(-8deg)", offset: 0.45 }, { transform: "rotate(-12deg)", offset: 0.6 }, { transform: "rotate(-9deg)", offset: 0.75 }, { transform: "rotate(2deg)" }], { duration: 1500, easing: "ease-in-out" });
    if (dead) return;
    hot = false; root.classList.remove("is-hot");
    ringState("calm");
    play(glow, [{ opacity: Number(glow.style.opacity || 0.4) }, { opacity: 0.6 + 0.4 * chance(false) }], { duration: 600 });
    if (nectar >= CATCH.nectarMax) vial.classList.add("is-empty");
    phase = "ready";
  }
  async function swap() {
    if (phase !== "ready") return;
    phase = "busy";
    audio.play("tink"); buzz();
    const toSilver = active === "bell";
    const b = slots.bell, s = slots.silver;
    const dB = toSilver ? `translate(${BELL_SIDE.x - SLOT_C.x}px, ${BELL_SIDE.y - SLOT_C.y}px) scale(.5)` : "translate(0px,0px) scale(1)";
    const dS = toSilver ? `translate(${SLOT_C.x - SLOT_S.x}px, ${SLOT_C.y - SLOT_S.y - 6}px) scale(1.5)` : "translate(0px,0px) scale(1)";
    active = toSilver ? "silver" : "bell";
    b.classList.toggle("is-active", !toSilver); s.classList.toggle("is-active", toSilver);
    await Promise.all([
      play(b, [{ transform: b.style.transform || "translate(0px,0px) scale(1)" }, { transform: dB }], { duration: 440, easing: "cubic-bezier(.3,.7,.3,1)" }),
      play(s, [{ transform: s.style.transform || "translate(0px,0px) scale(1)" }, { transform: dS }], { duration: 440, easing: "cubic-bezier(.3,.7,.3,1)" }),
    ]);
    if (dead) return;
    phase = "ready";
  }

  // ——— 再來一次 ———
  async function again() {
    if (phase !== "page") return;
    phase = "busy";
    audio.play("shaa");
    const to = cellTf();
    play(againBtn, [{ opacity: 1 }, { opacity: 0 }], { duration: 200 });
    play(veil, [{ opacity: 1 }, { opacity: 0 }], { duration: 460, delay: 80 });
    await play(sheet, [{ transform: "translate(0px,0px) scale(1,1)", opacity: 1 }, { transform: to, opacity: 0 }], { duration: 460, easing: "cubic-bezier(.5,0,.6,1)" });
    if (dead) return;
    page.hidden = true; root.classList.remove("is-page", "is-met", "is-hot", "is-in", "is-hint");
    reset();
    phase = "idle";
  }
  function reset() {
    tries = 0; nectar = 0; hot = false;
    set(move, "translate(0px,0px)", 0); set(head, "none", null); set(ring, "none", 0); ringState(null); pulse.style.transform = ""; set(glow, null, 0.55);
    set(tray, "translateY(0px)", 1); tray.classList.remove("is-on");
    vial.classList.remove("is-empty"); set(liq, "scaleY(1)", null);
    active = "bell"; slots.bell.classList.add("is-active"); slots.silver.classList.remove("is-active");
    [slots.bell, slots.silver].forEach((s) => { set(s, "translate(0px,0px) scale(1)", null); const fl = s.querySelector(".bl-fly"); set(fl, "translate(0px,0px)", 1); });
    set(seal, "scale(1)", 0);
    const sil = mid.querySelector(".bl-cell-sil"), gl = mid.querySelector(".bl-cell-glow"), pl = mid.querySelector(".bl-cell-plate");
    set(sil, null, 1); set(gl, null, null); gl.style.opacity = ""; set(pl, null, 0); mid.classList.remove("is-open");
  }

  // ——— 畫法切換 ———
  function setStyle(s) {
    if (!STYLES.includes(s) || s === style) return;
    style = s; saveStyle(s); root.dataset.style = s;
    audio.play("tink");
    applyStyle(s, false);
  }

  // ——— 監聽：全部綁在這頁自己的元素上（離開時連元素一起拿掉，另外也明白拆一次） ———
  const offs = [];
  const on = (el, ev, fn, opt) => { el.addEventListener(ev, fn, opt); offs.push(() => el.removeEventListener(ev, fn, opt)); };
  const first = () => audio.unlock();
  on(root, "pointerdown", first, { passive: true });
  on(root, "pointerup", first, { passive: true });
  on(root, "click", (e) => {
    first();
    const t = e.target;
    if (!(t instanceof Element) || t.closest(".bl-hap")) return;
    const sp = t.closest(".bl-sp-b"); if (sp) { setStyle(sp.dataset.style); return; }
    if (t.closest(".bl-x")) { location.hash = "#/"; return; }
    if (t.closest(".bl-mossbtn")) { meet(); return; }
    const tab = t.closest(".bl-tab");
    if (tab && phase === "page") {
      audio.play("shaa"); buzz();
      if (tab.dataset.view === "shiny" && view === "shiny") shinyAt++;
      showView(tab.dataset.view, false);
      return;
    }
    if (t.closest(".bl-again")) { buzz(); again(); return; }
    const slot = t.closest(".bl-slot");
    if (slot && slot.dataset.item !== active) { swap(); return; }
    nudge();
  });
  // 按住手上那一樣；旁邊那一樣用點的（上面的 click）
  for (const slot of Object.values(slots)) {
    on(slot, "pointerdown", (e) => startHold(e, slot));
    on(slot, "pointermove", moveHold, { passive: true });
    on(slot, "pointerup", (e) => endHold(e, true));
    on(slot, "pointercancel", (e) => endHold(e, false));
    on(slot, "lostpointercapture", (e) => { if (hold && e.pointerId === hold.id) endHold(e, true); });
  }
  // 花蜜：點一下或往上滑
  let vy = null;
  on(vial, "pointerdown", (e) => { vy = { id: e.pointerId, y: e.clientY }; try { vial.setPointerCapture(e.pointerId); } catch { /* ignore */ } });
  on(vial, "pointerup", (e) => { if (!vy || vy.id !== e.pointerId) return; const dy = e.clientY - vy.y; vy = null; if (dy < 12) feed(); });
  on(vial, "pointercancel", () => { vy = null; });
  // 下拉更新（pull.js 綁在 document）不要從這頁開始：觸控事件停在這裡
  const stop = (e) => e.stopPropagation();
  on(root, "touchstart", stop, { passive: true });
  on(root, "touchmove", stop, { passive: true });
  on(root, "contextmenu", (e) => e.preventDefault());
  on(window, "resize", () => { fit(); });

  // ——— 開頁 ———
  document.documentElement.classList.add("bl-on");
  document.body.append(root);
  if (!document.querySelector('link[data-bl-try]')) {
    const link = document.createElement("link"); link.rel = "stylesheet"; link.dataset.blTry = ""; link.href = new URL("./try.css", import.meta.url).href;
    document.head.append(link);
  }
  const cssReady = () => new Promise((res) => { const l = document.querySelector("link[data-bl-try]"); if (l.sheet) res(); else { l.addEventListener("load", res, { once: true }); l.addEventListener("error", res, { once: true }); later(res, 2500); } });
  (async () => {
    await cssReady();
    if (dead) return;
    fit();
    await applyStyle(style, true);
    if (dead) return;
    reset();
    play(root, [{ opacity: 0 }, { opacity: 1 }], { duration: 380 });
    blinkLoop(); mossLoop();
  })();

  return function teardown() {
    dead = true;
    hold = null;
    timers.forEach(clearTimeout); timers.clear();
    frames.forEach(cancelAnimationFrame); frames.clear();
    anims.forEach((a) => { try { a.cancel(); } catch { /* ignore */ } }); anims.clear();
    offs.forEach((off) => off()); offs.length = 0;
    audio.close();
    root.remove();
    document.documentElement.classList.remove("bl-on");
  };
}
