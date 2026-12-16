// 共用的圖像檔只存一份。所有道具和徽章在說明、圖鑑、試遇、動畫都走同一個目錄。
import { objects } from "./objects-catalog.js";
import { ART_ROOT } from "./oils.js";

const base = new URL("oils/objects/", ART_ROOT); // .webp：圖庫
const local = new URL("./art/oils/objects/", import.meta.url); // field-*.svg：留在網站上（scope.js 會 fetch 讀它的文字，見 oils.js 的 ART_ROOT 註解）
export const hasObject = key => Object.hasOwn(objects, key);
export const objectURL = key => hasObject(key) ? (key.startsWith("field-") ? new URL(key + "." + objects[key] + ".svg", local) : new URL(key + "." + objects[key] + ".webp", base)).href : "";
export function paintedImage(key, x, y, width, height, more = "") {
  const src = objectURL(key);
  if (!src) return "";
  return `<image data-bl-object="${key}" x="${x}" y="${y}" width="${width}" height="${height}" href="${src}" preserveAspectRatio="${more === 'stretch' ? 'none' : 'xMidYMid meet'}" ${more === 'stretch' ? '' : more}/>`;
}
export function painted(key, cls, width, height, overlay = "", extra = "") {
  if (!hasObject(key)) return "";
  return `<svg class="${cls}" viewBox="0 0 ${width} ${height}" aria-hidden="true" ${extra}>${paintedImage(key,0,0,width,height,/^(tray|radar|crate|lid|tag|pointer|wood)$/.test(key) ? "stretch" : "")}${overlay}</svg>`;
}

// 圖像層以舊場景的 1200×1200 位置對齊，探測、星座、月相、收集均繼續用遊戲資料。
export function fieldArt(path) {
  const file = path.replace(/^\.\//,"").split("/").pop();
  if (!file.endsWith(".svg")) return "";
  const key = file.slice(0,-4);
  if (path.includes("trace/")) return objectURL("trace-" + key);
  if (hasObject("field-" + key)) return objectURL("field-" + key);
  if (key === "bg" || key === "edge" || key === "terrace") return objectURL("scene-" + key);
  if (key === "paper") return objectURL("paper");
  return "";
}
// 傳說留下的信物油畫：照傳說 id 找 relic-<id>（2026-12-15 起；之前照痕跡種類對，500 種有的種類跟一般生靈重複）。沒有圖回 ""，呼叫的人畫描金線圖
export function relicArt(id) {
  return id ? painted("relic-" + id, "bl-relic", 24, 60) : "";
}
