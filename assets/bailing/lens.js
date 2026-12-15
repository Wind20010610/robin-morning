// 百靈誌：首頁的小黃銅觀測鏡（三、10，2026-12-08，編輯部自訂；v0 第 2 節「首頁一只小黃銅觀測鏡」）。
// 今天這一期的首頁、今日氣象之後、外電之前，自己一列：左右兩條細線（金線＋細線，首頁現有的用色），中間一只 68×48 的銅框鏡。
// 鏡片裡是此刻台中窗外的一小塊：照時辰（晨／晝／暮／夜）換色調；這個時辰還有動靜沒處理，鏡片裡的草叢會晃、有個小剪影探頭；
// 沒有就是靜止的窗。不寫字、不顯示數字、不加說明小字。點了到 #/bailing（完整的觀測鏡，scope.js）。
//
// 只有這個檔、style.css 最後一段 .bl-lens-*、app.js 三處（鏡位 lensFrame、首頁 HTML 一處、首頁畫完動態 import 接線一處）屬於它。
// app.js 不靜態 import 這個檔（主線 12-08：lens.js 不見了首頁照開）：app.js 同步畫固定大小的鏡位（.bl-lens-row 48px 高、
// .bl-lens-face 68×48，style.css 釘死），裡面放這裡上次畫好存下的鏡子 localStorage["rm.bailing.lens.html"]（沒存過就是空鏡位），
// 首頁畫完才 import("./bailing/lens.js") → wireLens(main) 換成活的。所以第一格就是最後的大小（iPhone Safari 沒有捲動錨定）。
// 這裡不靜態 import game.js、world.js、species.json，自己不抓網路；只有 wireLens 需要時動態 import game.js 看一眼（見下）。
//
// 讀什麼：
//   localStorage["rm.bailing.glance"] = {"date":"YYYY-MM-DD","slot":"dawn|day|dusk|night","until":分鐘,"waiting":整數,"next":分鐘|null,"rise":分鐘,"set":分鐘}
//     next＝這個時辰下一處可能來的時刻（動靜陸續來，2026-12-15；同 until 的算法）：首頁開著過了這一刻，再看一眼（見下）。
//     game.js 每次存檔都寫它（brief_共同.md「首頁小觀測鏡讀的一眼紀錄」；rise／set＝那一天台中日出日落，主線 12-08 加）。
//     過了 until、或不是今天（夜的時辰：傍晚那一天、until 大於 1440 的也認）就當不知道 → 畫靜止的窗、時辰照時鐘。
//   時鐘：window.__blNow = {date, minutes}（預覽站驗收台設）有就用它，沒有就是真的台灣時間。
//   時辰照時鐘：日出日落用 glance 的 rise／set（今天或昨天的紀錄；一天差不到兩分鐘）；**近似值只在第一次用**——從來沒有
//     一眼紀錄（或紀錄已經是前天以前）時，才用 astro.js sunRiseSet 自己算。日出日落換成四個時辰的界線要 species.json
//     rules.slots 的三個數字，這裡不讀 species.json（首頁要同步畫），所以 SLOT 照 rules.slots／rules.star 抄一份；那邊改了這裡要跟著改。
//
// export：
//   lensFace()     → 此刻該畫的鏡子（<svg data-k>，68×48）。鏡位外框在 app.js，這裡只產生鏡位裡面。
//   wireLens(root) → 接線：此刻的鏡子跟鏡位裡的不同（data-k 不同，或空鏡位）才換掉鏡位裡面並存進 rm.bailing.lens.html；
//                    bl:clock（驗收台換時刻）、visibilitychange、每 30 秒看一次換時辰沒有。畫面不在視野裡時暫停晃動。
//                    再呼叫一次會先拆掉上一份；這一列離開頁面後，下一次計時或事件就自己拆掉。回傳拆掉的函式。
//                    淡入（主線 12-08）：空鏡位第一次畫上鏡子整只淡入；從沒動靜變成有動靜時，小鳥淡入（約 0.6 秒，只動 opacity）。
//                    看一眼（主線 12-08 定）：一眼紀錄沒有、不是今天、或已過 until 時，首頁畫好、閒下來（requestIdleCallback，
//                    沒有就 1.5 秒後）動態 import("./game.js")，await ready() 再 await look()（照規矩把這個時辰的動靜抽好存檔、
//                    寫好 glance），然後照新的紀錄重畫鏡位裡面。紀錄還有效就只讀它、不叫 game.js；但過了紀錄的 next（這個時辰
//                    下一處可能來了），接線時、每 30 秒、回到畫面時都會再看一眼。同一個時辰（照時鐘）、同一個 next 在同一次
//                    開 app 裡最多叫一次；沒網路、例外就安靜維持原樣。在 .bl-lens-row 記 data-look="ok"／"fail"／"skip"（探針看它，畫面不用）。
//                    點下去（放大員 12-08）：把鏡面此刻在畫面上的方框與鏡面裡的 SVG 記在 window.__blLensZoom（t＝performance.now()），
//                    app.js 換頁到 #/bailing 時取走，交給 scope.js 從這裡放大（不走網址參數）。減少動態時不記（直接開）。
import { sunRiseSet } from "./astro.js";

const KEY = "rm.bailing.glance";
const CACHE = "rm.bailing.lens.html"; // app.js lensFrame 讀同一個名字
const VER = "1"; // 鏡子的畫法改了就加一：存下來的舊鏡子 data-k 對不上，接線時換新
const SLOTS = ["dawn", "day", "dusk", "night"];
// 照 species.json：rules.star.lat／lon（台中）、rules.slots.dawnStartMin（日出前 30 分）、dawnUntil（10:00）、duskHalfMin（日落前後各 45 分）
const SLOT = { lat: 24.1477, lon: 120.6736, dawnStart: -30, dayStart: 600, duskHalf: 45 };

// ——— 此刻與「一眼」紀錄 ———
function nowOf() {
  const o = typeof window !== "undefined" ? window.__blNow : null;
  if (o && /^\d{4}-\d\d-\d\d$/.test(o.date || "") && Number.isFinite(Number(o.minutes))) {
    return { date: o.date, minutes: Math.min(1439, Math.max(0, Math.floor(Number(o.minutes)))) };
  }
  const d = new Date(Date.now() + 8 * 3600 * 1000);
  return { date: d.toISOString().slice(0, 10), minutes: d.getUTCHours() * 60 + d.getUTCMinutes() };
}
const dayBefore = (date) => new Date(Date.parse(`${date}T00:00:00Z`) - 864e5).toISOString().slice(0, 10);
function rawGlance() {
  let g = null;
  try { g = JSON.parse(localStorage.getItem(KEY) || "null"); } catch { return null; } // 私密模式、壞掉的字串：當不知道
  if (!g || typeof g !== "object" || !SLOTS.includes(g.slot) || !Number.isFinite(g.until) || !Number.isFinite(g.waiting) || !/^\d{4}-\d\d-\d\d$/.test(g.date || "")) return null;
  return g;
}
// 今天的：此刻還沒過 until。夜的時辰跨午夜時記在傍晚那一天，until 算成那一天午夜後的分鐘（大於 1440）。
function tOf(g, now) {
  return !g ? -1 : g.date === now.date ? now.minutes : g.slot === "night" && g.date === dayBefore(now.date) ? now.minutes + 1440 : -1;
}
function fresh(g, now) {
  const t = tOf(g, now);
  return t >= 0 && t < g.until;
}
// 紀錄還有效、但這個時辰下一處可能來的時刻（next，動靜陸續來 2026-12-15）已經到了：要再看一眼
function due(g, now) {
  return fresh(g, now) && Number.isFinite(g.next) && tOf(g, now) >= g.next;
}
const astro = {}; // 近似值一天算一次
function clockSlot(now, g) {
  let rs;
  if (g && Number.isFinite(g.rise) && Number.isFinite(g.set) && g.set > g.rise && (g.date === now.date || g.date === dayBefore(now.date))) rs = [g.rise, g.set];
  else rs = astro[now.date] || (astro[now.date] = sunRiseSet(now.date, SLOT.lat, SLOT.lon, 8)); // 近似：只在第一次（還沒有一眼紀錄）
  const b = [rs[0] + SLOT.dawnStart, SLOT.dayStart, rs[1] - SLOT.duskHalf, rs[1] + SLOT.duskHalf], t = now.minutes;
  return t < b[0] ? "night" : t < b[1] ? "dawn" : t < b[2] ? "day" : t < b[3] ? "dusk" : "night";
}
/** 此刻鏡片該畫的：{ slot, stir, known }（known＝一眼紀錄還有效）。 */
export function lensState() {
  const now = nowOf(), g = rawGlance();
  return fresh(g, now) ? { slot: g.slot, stir: g.waiting > 0, known: true } : { slot: clockSlot(now, g), stir: false, known: false };
}
const keyOf = (st) => `${VER}:${st.slot}${st.stir ? "+" : ""}`;

// ——— 畫（68×48 的 SVG；細節都是向量，不用濾鏡：iPhone DPR 3 下濾鏡會糊）———
const f = (n) => Math.round(n * 100) / 100;
const st = (o, c, a = 1) => `<stop offset="${o}" stop-color="${c}"${a < 1 ? ` stop-opacity="${a}"` : ""}/>`;
const CX = 34, CY = 24, R_OUT = 22.4, R_IN = 17.25, R_LENS = 17.05;
// 四個時辰的淡彩（銅版線刻上一層薄色）：天（上→地平線）、線刻、遠山、近丘、草地、葉、剪影、剪影的邊光、眼光、光暈
const LOOK = {
  dawn: { sky: ["#b4aeb9", "#e2c3a8", "#f7dfac"], hatch: "#5e4e5e", far: "#a596a0", hill: "#857a7c", near: "#6a6a4c", leaf: "#4a5034", ink: "#33262e", body: "#2a2026", rim: "", eye: "#fbe3a0", glow: "#ffe2a4" },
  day: { sky: ["#98b4bc", "#c9d6cf", "#efe7cf"], hatch: "#476068", far: "#9fae9a", hill: "#76896c", near: "#5c6c42", leaf: "#3c4e2c", ink: "#26301f", body: "#231c15", rim: "", eye: "#fbe7b0", glow: "#fff6d6" },
  dusk: { sky: ["#553a52", "#ad5c4a", "#f2aa5c"], hatch: "#2e1a28", far: "#6e4646", hill: "#4a2f36", near: "#38271f", leaf: "#2a2017", ink: "#1a0f14", body: "#140b0a", rim: "", eye: "#ffd27a", glow: "#ffcf78" },
  night: { sky: ["#0b1020", "#18213c", "#2a3352"], hatch: "#8d99c0", far: "#1c2236", hill: "#11152a", near: "#0a0c14", leaf: "#07090f", ink: "#03040a", body: "#03040a", rim: "#cfc8a6", eye: "#ffc94e", glow: "#f3e5b8" },
};
const leaf = (x, y, rot, len, fill, ink) =>
  `<path d="M0 0C${f(len * 0.3)} ${f(-len * 0.3)} ${f(len * 0.26)} ${f(-len * 0.72)} 0 ${f(-len)}C${f(-len * 0.26)} ${f(-len * 0.72)} ${f(-len * 0.3)} ${f(-len * 0.3)} 0 0Z" transform="translate(${x} ${y}) rotate(${rot})" fill="${fill}" stroke="${ink}" stroke-width=".22"/>`
  + `<path d="M0 -.3V${f(-len * 0.86)}" transform="translate(${x} ${y}) rotate(${rot})" fill="none" stroke="${ink}" stroke-opacity=".55" stroke-width=".16"/>`;

function sceneSvg(slot, stir) {
  const L = LOOK[slot] || LOOK.day;
  const x0 = f(CX - R_LENS), y0 = f(CY - R_LENS), w = f(R_LENS * 2), x1 = f(x0 + w), yb = 41.4;
  // 天空的線刻：水平細線，越近地平線越淡
  let sky = "";
  for (let y = y0 + 1.2, i = 0; y < 31; y += 1.25, i++) sky += `<path d="M${x0} ${f(y)}H${x1}" stroke-opacity="${f(0.34 - i * 0.016)}"/>`;
  // 遠山與近丘的線刻：斜線，裁在山形裡
  let hatch = "";
  for (let x = x0 - 10; x < x1 + 2; x += 1.15) hatch += `M${f(x)} ${yb}L${f(x + 9.6)} 24.4`;
  let sun = "";
  if (slot === "dawn") {
    sun = `<circle cx="24" cy="27.8" r="9.5" fill="url(#bl-lens-glow)"/><circle cx="24" cy="27.9" r="2.5" fill="#fff0c8" stroke="#e8b65e" stroke-width=".3"/>`
      + `<path d="M24 24.4V21.6M21.5 25.2L19.6 23.4M26.5 25.2L28.4 23.4M20.4 26.9L17.9 26.2M27.6 26.9L30.1 26.2" fill="none" stroke="#e9b45a" stroke-opacity=".8" stroke-width=".24" stroke-linecap="round"/>`;
  } else if (slot === "day") {
    sun = `<circle cx="43" cy="14.4" r="6.2" fill="url(#bl-lens-glow)"/><circle cx="43" cy="14.4" r="2.2" fill="#fff6da" stroke="#dcb660" stroke-width=".3"/>`
      + `<path d="M21.4 18.6c.4-1.5 2.1-2.2 3.4-1.4.5-1.3 2.4-1.6 3.3-.5.9-.5 2.2 0 2.3 1.1.9.2 1.2 1 .8 1.6H21.6c-.5 0-.6-.4-.2-.8Z" fill="#f8f2e2" fill-opacity=".92" stroke="${L.hatch}" stroke-opacity=".7" stroke-width=".22"/>`
      + `<path d="M23 19H29.4M24.4 18.3H28.2" fill="none" stroke="${L.hatch}" stroke-opacity=".35" stroke-width=".16"/>`;
  } else if (slot === "dusk") {
    sun = `<circle cx="39.6" cy="27.4" r="11.5" fill="url(#bl-lens-glow)"/><circle cx="39.6" cy="27.6" r="3.5" fill="#ffc96e" stroke="#d9783a" stroke-width=".3"/>`
      + `<path d="M34.4 25.9H45.2M35.4 27.5H44.2M36.8 24.3H42.6" fill="none" stroke="#8a3e3c" stroke-opacity=".5" stroke-width=".32" stroke-linecap="round"/>`
      + `<path d="M19.4 20.8c2.6-.6 6-.5 8.6.2M21.8 22.4c2-.4 4.4-.3 6.2.2" fill="none" stroke="#7a3a44" stroke-opacity=".5" stroke-width=".3" stroke-linecap="round"/>`;
  } else {
    let stars = "";
    [[21.6, 15.2, 0.42], [26.4, 11.2, 0.32], [30.2, 17.4, 0.36], [35, 11.6, 0.3], [23.6, 21.6, 0.3], [48.2, 21.2, 0.3], [31.2, 22.8, 0.26], [36.6, 19.4, 0.32], [20.4, 10.8, 0.26]].forEach(([x, y, r]) => { stars += `<circle cx="${x}" cy="${y}" r="${r}"/>`; });
    sun = `<circle cx="43" cy="14.6" r="5.8" fill="url(#bl-lens-glow)"/><path d="M43.9 11.9a2.8 2.8 0 1 0 1.3 5.3 3.2 3.2 0 0 1-1.3-5.3Z" fill="#f1e3b6" stroke="#c9ad6c" stroke-width=".2"/>`
      + `<g fill="#f6e7b8">${stars}</g><path d="M27.8 14.4l.3-1.1.3 1.1 1.1.3-1.1.3-.3 1.1-.3-1.1-1.1-.3Z" fill="#fff4d0"/>`;
  }
  const far = `M${x0} 30.2L20.6 28.8L23 29.5L26.2 26.6L28.6 27.9L31.6 25.3L34.4 27.3L37.2 26.2L40.2 28.4L43 27.4L46.2 29.1L${x1} 28.2V${yb}H${x0}Z`;
  const hill = `M${x0} 33.6C21.6 31.8 25.8 31.5 30 32.8C34 34 38 32.2 42 31.6C45 31.2 48.4 32 ${x1} 32.8V${yb}H${x0}Z`;
  const near = `M${x0} 37.2C23.6 36 30 36.5 36 37.1C41 37.6 46 36.7 ${x1} 36.1V${yb}H${x0}Z`;
  // 有動靜時：一隻小鳥剪影（冠羽、短喙，朝左）站在蘆葦梢上，跟著蘆葦晃，自己偶爾低頭；眼睛一點光（夜裡亮、會眨）
  const bird = stir
    ? `<g transform="translate(-6.3 -13.5)"><g class="bl-lens-bird"><g class="bl-lens-peek">`
      + `<path d="M3.9-1.15L2.3-1.95C1.7-3.05.25-3.45-.9-3.3L-1.15-4.7L-1.65-3.62C-2.2-3.6-2.7-3.3-2.92-2.9L-3.95-2.72L-2.86-2.42C-2.6-1.4-1.6-.62-.4-.52C.8-.42 1.8-.8 2.45-1.2Z" fill="${L.body}" stroke="${L.rim || L.ink}" stroke-opacity="${L.rim ? ".55" : ".9"}" stroke-width="${L.rim ? ".24" : ".2"}" stroke-linejoin="round"/>`
      + `<path d="M-.7-2.55C.3-2.25 1.3-1.98 2.15-1.7M-.2-1.9C.6-1.7 1.3-1.5 1.9-1.32" fill="none" stroke="${L.rim || "#8a7a5a"}" stroke-opacity=".45" stroke-width=".16"/>`
      + `<path d="M-.55-.55L-.65 0M.3-.55L.4 0" fill="none" stroke="${L.body}" stroke-width=".2"/>`
      + `<circle class="bl-lens-glint" cx="-2.05" cy="-3.02" r="${slot === "night" ? ".36" : ".27"}" fill="${L.eye}"/></g></g></g>`
    : "";
  // 右下角一叢蘆葦（有動靜時晃，以根為軸）
  const reed = `<g transform="translate(47.6 41.6)"><g${stir ? ` class="bl-lens-sway"` : ""}>`
    + `<path d="M0 0C-1-4-3-9-6.3-13.5M0 0C.6-3 1.6-5.8 3-7.6M-.6 0C-1.7-1.9-3.4-3-5.6-3.4" fill="none" stroke="${L.ink}" stroke-width=".36" stroke-linecap="round"/>`
    + leaf(-1.5, -5.2, -34, 3.6, L.leaf, L.ink) + leaf(-3.8, -9.6, -50, 3.1, L.leaf, L.ink) + leaf(-1.1, -4, 18, 2.8, L.leaf, L.ink)
    + leaf(3, -7.6, 28, 3.2, L.leaf, L.ink) + leaf(-5.6, -3.4, -76, 2.9, L.leaf, L.ink) + leaf(1.4, -3.6, 46, 2.4, L.leaf, L.ink)
    + bird + `</g></g>`;
  return `<g clip-path="url(#bl-lens-clip)">
<rect x="${x0}" y="${y0}" width="${w}" height="${w}" fill="url(#bl-lens-sky)"/>
<g fill="none" stroke="${L.hatch}" stroke-width=".2">${sky}</g>
${sun}
<path d="${far}" fill="${L.far}" stroke="${L.ink}" stroke-opacity=".7" stroke-width=".3" stroke-linejoin="round"/>
<path d="${hatch}" fill="none" clip-path="url(#bl-lens-far)" stroke="${L.ink}" stroke-opacity=".3" stroke-width=".2"/>
<path d="${hill}" fill="${L.hill}" stroke="${L.ink}" stroke-opacity=".75" stroke-width=".3"/>
<path d="${hatch}" fill="none" clip-path="url(#bl-lens-hill)" stroke="${L.ink}" stroke-opacity=".38" stroke-width=".22" transform="translate(.55 0)"/>
<path d="${near}" fill="${L.near}" stroke="${L.ink}" stroke-opacity=".8" stroke-width=".3"/>
<path d="M18.4 38.6H49.6M19 39.8H49M20.6 37.6H30.6" fill="none" stroke="${L.ink}" stroke-opacity=".4" stroke-width=".2"/>
${reed}
</g>
<defs><clipPath id="bl-lens-far"><path d="${far}"/></clipPath><clipPath id="bl-lens-hill"><path d="${hill}"/></clipPath></defs>`;
}

function faceSvg(s) {
  const L = LOOK[s.slot] || LOOK.day;
  const k = keyOf(s);
  const P = (r, a) => [f(CX + r * Math.cos(a)), f(CY + r * Math.sin(a))];
  const RB = 18.95; // 珠飾與石榴石那一圈
  let knurl = "", beads = "";
  for (let i = 0; i < 100; i++) { const a = (i / 100) * Math.PI * 2, [x0, y0] = P(20.95, a), [x1, y1] = P(22.2, a); knurl += `M${x0} ${y0}L${x1} ${y1}`; }
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2, deg = (i / 46) * 360;
    if (Math.abs(deg - 90) < 11 || Math.abs(deg - 270) < 11) continue; // 上下兩顆石榴石的位置
    const [x, y] = P(RB, a); beads += `<circle cx="${x}" cy="${y}" r=".34"/>`;
  }
  const garnet = (y) => `<g transform="translate(${CX} ${y})"><ellipse rx="2.1" ry="1.4" fill="url(#bl-lens-setting)" stroke="#2a1704" stroke-opacity=".6" stroke-width=".22"/><ellipse rx="1.35" ry=".88" fill="url(#bl-lens-garnet)"/><ellipse cx="-.45" cy="-.3" rx=".38" ry=".24" fill="#fff" opacity=".75"/></g>`;
  const fin = (x) => `<circle cx="${x}" cy="${CY}" r="2.15" fill="url(#bl-lens-ball)" stroke="#2a1704" stroke-opacity=".55" stroke-width=".22"/><circle cx="${f(x - 0.6)}" cy="${f(CY - 0.7)}" r=".55" fill="#fff6d6" opacity=".7"/>`;
  const collar = (x) => `<rect x="${f(x - 0.95)}" y="${f(CY - 2.9)}" width="1.9" height="5.8" rx=".5" fill="url(#bl-lens-gilt)" stroke="#2a1704" stroke-opacity=".55" stroke-width=".22"/><path d="M${f(x - 0.55)} ${f(CY - 2.5)}V${f(CY + 2.5)}" fill="none" stroke="#fff3c8" stroke-opacity=".55" stroke-width=".22"/>`;
  const ring = `M${CX} ${f(CY - R_OUT)}A${R_OUT} ${R_OUT} 0 1 1 ${f(CX - 0.01)} ${f(CY - R_OUT)}ZM${CX} ${f(CY - R_IN)}A${R_IN} ${R_IN} 0 1 0 ${f(CX + 0.01)} ${f(CY - R_IN)}Z`;
  const [ha, hb] = [P(20.55, (203 * Math.PI) / 180), P(20.55, (246 * Math.PI) / 180)];
  return `<svg viewBox="0 0 68 48" width="68" height="48" data-k="${k}" aria-hidden="true" focusable="false"><defs>
<linearGradient id="bl-lens-gilt" x1="0" y1="0" x2="1" y2="1">${st(0, "#4a2a06")}${st(0.12, "#8a5a14")}${st(0.24, "#c8902c")}${st(0.33, "#f0cc7c")}${st(0.38, "#fff6dc")}${st(0.44, "#e8be66")}${st(0.56, "#9a6618")}${st(0.68, "#c08a2a")}${st(0.8, "#f2d48a")}${st(0.9, "#a8741f")}${st(1, "#4a2c08")}</linearGradient>
<linearGradient id="bl-lens-sheen" x1="1" y1="0" x2="0" y2="1">${st(0, "#fff3c8", 0)}${st(0.3, "#fff3c8", 0.5)}${st(0.38, "#fff3c8", 0)}${st(0.62, "#2a1a05", 0)}${st(0.74, "#2a1a05", 0.45)}${st(0.86, "#2a1a05", 0)}</linearGradient>
<linearGradient id="bl-lens-bar" x1="0" y1="0" x2="0" y2="1">${st(0, "#f6dc98")}${st(0.22, "#dcb060")}${st(0.55, "#a27530")}${st(0.85, "#6e4a17")}${st(1, "#3e290a")}</linearGradient>
<linearGradient id="bl-lens-lip" x1="0" y1="0" x2="1" y2="1">${st(0, "#1e1204")}${st(0.4, "#5a3c10")}${st(0.6, "#8a6324")}${st(1, "#26180a")}</linearGradient>
<radialGradient id="bl-lens-ball" cx=".36" cy=".3" r=".78">${st(0, "#fff3c6")}${st(0.25, "#dcb260")}${st(0.65, "#7a5419")}${st(1, "#2b1a05")}</radialGradient>
<radialGradient id="bl-lens-setting" cx=".4" cy=".35" r=".7">${st(0, "#f3d690")}${st(0.6, "#9a6d26")}${st(1, "#3a2507")}</radialGradient>
<radialGradient id="bl-lens-garnet" cx=".38" cy=".32" r=".7">${st(0, "#ffb3a6")}${st(0.3, "#c0273a")}${st(0.75, "#5e0614")}${st(1, "#2a0208")}</radialGradient>
<linearGradient id="bl-lens-sky" x1="0" y1="0" x2="0" y2="1">${st(0.05, L.sky[0])}${st(0.5, L.sky[1])}${st(0.72, L.sky[2])}</linearGradient>
<radialGradient id="bl-lens-glow" cx=".5" cy=".5" r=".5">${st(0, L.glow, 0.9)}${st(0.45, L.glow, 0.35)}${st(1, L.glow, 0)}</radialGradient>
<radialGradient id="bl-lens-vig" cx=".5" cy=".5" r=".5">${st(0, "#000", 0)}${st(0.7, "#000", 0)}${st(0.9, "#0c0703", 0.3)}${st(1, "#0c0703", 0.7)}</radialGradient>
<linearGradient id="bl-lens-hi" x1="0" y1="0" x2="1" y2="1">${st(0, "#fffaf0", 0.5)}${st(0.4, "#fffaf0", 0.06)}${st(0.55, "#fffaf0", 0)}</linearGradient>
<clipPath id="bl-lens-clip"><circle cx="${CX}" cy="${CY}" r="${R_LENS}"/></clipPath>
</defs>
<rect x="1.4" y="${f(CY - 1.4)}" width="65.2" height="2.8" rx="1.2" fill="url(#bl-lens-bar)" stroke="#2a1704" stroke-opacity=".5" stroke-width=".22"/>
<path d="M2 ${f(CY - 0.95)}H66" fill="none" stroke="#fff3c8" stroke-opacity=".5" stroke-width=".22"/><path d="M3 ${CY}H65" fill="none" stroke="#3b2306" stroke-opacity=".35" stroke-width=".2" stroke-dasharray=".6 .55"/>
${collar(9.4)}${collar(58.6)}${fin(2.6)}${fin(65.4)}
<circle cx="${f(CX + 0.45)}" cy="${f(CY + 0.7)}" r="${R_OUT}" fill="#2a1905" opacity=".22"/>
${sceneSvg(s.slot, s.stir)}
<circle cx="${CX}" cy="${CY}" r="${R_LENS}" fill="url(#bl-lens-vig)"/>
<path d="M${f(CX - R_LENS)} ${CY}A${R_LENS} ${R_LENS} 0 0 1 ${f(CX + R_LENS)} ${CY}A${R_LENS} ${f(R_LENS - 1.2)} 0 0 0 ${f(CX - R_LENS)} ${CY}Z" fill="#0a0602" opacity=".38"/>
<path d="M20.4 19.8C21.8 14.2 26.4 9.6 32.4 8.6C27.8 10.8 24.4 14.6 23.2 20C22.3 20.2 21.3 20.1 20.4 19.8Z" fill="url(#bl-lens-hi)"/>
<circle cx="45.4" cy="12" r=".75" fill="#fff" opacity=".3"/>
<path d="${ring}" fill="url(#bl-lens-gilt)" fill-rule="evenodd"/>
<path d="${ring}" fill="url(#bl-lens-sheen)" fill-rule="evenodd" opacity=".55"/>
<path d="${knurl}" fill="none" stroke="#2a1704" stroke-opacity=".62" stroke-width=".3"/>
<circle cx="${CX}" cy="${CY}" r="22.25" fill="none" stroke="#1c1003" stroke-width=".4"/>
<circle cx="${CX}" cy="${CY}" r="20.75" fill="none" stroke="#2a1704" stroke-opacity=".6" stroke-width=".3"/><circle cx="${CX}" cy="${CY}" r="20.45" fill="none" stroke="#fff0c0" stroke-opacity=".45" stroke-width=".22"/>
<g fill="#f8e3a0" stroke="#3b2306" stroke-opacity=".35" stroke-width=".1">${beads}</g>
<circle cx="${CX}" cy="${CY}" r="17.75" fill="none" stroke="url(#bl-lens-lip)" stroke-width="1"/>
<circle cx="${CX}" cy="${CY}" r="${f(R_LENS + 0.05)}" fill="none" stroke="#0e0802" stroke-width=".45"/><circle cx="${CX}" cy="${CY}" r="18.3" fill="none" stroke="#ffe7a8" stroke-opacity=".4" stroke-width=".22"/>
<path d="M${ha[0]} ${ha[1]}A20.55 20.55 0 0 1 ${hb[0]} ${hb[1]}" fill="none" stroke="#fffbe8" stroke-opacity=".7" stroke-width=".55" stroke-linecap="round"/>
${garnet(f(CY - RB))}${garnet(f(CY + RB))}
</svg>`;
}

/** 此刻該畫的鏡子（同步；68×48 的 <svg data-k>）。鏡位外框在 app.js lensFrame。 */
export function lensFace() {
  return faceSvg(lensState());
}

let live = null, poke = null; // poke＝現在接著的那一份的 redraw（看一眼做完時，首頁可能已經重畫過一次）
let lookedFor = ""; // 這次開 app 裡，哪個時辰（照時鐘）已經叫過看一眼
/** 首頁畫完、動態 import 這個檔以後接線（app.js viewFront）。 */
export function wireLens(root = document) {
  if (live) live();
  const face = root.querySelector(".bl-lens-row .bl-lens-face");
  if (!face) return () => {};
  const row = face.closest(".bl-lens-row");
  let io = null, idle = 0, ric = false;
  const shown = () => { const v = face.firstElementChild; return v && v.tagName.toLowerCase() === "svg" ? v.getAttribute("data-k") || "" : null; };
  const redraw = () => {
    if (!face.isConnected) { off(); return; }
    const s = lensState(), k = keyOf(s), was = shown();
    if (was === k) return;
    // 只換鏡位裡面；.bl-lens-face 的大小在 CSS 釘死。空鏡位第一次畫：整只淡入；剛有動靜：小鳥淡入
    face.classList.toggle("bl-lens-new", was === null);
    face.classList.toggle("bl-lens-in", was !== null && !was.endsWith("+") && s.stir);
    const svg = faceSvg(s);
    face.innerHTML = svg;
    try { localStorage.setItem(CACHE, svg); } catch {} // 私密模式、滿了：下次照樣先空鏡位
  };
  const vis = () => { if (document.visibilityState === "visible") { redraw(); soon(); } };
  const link = face.closest(".bl-lens-a");
  const onTap = (e) => {
    if (e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = face.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight)) return;
    window.__blLensZoom = { x: r.left, y: r.top, w: r.width, h: r.height, html: face.innerHTML, t: performance.now() };
  };
  if (link) link.addEventListener("click", onTap);
  redraw();
  const timer = setInterval(() => { redraw(); soon(); }, 30000);
  window.addEventListener("bl:clock", redraw);
  document.addEventListener("visibilitychange", vis);
  // 不在視野裡就停晃（只是動畫暫停，不改大小）
  if (typeof IntersectionObserver === "function") {
    io = new IntersectionObserver((es) => { for (const e of es) face.classList.toggle("bl-lens-run", e.isIntersecting); });
    io.observe(face);
  } else face.classList.add("bl-lens-run");
  // 看一眼：只有一眼紀錄沒有／不是今天／過了 until 才做；首頁畫好、閒下來再做（不擋第一格）；拆掉了、這一列不在了就不做也不畫
  const keyNow = () => { const now = nowOf(), g = rawGlance(); return `${now.date}|${clockSlot(now, g)}|${due(g, now) ? g.next : ""}`; };
  const lookOnce = async () => {
    idle = 0;
    const slotKey = keyNow();
    if (live !== off || !face.isConnected || lookedFor === slotKey) return;
    lookedFor = slotKey; // 真的叫了才記（還沒叫就被拆掉的，下一次首頁再叫）
    try {
      const G = await import("./game.js");
      await G.ready();
      await G.look();
    } catch {
      if (row) row.dataset.look = "fail";
      return;
    }
    if (row) row.dataset.look = "ok";
    if (poke) poke();
  };
  const later = () => {
    if (typeof requestIdleCallback === "function") { ric = true; idle = requestIdleCallback(() => { lookOnce(); }, { timeout: 3000 }); }
    else { ric = false; idle = setTimeout(() => { lookOnce(); }, 1500); }
  };
  // 首頁開著時：這個時辰下一處可能來的時刻到了就再看一眼（換時辰不在這裡看，照舊等下一次首頁畫好）
  function soon() {
    if (idle || live !== off || !face.isConnected) return;
    const now = nowOf(), g = rawGlance();
    if (due(g, now) && lookedFor !== keyNow()) later();
  }
  const now = nowOf(), g = rawGlance();
  if ((fresh(g, now) && !due(g, now)) || lookedFor === keyNow()) { if (row) row.dataset.look = "skip"; }
  else later();
  function off() {
    if (idle) { if (ric) cancelIdleCallback(idle); else clearTimeout(idle); idle = 0; }
    clearInterval(timer);
    if (link) link.removeEventListener("click", onTap);
    window.removeEventListener("bl:clock", redraw);
    document.removeEventListener("visibilitychange", vis);
    if (io) io.disconnect();
    if (live === off) { live = null; poke = null; }
  }
  live = off;
  poke = redraw;
  return off;
}
