// Node 22+。預設從這個 checkout 讀原版規則、圖庫和快取清單。也可傳入 staging 網站根目錄。
import assert from "node:assert/strict";
import { readFileSync as read, readdirSync as files } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = process.argv[2] ? resolve(process.argv[2]) : fileURLToPath(new URL("../../../", import.meta.url));
const base = resolve(root, "assets/bailing");
const load = name => import(pathToFileURL(resolve(base, name)).href);
const json = file => JSON.parse(read(file, "utf8"));
const { catalog } = await load("oil-catalog.js");
const { oilFile, oilInfo, portraitPose, ART_ROOT } = await load("oils.js");
const { objects } = await load("objects-catalog.js");
const { objectURL, fieldArt } = await load("objects.js");
const { artInfo, artSrcs } = await load("art.js");
const { miniature } = await load("lens-art.js");
const { species, families, sets, rules } = json(resolve(base, "species.json"));
const sameKeys = (a, b, detail) => assert.deepEqual([...a].sort(), [...b].sort(), detail);
// 有油畫的種逐一核對；還沒有油畫的種是「留白」（圖先留白，畫家之後才畫），不算錯。但油畫目錄裡的每一種都必須是 species.json 的種。
const ids = new Set(species.map(s => s.id));
for (const id of Object.keys(catalog)) assert(ids.has(id), "典藏清單有 species.json 沒有的種 " + id);
let blank = 0;
const hash = b => createHash("sha256").update(b).digest("hex").slice(0, 12);
const used = new Set(), seen = new Set();
let total = 0, max = 0, forms = 0, legends = 0;
function verifyImage(url, path, expected) {
  const file = resolve(base, "art/oils", path);
  // .webp 在圖庫（https）：比對 ART_ROOT 之後的相對路徑；.svg 留在網站上（file:）：比對本機路徑
  if (url.startsWith(ART_ROOT)) assert.equal(url.slice(ART_ROOT.length), "oils/" + path, path);
  else assert.equal(fileURLToPath(url), file);
  const b = read(file);
  assert.equal(hash(b), expected, path);
  assert(!seen.has(expected), "圖片重複 " + path);
  assert(!used.has(path), path);
  if (path.endsWith(".webp")) {
    assert.equal(b.toString("ascii", 0, 4), "RIFF", path);
    assert.equal(b.toString("ascii", 8, 12), "WEBP", path);
    assert.equal(b.readUInt32LE(4) + 8, b.length, path);
  } else {
    assert.match(b.toString("utf8"), /^<svg /);
    assert.doesNotMatch(b.toString("utf8"), /<script|(?:href|src)="(?!data:image\/webp;base64,|#)/i, path);
  }
  seen.add(expected);
  used.add(path);
  total += b.length;
  return b.length;
}

for (const s of species) {
  const { id } = s, rec = catalog[id], info = await artInfo(id);
  if (!rec) { // 不在油畫目錄：要嘛有自己的舊 kupfer 圖（不歸這支管），要嘛留白——留白的種 art.js 不能借別種的圖
    if (!info.real) {
      assert(!info.oil && info.id === id && !info.views.length && !info.shiny.length && !info.forms.length && !info.order.length, id + " 留白卻有圖");
      for (const opts of [{view:"plate"}, {view:"sketch"}, {view:"engraving"}, {view:"silhouette"}, {shiny:"gold"}, {form:"x"}]) assert.deepEqual(artSrcs(info, opts), [], id + " 留白卻有網址");
      blank++;
    }
    continue;
  }
  assert(info.real && info.oil && info.id === id, id);
  const variants = (s.forms || []).map(x => x.key);
  const views = ["plate", "sketch", "engraving", "silhouette"];
  const colors = ["moon", "gold", "blue"];
  forms += variants.length;
  sameKeys(info.views, views, id);
  sameKeys(info.shiny, colors, id);
  sameKeys(info.forms, variants, id);
  sameKeys(Object.keys(rec.files), [...views, ...colors, ...variants.map(x => "form-" + x)], id);
  sameKeys(Object.keys(rec.poses || {}), variants, id);
  for (const x of ["", ...variants]) {
    const pose = portraitPose(oilInfo(id, "kupfer"), x);
    assert.equal(pose.manifest.eye?.length, 2, id);
    const [l,t,r,b] = pose.bbox;
    assert(l >= 0 && l < r && r <= 1200 && t >= 0 && t < b && b <= 900, id);
    assert(pose.order.includes("body"), id);
    assert.equal(new Set(pose.order).size, pose.order.length, id);
    for (const clip of Object.values(pose.clips)) assert.doesNotMatch(clip, /undefined|NaN/);
  }
  let cost = Buffer.byteLength(JSON.stringify(rec));
  for (const [k,h] of Object.entries(rec.files)) {
    const opts = views.includes(k) ? {view:k} : k.startsWith("form-") ? {form:k.slice(5)} : {shiny:k};
    const src = oilFile(id, k);
    assert.deepEqual(artSrcs(info, opts), [src], id + " " + k);
    cost += verifyImage(src, id + "/" + k + "." + h + ".webp", h);
  }
  if (s.rarity === "legendary") {
    assert(objects["relic-" + id], id);
    legends++;
  }
  assert(cost <= rules.art.maxKBPerSpecies * 1000, id + " 超過容量限制");
  max = Math.max(max, cost);
}
const portraits = used.size;
for (const key of Object.keys(families)) {
  assert(objects["seal-" + key] && objects["wax-" + key], key);
}
for (const s of sets) {
  assert(objects["lamp-" + s.id] && objects["medal-" + s.id], s.id);
}
for (const item of ["gold", "silver", "bronze", "nectar", "pebble", "dew", "egg", "nest", "amber", "lens", "paper", "case"]) assert(objects[item], item);
for (const path of ["scene/bg.svg", "scene/edge.svg", "scene/terrace.svg", "scene/fog.svg", "scene/sky-night.svg", "scene/moss.svg", "scene/drip.svg", "scene/rain.svg", "page/paper.svg"]) {
  assert.match(fieldArt(path), /art\/oils\/objects\//);
}
for (const [k,h] of Object.entries(objects)) {
  const ext = k.startsWith("field-") ? ".svg" : ".webp";
  verifyImage(objectURL(k), "objects/" + k + "." + h + ext, h);
  if (k.startsWith("trace-")) assert.equal(fieldArt("trace/" + k.slice(6) + ".svg"), objectURL(k));
}
for (const key of ["glass", "view", "bird", "sun", "moon", "moss"]) assert.match(miniature[key], /^data:image\/webp;base64,UklGR/);
const actual = files(resolve(base, "art/oils"), {recursive:true}).filter(x => /\.(svg|webp)$/.test(x));
sameKeys(actual, used, "畫冊檔案不可有缺漏或舊版");
const worker = read(resolve(root, "sw.js"), "utf8");
if (worker.includes("assets/bailing/art.js")) {
  for (const file of ["oils.js", "oil-catalog.js", "objects.js", "objects-catalog.js", "lens-art.js"])
    assert(worker.includes("assets/bailing/" + file), file);
}
console.log("留白 " + blank + " 種（species.json " + species.length + " 種裡還沒有油畫、也沒有自己舊圖的）");
console.log(JSON.stringify({species:species.length, legends, forms, portraits, objects:Object.keys(objects).length, files:used.size, maxBytesPerSpecies:max, totalBytes:total}));
