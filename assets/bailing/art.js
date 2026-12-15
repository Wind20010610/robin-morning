// 百靈誌讀生靈圖的唯一入口（三、10 第一波；編輯部自訂，2026-12-08）。百靈誌每一頁要畫生靈，都只經過這個檔；
// 場景（art/<畫法>/scene）、紙（art/<畫法>/page）不算生靈，照各頁原本的讀法。
//
// 圖在 art/<畫法>/<種 id>/：manifest.json＋各張 SVG。畫法預設 kupfer（甲）；oel（乙）只有 try.js 的樣張在比較。
// 這一種沒有自己的 manifest.json → 借 molch2 的圖，info.real = false（畫面知道是替身）。
// 有圖的清單：先讀 art/<畫法>/index.json（窗 2 的產生器寫：有圖的 id 陣列；也收 { ids: [...] }），整個 app 只抓一次。
//   有這份：不在清單上的種直接當沒圖（借 molch2），不探它的 manifest（目錄頁一次 120 種，不能探 119 次）。
//   沒有這份（404）或讀不出來：照舊每種探一次 manifest，沒有的會在主控台記一筆 404。斷線不記，下次再抓。
// 替身的剪影不借：real=false 的種要剪影，回一個中性的空位元素（120 種都是同一隻蠑螈剪影會誤導）；速寫、銅版、典藏、異色照借。
// manifest 兩種形狀都認：
//   新格式（三、7 瘦身起）：有 stack。典藏＝stack 那幾層照順序疊起來；異色、形態＝同一組分層，網址後面帶
//     manifest.shiny[k]（如 "#moon"）、manifest.forms[key]（如 "#form-summer"）。
//   舊格式：沒有 stack。典藏讀 plate.svg；異色讀 shiny-<k>.svg（manifest.bytes 有列才算有）；沒有形態。
// 層名不寫死：會動的層照 manifest.order（乙的舊檔是 layers.order）、轉軸照 pivots、跟著誰轉照 follow
// （乙的舊檔是 layers.moving）。鳥會有 wing 之類，照 manifest 走就好。
//
// ——— 用法（先 await artInfo，之後全是同步的） ———
// const info = await artInfo(id, { style })      style 預設 "kupfer"。同一種的 manifest 整個 app 只抓一次。
//   info = { id, style, real, dir, format: "stack"|"flat", manifest（原樣，要 eye、eyes、paper 之類自己讀）,
//            viewBox [w,h], bbox [x0,y0,x1,y1], order [...], pivots {...}, follow {...}, stack [...],
//            views  [...]  這一種有的看法：silhouette／sketch／engraving／plate 的子集（照這個順序）
//            shiny  [...]  有的異色：moon／gold／blue 的子集（照這個順序＝異色籤點一次換一色的順序）
//            forms  [...]  有的形態 key（species.json 的 forms[].key；舊格式永遠是空的） }
//   畫面用 views／shiny／forms 決定出不出那個籤。
// artEl(info, { view, shiny, form, alt })  → 每次回一個「新的」元素。同一個 <img> 只改 # 不會重畫（WebKit），所以
//   換看法、換色一律拿新元素換掉舊的，不要改舊元素的 src。
//   view：silhouette｜sketch｜engraving｜plate（預設 plate）。shiny：moon｜gold｜blue（也收 species.json
//   rules.shiny.kinds 的 moonwhite｜goldleaf｜blueware）。form：形態 key。異色、形態只對 plate 有用；
//   兩個都給時只帶異色。要的看法沒有 → 退回 plate、engraving、sketch、silhouette 第一個有的；要的異色或形態沒有 → 原色。
//   單張回 <img>；典藏、異色、形態（新格式）回 <div>，裡面每層一張 <img>，絕對定位疊滿。
//   替身（real=false）的剪影回空的 <div>（data-bl-empty，沒有網址；artSrcs 回 []）。
//   元素自帶 inline 樣式 position:absolute; left/top 0; 寬高 100%; pointer-events:none，所以父層要是定位過的框；
//   要自己擺就改 style.left／top／width／height 個別屬性（或 cssText 裡也寫 position:absolute），疊層 <div> 才不會掉回文件流。
//   元素上的 data-bl-art＝artSrcs(...) 用空白接起來（比對「是不是同一張」）；data-bl-view＝實際用了哪個看法；
//   有用到時另有 data-bl-shiny、data-bl-form。alt 給單張是 alt，給疊層是 role="img"＋aria-label。
// artSrcs(info, 同上)  → 那個元素會用到的網址陣列（先解碼、比對用）。
// layers(info, { shiny, form })  → 遭遇動畫要的會動的層：[{ name, url, pivot, follow }]，照 order 由下往上。
//   pivot＝這層繞哪一點轉（自己的 pivots[name]，沒有就用它跟著的那層的；都沒有是 null），viewBox 座標；
//   follow＝跟著哪一層一起轉（沒有是 null）。lids 這種預設要藏的層也在裡面，藏不藏由畫面決定。
//   舊格式的層沒有異色，給了 shiny 也是原色。
// layerUrl(info, name, { shiny, form })  → 單層網址；name 不在 order 裡回 null。
// decodeUrls(urls, { timeout })  → 那些網址都解碼完（或 timeout 毫秒到）才 resolve，不會 reject（壞圖也算完）。
// decodeEl(el, { timeout })  → 元素裡每張 <img> 都解完才 resolve(el)；先解完再放上畫面，才不會閃。
//   整個百靈誌共用一個隊：同時最多解 4 張（畫師的圖一張幾百 KB；同時要太多，預覽站的小伺服器會斷線）。
// SHINY = { moon: "#EEF0F4", gold: "#D9A93C", blue: "#2F5597" }  異色色票：月光白、金箔、青花（中文名在 species.json
//   rules.shiny.kinds）。
//
// 例：圖鑑紙換籤，交叉淡入（只動 opacity）
//   const el = artEl(info, { view: "plate", shiny: "gold", alt: sp.zh }); el.classList.add("xx-pv");
//   await decodeEl(el, { timeout: 2500 }); 舊的.after(el); 淡入 el、淡出舊的，淡完拿掉舊的。

// 油畫沿用現有物種 id 與儲存格式。先查打包索引，首屏免等一百多份舊檔的 manifest。
import { oilFile, oilInfo, oilLayerURL } from "./oils.js";
export { oilFile };
const BASE = new URL("./art/", import.meta.url);
const STAND_IN = "molch2"; // 沒有自己圖的種借它
export const SHINY = Object.freeze({ moon: "#EEF0F4", gold: "#D9A93C", blue: "#2F5597" }); // 月光白→金箔→青花
const VIEWS = ["silhouette", "sketch", "engraving", "plate"];
const FALLBACK = ["plate", "engraving", "sketch", "silhouette"];
const ALIAS = { moonwhite: "moon", goldleaf: "gold", blueware: "blue" }; // species.json rules.shiny.kinds 的鍵
const FILL = "position:absolute;left:0;top:0;width:100%;height:100%;max-width:none;pointer-events:none;";

// ——— manifest：抓一次就記住；斷線不記（下次再抓），404 記成「沒有」 ———
const cache = new Map(); // "kupfer/molch2" → Promise<manifest | null>
function getManifest(style, id) {
  const k = `${style}/${id}`;
  let p = cache.get(k);
  if (!p) {
    p = fetch(new URL(`${k}/manifest.json`, BASE).href)
      .then((r) => (r.ok ? r.json().then((m) => (m && typeof m === "object" ? m : null), () => null) : null))
      .catch(() => { cache.delete(k); return null; });
    cache.set(k, p);
  }
  return p;
}

// ——— 有圖的清單（index.json）：抓一次就記住；404 或壞檔記成「沒有清單」（照舊探），斷線不記 ———
const indexes = new Map(); // "kupfer" → Promise<Set | null>
const idSet = (v) => { const a = Array.isArray(v) ? v : Array.isArray(v?.ids) ? v.ids : null; return a ? new Set(a.filter((x) => typeof x === "string")) : null; };
function getIndex(style) {
  let p = indexes.get(style);
  if (!p) {
    p = fetch(new URL(`${style}/index.json`, BASE).href)
      .then((r) => (r.ok ? r.json().then(idSet, () => null) : null))
      .catch(() => { indexes.delete(style); return null; });
    indexes.set(style, p);
  }
  return p;
}

const nums = (v, n) => (Array.isArray(v) && v.length >= n && v.slice(0, n).every((x) => Number.isFinite(x)) ? v.slice(0, n) : null);
const names = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && /^[\w-]+$/.test(x)) : null);
const plain = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : null);
const frag = (v) => { const s = typeof v === "string" ? v.trim() : ""; return s ? (s.startsWith("#") ? s : `#${s}`) : ""; };

export async function artInfo(id, { style = "kupfer" } = {}) {
  const sid = String(id ?? "");
  const oil = oilInfo(sid, style);
  if (oil) return oil;
  const idx = /^[\w-]+$/.test(style) ? await getIndex(style) : null;
  const listed0 = (x) => !idx || idx.has(x); // 沒有清單＝每種都探
  const own = /^[\w-]+$/.test(sid) && listed0(sid) ? await getManifest(style, sid) : null;
  const m = own || (sid === STAND_IN || !listed0(STAND_IN) ? null : await getManifest(style, STAND_IN)) || {};
  const dir = `${style}/${own ? sid : STAND_IN}`;
  const bytes = plain(m.bytes);
  const listed = (f) => !!bytes && Object.prototype.hasOwnProperty.call(bytes, f);
  const has = (f) => !bytes || listed(f); // 沒有 bytes 就當全交了（試玩頁原本的規矩）
  const derived = plain(m.derived) || {};
  const can = (k) => (derived[k] ?? derived[k.split("-")[0]]) !== "做不到";
  const order = names(m.order) || names(m.layers?.order) || [];
  const stack = names(m.stack) || [];
  const format = stack.length ? "stack" : "flat";
  let follow = plain(m.follow);
  if (!follow) { // 乙的舊檔：layers.moving 寫「這層跟哪個轉軸動」
    follow = {};
    for (const [n, p] of Object.entries(plain(m.layers?.moving) || {})) if (typeof p === "string" && p !== n) follow[n] = p;
  }
  const pivots = plain(m.pivots) || {};
  const okPlate = Object.keys(m).length > 0 && can("plate") && (format === "stack" ? stack.every((n) => has(`${n}.svg`)) : has("plate.svg"));
  const views = Object.keys(m).length ? VIEWS.filter((v) => (v === "plate" ? okPlate : can(v) && has(`${v}.svg`))) : [];
  const shiny = !okPlate ? [] : format === "stack"
    ? Object.keys(SHINY).filter((k) => frag(plain(m.shiny)?.[k]))
    : Object.keys(SHINY).filter((k) => listed(`shiny-${k}.svg`) && can(`shiny-${k}`));
  const fm = plain(m.forms) || {};
  const forms = okPlate && format === "stack" ? Object.keys(fm).filter((k) => frag(fm[k])) : [];
  const viewBox = nums(m.viewBox, 2) || [1200, 900];
  return {
    id: sid, style, real: !!own, dir, format, manifest: m,
    viewBox, bbox: nums(m.bbox, 4) || [0, 0, viewBox[0], viewBox[1]],
    order, pivots, follow, stack, views, shiny, forms,
  };
}

const fileUrl = (info, file, hash = "") => new URL(`${info.dir}/${file}`, BASE).href + hash;
// 一組選項實際會畫成什麼（artEl 與 artSrcs 共用，兩邊才對得上）
function resolve(info, o = {}) {
  let view = VIEWS.includes(o.view) ? o.view : "plate";
  if (!info.views.includes(view)) view = FALLBACK.find((v) => info.views.includes(v)) || null;
  if (!view) return { view: "", srcs: [], stacked: false, shiny: "", form: "" };
  if (view === "silhouette" && !info.real) return { view, srcs: [], stacked: false, shiny: "", form: "", empty: true }; // 替身不借剪影
  if (info.oil) {
    const k = ALIAS[o.shiny] || o.shiny;
    const shiny = view === "plate" && info.shiny.includes(k) ? k : "";
    const form = view === "plate" && !shiny && info.forms.includes(o.form) ? o.form : "";
    const key = shiny || (form ? "form-" + form : view);
    return { view, srcs: [oilFile(info.id, key)], stacked: false, shiny, form };
  }
  if (view !== "plate") return { view, srcs: [fileUrl(info, `${view}.svg`)], stacked: false, shiny: "", form: "" };
  const k = ALIAS[o.shiny] || o.shiny;
  const shiny = info.shiny.includes(k) ? k : "";
  const form = !shiny && info.forms.includes(o.form) ? o.form : ""; // 異色和形態同時有：只帶異色
  if (info.format === "flat") return { view, srcs: [fileUrl(info, shiny ? `shiny-${shiny}.svg` : "plate.svg")], stacked: false, shiny, form: "" };
  const h = shiny ? frag(info.manifest.shiny[shiny]) : form ? frag(info.manifest.forms[form]) : "";
  return { view, srcs: info.stack.map((n) => fileUrl(info, `${n}.svg`, h)), stacked: true, shiny, form };
}

export function artSrcs(info, o) { return resolve(info, o).srcs; }

export function artEl(info, o = {}) {
  const r = resolve(info, o);
  const img = (src, alt) => {
    const im = document.createElement("img");
    im.decoding = "async"; im.alt = alt; im.draggable = false;
    im.style.cssText = `${FILL}display:block;-webkit-user-drag:none;`;
    im.src = src;
    return im;
  };
  let el;
  if (r.stacked) {
    el = document.createElement("div");
    el.style.cssText = FILL;
    if (o.alt) { el.setAttribute("role", "img"); el.setAttribute("aria-label", o.alt); }
    for (const s of r.srcs) el.append(img(s, ""));
  } else if (r.srcs.length) el = img(r.srcs[0], o.alt || "");
  else { el = document.createElement("div"); el.style.cssText = FILL; el.dataset.blEmpty = ""; } // 替身的剪影，或連 molch2 都讀不到：中性的空位，不壞版面
  el.dataset.blArt = r.srcs.join(" ");
  el.dataset.blView = r.view;
  if (info.oil) el.dataset.blOil = info.id;
  if (r.shiny) el.dataset.blShiny = r.shiny;
  if (r.form) el.dataset.blForm = r.form;
  return el;
}

export function layerUrl(info, name, o = {}) {
  if (!info.order.includes(name)) return null;
  if (info.oil) return oilLayerURL(info, name, resolve(info, { ...o, view: "plate" }));
  let h = "";
  if (info.format === "stack") {
    const k = ALIAS[o.shiny] || o.shiny;
    if (info.shiny.includes(k)) h = frag(info.manifest.shiny[k]);
    else if (info.forms.includes(o.form)) h = frag(info.manifest.forms[o.form]);
  }
  return fileUrl(info, `${name}.svg`, h);
}

export function layers(info, o = {}) {
  return info.order.map((name) => {
    const follow = typeof info.follow[name] === "string" ? info.follow[name] : null;
    const p = nums(info.pivots[name], 2) || (follow && nums(info.pivots[follow], 2)) || null;
    return { name, url: layerUrl(info, name, o), pivot: p, follow, clip: info.clips?.[name] };
  });
}

// ——— 解碼：整個百靈誌共用一個隊，同時最多 4 張 ———
const MAX = 4;
let running = 0;
const queue = []; // [取得 <img> 的函式, resolve]
function settle(im) {
  return new Promise((res) => {
    const done = () => res();
    const wait = () => { if (im.complete) done(); else { im.addEventListener("load", done, { once: true }); im.addEventListener("error", done, { once: true }); } };
    if (typeof im.decode === "function") im.decode().then(done, wait); else wait();
  });
}
function pump() {
  while (running < MAX && queue.length) {
    const [get, res] = queue.shift();
    running++;
    let im = null;
    try { im = get(); } catch { /* ignore */ }
    (im ? settle(im) : Promise.resolve()).then(() => { running--; res(); pump(); });
  }
}
const enqueue = (get) => new Promise((res) => { queue.push([get, res]); pump(); });
const capped = (p, ms) => (ms > 0 ? Promise.race([p, new Promise((res) => setTimeout(res, ms))]) : p);

export function decodeUrls(urls, { timeout } = {}) {
  const list = [...new Set((urls || []).filter(Boolean))];
  const all = Promise.all(list.map((u) => enqueue(() => { const im = new Image(); im.decoding = "async"; im.src = u; return im; })));
  return capped(all, timeout).then(() => undefined);
}

export function decodeEl(el, { timeout } = {}) {
  const imgs = !el ? [] : el.tagName === "IMG" ? [el] : [...el.querySelectorAll("img")];
  return capped(Promise.all(imgs.map((im) => enqueue(() => im))), timeout).then(() => el);
}
