// 換版時兩份 game.js（?v=舊、?v=新）同在記憶體、共用 localStorage：存檔版次守衛。跑法：bun scripts/bailing/twin.test.mjs
import { readFileSync } from "node:fs";
const here = decodeURIComponent(new URL(".", import.meta.url).pathname);
const SPECIES = readFileSync(here + "../../assets/bailing/species.json", "utf8");
const WX = JSON.parse(readFileSync(here + "fixtures/wx_2026-12-08.json", "utf8"));
class FakeLS {
  constructor() { this.m = new Map(); this.fail = false; }
  get length() { return this.m.size; }
  key(i) { return [...this.m.keys()][i] ?? null; }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { if (this.fail && k === "rm.bailing.save") throw new Error("quota"); this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
}
globalThis.window = { __blNow: { date: "2026-12-08", minutes: 600 } };
globalThis.localStorage = new FakeLS();
let reloads = 0;
globalThis.location = { reload() { reloads++; } };
globalThis.fetch = async (url) => {
  const u = String(url);
  if (u.endsWith("/species.json")) return { ok: true, status: 200, json: async () => JSON.parse(SPECIES) };
  if (/music\.json$/.test(u)) return { ok: false, status: 404, json: async () => ({}) };
  if (u.startsWith("https://api.open-meteo.com/")) return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(WX)) };
  throw new Error("沒想到的 fetch " + u);
};
let fail = 0;
const ok = (c, m) => { if (c) console.log("  ✓ " + m); else { fail++; console.log("  ✗ " + m); } };
const K = "rm.bailing.save", LS = () => globalThis.localStorage;
const raw = () => JSON.parse(LS().getItem(K));
const fresh = async (q) => { const G = await import("../../assets/bailing/game.js?twin=" + q); G.reload(); await G.ready(); return G; };
const touch = (G) => G.setParty([]);

console.log("1. 單一實例連續存檔：不被擋");
{
  const A = await fresh("a");
  touch(A); const r1 = LS().getItem(K); A.setParty([]); touch(A);
  ok(LS().getItem(K) !== null && !A.status().superseded && reloads === 0, "連續存檔都寫得進去");
  touch(A); ok(reloads === 0, "連續存檔沒觸發重載");
}
console.log("2. 兩份實例：B 存後 A 再存，A 被擋下（S 留著）、整頁重載");
{
  globalThis.localStorage = new FakeLS(); reloads = 0;
  const A = await fresh("a");
  const lk = await A.look(); const uid = (lk.stirs || []).map((x) => x.uid).find(Boolean);
  const B = await fresh("b");
  touch(B); const bRaw = LS().getItem(K);
  touch(A);
  ok(LS().getItem(K) === bRaw, "localStorage 仍是 B 的內容");
  ok(A.status().superseded === true && A.status().ready === true, "A superseded=true、記憶體還在");
  ok(reloads === 1, "A 呼叫 location.reload 一次");
  let threw = null;
  try { if (uid) A.meet(uid); else threw = "no uid"; } catch (e) { threw = e; }
  ok(threw === null, "擋下後 A 呼叫 save 後還用 S 的 meet() 不丟例外");
  touch(A);
  ok(LS().getItem(K) === bRaw && reloads === 1, "A 之後再 save 仍不寫、不再重載");
  A.reload(); await A.ready();
  ok(A.status().superseded === false, "reload 後 superseded 回 false");
  ok(LS().getItem(K) === bRaw, "A 重讀後讀到 B 的存檔（原文沒變）");
  touch(A);
  ok(!A.status().superseded && A.status().saved && reloads === 1, "A 重讀後可正常存");
}
console.log("3. 舊引擎（不帶任何標記）寫過：新引擎被擋、不蓋");
{
  globalThis.localStorage = new FakeLS(); reloads = 0;
  const A = await fresh("a"); touch(A);
  const o = raw(); o.state.legacyMark = 1; LS().setItem(K, JSON.stringify(o)); // 模擬舊引擎直接改寫
  const old = LS().getItem(K);
  touch(A);
  ok(LS().getItem(K) === old && A.status().superseded && reloads === 1, "新引擎被擋下、重載一次、原文沒被蓋");
}
console.log("3b. 沒存檔的老路：新玩家照存；存檔鍵被刪後再存會被擋");
{
  globalThis.localStorage = new FakeLS(); reloads = 0;
  const A = await fresh("a"); touch(A);
  ok(LS().getItem(K) !== null && reloads === 0, "沒存檔起手可存");
  LS().removeItem(K); touch(A);
  ok(LS().getItem(K) === null && A.status().superseded && reloads === 1, "存檔鍵被刪後再存：被擋、不重建");
}
console.log("3c. 沒有 rev 欄位的舊存檔照樣可讀可存");
{
  globalThis.localStorage = new FakeLS(); reloads = 0;
  const A = await fresh("a"); touch(A);
  const o = raw(); delete o.rev; LS().setItem(K, JSON.stringify(o));
  A.reload(); await A.ready(); touch(A);
  ok(reloads === 0 && !A.status().superseded, "讀進來後存成功");
}
console.log("3d. 打字中被擋：不立刻重載，hashchange 後重載一次");
{
  globalThis.localStorage = new FakeLS(); reloads = 0;
  const A = await fresh("a"), B = await fresh("b");
  touch(B);
  const hs = []; let blurFn = null;
  window.addEventListener = (ev, fn) => { if (ev === "hashchange") hs.push(fn); };
  globalThis.document = { activeElement: { tagName: "INPUT", addEventListener: (ev, fn) => { if (ev === "blur") blurFn = fn; } } };
  touch(A);
  ok(A.status().superseded && reloads === 0, "被擋下但打字中：還沒重載");
  hs.forEach((f) => f()); blurFn && blurFn(); hs.forEach((f) => f());
  ok(reloads === 1, "hashchange／blur 後只重載一次");
  delete globalThis.document; delete window.addEventListener;
}
console.log("3e. 寶箱：被擋下那筆重載後不重領");
{
  globalThis.localStorage = new FakeLS(); reloads = 0;
  window.__blNow = { date: "2027-01-06", minutes: 720 };
  const A = await fresh("a"), B = await fresh("b");
  const rb = B.gift();
  ok(rb && JSON.parse(LS().getItem(K)).state.gifts.length === 1, "B 領到寶箱、寫進存檔");
  const bRaw = LS().getItem(K);
  A.gift(); // A 的記憶體看不到 B 領過；A 寫不進去
  ok(LS().getItem(K) === bRaw && A.status().superseded, "A 那一筆被擋下、沒蓋掉");
  A.reload(); await A.ready();
  ok(A.gift() === null && raw().state.gifts.length === 1, "A 重載後不再領、gifts 仍是 1");
  window.__blNow = { date: "2026-12-08", minutes: 600 };
}
console.log("3f. 壞檔（blocked）：照舊不寫也不重載");
{
  globalThis.localStorage = new FakeLS(); reloads = 0;
  LS().setItem(K, "{壞");
  const A = await fresh("a"); touch(A);
  ok(A.status().blocked && !A.status().superseded && LS().getItem(K) === "{壞" && reloads === 0, "壞檔原樣、不重載");
}
console.log("4. 寫入失敗後下一次仍能存");
{
  globalThis.localStorage = new FakeLS(); reloads = 0;
  const A = await fresh("a"); touch(A);
  LS().fail = true; touch(A);
  ok(A.status().saved === false && reloads === 0, "寫不進去：saved=false、不重載");
  LS().fail = false; touch(A);
  ok(A.status().saved === true && reloads === 0, "下一次照常存");
}
console.log("5. 壞檔不寫回（blocked 不變）");
{
  globalThis.localStorage = new FakeLS(); reloads = 0;
  LS().setItem(K, "{壞");
  const A = await fresh("a"); touch(A);
  ok(A.status().blocked && LS().getItem(K) === "{壞" && reloads === 0, "壞檔原樣、不重載");
}
console.log(fail ? `失敗 ${fail}` : "全過");
process.exit(fail ? 1 : 0);
