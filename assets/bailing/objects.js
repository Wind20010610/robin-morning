// 共用的圖像檔只存一份。所有道具和徽章在說明、圖鑑、試遇、動畫都走同一個目錄。
import { objects } from "./objects-catalog.js";

const base = new URL("./art/oils/objects/", import.meta.url);
export const hasObject = key => Object.hasOwn(objects, key);
export const objectURL = key => hasObject(key) ? new URL(key + "." + objects[key] + (key.startsWith("field-") ? ".svg" : ".webp"), base).href : "";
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
const keepsakes = {
  月羽:"schwan", 火羽:"feuervogel", 星鱗:"sternfalter", 落鞘:"sternschnuppe",
  鱗片:"leviathan", 鬚:"meiyu", 鹿角:"hirsch", 根鬚:"alraune",
  鬃毛:"einhorn", 霜毛:"frostwolf", 金羽:"goldhahn", 鐘銅:"pummerin"
};
export function relicArt(kind) {
  return painted("relic-" + keepsakes[kind], "bl-relic", 24, 60);
}
