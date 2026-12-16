import { objectURL, paintedImage, painted, hasObject, relicArt } from "./objects.js";
// 百靈誌圖鑑（#/bailing/book 開目錄，#/bailing/book/<id> 直接開那一種；三、4 的三隻示範頁 → 三、10 照存檔走；編輯部自訂，2026-12-08）。
// 資料只經 game.js（await G.ready() 後 G.dex／G.canEvolve／G.evolveNow／G.setRep／G.rename），字從 species.json 讀，這裡不抄字
//   （專長的白話 G.SKILL_SAY、傳說出現那一句 G.LEGEND_LINE 也在 game.js，跟說明頁、觀測鏡便條同一份）；
// 生靈的圖一律經 art.js 讀（沒有自己圖的種留白：artEl 回 data-bl-empty 的空位）。
// 一種一頁，照圖鑑三階（v0 晚加選）：
//   沒遇過＝也有頁（社長 12-15「我想要沒遇過就可以看速寫和圖鑑內容」：頁面照樣看速寫，遇見寫「還沒有」；目錄小格是剪影，社長 12-15「沒遇過還是剪影好了」）；
//   只遇過＝鉛筆速寫頁（速寫、名字、稀有度、遇見過的天氣、小腳印）；
//   收到＝銅版畫頁（試玩頁那張圖鑑紙：正面＝四籤、形態、名字／身長／脾氣、郵戳蠟印、名字三行、族、稀有度、出沒、進化；
//   往下捲是同一張紙的背面＝出處、球探報告、蹤跡、生態）；研究滿＝同一頁預設換成手工上色（典藏籤這時才開）。
//   研究與隨行（社長 12-11 勾選）：正面紙邊最上面一行「研究 ☑☑☐」，點了捲到正面與背面之間夾的一張小卡（研究打勾清單附現況、
//   這一種的隨行專長與白話效果；背面已經滿了）。
//   異色籤只在收過異色時出（點一次換一色，只輪收過的色）；收過的形態可以切（art.js 只有典藏、異色帶形態）。
// 代表那一隻：郵戳（日期、時刻、台中天氣）、大小、脾氣。郵戳疊成一疊＝不只一隻，點那一疊換下一隻當代表。（「名字」那一行社長 12-12 要刪掉）
// 靈露：水滴圖示，滴滿就在正面長按、或點水滴旁的「進化」銅鈕，當場進化（G.evolveNow），翻到新的那一頁；還沒滿寫「再收 2 隻」。
// 異色會閃：異色那頁傾斜手機，光從牠身上滑過（照 motion.js tiltGrant 的做法；iPhone 在一次點擊裡問；沒有感測器就不閃）。
// 沒有左右翻（社長 12-11 要拿掉：往下捲就都有了）：圖鑑只有往下捲的目錄——第一張是目錄頁（點一行跳到那一部分），
//   接著隨行、每族 n 張紙（進化線一排一條／不進化的，張數由 book_index.js paginateFamily 從資料算）、溫室；點小格打開那一種的頁，傳說、古生靈在目錄頁點那一行打開；左上銅鈕回目錄
//   （回到剛才捲到的地方）。頁的排法（slots）只當登記表用：目錄＝第 0 頁，之後全部的種、最後傳說、古生靈，不照順序翻。
// 畫面上只放此刻這一頁（幾百種不一次畫完），其他從畫面拿下、記幾頁在手邊。
// 三、11（學會員）：兩頁（12-10 起排在認得的種之後、最後兩頁）——「傳說」（#/bailing/book/legends；社長 12-11 勾選起是「傳說星曆」：
//   照下一次出現由近到遠一隻一列——小金框（沒遇過＝空框、名字？？？）、出現的時候、下一次的日子與時辰、這週／今天的紅章、留下的蹤跡；
//   看天氣的那幾隻排最後「看天氣」一段，寫月份）與「古生靈」（#/bailing/book/amber：學會寄回來復原的那幾種，
//   一個玻璃面的標本木盒，一種一格；沒復原的格子空著、標籤空白）。遇過的傳說、復原過的古生靈點了翻到牠那一頁。資料照 G.legends()／G.amber()／G.dex()。
// 三、12（社長 12-09 23:2x「搬進圖鑑」：本來在棕櫚溫室的蛋、燈、銅章、族印）：目錄最後一張「溫室」紙——上面一道穹頂肋拱垂著八盞燈
//   （一套一盞，收齊才亮；燈的樣子照 species.json sets[].lamp），中間苔巢裡的蛋（快孵的殼上一道裂），下面兩排八格銅章（收齊才有，照 sets[].medal）；
//   族印蓋在那一族目錄紙抬頭的右端（一族收齊才蓋，照 families[].seal.look）。資料照 G.house()。都不能點。
//   社長 12-11 勾選「溫室紙寫字」起溫室是兩張紙：燈與銅章一套一行（收了幾種／幾種）；蛋「再遇到 N 次就孵」與六族族印收齊了沒。
//   社長 12-12「都做」：套名那幾行可以點，打開名單小卡（名單上有哪幾隻、典故）；名單裡的那幾種，正面（速寫頁也是）多一行「名單」，點了到同一處。
// 社長 12-11 勾選七項（圖鑑要看得懂）：畫面上可以寫字與數字——目錄進度「已收 7／18」、還差幾滴、研究打勾、隨行幾隻與專長、
//   傳說星曆的日子、溫室各套收了幾種（取代 v0 第 12 節「不放計數、提示小字」的舊做法）；字要白話、短，最小 12 px，不放百分比。
// 只有這個檔、book.css 屬於這頁；class 前綴 bl-bk-。動畫只動 transform 與 opacity；
// prefers-reduced-motion 時直接切換、不閃。離開這頁（app.js 的 cleanup）時拆掉所有監聽、計時器、動畫與 blob 網址。
import { defsSvg, sealSvg, laurelSvg, postmarkSvg, closeSvg, plaqueSvg, WOOD, VIEWS, UNDER } from "./try.js";
import { artInfo, artEl, artSrcs, decodeUrls, decodeEl, SHINY, oilFile } from "./art.js";
import * as G from "./game.js";
import { partyKey } from "./world.js"; // 隨行專長的鍵（安撫記成 soothe:<族>）；G.world() 就是給 world.js 純函式用的
import * as BI from "./book_index.js"; // 純函式：小格四態、研究清單（之後的分頁、搜尋、上一步疊也在這裡）
const { WX1, CATS } = BI;

const SIL = { molch3: "kupfer/molch3/silhouette.svg" }; // 畫好剪影、還沒有 manifest 的（art.js 讀不到，下一階的橢圓框照舊直接指檔）
// 中文：棲地與時辰照《百靈誌_系統設計_v0》第 3 節；天氣、季節、月相、郵戳天氣、大小是編輯部自訂（species.json 沒寫中文）
const HAB = { eaves: "窗簷", edge: "溫室林緣", terrace: "露台" };
const SLOT = { dawn: "晨", day: "晝", dusk: "暮", night: "夜" };
const WEA = { clear: "晴天", cloudy: "陰天", fog: "霧天", rain: "雨天", storm: "雷雨天" };
const SEA = { spring: "春", summer: "夏", autumn: "秋", winter: "冬" };
const MOON = { full: "滿月前後", new: "新月前後", crescent: "彎月的時候" };
const RAR = G.RARITY_ZH; // 稀有度的字只寫在 game.js（遭遇名牌、說明頁同一份）
const SIZE = { giant: "巨型", palm: "掌心" };
const SHINY_KEYS = ["moon", "gold", "blue"]; // 異色籤點一次換一色的順序（art.js 的順序）
const PM_INK = { moon: "#66708a", gold: "#94661a", blue: "#2F5597" }; // 異色那隻的郵戳墨色

const winLine = (lg) => G.LEGEND_LINE[lg.window] || String(lg.windowZh || "").replace(/（[^）]*）/g, "").trim();
// 蹤跡：照 species.json trace.kind 畫（24×60，描金）；不在表上的畫成羽毛。有信物油畫（objects.js relic-<傳說 id>）就用油畫
const TRACE_SHAPE = { 月羽: "feather", 火羽: "feather", 金羽: "feather", 星鱗: "scale", 鱗片: "scale", 落鞘: "sheath", 鬚: "whisker", 鹿角: "antler", 根鬚: "root", 鬃毛: "mane", 霜毛: "mane", 鐘銅: "shard",
  // 2026-12-15（500 種）多的十二隻傳說：信物油畫還沒到之前的描金線圖
  金火羽: "feather", 紅絨: "feather", 火星: "shard", 燭影: "sheath", 水痕: "scale", 金鱗: "scale", 銀穗: "root", 金霧: "whisker", 流蘇: "mane", 光痕: "sheath", 琴弦: "whisker", 金箔: "shard" };
const TR_ROT = [-14, 9, -5, 15, -10, 4, -16, 11, -3, 13, -8, 6];
function traceGlyph(kind, id) {
  const relic = relicArt(id); if (relic) return relic;
  const sh = TRACE_SHAPE[kind] || "feather", ink = "#6f420c", hi = "#fff6dc";
  const line = (d, w) => `<path d="${d}" fill="none" stroke="#3b2306" stroke-opacity=".55" stroke-width="${w + 0.9}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="url(#bl-giltLine)" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  let g = "";
  if (sh === "feather") {
    let barbs = ""; for (let i = 0; i < 10; i++) { const y = 11 + i * 4; barbs += `M12 ${y}L${f1(17.6 - i * 0.12)} ${y - 3.4}M12 ${y}L${f1(6.4 + i * 0.12)} ${y - 3.4}`; }
    g = `<path d="M12 5C17.6 11 19.6 23 18.6 35C17.8 43 15 48.6 12 51C9 48.6 6.2 43 5.4 35C4.4 23 6.4 11 12 5Z" fill="url(#bl-giltA)" stroke="${ink}" stroke-width=".55"/>`
      + `<path d="${barbs}" stroke="${ink}" stroke-width=".38" opacity=".75"/><path d="M5.6 31L9.4 32.6M18.2 24L14.8 25.8" stroke="#f3e6c6" stroke-width=".9"/>`
      + `<path d="M12.9 8.4C15.6 14 16.7 24 16 34" fill="none" stroke="${hi}" stroke-width=".55" opacity=".75"/>${line("M12 6V58", 0.9)}`;
  } else if (sh === "scale") {
    g = `<path d="M12 12C18.6 12 21.6 19 21.2 27C20.8 36 16.6 43.4 12 47C7.4 43.4 3.2 36 2.8 27C2.4 19 5.4 12 12 12Z" fill="url(#bl-giltA)" stroke="${ink}" stroke-width=".6"/>`
      + `<path d="M5 22C9 19.6 15 19.6 19 22M5.6 29C9.6 26.6 14.4 26.6 18.4 29M7.2 36C10 34 14 34 16.8 36M12 14V45" fill="none" stroke="${ink}" stroke-width=".45" opacity=".7"/>`
      + `<path d="M6.6 17.6C8.6 14.8 11.6 14 14.4 14.4" fill="none" stroke="${hi}" stroke-width=".7" stroke-linecap="round" opacity=".8"/>`;
  } else if (sh === "sheath") {
    let dots = ""; for (let r = 0; r < 7; r++) for (let c = 0; c < 2; c++) dots += `<circle cx="${f1(12.4 + c * 2.8 - r * 0.1)}" cy="${16 + r * 5}" r=".55"/>`;
    g = `<path d="M10 8C16.8 8 19.4 18 18.8 32C18.2 44 14.6 52 11 54C8.6 50 7 40 7.2 28C7.4 16 8 9 10 8Z" fill="url(#bl-giltA)" stroke="${ink}" stroke-width=".6"/>`
      + `<g fill="${ink}" opacity=".6">${dots}</g><path d="M10.4 9C9 24 9.6 42 11 53" fill="none" stroke="${ink}" stroke-width=".6"/><path d="M15.6 12C17.4 18 17.8 26 17.4 32" fill="none" stroke="${hi}" stroke-width=".6" opacity=".7"/>`;
  } else if (sh === "whisker") {
    g = `<path d="M6 56C9 46 16 40 15 28C14 18 8 14 11 4L12.6 4.4C10.2 14 16.4 18 17.2 28C18.2 40 11.2 47 7.6 56.4Z" fill="url(#bl-giltA)" stroke="${ink}" stroke-width=".5"/><path d="M11.8 6C10.8 14 15.4 18 16 27" fill="none" stroke="${hi}" stroke-width=".45" opacity=".75"/>`;
  } else if (sh === "antler") {
    g = line("M8 57C9.4 45 11.4 33 9.4 19C8.6 13 7 8.6 5 4.6M10.4 41C14 37 17 34.4 19 28.6M9.8 28.6C13.2 24.6 15.2 20.4 15.6 14.2M8.6 15.6C10.4 12 12 9.6 12.6 6", 1.9)
      + `<path d="M7.6 56C8.6 52 9.4 49 9.6 46" fill="none" stroke="${ink}" stroke-width=".5" stroke-dasharray="1 1.2" opacity=".7"/>`;
  } else if (sh === "root") {
    g = line("M12 4C12 18 11 26 9 34C7.6 41 5 48 4 56M11 22C14 28 17 32 19 40M9.4 32C11 38 12 46 13 55M10 40C7.4 44 6.2 48 6.4 52M17 35C19 37 20.4 37.4 21.6 37", 1.15)
      + `<ellipse cx="12" cy="5" rx="2.6" ry="1.8" fill="url(#bl-giltA)" stroke="${ink}" stroke-width=".5"/>`;
  } else if (sh === "mane") {
    g = line("M12 54C10 42 5.6 28 7.8 6M12 54C12.2 40 11 24 13 4.6M12 54C14.2 42 18.4 28 16.2 7.6M12 54C11 45 8.8 35 10 19M12 54C13 45 15.2 36 14.2 22", 1.05)
      + `<rect x="9.4" y="50" width="5.2" height="6.4" rx="1.2" fill="url(#bl-giltA)" stroke="${ink}" stroke-width=".5"/><path d="M9.6 52.4H14.4" stroke="${ink}" stroke-width=".4"/>`;
  } else {
    g = `<path d="M5 14L17 8.4L21 22L18.4 40L8 46.4L3 30Z" fill="url(#bl-brassV)" stroke="${ink}" stroke-width=".6" stroke-linejoin="round"/>`
      + `<path d="M4.4 24C9 22 15 20.4 20.2 20.4M3.8 32C9 31 14 30 19.4 29.2" fill="none" stroke="#3b2306" stroke-width=".7" opacity=".7"/><path d="M4.6 24.8C9 23 15 21.4 20 21.4" fill="none" stroke="${hi}" stroke-width=".4" opacity=".6"/>`
      + `<path d="M6.4 15.6L16.4 10.8" stroke="${hi}" stroke-width=".7" stroke-linecap="round" opacity=".7"/>`;
  }
  return `<svg viewBox="0 0 24 60" aria-hidden="true">${g}</svg>`;
}
// 傳說的金框（160×188）：兩圈描金、一圈珠、頂上一顆星、底下兩枝月桂
let medalC = "";
const medalSvg = () => medalC || (medalC = (() => {
  if (hasObject("cameo")) return painted("cameo","bl-bk-medal",160,188);
  let beads = ""; for (let i = 0; i < 56; i++) { const a = (i / 56) * Math.PI * 2; beads += `<circle cx="${f1(80 + 70.4 * Math.cos(a))}" cy="${f1(92 + 83.4 * Math.sin(a))}" r=".9"/>`; }
  let leaves = "";
  for (const side of [-1, 1]) for (let i = 0; i < 6; i++) {
    const a = Math.PI / 2 + side * (0.16 + i * 0.13), x = 80 + 78 * Math.cos(a), y = 92 + 92 * Math.sin(a), r = (a * 180) / Math.PI + (side > 0 ? 90 : -90);
    for (const k of [-1, 1]) leaves += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="6" ry="2.1" transform="rotate(${f1(r + k * 38)} ${f1(x)} ${f1(y)}) translate(${f1(k * 4.4)} 0)"/>`;
  }
  return `<svg class="bl-bk-medal" viewBox="0 0 160 188" aria-hidden="true">
<ellipse cx="81.6" cy="95" rx="77" ry="90" fill="#2a1805" opacity=".3"/>
<ellipse cx="80" cy="92" rx="76" ry="89" fill="url(#bl-bk-night)"/>
<ellipse cx="80" cy="92" rx="66" ry="79" fill="url(#bl-bk-parch)"/>
<ellipse cx="80" cy="92" rx="76" ry="89" fill="none" stroke="url(#bl-giltA)" stroke-width="5.6"/>
<ellipse cx="80" cy="92" rx="72.4" ry="85.4" fill="none" stroke="#6f420c" stroke-width=".6"/>
<g fill="url(#bl-giltA)">${beads}</g>
<ellipse cx="80" cy="92" rx="66" ry="79" fill="none" stroke="url(#bl-giltLine)" stroke-width="1.3"/>
<ellipse cx="80" cy="92" rx="63.4" ry="76.4" fill="none" stroke="#a8741f" stroke-width=".4" opacity=".7"/>
<g fill="url(#bl-giltA)" stroke="#6f420c" stroke-width=".3">${leaves}</g>
<path d="M80 -6.4L83 2.2L92 2.4L84.8 7.8L87.4 16.4L80 11.2L72.6 16.4L75.2 7.8L68 2.4L77 2.2Z" fill="url(#bl-giltA)" stroke="#6f420c" stroke-width=".5"/>
<circle cx="80" cy="5.6" r="1.6" fill="#fff6dc" opacity=".8"/>
</svg>`;
})());
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
const labelDate = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || "")); return m ? `Taichung, ${+m[3]}. ${ROMAN[+m[2] - 1]}. ${m[1]}` : ""; };

const W0 = 402; // 社長的 iPhone 寬
const SW = 372; // 紙寬（跟試玩頁的圖鑑頁一樣）
const GAP = 10; // 一張紙與下一張之間
const HOLD = 750; // 長按進化要按住多久（毫秒）
const KEEP = 9; // 手邊最多留幾頁（畫好、拿下畫面的）
const RM = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

const f1 = (v) => Math.round(v * 10) / 10;
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// 段落最後四個字綁在一起：末行不會只剩一兩個字（WebKit 的 text-wrap: pretty 會把整段排短、兩端對齊後字被拉開，所以不用它）
const tail = (s) => { const a = [...String(s ?? "")]; return a.length <= 6 ? esc(a.join("")) : `${esc(a.slice(0, -4).join(""))}<span class="bl-bk-nb">${esc(a.slice(-4).join(""))}</span>`; };
const url = (p) => new URL(p, import.meta.url).href;
// 三、13 問博物學家（社長 12-10 挑「ㄧ 甲 子」：跟「帶牠隨行」並排、阿姆澤爾博士回答、沒記載的可以推想但講明）：
// 有後院的手機才有（跟「問這篇」同一個條件，rm.nest）；驗收台的 window.__blAsk 也算。點了載 ask.js
const askable = () => { try { if (typeof window.__blAsk === "function") return true; const n = JSON.parse(localStorage.getItem("rm.nest") || "null"); return !!(n && typeof n.code === "string" && n.me); } catch { return false; } };
const ASK_BTN = `<button type="button" class="bl-bk-ask"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 3C13 4 8 9 6 16l-2 5 2-1c1-3 3-5 5-6-2 0-3 0-4 1 2-6 7-10 13-12z" fill="currentColor"/></svg>問博士</button>`;
const join = (a, last) => (a.length < 2 ? a[0] || "" : `${a.slice(0, -1).join("、")}${last}${a[a.length - 1]}`);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// 動作感應（照 assets/motion.js 的 tiltGrant）：iPhone 只在一次點擊裡問得到，問過就記著；別的手機不用問；電腦沒得傾斜。
// 不 import motion.js：子資料夾 import ../ 的檔，正式站版本化後會載成兩份（踩過的坑「發佈」）。
let tiltOk = null;
async function tiltGrant() {
  if (tiltOk !== null) return tiltOk;
  const E = typeof window !== "undefined" ? window.DeviceOrientationEvent : null;
  if (!E || RM || !matchMedia("(pointer: coarse)").matches) return (tiltOk = false);
  if (typeof E.requestPermission !== "function") return (tiltOk = true);
  try { return (tiltOk = (await E.requestPermission()) === "granted"); } catch { return false; } // 不在點擊裡：還不知道，下次點再問
}

// 出沒條件寫成一句話
function whereText(sp, D) {
  if (sp.window) { const w = D.windows?.[sp.window]; return w?.zh ? `${w.zh}。` : ""; } // 傳說：windows 表的那個窗口
  const w = sp.where;
  if (!w) return "";
  const we = w.weather || [];
  const wea = ["clear", "cloudy", "rain"].every((k) => we.includes(k)) ? "不論晴雨" : join(we.map((k) => WEA[k]).filter(Boolean), "或");
  const slots = (w.slot || []).map((k) => SLOT[k]).filter(Boolean);
  const when = slots.length >= 4 || !slots.length ? "的任何時辰" : `，多在${slots.join("、")}`; // 時辰只是常不常見，別的時辰也可能碰上（2026-12-15）
  const star = sp.star && D.stars?.[sp.star]?.zh;
  const sky = [star ? `${star}升到頭頂時` : "", MOON[sp.moon] ? `多在${MOON[sp.moon]}` : ""].filter(Boolean).join("，"); // 2026-12-15 起月相、季節、天氣也只是常不常見
  const hab = join((w.habitat || []).map((k) => HAB[k]).filter(Boolean), "或");
  const sea = (w.season || []).map((k) => SEA[k]).filter(Boolean);
  return `${wea}${when}${sky ? `，${sky}` : ""}，在${hab}；${sea.length >= 4 ? "一年四季都有" : `多在${sea.join("、")}`}。`;
}

// 潛力星：五顆，0.5 一級
function starsSvg(p, id) {
  const s = 13, g = 3, n = 5, w = n * s + (n - 1) * g, v = Math.max(0, Math.min(5, Number(p) || 0));
  const fill = Math.floor(v) * (s + g) + (v % 1 ? s / 2 : 0);
  if (hasObject("rating")) {
    const row = Array.from({length:n},(_,i)=>paintedImage("rating",i*(s+g),0,s,s)).join("");
    return `<svg class="bl-bk-stars" viewBox="0 0 ${w} ${s}" width="${w}" height="${s}" role="img" aria-label="${v} 顆星，滿分 5 顆"><defs><clipPath id="oi-rank-${id}"><rect width="${fill}" height="${s}"/></clipPath></defs><g style="filter:grayscale(1);opacity:.34">${row}</g><g clip-path="url(#oi-rank-${id})">${row}</g></svg>`;
  }
  const star = (cx) => { let d = ""; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? s * 0.22 : s * 0.5; d += `${i ? "L" : "M"}${f1(cx + r * Math.cos(a))} ${f1(s / 2 + 0.6 + r * Math.sin(a))}`; } return `<path d="${d}Z"/>`; };
  let all = ""; for (let i = 0; i < n; i++) all += star(s / 2 + i * (s + g));
  return `<svg class="bl-bk-stars" viewBox="0 0 ${w} ${s}" width="${w}" height="${s}" role="img" aria-label="${v} 顆星，滿分 5 顆"><defs><clipPath id="bl-bk-sc-${id}"><rect width="${f1(fill)}" height="${s + 2}"/></clipPath></defs><g fill="none" stroke="#a8741f" stroke-width=".8" stroke-linejoin="round">${all}</g><g fill="#b8862e" stroke="#7a4c10" stroke-width=".4" stroke-linejoin="round" clip-path="url(#bl-bk-sc-${id})">${all}</g></svg>`;
}

// 圓銅鈕（試玩頁關閉鈕的那一圈）刻上不同的記號
const brass = '<svg class="bl-x-svg" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="15" fill="url(#bl-brassV)"/>'; // 關閉鈕的第一行＝銅圈本身
const tocSvg = painted("toc","bl-x-svg",34,34) || (() => { // 目錄：九個小方格
  let sq = ""; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) sq += `<rect x="${f1(11.6 + c * 4)}" y="${f1(11.6 + r * 4)}" width="2.8" height="2.8" rx=".4"/>`;
  return `${brass}<g fill="#fff3c8" fill-opacity=".55" transform="translate(.4 .6)">${sq}</g><g fill="#2a1704">${sq}</g></svg>`;
})();

// 上一步（規格 3.9）：Codex 的 back 油畫在就用；還沒到的暫代＝關閉鈕外圈上蓋一個 SVG 銅面（r=12.3，剛好蓋住 ×）與一個往左回彎的刻線箭頭
const backSvg = painted("back", "bl-x-svg", 34, 34) || `${closeSvg}<svg class="bl-bk-bkface" viewBox="0 0 34 34" aria-hidden="true"><defs><radialGradient id="bl-bk-bkg" cx=".38" cy=".32" r=".8"><stop offset="0" stop-color="#f0cc78"/><stop offset=".55" stop-color="#c38f3c"/><stop offset="1" stop-color="#8a5a1c"/></radialGradient></defs>`
  + `<circle cx="17" cy="17" r="12.3" fill="url(#bl-bk-bkg)" stroke="#6f420c" stroke-width=".6"/><g fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.3"><path transform="translate(.45 .6)" stroke="#fff0c0" stroke-opacity=".55" d="M22.9 21.8c0-4.3-3.2-7.2-7.5-7.2h-4M14.2 10.9l-3.5 3.7 3.5 3.7"/><path stroke="#3a1f0a" d="M22.9 21.8c0-4.3-3.2-7.2-7.5-7.2h-4M14.2 10.9l-3.5 3.7 3.5 3.7"/></g></svg>`;
// 靈露：need 顆水滴，前 n 顆是滿的；水滴旁另寫「再收 2 隻」或進化鈕（evoTail）。五滴的排密一點，旁邊的字才放得下
function dropsHtml(n, need, ready) {
  const w = 11, h = 15, g = need > 3 ? 3 : 5, full = Math.min(n, need);
  let s = "";
  for (let j = 0; j < need; j++) {
    const x = j * (w + g), c = x + w / 2;
  if (j < full && hasObject("dew")) { s += paintedImage("dew", x, 0, w, h); continue; }
    const d = `M${f1(c)} .8C${f1(c + 1.6)} 3.8 ${f1(x + w - 0.6)} 6.8 ${f1(x + w - 0.6)} 9.6C${f1(x + w - 0.6)} 12.6 ${f1(c + 2.6)} 14.4 ${f1(c)} 14.4C${f1(c - 2.6)} 14.4 ${f1(x + 0.6)} 12.6 ${f1(x + 0.6)} 9.6C${f1(x + 0.6)} 6.8 ${f1(c - 1.6)} 3.8 ${f1(c)} .8Z`;
    s += j < full
      ? `<path d="${d}" fill="url(#bl-bk-dew)" stroke="#2c4a6e" stroke-width=".7"/><path d="M${f1(x + 3.1)} 10C${f1(x + 3)} 8.2 ${f1(x + 3.8)} 6.6 ${f1(x + 4.8)} 5.4" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width=".9" stroke-linecap="round"/>`
      : `<path d="${d}" fill="none" stroke="#a8741f" stroke-width=".8" stroke-dasharray="1.6 1.2"/>`;
  }
  const vw = need * (w + g) - g;
  return `<span class="bl-bk-dropwrap${ready ? " is-ready" : ""}"><svg class="bl-bk-drops" viewBox="0 0 ${vw} ${h}" width="${vw}" height="${h}" role="img" aria-label="靈露 ${full} 滴，要 ${need} 滴">${s}</svg></span>`;
}

// 速寫頁的天氣：鉛筆畫的小圖
function wxGlyph(c) {
  const key = {clear:"sun",cloudy:"cloudy",fog:"mist",rain:"shower",storm:"storm"}[c];
  if (hasObject(key)) return painted(key, "bl-oil-weather",20,20);
  const cloud = (y) => `<path d="M5.4 ${14.6 + y}H14.8A3.2 3.2 0 0 0 15 ${8.2 + y}A4.6 4.6 0 0 0 6.2 ${9.3 + y}A2.7 2.7 0 0 0 5.4 ${14.6 + y}Z"/>`;
  let g = "";
  if (c === "clear") { g = `<circle cx="10" cy="10" r="3.6"/>`; for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; g += `<path d="M${f1(10 + 5.6 * Math.cos(a))} ${f1(10 + 5.6 * Math.sin(a))}L${f1(10 + 7.8 * Math.cos(a))} ${f1(10 + 7.8 * Math.sin(a))}"/>`; } }
  else if (c === "cloudy") g = cloud(0);
  else if (c === "fog") g = `<path d="M3 7.5C5 6 7 9 9.5 7.5S14 6 17 7.5M3 11.5C5 10 7 13 9.5 11.5S14 10 17 11.5M4 15.5C6 14 8 17 10.5 15.5S15 14 16.5 15.5"/>`;
  else if (c === "rain") g = `${cloud(-3.4)}<path d="M7 14.4L6 17.4M10.4 14.4L9.4 17.4M13.8 14.4L12.8 17.4"/>`;
  else g = `${cloud(-3.4)}<path d="M10.8 12.2L8.6 15.4H11.2L9.6 18.6"/>`;
  return `<svg viewBox="0 0 20 20" aria-hidden="true"><g fill="none" stroke="#55514b" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round">${g}</g></svg>`;
}

// 背面的紙：同一張 paper.svg，拿掉 manifest 寫的橢圓框（next.frame 一圈）與兩條分隔線（rules）上的線段。
// 判斷照每一段路徑起點（paper.svg 的路徑都用絕對座標 M 開頭）；拿不到原檔就用原本那張。
function stripPaper(svg, pm, { oval, rules }) {
  const fi = pm.frame?.inner, nf = pm.next?.frame, ys = [pm.rules?.underCreature, pm.rules?.underTitle].filter(Number.isFinite);
  if (!Array.isArray(fi) || !nf) return svg;
  const [x0, , x1] = fi;
  return svg.replace(/(<path\b[^>]*?\sd=")([^"]*)"/g, (all, head, d) => {
    const keep = d.split(/(?=M)/).filter((sub) => {
      const m = /^M\s*(-?[\d.]+)[\s,]*(-?[\d.]+)/.exec(sub);
      if (!m) return true;
      const x = Number(m[1]), y = Number(m[2]);
      if (rules && x > x0 + 70 && x < x1 - 70 && ys.some((ry) => Math.abs(y - ry) <= 15)) return false;
      if (oval && x < x1 + 20) { const e = ((x - nf.cx) / nf.rx) ** 2 + ((y - nf.cy) / nf.ry) ** 2; if (e >= 0.6 && e <= 1.5) return false; }
      return true;
    });
    return `${head}${keep.join("")}"`;
  });
}

// 代表那一隻＋留著的＋異色的，一隻一次（郵戳疊的順序）
function individuals(d) {
  const seen = new Set(), out = [];
  for (const x of [d.rep, ...(d.keep || []), ...(d.shiny || [])]) if (x && !seen.has(x.uid)) { seen.add(x.uid); out.push(x); }
  return out;
}

// ══════════ 三、12：溫室紙（燈、蛋、銅章）與族印的圖。全是向量、不用濾鏡（WebKit DPR 3 會糊）；漸層在 mountBook 的 defs（bl-bk-*） ══════════
const BR = 'fill="url(#bl-brassV)" stroke="#5b3d10" stroke-width=".45"'; // 黃銅零件
// 八盞燈：24×46 的小框，(12,0) 是掛鉤；樣子照 species.json sets[].lamp。lit＝那一套收齊
const LAMP = {
  pastorale: (lit) => `<path d="M9.5 3.5h5l1 4h-7z" ${BR}/><path d="M4.6 19C4.6 11.4 19.4 11.4 19.4 19L21.4 26.4H2.6Z" fill="${lit ? "#9ad48c" : "#3d5a45"}" fill-opacity="${lit ? 1 : 0.78}" stroke="#23361f" stroke-width=".5"/>`
    + `<path d="M6.4 22.2q2.8-2 5.6 0t5.6 0" fill="none" stroke="${lit ? "#3f7a3a" : "#1f3324"}" stroke-width=".6"/><path d="M9 15.6l1.2 3M12 14.8v3.2M15 15.6l-1.2 3" stroke="${lit ? "#3f7a3a" : "#1f3324"}" stroke-width=".5"/>`
    + `<path d="M7.6 8h8.8l1.4 3.4C17 12.6 7 12.6 6.2 11.4Z" ${BR}/><path d="M8.4 26.4h7.2l-1 4.6h-5.2z" ${BR}/><ellipse cx="12" cy="35" rx="6.4" ry="4.2" ${BR}/>`
    + (lit ? `<path d="M12 21.6c1.6 1.8 1.6 3.6 0 4.6c-1.6-1-1.6-2.8 0-4.6z" fill="#fff3c0"/>` : ""),
  zauberfloete: (lit) => `<path d="M4.6 20C4.6 9.4 19.4 9.4 19.4 20" fill="${lit ? "#ffe6a6" : "#6b5a3c"}" fill-opacity="${lit ? 0.55 : 0.25}" stroke="#7a5418" stroke-width="1.1"/>`
    + `<rect x="4.6" y="20" width="14.8" height="15" fill="${lit ? "#ffe2a0" : "#5a4a30"}" fill-opacity="${lit ? 0.5 : 0.18}"/>`
    + `<path d="M4.6 20v15M8.3 14v21M12 11.8v23.2M15.7 14v21M19.4 20v15" stroke="#7a5418" stroke-width=".7"/><path d="M4 20h16M4 27.6h16" stroke="#7a5418" stroke-width=".55"/>`
    + `<path d="M19.4 27.6l3.6-2.2v8.6l-3.6 1" fill="none" stroke="#7a5418" stroke-width=".7"/>`
    + (lit ? `<path d="M12 25c2 2.4 2 4.8 0 6.2c-2-1.4-2-3.8 0-6.2z" fill="#fff6c8"/>` : "")
    + `<rect x="3.6" y="35" width="16.8" height="3.4" rx=".8" ${BR}/><circle cx="12" cy="7.4" r="2.4" ${BR}/>`,
  jahreszeiten: (lit) => {
    const pane = ["#a6d48a", "#f0a07a", "#e8c066", "#bcd8ee"], dim = ["#4a5c42", "#5c4438", "#5c5034", "#46525c"];
    let s = `<path d="M5.4 10.6L12 4.6l6.6 6Z" ${BR}/>`;
    for (let k = 0; k < 2; k++) s += `<rect x="${6 + k * 6.2}" y="11.6" width="5.8" height="19" fill="${lit ? pane[k + 1] : dim[k + 1]}" fill-opacity="${lit ? 0.9 : 0.75}"/>`
      + `<circle cx="${8.9 + k * 6.2}" cy="${16 + k * 5}" r="1.3" fill="${lit ? "#fff7e0" : "#2a2418"}" fill-opacity=".8"/>`;
    return s + `<rect x="5.2" y="11" width="13.6" height="20.2" fill="none" stroke="#6f4a12" stroke-width="1"/><path d="M12 11v20.2" stroke="#6f4a12" stroke-width=".9"/><path d="M5.2 31.2h13.6l-2 4H7.2z" ${BR}/>`;
  },
  kaffeehaus: (lit) => `<path d="M12 1v10" stroke="#6f4a12" stroke-width=".9"/><path d="M7.6 11h8.8l-1.2 3.4H8.8z" ${BR}/>`
    + `<circle cx="12" cy="26" r="11" fill="url(#bl-bk-${lit ? "milk" : "milkd"})" stroke="${lit ? "#b9a57c" : "#5b5444"}" stroke-width=".5"/>`
    + `<path d="M5.4 21.6c1.6-3.6 4.4-5.4 7.8-5.6" fill="none" stroke="#fff" stroke-opacity="${lit ? 0.9 : 0.35}" stroke-width="1.1" stroke-linecap="round"/><circle cx="12" cy="38.4" r="1.6" ${BR}/>`,
  orion: (lit) => {
    const P = [[9, 19], [11.6, 17.4], [13.6, 19.6], [15.6, 18], [11, 22.4], [14.4, 23.4], [12.4, 26]];
    return `<path d="M9 3.4h6l.8 3.8H8.2z" ${BR}/><path d="M7.4 7.2Q12 4.4 16.6 7.2L21.2 30Q12 34.6 2.8 30Z" fill="${lit ? "#2d4f9c" : "#1b2547"}" stroke="#0d1430" stroke-width=".5"/>`
      + `<path d="M8.6 9.6Q7 18 5.6 28.4" fill="none" stroke="#8fb0ee" stroke-opacity="${lit ? 0.6 : 0.25}" stroke-width=".8"/>`
      + P.map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".95" fill="${lit ? "#fff3c4" : "#0b1026"}"/>`).join("");
  },
  wetter: (lit) => `<path d="M10 2.6h4l.6 3.6h-5.2z" ${BR}/><path d="M12 6.2C12 6.2 3.6 18.6 3.6 25.8a8.4 8.4 0 0 0 16.8 0C20.4 18.6 12 6.2 12 6.2Z" fill="${lit ? "#d8eef2" : "#40565a"}" fill-opacity="${lit ? 0.85 : 0.6}" stroke="#2e4448" stroke-width=".55"/>`
    + `<path d="M7.6 16.4c-1.2 2.4-1.8 5-1.6 7" fill="none" stroke="#fff" stroke-opacity="${lit ? 0.9 : 0.3}" stroke-width=".9" stroke-linecap="round"/>`
    + (lit ? `<ellipse cx="12" cy="24" rx="3.4" ry="4.4" fill="#ffe9a6" fill-opacity=".7"/>` : "")
    + `<ellipse cx="13.6" cy="29.2" rx="2" ry="2.8" fill="#7a5226" stroke="#3e2810" stroke-width=".4"/><path d="M11.8 28.2h3.6M11.8 30.2h3.6M13.6 26.6v5.2" stroke="#3e2810" stroke-width=".35"/>`
    + `<path d="M8.4 34.2h7.2l-.8 2.8H9.2z" ${BR}/>`,
  stunde: (lit) => {
    let t = ""; for (let h = 0; h < 12; h++) { const a = (h / 12) * Math.PI * 2; t += `M${f1(12 + 8.2 * Math.sin(a))} ${f1(24 - 8.2 * Math.cos(a))}L${f1(12 + 9.4 * Math.sin(a))} ${f1(24 - 9.4 * Math.cos(a))}`; }
    return `<path d="M12 1v11" stroke="#6f4a12" stroke-width=".9"/><circle cx="12" cy="24" r="11.2" ${BR}/><circle cx="12" cy="24" r="9.8" fill="${lit ? "#fff1c6" : "#6e6655"}" fill-opacity="${lit ? 1 : 0.7}"/>`
      + `<path d="${t}" stroke="#3e2810" stroke-width=".5"/><path d="M12 24V16.6M12 24v-5" stroke="#2a1a06" stroke-width=".9" stroke-linecap="round"/>`
      + `<path d="M12 13.2l.7 1.5 1.6.1-1.2 1 .4 1.6-1.5-.9-1.5.9.4-1.6-1.2-1 1.6-.1z" fill="${lit ? "#e8a72a" : "#a88648"}" stroke="#5b3d10" stroke-width=".25"/><circle cx="12" cy="24" r=".9" fill="#2a1a06"/>`;
  },
  nachtgarten: (lit) => {
    const fill = lit ? "#fffaf0" : "#a9a494", ed = lit ? "#c9bfa4" : "#5e594c";
    let s = `<path d="M12 1v11" stroke="#4e6a3a" stroke-width=".9"/><path d="M12 9c-3 0-4.4 2-4.6 3.4M12 9c3 0 4.4 2 4.6 3.4" fill="none" stroke="#4e6a3a" stroke-width=".7"/>`;
    for (const r of [-38, 38, -16, 16]) s += `<path d="M12 13C16.4 18 16.6 28 12 34C7.4 28 7.6 18 12 13Z" transform="rotate(${r} 12 13)" fill="${fill}" stroke="${ed}" stroke-width=".45"/>`;
    s += `<path d="M12 13C15 18 15.2 27 12 32.4C8.8 27 9 18 12 13Z" fill="${fill}" stroke="${ed}" stroke-width=".45"/>`;
    return s + (lit ? `<path d="M10.6 31.6l.6 3.2M12 32.2v3.4M13.4 31.6l-.6 3.2" stroke="#e8b84a" stroke-width=".5"/>` : "");
  },
};
// 燈列：一道穹頂肋拱（二次曲線，x 與 t 成正比）垂下八根鏈子，燈底齊在同一高
function lampsSvg(sets) {
  const n = sets.length, step = n > 1 ? 210 / (n - 1) : 0;
  const ay = (x) => { const t = (x - 2) / 236; return 30 - 80 * t * (1 - t); };
  let glow = "", body = "";
  sets.forEach((x, i) => {
    const cx = n > 1 ? 15 + step * i : 120, y0 = ay(cx), lit = !!x.done, draw = LAMP[x.id] || LAMP.kaffeehaus;
    if (lit) glow += `<circle cx="${f1(cx)}" cy="66" r="19" fill="url(#bl-bk-lglow)"/>`;
    body += `<path d="M${f1(cx)} ${f1(y0 + 1)}V42" stroke="#6f4a12" stroke-width=".6" stroke-dasharray="1.6 .9"/><g transform="translate(${f1(cx - 12)} 42)">${paintedImage("lamp-" + x.id, -1, -1, 26, 38, lit ? "" : 'style="filter:grayscale(1) brightness(.6);opacity:.64"') || draw(lit)}</g>`;
  });
  return `<svg class="bl-bk-hssvg" viewBox="0 0 240 92" aria-hidden="true"><path d="M2 30Q120 -10 238 30" fill="none" stroke="url(#bl-giltLine)" stroke-width="2.6"/>`
    + `<path d="M2 35Q120 -5 238 35" fill="none" stroke="#6f420c" stroke-width=".6" opacity=".7"/><circle cx="3" cy="31.4" r="3" fill="url(#bl-giltA)"/><circle cx="237" cy="31.4" r="3" fill="url(#bl-giltA)"/>`
    + `<path d="M116 9.6L120 2l4 7.6z" fill="url(#bl-giltA)" stroke="#6f420c" stroke-width=".4"/>${glow}${body}</svg>`;
}
// 苔巢與蛋（最多畫三顆；蛋七天一顆、五次遭遇就孵，平常不會超過兩顆）。快孵＝再一次遭遇就孵，殼上一道裂
function nestSvg(eggs) {
  const shown = eggs.slice(0, 3), xs = [[80], [67, 93], [55, 80, 105]][shown.length - 1] || [];
  if (hasObject("nest") && hasObject("egg")) {
    const moss = paintedImage("nest", 8, 10, 144, 52);
    const ovum = shown.map((e,i) => {
      const x=xs[i];
      const crack=e.n >= e.need-1 ? `<path d="M${x-9} 26l4 3 4-3 3 4 4-3 3 2" stroke="#493419" stroke-width="1.15" fill="none"/>` : "";
      return paintedImage("egg",x-12,10,24,32)+crack;
    }).join("");
    return `<svg class="bl-bk-hssvg" viewBox="0 0 160 62" aria-hidden="true">${moss}${ovum}<g style="clip-path:inset(63% 0 0)">${moss}</g></svg>`;
  }
  let twigs = "";
  for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2, x = 80 + 58 * Math.cos(a), y = 44 + 12 * Math.sin(a); twigs += `M${f1(x - 9 * Math.sin(a))} ${f1(y + 2 * Math.cos(a))}Q${f1(x)} ${f1(y - 3)} ${f1(x + 9 * Math.sin(a))} ${f1(y - 2 * Math.cos(a))}`; }
  const egg = (x, e) => {
    const crack = e.n >= e.need - 1;
    return `<g transform="translate(${x - 11} 14)"><path d="M11 1C5.4 1 2 10.4 2 16.6C2 22.4 6 26 11 26S20 22.4 20 16.6C20 10.4 16.6 1 11 1Z" fill="url(#bl-bk-egg)" stroke="#5b4527" stroke-width=".7"/>`
      + `<g fill="#7a5a33" opacity=".7"><circle cx="7.6" cy="9.4" r=".8"/><circle cx="13" cy="7" r=".6"/><circle cx="14.6" cy="13.6" r=".9"/><circle cx="6.6" cy="16.4" r=".7"/><circle cx="11.4" cy="20" r=".8"/><circle cx="16.4" cy="19" r=".55"/></g>`
      + `<path d="M7 6.4C8 4.6 9.4 3.6 10.6 3.4" fill="none" stroke="#fffaf0" stroke-width=".9" stroke-linecap="round" opacity=".85"/>`
      + (crack ? `<path d="M3.4 13.4l3 1.6 2.2-2 2.4 2.6 2.6-2.2 2.2 2 2.6-1.4" fill="none" stroke="#3e2a12" stroke-width=".7" stroke-linejoin="round"/>` : "") + `</g>`;
  };
  return `<svg class="bl-bk-hssvg" viewBox="0 0 160 62" aria-hidden="true"><ellipse cx="80" cy="47" rx="64" ry="14" fill="url(#bl-bk-moss)"/>`
    + `<ellipse cx="80" cy="41.6" rx="46" ry="7.4" fill="#2c3418" opacity=".55"/><path d="${twigs}" fill="none" stroke="#6b4a22" stroke-width=".8" stroke-linecap="round" opacity=".8"/>`
    + shown.map((e, i) => egg(xs[i], e)).join("")
    + `<path d="M24 46Q80 62 136 46" fill="none" stroke="#7d5a2a" stroke-width="1.1" stroke-linecap="round"/><path d="M30 49Q80 63 130 49" fill="none" stroke="#4e6b2c" stroke-width="2.2" stroke-linecap="round" opacity=".75"/></svg>`;
}
// 銅章（48×48，章面刻的照 sets[].medal）
const INK = 'fill="none" stroke="#4a2e0a" stroke-width=".95" stroke-linecap="round" stroke-linejoin="round"';
const bird = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#4a2e0a"><ellipse cx="0" cy="0" rx="3" ry="1.9"/><circle cx="2.6" cy="-1.8" r="1.2"/><path d="M-2.6-.4l-2.4 1.6" stroke="#4a2e0a" stroke-width=".8"/><path d="M0 1.8v2.2" stroke="#4a2e0a" stroke-width=".5"/></g>`;
const MEDAL = {
  pastorale: () => `<path d="M10 30q3.5-2.6 7 0t7 0 7 0 7 0M12 34.4q3-2.2 6 0t6 0 6 0 6 0" ${INK}/>${bird(16, 23)}${bird(24.4, 20.6, 0.85)}${bird(32.4, 23.4, 1.05)}`,
  zauberfloete: () => [24, 27, 30, 33, 36].map((b, k) => `<rect x="${13.4 + k * 4.4}" y="13" width="3.2" height="${b - 13}" rx="1.4" ${INK}/>`).join("") + `<path d="M12.4 18.4h23" ${INK}/>`,
  jahreszeiten: () => `<path d="M24 9.6v28.8M9.6 24h28.8" ${INK} stroke-width=".7"/><path d="M12.4 19q2.6-3 5.2 0 2.6-3 5.2 0" ${INK}/><path d="M31.6 12.4l-3 5.4h4.2l-3 5.2" ${INK}/>`
    + `<g fill="#4a2e0a">${[[15, 28], [18.4, 28], [16.7, 31], [20, 31], [13.4, 31], [15.2, 34], [18.6, 34], [16.9, 37]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.3"/>`).join("")}</g><path d="M28 31.6l8-4.4M28.4 35.4l8.4-4.6M31 29.4l1.4 2.6 1.6-.8" ${INK}/>`,
  kaffeehaus: () => `<ellipse cx="24" cy="31" rx="14" ry="4.4" ${INK}/><path d="M12.6 19h8.6v5.4a4.3 4.3 0 0 1-8.6 0zM21.2 20.4c2.6 0 2.6 3.4 0 3.4" ${INK}/><path d="M14 16.4c.6-1.2-.6-1.8 0-3M17.4 16.4c.6-1.2-.6-1.8 0-3" ${INK} stroke-width=".6"/>`
    + `<path d="M25.6 15.6h5.4l-.6 12.4h-4.2z" ${INK}/><rect x="32.6" y="23.4" width="4.2" height="4.2" ${INK}/>`,
  orion: () => {
    const star = (x, y, r) => `<path d="M${x} ${y - r}L${x + r * 0.28} ${y - r * 0.28}L${x + r} ${y}L${x + r * 0.28} ${y + r * 0.28}L${x} ${y + r}L${x - r * 0.28} ${y + r * 0.28}L${x - r} ${y}L${x - r * 0.28} ${y - r * 0.28}Z" fill="#4a2e0a"/>`;
    return star(15.6, 32, 3) + star(21, 28, 3) + star(26.4, 24, 3) + [[31, 13.4], [33.6, 12], [35.4, 14.6], [32.4, 16.2], [34.8, 17.6], [36.8, 12.4], [30.4, 18.6]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".95" fill="#4a2e0a"/>`).join("");
  },
  wetter: () => `<path d="M18 11.4h12M19 11.4v3.2C15.4 16 14.6 18.4 14.6 21.6v13.2a3 3 0 0 0 3 3h12.8a3 3 0 0 0 3-3V21.6c0-3.2-.8-5.6-4.4-7V11.4" ${INK}/>`
    + `<path d="M20.6 18.6v17.6M27.4 18.6v17.6M20.6 22.6h6.8M20.6 26.8h6.8M20.6 31h6.8" ${INK} stroke-width=".75"/><ellipse cx="24" cy="34.6" rx="2.8" ry="1.7" fill="#4a2e0a"/><circle cx="22.8" cy="33.2" r=".7" fill="#4a2e0a"/><circle cx="25.2" cy="33.2" r=".7" fill="#4a2e0a"/>`,
  stunde: () => {
    let t = ""; for (let h = 0; h < 12; h++) { const a = (h / 12) * Math.PI * 2; t += `M${f1(24 + 9.2 * Math.sin(a))} ${f1(26 - 9.2 * Math.cos(a))}L${f1(24 + 10.8 * Math.sin(a))} ${f1(26 - 10.8 * Math.cos(a))}`; }
    return `<circle cx="24" cy="26" r="12" ${INK}/><path d="${t}" ${INK} stroke-width=".6"/><path d="M24 26v-9.4M24 26v-6.4" ${INK} stroke-width="1.4"/><path d="M20.6 12.6q3.4-3.4 6.8 0" ${INK}/><circle cx="24" cy="26" r="1.1" fill="#4a2e0a"/>`;
  },
  nachtgarten: () => {
    let s = ""; for (let k = 0; k < 7; k++) s += `<path d="M21 28C23.4 24 24 19 21 14.4C18 19 18.6 24 21 28Z" transform="rotate(${k * 51.4} 21 28)" ${INK} stroke-width=".7"/>`;
    return s + `<circle cx="21" cy="28" r="2" fill="#4a2e0a"/><path d="M33 15.6l-4.6-3 1 4.4zM33 15.6l4.4-3.4-.6 4.6z" ${INK} stroke-width=".7"/><path d="M33 15.6l-4.4 6.8" ${INK} stroke-width=".5" stroke-dasharray="1 1"/>`;
  },
};
function medalSvgOf(x) {
  if (x.done && hasObject("medal-" + x.id)) return painted("medal-" + x.id, "bl-bk-hsmed", 48, 48);
  if (!x.done) return `<svg class="bl-bk-hsmed" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="20.4" fill="rgba(120,86,40,.06)" stroke="rgba(122,82,30,.38)" stroke-width=".7"/><circle cx="24" cy="24" r="17.6" fill="none" stroke="rgba(122,82,30,.2)" stroke-width=".5"/></svg>`;
  let beads = ""; for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2; beads += `<circle cx="${f1(24 + 19.6 * Math.cos(a))}" cy="${f1(24 + 19.6 * Math.sin(a))}" r=".5"/>`; }
  return `<svg class="bl-bk-hsmed" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24.6" cy="25" r="22" fill="#2a1805" opacity=".28"/><circle cx="24" cy="24" r="22" fill="url(#bl-bk-medalg)" stroke="#5b3d10" stroke-width=".6"/>`
    + `<g fill="#6f4a12">${beads}</g><circle cx="24" cy="24" r="18" fill="none" stroke="url(#bl-giltLine)" stroke-width=".8"/>${(MEDAL[x.id] || (() => ""))()}`
    + `<path d="M9.6 15.4A16 16 0 0 1 21 7.4" fill="none" stroke="#fff6dc" stroke-width=".9" stroke-linecap="round" opacity=".6"/></svg>`;
}
// 族印（48×48，形狀與印面照 families[].seal.look）
const SEAL = {
  avis: { shape: `<circle cx="24" cy="24" r="21"/>`, face: `<path d="M11 18.6h26M11 21.6h26M11 24.6h26M11 27.6h26M11 30.6h26" ${INK} stroke-width=".55"/><path d="M14.4 35.6C20 28 27.6 18.4 35.6 12.4C35 19.6 29 27 19.6 31.4Z" fill="#c99a4e" stroke="#4a2e0a" stroke-width=".8"/><path d="M14.4 35.6L33.4 14.4" ${INK} stroke-width=".7"/>` },
  lumina: { shape: `<ellipse cx="24" cy="24" rx="22" ry="17"/>`, face: `<path d="M24 16.6v14.8" ${INK} stroke-width="1.6"/><path d="M23 19.4C17 12.6 9.6 14 10.4 20.6C11 25.6 17.6 26 23 23.6ZM25 19.4C31 12.6 38.4 14 37.6 20.6C37 25.6 30.4 26 25 23.6ZM23 24.6C18.6 25.6 15.2 29.4 17.6 32C19.6 33.8 22.6 30.4 23 27ZM25 24.6C29.4 25.6 32.8 29.4 30.4 32C28.4 33.8 25.4 30.4 25 27Z" ${INK} stroke-width=".8"/><circle cx="16.2" cy="20" r="2.4" ${INK}/><circle cx="31.8" cy="20" r="2.4" ${INK}/><circle cx="16.2" cy="20" r=".8" fill="#4a2e0a"/><circle cx="31.8" cy="20" r=".8" fill="#4a2e0a"/>` },
  pluvia: { shape: `<path d="M24 2.4C24 2.4 6.4 21.4 6.4 30.4a17.6 17.6 0 0 0 35.2 0C41.6 21.4 24 2.4 24 2.4Z"/>`, face: `<path d="M18.4 26.4c3-3.4 9-3 10.6 1.4c1.6 4.6-2.4 8.4-6.6 7.4c-3.4-.8-4-4.6-1.4-6.2c2-1.2 4 .2 3.6 1.8" ${INK} stroke-width="1.4"/><ellipse cx="17" cy="24.2" rx="2.4" ry="1.7" transform="rotate(-38 17 24.2)" fill="#4a2e0a"/><path d="M20.6 30.4l-2.2 1.6M28.6 28.6l2.2.8M26 34.6l.8 2.2" ${INK} stroke-width=".8"/>` },
  flora: { shape: `<rect x="3.6" y="3.6" width="40.8" height="40.8" rx="3.6"/>`, face: `<path d="M24 36.4V21.4" ${INK} stroke-width="1.4"/><path d="M24 21.4C20.4 18 15.6 18.4 13.4 21.6M24 21.4C27.6 18 32.4 18.4 34.6 21.6M24 21.4C21.6 16.6 18 14.6 14.4 15M24 21.4C26.4 16.6 30 14.6 33.6 15M24 21.4C24 17 25 14 26.6 12.4" ${INK}/><path d="M18 36.4h12" ${INK}/>`
    + [[8.6, 8.6, 45], [39.4, 8.6, 135], [39.4, 39.4, 225], [8.6, 39.4, 315]].map(([x, y, r]) => `<path d="M0 0q4 1.4 7 0M2.2 .4l.8-1.8M4.4 .6l.8-1.8M2.2 .4l.4 1.8M4.4 .6l.4 1.8" transform="translate(${x} ${y}) rotate(${r})" ${INK} stroke-width=".7"/>`).join("") },
  astra: { shape: `<path d="M15.2 2.8h17.6l12.4 12.4v17.6L32.8 45.2H15.2L2.8 32.8V15.2Z"/>`, face: `<path d="M30.6 10.6A14 14 0 1 0 34.4 33.4A11.4 11.4 0 1 1 30.6 10.6Z" ${INK} stroke-width="1"/><path d="M19.6 31.4c-.4-3.2 1-5.4 3.2-6l-.4-3 1.8 2 1.8-2-.4 3c2.2.6 3.6 2.8 3.2 6Z" fill="#4a2e0a"/><path d="M28.4 31.2c2.4 0 3.4-1.6 2.6-3.2" ${INK}/>` },
  aula: { shape: `<path d="M6 5.6h36v15.6C42 33 33.6 40.6 24 44C14.4 40.6 6 33 6 21.2Z"/>`, face: `<path d="M15 33L32 13.4" ${INK} stroke-width="1.3"/><circle cx="33.6" cy="11.6" r="3" ${INK}/><path d="M17.6 30l-2.4-2.4M19.6 27.6l-1.8-1.8" ${INK}/><path d="M33 33.4L18.6 16.8M18.6 16.8l-3.4-3.8M18.6 16.8l3.8-3.4M15.2 13l1.6-1.4M22.4 13.4l-1.4-1.6M33 33.4l1.6 1.8" ${INK} stroke-width="1.1"/>` },
};
function sealSvgOf(fam) {
  if (hasObject("seal-" + fam)) return painted("seal-" + fam, "bl-oil-fam", 48, 48);
  const s = SEAL[fam]; if (!s) return "";
  const sh = (attrs) => s.shape.replace(/^<(\w+) /, `<$1 ${attrs} `);
  return `<svg viewBox="0 0 48 48" aria-hidden="true"><g transform="translate(.8 1)" opacity=".3">${sh('fill="#2a1805"')}</g>${sh('fill="url(#bl-bk-medalg)" stroke="#5b3d10" stroke-width=".7"')}`
    + `<g transform="translate(24 24) scale(.86) translate(-24 -24)">${sh('fill="none" stroke="url(#bl-giltLine)" stroke-width=".9"')}</g>${s.face}</svg>`;
}

export function mountBook(startId, opts = {}) { // opts.back：從宮殿來（三、12 池邊點池水）時，關閉回那一站
  const root = document.createElement("section");
  root.className = "bl-book";
  root.setAttribute("aria-label", "百靈誌圖鑑");
  root.style.opacity = "0";
  root.innerHTML = `${defsSvg()}<svg class="bl-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs><linearGradient id="bl-bk-night" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="#2c4478"/><stop offset=".5" stop-color="#18284e"/><stop offset="1" stop-color="#0c1430"/></linearGradient><radialGradient id="bl-bk-parch" cx=".5" cy=".42" r=".62"><stop offset="0" stop-color="#fbf3df"/><stop offset=".7" stop-color="#efe0bd"/><stop offset="1" stop-color="#dcc595"/></radialGradient><linearGradient id="bl-bk-dew" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="#e4f0fb"/><stop offset=".45" stop-color="#8fb3d8"/><stop offset="1" stop-color="#3f6894"/></linearGradient><radialGradient id="bl-bk-medalg" cx=".36" cy=".3" r=".78"><stop offset="0" stop-color="#f6dc9e"/><stop offset=".38" stop-color="#cf9f52"/><stop offset=".78" stop-color="#8d6526"/><stop offset="1" stop-color="#553a12"/></radialGradient><radialGradient id="bl-bk-lglow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd98a" stop-opacity=".75"/><stop offset=".5" stop-color="#ffc260" stop-opacity=".28"/><stop offset="1" stop-color="#ffb050" stop-opacity="0"/></radialGradient><radialGradient id="bl-bk-milk" cx=".4" cy=".36" r=".7"><stop offset="0" stop-color="#fffdf4"/><stop offset=".6" stop-color="#fbeccb"/><stop offset="1" stop-color="#e2c896"/></radialGradient><radialGradient id="bl-bk-milkd" cx=".4" cy=".36" r=".7"><stop offset="0" stop-color="#bfb8a8"/><stop offset=".7" stop-color="#8d8676"/><stop offset="1" stop-color="#6a6456"/></radialGradient><radialGradient id="bl-bk-egg" cx=".38" cy=".3" r=".78"><stop offset="0" stop-color="#fbf4e2"/><stop offset=".6" stop-color="#e7d6b2"/><stop offset="1" stop-color="#b59a6c"/></radialGradient><radialGradient id="bl-bk-moss" cx=".5" cy=".4" r=".55"><stop offset="0" stop-color="#5a6a36"/><stop offset=".7" stop-color="#3e4c26"/><stop offset="1" stop-color="#3e4c26" stop-opacity="0"/></radialGradient></defs></svg>
<div class="bl-bk-desk" style="background-image:url('${WOOD}')"></div><div class="bl-bk-lamp"></div>
<div class="bl-bk-view"><div class="bl-bk-track"></div></div>
<div class="bl-bk-top"><button type="button" class="bl-bk-tocb" aria-label="目錄" hidden>${tocSvg}</button><button type="button" class="bl-bk-backb is-off" aria-label="上一步" aria-disabled="true"><span class="bl-bk-bkd">${backSvg}</span><span class="bl-bk-bkc">上一步</span></button><button type="button" class="bl-bk-x" aria-label="關閉">${closeSvg}</button></div>
<div class="bl-bk-thumbs" aria-label="快捲" role="group"></div><div class="bl-bk-tip" hidden></div>`;
  const $ = (s) => root.querySelector(s);
  const view = $(".bl-bk-view"), track = $(".bl-bk-track"), tocb = $(".bl-bk-tocb"), backb = $(".bl-bk-backb"), thumbs = $(".bl-bk-thumbs"), tip = $(".bl-bk-tip");
  // 目錄上的狀態（只看沒收的不記住，每次開圖鑑都是關的）、搜尋、上一步疊（記憶體，關圖鑑就清）
  let onlyOn = false, searching = false, searchFrom = null, composing = false, lastRes = [], sdeb = 0;
  const backSt = BI.makeBack();

  // 計時器與動畫都登記起來，離開時一次拆光
  let dead = false;
  let askMod = null; // 三、16：問博士開著時離開圖鑑，teardown 一起關
  const timers = new Set(), anims = new Set(), blobs = [], ios = [];
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); if (!dead) fn(); }, ms); timers.add(id); return id; };
  const stopLater = (id) => { clearTimeout(id); timers.delete(id); };
  const capped = (p, ms) => Promise.race([p, new Promise((res) => later(res, ms))]);
  // 動畫跑完自己把最後一格寫進 style 再拿掉（試玩頁記過：WebKit 的 commitStyles() 有時寫回開始前的值）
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

  // ——— 資料 ———
  let D = null, SPD = {}, PM = {}, DX = {}; // 種類表、id → 那一筆、page manifest、id → G.dex(id)
  let HS = { eggs: [], sets: [], seals: [] }; // 三、12：G.house() 的蛋、套組、族印
  const papers = { front: "", plain: "", noOval: "" };
  let slots = []; // 第 0 頁目錄，之後每一種一頁（species.json 的順序；沒遇過的也有頁，社長 12-15），最後傳說、古生靈
  const idxOf = (id) => slots.findIndex((s) => s.id === id);
  const makeSlots = () => [{ kind: "toc" }, ...D.species.map((sp) => ({ kind: "sp", id: sp.id, sp })), { kind: "legends", id: "legends" }, { kind: "amber", id: "amber" }];
  const INFO = new Map(); // id → Promise<art.js 的圖資訊>
  const info = (id) => { let p = INFO.get(id); if (!p) { p = artInfo(id).catch(() => null); INFO.set(id, p); } return p; };
  const met = (d) => !!(d && (d.seen || d.got)); // 進化、孵出來的那一種 dex 的 seen 是 false（沒「遇見」過），但收到了就算認得
  const nameOf = (id) => (DX[id] && DX[id].zh) || (SPD[id] && SPD[id].zh) || id; // 沒遇過的也寫名字（社長 12-15）

  // ——— 版面量測：窄一點的手機整張紙等比縮 ———
  let cur = 0, W = W0, k = 1, vh = 600;
  const SH = SW * 1.5;
  function dims() {
    W = root.clientWidth || innerWidth;
    k = Math.min(1, (W - 18) / SW); // 390 寬也是 1（紙在 x 9–381）
    vh = view.clientHeight;
  }
  const ps = SW / 1200;
  const R = (r, d) => { const o = r && [r.x, r.y, r.w, r.h].every(Number.isFinite) ? r : d; return { x: o.x * ps, y: o.y * ps, w: o.w * ps, h: o.h * ps }; };
  const box = (r) => `left:${f1(r.x)}px;top:${f1(r.y)}px;width:${f1(r.w)}px;height:${f1(r.h)}px`;
  const leafStyle = (j) => `width:${f1(SW * k)}px;height:${f1(SH * k)}px${j ? `;margin-top:${GAP}px` : ""}`;
  const sheetStyle = () => `width:${SW}px;height:${SH}px${k < 1 ? `;transform:scale(${k})` : ""}`;
  // 紙的尺寸一開始就寫進 HTML：紙是絕對定位，沒寫的那一刻停點都擠在 0，WebKit 會記成「停在背面」，量好後就捲到背面去
  const leaf = (j, paper, inner, cls = "", attrs = "") => `<div class="bl-bk-leaf${cls}"${attrs} style="${leafStyle(j)}"><div class="bl-bk-sheet" style="${sheetStyle()}"><img class="bl-bk-paper" alt="" src="${papers[paper]}">${inner}</div></div>`;
  const tailHtml = () => `<div class="bl-bk-tail" style="height:${Math.max(0, f1(vh - SH * k))}px"></div>`;
  // 背面與目錄的內框：往內讓開四角的角花與沿邊的小枝（約 50 單位）
  const bodyBox = () => { const fi = Array.isArray(PM.frame?.inner) ? PM.frame.inner : [160, 172, 1040, 1628]; return { x: (fi[0] + 50) * ps, y: (fi[1] + 44) * ps, w: (fi[2] - fi[0] - 100) * ps, h: (fi[3] - fi[1] - 88) * ps }; };

  // ——— 一頁一個 page：{ i, kind, id, sp, d, stage, el, info, view, shinyAt, shinies, form, inds, front, seq } ———
  const built = new Map(); // i → page（畫好的；在不在畫面上看 el.isConnected）
  let pmN = 0;

  function postmarkFor(ind) {
    const n = ++pmN;
    let s = postmarkSvg(String(ind.date || "").replaceAll("-", "."))
      .replaceAll("台中・微雨", `台中・${WX1[ind.wx] || "晴"}`).replaceAll("首次收錄", esc(ind.hm || ""))
      .replaceAll("bl-pmTop", `bl-pmTop-${n}`).replaceAll("bl-pmBot", `bl-pmBot-${n}`);
    if (ind.shiny && PM_INK[ind.shiny]) s = s.replaceAll("#2b2440", PM_INK[ind.shiny]);
    return s;
  }
  const pmStackHtml = (p) => p.inds.slice(0, 3).map((x, j) => `<span class="bl-bk-pmi" style="z-index:${3 - j};transform:translate(${j * 6}px,${-j * 5}px) rotate(${j * 10}deg)${j ? ";opacity:.5" : ""}">${postmarkFor(x)}</span>`).join("");
  function capHtml(p) {
    const rep = p.d.rep || {}; // 社長 12-12「直接那行刪掉」：不放「名字」那一行（也不能在這裡取名；取過的名字留在存檔，隨行紙照樣用）
    return `<p><b>身長</b><span>${esc(p.sp.length_cm)} cm${rep.size && SIZE[rep.size] ? `<i class="bl-bk-size">${SIZE[rep.size]}</i>` : ""}</span></p>
<p><b>脾氣</b><span>${esc(rep.temper || "")}</span></p>`;
  }
  function formsHtml(p) {
    const got = p.d.forms.got;
    if (!got.length) return "";
    const zh = Object.fromEntries((p.sp.forms || []).map((f) => [f.key, f.zh]));
    return got.map((key) => `<button type="button" role="tab" class="bl-bk-form${key === p.form ? " is-on" : ""}" data-form="${esc(key)}" aria-selected="${key === p.form}">${esc(zh[key] || key)}</button>`).join("");
  }
  function ecoText(d) {
    const a = [];
    if (d.follows.length) a.push(`跟著${join(d.follows.map(nameOf), "或")}來。`);
    if (d.brings.length) a.push(`牠來了，${join(d.brings.map(nameOf), "和")}會跟來。`);
    return a.join("");
  }

  // 收到的那一頁：正面
  function frontHtml(p) {
    const sp = p.sp, d = p.d, pm = PM, i = p.i;
    const rc = R(pm.creature, { x: 150, y: 196, w: 900, h: 675 }), rt = R(pm.title, { x: 190, y: 930, w: 820, h: 250 });
    const rx = R(pm.text, { x: 190, y: 1250, w: 520, h: 380 }), rn = R(pm.next, { x: 776, y: 1300, w: 240, h: 180 });
    const fi = Array.isArray(pm.frame?.inner) ? pm.frame.inner : null, nf = pm.next?.frame, U = UNDER.kupfer;
    const evo = p.evo, nd = evo ? DX[evo.to] : null;
    if (fi) rx.h = Math.min(rx.h, (fi[3] - 62) * ps - rx.y); // 下緣停在內框左下角的角花上面（試玩頁同一條）
    if (!evo) rx.w = rt.w; // 沒有下一階：那一格沒有橢圓框，字橫跨整個內框
    const fam = D.families?.[sp.family] || {};
    const where = whereText(sp, D);
    const evoRow = evo && !nd.got; // 下一階已經收到：橢圓框裡就是牠，不再列靈露
    const ready = evoRow && !!G.canEvolve(sp.id);
    const q = evo ? { x: nf && Number.isFinite(nf.cx) ? nf.cx * ps : rn.x + rn.w / 2, y: nf && Number.isFinite(nf.cy + nf.ry) ? (nf.cy + nf.ry) * ps + 5 : rn.y + rn.h + 6 } : null;
    return `<div class="bl-bk-pg">
  <div class="bl-bk-plate" style="${box(rc)}"><img class="bl-bk-pv" data-k="a" alt="${esc(sp.zh)}"><img class="bl-bk-pv" data-k="b" alt=""><div class="bl-bk-gleam" aria-hidden="true"><i></i></div><div class="bl-bk-glow" aria-hidden="true"></div></div>
  <div class="bl-bk-tabs" role="tablist" style="left:${f1(rc.x)}px;width:${f1(rc.w)}px;top:${f1(rc.y + 8)}px">${VIEWS.map(([v, label]) => `<button type="button" role="tab" class="bl-bk-tab" data-view="${v}" hidden>${label}${v === "shiny" ? '<i class="bl-bk-swatch"></i>' : ""}</button>`).join("")}</div>
  ${d.forms.got.length ? `<div class="bl-bk-forms" role="tablist" style="left:${f1(rc.x)}px;width:${f1(rc.w)}px;top:${f1(rc.y + 37)}px">${formsHtml(p)}</div>` : ""}
  <div class="bl-bk-cap" style="left:${f1(rc.x + U.cap)}px;top:${f1(rc.y + rc.h - 30)}px">${capHtml(p)}</div>
  <button type="button" class="bl-bk-pm${p.inds.length > 1 ? " is-many" : ""}" style="left:${f1(rc.x + rc.w + U.pm[0])}px;top:${f1(rc.y + rc.h + U.pm[1])}px" aria-label="${p.inds.length > 1 ? "換一隻當代表" : "郵戳"}"${p.inds.length > 1 ? "" : " tabindex=\"-1\""}>${pmStackHtml(p)}</button>
  <div class="bl-bk-seal" style="left:${f1(rc.x + U.seal - 25)}px;top:${f1(rc.y + rc.h - 16 - 25)}px"><div class="bl-bk-laurel">${laurelSvg()}</div>${painted("wax-" + sp.family, "bl-seal-svg", 120, 120) || sealSvg()}</div>
  <div class="bl-bk-ttl" style="${box(rt)}"><h2 class="bl-bk-zh">${esc(sp.zh)}</h2><p class="bl-bk-de">${esc(sp.de)}</p><p class="bl-bk-la">${esc(sp.latin)}</p><p class="bl-bk-fam"><span>${esc(fam.zh)}</span><span class="bl-bk-dot">·</span><span class="bl-bk-famde">${esc(fam.de)}</span><span class="bl-bk-rar">${esc(RAR[sp.rarity] || "")}</span></p></div>
  <div class="bl-bk-txt${evo ? "" : " is-wide"}" style="${box(rx)}">${where ? `<p class="bl-bk-row"><b>出沒</b><span>${esc(where)}</span></p>` : ""}${evoRow ? `<p class="bl-bk-row bl-bk-evorow"><b>進化</b><span>${dropsHtml(d.drops, evo.drops, ready)}${evoTail(d, evo, ready)}</span></p>` : ""}</div>
  ${rsumHtml(p)}
  <div class="bl-bk-matewrap" style="top:${f1(SH - MATE_H - 9)}px;height:${MATE_H}px">${mateInner(sp.id)}${askable() ? ASK_BTN : ""}</div>
  ${evo ? `<div class="bl-bk-evo" style="${box(rn)}"></div>${nextLink(evo.to, nf, rn, q)}` : ""}
</div>`;
  }
  // 「名單」（社長 12-12「都做」）：這一種在哪幾份主題名單，一份一顆，點了回目錄、打開溫室紙上那一份（jump 的 sid）。
  //   收到的那一頁放在紙頂「研究 ☑☑☐」的右邊（正面的出沒格放不下：有進化那一行的 7 種會擠出格子，12-12 量過）；速寫頁放在「遇見」下面一行
  const setBtns = (ss) => ss.map((s) => `<button type="button" class="bl-bk-setgo" data-set="${esc(s.id)}">${esc(s.zh)}${CHEV}</button>`).join("");
  function setRowHtml(id) {
    const ss = setsOf(id); if (!ss.length) return "";
    return `<p class="bl-bk-row bl-bk-setline"><b>名單</b><span>${setBtns(ss)}</span></p>`;
  }
  function setTopHtml(id) {
    const ss = setsOf(id); if (!ss.length) return "";
    return `<i class="bl-bk-rsep" aria-hidden="true"></i><span class="bl-bk-rset"><b>名單</b>${setBtns(ss)}</span>`;
  }
  // 水滴旁（社長 12-11 勾選「進化銅鈕」）：滴滿＝一顆「進化」黃銅鈕（點了跟長按同一個 fire）；還沒滿＝「再收 2 隻」。
  // 一滴＝這條進化線裡已經收過的那幾種（任一階）再收到一隻（world.js obtain）；差幾滴就是再收幾隻
  function evoTail(d, evo, ready) {
    if (ready) return `<button type="button" class="bl-bk-evob">進化</button>`;
    const left = Math.max(0, (evo.drops || 0) - (d.drops || 0));
    return left ? `<i class="bl-bk-left">再收 ${left} 隻</i>` : "";
  }
  // 下一階：橢圓框描一圈金、底下寫名字加一個小箭頭，點了打開牠那一頁（社長 12-11 勾選「下一階可點」；沒遇過的也一樣，社長 12-15）。
  // 框裡沒遇過是剪影（fillOval）。兩顆都是 button：長按進化不會從這裡開始
  function nextLink(to, nf, rn, q) {
    const pad = 7, o = nf && [nf.cx, nf.cy, nf.rx, nf.ry].every(Number.isFinite) ? { cx: nf.cx * ps, cy: nf.cy * ps, rx: nf.rx * ps, ry: nf.ry * ps } : { cx: rn.x + rn.w / 2, cy: rn.y + rn.h / 2, rx: rn.w / 2 + 6, ry: rn.h / 2 + 6 };
    const w = 2 * (o.rx + pad), h = 2 * (o.ry + pad), nm = nameOf(to);
    const ring = hasObject("nextframe")
      ? `<svg viewBox="0 0 ${f1(w)} ${f1(h)}" aria-hidden="true">${paintedImage("nextframe",0,0,w,h,"stretch")}</svg>`
      : `<svg viewBox="0 0 ${f1(w)} ${f1(h)}" aria-hidden="true"><ellipse cx="${f1(w / 2)}" cy="${f1(h / 2)}" rx="${f1(o.rx)}" ry="${f1(o.ry)}" fill="none" stroke="#3b2306" stroke-opacity=".45" stroke-width="3.4"/>`
      + `<ellipse cx="${f1(w / 2)}" cy="${f1(h / 2)}" rx="${f1(o.rx)}" ry="${f1(o.ry)}" fill="none" stroke="url(#bl-giltLine)" stroke-width="2.2"/>`
      + `<ellipse cx="${f1(w / 2)}" cy="${f1(h / 2)}" rx="${f1(o.rx - 2.6)}" ry="${f1(o.ry - 2.6)}" fill="none" stroke="#fff3c8" stroke-opacity=".55" stroke-width=".6"/></svg>`;
    return `<button type="button" class="bl-bk-nxring bl-bk-golink" data-go="${esc(to)}" aria-label="打開${esc(nm)}那一頁" style="left:${f1(o.cx - w / 2)}px;top:${f1(o.cy - h / 2)}px;width:${f1(w)}px;height:${f1(h)}px">${ring}</button>`
      + `<button type="button" class="bl-bk-q is-name is-link bl-bk-golink" data-go="${esc(to)}" tabindex="-1" style="left:${f1(q.x)}px;top:${f1(q.y)}px">${esc(nm)}${CHEV}</button>`;
  }
  // 研究（社長 12-11 勾選「研究打勾清單」；12-15 深夜研究滿放寬，引擎規格_研究滿.md）：條件照 world.js researchFull——
  // 常見收到 3 次、少見與稀有 2 次（含重複，次數讀 rules.research.count）＋兩種天氣遇過＋有形態的收齊形態；傳說收到就滿（只有一行）；
  // 古生靈不看天氣。列哪幾行、字怎麼寫在 book_index.js researchItems（純函式，有測試）；勾不勾照 dex().research 的旗子，這裡不自己判對錯
  const researchItems = (p) => BI.researchItems(p.sp, p.d, { research: { count: G.world().researchCount } }); // 次數跟 world.js 同一份（含退路）
  const BOX_ON = `<svg class="bl-bk-box" viewBox="0 0 14 14" aria-hidden="true"><rect x="1" y="1.6" width="11.4" height="11.4" rx="1" fill="rgba(255,250,236,.6)" stroke="#5a4022" stroke-width=".9"/><path d="M3.4 7.4l2.6 2.8L13 1.8" fill="none" stroke="#8a1e26" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const BOX_OFF = `<svg class="bl-bk-box" viewBox="0 0 14 14" aria-hidden="true"><rect x="1" y="1.6" width="11.4" height="11.4" rx="1" fill="rgba(255,250,236,.6)" stroke="#5a4022" stroke-width=".9"/></svg>`;
  // 正面最上面一行（紙邊與外框之間）：「研究 ☑☑☐」，點了捲到下面那張研究小卡
  function rsumHtml(p) {
    const it = researchItems(p), n = it.filter((x) => x.ok).length, full = !!p.d.research?.full;
    return `<div class="bl-bk-rwrap" style="top:9px;height:24px"><button type="button" class="bl-bk-rsum${full ? " is-full" : ""}" aria-label="研究做到 ${n} 件，共 ${it.length} 件：看清單"><b>${full ? "研究滿" : "研究"}</b>`
      + `<span class="bl-bk-boxes">${it.map((x) => (x.ok ? BOX_ON : BOX_OFF)).join("")}</span><span class="bl-bk-rdown" aria-hidden="true"><svg viewBox="0 0 10 7" width="10" height="7"><path d="M1.2 1.4 5 5.2l3.8-3.8" fill="none" stroke="#8a5a1c" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg></span></button>${setTopHtml(p.id)}</div>`;
  }
  // 研究小卡：夾在正面與背面之間的一張短卡（背面已經滿了）——研究打勾清單、這一種的隨行專長（社長 12-11 勾選「隨行寫清楚」：
  // 隨行鈕在正面最下面，往下捲緊接著就是這裡）。高度照列數先算好、寫死，不等字
  // 隨行絕技（2026-12-16）：專長下面再一段，招名一行＋說明最多兩行（說明的字數在 species.json 控在兩行內）
  const SLIP_PAD = 18, SLIP_ROW = 24, SLIP_HEAD = 30, SLIP_SK = 12 + SLIP_HEAD + 2 * 20, SLIP_MV = 12 + SLIP_HEAD + 3 * 20;
  const slipH = (p) => SLIP_PAD * 2 + SLIP_HEAD + researchItems(p).length * SLIP_ROW + 4 + (skillOf(p.id) ? SLIP_SK : 0) + (moveOf(p.id) ? SLIP_MV : 0);
  function slipHtml(p) {
    const it = researchItems(p), h = slipH(p), s = skillOf(p.id), mv = moveOf(p.id);
    const rows = it.map((x) => `<li class="bl-bk-chk${x.ok ? " is-ok" : ""}">${x.ok ? BOX_ON : BOX_OFF}<span class="bl-bk-chkt">${esc(x.t)}</span><span class="bl-bk-chkn">${esc(x.now)}</span></li>`).join("");
    return `<div class="bl-bk-leaf bl-bk-slipleaf" data-h="${h}" style="width:${f1(SW * k)}px;height:${f1(h * k)}px;margin-top:${GAP}px">`
      + `<div class="bl-bk-slip" style="width:${SW}px;height:${h}px${k < 1 ? `;transform:scale(${k})` : ""}"><div class="bl-bk-slipin">`
      + `<section class="bl-bk-ssec"><h3>${p.d.research?.full ? "研究滿" : "研究"}</h3><ul class="bl-bk-chks">${rows}</ul></section>`
      + (s ? `<section class="bl-bk-ssec"><h3>隨行專長</h3><p class="bl-bk-skn">${esc(s.name)}</p><p class="bl-bk-sks">${esc(s.say)}</p></section>` : "")
      + (mv ? `<section class="bl-bk-ssec"><h3>隨行絕技</h3><p class="bl-bk-skn">${esc(mv.zh)}</p><p class="bl-bk-sks">${esc(mv.desc)}</p></section>` : "")
      + `</div></div></div>`;
  }
  // 收到的那一頁：背面
  function backHtml(p) {
    const sp = p.sp, b = bodyBox(), sc = sp.scout || {}, tr = sp.trace || {}, pre = p.stage !== "got", eco = pre ? "" : ecoText(p.d);
    // 沒遇過、只遇過（社長 12-16「沒遇過就可以看速寫和圖鑑內容」）：背面照收到那一頁的順序，只少收到才有的（戳記、研究小卡、帶牠隨行、生態）；身長、脾氣、專長改列在這裡
    const sk = pre ? skillOf(sp.id) : null, mv = pre ? moveOf(sp.id) : null, tp = (sp.tempers || []).join("、");
    const info = pre ? `<section class="bl-bk-sec"><p class="bl-bk-row"><b>身長</b><span>${esc(sp.length_cm)} cm</span></p>${tp ? `<p class="bl-bk-row"><b>脾氣</b><span>${esc(tp)}</span></p>` : ""}${sk ? `<p class="bl-bk-row"><b>隨行專長</b><span>${esc(sk.name)}：${esc(sk.say)}</span></p>` : ""}${mv ? `<p class="bl-bk-row"><b>隨行絕技</b><span>${esc(mv.zh)}：${esc(mv.desc)}</span></p>` : ""}</section>` : "";
    return `<div class="bl-bk-body" style="${box(b)}"><div class="bl-bk-flow">
  ${info}
  <section class="bl-bk-sec"><h3>出處</h3><p class="bl-bk-p">${tail(sp.source)}</p></section>
  <section class="bl-bk-sec"><h3>球探報告</h3>
    <p class="bl-bk-row"><b>性格</b><span>${esc(sc.temper)}</span></p>
    <p class="bl-bk-row"><b>偏好</b><span>${esc(sc.likes)}</span></p>
    <p class="bl-bk-row bl-bk-pot"><b>潛力</b><span>${starsSvg(sc.potential, p.i)}</span></p>
    <p class="bl-bk-p">${tail(sc.report)}</p></section>
  <section class="bl-bk-sec"><h3>蹤跡</h3><p class="bl-bk-p"><b class="bl-bk-kind">${esc(tr.kind)}</b>${tail(tr.text)}</p></section>
  ${eco ? `<section class="bl-bk-sec"><h3>生態</h3><p class="bl-bk-p">${tail(eco)}</p></section>` : ""}
</div></div>`;
  }
  // 只遇過：鉛筆速寫頁（速寫、名字、稀有度、遇見過的天氣、小腳印；稀有度 12-14 起補上——遭遇名牌連「？？？」都寫，遇過的頁卻沒有）。
  // 沒遇過（12-15）：同一張速寫頁、圖照常濃度，沒有腳印，「遇見」寫「還沒有」
  function sketchHtml(p) {
    const pm = PM, rc = R(pm.creature, { x: 150, y: 196, w: 900, h: 675 }), rt = R(pm.title, { x: 190, y: 930, w: 820, h: 250 });
    const rx = R(pm.text, { x: 190, y: 1250, w: 520, h: 380 }); rx.w = rt.w; rx.h = Math.min(rx.h, 110);
    const wx = CATS.filter((c) => p.d.weathers.includes(c)), fam = D.families?.[p.sp.family] || {}, where = whereText(p.sp, D);
    return `<div class="bl-bk-pg bl-bk-sk">
  <div class="bl-bk-plate" style="${box(rc)}"></div>
  ${p.stage === "sketch" ? `<span class="bl-bk-pfoot" role="img" aria-label="遇過" style="left:${f1(rc.x + rc.w - 32)}px;top:${f1(rc.y + rc.h - 34)}px">${FOOT("")}</span>` : ""}
  <div class="bl-bk-ttl" style="${box(rt)}"><h2 class="bl-bk-zh">${esc(p.sp.zh)}</h2><p class="bl-bk-de">${esc(p.sp.de)}</p><p class="bl-bk-la">${esc(p.sp.latin)}</p><p class="bl-bk-fam is-sk"><span>${esc(fam.zh || "")}</span><span class="bl-bk-dot">·</span><span class="bl-bk-famde">${esc(fam.de || "")}</span>${RAR[p.sp.rarity] ? `<span class="bl-bk-rar">${esc(RAR[p.sp.rarity])}</span>` : ""}</p></div>
  <div class="bl-bk-txt is-wide" style="${box(rx)}">${where ? `<p class="bl-bk-row"><b>出沒</b><span>${esc(where)}</span></p>` : ""}${wx.length ? `<p class="bl-bk-row bl-bk-wxrow"><b>遇見</b><span>${wx.map((c) => `<span class="bl-bk-wx">${wxGlyph(c)}<i>${WX1[c]}</i></span>`).join("")}</span></p>` : p.stage === "blank" ? `<p class="bl-bk-row"><b>遇見</b><span>還沒有</span></p>` : ""}${setRowHtml(p.sp.id)}</div>
</div>`;
  }
  // 目錄（編輯部自訂，12-10）：第一張紙是目錄頁（點一行跳到那一部分）；之後隨行、六族、溫室。
  // 每一族幾張紙由資料算（paginateFamily）：進化線一排一條（幼→成→終，中間一個金色箭頭）、不進化的 3 欄；傳說的格子描金。
  // 小格四態（社長 12-15「目錄小格分樣子」「換成上色」「沒遇過還是剪影好了」）：沒遇過＝剪影（淡）、遇過＝速寫＋鉛筆框＋小腳印、收到＝銅版、研究滿＝典藏上色。
  // 全部都寫名字、都點得開（沒遇過的頁看速寫）。小格不寫數字；進度寫在紙頭（「已收 7／18」）。
  const FOOT = (cls) => `<svg class="${cls}" viewBox="0 0 12 14" aria-hidden="true"><g fill="none" stroke="#4b4741" stroke-width="1.25" stroke-linecap="round"><path d="M6 8.6 2.3 3.2M6 8.6V1.6M6 8.6 9.7 3.2M6 8.6v4.2"/></g><circle cx="6" cy="8.6" r="1.3" fill="#4b4741"/></svg>`;
  // size：""（族紙 74 寬）、" bl-bk-mini"（近況紙 58 寬，名字斷行）、" bl-bk-tiny"（搜尋結果、進化小卡 44×33，不寫名）；tag：放在別的按鈕裡時用 span
  function cellHtml(id, size = "", tag = "button") {
    const d = DX[id], st = BI.cellState(d), lg = SPD[id]?.rarity === "legendary" ? " is-lg" : "";
    const nm = size === " bl-bk-tiny" ? "" : `<span class="bl-bk-cn">${size === " bl-bk-mini" ? BI.splitName(d.zh).map(esc).join("<br>") : esc(d.zh)}</span>`;
    return `<${tag}${tag === "button" ? ' type="button"' : ""} class="bl-bk-cell is-${st}${lg}${size}" data-go="${esc(id)}" data-st="${st}" aria-label="${esc(BI.cellAria(st, d.zh))}"><span class="bl-bk-cf"><span class="bl-bk-ca"></span>${st === "seen" ? FOOT("bl-bk-foot") : ""}</span>${nm}</${tag}>`;
  }
  // 進度（社長 12-11 勾選「目錄寫進度」）：一族＝不含傳說的種數（G.house() 的 seals＝world.js sealProgress，含琥珀）；傳說幾隻／傳說總數；古生靈幾種／總數（這 9 種也算在各族裡）
  const famProg = (f) => (HS.seals || []).find((z) => z.family === f) || null;
  const progText = (x) => (x ? `已收 ${x.have}／${x.total}` : "");
  const famProgHtml = (f) => { const x = famProg(f); return x ? `<span class="bl-bk-hprog">${x.done ? "已收齊" : esc(progText(x))}</span>` : ""; }; // 收齊時族印蓋在右端：字短一點，不壓到印
  // 紙頭（規格 2.3）：放進紙頭帶 x 78–294、y 12–56；德文放不下 fitBand 先縮到 12px、再不行拿掉
  const famHead = (f, seal) => { const fam = D.families[f]; return `<div class="bl-bk-tochead bl-bk-band"><h3>${esc(fam.zh)}</h3><p><span class="bl-bk-hde">${esc(fam.de)}</span>${famProgHtml(f)}</p></div>${seal ? famSealHtml(f) : ""}`; };
  const CHEV = `<span class="bl-bk-chev" aria-hidden="true"><svg viewBox="0 0 8 12" width="8" height="12"><path d="M1.5 1.5 6 6l-4.5 4.5" fill="none" stroke="#b8862e" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`;
  // 族內頁籤（3.2）：「進化線 1–n ◆ 不進化 1–m」，每張紙自己標出是哪一張
  function ftabsHtml(f, fl, cur) {
    const ln = fl.filter((x) => x.type === "lines"), so = fl.filter((x) => x.type === "solo"), dense = ln.length + so.length > 8;
    const tab = (x, lab) => `<button type="button" role="tab" class="bl-bk-ftab${x === cur ? " is-on" : ""}${dense ? " is-dense" : ""}" data-tab="${esc(x.key)}" aria-selected="${x === cur}" aria-label="${lab}第 ${x.n} 張">${x.n}</button>`;
    return `<div class="bl-bk-ftabs" role="tablist" aria-label="${esc(D.families[f].zh)}的幾張"><span class="bl-bk-flb">進化線</span>${ln.map((x) => tab(x, "進化線")).join("")}`
      + (so.length ? `<i class="bl-bk-dia" aria-hidden="true"></i><span class="bl-bk-flb">不進化</span>${so.map((x) => tab(x, "不進化")).join("")}` : "") + `</div>`;
  }
  function famLeaves(f) {
    const fl = BI.familyLeaves(D.species, f);
    return fl.map((x, j) => {
      const body = x.type === "lines"
        ? `<div class="bl-bk-lines bl-bk-fgrid">${x.rows.map((L) => `<div class="bl-bk-lnrow">${L.ids.map((id) => cellHtml(id)).join(CHEV)}</div>`).join("")}</div>`
        : `<div class="bl-bk-solo bl-bk-fgrid">${x.rows.map((id) => cellHtml(id)).join("")}</div>`;
      return leaf(1, "plain", `${famHead(f, j === 0)}${ftabsHtml(f, fl, x)}${body}`, " bl-bk-tocleaf", ` data-key="${esc(x.key)}" data-pf="${esc(f)}"${j === 0 ? ` data-fam="${esc(f)}"` : ""}`);
    }).join("");
  }
  function tocHtml() { return Object.keys(D.families || {}).map(famLeaves).join(""); }
  // 目錄頁（p1）：紙頭＋總細條、可以進化了、搜尋、目錄列（帳簿式：名字、點線、等長細條、等寬數字）、「只看沒收的」
  const bar = (p) => `<i class="bl-bk-bar" aria-hidden="true" style="--p:${f1(clamp(p, 0, 1))}"><i></i></i>`;
  const totalProg = () => ({ have: D.species.filter((s) => DX[s.id]?.got).length, total: D.species.length });
  const ixProg = () => {
    const lg = G.legends(), am = G.amber().kinds, o = {};
    const mk = (have, total, done) => ({ text: done ? "收齊" : `已收 ${have}／${total}`, p: total ? have / total : 0 });
    for (const f of Object.keys(D.families || {})) { const x = famProg(f); o[`fam:${f}`] = x ? mk(x.have, x.total, x.done) : null; }
    const lh = lg.filter((x) => x.got).length, ah = am.filter((x) => x.got).length;
    o.legends = mk(lh, lg.length, lg.length > 0 && lh === lg.length);
    o.amber = mk(ah, am.length, am.length > 0 && ah === am.length);
    return o;
  };
  // 可以進化了（3.5）
  let evList = [];
  const DEWI = `<svg class="bl-bk-evdew" viewBox="0 0 9 12" width="9" height="12" aria-hidden="true">${hasObject("dew") ? paintedImage("dew", 0, 0, 9, 12) : '<path d="M4.5 .6C5.6 3 8 5.2 8 8c0 2.4-1.8 3.6-3.5 3.6S1 10.4 1 8C1 5.2 3.4 3 4.5 .6Z" fill="url(#bl-bk-dew)" stroke="#2c4a6e" stroke-width=".6"/>'}</svg>`;
  const EVSEP = '<i class="bl-bk-evsep" aria-hidden="true">・</i>';
  function evInner(k) {
    const LB = '<span class="bl-bk-evlb">可以進化了</span>';
    if (!evList.length) {
      const f = BI.fastestEvolve(D.species, (id) => DX[id]);
      return `${LB}<span class="bl-bk-evnone">還沒有</span>${f ? `${EVSEP}<button type="button" class="bl-bk-evnm bl-bk-golink is-quick" data-go="${esc(f.id)}">${esc(nameOf(f.id))} 再收 ${f.left} 隻${CHEV}</button>` : ""}`;
    }
    const rest = evList.length - k;
    const names = evList.slice(0, k).map((e) => `<button type="button" class="bl-bk-evnm bl-bk-golink" data-go="${esc(e.id)}">${esc(nameOf(e.id))}</button>`).join(EVSEP);
    return `${LB}${DEWI}${names}${rest > 0 ? `${EVSEP}<button type="button" class="bl-bk-evmore" aria-expanded="${!!root.querySelector(".bl-bk-evoslip")}">還有 ${rest} 隻${CHEV}</button>` : ""}`;
  }
  function evRowHtml() {
    evList = BI.evolvables(D.species, (id) => DX[id], G.canEvolve);
    return `<div class="bl-bk-evrow" data-k="${Math.min(2, evList.length)}">${evInner(Math.min(2, evList.length))}</div>`;
  }
  function fitEv(scope) { // 名字長到放不下：把最後一隻併進「還有 N 隻」
    const row = scope.querySelector(".bl-bk-evrow"); if (!row || !row.clientWidth) return;
    let k = Number(row.dataset.k) || 0;
    while (k > 1 && row.scrollWidth > row.clientWidth + 0.5) { k--; row.dataset.k = String(k); row.innerHTML = evInner(k); }
  }
  const FIND_ICON = '<svg class="bl-bk-mag" viewBox="0 0 16 16" aria-hidden="true"><circle cx="6.6" cy="6.6" r="4.6" fill="none" stroke="#5a4022" stroke-width="1.4"/><path d="M10 10l4.4 4.4" stroke="#5a4022" stroke-width="1.6" stroke-linecap="round" fill="none"/></svg>';
  const findHtml = () => `<div class="bl-bk-find">${FIND_ICON}<input type="search" class="bl-bk-findin" enterkeyhint="go" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="找名字：中文、德文、拉丁" aria-label="找名字">`
    + `<button type="button" class="bl-bk-findx" aria-label="清空" hidden><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="#5a4022" stroke-width="1.4" stroke-linecap="round" fill="none"/></svg></button></div><div class="bl-bk-fres" role="listbox" aria-label="找到的種" hidden></div>`;
  function indexHtml() {
    const fams = Object.keys(D.families || {}), pg = ixProg(), tp = totalProg();
    const row = (ix, zh, de) => { const x = pg[ix]; return `<button type="button" class="bl-bk-ixrow" data-ix="${esc(ix)}"><b>${esc(zh)}</b><i class="bl-bk-ixdot" aria-hidden="true"></i>${x ? `${bar(x.p)}<span class="bl-bk-ixn">${esc(x.text)}</span>` : `<em>${esc(de)}</em>`}</button>`; };
    const orn = `<span class="bl-bk-ixorn" aria-hidden="true"><svg viewBox="0 0 60 8" width="60" height="8"><path d="M0 4h24M36 4h24" stroke="#b8862e" stroke-width=".8"/><path d="M30 .8 33.2 4 30 7.2 26.8 4Z" fill="#b8862e"/></svg></span>`;
    const only = `<button type="button" class="bl-bk-only" role="switch" aria-checked="${onlyOn}">${onlyOn ? BOX_ON : BOX_OFF}<b>只看沒收的</b></button>`;
    return leaf(0, "plain", `<div class="bl-bk-tochead bl-bk-band"><h3>目錄</h3><p><span class="bl-bk-hde">Inhalt</span><span class="bl-bk-hprog">已收 ${tp.have}／${tp.total}</span></p></div>${bar(tp.have / tp.total).replace("bl-bk-bar", "bl-bk-tot")}`
      + `${evRowHtml()}${findHtml()}<nav class="bl-bk-ixlist">${row("pt", "隨行", "Begleiter")}${only}${fams.map((f) => row(`fam:${f}`, D.families[f].zh, D.families[f].de)).join("")}${orn}${row("legends", "傳說", "Legenden")}${row("amber", "古生靈", "Urwesen")}${row("hs", "溫室", "Palmenhaus")}</nav>`, " bl-bk-ixleaf", ' data-key="p1"');
  }
  // 近況（p2，規格 3.6、3.8）：此刻多半會來（G.likelyNow 在才畫）、最近收到
  const rest10 = () => BI.recentGot(D.species.map((s) => DX[s.id]), 10);
  function p2Inner() {
    const L = typeof G.likelyNow === "function" ? G.likelyNow() : null;
    const sec = (t, y) => `<div class="bl-bk-pssec" style="top:${y}px">${t}</div>`;
    const grid = (ids, y) => `<div class="bl-bk-mgrid" style="top:${y}px">${ids.map((id) => cellHtml(id, " bl-bk-mini")).join("")}</div>`;
    let s = `<div class="bl-bk-tochead bl-bk-band"><h3>近況</h3><p><span class="bl-bk-hde">Neuestes</span></p></div>`, y0 = 185;
    if (L) {
      const v = BI.likelyView(L.list, (id) => DX[id]);
      const sub = L.src === "offline" ? "沒抓到天氣，先照陰天算" : `${WEA[L.cat] || ""}的${SLOT[L.slot] || ""}`;
      s += sec("此刻多半會來", 100) + `<p class="bl-bk-psub" style="top:124px">${esc(sub)}</p>`;
      if (v.ids.length) s += grid(v.ids, 146) + `<p class="bl-bk-psub" style="top:228px">合此刻的還有 ${v.left} 種沒收</p>`;
      else s += `<p class="bl-bk-psub is-none" style="top:146px;height:80px">${v.total ? "此刻會來的，你都收了" : "此刻沒有特別會來的"}</p>`;
      y0 = 270;
    }
    const ids = rest10();
    s += sec("最近收到", y0) + (ids.length ? grid(ids, y0 + 30) : `<p class="bl-bk-psub is-none" style="top:${y0 + 30}px;height:156px">還沒有收到的</p>`);
    return s;
  }
  const p2Html = () => leaf(1, "plain", p2Inner(), " bl-bk-p2leaf", ' data-key="p2"');
  function updateP2() {
    const p0 = built.get(0), lf = p0?.el.querySelector(".bl-bk-p2leaf"); if (!lf) return;
    const t = document.createElement("div"); t.innerHTML = p2Html(); lf.replaceWith(t.firstElementChild);
    loadCells(p0.el.querySelector(".bl-bk-p2leaf"), p0);
  }
  // 進化後（可能多收一種）：目錄頁（總數、細條、可以進化了）、每族紙頭的進度、近況跟著換
  function updateProg() {
    const p0 = built.get(0); if (!p0) return;
    p0.el.querySelector(".bl-bk-evoslip")?.remove();
    if (searching) endSearch(false);
    const old = p0.el.querySelector(".bl-bk-ixleaf");
    if (old) { const t = document.createElement("div"); t.innerHTML = indexHtml(); old.replaceWith(t.firstElementChild); fitEv(p0.el); }
    p0.el.querySelectorAll(".bl-bk-tocleaf").forEach((tl) => {
      const f = tl.dataset.pf; // 同一族每張紙都有 data-pf（data-fam 只在蓋族印的第一張）
      const o = tl.querySelector(".bl-bk-hprog"); if (!f || !o) return;
      const t = document.createElement("span"); t.innerHTML = famProgHtml(f); if (t.firstElementChild) o.replaceWith(t.firstElementChild);
    });
    updateP2();
  }

  // 傳說星曆（社長 12-11 勾選）：照下一次出現由近到遠排，一隻一列——小金框、名字與蹤跡、出現的時候、下一次的日子與時辰。
  // 日子照 G.legends() 的 run（最近還有機會的一片，跟觀測鏡便條同一套規矩：今天過了的時辰、已經看過的這個時辰、這一片已經現身過的都不算），
  // 怎麼寫照 G.legendWhen（跟便條同一套）：「12/13（日）、12/14（一）夜裡」「12/24（四）黃昏到 12/25（五）清晨」。
  // 看天氣的窗口（雷雨、寒流、豪雨、梅雨）排最後「看天氣」一段：預報三天裡有就寫日子，不然寫月份。
  // 紅章（蓋在小金框底下）：最近的一片從今天起蓋「今天」，七天內（第 1～6 天，跟便條同一個範圍）蓋「這週」。沒遇過的列：小金框裡是剪影、照樣寫名字（社長 12-15）；
  // 整列點了翻到牠那一頁；蹤跡照舊只有留過才畫。每張紙放 LG_ROWS 列，從資料切；看天氣另起一張。
  const LG_ROWS = 4;
  const dayDiff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const monthsSay = (ms) => (!ms?.length ? "" : ms.length === 1 ? `${ms[0]} 月` : `${ms[0]} 月到 ${ms[ms.length - 1]} 月`); // 照陣列順序（寒流是 12、1、2 月）
  function lgRow(x) {
    const { lg, d, run, diff } = x, tk = (SPD[lg.id] || {}).trace?.kind || "", st = BI.cellState(d);
    let tr = ""; for (let t = 0; t < Math.min(lg.traces, 12); t++) tr += `<span class="bl-bk-tr" style="transform:rotate(${TR_ROT[t]}deg)">${traceGlyph(tk, lg.id)}</span>`;
    const stamp = diff === 0 ? "今天" : diff != null && diff < 7 ? "這週" : ""; // 跟便條同一個範圍：今天起七天（第 0～6 天）
    const when = run ? G.legendWhen(run) : monthsSay(lg.months); // 跟觀測鏡便條同一套寫法
    const inner = `<span class="bl-bk-lgcol"><span class="bl-bk-lgsm" aria-hidden="true">${medalSvg()}<span class="bl-bk-lgart is-${st}" data-art="${esc(lg.id)}"></span></span>${stamp ? `<i class="bl-bk-lgst">${stamp}</i>` : ""}</span>`
      + `<span class="bl-bk-lgtx"><span class="bl-bk-lgl1"><b class="bl-bk-lgnm is-${st}">${esc(d.zh || lg.zh)}</b>`
      + (tr ? `<span class="bl-bk-lgtrs" role="img" aria-label="牠留下的${esc(tk)}">${tr}</span>` : "") + `</span>`
      + `<span class="bl-bk-lgw">${esc(winLine(lg))}</span>`
      + `<span class="bl-bk-lgd">${esc(when)}</span></span>`;
    return `<button type="button" class="bl-bk-lgrow bl-bk-golink" data-go="${esc(lg.id)}" aria-label="${esc(BI.cellAria(st, d.zh || lg.zh))}">${inner}</button>`;
  }
  function legendsHtml() {
    const b = bodyBox(), today = G.clock().date;
    const all = G.legends().map((lg, j) => {
      const d = DX[lg.id] || {}, run = lg.run;
      return { lg, j, d, run, diff: run ? dayDiff(today, run[0].date) : null };
    });
    const dated = all.filter((x) => x.lg.kind !== "weather").sort((a, c) => (a.diff ?? 1e9) - (c.diff ?? 1e9) || a.j - c.j);
    const wx = all.filter((x) => x.lg.kind === "weather").sort((a, c) => (a.diff ?? 1e9) - (c.diff ?? 1e9) || a.j - c.j); // 預報裡有的排前面
    const head = '<div class="bl-bk-tochead"><h3>傳說星曆</h3><p>Legenden</p></div>', pages = [];
    for (let i = 0; i < dated.length; i += LG_ROWS) pages.push(`${head}<div class="bl-bk-lglist">${dated.slice(i, i + LG_ROWS).map(lgRow).join("")}</div>`);
    for (let i = 0; i < wx.length; i += LG_ROWS) pages.push(`${head}<div class="bl-bk-ssec bl-bk-lgsec"><h3>看天氣</h3></div><div class="bl-bk-lglist">${wx.slice(i, i + LG_ROWS).map(lgRow).join("")}</div>`);
    return pages.map((h, j) => leaf(j, "plain", `<div class="bl-bk-lg" style="${box(b)}">${h}</div>`, " bl-bk-lgleaf")).join("");
  }
  // 隨行（三、12；社長 12-09「要可以在單隻按 也要有總隨行可以看」）：每一種收到的那一頁正面有一顆銅鈕；
  // 目錄最前面一張紙看三隻（社長 12-11 勾選「隨行寫清楚」起一隻一列：金框、名字、專長與白話效果；空的就是空金框；點牠翻到牠那一頁）。
  // 框裡的圖照圖鑑四階（d.view）。
  const MATE_H = 26; // 銅鈕夾在內框下緣與紙邊之間、置中（出沒那一格不讓位：有進化那一行的種會擠）
  // 隨行鈕寫清楚（社長 12-11 勾選）：「帶牠隨行（已帶 2／3）」「不帶牠了（已帶 3／3）」「隨行已滿（3／3）」
  function mateInner(id) {
    const pt = G.party(), on = pt.includes(id), full = !on && pt.length >= G.PARTY_MAX, n = `${pt.length}／${G.PARTY_MAX}`;
    return `<button type="button" class="bl-bk-mate${on ? " is-on" : ""}"${full ? " disabled" : ""} aria-pressed="${on}">${on ? `不帶牠了（已帶 ${n}）` : full ? `隨行已滿（${n}）` : `帶牠隨行（已帶 ${n}）`}</button>`;
  }
  // 專長：鍵照 world.js partyKey（安撫只對同族，記成 soothe:<族>）；名字照 species.json rules.skills；白話照 G.SKILL_SAY
  function skillOf(id) {
    const key = partyKey(G.world(), id); if (!key) return null;
    const [base, fam] = key.split(":"), sk = D.rules?.skills?.[base];
    if (!sk?.zh) return null;
    return { name: `${sk.zh}${fam && D.families?.[fam] ? `（${D.families[fam].zh}）` : ""}`, say: G.SKILL_SAY[base] || "" };
  }
  // 隨行絕技（2026-12-16）：{ zh, desc }，照 game.js moveOf（種類表 rules.skills.<專長>.move 與傳說自己的 move）
  function moveOf(id) { try { return G.moveOf(id); } catch { return null; } }
  function partyHtml() {
    const b = bodyBox(), pt = G.party();
    const one = (id) => {
      if (!id) return `<div class="bl-bk-ptone is-empty"><div class="bl-bk-ptmed" aria-hidden="true">${medalSvg()}</div><div class="bl-bk-pttx"><p class="bl-bk-ptnone">空位</p></div></div>`;
      const d = DX[id] || {}, sp = SPD[id] || {}, s = skillOf(id), mv = moveOf(id), nm = d.rep?.name || d.zh || sp.zh;
      return `<div class="bl-bk-ptone"><button type="button" class="bl-bk-ptmed bl-bk-golink" data-go="${esc(id)}" aria-label="${esc(nm)}">${medalSvg()}<span class="bl-bk-lgart" data-art="${esc(id)}"></span></button>`
        + `<div class="bl-bk-pttx"><p class="bl-bk-ptnm">${esc(nm)}</p>${s ? `<p class="bl-bk-ptsk">${esc(s.name)}</p><p class="bl-bk-ptsay">${esc(s.say)}</p>` : ""}${mv ? `<p class="bl-bk-ptmv">絕技・${esc(mv.zh)}</p>` : ""}</div></div>`;
    };
    return leaf(1, "plain", `<div class="bl-bk-pt" style="${box(b)}"><div class="bl-bk-tochead"><h3>隨行</h3><p>Begleiter</p></div>`
      + `<div class="bl-bk-ptlist">${Array.from({ length: G.PARTY_MAX }, (_, i) => one(pt[i])).join("")}</div></div>`, " bl-bk-ptleaf", ' data-key="pt"');
  }
  // 三、12 溫室紙（社長 12-09 23:2x 蛋、燈、銅章、族印「搬進圖鑑」）。社長 12-11 勾選「溫室紙寫字」起兩張：
  //   第一張＝穹頂下八盞燈，底下一套一行（那一盞燈、那一枚銅章、套名、收了幾種／幾種；順序跟穹頂上的燈一樣）；
  //   第二張＝苔巢裡的蛋（一顆一行「再遇到 N 次就孵」）、六族族印收齊了沒。資料照 G.house()
  //   社長 12-12「都做」起第一張的套名那幾行可以點：點了在第一張下面夾一張名單小卡（setSlipHtml），再點收起；其他都不能點
  function hothouseHtml() {
    const b = bodyBox(), sets = HS.sets || [], eggs = HS.eggs || [], seals = HS.seals || [];
    const lit = sets.filter((x) => x.done).map((x) => x.zh);
    const lampIco = (x) => `<svg class="bl-bk-hslico" viewBox="0 -1 24 46" aria-hidden="true">${paintedImage("lamp-" + x.id, 0, 0, 24, 39, x.done ? "" : 'style="filter:grayscale(1) brightness(.58);opacity:.64"') || (LAMP[x.id] || LAMP.kaffeehaus)(!!x.done)}</svg>`;
    const rows = sets.map((x) => `<li><button type="button" class="bl-bk-hsrow bl-bk-setrow${x.done ? " is-done" : ""}" data-set="${esc(x.id)}" aria-expanded="false">${lampIco(x)}${medalSvgOf(x)}<b>${esc(x.zh)}</b><i class="bl-bk-ixdot" aria-hidden="true"></i>`
      + `<span>${x.done ? `收齊 ${x.have}／${x.total}` : `收了 ${x.have}／${x.total} 種`}</span>${CHEV}</button></li>`).join("");
    const a = leaf(1, "plain", `<div class="bl-bk-hs" style="${box(b)}"><div class="bl-bk-tochead"><h3>溫室</h3><p>Palmenhaus</p></div>`
      + `<div class="bl-bk-hslamps"${lit.length ? ` role="img" aria-label="${esc(lit.join("、"))}的燈亮著"` : ' aria-hidden="true"'}>${lampsSvg(sets)}</div>`
      + `<ul class="bl-bk-hslist">${rows}</ul></div>`, " bl-bk-hsleaf", ' data-key="hs:1"');
    const eggLine = eggs.length ? eggs.slice(0, 3).map((e) => `<p>蛋：再遇到 ${Math.max(1, e.need - e.n)} 次就孵</p>`).join("") : "<p>還沒有蛋</p>";
    const sealRows = seals.map((x) => `<li class="bl-bk-hsrow bl-bk-sealrow${x.done ? " is-done" : ""}"><span class="bl-bk-hsseal">${x.done ? sealSvgOf(x.family) : sealBlank(x.family)}</span><b>${esc(x.zh)}</b><i class="bl-bk-ixdot" aria-hidden="true"></i>`
      + `<span>${esc(D.families?.[x.family]?.zh || "")}　${x.done ? "收齊" : `已收 ${x.have}／${x.total}`}</span></li>`).join("");
    const c = leaf(1, "plain", `<div class="bl-bk-hs is-two" style="${box(b)}"><div class="bl-bk-tochead"><h3>溫室</h3><p>Palmenhaus</p></div>`
      + `<div class="bl-bk-hsnest">${nestSvg(eggs)}</div><div class="bl-bk-hsegg">${eggLine}</div>`
      + `<section class="bl-bk-ssec bl-bk-hsseals"><h3>族印</h3><ul class="bl-bk-hslist">${sealRows}</ul></section></div>`, " bl-bk-hsleaf", ' data-key="hs:2"');
    return a + c;
  }
  // 主題名單（社長 12-12「都做」）：溫室紙點套名 → 第一張下面夾一張名單小卡（跟研究小卡同一種紙）：套名、德文、典故（species.json sets[].line）、
  //   名單上的幾隻一隻一格（金框＋圖＋名字＋收了沒）、收了幾種。每一格都寫名字、都點得開（沒遇過的是剪影、寫「還沒遇見」，社長 12-15）。
  //   「收了」跟 G.house() 同一個來源（state.got＝dex 的 got）。高度放進畫面量過才定（典故長短不一），寫進 data-h 給 relayout。
  let openSet = null; // 溫室紙上打開的那一份名單
  const setsOf = (id) => (D.sets || []).filter((s) => (s.members || []).includes(id)); // kuckuck2、frosch3 各在兩份
  function setSlipHtml(sid) {
    const s = (D.sets || []).find((x) => x.id === sid), pg = (HS.sets || []).find((x) => x.id === sid);
    if (!s) return "";
    const one = (id) => {
      const d = DX[id] || {}, st = BI.cellState(d), lg = SPD[id]?.rarity === "legendary";
      const fr = `<span class="bl-bk-setmed" aria-hidden="true">${medalSvg()}<span class="bl-bk-lgart is-${st}" data-art="${esc(id)}"></span></span>`;
      return `<button type="button" class="bl-bk-setone bl-bk-golink${d.got ? " is-got" : ""}${st === "none" ? " is-none" : ""}${lg ? " is-lg" : ""}" data-go="${esc(id)}" aria-label="${esc(BI.cellAria(st, d.zh || nameOf(id)))}">${fr}<b>${esc(d.zh || nameOf(id))}</b><i>${st === "none" ? "還沒遇見" : d.got ? "收了" : "遇過"}</i></button>`;
    };
    const prog = pg ? (pg.done ? `收齊 ${pg.have}／${pg.total}` : `收了 ${pg.have}／${pg.total} 種`) : "";
    return `<div class="bl-bk-leaf bl-bk-slipleaf bl-bk-setslip" data-key="set" data-set="${esc(sid)}" style="width:${f1(SW * k)}px;height:0;margin-top:${GAP}px">`
      + `<div class="bl-bk-slip" style="width:${SW}px${k < 1 ? `;transform:scale(${k})` : ""}"><div class="bl-bk-slipin">`
      + `<section class="bl-bk-ssec"><h3>${esc(s.zh)}</h3>${s.de ? `<p class="bl-bk-setde">${esc(s.de)}</p>` : ""}</section>`
      + (s.line ? `<p class="bl-bk-setln">${esc(s.line)}</p>` : "")
      + `<div class="bl-bk-setmem">${(s.members || []).map(one).join("")}</div>`
      + (prog ? `<p class="bl-bk-setprog${pg.done ? " is-done" : ""}">${prog}</p>` : "")
      + `</div></div></div>`;
  }
  // 捲到名單小卡：每張紙（小卡也是）都是停點（book.css scroll-snap，mandatory），只能停在小卡的頂（跟研究小卡同一做法）
  const slipTop = (p, lf) => lf.offsetTop;
  // 點套名：開那一份（別份收起）；再點同一份收起。force＝從生靈頁「名單」那一行來，一定開著
  function toggleSet(p, sid, force) {
    const old = p.el.querySelector(".bl-bk-setslip"), was = old ? old.dataset.set : null;
    old?.remove();
    const on = force || was !== sid;
    openSet = on ? sid : null;
    p.el.querySelectorAll(".bl-bk-setrow").forEach((b) => { const o = on && b.dataset.set === sid; b.classList.toggle("is-open", o); b.setAttribute("aria-expanded", String(o)); });
    const at = p.el.querySelector(".bl-bk-hsleaf");
    if (!on || !at) return null;
    const t = document.createElement("div"); t.innerHTML = setSlipHtml(sid);
    const lf = t.firstElementChild; if (!lf) return null;
    at.after(lf);
    const h = Math.ceil(lf.querySelector(".bl-bk-slip").offsetHeight);
    lf.dataset.h = String(h); lf.style.height = `${f1(h * k)}px`;
    loadArts(p);
    return lf;
  }
  // 族印還沒蓋：同一個印形的淡淡壓痕
  function sealBlank(fam) {
    if (hasObject("seal-" + fam)) return painted("seal-" + fam,"bl-oil-fam",48,48,"",'style="filter:grayscale(1) sepia(.75);opacity:.16"');
    const s = SEAL[fam]; if (!s) return "";
    return `<svg viewBox="0 0 48 48" aria-hidden="true">${s.shape.replace(/^<(\w+) /, '<$1 fill="rgba(120,86,40,.06)" stroke="rgba(122,82,30,.42)" stroke-width="1.2" stroke-dasharray="2.4 2" ')}</svg>`;
  }
  // 族印：一族收齊，那一族的目錄紙抬頭右端蓋一枚
  function famSealHtml(f) {
    const x = (HS.seals || []).find((z) => z.family === f);
    return x && x.done ? `<div class="bl-bk-fseal" role="img" aria-label="${esc(x.zh)}" style="left:252px;top:10px">${sealSvgOf(f)}</div>` : ""; // 族印蓋在 (252,10) 42×42、−9°
  }
  // 圖鑑裡長按進化可能當場收齊一套或一族：溫室紙與族印跟著換（比照 updateParty）
  function updateHothouse() { // 整段包起來：出錯也不擋進化後翻頁（fire() 先 refresh 才 jump）
    try {
      HS = G.house();
      const p0 = built.get(0); if (!p0) return;
      const lfs = p0.el.querySelectorAll(".bl-bk-hsleaf"); // 溫室兩張紙一起換
      const os = openSet; p0.el.querySelector(".bl-bk-setslip")?.remove(); // 夾在兩張中間的名單小卡：換完照原樣再夾回去
      if (lfs.length) { const t = document.createElement("div"); t.innerHTML = hothouseHtml(); lfs[0].replaceWith(...t.children); for (let i = 1; i < lfs.length; i++) lfs[i].remove(); }
      if (os) toggleSet(p0, os, true);
      p0.el.querySelectorAll(".bl-bk-tocleaf[data-fam]").forEach((tl) => {
        const sh = tl.querySelector(".bl-bk-sheet"); if (!sh) return;
        sh.querySelector(".bl-bk-fseal")?.remove();
        const h = famSealHtml(tl.dataset.fam); if (h) sh.insertAdjacentHTML("beforeend", h);
      });
    } catch { /* 下次開圖鑑照存檔重畫 */ }
  }
  function updateParty() {
    const p0 = built.get(0), lf = p0?.el.querySelector(".bl-bk-ptleaf");
    if (lf) { const t = document.createElement("div"); t.innerHTML = partyHtml(); lf.replaceWith(t.firstElementChild); loadArts(p0); }
    for (const [, q] of built) q.el.querySelectorAll(".bl-bk-matewrap .bl-bk-mate").forEach((b) => { if (q.id) b.outerHTML = mateInner(q.id); }); // 只換隨行鈕：旁邊的「問博士」留著
  }
  function toggleMate(id) {
    const pt = G.party(), on = pt.includes(id);
    G.setParty(on ? pt.filter((x) => x !== id) : [...pt, id]);
    updateParty();
  }
  // 古生靈：學會寄回來復原的那幾種，一個玻璃面的標本木盒（沒有紙），一種一格；
  //   沒復原的格子裡是剪影（淡）、標籤寫中文名與拉丁名（沒有日期），照樣點得開（社長 12-15）
  function amberHtml() {
    const kinds = G.amber().kinds;
    const cells = kinds.map((a) => {
      const d = DX[a.id] || {}, sp = SPD[a.id] || {}, st = BI.cellState(d);
      const pin = '<i class="bl-bk-ampin" aria-hidden="true"></i>';
      return `<button type="button" class="bl-bk-amcell bl-bk-golink is-${st}" data-go="${esc(a.id)}" aria-label="${esc(BI.cellAria(st, d.zh || sp.zh))}"><span class="bl-bk-ambed"></span><span class="bl-bk-amfig is-${st}" data-art="${esc(a.id)}"></span>`
        + `<span class="bl-bk-amlab">${pin}<b>${esc(sp.zh)}</b><i>${esc(sp.latin)}</i>${a.got ? `<em>${esc(labelDate(a.first))}</em>` : ""}</span></button>`;
    });
    const NUM = ["", "二", "三", "四", "五"], per = 3, boxes = []; // 古生靈九件分三只標本盒（一盒 3 件、單欄），牌子「古生靈」「古生靈 二」「古生靈 三」
    for (let i = 0; i < cells.length; i += per) boxes.push(cells.slice(i, i + per));
    return boxes.map((cs, j) => `<div class="bl-bk-leaf bl-bk-amleaf" style="${leafStyle(j)}"><div class="bl-bk-sheet bl-bk-ambox" style="${sheetStyle()}">
<div class="bl-bk-aminner"><div class="bl-bk-amplate">${plaqueSvg(j ? `古生靈 ${NUM[j] || j + 1}` : "古生靈", 156, 40)}</div><div class="bl-bk-amgrid">${cs.join("")}</div></div>
<div class="bl-bk-amglass" aria-hidden="true"></div></div></div>`).join("");
  }
  async function loadArts(p) {
    const els = [...p.el.querySelectorAll("[data-art]")].filter((x) => x.dataset.art && !x.dataset.on);
    await Promise.all(els.map(async (box2) => {
      box2.dataset.on = "";
      const id = box2.dataset.art, d = DX[id], A = await info(id);
      if (!A || !d || dead || p.gone) return;
      if (d.view === "silhouette" && !A.views.includes("silhouette")) return; // 沒有剪影的種留空框（artEl 找不到會退回別的看法，沒遇過的不能顯出真圖）
      const el = artEl(A, { view: d.view, alt: "" }); // 四態都讀：剪影／速寫／銅版／典藏（照 dex().view）
      await decodeEl(el, { timeout: 4000 });
      if (dead || p.gone) return;
      el.style.opacity = "0";
      box2.replaceChildren(el);
      play(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
    }));
  }

  function build(i) {
    const s = slots[i], p = { i, kind: s.kind, id: s.id || null, sp: s.sp || null, front: "a", seq: 0, shinyAt: 0, W };
    const el = document.createElement("div");
    el.className = "bl-bk-panel"; el.dataset.i = String(i); el.setAttribute("role", "group");
    el.style.left = `${i * W}px`; el.style.width = `${W}px`;
    p.el = el;
    if (s.kind === "toc") { el.setAttribute("aria-label", "目錄"); el.innerHTML = indexHtml() + p2Html() + partyHtml() + tocHtml() + hothouseHtml() + tailHtml(); }
    else if (s.kind === "legends") { el.setAttribute("aria-label", "傳說"); el.innerHTML = legendsHtml() + tailHtml(); }
    else if (s.kind === "amber") { el.setAttribute("aria-label", "古生靈"); el.innerHTML = amberHtml() + tailHtml(); }
    else {
      const d = p.d = DX[s.id];
      p.stage = d.got ? "got" : d.seen ? "sketch" : "blank";
      el.setAttribute("aria-label", d.zh);
      if (p.stage === "got") {
        p.evo = s.sp.evolve && SPD[s.sp.evolve.to] ? s.sp.evolve : null;
        p.inds = individuals(d);
        p.form = d.rep?.form && d.forms.got.includes(d.rep.form) ? d.rep.form : d.forms.got[0] || null;
        el.innerHTML = leaf(0, p.evo ? "front" : "noOval", frontHtml(p), " is-front") + slipHtml(p) + leaf(1, "plain", backHtml(p)) + tailHtml();
      } else el.innerHTML = leaf(0, "noOval", sketchHtml(p), " is-front") + leaf(1, "plain", backHtml(p)) + tailHtml(); // 遇過、沒遇過：都是速寫頁（沒遇過的「遇見」寫還沒有，社長 12-15）
    }
    built.set(i, p);
    return p;
  }
  // 放上畫面（沒畫過就畫、接著補圖）
  function attach(i) {
    let p = built.get(i);
    if (!p) {
      p = build(i);
      track.append(p.el); p.el.scrollTop = 0;
      p.ready = hydrate(p);
      return p;
    }
    if (p.W !== W) relayout(p);
    p.el.style.left = `${i * W}px`;
    if (!p.el.isConnected) { track.append(p.el); p.el.scrollTop = 0; if (p.hydrated && !p.fitted) fitPanel(p); else if (p.kind === "toc") fitEv(p.el); }
    return p;
  }
  function drop(i) { const p = built.get(i); if (!p) return; p.el.remove(); p.gone = true; if (p.io) { p.io.disconnect(); } built.delete(i); }
  // 只有此刻這一頁在畫面上（沒有左右翻，不先備隔壁）；其他拿下，手邊最多留 KEEP 頁（目錄一直留著）
  function around() {
    attach(cur);
    for (const [j, p] of built) if (j !== cur && p.el.isConnected && !p.transit) p.el.remove();
    if (built.size > KEEP) {
      const far = [...built.keys()].filter((j) => j !== 0 && j !== cur).sort((a, b) => Math.abs(b - cur) - Math.abs(a - cur));
      far.slice(0, built.size - KEEP).forEach(drop);
    }
  }

  // ——— 補圖：art.js 讀、解完碼才放上去 ———
  async function hydrate(p) {
    try {
      if (p.kind === "toc") { wireToc(p); await capped(Promise.all([loadArts(p), loadCells(p.el.querySelector(".bl-bk-tocleaf"), p), loadCells(p.el.querySelector(".bl-bk-p2leaf"), p)]), 3000); }
      else if (p.kind === "legends" || p.kind === "amber") await capped(loadArts(p), 3000);
      else if (p.stage === "got") {
        p.info = await info(p.id);
        if (dead || p.gone || !p.info) return;
        decideView(p);
        await Promise.all([showView(p, p.view, true), p.evo ? fillOval(p) : null]);
      } else {
        p.info = await info(p.id); // 速寫頁（遇過、沒遇過）
        if (dead || p.gone || !p.info) return;
        const el = artEl(p.info, { view: "sketch", alt: p.sp.zh });
        el.classList.add("bl-bk-pv");
        await decodeEl(el, { timeout: 3000 });
        if (dead || p.gone) return;
        el.style.opacity = "1";
        p.el.querySelector(".bl-bk-plate")?.append(el);
      }
    } catch { /* 圖讀不到：頁照開 */ }
    p.hydrated = true;
    if (!dead && p.el.isConnected) fitPanel(p);
  }
  async function fillOval(p) {
    const to = p.evo.to, nd = DX[to], holder = p.el.querySelector(".bl-bk-evo");
    if (!holder) return;
    let el;
    if (!met(nd) && SIL[to] && !oilFile(to, "silhouette")) { el = document.createElement("img"); el.alt = ""; el.decoding = "async"; el.src = url(`./art/${SIL[to]}`); }
    else {
      const A = await info(to);
      if (!A) return;
      el = artEl(A, { view: nd.got ? "engraving" : nd.seen ? "sketch" : "silhouette" }); // 沒遇過：真的剪影，或沒有圖的中性空位
    }
    await decodeEl(el, { timeout: 3000 });
    if (!dead && !p.gone) holder.replaceChildren(el);
  }

  // ——— 看法：速寫・銅版・典藏・異色（異色點一次換一色）、形態 ———
  function canViews(p) {
    const A = p.info, has = (v) => !!A && A.views.includes(v);
    return { sketch: has("sketch"), engraving: has("engraving"), plate: !!p.d.research.full && has("plate"), shiny: !!p.shinies?.length };
  }
  function defaultView(p) { const c = canViews(p); return c.plate ? "plate" : c.engraving ? "engraving" : c.sketch ? "sketch" : "engraving"; }
  function decideView(p) {
    const A = p.info, got = new Set(p.d.shiny.map((x) => x.shiny));
    p.shinies = SHINY_KEYS.filter((k2) => got.has(k2) && A.shiny.includes(k2)); // 只輪收過的色
    const rs = p.d.rep?.shiny;
    if (rs && p.shinies.includes(rs)) { p.view = "shiny"; p.shinyAt = p.shinies.indexOf(rs); } // 代表是異色：開頁就是那一色
    else p.view = defaultView(p);
  }
  // 每換一次都拿新元素換掉後面那張（同一個 <img> 只改 # 不會重畫），交叉淡入（只動 opacity）。
  async function showView(p, v, instant) {
    const A = p.info;
    if (!A || p.stage !== "got") return;
    const can = canViews(p);
    const tabs = p.el.querySelectorAll(".bl-bk-tab");
    tabs.forEach((t) => { t.hidden = !can[t.dataset.view]; });
    if (!can[v]) v = defaultView(p);
    p.view = v;
    const want = { view: v, alt: p.sp.zh };
    if (p.form) want.form = p.form;
    if (v === "shiny") { const k2 = p.shinies[p.shinyAt % p.shinies.length]; want.view = "plate"; want.shiny = k2; const sw = p.el.querySelector(".bl-bk-swatch"); if (sw) sw.style.background = SHINY[k2]; }
    tabs.forEach((t) => { const on = t.dataset.view === v; t.classList.toggle("is-on", on); t.setAttribute("aria-selected", String(on)); });
    const fr = p.el.querySelector(".bl-bk-forms"); if (fr) fr.hidden = v !== "plate"; // 形態是淡彩的顏色：只有典藏看得出來（art.js 只在典藏帶形態；異色時只帶異色）
    syncGleam();
    const backK = p.front === "a" ? "b" : "a";
    const front = p.el.querySelector(`.bl-bk-pv[data-k="${p.front}"]`), back = p.el.querySelector(`.bl-bk-pv[data-k="${backK}"]`);
    if (!front || !back) return;
    const my = p.seq = (p.seq || 0) + 1; // 還在解碼的上一次點擊就作廢
    if (front.dataset.blArt === artSrcs(A, want).join(" ")) return;
    const el = artEl(A, want);
    el.classList.add("bl-bk-pv"); el.dataset.k = instant ? p.front : backK;
    await decodeEl(el, { timeout: 4000 });
    if (dead || my !== p.seq) return;
    const still = (e) => { try { e.getAnimations?.().forEach((a) => a.cancel()); } catch { /* ignore */ } };
    if (instant) { still(front); still(back); front.replaceWith(el); el.style.opacity = "1"; back.style.opacity = "0"; return; }
    el.style.opacity = "0";
    back.replaceWith(el);
    front.setAttribute("aria-hidden", "true");
    el.removeAttribute("aria-hidden");
    play(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 360 });
    play(front, [{ opacity: 1 }, { opacity: 0 }], { duration: 360 });
    p.front = backK;
  }
  function setForm(p, key) {
    if (!p.d.forms.got.includes(key) || key === p.form) return;
    p.form = key;
    p.el.querySelectorAll(".bl-bk-form").forEach((b) => { const on = b.dataset.form === key; b.classList.toggle("is-on", on); b.setAttribute("aria-selected", String(on)); });
    showView(p, p.view, false);
  }

  // ——— 異色會閃：傾斜手機，光帶從牠身上滑過（遮罩＝牠的輪廓） ———
  let sensing = false, base = null, gx = 0, gFrame = 0;
  function syncGleam() {
    for (const [, p] of built) {
      const g = p.el.querySelector(".bl-bk-gleam");
      if (!g) continue;
      const on = sensing && !RM && p.i === cur && p.view === "shiny" && !!p.info;
      if (on && !g.classList.contains("is-on")) {
        const sil = artSrcs(p.info, { view: "silhouette" }); // 真的剪影最輕；沒有剪影就用典藏那幾張（輪廓一樣）；沒有圖的種兩樣都沒有，遮罩留空
        const m = (sil.length ? sil : artSrcs(p.info, { view: "plate" })).map((u) => `url("${u.split("#")[0]}")`).join(", ");
        g.style.webkitMaskImage = m; g.style.maskImage = m;
        base = null; gx = 0;
        const bar = g.firstElementChild; if (bar) bar.style.transform = "translateX(0%)";
      }
      g.classList.toggle("is-on", on);
    }
  }
  const turn = (e) => {
    if (e.gamma == null || e.beta == null) return;
    if (!base) base = [e.gamma, e.beta]; // 第一筆當「拿平」
    gx = clamp((e.gamma - base[0]) / 20 + (e.beta - base[1]) / 40, -1.3, 1.3);
    if (!gFrame) gFrame = requestAnimationFrame(() => {
      gFrame = 0;
      const bar = built.get(cur)?.el.querySelector(".bl-bk-gleam.is-on > i");
      if (bar) bar.style.transform = `translateX(${f1(gx * 40)}%)`;
    });
  };
  function sense(ok) { if (ok && !dead && !sensing) { sensing = true; window.addEventListener("deviceorientation", turn); syncGleam(); } }

  // ——— 代表與取名 ———
  function refreshCap(p) {
    const cap = p.el.querySelector(".bl-bk-cap"); if (cap) cap.innerHTML = capHtml(p);
  }
  function nextRep(p) {
    if (!p.inds || p.inds.length < 2) return;
    const order = [...p.inds.slice(1), p.inds[0]]; // 一疊郵戳輪著換，不只在兩隻之間跳
    if (!G.setRep(p.id, order[0].uid)) return;
    DX[p.id] = p.d = G.dex(p.id);
    const fresh = new Map(individuals(p.d).map((x) => [x.uid, x]));
    p.inds = order.map((x) => fresh.get(x.uid) || x);
    refreshCap(p);
    const pm = p.el.querySelector(".bl-bk-pm");
    if (pm) { pm.innerHTML = pmStackHtml(p); const top = pm.querySelector(".bl-bk-pmi"); play(top, [{ opacity: 0, transform: "translate(10px,-8px) rotate(12deg)" }, { opacity: 1, transform: "translate(0px,0px) rotate(0deg)" }], { duration: 280, easing: "cubic-bezier(.2,.8,.3,1)" }); }
    const rep = p.d.rep;
    if (rep?.form && p.d.forms.got.includes(rep.form) && rep.form !== p.form) setForm(p, rep.form);
    if (rep?.shiny && p.shinies?.includes(rep.shiny)) { p.shinyAt = p.shinies.indexOf(rep.shiny); showView(p, "shiny", false); }
    else if (p.view === "shiny") showView(p, defaultView(p), false);
  }

  // ——— 資料變了（進化、換代表）：重抓 dex、手邊的頁作廢重畫、目錄小格跟著換 ———
  function refresh(ids, keepCur) {
    for (const id of ids) DX[id] = G.dex(id);
    for (const [j] of built) if (j !== 0 && !(keepCur && j === cur)) drop(j);
    ids.forEach(updateCell);
    updateHothouse();
    try { updateProg(); } catch { /* 下次開圖鑑照存檔重畫 */ }
  }

  // ——— 長按進化 ———
  let press = null, held = false;
  function startPress(e) {
    const t = e.target, p = pageOf(t);
    if (!p || p.i !== cur || p.stage !== "got" || !t.closest(".is-front") || t.closest("button, input")) return;
    if (!G.canEvolve(p.id)) return;
    const glow = p.el.querySelector(".bl-bk-glow");
    if (!glow) return;
    const a = RM ? null : glow.animate([{ opacity: 0 }, { opacity: 0.85 }], { duration: HOLD, easing: "ease-in", fill: "forwards" });
    if (a) anims.add(a);
    press = { id: e.pointerId, p, x: e.clientX, y: e.clientY, glow, a, timer: later(() => fire(), HOLD) };
  }
  function endPress() {
    if (!press) return;
    const { glow, a, timer } = press; press = null;
    stopLater(timer);
    if (!a) return;
    const o = Number(getComputedStyle(glow).opacity) || 0;
    a.cancel(); anims.delete(a);
    if (o > 0.01) play(glow, [{ opacity: o }, { opacity: 0 }], { duration: 180 });
  }
  // 長按到時（press）或點進化銅鈕（btn＝{ p, glow, a: null }）都走這裡。held 只給長按：放手那一下的 click 不算
  async function fire(btn) {
    const pr = btn || press; if (!pr) return;
    if (!btn) { press = null; held = true; }
    const p = pr.p, from = p.id;
    const r = G.evolveNow(from);
    if (pr.a) { pr.a.cancel(); anims.delete(pr.a); }
    if (!r) { pr.glow.style.opacity = "0"; return; }
    BI.pushBack(backSt, { id: from, top: Math.round(p.el.scrollTop) }); updateBack(); // 進化後翻到新的一頁：上一步回進化前那一頁
    await play(pr.glow, [{ opacity: 0.85 }, { opacity: 1 }], { duration: 140 });
    refresh(D.species.filter((s) => s.line && s.line === p.sp.line).map((s) => s.id).concat(r.to), true);
    // 進化出來的那一種可能是第一次認得：頁序重排（新的一種排在後面，這一頁的位置照理不變；變了就整排重放）
    slots = makeSlots();
    const ci = idxOf(from);
    if (ci !== cur && ci >= 0) { drop(cur); cur = ci; track.style.transform = `translateX(${-cur * W}px)`; attach(cur); topBar(); }
    const j = idxOf(r.to);
    if (j >= 0) await jump(j);
    drop(p.i); // 進化前那一頁（靈露用掉了）重畫
    around();
    const ng = built.get(j)?.el.querySelector(".bl-bk-glow");
    if (ng) { ng.style.opacity = "0.9"; play(ng, [{ opacity: 0.9 }, { opacity: 0 }], { duration: 1100, easing: "ease-out" }); }
  }
  // 進化銅鈕：金光亮起來（跟長按同一層 .bl-bk-glow），再走 fire
  let evolving = false;
  async function evolveBtn(p) {
    if (evolving || press || p.i !== cur || !G.canEvolve(p.id)) return;
    const glow = p.el.querySelector(".bl-bk-glow"); if (!glow) return;
    evolving = true;
    try {
      await play(glow, [{ opacity: 0 }, { opacity: 0.85 }], { duration: 420, easing: "ease-in" });
      if (!dead) await fire({ p, glow, a: null });
    } finally { evolving = false; }
  }

  // ——— 換頁（只有「打開一頁」與「回目錄」，沒有左右翻） ———
  function topBar(n = cur) { tocb.hidden = n === 0; setThumbs(n); updateBack(); }
  function setHash(n) {
    try { history.replaceState(history.state, "", n === 0 ? "#/bailing/book" : `#/bailing/book/${slots[n].id}`); } catch { /* ignore */ }
  }
  let moving = false;
  let tocAt = null; // 從目錄打開一頁時記下目錄捲到哪、開的是哪一種：按回目錄就回到原處
  // 打開一頁（目錄的小格、目錄頁的傳說／古生靈、進化）或回目錄：新的一頁在原處淡入、往上浮一點，舊的直接收走
  // sid：生靈頁「名單」那一行來的——回目錄、打開溫室紙上那一份名單，淡入前就停在名單小卡那裡
  // set(p)：按「上一步」時，在淡入前把那一頁捲回去（目錄＝那張紙＋位移；種頁＝記的 scrollTop，attach 會歸零所以要在 attach 之後設）
  async function jump(n, sid, set) {
    if (moving || n === cur || n < 0 || n >= slots.length) return;
    const from = slots[cur]?.id;
    moving = true;
    if (cur === 0) tocAt = { top: built.get(0)?.el.scrollTop || 0, id: slots[n].id };
    const p = attach(n);
    if (n === 0) {
      const sl = sid ? toggleSet(p, sid, true) : null;
      if (set) set(p);
      else if (sl) p.el.scrollTop = slipTop(p, sl);
      else if (tocAt && tocAt.id === from) p.el.scrollTop = tocAt.top; // 從目錄開的那一頁回來：回到剛才捲到的地方
      else if (from) { const c = p.el.querySelector(`.bl-bk-tocleaf[data-pf] .bl-bk-cell[data-go="${CSS.escape(from)}"]`), lf = c?.closest(".bl-bk-tocleaf"); if (lf) p.el.scrollTop = lf.offsetTop; } // 不是從目錄開的（網址直開、進化）：到那一種所在的那一族
      tocAt = null;
      updateP2(); // 時辰會換：回目錄時重算此刻多半會來
    } else if (set) set(p);
    p.transit = true;
    topBar(n); setHash(n);
    await capped(p.ready || Promise.resolve(), 1200);
    if (dead) return;
    p.el.style.opacity = "0";
    track.style.transform = `translateX(${-n * W}px)`;
    cur = n;
    around(); syncGleam();
    await play(p.el, [{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "translateY(0)" }], { duration: 300, easing: "cubic-bezier(.25,.8,.3,1)" });
    if (dead) return;
    p.el.style.opacity = ""; p.el.style.transform = "";
    p.transit = false; moving = false;
  }
  // 目錄頁的一行：同一欄裡的紙捲過去；傳說、古生靈翻到那一頁
  function goIx(p, ix) {
    if (ix === "legends" || ix === "amber") { const j = idxOf(ix); if (j > 0) { mark(); jump(j); } return; }
    const key = ix === "pt" ? "pt" : ix === "hs" ? "hs:1" : `${ix}:1`; // 族＝那一族第 1 張
    const lf = leafByKey(p, key); if (!lf) return;
    mark();
    if (ix.startsWith("fam:")) loadCells(lf, p);
    p.el.scrollTop = lf.offsetTop; // 直接到（跟「回目錄」同一做法；平滑捲會一路載過十幾張紙的小圖）
  }
  function pageOf(t) { const el = t?.closest?.(".bl-bk-panel"); return el ? built.get(Number(el.dataset.i)) || null : null; }

  // 按住不動＝長按（進化）；手指一動就算捲動，放掉長按。沒有左右滑（社長 12-11）
  function down(e) {
    held = false;
    if (moving || (e.pointerType === "mouse" && e.button !== 0)) return;
    if (e.target instanceof Element && e.target.closest(".bl-bk-in, .bl-bk-findin")) return;
    startPress(e);
  }
  function move(e) {
    if (press && e.pointerId === press.id && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) endPress();
  }
  function up(e) {
    if (press && e.pointerId === press.id) endPress();
  }

  // ——— 目錄：看到哪一張紙才讀那一張的小圖 ———
  function wireToc(p) {
    on(p.el, "scroll", onTocScroll, { passive: true });
    const leaves = () => p.el.querySelectorAll(".bl-bk-tocleaf, .bl-bk-p2leaf");
    if (typeof IntersectionObserver !== "function") { leaves().forEach((lf) => loadCells(lf, p)); return; }
    p.io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) loadCells(e.target, p); }, { root: p.el, rootMargin: "0px 0px 60% 0px" });
    ios.push(p.io);
    leaves().forEach((lf) => p.io.observe(lf));
  }
  function loadCells(lf, p) {
    if (!lf) return Promise.resolve();
    const cells = [...lf.querySelectorAll(".bl-bk-cell:not([data-on])")]; // 四態都讀（沒遇過＝剪影）
    return Promise.all(cells.map(async (c) => {
      c.dataset.on = "";
      const id = c.dataset.go, A = await info(id);
      if (!A || dead || p.gone || !c.isConnected) return;
      const view = BI.VIEW_OF_STATE[c.dataset.st];
      if (view === "silhouette" && !A.views.includes("silhouette")) return; // 沒有剪影：留空框
      const el = artEl(A, { view }); // 沒有典藏圖的種，artEl 自己退回銅版（框照舊是研究滿那一圈）
      await decodeEl(el, { timeout: 4000 });
      if (dead || !c.isConnected) return;
      el.style.opacity = "0";
      c.querySelector(".bl-bk-ca")?.replaceChildren(el);
      play(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
    }));
  }
  function updateCell(id) { // 族紙上的小格（近況紙、進化小卡另由 updateP2／updateProg 重畫）
    const p = built.get(0); if (!p || !DX[id]) return;
    for (const c of p.el.querySelectorAll(`.bl-bk-tocleaf .bl-bk-cell[data-go="${CSS.escape(id)}"]`)) {
      const t = document.createElement("div"); t.innerHTML = cellHtml(id);
      const nc = t.firstElementChild; c.replaceWith(nc);
      const lf = nc.closest(".bl-bk-tocleaf"); if (lf) loadCells(lf, p);
    }
  }

  // ——— 版面：寬度變了全部重擺 ———
  function relayout(p) {
    p.W = W;
    p.el.style.width = `${W}px`; p.el.style.left = `${p.i * W}px`;
    p.el.querySelectorAll(".bl-bk-leaf").forEach((el, j) => { el.style.width = `${f1(SW * k)}px`; el.style.height = `${f1((Number(el.dataset.h) || SH) * k)}px`; if (j) el.style.marginTop = `${GAP}px`; }); // 研究小卡比一張紙矮（data-h）
    p.el.querySelectorAll(".bl-bk-sheet, .bl-bk-slip").forEach((el) => { el.style.transform = k < 1 ? `scale(${k})` : ""; });
    p.el.querySelectorAll(".bl-bk-tail").forEach((el) => { el.style.height = `${Math.max(0, f1(vh - SH * k))}px`; });
  }
  function fit() {
    dims();
    for (const [, p] of built) relayout(p);
    track.style.transform = `translateX(${-cur * W}px)`;
  }
  // 背面：段落之間的空依字數分（最多 22 px），整塊在框裡上下置中；放不下才換成 12 px 的密排
  function fitPanel(p) {
    const el = p.el;
    el.querySelectorAll(".bl-bk-body").forEach((body) => {
      const flow = body.querySelector(".bl-bk-flow");
      body.classList.remove("is-dense");
      flow.style.setProperty("--g", "0px"); flow.style.paddingTop = "0px";
      let free = body.clientHeight - flow.offsetHeight;
      if (free < 16) { body.classList.add("is-dense"); free = body.clientHeight - flow.offsetHeight; }
      const g = Math.max(6, Math.min(22, free / 4));
      flow.style.setProperty("--g", `${f1(g)}px`);
      flow.style.paddingTop = `${f1(Math.max(0, (free - 2 * g) / 2))}px`;
    });
    // 正面的出沒那一格：句子長到把「進化」擠出格子，行距收一點（字不縮）
    el.querySelectorAll(".bl-bk-txt").forEach((t) => { t.classList.remove("is-dense"); if (t.scrollHeight > t.clientHeight + 0.5) t.classList.add("is-dense"); });
    // 德文名放不下就縮一點（最小 12 px）
    el.querySelectorAll(".bl-bk-ttl").forEach((ttl) => {
      const de = ttl.querySelector(".bl-bk-de"); if (!de) return;
      let f = 13; de.style.fontSize = `${f}px`;
      while (f > 12 && de.offsetWidth > ttl.clientWidth * 0.98 + 0.5) { f -= 0.25; de.style.fontSize = `${f}px`; }
    });
    // 紙頭的德文放不下：先縮到 12px，再不行拿掉德文、留進度（規格 2.3）
    el.querySelectorAll(".bl-bk-band").forEach((bd) => {
      const pp = bd.querySelector("p"), de = bd.querySelector(".bl-bk-hde"); if (!pp || !de || !bd.clientWidth) return;
      de.style.display = ""; de.style.fontSize = "";
      if (pp.scrollWidth > bd.clientWidth + 0.5) de.style.fontSize = "12px";
      if (pp.scrollWidth > bd.clientWidth + 0.5 && pp.querySelector(".bl-bk-hprog")) de.style.display = "none";
    });
    fitEv(el);
    p.fitted = true;
  }

  // ——— 上一步（規格 3.9）：記憶體裡的一疊，最多 30 步；記 id 與位置，不記頁序（進化後 makeSlots 會重排） ———
  const leafByKey = (p, key) => p.el.querySelector(`.bl-bk-leaf[data-key="${CSS.escape(key)}"]`);
  const topKey = (p) => { let key = null; for (const lf of p.el.querySelectorAll(".bl-bk-leaf[data-key]")) { if (lf.offsetTop <= p.el.scrollTop + 8) key = lf.dataset.key; else break; } return key || "p1"; };
  function here() {
    const p = built.get(cur); if (!p || !slots[cur]) return null;
    if (cur === 0) { const key = topKey(p), lf = leafByKey(p, key); return { id: "toc", key, off: Math.round(p.el.scrollTop - (lf ? lf.offsetTop : 0)) }; }
    return { id: slots[cur].id, top: Math.round(p.el.scrollTop) };
  }
  const mark = () => { const h = here(); if (h) BI.pushBack(backSt, h); updateBack(); };
  function updateBack() {
    const can = searching || backSt.items.length > 0 || !!opts.back; // 疊空了：從宮殿來＝回宮殿那一站；其他入口＝變暗
    backb.classList.toggle("is-off", !can); backb.setAttribute("aria-disabled", String(!can));
  }
  function applyStep(st) {
    if (st.id === "toc") {
      const set = (p) => { const lf = leafByKey(p, st.key); p.el.scrollTop = (lf ? lf.offsetTop : 0) + (st.off || 0); if (lf) loadCells(lf, p); };
      if (cur === 0) set(built.get(0)); else jump(0, undefined, set);
    } else {
      const j = idxOf(st.id);
      if (j === cur) { const p = built.get(cur); if (p) p.el.scrollTop = st.top || 0; } else jump(j, undefined, (p) => { p.el.scrollTop = st.top || 0; });
    }
  }
  function doBack() {
    if (moving) return;
    if (searching) { endSearch(true); return; } // 搜尋中：結束搜尋（不吃疊裡的一步）
    const valid = (st) => (st.id === "toc" ? !built.get(0) || !!leafByKey(built.get(0), st.key) : idxOf(st.id) >= 0);
    const st = BI.popBack(backSt, valid);
    updateBack();
    if (st) applyStep(st); else if (opts.back) location.hash = opts.back;
  }
  function openId(id) { const j = idxOf(id); if (j > 0) { mark(); jump(j); } }

  // ——— 只看沒收的、可以進化了小卡 ———
  function toggleOnly(p) {
    onlyOn = !onlyOn; p.el.classList.toggle("is-only", onlyOn);
    const b = p.el.querySelector(".bl-bk-only"); if (!b) return;
    b.setAttribute("aria-checked", String(onlyOn)); const t = document.createElement("div"); t.innerHTML = onlyOn ? BOX_ON : BOX_OFF; b.querySelector(".bl-bk-box")?.replaceWith(t.firstElementChild);
  }
  const EV_H = (n) => Math.min(SH - 20, 36 + SLIP_HEAD + n * 40 + 4);
  function evSlipHtml() {
    const rows = evList.map((e) => `<button type="button" class="bl-bk-evone bl-bk-golink" data-go="${esc(e.id)}">${cellHtml(e.id, " bl-bk-tiny", "span")}<b>${esc(nameOf(e.id))}</b><i>→ ${esc(nameOf(e.to))}</i>${CHEV}</button>`).join("");
    const h = EV_H(evList.length);
    return `<div class="bl-bk-leaf bl-bk-slipleaf bl-bk-evoslip" data-key="evo" data-h="${h}" style="width:${f1(SW * k)}px;height:${f1(h * k)}px;margin-top:${GAP}px"><div class="bl-bk-slip" style="width:${SW}px;height:${h}px${k < 1 ? `;transform:scale(${k})` : ""}"><div class="bl-bk-slipin">`
      + `<section class="bl-bk-ssec"><h3>可以進化了</h3></section><div class="bl-bk-evlist">${rows}</div></div></div></div>`;
  }
  function toggleEv(p) {
    const old = p.el.querySelector(".bl-bk-evoslip");
    if (old) { old.remove(); p.el.querySelector(".bl-bk-evmore")?.setAttribute("aria-expanded", "false"); return; }
    const at = p.el.querySelector(".bl-bk-ixleaf"); if (!at || !evList.length) return;
    mark();
    const t = document.createElement("div"); t.innerHTML = evSlipHtml(); const lf = t.firstElementChild; at.after(lf);
    p.el.querySelector(".bl-bk-evmore")?.setAttribute("aria-expanded", "true");
    loadCells(lf, p);
    p.el.scrollTo({ top: lf.offsetTop, behavior: RM ? "auto" : "smooth" });
  }

  // ——— 搜尋（3.1）：全部 500 種；注音組字中不找；鍵盤開時面板鎖捲、小卡底對 visualViewport ———
  const findIn = () => root.querySelector(".bl-bk-findin");
  const vvBottom = () => { const vv = window.visualViewport; return vv ? vv.offsetTop + vv.height : innerHeight; };
  function hlZh(zh, q) { const at = q ? zh.indexOf(q) : -1; return at < 0 ? esc(zh) : `${esc(zh.slice(0, at))}<em>${esc(q)}</em>${esc(zh.slice(at + q.length))}`; }
  function resHtml(list, q) {
    if (!list.length) return `<p class="bl-bk-frnone">找不到「${esc(q)}」，少打幾個字試試</p>`;
    return list.map((r) => {
      const sp = SPD[r.id], d = DX[r.id];
      const l2 = r.kind === "zh" ? `${esc(D.families?.[sp.family]?.zh || "")}・${esc(RAR[sp.rarity] || "")}` : r.kind === "de" ? `<span class="is-lat">${esc(sp.de)}</span>` : `<span class="is-lat">${esc(sp.latin)}</span>`;
      return `<button type="button" class="bl-bk-fr bl-bk-golink" role="option" data-go="${esc(r.id)}">${cellHtml(r.id, " bl-bk-tiny", "span")}<span class="bl-bk-frt"><b>${hlZh(d.zh, r.kind === "zh" ? q : "")}</b><span>${l2}</span></span>${CHEV}</button>`;
    }).join("");
  }
  function layoutRes() {
    const slip = root.querySelector(".bl-bk-fres"), lf = built.get(0)?.el.querySelector(".bl-bk-ixleaf"); if (!slip || slip.hidden || !lf) return;
    const sh = lf.querySelector(".bl-bk-sheet"), top = sh.getBoundingClientRect().top, vb = view.getBoundingClientRect().bottom;
    const focused = document.activeElement === findIn(), bottom = focused ? Math.min(vvBottom(), vb) : vb;
    const rows = Math.max(1, slip.querySelectorAll(".bl-bk-fr").length), want = rows * 44 + 16, room = (bottom - 8 - top) / (k || 1) - 142;
    slip.style.height = `${f1(Math.max(60, Math.min(want, room)))}px`;
  }
  function runSearch() {
    const f = findIn(), slip = root.querySelector(".bl-bk-fres"), x = root.querySelector(".bl-bk-findx"); if (!f || !slip) return;
    const q = f.value.trim(); x.hidden = !f.value;
    const short = !q || (!/[㐀-鿿豈-﫿]/.test(q) && q.replace(/[^a-zA-ZÀ-ɏ]/g, "").length < 2); // 中文 1 字起找、拉丁字母 2 字起找
    if (short) { slip.hidden = true; lastRes = []; return; }
    lastRes = BI.searchSpecies({ species: D.species, dex: (id) => DX[id] }, q);
    slip.innerHTML = resHtml(lastRes, q); slip.hidden = false; slip.scrollTop = 0;
    play(slip, [{ opacity: 0, transform: "translateY(-4px)" }, { opacity: 1, transform: "translateY(0)" }], 160);
    loadCells(slip, built.get(0)); layoutRes();
  }
  function startSearch() {
    const p0 = built.get(0); if (!p0) return;
    if (!searching) { searching = true; searchFrom = here(); }
    const lf = leafByKey(p0, "p1"); if (lf) p0.el.scrollTop = lf.offsetTop; // 搜尋格在 p1：捲到頂，面板鎖住（停點不會被鍵盤推動）
    p0.el.style.overflowY = "hidden"; setThumbs(0); updateBack();
  }
  function endSearch(restore) {
    if (!searching) return;
    searching = false;
    const p0 = built.get(0), f = findIn(), slip = root.querySelector(".bl-bk-fres");
    if (f) { f.value = ""; if (document.activeElement === f) f.blur(); }
    if (slip) { slip.hidden = true; slip.innerHTML = ""; } const x = root.querySelector(".bl-bk-findx"); if (x) x.hidden = true;
    lastRes = [];
    if (p0) { p0.el.style.overflowY = ""; if (restore && searchFrom) { const lf = leafByKey(p0, searchFrom.key); p0.el.scrollTop = (lf ? lf.offsetTop : 0) + (searchFrom.off || 0); } }
    searchFrom = null; setThumbs(cur); updateBack(); try { window.scrollTo(0, 0); } catch { /* ignore */ }
  }
  function pickResult(id) {
    const j = idxOf(id); if (j < 0) return;
    const from = searchFrom; endSearch(false); // 記的是開始搜尋前的地方
    if (from) BI.pushBack(backSt, from); else mark();
    updateBack(); jump(j);
  }

  // ——— 側邊快捲條（3.3）：書口的指頭索引，只在目錄 ———
  const THUMB = { avis: "禽", lumina: "蛾", pluvia: "鱗", flora: "花", astra: "獸", aula: "器" }; // 族的單字（族名 species.json 沒有單字）
  let thItems = [], thG = null, thHide = 0, thSection = "";
  function thumbsBuild() {
    const fams = Object.keys(D.families || {});
    thItems = [{ k: "toc", t: "目", name: "目錄" }, { sep: 1 }, ...fams.map((f) => ({ k: f, t: THUMB[f] || [...D.families[f].zh][0], name: D.families[f].zh, ix: `fam:${f}` })), { sep: 1 },
      { k: "legends", t: "傳", name: "傳說", ix: "legends" }, { k: "amber", t: "古", name: "古生靈", ix: "amber" }, { k: "hs", t: "溫", name: "溫室" }];
    thumbs.innerHTML = thItems.map((x) => (x.sep ? '<div class="bl-bk-tsep"></div>' : `<div class="bl-bk-th" data-k="${esc(x.k)}"><i>${esc(x.t)}</i></div>`)).join("");
    thPlace();
  }
  function thPlace() { // 右緣＝min(W, 紙右緣＋15)；直向置中在看紙的窗裡
    const edge = Math.min(W, (W + SW * k) / 2 + 15);
    thumbs.style.right = `${f1(W - edge)}px`;
    thumbs.classList.toggle("is-slim", W < 402); // 402 以上按的範圍是整條 40 寬；更窄時整條會蓋到頁籤，只留看得到的皮籤吃手指
    thumbs.style.top = `${f1(view.offsetTop + Math.max(0, (view.clientHeight - 420) / 2))}px`;
  }
  function setThumbs(n = cur) { thumbs.classList.toggle("is-on", n === 0 && !searching && !!D); }
  function thAt(y) { let acc = 0; for (const x of thItems) { const h = x.sep ? 10 : 40; if (y < acc + h) return x.sep ? null : x; acc += h; } return thItems[thItems.length - 1]; }
  function thHi(it) { thumbs.querySelectorAll(".bl-bk-th").forEach((e) => e.classList.toggle("is-act", e.dataset.k === it?.k)); }
  function thTip(it) {
    const pg = ixProg()[it.ix || ""], r = thumbs.getBoundingClientRect(), el = thumbs.querySelector(`.bl-bk-th[data-k="${CSS.escape(it.k)}"]`), er = el.getBoundingClientRect(), rr = root.getBoundingClientRect();
    tip.innerHTML = `<b>${esc(it.name)}</b>${pg ? `<span>${esc(pg.text.replace("收齊", "已收齊"))}</span>` : ""}`;
    tip.hidden = false; tip.classList.add("is-on"); stopLater(thHide);
    tip.style.right = `${f1(rr.right - (r.right - 34) + 10)}px`; tip.style.top = `${f1(er.top - rr.top + 20 - 22)}px`;
  }
  function thGo(it) { // 六族、溫室、目：當下把 scrollTop 設成那一段第一張紙；傳、古只亮，放手才跳
    const p = built.get(0); if (!p || it.k === "legends" || it.k === "amber") return;
    const lf = leafByKey(p, it.k === "toc" ? "p1" : it.k === "hs" ? "hs:1" : `fam:${it.k}:1`); if (!lf) return;
    if (D.families?.[it.k]) loadCells(lf, p);
    p.el.scrollTop = lf.offsetTop;
  }
  function thMove(y) {
    const r = thumbs.getBoundingClientRect(), it = thAt(Math.max(0, Math.min(419, y - r.top)));
    if (!it || !thG || it.k === thG.k) return;
    if (!thG.marked) { mark(); thG.marked = true; } // 一次手勢只記一步
    thG.k = it.k; thHi(it); thTip(it); thGo(it);
  }
  function thEnd() {
    if (!thG) return;
    const k2 = thG.k; thG = null; thHi(null);
    thHide = later(() => { tip.classList.remove("is-on"); thHide = later(() => { tip.hidden = true; }, 200); }, 250);
    if (k2 === "legends" || k2 === "amber") { const j = idxOf(k2); if (j > 0) jump(j); }
  }
  let thRaf = 0;
  function onTocScroll() { // 此刻所在那一段的皮籤亮起來
    if (thRaf) return;
    thRaf = requestAnimationFrame(() => {
      thRaf = 0; const p = built.get(0); if (!p || dead) return;
      const sec = BI.sectionOfKey(topKey(p)) || ""; if (sec === thSection) return; thSection = sec;
      thumbs.querySelectorAll(".bl-bk-th").forEach((e) => e.classList.toggle("is-cur", e.dataset.k === sec));
    });
  }

  // ——— 監聽：全部綁在這頁自己的元素上 ———
  const offs = [];
  const on = (el, ev, fn, opt) => { el.addEventListener(ev, fn, opt); offs.push(() => el.removeEventListener(ev, fn, opt)); };
  on(view, "pointerdown", down);
  on(view, "pointermove", move);
  on(view, "pointerup", (e) => up(e, false));
  on(view, "pointercancel", (e) => up(e, true));
  on(root, "click", (e) => {
    const t = e.target;
    if (!(t instanceof Element) || t.closest(".bl-bk-in, .bl-bk-findin")) return;
    if (t.closest(".bl-bk-x")) { location.hash = opts.back || "#/bailing"; return; }
    if (t.closest(".bl-bk-backb")) { if (backb.getAttribute("aria-disabled") !== "true") doBack(); return; }
    if (t.closest(".bl-bk-thumbs")) return;
    if (searching && !t.closest(".bl-bk-fres, .bl-bk-find")) { endSearch(true); return; } // 點小卡以外的紙＝結束搜尋，回原處
    if (t.closest(".bl-bk-tocb")) { if (!moving) { mark(); jump(0); } return; }
    if (held) { held = false; return; } // 長按進化放手的那一下
    const p = pageOf(t);
    if (!p || moving) return;
    if (t.closest(".bl-bk-ask")) { if (p.sp) import("./ask.js").then((m) => { askMod = m; if (!dead) m.openAsk(p.sp, whereText(p.sp, D)); }).catch(() => {}); return; } // 三、13 問博物學家（出沒照頁面那一行送）
    if (t.closest(".bl-bk-evob")) { evolveBtn(p); return; } // 進化銅鈕（社長 12-11 勾選）
    const mb = t.closest(".bl-bk-mate"); // 三、12：帶牠隨行／不帶牠了
    if (mb) { if (!mb.disabled && p.id) toggleMate(p.id); return; }
    const ix = t.closest(".bl-bk-ixrow"); // 目錄頁：跳到那一部分
    if (ix) { goIx(p, ix.dataset.ix); return; }
    const sr = t.closest(".bl-bk-setrow"); // 溫室紙的套名：打開／收起那一份名單（社長 12-12）
    if (sr) { const cs = p.el.querySelector(".bl-bk-setslip"); if (!cs || cs.dataset.set !== sr.dataset.set) mark(); const lf = toggleSet(p, sr.dataset.set); if (lf) p.el.scrollTo({ top: slipTop(p, lf), behavior: RM ? "auto" : "smooth" }); return; }
    const sg = t.closest(".bl-bk-setgo"); // 生靈頁「名單」那一行：回目錄、打開那一份
    if (sg) { mark(); jump(0, sg.dataset.set); return; }
    const ft = t.closest(".bl-bk-ftab"); // 族內頁籤（3.2）：記上一步，直接到那張紙
    if (ft) { const lf = leafByKey(p, ft.dataset.tab); if (lf) { mark(); loadCells(lf, p); p.el.scrollTop = lf.offsetTop; } return; }
    if (t.closest(".bl-bk-only")) { toggleOnly(p); return; }
    if (t.closest(".bl-bk-evmore")) { toggleEv(p); return; }
    if (t.closest(".bl-bk-findx")) { const f = findIn(); if (f) { f.value = ""; runSearch(); f.focus(); } return; }
    const fr = t.closest(".bl-bk-fr"); // 搜尋結果：點一筆開那一種
    if (fr) { pickResult(fr.dataset.go); return; }
    const cell = t.closest(".bl-bk-cell");
    if (cell) { openId(cell.dataset.go); return; }
    const gl = t.closest(".bl-bk-golink"); // 傳說、古生靈、可以進化了、下一階：翻到那一頁
    if (gl) { openId(gl.dataset.go); return; }
    const tab = t.closest(".bl-bk-tab");
    if (tab) {
      if (tab.dataset.view === "shiny") { if (p.view === "shiny") p.shinyAt++; tiltGrant().then(sense); } // 點擊裡才問得到 iPhone 的動作感應
      showView(p, tab.dataset.view, false);
      return;
    }
    const fm = t.closest(".bl-bk-form"); if (fm) { setForm(p, fm.dataset.form); return; }
    if (t.closest(".bl-bk-rsum")) { const sl = p.el.querySelector(".bl-bk-slipleaf"); if (sl) mark(); if (sl) p.el.scrollTo({ top: sl.offsetTop, behavior: RM ? "auto" : "smooth" }); return; } // 研究那一行：捲到研究小卡
    if (t.closest(".bl-bk-pm")) { nextRep(p); return; }
    if (p.view === "shiny" && !sensing) tiltGrant().then(sense);
  });
  // 下拉更新（pull.js 綁在 document）不要從這頁開始
  const stop = (e) => e.stopPropagation();
  on(root, "touchstart", stop, { passive: true });
  on(root, "touchmove", stop, { passive: true });
  on(root, "contextmenu", (e) => e.preventDefault());
  on(window, "resize", () => { if (slots.length) fit(); });
  // 搜尋：注音組字中不找（compositionstart 到 compositionend 之間、isComposing 的 input 都略過），組字完成再等 80ms 防抖
  const sched = () => { stopLater(sdeb); sdeb = later(runSearch, 80); };
  on(root, "compositionstart", (e) => { if (e.target.closest?.(".bl-bk-findin")) composing = true; });
  on(root, "compositionend", (e) => { if (e.target.closest?.(".bl-bk-findin")) { composing = false; sched(); } });
  on(root, "input", (e) => { if (!e.target.closest?.(".bl-bk-findin") || composing || e.isComposing) return; sched(); });
  on(root, "keydown", (e) => { if (e.target.closest?.(".bl-bk-findin") && e.key === "Enter" && !e.isComposing) { e.preventDefault(); if (lastRes[0]) pickResult(lastRes[0].id); } });
  on(root, "focusin", (e) => { if (e.target.closest?.(".bl-bk-findin")) { startSearch(); later(layoutRes, 60); } });
  on(root, "focusout", (e) => {
    if (!e.target.closest?.(".bl-bk-findin") || !searching) return;
    try { window.scrollTo(0, 0); } catch { /* ignore */ }
    if (!findIn()?.value.trim()) endSearch(false); else later(layoutRes, 300); // 鍵盤收起而有字：小卡留著、高度放寬（等點的那一下做完再量）
  });
  const vvw = () => window.visualViewport;
  if (vvw()) { const f = () => layoutRes(); vvw().addEventListener("resize", f); vvw().addEventListener("scroll", f); offs.push(() => { vvw()?.removeEventListener("resize", f); vvw()?.removeEventListener("scroll", f); }); }
  // 快捲條：touch-action:none、setPointerCapture
  on(thumbs, "pointerdown", (e) => { if (!thumbs.classList.contains("is-on") || moving) return; e.preventDefault(); try { thumbs.setPointerCapture(e.pointerId); } catch { /* ignore */ } thG = { id: e.pointerId, k: null, marked: false }; thMove(e.clientY); });
  on(thumbs, "pointermove", (e) => { if (thG && e.pointerId === thG.id) thMove(e.clientY); });
  on(thumbs, "pointerup", (e) => { if (thG && e.pointerId === thG.id) thEnd(); });
  on(thumbs, "pointercancel", () => { thEnd(); });

  // ——— 開頁：存檔、字、紙、這一頁的圖都備好、量好才淡入（版面不跳） ———
  document.documentElement.classList.add("bl-bk-on");
  document.body.append(root);
  if (!document.querySelector("link[data-bl-book]")) {
    const link = document.createElement("link"); link.rel = "stylesheet"; link.dataset.blBook = ""; link.href = url("./book.css");
    document.head.append(link);
  }
  const cssReady = () => new Promise((res) => { const l = document.querySelector("link[data-bl-book]"); if (l.sheet) res(); else { l.addEventListener("load", res, { once: true }); l.addEventListener("error", res, { once: true }); later(res, 2500); } });
  const fonts = () => (document.fonts?.load ? Promise.all([
    "600 12px 'Noto Serif TC'", "400 13px 'Noto Serif TC'", "700 22px 'Shippori Mincho B1'", "600 13px 'Cormorant SC'",
    "italic 500 14px 'Cormorant Garamond'", "400 15px 'Old Standard TT'",
  ].map((f) => document.fonts.load(f, "百靈Aa1").catch(() => {}))) : Promise.resolve());
  (async () => {
    let paperText = "";
    try {
      const [, pm, txt] = await Promise.all([
        G.ready(),
        fetch(url("./art/kupfer/page/manifest.json")).then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
        hasObject("paper") ? "" : fetch(url("./art/kupfer/page/paper.svg")).then((r) => (r.ok ? r.text() : "")).catch(() => ""),
        cssReady(),
      ]);
      D = G.speciesData(); PM = pm; paperText = txt;
      SPD = Object.fromEntries(D.species.map((s) => [s.id, s]));
      HS = G.house(); // 三、12：要在 dexAll 之前（驗收台的示範收到會在這裡先算進去）
      for (const d of G.dexAll()) DX[d.id] = d;
    } catch { D = null; /* 讀不到種類表或存檔：只留書桌與關閉 */ }
    if (dead) return;
    if (D) {
      papers.front = objectURL("paper") || url("./art/kupfer/page/paper.svg");
      const blob = (o) => { if (!paperText) return papers.front; const u = URL.createObjectURL(new Blob([stripPaper(paperText, PM, o)], { type: "image/svg+xml" })); blobs.push(u); return u; };
      papers.noOval = blob({ oval: true, rules: false });
      papers.plain = blob({ oval: true, rules: true });
      slots = makeSlots();
      thumbsBuild();
      cur = Math.max(0, startId ? idxOf(startId) : 0);
      if (startId && idxOf(startId) < 0) setHash(0); // 還沒認得的種沒有頁：開目錄，網址也跟著回目錄
      await Promise.all([capped(decodeUrls(Object.values(papers)), 4000), capped(fonts(), 2500)]);
      if (dead) return;
      dims();
      fit();
      topBar();
      const p = attach(cur);
      await capped(p.ready, 4500);
      if (dead) return;
      p.el.scrollTop = 0; // 從正面（目錄從第一張）開始
      around();
      tiltGrant().then(sense); // 已經允許過（這次開著的期間）或不用問的手機：馬上就有
    }
    play(root, [{ opacity: 0 }, { opacity: 1 }], { duration: 380 });
  })();

  return function teardown() {
    dead = true; press = null;
    if (askMod) askMod.closeAsk();
    timers.forEach(clearTimeout); timers.clear();
    anims.forEach((a) => { try { a.cancel(); } catch { /* ignore */ } }); anims.clear();
    offs.forEach((off) => off()); offs.length = 0;
    ios.forEach((io) => io.disconnect()); ios.length = 0;
    if (sensing) window.removeEventListener("deviceorientation", turn);
    if (gFrame) cancelAnimationFrame(gFrame);
    blobs.forEach((u) => URL.revokeObjectURL(u)); blobs.length = 0;
    root.remove();
    document.documentElement.classList.remove("bl-bk-on");
  };
}
