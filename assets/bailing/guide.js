import { objectURL, paintedImage, painted, hasObject, fieldArt } from "./objects.js";
// 百靈誌抓寶說明（#/bailing/guide；觀測鏡右下角的問號點進來；宮殿接力單三、15，2026-12-10，編輯部自訂）。
// 社長 12-07 21:4x：「首頁以後的觀測鏡點下去後 右下角要有一個問號 點進去要有圖文豐富淺顯易懂的抓寶完整說明」。
// 讀法照 v0 第 2 節最後一點：完整＝玩的人碰得到的每一項都講到（照 12-10 程式裡真的有的：火漆信、溜出溫室、每週新品種
// 已拿掉，不寫）；圖文＝每段配圖，用真的生靈圖（art.js）與遭遇、圖鑑真的器物畫法（try.js、meet.js、lens.js、society.js）；
// 淺顯＝短句、一段一件事、先講怎麼做，數字講成「大約十天一次」，從 species.json 的 rules 算，不手抄、不放百分比。
//   例外（2026-12-14）：收服與逃走的機會寫成百分比，集中在「稀有度」那一段一張表（傳說的在「傳說」段）——社長問過少見收到的機率，
//   並要稀有度寫進說明頁；別段要講就指去那張表，不再各寫一份。
//   同一天補「研究和進化差在哪」與圖鑑「溫室」紙那一句：兩件都是社長 12-11～12 在對話裡問過、說明頁沒寫的。
// 只講怎麼玩，不是名冊：示範只用赤紋雨蠑螈那一條線（試玩頁就是牠）；沒遇過的稀有、傳說、異色不放真圖（傳說畫空的金框，
// 異色只放三個色票蓋在剪影上）。另一種讀法（直接放各族代表的真圖）沒做。
// 問博物學家、稀有現身推播（三、13，12-10 02:3x `[x]`）：細節照窗 10 回覆與 game.js「稀有現身推播」、book.js askable()。
// 「問博士」那段跟圖鑑同一個條件才出現（加入過後院）；推播那段人人都有（開了出刊通知就收得到）。
//
// 只有這個檔與 guide.css 屬於這頁；路由在 app.js（#/bailing/guide[/<段>] → mountGuide({ back })，回收拾函式）。
// 全螢幕掛在 body 上（#main 有 translate；照 book.js）。class 前綴 bl-gd-，不寫 localStorage。
// 關閉：從觀測鏡來的（back＝#/bailing）history.back() 回去；書籤冷開的換成 #/bailing。
// 不能卡：一張紙一條直捲；圖框先留固定高度（iPhone 沒有捲動錨定），生靈圖捲到附近（IntersectionObserver，前後 700 px）
// 才經 art.js 解碼、解完才淡入；同一隻只抓一次。動畫只動 opacity。
import * as G from "./game.js";
import { defsSvg, closeSvg, WOOD, bellSvg, silverSvg, vialSvg, ringSvg, sealSvg, postmarkSvg, bezelSvg, twToday } from "./try.js";
import { artInfo, artEl, decodeEl, SHINY, oilFile } from "./art.js"; // SHINY：異色色票只寫在 art.js（try.js 那個同名的是舊形狀）
import { lensFace } from "./lens.js";

const RM = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const ART = (p) => fieldArt(p) || new URL(`./art/kupfer/${p}`, import.meta.url).href;
const DEMO = ["molch1", "molch2", "molch3"]; // 示範那條線（雨滴蠑螈幼體 → 赤紋雨蠑螈 → 赤金冠蠑螈）

// ——— 數字講成話（規則照 species.json rules；這裡只管怎麼說） ———
const ZH = ["零", "一", "兩", "三", "四", "五", "六", "七", "八", "九", "十"];
function zhNum(n) { // 0–999，給「大約一百二十隻」這種說法
  n = Math.round(n);
  if (n <= 10) return ZH[n];
  const d = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
  const h = Math.floor(n / 100), t = Math.floor((n % 100) / 10), u = n % 10;
  let s = "";
  if (h) s += (h === 2 ? "兩" : d[h]) + "百";
  if (t) s += (h || t > 1 ? d[t] : "") + "十"; else if (h && u) s += "零";
  if (u) s += d[u];
  return s;
}
const FRACS = [[1, 1], [9, 10], [4, 5], [3, 4], [2, 3], [3, 5], [1, 2], [2, 5], [1, 3], [1, 4], [1, 5], [1, 6], [1, 8], [1, 10], [1, 15], [1, 20], [1, 30], [1, 50]];
function chanceWord(p) { // 0.6 → 「五次大約三次」
  if (!(p > 0)) return "幾乎不會";
  if (p >= 0.92) return "幾乎每次";
  let best = FRACS[0], bd = 9;
  for (const f of FRACS) { const d = Math.abs(Math.log(p / (f[0] / f[1]))); if (d < bd) { bd = d; best = f; } }
  return best[0] === 1 ? `大約${zhNum(best[1])}次一次` : `${zhNum(best[1])}次大約${zhNum(best[0])}次`;
}
function daysWord(d) { // 平均幾天一次 → 話
  if (!(d > 0) || !Number.isFinite(d)) return "很少";
  if (d < 1.4) return "幾乎每天";
  if (d < 5.5) return `大約${zhNum(Math.round(d))}天一次`;
  if (d < 10.5) return "大約一週一次";
  if (d < 21) return "大約半個月一次";
  if (d < 45) return "大約一個月一次";
  return "好幾個月才一次";
}
const oneIn = (p) => (p > 0 ? zhNum(Math.round(1 / p)) : "很多");
const pct = (p) => `${Math.round(Math.max(0, p) * 100)}%`; // 收服、逃走的機會（只在稀有度那張表與傳說段用）
const tenths = (m) => `${zhNum(Math.round(Math.abs(m - 1) * 10))}成`; // 乘 1.3 → 「三成」、乘 0.8 → 「兩成」
// 圖鑑出不出「問博士」的條件（照 book.js askable() 原樣：加入過後院；預覽站的假伺服器也算）
const askable = () => { try { if (typeof window.__blAsk === "function") return true; const n = JSON.parse(localStorage.getItem("rm.nest") || "null"); return !!(n && typeof n.code === "string" && n.me); } catch { return false; } };
const md = (s) => { const [m, d] = String(s).split("-").map(Number); return `${m} 月 ${d} 日`; };

// ——— 器物與小插圖（器物借遭遇、圖鑑真的畫法；沒有現成的才在這裡用同一套描金、墨線畫） ———
const gilt = (d, w = 1.2) => `<path d="${d}" fill="none" stroke="#3b2306" stroke-opacity=".45" stroke-width="${w + 0.8}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="url(#bl-giltLine)" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const ink = (d, w = 1) => `<path d="${d}" fill="none" stroke="#3d2c1c" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const svg = (vb, body, cls = "") => `<svg class="bl-gd-svg ${cls}" viewBox="${vb}" aria-hidden="true" focusable="false">${body}</svg>`;
function slotSvg() { // 四個時辰：一條地平線上太陽走一圈，夜裡換成彎月與星
  const P = [[30, 64, "晨"], [90, 30, "晝"], [150, 64, "暮"], [210, 34, "夜"]];
  let g = ink("M8 74H232", 0.9) + `<path d="M8 74H232" stroke="#b8862e" stroke-opacity=".5" stroke-width=".5" transform="translate(0 3)"/>`;
  g += `<path d="M30 64Q90 2 150 64" fill="none" stroke="#7d6a4c" stroke-width=".7" stroke-dasharray="2 3"/>`;
  for (const [x, y, t] of P.slice(0, 3)) {
    if (hasObject("sun")) {
      g += paintedImage("sun", x-15, y-15, 30, 30, t==="暮" ? 'style="filter:sepia(.35) saturate(2) hue-rotate(-22deg)"' : "");
      g += `<text x="${x}" y="94" class="bl-gd-svgt">${t}</text>`;
      continue;
    }
    let rays = "";
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; rays += `M${(x + Math.cos(a) * 10).toFixed(1)} ${(y + Math.sin(a) * 10).toFixed(1)}L${(x + Math.cos(a) * 14).toFixed(1)} ${(y + Math.sin(a) * 14).toFixed(1)}`; }
    g += `<circle cx="${x}" cy="${y}" r="7.5" fill="url(#bl-gold)" stroke="#6f420c" stroke-width=".6"/>${gilt(rays, 0.8)}<text x="${x}" y="94" class="bl-gd-svgt">${t}</text>`;
  }
  const [x, y] = P[3];
  if (hasObject("moon")) {
    g += paintedImage("moon",x-11,y-11,22,22)+paintedImage("star",x-21,y-18,9,9)+paintedImage("star",x+13,y+2,6,6);
    return svg("0 0 240 100",g+`<text x="${x}" y="94" class="bl-gd-svgt">夜</text>`);
  }
  g += `<path d="M${x + 4} ${y - 10}A10 10 0 1 0 ${x + 4} ${y + 10}A8 8 0 1 1 ${x + 4} ${y - 10}Z" fill="url(#bl-gold)" stroke="#6f420c" stroke-width=".6"/>`;
  for (const [sx, sy, r] of [[x + 16, y - 8, 1.6], [x - 14, y - 16, 1.2], [x + 10, y + 14, 1]]) g += `<circle cx="${sx}" cy="${sy}" r="${r}" fill="#e9c77a"/>`;
  g += `<text x="${x}" y="94" class="bl-gd-svgt">夜</text>`;
  return svg("0 0 240 100", g);
}
function dotsSvg(t) { // 一百個點：常見、少見、稀有照 rules.tiers 的比例
  const n = { common: Math.round(t.common * 100), uncommon: Math.round(t.uncommon * 100) };
  n.rare = Math.max(0, 100 - n.common - n.uncommon);
  let g = "", i = 0;
  const col = { common: "#8a6a3a", uncommon: "#2F5597", rare: "url(#bl-gold)" };
  for (const k of ["common", "uncommon", "rare"]) for (let j = 0; j < n[k]; j++, i++) {
    const x = 12 + (i % 20) * 11.6, y = 10 + Math.floor(i / 20) * 11.6;
    g += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${k === "rare" ? 4.4 : 3.6}" fill="${col[k]}"${k === "rare" ? ' stroke="#6f420c" stroke-width=".6"' : ""}/>`;
  }
  return svg("0 0 240 66", g);
}
function shakeSvg() { // 搖三下：三道弧，一道比一道亮
  let g = "";
  for (let i = 0; i < 3; i++) {
    const x = 40 + i * 80;
    g += `<g opacity="${(0.55 + i * 0.22).toFixed(2)}">${gilt(`M${x - 22} 50Q${x} 26 ${x + 22} 50`, 1.4)}${gilt(`M${x - 14} 58Q${x} 42 ${x + 14} 58`, 1)}</g><text x="${x}" y="84" class="bl-gd-svgt">${["一", "二", "三"][i]}</text>`;
  }
  return svg("0 0 240 92", g);
}
function legendSvg() { // 傳說頁那張：沒遇過的是剪影（不放真圖），底下一根根蹤跡
  const sil = `<g opacity=".6"><image href="${esc(ART("schwan/silhouette.svg"))}" x="84" y="16" width="72" height="84" preserveAspectRatio="xMidYMid meet"/></g>`;

  if (hasObject("cameo") && hasObject("relic-schwan")) return svg("0 0 240 150",
      paintedImage("cameo",76,4,88,104) + sil
      + [86,110,134].map((x,i)=>paintedImage("relic-schwan",x,105,20,41,i===2?'opacity=".26"':"")).join(""));
  let g = `<ellipse cx="120" cy="58" rx="44" ry="50" fill="#f3e8cc" stroke="url(#bl-giltLine)" stroke-width="3"/><ellipse cx="120" cy="58" rx="38" ry="44" fill="none" stroke="#b8862e" stroke-opacity=".55" stroke-width=".7"/>`;
  g += sil;
  const feather = (x, r) => `<g transform="translate(${x} 124) rotate(${r})"><path d="M0 -20C6 -12 7 0 6 10C5 16 2 20 0 22C-2 20 -5 16 -6 10C-7 0 -6 -12 0 -20Z" fill="url(#bl-giltA)" stroke="#6f420c" stroke-width=".55"/>${gilt("M0 -19V24", 0.7)}</g>`;
  g += feather(96, -14) + feather(120, 6) + `<g opacity=".28">${feather(144, 16)}</g>`;
  return svg("0 0 240 150", g);
}
function skySvg() { // 月相與一座星：滿月、彎月、新月，右邊一座描金的星座
  let g = `<circle cx="34" cy="40" r="15" fill="#eef0f4" stroke="#66708a" stroke-width=".7"/>`;
  g += `<path d="M86 25A15 15 0 1 0 86 55A11 15 0 1 1 86 25Z" fill="#eef0f4" stroke="#66708a" stroke-width=".7"/>`;
  g += `<circle cx="128" cy="40" r="15" fill="#2a2a3a" stroke="#66708a" stroke-width=".7"/>`;
  if (hasObject("moon")) {
    g = paintedImage("moon",18,24,32,32)
      + '<defs><clipPath id="bl-gd-crescent"><path d="M85 24A16 16 0 1 0 85 56A11 16 0 1 1 85 24Z"/></clipPath></defs>'
      + `<g clip-path="url(#bl-gd-crescent)">${paintedImage("moon",64,24,32,32)}</g>`
      + paintedImage("moon",112,24,32,32,'style="filter:brightness(.25) saturate(.7)"');
  }
  for (const [x, t] of [[34, "滿月"], [80, "彎月"], [128, "新月"]]) g += `<text x="${x}" y="76" class="bl-gd-svgt">${t}</text>`;
  const S = [[168, 18], [186, 30], [204, 22], [214, 44], [194, 58]];
  g += gilt(`M${S.map((p) => p.join(" ")).join("L")}`, 0.8);
  for (const [x, y] of S) g += paintedImage("star",x-4,y-4,8,8) || `<circle cx="${x}" cy="${y}" r="2.4" fill="#f8e2a8" stroke="#6f420c" stroke-width=".4"/>`;
  g += `<text x="192" y="76" class="bl-gd-svgt">星座</text>`;
  return svg("0 0 240 84", g);
}
function staffSvg() { // 五線譜一小節，兩個音符
  let g = "";
  for (let i = 0; i < 5; i++) g += ink(`M14 ${20 + i * 8}H226`, 0.7);
  g += gilt("M14 16V60M226 16V60", 1);
  if (hasObject("note")) return svg("0 0 240 70",g+paintedImage("note",62,8,48,41)+paintedImage("note",130,1,47,42));
  for (const [x, y] of [[70, 44], [104, 36], [138, 28], [172, 40]]) g += `<ellipse cx="${x}" cy="${y}" rx="5.6" ry="4" transform="rotate(-20 ${x} ${y})" fill="#2a1d10"/>${ink(`M${x + 5} ${y - 1}V${y - 26}`, 1.1)}`;
  g += gilt("M75 18L109 10M143 2L177 14", 2.2);
  return svg("0 0 240 70", g);
}
function birdsSvg() { // 遷徙日：遠遠飛過的鳥影，一列一列
  const b = (x, y, s) => paintedImage("fly",x-12*s,y-6*s,24*s,12*s) || `<path d="M${x - 8 * s} ${y}Q${x - 4 * s} ${y - 5 * s} ${x} ${y}Q${x + 4 * s} ${y - 5 * s} ${x + 8 * s} ${y}" fill="none" stroke="#3d2c1c" stroke-width="${(1.3 * s).toFixed(2)}" stroke-linecap="round"/>`;
  let g = ink("M6 74C60 66 120 70 234 64", 0.6);
  [[40, 30, 1], [62, 22, 0.9], [84, 15, 0.8], [106, 10, 0.7], [62, 38, 0.9], [84, 45, 0.8], [150, 44, 0.6], [168, 38, 0.55], [186, 33, 0.5], [204, 29, 0.45]].forEach(([x, y, s]) => { g += b(x, y, s); });
  return svg("0 0 240 80", g);
}
function eggSvg() {
  if (hasObject("egg") && hasObject("nest")) return svg("0 0 240 100",
    paintedImage("nest", 30, 32, 180, 68) + paintedImage("egg", 93, 8, 54, 66)
    + '<path d="M99 42L108 38L116 44L125 37L133 44L141 39" stroke="#493419" stroke-width="1.4" fill="none"/>'
    + `<g style="clip-path:inset(65% 0 0)">${paintedImage("nest",30,32,180,68)}</g>`); // 苔巢裡一顆蛋，殼上一道裂
  let moss = "";
  for (let i = 0; i < 26; i++) { const x = 70 + i * 4, y = 74 + Math.sin(i * 1.7) * 3; moss += `M${x} ${y + 8}Q${x + 2} ${y} ${x + 4} ${y + 8}`; }
  const g = `<ellipse cx="120" cy="84" rx="58" ry="12" fill="#5a6a3a" opacity=".55"/>${ink(moss, 0.8)}`
    + `<ellipse cx="120" cy="56" rx="22" ry="29" fill="#f3e8cc" stroke="#6f420c" stroke-width=".8"/><ellipse cx="112" cy="46" rx="6" ry="10" fill="#fff8e6" opacity=".7"/>`
    + gilt("M104 50L110 56L116 49L123 57L130 50L136 55", 0.9);
  return svg("0 0 240 100", g);
}
function amberSvg() {
  if (hasObject("amber")) return svg("0 0 240 104",paintedImage("case",52,57,136,46)+paintedImage("amber",76,0,88,81)); // 琥珀一塊，裡面一隻小蜻蜓
  const g = `<path d="M120 12C146 16 162 38 158 62C154 84 134 96 114 92C92 88 78 70 82 48C86 28 100 10 120 12Z" fill="#d9a93c" opacity=".92" stroke="#6f420c" stroke-width=".8"/>`
    + `<path d="M104 30C112 22 128 22 136 28" fill="none" stroke="#fff3cc" stroke-width="2" opacity=".6" stroke-linecap="round"/>`
    + ink("M120 40V76", 1.4) + ink("M120 48C108 40 96 42 94 48C100 52 112 52 120 50M120 48C132 40 144 42 146 48C140 52 128 52 120 50M120 58C110 54 100 58 100 62C106 64 114 62 120 60M120 58C130 54 140 58 140 62C134 64 126 62 120 60", 0.7);
  return svg("0 0 240 104", g);
}
function lampSvg() {
  if (hasObject("lamp-pastorale") && hasObject("medal-pastorale") && hasObject("seal-avis")) return svg("0 0 240 86",
    paintedImage("lamp-pastorale",14,4,59,79) + paintedImage("medal-pastorale",87,9,66,66) + paintedImage("seal-avis",165,9,66,66)); // 套組：一盞燈、一枚銅章；族印：一枚圓印
  const g = `<path d="M48 4V20" stroke="#6f420c" stroke-width="1"/><path d="M34 22H62L58 30H38Z" fill="url(#bl-giltA)" stroke="#6f420c" stroke-width=".6"/>`
    + `<path d="M38 30C34 44 36 58 48 62C60 58 62 44 58 30Z" fill="#ffe7a8" stroke="#6f420c" stroke-width=".7"/><circle cx="48" cy="46" r="18" fill="#ffd98a" opacity=".25"/>`
    + `<circle cx="120" cy="40" r="20" fill="url(#bl-gold)" stroke="#6f420c" stroke-width=".8"/><circle cx="120" cy="40" r="15" fill="none" stroke="#fff6dc" stroke-opacity=".6" stroke-width=".6"/>`
    + `<path d="M120 28L123 37L132 40L123 43L120 52L117 43L108 40L117 37Z" fill="#6f420c" opacity=".8"/>`
    + `<circle cx="192" cy="40" r="22" fill="#7d2a32" stroke="#4a1218" stroke-width=".8"/><circle cx="192" cy="40" r="17" fill="none" stroke="#e9c77a" stroke-opacity=".7" stroke-width=".7"/>`
    + gilt("M184 50C186 40 194 32 202 30C198 38 194 44 184 50Z", 0.9) + ink("M180 46H204M180 42H204M180 38H204", 0.4)
    + `<text x="48" y="80" class="bl-gd-svgt">燈</text><text x="120" y="80" class="bl-gd-svgt">銅章</text><text x="192" y="80" class="bl-gd-svgt">族印</text>`;
  return svg("0 0 240 86", g);
}
function partySvg() { // 隨行三格：一格是牠（真的圖），兩格空著
  return `<div class="bl-gd-party"><span class="bl-gd-pcell" data-art="molch2" data-view="plate"></span><span class="bl-gd-pcell is-empty"></span><span class="bl-gd-pcell is-empty"></span></div>`;
}
const item = (html, name) => `<span class="bl-gd-item"><span class="bl-gd-itembox">${html}</span><b>${esc(name)}</b></span>`;
const frame = (id, view, cap, cls = "") => `<span class="bl-gd-frame ${cls}"><span class="bl-gd-art" ${id ? `data-art="${id}" data-view="${view}"` : ""}>${cls.includes("is-seen") ? FOOT : ""}</span><b>${esc(cap)}</b></span>`;
// 沒遇過：剪影（遮罩著色，不放真圖）；遇見過：速寫＋鉛筆框＋小腳印（跟圖鑑小格同一套四態）
const silFrame = (id, cap) => `<span class="bl-gd-frame is-none"><span class="bl-gd-sbox"><span class="bl-gd-sw"><span class="bl-gd-sil" data-mask="${esc(oilFile(id, "silhouette") || ART(`${id}/silhouette.svg`))}"></span></span></span><b>${esc(cap)}</b></span>`;
const FOOT = `<svg class="bl-gd-foot" viewBox="0 0 12 14" aria-hidden="true"><g fill="none" stroke="#4b4741" stroke-width="1.25" stroke-linecap="round"><path d="M6 8.6 2.3 3.2M6 8.6V1.6M6 8.6 9.7 3.2M6 8.6v4.2"/></g><circle cx="6" cy="8.6" r="1.3" fill="#4b4741"/></svg>`;

// ——— 內容（一段一件事；先講怎麼做） ———
function chapters(D) {
  const R = D.rules || {};
  const AR = R.arrive || {}; // 2026-12-15 起：來的時鐘（平均 meanHours 小時一場、一場 group 隻）
  const perDay = (24 / (AR.meanHours ?? 3)) * (AR.group || [1]).reduce((s, p, i) => s + p * (i + 1), 0);
  const tiers = R.tiers || { common: 0.8, uncommon: 0.17, rare: 0.03 };
  const cb = R.catch?.base || {}, fl = R.flee || {};
  // 稀有度那張表（12-14）：公式照 world.js catchProbability／throwOnce（一拋＝底×道具，封頂 cap；沒中再判逃走），這裡只排版
  const CR = R.catch || {}, cap = CR.cap ?? 0.95, itm = CR.item || {};
  const skn = (() => { try { return G.world().skillNum || {}; } catch { return {}; } })(); // 安撫、留住的倍數（rules.skills 只有說明文字）
  const TIERS = ["common", "uncommon", "rare"];
  const one = (t, k) => Math.min(cap, (cb[t] ?? 0) * (itm[k] ?? 1)); // 一拋：不抓時機、不撒花蜜
  const maxT = CR.maxThrows ?? Infinity; // 一隻最多拋幾次（2026-12-15）
  const endP = (t) => { const p = one(t, "bronze"), f = fl[t] ?? 0, q = (1 - p) * (1 - f); if (!(p + f * (1 - p) > 0)) return 0; return Number.isFinite(maxT) ? (p * (1 - q ** maxT)) / (1 - q) : p / (p + f * (1 - p)); }; // 用銅鈴拋，拋到收到、逃走或拋滿
  const often = (t) => daysWord(1 / (perDay * (tiers[t] || 0))).replace(/^大約/, "約").replace(/才?一次$/, ""); // 「約三天」「約半個月」：一隻寫在左欄，格子窄不斷行
  const rarRow = (h, f, cls = "") => `<tr${cls}><th scope="row">${h}</th>${TIERS.map((t) => `<td>${f(t)}</td>`).join("")}</tr>`;
  const rarTable = `<table class="bl-gd-tbl"><caption>最後一行：同一隻一直用銅鈴拋，拋到收到、牠逃走${Number.isFinite(maxT) ? `、或拋滿${zhNum(maxT)}次` : ""}為止。</caption>`
    + `<thead><tr><td></td>${TIERS.map((t, i) => `<th scope="col"><i class="is-${"cur"[i]}"></i>${esc(G.RARITY_ZH[t])}</th>`).join("")}</tr></thead><tbody>`
    + rarRow("動靜裡占", (t) => pct(tiers[t] || 0))
    + rarRow("多久遇到一隻", often)
    + rarRow("銅鈴一拋", (t) => pct(one(t, "bronze")), ' class="is-top"')
    + rarRow("銀響環一拋", (t) => pct(one(t, "silver")))
    + rarRow("金笛秘印一拋", (t) => pct(one(t, "gold")))
    + rarRow("沒收到會逃", (t) => pct(fl[t] ?? 0), ' class="is-top"')
    + rarRow("只用銅鈴，<br>最後收到", (t) => pct(endP(t)), ' class="is-top is-sum"')
    + `</tbody></table>`;
  const lineSp = (D.species || []).filter((s) => s.line), lineN = new Set(lineSp.map((s) => s.line)).size;
  const slots = R.slots || {};
  const mig = R.migration || {};
  const legends = (D.species || []).filter((s) => s.rarity === "legendary").length;
  const sets = D.sets || [];
  const fams = Object.values(D.families || {});
  const sealN = (() => { const m = String(R.seal?.members || "").match(/(\d+)/); if (m) return Number(m[1]); const c = {}; for (const s of D.species || []) if (s.rarity !== "legendary") c[s.family] = (c[s.family] || 0) + 1; const v = new Set(Object.values(c)); return v.size === 1 ? [...v][0] : null; })(); // 各族一樣大才寫幾種
  const sk = R.skills || {};
  const SK_SAY = G.SKILL_SAY; // 專長的話（game.js，圖鑑也用同一份）
  const skills = Object.keys(SK_SAY).filter((k) => sk[k]?.zh).map((k) => `<li><b>${esc(sk[k].zh)}</b>：${SK_SAY[k]}</li>`).join("");
  // 隨行絕技（2026-12-16）：七種專長各一招（字在 species.json rules.skills.<專長>.move），傳說各有自己的一招
  const skMv = (() => { try { return G.skillMoves(); } catch { return {}; } })();
  const moves = Object.keys(SK_SAY).filter((k) => sk[k]?.zh && skMv[k]?.zh).map((k) => `<li><b>${esc(skMv[k].zh)}</b>（${esc(sk[k].zh)}）：${esc(skMv[k].desc)}</li>`).join("");
  const ev = R.evolve || {};
  const research = (R.research?.items || []).map((t) => `<li>${esc(t)}</li>`).join("");
  const firstSlot = (k) => esc(String(slots[k] || ""));
  const nectarMax = R.catch?.nectarMax ?? 2, shards = R.silverRing?.shards ?? 3;
  const pal = R.individual || {};
  const sizeP = ((pal.giant || 0) + (pal.palm || 0)) / 2;
  const meet0 = R.legendary?.meetingCatch?.[0] ?? 0.05, meets = R.legendary?.meetingCatch?.length || 3;
  const goldLast = Math.min(R.catch?.cap ?? 0.95, (R.legendary?.meetingCatch?.[meets - 1] ?? 0.35) * (R.catch?.item?.gold ?? 2.5)); // 第三次起帶金笛（沒有必收，2026-12-11）
  const meetC = R.legendary?.meetingCatch?.length ? R.legendary.meetingCatch : [meet0]; // 留了幾根蹤跡時銅鈴一拋（world.js 照蹤跡數取，不是照見面次數；12-14 起寫百分比，跟稀有度那張表同一種寫法）
  const goldTiming = Math.min(cap, (meetC[meetC.length - 1] ?? 0.35) * (itm.gold ?? 2.5) * (CR.timing ?? 1.3));
  const egg = R.eggs || {}, amber = R.amber || {};
  const demo = (D.species || []).find((s) => s.id === "molch2") || {};
  const spById = Object.fromEntries((D.species || []).map((s) => [s.id, s]));
  const chain = (D.species || []).find((s) => (s.drawnBy || []).length && spById[s.drawnBy[0]]?.zh && s.zh); // 生態鏈的例子（world.js dynOk）
  const slipText = demo.trace?.text || "簷溝邊一道細細的濕痕，盡頭四個小趾印";

  return [
    { key: "see", title: "去哪裡看", secs: [
      { key: "lens", h: "打開觀測鏡",
        fig: `<div class="bl-gd-lensfig"><span class="bl-gd-lensface">${lensFace()}</span><i class="bl-gd-tap"></i></div>`,
        p: ["首頁有一只小小的黃銅觀測鏡。鏡片裡有東西在晃，就是窗外有動靜。", "點它，觀測鏡會放大成整個畫面。", "不用先讀報，什麼時候都能看。"] },
      { key: "view", h: "三處窗景",
        fig: `<div class="bl-gd-scope"><span class="bl-gd-scene" data-bg="${esc(ART("scene/terrace.svg"))}"></span><img class="bl-gd-mark" src="${esc(ART("trace/water.svg"))}" alt=""><span class="bl-gd-bezel">${bezelSvg()}</span></div>`,
        p: ["鏡子裡是此刻台中的窗外：窗簷、溫室林緣、露台三處。", "左右滑，或點鏡子下面方位盤上的三枚銅章，轉到另一處。", "天色、晴雨、霧、月亮和星星，都跟真的台中一樣。"] },
      { key: "slot", h: "時辰與動靜", fig: slotSvg(),
        p: ["一天分四個時辰：", `<ul class="bl-gd-ul"><li><b>晨</b>：${firstSlot("dawn")}</li><li><b>晝</b>：${firstSlot("day")}</li><li><b>暮</b>：${firstSlot("dusk")}</li><li><b>夜</b>：${firstSlot("night")}</li></ul>`,
          `動靜不分時辰，平均大約${zhNum(AR.meanHours ?? 3)}小時來一處，有時一次兩隻；平均一天大約${zhNum(Math.round(perDay))}隻。`,
          `晴轉雨、雨轉晴，新的天氣撐滿${zhNum(R.stirs?.weatherChangeHoldHours ?? 2)}小時，${chanceWord(AR.weatherChangeChance ?? 1)}會多一處。`,
          `動靜是陸續來的：剛才還靜靜的，過一會兒再看，可能就有了。來了會待${zhNum(AR.stayHours ?? 4)}小時，沒去看就走了；點進去沒收到先走開的也一樣，從牠來的那一刻算。傳說待到那個時辰結束。`] },
      { key: "trace", h: "先見蹤跡",
        fig: `<div class="bl-gd-slipfig"><img class="bl-gd-mark2" src="${esc(ART("trace/water.svg"))}" alt=""><span class="bl-gd-slip">${esc(slipText)}</span></div>`,
        p: ["有動靜的那一處，先只看得到一個記號。", "點記號，鏡子下面掛出一張紙條，寫著牠留下的痕跡；認得的會連名字一起寫。", "再點記號或紙條，牠就現身。"] },
      { key: "push", h: "博士的便條（手機通知）",
        fig: `<div class="bl-gd-note"><span class="bl-gd-noteapp">知更鳥</span><b>阿姆澤爾博士的便條</b><span>溫室外的灌木叢有不尋常的動靜……</span></div>`,
        p: ["設定裡開了「出刊通知」、玩過百靈誌的手機，就收得到。", "某個時辰窗外來了稀有或傳說、你還沒打開觀測鏡，手機會在那個時辰裡推一則博士的便條（早上七點到晚上十一點半之間）。",
          `便條不說是哪一隻；牠來了會待${zhNum(AR.stayHours ?? 4)}小時（傳說待到那個時辰結束），這段時間裡點開就到觀測鏡，看到的一定是牠。`, "那個時辰已經打開看過就不推；那天沒開過 app 也不會有。稀有和傳說本來就少，不常收到。不想收，關掉出刊通知就好。"] },
    ] },
    { key: "catch", title: "收服", secs: [
      { key: "throw", h: "按住、等最亮、往上滑",
        fig: `<div class="bl-gd-throw"><span class="bl-gd-ringbox">${ringSvg()}</span><span class="bl-gd-bellbox">${bellSvg()}</span><i class="bl-gd-up"></i></div>`,
        p: ["牠現身以後，底下托盤上擺著道具。點一樣，換到中間。", "按住它，鏡子裡圍著牠的共鳴環一縮一放。", "環最亮的那一下，往上一滑放手，就拋出去了。抓準最亮的時候放手，比較容易收到。"] },
      { key: "shake", h: "搖三下就收到", fig: shakeSvg(),
        p: ["拋中以後，鈴會搖。搖滿三下，就收到了。", `搖一兩下就停，是牠掙脫了；牠沒逃走的話，可以再拋一次${Number.isFinite(maxT) ? `，一隻最多拋${zhNum(maxT)}次` : ""}。`,
          "多容易收，看牠的稀有度和你拿的道具，見下面「稀有度」那張表。"] },
      { key: "calm", h: "讓牠安心",
        fig: `<div class="bl-gd-row">${item(vialSvg(), "雨露花蜜")}</div>`,
        p: ["共鳴環晃得越急，是牠越緊張：越稀有的越緊張，掙脫過一次也會晃得更急。晃得急只是牠的樣子，不會因此更難收。",
          `讓牠安心、也比較好收的，是這兩樣。第一次拋之前，點托盤上的雨露花蜜，撒一口讓牠放鬆，也比較好收；最多撒${zhNum(nectarMax)}口。`,
          `隨行夥伴裡有「${esc(sk.soothe?.zh || "安撫")}」本事的，遇到跟牠同一族的生靈，那一隻一現身就比較安心，也比較好收。`] },
      { key: "flee", h: "逃走與走開",
        fig: `<div class="bl-gd-row">${item(`<span class="bl-gd-xbox">${closeSvg}</span>`, "先走開")}</div>`,
        p: ["沒收到，牠可能逃走；越稀有的越容易逃（見下面「稀有度」）。逃走了，這一處就空了。",
          `右上角的 × 是先走開：牠還待在原處，從牠來的那一刻算${zhNum(AR.stayHours ?? 4)}小時內（傳說是那個時辰裡）回來可以再試。`] },
      { key: "items", h: "三樣道具",
        fig: `<div class="bl-gd-row">${item(bellSvg(), "黃銅鈴")}${item(silverSvg(), "銀響環")}${item(`<span class="bl-gd-flute" data-flute></span>`, "金笛秘印")}</div>`,
        p: [`<b>黃銅鈴</b>：一直都有，用不完。`,
          `<b>銀響環</b>：比銅鈴容易收。湊滿${zhNum(shards)}片碎片換一個；碎片在重複收到時偶爾附一片，也有夥伴會帶回來。`,
          "<b>金笛秘印</b>：最容易收。學會的委託信做完、第一次收到異色，各給一枚。",
          "拋之前會先替你擺好一樣，想換就自己點。"] },
      { key: "rarity", h: "稀有度：多常遇到、多好收", fig: `${dotsSvg(tiers)}<p class="bl-gd-key"><i class="is-c"></i>常見<i class="is-u"></i>少見<i class="is-r"></i>稀有</p>`,
        p: ["每一處動靜，先抽牠有多稀有，再抽是哪一種。越稀有的，越少來、越難收，沒收到也越容易逃：",
          rarTable,
          `抓準環最亮的那一下放手，機會多${tenths(CR.timing ?? 1.3)}（少見的銅鈴一拋 ${pct(one("uncommon", "bronze"))} 變 ${pct(Math.min(cap, one("uncommon", "bronze") * (CR.timing ?? 1.3)))}）；第一次拋之前每撒一口雨露花蜜，再多${tenths(CR.nectar ?? 1.2)}（最多${zhNum(nectarMax)}口）；隨行有「${esc(sk.soothe?.zh || "安撫同族")}」的夥伴、遇到同一族，又多${tenths(skn.soothe ?? 1.2)}。全部疊起來，一拋最多 ${pct(cap)}。`,
          `隨行有「${esc(sk.linger?.zh || "留住")}」的夥伴，逃走的機會少${tenths(skn.linger ?? 0.8)}。`,
          "遇到時，鏡框上方的黃銅名牌寫著牠的稀有度；還不認得、名字寫「？？？」的，也照寫。圖鑑裡牠那一頁，名字底下也有。",
          `傳說另有一套：第一次見面銅鈴一拋 ${pct(meetC[0])}，每逃走一次就好收一點，見下面「傳說」。圖鑑寫「琥珀」的，是學會從琥珀裡復原的古生靈，窗外遇不到。`,
          "有些種多在特別的時候出來，見下面「天地與日子」。"] },
      { key: "caught", h: "收到以後",
        fig: `<div class="bl-gd-row"><span class="bl-gd-seal">${sealSvg("molch2")}</span><span class="bl-gd-pm">${postmarkSvg(twToday())}</span></div>`,
        p: ["收到時蓋一枚蠟印，給你一張牠的卡：郵戳記下日期、時刻和台中的天氣，還有牠的身長和脾氣。",
          `偶爾遇到特別大的「巨型」或特別小的「掌心」，各大約${oneIn(sizeP)}隻一隻。`, "按「收好」，牠就收進圖鑑。"] },
    ] },
    { key: "book", title: "圖鑑與進化", secs: [
      { key: "stages", h: "圖鑑三階",
        fig: `<div class="bl-gd-frames">${silFrame("molch2", "沒遇過")}${frame("molch2", "sketch", "遇見", "is-seen")}${frame("molch2", "engraving", "收到")}${frame("molch2", "plate", "研究滿")}</div>`,
        p: ["觀測鏡左上角的小書，或宮殿棕櫚溫室的水池，都能打開圖鑑。",
          "每一種都有一頁。沒遇過的是剪影，點開看得到速寫和介紹；遇見過是鉛筆速寫，角落有個小腳印；收到是銅版畫；研究滿是手工上色的典藏頁。",,
          `研究滿的條件（隻數看稀有度）：<ul class="bl-gd-ul">${research}</ul>`,
          "目錄第一張最上面可以打字找名字，中文、德文、拉丁文都行；找到點一下就到那一頁。右邊一排小皮籤，手指按著往下滑，就快速翻過各族。",
          "每一族分成好幾張紙，上面的 1、2、3 小頁籤切換；點一格打開牠那一頁，左上「上一步」退回剛才的地方，銅鈕回目錄。",
          "目錄上，「只看沒收的」把收過的淡下去；「可以進化了」寫著靈露已滿的；最上面的細條是總進度；後面一張「近況」寫最近收到的，和此刻多半會來的。傳說、古生靈在目錄點那一行打開。牠那一頁往下捲是同一張紙的背面：出處、球探報告、蹤跡、生態。",
          "目錄最後兩張是「溫室」紙：收齊套組亮起的燈與銅章、苔巢裡的蛋、各族的族印，都記在那裡（見第五章）。"] },
      { key: "evolve", h: "靈露與進化",
        fig: `<div class="bl-gd-frames is-line">${frame(DEMO[0], "sketch", "第一階")}${frame(DEMO[1], "sketch", "第二階")}${frame(DEMO[2], "sketch", "第三階")}</div>`,
        p: [`已經收過的再收到一隻，照樣算一隻，也給那條線多${Array.isArray(ev.dropsByStage) ? `靈露（第一、二、三階各給${ev.dropsByStage.map(zhNum).join("、")}滴）` : "一滴靈露"}；偶爾還附一口花蜜或一片碎片。`,
          `第一階滴滿${zhNum(ev["1to2"] ?? 3)}滴、第二階滴滿${zhNum(ev["2to3"] ?? 5)}滴，圖鑑牠那一頁的水滴旁會出現「進化」銅鈕；點它（或長按那一頁），當場進化。還沒滿，水滴旁寫著再收幾隻。`, "進化後的樣子，野外偶爾也遇得到。"] },
      { key: "vs", h: "研究和進化差在哪",
        fig: `<div class="bl-gd-vs"><div><b>進化</b><span>變出下一種</span><i>點「進化」・用掉靈露</i></div><div><b>研究</b><span>把這一種看完</span><i>自己換頁・不花東西</i></div></div>`,
        p: [`<b>進化</b>：只有進化線上的才會——一共${zhNum(lineN)}條線、${zhNum(lineSp.length)}種，每條線的最後一階不再進化。靈露滴滿，點「進化」，靈露用掉，下一階收進圖鑑。`,
          "<b>研究</b>：每一種的頁上都有一張研究清單，就是上面「研究滿」那幾件。做到了，那一頁自己換成手工上色的典藏頁；不用按，也不花東西。",
          `已經收過的再收到一隻，兩邊一起算：研究的隻數多一隻；在進化線上的，那條線也多${Array.isArray(ev.dropsByStage) ? "" : "一滴"}靈露。拿靈露去進化，不會扣研究的隻數。`] },
      { key: "forms", h: "形態與代表", // 社長 12-12 刪掉圖鑑的「名字」那一行：這裡不再講取名
        fig: `<div class="bl-gd-namefig"><span class="bl-gd-pm is-small">${postmarkSvg(twToday())}</span><span class="bl-gd-pm is-small is-under">${postmarkSvg(twToday())}</span></div>`,
        p: ["有些種會隨季節或天氣換樣子；收過的形態，在圖鑑可以切換。", "同一種收了不只一隻，郵戳會疊成一疊；點那一疊，換一隻當代表。"] },
      { key: "shiny", h: "異色",
        fig: `<div class="bl-gd-shinies">${["moon", "gold", "blue"].map((k) => `<span class="bl-gd-shiny"><span class="bl-gd-plate"><span class="bl-gd-sil" data-mask="${esc(oilFile("molch2", "silhouette") || ART("molch2/silhouette.svg"))}" style="background-color:${SHINY[k] || "#ccc"}"></span></span><b>${esc(R.shiny?.kinds?.[{ moon: "moonwhite", gold: "goldleaf", blue: "blueware" }[k]] || "")}</b></span>`).join("")}</div>`,
        p: [`大約${oneIn(R.shiny?.rate ?? 1 / 120)}隻裡有一隻是異色：${Object.values(R.shiny?.kinds || {}).join("、")}。`, "異色那一頁傾斜手機，光會從牠身上滑過。", "第一次收到異色，學會送你一枚金笛秘印。"] },
    ] },
    { key: "world", title: "天地與日子", secs: [
      { key: "when", h: "看天出門", fig: skySvg(),
        p: ["每一種都有自己出來的時候：什麼天氣、什麼季節，還有牠最常出來的時辰。圖鑑上「出沒」那一行寫著。",
          "時辰、天氣、季節都只看常不常見：寫著「多在夜」的，白天也可能碰上，只是少；天氣、季節不對也一樣。",
          `有的多在滿月或新月前後、有的多在雨停後${zhNum(R.afterRain?.hours ?? 2)}小時內、有的多在維也納時間整點後的${zhNum(R.viennaHour?.minutes ?? 10)}分鐘裡。`,
          "星夜獸多在牠那座星座升到台中頭頂夠高的時候出來。夜裡露台的天空畫著真的星座，那座星的金線亮起來，就是牠在附近。",
          chain ? `有幾種收過另一種以後比較常來：例如收了${esc(spById[chain.drawnBy[0]].zh)}，${esc(chain.zh)}比較會跟著來。圖鑑背面「生態」那一行寫著牠跟著誰。` : ""].filter(Boolean) },
      { key: "music", h: "今日曲目", fig: staffSvg(),
        p: ["報上古典欄今天的曲子，夜裡會招來對應的樂靈：夜裡第一隻來的，可能就是牠。", "這樣收到的，卡上多一塊曲目牌。對不上作曲家的日子，由音叉一線回應。"] },
      { key: "migrate", h: "遷徙日", fig: birdsSvg(),
        p: [`一年${zhNum((mig.days || []).length)}天：${(mig.days || []).map(md).join("、")}。`,
          `那天動靜比平常多${tenths(AR.migrationRate ?? 1.5)}，窗外天邊飛過一列一列的鳥影；候鳥那天特別容易遇到。`] },
      { key: "legend", h: "傳說", fig: legendSvg(),
        p: [`傳說一共${zhNum(legends)}隻，各有出現的時候，例如月亮最圓的那幾夜、寒流的清晨、平安夜。圖鑑的「傳說」頁寫著每一隻的那一句。`,
          "只有那段時候才遇得到牠，也不是每次都會來；來的時候是多出來的一處動靜，不占原本的。",
          ...((R.gift?.days || []).length ? [`每年${(R.gift.days).map(md).join("、")}，那天進觀測鏡，會送一只寶箱，直接給一隻還沒收過的傳說（一年只出現一晚的不在裡面）；那天沒進就沒有。`] : []),
          `接下來七天裡有這種時候，觀測鏡下面會釘一張便條，寫哪幾天、什麼時辰；只說可能，不說是哪一隻。那個時辰過了、或今天已經看過窗外而牠今天不會來（首頁小鏡也算），便條上就拿掉。`,
          `每逃走一次，留下一根蹤跡，下次就好收一點——銅鈴一拋：${meetC.map((p, i) => `${i ? `${zhNum(i)}根${i === meetC.length - 1 ? "以上" : ""}` : "還沒有蹤跡"} ${pct(p)}`).join("、")}；沒收到，有 ${pct(fl.legendary ?? 0.5)} 會逃。按 × 先走開不算逃走，不留蹤跡。`,
          `留了${zhNum(meetC.length - 1)}根以上、帶著金笛秘印最有把握：一拋 ${pct(goldLast)}${pct(goldTiming) !== pct(goldLast) ? `，抓準時機最多 ${pct(goldTiming)}` : ""}。`] }, // 抓準時機也封頂在同一個數時只寫一次
    ] },
    { key: "keep", title: "夥伴與收藏", secs: [
      { key: "party", h: "帶牠隨行", fig: partySvg(),
        p: [`在圖鑑收到的那一頁，按「帶牠隨行」，最多帶${zhNum(G.PARTY_MAX || 3)}隻。`, "隨行的夥伴各有專長：", `<ul class="bl-gd-ul">${skills}</ul>`,
          ...(moves ? ["每一隻還有一招絕技，有時候才發動，發動時遭遇那一行字會寫出來。越稀有的越常發動；隨行的招都算，同一招只算一次：", `<ul class="bl-gd-ul">${moves}</ul>`,
            "傳說不用上面這幾招，各有自己的一招（照牠的出處），寫在圖鑑牠那一頁。"] : [])] },
      { key: "egg", h: "蛋", fig: eggSvg(),
        p: [`大約每${(egg.everyDays ?? (egg.perDay ? Math.round(1 / egg.perDay) : 7)) === 7 ? "週" : `${zhNum(egg.everyDays ?? Math.round(1 / egg.perDay))}天`}，苔巢裡會多一顆蛋；有隨行夥伴的話，是牠推來的。`,
          `再經過${zhNum(egg.hatchAfterEncounters ?? 5)}次遭遇，蛋就孵出來；沒收過的種比較容易孵到。`, "蛋在圖鑑「溫室」那張紙上。"] },
      { key: "amber", h: "琥珀與古生靈", fig: amberSvg(),
        p: [`遭遇時偶爾撿到一塊琥珀，大約${oneIn(amber.perEncounter ?? 1 / 150)}次一塊，會自己寄去學會。`,
          `${zhNum(amber.reviveDays ?? 3)}天後，學會把裡面的古生靈復原，那天打開觀測鏡就看得到。圖鑑「古生靈」那頁收著牠們。`] },
      { key: "letter", h: "學會委託信", fig: `<div class="bl-gd-row"><span class="bl-gd-letter" data-letter></span></div>`,
        p: ["觀測鏡書桌左下角的信封，是學會這週寄來的委託。", "每週一封。照信上說的做到，就得一枚金笛秘印。"] },
      { key: "sets", h: "套組與族印", fig: lampSvg(),
        p: [`有${zhNum(sets.length)}套名單，例如「${esc(sets[0]?.zh || "")}」「${esc(sets[1]?.zh || "")}」。收齊一套，圖鑑「溫室」紙上多亮一盞燈、多一枚銅章。`,
          "在溫室紙上點套名，看得到名單上有哪幾隻、典故是什麼；名單裡的那幾種，自己那一頁有一行「名單」，點了也到這裡。",
          `一族${sealN ? `${zhNum(sealN)}種` : "的種"}全收齊（傳說不算），那一族目錄紙的抬頭蓋上族印：${fams.map((f) => esc(f.seal?.zh || "")).filter(Boolean).join("、")}。`] },
      ...(askable() ? [{ key: "ask", h: "問博士",
        fig: `<div class="bl-gd-row"><span class="bl-gd-chip">帶牠隨行</span><span class="bl-gd-chip is-ask">問博士</span></div>`,
        p: ["圖鑑收到的那一頁，「帶牠隨行」旁邊有一顆「問博士」。", "問阿姆澤爾博士這一種的事：有三個現成的問題可以點，也可以自己打。",
          "圖鑑沒寫的，博士會推想，並且講明是推想。每天最多四十題，跟「問這篇」合計，整個後院一起算。", "每一種留最近五則問答；不要了，按兩次「清除問答」。"] }] : []),
    ] },
  ];
}

const NUM = ["一", "二", "三", "四", "五"];
const chapterHtml = (c, i) => `<section class="bl-gd-ch" id="bl-gd-${c.key}"><h2><span>${NUM[i]}</span>${esc(c.title)}</h2>${c.secs.map((s) => `
    <article class="bl-gd-sec" id="bl-gd-${s.key}"><h3>${esc(s.h)}</h3><figure class="bl-gd-fig">${s.fig}</figure>${s.p.map((t) => (/^<(ul|table)/.test(t) ? t : `<p>${t}</p>`)).join("")}</article>`).join("")}</section>`;
// 第一次開頁只建頁頂與第一章（WebKit 量到一次建完 25 段，開頁那一秒 47～50 格），其餘各章淡入後一章一章接在下面
function pageHtml(chs, upTo) {
  const toc = chs.map((c, i) => `<button type="button" class="bl-gd-tocb" data-go="${c.key}"><span>${NUM[i]}</span>${esc(c.title)}</button>`).join("");
  const body = chs.slice(0, upTo).map(chapterHtml).join("");
  return `<div class="bl-gd-desk" style="background-image:url(&quot;${WOOD}&quot;)"></div><div class="bl-gd-lamp"></div>
<div class="bl-gd-scroll"><div class="bl-gd-paper">
  <header class="bl-gd-head"><h1>百靈誌　怎麼玩</h1><p>從觀測鏡看出去，遇見、收服、養成</p><nav class="bl-gd-toc">${toc}</nav></header>
  ${body}<div class="bl-gd-more"></div>
  <p class="bl-gd-end">有哪幾種，翻圖鑑看；這裡只講怎麼玩。</p>
</div><div class="bl-gd-tail"></div></div>
<div class="bl-gd-top"><button type="button" class="bl-gd-x" aria-label="關閉">${closeSvg}</button></div>`;
}

let cssP = null;
function css() {
  if (cssP) return cssP;
  let l = document.querySelector("link[data-bl-guide]");
  if (!l) { l = document.createElement("link"); l.rel = "stylesheet"; l.dataset.blGuide = ""; l.href = new URL("./guide.css", import.meta.url).href; document.head.append(l); }
  cssP = new Promise((res) => { if (l.sheet) res(); else { l.addEventListener("load", res, { once: true }); l.addEventListener("error", res, { once: true }); setTimeout(res, 2500); } });
  return cssP;
}

/** #/bailing/guide[/<段>]。opts.back：進來前的網址（app.js 的 cameFrom）。回收拾函式。 */
export function mountGuide(opts = {}) {
  const back = String(opts.back || "");
  const root = document.createElement("div");
  root.className = "bl-guide";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", "百靈誌怎麼玩");
  root.innerHTML = `<div class="bl-defs" aria-hidden="true">${defsSvg()}</div>`;
  let dead = false;
  const offs = [], timers = new Set();
  const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); if (!dead) fn(); }, ms); timers.add(id); };
  let io = null, chs = [], built = 0;
  function watch(scope) { // 生靈圖、場景、剪影、信封：捲到附近才讀
    const boxes = [...scope.querySelectorAll("[data-art], [data-mask], [data-bg], [data-letter], [data-flute]")];
    if (io) boxes.forEach((b) => io.observe(b)); else boxes.forEach(queue);
  }
  function addChapter() {
    const more = root.querySelector(".bl-gd-more");
    if (!more || built >= chs.length) return;
    const t = document.createElement("template");
    t.innerHTML = chapterHtml(chs[built], built);
    const sec = t.content.firstElementChild;
    more.before(sec);
    built++;
    watch(sec);
  }
  document.documentElement.classList.add("bl-gd-on");
  document.body.append(root);

  const close = () => {
    if (/^#\/bailing\/?$/.test(back) && history.length > 1) history.back();
    else location.hash = "#/bailing";
  };
  on(root, "click", (e) => {
    const t = e.target instanceof Element ? e.target : null;
    if (!t) return;
    if (t.closest(".bl-gd-x")) { close(); return; }
    const go = t.closest(".bl-gd-tocb");
    if (go) { while (built < chs.length && !root.querySelector(`#bl-gd-${go.dataset.go}`)) addChapter(); const el = root.querySelector(`#bl-gd-${go.dataset.go}`); if (el) jump(el); }
  });
  const stop = (e) => e.stopPropagation(); // 下拉更新（pull.js 綁在 document）不要從這頁開始
  on(root, "touchstart", stop, { passive: true });
  on(root, "touchmove", stop, { passive: true });

  function jump(el) {
    const sc = root.querySelector(".bl-gd-scroll");
    if (!sc) return;
    const y = el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - 8;
    sc.scrollTo({ top: Math.max(0, y), behavior: RM ? "auto" : "smooth" });
  }

  // 一次只做一個（WebKit 量到進化那排三張同時解，捲動停 116 ms）
  let chain = Promise.resolve();
  const queue = (box) => { chain = chain.then(() => (dead ? null : fill(box))).catch(() => {}); };
  // 生靈圖：捲到附近才讀、解完才淡入（同一隻同一看法只做一次）
  async function fill(box) {
    if (box.dataset.done) return;
    box.dataset.done = "1";
    if ("flute" in box.dataset) { // 金笛借遭遇的畫法（meet.js 119 KB：捲到才載，不放在開頁那一下）
      import("./meet.js").then((m) => { if (!dead && typeof m.fluteSvg === "function") box.innerHTML = m.fluteSvg(); }).catch(() => {});
      return;
    }
    if ("letter" in box.dataset) { // 學會的信封（society.js 畫；載不到就不放）
      import("./society.js").then((m) => { if (dead) return; const el = m.letterSeal?.(); if (el instanceof Element) { el.removeAttribute("role"); el.tabIndex = -1; el.setAttribute("aria-hidden", "true"); box.append(el); } }).catch(() => {});
      return;
    }
    if (box.dataset.mask) { box.style.webkitMaskImage = box.style.maskImage = `url("${box.dataset.mask}")`; box.classList.add("is-in"); return; }
    if (box.dataset.bg) {
      const im = new Image(); im.decoding = "async"; im.alt = ""; im.src = box.dataset.bg;
      try { await im.decode(); } catch { /* 壞圖照放 */ }
      if (dead) return;
      box.append(im); requestAnimationFrame(() => box.classList.add("is-in")); return;
    }
    try {
      const info = await artInfo(box.dataset.art);
      if (dead) return;
      const el = artEl(info, { view: box.dataset.view || "plate", alt: "" });
      await decodeEl(el, { timeout: 4000 });
      if (dead) return;
      box.append(el);
      requestAnimationFrame(() => box.classList.add("is-in"));
    } catch { /* 讀不到就留空框 */ }
  }

  (async () => {
    let D = null;
    try { await G.ready(); D = G.speciesData(); } catch { /* 下面改直接讀種類表 */ }
    if (!D) { try { D = await fetch(new URL("./species.json", import.meta.url)).then((r) => r.json()); } catch { D = {}; } }
    await css();
    if (dead) return;
    chs = chapters(D || {});
    // 書籤帶段名（#/bailing/guide/legend）：那一段在後面幾章的話，一開始就全建（直接捲過去，不能等）
    const key = (location.hash.split("/")[3] || "").replace(/[^\w-]/g, "");
    const inFirst = !key || chs[0].key === key || chs[0].secs.some((x) => x.key === key);
    built = inFirst ? 1 : chs.length;
    root.insertAdjacentHTML("beforeend", pageHtml(chs, built));
    const sc = root.querySelector(".bl-gd-scroll");
    if (typeof IntersectionObserver === "function") io = new IntersectionObserver((ents) => { for (const en of ents) if (en.isIntersecting) { io.unobserve(en.target); queue(en.target); } }, { root: sc, rootMargin: "700px 0px" });
    watch(root);
    const target = key && root.querySelector(`#bl-gd-${key}`);
    if (target) sc.scrollTop = target.getBoundingClientRect().top - sc.getBoundingClientRect().top - 8;
    requestAnimationFrame(() => requestAnimationFrame(() => { if (!dead) root.classList.add("is-on"); })); // 隔一格才加，淡入才真的走
    later(() => root.classList.add("is-on"), 400);
    // 其餘各章：淡入走完，一章隔一段接一章（接在畫面以下，不推動正在看的字）
    const step = () => { if (dead || built >= chs.length) return; addChapter(); later(step, 140); };
    later(step, 520);
  })();

  return () => {
    dead = true;
    io?.disconnect();
    offs.forEach((f) => f());
    timers.forEach((id) => clearTimeout(id));
    root.remove();
    document.documentElement.classList.remove("bl-gd-on");
  };
}
