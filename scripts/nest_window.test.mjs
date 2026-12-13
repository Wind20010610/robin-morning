// 早安開窗：scripts/nest-worker.js 的 /{code}/window（GET 誰開的窗、POST 我來開窗）。假的 KV、假的時鐘，不連網。
// 跑法：bun scripts/nest_window.test.mjs
const W = (await import("./nest-worker.js")).default;

let pass = 0, fail = 0;
const ok = (c, name) => { if (c) pass++; else { fail++; console.log("沒過：" + name); } };

const CODE = "NEST-AB23-CD45", A = "ABCDEFGH", B = "JKMNPQRS", OUT = "ZZZZZZZZ";
// 假 KV：記每一次寫入；`hold` 讓開窗那一格的前 n 次讀取等到 n 個都到了才一起回（兩支手機同時讀到「還沒人開」）；
// `stale` 是另一個機房還留著的舊值（KV 一分鐘內各地不保證一樣），從那個機房讀的請求拿到它
function kv(init = {}, { hold = 0, stale = null } = {}) {
  const m = new Map(Object.entries(init)), puts = [];
  let waiting = [], held = 0;
  return {
    m, puts,
    async get(k, t) {
      if (k.startsWith("win:") && held < hold) {
        held++;
        const snap = m.get(k);
        await new Promise((go) => { waiting.push(go); if (waiting.length === hold) { waiting.forEach((g) => g()); waiting = []; } });
        return snap == null ? null : t === "json" ? JSON.parse(snap) : snap;
      }
      const v = stale && k in stale ? stale[k] : m.get(k);
      return v == null ? null : t === "json" ? JSON.parse(v) : v;
    },
    async put(k, v) { puts.push(k); m.set(k, v); },
    async delete(k) { m.delete(k); },
  };
}
const yard = (extra = {}) => ({ [CODE]: JSON.stringify({ members: { [A]: "阿樹", [B]: "小月" }, feeds: [] }), ...extra });
const env0 = (store) => ({ NEST: store });

// 假時鐘：台灣時間 → Date.now() 與不帶參數的 new Date()（晚安用的是 new Date()）
const RealDate = Date;
let fake = null;
globalThis.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(fake ?? RealDate.now()); } static now() { return fake ?? RealDate.now(); } };
const at = (day, hm) => { fake = RealDate.parse(`${day}T${hm}:00+08:00`); };
const D1 = "2026-12-14", D2 = "2026-12-15";

globalThis.fetch = async (url) => { throw new Error("連到不該連的地方：" + url); };
const req = (method, body, code = CODE) => new Request(`https://w.example/${code}/window`, method === "GET" ? { method } : { method, body: typeof body === "string" ? body : JSON.stringify(body) });
const call = async (env, method, body, code) => { const r = await W.fetch(req(method, body, code), env); return { status: r.status, j: await r.json() }; };
const today = (list, d) => (list || []).filter((x) => x.d === d);
const hm = (iso) => new Date(Date.parse(iso) + 8 * 3600e3).toISOString().slice(11, 16);

{ // 1 讀：不寫
  at(D1, "07:00");
  const s = kv(yard()), env = env0(s);
  const g = await call(env, "GET");
  ok(g.status === 200 && Array.isArray(g.j.windows) && g.j.windows.length === 0, "1 還沒人開：GET 回 {windows: []}");
  const g2 = await call(env0(kv()), "GET", null, "NEST-TEST-2222");
  ok(g2.status === 200 && Array.isArray(g2.j.windows) && g2.j.windows.length === 0, "1 沒有這個院子：GET 也回 {windows: []}（部署後唯讀確認用）");
  ok(s.puts.length === 0, "1 GET 一次都不寫 KV");
}
{ // 2 先後判定
  const s = kv(yard()), env = env0(s);
  at(D1, "07:12");
  const a = await call(env, "POST", { member: A });
  ok(a.status === 200 && today(a.j.windows, D1).length === 1 && a.j.windows[0].w === A && hm(a.j.windows[0].at) === "07:12", "2 先到的阿樹 07:12 開窗，時間是 Worker 蓋的");
  ok(s.puts.length === 1 && s.puts[0] === `win:${CODE}`, "2 寫一次，寫在 win:{代碼}");
  at(D1, "08:46");
  const b = await call(env, "POST", { member: B });
  ok(b.status === 200 && today(b.j.windows, D1).length === 1 && today(b.j.windows, D1)[0].w === A, "2 後到的小月再按：回的是阿樹開的");
  const a2 = await call(env, "POST", { member: A });
  ok(a2.status === 200 && today(a2.j.windows, D1)[0].w === A && hm(today(a2.j.windows, D1)[0].at) === "07:12", "2 阿樹再按一次：還是 07:12 那一筆");
  ok(s.puts.length === 1, "2 開過以後不管誰再來都不寫（一天 1 次）");
  const g = await call(env, "GET");
  ok(today(g.j.windows, D1).length === 1 && today(g.j.windows, D1)[0].w === A, "2 GET 看到阿樹");
}
{ // 3 同時兩人：兩邊都先讀到「還沒人開」
  const s = kv(yard(), { hold: 2 }), env = env0(s);
  at(D1, "07:30");
  const [a, b] = await Promise.all([call(env, "POST", { member: A }), call(env, "POST", { member: B })]);
  ok(a.status === 200 && b.status === 200, "3 兩邊都 200");
  ok(s.puts.filter((k) => k === `win:${CODE}`).length <= 2, `3 同時兩人：最多寫 2 次（這次 ${s.puts.length} 次）`);
  const kept = today(JSON.parse(s.m.get(`win:${CODE}`)), D1);
  ok(kept.length === 1, "3 KV 裡當天只留一筆");
  const last = kept[0].w, sawA = today(a.j.windows, D1)[0]?.w, sawB = today(b.j.windows, D1)[0]?.w;
  // 後寫的那個人寫完再讀，一定讀到自己；先寫的那個人要看他重讀時對方寫了沒（KV 沒有「沒人才寫」，這一點擋不掉）
  ok((last === A ? sawA : sawB) === last, "3 後寫的人回的是自己（就是留下來的那筆）");
  console.log(`　（3 這一輪：留下 ${last === A ? "阿樹" : "小月"}；阿樹當下看到 ${sawA === A ? "自己" : "小月"}、小月當下看到 ${sawB === B ? "自己" : "阿樹"}）`);
  const ga = await call(env, "GET"), gb = await call(env, "GET");
  ok(today(ga.j.windows, D1)[0].w === last && today(gb.j.windows, D1)[0].w === last, "3 下一次打開兩支手機看到同一個人");
  const before = s.puts.length;
  await call(env, "POST", { member: A }); await call(env, "POST", { member: B });
  ok(s.puts.length === before, "3 之後再按都不寫");
}
{ // 3b 已知風險：小月那邊的機房一分鐘內還留著舊值（還沒人開），她會蓋掉阿樹；之後兩邊看到同一個人、當天只一筆、最多寫 2 次
  const s = kv(yard()), envA = env0(s);
  at(D1, "07:12");
  const a = await call(envA, "POST", { member: A });
  let stale = true; // 那個機房自己寫過以後就讀得到自己寫的
  const there = { get: (k, t) => (stale && k === `win:${CODE}` ? Promise.resolve(null) : s.get(k, t)), put: (k, v) => { stale = false; return s.put(k, v); }, delete: (k) => s.delete(k) };
  const b = await call(env0(there), "POST", { member: B });
  const kept = today(JSON.parse(s.m.get(`win:${CODE}`)), D1);
  ok(today(a.j.windows, D1)[0].w === A && today(b.j.windows, D1)[0].w === B, "3b 讀到舊值：兩人當下都看到「你開的窗」（說明.md 寫過的最壞情況）");
  ok(kept.length === 1 && s.puts.length === 2, "3b 最多寫 2 次、當天只一筆");
  const g1 = await call(envA, "GET"), g2 = await call(env0(s), "GET");
  ok(today(g1.j.windows, D1)[0].w === B && today(g2.j.windows, D1)[0].w === B, "3b 下一次打開兩邊都看到小月（手機一律畫 Worker 回的）");
}
{ // 3c 寫完重讀拿到舊值（KV 不保證寫完立刻讀得到）：回的仍是剛寫進去的清單，第一下點擊就看到自己開的窗
  const old = [{ w: B, d: "2026-12-13", at: "2026-12-12T23:05:00.000Z" }];
  const lagging = (store, back) => { let wrote = false; return { get: (k, t) => (wrote && k === `win:${CODE}` ? Promise.resolve(back == null ? null : t === "json" ? back : JSON.stringify(back)) : store.get(k, t)), put: (k, v) => { wrote = true; return store.put(k, v); }, delete: (k) => store.delete(k) }; };
  at(D1, "07:12");
  const s = kv(yard({ [`win:${CODE}`]: JSON.stringify(old) }));
  const a = await call(env0(lagging(s, old)), "POST", { member: A });
  ok(a.status === 200 && today(a.j.windows, D1)[0]?.w === A && hm(today(a.j.windows, D1)[0].at) === "07:12", "3c 重讀拿到寫之前的清單：回的還是有今天、是阿樹 07:12");
  ok(a.j.windows.length === 2 && a.j.windows[0].d === "2026-12-13" && s.puts.length === 1, "3c 前幾天的照留、只寫一次");
  const s2 = kv(yard());
  const b = await call(env0(lagging(s2, null)), "POST", { member: B });
  ok(today(b.j.windows, D1)[0]?.w === B && s2.puts.length === 1, "3c 重讀拿到空的：回的一樣有今天、是小月");
  const g = await call(env0(s2), "GET");
  ok(today(g.j.windows, D1)[0]?.w === B, "3c 之後讀得到了，GET 也是小月");
}
{ // 4 時段外不收
  const s = kv(yard()), env = env0(s);
  for (const t of ["04:59", "12:00", "12:01", "23:30", "00:10"]) {
    at(D1, t);
    const r = await call(env, "POST", { member: A });
    ok(r.status === 409 && !("windows" in r.j), `4 ${t} 不收（409，沒有 windows）`);
  }
  ok(s.puts.length === 0, "4 時段外一次都不寫");
  at(D1, "05:00");
  ok((await call(env, "POST", { member: A })).status === 200 && s.puts.length === 1, "4 05:00 整就收");
  const s2 = kv(yard()), env2 = env0(s2);
  at(D1, "11:59");
  const r = await call(env2, "POST", { member: B });
  ok(r.status === 200 && today(r.j.windows, D1)[0].w === B && s2.puts.length === 1, "4 11:59 還收");
  at(D1, "13:00");
  ok((await call(env2, "GET")).status === 200, "4 時段外 GET 照樣讀得到");
}
{ // 5 非成員與壞資料
  const s = kv(yard()), env = env0(s);
  at(D1, "07:12");
  ok((await call(env, "POST", { member: OUT })).status === 403, "5 不是院子裡的人：403");
  ok((await call(env, "POST", { member: "abc" })).status === 403, "5 怪 member：403");
  ok((await call(env, "POST", { member: { id: A, name: "阿樹" } })).status === 403, "5 member 是物件（像同步的格式）：403");
  ok((await call(env, "POST", {})).status === 403, "5 沒有 member：403");
  ok((await call(env, "POST", "not json")).status === 400, "5 壞 JSON：400");
  ok((await call(env0(kv()), "POST", { member: A })).status === 403, "5 沒有這個院子：403");
  ok((await call(env, "POST", { member: A }, "NEST-BAD")).status === 400, "5 壞代碼：400");
  const p = await W.fetch(new Request(`https://w.example/${CODE}/window`, { method: "PUT" }), env);
  ok(p.status === 405, "5 PUT：405");
  ok(s.puts.length === 0, "5 以上一次都不寫");
}
{ // 6 跨日
  const s = kv(yard()), env = env0(s);
  at(D1, "07:12"); await call(env, "POST", { member: A });
  at(D1, "23:59");
  ok(today((await call(env, "GET")).j.windows, D2).length === 0, "6 當天深夜：明天還沒人開");
  at(D2, "04:59");
  ok((await call(env, "POST", { member: B })).status === 409, "6 隔天 04:59 還不收");
  at(D2, "06:05");
  const b = await call(env, "POST", { member: B });
  ok(today(b.j.windows, D2).length === 1 && today(b.j.windows, D2)[0].w === B && today(b.j.windows, D1)[0].w === A, "6 隔天 06:05 小月開：新的一天新的一筆，昨天的阿樹還在");
  ok(s.puts.length === 2, "6 兩天各寫一次");
  // 只留最後 400 筆
  const old = []; for (let i = 0; i < 400; i++) old.push({ w: A, d: `2025-${String(1 + (i % 12)).padStart(2, "0")}-${String(1 + (i % 28)).padStart(2, "0")}`, at: "2025-01-01T00:00:00.000Z" });
  const s3 = kv(yard({ [`win:${CODE}`]: JSON.stringify(old) })), env3 = env0(s3);
  at(D1, "07:12");
  const r = await call(env3, "POST", { member: A });
  ok(r.j.windows.length === 400 && r.j.windows.at(-1).d === D1, "6 滿 400 筆：最舊的掉出去、今天的在最後");
}
{ // 7 不收手機送來的時間（沒訊號事後補送）
  const s = kv(yard()), env = env0(s);
  at(D1, "09:30");
  const r = await call(env, "POST", { member: B, at: `${D1}T06:00:00+08:00` });
  ok(r.status === 200 && hm(today(r.j.windows, D1)[0].at) === "09:30", "7 手機附的 06:00 不算，記的是 Worker 收到的 09:30");
  const keys = Object.keys(today(r.j.windows, D1)[0]).sort().join(",");
  ok(keys === "at,d,w", "7 一筆只有 w、d、at");
}
{ // 8 舊 app 不受影響：舊 app 會打的路由，回答與 KV 都跟沒有開窗時一樣；開窗也不碰別的格子
  const s = kv(yard()), env = env0(s);
  at(D1, "07:12");
  const sync = await W.fetch(new Request(`https://w.example/${CODE}`, { method: "POST", body: JSON.stringify({ member: { id: A, name: "阿樹" }, feeds: [{ d: D1, w: A, k: `${D1}/music` }] }) }), env);
  const sj = await sync.json();
  ok(sync.status === 200 && sj.feeds.length === 1 && !("windows" in sj) && !("win" in sj), "8 同步：照舊回院子，不多帶開窗");
  const ro = await (await W.fetch(new Request(`https://w.example/${CODE}`), env)).json();
  ok(Array.isArray(ro.feeds) && Object.keys(ro).sort().join(",") === "feeds,pet", "8 唯讀 GET /{code}：還是只有 feeds、pet");
  at(D1, "23:31");
  const gn = await (await W.fetch(new Request(`https://w.example/${CODE}/goodnight`, { method: "POST", body: JSON.stringify({ member: A }) }), env)).json();
  ok(Array.isArray(gn.goodnights) && gn.goodnights.length === 1 && gn.goodnights[0].n === D1, "8 晚安照舊");
  ok(!s.puts.includes(`win:${CODE}`), "8 舊 app 的同步與晚安不會寫到 win:");
  const before = new Map(s.m);
  at(D2, "07:00");
  await call(env, "POST", { member: B });
  ok([...before.keys()].every((k) => s.m.get(k) === before.get(k)), "8 開窗只寫 win:{代碼}，院子、晚安原封不動");
  ok((await W.fetch(new Request(`https://w.example/${CODE}/windows`), env)).status === 200, "8 不認得的子路徑照舊落到唯讀 GET（沒有改變）");
}

globalThis.Date = RealDate;
console.log(`早安開窗 Worker 測試：過 ${pass}、沒過 ${fail}`);
if (fail) process.exit(1);
