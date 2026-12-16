// 百靈誌「圖留白」測試（W2a，2026-12-15）。跑法：bun scripts/bailing/blank.test.mjs（全過 exit 0）
// 種數從 120 擴到 500，新種沒有圖（社長：「圖先留白」）。這裡在 species.json 之外放三種沒有圖的假新種（加第一階的下一階共四筆）
// （scripts/bailing/fixtures/blank_species.json：第一階、傳說、單種；只併進記憶體裡的種類表，不進 species.json），驗：
//   A 引擎抽得到牠們、遊戲收得進圖鑑；B art.js 給的是空位（data-bl-empty）、不借 molch2、不抓 molch2 的 manifest；
//   C 現有種的圖一點都沒變（全部還是油畫、網址跟油畫目錄一樣）；
//   D 圖鑑頁（mountBook）、遭遇頁（openMeet）真的在瀏覽器裡產生：有 Chrome 才跑（headless，沒有就印「略」，不算過）。
import { readFileSync, existsSync, rmSync } from "node:fs";
import * as E from "../../assets/bailing/world.js";

const here = decodeURIComponent(new URL(".", import.meta.url).pathname);
const root = here + "../../";
const SPECIES = JSON.parse(readFileSync(root + "assets/bailing/species.json", "utf8"));
const FAKE = JSON.parse(readFileSync(here + "fixtures/blank_species.json", "utf8")).species;
const MERGED = { ...SPECIES, species: [...SPECIES.species, ...FAKE] };
const [F1, FL, FS, F2] = FAKE; // 第一階、傳說、單種，加第一階的下一階（線要連得起來）
const FAKE_IDS = FAKE.map((x) => x.id);
const KUPFER_INDEX = readFileSync(root + "assets/bailing/art/kupfer/index.json", "utf8");

let fail = 0, pass = 0;
function ok(cond, msg) { if (cond) { pass++; console.log("  ✓ " + msg); } else { fail++; console.log("  ✗ " + msg); } }

// ——— 假的 localStorage、fetch（species.json 回併過假種的、天氣沒網路、kupfer index 讀磁碟，其餘 404）、document ———
class FakeLS {
  constructor() { this.m = new Map(); }
  get length() { return this.m.size; }
  key(i) { return [...this.m.keys()][i] ?? null; }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
}
const fetched = [];
globalThis.window = {};
globalThis.localStorage = new FakeLS();
globalThis.fetch = async (url) => {
  const u = String(url);
  fetched.push(u);
  if (u.endsWith("/species.json")) return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(MERGED)) };
  if (u.endsWith("/art/kupfer/index.json")) return { ok: true, status: 200, json: async () => JSON.parse(KUPFER_INDEX) };
  if (u.startsWith("https://api.open-meteo.com/")) throw new TypeError("Load failed");
  return { ok: false, status: 404, json: async () => ({}) };
};
const stub = () => { const el = { style: { cssText: "" }, dataset: {}, children: [], attrs: {}, classList: { add() {}, remove() {} }, setAttribute(k, v) { this.attrs[k] = v; }, append(...c) { this.children.push(...c); } }; return el; };
globalThis.document = { createElement: () => stub() };

const G = await import("../../assets/bailing/game.js");
const A = await import("../../assets/bailing/art.js");
const K = G.KEYS;
const at = (date, minutes) => { window.__blNow = { date, minutes }; };
const addDays = (d, n) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10) + n)).toISOString().slice(0, 10);

console.log("0 假種表合法：三種都不在 species.json、也沒有圖");
{
  const real = new Set(SPECIES.species.map((x) => x.id));
  ok(FAKE_IDS.every((id) => !real.has(id)), "三種的 id 都不在 species.json");
  ok(F1.stage === 1 && F1.line && F1.rarity === "common", "第一階：有進化線、stage 1、常見");
  ok(FL.rarity === "legendary" && FL.window === "fullMoon", "傳說：滿月窗口");
  ok(!FS.line && FS.rarity === "common", "單種：沒有進化線");
  ok(F1.evolve?.to === F2.id && F2.line === F1.line && F2.stage === 2, "第一階的下一階（第 4 種，讓線連得起來）：同線、stage 2");
  ok(existsSync(root + "assets/bailing/art/kupfer/" + F1.id) === false && existsSync(root + "assets/bailing/art/oils/" + F1.id) === false, "磁碟上沒有這三種的圖資料夾");
}

console.log("A1 引擎：抽得到牠們");
{
  const W = E.prepare(MERGED);
  ok(FAKE_IDS.every((id) => W.byId[id]), "prepare：四種都在 W.byId");
  ok(W.legends.some((o) => o.id === FL.id), "傳說在 W.legends");
  const hours = Array.from({ length: 72 }, (_, g) => ({ code: g % 24 >= 15 && g % 24 < 19 ? 61 : 1, temp: 20, precip: 0, visibility: 20000, cape: 0 }));
  const seen = new Set();
  const fx = { random: () => 0.5, int: () => 0, uniform: (a) => a, choice: (x) => x[0] };
  for (let k = 0; k < 240; k++) {
    const date = addDays("2026-01-01", k);
    const d = E.dayWorld(W, { date, n: 5, rise: 370, set: 1050, nextRise: 371, hours, rainDays3: [true, false, false] });
    const s = E.newState(0); s.got.zucker1 = { n: 0, via: "catch" };
    E.beginDay(W, s, d, E.makeCtx(W, d, 450), fx, null);
    for (const t of [480, 700, 1050, 1300]) {
      const ctx = E.makeCtx(W, d, t, { musicKey: "debussy" });
      const dev = "dev-" + (k % 7);
      const o = E.openNow(W, s, d, ctx, dev, (n) => (n === d.n ? d : null));
      for (const x of o.stirs) { const r = E.drawStir(W, s, ctx, E.makeRng(E.slotSeed(dev, date, x.seed)), x); if (r?.id) seen.add(r.id); }
    }
  }
  ok(seen.has(F1.id), `一般抽籤抽得到第一階（240 天 × 4 個時辰）`);
  ok(seen.has(FS.id), `一般抽籤抽得到單種`);
  const st = E.legendStir(W, FL.id, E.makeRng(7));
  ok(st.id === FL.id && st.legend === true, "傳說用 legendStir 抽得到");
  // 收：引擎層 obtain（收進 state.got），第一階帶線
  const s2 = E.newState(0), d2 = E.dayWorld(W, { date: "2026-12-08", n: 5, rise: 370, set: 1050, nextRise: 371, hours, rainDays3: [true, false, false] });
  const c2 = E.makeCtx(W, d2, 700);
  for (const id of FAKE_IDS) E.obtain(W, s2, W.byId[id], "catch", c2, fx, [], 1);
  ok(FAKE_IDS.every((id) => s2.got[id] !== undefined), "obtain：每一種都收進 state.got");
}

console.log("A2 遊戲層（game.js）：圖鑑看得到、收得進去");
{
  window.__blNow = { date: "2026-12-08", minutes: 720 };
  localStorage.setItem(K.device, "blank-dev-1");
  G.reload(); await G.ready();
  ok(G.species(F1.id)?.zh === F1.zh && G.species(FS.id)?.zh === FS.zh && G.species(FL.id)?.zh === FL.zh, "G.species：三種都讀得到");
  ok(G.dexAll().length === MERGED.species.length, `G.dexAll 數到 ${G.dexAll().length} 種（species.json ${SPECIES.species.length}＋假種 ${FAKE.length}，不寫死 120）`);
  const d0 = G.dex(F1.id);
  ok(d0 && d0.view === "silhouette" && !d0.seen && !d0.got && d0.line === F1.line && d0.step === 1 && d0.next === F2.id, "第一階：還沒遇過＝剪影、有線、第 1 階、下一階是 testneu2");
  ok(G.dex(FS.id)?.line == null && G.dex(FL.id)?.rarity === "legendary", "單種沒有線；傳說是傳說");
  at("2026-12-08", 1200); window.__blMoon = 14.8; await G.look();
  const lg = G.legends().find((x) => x.id === FL.id);
  ok(lg && lg.window === "fullMoon" && lg.open.includes("night"), "G.legends：假傳說在，滿月夜窗口開著");
  delete window.__blMoon;
  // 一隻一隻強制遇到、拋到收為止（金笛、抓準時機）
  const grant = async (extra) => { const s = JSON.parse(localStorage.getItem(K.save)); for (const [k, v] of Object.entries(extra)) s.state.items[k] = (s.state.items[k] || 0) + v; localStorage.setItem(K.save, JSON.stringify(s)); G.reload(); await G.ready(); };
  await grant({ gold: 60, silver: 60 });
  const MOM = [420, 720, 1030, 1200];
  let cur = 0;
  const catchOne = async (id) => {
    for (let tries = 0; tries < 80; tries++) {
      const k = cur++, date = addDays("2026-12-09", Math.floor(k / 4));
      at(date, MOM[k % 4]);
      if (id === FL.id) window.__blMoon = 14.8;
      window.__blForce = { id };
      const sc = await G.look();
      delete window.__blMoon;
      const s = sc.stirs.find((x) => x.status === "wait" && x.id === id);
      if (!s) continue;
      G.meet(s.uid, { nectar: 0 });
      let r, guard = 0;
      do r = G.throwBell(s.uid, { item: "gold", timing: true }); while (r.result === "stay" && ++guard < 200);
      if (r.caught) return true;
    }
    return false;
  };
  for (const id of FAKE_IDS) ok(await catchOne(id), `強制遇到 ${id} 並收到（走 meet → throwBell → 圖鑑）`);
  delete window.__blForce;
  // 傳說收到 1 次就研究滿（rules.research.count.legendary，2026-12-15 深夜放寬），看法＝典藏；其餘收到 1 次還是銅版
  for (const id of FAKE_IDS) { const d = G.dex(id), want = d.rarity === "legendary" ? "plate" : "engraving"; ok(d.got && d.seen && d.view === want, `${id} 進了圖鑑：收到、看法＝${want === "plate" ? "典藏（傳說收到即研究滿）" : "銅版"}`); }
  ok(G.house().seals.length === Object.keys(SPECIES.families).length, "族印數照 families 數");
}

console.log("B art.js：沒有圖的種給空位，不借 molch2");
{
  const before = fetched.length;
  for (const id of FAKE_IDS) {
    const info = await A.artInfo(id);
    ok(info.real === false && !info.oil && info.id === id, `${id}：real=false、不是油畫`);
    ok(!info.views.length && !info.shiny.length && !info.forms.length && !info.order.length && !info.stack.length, `${id}：views／shiny／forms／order／stack 全空`);
    ok(!/molch2/.test(info.dir) && !/molch2/.test(JSON.stringify(info.manifest)), `${id}：dir 與 manifest 沒有 molch2（${info.dir}）`);
    const combos = [{}, { view: "plate" }, { view: "sketch" }, { view: "engraving" }, { view: "silhouette" }, { shiny: "gold" }, { shiny: "moonwhite" }, { form: "summer" }, { view: "plate", shiny: "blue", form: "x" }];
    const bad = [];
    for (const o of combos) {
      const srcs = A.artSrcs(info, o), el = A.artEl(info, { ...o, alt: "x" });
      if (srcs.length || el.dataset.blEmpty === undefined || (el.dataset.blArt || "") !== "" || el.children.length) bad.push(JSON.stringify(o));
    }
    ok(bad.length === 0, `${id}：九種看法／異色／形態的組合，artSrcs 都是 []、artEl 都是 data-bl-empty 的空位${bad.length ? "；不合：" + bad.join(" ") : ""}`);
    ok(A.layers(info, {}).length === 0 && A.layerUrl(info, "body", {}) === null, `${id}：layers() 空、layerUrl 回 null（遭遇不會有骨架）`);
  }
  const calls = fetched.slice(before);
  ok(!calls.some((u) => /molch2/.test(u)), `artInfo 沒有去抓 molch2 的任何檔（這段 fetch ${calls.length} 次）`);
  ok(!calls.some((u) => FAKE_IDS.some((id) => u.includes("/" + id + "/"))), "kupfer 清單（index.json）上沒有的種，連自己的 manifest 都不探");
}

console.log("C 現有種的圖沒變：每一種都是油畫、網址跟油畫目錄一樣");
{
  const { catalog } = await import("../../assets/bailing/oil-catalog.js");
  const { oilFile } = await import("../../assets/bailing/oils.js");
  let bad = 0, n = 0;
  for (const s of SPECIES.species) {
    const info = await A.artInfo(s.id); n++;
    const el = A.artEl(info, { view: "plate" });
    if (!(info.real && info.oil && A.artSrcs(info, { view: "plate" })[0] === oilFile(s.id, "plate") && el.dataset.blEmpty === undefined && catalog[s.id])) bad++;
    for (const v of ["silhouette", "sketch", "engraving"]) if (A.artEl(info, { view: v }).dataset.blEmpty !== undefined) bad++;
  }
  ok(bad === 0 && n === SPECIES.species.length, `species.json 的 ${n} 種：典藏、剪影、速寫、銅版都有圖，沒有一個變成空位（壞 ${bad}）`);
}

// ——— D 瀏覽器裡真的產生圖鑑頁與遭遇頁（headless Chrome）———
console.log("D 圖鑑頁、遭遇頁在瀏覽器裡產生（headless Chrome）");
{
  const CHROME = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].find(existsSync);
  if (!CHROME || typeof Bun === "undefined") console.log("  略：這台沒有 Chrome（或不是 bun）——頁面層沒跑，不算過");
  else {
    const mime = { js: "text/javascript", mjs: "text/javascript", json: "application/json", html: "text/html", css: "text/css", svg: "image/svg+xml", webp: "image/webp", png: "image/png", jpg: "image/jpeg", woff2: "font/woff2", webmanifest: "application/json" };
    const server = Bun.serve({
      port: 0,
      async fetch(req) {
        const u = new URL(req.url);
        if (u.pathname === "/__species.json") return new Response(JSON.stringify(MERGED), { headers: { "content-type": "application/json" } });
        if (u.pathname === "/__result") { globalThis.__pageResult = await req.text(); return new Response("ok"); }
        const p = decodeURIComponent(u.pathname === "/" ? "/scripts/bailing/fixtures/blank_page.html" : u.pathname);
        const f = Bun.file(root + p.slice(1));
        if (!(await f.exists())) { if (!/favicon/.test(p)) globalThis.__404.push(p); return new Response("404", { status: 404 }); } // <img>、CSS 背景要的圖在這裡記下（頁面自己的 fetch 看不到）
        return new Response(f, { headers: { "content-type": mime[p.split(".").pop()] || "application/octet-stream" } });
      },
    });
    const run = async (mode) => {
      globalThis.__pageResult = null; globalThis.__404 = [];
      const profile = (process.env.TMPDIR || "/tmp") + "/blank-test-chrome-" + mode + "-" + process.pid;
      const proc = Bun.spawn([CHROME, "--headless=new", "--disable-gpu", "--no-sandbox", "--no-first-run", "--disable-extensions", "--user-data-dir=" + profile,
        "--window-size=440,900", `http://127.0.0.1:${server.port}/?mode=${mode}&ids=${FAKE_IDS.join(",")}`], { stdout: "ignore", stderr: "ignore" });
      for (let t = 0; t < 1500 && !globalThis.__pageResult; t++) await new Promise((r) => setTimeout(r, 100)); // 最多等 150 秒（真的時間）
      try { proc.kill(); } catch { /* 已結束 */ }
      await new Promise((r) => setTimeout(r, 500)); try { rmSync(profile, { recursive: true, force: true }); } catch { /* 清不掉就留著 */ }
      if (process.env.BLANK_DEBUG) console.log("   [debug " + mode + "] " + globalThis.__pageResult);
      return globalThis.__pageResult ? { ...JSON.parse(globalThis.__pageResult), notFound: [...globalThis.__404] } : null;
    };
    try {
      const b = await run("book");
      ok(!!b, "圖鑑頁：頁面有回報（沒回報＝頁面壞了或逾時）");
      if (b) {
        ok(b.errors.length === 0, `圖鑑頁：沒有丟例外或未處理的 rejection${b.errors.length ? "：" + b.errors.slice(0, 3).join("｜") : ""}`);
        ok(b.mounted, "圖鑑頁：mountBook 產生了 .bl-book");
        ok(b.pages >= 4, `圖鑑頁：翻到的頁數 ${b.pages}（目錄、假種的頁、傳說、古生靈）`);
        ok(b.empties >= 1, `圖鑑頁：假種的格子是 data-bl-empty 空位（${b.empties} 個）`);
        ok(b.molch2Imgs === 0, `圖鑑頁：假種的格子沒有借 molch2 的圖（${b.molch2Imgs} 張指到 molch2；真的 molch2 那一頁不算）`);
        ok(b.notFound.length === 0, `圖鑑頁：伺服器沒有回過任何 404（<img>、CSS 背景要的圖也算）${b.notFound.length ? "：" + b.notFound.slice(0, 3).join("｜") : ""}`);
        ok(b.brokenFetch.length === 0, `圖鑑頁：沒有去抓不存在的圖檔${b.brokenFetch.length ? "：" + b.brokenFetch.slice(0, 3).join("｜") : ""}`);
      }
      const m = await run("meet");
      ok(!!m, "遭遇頁：頁面有回報");
      if (m) {
        ok(m.notFound.length === 0, `遭遇頁：伺服器沒有回過任何 404（<img>、CSS 背景要的圖也算）${m.notFound.length ? "：" + m.notFound.slice(0, 3).join("｜") : ""}`);
        for (const r of m.results) {
          ok(r.errors.length === 0, `遭遇頁 ${r.id}：openMeet 沒有丟例外${r.errors.length ? "：" + r.errors.slice(0, 3).join("｜") : ""}`);
          ok(r.opened && r.phase && r.phase !== "load", `遭遇頁 ${r.id}：跑進了互動階段（phase=${r.phase}）`);
          ok(r.layers === 0 && r.skeletonAnim === 0, `遭遇頁 ${r.id}：舞台上沒有骨架層（${r.layers}）、沒有播呼吸甩尾的層（${r.skeletonAnim}）`);
          ok(r.blankImgs === 0, `遭遇頁 ${r.id}：沒有任何 <img> 指到 molch2（${r.blankImgs}）`);
        }
      }
    } finally { server.stop(true); }
  }
}

console.log(`\n${pass} 過、${fail} 沒過`);
process.exit(fail ? 1 : 0);
