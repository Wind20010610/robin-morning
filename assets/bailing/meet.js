import { portraitPose } from "./oils.js";
import { objectURL, paintedImage, painted, hasObject, fieldArt } from "./objects.js";
// 百靈誌「遭遇與收服」：觀測鏡裡點一處動靜之後的全螢幕畫面（三、10 第二波；編輯部自訂，2026-12-08）。
//
// 介面（觀測鏡 scope.js 照這個呼叫）：
//   const close = openMeet(uid, { onClose })   疊在觀測鏡上（掛在 body：#main 有 translate，fixed 會跟著走）。
//   結束或走開時呼叫一次 onClose({ uid, result: "caught"|"fled"|"left", fx })：fx＝meet 給的（legend_meet）＋結束那一拋的 all
//   （game.js：第一拋到結束的整串；三、11／12 的事件照傳、這裡不畫）。走開（left）沒有 all，只給 meet 的那幾個。
//   畫面每一拋只照那一拋的 r.fx 播。
//   close()：給呼叫的人拆頁用（例如換路由）：立刻拆掉，沒結束的照「走開」G.leave；也會呼叫那一次 onClose（照實報，已收到的報 caught）。
//
// 規則只經 game.js：look（拿這一處的種、級別、異色、大小、形態、棲地、脾氣與此刻天氣）、meet、throwBell、leave、dex、species、items。
//   world.js 只 import 純函式 catchProbability（算共鳴環亮不亮）。不碰 localStorage。
// 手感與畫面沿用三、3 的試玩頁（try.js／try.css）：器物的 SVG、聲音（Web Audio）、震動、版面常數都從 try.js import；
//   根元素同時掛 bl-try，吃 try.css 的樣式（鏡框、鏡片、雷達、托盤、鈴、銀環、花蜜、金線、金星、蠟印、圖鑑紙）；meet.css 只補這頁多的。
// 生靈的骨架照 art.js 的 layers()（manifest.order／pivots／follow），層名不寫死：名字裡有 head／tail／wing／body／lid／eye／shadow 的
//   才給對應的動作（回頭、甩尾、振翅、呼吸、眨眼），其他照疊、跟著整隻動。分層沒有異色（舊格式）時，異色那隻改用整張典藏異色（整隻動）。
// 場景照這一處的棲地（跟觀測鏡 scope.js 同一套讀法，場景員 12-08 的鍵）：art/kupfer/scene/manifest.json 的
//   habitats[棲地] = { bg, stage, moss?, drip?, rain?（false＝室內，雨天不落雨） }（沒有 habitats＝三處都用 bg.svg，苔與簷滴只在窗簷；傳說沒有棲地：夜在露台、其餘在窗簷）、
//   tints[時辰] = { color, opacity, blend }、fog = { file, x,y,w,h, opacity, blend }（霧天才疊；沒有圖就兩團柔霧）、
//   skyNight = { file, x,y,w,h, habitats, moon:{cx,cy,r} }（夜裡、列到的棲地；月相照 look() 的 wx.moonAge）。
//   由下往上照 manifest.order（場景員 12-08）：bg、生靈（stage）與窗簷的苔、色調、夜空、霧、雨、簷滴（夜空在色調之上）。
// 花蜜：world.js 的花蜜在 meet() 那一刻就定了（startEncounter）。所以一打開先 G.meet(uid,{nectar:0})（記「遇見」、拿預設道具）；
//   撒的口數在「算帳」那一刻 G.leave 再 G.meet(uid,{nectar:撒了幾口}) 一次扣掉、算進這次遭遇（commitNectar）：
//   第一次拋、走開、或 app 被收到背景（visibilitychange hidden／pagehide；關 app 中途花蜜照扣、不另擋）。
//   算過帳、或拋過以後花蜜瓶倒不出來（拋後也要能撒，得 game.js 多一個 feed；寫在紀錄請主線定）。
// 結果：收到＝搖三下、叮、蠟印、鈴收進雷達裡這一種的那一格；第一次收到這一種＝那一格褪墨翻成銅版（收進圖鑑那一下）；
//   重複＝一滴靈露落進這條線（雷達兩格之間的水滴，n 滴亮、還差的是空框，上方寫「靈露 n／need」）；附帶的花蜜、碎片飛進托盤，碎片湊滿在托上
//   長出一個銀環；第一次異色得金笛，金笛落在托盤上；然後這一隻的個體卡（郵戳：日期、時刻、台中天氣；身長與巨型／掌心；脾氣；
//   異色、形態的小金牌，新形態那一下牌子蓋下來）。逃走＝掙脫後牠退回草叢、這一處空了，停一下自己回觀測鏡。
// 寫字與數字（社長 12-11 勾選；取代以前編輯部自訂的「不放提示小字、計數」，百分比照舊不放）：字最小 12 px、Noto Serif TC，都不吃點擊。
//   名牌：鏡框上方一塊黃銅牌，牠現身才落下來：名字＋稀有度（常見／少見／稀有／傳說）；異色多「異色」、第一次遇到這一種多一枚「新」印。
//     沒認得過的（G.dex 的 seen、got 都沒有；在 G.meet 之前看）名字寫？？？，收到那一下翻成真名。按 × 走開再回來，就算遇過了（寫真名）。
//   每一拋的結果：鏡子下緣一條緞帶寫一行（say）。掙脫＝「掙脫了，再拋一次」（紅緞，停約 2 秒自己淡掉，下一拋也會收掉）；
//     逃走＝「牠逃走了」；收到＝「收服！」（金緞）＋照這一拋 fx 給的：第一次收到「新收錄」、靈露、花蜜、碎片、銀響環、金笛 +n，留到個體卡上來；
//     傳說逃走留下蹤跡＝「牠留下了＋量詞＋species.json trace.kind」（量詞取 trace.text 開頭）。按 × 走開不寫。讀字的停頓不因減少動態縮短。
//   道具與三格：托盤前緣一排素色紙籤，跟著各自那樣挪（黃銅鈴不寫數量；銀響環、金笛秘印、雨露花蜜寫 ×n，照 G.items，收到給的飛進托盤才加）；
//     雷達左邊寫「這條進化線」、每格下面寫名字（沒認得過寫？？？）、兩格之間的水滴上方寫「靈露 n／need」（照 rules.evolve）；單獨一種只寫那一格的名字。
// 動畫只動 transform 與 opacity；收尾自己寫最後一格（不用 commitStyles）；
//   不淡整頁大的疊層：開是直接蓋上（鏡片裡的景解碼完才淡入，340 px）、關是托盤雷達小塊先退再拆。
// SVG id 一律改成 bl-mt-*（rid）：觀測鏡頁可能也有同一組 id，藏起來（display:none）的那份會讓這頁的漸層畫不出來。
//
// 三、11（天象員，2026-12-08，編輯部自訂）：
//   今日曲目招來的那一隻（stir.music && !stir.fork）：牠一邊走出來，一條描金的五線譜從鏡框外飄進來、收到牠身上，化成一圈五線譜繞牠轉一圈
//     （後半圈在牠身後、前半圈在牠身前），幾個音符往上飄走；一段八音盒。個體卡上多蓋一枚「曲目牌」（五道波浪線＋招來牠的曲名 tune.title，
//     曲名取冒號前那一段：報紙的標題後半是文章的話）。音叉一線回應（stir.fork）：樸素的銀色音叉在牠頭上方輕敲一下、三圈聲波散開、一聲 A 音；
//     個體卡蓋素色的戳（直線、音叉，沒有描金）。都不進報紙文章。
//   傳說現身（stir.legend）：鏡片暗下來、一道光柱落下、身後一圈描金光芒慢慢轉、普默林大鐘般的低鐘聲與合唱，牠走得比較慢，到了金粉散開。
//     第三次而且手上有金笛（legend_meet.last && gold）：托盤上的金笛整圈發亮、一串上行的金色和弦；拋出金笛那一下再響一次。
//     逃走時（fx 有 trace）：牠站過的地方落下一根金羽（或一片金鱗，照種類表 trace.kind），飄到地上、亮一下，收進雷達那一格（圖鑑）。
//   學會（society.js，學會員寫；這裡只呼叫）：遭遇結束、播完收到／逃走以後，照 fx 的順序 amber_found → playAmberFound、letter_done → playLetterDone；
//     信的金笛由學會那段送（spoils 不再另外落一枚；society.js 載不到時照舊落）。
//   prime()：觀測鏡在點下去那一下（使用者手勢）先叫，聲音先醒著，openMeet 接手用（iPhone 不在手勢裡就叫不醒 AudioContext，現身那幾聲原本聽不到）。
import * as G from "./game.js";
import { catchProbability } from "./world.js";
import { artInfo, artEl, layers as artLayers, decodeUrls, decodeEl, SHINY as SHINY_COLOR } from "./art.js";
import {
  defsSvg, WOOD, closeSvg, laurelSvg, sealSvg, UNDER, makeAudio, makeHaptic, canVibrate,
  bezelSvg, glassSvg, radarSvg, cellGlass, traySvg, vialSvg, bellSvg, bellSheenSvg, silverSvg, holderSvg,
  ringSvg, ringGlowSvg, starSvg, flowSvg, plaqueSvg, blobPath, polar,
  SCOPE, LENS, RADAR, SLOT_C, SLOT_S, BELL_SIDE, HOVER, NEED_H, SHEET, AGAIN,
} from "./try.js";

const ART = new URL("./art/kupfer/", import.meta.url).href;
const SCENE = new URL("./art/kupfer/scene/", import.meta.url).href;
const GOLD_AT = { x: 126, y: 590 }; // 金笛躺在托盤上的位置（花蜜瓶與鈴之間）
const IL_Y = 629, IL_L = 33, IL_R = 369; // 道具紙籤：托盤前緣（絨布下緣到銅框；iframe 播放列從 648 起）、左右不出托盤
const CN_Y = 54, DL_Y = -7; // 雷達的紙籤（雷達自己的座標）：三格名字壓在雷達下緣（紙籤底到 492＋15＝507；按住的鈴頂量到 507.9，留 1 px）；靈露 n／need 壓在上緣、那兩格之間
const NP_MAX = 284; // 名牌最寬多少（置中在 201；右上關閉鈕從 350 起，留 6 px）
const SAY_Y = 352, SAY_MAX = 300; // 結果緞帶：鏡子下緣（懸著的鈴與蠟印在 y 116～222，不擋）；最寬多少（超過就把字縮小，最小 12 px）
const ITEM_K = { bronze: 1, silver: 1.5, gold: 1.5 }; // 換到中間時放大幾倍
const SIZE_K = { giant: 1.22, palm: 0.7 };
const SIZE_ZH = { giant: "巨型", palm: "掌心" };
const RAR_ZH = G.RARITY_ZH; // 稀有度的字只寫在 game.js（圖鑑、說明頁同一份）
const WX_ZH = { clear: "晴", cloudy: "陰", fog: "霧", rain: "雨", storm: "雷雨" };
const SHINY_KEY = { moon: "moonwhite", gold: "goldleaf", blue: "blueware" }; // art.js 的異色鍵 → species.json rules.shiny.kinds
const TENSE = { common: 1, uncommon: 1, rare: 2, legendary: 2 }; // 現身時的緊張：0 calm、1 wild、2 tight（撒一口降一級、掙脫一次升一級）
const RING_ST = ["calm", "wild", "tight"];
// 生靈吃的色調（只在場景色調是「一個顏色＋multiply」時）：場景照 manifest 的 tints[時辰].opacity，生靈只吃這裡的淡一點的值
// （夜裡 0.66 蓋在生靈上太暗，遭遇員 12-08 回報）。manifest 那一筆有 creature（0–1）就用它；沒有就用這張表；表上沒有的時辰照場景。
const CR_TINT = { night: 0.36, dusk: 0.3 };
const PERIOD = 1150; // 按住時環一縮一放的週期（照試玩頁）
const RM = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

const f1 = (v) => Math.round(v * 10) / 10;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (v, n) => (Array.isArray(v) && v.length >= n && v.slice(0, n).every((x) => Number.isFinite(x)) ? v : null);
// 這頁自己的 SVG id 一律換成 bl-mt-*（url(#…)、href="#…" 跟著換）
const rid = (s) => s.replace(/(\bid=")bl-/g, "$1bl-mt-").replace(/url\(#bl-/g, "url(#bl-mt-").replace(/(href=")#bl-/g, "$1#bl-mt-");
// "#rgb"／"#rrggbb"／"rgb(r,g,b)" → [r,g,b]；認不得回 null
const rgbOf = (v) => {
  const t = String(v || "").trim();
  let m = /^#([0-9a-f]{3})$/i.exec(t);
  if (m) return [...m[1]].map((h) => parseInt(h + h, 16));
  m = /^#([0-9a-f]{6})$/i.exec(t);
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(t);
  return m ? [m[1], m[2], m[3]].map(Number) : null;
};
const kindOf = (n) => (/shadow/i.test(n) ? "shadow" : /lid/i.test(n) ? "lids" : /eye/i.test(n) ? "eyes" : /head/i.test(n) ? "head"
  : /tail/i.test(n) ? "tail" : /wing/i.test(n) ? "wing" : /body|torso/i.test(n) ? "body" : "other");

// 網路字型先備好（三、11 順手員）：iPhone 同款 WebKit 量到，收到卡、委託信、琥珀一出來那一下各停 100～500 ms，原因是那一刻才
// 第一次用到那幾個網路字型（Google Fonts 照字分檔）：半路載檔、整頁重排，載好了第一次拿它畫字也很貴（換成系統字就不停）。
// 所以 ①先載（warmFonts）②再在桌面底下、被桌面整個蓋住看不到的地方，用同樣的字型、字級把那些字畫一遍（paintFonts）。只動畫法，不改字。
// fontList：[[元素或 CSS 字型字串, 要的字], …] → [[CSS 字型, 不重複的字], …]；元素就照它算好的字型、字級
export function fontList(pairs) {
  const out = [];
  for (const [who, text] of pairs) {
    const t = [...new Set(String(text ?? ""))].join("");
    if (!who || !t.trim()) continue;
    let font = typeof who === "string" ? who : null;
    if (!font) { try { const cs = getComputedStyle(who); if (cs.fontFamily) font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize || "16px"} ${cs.fontFamily}`; } catch { /* ignore */ } }
    if (font) out.push([font, t]);
  }
  return out;
}
export function warmFonts(list) {
  const fs = typeof document !== "undefined" ? document.fonts : null;
  if (!fs || typeof fs.load !== "function") return Promise.resolve();
  return Promise.all(list.map(([font, t]) => fs.load(font, t).catch(() => null)));
}
// 在 box 最底下（第一個子元素，後面的桌面整塊蓋過去）用這些字型把字畫一遍；字色同底色。cls 給前綴（bl-mt-／bl-so-）
export function paintFonts(box, list, cls) {
  if (!box || !list.length || typeof document === "undefined") return null;
  const w = document.createElement("div");
  w.className = cls; w.setAttribute("aria-hidden", "true");
  w.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;overflow:hidden;pointer-events:none;color:#1c1108;white-space:nowrap;line-height:1.3";
  for (const [font, t] of list) { const sp = document.createElement("span"); sp.style.cssText = "display:block"; sp.style.font = font; sp.textContent = t; w.append(sp); }
  box.prepend(w);
  return w;
}
// 一塊裡面每段字（含 SVG 的 text／textPath、圖還沒好時排出來的 alt）＝[元素, 字]，給 warmFonts
function textPairs(box) {
  const out = [];
  if (box) box.querySelectorAll("*").forEach((el) => { let t = el.getAttribute("alt") || ""; for (const n of el.childNodes) if (n.nodeType === 3) t += n.textContent; if (t.trim()) out.push([el, t]); });
  return out;
}

const jsonCache = new Map();
function getJSON(url) {
  if (!jsonCache.has(url)) jsonCache.set(url, fetch(url).then((r) => (r.ok ? r.json().catch(() => null) : null)).catch(() => { jsonCache.delete(url); return null; }));
  return jsonCache.get(url);
}

// ——— 這頁多的器物 ———
// 這頁多的漸層：靈露（玻璃般的水滴）
const moreDefs = `<svg class="bl-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>
<radialGradient id="bl-dew" cx=".38" cy=".62" r=".7"><stop offset="0" stop-color="#ffffff"/><stop offset=".3" stop-color="#e4f4ff"/><stop offset=".72" stop-color="#7fb2d6"/><stop offset="1" stop-color="#2d5878"/></radialGradient>
</defs></svg>`;
const DROP_D = "M5 .7C6.7 3.7 9.3 6.5 9.3 8.7A4.3 4.3 0 0 1 .7 8.7C.7 6.5 3.3 3.7 5 .7Z";
const dropSvg = (on) => on && hasObject("dew") ? painted("dew", "", 10, 13) : `<svg viewBox="0 0 10 13" aria-hidden="true"><path d="${DROP_D}" class="${on ? "bl-mt-dpf" : "bl-mt-dpe"}"/>${on ? '<path d="M3.4 7.6C3.4 6.6 4 5.6 4.6 5" fill="none" stroke="#fff" stroke-width=".9" stroke-linecap="round" opacity=".9"/>' : ""}</svg>`;

// 金笛秘印（60×60）：斜放的金橫笛（吹口、六個按孔、兩道箍），笛尾用細繩掛一枚金印
export function fluteSvg() {
  if (hasObject("gold")) return painted("gold", "bl-mt-flute-svg", 60, 60); // 三、15 說明頁也借它畫金笛
  let holes = "";
  [21, 25.4, 29.8, 34.2, 45, 49.4].forEach((x) => { holes += `<circle cx="${x}" cy="30.6" r="1.05" fill="#2a1704"/><circle cx="${x}" cy="30.6" r="1.5" fill="none" stroke="#fff3c8" stroke-opacity=".35" stroke-width=".4"/>`; });
  const band = (x) => `<rect x="${x}" y="26.8" width="2.4" height="7.6" rx=".9" fill="url(#bl-giltA)"/><path d="M${x + 0.6} 27.4V33.8" stroke="#fff6dc" stroke-opacity=".6" stroke-width=".4"/>`;
  return `<svg class="bl-mt-flute-svg" viewBox="0 0 60 60" aria-hidden="true">
<ellipse cx="30" cy="55.4" rx="22" ry="2.6" fill="#000" opacity=".45"/>
<g transform="rotate(-38 30 30)">
<rect x="3" y="27.4" width="54" height="6.4" rx="3.2" fill="#1c1003" opacity=".5" transform="translate(.6 1.6)"/>
<rect x="3" y="27.4" width="54" height="6.4" rx="3.2" fill="url(#bl-brassV)"/>
<rect x="3" y="27.4" width="54" height="6.4" rx="3.2" fill="url(#bl-giltH)" opacity=".5"/>
<path d="M6 28.9H54" stroke="#fff6dc" stroke-opacity=".8" stroke-width=".8" stroke-linecap="round"/>
<rect x="3" y="27.4" width="54" height="6.4" rx="3.2" fill="none" stroke="#3b2306" stroke-opacity=".7" stroke-width=".5"/>
${band(14)}${band(39.4)}<rect x="2.2" y="26.9" width="3.4" height="7.4" rx="1.5" fill="url(#bl-giltA)"/><rect x="54.4" y="26.9" width="3.4" height="7.4" rx="1.5" fill="url(#bl-giltA)"/>
<ellipse cx="9.4" cy="30.6" rx="1.7" ry="1.15" fill="#2a1704"/>${holes}
</g>
<path d="M51.6 15.6C53.6 20 53.2 25 50.6 28.6" fill="none" stroke="#8a5a14" stroke-width=".8"/>
<circle cx="50" cy="33.4" r="5.8" fill="#2a1805" opacity=".45" transform="translate(.5 .8)"/>
<circle cx="50" cy="33.4" r="5.8" fill="url(#bl-gold)" stroke="#6f420c" stroke-width=".6"/>
<circle cx="50" cy="33.4" r="4.1" fill="none" stroke="#fff6dc" stroke-opacity=".6" stroke-width=".5"/>
<path d="M50 30.2L50.9 32.5L53.2 33.4L50.9 34.3L50 36.6L49.1 34.3L46.8 33.4L49.1 32.5Z" fill="#6f420c" opacity=".85"/>
</svg>`;
}

// 深紅蠟印（120×120）：雨水鱗靈用試玩頁原本那顆（水滴裡盤著蠑螈）；其他五族同一顆蠟、壓不同的族印（species.json families[].seal.look）
const EMBLEM = {
  avis: [["M37 50H83M37 57H83M37 64H83", 1.1], ["M46 82C53 70 62 56 75 40", 2.2], ["M75 40C68 42 61 48 57 56M71 47C65 49 60 54 56 61M67 54C62 56 58 60 54 67M75 40C74 47 70 54 64 60M71 50C69 56 65 61 59 66", 1.4]],
  lumina: [["M60 45V77", 2.6], ["M59 50C51 38 39 41 40 51C41 59 51 60 59 56M61 50C69 38 81 41 80 51C79 59 69 60 61 56M59 60C52 62 45 67 47 73C49 78 56 72 59 66M61 60C68 62 75 67 73 73C71 78 64 72 61 66", 1.8], ["M60 45C58 39 55 36 51 35M60 45C62 39 65 36 69 35", 1.2], ["M45 51A3 3 0 1 0 51 51A3 3 0 1 0 45 51ZM69 51A3 3 0 1 0 75 51A3 3 0 1 0 69 51Z", 1.3]],
  flora: [["M60 81C58.6 71 58.8 60 61 50", 2.6], ["M61 50C55 44 47 44 41 49M61 50C56 41 49 37 43 38M61 50C66 41 73 38 79 40M61 50C68 45 75 46 80 51M61 50C61 43 62 38 65 33", 1.8], ["M49 81H71", 1.6]],
  astra: [["M71 39A23 23 0 1 0 73 81A18 18 0 1 1 71 39Z", 2.2], ["M75 51L76.6 55.2L81 55.6L77.6 58.4L78.8 62.8L75 60.4L71.2 62.8L72.4 58.4L69 55.6L73.4 55.2Z", 1.3]],
  aula: [["M44 77L72.4 48.6", 2.4], ["M71.5 43A5.5 5.5 0 1 0 82.5 43A5.5 5.5 0 1 0 71.5 43Z", 2], ["M49 72L45 68M53 68L50 65", 1.8], ["M76 78L62 64M62 64C57 59 51 53 47 49M62 64C59 57 55 51 51 46", 2]],
};
function waxSeal(fam) {
  if (hasObject("wax-" + fam)) return painted("wax-" + fam, "bl-seal-svg", 120, 120);
  if (!EMBLEM[fam]) return sealSvg();
  const outer = blobPath(60, 60, 53, 34, 3.4, 11), lip = blobPath(60, 61.6, 51.6, 34, 3.2, 11);
  let pearls = ""; for (let i = 0; i < 40; i++) { const [x, y] = polar(60, 60, 33.6, (i / 40) * Math.PI * 2); pearls += `<circle cx="${x}" cy="${y}" r="1.25"/>`; }
  const emb = (d, w) => `<path d="${d}" fill="none" stroke="#300207" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" transform="translate(-.8 -.8)"/><path d="${d}" fill="none" stroke="#e1616a" stroke-opacity=".75" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" transform="translate(.7 .7)"/><path d="${d}" fill="none" stroke="#9a1822" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  return `<svg class="bl-seal-svg" viewBox="0 0 120 120" aria-hidden="true">
<path d="${outer}" fill="#1c0204" opacity=".5" transform="translate(2.4 3.2)"/><path d="${lip}" fill="#4a050b"/>
<path d="${outer}" fill="url(#bl-wax)"/><path d="${outer}" fill="url(#bl-waxHi)"/>
<circle cx="60" cy="60" r="40.6" fill="none" stroke="url(#bl-waxRim)" stroke-width="6.4"/><circle cx="60" cy="60" r="37.4" fill="url(#bl-waxPit)"/>
<circle cx="60" cy="60" r="37.4" fill="none" stroke="#2a0206" stroke-width="1.4" opacity=".8"/>
<g fill="#b4313b" opacity=".85">${pearls}</g><g fill="#ff9a9f" opacity=".35" transform="translate(-.4 -.4)">${pearls}</g>
${EMBLEM[fam].map(([d, w]) => emb(d, w)).join("")}
<path d="M28 34C34 24 46 17.6 58 17" fill="none" stroke="#ffd0c8" stroke-width="1.8" stroke-linecap="round" opacity=".55"/>
<path d="M90 92C84 99 74 103.6 64 104" fill="none" stroke="#1c0204" stroke-width="1.6" stroke-linecap="round" opacity=".4"/>
</svg>`;
}

// 郵戳（照試玩頁那顆）：上弧「台中・天氣」、中間日期、下弧時刻（第一次收到這一種再加「首次收錄」）
function postmark(date, hm, wx, first) {
  const top = `台中・${wx}`, bot = first ? `${hm}・首次收錄` : hm;
  return `<svg class="bl-pm-svg" viewBox="0 0 120 120" role="img" aria-label="${date}・${hm}・${top}"><defs>
<path id="bl-pmTop" d="M24 62A36 36 0 0 1 96 62"/><path id="bl-pmBot" d="M22 60A38 38 0 0 0 98 60"/></defs>
<g filter="url(#bl-ink)" fill="#2b2440" stroke="#2b2440">
${paintedImage("postmark",1,1,118,118)}
<path d="M14 47H106M14 73H106" stroke-width="1.1" fill="none"/>
<text x="60" y="66.4" text-anchor="middle" stroke="none" font-family="'Old Standard TT', 'Cormorant Garamond', serif" font-size="15.4" letter-spacing=".4">${date}</text>
<text stroke="none" font-family="'Noto Serif TC', serif" font-size="12" font-weight="600" letter-spacing="3"><textPath href="#bl-pmTop" xlink:href="#bl-pmTop" startOffset="50%" text-anchor="middle">${top}</textPath></text>
<text stroke="none" font-family="'Noto Serif TC', serif" font-size="${first ? 10 : 11}" font-weight="600" letter-spacing="${first ? 1.4 : 2.4}" dy="9"><textPath href="#bl-pmBot" xlink:href="#bl-pmBot" startOffset="50%" text-anchor="middle">${bot}</textPath></text>
</g></svg>`;
}

// 這一處的場景（讀法同 scope.js；見檔頭）
const HABS = ["eaves", "edge", "terrace"];
const fileOf = (v) => (typeof v === "string" ? v : v && typeof v === "object" ? v.file || v.src || v.svg || v.url || null : null);
const sceneUrl = (v) => { const f = fileOf(v); if (!f) return null; const painted = fieldArt(f); if (painted) return painted; return /^(https?:|data:|blob:|\/)/.test(f) ? f : new URL(f.replace(/^(\.\/)?scene\//, ""), SCENE).href; };
const rectOf = (r) => (r && [r.x, r.y, r.w, r.h].every(Number.isFinite) ? r : null);
const inHab = (v, h) => !v || !Array.isArray(v.habitats) || v.habitats.includes(h);
function sceneOf(sm, habitat, slot, cat) {
  sm = sm || {};
  const H = sm.habitats && typeof sm.habitats === "object" ? sm.habitats : null;
  const hb = HABS.includes(habitat) ? habitat : slot === "night" ? "terrace" : "eaves";
  const h0 = H ? H[hb] : null, hm = typeof h0 === "string" ? { bg: h0 } : h0 && typeof h0 === "object" ? h0 : {};
  const old = !H && hb === "eaves"; // 還沒有 habitats：窗簷照舊（苔、簷滴）
  const rainy = cat === "rain" || cat === "storm";
  const sky = slot === "night" && fileOf(sm.skyNight) && inHab(sm.skyNight, hb) ? sm.skyNight : null;
  const fog = cat === "fog" ? hm.fog ?? sm.fog ?? null : null;
  return {
    hab: hb,
    viewBox: pick(hm.viewBox, 2) || pick(sm.viewBox, 2) || [1200, 1200],
    stage: hm.stage || sm.stage || null, stand: sm.stand,
    bg: sceneUrl(hm.bg) || sceneUrl("bg.svg"),
    moss: hm.moss || old ? sceneUrl(typeof hm.moss === "string" || fileOf(hm.moss) ? hm.moss : "moss.svg") : null,
    mossGeo: sm.moss, mossBase: sm.mossBase,
    rain: rainy && hm.rain !== false ? sceneUrl(fileOf(hm.rain) || fileOf(sm.rain) || "rain.svg") : null,
    drip: rainy && (hm.drip || old) ? sceneUrl(typeof hm.drip === "string" || fileOf(hm.drip) ? hm.drip : "drip.svg") : null,
    fog: fog ? { url: sceneUrl(fog), rect: rectOf(fog), opacity: Number.isFinite(fog.opacity) ? fog.opacity : 1, blend: typeof fog.blend === "string" ? fog.blend : null } : null,
    fogSoft: cat === "fog" && !(fog && sceneUrl(fog)),
    sky: sky ? { url: sceneUrl(sky), rect: rectOf(sky), moon: sky.moon && [sky.moon.cx, sky.moon.cy, sky.moon.r].every(Number.isFinite) ? sky.moon : null } : null,
    tint: (hm.tints && hm.tints[slot]) ?? (sm.tints && sm.tints[slot]) ?? null,
  };
}

// 月（夜空 manifest 給位置；月相照 wx.moonAge，北半球上弦亮右邊）：跟觀測鏡同一個畫法，id 改 bl-mt-
function moonSvg(age) {
  const A = Number.isFinite(age) ? age : 14.8, ph = ((((A % 29.53) + 29.53) % 29.53) / 29.53);
  const c = Math.cos(ph * Math.PI * 2), waxing = ph < 0.5, rx = f1(Math.abs(c) * 50), ill = (1 - c) / 2;
  const lit = waxing ? `M50 0A50 50 0 0 1 50 100A${rx} 50 0 0 ${c > 0 ? 0 : 1} 50 0Z` : `M50 0A50 50 0 0 0 50 100A${rx} 50 0 0 ${c > 0 ? 1 : 0} 50 0Z`;
  let hatch = ""; for (let y = 6; y < 96; y += 4.2) hatch += `M0 ${f1(y)}H100`;
  return `<svg viewBox="-60 -60 220 220" aria-hidden="true" focusable="false"><defs><clipPath id="bl-mt-moonC"><circle cx="50" cy="50" r="50"/></clipPath>
<radialGradient id="bl-mt-moonGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6dc" stop-opacity=".55"/><stop offset=".5" stop-color="#f3e2b0" stop-opacity=".18"/><stop offset="1" stop-color="#f3e2b0" stop-opacity="0"/></radialGradient></defs>
<circle cx="50" cy="50" r="110" fill="url(#bl-mt-moonGlow)" opacity="${f1(0.15 + 0.85 * ill)}"/>
<circle cx="50" cy="50" r="50" fill="#141a2c" opacity=".55"/>
<path d="${hatch}" stroke="#8d99c0" stroke-opacity=".25" stroke-width="1.1" clip-path="url(#bl-mt-moonC)"/>
${ph > 0.015 && ph < 0.985 ? `<defs><clipPath id="bl-mt-illum"><path d="${lit}"/></clipPath></defs><path d="${lit}" fill="#f4ead0"/><g clip-path="url(#bl-mt-illum)">${paintedImage("moon",0,0,100,100)}</g><path d="${lit}" fill="none" stroke="#c9ad6c" stroke-width="1.4"/>` : ""}
<g clip-path="url(#bl-mt-moonC)" fill="#d8c79a" opacity=".55"><circle cx="38" cy="36" r="7"/><circle cx="62" cy="58" r="9"/><circle cx="44" cy="70" r="5"/></g>
<circle cx="50" cy="50" r="50" fill="none" stroke="#c9ad6c" stroke-opacity=".6" stroke-width="1.2"/>
</svg>`;
}

// ——— 三、11：這頁多的聲音（照 try.js makeAudio 的做法：Web Audio 合成，不載音檔）———
function makeVoice() {
  let ctx = null, out = null;
  const AC = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
  const unlock = () => {
    if (!AC) return;
    if (!ctx) {
      try { ctx = new AC(); } catch { return; }
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4;
      out = ctx.createGain(); out.gain.value = 0.75; out.connect(comp); comp.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
  };
  const tone = (f, t, a, peak, dec, type = "sine", det = 0) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; o.detune.value = det;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + a + dec + 0.05);
  };
  const S = {
    musicbox() { // 八音盒：G 大調分解和弦往上、再落回來
      const t = ctx.currentTime + 0.02;
      [784, 988, 1175, 1568, 1480, 1175, 988, 1175, 1319, 1568].forEach((f, i) => { const tt = t + i * 0.17 + (i > 7 ? 0.08 : 0); tone(f, tt, 0.003, 0.15, 1.3); tone(f * 2, tt, 0.002, 0.035, 0.45); tone(f * 3.01, tt, 0.002, 0.016, 0.25); });
    },
    fork() { // 音叉：輕敲一下，A 音（440）帶一點拍頻，長長地響
      const t = ctx.currentTime + 0.02;
      tone(2600, t, 0.001, 0.05, 0.05, "triangle"); tone(440, t, 0.004, 0.22, 3.2); tone(441.4, t, 0.004, 0.11, 3); tone(880, t, 0.004, 0.025, 1.2);
    },
    pummerin() { // 低沉的大鐘（不和諧泛音：hum、prime、tierce、quint、nominal…）
      const t = ctx.currentTime + 0.02, f = 98;
      [[0.5, 0.32, 7], [1, 0.4, 5.5], [1.19, 0.2, 4], [1.5, 0.16, 3.5], [2, 0.18, 3], [2.51, 0.08, 2.4], [3.01, 0.06, 2], [4.1, 0.03, 1.4]].forEach(([r, g, d], i) => tone(f * r, t, 0.006, g, d, "sine", i % 2 ? 3 : -3));
    },
    choir() { // 遠遠的合唱（A 大調，慢起慢收）
      const t = ctx.currentTime + 0.02;
      [220, 277.2, 329.6, 440, 554.4].forEach((f, i) => [-6, 5].forEach((det) => {
        const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sine"; o.frequency.value = f; o.detune.value = det;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05 - i * 0.006, t + 1.1); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.6);
        o.connect(g); g.connect(out); o.start(t); o.stop(t + 3.7);
      }));
    },
    vow() { // 第三次見面帶金笛（最有把握的一次，不是必收）：一串上行的金色和弦（D 大調）
      const t = ctx.currentTime + 0.02;
      [587.3, 740, 880, 1174.7, 1480, 1760].forEach((f, i) => { tone(f, t + i * 0.09, 0.004, 0.13, 1.8); tone(f * 2.01, t + i * 0.09, 0.003, 0.03, 0.6); });
    },
    plume() { // 金羽飄落：四聲往下的細鈴
      const t = ctx.currentTime + 0.02;
      [2093, 1760, 1568, 1319].forEach((f, i) => tone(f, t + i * 0.22, 0.004, 0.07, 0.9));
    },
  };
  return {
    unlock,
    play(name) { if (!ctx || ctx.state !== "running") return; try { S[name](); } catch { /* 瀏覽器拒絕某個節點：安靜 */ } },
    close() { if (ctx && ctx.state !== "closed") ctx.close().catch(() => {}); ctx = null; },
  };
}
// 觀測鏡點下去那一下（手勢裡）先叫：聲音先醒著，下一次 openMeet 接手（10 秒內）
let primed = null;
export function prime() {
  if (primed) { try { primed.audio.close(); primed.voice.close(); } catch { /* ignore */ } }
  const a = makeAudio(), v = makeVoice();
  try { a.unlock(); v.unlock(); } catch { /* 沒有 Web Audio：安靜 */ }
  primed = { audio: a, voice: v, at: Date.now() };
}

// ——— 三、11：今日曲目、音叉、傳說、金羽的器物（行內 SVG；描金用 try.js 的 bl-gilt*，經 rid 換成 bl-mt-*）———
// 一段描金五線譜（260×44，台上放大成 340×58）：兩頭淡出、上面幾個音符
const staffSvg = (() => {
  let lines = "", notes = "";
  for (let i = 0; i < 5; i++) lines += `<path d="M4 ${10 + i * 6}H256" stroke="url(#bl-mt-staffG)" stroke-width="${i === 2 ? 1.6 : 1.3}"/>`;
  [[48, 28, 1], [78, 22, 1], [104, 25, 0], [136, 16, 1], [166, 19, 1], [196, 13, 0], [224, 22, 1]].forEach(([x, y, up]) => {
    notes += `<ellipse cx="${x}" cy="${y}" rx="4" ry="2.9" transform="rotate(-22 ${x} ${y})" fill="#f6dc98"/>`;
    notes += up ? `<path d="M${x + 3.3} ${y - 0.6}V${y - 17}" stroke="#f6dc98" stroke-width="1.2"/>` : `<path d="M${x - 3.3} ${y + 0.6}V${y + 16}" stroke="#f6dc98" stroke-width="1.2"/>`;
  });
  return `<svg viewBox="0 0 260 44" aria-hidden="true" focusable="false"><defs><linearGradient id="bl-mt-staffG" gradientUnits="userSpaceOnUse" x1="4" y1="0" x2="256" y2="0"><stop offset="0" stop-color="#f6dc98" stop-opacity="0"/><stop offset=".16" stop-color="#f6dc98"/><stop offset=".5" stop-color="#fff3cf"/><stop offset=".84" stop-color="#e9c46e"/><stop offset="1" stop-color="#e9c46e" stop-opacity="0"/></linearGradient></defs>
<g fill="none">${lines}</g>${notes}<path d="M14 40C8 30 10 6 18 4C24 3 24 12 18 16C12 20 8 28 14 33C19 37 26 32 22 26C19 22 13 25 15 29" fill="none" stroke="#fff3cf" stroke-width="1.3" stroke-linecap="round"/></svg>`;
})();
// 繞牠一圈的五線譜（200×200，五道同心圓＋一圈音符；外面壓扁成橢圓、裡面轉）
const orbitSvg = (() => {
  let c = "", n = "";
  for (let i = 0; i < 5; i++) c += `<circle cx="100" cy="100" r="${80 + i * 3.6}" stroke="#f3d690" stroke-opacity="${i === 2 ? 0.95 : 0.75}" stroke-width=".8"/>`;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2, r = 80 + ((i * 5) % 5) * 3.6, x = f1(100 + r * Math.cos(a)), y = f1(100 + r * Math.sin(a));
    n += `<g transform="rotate(${f1((a * 180) / Math.PI + 90)} ${x} ${y})"><ellipse cx="${x}" cy="${y}" rx="3.4" ry="2.4" transform="rotate(-20 ${x} ${y})" fill="#fbe7b0"/><path d="M${f1(+x + 3.1)} ${y}V${f1(+y - 14)}" stroke="#fbe7b0" stroke-width=".9"/></g>`;
  }
  return `<svg viewBox="0 0 200 200" aria-hidden="true" focusable="false"><g fill="none">${c}</g>${n}</svg>`;
})();
const noteSvg = painted("note","bl-oil-note",16,22) || `<svg viewBox="0 0 16 22" aria-hidden="true" focusable="false"><ellipse cx="5.6" cy="17.4" rx="4.4" ry="3.2" transform="rotate(-22 5.6 17.4)" fill="#f6dc98"/><path d="M9.6 16.6V2.4C11.6 4.6 14.6 5.6 14.4 9.6" fill="none" stroke="#f6dc98" stroke-width="1.3" stroke-linecap="round"/></svg>`;
// 音叉（銀、線刻，不描金）
const forkSvg = painted("fork","bl-oil-fork",24,64) || `<svg viewBox="0 0 24 64" aria-hidden="true" focusable="false"><path d="M7 2V30C7 36 9.6 39 12 39C14.4 39 17 36 17 30V2" fill="none" stroke="#2a2a30" stroke-opacity=".55" stroke-width="4.6" stroke-linecap="round"/><path d="M7 2V30C7 36 9.6 39 12 39C14.4 39 17 36 17 30V2" fill="none" stroke="#e4e7ee" stroke-width="3" stroke-linecap="round"/><path d="M6.4 3V29" stroke="#fff" stroke-opacity=".8" stroke-width=".7"/><path d="M12 39V58" stroke="#2a2a30" stroke-opacity=".55" stroke-width="4.4" stroke-linecap="round"/><path d="M12 39V58" stroke="#d3d7e0" stroke-width="2.8" stroke-linecap="round"/><ellipse cx="12" cy="59.6" rx="3.4" ry="2.2" fill="#c9cdd6" stroke="#2a2a30" stroke-opacity=".5" stroke-width=".6"/></svg>`;
// 傳說身後的光芒（200×200，細長的描金光芒，長短相間）
const raysSvg = (() => {
  let d = "", e = "";
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2, long = i % 2 === 0, r0 = 26, r1 = long ? 98 : 72, w = long ? 0.035 : 0.022;
    const p = (r, aa) => `${f1(100 + r * Math.cos(aa))} ${f1(100 + r * Math.sin(aa))}`;
    (long ? (d += `M${p(r0, a - w)}L${p(r1, a)}L${p(r0, a + w)}Z`) : (e += `M${p(r0, a - w)}L${p(r1, a)}L${p(r0, a + w)}Z`));
  }
  return `<svg viewBox="0 0 200 200" aria-hidden="true" focusable="false"><defs><radialGradient id="bl-mt-rayG" cx=".5" cy=".5" r=".5"><stop offset=".2" stop-color="#fff6dc" stop-opacity=".95"/><stop offset=".6" stop-color="#f3d690" stop-opacity=".55"/><stop offset="1" stop-color="#e9c46e" stop-opacity="0"/></radialGradient></defs><path d="${d}" fill="url(#bl-mt-rayG)"/><path d="${e}" fill="url(#bl-mt-rayG)" opacity=".7"/></svg>`;
})();
// 傳說逃走時留下的：一根金羽（26×52）、一片金鱗（36×40）
const featherRelic = `<svg viewBox="0 0 26 52" aria-hidden="true" focusable="false"><path d="M13 1.5C20.6 9 22.4 22 16.4 38L13.6 49L11.6 38C5 23 5.6 9 13 1.5Z" fill="url(#bl-giltA)" stroke="#5a3a0c" stroke-width=".7"/>
<path d="M13.2 2.5C13.8 18 13.8 34 13 50.5" fill="none" stroke="#fff6dc" stroke-width="1"/><path d="M13.4 8L18 5.4M13.5 12.6L19.4 9.6M13.6 17.2L20.2 14.4M13.6 21.8L20.2 19.4M13.6 26.4L19.6 24.4M13.5 31L18.4 29.6M13.4 35.6L16.6 35M13.2 9L8.4 6.6M13.2 13.6L7 11M13.2 18.2L6.2 16.2M13.2 22.8L6 21.4M13.2 27.4L6.6 26.6M13.1 32L8 31.8" stroke="#6f420c" stroke-opacity=".55" stroke-width=".5"/></svg>`;
const scaleRelic = `<svg viewBox="0 0 36 40" aria-hidden="true" focusable="false"><path d="M18 2C28 4.6 34 12 33 22C32 31 25 37 18 38.6C11 37 4 31 3 22C2 12 8 4.6 18 2Z" fill="url(#bl-giltA)" stroke="#5a3a0c" stroke-width=".7"/>
<path d="M18 7C25 9 29 14 28.6 21M18 12C22.6 13.4 25 17 24.6 21.6M18 7C11 9 7 14 7.4 21M18 12C13.4 13.4 11 17 11.4 21.6" fill="none" stroke="#6f420c" stroke-opacity=".5" stroke-width=".6"/><path d="M9 6.6C12 4.4 15 3.6 18 3.4" fill="none" stroke="#fff6dc" stroke-opacity=".85" stroke-width="1.1" stroke-linecap="round"/><circle cx="18" cy="27" r="2.2" fill="#fff6dc" opacity=".7"/></svg>`;
// 曲目牌（個體卡上方、跟異色與形態的小金牌同一排）：今日曲目招來的＝描金牌＋一個音符；音叉一線＝素色紙牌＋一支音叉
const noteGlyph = painted("note","bl-mt-tg",10,14) || `<svg class="bl-mt-tg" viewBox="0 0 10 14" aria-hidden="true"><ellipse cx="3.6" cy="11" rx="2.8" ry="2" transform="rotate(-22 3.6 11)" fill="currentColor"/><path d="M6.1 10.4V1.4C7.4 2.8 9.2 3.4 9 6" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round"/></svg>`;
const forkGlyph = painted("fork","bl-mt-tg",10,14) || `<svg class="bl-mt-tg" viewBox="0 0 10 14" aria-hidden="true"><path d="M3 1V7C3 8.6 4 9.4 5 9.4C6 9.4 7 8.6 7 7V1M5 9.4V13" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/></svg>`;
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// 曲名：tune.title 是報紙文章的標題（不是曲名）。標題裡有《…》就只放那一段（含書名號）；沒有就放作曲家的中文名（鍵對不上才用首字大寫的鍵）
const COMP_ZH = { beethoven: "貝多芬", vivaldi: "韋瓦第", mozart: "莫札特", "saint-saens": "聖桑", chopin: "蕭邦", prokofiev: "普羅高菲夫", debussy: "德布西", mendelssohn: "孟德爾頌", mussorgsky: "穆索斯基", handel: "韓德爾", stravinsky: "史特拉汶斯基", haydn: "海頓", "strauss-r": "理查・史特勞斯", "strauss-op": "理查・史特勞斯", "strauss-vier": "理查・史特勞斯", "strauss-ii": "小約翰・史特勞斯", "vaughan-williams": "佛漢・威廉斯", mahler: "馬勒", rossini: "羅西尼", bizet: "比才", dvorak: "德弗札克", satie: "薩替", wagner: "華格納", smetana: "史麥塔納", schubert: "舒伯特", grieg: "葛利格", puccini: "普契尼", elgar: "艾爾加", sibelius: "西貝流士", holst: "霍爾斯特", bach: "巴赫", paganini: "帕格尼尼", liszt: "李斯特", orff: "奧福", ravel: "拉威爾", tchaikovsky: "柴可夫斯基", barber: "巴伯", brahms: "布拉姆斯", bruckner: "布魯克納", schumann: "舒曼", rachmaninoff: "拉赫曼尼諾夫", shostakovich: "蕭士塔高維奇", verdi: "威爾第",
  anderson: "安德森", delibes: "德利伯", gluck: "葛路克", gruber: "格魯伯", hummel: "胡麥爾", humperdinck: "洪佩爾丁克", janacek: "楊納傑克", messiaen: "梅湘", poulenc: "浦朗克", "rimsky-korsakov": "林姆斯基-高沙可夫", weber: "韋伯" }; // 2026-12-15（500 種）多的十一位
const tuneTitle = (tune) => {
  const m = String(tune?.title || "").match(/《[^》]+》/);
  let s = m ? m[0] : "";
  if (!s) {
    const k = String(tune?.comp || String(tune?.key || "").replace(/^music:/, "").split(/[-_:]/)[0] || "");
    s = COMP_ZH[k] || (k ? k[0].toUpperCase() + k.slice(1) : "");
  }
  return s.length > 15 ? `${s.slice(0, 14)}…` : s;
};

// ——— 頁面 ———
export function openMeet(uid, { onClose } = {}) {
  const root = document.createElement("section");
  root.className = "bl-try bl-meet is-boot is-boot-fx";
  root.dataset.style = "kupfer";
  root.dataset.phase = "load";
  root.setAttribute("aria-label", "百靈誌・遭遇");
  const cellHtml = RADAR.cells.map((x, i) => `<div class="bl-cell" data-i="${i}" style="left:${x}px;top:${RADAR.cy}px;width:${RADAR.cs}px;height:${RADAR.cs}px"><div class="bl-cell-in"><img class="bl-cell-paper" alt=""></div>${cellGlass}<i class="bl-mt-cellglow"></i></div>`).join("");
  const slotHtml = (item, cls, label, x, y, w, h, svg, halo) => `<div class="bl-slot ${cls}" data-item="${item}" role="button" aria-label="${label}" style="left:${x - w / 2}px;top:${y - h / 2}px;width:${w}px;height:${h}px">${halo ? '<i class="bl-halo"></i>' : ""}<div class="bl-fly"><div class="bl-bob"><div class="bl-shake">${svg}</div></div></div></div>`;
  root.innerHTML = rid(`${defsSvg()}${moreDefs}
<div class="bl-desk" style="background-image:url('${WOOD}')"></div><div class="bl-lamp"></div>
<div class="bl-stage"><div class="bl-world">
  <div class="bl-scope" style="left:${SCOPE.x}px;top:${SCOPE.y}px;width:${SCOPE.d}px;height:${SCOPE.d}px">
    <div class="bl-lens" style="left:${LENS.x - SCOPE.x}px;top:${LENS.y - SCOPE.y}px;width:${SCOPE.lens}px;height:${SCOPE.lens}px">
      <div class="bl-scene">
        <img class="bl-s-bg bl-mt-bg" alt="">
        <div class="bl-cr" aria-hidden="true"><div class="bl-cr-move"><div class="bl-cr-gait"></div></div></div>
        <div class="bl-mossw"><div class="bl-moss-a"><div class="bl-moss-b"><img class="bl-mt-moss" alt=""></div></div></div>
        <div class="bl-mt-air"></div>
        <div class="bl-mt-sky"></div>
        <div class="bl-mt-fogl"></div>
        <div class="bl-mt-wet"></div>
        <div class="bl-ring" aria-hidden="true"><div class="bl-ring-pulse"><div class="bl-ring-glow">${ringGlowSvg}</div><div class="bl-ring-wob">${ringSvg()}</div></div></div>
        <i class="bl-ripple" aria-hidden="true"></i><i class="bl-ripple" aria-hidden="true"></i>
      </div>
      ${glassSvg()}
    </div>
    ${bezelSvg()}
    <div class="bl-flow">${flowSvg}</div>
  </div>
  <div class="bl-mt-np"><div class="bl-mt-np-face"><i class="bl-mt-np-sh" aria-hidden="true"></i><i class="bl-mt-np-bg" aria-hidden="true"><svg viewBox="0 0 180 36" preserveAspectRatio="none" aria-hidden="true">${paintedImage("plaque",-3,-19,186,74,"stretch")}</svg></i><b class="bl-mt-np-zh"></b><span class="bl-mt-np-rar"></span><span class="bl-mt-np-shiny" hidden><i class="bl-mt-sw"></i>異色</span><span class="bl-mt-np-new" hidden>新</span></div></div>
  <div class="bl-radar" style="left:${RADAR.x}px;top:${RADAR.y}px;width:${RADAR.w}px;height:${RADAR.h}px" aria-hidden="true">
    ${radarSvg()}${cellHtml}<div class="bl-mt-gauge" data-g="0" hidden></div><div class="bl-mt-gauge" data-g="1" hidden></div>
    <b class="bl-mt-rt" hidden>這條進化線</b>${RADAR.cells.map((x, i) => `<div class="bl-mt-cn" data-i="${i}" style="left:${x + RADAR.cs / 2}px;top:${CN_Y}px" hidden><span class="bl-mt-cn-in"><span class="bl-mt-cn-t"></span></span></div>`).join("")}
  </div>
  <div class="bl-tray">
    <div class="bl-tray-bed" style="left:31px;top:${SLOT_C.y - 30}px">${traySvg()}</div>
    <button type="button" class="bl-vial" aria-label="雨露花蜜" style="left:${68 - 28}px;top:${SLOT_C.y - 50}px"><span class="bl-vial-in">${vialSvg()}</span></button>
    ${slotHtml("gold", "bl-slot-gold", "金笛秘印", GOLD_AT.x, GOLD_AT.y, 60, 60, fluteSvg(), true)}
    ${slotHtml("bronze", "bl-slot-bell", "黃銅鈴", SLOT_C.x, SLOT_C.y - 2, 90, 120, bellSvg() + bellSheenSvg, false)}
    <div class="bl-holder" style="left:${SLOT_S.x - 40}px;top:${SLOT_S.y - 32}px">${holderSvg()}</div>
    ${slotHtml("silver", "bl-slot-silver", "銀響環", SLOT_S.x, SLOT_S.y, 64, 64, silverSvg(), true)}
    ${["nectar", "gold", "bronze", "silver"].map((it) => `<div class="bl-mt-il" data-it="${it}" style="top:${IL_Y}px" hidden><span class="bl-mt-il-t"></span></div>`).join("")}
  </div>
  <div class="bl-fx" aria-hidden="true"><div class="bl-seal"><div class="bl-laurel">${laurelSvg()}</div><div class="bl-mt-sealin"></div></div></div>
  <div class="bl-mt-say" role="status" aria-live="polite" style="top:${SAY_Y}px"><div class="bl-mt-say-in"><i class="bl-mt-say-tail is-l" aria-hidden="true"></i><i class="bl-mt-say-tail is-r" aria-hidden="true"></i><span class="bl-mt-say-band"><span class="bl-mt-say-t"></span></span></div></div>
  <div class="bl-page" hidden>
    <div class="bl-veil"></div>
    <div class="bl-sheet">
      <img class="bl-paper" alt="">
      <div class="bl-pg">
        <div class="bl-plate"></div>
        <div class="bl-mt-tags"></div>
        <div class="bl-cap"><p class="bl-mt-lenp"><b>身長</b><span class="bl-mt-len"></span></p><p><b>脾氣</b><span class="bl-temper"></span></p></div>
        <div class="bl-pm"></div>
        <div class="bl-pseal"><div class="bl-laurel">${laurelSvg()}</div><div class="bl-mt-sealin"></div></div>
        <div class="bl-ttl"><h2 class="bl-zh"></h2><p class="bl-de"></p><p class="bl-la"></p><p class="bl-fam"><span class="bl-mt-fz"></span><span class="bl-dot">·</span><span class="bl-famde"></span><span class="bl-rar"></span></p></div>
        <p class="bl-src"></p>
        <div class="bl-next"></div>
        <div class="bl-mt-nextu"></div>
      </div>
    </div>
    <button type="button" class="bl-again" aria-label="收好" style="width:${AGAIN.w}px;height:${AGAIN.h}px;margin-left:${-AGAIN.w / 2}px">${plaqueSvg("收好", AGAIN.w, AGAIN.h)}</button>
  </div>
</div></div>
<div class="bl-top"><button type="button" class="bl-x" aria-label="關閉">${closeSvg}</button></div>
<label class="bl-hap" aria-hidden="true"><input type="checkbox" switch tabindex="-1"></label>
<i class="bl-probe" aria-hidden="true"></i>`);

  const $ = (s) => root.querySelector(s), $$ = (s) => [...root.querySelectorAll(s)];
  const stage = $(".bl-stage"), world = $(".bl-world"), scene = $(".bl-scene"), bg = $(".bl-mt-bg"), wet = $(".bl-mt-wet"), air = $(".bl-mt-air"), skyEl = $(".bl-mt-sky"), fogL = $(".bl-mt-fogl");
  const cr = $(".bl-cr"), move = $(".bl-cr-move"), gait = $(".bl-cr-gait");
  const ring = $(".bl-ring"), pulse = $(".bl-ring-pulse"), glow = $(".bl-ring-glow");
  const mossw = $(".bl-mossw"), mossImg = $(".bl-mt-moss");
  const radar = $(".bl-radar"), cells = $$(".bl-cell"), gauges = $$(".bl-mt-gauge");
  const tray = $(".bl-tray"), vial = $(".bl-vial"), liq = $(".bl-liq");
  const slots = { bronze: $(".bl-slot-bell"), silver: $(".bl-slot-silver"), gold: $(".bl-slot-gold") };
  const fxl = $(".bl-fx"), seal = $(".bl-seal"), page = $(".bl-page"), sheet = $(".bl-sheet"), veil = $(".bl-veil"), keepBtn = $(".bl-again");
  const ripples = $$(".bl-ripple");
  const npWrap = $(".bl-mt-np"), np = $(".bl-mt-np-face");
  const sayIn = $(".bl-mt-say-in"), sayBand = $(".bl-mt-say-band"), sayT = $(".bl-mt-say-t");
  const ils = Object.fromEntries($$(".bl-mt-il").map((e) => [e.dataset.it, e])), cns = $$(".bl-mt-cn"), rtl = $(".bl-mt-rt");
  // 聲音：觀測鏡點下去那一下 prime() 叫醒的那一組（10 秒內）就接手用，不然自己開一組（第一次碰畫面才醒）
  const pr = primed && Date.now() - primed.at < 10000 ? primed : null;
  if (primed && !pr) { try { primed.audio.close(); primed.voice.close(); } catch { /* ignore */ } }
  primed = null;
  const audio = pr ? pr.audio : makeAudio(), voice = pr ? pr.voice : makeVoice(), buzz = makeHaptic($(".bl-hap"));
  // 學會（society.js）：先開始載，遭遇結束時要用；載不到就跳過
  let soMod = null;
  const soP = import("./society.js").then((mod) => { soMod = mod; return mod; }).catch(() => null);
  const buzzLater = () => { try { if (typeof navigator.vibrate === "function") { if (canVibrate()) navigator.vibrate(10); } else buzz(); } catch { /* ignore */ } };

  // 計時器、畫格、動畫都登記起來，關掉時一次拆光
  let dead = false;
  const timers = new Set(), frames = new Set(), anims = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); if (!dead) fn(); }, ms); timers.add(id); return id; };
  const wait = (ms) => new Promise((res) => later(res, RM ? Math.min(ms, 120) : ms));
  const pause = (ms) => new Promise((res) => later(res, ms)); // 讓人讀字的停頓：減少動態時也不縮短
  const raf = (fn) => { const id = requestAnimationFrame((t) => { frames.delete(id); if (!dead) fn(t); }); frames.add(id); return id; };
  const stopAnims = (el) => { try { el.getAnimations().forEach((x) => x.cancel()); } catch { /* 沒有 getAnimations：照疊 */ } };
  // 動畫跑完自己把最後一格寫進 style 再拿掉動畫（不用 commitStyles：WebKit 會寫回開始前的值）
  const KF_SKIP = new Set(["offset", "easing", "composite"]);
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
      for (const p in end) if (!KF_SKIP.has(p)) el.style[p] = String(end[p]);
      a.cancel();
    }, () => { anims.delete(a); });
  }
  const set = (el, tf, op) => { if (!el) return; if (tf != null) el.style.transform = tf; if (op != null) el.style.opacity = String(op); };
  const mk = (tag, cls) => { const el = document.createElement(tag); if (cls) el.className = cls; return el; };

  // ——— 狀態 ———
  let phase = "load";
  const setPhase = (p) => { phase = p; root.dataset.phase = p; };
  let stir = null, m = null, sp = null, info = null, R = null, hab = null, pman = null, wx = null;
  let fed = 0, fedIn = false, thrown = 0, breaks = 0, active = "bronze", outcome = null, finished = false, lastR = null;
  let meetFx = [], fxAll = []; // fxAll＝給 onClose 的（見檔頭）
  let parts = {}, headPart = null, lidsPart = null, a = 1, geo = null;
  let lineIds = [null, null, null], ci = 1, cellInfo = [null, null, null];
  let have = { nectar: 0, silver: 0, gold: 0 };
  // 認不認得（G.dex 的 seen／got）：在 G.meet 之前拍下來（meet 一叫就記「遇見」）；沒認得過＝名牌寫？？？，收到那一下翻成真名（named）
  let known0 = false, named = false;

  // 隨行有同族的安撫（三、12）：一開始就少一級緊張（收服 ×1.2 在 world.js 算）
  const calmed = () => { try { return stir && typeof G.soothed === "function" && G.soothed(stir.id) ? 1 : 0; } catch { return 0; } };
  const tension = () => Math.max(0, Math.min(2, (TENSE[stir?.tier] ?? 1) - calmed() - fed + breaks));
  const ringState = (st) => { ring.classList.remove("is-wild", "is-tight", "is-calm"); if (st) ring.classList.add(`is-${st}`); };
  const nectarMax = () => Math.min(R?.catch?.nectarMax ?? 2, have.nectar);
  // 收服機率（world.js 的純函式）：只拿來決定環的亮度
  const chance = (timed) => { try { return catchProbability(G.world(), { tier: stir.tier, item: active, nectar: fedIn ? m?.nectar ?? fed : Math.min(fed, nectarMax()), timing: !!timed, meetIdx: m ? m.meetIdx : null }); } catch { return 0.4; } };
  const glowLevel = () => 0.3 + 0.6 * chance(false);

  // ——— 版面：舞台縮放（照試玩頁）———
  let k = 1;
  function fit() {
    const st = parseFloat(getComputedStyle(stage).top) || 0;
    const sb = $(".bl-probe").getBoundingClientRect().height || 0;
    const vw = root.clientWidth || innerWidth, vh = root.clientHeight || innerHeight;
    k = Math.min(1, vw / 402, (vh - st - sb) / NEED_H);
    stage.style.transform = `translateX(-50%) scale(${k})`;
    stage.style.height = `${(vh - st) / k}px`;
    const up = st / k, full = vh / k;
    page.style.top = `${f1(-up)}px`; page.style.height = `${f1(full)}px`;
    sheet.style.top = `${f1(up + SHEET.y)}px`;
    keepBtn.style.top = `${f1(up + AGAIN.y)}px`;
  }

  // ——— 生靈：art.js layers() 疊成骨架；跟著誰轉（follow）就放進那一層裡 ———
  function buildCreature() {
    gait.textContent = "";
    parts = {}; headPart = null; lidsPart = null;
    if (!info.views.length) return []; // 還沒有圖（art.js 留白）：舞台上不放東西、不掛骨架，也就不播呼吸、甩尾、回頭
    const want = { shiny: stir.shiny || undefined, form: stir.form || undefined };
    const ly = artLayers(info, want).filter((L) => L.url);
    // 要異色、分層卻沒有異色（舊格式）→ 整張典藏異色，整隻動
    const wholeOnly = !ly.length || (stir.shiny && info.shiny.includes(stir.shiny) && info.format !== "stack");
    if (wholeOnly) {
      const el = artEl(info, { view: "plate", shiny: stir.shiny || undefined, form: stir.form || undefined });
      const outer = mk("div", "bl-mt-ly"), inner = mk("div", "bl-mt-in");
      outer.dataset.kind = "whole"; inner.append(el); outer.append(inner); gait.append(outer);
      parts.__whole = { outer, inner, kind: "whole", pivot: null, el };
      return [el];
    }
    for (const L of ly) {
      const outer = mk("div", "bl-mt-ly"), inner = mk("div", "bl-mt-in"), img = mk("img");
      img.alt = ""; img.decoding = "async"; img.draggable = false; img.src = L.url;
      outer.dataset.kind = kindOf(L.name); outer.dataset.name = L.name;
      if (L.clip) { img.style.clipPath = L.clip; img.style.webkitClipPath = L.clip; }
      inner.append(img); outer.append(inner);
      parts[L.name] = { outer, inner, img, kind: outer.dataset.kind, pivot: L.pivot, follow: L.follow, idx: ly.indexOf(L) };
    }
    const cyc = (n) => { let x = parts[n].follow, i = 0; while (x && parts[x] && i++ < 8) { if (x === n) return true; x = parts[x].follow; } return false; };
    for (const L of ly) {
      const p = parts[L.name], par = L.follow && parts[L.follow];
      if (par && par !== p && !cyc(L.name)) {
        if (p.idx < par.idx) par.inner.insertBefore(p.outer, par.img); else par.inner.append(p.outer);
      } else gait.append(p.outer);
    }
    headPart = Object.values(parts).find((p) => p.kind === "head") || null;
    lidsPart = Object.values(parts).find((p) => p.kind === "lids") || null;
    return Object.values(parts).map((p) => p.img);
  }

  // ——— 雷達：這條進化線的三格（沒有線＝中間一格是牠）；格子之間是靈露 ———
  function lineOf(id) {
    const d0 = G.dex(id);
    if (!d0 || !d0.line) return [id];
    let first = id, g = 0;
    while (g++ < 3) { const p = G.dex(first)?.prev; if (!p) break; first = p; }
    const out = [first]; let x = first; g = 0;
    while (g++ < 3) { const n = G.dex(x)?.next; if (!n) break; out.push(n); x = n; }
    return out.slice(0, 3);
  }
  async function buildRadar() {
    const L = lineOf(stir.id);
    lineIds = L.length > 1 ? [L[0] || null, L[1] || null, L[2] || null] : [null, stir.id, null];
    ci = Math.max(0, lineIds.indexOf(stir.id));
    cellInfo = await Promise.all(lineIds.map((x) => (!x ? null : x === stir.id ? info : artInfo(x))));
    const els = [];
    cells.forEach((cell, i) => {
      const x = lineIds[i], inn = cell.querySelector(".bl-cell-in");
      if (!x || !cellInfo[i]) return;
      if (i === ci && stir.isNew) {
        const pl = artEl(cellInfo[i], { view: "engraving", alt: sp?.zh || "" }); pl.classList.add("bl-cell-plate");
        const gl = artEl(cellInfo[i], { view: "silhouette" }); gl.classList.add("bl-cell-glow");
        const sil = artEl(cellInfo[i], { view: "silhouette" }); sil.classList.add("bl-cell-sil");
        inn.append(pl, gl, sil); els.push(pl, gl, sil);
      } else {
        const el = artEl(cellInfo[i], { view: G.dex(x)?.view || "silhouette" }); el.classList.add("bl-mt-cellart");
        inn.append(el); els.push(el);
      }
    });
    return els;
  }
  // 兩格之間的水滴：左邊那一階收到了、右邊那一階還沒有＝靈露往這裡存（n 滴亮、還差的是空框）
  function gaugeFor(g) {
    const l = lineIds[g], r = lineIds[g + 1];
    if (!l || !r) return null;
    const dl = G.dex(l), dr = G.dex(r);
    if (!dl || !dr || !dl.got || dr.got || !dl.need) return null;
    return { n: dl.drops || 0, need: dl.need, ready: !!dl.evolveTo };
  }
  function drawGauge(g, st, extraOff) {
    const el = gauges[g];
    if (!st) { el.hidden = true; el.textContent = ""; return; }
    el.hidden = false; el.textContent = "";
    el.classList.toggle("is-ready", !!st.ready);
    const gx = RADAR.cells[g] + RADAR.cs + (RADAR.cells[g + 1] - RADAR.cells[g] - RADAR.cs) / 2;
    const H = st.need * 8 + (st.need - 1) * 2;
    el.style.cssText = `left:${f1(gx - 4)}px;top:${RADAR.cy}px;height:${RADAR.cs}px`;
    for (let i = 0; i < st.need; i++) {
      const on = i < Math.min(st.n, st.need) && !(extraOff && i === st.n - 1);
      const d = mk("i", "bl-mt-dp");
      d.innerHTML = rid(dropSvg(false)) + `<span class="bl-mt-dpon">${rid(dropSvg(true))}</span>`;
      d.style.top = `${f1((RADAR.cs + H) / 2 - 8 - i * 10)}px`; // 從下往上存
      set(d.querySelector(".bl-mt-dpon"), null, on ? 1 : 0);
      el.append(d);
    }
    const dl = mk("b", "bl-mt-dl"); dl.style.top = `${DL_Y - RADAR.cy}px`; // 社長 12-11 勾選：水滴上方寫「靈露 n／need」（放在水滴後面，dropIn 照 children 數水滴）
    dl.textContent = dlText(Math.min(st.n, st.need) - (extraOff ? 1 : 0), st.need); // 拋中那一滴還在飛：先少寫一滴，落下那一下補上（dropIn）
    el.append(dl);
  }
  const dropAt = (g, i, need) => { const gx = RADAR.cells[g] + RADAR.cs + (RADAR.cells[g + 1] - RADAR.cells[g] - RADAR.cs) / 2; const H = need * 8 + (need - 1) * 2; return { x: RADAR.x + gx, y: RADAR.y + RADAR.cy + (RADAR.cs + H) / 2 - 8 - i * 10 + 4 }; };
  const cellAt = (i) => ({ x: RADAR.x + RADAR.cells[i] + RADAR.cs / 2, y: RADAR.y + RADAR.cy + RADAR.cs / 2 });

  // ——— 版面：鏡片裡的場景座標、生靈與草叢的位置、雷達格、圖鑑紙（照試玩頁的算法） ———
  function layout() {
    const L = SCOPE.lens, svb = hab.viewBox, s = L / Math.max(svb[0], svb[1]);
    const ox = (L - svb[0] * s) / 2, oy = (L - svb[1] * s) / 2;
    scene.style.cssText = `left:${ox}px;top:${oy}px;width:${svb[0] * s}px;height:${svb[1] * s}px`;
    const P = (x, y) => [x * s, y * s];
    const cvb = info.viewBox, bb = info.bbox;
    const sg = hab.stage, okStage = sg && [sg.x, sg.y, sg.w].every(Number.isFinite);
    let a0, left, top;
    if (okStage) { a0 = (sg.w * s) / cvb[0]; left = sg.x * s; top = sg.y * s; }
    else {
      const stand = pick(hab.stand, 4) || [170, 760, 760, 880];
      const [sx0, sy0] = P(stand[0], stand[1]), [sx1, sy1] = P(stand[2], stand[3]);
      a0 = ((sx1 - sx0) * 1.08) / (bb[2] - bb[0]);
      left = (sx0 + sx1) / 2 - ((bb[0] + bb[2]) / 2) * a0; top = sy1 + (sy1 - sy0) * 0.05 - bb[3] * a0;
    }
    // 巨型／掌心：以外框底邊中點為準放大縮小
    const kz = SIZE_K[stir.size] || 1, bx = left + ((bb[0] + bb[2]) / 2) * a0, by = top + bb[3] * a0;
    a = a0 * kz; left = bx - ((bb[0] + bb[2]) / 2) * a; top = by - bb[3] * a;
    cr.style.cssText = `left:${f1(left)}px;top:${f1(top)}px;width:${f1(cvb[0] * a)}px;height:${f1(cvb[1] * a)}px`;
    const ctr = [(bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2];
    for (const p of Object.values(parts)) { const pv = p.pivot || ctr, o = `${f1(pv[0] * a)}px ${f1(pv[1] * a)}px`; p.outer.style.transformOrigin = o; p.inner.style.transformOrigin = o; }
    gait.style.transformOrigin = `${f1(ctr[0] * a)}px ${f1(bb[3] * a)}px`;
    // 草叢：新格式 moss {pivot, bbox}；舊格式 moss 是外框陣列、mossBase 是根部
    const mo = hab.mossGeo && !Array.isArray(hab.mossGeo) ? hab.mossGeo : {};
    const mossBox = pick(mo.bbox, 4) || pick(hab.mossGeo, 4) || [828, 820, 1044, 914];
    const mossBase = pick(mo.pivot, 2) || pick(hab.mossBase, 2) || [(mossBox[0] + mossBox[2]) / 2, mossBox[3] - 30];
    const [mx0, my0] = P(mossBox[0], mossBox[1]), [mx1] = P(mossBox[2], mossBox[3]), [mbx, mby] = P(mossBase[0], mossBase[1]);
    mossw.style.transformOrigin = `${f1(mbx)}px ${f1(mby)}px`;
    // 共鳴環：圍著身體外框的中心
    const bcx = left + ctr[0] * a, bcy = top + ctr[1] * a, rd = Math.min((bb[2] - bb[0]) * a * 1.12, L * 0.94);
    Object.assign(ring.style, { left: `${f1(bcx - rd / 2)}px`, top: `${f1(bcy - rd / 2)}px`, width: `${f1(rd)}px`, height: `${f1(rd)}px` });
    const eye = pick(info.manifest?.eye, 2) || (headPart && headPart.pivot) || [bb[0] + (bb[2] - bb[0]) * 0.15, ctr[1]];
    const ex = left + eye[0] * a, ey = top + eye[1] * a;
    ripples.forEach((r) => { r.style.left = `${f1(ex)}px`; r.style.top = `${f1(ey)}px`; });
    // 雷達格：照外框把那一種放大到填滿那一格
    cells.forEach((cell, i) => {
      const ci2 = cellInfo[i]; if (!ci2) return;
      const b = ci2.bbox, vb = ci2.viewBox, w = RADAR.cs, sc = Math.min((w * 0.92) / (b[2] - b[0]), (w * 0.92) / (b[3] - b[1]));
      cell.querySelectorAll(".bl-cell-sil, .bl-cell-glow, .bl-cell-plate, .bl-mt-cellart").forEach((el) => {
        el.style.left = `${f1(w / 2 - ((b[0] + b[2]) / 2) * sc)}px`; el.style.top = `${f1(w / 2 - ((b[1] + b[3]) / 2) * sc)}px`;
        el.style.width = `${f1(vb[0] * sc)}px`; el.style.height = `${f1(vb[1] * sc)}px`;
      });
    });
    // 圖鑑紙：照 page manifest 的方框（creature／title／text／next）
    const pm = pman || {}, pvb = pick(pm.viewBox, 2) || [1200, 1800], ps = SHEET.w / pvb[0];
    const RB = (r, d) => { const o = r && [r.x, r.y, r.w, r.h].every(Number.isFinite) ? r : d; return { x: o.x * ps, y: o.y * ps, w: o.w * ps, h: o.h * ps }; };
    const rc = RB(pm.creature, { x: 150, y: 196, w: 900, h: 675 }), rt = RB(pm.title, { x: 190, y: 930, w: 820, h: 250 });
    const rx = RB(pm.text, { x: 190, y: 1250, w: 520, h: 380 }), rn = RB(pm.next, { x: 776, y: 1300, w: 240, h: 180 });
    const box = (el, r) => { el.style.left = `${f1(r.x)}px`; el.style.top = `${f1(r.y)}px`; el.style.width = `${f1(r.w)}px`; el.style.height = `${f1(r.h)}px`; };
    sheet.style.left = `${SHEET.x}px`; sheet.style.width = `${SHEET.w}px`; sheet.style.height = `${f1(pvb[1] * ps)}px`;
    box($(".bl-plate"), rc); box($(".bl-ttl"), rt); box($(".bl-next"), rn);
    $(".bl-next").style.setProperty("--bl-oil-next", `url("${objectURL("nextframe")}")`);
    const tags = $(".bl-mt-tags"); tags.style.left = `${f1(rc.x)}px`; tags.style.width = `${f1(rc.w)}px`; tags.style.top = `${f1(rc.y + 8)}px`;
    const fi = pick(pm.frame?.inner, 4), U = UNDER[fi ? "kupfer" : "oel"];
    if (fi) rx.h = Math.min(rx.h, (fi[3] - 62) * ps - rx.y);
    box($(".bl-src"), rx);
    const cap = $(".bl-cap"); cap.style.left = `${f1(rc.x + U.cap)}px`; cap.style.top = `${f1(rc.y + rc.h - 40)}px`;
    const pmk = $(".bl-pm"); pmk.style.left = `${f1(rc.x + rc.w + U.pm[0])}px`; pmk.style.top = `${f1(rc.y + rc.h + U.pm[1])}px`;
    const psl = $(".bl-pseal"); psl.style.left = `${f1(rc.x + U.seal - 25)}px`; psl.style.top = `${f1(rc.y + rc.h - 16 - 25)}px`;
    const nf = pm.next?.frame, nu = $(".bl-mt-nextu");
    nu.style.left = `${f1(nf && Number.isFinite(nf.cx) ? nf.cx * ps : rn.x + rn.w / 2)}px`;
    nu.style.top = `${f1(nf && Number.isFinite(nf.cy + nf.ry) ? (nf.cy + nf.ry) * ps + 5 : rn.y + rn.h + 6)}px`;
    const tc = pm.textColor || {};
    sheet.style.setProperty("--bl-ink-t", tc.title || pm.ink || "#24170b");
    sheet.style.setProperty("--bl-ink-b", tc.body || pm.ink || "#3d2c1c");
    // 雷達格的底紙：取頁面上生靈那一框的紙
    const sc2 = RADAR.cs / (rc.h / ps);
    root.querySelectorAll(".bl-cell-paper").forEach((img) => { img.style.cssText = `left:${f1(RADAR.cs / 2 - (rc.x / ps + rc.w / ps / 2) * sc2)}px;top:${f1(RADAR.cs / 2 - (rc.y / ps + rc.h / ps / 2) * sc2)}px;width:${f1(pvb[0] * sc2)}px;height:${f1(pvb[1] * sc2)}px`; });
    // 舞台座標（拋鈴、金線、花蜜滴用）
    const sceneX = LENS.x + ox, sceneY = LENS.y + oy;
    const ph = headPart?.pivot || [bb[0] + (bb[2] - bb[0]) * 0.25, ctr[1]];
    const hx = left + ph[0] * a;
    geo = {
      body: { x: sceneX + bcx, y: sceneY + bcy, w: (bb[2] - bb[0]) * a, h: (bb[3] - bb[1]) * a },
      sb: { x: bcx, y: bcy, w: (bb[2] - bb[0]) * a, h: (bb[3] - bb[1]) * a, top, foot: by }, // 同一個身體，鏡片裡場景的座標（三、11 的光柱、五線譜圈用）
      head: { x: sceneX + hx - (bb[2] - bb[0]) * a * 0.12, y: sceneY + top + ph[1] * a },
      from: hab.moss ? { x: (mx0 + mx1) / 2 - hx, y: 0 } : { x: 46, y: 6 }, // 從草叢後面出來（沒有草叢就從旁邊走進來）
      hover: { x: HOVER.x - (sceneX + bcx), y: HOVER.y - (sceneY + bcy) },
      mossTop: { x: sceneX + (mx0 + mx1) / 2, y: sceneY + my0 },
    };
  }
  // 圖鑑紙的字放不下就縮一點（照試玩頁）
  function fitText() {
    const src = $(".bl-src"), ttl = $(".bl-ttl"), de = $(".bl-de");
    let f = 12; src.style.fontSize = `${f}px`;
    while (f > 10 && src.scrollHeight > src.clientHeight + 1) { f -= 0.25; src.style.fontSize = `${f}px`; }
    de.style.fontSize = ""; const wDe = ttl.clientWidth * 0.98;
    f = 13; de.style.fontSize = `${f}px`; while (f > 10.5 && de.offsetWidth > wDe + 0.5) { f -= 0.25; de.style.fontSize = `${f}px`; }
  }

  // ——— 托盤：手上有的才擺；中間那格是手上拿的 ———
  const slotTf = (it, act) => {
    if (it === "bronze") return act === "bronze" ? "translate(0px, 0px) scale(1)" : `translate(${BELL_SIDE.x - SLOT_C.x}px, ${BELL_SIDE.y - SLOT_C.y}px) scale(.5)`;
    const home = it === "silver" ? SLOT_S : GOLD_AT;
    return act === it ? `translate(${SLOT_C.x - home.x}px, ${SLOT_C.y - home.y - 6}px) scale(${ITEM_K[it]})` : "translate(0px, 0px) scale(1)";
  };
  const owns = (it) => it === "bronze" || (have[it] || 0) > 0;
  function placeItems() {
    for (const [it, el] of Object.entries(slots)) {
      el.hidden = !owns(it);
      el.classList.toggle("is-active", it === active);
      set(el, slotTf(it, active), null);
    }
    drawItemLabels(false);
  }
  function liqLevel() {
    const rem = thrown > 0 || fedIn ? have.nectar : have.nectar - fed;
    return rem >= 2 ? 1 : rem === 1 ? 0.62 : rem > 0 ? 0.62 : 0.18;
  }
  function vialState() { vial.classList.toggle("is-empty", have.nectar - fed <= 0 || fed >= nectarMax() || thrown > 0 || fedIn); }
  // 撒了的花蜜算帳（見檔頭）：重開一次遭遇，world.js 在 meet 那一刻扣掉、算進收服率；只做一次
  function commitNectar() {
    if (fedIn || thrown > 0 || fed <= 0 || outcome || !m) return;
    fedIn = true;
    try {
      G.leave(uid);
      const m2 = G.meet(uid, { nectar: fed });
      if (m2) { m = m2; meetFx = [...(m2.fx || [])]; fxAll = [...meetFx]; have = { ...have, ...G.items() }; }
    } catch { /* 存檔層出錯就照原本那次遭遇 */ }
  }

  // ——— 活著：眨眼、草叢亂晃 ———
  function blinkLoop() {
    later(() => {
      if (lidsPart && root.classList.contains("is-up") && phase !== "busy") { set(lidsPart.outer, null, 1); later(() => set(lidsPart.outer, null, 0), 130); if (Math.random() < 0.25) later(() => { set(lidsPart.outer, null, 1); later(() => set(lidsPart.outer, null, 0), 110); }, 260); }
      blinkLoop();
    }, rnd(2200, 5200));
  }
  function mossLoop() {
    later(() => {
      if (phase === "ready" && !RM && hab.moss && Math.random() < 0.4) { const s = rnd(1.2, 2.4) * (Math.random() < 0.5 ? -1 : 1); play(mossw, [{ transform: "rotate(0deg)" }, { transform: `rotate(${s}deg) skewX(${-s * 0.6}deg)` }, { transform: `rotate(${-s * 0.55}deg)` }, { transform: "rotate(0deg)" }], { duration: rnd(380, 620), easing: "ease-out" }); }
      mossLoop();
    }, rnd(2400, 5200));
  }

  // ——— 金粉（異色現身那刻）、金星、碎片 ———
  function goldDust(at, n = 26) {
    for (let i = 0; i < n; i++) {
      const el = mk("i", "bl-mt-dust"); fxl.append(el);
      const ang = rnd(0, Math.PI * 2), d = rnd(26, 84), ex = at.x + Math.cos(ang) * d, ey = at.y + Math.sin(ang) * d * 0.7 + rnd(10, 30), sc = rnd(0.6, 1.5);
      const tf = (x, y, s) => `translate(${f1(x - 2.5)}px, ${f1(y - 2.5)}px) scale(${s})`;
      set(el, tf(at.x, at.y, 0.3), 0);
      play(el, [{ transform: tf(at.x, at.y, 0.3), opacity: 0 }, { transform: tf(at.x + (ex - at.x) * 0.55, at.y + (ey - at.y) * 0.4 - 12, sc), opacity: 1, offset: 0.3 }, { transform: tf(ex, ey, sc * 0.5), opacity: 0 }], { duration: rnd(1100, 1800), delay: rnd(0, 260), easing: "cubic-bezier(.2,.7,.4,1)" }).then(() => el.remove());
    }
  }
  function stars(at, list = [[-40, -26, 1], [40, -16, 0.85], [2, 42, 0.7]]) {
    list.forEach(([dx, dy, s], i) => {
      const el = mk("i", "bl-star"); el.innerHTML = rid(starSvg); fxl.append(el);
      const tf = (sc, r) => `translate(${f1(at.x + dx - 30)}px, ${f1(at.y + dy - 30)}px) rotate(${r}deg) scale(${sc})`;
      set(el, tf(0, 0), 0);
      play(el, [{ transform: tf(0.1, 0), opacity: 0 }, { transform: tf(1.25 * s, 30), opacity: 1, offset: 0.35 }, { transform: tf(0.2, 60), opacity: 0 }], { duration: 820, delay: i * 95, easing: "cubic-bezier(.2,.8,.3,1)" }).then(() => el.remove());
    });
  }
  // 金線：從身上抽出來，收進懸空的鈴（照試玩頁）
  function threads(n, from, to, out) {
    for (let i = 0; i < n; i++) {
      const el = mk("i", "bl-thread"); fxl.append(el);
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
  // 一顆東西從 from 拋到 to（弧線），到了就消失
  function toss(cls, from, to, { size = 8, delay = 0, dur = 640, lift = 60, html = "" } = {}) {
    const el = mk("i", cls); if (html) el.innerHTML = html; fxl.append(el);
    const mx = (from.x + to.x) / 2 + rnd(-10, 10), my = Math.min(from.y, to.y) - lift;
    const tf = (x, y, s, r = 0) => `translate(${f1(x - size / 2)}px, ${f1(y - size / 2)}px) rotate(${r}deg) scale(${s})`;
    set(el, tf(from.x, from.y, 0.4), 0);
    return play(el, [{ transform: tf(from.x, from.y, 0.4), opacity: 0 }, { transform: tf(mx, my, 1, 90), opacity: 1, offset: 0.45 }, { transform: tf(to.x, to.y, 0.7, 180), opacity: 1, offset: 0.92 }, { transform: tf(to.x, to.y, 0.5, 200), opacity: 0 }], { duration: dur, delay, easing: "cubic-bezier(.35,.3,.55,1)" }).then(() => el.remove());
  }

  // ——— 三、11：今日曲目招來的（五線譜飄進來、繞牠一圈）、音叉一線（樸素的一聲）、傳說（光柱、光芒、鐘聲）———
  const isMusic = () => !!(stir && stir.music && !stir.fork);
  const isFork = () => !!(stir && stir.fork);
  const destined = () => !!(stir && stir.legend && meetFx.some((e) => e && e.t === "legend_meet" && e.last && e.gold));
  // 五線譜：從鏡框左外飄進來、收到牠身上（舞台座標，蓋在鏡框上：像從畫外進來）
  async function staffIn() {
    const b = geo.body, W = 340, H = 58, el = mk("i", "bl-mt-staff"); el.innerHTML = rid(staffSvg); fxl.append(el);
    const tf = (x, y, r, s) => `translate(${f1(x)}px, ${f1(y)}px) rotate(${r}deg) scale(${s})`;
    set(el, tf(-W - 10, b.y - 110, -9, 1), 0);
    voice.play("musicbox");
    await play(el, [{ transform: tf(-W - 10, b.y - 110, -9, 1), opacity: 0 }, { transform: tf(-W * 0.45, b.y - 96, -5, 1), opacity: 1, offset: 0.25 },
      { transform: tf(b.x - W * 0.78, b.y - 64, 2, 0.95), opacity: 1, offset: 0.65 }, { transform: tf(b.x - W / 2, b.y - H / 2, 8, 0.36), opacity: 0 }], { duration: 1800, easing: "cubic-bezier(.35,.45,.45,1)" });
    el.remove();
  }
  // 五線譜一圈：後半圈在牠身後、前半圈在牠身前（同一圈轉，外面壓扁成橢圓；只動 transform／opacity）
  async function orbitIn() {
    const s0 = geo.sb, R = Math.max(58, Math.min(150, Math.max(s0.w, s0.h) * 0.62)), D = R * 2, k = 0.34, half = R * k;
    const mkHalf = (back) => {
      const w = mk("div", `bl-mt-orb ${back ? "is-back" : "is-front"}`);
      w.style.cssText = `left:${f1(s0.x - R)}px;top:${f1(back ? s0.y - half - 6 : s0.y)}px;width:${f1(D)}px;height:${f1(half + 6)}px`;
      const fl = mk("div", "bl-mt-orb-flat"); fl.style.cssText = `width:${f1(D)}px;height:${f1(D)}px;top:${f1(back ? -(R - half - 6) : -R)}px;transform:scaleY(${k})`;
      const sp = mk("div", "bl-mt-orb-spin"); sp.innerHTML = rid(orbitSvg);
      fl.append(sp); w.append(fl);
      return { w, sp };
    };
    const back = mkHalf(true), front = mkHalf(false);
    scene.insertBefore(back.w, cr); cr.after(front.w);
    [back, front].forEach(({ w, sp }) => {
      set(w, "scale(1.25)", 0);
      play(w, [{ transform: "scale(1.25)", opacity: 0 }, { transform: "scale(1)", opacity: 1, offset: 0.2 }, { transform: "scale(1)", opacity: 1, offset: 0.78 }, { transform: "scale(.92)", opacity: 0 }], { duration: 2900, easing: "ease-out" });
      play(sp, [{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], { duration: 2900, easing: "cubic-bezier(.4,.1,.5,.9)" });
    });
    later(() => notesUp(), 1700);
    await wait(2950);
    back.w.remove(); front.w.remove();
  }
  function notesUp() {
    const b = geo.body;
    [[-34, 0.9], [8, 1.1], [40, 0.8], [-6, 0.7]].forEach(([dx, s], i) => {
      const el = mk("i", "bl-mt-note"); el.innerHTML = rid(noteSvg); fxl.append(el);
      const tf = (x, y, r, sc) => `translate(${f1(x - 8)}px, ${f1(y - 11)}px) rotate(${r}deg) scale(${sc})`;
      const x0 = b.x + dx, y0 = b.y - b.h * 0.3;
      set(el, tf(x0, y0, 0, 0.5 * s), 0);
      play(el, [{ transform: tf(x0, y0, -10, 0.5 * s), opacity: 0 }, { transform: tf(x0 + 6, y0 - 34, 8, s), opacity: 1, offset: 0.35 }, { transform: tf(x0 - 4, y0 - 92, -6, 0.8 * s), opacity: 0 }], { duration: 1500, delay: i * 180, easing: "ease-out" }).then(() => el.remove());
    });
  }
  // 音叉一線：一支銀音叉在牠頭上方輕敲一下，三圈聲波散開，一聲 A
  async function forkIn() {
    const b = geo.body, x = b.x + Math.min(70, b.w * 0.42), y = b.y - Math.max(40, b.h * 0.55) - 30;
    const el = mk("i", "bl-mt-fork"), inn = mk("i", "bl-mt-fork-in"); inn.innerHTML = forkSvg; el.append(inn); fxl.append(el);
    el.style.left = `${f1(x - 12)}px`; el.style.top = `${f1(y - 32)}px`;
    set(el, "translateY(-10px)", 0);
    await play(el, [{ transform: "translateY(-10px)", opacity: 0 }, { transform: "translateY(0px)", opacity: 1 }], { duration: 380, easing: "ease-out" });
    if (dead) return;
    voice.play("fork"); buzzLater();
    play(inn, [{ transform: "rotate(0deg)" }, { transform: "rotate(-3deg)" }, { transform: "rotate(2.4deg)" }, { transform: "rotate(-1.6deg)" }, { transform: "rotate(1deg)" }, { transform: "rotate(-.5deg)" }, { transform: "rotate(0deg)" }], { duration: 760, easing: "linear" });
    for (let i = 0; i < 3; i++) {
      const w = mk("i", "bl-mt-wave"); w.style.left = `${f1(x - 30)}px`; w.style.top = `${f1(y - 40)}px`; fxl.append(w);
      set(w, "scale(.2)", 0);
      play(w, [{ transform: "scale(.2)", opacity: 0.85 }, { transform: "scale(2.3)", opacity: 0 }], { duration: 1200, delay: i * 280, easing: "cubic-bezier(.2,.6,.4,1)" }).then(() => w.remove());
    }
    await wait(1500);
    await play(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 520, easing: "ease-in" });
    el.remove();
  }
  // 傳說：鏡片暗下來（牠的位置留亮）、一道光柱落下、身後一圈描金光芒；低鐘聲與合唱
  let lg = null;
  async function legendIn() {
    root.classList.add("is-legend");
    const s0 = geo.sb, L = SCOPE.lens;
    const hush = mk("i", "bl-mt-hush");
    hush.style.background = `radial-gradient(circle at ${f1(s0.x)}px ${f1(s0.y)}px, rgba(6,8,22,0) ${f1(Math.max(s0.w, s0.h) * 0.45)}px, rgba(6,8,22,.5) ${f1(Math.max(s0.w, s0.h) * 0.9)}px, rgba(6,8,22,.72) ${f1(L)}px)`;
    const bw = Math.max(60, s0.w * 0.95), beam = mk("i", "bl-mt-beam");
    beam.style.cssText = `left:${f1(s0.x - bw / 2)}px;top:${f1(-20)}px;width:${f1(bw)}px;height:${f1(s0.foot + 20)}px`;
    const rd = Math.max(s0.w, s0.h) * 2.2, rays = mk("div", "bl-mt-rays"); rays.innerHTML = rid(raysSvg);
    rays.style.cssText = `left:${f1(s0.x - rd / 2)}px;top:${f1(s0.y - rd / 2)}px;width:${f1(rd)}px;height:${f1(rd)}px`;
    scene.insertBefore(hush, root.querySelector(".bl-ring"));
    scene.insertBefore(rays, cr); scene.insertBefore(beam, cr);
    lg = { hush, beam, rays };
    set(hush, null, 0); set(beam, "scaleX(.06)", 0); set(rays, "rotate(-14deg) scale(.7)", 0);
    voice.play("pummerin"); later(() => voice.play("choir"), 520);
    play(hush, [{ opacity: 0 }, { opacity: 1 }], { duration: 900, easing: "ease-out" });
    play(beam, [{ transform: "scaleX(.06)", opacity: 0 }, { transform: "scaleX(1)", opacity: 0.95, offset: 0.55 }, { transform: "scaleX(.86)", opacity: 0.7 }], { duration: 1500, easing: "cubic-bezier(.3,.6,.3,1)" });
    play(rays, [{ transform: "rotate(-14deg) scale(.7)", opacity: 0 }, { transform: "rotate(4deg) scale(1)", opacity: 0.85 }], { duration: 2600, delay: 400, easing: "cubic-bezier(.25,.6,.3,1)" });
    await wait(850);
  }
  function legendOut() {
    if (!lg) return;
    const { hush, beam, rays } = lg; lg = null;
    play(beam, [{ opacity: 0.7, transform: "scaleX(.86)" }, { opacity: 0, transform: "scaleX(.5)" }], { duration: 1600, easing: "ease-in" }).then(() => beam.remove());
    play(rays, [{ opacity: 0.85, transform: "rotate(4deg) scale(1)" }, { opacity: 0, transform: "rotate(16deg) scale(1.08)" }], { duration: 2400, easing: "ease-in-out" }).then(() => rays.remove());
    play(hush, [{ opacity: 1 }, { opacity: 0 }], { duration: 1800, easing: "ease-in-out" }).then(() => hush.remove());
  }

  // ——— 名牌（社長 12-11 勾選）：鏡框上方一塊黃銅牌，名字＋稀有度；異色多「異色」、第一次遇到這一種多一枚「新」印 ———
  function drawPlate() {
    $(".bl-mt-np-zh").textContent = known0 || named ? sp.zh || "" : "？？？";
    $(".bl-mt-np-rar").textContent = RAR_ZH[sp.rarity] || RAR_ZH[stir.tier] || "";
    const sh = $(".bl-mt-np-shiny");
    sh.hidden = !stir.shiny;
    if (stir.shiny) sh.querySelector(".bl-mt-sw").style.background = SHINY_COLOR[stir.shiny] || "#ddd";
    $(".bl-mt-np-new").hidden = known0;
    // 太寬會碰到右上的關閉鈕（六個字的名字＋稀有＋異色＋新）：名字的字距一步步收（.2em → 0）
    const zh = $(".bl-mt-np-zh");
    for (let ls = 0.2; ; ls -= 0.04) {
      zh.style.letterSpacing = zh.style.marginRight = ls < 0.199 ? `${Math.max(0, ls).toFixed(2)}em` : "";
      if (zh.style.marginRight) zh.style.marginRight = `-${zh.style.letterSpacing}`;
      if (np.offsetWidth <= NP_MAX || ls <= 0) break;
    }
  }
  function showPlate() {
    set(np, "translateY(-12px)", 0);
    return play(np, [{ transform: "translateY(-12px)", opacity: 0 }, { transform: "translateY(0px)", opacity: 1 }], { duration: 460, easing: "cubic-bezier(.2,.8,.3,1)" });
  }
  // 收到那一下：沒認得過的翻成真名（跟雷達那一格翻開同一個動作）
  async function flipPlate() {
    if (known0 || named) return;
    named = true;
    await play(np, [{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], { duration: 170, easing: "ease-in" });
    if (dead) return;
    drawPlate();
    audio.play("tink");
    await play(np, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 200, easing: "ease-out" });
  }

  // ——— 結果（社長 12-11 勾選）：每一拋的結果一行字，寫在鏡子下緣的一條緞帶上（紅緞描金字；收到與傳說留下的蹤跡用金緞紅字） ———
  let sayTok = 0, sayOn = false;
  function say(text, gold, ms) {
    const tok = ++sayTok;
    stopAnims(sayIn);
    sayOn = true;
    sayT.textContent = text;
    sayIn.classList.toggle("is-gold", !!gold);
    let fs = 17; sayBand.style.fontSize = `${fs}px`; sayBand.style.letterSpacing = "";
    while (fs > 12 && sayBand.offsetWidth > SAY_MAX) { fs -= 0.5; sayBand.style.fontSize = `${fs}px`; }
    if (sayBand.offsetWidth > SAY_MAX) sayBand.style.letterSpacing = ".02em"; // 12 px 還太長（一拋得了四五樣）：字距收緊
    if (sayBand.offsetWidth > SAY_MAX) sayT.textContent = text.replace(/ \+1(?=・|$)/g, ""); // 還是太長：每樣只有一個的不寫「+1」
    set(sayIn, "scaleX(.6)", 0);
    play(sayIn, [{ transform: "scaleX(.6)", opacity: 0 }, { transform: "scaleX(1.03)", opacity: 1, offset: 0.6 }, { transform: "scaleX(1)", opacity: 1 }], { duration: 340, easing: "cubic-bezier(.2,.8,.3,1)" });
    if (ms) later(() => { if (tok === sayTok) unsay(); }, ms); // 真的毫秒（減少動態時 wait 會縮短，這裡不縮）
  }
  function unsay(dur = 420) {
    sayTok++;
    if (!sayOn) return Promise.resolve();
    sayOn = false;
    let o0 = 1; try { o0 = Number(getComputedStyle(sayIn).opacity); } catch { /* ignore */ } // 還在淡入也從眼前的濃度淡出
    stopAnims(sayIn);
    set(sayIn, "translateY(0px)", o0);
    return play(sayIn, [{ transform: "translateY(0px)", opacity: o0 }, { transform: "translateY(-6px)", opacity: 0 }], { duration: dur, easing: "ease-in" });
  }
  // 隨行絕技（2026-12-16，編輯部自訂）：game.js 給的 move 每招一行（say），金緞紅字；好幾招就一行接一行。
  //   遇見時發動的（抽種時、遇見那一刻）不擋人：拋出去就收掉；拋出時、掙脫時、收到或逃走以後的照流程停一下讓人讀
  const END_K = new Set(["evolveNow", "pack", "mask", "dupeDrop", "gift", "share", "hatch", "amberNow", "refund"]); // refund：逃走以後才寫（還在的話照「留下來」那一組）
  const STAY_K = new Set(["hold", "lastChance", "encore", "refund"]); // 牠還在時寫的（拉一把、謝幕、火鳥的羽毛、撈回金笛）
  const isEnd = (e) => END_K.has(e.kind) || (e.kind === "mark" && !e.back);
  const silverN = (fx) => fx.filter((e) => e.t === "silver_made").length + fx.filter((e) => e.t === "silver_got").reduce((a, e) => a + (e.n || 1), 0); // 湊成的＋絕技送的（三博士星駝）
  // 緞帶預先載入的字：現在隨行那幾隻的絕技那一行（含記號回來那一行）、夥伴的名字、躍龍門可能變成的
  //   （只放這幾招，不放全部：字越多、手機第一次開遭遇頁等字型越久；隨行換過、抽種時另一隻發動的那一行晚一步換字型）
  function moveGlyphs() {
    try {
      const D = G.speciesData() || {}, SK = (D.rules && D.rules.skills) || {}, out = [];
      const byId = new Map((D.species || []).map((s) => [s.id, s]));
      for (const id of G.party()) {
        const s = byId.get(id) || {}, d = G.dex(id);
        const mv = s.move && s.move.key ? s.move : s.skill && SK[s.skill] && SK[s.skill].move;
        if (mv) out.push(mv.say || "", mv.sayBack || "");
        out.push((d && d.rep && d.rep.name) || (d && d.zh) || "");
      }
      for (const id of lineIds || []) if (id) out.push((G.species(id) || {}).zh || "");
      return out.join("").replace(/\{名\}|\{to\}/g, "");
    } catch { return ""; }
  }
  const mvLines = (list, pick) => (list || []).filter((e) => e && e.t === "move" && e.say && (!pick || pick(e))).map((e) => e.say);
  function sayChain(lines, ms = 2200) {
    if (!lines.length) return;
    say(lines[0], true, lines.length > 1 ? 0 : ms);
    const tok = sayTok;
    if (lines.length > 1) later(() => { if (tok === sayTok) sayChain(lines.slice(1), ms); }, ms);
  }
  async function sayEach(lines, ms = 1700) {
    for (const t of lines) { if (dead) return; say(t, true, 0); await pause(ms); }
  }
  // 收到：「收服！」，第一次收到這一種加「新收錄」，再照這一拋 fx 實際給的寫（靈露、花蜜、碎片、湊成的銀響環、金笛；信的金笛由學會那段送，跟 spoils 一樣不算）
  function caughtLine(fx, isNew) {
    const bits = [];
    if (isNew) bits.push("新收錄");
    const dp = fx.filter((e) => e.t === "drop").length;
    if (dp) bits.push(`靈露 +${dp}`);
    const nec = fx.find((e) => e.t === "nectar_got");
    if (nec) bits.push(`花蜜 +${nec.n || 1}`);
    const sh = fx.find((e) => e.t === "shard_got");
    if (sh) bits.push(`碎片 +${sh.n || 1}`);
    const made = silverN(fx);
    if (made) bits.push(`銀響環 +${made}`);
    const gold = fx.filter((e) => e.t === "gold_got" && !(e.src === "letter" && soMod && typeof soMod.playLetterDone === "function")).length;
    if (gold) bits.push(`金笛 +${gold}`);
    return `收服！${bits.join("・")}`;
  }
  // 傳說逃走留下的：照種類表 trace.kind；量詞取 trace.text 開頭那個（一根／一片／一截／一縷／一撮／一小片）
  function traceLine() {
    const t = (sp && sp.trace) || {}, kind = t.kind || "";
    const q = /^一(小)?([根片截縷撮塊枚支條])/.exec(t.text || "");
    return kind ? `牠留下了${q ? q[0] : /羽|毛|鬃|鬚|根/.test(kind) ? "一根" : "一片"}${kind}` : "牠留下了蹤跡";
  }

  // ——— 道具與三格寫名字（社長 12-11 勾選）：托盤前緣一排紙籤；雷達每格下面寫名字、左邊寫標題、兩格之間的靈露寫 n／need ———
  let pend = { nectar: 0, silver: 0, gold: 0 }; // 收到那一拋給的：have 在拋的那一刻就含了，飛進托盤那一下（spoils）才算進字
  function ilText(it) {
    if (it === "bronze") return "黃銅鈴";
    if (it === "nectar") return `雨露花蜜 ×${Math.max(0, (thrown > 0 || fedIn ? have.nectar : have.nectar - fed) - pend.nectar)}`; // 跟瓶子的水位同一算法（liqLevel）
    return `${it === "silver" ? "銀響環" : "金笛秘印"} ×${Math.max(0, (have[it] || 0) - pend[it])}`;
  }
  const ilOn = (it) => it === "nectar" || it === "bronze" || (!slots[it].hidden && (have[it] || 0) - pend[it] > 0);
  function drawItemLabels(animate) {
    const row = [];
    for (const it of ["nectar", "gold", "bronze", "silver"]) {
      const el = ils[it], was = !el.hidden, on = ilOn(it);
      el.hidden = !on;
      if (!on) continue;
      el.firstChild.textContent = ilText(it);
      const x = it === "nectar" ? 68 : it === active ? SLOT_C.x : it === "bronze" ? BELL_SIDE.x : it === "silver" ? SLOT_S.x : GOLD_AT.x;
      row.push({ el, x, w: el.firstChild.offsetWidth, was });
    }
    row.sort((p, q) => p.x - q.x);
    // 疊到就推開（間隔 5 px；再寬黃銅鈴的紙籤會離鈴太遠，先往右、再往左），不出托盤：金笛在的時候，花蜜與金笛、黃銅鈴與銀響環那幾張會稍微錯開
    for (let i = 0; i < row.length; i++) { const v = row[i], p = row[i - 1]; v.x = Math.max(v.x, IL_L + v.w / 2, p ? p.x + (p.w + v.w) / 2 + 5 : -1e9); }
    for (let i = row.length - 1; i >= 0; i--) { const v = row[i], n = row[i + 1]; v.x = Math.min(v.x, IL_R - v.w / 2, n ? n.x - (n.w + v.w) / 2 - 5 : 1e9); }
    for (const v of row) {
      const to = `translateX(${f1(v.x)}px)`, fr = v.el.style.transform;
      if (fr === to) continue;
      stopAnims(v.el);
      if (animate && v.was && fr) play(v.el, [{ transform: fr }, { transform: to }], { duration: 440, easing: "cubic-bezier(.3,.7,.3,1)" }); // 跟托盤上的東西一起挪（reseat）
      else set(v.el, to, null);
    }
  }
  function cellName(i) {
    const x = lineIds[i];
    if (!x) return "";
    if (x === stir.id) return known0 || named ? sp.zh || "" : "？？？";
    const d = G.dex(x);
    return d && d.seen ? d.zh || "" : "？？？";
  }
  function drawRadarText() {
    rtl.hidden = lineIds.filter(Boolean).length < 2; // 單獨一種、不會進化：只有那一格的名字，不寫標題
    const row = [];
    cns.forEach((el, i) => {
      const t = cellName(i);
      el.hidden = !t;
      if (!t) return;
      el.querySelector(".bl-mt-cn-t").textContent = t;
      row.push({ el, i, w: el.firstChild.offsetWidth, dx: 0 });
    });
    // 名字長、跟隔壁疊到：外側那張往外讓（中間那格的不動）
    for (let k = 0; k + 1 < row.length; k++) {
      const a = row[k], b = row[k + 1], over = (a.w + b.w) / 2 + 3 - (RADAR.cells[b.i] - RADAR.cells[a.i]) - (b.dx - a.dx);
      if (over > 0) { if (b.i === 2) b.dx += over; else a.dx -= over; }
    }
    row.forEach((v) => { v.el.style.transform = v.dx ? `translateX(${f1(v.dx)}px)` : ""; });
  }
  const dlText = (n, need) => `靈露 ${Math.max(0, Math.min(n, need))}／${need}`;

  // ——— 一、現身 ———
  async function emerge() {
    setPhase("busy");
    if (stir.legend) { await legendIn(); if (dead) return; }
    audio.play("rustle"); later(() => audio.play("shaa"), 90); buzzLater();
    if (hab.moss) play(mossw, [{ transform: "rotate(0deg)" }, { transform: "rotate(-6deg) skewX(4deg)" }, { transform: "rotate(4deg)" }, { transform: "rotate(-1.5deg)" }, { transform: "rotate(0deg)" }], { duration: 640, easing: "ease-out" });
    root.classList.add("is-met", "is-up");
    const g = geo.from;
    set(move, `translate(${f1(g.x)}px, ${f1(g.y)}px) scale(.84)`, 0);
    gait.classList.add("is-walking");
    if (isMusic()) { staffIn(); later(() => { if (!dead) orbitIn(); }, 1150); } // 曲子招來的：五線譜跟著牠一起進來，還沒收完就接上那一圈
    await play(move, [{ transform: `translate(${f1(g.x)}px, ${f1(g.y)}px) scale(.84)`, opacity: 0 }, { transform: `translate(${f1(g.x * 0.8)}px, ${f1(g.y * 0.7)}px) scale(.88)`, opacity: 1, offset: 0.18 }, { transform: "translate(0px, 0px) scale(1)", opacity: 1 }], { duration: stir.legend ? 2100 : 1350, easing: "cubic-bezier(.32,.6,.32,1)" });
    gait.classList.remove("is-walking");
    if (dead) return;
    showPlate(); // 牠到了，名牌落下來
    // 異色：現身那刻金粉散開
    if (stir.shiny) { audio.play("shimmer"); goldDust(geo.body); later(() => stars(geo.body, [[-34, -22, 0.8], [36, -10, 0.7]]), 160); }
    // 傳說：到了，金粉大大地散開
    if (stir.legend) { audio.play("shimmer"); goldDust(geo.body, 46); later(() => stars(geo.body, [[-54, -34, 1.1], [52, -20, 1], [0, 54, 0.85], [-34, 30, 0.7], [38, 38, 0.7]]), 120); }
    const fk = isFork() ? forkIn() : null; // 音叉一線：牠到了、輕敲一下
    // 回頭看你
    await lookBack(8);
    if (dead) return;
    if (fk) { await Promise.race([fk, wait(900)]); if (dead) return; }
    audio.play("call", tension() >= 2); buzzLater();
    ripples.forEach((r, i) => play(r, [{ transform: "translate(-50%,-50%) scale(.3)", opacity: 0.95 }, { transform: "translate(-50%,-50%) scale(1.8)", opacity: 0 }], { duration: 900, delay: i * 220, easing: "ease-out" }));
    if (lidsPart) { set(lidsPart.outer, null, 1); later(() => set(lidsPart.outer, null, 0), 140); }
    ringState(RING_ST[tension()]);
    set(ring, "scale(1.35)", 0);
    play(ring, [{ transform: "scale(1.35)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }], { duration: 640, easing: "cubic-bezier(.2,.8,.2,1)" });
    set(glow, null, glowLevel());
    tray.classList.add("is-on");
    legendOut();
    // 傳說第三次、手上有金笛：這一次帶金笛最有把握（十次約九次；2026-12-11 起沒有必收）——金笛整圈發亮、一串上行的金色和弦（不寫字）
    if (destined() && owns("gold")) {
      root.classList.add("is-destined"); ring.classList.add("is-sure");
      later(() => { const at = active === "gold" ? SLOT_C : GOLD_AT; voice.play("vow"); goldDust({ x: at.x, y: at.y - 4 }, 30); stars({ x: at.x, y: at.y - 6 }, [[-30, -24, 0.7], [32, -14, 0.6], [2, 28, 0.5], [-40, 16, 0.45]]); }, 260);
    }
    await play(tray, [{ transform: "translateY(0px)" }, { transform: "translateY(-5px)", offset: 0.4 }, { transform: "translateY(0px)" }], { duration: 520, delay: 200, easing: "ease-out" });
    if (dead) return;
    setPhase("ready");    sayChain(mvLines(m && m.moves)); // 隨行絕技：抽種時、遇見時發動的
  }
  function lookBack(deg) {
    if (headPart && info.oil) deg *= .40;
    if (headPart) return play(headPart.outer, [{ transform: "rotate(0deg)" }, { transform: `rotate(${deg}deg) scale(1.02)` }, { transform: `rotate(${deg * 0.62}deg) scale(1.01)` }], { duration: 520, easing: "cubic-bezier(.3,.7,.3,1)" });
    const w = Object.values(parts)[0];
    return w ? play(w.outer, [{ transform: "rotate(0deg)" }, { transform: `rotate(${deg * 0.25}deg)` }, { transform: "rotate(0deg)" }], { duration: 520, easing: "cubic-bezier(.3,.7,.3,1)" }) : Promise.resolve();
  }

  // ——— 二、按住手上那一樣：環一縮一放 ———
  let hold = null;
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
    if (!release) { pulse.style.transform = ""; set(glow, null, glowLevel()); return; }
    const timed = h.bright > 0.8 && performance.now() - h.t0 > 220;
    throwIt(h.slot, timed);
  }

  // ——— 三、拋出、搖、掙脫或收服 ———
  async function throwIt(slot, timed) {
    setPhase("busy");
    unsay(160); // 上一拋的字還在就收掉
    commitNectar(); // 第一次拋之前撒的花蜜算進去
    const r = G.throwBell(uid, { item: slot.dataset.item, timing: timed });
    if (!r) { finish("left", true); return; }
    thrown++; lastR = r;
    const mvT = mvLines(r.fx, (e) => !isEnd(e) && !STAY_K.has(e.kind)); // 這一拋發動的（抓準時機的火舌、燭光）：鈴飛出去時寫
    if (mvT.length) say(mvT.join("・"), true, 0);
    if (r.done) { outcome = r.result; fxAll = [...meetFx, ...(r.all || r.fx || [])]; }
    have = { ...have, ...G.items() };
    if (r.caught) { const fx = r.fx || []; pend = { nectar: fx.find((e) => e.t === "nectar_got")?.n || 0, silver: silverN(fx), gold: fx.filter((e) => e.t === "gold_got").length }; }
    vialState(); drawItemLabels(false); // 拋出去的那樣先少一個；收到給的等飛進托盤
    const item = slot.dataset.item;
    const fly = slot.querySelector(".bl-fly"), bob = slot.querySelector(".bl-bob"), shake = slot.querySelector(".bl-shake");
    const sc = ITEM_K[item] || 1;
    const home = item === "bronze" ? SLOT_C : item === "silver" ? SLOT_S : GOLD_AT;
    const dx = (HOVER.x - SLOT_C.x) / sc, dy = (HOVER.y - SLOT_C.y) / sc; // 放大過的格子，位移除回來
    buzz();
    audio.play(timed ? "ping" : "whoosh", true); if (timed) audio.play("whoosh");
    if (item === "gold" && root.classList.contains("is-destined")) { voice.play("vow"); goldDust({ x: SLOT_C.x, y: SLOT_C.y - 10 }, 24); } // 三、11：第三次帶金笛的那一拋（最有把握，不是必收）
    if (timed) play(glow, [{ opacity: 1 }, { opacity: 0.4 }], { duration: 420 });
    pulse.style.transform = "";
    await play(fly, [{ transform: "translate(0px,0px) rotate(0deg)" }, { transform: `translate(${f1(dx * 0.45)}px, ${f1(dy * 0.55 - 40 / sc)}px) rotate(-16deg)`, offset: 0.55 }, { transform: `translate(${f1(dx)}px, ${f1(dy)}px) rotate(0deg) scale(${0.8 / sc})` }], { duration: 480, easing: "cubic-bezier(.25,.6,.3,1)" });
    if (dead) return;
    bob.classList.add("is-hover");
    audio.play("shimmer");
    const at = { x: HOVER.x, y: HOVER.y + 22 }, body = geo.body, hv = geo.hover;
    threads(16, body, at, false);
    play(ring, [{ transform: "scale(1)", opacity: 1 }, { transform: `translate(${f1(hv.x)}px, ${f1(hv.y)}px) scale(.08)`, opacity: 0 }], { duration: 620, easing: "cubic-bezier(.6,0,.7,1)" });
    await play(move, [{ transform: "translate(0px,0px) scale(1)", opacity: 1 }, { transform: `translate(${f1(hv.x * 0.3)}px, ${f1(hv.y * 0.3)}px) scale(.7)`, opacity: 0.85, offset: 0.4 }, { transform: `translate(${f1(hv.x)}px, ${f1(hv.y + 20)}px) scale(.06)`, opacity: 0 }], { duration: 700, easing: "cubic-bezier(.55,0,.7,1)" });
    if (dead) return;
    root.classList.add("is-in");
    const rock = (amp, ms) => play(shake, [{ transform: "rotate(0deg)" }, { transform: `rotate(${-amp}deg)` }, { transform: `rotate(${amp * 0.8}deg)` }, { transform: `rotate(${-amp * 0.4}deg)` }, { transform: "rotate(0deg)" }], { duration: ms, easing: "ease-in-out" });
    const shakes = r.caught ? 3 : Math.max(1, Math.min(2, r.shakes || 1));
    for (let i = 0; i < shakes; i++) {
      const last = r.caught && i === 2;
      await wait(i === 0 ? 320 : last ? 720 : 520);
      audio.play("hum", last); buzzLater(); await rock(last ? 12 : 15, last ? 560 : 500); if (dead) return;
    }
    if (r.caught) { await captured(r, slot, sc, dx, dy, at); return; }
    // 啪：金絲震開，牠跳出來
    await wait(360);
    audio.play("snap"); buzzLater();
    play(shake, [{ transform: "rotate(0deg) scale(1)" }, { transform: "rotate(24deg) scale(1.16)" }, { transform: "rotate(-14deg) scale(1.04)" }, { transform: "rotate(0deg) scale(1)" }], { duration: 340, easing: "ease-out" });
    threads(12, null, at, true);
    root.classList.remove("is-in");
    set(move, `translate(${f1(hv.x)}px, ${f1(hv.y + 20)}px) scale(.1)`, 0);
    await play(move, [{ transform: `translate(${f1(hv.x)}px, ${f1(hv.y + 20)}px) scale(.1)`, opacity: 0 }, { transform: "translate(0px, -14px) scale(1.07)", opacity: 1, offset: 0.65 }, { transform: "translate(0px, 0px) scale(1)", opacity: 1 }], { duration: 460, easing: "cubic-bezier(.2,.8,.3,1)" });
    if (dead) return;
    breaks++;
    if (r.fled) { await flee(slot, fly, bob, dx, dy, sc, item); return; }
    const mvK = mvLines(r.fx, (e) => STAY_K.has(e.kind)); // 絕技把牠留下了（拉一把、謝幕、火鳥的羽毛、撈回金笛）
    if (mvK.length) sayChain(mvK, 2600); else say("掙脫了，再拋一次", false, 2200); // 火舌替牠再擲的那一行在前，一行接一行
    // 還在：環更緊
    ringState(RING_ST[tension()]);
    set(ring, null, 0);
    play(ring, [{ transform: `translate(${f1(hv.x)}px, ${f1(hv.y)}px) scale(.1)`, opacity: 0 }, { transform: "scale(1.06)", opacity: 1, offset: 0.7 }, { transform: "scale(1)", opacity: 1 }], { duration: 480, easing: "cubic-bezier(.2,.8,.3,1)" });
    audio.play("call", true);
    lookBack(11);
    bob.classList.remove("is-hover");
    await returnItem(fly, dx, dy, sc, item);
    if (dead) return;
    // 用掉的銀環、金笛：手上沒有了就換回預設（多半是銅鈴）
    if (!owns(active)) active = owns(r.next) ? r.next : "bronze";
    await reseat();
    set(glow, null, glowLevel());
    if (owns("silver") && active !== "silver") root.classList.add("is-hint"); // 銀環輕輕亮一下（沒有字）
    setPhase("ready");
  }
  // 拋出去的那一樣回到托盤：銅鈴飛回來；銀環、金笛用掉了，在空中淡掉，手上還有就在原位再出現一個
  async function returnItem(fly, dx, dy, sc, item) {
    const from = `translate(${f1(dx)}px, ${f1(dy)}px) rotate(0deg) scale(${0.8 / sc})`;
    if (item === "bronze") { await play(fly, [{ transform: from }, { transform: "translate(0px,0px) rotate(0deg) scale(1)" }], { duration: 520, easing: "cubic-bezier(.3,.7,.3,1)" }); return; }
    await play(fly, [{ transform: from, opacity: 1 }, { transform: `translate(${f1(dx)}px, ${f1(dy + 16)}px) rotate(20deg) scale(${0.5 / sc})`, opacity: 0 }], { duration: 420, easing: "ease-in" });
    set(fly, "translate(0px,0px) rotate(0deg) scale(1)", 0);
    if (owns(item)) await play(fly, [{ transform: "translate(0px,6px) scale(.9)", opacity: 0 }, { transform: "translate(0px,0px) scale(1)", opacity: 1 }], { duration: 360, easing: "ease-out" });
  }
  // 托盤照手上的重新擺（只動 transform）
  async function reseat() {
    const jobs = [];
    drawItemLabels(true); // 紙籤跟著挪
    for (const [it, el] of Object.entries(slots)) {
      const show = owns(it);
      if (!show) { if (!el.hidden) { await play(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 240 }); el.hidden = true; set(el, null, 1); } continue; }
      el.hidden = false;
      el.classList.toggle("is-active", it === active);
      const to = slotTf(it, active), fr = el.style.transform || "translate(0px, 0px) scale(1)";
      if (fr !== to) jobs.push(play(el, [{ transform: fr }, { transform: to }], { duration: 440, easing: "cubic-bezier(.3,.7,.3,1)" }));
    }
    await Promise.all(jobs);
    drawItemLabels(false);
  }
  async function swapTo(it) {
    if (phase !== "ready" || it === active || !owns(it)) return;
    setPhase("busy");
    audio.play("tink"); buzz();
    active = it;
    root.classList.remove("is-hint");
    await reseat();
    if (dead) return;
    play(glow, [{ opacity: Number(glow.style.opacity || 0.5) }, { opacity: glowLevel() }], { duration: 400 });
    setPhase("ready");
  }

  // ——— 逃走：牠退回草叢，這一處空了 ———
  async function flee(slot, fly, bob, dx, dy, sc, item) {
    setPhase("done");
    say("牠逃走了", false, 0);
    audio.play("call", true);
    play(ring, [{ opacity: Number(ring.style.opacity || 1) }, { opacity: 0 }], { duration: 300 });
    await wait(260);
    if (dead) return;
    audio.play("rustle"); later(() => audio.play("shaa"), 120);
    const g = geo.from;
    gait.classList.add("is-walking");
    if (hab.moss) play(mossw, [{ transform: "rotate(0deg)" }, { transform: "rotate(5deg) skewX(-3deg)" }, { transform: "rotate(-3deg)" }, { transform: "rotate(0deg)" }], { duration: 600, delay: 520, easing: "ease-out" });
    bob.classList.remove("is-hover");
    returnItem(fly, dx, dy, sc, item);
    await play(move, [{ transform: "translate(0px, 0px) scale(1)", opacity: 1 }, { transform: `translate(${f1(g.x * 0.7)}px, ${f1(g.y * 0.7)}px) scale(.9)`, opacity: 1, offset: 0.62 }, { transform: `translate(${f1(g.x)}px, ${f1(g.y)}px) scale(.84)`, opacity: 0 }], { duration: 900, easing: "cubic-bezier(.4,0,.6,1)" });
    gait.classList.remove("is-walking");
    root.classList.remove("is-up", "is-met");
    // 雷達那一格的金光退掉（剪影留著）
    const gl = cells[ci]?.querySelector(".bl-cell-glow");
    if (gl) play(gl, [{ opacity: 0.6 }, { opacity: 0 }], { duration: 500 });
    // 三、11：傳說逃走留下蹤跡——一根金羽（或一片金鱗）飄落，收進圖鑑那一格
    const tr = stir.legend ? (lastR?.fx || []).find((e) => e && e.t === "trace") : null;
    if (tr) { // 「牠逃走了」讀完、蹤跡飄下來收進圖鑑那一格，再寫牠留下了什麼
      await pause(RM ? 1200 : 400); if (dead) return;
      unsay(300); await relicFall(); if (dead) return;
      say(traceLine(), true, 0); await pause(1800);
    }
    else await pause(1300); // 讀得完「牠逃走了」才回觀測鏡
    if (dead) return;
    const mvE = mvLines(lastR?.fx, isEnd); // 逃走以後發動的絕技（點燭、帶回東西）
    if (mvE.length) { await sayEach(mvE); if (dead) return; }
    finish("fled");
  }
  async function relicFall() {
    const kind = (sp && sp.trace && sp.trace.kind) || "", feather = /羽|毛|鬃|鬚|根/.test(kind);
    const el = mk("i", `bl-mt-relic${feather ? " is-feather" : ""}`); el.innerHTML = rid(feather ? featherRelic : scaleRelic); fxl.append(el);
    const W2 = feather ? 20 : 28, H2 = feather ? 40 : 31;
    const b = geo.body, x0 = b.x + 6, y0 = b.y - b.h * 0.42, y1 = b.y + b.h * 0.36;
    const tf = (x, y, s, r) => `translate(${f1(x - W2)}px, ${f1(y - H2)}px) rotate(${r}deg) scale(${s})`;
    voice.play("plume");
    set(el, tf(x0, y0, 0.5, -30), 0);
    await play(el, [{ transform: tf(x0, y0, 0.5, -30), opacity: 0 }, { transform: tf(x0 + 18, y0 + (y1 - y0) * 0.22, 1, 16), opacity: 1, offset: 0.16 },
      { transform: tf(x0 - 16, y0 + (y1 - y0) * 0.5, 1, -20), opacity: 1, offset: 0.42 }, { transform: tf(x0 + 12, y0 + (y1 - y0) * 0.78, 1, 14), opacity: 1, offset: 0.7 },
      { transform: tf(x0, y1, 1, feather ? -64 : -8), opacity: 1 }], { duration: 2700, easing: "ease-in-out" });
    if (dead) return;
    audio.play("tink"); stars({ x: x0, y: y1 }, [[-20, -14, 0.5], [22, -6, 0.42]]);
    await wait(650);
    if (dead) return;
    const c = cellAt(ci);
    await play(el, [{ transform: tf(x0, y1, 1, feather ? -64 : -8), opacity: 1 }, { transform: tf(c.x, c.y, 0.5, 0), opacity: 1, offset: 0.85 }, { transform: tf(c.x, c.y, 0.36, 0), opacity: 0 }], { duration: 900, easing: "cubic-bezier(.5,0,.4,1)" });
    el.remove();
    if (dead) return;
    audio.play("ping", true); buzzLater();
    stars(c, [[-22, -18, 0.5], [24, 12, 0.42]]);
    const cg = cells[ci]?.querySelector(".bl-mt-cellglow");
    if (cg) play(cg, [{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], { duration: 1100, easing: "ease-out" });
  }

  // ——— 四、收到：叮、蠟印、收進雷達那一格；新種翻開、重複落一滴靈露；附帶的東西飛進托盤；個體卡 ———
  async function captured(r, slot, sc, dx, dy, at) {
    setPhase("done");
    await wait(240);
    audio.play("ding"); buzzLater();
    const shake = slot.querySelector(".bl-shake"), fly = slot.querySelector(".bl-fly"), bob = slot.querySelector(".bl-bob");
    play(shake, [{ transform: "scale(1)" }, { transform: "scale(.93)" }, { transform: "scale(1.03)" }, { transform: "scale(1)" }], { duration: 260 });
    later(() => stars(at), 380);
    root.classList.remove("is-hint");
    await wait(1250);
    if (dead) return;
    // 叩：深紅蠟印蓋下
    const sealAt = { x: HOVER.x, y: HOVER.y + 10 };
    seal.style.left = `${sealAt.x - 46}px`; seal.style.top = `${sealAt.y - 46}px`;
    set(seal, "scale(2.3) rotate(-14deg)", 0);
    await play(seal, [{ transform: "scale(2.3) rotate(-14deg)", opacity: 0 }, { transform: "scale(1) rotate(-8deg)", opacity: 1 }], { duration: 170, easing: "cubic-bezier(.6,0,.9,.5)" });
    if (dead) return;
    audio.play("knock"); buzzLater();
    const isNew = r.fx.some((e) => e.t === "new" && e.id === stir.id);
    say(caughtLine(r.fx, isNew), true, 0); // 留到個體卡出來
    later(() => flipPlate(), 160); // 名牌翻成真名（沒認得過的）
    play(seal, [{ transform: "scale(1.07,.93) rotate(-8deg)" }, { transform: "scale(1) rotate(-8deg)" }], { duration: 180, easing: "ease-out" });
    play(world, [{ transform: "translate(0,0)" }, { transform: "translate(1.5px,2.5px)" }, { transform: "translate(-1px,-1px)" }, { transform: "translate(0,0)" }], { duration: 200 });
    await (RM ? pause(1600) : wait(720)); // 減少動態時後面幾乎一下就到卡片：「收服！…」在這裡留夠讀的時間
    if (dead) return;
    const mvE = mvLines(r.fx, isEnd); // 收到以後發動的絕技（躍龍門、同伴跟來、金假面、多一滴靈露、帶回東西）：一行一行讀完，再回「收服！…」
    if (mvE.length) { await sayEach(mvE); if (dead) return; say(caughtLine(r.fx, isNew), true, 0); }
    // 鈴與蠟印收進雷達裡這一種的那一格
    const c = cellAt(ci);
    bob.classList.remove("is-hover");
    play(fly, [{ transform: `translate(${f1(dx)}px, ${f1(dy)}px) scale(${0.8 / sc})`, opacity: 1 }, { transform: `translate(${f1((c.x - SLOT_C.x) / sc)}px, ${f1((c.y - SLOT_C.y) / sc)}px) scale(${0.18 / sc})`, opacity: 0 }], { duration: 620, easing: "cubic-bezier(.5,0,.4,1)" });
    await play(seal, [{ transform: "scale(1) rotate(-8deg)", opacity: 1 }, { transform: `translate(${f1(c.x - sealAt.x)}px, ${f1(c.y - sealAt.y)}px) scale(.34) rotate(0deg)`, opacity: 0.9, offset: 0.85 }, { transform: `translate(${f1(c.x - sealAt.x)}px, ${f1(c.y - sealAt.y)}px) scale(.3) rotate(0deg)`, opacity: 0 }], { duration: 640, easing: "cubic-bezier(.5,0,.4,1)" });
    if (dead) return;
    if (isNew) await reveal();
    else await dropIn(r.fx.find((e) => e.t === "drop"));
    if (dead) return;
    await spoils(r.fx);
    if (dead) return;
    await showCard(r, isNew);
  }
  // 第一次收到這一種：那一格褪墨，翻成銅版（收進圖鑑那一下）
  async function reveal() {
    const cell = cells[ci], sil = cell.querySelector(".bl-cell-sil"), gl = cell.querySelector(".bl-cell-glow"), pl = cell.querySelector(".bl-cell-plate"), inn = cell.querySelector(".bl-cell-in");
    if (!sil || !pl) return;
    cell.classList.add("is-open");
    play(gl, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 });
    await play(sil, [{ opacity: 1 }, { opacity: 0 }], { duration: 520, easing: "ease-in" });
    set(pl, null, 1);
    const nt = cns[ci].querySelector(".bl-mt-cn-t"), flipName = !cns[ci].hidden && nt.textContent !== cellName(ci); // 格子下的？？？跟著一起翻成真名
    if (flipName) play(nt, [{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], { duration: 170, easing: "ease-in" });
    await play(inn, [{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], { duration: 170, easing: "ease-in" });
    if (flipName) { drawRadarText(); play(nt, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 190, easing: "ease-out" }); }
    audio.play("tink");
    await play(inn, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 190, easing: "ease-out" });
    stars(cellAt(ci), [[-22, -20, 0.5], [24, 14, 0.42]]);
    // 這條線往後存靈露的地方（兩格之間的空水滴）現在出來
    for (let g = 0; g < 2; g++) { const st = gaugeFor(g); if (st && gauges[g].hidden) { drawGauge(g, st); set(gauges[g], null, 0); play(gauges[g], [{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay: 200 }); } }
    await wait(260);
  }
  // 重複收到：一滴靈露落進這條線
  async function dropIn(dp) {
    const from = cellAt(ci);
    const gi = dp ? lineIds.indexOf(dp.id) : -1;
    if (!dp || gi < 0 || gi > 1 || !lineIds[gi + 1] || !dp.need) { // 沒有地方存（單階、或這條線收齊了）：只在那一格亮一下
      if (dp) { audio.play("tink"); stars(from, [[0, -18, 0.5]]); await wait(400); }
      return;
    }
    const n = Math.max(1, Math.min(dp.n, dp.need));
    drawGauge(gi, { n, need: dp.need, ready: false }, true);
    if (gauges[gi].style.opacity === "0") set(gauges[gi], null, 1);
    const to = dropAt(gi, n - 1, dp.need);
    audio.play("pour");
    await toss("bl-mt-dew", { x: from.x, y: from.y - 8 }, to, { size: 12, dur: 760, lift: 46, html: rid(dropSvg(true)) });
    if (dead) return;
    const slotEl = gauges[gi].children[n - 1], on = slotEl?.querySelector(".bl-mt-dpon");
    if (on) { set(on, null, 1); play(slotEl, [{ transform: "scale(1.9)" }, { transform: "scale(.86)", offset: 0.6 }, { transform: "scale(1)" }], { duration: 360, easing: "ease-out" }); }
    const dl = gauges[gi].querySelector(".bl-mt-dl");
    if (dl) { dl.textContent = dlText(n, dp.need); play(dl, [{ transform: "translateX(-50%) scale(1.18)" }, { transform: "translateX(-50%) scale(1)" }], { duration: 320, easing: "ease-out" }); }
    audio.play("ping", true); buzzLater();
    if (dp.ready) {
      gauges[gi].classList.add("is-ready");
      const ni = lineIds.indexOf(dp.ready);
      if (ni >= 0) cells[ni].classList.add("is-ready");
      audio.play("shimmer");
    }
    await wait(520);
  }
  // 附帶的花蜜、碎片飛進托盤；碎片湊滿在托上長出銀環；第一次異色得金笛
  async function spoils(fx) {
    const from = cellAt(ci);
    const nec = fx.find((e) => e.t === "nectar_got"), sh = fx.find((e) => e.t === "shard_got");
    const made = silverN(fx);
    // 委託信的金笛由學會那段（society.js playLetterDone）送；載不到學會才在這裡落
    const gold = fx.some((e) => e.t === "gold_got" && !(e.src === "letter" && soMod && typeof soMod.playLetterDone === "function"));
    const before = { ...have };
    have = { ...have, ...G.items() };
    if (nec) {
      audio.play("pour");
      const tip = { x: 68, y: SLOT_C.y - 22 };
      const jobs = [];
      for (let i = 0; i < Math.min(nec.n || 1, 4); i++) jobs.push(toss("bl-drop", from, tip, { delay: i * 120, dur: 680, lift: 40 }));
      await Promise.all(jobs);
      if (dead) return;
      play(liq, [{ transform: "scaleY(.62)" }, { transform: `scaleY(${liqLevel()})` }], { duration: 520, easing: "ease-out" });
      vial.classList.remove("is-empty");
      play(vial, [{ transform: "translateY(0px)" }, { transform: "translateY(-4px)", offset: 0.4 }, { transform: "translateY(0px)" }], { duration: 360, easing: "ease-out" });
      pend.nectar = 0; drawItemLabels(false);
      await wait(260);
    }
    if (sh) {
      audio.play("tink");
      const hold2 = { x: SLOT_S.x, y: SLOT_S.y - 4 };
      const jobs = [];
      for (let i = 0; i < Math.min(sh.n || 1, 4); i++) jobs.push(toss("bl-mt-shard", from, { x: hold2.x + rnd(-10, 10), y: hold2.y + rnd(-6, 6) }, { size: 10, delay: i * 140, dur: 720, lift: 50, html: painted("pebble", "", 12, 12) }));
      await Promise.all(jobs);
      if (dead) return;
      await wait(120);
    }
    if (made || (have.silver > before.silver && !owns("silver") === false && slots.silver.hidden)) {
      const el = slots.silver;
      if (el.hidden) { el.hidden = false; set(el, slotTf("silver", active), 0); }
      audio.play("shimmer");
      stars({ x: SLOT_S.x, y: SLOT_S.y - 2 }, [[-16, -14, 0.45], [16, -4, 0.38], [0, 16, 0.32]]);
      await play(el, [{ transform: `${slotTf("silver", active)} scale(.4)`, opacity: 0 }, { transform: `${slotTf("silver", active)} scale(1.12)`, opacity: 1, offset: 0.6 }, { transform: slotTf("silver", active), opacity: 1 }], { duration: 560, easing: "cubic-bezier(.2,.8,.3,1)" });
      if (dead) return;
      pend.silver = 0; drawItemLabels(false);
      await wait(200);
    }
    if (gold) {
      const el = slots.gold;
      el.hidden = false; set(el, slotTf("gold", active), 0);
      audio.play("shimmer"); buzzLater();
      goldDust({ x: GOLD_AT.x, y: GOLD_AT.y - 4 }, 18);
      await play(el, [{ transform: "translate(0px, -30px) scale(.6) rotate(-20deg)", opacity: 0 }, { transform: "translate(0px, 4px) scale(1.08) rotate(4deg)", opacity: 1, offset: 0.7 }, { transform: slotTf("gold", active), opacity: 1 }], { duration: 760, easing: "cubic-bezier(.2,.8,.3,1)" });
      if (dead) return;
      await wait(260);
    }
    // 托盤上的數字補上（委託信的金笛等學會那段送到才算）
    pend = { nectar: 0, silver: 0, gold: fx.filter((e) => e.t === "gold_got" && e.src === "letter" && soMod && typeof soMod.playLetterDone === "function").length };
    drawItemLabels(false);
  }

  // 卡上的字（種名、科、脾氣、出處、曲名、異色與形態牌、郵戳）：開頁時先載好字型，收到那一下不再半路載字
  let cardList = null;
  function cardFontList() {
    const fam = (G.speciesData()?.families || {})[sp.family] || {}, kinds = R?.shiny?.kinds || {};
    const forms = Array.isArray(sp.forms) ? sp.forms.map((x) => x.zh || "").join("") : "";
    const tt = stir.music && stir.tune ? tuneTitle(stir.tune) : "";
    const digits = "0123456789.:・ cm";
    const pmFont = "600 12px 'Noto Serif TC', serif";
    return fontList([
      [$(".bl-zh"), sp.zh], [$(".bl-de"), sp.de], [$(".bl-la"), sp.latin], [$(".bl-mt-fz"), `${fam.zh || ""}·${stir.temper || ""}${Object.values(SIZE_ZH).join("")}${digits}`],
      [$(".bl-famde"), fam.de], [$(".bl-rar"), RAR_ZH[sp.rarity]], [$(".bl-src"), sp.source], [$(".bl-cap b"), "身長脾氣"], [$(".bl-plate"), sp.zh],
      ["600 12px 'Noto Serif TC', 'Songti TC', serif", `${Object.values(kinds).join("")}異色${forms}${tt}？`],
      [pmFont, `台中・${Object.values(WX_ZH).join("")}首次收錄${digits}`], ["400 15px 'Old Standard TT', 'Cormorant Garamond', serif", digits],
      [$(".bl-mt-np-zh"), `${sp.zh}？`], [$(".bl-mt-np-rar"), Object.values(RAR_ZH).join("")], [$(".bl-mt-np-new"), "新"], [$(".bl-mt-np-shiny"), "異色"], // 名牌
      [sayBand, `掙脫了，再拋一次牠逃走了收服！新收錄靈露花蜜碎片銀響環金笛+0123456789・${stir.legend ? traceLine() : ""}${moveGlyphs()}`], // 結果緞帶（含隨行絕技那幾行）
      [ils.nectar.firstChild, "雨露花蜜黃銅鈴銀響環金笛秘印靈露 ×0123456789／"], [cns[0].querySelector(".bl-mt-cn-t"), `？${lineIds.map((x) => (x && G.dex(x)?.zh) || "").join("")}`], [rtl, "這條進化線"], // 道具與三格的紙籤
      ...textPairs(page), // 「收好」牌這類已經在頁上的字
    ]);
  }

  // ——— 五、這一隻的個體卡（照試玩頁的圖鑑紙；從雷達那一格長出來） ———
  const cellTf = () => {
    const w = SHEET.w, h = sheet.offsetHeight || SHEET.w * 1.5, c = cellAt(ci);
    const tx = c.x - (SHEET.x + w / 2), ty = c.y - (SHEET.y + h / 2);
    return `translate(${f1(tx)}px, ${f1(ty)}px) scale(${f1((RADAR.cs / w) * 1000) / 1000}, ${f1((RADAR.cs / h) * 1000) / 1000})`;
  };
  async function showCard(r, isNew) {
    const ind = r.indiv || {}, d = G.dex(stir.id) || {}, fam = (G.speciesData()?.families || {})[sp.family] || {};
    const shinyK = ind.shiny || stir.shiny || null, formK = ind.form || stir.form || null;
    const formNew = r.fx.some((e) => e.t === "form" && e.id === stir.id);
    const want = shinyK && info.shiny.includes(shinyK) ? { view: "plate", shiny: shinyK } : formK && info.forms.includes(formK) ? { view: "plate", form: formK } : { view: "engraving" };
    const plateEl = artEl(info, { ...want, alt: sp.zh });
    const plate = $(".bl-plate"); plate.textContent = ""; plate.append(plateEl);
    // 小金牌：異色（色名＋色點）、形態（新形態那一下蓋下來）
    const tags = $(".bl-mt-tags"); tags.textContent = "";
    const kinds = R?.shiny?.kinds || {};
    if (shinyK) { const t = mk("span", "bl-mt-tag bl-mt-tag-shiny"); const sw = mk("i", "bl-mt-sw"); sw.style.background = SHINY_COLOR[shinyK] || "#ddd"; t.append(sw, document.createTextNode(kinds[SHINY_KEY[shinyK]] || "異色")); tags.append(t); }
    const fz = formK && Array.isArray(sp.forms) ? (sp.forms.find((x) => x.key === formK) || {}).zh : null;
    let formTag = null;
    if (fz) { formTag = mk("span", "bl-mt-tag"); formTag.textContent = fz; tags.append(formTag); }
    // 三、11：招來牠的曲名（今日曲目＝描金牌；音叉一線回應＝素色牌）。曲名是內容，不是說明
    const tt = stir.music && stir.tune ? tuneTitle(stir.tune) : "";
    if (tt) { const t = mk("span", `bl-mt-tag bl-mt-tag-tune${stir.fork ? " is-fork" : ""}`); t.innerHTML = `${stir.fork ? forkGlyph : noteGlyph}<span>${esc(tt)}</span>`; tags.append(t); }
    $(".bl-mt-len").textContent = `${Number.isFinite(sp.length_cm) ? `${sp.length_cm} cm` : ""}${ind.size && SIZE_ZH[ind.size] ? `${Number.isFinite(sp.length_cm) ? "・" : ""}${SIZE_ZH[ind.size]}` : ""}`;
    $(".bl-mt-lenp").hidden = !$(".bl-mt-len").textContent;
    root.querySelector(".bl-temper").textContent = ind.temper || stir.temper || "";
    const date = String(ind.date || "").replace(/-/g, ".");
    $(".bl-pm").innerHTML = rid(postmark(date, ind.hm || "", WX_ZH[ind.wx] || WX_ZH[wx?.cat] || "", isNew));
    $(".bl-pseal .bl-mt-sealin").innerHTML = rid(waxSeal(sp.family));
    $(".bl-zh").textContent = sp.zh || "";
    $(".bl-de").textContent = sp.de || "";
    $(".bl-la").textContent = sp.latin || "";
    $(".bl-mt-fz").textContent = fam.zh || "";
    $(".bl-famde").textContent = fam.de || "";
    $(".bl-rar").textContent = RAR_ZH[sp.rarity] || "";
    $(".bl-src").textContent = sp.source || "";
    // 下一階：照圖鑑看法（沒見過＝黑剪影）；下面是往牠存的靈露（水滴），沒有靈露而且沒見過＝？？？
    const nx = $(".bl-next"), nu = $(".bl-mt-nextu");
    nx.textContent = ""; nu.textContent = ""; nx.classList.remove("is-ready");
    const nid = d.next || null;
    const els = [plateEl];
    if (nid) {
      const ni = await artInfo(nid);
      const dn = G.dex(nid) || {};
      const nel = artEl(ni, { view: dn.view || "silhouette", alt: dn.seen ? G.species(nid)?.zh || "" : "" });
      nx.append(nel); els.push(nel);
      nx.hidden = false; nx.setAttribute("aria-label", dn.seen ? `下一階：${G.species(nid)?.zh || ""}` : "下一階：還沒見過");
      const st = d.got && !dn.got && d.need ? { n: d.drops || 0, need: d.need } : null;
      if (st) {
        for (let i = 0; i < st.need; i++) { const dd = mk("i", "bl-mt-ndp"); dd.innerHTML = rid(dropSvg(i < st.n)); nu.append(dd); }
        if (d.evolveTo) nx.classList.add("is-ready");
      } else if (!dn.seen) nu.textContent = "？？？";
    } else nx.hidden = true;
    nu.hidden = !nu.childNodes.length;
    // 圖解碼完、字型也載好（開頁時多半已載，這裡補個體才有的字）才上畫面
    await Promise.race([Promise.all([...els.map((e) => decodeEl(e)), warmFonts(fontList(textPairs(page)))]), wait(2500)]);
    if (dead) return;
    unsay(300); // 「收服！…」收掉，卡片上來
    const from = cellTf();
    set(sheet, from, 0.4); set(veil, null, 0); set(keepBtn, null, 0);
    const kids = [...root.querySelectorAll(".bl-pg > *")];
    kids.forEach((el) => set(el, null, 0));
    page.hidden = false;
    fitText();
    audio.play("shaa");
    root.classList.add("is-page");
    play(veil, [{ opacity: 0 }, { opacity: 1 }], { duration: 520, easing: "ease-out" });
    await play(sheet, [{ transform: from, opacity: 0.4 }, { transform: "translate(0px,0px) scale(1,1)", opacity: 1 }], { duration: 640, easing: "cubic-bezier(.2,.8,.2,1)" });
    if (dead) return;
    kids.forEach((el, i) => { if (el.hidden) return; play(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay: i * 60, easing: "ease-out" }); });
    play(keepBtn, [{ transform: "translateY(-6px)", opacity: 0 }, { transform: "translateY(0px)", opacity: 1 }], { duration: 420, delay: 380, easing: "ease-out" });
    // 新形態那一下：形態的小金牌蓋下來
    if (formNew && formTag) {
      set(formTag, "scale(1.8)", 0);
      later(() => {
        play(formTag, [{ transform: "scale(1.8) rotate(-6deg)", opacity: 0 }, { transform: "scale(1) rotate(0deg)", opacity: 1 }], { duration: 260, easing: "cubic-bezier(.6,0,.9,.5)" });
        audio.play("knock"); buzzLater();
        const tb = formTag.getBoundingClientRect(), sb = stage.getBoundingClientRect();
        later(() => { audio.play("shimmer"); stars({ x: (tb.left + tb.width / 2 - sb.left) / k, y: (tb.top + tb.height / 2 - sb.top) / k }, [[-30, -6, 0.45], [32, 4, 0.4]]); }, 200);
      }, 900);
    }
    await wait(500);
    if (dead) return;
    setPhase("page");
    // 卡片停著讓人看的時候，接下來學會那段（委託信、琥珀）要用的字先載（society.js warmUp；載不到學會就算了）
    const soEv = fxAll.filter((e) => e && (e.t === "amber_found" || e.t === "letter_done"));
    if (soEv.length) later(() => { soP.then((so) => { if (!dead && so && typeof so.warmUp === "function") so.warmUp(soEv, root); }); }, 300);
  }
  async function closeCard() {
    if (phase !== "page") return;
    setPhase("busy");
    audio.play("shaa");
    const to = cellTf();
    play(keepBtn, [{ opacity: 1 }, { opacity: 0 }], { duration: 200 });
    play(veil, [{ opacity: 1 }, { opacity: 0 }], { duration: 460, delay: 80 });
    await play(sheet, [{ transform: "translate(0px,0px) scale(1,1)", opacity: 1 }, { transform: to, opacity: 0 }], { duration: 460, easing: "cubic-bezier(.5,0,.6,1)" });
    if (dead) return;
    page.hidden = true; root.classList.remove("is-page");
    finish("caught");
  }

  // ——— 安撫：撒花蜜（第一次拋之前；一次遭遇最多照 rules.catch.nectarMax、手上有的） ———
  async function feed() {
    if (phase !== "ready") return;
    if (thrown > 0 || fedIn || fed >= nectarMax()) { // 倒不出來：瓶子輕輕晃一下
      audio.play("tink");
      play(vial.querySelector(".bl-vial-in"), [{ transform: "rotate(0deg)" }, { transform: "rotate(-7deg)" }, { transform: "rotate(5deg)" }, { transform: "rotate(0deg)" }], { duration: 360, easing: "ease-out" });
      return;
    }
    setPhase("busy");
    const lv0 = liqLevel();
    fed++;
    drawItemLabels(false);
    buzz(); audio.play("pour");
    const tip = { x: 68 + 10, y: SLOT_C.y - 46 }, to = geo.head;
    play(vial.querySelector(".bl-vial-in"), [{ transform: "translate(0,0) rotate(0deg)" }, { transform: "translate(6px,-16px) rotate(-30deg)", offset: 0.4 }, { transform: "translate(6px,-16px) rotate(-30deg)", offset: 0.7 }, { transform: "translate(0,0) rotate(0deg)" }], { duration: 900, easing: "ease-in-out" });
    for (let i = 0; i < 5; i++) {
      const dd = mk("i", "bl-drop"); fxl.append(dd);
      const mx = (tip.x + to.x) / 2 + rnd(-10, 10), my = Math.min(tip.y, to.y) - rnd(50, 80);
      const tf = (x, y, s) => `translate(${f1(x - 4)}px, ${f1(y - 4)}px) scale(${s})`;
      set(dd, tf(tip.x, tip.y, 0.4), 0);
      play(dd, [{ transform: tf(tip.x, tip.y, 0.4), opacity: 0 }, { transform: tf(mx, my, 1), opacity: 1, offset: 0.5 }, { transform: tf(to.x + rnd(-8, 8), to.y + rnd(-4, 8), 0.6), opacity: 0 }], { duration: 640, delay: 260 + i * 70, easing: "cubic-bezier(.3,.4,.6,1)" }).then(() => dd.remove());
    }
    play(liq, [{ transform: `scaleY(${lv0})` }, { transform: `scaleY(${liqLevel()})` }], { duration: 700, delay: 200, easing: "ease-in-out" });
    await wait(700);
    if (dead) return;
    // 低頭嗅
    audio.play("sniff");
    if (headPart && info.oil) await play(headPart.outer, [{ transform:"rotate(1.8deg)" },{ transform:"rotate(-4deg)" },{ transform:"rotate(-2deg)" },{ transform:"rotate(-4.5deg)" },{ transform:"rotate(0deg)" }], { duration: 1500, easing:"ease-in-out" });
    else if (headPart) await play(headPart.outer, [{ transform: "rotate(5deg) scale(1.01)" }, { transform: "rotate(-11deg)", offset: 0.3 }, { transform: "rotate(-8deg)", offset: 0.45 }, { transform: "rotate(-12deg)", offset: 0.6 }, { transform: "rotate(-9deg)", offset: 0.75 }, { transform: "rotate(2deg)" }], { duration: 1500, easing: "ease-in-out" });
    else await wait(900);
    if (dead) return;
    ringState(RING_ST[tension()]);
    play(glow, [{ opacity: Number(glow.style.opacity || 0.4) }, { opacity: glowLevel() }], { duration: 600 });
    vialState();
    setPhase("ready");
  }

  // ——— 關：托盤、雷達先退（小塊），再整頁拆掉；底下就是觀測鏡 ———
  let closing = null; // { out, sent }：結束那一次的結果（學會那段在演時被拆頁，也照實報一次）
  function finish(result, instant) {
    if (finished) { if (instant && closing && !closing.sent) closing.done(); return; }
    finished = true;
    hold = null;
    if (result === "left" && m && !outcome) { commitNectar(); try { G.leave(uid); } catch { /* ignore */ } }
    const out = { uid, result, fx: fxAll };
    const c = (closing = { out, sent: false, done: () => { if (c.sent) return; c.sent = true; if (!dead) teardown(); if (typeof onClose === "function") onClose(out); } });
    if (instant) { c.done(); return; }
    setPhase("closing");
    unsay(220); // 結果那行跟著退
    if (RM) set(npWrap, null, 0); // 名牌不留在學會那段上面
    const fade = RM ? Promise.resolve() : Promise.all([
      play(tray, [{ transform: "translateY(0px)", opacity: 1 }, { transform: "translateY(26px)", opacity: 0 }], { duration: 240, easing: "ease-in" }),
      play(radar, [{ opacity: 1 }, { opacity: 0 }], { duration: 220 }),
      play(npWrap, [{ opacity: 1 }, { opacity: 0 }], { duration: 220 }),
      play(ring, [{ opacity: Number(ring.style.opacity || 0) }, { opacity: 0 }], { duration: 200 }),
    ]);
    fade.then(() => society(result)).then(c.done, c.done);
  }
  // 三、11：遭遇結束、收到／逃走播完以後，照 fx 的順序叫學會：撿到琥珀、委託信完成（society.js；載不到就跳過）
  async function society(result) {
    if (result !== "caught" && result !== "fled") return;
    const evs = fxAll.filter((e) => e && (e.t === "amber_found" || e.t === "letter_done"));
    const hat = fxAll.filter((e) => e && e.t === "hatch" && e.id).map((e) => ({ id: e.id })); // 三、12：這次遭遇後蛋孵了
    if (hat.length) evs.push({ t: "hatch", list: hat });
    if (!evs.length) return;
    const so = soMod || (await Promise.race([soP, new Promise((r) => setTimeout(() => r(null), 3000))]));
    for (const e of evs) {
      if (!so || dead || (closing && closing.sent)) return;
      const fn = e.t === "hatch" ? so.playHatched : e.t === "amber_found" ? so.playAmberFound : so.playLetterDone;
      if (typeof fn !== "function") continue;
      try { await Promise.race([Promise.resolve(fn(e.t === "hatch" ? e.list : e)), new Promise((r) => setTimeout(r, 120000))]); } catch { /* 學會那段出錯：照常回觀測鏡 */ }
    }
  }
  function closeX() {
    if (phase === "page") { closeCard(); return; }
    if (phase === "closing" || finished) return;
    finish(outcome || "left");
  }

  // ——— 監聽：全綁在這頁自己的元素上 ———
  const offs = [];
  const on = (el, ev, fn, opt) => { el.addEventListener(ev, fn, opt); offs.push(() => el.removeEventListener(ev, fn, opt)); };
  const first = () => { audio.unlock(); voice.unlock(); };
  on(root, "pointerdown", first, { passive: true });
  on(root, "pointerup", first, { passive: true });
  on(root, "click", (e) => {
    first();
    const t = e.target;
    if (!(t instanceof Element) || t.closest(".bl-hap")) return;
    if (t.closest(".bl-x")) { buzz(); closeX(); return; }
    if (t.closest(".bl-again")) { buzz(); closeCard(); return; }
    const slot = t.closest(".bl-slot");
    if (slot && slot.dataset.item !== active) swapTo(slot.dataset.item);
  });
  for (const slot of Object.values(slots)) {
    on(slot, "pointerdown", (e) => startHold(e, slot));
    on(slot, "pointermove", moveHold, { passive: true });
    on(slot, "pointerup", (e) => endHold(e, true));
    on(slot, "pointercancel", (e) => endHold(e, false));
    on(slot, "lostpointercapture", (e) => { if (hold && e.pointerId === hold.id) endHold(e, true); });
  }
  let vy = null;
  on(vial, "pointerdown", (e) => { vy = { id: e.pointerId, y: e.clientY }; try { vial.setPointerCapture(e.pointerId); } catch { /* ignore */ } });
  on(vial, "pointerup", (e) => { if (!vy || vy.id !== e.pointerId) return; const d = e.clientY - vy.y; vy = null; if (d < 12) feed(); });
  on(vial, "pointercancel", () => { vy = null; });
  const stop = (e) => e.stopPropagation(); // 下拉更新（pull.js 綁在 document）不要從這頁開始
  on(root, "touchstart", stop, { passive: true });
  on(root, "touchmove", stop, { passive: true });
  on(root, "contextmenu", (e) => e.preventDefault());
  on(window, "resize", () => { fit(); });
  on(document, "visibilitychange", () => { if (document.visibilityState === "hidden") commitNectar(); });
  on(window, "pagehide", () => commitNectar());

  function teardown() {
    dead = true;
    hold = null;
    timers.forEach(clearTimeout); timers.clear();
    frames.forEach(cancelAnimationFrame); frames.clear();
    anims.forEach((x) => { try { x.cancel(); } catch { /* ignore */ } }); anims.clear();
    offs.forEach((off) => off()); offs.length = 0;
    audio.close(); voice.close();
    root.remove();
    if (addedOn) document.documentElement.classList.remove("bl-on");
  }

  // ——— 開頁：直接蓋上（桌面、鏡框），鏡片裡的景解碼完才淡入，生靈從草叢後面出來 ———
  const addedOn = !document.documentElement.classList.contains("bl-on");
  document.documentElement.classList.add("bl-on");
  document.body.append(root);
  const css = (href, key) => {
    let l = document.querySelector(`link[data-${key}]`);
    if (!l) { l = document.createElement("link"); l.rel = "stylesheet"; l.setAttribute(`data-${key}`, ""); l.href = href; document.head.append(l); }
    return l;
  };
  const links = [css(new URL("./try.css", import.meta.url).href, "bl-try"), css(new URL("./meet.css", import.meta.url).href, "bl-meet")];
  const cssReady = () => Promise.all(links.map((l) => new Promise((res) => { if (l.sheet) res(); else { l.addEventListener("load", res, { once: true }); l.addEventListener("error", res, { once: true }); later(res, 2500); } })));
  set(tray, "translateY(30px)", 0); set(radar, null, 0);
  // 第一次畫分幾格（WebKit 量過：整包一格畫完 100～160 ms）：這一格只畫鏡框與鏡片（底下觀測鏡的鏡框在同一處，看起來沒變），
  // 下一格才鋪桌面與燈（is-boot 拿掉），再下一格鏡片裡的景淡入，再下一格托盤與雷達，最後一格共鳴環與蠟印那兩層（is-boot-fx，
  // 都還是透明的）。托盤、雷達要淡入那一格才給畫。
  tray.style.visibility = "hidden"; radar.style.visibility = "hidden";
  const nextFrame = () => new Promise((res) => raf(() => res()));
  const deskOn = nextFrame().then(nextFrame).then(() => { if (!dead) root.classList.remove("is-boot"); });
  [skyEl, air, fogL, wet].forEach((el) => set(el, null, 0)); // 跟底圖一起淡入（鏡片大小，不是整頁）
  (async () => {
    await cssReady();
    if (dead || finished) return;
    fit();
    let sc;
    try { await G.ready(); sc = await G.look(); } catch { sc = null; }
    if (dead || finished) return;
    stir = sc && sc.stirs.find((x) => x.uid === uid);
    if (!stir || stir.status !== "wait") { finish("left", true); return; }
    try { const d0 = G.dex(stir.id); known0 = !!(d0 && (d0.seen || d0.got)); } catch { known0 = true; } // meet 之前（見 known0）；查不到就當認得（寧可寫真名，不多蓋「新」印）
    m = G.meet(uid, { nectar: 0 }); // 記「遇見」、拿預設道具；花蜜在第一次拋的時候才算（見檔頭）
    if (!m) { finish("left", true); return; }
    meetFx = [...(m.fx || [])]; fxAll = [...meetFx];
    sp = G.species(stir.id) || { zh: "", family: "" };
    R = G.speciesData()?.rules || {};
    wx = sc.wx;
    have = { nectar: 0, silver: 0, gold: 0, ...(m.items || G.items()) };
    active = owns(m.item) ? m.item : "bronze";
    const [inf, sm, pm] = await Promise.all([artInfo(stir.id), getJSON(new URL("scene/manifest.json", ART).href), getJSON(new URL("page/manifest.json", ART).href)]);
    if (dead || finished) return;
    info = portraitPose(inf, stir.shiny ? "" : stir.form || ""); pman = pm || {};
    if (inf.oil) { gait.classList.add("bl-mt-painted"); gait.dataset.species = inf.id; }
    hab = sceneOf(sm, stir.habitat, sc.slot, wx?.cat);
    // 鏡片裡的景：夜空與月、時辰色調、霧、雨、簷滴（座標是場景 viewBox，乘 sc 換成鏡片 px）
    const vb0 = hab.viewBox, sc0 = SCOPE.lens / Math.max(vb0[0], vb0[1]);
    const boxCss = (r) => `left:${f1(r.x * sc0)}px;top:${f1(r.y * sc0)}px;width:${f1(r.w * sc0)}px;height:${f1(r.h * sc0)}px`;
    if (hab.sky) {
      const r = hab.sky.rect || { x: 0, y: 0, w: vb0[0], h: vb0[1] };
      skyEl.innerHTML = `<img alt="" src="${hab.sky.url}" style="position:absolute;${boxCss(r)}">`;
      const mo = hab.sky.moon;
      if (mo) { const i = mk("i", "bl-mt-moon"); i.style.cssText = boxCss({ x: mo.cx - mo.r * 2.2, y: mo.cy - mo.r * 2.2, w: mo.r * 4.4, h: mo.r * 4.4 }); i.innerHTML = moonSvg(wx?.moonAge); skyEl.append(i); }
      skyEl.dataset.wx = wx?.cat || "";
    }
    const tint = hab.tint;
    let lowT = null;
    if (tint) {
      const t = mk("div", "bl-mt-tint"), o = typeof tint === "object" ? tint : { color: tint }, f = typeof tint === "object" ? fileOf(tint) : /\.(svg|png|webp)$/i.test(tint) ? tint : null;
      t.style.background = f ? `url('${sceneUrl(f)}') 0 0/100% 100%` : o.color || o.fill || "transparent";
      const op = Number.isFinite(o.opacity) ? o.opacity : Number.isFinite(o.alpha) ? o.alpha : 0.3;
      t.style.opacity = String(op);
      const blend = o.blend || o.mode || (f ? null : "multiply");
      if (blend) t.style.mixBlendMode = blend;
      air.append(t);
      // 生靈吃淡一點的色調：上面這層（蓋在生靈與苔上）改用淡的濃度；差的那一截做成生靈「底下」一層實色 multiply（景照舊一樣暗）。
      // 兩層相乘＝場景原本的色調：底層每個色版 = (1 − op·(1 − c)) ／ (1 − cr·(1 − c))。窗簷的苔在生靈前面，苔上另蓋一層同色、
      // 照苔的形狀遮罩的底層，苔跟景一樣暗。只有「一個顏色＋multiply」才這樣分；圖檔或別的混合法照原樣一層。
      const rgb = !f && blend === "multiply" ? rgbOf(o.color || o.fill) : null;
      const crOp = Number.isFinite(o.creature) ? o.creature : CR_TINT[sc.slot];
      if (rgb && Number.isFinite(crOp) && crOp >= 0 && crOp < op) {
        t.style.opacity = String(crOp);
        const low = rgb.map((c) => Math.round(Math.min(1, (1 - op * (1 - c / 255)) / (1 - crOp * (1 - c / 255))) * 255));
        const lowCss = `rgb(${low.join(",")})`;
        lowT = mk("div", "bl-mt-tint bl-mt-tintlow"); lowT.style.background = lowCss; lowT.style.mixBlendMode = "multiply";
        scene.insertBefore(lowT, cr);
        if (hab.moss) { const mt = mk("i", "bl-mt-mosst"); mt.style.background = lowCss; mt.style.setProperty("-webkit-mask-image", `url('${hab.moss}')`); mt.style.setProperty("mask-image", `url('${hab.moss}')`); mossImg.after(mt); }
      }
    }
    if (hab.fog && hab.fog.url) {
      const r = hab.fog.rect || { x: 0, y: 0, w: vb0[0], h: vb0[1] }, w = mk("div", "bl-mt-fogw"), f = mk("img");
      f.alt = ""; f.src = hab.fog.url; f.style.cssText = `position:absolute;${boxCss(r)};opacity:${hab.fog.opacity}${hab.fog.blend ? `;mix-blend-mode:${hab.fog.blend}` : ""}`;
      w.append(f); fogL.append(w);
    } else if (hab.fogSoft) fogL.insertAdjacentHTML("beforeend", `<div class="bl-mt-fogw"><i class="bl-mt-foga"></i><i class="bl-mt-fogb"></i></div>`);
    if (hab.rain) wet.insertAdjacentHTML("beforeend", `<div class="bl-rainw bl-rain-a"><div class="bl-rain"><img alt="" src="${hab.rain}"><img alt="" src="${hab.rain}"></div></div><div class="bl-rainw bl-rain-b"><div class="bl-rain"><img alt="" src="${hab.rain}"><img alt="" src="${hab.rain}"></div></div>`);
    if (hab.drip) wet.insertAdjacentHTML("beforeend", `<div class="bl-dripw"><img class="bl-drip-hang" alt="" src="${hab.drip}"><img class="bl-drip-fall" alt="" src="${hab.drip}"></div>`);
    if (hab.moss) mossImg.src = hab.moss; else mossw.hidden = true;
    root.querySelectorAll(".bl-paper, .bl-cell-paper").forEach((img) => { img.src = objectURL("paper") || new URL("page/paper.svg", ART).href; });
    const crImgs = buildCreature();
    const cellEls = await buildRadar();
    if (dead || finished) return;
    for (let g = 0; g < 2; g++) drawGauge(g, gaugeFor(g));
    root.querySelector(".bl-seal .bl-mt-sealin").innerHTML = rid(waxSeal(sp.family));
    drawPlate();
    placeItems();
    set(liq, `scaleY(${liqLevel()})`, null); vialState();
    layout();
    // 先解碼再上畫面（art.js 的隊一次最多 4 張）；收到卡上會出現的字也一起先載（見 warmFonts）
    const urls = [hab.bg, hab.moss, hab.rain, hab.drip, hab.fog?.url, hab.sky?.url].filter(Boolean);
    await Promise.race([Promise.all([decodeUrls(urls), ...crImgs.map((e) => decodeEl(e)), ...cellEls.map((e) => decodeEl(e)), warmFonts(cardList = cardFontList())]), wait(4000)]);
    if (dead || finished) return;
    await deskOn; await nextFrame();
    if (dead || finished) return;
    bg.src = hab.bg;
    [bg, lowT, skyEl, air, fogL, wet].filter(Boolean).forEach((el) => play(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: "ease-out" }));
    await nextFrame();
    if (dead || finished) return;
    drawItemLabels(false); drawRadarText(); // 字型載好了才量寬度、排紙籤
    radar.style.visibility = ""; tray.style.visibility = "";
    play(radar, [{ opacity: 0 }, { opacity: 1 }], { duration: 360, easing: "ease-out" });
    play(tray, [{ transform: "translateY(30px)", opacity: 0 }, { transform: "translateY(0px)", opacity: 1 }], { duration: 420, easing: "cubic-bezier(.2,.8,.3,1)" });
    nextFrame().then(() => { if (!dead) root.classList.remove("is-boot-fx"); })
      .then(nextFrame).then(nextFrame).then(() => { if (!dead && cardList) paintFonts(root, cardList, "bl-mt-fontwarm"); }); // 卡上的字先在桌面底下畫一遍（見 paintFonts）
    blinkLoop(); mossLoop();
    await wait(420);
    if (dead || finished) return;
    setPhase("idle");
    emerge();
  })();

  return function close() { finish(outcome || "left", true); };
}
