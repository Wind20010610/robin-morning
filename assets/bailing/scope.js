import { objectURL, paintedImage, painted, hasObject, fieldArt } from "./objects.js";
// 百靈誌「完整觀測鏡」（#/bailing；首頁小黃銅觀測鏡點進來；三、10 第二波，2026-12-08，編輯部自訂；v0 第 2、3 節）。
// 從黃銅鏡筒看出去，是此刻台中的窗外：三處棲地（窗簷 eaves／溫室林緣 edge／露台 terrace）排成一條，左右滑（或點鏡子下面
// 方位盤上的三枚銅章）轉過去，指針跟著手轉；時辰與晴雨畫在畫面裡（場景色調、夜空、月相、雨、霧、書桌的暗），不寫字。
// 這個時辰還沒處理的動靜（game.js look() 的 stirs 裡 status==="wait"）先只見蹤跡：牠那處棲地上一個記號；點一下，鏡子下面
// 掛出一張紙條寫那句蹤跡（trace.text；trace.known 時連名字一起寫）；再點記號或紙條，牠現身 → 遭遇（meet.js 的 openMeet）。
// 收到或逃走的那處就空了；這個時辰什麼都沒有，就是一扇靜止的窗。不放提示小字、計數、百分比、倒數（v0 第 12 節）。
// 例外：傳說便條（2026-12-11，社長 12-11 勾選「觀測鏡便條」）：今天起七天裡傳說還有機會出沒的時候（G.legendWeek），
//   寫日期、時辰與短稱，不寫名字；七天裡沒有就不出現。不能點（pointer-events: none），蹤跡紙條掛出來時讓開。見 drawNote()。
// 例外：道具托盤（2026-12-15，社長 12-15 點樣張「甲一」）：方位盤底下一個托盤放四樣道具，底下寫名字與數量（G.items()），
//   字直接寫在木頭上、不墊底。不能點；播放列開著（html.dock-on）時淡出。見 TRAY、trayHtml()、drawTray()。
// 左上角線刻書本到圖鑑（#/bailing/book），右上角關閉回首頁（跟試玩頁、圖鑑頁同一個位置）。右下角是問號，到說明頁（#/bailing/guide，三、15）。
//
// 只有這個檔與 scope.css 屬於這頁；路由在 app.js（#/bailing → mountScope()，回收拾函式）。全螢幕掛在 body 上
// （#main 有 translate，fixed 會跟著走；照 try.js／book.js）。class 前綴 bl-sc-，SVG id 前綴 bl-sc-；不寫 localStorage。
// 資料只走 game.js：await G.ready()、await G.look()；bl:clock（驗收台換時刻）、回到畫面（visibilitychange）、時辰到了、下一處可能來的時刻到了（look() 的 next）、
// 遭遇結束時重新 look 再重畫。場景讀 art/kupfer/scene/manifest.json：habitats[棲地].bg／stage／moss／drip、tints[時辰]、fog、
// skyNight（含 moon 位置；月相照 look() 的 wx.moonAge 畫）；沒有這些鍵就三處都用 bg.svg、不套色調。蹤跡圖讀
// art/kupfer/trace/manifest.json 的 kinds[蹤跡 kind] → classes[類]；沒有就畫一個線刻圈記。
// 動畫只動 transform 與 opacity；prefers-reduced-motion 時直接切換。離開時拆掉所有監聽、計時器、動畫；遭遇開著就一起收掉。
//
// 遭遇的介面（遭遇員）：import("./meet.js") 的 openMeet(uid, { onClose })；結束時 onClose({ uid, result, fx })。
// 回傳值若是函式（或有 close()），這頁拆掉時會呼叫它收掉遭遇畫面。
//
// 從首頁小鏡放大（三、10 放大員，社長 12-08「首頁觀測鏡點進去 我要絲滑放大到畫面」）：mountScope(zoom)，zoom＝lens.js 點下去時記的
// { x, y, w, h（.bl-lens-face 在畫面上的方框）, html（那時鏡面裡畫著的 SVG）, behind() }，app.js 交進來（不走網址）。
// 整只目鏡（.bl-sc-scope）從小鏡的位置用 transform（translate＋scale，鏡片中心對中心）長到原位，桌面（.bl-sc-back，一層）、
// 方位盤、鏡柱、頁頂兩顆鈕用 opacity 跟上；首頁留在底下。鏡片裡先放小鏡那張鏡面（向量，放大不糊）撐著，
// 長完先呼叫 behind() 清掉底下的首頁、換上 bl-sc-on（藏底列），這一處的景解碼好畫上去，才把它淡掉。沒有 zoom（直接開 #/bailing、減少動態）照原本分格畫＋淡入。只放大進來，關閉不縮回。
//
// 三、11（天象員，2026-12-08，編輯部自訂）：世界連動畫在窗外，不寫字、不放計數。
//   夜空：G.sky() 的月齡畫月（盈虧照真的）、此刻台中頭頂（up）的星座畫成銅版星圖（描金細線連星；位置照真的方位與高度投影到露台那片天，
//     形狀與轉向照真的星；天際線照 sky-night.svg 的 clipPath 剪掉，星不畫在房子上）。只有夜裡、只有露台（skyNight 列到的棲地）有。
//     新月：整片窗景再暗一層、星圖最亮；滿月：一層月光（偏銀的淡亮）、星圖淡一點、月旁一圈描金暈。白天不畫星。
//     星夜獸（帶 star 的種）在等、而且牠的星座在頭頂：那座星的金線亮起來、慢慢呼吸；牠那一處棲地多幾顆金星在閃；
//     牠在露台的話，從那座星最亮的一顆垂一縷金色星光到牠的蹤跡記號。
//   遷徙日（G.migration().today）：三處窗景的天邊都有一列列遠遠飛過的鳥影，偶爾一根羽毛飄過鏡前。
//   學會委託信（society.js，學會員寫；這裡只呼叫）：開頁淡入完才動態載入（載不到就沒有這封信、不壞）；書桌左下（方位盤左邊）放 letterSeal()，
//     點它 openLetter()。右下角是三、15 的問號。每天第一次打開、有今天復原的琥珀 → playAmberRevived(今天復原的個體)，
//     演過的記在 localStorage rm.bailing.so.seen 的 amber 欄 { date: 遊戲日期, uids: [...] }（game 存檔外；同一隻同一天只演一次，別的欄不動）。
//     傳說寶箱（2026-12-15）：學會載到、要演的時候才叫 G.gift()（首頁小鏡不叫，所以那天要進觀測鏡才拿得到）；這一下送到了就 playGift(那一隻)，
//     排在琥珀、蛋前面。送過的記在存檔 state.gifts，同一天再開不再送、不再演。
//   進遭遇：點記號／紙條那一下（使用者手勢裡）先叫 meet.js 的 prime()，讓遭遇的聲音在 iPhone 上一現身就響得出來。
import * as G from "./game.js";
import { defsSvg, closeSvg, WOOD, SCOPE as TRY_SCOPE, traySvg, vialSvg, bellSvg, silverSvg } from "./try.js";
import { decodeUrls, decodeEl } from "./art.js";
import { jdLocalMidnight } from "./astro.js";

const HABS = ["eaves", "edge", "terrace"];
const HAB_ZH = { eaves: "窗簷", edge: "溫室林緣", terrace: "露台" }; // 只給讀屏（aria-label），畫面上不寫
const SLOTS = ["dawn", "day", "dusk", "night"];
const RAINY = new Set(["rain", "storm"]);

// 版面（舞台座標：寬 402、從頁頂安全區往下算；社長的 iPhone 是 402×874、上 62／下 34）。
// 可點的東西都在舞台 y 640 以上（＝畫面 CSS y 702，下面留給播放列與 home 條）；右下角 x ≥ 330、y ≥ 556 只放三、15 的問號。
const W0 = 402, NEED_H = 748; // 窄一點、矮一點的手機整塊等比縮（同 try.js）
const SCOPE = { x: TRY_SCOPE.x, y: TRY_SCOPE.y, d: TRY_SCOPE.d }, LENS = TRY_SCOPE.lens, RING = (SCOPE.d - LENS) / 2; // 銅框 380、鏡片 340；位置跟遭遇（try.js 的 SCOPE）同一處，進遭遇時鏡子不跳
const GAP = 56, STEP = LENS + GAP; // 兩處棲地之間的窗間柱
const SLIP = { x: 36, y: 436, w: 330, h: 84 }; // 蹤跡紙條（掛在目鏡與方位盤之間，蓋在鏡柱前面）
const DIAL = { x: 81, y: 522, w: 240, h: 118, cx: 120, cy: 108, R: 104, r: 70, a: 38 }; // 方位盤：扇形半徑 104，三枚銅章在半徑 70、-38°／0°／38°
const POST = { x: 190, y: SCOPE.y + SCOPE.d - 12, w: 22, h: 560 - (SCOPE.y + SCOPE.d - 12) }; // 目鏡底下的鏡柱（接到方位盤）
// 沒有 habitats[棲地].stage 的蹤跡位置：舊 stage 方框（放生靈 1200×900 那張圖）裡的幾個點（比例），先到先選、之後不動
const SPOTS = [[0.5, 0.7], [0.24, 0.8], [0.76, 0.78], [0.38, 0.9], [0.62, 0.88]];
const MARK = 48; // 蹤跡記號的熱區（CSS px）
// 遷徙日的鳥影：每一處兩列 [高度（場景 y）, 幾隻, 大小, 飛過一趟幾秒, 起跑（負的＝已經飛到半路）, 反方向]
const MIG_AT = { eaves: [[250, 9, 0.95, 23, -6, false], [360, 7, 0.62, 33, -21, true], [170, 5, 1.35, 15, -11, false]],
  edge: [[150, 7, 0.8, 27, -4, true], [250, 9, 0.6, 35, -19, false], [95, 5, 1.3, 16, -9, true]],
  terrace: [[300, 11, 1, 24, -9, false], [175, 7, 0.66, 34, -2, true], [120, 5, 1.35, 15, -13, false]] };
const HELP = { x: 340, y: 582, w: 50, h: 50 }; // 三、15 問號：右下角（x ≥ 330、y 556～640；熱區 50，避開底下播放列與 home 條）
const NOTE = { x: 56, y: 438, w: 290 }; // 傳說便條：鏡下（蹤跡紙條那一處，紙條掛出來時讓開；社長 12-11 挑「鏡下便條」）
const LETTER = { x: 10, y: 560, w: 66, h: 60 }; // 學會的信：書桌左下、方位盤左邊（右下角 x ≥ 330、y ≥ 556 是三、15 的問號）
// 道具托盤（社長 12-15 點的樣張「甲一」，402×874 的手機框減上安全區 62）：方位盤下緣 y 640 底下一整組高 135，不能點。
// 托盤 51,643 300×100；字的頂在 743。方位盤下到底（扣 home 條）不夠 135：字照比例放大到實際不小於 TRAY.px（舞台整個縮了 k），
// 剩下的高給托盤與四樣，各自以自己的中心等比縮（字的中心 x 跟著對齊）（fit()；NEED_H 不動。方位盤下最少還有 748−640＝108，一定畫得下）。
const TRAY = { y: DIAL.y + DIAL.h, h: 135, px: 10, small: 10.5, bed: { x: 51, y: 3, w: 300, h: 100 }, ly: 103 };
// 四樣照遭遇托盤的順序：[道具, 名字, 圖框 x, y（從整組頂算）, 寬, 高, 字的中心 x]；寬高照油畫原比例，沒有油畫用遭遇同一套 SVG
const TRAY_IT = [["nectar", "雨露花蜜", 86, 8, 41, 76, 106], ["gold", "金笛秘印", 134, 25, 56, 56, 162], ["bronze", "黃銅鈴", 192, 4, 60, 80, 222], ["silver", "銀響環", 262, 24, 58, 58, 291]];
const TRAY_SRCS = ["tray", ...TRAY_IT.map((t) => t[0])].filter(hasObject).map(objectURL);
function trayHtml() {
  const oil = (k) => `<img alt="" data-tsrc="${esc(objectURL(k))}">`; // data-tsrc：不跟景一起給圖（showImgs），解碼好才給（showTray）
  const art = (k) => (hasObject(k) ? oil(k) : k === "nectar" ? vialSvg() : k === "bronze" ? bellSvg() : k === "silver" ? silverSvg() : ""); // 金笛的 SVG 在 meet.js，載到才補（mountScope 的 meetP）
  const b = TRAY.bed;
  return `<div class="bl-sc-tray" style="left:0;top:${TRAY.y}px;width:${W0}px;height:${TRAY.h}px">`
    + `<div class="bl-sc-tray-bed" style="left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px">${hasObject("tray") ? oil("tray") : traySvg()}</div>`
    + TRAY_IT.map(([k, , x, y, w, h]) => `<i class="bl-sc-tray-it" data-it="${k}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px">${art(k)}</i>`).join("")
    + TRAY_IT.map(([k, zh, , , , , lx]) => `<span class="bl-sc-tray-lb" style="left:${lx}px;top:${TRAY.ly}px"><span class="bl-sc-tray-nm">${zh}</span><b class="bl-sc-tray-n" data-it="${k}"></b></span>`).join("")
    + `</div>`;
}

const RM = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const TAU = Math.PI * 2;
const f1 = (v) => Math.round(v * 10) / 10;
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const P = (cx, cy, r, a) => [f1(cx + r * Math.cos(a)), f1(cy + r * Math.sin(a))];
const num = (v, d) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const ART = (p) => fieldArt(p) || new URL(`./art/kupfer/${p}`, import.meta.url).href;
const fileOf = (v) => (typeof v === "string" ? v : v && typeof v === "object" ? v.file || v.src || v.svg || v.url || null : null);
const urlIn = (dir) => (v) => { const f = fileOf(v); if (!f) return null; return /^(https?:|data:|blob:|\/)/.test(f) ? f : ART(f.startsWith(`${dir}/`) ? f : `${dir}/${f}`); };
const sceneUrl = urlIn("scene"), traceUrl = urlIn("trace");
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rect = (r) => (r && [r.x, r.y, r.w, r.h].every(Number.isFinite) ? r : null);

let lastHab = null; // 這次開 app 裡最後看的那一處（只在記憶體裡）

// 從首頁小鏡放大時，鏡片裡先撐著的：小鏡那張鏡面（lens.js 的 68×48 SVG，鏡片圓心 34,24、半徑 17.05）放大到鏡片 LENS 剛好對齊。
// 向量，放大不糊；id 換前綴（首頁那一張還在底下）、會晃的 class 跟著換掉（靜止）。只收 <svg 開頭的字串。
const PH = { cx: 34, cy: 24, r: 17.05, w: 68, h: 48 };
function phSvg(html) {
  const h = String(html || "").trim();
  if (!/^<svg[\s>]/i.test(h)) return "";
  const m = LENS / 2 / PH.r;
  const st = `position:absolute;left:${f1(LENS / 2 - PH.cx * m)}px;top:${f1(LENS / 2 - PH.cy * m)}px;width:${f1(PH.w * m)}px;height:${f1(PH.h * m)}px`;
  return h.replace(/bl-lens-/g, "bl-sc-z-").replace(/^<svg/i, `<svg style="${st}"`);
}
const ZOOM_MS = 560, ZOOM_EASE = "cubic-bezier(.2,.7,.2,1)"; // 0.56 秒、先快後慢：像鏡子往前推近、停穩

// ——— 器物（行內 SVG；漸層借 try.js defsSvg 的 bl-*，自己的加 bl-sc- 前綴）———
// 目鏡的銅框（380×380，鏡片半徑 170）：外緣滾花、刻度環、珠飾；上下兩顆藍寶、左右兩顆石榴石、四顆螺絲
function bezelSvg() {
  if (hasObject("bezel")) return painted("bezel","bl-sc-bezel",380,380);
  const C = 190;
  let kn = "", knHi = "", tk = "", tkL = "", beads = "";
  for (let i = 0; i < 220; i++) {
    const a = (i / 220) * TAU, b = a + Math.PI / 220;
    const [x0, y0] = P(C, C, 185.8, a), [x1, y1] = P(C, C, 189.6, a), [u0, v0] = P(C, C, 185.8, b), [u1, v1] = P(C, C, 189.6, b);
    kn += `M${x0} ${y0}L${x1} ${y1}`; knHi += `M${u0} ${v0}L${u1} ${v1}`;
  }
  for (let i = 0; i < 180; i++) {
    const deg = i * 2, off = deg % 45;
    if (off < 5 || off > 40) continue; // 寶石與螺絲的位置留空
    const long = deg % 10 === 0, a = (deg * Math.PI) / 180 - Math.PI / 2;
    const [x0, y0] = P(C, C, long ? 173.8 : 176.4, a), [x1, y1] = P(C, C, long ? 182.6 : 180.2, a);
    if (long) tkL += `M${x0} ${y0}L${x1} ${y1}`; else tk += `M${x0} ${y0}L${x1} ${y1}`;
  }
  for (let i = 0; i < 132; i++) { const [x, y] = P(C, C, 172.2, (i / 132) * TAU); beads += `<circle cx="${x}" cy="${y}" r=".72"/>`; }
  let gems = "", screws = "";
  [0, 90, 180, 270].forEach((deg) => {
    const [x, y] = P(C, C, 178.4, (deg * Math.PI) / 180 - Math.PI / 2), blue = deg === 0 || deg === 180;
    gems += `<g transform="translate(${x} ${y}) rotate(${deg})"><path d="M0 -8C3.2 -4.8 4.9 -2.3 4.9 0C4.9 2.3 3.2 4.8 0 8C-3.2 4.8 -4.9 2.3 -4.9 0C-4.9 -2.3 -3.2 -4.8 0 -8Z" fill="url(#bl-brassD)" stroke="#f3d690" stroke-opacity=".55" stroke-width=".55"/>`
      + `<ellipse rx="2.9" ry="4.4" fill="url(#bl-${blue ? "sapphire" : "garnet"})"/><ellipse cx="-.9" cy="-1.5" rx=".85" ry="1.2" fill="#fff" opacity=".72"/></g>`;
  });
  [45, 135, 225, 315].forEach((deg, i) => {
    const [x, y] = P(C, C, 178.4, (deg * Math.PI) / 180 - Math.PI / 2), r = (20 + i * 51) * (Math.PI / 180);
    const dx = f1(Math.cos(r) * 3.1), dy = f1(Math.sin(r) * 3.1);
    screws += `<circle cx="${x}" cy="${y}" r="5.6" fill="url(#bl-brassD)"/><circle cx="${x}" cy="${y}" r="4" fill="url(#bl-screw)"/><circle cx="${x}" cy="${y}" r="3.6" fill="none" stroke="#fff0c0" stroke-opacity=".35" stroke-width=".45"/>`
      + `<path d="M${f1(x - dx)} ${f1(y - dy)}L${f1(x + dx)} ${f1(y + dy)}" stroke="#2a1704" stroke-width="1.3" stroke-linecap="round"/><path d="M${f1(x - dx + 0.4)} ${f1(y - dy + 0.5)}L${f1(x + dx + 0.4)} ${f1(y + dy + 0.5)}" stroke="#ffe9b0" stroke-opacity=".45" stroke-width=".4"/>`;
  });
  const ring = "M190 0A190 190 0 1 1 189.99 0ZM190 20A170 170 0 1 0 190.01 20Z";
  return `<svg class="bl-sc-bezel" viewBox="0 0 380 380" aria-hidden="true" focusable="false">
<path d="${ring}" fill="url(#bl-giltA)" fill-rule="evenodd" filter="url(#bl-hammer)"/>
<path d="${ring}" fill="url(#bl-brassB)" fill-rule="evenodd" opacity=".5"/>
<path d="${kn}" stroke="#2a1704" stroke-opacity=".7" stroke-width=".9"/><path d="${knHi}" stroke="#fff0c0" stroke-opacity=".36" stroke-width=".6"/>
<circle cx="190" cy="190" r="189.3" fill="none" stroke="#1c1003" stroke-width="1.2"/>
<circle cx="190" cy="190" r="185.2" fill="none" stroke="#2a1704" stroke-opacity=".6" stroke-width=".7"/><circle cx="190" cy="190" r="184.6" fill="none" stroke="#fff0c0" stroke-opacity=".45" stroke-width=".5"/>
<circle cx="190" cy="190" r="183.4" fill="none" stroke="#3b2306" stroke-opacity=".45" stroke-width=".5"/>
<path d="${tk}" stroke="#2a1704" stroke-opacity=".62" stroke-width=".6"/><path d="${tk}" stroke="#fff3c8" stroke-opacity=".28" stroke-width=".4" transform="translate(.45 .5)"/>
<path d="${tkL}" stroke="#2a1704" stroke-opacity=".75" stroke-width=".95"/><path d="${tkL}" stroke="#fff3c8" stroke-opacity=".32" stroke-width=".5" transform="translate(.5 .55)"/>
<g fill="#f6dc98" opacity=".75">${beads}</g>
<circle cx="190" cy="190" r="170.7" fill="none" stroke="#2a1704" stroke-opacity=".7" stroke-width=".9"/><circle cx="190" cy="190" r="171.3" fill="none" stroke="#fff0c0" stroke-opacity=".38" stroke-width=".5"/>
<path d="M58 112A150 150 0 0 1 112 58" fill="none" stroke="#fffbe8" stroke-opacity=".72" stroke-width="2.2" stroke-linecap="round" transform="translate(-14 -14) scale(1.07)"/>
${screws}${gems}
</svg>`;
}
// 鏡片上的玻璃：鏡筒的深（邊緣暗角、內壁一圈影）、銅框落在玻璃上的影子、左上的反光
const glassSvg = `<svg class="bl-sc-glass" viewBox="0 0 340 340" aria-hidden="true" focusable="false">
<circle cx="170" cy="170" r="170" fill="url(#bl-lensVig)"/>
<g opacity=".4">${paintedImage("glint",30,10,118,82)}</g>
<circle cx="170" cy="170" r="165.5" fill="none" stroke="#0a0602" stroke-opacity=".32" stroke-width="9"/>
<path d="M170 0A170 170 0 0 0 0 170A170 170 0 0 1 170 9A170 170 0 0 1 340 170A170 170 0 0 0 170 0Z" fill="#0a0602" opacity=".5"/>
<path d="M38 124C56 64 112 26 174 22C120 40 72 84 54 140C48 136 42 130 38 124Z" fill="url(#bl-lensHi)"/>
<path d="M250 44C264 50 278 60 287 71C285 75 281 76 277 74C268 63 257 54 245 48C245 45 247 43 250 44Z" fill="#fff" opacity=".14"/>
<circle cx="170" cy="170" r="169.2" fill="none" stroke="#fff3d6" stroke-opacity=".26" stroke-width="1"/>
</svg>`;
// 框上流過的一段金光（380×380，整片繞圓心轉；只動 transform／opacity）
const flowSvg = (() => {
  const a0 = (-128 * Math.PI) / 180, a1 = (-52 * Math.PI) / 180;
  const [ox0, oy0] = P(190, 190, 189, a0), [ox1, oy1] = P(190, 190, 189, a1), [ix1, iy1] = P(190, 190, 171, a1), [ix0, iy0] = P(190, 190, 171, a0);
  const [hx0, hy0] = P(190, 190, 184.6, a0 + 0.18), [hx1, hy1] = P(190, 190, 184.6, a1 - 0.18);
  return `<svg viewBox="0 0 380 380" aria-hidden="true" focusable="false"><path d="M${ox0} ${oy0}A189 189 0 0 1 ${ox1} ${oy1}L${ix1} ${iy1}A171 171 0 0 0 ${ix0} ${iy0}Z" fill="url(#bl-flow)"/><path d="M${hx0} ${hy0}A184.6 184.6 0 0 1 ${hx1} ${hy1}" fill="none" stroke="url(#bl-flow)" stroke-width="1.6"/></svg>`;
})();

// 三、15：右下角的問號（說明頁 #/bailing/guide）。黃銅圓鈕，跟右上關閉同一套（try.js closeSvg 的銅與斜面），中間刻一個問號
const noteStar = painted("star","bl-sc-note-star",20,20) || `<svg class="bl-sc-note-star" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M10 1.6L12.1 7.6L18.4 7.9L13.4 11.8L15.2 17.9L10 14.3L4.8 17.9L6.6 11.8L1.6 7.9L7.9 7.6Z" fill="#c9952f" stroke="#6f420c" stroke-width=".7" stroke-linejoin="round"/><path d="M10 4.4L11.3 8.5L7.8 9.2Z" fill="#fff3cf" opacity=".7"/></svg>`;
const helpSvg = painted("question","bl-sc-help-svg",34,34) || `<svg class="bl-sc-help-svg" viewBox="0 0 34 34" aria-hidden="true" focusable="false"><circle cx="17.6" cy="18.6" r="15" fill="#120804" opacity=".5"/><circle cx="17" cy="17" r="15" fill="url(#bl-brassA)"/><circle cx="17" cy="17" r="15" fill="none" stroke="url(#bl-bevel)" stroke-width="1.1"/><circle cx="17" cy="17" r="11.2" fill="url(#bl-brassD)" opacity=".55"/><circle cx="17" cy="17" r="11.2" fill="none" stroke="#fff3c8" stroke-opacity=".4" stroke-width=".5"/>
<g transform="translate(.4 .6)" stroke="#fff3c8" stroke-opacity=".55"><path d="M13.3 13.6C13.3 11.3 15 9.9 17.1 9.9C19.3 9.9 20.9 11.3 20.9 13.3C20.9 15.9 17.4 16.4 17.4 19.3V20.1" fill="none" stroke-width="1.9" stroke-linecap="round"/></g><circle cx="17.8" cy="24.6" r="1.35" fill="#fff3c8" opacity=".55"/>
<path d="M13.3 13.6C13.3 11.3 15 9.9 17.1 9.9C19.3 9.9 20.9 11.3 20.9 13.3C20.9 15.9 17.4 16.4 17.4 19.3V20.1" fill="none" stroke="#2a1704" stroke-width="1.9" stroke-linecap="round"/><circle cx="17.4" cy="24" r="1.35" fill="#2a1704"/></svg>`;

// 圖鑑的入口：一本線刻小書（深酒紅皮面、描金框、中間一隻小鳥的徽記、書口一疊紙）
const bookSvg = (() => {
  if (hasObject("book")) return painted("book","bl-sc-book-svg",44,40);
  let hatch = "";
  for (let x = -20; x < 40; x += 1.6) hatch += `M${f1(x)} 36L${f1(x + 26)} 2`;
  return `<svg class="bl-sc-book-svg" viewBox="0 0 44 40" aria-hidden="true" focusable="false"><defs>
<linearGradient id="bl-sc-leather" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7a2632"/><stop offset=".45" stop-color="#561622"/><stop offset="1" stop-color="#2e0910"/></linearGradient>
<clipPath id="bl-sc-cover"><rect x="13.4" y="4.6" width="19.4" height="29.6"/></clipPath></defs>
<ellipse cx="23" cy="36.7" rx="15.6" ry="2.3" fill="#0a0502" opacity=".5"/>
<path d="M12 6.2H32.8L34.8 8V33.7L33 35.3H12Z" fill="#eadbb4" stroke="#4a2f0e" stroke-width=".5"/>
<path d="M33.3 9.2V33.2M34.1 9.8V32.6" stroke="#8a6a3a" stroke-width=".35"/><path d="M13 34.5H32.6" stroke="#8a6a3a" stroke-width=".35"/>
<rect x="9.2" y="4.6" width="23.6" height="29.6" rx="1.3" fill="url(#bl-sc-leather)"/>
<path d="${hatch}" stroke="#1e0408" stroke-opacity=".34" stroke-width=".34" clip-path="url(#bl-sc-cover)"/>
<path d="M9.2 4.6H13.4V34.2H9.2A1.3 1.3 0 0 1 7.9 32.9V5.9A1.3 1.3 0 0 1 9.2 4.6Z" fill="#3a0d15"/>
<path d="M8.3 9.3H13.1M8.3 12.9H13.1M8.3 25.9H13.1M8.3 29.5H13.1" stroke="url(#bl-giltLine)" stroke-width=".9"/>
<path d="M13.4 4.8V34" stroke="#12030a" stroke-opacity=".7" stroke-width=".6"/>
<rect x="15.5" y="7.4" width="14.9" height="24" fill="none" stroke="url(#bl-giltLine)" stroke-width=".8"/>
<rect x="16.9" y="8.8" width="12.1" height="21.2" fill="none" stroke="#e9c77a" stroke-opacity=".55" stroke-width=".4"/>
<g fill="#e9c77a"><path d="M16.9 8.8l1.4.6-.8.8ZM29 8.8l-1.4.6.8.8ZM16.9 30l1.4-.6-.8-.8ZM29 30l-1.4-.6.8-.8Z"/></g>
<ellipse cx="22.95" cy="19.4" rx="4.1" ry="5.2" fill="#3a0d15" stroke="url(#bl-giltLine)" stroke-width=".7"/>
<path d="M20.5 20.9C21 19.3 22.4 18.3 24 18.5L24.9 17.5L25.1 18.9C25.7 19.4 25.8 20.2 25.3 20.8C24.4 21.8 22.6 22 21.4 21.4L20.1 22.4Z" fill="#f0d08a"/><circle cx="24.3" cy="19.2" r=".28" fill="#3a0d15"/>
<path d="M9.6 5.2H32.4" stroke="#fff3d6" stroke-opacity=".3" stroke-width=".5"/>
</svg>`;
})();

// 方位盤（192×106，圓心 96,94）：扇形銅板、刻度、描金的邊；指針與中心的石榴石另外疊
function dialSvg() {
  const cx = DIAL.cx, cy = DIAL.cy, R = DIAL.R, r0 = 16;
  const pt = (r, deg) => { const a = (deg * Math.PI) / 180; return [f1(cx + r * Math.sin(a)), f1(cy - r * Math.cos(a))]; };
  const [ox0, oy0] = pt(R, -60), [ox1, oy1] = pt(R, 60), [ix1, iy1] = pt(r0, 60), [ix0, iy0] = pt(r0, -60);
  const fan = `M${ix0} ${iy0}L${ox0} ${oy0}A${R} ${R} 0 0 1 ${ox1} ${oy1}L${ix1} ${iy1}A${r0} ${r0} 0 0 0 ${ix0} ${iy0}Z`;
  let tk = "", tkL = "";
  for (let d = -57; d <= 57; d += 3) {
    const long = d === -38 || d === 0 || d === 38, mid = !long && d % 15 === 0;
    const [x0, y0] = pt(long ? R - 20 : mid ? R - 15.5 : R - 12.5, d), [x1, y1] = pt(R - 5, d);
    if (long) tkL += `M${x0} ${y0}L${x1} ${y1}`; else tk += `M${x0} ${y0}L${x1} ${y1}`;
  }
  const arc = (r) => { const [a0, b0] = pt(r, -58), [a1, b1] = pt(r, 58); return `M${a0} ${b0}A${r} ${r} 0 0 1 ${a1} ${b1}`; };
  // 底部兩道捲草
  const scroll = (s) => `<g transform="translate(${cx} ${cy}) scale(${s * 1.15} 1.15)"><path d="M-17 -5C-27 -6 -36 -11 -40 -19C-41 -23 -37 -26 -34 -23C-32 -21 -34 -18 -36 -19" fill="none" stroke="#3b2306" stroke-opacity=".6" stroke-width=".8" stroke-linecap="round"/><path d="M-17 -5C-27 -6 -36 -11 -40 -19C-41 -23 -37 -26 -34 -23C-32 -21 -34 -18 -36 -19" fill="none" stroke="#fff3c8" stroke-opacity=".3" stroke-width=".45" stroke-linecap="round" transform="translate(.45 .5)"/></g>`;
  return `<svg class="bl-sc-dial-plate" viewBox="0 0 ${DIAL.w} ${DIAL.h}" aria-hidden="true" focusable="false"><defs>
<radialGradient id="bl-sc-dialG" cx=".5" cy=".95" r=".95"><stop offset="0" stop-color="#8a6324"/><stop offset=".55" stop-color="#5e4012"/><stop offset="1" stop-color="#2e1d06"/></radialGradient></defs>
<path d="${fan}" fill="#120804" opacity=".5" transform="translate(1 2.4)"/>
<path d="${fan}" fill="url(#bl-sc-dialG)"/>
<path d="${fan}" fill="url(#bl-brassB)" opacity=".35"/>
<defs><clipPath id="bl-sc-astrolabe"><path d="${fan}"/></clipPath></defs>
<g clip-path="url(#bl-sc-astrolabe)">${paintedImage("gauge", cx-R*.92, cy-R-1, R*1.84, R+2, "stretch")}</g>
<path d="${arc(R - 21.5)}" fill="none" stroke="#2a1704" stroke-opacity=".6" stroke-width=".6"/><path d="${arc(R - 20.9)}" fill="none" stroke="#fff0c0" stroke-opacity=".3" stroke-width=".45"/>
<path d="${arc(R - 4)}" fill="none" stroke="#2a1704" stroke-opacity=".5" stroke-width=".5"/>
<path d="${tk}" stroke="#f3d690" stroke-opacity=".62" stroke-width=".55"/><path d="${tkL}" stroke="#fbe7b0" stroke-opacity=".85" stroke-width=".95"/>
${scroll(1)}${scroll(-1)}
<path d="${fan}" fill="none" stroke="url(#bl-giltA)" stroke-width="2.6" stroke-linejoin="round"/>
<path d="${fan}" fill="none" stroke="#1c1003" stroke-opacity=".75" stroke-width=".7" stroke-linejoin="round"/>
<path d="${arc(R - 1.6)}" fill="none" stroke="#fff3d0" stroke-opacity=".55" stroke-width=".5"/>
</svg>`;
}
const needleSvg = painted("pointer","bl-oil-pointer",14,50) || `<svg viewBox="0 0 14 50" aria-hidden="true" focusable="false"><path d="M7 .6L10.4 32L7 50L3.6 32Z" fill="#160b02" opacity=".45" transform="translate(.6 1)"/><path d="M7 .6L10.4 32L7 50L3.6 32Z" fill="url(#bl-giltA)" stroke="#2a1704" stroke-opacity=".7" stroke-width=".45" stroke-linejoin="round"/><path d="M7 2.4V48" stroke="#fff6dc" stroke-opacity=".55" stroke-width=".45"/><circle cx="7" cy="31" r="1.6" fill="none" stroke="#2a1704" stroke-opacity=".6" stroke-width=".5"/></svg>`;
const capSvg = `<svg class="bl-sc-dial-cap" viewBox="0 0 ${DIAL.w} ${DIAL.h}" aria-hidden="true" focusable="false"><circle cx="${DIAL.cx + 0.5}" cy="${DIAL.cy + 0.9}" r="8.4" fill="#120804" opacity=".5"/><circle cx="${DIAL.cx}" cy="${DIAL.cy}" r="8.2" fill="url(#bl-giltA)" stroke="#2a1704" stroke-opacity=".7" stroke-width=".5"/><circle cx="${DIAL.cx}" cy="${DIAL.cy}" r="4.1" fill="url(#bl-garnet)"/><ellipse cx="${DIAL.cx - 1}" cy="${DIAL.cy - 1.2}" rx="1" ry=".7" fill="#fff" opacity=".7"/></svg>`;

// 鏡柱：目鏡底下一根描金銅柱，接到方位盤（22×150；中段兩道環、一顆石榴石）
const postSvg = `<svg class="bl-sc-post" viewBox="0 0 ${POST.w} ${POST.h}" aria-hidden="true" focusable="false">
<rect x="2.6" y="0" width="16.8" height="${POST.h}" fill="#120804" opacity=".45" transform="translate(1.4 0)"/>
<rect x="3.4" y="0" width="15.2" height="${POST.h}" fill="url(#bl-brassH)"/>
<path d="M6.2 0V${POST.h}M15.6 0V${POST.h}" stroke="#2a1704" stroke-opacity=".28" stroke-width=".5"/><path d="M8.4 0V${POST.h}" stroke="#fff6dc" stroke-opacity=".5" stroke-width=".7"/>
<g transform="translate(0 22)"><rect x=".8" y="0" width="20.4" height="7" rx="1.6" fill="url(#bl-brassH)" stroke="#2a1704" stroke-opacity=".7" stroke-width=".5"/><path d="M1.6 1.4H20.4" stroke="#fff3c8" stroke-opacity=".5" stroke-width=".5"/></g>
<g transform="translate(0 60)"><rect x="0" y="0" width="22" height="13" rx="2.2" fill="url(#bl-brassH)" stroke="#2a1704" stroke-opacity=".7" stroke-width=".5"/><path d="M1 1.6H21M1 11.4H21" stroke="#2a1704" stroke-opacity=".35" stroke-width=".5"/><ellipse cx="11" cy="6.5" rx="2.4" ry="3.2" fill="url(#bl-garnet)"/><ellipse cx="10.3" cy="5.4" rx=".7" ry=".9" fill="#fff" opacity=".7"/></g>
<g transform="translate(0 104)"><rect x=".8" y="0" width="20.4" height="7" rx="1.6" fill="url(#bl-brassH)" stroke="#2a1704" stroke-opacity=".7" stroke-width=".5"/><path d="M1.6 1.4H20.4" stroke="#fff3c8" stroke-opacity=".5" stroke-width=".5"/></g>
</svg>`;
// 三處棲地的銅章圖（34×34 裡的線刻）：窗簷＝屋簷下一扇拱窗與一滴水；溫室林緣＝一枝蕨；露台＝欄杆與彎月
function fern() {
  let d = "M11.2 27.2C13.4 21.6 17.4 14.8 24.6 8.6";
  const pts = [[12.4, 24], [13.9, 20.8], [15.7, 17.9], [17.8, 15.2], [20.1, 12.8], [22.4, 10.7]];
  pts.forEach(([x, y], i) => {
    const L = 4.6 - i * 0.5;
    d += `M${x} ${y}C${f1(x - L * 0.6)} ${f1(y - L * 0.1)} ${f1(x - L)} ${f1(y - L * 0.5)} ${f1(x - L * 1.05)} ${f1(y - L * 0.95)}`;
    d += `M${x} ${y}C${f1(x + L * 0.25)} ${f1(y - L * 0.55)} ${f1(x + L * 0.7)} ${f1(y - L * 0.85)} ${f1(x + L * 1.15)} ${f1(y - L * 0.9)}`;
  });
  return `<path d="${d}"/>`;
}
const ICON = {
  eaves: `<path d="M7.6 13.6L17 7.4L26.4 13.6"/><path d="M12.2 26.2V18.6a4.8 4.8 0 0 1 9.6 0V26.2Z"/><path d="M17 13.8V26.2M12.2 21.2H21.8"/><path d="M10.6 26.8H23.4"/><path class="bl-sc-ink-fill" d="M25.2 16.4c.8 1.1 1.2 1.8 1.2 2.4a1.2 1.2 0 0 1-2.4 0c0-.6.4-1.3 1.2-2.4Z"/>`,
  edge: fern(),
  terrace: `<path class="bl-sc-ink-fill" d="M23.2 6.4a4.5 4.5 0 1 0 3.3 7.7 3.7 3.7 0 0 1-3.3-7.7Z"/><path class="bl-sc-ink-fill" d="M12 8.2l.5 1.5 1.5.5-1.5.5-.5 1.5-.5-1.5-1.5-.5 1.5-.5Z"/><path d="M7.4 17.4H26.6M7.8 18.9H26.2M7.4 27H26.6"/>`
    + [11, 15, 19, 23].map((x) => `<path class="bl-sc-ink-fill" d="M${x - 1.25} 19.3H${x + 1.25}V20C${x + 0.55} 20.5 ${x + 0.5} 21.2 ${x + 0.55} 21.8C${x + 1.55} 22.8 ${x + 1.6} 24.5 ${x + 1.05} 25.6L${x + 1.3} 26.6H${x - 1.3}L${x - 1.05} 25.6C${x - 1.6} 24.5 ${x - 1.55} 22.8 ${x - 0.55} 21.8C${x - 0.5} 21.2 ${x - 0.55} 20.5 ${x - 1.25} 20Z"/>`).join(""),
};
function habSvg(h, lit) {
  if (hasObject("hab-" + h)) return painted("hab-" + h, "bl-sc-hab-" + (lit ? "lit" : "base"), 34,34,"",lit ? "" : 'style="filter:grayscale(.5) brightness(.72)"');
  const ink = lit ? "#3a2408" : "#efcf86";
  return `<svg class="bl-sc-hab-${lit ? "lit" : "base"}" viewBox="0 0 34 34" aria-hidden="true" focusable="false">
<circle cx="17.5" cy="17.9" r="16" fill="#120804" opacity=".5"/>
<circle cx="17" cy="17" r="16" fill="url(#bl-giltA)"/><circle cx="17" cy="17" r="16" fill="none" stroke="url(#bl-bevel)" stroke-width="1"/>
<circle cx="17" cy="17" r="12.7" fill="${lit ? "url(#bl-sc-ivory)" : "url(#bl-sc-well)"}"/>
<circle cx="17" cy="17" r="12.7" fill="none" stroke="#1c1003" stroke-opacity=".75" stroke-width=".7"/><circle cx="17" cy="17" r="13.3" fill="none" stroke="#fff3c8" stroke-opacity=".4" stroke-width=".45"/>
<g fill="none" stroke="${ink}" stroke-width="${lit ? 1 : 0.95}" stroke-linecap="round" stroke-linejoin="round" style="--bl-sc-ink:${ink}">${ICON[h]}</g>
</svg>`;
}
const habDefs = `<svg class="bl-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>
<radialGradient id="bl-sc-well" cx=".42" cy=".36" r=".7"><stop offset="0" stop-color="#4a3210"/><stop offset=".7" stop-color="#24160a"/><stop offset="1" stop-color="#140b04"/></radialGradient>
<radialGradient id="bl-sc-ivory" cx=".42" cy=".36" r=".72"><stop offset="0" stop-color="#fffaf0"/><stop offset=".6" stop-color="#f3e3b8"/><stop offset="1" stop-color="#d9bf86"/></radialGradient>
<radialGradient id="bl-sc-moonGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6dc" stop-opacity=".55"/><stop offset=".5" stop-color="#f3e2b0" stop-opacity=".18"/><stop offset="1" stop-color="#f3e2b0" stop-opacity="0"/></radialGradient>
<radialGradient id="bl-sc-starGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff3cf" stop-opacity=".7"/><stop offset=".4" stop-color="#f0cd78" stop-opacity=".22"/><stop offset="1" stop-color="#f0cd78" stop-opacity="0"/></radialGradient>
<linearGradient id="bl-sc-starGilt" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6dc"/><stop offset=".45" stop-color="#f3d690"/><stop offset="1" stop-color="#c48f32"/></linearGradient>
<linearGradient id="bl-sc-lineGilt" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e9c46e"/><stop offset=".5" stop-color="#fbe7b0"/><stop offset="1" stop-color="#d2a24a"/></linearGradient>
<linearGradient id="bl-sc-threadG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3cf" stop-opacity=".9"/><stop offset=".7" stop-color="#f0cd78" stop-opacity=".45"/><stop offset="1" stop-color="#f0cd78" stop-opacity="0"/></linearGradient>
</defs></svg>`;
const sparkSvg = painted("star","bl-oil-star",16,16) || `<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="7" fill="url(#bl-star)" opacity=".7"/><path d="M8 .8L9.1 6.9L15.2 8L9.1 9.1L8 15.2L6.9 9.1L.8 8L6.9 6.9Z" fill="#fff4d0"/></svg>`;
// 還沒有蹤跡圖時的記號：一圈線刻（描金雙圈、八道刻、中間一顆小菱）
const ringSvg = (() => {
  if (hasObject("ring")) return painted("ring","bl-sc-ring",40,40);
  let tk = "";
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU - Math.PI / 2, [x0, y0] = P(20, 20, 15.6, a), [x1, y1] = P(20, 20, i % 2 ? 17.6 : 18.8, a); tk += `M${x0} ${y0}L${x1} ${y1}`; }
  return `<svg class="bl-sc-ring" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
<circle cx="20" cy="20" r="13.6" fill="none" stroke="#1a0f05" stroke-opacity=".5" stroke-width="2.8"/>
<path d="${tk}" stroke="#1a0f05" stroke-opacity=".45" stroke-width="2"/>
<circle cx="20" cy="20" r="13.6" fill="none" stroke="url(#bl-giltLine)" stroke-width="1.4"/>
<circle cx="20" cy="20" r="10.2" fill="none" stroke="#f6dc98" stroke-opacity=".85" stroke-width=".7" stroke-dasharray="1.1 1.5"/>
<path d="${tk}" stroke="#f6dc98" stroke-width=".9" stroke-linecap="round"/>
<path d="M20 16.4L22.3 20L20 23.6L17.7 20Z" fill="#f8e3a0" stroke="#2a1704" stroke-opacity=".7" stroke-width=".45"/>
</svg>`;
})();

// 月（夜空 manifest 給位置；月相照 look() 的 wx.moonAge，北半球：上弦亮右邊）
function moonSvg(age, idn) {
  const A = num(age, 14.8), ph = ((A % 29.53) + 29.53) % 29.53 / 29.53; // 0 新月、0.5 滿月
  const k = Math.cos(ph * TAU), waxing = ph < 0.5, rx = f1(Math.abs(k) * 50), ill = (1 - k) / 2; // ill＝亮的比例
  const lit = waxing
    ? `M50 0A50 50 0 0 1 50 100A${rx} 50 0 0 ${k > 0 ? 0 : 1} 50 0Z`
    : `M50 0A50 50 0 0 0 50 100A${rx} 50 0 0 ${k > 0 ? 1 : 0} 50 0Z`;
  let hatch = "";
  for (let y = 6; y < 96; y += 4.2) hatch += `M0 ${f1(y)}H100`;
  // 滿月前後（亮九成以上）：月旁一圈描金暈（兩道細圈＋一圈短刻，像銅版畫裡的月華）
  let halo = "";
  if (ill > 0.9) {
    let tk = "";
    for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU, [x0, y0] = P(50, 50, 66, a), [x1, y1] = P(50, 50, i % 2 ? 69 : 71.5, a); tk += `M${x0} ${y0}L${x1} ${y1}`; }
    halo = `<g opacity="${f1((ill - 0.9) * 10 * 0.8)}"><circle cx="50" cy="50" r="63" fill="none" stroke="#f1d58c" stroke-opacity=".55" stroke-width="1"/><path d="${tk}" stroke="#f1d58c" stroke-opacity=".5" stroke-width=".9"/><circle cx="50" cy="50" r="75" fill="none" stroke="#f1d58c" stroke-opacity=".3" stroke-width=".7" stroke-dasharray="1.4 3.2"/></g>`;
  }
  return `<svg viewBox="-60 -60 220 220" aria-hidden="true" focusable="false"><defs><clipPath id="bl-sc-moonC-${idn}"><circle cx="50" cy="50" r="50"/></clipPath></defs>
<circle cx="50" cy="50" r="110" fill="url(#bl-sc-moonGlow)" opacity="${f1(0.15 + 0.85 * ill)}"/>${halo}
<circle cx="50" cy="50" r="50" fill="#141a2c" opacity=".55"/>
<path d="${hatch}" stroke="#8d99c0" stroke-opacity=".25" stroke-width="1.1" clip-path="url(#bl-sc-moonC-${idn})"/>
${ph > 0.015 && ph < 0.985 ? `<defs><clipPath id="bl-sc-illum-${idn}"><path d="${lit}"/></clipPath></defs><path d="${lit}" fill="#f4ead0"/><g clip-path="url(#bl-sc-illum-${idn})">${paintedImage("moon",0,0,100,100)}</g><path d="${lit}" fill="none" stroke="#c9ad6c" stroke-width="1.4"/>` : ""}
<g clip-path="url(#bl-sc-moonC-${idn})" fill="#d8c79a" opacity=".55"><circle cx="38" cy="36" r="7"/><circle cx="62" cy="58" r="9"/><circle cx="44" cy="70" r="5"/></g>
<circle cx="50" cy="50" r="50" fill="none" stroke="#c9ad6c" stroke-opacity=".6" stroke-width="1.2"/>
</svg>`;
}

// ——— 三、11 星圖：星座的主要星（J2000 赤經〔時〕、赤緯〔度〕、星等）與連線；p＝只畫點不連線（昴宿）。前七個三、11 起；
//     Lyn 以下八個 2026-12-15（500 種）補：星的位置與星等抄自英文維基各星座的「List of stars in …」（數值源自 Hipparcos／Yale Bright Star Catalogue），
//     連線照 IAU／Sky & Telescope 常見畫法，只連亮的那幾顆 ———
const CAT = {
  Lyr: { s: [[18.615, 38.78, 0], [18.739, 39.67, 4.7], [18.746, 37.61, 4.3], [18.908, 36.9, 4.3], [18.982, 32.69, 3.2], [18.835, 33.36, 3.5]], l: [[0, 1], [0, 2], [2, 3], [3, 4], [4, 5], [5, 2]] },
  Ori: { s: [[5.919, 7.41, 0.5], [5.419, 6.35, 1.6], [5.679, -1.94, 1.8], [5.604, -1.2, 1.7], [5.533, -0.3, 2.2], [5.796, -9.67, 2.1], [5.242, -8.2, 0.1], [5.585, 9.93, 3.4]], l: [[0, 1], [0, 2], [1, 4], [4, 3], [3, 2], [2, 5], [4, 6], [7, 0], [7, 1]] },
  Per: { s: [[3.405, 49.86, 1.8], [3.136, 40.96, 2.1], [3.715, 47.79, 3], [3.964, 40.01, 2.9], [3.08, 53.51, 2.9], [2.845, 55.9, 3.8], [3.902, 31.88, 2.9], [3.086, 38.84, 3.4]], l: [[5, 4], [4, 0], [0, 2], [2, 3], [3, 6], [0, 1], [1, 7]] },
  Leo: { s: [[10.14, 11.97, 1.4], [10.122, 16.76, 3.5], [10.333, 19.84, 2], [10.278, 23.42, 3.4], [9.879, 26.01, 3.9], [9.764, 23.77, 3], [11.235, 20.52, 2.6], [11.237, 15.43, 3.3], [11.818, 14.57, 2.1]], l: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [2, 6], [6, 8], [8, 7], [7, 0], [6, 7]] },
  UMa: { s: [[11.062, 61.75, 1.8], [11.031, 56.38, 2.4], [11.897, 53.69, 2.4], [12.257, 57.03, 3.3], [12.9, 55.96, 1.8], [13.399, 54.93, 2.2], [13.792, 49.31, 1.9]], l: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]] },
  Peg: { s: [[23.079, 15.21, 2.5], [23.063, 28.08, 2.4], [0.14, 29.09, 2.1], [0.221, 15.18, 2.8], [22.691, 10.83, 3.4], [22.17, 6.2, 3.5], [21.736, 9.88, 2.4]], l: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [4, 5], [5, 6]] },
  Tau: { s: [[4.599, 16.51, 0.9], [5.438, 28.61, 1.7], [5.627, 21.14, 3], [4.478, 15.87, 3.4], [4.33, 15.63, 3.7], [4.382, 17.54, 3.8], [4.477, 19.18, 3.5], [4.011, 12.49, 3.4],
    [3.791, 24.11, 4.4, 1], [3.819, 24.05, 4.8, 1], [3.747, 24.11, 4.8, 1], [3.763, 24.37, 4.8, 1], [3.772, 23.95, 4.9, 1], [3.754, 24.47, 4.9, 1]], l: [[7, 4], [4, 5], [5, 6], [6, 1], [4, 3], [3, 0], [0, 2]] },
  // 天貓：α、31、21、15、2 Lyn
  Lyn: { s: [[9.351, 34.39, 3.1], [8.381, 43.19, 4.3], [7.445, 49.21, 4.6], [6.955, 58.42, 4.4], [6.327, 59.01, 4.4]], l: [[0, 1], [1, 2], [2, 3], [3, 4]] },
  // 小馬：α（Kitalpha）、β、γ、δ、ε Equ
  Equ: { s: [[21.264, 5.25, 3.9], [21.381, 6.81, 5.2], [21.172, 10.13, 4.7], [21.241, 10.01, 4.5], [20.985, 4.29, 5.3]], l: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4]] },
  // 白羊：α（Hamal）、β（Sheratan）、γ2（Mesarthim）、41 Ari
  Ari: { s: [[2.12, 23.46, 2], [1.911, 20.81, 2.6], [1.892, 19.3, 4.6], [2.833, 27.26, 3.6]], l: [[0, 1], [1, 2], [0, 3]] },
  // 鹿豹：CS Cam、β、α、HD 42818、43、γ Cam
  Cam: { s: [[3.484, 59.94, 4.2], [5.057, 60.44, 4], [4.901, 66.34, 4.3], [6.314, 69.32, 4.8], [6.895, 68.89, 5.1], [3.839, 71.33, 4.6]], l: [[0, 1], [1, 2], [2, 3], [3, 4], [2, 5]] },
  // 仙后：α（Schedar）、β（Caph）、γ、δ（Ruchbah）、ε（Segin）——W 字（β–α–γ–δ–ε 連線）
  Cas: { s: [[0.675, 56.54, 2.2], [0.153, 59.15, 2.3], [0.945, 60.72, 2.5], [1.43, 60.24, 2.7], [1.907, 63.67, 3.4]], l: [[1, 0], [0, 2], [2, 3], [3, 4]] },
  // 天兔：α（Arneb）、β（Nihal）、γ、δ、ε、μ Lep
  Lep: { s: [[5.546, -17.82, 2.6], [5.471, -20.76, 2.8], [5.741, -22.45, 3.6], [5.855, -20.88, 3.8], [5.091, -22.37, 3.2], [5.216, -16.21, 3.3]], l: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 5], [3, 4]] },
  // 摩羯：α2、β1、ψ、ω、δ（Deneb Algedi）、γ、θ Cap
  Cap: { s: [[20.301, -12.54, 3.6], [20.35, -14.78, 3.1], [20.768, -25.27, 4.1], [20.864, -26.92, 4.1], [21.784, -16.13, 2.9], [21.668, -16.66, 3.7], [21.099, -17.23, 4.1]], l: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 0]] },
  // 小犬：α（Procyon）、β（Gomeisa）、γ、η、δ2 CMi
  CMi: { s: [[7.655, 5.23, 0.3], [7.453, 8.29, 2.9], [7.469, 8.93, 4.3], [7.467, 6.94, 5.2], [7.553, 3.29, 5.6]], l: [[0, 1], [1, 2], [1, 3], [0, 4]] },
};
const RAD = Math.PI / 180;
const mod = (a, b) => ((a % b) + b) % b;
// 地平座標：高度（度）、方位角（弧度，北 0、東 π/2）；GMST 跟 astro.js starAltitude 同一條式子
function altAz(raH, dec, jd, lat, lon) {
  const gmst = mod(18.697374558 + 24.06570982441908 * (jd - 2451545.0), 24);
  const H = RAD * mod(gmst + lon / 15 - raH, 24) * 15, d = RAD * dec, p = RAD * lat;
  const alt = Math.asin(Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.cos(H));
  const az = Math.atan2(-Math.cos(d) * Math.sin(H), Math.sin(d) * Math.cos(p) - Math.cos(d) * Math.sin(p) * Math.cos(H));
  return [alt / RAD, az];
}
// 投影到露台那片天（場景座標 1200×1200）：以天頂為心、北在上、東在左（面向南看出去）。星座的「位置」照高度與方位壓進天際線以上那一條
// （RX×RY 的橢圓，最低 35° 在最外圈），星座的「形狀」不壓扁（每度 K/ZMAX 個單位），轉向照真的。
const SKY = { cx: 600, yz: 252, rx: 390, ry: 150, k: 470, zmax: 55, lensR: 430, yMax: 372 };
// 星座的中心壓進鏡片裡、天際線以上（太靠上會被鏡框切掉）
function skyCenter(cu, cv) {
  let X = SKY.cx + SKY.rx * cu, Y = Math.min(SKY.yMax, SKY.yz + SKY.ry * cv);
  const dx = X - 600, dy = Y - 600, d = Math.hypot(dx, dy);
  if (d > SKY.lensR) { X = 600 + (dx / d) * SKY.lensR; Y = 600 + (dy / d) * SKY.lensR; }
  return [X, Y];
}
const plane = (alt, az) => { const r = (90 - alt) / SKY.zmax; return [-r * Math.sin(az), -r * Math.cos(az)]; };
// 一顆星：銅版畫的四芒星（長芒、短芒）＋中心一點；亮的加一團柔光（漸層，不用濾鏡）
function starMark(x, y, mag, kin) {
  const r = Math.max(2.6, 11.5 - 2.1 * mag) * (kin ? 1.18 : 1), s = f1(r * 0.28);
  const d = `M${f1(x)} ${f1(y - r)}L${f1(x + s)} ${f1(y - s)}L${f1(x + r * 0.62)} ${f1(y)}L${f1(x + s)} ${f1(y + s)}L${f1(x)} ${f1(y + r)}L${f1(x - s)} ${f1(y + s)}L${f1(x - r * 0.62)} ${f1(y)}L${f1(x - s)} ${f1(y - s)}Z`;
  return (mag < 2.2 ? `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r * 2.3)}" fill="url(#bl-sc-starGlow)" opacity="${kin ? 0.95 : 0.6}"/>` : "")
    + `<path d="${d}" fill="url(#bl-sc-starGilt)" stroke="#5a3a0c" stroke-opacity=".55" stroke-width=".6"/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(Math.max(1.2, r * 0.2))}" fill="#fffaf0"/>`;
}
// 遷徙日的鳥影：一列 V 字（遠處的鳥只是一撇一捺的線刻，翅膀高低不一）
function flockSvg(n, seed) {
  let d = "", w = 0, birds = "";
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1, row = Math.ceil(i / 2), x = 30 + side * row * 13 + ((hash(seed + i) % 5) - 2), y = 6 + row * 7.5 + ((hash(seed + "y" + i) % 4) - 1.5);
    const up = (hash(seed + "w" + i) % 3) - 1, wy = f1(y - 3.6 - up * 1.6), s = 4.4 + (hash(seed + "s" + i) % 3) * 0.5;
    d += `M${f1(x - s)} ${f1(y + up * 0.8)}Q${f1(x - s * 0.45)} ${wy} ${f1(x)} ${f1(y)}Q${f1(x + s * 0.45)} ${wy} ${f1(x + s)} ${f1(y + up * 0.8)}`;
    w = Math.max(w, Math.abs(x - 30) + s);
    birds += paintedImage("fly",x-s*1.18,y-4+up*.9,s*2.36,6);
  }
  if (birds) return `<svg viewBox="0 0 60 ${f1(10 + Math.ceil(n / 2) * 7.5)}" aria-hidden="true">${birds}</svg>`;
  return `<svg viewBox="0 0 60 ${f1(10 + Math.ceil(n / 2) * 7.5)}" aria-hidden="true" focusable="false"><path d="${d}" fill="none" stroke="var(--bl-sc-bird)" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
// 飄過鏡前的一根羽毛（線刻，羽軸描金）
const plumeSvg = painted("plume","bl-oil-plume",24,40) || `<svg viewBox="0 0 24 40" aria-hidden="true" focusable="false"><path d="M12 2C17 8 18.4 18 14 30L12.4 37L11 30C6.4 19 7 8 12 2Z" fill="#efe4c8" fill-opacity=".85" stroke="#3b2a14" stroke-opacity=".6" stroke-width=".6"/><path d="M12 3C12.6 14 12.6 26 12 38" fill="none" stroke="#c89a3c" stroke-width=".9"/><path d="M12.2 9L15.6 6.8M12.3 13L16.6 10.6M12.4 17L17 14.8M12.4 21L16.8 19M12.3 25L15.6 23.6M12.1 9.6L8.8 7.6M12.1 13.6L7.8 11.6M12.1 17.6L7.6 16M12.1 21.6L8 20.4M12 25.6L8.8 24.8" stroke="#3b2a14" stroke-opacity=".38" stroke-width=".45"/></svg>`;
// 閃的小金星（星夜獸那一處、星座最亮的那顆）
const twkSvg = painted("star","bl-oil-twk",16,16) || `<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 0L9 7L16 8L9 9L8 16L7 9L0 8L7 7Z" fill="#f6d78e"/><path d="M8 3.2L8.5 7.5L12.8 8L8.5 8.5L8 12.8L7.5 8.5L3.2 8L7.5 7.5Z" fill="#fff8e4"/></svg>`;
const SEEN_KEY = "rm.bailing.so.seen";
const readSeen = () => { try { const v = JSON.parse(localStorage.getItem(SEEN_KEY) || "null"); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch { return {}; } };
function writeSeenEgg(rec) {
  try { const v = readSeen(); v.egg = rec; localStorage.setItem(SEEN_KEY, JSON.stringify(v)); } catch { /* 私密模式：照演、只是不記 */ }
}
function writeSeenAmber(rec) {
  try { const v = readSeen(); v.amber = rec; localStorage.setItem(SEEN_KEY, JSON.stringify(v)); } catch { /* 私密模式：照演、只是不記 */ }
}

// ——— 版面 ———
export function mountScope(zoom) {
  const Z = zoom && !RM && [zoom.x, zoom.y, zoom.w, zoom.h].every(Number.isFinite) && zoom.w > 8 && zoom.h > 8 ? zoom : null;
  if (zoom && !Z && typeof zoom.behind === "function") zoom.behind(); // 不放大就照原本：底下的首頁現在清掉
  const root = document.createElement("section");
  root.className = "bl-sc";
  root.setAttribute("aria-label", "百靈誌 觀測鏡");
  root.style.opacity = "0.001"; // 不是 0：開頁前幾格就先把桌面畫進這一層（看不出來），淡入那一格不用一次全畫
  root.classList.add(Z ? "is-zoom" : "is-boot");
  const sx = SCOPE.x, sy = SCOPE.y, cx = DIAL.cx, cy = DIAL.cy;
  const habPos = HABS.map((h, i) => { const a = ((i - 1) * DIAL.a * Math.PI) / 180; return [f1(cx + DIAL.r * Math.sin(a)), f1(cy - DIAL.r * Math.cos(a))]; });
  root.innerHTML = `${defsSvg()}${habDefs}
<div class="bl-sc-back"><div class="bl-sc-desk" style="background-image:url('${WOOD}')"></div><div class="bl-sc-lamp"></div><div class="bl-sc-shade"></div></div>
<div class="bl-sc-stage">
  <div class="bl-sc-scope" style="left:${sx}px;top:${sy}px;width:${SCOPE.d}px;height:${SCOPE.d}px">
    <div class="bl-sc-lens" style="left:${RING}px;top:${RING}px;width:${LENS}px;height:${LENS}px">
      <div class="bl-sc-strip">${HABS.map((h, i) => `<div class="bl-sc-pane" data-h="${h}" style="left:${i * STEP}px;width:${LENS}px;height:${LENS}px"><div class="bl-sc-scene"><img class="bl-sc-bg" alt=""></div><div class="bl-sc-marks"></div></div>`
        + (i < HABS.length - 1 ? `<i class="bl-sc-gap" style="left:${i * STEP + LENS}px;width:${GAP}px"></i>` : "")).join("")}</div>
      <div class="bl-sc-fogw" aria-hidden="true"></div>
      <div class="bl-sc-rainw" aria-hidden="true"><div class="bl-sc-rain-a"><div class="bl-sc-rain"><img alt="" data-src="rain"><img alt="" data-src="rain"></div></div><div class="bl-sc-rain-b"><div class="bl-sc-rain"><img alt="" data-src="rain"><img alt="" data-src="rain"></div></div></div>
      ${Z && Z.html ? `<div class="bl-sc-ph" aria-hidden="true">${phSvg(Z.html)}</div>` : ""}
      ${glassSvg}
    </div>
    ${bezelSvg()}
    <div class="bl-sc-flow" aria-hidden="true">${flowSvg}</div>
  </div>
  <div class="bl-sc-postw" style="left:${POST.x}px;top:${POST.y}px;width:${POST.w}px;height:${POST.h}px">${postSvg}</div>
  <button type="button" class="bl-sc-slip" style="left:${SLIP.x}px;top:${SLIP.y}px;width:${SLIP.w}px;height:${SLIP.h}px" tabindex="-1" aria-hidden="true"><span class="bl-sc-slip-in"></span></button>
  <div class="bl-sc-note" role="note" style="left:${NOTE.x}px;top:${NOTE.y}px;width:${NOTE.w}px" hidden></div>
  <div class="bl-sc-dial" style="left:${DIAL.x}px;top:${DIAL.y}px;width:${DIAL.w}px;height:${DIAL.h}px">
    ${dialSvg()}
    <div class="bl-sc-needle" style="left:${cx - 7}px;top:${cy - 50}px">${needleSvg}</div>
    ${capSvg}
    ${HABS.map((h, i) => `<button type="button" class="bl-sc-hab" data-h="${h}" aria-label="${HAB_ZH[h]}" style="left:${habPos[i][0]}px;top:${habPos[i][1]}px">${habSvg(h, false)}${habSvg(h, true)}<i class="bl-sc-spark">${sparkSvg}</i></button>`).join("")}
  </div>
  ${trayHtml()}
  <button type="button" class="bl-sc-letter" style="left:${LETTER.x}px;top:${LETTER.y}px;width:${LETTER.w}px;height:${LETTER.h}px" aria-label="學會的信" hidden></button>
  <button type="button" class="bl-sc-help" style="left:${HELP.x}px;top:${HELP.y}px;width:${HELP.w}px;height:${HELP.h}px" aria-label="怎麼玩">${helpSvg}</button>
</div>
<div class="bl-sc-top">
  <button type="button" class="bl-sc-book" aria-label="圖鑑">${bookSvg}</button>
  <button type="button" class="bl-sc-x" aria-label="關閉">${closeSvg}</button>
</div>
<i class="bl-sc-probe" aria-hidden="true"></i>`;

  const $ = (s) => root.querySelector(s), $$ = (s) => [...root.querySelectorAll(s)];
  const stage = $(".bl-sc-stage"), lens = $(".bl-sc-lens"), strip = $(".bl-sc-strip"), needle = $(".bl-sc-needle");
  const slip = $(".bl-sc-slip"), slipIn = $(".bl-sc-slip-in"), fogw = $(".bl-sc-fogw"), note = $(".bl-sc-note"), tray = $(".bl-sc-tray");
  const trayBed = tray.querySelector(".bl-sc-tray-bed"), trayIts = [...tray.querySelectorAll(".bl-sc-tray-it")], trayLbs = [...tray.querySelectorAll(".bl-sc-tray-lb")];
  const panes = Object.fromEntries($$(".bl-sc-pane").map((p) => [p.dataset.h, p]));
  const habBtns = Object.fromEntries($$(".bl-sc-hab").map((b) => [b.dataset.h, b]));

  // 計時器、畫格、動畫都登記起來，離開時一次拆光
  let dead = false;
  const timers = new Set(), frames = new Set(), anims = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); if (!dead) fn(); }, ms); timers.add(id); return id; };
  const wait = (ms) => new Promise((res) => later(res, ms));
  const raf = (fn) => { const id = requestAnimationFrame((t) => { frames.delete(id); if (!dead) fn(t); }); frames.add(id); return id; };
  // 動畫跑完自己把最後一格寫進 style 再拿掉（WebKit 的 commitStyles() 有時寫回開始前的值；試玩頁記過）
  function play(el, kf, opt) {
    if (!el || dead) return Promise.resolve();
    const o = typeof opt === "number" ? { duration: opt } : { ...opt };
    if (RM) { o.duration = 1; o.delay = 0; o.easing = "linear"; }
    o.fill = "forwards";
    let a;
    try { a = el.animate(kf, o); } catch { return Promise.resolve(); }
    anims.add(a);
    const end = kf[kf.length - 1];
    return a.finished.then(() => {
      anims.delete(a); if (dead) return;
      for (const p in end) if (p !== "offset" && p !== "easing") el.style[p] = String(end[p]);
      a.cancel();
    }, () => { anims.delete(a); });
  }

  // ——— 場景：manifest 的鍵（場景員 12-08）有就用，沒有就三處都用 bg.svg、不套色調 ———
  let SM = {}, TM = {}, vb = [1200, 1200], sc = LENS / 1200;
  const skyClip = { url: null, ready: false, d: null, vb: null }; // 三、11：露台夜空的天際線（sky-night.svg 的 clipPath）
  const habOf = (s) => (HABS.includes(s.habitat) ? s.habitat : slot === "night" ? "terrace" : "eaves"); // 傳說沒有棲地：夜在露台，其餘在窗簷
  const habM = (h) => (SM.habitats && typeof SM.habitats === "object" && SM.habitats[h]) || null;
  const inHab = (v, h) => !v || !Array.isArray(v.habitats) || v.habitats.includes(h);
  const box = (r) => `left:${f1(r.x * sc)}px;top:${f1(r.y * sc)}px;width:${f1(r.w * sc)}px;height:${f1(r.h * sc)}px`;
  const fullBox = () => box({ x: 0, y: 0, w: vb[0], h: vb[1] });
  function sceneSetup() {
    const v = Array.isArray(SM.viewBox) && SM.viewBox.length >= 2 && SM.viewBox.every(Number.isFinite) ? SM.viewBox : [1200, 1200];
    vb = v; sc = LENS / Math.max(v[0], v[1]);
    const ox = (LENS - v[0] * sc) / 2, oy = (LENS - v[1] * sc) / 2;
    const srcs = [];
    for (const h of HABS) {
      const pane = panes[h], scene = pane.querySelector(".bl-sc-scene"), hm = habM(h) || {};
      scene.style.cssText = `left:${f1(ox)}px;top:${f1(oy)}px;width:${f1(v[0] * sc)}px;height:${f1(v[1] * sc)}px`;
      pane.querySelector(".bl-sc-marks").style.cssText = scene.style.cssText;
      const bg = sceneUrl(hm.bg) || ART("scene/bg.svg");
      scene.querySelector(".bl-sc-bg").dataset.src = bg; srcs.push(bg);
      // 苔蘚（窗簷；跟試玩頁同一張，繞 manifest 的 pivot 慢慢晃）
      if ((hm.moss || (!SM.habitats && h === "eaves")) && SM.moss) {
        const u = sceneUrl(typeof hm.moss === "string" || hm.moss?.file ? hm.moss : "moss.svg"), pv = Array.isArray(SM.moss.pivot) ? SM.moss.pivot : [962, 932];
        scene.insertAdjacentHTML("beforeend", `<div class="bl-sc-moss" style="transform-origin:${f1(pv[0] * sc)}px ${f1(pv[1] * sc)}px"><img alt="" data-src="${esc(u)}"></div>`);
        srcs.push(u);
      }
      scene.insertAdjacentHTML("beforeend", `<div class="bl-sc-tint"></div>`);
      // 三、11 月色：新月再暗一層、滿月一層偏銀的月光（只在夜裡；月光的中心對著月亮，沒有月亮的那兩處從左上斜照進來）
      const sky = SM.skyNight, hasSky = !!(sky && fileOf(sky) && inHab(sky, h));
      const mm = hasSky && sky.moon && [sky.moon.cx, sky.moon.cy, sky.moon.r].every(Number.isFinite) ? sky.moon : null;
      scene.insertAdjacentHTML("beforeend", `<div class="bl-sc-lunar" style="--bl-sc-mx:${mm ? f1((mm.cx / v[0]) * 100) : 22}%;--bl-sc-my:${mm ? f1((mm.cy / v[1]) * 100) : 4}%"><i class="bl-sc-lunar-new"></i><i class="bl-sc-lunar-full"></i></div>`);
      // 夜空：疊在色調「上面」（manifest order：bg、stage、tint、skyNight、fog、rain、drip；星月不被乘暗）；只在它列的棲地，月亮位置留給這裡畫
      if (hasSky) {
        const u = sceneUrl(sky), r = rect(sky) || { x: 0, y: 0, w: v[0], h: v[1] };
        scene.insertAdjacentHTML("beforeend", `<div class="bl-sc-night"><img alt="" data-src="${esc(u)}" style="${box(r)}"><div class="bl-sc-stars"></div><i class="bl-sc-moon"></i></div>`);
        srcs.push(u);
        skyClip.url = skyClip.url || u;
        const mo = scene.querySelector(".bl-sc-moon");
        if (mm) mo.style.cssText = `left:${f1((mm.cx - mm.r * 2.2) * sc)}px;top:${f1((mm.cy - mm.r * 2.2) * sc)}px;width:${f1(mm.r * 4.4 * sc)}px;height:${f1(mm.r * 4.4 * sc)}px`;
        else mo.remove();
      }
      // 星夜獸那一處多的星光（夜裡、牠的星座在頭頂才有；apply 畫）
      scene.insertAdjacentHTML("beforeend", `<div class="bl-sc-astra"></div>`);
      // 遷徙日：天邊兩列遠遠飛過的鳥影、一根羽毛飄過（is-mig 才顯示；高度照這一處的天，露台的天最寬）
      const fl = MIG_AT[h] || MIG_AT.eaves;
      scene.insertAdjacentHTML("beforeend", `<div class="bl-sc-mig">`
        + fl.map(([y, n, s, dur, del, rev], j) => `<div class="bl-sc-flock${rev ? " is-rev" : ""}" style="top:${f1(y * sc)}px;width:${f1(60 * s)}px;animation-duration:${dur}s;animation-delay:${del}s"><div class="bl-sc-flock-in" style="animation-delay:${-j * 1.3}s">${flockSvg(n, h + j)}</div></div>`).join("")
        + `<i class="bl-sc-plume" style="left:${f1(v[0] * sc * 0.62)}px">${plumeSvg}</i></div>`);
      // 簷滴（窗簷；下雨才出來）
      if (hm.drip || (!SM.habitats && h === "eaves")) {
        const u = sceneUrl(typeof hm.drip === "string" || hm.drip?.file ? hm.drip : "drip.svg");
        scene.insertAdjacentHTML("beforeend", `<div class="bl-sc-dripw"><img class="bl-sc-drip-hang" alt="" data-src="${esc(u)}"><img class="bl-sc-drip-fall" alt="" data-src="${esc(u)}"></div>`);
        srcs.push(u);
      }
    }
    // 霧：一層蓋滿鏡片（manifest 給方框與透明度、混合法；沒有就用 CSS 畫兩團柔霧）
    const fog = SM.fog;
    if (fog && fileOf(fog)) {
      const u = sceneUrl(fog), r = rect(fog) || { x: 0, y: 0, w: v[0], h: v[1] };
      fogw.innerHTML = `<div class="bl-sc-fog-drift" style="left:${f1(ox)}px;top:${f1(oy)}px;width:${f1(v[0] * sc)}px;height:${f1(v[1] * sc)}px"><img alt="" data-src="${esc(u)}" style="${box(r)};opacity:${num(fog.opacity, 1)}${fog.blend ? `;mix-blend-mode:${esc(fog.blend)}` : ""}"></div>`;
      srcs.push(u);
    } else fogw.innerHTML = `<i class="bl-sc-fog-a"></i><i class="bl-sc-fog-b"></i>`;
    const rain = sceneUrl("rain.svg");
    $$(".bl-sc-rainw img").forEach((im) => { im.dataset.src = rain; });
    srcs.push(rain);
    return srcs;
  }
  const showImgs = (el) => [...(el || root).querySelectorAll("img[data-src]")].forEach((im) => { if (im.closest(".bl-sc-pane.is-later") || !im.dataset.src || im.getAttribute("src") === im.dataset.src) return; im.src = im.dataset.src; });
  // 開頁那一下只畫看得到的那一處：另兩處（is-later，visibility:hidden、圖還沒給 src）等淡入完再一處一處亮出來，
  // 第一次開 app 時三張大場景圖不擠在同一格畫（WebKit 量過：擠在一起那格 120 ms 以上）。一動（拖、點銅章、自己轉）就全部立刻亮。
  function revealPane(h) {
    const p = panes[h];
    if (!p || !p.classList.contains("is-later")) return;
    p.classList.toggle("is-later", false);
    showImgs(p);
  }
  const revealAll = () => HABS.forEach(revealPane);
  function revealLater() {
    const left = HABS.filter((h) => panes[h].classList.contains("is-later")).sort((a, b) => Math.abs(HABS.indexOf(a) - cur) - Math.abs(HABS.indexOf(b) - cur));
    if (!left.length) return;
    later(() => raf(() => { revealPane(left[0]); revealLater(); }), 260);
  }

  // 色調：tints[時辰] = { color, opacity, blend }（也收字串顏色、{ file } 圖）
  function tintCss(t) {
    if (t == null || t === false) return "";
    if (typeof t === "string") return /\.(svg|png|webp)(#.*)?$/i.test(t) ? `background:url('${esc(sceneUrl(t))}') 0 0/100% 100%` : `background:${esc(t)};opacity:.3;mix-blend-mode:multiply`;
    if (typeof t !== "object") return "";
    const f = fileOf(t), bgc = t.color || t.fill || null, grad = Array.isArray(t.colors) ? `linear-gradient(${t.colors.map(esc).join(",")})` : null;
    const bg = f ? `url('${esc(sceneUrl(f))}') 0 0/100% 100%` : grad || (bgc ? esc(bgc) : "");
    if (!bg) return "";
    return `background:${bg};opacity:${num(t.opacity ?? t.alpha, 0.3)}${t.blend ? `;mix-blend-mode:${esc(t.blend)}` : ""}`;
  }
  const tintOf = (h) => { const hm = habM(h); const t = (hm && hm.tints && hm.tints[slot]) ?? (SM.tints && SM.tints[slot]); return tintCss(t); };

  // ——— 狀態 ———
  let slot = null, cat = null, moonAge = null, cur = 0, pos = 0, k = 1;
  let stirs = new Map(); // uid → Stir（這個時辰還在等的）
  const marks = new Map(); // uid → { el, h, spot }
  const spotOf = new Map(); // uid → 第幾個位置（這次開著的時候不動）
  let open = null; // 紙條上是哪一處
  let meeting = null, meetOff = null, shown = false, touched = false;
  let meetMod = null;
  const meetP = import("./meet.js").then((m) => { meetMod = m; return m; }, () => null); // 先載好，點下去才快
  if (!hasObject("gold")) meetP.then((m) => { const el = tray.querySelector('.bl-sc-tray-it[data-it="gold"]'); if (!dead && el && m && typeof m.fluteSvg === "function") el.innerHTML = m.fluteSvg(); }); // 沒有金笛油畫：托盤用遭遇同一套 SVG

  function setSlot(s) {
    const was = slot;
    slot = SLOTS.includes(s) ? s : null;
    if (slot) root.dataset.slot = slot; else delete root.dataset.slot;
    for (const h of HABS) {
      const scene = panes[h].querySelector(".bl-sc-scene"), all = [...scene.querySelectorAll(".bl-sc-tint")], old = all.pop(), css = slot ? tintOf(h) : "";
      all.forEach((x) => x.remove()); // 上一次換時辰還沒淡完的
      if ((old.getAttribute("style") || "") === css) continue;
      if (!shown || !was || RM) { old.setAttribute("style", css); continue; }
      // 換時辰：新的一層淡入、舊的淡出後拿掉（只動 opacity）
      const nu = document.createElement("div"); nu.className = "bl-sc-tint"; nu.setAttribute("style", css);
      const to = nu.style.opacity || "1"; nu.style.opacity = "0"; old.after(nu);
      play(nu, [{ opacity: 0 }, { opacity: Number(to) }], { duration: 1400, easing: "ease-in-out" });
      play(old, [{ opacity: Number(old.style.opacity || 1) }, { opacity: 0 }], { duration: 1400, easing: "ease-in-out" }).then(() => old.remove());
    }
  }
  function setWx(c, age) {
    cat = c || null; moonAge = age;
    if (cat) root.dataset.wx = cat; else delete root.dataset.wx;
    root.classList.toggle("is-rain", RAINY.has(cat));
    root.classList.toggle("is-fog", cat === "fog");
    $$(".bl-sc-moon").forEach((mo) => { const k2 = Number.isFinite(age) ? f1(age) : ""; if (mo.dataset.age !== String(k2)) { mo.dataset.age = String(k2); mo.innerHTML = moonSvg(age, mo.closest(".bl-sc-pane").dataset.h); } });
  }

  // ——— 蹤跡記號 ———
  function traceArt(kind) {
    const cls = kind != null && TM.kinds && typeof TM.kinds === "object" ? TM.kinds[kind] : null;
    const c = cls != null && TM.classes && typeof TM.classes === "object" ? TM.classes[cls] : null;
    return c ? traceUrl(c) : null;
  }
  function spotsOf(h) {
    const hm = habM(h);
    if (hm && Array.isArray(hm.spots) && hm.spots.length) return hm.spots.filter((p) => Array.isArray(p) && p.length >= 2 && p.every(Number.isFinite));
    const st = rect(hm && hm.stage) || rect(SM.stage) || { x: 150, y: 513, w: 641, h: 481 };
    const L = SM.lens && [SM.lens.cx, SM.lens.cy, SM.lens.r].every(Number.isFinite) ? SM.lens : { cx: vb[0] / 2, cy: vb[1] / 2, r: Math.min(vb[0], vb[1]) / 2 };
    const rmax = L.r * 0.8; // 離鏡片邊緣留一點
    return SPOTS.map(([fx, fy]) => {
      let x = st.x + fx * st.w, y = st.y + fy * st.h;
      const dx = x - L.cx, dy = y - L.cy, d = Math.hypot(dx, dy);
      if (d > rmax) { x = L.cx + (dx / d) * rmax; y = L.cy + (dy / d) * rmax; }
      return [x, y];
    });
  }
  function addMark(s) {
    const h = habOf(s), cands = spotsOf(h);
    let i = spotOf.get(s.uid);
    if (i == null || i >= cands.length) {
      const used = new Set([...marks.values()].filter((m) => m.h === h).map((m) => m.spot));
      const start = hash(s.uid) % cands.length;
      i = start;
      for (let n = 0; n < cands.length; n++) { const j = (start + n) % cands.length; if (!used.has(j)) { i = j; break; } }
      spotOf.set(s.uid, i);
    }
    const [x, y] = cands[i];
    const art = s.trace ? traceArt(s.trace.kind) : null;
    const el = document.createElement("button");
    el.type = "button"; el.className = "bl-sc-mark"; el.dataset.uid = s.uid; el.tabIndex = -1;
    el.setAttribute("aria-label", "蹤跡");
    el.style.cssText = `left:${f1(x * sc)}px;top:${f1(y * sc)}px`;
    el.innerHTML = `<i class="bl-sc-mark-glow"></i><span class="bl-sc-mark-in">${ringSvg}${art ? `<img class="bl-sc-mark-art" alt="" src="${esc(art)}">` : ""}</span>`;
    panes[h].querySelector(".bl-sc-marks").append(el);
    marks.set(s.uid, { el, h, spot: i });
    if (shown) play(el, [{ opacity: 0, transform: "scale(.7)" }, { opacity: 1, transform: "scale(1)" }], { duration: 700, easing: "cubic-bezier(.2,.7,.3,1)" }); // 外層淡入；裡層留給 is-open 與現身
  }
  function dropMark(uid) {
    const m = marks.get(uid);
    if (!m) return;
    marks.delete(uid);
    m.el.style.pointerEvents = "none";
    if (!shown || RM) { m.el.remove(); return; }
    play(m.el, [{ opacity: 1 }, { opacity: 0 }], { duration: 600, easing: "ease-out" }).then(() => m.el.remove());
  }
  function sparks() {
    for (const h of HABS) habBtns[h].classList.toggle("has-stir", [...stirs.values()].some((s) => habOf(s) === h));
  }

  // ——— 三、11 天象：星圖、月色、星夜獸的星光、遷徙日（都畫在窗外，不寫字） ———
  // 露台那片天的天際線：sky-night.svg 自己的 clipPath（窗 2 改圖時跟著走）；抓不到就剪在 y 400 以上
  function loadClip() {
    if (!skyClip.url) { skyClip.ready = true; return Promise.resolve(); }
    return Promise.race([fetch(skyClip.url).then((r) => (r.ok ? r.text() : "")).catch(() => ""), wait(3000).then(() => "")]).then((t) => {
      const m = /<clipPath[^>]*>\s*<path[^>]*?\sd="([^"]+)"/.exec(t || ""), vbm = /viewBox="([-\d.\s]+)"/.exec(t || "");
      const vbv = vbm ? vbm[1].trim().split(/\s+/).map(Number) : null;
      skyClip.d = m ? m[1] : null; skyClip.vb = vbv && vbv.length === 4 && vbv.every(Number.isFinite) ? vbv : null; skyClip.ready = true;
    });
  }
  let skyKey = "", astraKey = "", lastSky = null;
  function kinOf(sk) {
    const out = { stars: new Set(), habs: new Set(), marks: [] };
    if (!sk || !sk.night) return out;
    const by = new Map((sk.astra || []).map((a) => [a.id, a]));
    for (const s of stirs.values()) {
      const a = by.get(s.id);
      if (!a || !a.up) continue;
      out.stars.add(a.star); out.habs.add(habOf(s)); out.marks.push({ uid: s.uid, star: a.star });
    }
    return out;
  }
  // 星圖畫在露台那一處的 .bl-sc-stars（夜空那一層裡、月亮底下）。位置與形狀照 jd（十分鐘換一次）
  function drawSky(sk) {
    lastSky = sk;
    const sh = HABS.find((h) => panes[h].querySelector(".bl-sc-stars")), host = sh ? panes[sh].querySelector(".bl-sc-stars") : null;
    if (sk && sk.moon) root.dataset.lunar = sk.moon.new ? "new" : sk.moon.full ? "full" : "mid";
    if (!host) return;
    if (!sk || !sk.night || !skyClip.ready) { if (host.childElementCount) host.textContent = ""; skyKey = ""; return; }
    let c = null; try { c = G.clock().cal; } catch { return; }
    const jd = jdLocalMidnight(c.date) + c.minutes / 1440, kin = kinOf(sk);
    const key = `${(sk.up || []).join()}|${Math.round(jd * 144)}|${[...kin.stars].join()}|${kin.marks.map((m) => m.uid).join()}`;
    if (key === skyKey) return;
    skyKey = key;
    const D = (() => { try { return G.speciesData(); } catch { return null; } })(), ST = (D && D.stars) || {}, RS = (D && D.rules && D.rules.star) || {};
    const lat = num(RS.lat, 24.1477), lon = num(RS.lon, 120.6736);
    const r = rect(SM.skyNight) || { x: 0, y: 0, w: vb[0], h: vb[1] };
    const cvb = skyClip.vb || [0, 0, r.w, r.h];
    const toSky = (x, y) => [f1(cvb[0] + ((x - r.x) * cvb[2]) / r.w), f1(cvb[1] + ((y - r.y) * cvb[3]) / r.h)]; // 場景座標 → 夜空那張圖的座標
    let under = "", body = "", html = "";
    const bright = [];
    for (const k0 of sk.up || []) {
      const cat = CAT[k0], ctr = ST[k0];
      if (!cat || !ctr) continue;
      const [ca, cz] = altAz(ctr.ra_h, ctr.dec, jd, lat, lon), [cu, cv] = plane(ca, cz);
      const [X, Y] = skyCenter(cu, cv);
      const pos = cat.s.map(([ra, de]) => { const [a, z] = altAz(ra, de, jd, lat, lon), [u, v] = plane(a, z); return toSky(X + SKY.k * (u - cu), Y + SKY.k * (v - cv)); });
      const isKin = kin.stars.has(k0);
      const d = cat.l.map(([i, j]) => `M${pos[i][0]} ${pos[i][1]}L${pos[j][0]} ${pos[j][1]}`).join("");
      if (isKin) under += `<path d="${d}" stroke="#f6dc98" stroke-opacity=".22" stroke-width="10" stroke-linecap="round"/>`;
      body += `<g class="bl-sc-cg${isKin ? " is-kin" : ""}" data-k="${k0}"><path d="${d}" fill="none" stroke="url(#bl-sc-lineGilt)" stroke-opacity="${isKin ? 0.95 : 0.5}" stroke-width="${isKin ? 3.2 : 2.1}" stroke-linecap="round"/>`
        + cat.s.map(([, , mag, p], i) => (p ? `<circle cx="${pos[i][0]}" cy="${pos[i][1]}" r="2.4" fill="#fff1c8" opacity=".85"/>` : starMark(pos[i][0], pos[i][1], mag, isKin))).join("") + "</g>";
      const order = cat.s.map((s0, i) => i).filter((i) => !cat.s[i][3]).sort((i, j) => cat.s[i][2] - cat.s[j][2]);
      bright.push({ k: k0, kin: isKin, cand: order.map((i) => pos[i]), at: null, cx: X, cy: Y });
    }
    const clip = skyClip.d ? `<clipPath id="bl-sc-skyclip"><path d="${esc(skyClip.d)}"/></clipPath>` : `<clipPath id="bl-sc-skyclip"><rect x="${cvb[0]}" y="${cvb[1]}" width="${cvb[2]}" height="${f1((400 - r.y) * cvb[3] / r.h)}"/></clipPath>`;
    host.style.cssText = box(r);
    host.innerHTML = `<svg class="bl-sc-starsvg" viewBox="${cvb.join(" ")}" preserveAspectRatio="none" aria-hidden="true" focusable="false"><defs>${clip}</defs><g clip-path="url(#bl-sc-skyclip)">${under}${body}</g></svg>`;
    // 在天上（天際線以上、鏡片裡）才放閃的金星與呼吸的光
    const cp = host.querySelector("#bl-sc-skyclip > *");
    const inSky = (p) => { const [x, y] = p; if (Math.hypot(x - cvb[2] / 2, y - cvb[3] / 2) > cvb[2] * 0.47) return false; try { if (cp && typeof cp.isPointInFill === "function") return cp.isPointInFill(new DOMPoint(x, y)); } catch { /* 舊瀏覽器 */ } return y < 400; };
    const px = (p) => [f1((p[0] - cvb[0]) * (r.w * sc) / cvb[2]), f1((p[1] - cvb[1]) * (r.h * sc) / cvb[3])];
    bright.forEach((b, i) => {
      if (b.kin) { const c2 = toSky(b.cx, b.cy), [gx, gy] = px(c2); html += `<i class="bl-sc-kin" style="left:${gx}px;top:${gy}px"></i>`; }
      b.at = b.cand.find((p) => inSky(p)) || null; // 最亮、而且在天上（沒被房子擋住）的那一顆
      if (!b.at) return;
      const [tx, ty] = px(b.at);
      html += `<i class="bl-sc-twk${b.kin ? " is-kin" : ""}" style="left:${tx}px;top:${ty}px;animation-delay:${f1(-i * 1.7)}s">${twkSvg}</i>`;
    });
    host.insertAdjacentHTML("beforeend", html);
    // 星夜獸在露台：從牠那座星最亮的一顆垂一縷星光到牠的記號
    const ast = panes[sh].querySelector(".bl-sc-astra");
    ast.querySelectorAll(".bl-sc-thread").forEach((e) => e.remove());
    for (const m of kin.marks) {
      const mk = marks.get(m.uid), b = bright.find((x) => x.k === m.star);
      if (!mk || mk.h !== sh || !b || !b.at) continue;
      const sx = r.x + ((b.at[0] - cvb[0]) * r.w) / cvb[2], sy = r.y + ((b.at[1] - cvb[1]) * r.h) / cvb[3];
      const mx = parseFloat(mk.el.style.left) / sc, my = parseFloat(mk.el.style.top) / sc - 70;
      if (!(my > sy + 40)) continue;
      const qx = (sx + mx) / 2 + (mx > sx ? -60 : 60), qy = (sy + my) / 2;
      ast.insertAdjacentHTML("afterbegin", `<svg class="bl-sc-thread" viewBox="0 0 ${vb[0]} ${vb[1]}" aria-hidden="true" focusable="false"><path d="M${f1(sx)} ${f1(sy)}Q${f1(qx)} ${f1(qy)} ${f1(mx)} ${f1(my)}" fill="none" stroke="url(#bl-sc-threadG)" stroke-opacity=".55" stroke-width="2.2"/><path d="M${f1(sx)} ${f1(sy)}Q${f1(qx)} ${f1(qy)} ${f1(mx)} ${f1(my)}" fill="none" stroke="url(#bl-sc-threadG)" stroke-width="7.5" stroke-linecap="round" stroke-dasharray=".1 19"/></svg>`);
    }
  }
  // 星夜獸那一處棲地多幾顆閃的金星（位置照牠的 uid 定，這次開著不動）
  function drawAstra(sk) {
    const kin = kinOf(sk), key = [...kin.habs].sort().join() + "|" + kin.marks.map((m) => m.uid).join();
    if (key === astraKey) return;
    astraKey = key;
    for (const h of HABS) {
      const ast = panes[h].querySelector(".bl-sc-astra");
      ast.querySelectorAll(".bl-sc-mote").forEach((e) => e.remove());
      if (!kin.habs.has(h)) continue;
      const seed = kin.marks.map((m) => m.uid).join();
      let html = "";
      for (let i = 0; i < 9; i++) {
        const a = hash(`${seed}|${h}|${i}`), x = 0.14 + ((a % 1000) / 1000) * 0.72, y = 0.08 + (((a >>> 10) % 1000) / 1000) * 0.62, s = 9 + ((a >>> 20) % 9);
        html += `<i class="bl-sc-mote" style="left:${f1(x * vb[0] * sc)}px;top:${f1(y * vb[1] * sc)}px;width:${s}px;height:${s}px;animation-delay:${f1(-((a >>> 4) % 40) / 10)}s;animation-duration:${f1(2.4 + ((a >>> 8) % 18) / 10)}s">${twkSvg}</i>`;
      }
      ast.insertAdjacentHTML("beforeend", html);
    }
  }
  function drawWorld() {
    let sk = null, mig = false;
    try { sk = G.sky(); } catch { sk = null; }
    try { mig = !!G.migration().today; } catch { mig = false; }
    root.classList.toggle("is-mig", mig);
    drawAstra(sk);
    drawSky(sk);
    updateLetter();
  }

  // ——— 三、11 學會（society.js；學會員寫，這裡只呼叫）———
  let soMod = null, soP = null, letterKey = "", letterBusy = false, amberBusy = false, giftBusy = false;
  const letterBtn = $(".bl-sc-letter");
  function loadSociety() {
    if (!soP) soP = import("./society.js").then((m) => { soMod = m; return m; }, () => null);
    return soP;
  }
  async function updateLetter() {
    const so = soMod;
    if (!so || typeof so.letterSeal !== "function") return;
    let L = null;
    try { L = G.letter(); } catch { return; }
    const k = `${L.key}|${L.done ? 1 : 0}`;
    if (k === letterKey) return;
    letterKey = k;
    let el = null;
    try { el = await so.letterSeal(); } catch { el = null; }
    if (dead || letterKey !== k) return;
    letterBtn.textContent = "";
    if (!(el instanceof Element)) { letterBtn.hidden = true; return; }
    letterBtn.append(el);
    letterBtn.setAttribute("aria-label", L.done ? "學會的信（已完成）" : "學會的信");
    if (letterBtn.hidden) { letterBtn.hidden = false; raf(() => raf(() => letterBtn.classList.add("is-on"))); }
  }
  async function openLetterNow() {
    if (letterBusy || !soMod || typeof soMod.openLetter !== "function") return;
    letterBusy = true;
    try { await soMod.openLetter(); } catch { /* 學會那頁出錯：回觀測鏡照常 */ }
    letterBusy = false;
    if (!dead) { letterKey = ""; updateLetter(); }
  }
  // 今天復原的琥珀：同一天、同一隻只演一次（rm.bailing.so.seen 的 amber 欄）
  async function maybeAmber() {
    if (amberBusy || meeting || !shown || dead || !soMod || typeof soMod.playAmberRevived !== "function") return;
    let A = null, gd = null;
    try { A = G.amber(); gd = G.clock().date; } catch { return; }
    const today = (A && A.today) || [];
    if (!today.length) return;
    const seen = readSeen().amber, had = seen && seen.date === gd && Array.isArray(seen.uids) ? seen.uids : [];
    const fresh = today.filter((x) => x && !had.includes(x.uid));
    if (!fresh.length) return;
    amberBusy = true;
    writeSeenAmber({ date: gd, uids: [...had, ...fresh.map((x) => x.uid)] });
    try { await soMod.playAmberRevived(fresh); } catch { /* 演不出來就算了，記號已經記下 */ }
    amberBusy = false;
  }

  // 三、12：夥伴推來的蛋（還沒經歷遭遇的那幾顆）：只在比上次看到的多時演多出來的那幾顆（rm.bailing.so.seen 的 egg 欄 { k: 上次看到幾顆 }；隔天不重演）
  let eggBusy = false;
  async function maybeEgg() {
    if (eggBusy || meeting || !shown || dead || !soMod || typeof soMod.playEggCame !== "function") return;
    let k = 0, gd = null;
    try { k = G.eggs().filter((e) => e.n === 0).length; gd = G.clock().date; } catch { return; }
    const seen = readSeen().egg, had = seen && Number.isInteger(seen.k) ? seen.k : 0;
    if (k !== had) writeSeenEgg({ date: gd, k });
    if (k <= had) return;
    eggBusy = true;
    try { await soMod.playEggCame(k - had); } catch { /* 演不出來就算了 */ }
    eggBusy = false;
  }
  // 傳說寶箱：rules.gift.days 那天第一次（學會載到、不在遭遇裡時）送一隻傳說、演開箱；演不出來也已經收進圖鑑
  async function maybeGift() {
    if (giftBusy || meeting || !shown || dead || !soMod || typeof soMod.playGift !== "function") return;
    let r = null;
    try { r = G.gift(); } catch { return; }
    if (!r) return;
    giftBusy = true;
    try { await soMod.playGift(r); } catch { /* 演不出來就算了，已經送到 */ }
    giftBusy = false;
  }
  async function maybeOpenings() { await maybeGift(); await maybeAmber(); await maybeEgg(); }

  // ——— 資料：G.look() 的結果畫上去 ———
  function apply(r) {
    if (!r) return;
    setSlot(r.slot);
    setWx(r.wx && r.wx.cat, r.wx && r.wx.moonAge);
    const waits = (r.stirs || []).filter((s) => s.status === "wait");
    stirs = new Map(waits.map((s) => [s.uid, s]));
    for (const uid of [...marks.keys()]) if (!stirs.has(uid)) dropMark(uid);
    for (const s of waits) if (!marks.has(s.uid)) addMark(s);
    if (open && !stirs.has(open)) closeSlip();
    else if (open) slipText(stirs.get(open)); // 認不認得可能變了
    sparks();
    drawWorld(); // 三、11：星圖、月色、星夜獸的星光、遷徙日、學會的信
    drawNote();
    drawTray();
  }

  // ——— 道具托盤的數量（社長 12-15 點「甲一」）：開頁與遭遇結束重看（apply）時照 G.items() 重寫；黃銅鈴用不完 ———
  function drawTray() {
    let it = null, need = 0;
    try { it = G.items(); } catch { return; }
    try { need = num(G.speciesData().rules.silverRing.shards, 0); } catch { need = 0; } // 幾片碎片換一個銀環（rules.silverRing.shards）
    const say = { nectar: `×${it.nectar}`, gold: `×${it.gold}`, bronze: "用不完", silver: `×${it.silver} <span class="bl-sc-tray-sh">碎片 ${it.shards}${need > 0 ? `/${need}` : ""}</span>` };
    for (const el of tray.querySelectorAll(".bl-sc-tray-n")) { const h = say[el.dataset.it]; if (h != null && el.innerHTML !== h) el.innerHTML = h; }
  }
  // 托盤的油畫解碼好才給圖、整組淡入（開頁那一下不跟景搶解碼；排在景後面，見開頁）
  let trayP = null;
  async function showTray() {
    await capped(trayP || Promise.resolve(), 4000);
    if (dead) return;
    tray.querySelectorAll("img[data-tsrc]").forEach((im) => { if (im.getAttribute("src") !== im.dataset.tsrc) im.src = im.dataset.tsrc; });
    await capped(decodeEl(tray), 1500);
    if (!dead) raf(() => tray.classList.add("is-on"));
  }

  // ——— 傳說便條（社長 12-11 勾選）：今天起七天裡傳說還有機會出沒的時候；沒有就不出現 ———
  function drawNote() {
    let L = [], today = null;
    try { L = G.legendWeek(7); today = G.clock().date; } catch { L = []; }
    if (!L.length) { note.hidden = true; note.innerHTML = ""; return; }
    const rows = L.map((x) => `<li><span class="bl-sc-note-when">${esc(G.legendWhen(x.days, today))}</span><span class="bl-sc-note-tag">${esc(x.tag)}</span></li>`).join("");
    const html = `<span class="bl-sc-note-head">${noteStar}<b>這幾天，傳說可能出沒</b></span><ul>${rows}</ul>`;
    if (note.innerHTML !== html) note.innerHTML = html;
    note.setAttribute("aria-label", `這幾天，傳說可能出沒：${L.map((x) => G.legendWhen(x.days, today) + x.tag).join("；")}`);
    note.hidden = false;
  }
  let seq = 0, at = null, nextAt = null; // at＝畫面上這份是哪個遊戲日期與時辰；nextAt＝這個時辰下一處可能來的時刻（陸續來）
  async function refresh() {
    const my = ++seq;
    let r = null;
    try { await G.ready(); if (!dead) drawTray(); r = await G.look(); } catch { r = null; } // 沒網路、存檔壞了：game.js 自己照常開；真的出錯就維持原樣，不跳訊息（托盤的數量先寫，不等天氣）
    if (dead || my !== seq) return null;
    if (r) { at = `${r.date}|${r.slot}`; nextAt = Number.isFinite(r.next) ? r.next : null; apply(r); maybeOpenings(); }
    return r;
  }
  // 時辰到了、或這個時辰下一處可能來的時刻到了，就重看（每 30 秒看一次時鐘，不抓網路）
  function tick() {
    later(tick, 30000);
    if (meeting || document.visibilityState === "hidden") return;
    let c = null;
    try { c = G.clock(); } catch { return; }
    if (at && (`${c.date}|${c.slot}` !== at || (nextAt != null && c.t >= nextAt))) { nextAt = null; refresh(); }
    else if (lastSky && lastSky.night) { try { drawSky(G.sky()); } catch { /* 星圖十分鐘轉一次：沒換就不重畫 */ } }
  }

  // ——— 紙條 ———
  function slipText(s) {
    if (!s || !s.trace) return;
    const sp = s.trace.known ? (() => { try { return G.species(s.id); } catch { return null; } })() : null;
    const name = sp && sp.zh ? `<span class="bl-sc-slip-name">${esc(sp.zh)}</span><i class="bl-sc-slip-rule"></i>` : "";
    const html = `${name}<span class="bl-sc-slip-text">${esc(s.trace.text)}</span>`;
    if (slipIn.innerHTML !== html) slipIn.innerHTML = html;
  }
  function openSlip(uid) {
    const s = stirs.get(uid);
    if (!s) return;
    const was = open;
    open = uid;
    for (const [u, m] of marks) m.el.classList.toggle("is-open", u === uid);
    slipText(s);
    slip.tabIndex = 0; slip.removeAttribute("aria-hidden");
    slip.setAttribute("aria-label", s.trace && s.trace.text ? s.trace.text : "蹤跡");
    if (was && was !== uid && !RM) play(slipIn, [{ opacity: 0 }, { opacity: 1 }], { duration: 320 });
    slip.classList.add("is-on");
  }
  function closeSlip() {
    if (!open) return;
    open = null;
    for (const m of marks.values()) m.el.classList.remove("is-open");
    slip.classList.remove("is-on");
    slip.tabIndex = -1; slip.setAttribute("aria-hidden", "true");
  }

  // ——— 現身：交給遭遇（meet.js）———
  async function summon(uid) {
    if (meeting || !stirs.has(uid)) return;
    if (meetMod && typeof meetMod.prime === "function") { try { meetMod.prime(); } catch { /* 沒有聲音照常 */ } } // 還在點下去那一下（手勢）裡：先把遭遇的聲音叫醒
    meeting = uid;
    const m = marks.get(uid);
    closeSlip();
    const fin = m && m.el.querySelector(".bl-sc-mark-in");
    if (fin) fin.style.transition = "none"; // 化開的最後一格寫回 style 時，不要再觸發 CSS 的 transform 過場
    const flare = fin ? play(fin, [{ opacity: 1, transform: "scale(1.16)" }, { opacity: 0, transform: "scale(1.9)" }], { duration: 300, easing: "ease-in" }) : null;
    const mod = meetMod || (await meetP);
    await flare;
    if (dead) return;
    const back = () => { // 記號回原樣（牠沒走、玩家走開時還在）：從小淡回來，再把 style 清乾淨（is-open 的放大照 CSS）
      if (!fin) return;
      fin.style.opacity = "0"; fin.style.transform = "scale(.7)";
      void fin.offsetWidth;
      fin.style.transition = "";
      play(fin, [{ opacity: 0, transform: "scale(.7)" }, { opacity: 1, transform: "scale(1)" }], { duration: 420, easing: "cubic-bezier(.2,.7,.3,1)" })
        .then(() => { if (dead) return; fin.style.transition = "none"; fin.style.opacity = ""; fin.style.transform = ""; void fin.offsetWidth; fin.style.transition = ""; });
    };
    if (!mod || typeof mod.openMeet !== "function") { meeting = null; back(); return; } // 遭遇還沒接上：什麼都不做
    root.classList.add("is-away");
    let done = false;
    const onClose = (res) => {
      if (done || dead) return;
      done = true; meeting = null; meetOff = null;
      root.classList.remove("is-away");
      // 收到或逃走：那處直接空了（記號已經化開，不再亮回來一下）；走開：記號回原樣，牠還在
      if (res && (res.result === "caught" || res.result === "fled") && m && marks.get(uid) === m) { marks.delete(uid); m.el.remove(); stirs.delete(uid); sparks(); }
      else back();
      refresh();
    };
    try {
      const r = mod.openMeet(uid, { onClose });
      meetOff = typeof r === "function" ? r : r && typeof r.close === "function" ? () => r.close() : null;
    } catch { onClose(); }
  }
  function tapMark(el) {
    const uid = el.dataset.uid, s = stirs.get(uid);
    if (!s) return;
    if (!s.trace || open === uid) { summon(uid); return; } // 沒有蹤跡的，或紙條已經是牠：現身
    openSlip(uid);
  }

  // ——— 換棲地：整條左右移，方位盤的指針跟著轉 ———
  const tx = (p) => `translate3d(${f1(-p * STEP)}px,0,0)`;
  const rot = (p) => `rotate(${f1((p - 1) * DIAL.a)}deg)`;
  let moving = null; // { a: [動畫], to }
  function setPos(p) { pos = p; strip.style.transform = tx(p); needle.style.transform = rot(p); }
  function markDial() { for (const h of HABS) habBtns[h].classList.toggle("is-on", h === HABS[cur]); }
  function halt() {
    if (!moving) return;
    let p = pos;
    try { p = -new DOMMatrixReadOnly(getComputedStyle(strip).transform).m41 / STEP; } catch { /* 讀不到就停在原值 */ }
    moving.a.forEach((a) => { anims.delete(a); try { a.cancel(); } catch { /* ignore */ } });
    moving = null;
    setPos(Number.isFinite(p) ? p : pos);
  }
  // 室內那一處（manifest habitats[棲地].rain === false，溫室林緣）雨天不畫落雨
  function dry() { root.classList.toggle("is-dry", (habM(HABS[cur]) || {}).rain === false); }
  function goTo(i, instant) {
    if (shown || !instant) revealAll(); // 開頁時那次 instant 不算；之後任何一轉都先讓三處都在
    i = Math.max(0, Math.min(HABS.length - 1, i));
    cur = i; lastHab = HABS[i]; markDial(); dry();
    halt();
    const from = pos;
    if (instant || RM || Math.abs(from - i) < 0.002) { setPos(i); root.classList.remove("is-moving"); return; }
    root.classList.add("is-moving");
    const o = { duration: Math.min(760, 340 + 190 * Math.abs(i - from)), easing: "cubic-bezier(.22,.72,.24,1)", fill: "forwards" };
    let a1, a2;
    try { a1 = strip.animate([{ transform: tx(from) }, { transform: tx(i) }], o); a2 = needle.animate([{ transform: rot(from) }, { transform: rot(i) }], o); }
    catch { setPos(i); root.classList.remove("is-moving"); return; }
    anims.add(a1); anims.add(a2);
    const mv = (moving = { a: [a1, a2], to: i });
    a1.finished.then(() => {
      anims.delete(a1); anims.delete(a2);
      if (dead || moving !== mv) return;
      moving = null; setPos(i); a1.cancel(); a2.cancel(); root.classList.remove("is-moving");
    }, () => { anims.delete(a1); anims.delete(a2); });
  }
  let drag = null, dragged = false, pend = false;
  function down(e) {
    if (meeting || (e.button != null && e.button > 0) || drag) return;
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, p0: pos, on: false, hist: [[e.timeStamp, e.clientX]] };
  }
  function move(e) {
    const d = drag;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (!d.on) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
      d.on = true; dragged = true; touched = true;
      revealAll();
      halt(); d.p0 = pos; d.x0 = e.clientX;
      try { lens.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      closeSlip();
      root.classList.add("is-moving");
    }
    let p = d.p0 - (e.clientX - d.x0) / (STEP * k);
    if (p < 0) p *= 0.32; else if (p > HABS.length - 1) p = HABS.length - 1 + (p - HABS.length + 1) * 0.32; // 兩頭有一點阻力
    d.p = p;
    d.hist.push([e.timeStamp, e.clientX]);
    while (d.hist.length > 2 && e.timeStamp - d.hist[0][0] > 110) d.hist.shift();
    if (!pend) { pend = true; raf(() => { pend = false; if (drag && drag.p != null) setPos(drag.p); }); }
  }
  function up(e, cancel) {
    const d = drag;
    if (!d || e.pointerId !== d.id) return;
    drag = null;
    if (!d.on) return;
    if (d.p != null) setPos(d.p);
    const [t0, x0] = d.hist[0], [t1, x1] = d.hist[d.hist.length - 1];
    const v = t1 > t0 ? (x1 - x0) / (t1 - t0) : 0; // CSS px／ms；往左滑是負的＝往右邊那處
    let to = Math.round(pos);
    if (!cancel && Math.abs(v) > 0.3) to = v < 0 ? Math.floor(pos + 0.02) + 1 : Math.ceil(pos - 0.02) - 1;
    goTo(to);
  }

  // ——— 舞台縮放 ———
  function fit() {
    const st = parseFloat(getComputedStyle(stage).top) || 0;
    const sb = $(".bl-sc-probe").getBoundingClientRect().height || 0;
    const vw = root.clientWidth || innerWidth, vh = root.clientHeight || innerHeight;
    k = Math.min(1, vw / W0, (vh - st - sb) / NEED_H);
    stage.style.transform = `translateX(-50%) scale(${k})`;
    stage.style.height = `${f1((vh - st) / k)}px`;
    // 道具托盤：方位盤下到底（扣 home 條）有多高（舞台座標）。字放大 tf 倍（最小的碎片字 10.5 乘 k 不小於 10 px）；
    // 剩下的高不夠 103 時，托盤與四樣各自以自己的頂邊中點等比縮 s、往上收，字跟著往上（2026-12-15 審查：SE 上原本整組縮，字只剩 7～9 px）
    const room = (vh - st - sb) / k - TRAY.y, tf = Math.max(1, TRAY.px / (TRAY.small * k));
    const s = Math.max(0.3, Math.min(1, (room - (TRAY.h - TRAY.ly) * tf) / TRAY.ly));
    tray.style.setProperty("--tf", (Math.ceil(tf * 1e4) / 1e4).toFixed(4)); // 往上取：字實際不小於 10 px
    const sc = (y) => (s < 1 ? `translateY(${f1(y * (s - 1))}px) scale(${s.toFixed(4)})` : "");
    trayBed.style.transform = sc(TRAY.bed.y);
    trayIts.forEach((el, i) => { el.style.transform = sc(TRAY_IT[i][3]); });
    trayLbs.forEach((el) => { el.style.top = `${f1(TRAY.ly * s)}px`; });
  }

  // ——— 監聽：全部綁在這頁自己的元素上（window 的幾個另外拆） ———
  const offs = [];
  const on = (el, ev, fn, opt) => { el.addEventListener(ev, fn, opt); offs.push(() => el.removeEventListener(ev, fn, opt)); };
  on(root, "pointerdown", () => { dragged = false; }, true); // iPhone 滑過以後不一定有 click：下一次按下就重來
  on(lens, "pointerdown", down);
  on(lens, "pointermove", move);
  on(lens, "pointerup", (e) => up(e, false));
  on(lens, "pointercancel", (e) => up(e, true));
  on(lens, "lostpointercapture", (e) => { if (drag && drag.on && e.pointerId === drag.id) up(e, false); });
  on(root, "click", (e) => {
    const t = e.target;
    if (!(t instanceof Element)) return;
    touched = true;
    if (dragged) { dragged = false; return; }
    if (t.closest(".bl-sc-x")) { location.hash = "#/"; return; }
    if (t.closest(".bl-sc-book")) { location.hash = "#/bailing/book"; return; }
    if (t.closest(".bl-sc-help")) { location.hash = "#/bailing/guide"; return; } // 三、15 說明頁
    if (meeting) return;
    if (t.closest(".bl-sc-letter")) { closeSlip(); openLetterNow(); return; }
    const hb = t.closest(".bl-sc-hab");
    if (hb) { closeSlip(); goTo(HABS.indexOf(hb.dataset.h)); return; }
    const mk = t.closest(".bl-sc-mark");
    if (mk) { tapMark(mk); return; }
    if (t.closest(".bl-sc-slip")) { if (open) summon(open); return; }
    closeSlip();
  });
  // 下拉更新（pull.js 綁在 document）不要從這頁開始：觸控事件停在這裡
  const stop = (e) => e.stopPropagation();
  on(root, "touchstart", stop, { passive: true });
  on(root, "touchmove", stop, { passive: true });
  on(root, "contextmenu", (e) => e.preventDefault());
  on(window, "resize", () => fit());
  on(window, "bl:clock", () => { if (!meeting) refresh(); }); // 驗收台換了時刻、天氣、月相
  on(document, "visibilitychange", () => { if (document.visibilityState === "visible" && !meeting) refresh(); });

  // ——— 開頁：場景、第一份 look 都備好才淡入（最多等一下，天氣慢的話動靜晚一點才出來）———
  document.documentElement.classList.add(Z ? "bl-sc-zoom" : "bl-sc-on"); // 放大時首頁的底列先留著（被桌面蓋過去），走完才換 bl-sc-on
  document.body.append(root);
  if (!document.querySelector("link[data-bl-scope]")) {
    const link = document.createElement("link"); link.rel = "stylesheet"; link.dataset.blScope = ""; link.href = new URL("./scope.css", import.meta.url).href;
    document.head.append(link);
  }
  const cssReady = () => new Promise((res) => { const l = document.querySelector("link[data-bl-scope]"); if (l.sheet) res(); else { l.addEventListener("load", res, { once: true }); l.addEventListener("error", res, { once: true }); later(res, 2500); } });
  const json = (p) => Promise.race([fetch(ART(p)).then((r) => (r.ok ? r.json() : {})).catch(() => ({})), wait(3000).then(() => ({}))]); // 最多等 3 秒：抓不到就當沒有這些鍵
  const capped = (p, ms) => Promise.race([p, wait(ms)]);
  const frame = () => new Promise((res) => raf(() => res()));
  setPos(0); markDial();
  // ——— 從首頁小鏡放大（Z）：目鏡 transform 長大，桌面與其他器物 opacity 跟上；景接手後才清掉底下的首頁、蓋住底列 ———
  let zoomed = Promise.resolve();
  function startZoom() {
    const sc = $(".bl-sc-scope"), back = $(".bl-sc-back"), b = sc.getBoundingClientRect(), kk = b.width / SCOPE.d; // kk＝舞台縮放
    const s0 = ((2 * PH.r) / PH.w) * Z.w / (LENS * kk); // 小鏡鏡片直徑÷大鏡片直徑（畫面上）
    const dx = (Z.x + (PH.cx / PH.w) * Z.w - (b.left + b.width / 2)) / kk, dy = (Z.y + (PH.cy / PH.h) * Z.h - (b.top + b.height / 2)) / kk;
    const from = `translate(${f1(dx)}px,${f1(dy)}px) scale(${s0.toFixed(4)})`;
    const fades = [$(".bl-sc-postw"), $(".bl-sc-dial"), $(".bl-sc-top"), $(".bl-sc-help"), note];
    sc.style.transform = from; back.style.opacity = "0"; fades.forEach((el) => { el.style.opacity = "0"; });
    root.style.opacity = "1";
    const grow = play(sc, [{ transform: from }, { transform: "none" }], { duration: ZOOM_MS, easing: ZOOM_EASE });
    play(back, [{ opacity: 0 }, { opacity: 1 }], { duration: Math.round(ZOOM_MS * 0.8), easing: "cubic-bezier(.3,.5,.4,1)" });
    fades.forEach((el) => play(el, [{ opacity: 0 }, { opacity: 1 }], { duration: Math.round(ZOOM_MS * 0.6), delay: Math.round(ZOOM_MS * 0.4), easing: "ease-out" }));
    return grow;
  }
  (async () => {
    if (Z) {
      await cssReady();
      if (dead) return;
      fit();
      zoomed = startZoom();
    }
    const [sm, tm] = await Promise.all([json("scene/manifest.json"), json("trace/manifest.json"), cssReady()]);
    if (dead) return;
    SM = sm && typeof sm === "object" ? sm : {}; TM = tm && typeof tm === "object" ? tm : {};
    dry();
    fit();
    const srcs = sceneSetup();
    loadClip().then(() => { if (!dead && lastSky) drawSky(lastSky); }); // 天際線到了才畫星圖（不等它開頁）
    const first = refresh();
    const r = await capped(first, 1600);
    if (dead) return;
    // 一打開先轉到有動靜的那一處；沒有就停在上次看的那一處
    const w = r && (r.stirs || []).find((s) => s.status === "wait");
    const start = w ? habOf(w) : lastHab || "eaves";
    if (!touched) goTo(HABS.indexOf(start), true);
    if (!touched) HABS.forEach((h, i) => { if (i !== cur) panes[h].classList.add("is-later"); });
    const sceneP = decodeUrls(srcs);
    trayP = decodeUrls(TRAY_SRCS); // 托盤的油畫排在景後面解（整個百靈誌共用一個隊）；不等它開頁
    await capped(sceneP, 4000);
    if (dead) return;
    if (Z) {
      // 放大走完：清底下的首頁 → 換 bl-sc-on → 景解碼好就給圖，隔兩格（畫上去了）才把撐著的小鏡面淡掉，再一處一處亮另兩處。
      // 每件重的事各佔一格（WebKit 量過：長完那一格同時清首頁＋換 html class＋給圖，停 105 ms；首頁還在時給圖那格 74～93 ms）
      await zoomed;
      if (dead) return;
      try { if (typeof Z.behind === "function") Z.behind(); } catch { /* ignore */ }
      await frame();
      if (dead) return;
      document.documentElement.classList.add("bl-sc-on");
      document.documentElement.classList.remove("bl-sc-zoom");
      await frame(); await frame();
      if (dead) return;
      showImgs();
      await frame(); await frame();
      if (dead) return;
      shown = true;
      showTray();
      if (!r) first.then((r2) => { if (dead || !r2 || touched || moving || pos !== cur) return; const w2 = (r2.stirs || []).find((s) => s.status === "wait"); if (w2) goTo(HABS.indexOf(habOf(w2))); });
      later(tick, 30000);
      const ph = $(".bl-sc-ph");
      if (ph) await play(ph, [{ opacity: 1 }, { opacity: 0 }], { duration: 360, easing: "ease-out" });
      if (dead) return;
      if (ph) ph.remove();
      revealLater();
      later(() => loadSociety().then(() => { if (!dead) { updateLetter(); maybeOpenings(); } }), 420);
      return;
    }
    // 分格畫：桌面（上面已經在畫）→ 鏡框、方位盤 → 鏡片裡那一處的景 → 才開始淡入；每一步隔一整格
    await frame(); await frame();
    if (dead) return;
    root.classList.remove("is-boot");
    await frame(); await frame();
    if (dead) return;
    showImgs();
    await frame(); await frame();
    if (dead) return;
    shown = true;
    showTray();
    play(root, [{ opacity: 0 }, { opacity: 1 }], { duration: 380 }).then(() => { if (!dead) revealLater(); });
    later(() => loadSociety().then(() => { if (!dead) { updateLetter(); maybeOpenings(); } }), 800); // 學會的信：開頁淡入完才載（不拖慢開頁）
    // 第一份 look 比淡入晚到（天氣慢）：記號到了自己淡入；還沒碰過畫面的話，鏡子順順轉到有動靜的那一處
    if (!r) first.then((r2) => { if (dead || !r2 || touched || moving || pos !== cur) return; const w2 = (r2.stirs || []).find((s) => s.status === "wait"); if (w2) goTo(HABS.indexOf(habOf(w2))); });
    later(tick, 30000);
  })();

  return function teardown() {
    dead = true; drag = null;
    if (meetOff) { try { meetOff(); } catch { /* ignore */ } meetOff = null; }
    timers.forEach(clearTimeout); timers.clear();
    frames.forEach(cancelAnimationFrame); frames.clear();
    anims.forEach((a) => { try { a.cancel(); } catch { /* ignore */ } }); anims.clear();
    offs.forEach((off) => off()); offs.length = 0;
    root.remove();
    document.documentElement.classList.remove("bl-sc-on", "bl-sc-zoom");
  };
}
