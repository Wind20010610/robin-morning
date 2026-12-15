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
import { miniature, lensVersion } from "./lens-art.js";
const VER = "oil-" + lensVersion; // 鏡子的畫法改了就加一：存下來的舊鏡子 data-k 對不上，接線時換新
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

// 68×48 原鏡位，PNG 原稿的縮圖打包在同一個小檔案。
function faceSvg(s) {
  const k = keyOf(s);
  const img = (name,x,y,w,h) => `<image x="${x}" y="${y}" width="${w}" height="${h}" href="${miniature[name]}" preserveAspectRatio="xMidYMid meet"/>`;
  const shade={ dawn:["#e2a6a0",.29],day:["#ffeaaa",.07],dusk:["#ac3b10",.45],night:["#121b44",.78] };
  const [color,alpha]=shade[s.slot] || shade.day;
  const light=({dawn:[23,21],day:[34,13],dusk:[43,22],night:[29,15]})[s.slot] || [34,13];
  const peek=s.stir ? `<g class="bl-lens-bird" transform="translate(33 35)"><g class="bl-lens-peek">
    ${img("bird",-11,-15,22,16.5)}
    <circle class="bl-lens-glint" cx="-1.5" cy="-10.4" r=".6" fill="#fff1b8"/></g></g>` : "";
  return `<svg viewBox="0 0 68 48" width="68" height="48" data-k="${k}" aria-hidden="true" focusable="false">
<defs><clipPath id="bl-lens-clip"><circle cx="34" cy="24" r="14.95"/></clipPath></defs>
${img("glass",0,0,68,48)}
<g clip-path="url(#bl-lens-clip)">
${img("view",18,8,32,32)}
<circle cx="34" cy="24" r="16" fill="${color}" opacity="${alpha}"/>
${img(s.slot==="night"?"moon":"sun",light[0]-3,light[1]-3,6,6)}
${peek}<g transform="translate(36 40)"><g class="${s.stir?"bl-lens-sway":""}">${img("moss",-9,-10,19,15)}</g></g>
<path d="M20 23Q23 10 36 10Q24 13 21 26Z" fill="#fff7d5" opacity=".40"/></g>
</svg>`;
}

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
