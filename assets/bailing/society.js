import { objectURL, paintedImage, painted, hasObject } from "./objects.js";
// 百靈誌「學會」：委託信的信、琥珀送學會與復原（三、11 第二波學會員；編輯部自訂，2026-12-08）。
//
// 介面（接力單_附件/三11_1208/介面.md；觀測鏡 scope.js、遭遇 meet.js 只呼叫，不改）：
//   openLetter()            打開這一週的委託信（G.letter()）；完成了就是蓋了金色「已完成」印、附上金笛的那一封。關掉才 resolve。
//   playLetterDone(f)       letter_done 事件：信攤開、金印落下、金笛送到信上。點關閉（或信紙外）才 resolve。
//   playAmberFound(f)       amber_found 事件：一塊發光的琥珀（裡面有模糊的古生靈影子）裝進學會的木盒、綁繩、寄走。演完自己 resolve（點一下快轉）。
//   playAmberRevived(list)  學會寄回木盒、打開、復原的古生靈現身（list＝G.amber().today 的個體）；一隻一隻看，點最後一隻才 resolve。
//   playEggCame(n)          三、12：隨行的夥伴推來 n 顆蛋：苔巢升上來、蛋滾進巢裡、一句話。演完自己 resolve（點一下快轉）。
//   playHatched(list)       三、12：蛋孵化（list＝[{ id, form? }]）：晃、裂兩道、上半殼掀開、幼體升起來；點最後一隻才 resolve。
//   playGift(r)             傳說寶箱（2026-12-15；r＝G.gift() 的 { id }）：畫面暗下來，綁繩、掛「學會贈禮」吊牌的木盒擺在正中；點一下解繩、掀蓋、光、
//                           傳說升起、卡片「學會贈禮・收進圖鑑／名字／傳說＋德文名」；再點一下才 resolve（木盒照琥珀那一套）。
//   letterSeal()            回一個小元素（信封；未完成＝紅火漆封著，已完成＝信封打開、信上一枚金印），給觀測鏡放；點它由天象員接到 openLetter()。
//                           頁上所有的 .bl-so-seal 在信完成、或收到 bl:clock 時自己換樣子。
// 全部回 Promise；同時只演一個（後叫的排隊）。疊層一律掛 document.body，class 前綴 bl-so-，SVG id 每次換成 bl-so<n>-（觀測鏡藏起來的那份
// defs 不會讓這裡的漸層畫不出來）；關掉時拆乾淨（計時器、動畫、監聽、元素）。
// 字：信文照 species.json letters[].text（G.letter().text／f.text），學會名與祕書照 society，不另加說明；手寫感用 LXGW WenKai TC（Google Fonts，
// 只要這封信用到的字），署名的拉丁字用 Pinyon Script；抓不到就退回系統楷書或明體。正文 17 px。
// 畫法：銅版線刻＋淡彩＋描金（甲）。動畫只動 transform 與 opacity；收尾自己寫最後一格（不用 commitStyles）；prefers-reduced-motion 時直接跳到最後。
import * as G from "./game.js";
import { defsSvg, closeSvg, blobPath, polar } from "./try.js";
import { artInfo, artEl, decodeEl } from "./art.js";

const RM = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const f1 = (v) => Math.round(v * 10) / 10;
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// 段落最後四個字綁在一起：末行不會只剩一兩個字（照 book.js 的 tail）
const tail = (s) => { const a = [...String(s ?? "")]; return a.length <= 6 ? esc(a.join("")) : `${esc(a.slice(0, -4).join(""))}<span class="bl-so-nb">${esc(a.slice(-4).join(""))}</span>`; };
const url = (p) => new URL(p, import.meta.url).href;
let N = 0; // 每個疊層、每枚小信封自己一組 SVG id
const rid = (s, n) => s.replace(/(id="|url\(#|href="#)bl-/g, `$1bl-so${n}-`);

const BLESS = { spring: "春安", summer: "夏安", autumn: "秋安", winter: "冬安" }; // 信尾「敬祝 X安」（編輯部自訂）
const CN = "〇一二三四五六七八九";
const cn = (n) => (n < 10 ? CN[n] : n === 10 ? "十" : n < 20 ? `十${CN[n - 10]}` : `${CN[Math.floor(n / 10)]}十${n % 10 ? CN[n % 10] : ""}`);
const HAND = "'LXGW WenKai TC'";

// ——— 樣式與字 ———
function css() {
  let l = document.querySelector("link[data-bl-society]");
  if (!l) { l = document.createElement("link"); l.rel = "stylesheet"; l.dataset.blSociety = ""; l.href = url("./society.css"); document.head.append(l); }
  if (l.sheet) return Promise.resolve();
  return new Promise((res) => { l.addEventListener("load", res, { once: true }); l.addEventListener("error", res, { once: true }); setTimeout(res, 2500); });
}
// 手寫字只抓這封信用到的字（Google Fonts text=），抓過的同一組不再抓
function handFont(text) {
  const chars = [...new Set([...text].filter((c) => c.trim()))].sort().join("");
  if (!chars || typeof document === "undefined") return Promise.resolve();
  const href = `https://fonts.googleapis.com/css2?family=LXGW+WenKai+TC&family=Pinyon+Script&display=swap&text=${encodeURIComponent(chars)}`;
  let l = [...document.querySelectorAll("link[data-bl-so-font]")].find((x) => x.href === href);
  const loaded = l ? Promise.resolve() : new Promise((res) => {
    l = document.createElement("link"); l.rel = "stylesheet"; l.href = href; l.dataset.blSoFont = "";
    l.addEventListener("load", res, { once: true }); l.addEventListener("error", res, { once: true });
    document.head.append(l);
  });
  const t = (ms) => new Promise((res) => setTimeout(res, ms));
  return Promise.race([loaded.then(() => (document.fonts?.load ? Promise.all([
    document.fonts.load(`17px ${HAND}`, chars.slice(0, 40)), document.fonts.load("26px 'Pinyon Script'", "Klara"),
  ]).catch(() => {}) : null)), t(1600)]);
}

// ——— 一次演出（疊層）：計時器、動畫、監聽都登記，結束一次拆光；點一下＝快轉 ———
let queue = Promise.resolve();
function enqueue(fn) { const p = queue.then(fn, fn); queue = p.catch(() => {}); return p; }

function session(kind) {
  const n = ++N;
  const root = document.createElement("div");
  root.className = `bl-so bl-so-${kind}`;
  let dead = false, fast = RM, endRes = null;
  const anims = new Set(), waits = new Set(), offs = [], loops = new Map();
  const S = {
    n, root, halt: false,
    ended: new Promise((res) => { endRes = res; }),
    get dead() { return dead; }, get fast() { return fast; },
    unfast() { fast = RM; },
    $: (s) => root.querySelector(s),
    // 動畫跑完把最後一格寫進 style 再拿掉（WebKit 的 commitStyles() 有時寫回開始前的值）
    play(el, kf, opt) {
      if (!el || dead) return Promise.resolve();
      const lp = loops.get(el); if (lp) { loops.delete(el); try { lp.cancel(); } catch { /* ignore */ } } // 呼吸中的那一層：先停掉
      const o = typeof opt === "number" ? { duration: opt } : { ...opt };
      if (fast) { o.duration = 1; o.delay = 0; o.easing = "linear"; o.iterations = 1; }
      o.fill = "forwards";
      let a;
      try { a = el.animate(kf, o); } catch { return Promise.resolve(); }
      anims.add(a);
      const end = kf[kf.length - 1];
      return a.finished.then(() => {
        anims.delete(a); if (dead) return;
        for (const p in end) if (p !== "offset" && p !== "easing" && p !== "composite") el.style[p] = String(end[p]);
        a.cancel();
      }, () => { anims.delete(a); });
    },
    // 一直重複的（光暈呼吸）：不寫最後一格，快轉或結束時取消
    loop(el, kf, opt) { if (!el || dead || RM) return; try { const a = el.animate(kf, { iterations: Infinity, ...opt }); anims.add(a); loops.set(el, a); a.finished.catch(() => {}); } catch { /* ignore */ } },
    wait(ms) {
      if (fast || dead) return Promise.resolve();
      return new Promise((res) => { const w = { res, id: setTimeout(() => { waits.delete(w); res(); }, ms) }; waits.add(w); });
    },
    // 等一次點擊（或 ms 到）
    tap(ms) {
      if (dead) return Promise.resolve();
      return new Promise((res) => { const w = { res, tapOnly: true, id: ms ? setTimeout(() => { waits.delete(w); res(); }, ms) : 0 }; waits.add(w); });
    },
    tapped() { const t = [...waits].filter((w) => w.tapOnly); t.forEach((w) => { clearTimeout(w.id); waits.delete(w); w.res(); }); return t.length > 0; },
    skip() {
      fast = true;
      anims.forEach((a) => { try { if (a.effect?.getComputedTiming?.().iterations === Infinity) a.cancel(); else a.finish(); } catch { /* ignore */ } });
      waits.forEach((w) => { if (w.tapOnly) return; clearTimeout(w.id); waits.delete(w); w.res(); });
    },
    on(el, ev, fn, opt) { el.addEventListener(ev, fn, opt); offs.push(() => el.removeEventListener(ev, fn, opt)); },
    end() {
      if (dead) return;
      dead = true;
      anims.forEach((a) => { try { a.cancel(); } catch { /* ignore */ } }); anims.clear();
      waits.forEach((w) => { clearTimeout(w.id); w.res(); }); waits.clear();
      offs.forEach((off) => off()); offs.length = 0;
      root.remove();
      endRes();
    },
  };
  // 下拉更新（pull.js 綁在 document）不要從這裡開始
  const stop = (e) => e.stopPropagation();
  S.on(root, "touchstart", stop, { passive: true });
  S.on(root, "touchmove", stop, { passive: true });
  S.on(root, "contextmenu", (e) => e.preventDefault());
  // 離開百靈誌路由：疊層跟著拆（計時器、動畫停，Promise resolve）
  S.on(window, "hashchange", () => { if (!String(location.hash).startsWith("#/bailing")) S.end(); });
  return S;
}
const defs = (n, extra = "") => rid(defsSvg().replace("</defs></svg>", `${extra}</defs></svg>`), n);

// ——— 圖：學會的徽（百靈站在枝上唱）、火漆、金印、金笛、四角花、信封、琥珀、木盒 ———
// 百靈（60×60，朝右、張嘴唱）：身體、翅、腳與枝
const LARK = "M9 39C10 33 15 28 22 26C26 25 29 22 32 19C34 17 37 16 40 16.4L41.6 11.4L42.8 16.6C45 17.4 46.6 19 47.4 21L54.4 20.6L47.8 22.6L53.4 25.2L47.2 24.2C46.4 27 44.6 29.8 41.6 31.8C38.6 37.4 32.6 41 25.4 41.6L18 42.2L7.6 48.6L6.4 46.8L13.4 41.2C11 41 9.4 40.4 9 39Z";
const WING = "M19 31C25 28.4 32 28.6 37.4 31.4C33.4 35.6 26 37.6 18.6 36.4C17.4 34.4 17.6 32.6 19 31Z";
const LEGS = "M25 41.6L24 47.2M30.4 40.6L31.6 47M5 48.6C20 46 36 47.6 57 45.4";
function larkInk(ink = "#2a1a0c", hi = "#f6ecd2") {
  let hatch = ""; for (let i = 0; i < 6; i++) hatch += `M${f1(14 + i * 3.4)} ${f1(38.4 - i * 0.6)}L${f1(18 + i * 3.4)} ${f1(33.6 - i * 0.9)}`;
  let spots = ""; [[41, 26.4], [39, 29], [43.2, 28.4], [36.6, 31.4], [40.6, 32.2]].forEach(([x, y]) => { spots += `M${x} ${y}l1 1.6`; });
  return `<path d="${LARK}" fill="${ink}"/><path d="${WING}" fill="${hi}" fill-opacity=".22" stroke="${hi}" stroke-opacity=".55" stroke-width=".5"/>`
    + `<path d="${hatch}" stroke="${hi}" stroke-opacity=".35" stroke-width=".45"/><path d="${spots}" stroke="${hi}" stroke-opacity=".5" stroke-width=".6" stroke-linecap="round"/>`
    + `<circle cx="43.4" cy="19.6" r=".95" fill="${hi}"/><path d="${LEGS}" fill="none" stroke="${ink}" stroke-width="1.1" stroke-linecap="round"/>`
    + `<path d="M58 15.4C59.4 14.2 59.6 12.4 58.6 11M60.6 18.6C62.6 16.8 63 13.6 61.4 11.4" fill="none" stroke="${ink}" stroke-width=".7" stroke-linecap="round" opacity=".7"/>`;
}
// 小月桂枝（描金），沿著 (x,y) 往 dir 方向長
function sprig(x, y, ang, len, side) {
  let s = "", d = `M${x} ${y}`;
  const a = (ang * Math.PI) / 180;
  const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
  d += `Q${f1((x + ex) / 2 - Math.sin(a) * side * 4)} ${f1((y + ey) / 2 + Math.cos(a) * side * 4)} ${f1(ex)} ${f1(ey)}`;
  for (let i = 1; i <= 5; i++) {
    const t = i / 6, px = x + (ex - x) * t - Math.sin(a) * side * 4 * Math.sin(t * Math.PI), py = y + (ey - y) * t + Math.cos(a) * side * 4 * Math.sin(t * Math.PI);
    for (const k of [-1, 1]) { const la = ang + k * 42 + (k > 0 ? 0 : 0); s += `<ellipse cx="${f1(px + Math.cos((la * Math.PI) / 180) * 3)}" cy="${f1(py + Math.sin((la * Math.PI) / 180) * 3)}" rx="3.4" ry="1.3" transform="rotate(${f1(la)} ${f1(px + Math.cos((la * Math.PI) / 180) * 3)} ${f1(py + Math.sin((la * Math.PI) / 180) * 3)})"/>`; }
  }
  return `<path d="${d}" fill="none" stroke="url(#bl-giltLine)" stroke-width=".9"/><g fill="url(#bl-giltA)">${s}</g>`;
}
// 信頭的徽（80×80）：橢圓金框、裡面百靈、底下兩枝月桂、頂上一顆星
function emblemSvg() {
  if (hasObject("society")) return painted("society", "bl-so-emblem-svg", 80, 80);
  let beads = ""; for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2; beads += `<circle cx="${f1(40 + 23.2 * Math.cos(a))}" cy="${f1(39 + 27.2 * Math.sin(a))}" r=".55"/>`; }
  return `<svg class="bl-so-emblem-svg" viewBox="0 0 80 80" aria-hidden="true">
<ellipse cx="40" cy="39" rx="25.6" ry="29.6" fill="#f3e6c6"/>
<ellipse cx="40" cy="39" rx="25.6" ry="29.6" fill="none" stroke="url(#bl-giltA)" stroke-width="2.6"/>
<ellipse cx="40" cy="39" rx="21.4" ry="25.4" fill="none" stroke="#6f420c" stroke-width=".55"/>
<g fill="#a8741f" opacity=".8">${beads}</g>
<g transform="translate(13.4 14) scale(.86)">${larkInk()}</g>
${sprig(30, 71, 200, 20, -1)}${sprig(50, 71, -20, 20, 1)}
<path d="M40 2.6L41.5 7.2L46.2 7.3L42.4 10.1L43.8 14.6L40 11.9L36.2 14.6L37.6 10.1L33.8 7.3L38.5 7.2Z" fill="url(#bl-giltA)" stroke="#6f420c" stroke-width=".4"/>
<path d="M37 73.4C38.6 72 41.4 72 43 73.4L41.6 75.8C40.6 75 39.4 75 38.4 75.8Z" fill="url(#bl-giltA)"/>
</svg>`;
}
// 火漆（120×120）：深紅蠟、外圈珠紋、中間壓一隻百靈（凸紋：暗邊、亮邊、本色）
function waxSvg() {
  if (hasObject("wax-society")) return painted("wax-society", "bl-so-wax-svg", 120, 120);
  const outer = blobPath(60, 60, 53, 34, 3.4, 23), lip = blobPath(60, 61.6, 51.6, 34, 3.2, 23);
  let pearls = ""; for (let i = 0; i < 40; i++) { const [x, y] = polar(60, 60, 33.6, (i / 40) * Math.PI * 2); pearls += `<circle cx="${x}" cy="${y}" r="1.25"/>`; }
  const emb = (body) => `<g transform="translate(29.4 28) scale(1.04)"><g transform="translate(-.8 -.8)" opacity=".9">${body("#300207")}</g><g transform="translate(.7 .7)" opacity=".7">${body("#e1616a")}</g>${body("#9a1822")}</g>`;
  const bird = (c) => `<path d="${LARK}" fill="${c}"/><path d="${LEGS}" fill="none" stroke="${c}" stroke-width="1.4" stroke-linecap="round"/>`;
  return `<svg class="bl-so-wax-svg" viewBox="0 0 120 120" aria-hidden="true">
<path d="${outer}" fill="#1c0204" opacity=".5" transform="translate(2.4 3.2)"/>
<path d="${lip}" fill="#4a050b"/><path d="${outer}" fill="url(#bl-wax)"/><path d="${outer}" fill="url(#bl-waxHi)"/>
<circle cx="60" cy="60" r="40.6" fill="none" stroke="url(#bl-waxRim)" stroke-width="6.4"/>
<circle cx="60" cy="60" r="37.4" fill="url(#bl-waxPit)"/><circle cx="60" cy="60" r="37.4" fill="none" stroke="#2a0206" stroke-width="1.4" opacity=".8"/>
<g fill="#b4313b" opacity=".85">${pearls}</g><g fill="#ff9a9f" opacity=".35" transform="translate(-.4 -.4)">${pearls}</g>
${emb(bird)}
<path d="M28 34C34 24 46 17.6 58 17" fill="none" stroke="#ffd0c8" stroke-width="1.8" stroke-linecap="round" opacity=".55"/>
</svg>`;
}
// 金色「已完成」印（120×120）：兩圈描金、一圈珠、上緣學會的德文名、正中三個字
function stampSvg() {
  if (hasObject("stamp")) return painted("stamp","bl-so-stamp-svg",120,120, `<g transform="translate(8 74)"><path d="M0 2Q52 -3 104 2L104 31Q52 25 0 31Z" fill="#792221" stroke="#ffd589" stroke-width="2"/><text x="52" y="22" text-anchor="middle" font-family="'Noto Serif TC',serif" font-size="18" font-weight="700" letter-spacing="2" fill="#ffedbd">已完成</text></g>`);
  let beads = ""; for (let i = 0; i < 48; i++) { const [x, y] = polar(60, 60, 43.6, (i / 48) * Math.PI * 2); beads += `<circle cx="${x}" cy="${y}" r=".9"/>`; }
  const word = (dx, dy, fill, op = 1) => `<text x="${60 + dx}" y="${69.4 + dy}" text-anchor="middle" font-family="'Shippori Mincho B1', 'Noto Serif TC', serif" font-weight="700" font-size="24" letter-spacing="2" fill="${fill}"${op < 1 ? ` opacity="${op}"` : ""}>已完成</text>`;
  return `<svg class="bl-so-stamp-svg" viewBox="0 0 120 120" aria-hidden="true">
<defs><path id="bl-stArc" d="M22 60A38 38 0 0 1 98 60"/><path id="bl-stArcB" d="M18 60A42 42 0 0 0 102 60"/></defs>
<circle cx="60" cy="60" r="55" fill="#fff6dc" opacity=".22"/>
<circle cx="60" cy="60" r="54" fill="none" stroke="url(#bl-giltA)" stroke-width="4.4"/>
<circle cx="60" cy="60" r="49.4" fill="none" stroke="url(#bl-giltLine)" stroke-width="1.1"/>
<g fill="url(#bl-giltA)">${beads}</g>
<circle cx="60" cy="60" r="38.6" fill="none" stroke="url(#bl-giltA)" stroke-width="1.6"/>
<text font-family="'Cormorant SC', 'Cormorant Garamond', serif" font-weight="600" font-size="8.6" letter-spacing="1.1" fill="url(#bl-giltA)"><textPath href="#bl-stArc" startOffset="50%" text-anchor="middle">LERCHENGESELLSCHAFT</textPath></text>
<text font-family="'Cormorant SC', 'Cormorant Garamond', serif" font-weight="600" font-size="8.6" letter-spacing="2.4" fill="url(#bl-giltA)" dy="6.4"><textPath href="#bl-stArcB" startOffset="50%" text-anchor="middle">WIEN</textPath></text>
<path d="M33 52H87M33 76H87" stroke="url(#bl-giltLine)" stroke-width=".9"/>
${word(0.8, 1, "#4a2a06", 0.55)}${word(-0.5, -0.6, "#fff6dc", 0.7)}${word(0, 0, "url(#bl-giltA)")}
<path d="M60 80.6L61 83.2L63.6 84L61 84.8L60 87.4L59 84.8L56.4 84L59 83.2Z M60 32.6L61 35.2L63.6 36L61 36.8L60 39.4L59 36.8L56.4 36L59 35.2Z" fill="url(#bl-giltA)"/>
</svg>`;
}
// 金笛秘印（160×64）：金橫笛（吹口、六個按孔、箍）、中間一個深紅緞帶結、笛尾細繩掛一枚金印
function fluteSvg() {
  if (hasObject("award")) return painted("award", "bl-so-flute-svg", 160, 64);
  let holes = "";
  [48, 56.4, 64.8, 92, 100.4, 108.8].forEach((x) => { holes += `<ellipse cx="${x}" cy="27.6" rx="1.7" ry="1.4" fill="#2a1704"/><ellipse cx="${x}" cy="27.6" rx="2.4" ry="2" fill="none" stroke="#fff3c8" stroke-opacity=".4" stroke-width=".5"/>`; });
  const band = (x) => `<rect x="${x}" y="22.2" width="3.6" height="10.8" rx="1.2" fill="url(#bl-giltA)"/><path d="M${x + 0.9} 23V32.2" stroke="#fff6dc" stroke-opacity=".6" stroke-width=".5"/>`;
  return `<svg class="bl-so-flute-svg" viewBox="0 0 160 64" aria-hidden="true">
<ellipse cx="80" cy="58" rx="62" ry="3.4" fill="#000" opacity=".28"/>
<g transform="rotate(-6 80 28)">
<rect x="8" y="23" width="144" height="9.4" rx="4.7" fill="#1c1003" opacity=".45" transform="translate(1 2.2)"/>
<rect x="8" y="23" width="144" height="9.4" rx="4.7" fill="url(#bl-brassV)"/>
<rect x="8" y="23" width="144" height="9.4" rx="4.7" fill="url(#bl-giltH)" opacity=".55"/>
<path d="M12 25.2H148" stroke="#fff6dc" stroke-opacity=".85" stroke-width="1" stroke-linecap="round"/>
<path d="M14 30.6H146" stroke="#4a2a06" stroke-opacity=".35" stroke-width=".7" stroke-linecap="round"/>
<rect x="8" y="23" width="144" height="9.4" rx="4.7" fill="none" stroke="#3b2306" stroke-opacity=".75" stroke-width=".6"/>
${band(30)}${band(76)}${band(124)}<rect x="6.8" y="22.2" width="5" height="11" rx="2" fill="url(#bl-giltA)"/><rect x="148.4" y="22.2" width="5" height="11" rx="2" fill="url(#bl-giltA)"/>
<ellipse cx="20" cy="27.6" rx="2.8" ry="1.7" fill="#2a1704"/>${holes}
<path d="M38 24.6C60 23.6 100 23.6 140 24.4" fill="none" stroke="#4a2a06" stroke-opacity=".3" stroke-width=".4" stroke-dasharray="1.2 1.6"/>
</g>
<path d="M78 30C74 37 69 43 64 50L68.6 51.4C72 45 75.6 39 79.6 32ZM83 30C88 36 93 41 99 47L95 49.4C90.6 43.4 86.4 37.6 82 31.6Z" fill="#7a1018"/>
<path d="M78 30C74 37 69 43 64 50M83 30C88 36 93 41 99 47" fill="none" stroke="#c0273a" stroke-width=".6" opacity=".7"/>
<path d="M80.4 28C74 21 64 18.6 62.4 23.6C61 28 70.4 31.4 80.4 29.6C90 31.4 99.6 28.6 98.6 24C97.4 18.8 87 21 80.4 28Z" fill="#8a1420" stroke="#4a050b" stroke-width=".6"/>
<path d="M66 23.4C70 22.6 75 24.4 78.6 27.4M95 23.2C91 22.6 86 24.4 82.2 27.4" fill="none" stroke="#e1616a" stroke-width=".7" opacity=".6"/>
<ellipse cx="80.4" cy="28.6" rx="3.2" ry="2.8" fill="#6e0b14" stroke="#3a0408" stroke-width=".5"/>
<path d="M146 30C147.6 36 147.6 41 146.4 45" fill="none" stroke="#8a5a14" stroke-width=".8"/>
<circle cx="146.4" cy="51.4" r="7.2" fill="#2a1805" opacity=".45" transform="translate(.6 1)"/>
<circle cx="146.4" cy="51.4" r="7.2" fill="url(#bl-gold)" stroke="#6f420c" stroke-width=".7"/>
<circle cx="146.4" cy="51.4" r="5.1" fill="none" stroke="#fff6dc" stroke-opacity=".6" stroke-width=".55"/>
<path d="M146.4 47.4L147.5 50.3L150.4 51.4L147.5 52.5L146.4 55.4L145.3 52.5L142.4 51.4L145.3 50.3Z" fill="#6f420c" opacity=".85"/>
</svg>`;
}
// 信紙四角的描金小花（28×28，左上那一個；其他三角用 CSS 翻）
const cornerSvg = painted("corner","bl-so-oil-corner",28,28) || `<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M3 25V9C3 5.6 5.6 3 9 3H25" fill="none" stroke="url(#bl-giltLine)" stroke-width="1.1"/><path d="M6.4 25V11C6.4 8.4 8.4 6.4 11 6.4H25" fill="none" stroke="#a8741f" stroke-width=".45" opacity=".8"/><path d="M9.4 9.4C12.6 9.8 14.6 12 14.4 15.4C11.6 15 9.6 12.8 9.4 9.4Z" fill="url(#bl-giltA)"/><circle cx="16.6" cy="9" r="1.1" fill="url(#bl-giltA)"/><circle cx="9" cy="16.6" r="1.1" fill="url(#bl-giltA)"/></svg>`;
// 署名底下的一筆花押
const flourishSvg = `<svg class="bl-so-flourish" viewBox="0 0 150 22" aria-hidden="true"><path d="M4 14C30 9 60 6 92 8C112 9.4 128 12 134 14.6C138 16.4 136 19.4 130 18C120 15.6 112 9 120 5.4C126 2.8 140 6 146 10" fill="none" stroke="#2b1d12" stroke-width="1.1" stroke-linecap="round" opacity=".82"/></svg>`;
// 信封（48×40）：未完成＝封口、紅火漆；已完成＝封口打開、信抽出一截、信上一枚金印
function sealIconSvg(done) {
  if (hasObject("letter")) return painted("letter","bl-so-letter-icon",48,40,done ? paintedImage("stamp",26,17,22,23) : "");
  const body = `<rect x="2.6" y="15.6" width="44" height="24" rx="1.4" fill="#2a1605" opacity=".45"/><rect x="2" y="14" width="44" height="24" rx="1.2" fill="url(#bl-env)" stroke="#7a5a2c" stroke-width=".6"/>`;
  const front = `<path d="M2.4 37.6L20.6 25.4M45.6 37.6L27.4 25.4" stroke="#7a5a2c" stroke-width=".55" opacity=".7"/><rect x="4" y="16" width="40" height="20" fill="none" stroke="url(#bl-giltLine)" stroke-width=".5"/>`;
  if (!done) return `<svg viewBox="0 0 48 40" aria-hidden="true">${body}${front}
<path d="M2.2 14.4L24 30L45.8 14.4" fill="url(#bl-envFlap)" stroke="#7a5a2c" stroke-width=".6" stroke-linejoin="round"/>
<path d="M2.2 14.4L24 30L45.8 14.4" fill="none" stroke="#fff6dc" stroke-width=".4" opacity=".55" transform="translate(0 -.8)"/>
<circle cx="24.4" cy="30.6" r="5.6" fill="#1c0204" opacity=".45"/><circle cx="24" cy="29.8" r="5.6" fill="url(#bl-wax)"/>
<circle cx="24" cy="29.8" r="4" fill="url(#bl-waxPit)"/><circle cx="24" cy="29.8" r="4" fill="none" stroke="#e1616a" stroke-width=".45" opacity=".6"/>
<path d="M21.6 30.8C22.4 28.8 24.6 27.6 26.6 28.4L25.4 29.4L26.8 30.4C25.2 31.6 23 31.8 21.6 30.8Z" fill="#9a1822" stroke="#300207" stroke-width=".3"/>
<path d="M20.6 27.2C21.6 25.8 23.2 25.2 24.6 25.4" fill="none" stroke="#ffc2b8" stroke-width=".6" stroke-linecap="round" opacity=".6"/></svg>`;
  return `<svg viewBox="0 0 48 40" aria-hidden="true">${body}
<path d="M2.2 14.4L24 1.6L45.8 14.4Z" fill="#e6d3a8" stroke="#7a5a2c" stroke-width=".6" stroke-linejoin="round"/>
<rect x="8" y="4" width="32" height="24" fill="#fbf4e2" stroke="#9a7a4a" stroke-width=".45"/>
<path d="M11.4 9.6H28M11.4 13H30.6M11.4 16.4H26" stroke="#3d2c1c" stroke-width=".55" stroke-linecap="round" opacity=".55"/>
<circle cx="33.4" cy="12.8" r="5" fill="#fff6dc" opacity=".35"/><circle cx="33.4" cy="12.8" r="4.4" fill="none" stroke="url(#bl-giltA)" stroke-width="1.3"/>
<circle cx="33.4" cy="12.8" r="2.6" fill="url(#bl-giltA)"/><path d="M33.4 10.8L33.9 12.3L35.4 12.8L33.9 13.3L33.4 14.8L32.9 13.3L31.4 12.8L32.9 12.3Z" fill="#6f420c" opacity=".8"/>
<path d="M2 14L24 28.6L46 14V38H2Z" fill="url(#bl-env)" stroke="#7a5a2c" stroke-width=".6" stroke-linejoin="round"/>
<path d="M2.4 14.4L24 28.6L45.6 14.4" fill="none" stroke="#fff6dc" stroke-width=".4" opacity=".6"/>${front}</svg>`;
}
const SEAL_DEFS = `<linearGradient id="bl-env" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7edd2"/><stop offset="1" stop-color="#e2cc9c"/></linearGradient>
<linearGradient id="bl-envFlap" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#efe0bb"/><stop offset="1" stop-color="#dcc391"/></linearGradient>`;

// 琥珀（140×120）：一塊不規則的蜜色、裡面模糊的古生靈影子（只有影子，看不出是誰）、氣泡、亮面
const AMBER_DEFS = `<radialGradient id="bl-amb" cx=".38" cy=".32" r=".78"><stop offset="0" stop-color="#fff4c4"/><stop offset=".22" stop-color="#ffd36e"/><stop offset=".55" stop-color="#eb9a2a"/><stop offset=".82" stop-color="#b25e0c"/><stop offset="1" stop-color="#6a2e04"/></radialGradient>
<radialGradient id="bl-ambGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffe2a0" stop-opacity=".95"/><stop offset=".35" stop-color="#f6b44c" stop-opacity=".45"/><stop offset=".7" stop-color="#e08a20" stop-opacity=".12"/><stop offset="1" stop-color="#e08a20" stop-opacity="0"/></radialGradient>
<filter id="bl-ambBlur" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="2.6"/></filter>
<linearGradient id="bl-walnut" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6e4220"/><stop offset=".45" stop-color="#4c2a11"/><stop offset="1" stop-color="#2c1606"/></linearGradient>
<linearGradient id="bl-walnutTop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a3416"/><stop offset="1" stop-color="#8e5d2e"/></linearGradient>
<linearGradient id="bl-manila" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#efe0b8"/><stop offset="1" stop-color="#d6bd86"/></linearGradient>`;
function amberSvg() {
  if (hasObject("amber")) return `<svg class="bl-so-amber-svg" viewBox="0 0 140 120" aria-hidden="true">${paintedImage("case",0,73,140,47)}${paintedImage("amber",17,0,106,95)}</svg>`;
  const outer = blobPath(70, 60, 45, 9, 6.4, 5), inner = blobPath(68, 56, 28, 8, 5, 9);
  let bubbles = ""; [[50, 74, 2.2], [88, 44, 1.6], [92, 76, 2.6], [60, 40, 1.2], [80, 86, 1.4], [44, 56, 1.1]].forEach(([x, y, r]) => { bubbles += `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff6d8" fill-opacity=".18" stroke="#fff6d8" stroke-opacity=".7" stroke-width=".5"/><circle cx="${f1(x - r * 0.35)}" cy="${f1(y - r * 0.35)}" r="${f1(r * 0.3)}" fill="#fff"/>`; });
  return `<svg class="bl-so-amber-svg" viewBox="0 0 140 120" aria-hidden="true">
<path d="${outer}" fill="#3a1602" opacity=".38" transform="translate(2.4 4.4)"/>
<path d="${outer}" fill="url(#bl-amb)"/>
<path d="${inner}" fill="#ffe9a8" opacity=".22"/>
<g filter="url(#bl-ambBlur)" fill="#4a1c02" opacity=".55">
<ellipse cx="69" cy="63" rx="3.4" ry="17" transform="rotate(-24 69 63)"/>
<ellipse cx="59" cy="52" rx="13.6" ry="4.2" transform="rotate(-38 59 52)"/><ellipse cx="80" cy="56" rx="13.6" ry="4.2" transform="rotate(12 80 56)"/>
<ellipse cx="57" cy="61" rx="11" ry="3.6" transform="rotate(-8 57 61)"/><ellipse cx="80" cy="66" rx="11" ry="3.6" transform="rotate(34 80 66)"/>
<circle cx="76" cy="46" r="3.6"/><path d="M63 78C60 84 58 88 54 92" stroke="#4a1c02" stroke-width="2" fill="none"/>
</g>
${bubbles}
<path d="${outer}" fill="none" stroke="#5a2202" stroke-opacity=".55" stroke-width="1.1"/>
<path d="M38 46C43 32 56 22 72 20" fill="none" stroke="#fffbe6" stroke-width="3.2" stroke-linecap="round" opacity=".55"/>
<ellipse cx="47" cy="38" rx="7.4" ry="3.2" fill="#fffbe6" opacity=".6" transform="rotate(-38 47 38)"/>
<path d="M98 82C94 92 84 99 72 101" fill="none" stroke="#ffd98a" stroke-width="1.6" stroke-linecap="round" opacity=".45"/>
</svg>`;
}
// 學會的木盒（寬 230）：裡面（天鵝絨）、正面（胡桃木、銅包角、銅牌）、蓋子、行李籤、綁繩
function grain(w, y0, y1, k) {
  let d = ""; for (let i = 0; i < k; i++) { const y = y0 + ((i + 0.5) * (y1 - y0)) / k, a = 1.4 + (i % 3) * 0.6; d += `M12 ${f1(y)}C${f1(w * 0.3)} ${f1(y - a)} ${f1(w * 0.6)} ${f1(y + a)} ${w - 12} ${f1(y - a * 0.4)}`; }
  return `<path d="${d}" fill="none" stroke="#1e0f04" stroke-width=".7" opacity=".35"/>`;
}
const corner = (x, y, sx, sy) => `<path d="M${x} ${y}h${sx * 16}v${sy * 4}h${-sx * 12}v${sy * 12}h${-sx * 4}Z" fill="url(#bl-brassV)" stroke="#3b2306" stroke-width=".5"/><circle cx="${x + sx * 2.6}" cy="${y + sy * 2.6}" r="1" fill="#3b2306" opacity=".7"/>`;
const crateBackSvg = painted("wood","bl-so-oil-back",230,44) || `<svg viewBox="0 0 230 44" aria-hidden="true"><path d="M22 6H208L220 40H10Z" fill="url(#bl-walnutTop)" stroke="#1e0f04" stroke-width=".6"/><path d="M30 10H200L209 37H21Z" fill="url(#bl-velvet)"/><path d="M30 10H200L209 37H21Z" fill="none" stroke="#120602" stroke-opacity=".75"/><path d="M31 11H199" stroke="#000" stroke-opacity=".5" stroke-width="2"/></svg>`;
const crateFrontSvg = painted("crate","bl-so-oil-crate",230,112) || `<svg viewBox="0 0 230 112" aria-hidden="true">
<ellipse cx="115" cy="108" rx="112" ry="4" fill="#000" opacity=".4"/>
<rect x="10" y="2" width="210" height="100" fill="url(#bl-walnut)"/>${grain(230, 6, 98, 9)}
<path d="M10 2.6H220" stroke="#d4a868" stroke-width=".9" opacity=".5"/><path d="M10 101.4H220" stroke="#0e0602" stroke-width="1.2" opacity=".7"/>
${corner(10, 2, 1, 1)}${corner(220, 2, -1, 1)}${corner(10, 102, 1, -1)}${corner(220, 102, -1, -1)}
<rect x="60" y="34" width="110" height="34" rx="2" fill="#120804" opacity=".5" transform="translate(1 1.6)"/>
<rect x="60" y="34" width="110" height="34" rx="2" fill="url(#bl-brassV)"/><rect x="60" y="34" width="110" height="34" rx="2" fill="url(#bl-brassB)" opacity=".45"/>
<rect x="60.6" y="34.6" width="108.8" height="32.8" rx="1.6" fill="none" stroke="url(#bl-bevel)" stroke-width="1"/>
<rect x="64" y="38" width="102" height="26" fill="none" stroke="#3b2306" stroke-opacity=".55" stroke-width=".5"/>
<text x="115" y="55.6" text-anchor="middle" font-family="'Shippori Mincho B1', 'Noto Serif TC', serif" font-weight="700" font-size="12.5" letter-spacing="2.4" fill="#fff3c8" opacity=".5">百靈博物學會</text>
<text x="115" y="55" text-anchor="middle" font-family="'Shippori Mincho B1', 'Noto Serif TC', serif" font-weight="700" font-size="12.5" letter-spacing="2.4" fill="#33200a">百靈博物學會</text>
<circle cx="115" cy="82" r="3" fill="url(#bl-brassV)" stroke="#3b2306" stroke-width=".5"/><path d="M115 81.4V86" stroke="#1e0f04" stroke-width="1.1" stroke-linecap="round"/>
</svg>`;
const lidSvg = painted("lid","bl-so-oil-lid",230,48) || `<svg viewBox="0 0 230 48" aria-hidden="true">
<path d="M22 8H208L220 30H10Z" fill="url(#bl-walnutTop)" stroke="#1e0f04" stroke-width=".6"/>
<path d="M30 12C80 10 150 10 200 12" fill="none" stroke="#2a1606" stroke-width=".6" opacity=".4"/><path d="M24 20C80 18 150 18 206 20" fill="none" stroke="#2a1606" stroke-width=".6" opacity=".35"/>
<ellipse cx="115" cy="19" rx="30" ry="7.4" fill="none" stroke="url(#bl-giltLine)" stroke-width="1"/><ellipse cx="115" cy="19" rx="26" ry="5.6" fill="none" stroke="#a8741f" stroke-width=".4"/>
<g transform="translate(103.4 11.6) scale(.4 .25)">${larkInk("#c8902c", "#fff6dc")}</g>
<rect x="10" y="30" width="210" height="13" fill="url(#bl-walnut)"/><path d="M10 30.5H220" stroke="#d4a868" stroke-width=".8" opacity=".55"/>
${corner(10, 30, 1, 1).replace(/v[\d.]+h/, "v4h")}${corner(220, 30, -1, 1).replace(/v[\d.]+h/, "v4h")}
<rect x="106" y="38" width="18" height="8" rx="1" fill="url(#bl-brassV)" stroke="#3b2306" stroke-width=".5"/>
</svg>`;
const tagSvg = painted("tag","bl-so-oil-tag",92,58) || `<svg viewBox="0 0 92 58" aria-hidden="true">
<path d="M14 4H86L90 8V50L86 54H14L2 29Z" fill="#1e0f04" opacity=".35" transform="translate(1.4 2)"/>
<path d="M14 4H86L90 8V50L86 54H14L2 29Z" fill="url(#bl-manila)" stroke="#8a6a3a" stroke-width=".6"/>
<circle cx="13" cy="29" r="3.2" fill="#3a2410"/><circle cx="13" cy="29" r="4.6" fill="none" stroke="#a8741f" stroke-width="1.2"/>
<text x="46" y="29" text-anchor="middle" font-family="'Cormorant SC', 'Cormorant Garamond', serif" font-weight="700" font-size="15" letter-spacing="2.4" fill="#2a1d10">WIEN</text>
<path d="M26 36H66M26 42H58" stroke="#2a1d10" stroke-width=".6" opacity=".45"/>
<g transform="rotate(-14 72 38)" fill="none" stroke="#7d2a32" opacity=".85"><circle cx="72" cy="38" r="12" stroke-width="1.4"/><circle cx="72" cy="38" r="9.4" stroke-width=".5"/><path d="M58 34H86M58 42H86" stroke-width=".7"/></g>
</svg>`;
const twineSvg = `<svg viewBox="0 0 230 160" aria-hidden="true"><g fill="none" stroke-linecap="round"><path d="M115 6V156M10 84H220" stroke="#6e5230" stroke-width="2.6"/><path d="M115 6V156M10 84H220" stroke="#c9a46a" stroke-width="1.6" stroke-dasharray="2.4 1.2"/>
<path d="M115 20C104 8 92 10 96 18C99 24 110 22 115 20C120 22 131 24 134 18C138 10 126 8 115 20Z" stroke="#6e5230" stroke-width="2.2"/><path d="M115 20C104 8 92 10 96 18C99 24 110 22 115 20C120 22 131 24 134 18C138 10 126 8 115 20Z" stroke="#c9a46a" stroke-width="1.2"/>
<path d="M115 20L106 34M115 20L125 33" stroke="#6e5230" stroke-width="2"/><path d="M115 20L106 34M115 20L125 33" stroke="#c9a46a" stroke-width="1.1"/></g></svg>`;
const raysSvg = (() => { let d = ""; for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2, b = a + (i % 2 ? 0.035 : 0.055); d += `M100 100L${f1(100 + 100 * Math.cos(a))} ${f1(100 + 100 * Math.sin(a))}L${f1(100 + 100 * Math.cos(b))} ${f1(100 + 100 * Math.sin(b))}Z`; } return `<svg viewBox="0 0 200 200" aria-hidden="true"><defs><radialGradient id="bl-rayF" cx=".5" cy=".5" r=".5"><stop offset=".12" stop-color="#ffe6a8" stop-opacity=".34"/><stop offset="1" stop-color="#ffe6a8" stop-opacity="0"/></radialGradient></defs><path d="${d}" fill="url(#bl-rayF)"/></svg>`; })();
const glowSvg = `<svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="100" fill="url(#bl-ambGlow)"/></svg>`;
// 金色小星（迸出來的金屑）
const sparkSvg = painted("star","bl-so-oil-star",20,20) || `<svg viewBox="-10 -10 20 20" aria-hidden="true"><path d="M0 -9L1.6 -1.6L9 0L1.6 1.6L0 9L-1.6 1.6L-9 0L-1.6 -1.6Z" fill="#fff1c4"/><circle r="2.2" fill="#fffaf0"/></svg>`;

// ——— 委託信 ———
function letterData(f) {
  const L = { ...G.letter() };
  if (f && f.text) { L.text = f.text; if (f.week) L.week = f.week; }
  return L;
}
// 署名：信文提到哪一位祕書，就由另一位署名；都沒提到就照週次輪（編輯部自訂）
function signer(L) {
  const secs = (L.society?.secretaries || []).map((s) => { const m = /^(\S+)\s+(.+)$/.exec(s); const zh = m ? m[1] : s; return { zh, short: zh.replace(/(小姐|博士|先生|女士|教授)$/, ""), de: m ? m[2] : "" }; });
  if (!secs.length) return null;
  const others = secs.filter((s) => !L.text.includes(s.short));
  return others.length === 1 ? others[0] : secs[(Math.max(1, L.week) - 1) % secs.length];
}
// 信上的日期＝這一週的第一天（照 world.js letterWeek：一年從 1/1 起每 7 天一週）
function weekStart(L) {
  const y = +String(L.key || "").slice(0, 4) || new Date().getFullYear();
  const d = new Date(Date.UTC(y, 0, 1 + (Math.max(1, L.week) - 1) * 7));
  return [d.getUTCMonth() + 1, d.getUTCDate()];
}
function letterHtml(L, done) {
  const sg = signer(L), [m, d] = weekStart(L), so = L.society || {};
  const corners = ["tl", "tr", "bl", "br"].map((k) => `<i class="bl-so-corner is-${k}">${cornerSvg}</i>`).join("");
  return `<div class="bl-so-scroll">
<article class="bl-so-paper${done ? " is-done" : ""}" aria-label="學會的委託信">
  ${corners}
  <header class="bl-so-head">
    <span class="bl-so-emblem">${emblemSvg()}</span>
    <h2 class="bl-so-zh">${esc(so.zh)}</h2>
    <p class="bl-so-de">${esc(so.de)}</p>
    <div class="bl-so-rule"></div>
  </header>
  <p class="bl-so-date">維也納，${cn(m)}月${cn(d)}日</p>
  <p class="bl-so-to">親愛的台中會友：</p>
  <p class="bl-so-text">${tail(L.text)}</p>
  <p class="bl-so-bless"><span class="bl-so-b1">敬祝</span><span class="bl-so-b2">${BLESS[L.season] || "時安"}</span></p>
  <div class="bl-so-sign">${sg ? `<p class="bl-so-signzh">學會祕書　${esc(sg.short)}　謹啟</p><p class="bl-so-signde">${esc(sg.de)}</p>${flourishSvg}` : ""}<span class="bl-so-stamp">${stampSvg()}<span class="bl-so-shine is-round"><i></i></span></span></div>
  <div class="bl-so-foot"><span class="bl-so-ribbon"></span><span class="bl-so-wax">${waxSvg()}</span><span class="bl-so-flute">${fluteSvg()}</span></div>
</article>
</div>
<button type="button" class="bl-so-x" aria-label="關閉">${closeSvg}</button>`;
}

// 信：攤開、讀、關。done＝蓋了金印、附上金笛；animDone＝演「完成那一刻」
async function showLetter(f, animDone) {
  await G.ready();
  const L = letterData(f);
  const S = session("letter");
  const done = !animDone && !!L.done;
  S.root.innerHTML = `${defs(S.n)}<div class="bl-so-dim"></div>${rid(letterHtml(L, done), S.n)}`;
  await Promise.all([css(), letterFonts(L)]);
  if (S.dead) return;
  const paper = S.$(".bl-so-paper"), dim = S.$(".bl-so-dim"), x = S.$(".bl-so-x");
  paper.style.opacity = "0"; dim.style.opacity = "0"; x.style.opacity = "0";
  document.body.append(S.root);
  fitDe(S.root);
  let closing = null;
  const close = () => {
    if (closing) return closing;
    closing = (async () => {
      S.halt = true; // 完成那一刻還在演：停在這裡
      S.skip(); S.unfast();
      await Promise.all([
        S.play(paper, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(26px) scale(.98)" }], { duration: 240, easing: "ease-in" }),
        S.play(dim, [{ opacity: 1 }, { opacity: 0 }], { duration: 260 }),
        S.play(x, [{ opacity: 1 }, { opacity: 0 }], { duration: 160 }),
      ]);
      S.end();
    })();
    return closing;
  };
  // 關：右上銅鈕、信紙外面；信紙上點不關（讀信、捲動）
  S.on(S.root, "click", (e) => {
    const t = e.target;
    if (!(t instanceof Element)) return;
    if (t.closest(".bl-so-x") || !t.closest(".bl-so-paper")) close();
  });
  S.on(window, "keydown", (e) => { if (e.key === "Escape") close(); });
  const opening = Promise.all([
    S.play(dim, [{ opacity: 0 }, { opacity: 1 }], { duration: 280 }),
    S.play(paper, [{ opacity: 0, transform: "translateY(38px) rotate(-1.4deg) scale(.96)" }, { opacity: 1, transform: "none" }], { duration: 560, easing: "cubic-bezier(.2,.8,.3,1)" }),
    S.play(x, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 200 }),
  ]);
  if (animDone) {
    await opening;
    const sparks = S.halt ? [] : makeSparks(S, paper); // 金屑趁信攤開後這段靜的時候先擺好（透明），印落下時只動 transform／opacity
    if (!S.halt) await S.wait(520);
    if (!S.halt) await stampDown(S, paper, sparks);
    syncSeals(true);
  }
  await S.ended; // 關掉才 resolve
}
// 信上用到的字：手寫字（只抓這封信的字）、學會名、金印上的字。list＝[[CSS 字型, 字], …]（字型、字級照 society.css 與圖上的字）
const handText = (L, sg) => `親愛的台中會友：維也納，${L.text}敬祝${BLESS[L.season] || "時安"}學會祕書謹啟${sg ? sg.short + sg.de : ""}${"〇一二三四五六七八九十月日"}`;
function letterList(L) {
  const sg = signer(L), so = L.society || {}, hand = `17px ${HAND}, "Kaiti TC", serif`;
  return [[hand, handText(L, sg)], [`16px ${HAND}, "Kaiti TC", serif`, handText(L, sg)], ["27px 'Pinyon Script', cursive", sg ? sg.de : ""],
    ["700 20px 'Shippori Mincho B1', 'Noto Serif TC', serif", so.zh || ""], ["700 18px 'Shippori Mincho B1', 'Noto Serif TC', serif", "已完成"],
    ["600 13px 'Cormorant SC', 'Cormorant Garamond', serif", so.de || ""], ["600 6.5px 'Cormorant SC', 'Cormorant Garamond', serif", "LERCHENGESELLSCHAFTWIEN"]];
}
function letterFonts(L) { return Promise.all([handFont(handText(L, signer(L))), fontLoad(letterList(L).slice(3))]); }
// 琥珀那段畫上去的字：木盒銅牌、行李籤
const AMBER_TEXT = [["700 12.5px 'Shippori Mincho B1', 'Noto Serif TC', serif", "百靈博物學會"], ["700 15px 'Cormorant SC', 'Cormorant Garamond', serif", "WIEN"]];
const amberFonts = () => fontLoad(AMBER_TEXT);
function fontLoad(list) {
  const fs = typeof document !== "undefined" ? document.fonts : null;
  if (!fs || typeof fs.load !== "function") return Promise.resolve();
  return Promise.all(list.map(([f, t]) => fs.load(f, t).catch(() => null)));
}
// 先備字（meet.js 在收到卡停著的時候叫，box＝遭遇頁的根）：信、琥珀一出來那一下，WebKit 才第一次載、第一次拿那幾個網路字型畫字，
// 量到停 100～500 ms（三、11 順手員）。這裡先載好，再在 box 最底下（桌面整塊蓋住、看不到）用同樣字型、字級把字畫一遍（meet.js paintFonts）
export function warmUp(evs, box) {
  const list = Array.isArray(evs) ? evs : [];
  const jobs = [css()], paint = [];
  try {
    const lt = list.find((e) => e && e.t === "letter_done");
    if (lt) jobs.push(G.ready().then(() => { const L = letterData(lt); paint.push(...letterList(L)); return letterFonts(L); }));
    if (list.some((e) => e && e.t === "amber_found")) { paint.push(...AMBER_TEXT); jobs.push(amberFonts()); }
  } catch { /* ignore */ }
  return Promise.all(jobs).then(() => {
    if (!box || !box.isConnected || !paint.length) return;
    const w = document.createElement("div");
    w.className = "bl-so-fontwarm"; w.setAttribute("aria-hidden", "true");
    w.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;overflow:hidden;pointer-events:none;color:#1c1108;white-space:nowrap;line-height:1.3";
    for (const [font, t] of paint) { if (!t) continue; const sp = document.createElement("span"); sp.style.cssText = "display:block"; sp.style.font = font; sp.textContent = [...new Set(t)].join(""); w.append(sp); }
    box.prepend(w);
  }).catch(() => null);
}
// 德文學會名放不下一行就縮（最小 11 px；裝飾字）
function fitDe(root) {
  const de = root.querySelector(".bl-so-de"), head = root.querySelector(".bl-so-head");
  if (!de || !head) return;
  let fz = 13; de.style.fontSize = `${fz}px`;
  while (fz > 11 && de.scrollWidth > head.clientWidth + 0.5) { fz -= 0.25; de.style.fontSize = `${fz}px`; }
}
// 金屑 12 粒（印的中心，信紙座標；用 offset 算，信紙在動畫裡也一樣）。三、11 順手員：原本在印落下那一格才建，WebKit 那一格多停
function makeSparks(S, paper) {
  const st = S.$(".bl-so-stamp");
  if (!st) return [];
  let x = st.offsetWidth / 2, y = st.offsetHeight / 2;
  for (let e = st; e && e !== paper; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
  const out = [];
  for (let i = 0; i < 12; i++) {
    const s = document.createElement("span"); s.className = "bl-so-spark"; s.innerHTML = sparkSvg;
    s.style.left = `${f1(x - 7)}px`; s.style.top = `${f1(y - 7)}px`; s.style.opacity = "0";
    paper.append(s); out.push(s);
  }
  return out;
}
// 完成那一刻：金印從上面壓下來、信紙一震、金屑迸開、金光流過印面；接著金笛送到信尾
async function stampDown(S, paper, sparks) {
  const st = S.$(".bl-so-stamp"), fl = S.$(".bl-so-flute");
  await S.play(st, [
    { opacity: 0, transform: "translate(10px,-40px) scale(2.1) rotate(-34deg)" },
    { opacity: 1, transform: "translate(0,0) scale(.93) rotate(-12deg)", offset: 0.72 },
    { opacity: 1, transform: "translate(0,0) scale(1) rotate(-14deg)" },
  ], { duration: 560, easing: "cubic-bezier(.5,0,.75,.4)" });
  if (S.halt) return;
  S.play(paper, [{ transform: "none" }, { transform: "translateY(3px) scale(.994)" }, { transform: "none" }], { duration: 230, easing: "ease-out" });
  // 金屑：從印的中心迸出去（makeSparks 先擺好的那 12 粒）
  for (let i = 0; i < sparks.length; i++) {
    const s = sparks[i];
    const a = (i / 12) * Math.PI * 2 + 0.3, r = 52 + (i % 3) * 16, k = 0.6 + (i % 4) * 0.18;
    S.play(s, [{ opacity: 1, transform: "translate(0,0) scale(.4)" }, { opacity: 0, transform: `translate(${f1(Math.cos(a) * r)}px,${f1(Math.sin(a) * r)}px) scale(${f1(k)}) rotate(90deg)` }], { duration: 760, easing: "cubic-bezier(.15,.7,.3,1)" });
  }
  S.play(st.querySelector(".bl-so-shine i"), [{ transform: "translateX(-130%)" }, { transform: "translateX(130%)" }], { duration: 900, delay: 120, easing: "ease-in-out" });
  await S.wait(700); // 金屑演完是透明的，留在信紙上到信關掉一起拆（當下拆掉 WebKit 要重畫信紙）
  if (S.halt) return;
  // 金笛：從信尾外面滑進來
  await S.play(fl, [{ opacity: 0, transform: "translate(-46px,34px) rotate(-26deg)" }, { opacity: 1, transform: "translate(0,0) rotate(0deg)" }], { duration: 760, easing: "cubic-bezier(.2,.8,.3,1)" });
  paper.classList.add("is-done");
  st.style.opacity = ""; st.style.transform = ""; fl.style.opacity = ""; fl.style.transform = ""; // 交給 .is-done 的最後樣子
}

let letterP = null;
export function openLetter() {
  if (letterP) return letterP;
  letterP = enqueue(() => showLetter(null, false)).finally(() => { letterP = null; });
  return letterP;
}
export function playLetterDone(f) {
  return enqueue(() => showLetter(f || null, true));
}

// ——— 觀測鏡上的小信封 ———
function sealDone() { try { return !!G.letter().done; } catch { return false; } }
function drawSeal(el, done, fresh) {
  if (el.dataset.done === String(done) && !fresh) return;
  el.dataset.done = String(done);
  el.classList.toggle("is-done", done);
  el.setAttribute("aria-label", done ? "學會的委託信，已完成" : "學會的委託信");
  const n = ++N;
  el.innerHTML = rid(`<svg class="bl-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>${SEAL_DEFS}${defsSvg().match(/<(linear|radial)Gradient id="bl-(giltA|giltLine|wax|waxPit)"[\s\S]*?<\/\1Gradient>/g)?.join("") || ""}</defs></svg>${sealIconSvg(done)}<i class="bl-so-sealglow"></i>`, n);
  if (fresh && done && !RM) {
    const g = el.querySelector(".bl-so-sealglow");
    try { const a = g.animate([{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], { duration: 1600, easing: "ease-out" }); a.finished.then(() => a.cancel(), () => {}); } catch { /* ignore */ }
  }
}
function syncSeals(fresh) {
  if (typeof document === "undefined") return;
  const d = sealDone();
  document.querySelectorAll(".bl-so-seal").forEach((el) => drawSeal(el, d, fresh && d));
}
if (typeof window !== "undefined") window.addEventListener("bl:clock", () => setTimeout(() => syncSeals(false), 0));
export function letterSeal() {
  css();
  const el = document.createElement("span");
  el.className = "bl-so-seal";
  el.setAttribute("role", "button");
  el.tabIndex = 0;
  let ok = false;
  try { ok = !!G.status().ready; } catch { /* ignore */ }
  drawSeal(el, ok ? sealDone() : false);
  if (!ok) G.ready().then(() => drawSeal(el, sealDone())).catch(() => {});
  return el;
}

// ——— 琥珀 ———
// 舞台：402×520，擺在頁頂銅鈕下面到播放列上面的正中；窄或矮的手機整塊等比縮
const STAGE_W = 402, STAGE_H = 520;
function stageHtml(inner) {
  return `<div class="bl-so-dim is-warm"></div><i class="bl-so-probe"></i><div class="bl-so-stage">${inner}</div><button type="button" class="bl-so-x" aria-label="關閉">${closeSvg}</button>`;
}
function fitStage(S) {
  // 頁頂銅鈕下面到播放列上面：.bl-so-probe 的上下緣（CSS 裡帶 safe-area）
  const st = S.$(".bl-so-stage"), pr = S.$(".bl-so-probe").getBoundingClientRect();
  const W = S.root.clientWidth || innerWidth, top = pr.top, avail = Math.max(200, pr.height);
  const k = Math.min(1, W / STAGE_W, avail / STAGE_H);
  st.style.transform = `translate(${f1((W - STAGE_W * k) / 2)}px,${f1(top + (avail - STAGE_H * k) / 2)}px)${k < 1 ? ` scale(${f1(k * 1000) / 1000})` : ""}`;
}
const crateParts = (S) => ["back", "front", "lid", "tag", "twine"].map((k) => S.$(`.bl-so-c${k}`));
const crateHtml = (lump) => `<div class="bl-so-cback">${crateBackSvg}</div>${lump}<div class="bl-so-cfront">${crateFrontSvg}</div><div class="bl-so-clid">${lidSvg}</div><div class="bl-so-ctwine">${twineSvg}</div><div class="bl-so-ctag">${tagSvg}</div>`;
function moveAll(S, els, kf, opt) { return Promise.all(els.filter(Boolean).map((el) => S.play(el, kf, opt))); }

// 撿到琥珀：發光的一塊（影子在裡面）→ 學會的木盒升上來 → 放進去、蓋上、綁繩、貼籤 → 寄走。點一下快轉。
async function amberFound() {
  await G.ready().catch(() => {});
  const S = session("amber");
  S.root.innerHTML = `${defs(S.n, AMBER_DEFS)}${rid(stageHtml(`<div class="bl-so-rays">${raysSvg}</div><div class="bl-so-glow">${glowSvg}</div>${crateHtml(`<div class="bl-so-lump">${amberSvg()}</div>`)}`), S.n)}`;
  await Promise.all([css(), Promise.race([amberFonts(), new Promise((r) => setTimeout(r, 1200))])]);
  const dim = S.$(".bl-so-dim"), x = S.$(".bl-so-x"), lump = S.$(".bl-so-lump"), glow = S.$(".bl-so-glow"), rays = S.$(".bl-so-rays");
  const [back, front, lid, tag, twine] = crateParts(S), crate = [back, front, lid, tag, twine];
  for (const el of [dim, x, lump, glow, rays, ...crate]) el.style.opacity = "0";
  lid.style.transform = "translate(0,-96px) rotate(-6deg)";
  document.body.append(S.root);
  fitStage(S);
  S.on(window, "resize", () => fitStage(S));
  S.on(S.root, "click", () => S.skip());
  // 1. 琥珀浮現、發光
  S.play(dim, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
  S.play(x, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 200 });
  S.play(rays, [{ opacity: 0, transform: "rotate(0deg) scale(.7)" }, { opacity: 0.85, transform: "rotate(14deg) scale(1)" }], { duration: 1500, easing: "ease-out" });
  S.play(glow, [{ opacity: 0, transform: "scale(.5)" }, { opacity: 1, transform: "scale(1)" }], { duration: 900, easing: "ease-out" });
  await S.play(lump, [{ opacity: 0, transform: "translateY(36px) scale(.42) rotate(-10deg)" }, { opacity: 1, transform: "translateY(0) scale(1) rotate(0deg)" }], { duration: 820, easing: "cubic-bezier(.2,.8,.3,1)" });
  S.loop(glow, [{ opacity: 1 }, { opacity: 0.62 }, { opacity: 1 }], { duration: 1400, easing: "ease-in-out" });
  await S.wait(1100);
  // 2. 學會的木盒從下面升上來（蓋子先懸在上面）
  const rise = [{ opacity: 0, transform: "translateY(180px)" }, { opacity: 1, transform: "translateY(0)" }];
  await Promise.all([
    moveAll(S, [back, front], rise, { duration: 620, easing: "cubic-bezier(.2,.8,.3,1)" }),
    S.play(lid, [{ opacity: 0, transform: "translate(0,84px) rotate(-6deg)" }, { opacity: 1, transform: "translate(0,-96px) rotate(-6deg)" }], { duration: 620, easing: "cubic-bezier(.2,.8,.3,1)" }),
    S.play(rays, [{ opacity: 0.85 }, { opacity: 0.3 }], { duration: 620 }),
  ]);
  await S.wait(240);
  // 3. 琥珀放進盒子、光收進去、蓋上
  await Promise.all([
    S.play(lump, [{ transform: "translateY(0) scale(1)" }, { transform: "translateY(158px) scale(.6)" }], { duration: 720, easing: "cubic-bezier(.45,0,.4,1)" }),
    S.play(glow, [{ opacity: 1, transform: "translateY(0) scale(1)" }, { opacity: 0.5, transform: "translateY(150px) scale(.55)" }], { duration: 720, easing: "cubic-bezier(.45,0,.4,1)" }),
    S.play(rays, [{ opacity: 0.3 }, { opacity: 0 }], { duration: 600 }),
  ]);
  await S.play(lid, [{ transform: "translate(0,-96px) rotate(-6deg)" }, { transform: "translate(0,0) rotate(0deg)" }], { duration: 440, easing: "cubic-bezier(.55,0,.8,.45)" });
  lump.style.opacity = "0";
  S.play(glow, [{ opacity: 0.5 }, { opacity: 0 }], { duration: 300 });
  await moveAll(S, [back, front, lid], [{ transform: "translateY(0)" }, { transform: "translateY(3px)" }, { transform: "translateY(0)" }], { duration: 180, easing: "ease-out" });
  // 4. 綁繩、貼行李籤（郵戳 WIEN）
  await S.play(twine, [{ opacity: 0, transform: "scale(1.06)" }, { opacity: 1, transform: "scale(1)" }], { duration: 360, easing: "ease-out" });
  await S.play(tag, [{ opacity: 0, transform: "translate(18px,-10px) rotate(22deg)" }, { opacity: 1, transform: "translate(0,0) rotate(8deg)" }], { duration: 420, easing: "cubic-bezier(.2,.8,.3,1)" });
  await S.wait(700);
  // 5. 寄走
  await Promise.all([
    moveAll(S, crate, [{ opacity: 1, transform: "translate(0,0) rotate(0deg)" }, { opacity: 0, transform: "translate(440px,-30px) rotate(7deg)" }], { duration: 820, easing: "cubic-bezier(.5,0,.8,.5)" }),
  ]);
  await Promise.all([S.play(dim, [{ opacity: 1 }, { opacity: 0 }], { duration: S.fast ? 1 : 280 }), S.play(x, [{ opacity: 1 }, { opacity: 0 }], { duration: S.fast ? 1 : 200 })]);
  S.end();
}
export function playAmberFound(f) { void f; return enqueue(() => amberFound()); }

// 學會寄回來：木盒滑進來、解繩、掀蓋、光、古生靈從盒裡升起來、名字。一隻一隻，點一下換下一隻；最後一隻點了才關。
async function amberRevived(list) {
  const inds = (Array.isArray(list) ? list : []).filter((x) => x && x.id);
  if (!inds.length) return;
  await G.ready();
  const S = session("revive");
  S.root.innerHTML = `${defs(S.n, AMBER_DEFS)}${rid(stageHtml(`<div class="bl-so-rays">${raysSvg}</div><div class="bl-so-glow">${glowSvg}</div>${crateHtml('<div class="bl-so-halo"></div><div class="bl-so-fig"></div>')}<div class="bl-so-name"></div>`), S.n)}`;
  // 圖先備好（art.js；沒有自己圖的種是中性空位）
  const figs = await Promise.all(inds.map(async (ind) => {
    const sp = G.species(ind.id) || { zh: ind.id };
    let el = null;
    try {
      const A = await artInfo(ind.id);
      if (A) { el = artEl(A, { view: ind.shiny ? "plate" : "engraving", shiny: ind.shiny || undefined, form: ind.shiny ? undefined : ind.form || undefined, alt: sp.zh }); await decodeEl(el, { timeout: 3000 }); }
    } catch { el = null; }
    return { ind, sp, el };
  }));
  await css();
  if (S.dead) return;
  const dim = S.$(".bl-so-dim"), x = S.$(".bl-so-x"), glow = S.$(".bl-so-glow"), rays = S.$(".bl-so-rays"), fig = S.$(".bl-so-fig"), name = S.$(".bl-so-name"), halo = S.$(".bl-so-halo");
  const [back, front, lid, tag, twine] = crateParts(S), crate = [back, front, lid, tag, twine];
  for (const el of [dim, x, glow, rays, fig, name, halo, ...crate]) el.style.opacity = "0";
  tag.style.transform = "rotate(8deg)";
  document.body.append(S.root);
  fitStage(S);
  S.on(window, "resize", () => fitStage(S));
  let closing = false;
  S.on(S.root, "click", (e) => {
    if (e.target instanceof Element && e.target.closest(".bl-so-x")) { closing = true; S.skip(); S.tapped(); return; }
    if (!S.tapped()) S.skip();
  });
  // 1. 木盒（綁著繩、貼著維也納的籤）從左邊滑進來
  S.play(dim, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
  S.play(x, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 200 });
  const slide = { duration: 820, easing: "cubic-bezier(.2,.8,.3,1)" };
  await Promise.all([
    moveAll(S, [back, front, lid, twine], [{ opacity: 0, transform: "translate(-440px,-24px) rotate(-7deg)" }, { opacity: 1, transform: "translate(0,0) rotate(0deg)" }], slide),
    S.play(tag, [{ opacity: 0, transform: "translate(-440px,-24px) rotate(1deg)" }, { opacity: 1, transform: "translate(0,0) rotate(8deg)" }], slide),
  ]);
  await S.wait(520);
  // 2. 解繩、籤落下、掀蓋，盒裡的光
  await Promise.all([
    S.play(twine, [{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(1.08)" }], { duration: 360 }),
    S.play(tag, [{ opacity: 1, transform: "translate(0,0) rotate(8deg)" }, { opacity: 0, transform: "translate(14px,60px) rotate(30deg)" }], { duration: 520, easing: "ease-in" }),
  ]);
  S.play(glow, [{ opacity: 0, transform: "translateY(120px) scale(.5)" }, { opacity: 1, transform: "translateY(0) scale(1)" }], { duration: 1100, easing: "ease-out" });
  S.play(rays, [{ opacity: 0, transform: "rotate(0deg) scale(.6)" }, { opacity: 0.8, transform: "rotate(12deg) scale(1)" }], { duration: 1600, easing: "ease-out" });
  await S.play(lid, [{ opacity: 1, transform: "translate(0,0) rotate(0deg)" }, { opacity: 0, transform: "translate(30px,-120px) rotate(-14deg)" }], { duration: 640, easing: "cubic-bezier(.3,.6,.4,1)" });
  S.loop(glow, [{ opacity: 1 }, { opacity: 0.7 }, { opacity: 1 }], { duration: 1600, easing: "ease-in-out" });
  // 3. 一隻一隻：從盒裡升起來、名字
  for (let i = 0; i < figs.length && !S.dead; i++) {
    const g = figs[i];
    fig.replaceChildren(...(g.el ? [g.el] : []));
    if (g.el) g.el.style.opacity = "1";
    name.innerHTML = `<h2 class="bl-so-nzh">${esc(g.sp.zh)}</h2>${g.sp.de ? `<p class="bl-so-nde">${esc(g.sp.de)}</p>` : ""}${g.sp.latin ? `<p class="bl-so-nla">${esc(g.sp.latin)}</p>` : ""}`;
    if (!closing) {
      if (i === 0) S.play(halo, [{ opacity: 0, transform: "scale(.6)" }, { opacity: 1, transform: "scale(1)" }], { duration: 1000, easing: "ease-out" });
      await S.play(fig, [{ opacity: 0, transform: "translateY(170px) scale(.5)" }, { opacity: 1, transform: "translateY(0) scale(1)" }], { duration: 1000, easing: "cubic-bezier(.2,.8,.3,1)" });
      await S.play(name, [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "translateY(0)" }], { duration: 480, easing: "ease-out" });
      await S.tap();
    }
    if (closing || i === figs.length - 1) break;
    await Promise.all([
      S.play(fig, [{ opacity: 1, transform: "translateY(0) scale(1)" }, { opacity: 0, transform: "translateY(120px) scale(.6)" }], { duration: 420, easing: "ease-in" }),
      S.play(name, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 }),
    ]);
    S.unfast(); // 下一隻照常演（快轉只算這一隻）
  }
  // 4. 收尾：整個淡掉
  const out = [{ opacity: 1 }, { opacity: 0 }];
  await Promise.all([dim, x, glow, rays, fig, name, halo, back, front].map((el) => S.play(el, out, { duration: RM ? 1 : 320 })));
  S.end();
}
export function playAmberRevived(list) { return enqueue(() => amberRevived(list)); }

// 傳說寶箱（社長 12-15 晚「1/6號跟6/10送大家必中傳說的寶箱」，看了樣張點「丙 一打開就送到」）：那天第一次打開觀測鏡就擺在正中。
// 木盒、蓋、吊牌、繩、光照琥珀那一套（不用新畫）；吊牌上寫「學會贈禮」（樣張暫寫的字）。牠在 G.gift() 那一刻已經收進圖鑑，這裡只演。
async function giftOpen(r) {
  if (!r || !r.id) return;
  await G.ready();
  const S = session("gift");
  S.root.innerHTML = `${defs(S.n, AMBER_DEFS)}${rid(stageHtml(`<div class="bl-so-rays">${raysSvg}</div><div class="bl-so-glow">${glowSvg}</div>${crateHtml('<div class="bl-so-halo"></div><div class="bl-so-fig"></div>')}<div class="bl-so-ghint">點一下，拆開</div><div class="bl-so-gcard"></div>`), S.n)}`;
  S.$(".bl-so-ctag").insertAdjacentHTML("beforeend", '<span class="bl-so-ctagt">學會贈禮</span>');
  const sp = G.species(r.id) || { zh: r.id };
  let art = null;
  try {
    const A = await artInfo(r.id);
    if (A) { art = artEl(A, { view: "engraving", alt: sp.zh }); await decodeEl(art, { timeout: 3000 }); }
  } catch { art = null; }
  await css();
  if (S.dead) return;
  const dim = S.$(".bl-so-dim"), x = S.$(".bl-so-x"), glow = S.$(".bl-so-glow"), rays = S.$(".bl-so-rays"), fig = S.$(".bl-so-fig"), halo = S.$(".bl-so-halo");
  const hint = S.$(".bl-so-ghint"), card = S.$(".bl-so-gcard");
  const [back, front, lid, tag, twine] = crateParts(S), crate = [back, front, lid, tag, twine];
  if (art) { fig.replaceChildren(art); art.style.opacity = "1"; }
  card.innerHTML = `<p class="bl-so-gk">學會贈禮・收進圖鑑</p><h2 class="bl-so-gn">${esc(sp.zh)}</h2><p class="bl-so-gr">傳說${sp.de ? `　${esc(sp.de)}` : ""}</p>`;
  for (const el of [dim, x, glow, rays, fig, halo, hint, card, ...crate]) el.style.opacity = "0";
  tag.style.transform = "rotate(8deg)";
  document.body.append(S.root);
  fitStage(S);
  S.on(window, "resize", () => fitStage(S));
  let closing = false;
  S.on(S.root, "click", (e) => {
    if (e.target instanceof Element && e.target.closest(".bl-so-x")) { closing = true; S.skip(); S.tapped(); return; }
    if (!S.tapped()) S.skip();
  });
  // 1. 暗下來，木盒（綁著繩、掛著吊牌）擺在正中
  S.play(dim, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
  S.play(x, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 200 });
  S.play(glow, [{ opacity: 0, transform: "translateY(150px) scale(.55)" }, { opacity: 0.45, transform: "translateY(150px) scale(.8)" }], { duration: 900, easing: "ease-out" });
  await Promise.all([
    moveAll(S, [back, front, lid, twine], [{ opacity: 0, transform: "translateY(18px) scale(.96)" }, { opacity: 1, transform: "translateY(0) scale(1)" }], { duration: 620, easing: "cubic-bezier(.2,.8,.3,1)" }),
    S.play(tag, [{ opacity: 0, transform: "translateY(18px) rotate(8deg)" }, { opacity: 1, transform: "translateY(0) rotate(8deg)" }], { duration: 620, easing: "cubic-bezier(.2,.8,.3,1)" }),
  ]);
  if (!closing) {
    await S.play(hint, [{ opacity: 0 }, { opacity: 1 }], { duration: 360 });
    S.unfast();
    await S.tap(); // 點一下，拆開
  }
  if (!closing) {
    // 2. 解繩、吊牌落下、掀蓋，盒裡的光
    S.play(hint, [{ opacity: 1 }, { opacity: 0 }], { duration: 240 });
    await Promise.all([
      S.play(twine, [{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(1.08)" }], { duration: 360 }),
      S.play(tag, [{ opacity: 1, transform: "translate(0,0) rotate(8deg)" }, { opacity: 0, transform: "translate(14px,60px) rotate(30deg)" }], { duration: 520, easing: "ease-in" }),
    ]);
    S.play(glow, [{ opacity: 0.45, transform: "translateY(150px) scale(.8)" }, { opacity: 1, transform: "translateY(0) scale(1)" }], { duration: 1100, easing: "ease-out" });
    S.play(rays, [{ opacity: 0, transform: "rotate(0deg) scale(.6)" }, { opacity: 0.8, transform: "rotate(12deg) scale(1)" }], { duration: 1600, easing: "ease-out" });
    await S.play(lid, [{ opacity: 1, transform: "translate(0,0) rotate(0deg)" }, { opacity: 0, transform: "translate(30px,-120px) rotate(-14deg)" }], { duration: 640, easing: "cubic-bezier(.3,.6,.4,1)" });
    S.loop(glow, [{ opacity: 1 }, { opacity: 0.7 }, { opacity: 1 }], { duration: 1600, easing: "ease-in-out" });
    // 3. 傳說從盒裡升起來、卡片
    S.play(halo, [{ opacity: 0, transform: "scale(.6)" }, { opacity: 1, transform: "scale(1)" }], { duration: 1000, easing: "ease-out" });
    await S.play(fig, [{ opacity: 0, transform: "translateY(170px) scale(.5)" }, { opacity: 1, transform: "translateY(0) scale(1)" }], { duration: 1000, easing: "cubic-bezier(.2,.8,.3,1)" });
    await S.play(card, [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "translateY(0)" }], { duration: 480, easing: "ease-out" });
    await S.tap();
  }
  // 4. 收尾：看得到的整個淡掉（已經飛走、落下的蓋子、吊牌、繩不再閃一下），回觀測鏡
  const out = [{ opacity: 1 }, { opacity: 0 }];
  await Promise.all([dim, x, glow, rays, fig, halo, hint, card, back, front, lid, twine, tag].filter((el) => el.style.opacity !== "0").map((el) => S.play(el, out, { duration: RM ? 1 : 320 })));
  S.end();
}
export function playGift(r) { return enqueue(() => giftOpen(r)); }

// ——— 三、12 蛋：夥伴推來一顆蛋、蛋孵化（編輯部自訂，2026-12-09；畫法同琥珀：銅版線刻＋淡彩＋描金，只動 transform 與 opacity） ———
const EGG_DEFS = `<radialGradient id="bl-egg" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#fffaea"/><stop offset=".45" stop-color="#f1e2bc"/><stop offset=".82" stop-color="#cdb07a"/><stop offset="1" stop-color="#8f7146"/></radialGradient>
<radialGradient id="bl-nestB" cx=".5" cy=".3" r=".75"><stop offset="0" stop-color="#6f5a2c"/><stop offset=".6" stop-color="#4a3a18"/><stop offset="1" stop-color="#2a1f0a"/></radialGradient>
<linearGradient id="bl-nestF" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a6232"/><stop offset=".5" stop-color="#584420"/><stop offset="1" stop-color="#2e220c"/></linearGradient>
<radialGradient id="bl-hollow" cx=".5" cy=".62" r=".62"><stop offset="0" stop-color="#2a1d0a"/><stop offset=".6" stop-color="#4b3818"/><stop offset="1" stop-color="#7a6232"/></radialGradient>`;
const EGG_PATH = "M42 4C21 4 8 40 8 63C8 85 23 97 42 97S76 85 76 63C76 40 63 4 42 4Z";
const ZIG = "8,57 17,50 26,58 35,49 44,57 53,48 62,56 71,50 80,57";
function eggHalfSvg(top) {
  const clip = top ? `0,0 84,0 84,57 ${ZIG.split(" ").reverse().join(" ")}` : `${ZIG} 84,57 84,100 0,100 0,57`;
  if (hasObject("egg")) {
    const cut="bl-eggC"+(top?"t":"b");
    return `<svg viewBox="0 0 84 100" aria-hidden="true"><defs><clipPath id="${cut}"><polygon points="${clip}"/></clipPath></defs>
      <g clip-path="url(#${cut})">${paintedImage("egg",4,3,76,94)}</g></svg>`;
  }
  const dots = [[29, 31, 1.5], [49, 20, 1.1], [60, 38, 1.7], [20, 46, 1.2], [38, 42, .9], [16, 72, 1.3], [66, 64, 1], [52, 79, 1.4], [27, 86, .9], [58, 92, .8]];
  return `<svg viewBox="0 0 84 100" aria-hidden="true"><defs><clipPath id="bl-eggC${top ? "t" : "b"}"><polygon points="${clip}"/></clipPath></defs>`
    + `<g clip-path="url(#bl-eggC${top ? "t" : "b"})"><path d="${EGG_PATH}" fill="url(#bl-egg)" stroke="#4e3a1e" stroke-width="1.2"/>`
    + `<g fill="#7a5a33" opacity=".62">${dots.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join("")}</g>`
    + `<path d="M26 22C30 14 35 9.6 40 8.6" fill="none" stroke="#fffdf4" stroke-width="2.4" stroke-linecap="round" opacity=".9"/>`
    + `<path d="M70 52C72 68 68 82 58 90" fill="none" stroke="#8a6c42" stroke-width="1" stroke-linecap="round" opacity=".35"/></g>`
    + `</svg>`;
}
// 裂痕：兩段，先左半、再右半（快孵那一道跟圖鑑苔巢裡的同一個位置）
const crackSvg = (i) => `<svg viewBox="0 0 84 100" aria-hidden="true"><polyline points="${ZIG.split(" ").slice(i ? 4 : 0, i ? 9 : 5).join(" ")}" fill="none" stroke="#2e1d0a" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
function nestPartSvg(front) {
  if (hasObject("nest")) return `<svg viewBox="0 0 260 100" aria-hidden="true">
    <g style="${front ? "clip-path:inset(58% 0 0)" : ""}">${paintedImage("nest", 0, 0, 260, 100)}</g></svg>`;
  // 苔巢：一圈交錯的細枝（前緣在蛋前面、後緣在蛋後面），枝間塞著苔；銅版線刻＋淡彩
  let h = 7;
  const rnd = () => { h = (h * 9301 + 49297) % 233280; return h / 233280; };
  const twig = (cx, cy, rx, ry, a0, a1, col, w) => {
    const p = (a) => `${f1(cx + rx * Math.cos(a))} ${f1(cy + ry * Math.sin(a))}`, am = (a0 + a1) / 2;
    return `<path d="M${p(a0)}Q${f1(cx + rx * 1.06 * Math.cos(am))} ${f1(cy + ry * 1.12 * Math.sin(am) + (rnd() - 0.5) * 4)} ${p(a1)}" stroke="${col}" stroke-width="${w}"/>`;
  };
  const COL = ["#3e2810", "#7a5528", "#a07a40", "#5a3d1b", "#c39a58"];
  let tw = "", moss = "";
  for (let i = 0; i < 140; i++) {
    const a = rnd() * Math.PI * 2, len = 0.35 + rnd() * 0.5, onFront = Math.sin(a + len / 2) > 0.05;
    if (onFront !== front) continue;
    const r = 0.9 + rnd() * 0.16;
    tw += twig(130, front ? 70 : 56, 108 * r, (front ? 26 : 32) * r, a, a + len, COL[i % 5], f1(0.8 + rnd() * 1.4));
  }
  for (let i = 0; i < 22; i++) {
    const a = rnd() * Math.PI * 2;
    if ((Math.sin(a) > 0.05) !== front) continue;
    const x = 130 + 102 * Math.cos(a), y = (front ? 72 : 56) + (front ? 24 : 30) * Math.sin(a);
    moss += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(5 + rnd() * 6)}" ry="${f1(2.4 + rnd() * 2)}" fill="${i % 3 ? "#5d6b2c" : "#7f8c42"}" opacity=".85"/>`;
  }
  return front
    ? `<svg viewBox="0 0 260 100" aria-hidden="true"><path d="M14 58Q130 112 246 58Q248 84 130 99Q12 84 14 58Z" fill="url(#bl-nestF)" stroke="#2a1a08" stroke-width=".7"/>`
      + `${moss}<g fill="none" stroke-linecap="round">${tw}</g><path d="M34 74Q130 102 226 74" fill="none" stroke="url(#bl-giltLine)" stroke-width=".7" opacity=".55"/></svg>`
    : `<svg viewBox="0 0 260 100" aria-hidden="true"><ellipse cx="130" cy="60" rx="118" ry="38" fill="url(#bl-nestB)" stroke="#2a1a08" stroke-width=".7"/>`
      + `${moss}<ellipse cx="130" cy="58" rx="84" ry="20" fill="url(#bl-hollow)"/><g fill="none" stroke-linecap="round" opacity=".9">${tw}</g></svg>`;
}
const eggHtml = () => `<div class="bl-so-nback">${nestPartSvg(false)}</div><div class="bl-so-eggb">${eggHalfSvg(false)}</div><div class="bl-so-eggt">${eggHalfSvg(true)}</div>`
  + `<div class="bl-so-ek bl-so-ek0">${crackSvg(0)}</div><div class="bl-so-ek bl-so-ek1">${crackSvg(1)}</div>`;
const eggParts = (S) => ["nback", "eggb", "eggt", "ek0", "ek1", "nfront"].map((k) => S.$(`.bl-so-${k}`));

// 夥伴推來一顆蛋：苔巢升上來、蛋從右邊滾進巢裡、晃一下、一句話。演完自己 resolve（點一下快轉）。
async function eggCame(n) {
  await G.ready();
  const S = session("egg");
  S.root.innerHTML = `${defs(S.n, AMBER_DEFS + EGG_DEFS)}${rid(stageHtml(`<div class="bl-so-glow">${glowSvg}</div>${eggHtml()}<div class="bl-so-nfront">${nestPartSvg(true)}</div><div class="bl-so-name"></div>`), S.n)}`;
  await css();
  if (S.dead) return;
  const dim = S.$(".bl-so-dim"), x = S.$(".bl-so-x"), glow = S.$(".bl-so-glow"), name = S.$(".bl-so-name");
  const [nb, eb, et, k0, k1, nf] = eggParts(S), egg = [eb, et];
  for (const el of [dim, x, glow, name, nb, eb, et, k0, k1, nf]) el.style.opacity = "0";
  const pt = (() => { try { return G.party().map((id) => G.species(id)).filter(Boolean); } catch { return []; } })();
  const who = pt.length ? pt[Math.floor(Math.random() * pt.length)] : null;
  name.innerHTML = `<h2 class="bl-so-nzh">${n > 1 ? `${cn(n)}顆蛋` : "一顆蛋"}</h2><p class="bl-so-ncap">${esc(who ? `隨行的${who.zh}推來的` : "悄悄出現在苔巢裡")}</p>`;
  document.body.append(S.root);
  fitStage(S);
  S.on(window, "resize", () => fitStage(S));
  S.on(S.root, "click", (e) => { if (e.target instanceof Element && e.target.closest(".bl-so-x")) { S.skip(); S.halt = true; return; } S.skip(); });
  S.play(dim, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
  S.play(x, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 200 });
  const rise = { duration: 700, easing: "cubic-bezier(.2,.8,.3,1)" };
  await moveAll(S, [nb, nf], [{ opacity: 0, transform: "translateY(80px)" }, { opacity: 1, transform: "translateY(0)" }], rise);
  // 從右邊滾進來（轉兩圈半，落進巢裡彈一下）
  await moveAll(S, egg, [
    { opacity: 0, transform: "translate(250px,-40px) rotate(560deg)" },
    { opacity: 1, transform: "translate(90px,-26px) rotate(250deg)", offset: 0.4 },
    { opacity: 1, transform: "translate(0,-14px) rotate(-8deg)", offset: 0.82 },
    { opacity: 1, transform: "translate(0,0) rotate(0deg)" }], { duration: 1300, easing: "cubic-bezier(.3,.5,.4,1)" });
  if (S.halt) { S.end(); return; }
  S.play(glow, [{ opacity: 0, transform: "scale(.5)" }, { opacity: 0.75, transform: "scale(1)" }], { duration: 900, easing: "ease-out" });
  await moveAll(S, egg, [{ transform: "rotate(0deg)" }, { transform: "rotate(-6deg)" }, { transform: "rotate(5deg)" }, { transform: "rotate(-2deg)" }, { transform: "rotate(0deg)" }], { duration: 760, easing: "ease-in-out" });
  await S.play(name, [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "translateY(0)" }], { duration: 480, easing: "ease-out" });
  await S.wait(2200);
  const out = [{ opacity: 1 }, { opacity: 0 }];
  await Promise.all([dim, x, glow, name, nb, eb, et, nf].map((el) => S.play(el, out, { duration: RM ? 1 : 360 })));
  S.end();
}
export function playEggCame(n = 1) { return enqueue(() => eggCame(n)); }

// 孵化：蛋在巢裡晃、裂兩道、上半殼掀開、光、幼體從巢裡升起來、名字。一隻一隻，點一下換下一隻；最後一隻點了才關。
async function hatched(list) {
  const inds = (Array.isArray(list) ? list : []).filter((x) => x && x.id);
  if (!inds.length) return;
  await G.ready();
  const S = session("hatch");
  S.root.innerHTML = `${defs(S.n, AMBER_DEFS + EGG_DEFS)}${rid(stageHtml(`<div class="bl-so-rays">${raysSvg}</div><div class="bl-so-glow">${glowSvg}</div><div class="bl-so-halo"></div>${eggHtml()}<div class="bl-so-fig is-nest"></div><div class="bl-so-nfront">${nestPartSvg(true)}</div><div class="bl-so-name"></div>`), S.n)}`;
  const figs = await Promise.all(inds.map(async (ind) => {
    const sp = G.species(ind.id) || { zh: ind.id };
    let el = null;
    try {
      const A = await artInfo(ind.id);
      if (A) { el = artEl(A, { view: "engraving", form: ind.form || undefined, alt: sp.zh }); await decodeEl(el, { timeout: 3000 }); }
    } catch { el = null; }
    return { sp, el };
  }));
  await css();
  if (S.dead) return;
  const dim = S.$(".bl-so-dim"), x = S.$(".bl-so-x"), glow = S.$(".bl-so-glow"), rays = S.$(".bl-so-rays"), fig = S.$(".bl-so-fig"), name = S.$(".bl-so-name"), halo = S.$(".bl-so-halo");
  const [nb, eb, et, k0, k1, nf] = eggParts(S), egg = [eb, et, k0, k1];
  for (const el of [dim, x, glow, rays, fig, name, halo, nb, eb, et, k0, k1, nf]) el.style.opacity = "0";
  document.body.append(S.root);
  fitStage(S);
  S.on(window, "resize", () => fitStage(S));
  let closing = false;
  S.on(S.root, "click", (e) => {
    if (e.target instanceof Element && e.target.closest(".bl-so-x")) { closing = true; S.skip(); S.tapped(); return; }
    if (!S.tapped()) S.skip();
  });
  const wob = (a, d) => moveAll(S, egg, [{ transform: "rotate(0deg)" }, { transform: `rotate(${-a}deg)` }, { transform: `rotate(${a}deg)` }, { transform: `rotate(${-a / 2}deg)` }, { transform: "rotate(0deg)" }], { duration: d, easing: "ease-in-out" });
  for (let i = 0; i < figs.length && !S.dead; i++) {
    const g = figs[i];
    fig.replaceChildren(...(g.el ? [g.el] : []));
    if (g.el) g.el.style.opacity = "1";
    name.innerHTML = `<h2 class="bl-so-nzh">${esc(g.sp.zh)}</h2>${g.sp.de ? `<p class="bl-so-nde">${esc(g.sp.de)}</p>` : ""}<p class="bl-so-ncap">從蛋裡孵出來了</p>`;
    if (!closing) {
      // 1. 苔巢與蛋升上來（第一隻才淡入底）
      if (i === 0) { S.play(dim, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 }); S.play(x, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 200 }); }
      for (const el of [eb, et]) { el.style.opacity = "1"; el.style.transform = "none"; }
      for (const el of [k0, k1]) { el.style.opacity = "0"; el.style.transform = "none"; }
      await moveAll(S, [nb, nf, eb, et], [{ opacity: 0, transform: "translateY(90px)" }, { opacity: 1, transform: "translateY(0)" }], { duration: 720, easing: "cubic-bezier(.2,.8,.3,1)" });
      await S.wait(260);
      // 2. 晃、裂一道、再晃、裂第二道
      await wob(5, 620);
      S.play(k0, [{ opacity: 0 }, { opacity: 1 }], { duration: 120 });
      await S.wait(420);
      await wob(8, 560);
      S.play(k1, [{ opacity: 0 }, { opacity: 1 }], { duration: 120 });
      await S.wait(360);
      // 3. 上半殼掀開、光從殼裡出來
      S.play(glow, [{ opacity: 0, transform: "translateY(120px) scale(.4)" }, { opacity: 1, transform: "translateY(0) scale(1)" }], { duration: 1000, easing: "ease-out" });
      S.play(rays, [{ opacity: 0, transform: "rotate(0deg) scale(.6)" }, { opacity: 0.8, transform: "rotate(12deg) scale(1)" }], { duration: 1500, easing: "ease-out" });
      await moveAll(S, [et, k0, k1], [{ opacity: 1, transform: "translate(0,0) rotate(0deg)" }, { opacity: 0, transform: "translate(70px,-130px) rotate(38deg)" }], { duration: 620, easing: "cubic-bezier(.3,.6,.4,1)" });
      S.loop(glow, [{ opacity: 1 }, { opacity: 0.7 }, { opacity: 1 }], { duration: 1600, easing: "ease-in-out" });
      // 4. 幼體從巢裡升起來、下半殼沉下去、名字
      S.play(eb, [{ opacity: 1, transform: "translateY(0)" }, { opacity: 0, transform: "translateY(30px)" }], { duration: 700, easing: "ease-in" });
      if (i === 0) S.play(halo, [{ opacity: 0, transform: "scale(.6)" }, { opacity: 1, transform: "scale(1)" }], { duration: 1000, easing: "ease-out" });
      await S.play(fig, [{ opacity: 0, transform: "translateY(150px) scale(.4)" }, { opacity: 1, transform: "translateY(0) scale(1)" }], { duration: 1000, easing: "cubic-bezier(.2,.8,.3,1)" });
      await S.play(name, [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "translateY(0)" }], { duration: 480, easing: "ease-out" });
      await S.tap();
    }
    if (closing || i === figs.length - 1) break;
    await Promise.all([
      S.play(fig, [{ opacity: 1 }, { opacity: 0 }], { duration: 380 }),
      S.play(name, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 }),
      S.play(glow, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 }),
      S.play(rays, [{ opacity: 0.8 }, { opacity: 0 }], { duration: 300 }),
    ]);
    S.unfast(); // 下一隻照常演（快轉只算這一隻）
  }
  const out = [{ opacity: 1 }, { opacity: 0 }];
  await Promise.all([dim, x, glow, rays, fig, name, halo, nb, nf, eb].map((el) => S.play(el, out, { duration: RM ? 1 : 320 })));
  S.end();
}
export function playHatched(list) { return enqueue(() => hatched(list)); }

export const SOCIETY = "society.js 2026-12-09 v2";
