// 百靈誌油畫版的下載索引。作品檔與共用的圖鑑紙、棲地分開，地圖和存檔仍用原來的物種 id。
// 快取以檔案內容命名，一張畫重交只須換那一種的網址。
import { catalog } from "./oil-catalog.js";
// 百靈誌的油畫圖片（art/oils/ 底下的 .webp，約 460 MB）放在 Cloudflare Pages 圖庫（12-16 防封鎖第 4 項：圖片搬出 GitHub Pages）。網址只寫在這一處。
// 只有用 <img> 或 CSS 顯示的 .webp 走這裡：index.html 的 Content-Security-Policy connect-src 只准同源，
// 所以會被 fetch 讀成資料的 json 與 svg（manifest、index.json、paper.svg、field-*.svg）照舊留在網站上，用相對路徑讀。
// 放在 oils.js（有進 sw.js 離線預存）而不另開檔，免得離線第一次開載不起來。scripts/bailing/art_upload.sh 也從這裡解析專案名。
export const ART_ROOT = "https://bailing-art-w26aw.pages.dev/bailing/art/";

const BASE = new URL("oils/", ART_ROOT);
const still = ["silhouette", "sketch", "engraving", "plate"];
const colors = ["moon", "gold", "blue"];

export function oilFile(id, key = "plate") {
  const rec = catalog[id];
  if (!rec?.files[key]) return null;
  return new URL(id + "/" + key + "." + rec.files[key] + ".webp", BASE).href;
}
export function oilInfo(id, style) {
  const rec = catalog[id];
  if (!rec || style !== "kupfer") return null;
  return portraitPose({
    id, style, real:true, dir:"oils/" + id, format:"stack", oil:true, manifest:rec,
    viewBox:[1200,900], bbox:rec.bbox, stack:["body"],
    views:still.filter(k=>rec.files[k]), shiny:colors.filter(k=>rec.files[k]),
    forms:Object.keys(rec.files).filter(k=>k.startsWith("form-")).map(k=>k.slice(5)),
  });
}

// 翅、尾與頭都繞各自的關節轉。同一個網址由瀏覽器共用已解碼的紋理。
// 軀幹凹口在接縫處向外讓一小段，移動時不會從肩膀、頸部透出背景。
function points(xy) {
  const out = [];
  for (let i = 0; i < xy.length; i += 2) out.push([xy[i],xy[i+1]]);
  return out;
}
const pair = ([x, y]) => x + "% " + y + "%";
function partition(pieces) {
  const body = ["0% 0%","100% 0%","100% 100%","0% 100%","0% 0%"];
  const clips = {};
  for (const [key, px, py, ...poly] of pieces) {
    const p = points(poly);
    const cx = p.reduce((s,v) => s+v[0],0)/p.length;
    const cy = p.reduce((s,v) => s+v[1],0)/p.length;
    const dx = cx-px, dy = cy-py;
    const len = Math.max(Math.hypot(dx,dy), 1);
    const cut = p.map(([x,y]) => {
      const k = 1.9/len;
      return pair([x===0||x===100 ? x : +(x+dx*k).toFixed(2), y===0||y===100 ? y : +(y+dy*k).toFixed(2)]);
    });
    clips[key] = "polygon(" + p.map(pair).join(",") + ")";
    body.push(...cut,cut[0],"0% 0%");
  }
  if (pieces.length) clips.body = "polygon(evenodd," + body.join(",") + ")";
  return clips;
}
function lidsSVG(eyes, shiny) {
  const tint = { moon:"#bdc7d6", gold:"#b27527", blue:"#3c608e" };
  const shapes = eyes.map(([x,y,r,rgb],i) => {
    const c = tint[shiny] || "#"+rgb;
    return `<defs><radialGradient id="lid${i}"><stop stop-color="${c}"/><stop offset=".76" stop-color="${c}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs>
      <g transform="translate(${x} ${y}) scale(${r})"><ellipse rx="1.62" ry="1.38" fill="url(#lid${i})"/>
      <path d="M-1.17 0Q0 1.02 1.17 0Q0 .64 -1.17 0" fill="#251b19" stroke="#281c18" stroke-width=".13"/></g>`;
  }).join("");
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 900">'+shapes+'</svg>');
}
export function portraitPose(info, form = "") {
  if (!info.oil) return info;
  const pose = info.manifest.poses?.[form] || (form ? {} : info.manifest);
  const pieces = pose.pieces || [];
  const pivots = {body:[600,520]}, order=["body"];
  for (const [key,x,y] of pieces) {
    pivots[key]=[x*12,y*9];
    order.push(key);
  }
  const follow = {};
  if (pose.eyes?.length) {
    order.push("lids");
    follow.lids = pivots.head ? "head" : "body";
  }
  const manifest = form ? {...info.manifest, eye:pose.eye} : info.manifest;
  return {...info,order,pivots,follow,clips:partition(pieces),manifest,eyes:pose.eyes || [],bbox:pose.bbox || info.bbox};
}
export function oilLayerURL(info, name, result) {
  return name==="lids" ? lidsSVG(info.eyes,result.shiny) : result.srcs[0];
}
