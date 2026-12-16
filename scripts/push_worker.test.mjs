// 推播搬到 Worker 第一組（出刊、試推）與第二組（補刊完成／放棄、午間與晚間提醒、晚安、百靈誌稀有現身）：scripts/nest-worker.js 的 /push/* 與 scheduled。假 KV、假網站、假推播服務、固定時間，不連網。
// 預期文案與雜湊由 scripts/push.py（Python）算出後抄在這裡。跑法：bun scripts/push_worker.test.mjs
import { deriveKeys } from "./push-crypto.mjs";
import { unb64u, b64u } from "./push-crypto.mjs";

const W = (await import("./nest-worker.js")).default;
let pass = 0, fail = 0;
const failed = [];
const ok = (c, name) => { if (c) pass++; else { fail++; failed.push("沒過：" + name); } };

function kv(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    m,
    async get(k, t) { const v = m.get(k); return v == null ? null : t === "json" ? JSON.parse(v) : v; },
    async put(k, v) { m.set(k, v); },
    async delete(k) { m.delete(k); },
    async list({ prefix = "" } = {}) { return { keys: [...m.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }; },
  };
}
const SITE = "https://wiener-morgen-private.duckdns.org";
const tw = (date, hm) => Date.parse(`${date}T${hm}:00+08:00`); // 固定時間（台灣）

// 假裝置：真的 P-256 金鑰，才過得了 parseSub，也才解得開 Worker 送的加密內容
async function device(endpoint) {
  const kp = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const pub = new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return { endpoint, keys: { p256dh: b64u(pub), auth: b64u(auth) }, _priv: await crypto.subtle.exportKey("jwk", kp.privateKey), _pub: pub, _auth: auth };
}
const pubOf = (d) => ({ endpoint: d.endpoint, keys: d.keys });
async function decrypt(d, body) { // RFC 8291 接收端
  const salt = body.slice(0, 16), idlen = body[20], asPublic = body.slice(21, 21 + idlen), ct = body.slice(21 + idlen);
  const { cek, nonce } = await deriveKeys({ asPrivateJwk: d._priv, asPublic, uaPublic: d._pub, auth: d._auth, salt, swap: true });
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
  const pt = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, key, ct));
  let n = pt.length; while (n && pt[n - 1] === 0) n--; // 去掉尾端的 0x02 分隔與補零
  return JSON.parse(new TextDecoder().decode(pt.slice(0, n - 1)));
}

// 假網路
let pushMode = {}, site = {}, pushes = [], pushStatus = {}, siteCalls = [], logs = [];
let aiApi = async () => { throw new Error("這個測試不該呼叫 Anthropic"); }, aiCalls = 0;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url));
  if (u.origin === "https://api.anthropic.com") { aiCalls++; return aiApi(url, init); }
  if (u.origin === SITE) {
    siteCalls.push(u.pathname + u.search);
    const f = site[u.pathname.slice(1)];
    return f === undefined ? new Response("no", { status: 404 }) : new Response(JSON.stringify(f), { status: 200 });
  }
  pushes.push({ endpoint: String(url), headers: init.headers, body: init.body });
  const mode = pushMode[String(url)];
  if (mode === "throw") throw new TypeError("network down");
  if (mode === "hang") return new Promise(() => {});
  const st = pushStatus[String(url)] ?? 201;
  return new Response("", { status: st });
};
const origErr = console.error, origLog = console.log;
console.error = (...a) => logs.push(a.join(" ")); console.log = (...a) => logs.push(a.join(" "));
const say = origLog;

const req = (path, method = "POST", body) => new Request("https://w.example" + path, { method, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
const call = (env, path, method, body) => W.fetch(req(path, method, body), env);
const kindsOf = async (d) => { const out = []; for (const p of pushes) if (p.endpoint === d.dev.endpoint) out.push((await decrypt(d.dev, p.body)).kind); return out; };
const tick = (env, when) => W.scheduled({ scheduledTime: when }, env);

let hashSeq = 0;
// 登記 n 台裝置並回傳 [{dev, hash}]；brief 名單由呼叫端決定
async function enroll(env, n, host = "web.push.apple.com") {
  const out = [];
  for (let i = 0; i < n; i++) {
    const dev = await device(`https://${host}/ep${++hashSeq}`);
    const r = await call(env, "/push/sub", "POST", { subscription: pubOf(dev) });
    out.push({ dev, hash: (await r.json()).hash });
  }
  return out;
}
const issueRow = (date, o = {}) => ({ date, titled: true, missing: [], promise: true, reserve_heavy: false, ...o });
const freshEnv = async (extra = {}) => { const env = { NEST: kv(), TOGETHER: "9999-01-01", ...extra }; await call(env, "/push/init", "POST"); return env; };
const reset = () => { pushes = []; siteCalls = []; logs = []; pushStatus = {}; pushMode = {}; };

// Python（scripts/push.py）算出的預期文案與雜湊
const PY = {
  "2026-12-17": { kind: "issue", date: "2026-12-17", title: "油墨還沒乾，日子已經開始", body: "先讀一段，再去當大人。", url: "./#/", tag: "issue-2026-12-17", badge: 1 },
  "2026-12-18": { kind: "issue", date: "2026-12-18", title: "報童在門口，開門", body: "病人進來前讀得完，別裝忙。", url: "./#/", tag: "issue-2026-12-18", badge: 1 },
  "2026-12-20": { kind: "issue", date: "2026-12-20", title: "出爐了，趁熱", body: "今天也沒有廣告，只有正事和閒事。", url: "./#/", tag: "issue-2026-12-20", badge: 1 },
  partial1: { kind: "issue", date: "2026-12-17", title: "早安，今天少一欄", body: "「天亮以前，世界與台灣」沒趕上，其餘先讀。", url: "./#/", tag: "issue-2026-12-17", badge: 1 },
  partial2: { kind: "issue", date: "2026-12-17", title: "早安，今天少幾欄", body: "「診間裡站得住的證據」、「天亮以前，世界與台灣」沒趕上，其餘先讀。", url: "./#/", tag: "issue-2026-12-17", badge: 1 },
  promise: { kind: "issue", date: "2026-12-17", title: "早安，今天少一欄", body: "「診間裡站得住的證據」沒趕上，其餘先讀。", url: "./#/", tag: "issue-2026-12-17", badge: 1 },
  late: { title: "早安，今天這期延到下午", body: "本週的 AI 額度凌晨用完了。週日不拿備稿充數：下午 3 點額度重置後整期重寫，出齊再叫你。", url: "./#/", tag: "issue-2026-12-20" },
};
const D = "2026-12-17", flag = (d, h) => `push:sent:issue:${d}:${h}`;
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const keys = (o) => Object.keys(o).join(",");

{ // 時間：07:25 不送；07:30 送；07:35 不重送
  reset(); const env = await freshEnv(); const [a] = await enroll(env, 1);
  site = { "content/push-brief.json": { push: [a.hash], issues: [issueRow(D)] }, "content/late.json": {}, "content/push-ping.json": {} };
  await tick(env, tw(D, "07:25")); ok(pushes.length === 0, "07:25 不送");
  await tick(env, tw(D, "07:30")); ok(pushes.length === 1, "07:30 有刊就送");
  const p = pushes[0], h = p.headers;
  ok(p.endpoint === a.dev.endpoint && h.TTL === "14400" && h.Urgency === "high" && h["Content-Encoding"] === "aes128gcm" && h.Authorization.startsWith("vapid t="), "送的標頭：TTL 14400、Urgency high、aes128gcm、vapid");
  ok(eq(await decrypt(a.dev, p.body), PY[D]), "07:30 的內容與 push.py 的出刊文案一字不差");
  ok(String(env.NEST.m.get(flag(D, a.hash))).startsWith("sent 2026-12-16T23:30"), "先寫旗標（pending＋時間），2xx 後改記 sent");
  await tick(env, tw(D, "07:35")); ok(pushes.length === 1, "07:35 不重送");
  ok(!JSON.stringify(logs).includes("9999-01-01"), "紀錄裡沒有 TOGETHER");
  const vp = (await (await call(env, "/push/key", "GET")).text()), priv = JSON.parse(env.NEST.m.get("push:vapid")).privateJwk.d;
  ok(!vp.includes(priv) && !JSON.stringify(logs).includes(priv), "公鑰回應與紀錄都沒有私鑰");
  ok(siteCalls.every((c) => /\?t=\d+$/.test(c)) && siteCalls.filter((c) => c.startsWith("/content/index.json")).length === 0, "只讀小檔、每次帶 ?t= 破快取，不碰 index.json");
}
{ // 07:30 網站沒當日刊不送，07:40 有了才送
  reset(); const env = await freshEnv(); const [a] = await enroll(env, 1);
  site = { "content/push-brief.json": { push: [a.hash], issues: [issueRow("2026-12-16")] }, "content/late.json": {}, "content/push-ping.json": {} };
  await tick(env, tw(D, "07:30")); ok(pushes.length === 0, "07:30 還沒當日刊：不送");
  site["content/push-brief.json"].issues.unshift(issueRow(D));
  await tick(env, tw(D, "07:40")); ok(pushes.length === 1 && eq(await decrypt(a.dev, pushes[0].body), PY[D]), "07:40 有了才送");
}
{ // 刊期有資料夾但沒有標題（titled false）也不算有刊；10:55 還送、11:05 不送
  reset(); const env = await freshEnv(); const [a] = await enroll(env, 1);
  site = { "content/push-brief.json": { push: [a.hash], issues: [issueRow(D, { titled: false })] }, "content/late.json": {}, "content/push-ping.json": {} };
  await tick(env, tw(D, "07:30")); ok(pushes.length === 0, "沒有標題不算有刊");
  site["content/push-brief.json"].issues = [issueRow(D)];
  await tick(env, tw(D, "11:05")); ok(pushes.length === 0, "11:05 不送");
  await tick(env, tw(D, "10:55")); ok(pushes.length === 1, "10:55 仍在時限內，送");
}
{ // 缺欄文案：平日等到 07:40；一欄、兩欄、補上會再叫你
  for (const [name, row] of [["partial1", { missing: ["「天亮以前，世界與台灣」"], promise: false }], ["partial2", { missing: ["「診間裡站得住的證據」", "「天亮以前，世界與台灣」"], promise: false }], ["promise", { missing: ["「診間裡站得住的證據」"], promise: true }]]) {
    reset(); const env = await freshEnv(); const [a] = await enroll(env, 1);
    site = { "content/push-brief.json": { push: [a.hash], issues: [issueRow(D, row)] }, "content/late.json": {}, "content/push-ping.json": {} };
    await tick(env, tw(D, "07:30")); ok(pushes.length === 0, `${name}：07:30 缺欄先等補位`);
    await tick(env, tw(D, "07:40")); ok(pushes.length === 1 && eq(await decrypt(a.dev, pushes[0].body), PY[name]), `${name}：07:40 缺欄文案與 push.py 一字不差`);
  }
  reset(); const env = await freshEnv(); const [a] = await enroll(env, 1);
  site = { "content/push-brief.json": { push: [a.hash], issues: [issueRow(D, { reserve_heavy: true })] }, "content/late.json": {}, "content/push-ping.json": {} };
  await tick(env, tw(D, "07:30")); const j = await decrypt(a.dev, pushes[0].body);
  ok(j.body === "昨晚排班沒跑完，今天多數是備稿。" + PY[D].body, "備稿過半：前面加那一句");
}
{ // 週日：缺欄等到 08:15；補刊保留中改發 late_notice（07:30 就發）
  const S = "2026-12-20";
  reset(); let env = await freshEnv(); let [a] = await enroll(env, 1);
  site = { "content/push-brief.json": { push: [a.hash], issues: [issueRow(S, { missing: ["「x」"] })] }, "content/late.json": {}, "content/push-ping.json": {} };
  await tick(env, tw(S, "08:10")); ok(eq(await kindsOf(a), []), "週日缺欄 08:10 出刊通知還等（週日的檢查要到 08:15 才看）");
  await tick(env, tw(S, "08:15")); ok(eq(await kindsOf(a), ["issue", "alert"]), "週日缺欄 08:15 才發出刊通知，接著 08:15 的檢查叫缺欄");
  reset(); env = await freshEnv(); [a] = await enroll(env, 1);
  site = { "content/push-brief.json": { push: [a.hash], issues: [issueRow(S, { missing: ["「x」"] })] }, "content/late.json": { [S]: { state: "waiting" } }, "content/push-ping.json": {} };
  await tick(env, tw(S, "07:30")); ok(pushes.length === 1 && eq(await decrypt(a.dev, pushes[0].body), PY.late), "補刊保留中：07:30 發 late_notice，與 push.py 一字不差");
  reset(); env = await freshEnv(); [a] = await enroll(env, 1);
  site = { "content/push-brief.json": { push: [a.hash], issues: [] }, "content/late.json": { [S]: { state: "regenerating" } }, "content/push-ping.json": {} };
  await tick(env, tw(S, "07:30")); ok(pushes.length === 1, "regenerating 同樣發 late_notice，就算網站沒有當日刊");
  reset(); site["content/late.json"] = { [S]: { state: "done" } }; env = await freshEnv(); [a] = await enroll(env, 1);
  site["content/push-brief.json"] = { push: [a.hash], issues: [] };
  await tick(env, tw(S, "07:30")); ok(pushes.length === 0, "補刊 done 且網站沒有當日刊：不發 late_notice");
}
{ // 失敗處理：410／404 刪訂閱；403 不刪訂閱、旗標改記放棄、不再試；5xx 旗標改記 retry、下一輪再試
  reset(); const env = await freshEnv(); const [a, b, c, d] = await enroll(env, 4);
  site = { "content/push-brief.json": { push: [a.hash, b.hash, c.hash, d.hash], issues: [issueRow(D)] }, "content/late.json": {}, "content/push-ping.json": {} };
  pushStatus = { [a.dev.endpoint]: 410, [b.dev.endpoint]: 404, [c.dev.endpoint]: 403, [d.dev.endpoint]: 500 };
  await tick(env, tw(D, "07:30"));
  ok(!env.NEST.m.has(`push:sub:${a.hash}`) && !env.NEST.m.has(`push:sub:${b.hash}`), "410、404 刪該訂閱");
  ok(env.NEST.m.has(`push:sub:${c.hash}`) && env.NEST.m.has(`push:sub:${d.hash}`), "403、500 不刪訂閱");
  ok(String(env.NEST.m.get(flag(D, a.hash))).startsWith("pending") && String(env.NEST.m.get(flag(D, b.hash))).startsWith("pending") && String(env.NEST.m.get(flag(D, c.hash))).startsWith("failed #1") && String(env.NEST.m.get(flag(D, d.hash))).startsWith("retry #1"), "404／410 旗標保留；403 記 failed、5xx 記 retry（都不刪）");
  pushes = []; pushStatus = {};
  await tick(env, tw(D, "07:35"));
  ok(pushes.length === 1 && pushes[0].endpoint === d.dev.endpoint, "下一輪只重試 500 那台（403 放棄、410／404 已刪的不再送）");
  ok(String(env.NEST.m.get(flag(D, d.hash))).startsWith("sent") && String(env.NEST.m.get(flag(D, d.hash))).endsWith("#2"), "重試成功：旗標記 sent（第 2 次）");
}
{ // 名單外的雜湊不送；名單內但 KV 沒訂閱就略過
  reset(); const env = await freshEnv(); const [a, b] = await enroll(env, 2);
  site = { "content/push-brief.json": { push: [a.hash, "0123456789abcdef"], issues: [issueRow(D)] }, "content/late.json": {}, "content/push-ping.json": {} };
  await tick(env, tw(D, "07:30"));
  ok(pushes.length === 1 && pushes[0].endpoint === a.dev.endpoint, "只送名單內且有訂閱的；名單外的 b 不送");
}
{ // 沒有金鑰：報錯、不重產、不寫旗標
  reset(); const env = { NEST: kv() }; const dev = await device("https://web.push.apple.com/nokey");
  const h = (await (await call(env, "/push/sub", "POST", { subscription: pubOf(dev) })).json()).hash;
  site = { "content/push-brief.json": { push: [h], issues: [issueRow(D)] }, "content/late.json": {}, "content/push-ping.json": {} };
  await tick(env, tw(D, "07:30"));
  ok(pushes.length === 0 && !env.NEST.m.has("push:vapid") && !env.NEST.m.has("push:vapid:lock") && !env.NEST.m.has(flag(D, h)), "沒金鑰：不發、不重產、不寫旗標");
  ok(logs.some((l) => l.includes("push:vapid missing")), "沒金鑰：紀錄裡有報錯");
}
{ // 登記：白名單
  const env = await freshEnv(); const bad = [];
  for (const host of ["web.push.apple.com.attacker.com", "evilweb.push.apple.com", "attacker.com", "fcm.googleapis.com.evil.io", "push.apple.com", "localhost"]) {
    const dev = await device(`https://${host}/x`);
    bad.push((await call(env, "/push/sub", "POST", { subscription: pubOf(dev) })).status);
  }
  ok(bad.every((s) => s === 400), "白名單擋住 attacker 網域與相似網域：" + bad);
  const other = [await device("http://web.push.apple.com/x"), await device("https://web.push.apple.com:8443/x"), await device("https://u:p@web.push.apple.com/x")];
  ok((await Promise.all(other.map(async (d) => (await call(env, "/push/sub", "POST", { subscription: pubOf(d) })).status))).every((s) => s === 400), "http、非預設埠、帶帳密都擋");
  const good = [];
  for (const host of ["web.push.apple.com", "fcm.googleapis.com", "updates.push.services.mozilla.com", "wns2.notify.windows.com", "notify.windows.com"]) {
    const dev = await device(`https://${host}/x`); good.push((await call(env, "/push/sub", "POST", { subscription: pubOf(dev) })).status);
  }
  ok(good.every((s) => s === 200), "四個白名單網域（含 .notify.windows.com 子網域）收：" + good);
  const badKey = await device("https://web.push.apple.com/k"); badKey.keys.p256dh = b64u(new Uint8Array(65));
  ok((await call(env, "/push/sub", "POST", { subscription: pubOf(badKey) })).status === 400, "p256dh 不是合法的點：擋");
  ok((await call(env, "/push/sub", "POST", "not json")).status === 400, "亂七八糟的內容：400");
}
{ // 登記：RMP1 代碼、雜湊與 Python 一致、重登不重複
  const env = await freshEnv();
  const dev = await device("https://web.push.apple.com/abc"), code = "RMP1." + b64u(new TextEncoder().encode(JSON.stringify({ endpoint: dev.endpoint, expirationTime: null, keys: dev.keys })));
  const r = await call(env, "/push/sub", "POST", code), j = await r.json();
  ok(r.status === 200 && j.hash === "3333140aac13e319" && j.count === 1, "裝置代碼（純文字）登記；雜湊等於 push.py endpoint_hash");
  const r2 = await call(env, "/push/sub", "POST", { code: " " + code.slice(0, 20) + "\n" + code.slice(20) });
  ok((await r2.json()).count === 1 && env.NEST.m.size === 3, "{code} 也收；同一台重登不增加（vapid、lock、一台）");
  const d2 = await device("https://fcm.googleapis.com/fcm/send/xyz");
  ok((await (await call(env, "/push/sub", "POST", { subscription: pubOf(d2) })).json()).hash === "f9520ca5ef59da40", "第二個雜湊也與 Python 一致");
  { const st = JSON.parse(env.NEST.m.get("push:sub:3333140aac13e319")); ok(Object.keys(st).sort().join() === "at,endpoint,keys" && st.endpoint === dev.endpoint && eq(st.keys, dev.keys) && typeof st.at === "number", "存的只有 endpoint、keys、登記時間"); }
}
{ // 上限 8
  const env = await freshEnv(); const rs = [];
  for (let i = 0; i < 9; i++) rs.push((await call(env, "/push/sub", "POST", { subscription: pubOf(await device(`https://web.push.apple.com/lim${i}`)) })).status);
  ok(rs.slice(0, 8).every((s) => s === 200) && rs[8] === 429, "第 9 台（都淘汰不了）429：" + rs);
  const again = await call(env, "/push/sub", "POST", { subscription: pubOf(await device("https://web.push.apple.com/lim0")) });
  ok(again.status === 200, "已登記的那台重登不受上限影響");
}
{ // 名額滿：淘汰「不在名單且超過 24 小時」的舊訂閱；名單內的、剛登記的不動；都淘汰不了才 429
  reset(); const env = await freshEnv(); const hs = [];
  for (let i = 0; i < 8; i++) { const d = await device(`https://web.push.apple.com/ev${i}`); const r = await (await call(env, "/push/sub", "POST", { subscription: pubOf(d) })).json(); hs.push(r.hash); }
  const old = Date.now() - 30 * 3600e3, set = (h, at) => { const v = JSON.parse(env.NEST.m.get(`push:sub:${h}`)); v.at = at; env.NEST.m.set(`push:sub:${h}`, JSON.stringify(v)); };
  set(hs[0], old); set(hs[1], old - 1000); set(hs[2], old); // 0、1、2 老；0 在名單內
  site = { "content/push-brief.json": { push: [hs[0]], issues: [] } };
  const n1 = await device("https://web.push.apple.com/ev-new1");
  const r1 = await call(env, "/push/sub", "POST", { subscription: pubOf(n1) });
  ok(r1.status === 200 && !env.NEST.m.has(`push:sub:${hs[1]}`) && env.NEST.m.has(`push:sub:${hs[0]}`) && env.NEST.m.has(`push:sub:${hs[2]}`) && env.NEST.m.has(`push:sub:${(await r1.json()).hash}`), "滿了：淘汰最舊的非名單訂閱（1），名單內的 0 與其他不動，新的收下");
  const r2 = await call(env, "/push/sub", "POST", { subscription: pubOf(await device("https://web.push.apple.com/ev-new2")) });
  ok(r2.status === 200 && !env.NEST.m.has(`push:sub:${hs[2]}`) && env.NEST.m.has(`push:sub:${hs[0]}`), "再來一台：淘汰 2");
  const r3 = await call(env, "/push/sub", "POST", { subscription: pubOf(await device("https://web.push.apple.com/ev-new3")) });
  ok(r3.status === 429 && env.NEST.m.has(`push:sub:${hs[0]}`), "剩下的不是名單內就是剛登記：429");
  site = {}; set(hs[0], old); // 名單讀不到：不淘汰任何人
  const r4 = await call(env, "/push/sub", "POST", { subscription: pubOf(await device("https://web.push.apple.com/ev-new4")) });
  ok(r4.status === 429 && env.NEST.m.has(`push:sub:${hs[0]}`), "名單讀不到：不淘汰、429");
}
{ // 同一個 endpoint 換一組 keys：覆寫，不回 409（就算名額已滿）
  const env = await freshEnv(); const devs = [];
  for (let i = 0; i < 8; i++) { const d = await device(`https://web.push.apple.com/sw${i}`); devs.push(d); await call(env, "/push/sub", "POST", { subscription: pubOf(d) }); }
  const fresh = await device(devs[3].endpoint), h = await (async () => (await (await call(env, "/push/sub", "POST", { subscription: pubOf(fresh) })).json()))();
  const st = JSON.parse(env.NEST.m.get(`push:sub:${h.hash}`));
  ok(h.count === 8 && st.keys.p256dh === fresh.keys.p256dh && st.keys.auth === fresh.keys.auth && st.keys.p256dh !== devs[3].keys.p256dh, "同 endpoint 換 keys：200、新 keys 覆寫、名額不變");
  const r = await call(env, "/push/sub", "POST", { subscription: pubOf(fresh) }); ok(r.status === 200, "同樣的再登一次：200");
}
{ // 旗標：寫不進就不送；5xx 後旗標刪、下一輪只重送一次；2xx 後不重送
  reset(); let env = await freshEnv(); const [a] = await enroll(env, 1);
  site = { "content/push-brief.json": { push: [a.hash], issues: [issueRow(D)] }, "content/late.json": {}, "content/push-ping.json": {} };
  const put0 = env.NEST.put; env.NEST.put = async (k, ...r) => { if (k.startsWith("push:sent:")) throw new Error("KV put limit exceeded"); return put0.call(env.NEST, k, ...r); };
  await tick(env, tw(D, "07:30")); await tick(env, tw(D, "07:35"));
  ok(pushes.length === 0 && logs.some((l) => l.includes("not sent")), "旗標寫不進：不送、紀錄一行（下一輪仍不送）");
  env.NEST.put = put0; pushStatus = { [a.dev.endpoint]: 503 };
  await tick(env, tw(D, "07:40")); ok(pushes.length === 1 && String(env.NEST.m.get(flag(D, a.hash))).startsWith("retry #1"), "5xx：送了一次、旗標改記 retry");
  pushStatus = {}; await tick(env, tw(D, "07:45")); ok(pushes.length === 2 && String(env.NEST.m.get(flag(D, a.hash))).startsWith("sent"), "下一輪重送，成功後旗標在");
  await tick(env, tw(D, "07:50")); await tick(env, tw(D, "07:55")); ok(pushes.length === 2, "2xx 後不再重送");
  // 5xx 之後連旗標都改不掉：紀錄、不爆、不重送
  reset(); env = await freshEnv(); const [b] = await enroll(env, 1);
  site["content/push-brief.json"] = { push: [b.hash], issues: [issueRow(D)] }; pushStatus = { [b.dev.endpoint]: 500 };
  { const put2 = env.NEST.put; let n = 0; env.NEST.put = async (k, ...r) => { if (k.startsWith("push:sent:") && ++n > 1) throw new Error("KV down"); return put2.call(env.NEST, k, ...r); }; }
  await tick(env, tw(D, "07:30")); await tick(env, tw(D, "07:35")); await tick(env, tw(D, "07:40"));
  ok(pushes.length === 1 && logs.some((l) => l.includes("flag not overwritten")) && String(env.NEST.m.get(flag(D, b.hash))).startsWith("pending"), "改記 retry 失敗：紀錄、旗標卡在 pending、寧可漏一則也不重送");
  // 試推：逐台旗標；一台旗標寫不進，那台不送，其他照送；id 在整輪後才記
  reset(); env = await freshEnv(); const [c, d] = await enroll(env, 2);
  site = { "content/push-brief.json": { push: [c.hash, d.hash], issues: [] }, "content/late.json": {}, "content/push-ping.json": { id: "q1" } };
  const put1 = env.NEST.put; env.NEST.put = async (k, ...r) => { if (k === `push:sent:ping:q1:${c.hash}`) throw new Error("limit"); return put1.call(env.NEST, k, ...r); };
  await tick(env, tw(D, "15:00"));
  ok(pushes.length === 1 && pushes[0].endpoint === d.dev.endpoint && env.NEST.m.get("push:ping:last") === "q1", "試推：旗標寫不進的那台不送，另一台送，id 整輪後記");
}
{ // 名單空／沒有 at：名額滿不淘汰；網路錯誤、逾時、5xx 後刪旗標與 KV 一秒一寫的間隔
  const full = async (briefPush) => {
    reset(); const env = await freshEnv(); const hs = [];
    for (let i = 0; i < 8; i++) hs.push((await (await call(env, "/push/sub", "POST", { subscription: pubOf(await device(`https://web.push.apple.com/em${hashSeq++}`)) })).json()).hash);
    return { env, hs };
  };
  const setAt = (env, h, at) => { const v = JSON.parse(env.NEST.m.get(`push:sub:${h}`)); if (at === undefined) delete v.at; else v.at = at; env.NEST.m.set(`push:sub:${h}`, JSON.stringify(v)); };
  const old = Date.now() - 30 * 3600e3;
  let { env, hs } = await full(); for (const h of hs) setAt(env, h, old);
  site = { "content/push-brief.json": { push: [], issues: [] } };
  let r = await call(env, "/push/sub", "POST", { subscription: pubOf(await device("https://web.push.apple.com/em-a")) });
  ok(r.status === 429 && hs.every((h) => env.NEST.m.has(`push:sub:${h}`)), "名單空陣列：名額滿不淘汰、429");
  site = { "content/push-brief.json": { issues: [] } };
  r = await call(env, "/push/sub", "POST", { subscription: pubOf(await device("https://web.push.apple.com/em-b")) });
  ok(r.status === 429 && hs.every((h) => env.NEST.m.has(`push:sub:${h}`)), "名單沒有 push 欄：不淘汰、429");
  for (const h of hs) setAt(env, h, undefined);
  site = { "content/push-brief.json": { push: ["0123456789abcdef"], issues: [] } };
  r = await call(env, "/push/sub", "POST", { subscription: pubOf(await device("https://web.push.apple.com/em-c")) });
  ok(r.status === 429 && hs.every((h) => env.NEST.m.has(`push:sub:${h}`)), "沒有 at 的訂閱不淘汰（名單非空也一樣）：429");
  setAt(env, hs[0], old);
  r = await call(env, "/push/sub", "POST", { subscription: pubOf(await device("https://web.push.apple.com/em-d")) });
  ok(r.status === 200 && !env.NEST.m.has(`push:sub:${hs[0]}`) && hs.slice(1).every((h) => env.NEST.m.has(`push:sub:${h}`)), "名單非空：只淘汰有 at、不在名單、超過 24 小時的那台");

  // 刪旗標：記下 KV put／delete 到達的時間
  const timed = (env) => { const t = { put: [], del: [] }; const p0 = env.NEST.put, d0 = env.NEST.delete;
    env.NEST.put = async (k, ...a) => { if (k.startsWith("push:sent:")) t.put.push(Date.now()); return p0.call(env.NEST, k, ...a); };
    env.NEST.delete = async (k) => { if (k.startsWith("push:sent:")) t.del.push(Date.now()); return d0.call(env.NEST, k); }; return t; };
  const setT0 = globalThis.setTimeout;
  for (const [name, mode, status] of [["5xx（0.2 秒內回來）", null, 500], ["網路錯誤（fetch 丟例外）", "throw"], ["逾時", "hang"]]) {
    reset(); env = await freshEnv(); const [a] = await enroll(env, 1);
    site = { "content/push-brief.json": { push: [a.hash], issues: [issueRow(D)] }, "content/late.json": {}, "content/push-ping.json": {} };
    if (mode) pushMode = { [a.dev.endpoint]: mode }; if (status) pushStatus = { [a.dev.endpoint]: status };
    if (mode === "hang") globalThis.setTimeout = (f, ms, ...x) => setT0(f, ms === 10000 ? 50 : ms, ...x); // 10 秒逾時縮成 50 毫秒
    const t = timed(env); const t1 = Date.now();
    await tick(env, tw(D, "07:30")); globalThis.setTimeout = setT0;
    ok(pushes.length === 1 && String(env.NEST.m.get(flag(D, a.hash))).startsWith("retry #1"), `${name}：送一次、旗標改記 retry`);
    ok(t.del.length === 0 && t.put.length === 2 && t.put[1] - t.put[0] >= 1090, `${name}：不刪旗標；覆寫在第一次寫入之後至少 1.1 秒（${t.put[1] - t.put[0]} ms）`);
    if (mode === "hang") ok(logs.some((l) => l.includes("timeout")), "逾時：紀錄一行");
    reset(); await tick(env, tw(D, "07:35")); ok(pushes.length === 1 && String(env.NEST.m.get(flag(D, a.hash))).startsWith("sent"), `${name}：下一輪重送一次，成功後旗標在`);
    await tick(env, tw(D, "07:40")); ok(pushes.length === 1, `${name}：成功後不再重送`);
  }
  // 覆寫失敗：隔 1.1 秒再覆寫一次，成功就不記；兩次都失敗才記、旗標留在 pending（寧可漏一則、不重送）
  reset(); env = await freshEnv(); const [b] = await enroll(env, 1);
  site = { "content/push-brief.json": { push: [b.hash], issues: [issueRow(D)] }, "content/late.json": {}, "content/push-ping.json": {} };
  pushStatus = { [b.dev.endpoint]: 500 }; const puts = []; const p1 = env.NEST.put; let n = 0;
  env.NEST.put = async (k, ...r) => { if (k.startsWith("push:sent:")) { puts.push(Date.now()); if (++n === 2) throw new Error("KV 429"); } return p1.call(env.NEST, k, ...r); };
  await tick(env, tw(D, "07:30"));
  ok(puts.length === 3 && puts[2] - puts[1] >= 1090 && String(env.NEST.m.get(flag(D, b.hash))).startsWith("retry #1") && !logs.some((l) => l.includes("not overwritten")), "覆寫失敗：隔 1.1 秒再覆寫一次，成功就不記");
  reset(); env = await freshEnv(); const [c] = await enroll(env, 1);
  site["content/push-brief.json"] = { push: [c.hash], issues: [issueRow(D)] }; pushStatus = { [c.dev.endpoint]: 500 }; const puts2 = []; const p2 = env.NEST.put; let n2 = 0;
  env.NEST.put = async (k, ...r) => { if (k.startsWith("push:sent:")) { puts2.push(Date.now()); if (++n2 > 1) throw new Error("KV down"); } return p2.call(env.NEST, k, ...r); };
  await tick(env, tw(D, "07:30"));
  ok(puts2.length === 3 && puts2[2] - puts2[1] >= 1090 && logs.some((l) => l.includes("not overwritten")), "兩次都覆寫失敗：只再試一次、紀錄");
  // 一天最多試 4 次（間隔 5、20、60 分）：5xx 第四次後停；403 一次就放棄；寫入次數有上限
  for (const [name, status, tries, writes] of [["5xx", 500, 4, 8], ["403", 403, 1, 2]]) {
    reset(); env = await freshEnv(); const [x] = await enroll(env, 1);
    site = { "content/push-brief.json": { push: [x.hash], issues: [issueRow(D)] }, "content/late.json": {}, "content/push-ping.json": {} };
    pushStatus = { [x.dev.endpoint]: status }; let w = 0; const p3 = env.NEST.put, d3 = env.NEST.delete;
    env.NEST.put = async (k, ...r) => { if (k.startsWith("push:sent:issue:")) w++; return p3.call(env.NEST, k, ...r); };
    env.NEST.delete = async (k) => { if (k.startsWith("push:sent:issue:")) w += 100; return d3.call(env.NEST, k); };
    for (let m = 7 * 60 + 30; m < 11 * 60; m += 5) await tick(env, tw(D, `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`));
    const n = (await kindsOf(x)).filter((k) => k === "issue").length;
    ok(n === tries, `${name}：持續失敗一天最多試 ${tries} 次（${n}）`);
    ok(w <= writes && String(env.NEST.m.get(flag(D, x.hash))).startsWith("failed #" + tries), `${name}：旗標寫入至多 ${writes} 次、不刪（${w}），最後記 failed`);
  }
  // 推播服務掛到 08:30 才恢復：07:30 那則仍要送到（第 2、3、4 次在 07:35、07:55、08:55）
  reset(); env = await freshEnv(); const [dn] = await enroll(env, 1);
  site = { "content/push-brief.json": { push: [dn.hash], issues: [issueRow(D)] }, "content/late.json": {}, "content/push-ping.json": {} };
  pushStatus = { [dn.dev.endpoint]: 503 };
  const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`, issues = async () => (await kindsOf(dn)).filter((k) => k === "issue").length;
  for (let m = 7 * 60 + 30; m < 8 * 60 + 30; m += 5) { await tick(env, tw(D, hhmm(m))); if (m === 7 * 60 + 40) ok((await issues()) === 2, "服務掛著：07:30、07:35 各試一次，07:40 還沒到期不試"); }
  ok((await issues()) === 3, "服務掛著：08:25 前共試 3 次（07:30、07:35、07:55）");
  pushStatus = {}; await tick(env, tw(D, "08:30")); await tick(env, tw(D, "08:50")); ok((await issues()) === 3, "服務 08:30 恢復，但第 4 次要等到 07:55 之後 60 分鐘");
  await tick(env, tw(D, "08:55")); ok((await issues()) === 4 && String(env.NEST.m.get(flag(D, dn.hash))).startsWith("sent"), "08:55 第 4 次送到，旗標記 sent");
  await tick(env, tw(D, "09:00")); await tick(env, tw(D, "10:55")); ok((await issues()) === 4, "送到之後不再送");
}
{ // 缺欄文案不許出現「補上了會再叫你」（即使 promise 為 true）
  reset(); const env = await freshEnv(); const [a] = await enroll(env, 1);
  site = { "content/push-brief.json": { push: [a.hash], issues: [issueRow(D, { missing: ["「x」"], promise: true })] }, "content/late.json": {}, "content/push-ping.json": {} };
  await tick(env, tw(D, "07:40")); const j = await decrypt(a.dev, pushes[0].body);
  ok(pushes.length === 1 && !j.body.includes("補上了會再叫你"), "缺欄文案不含「補上了會再叫你」");
}
// ---- 第二組 ----
// 預期文案由 scripts/push.py（舊版 remind_payload）算出後抄在這裡
const RM = {
  noon: { kind: "remind", date: "2026-12-17", title: "半天了，還差幾篇", body: "吃飯配報紙，古典的吃法。", url: "./#/", tag: "remind-2026-12-17", alt: { start: { title: "早上那份，一頁都還沒動", body: "便當打開的時候，報紙也打開。" }, last: { title: "只差最後一篇了", body: "吃完這口飯，順手收尾。" } } },
  evening: { kind: "remind", date: "2026-12-17", title: "今天的報紙在等你", body: "它不會自己讀完。", url: "./#/", tag: "remind-2026-12-17", alt: { start: { title: "今天的報紙還沒打開過", body: "它等了一整天，翻一頁也好。" }, last: { title: "只差最後一篇，郵票在等", body: "讀完再睡，這次是真的很快。" } } },
  noon18: { kind: "remind", date: "2026-12-18", title: "報紙在桌角等中午", body: "先吃飯，再讀一段。", url: "./#/", tag: "remind-2026-12-18", alt: { start: { title: "午安。今天的報紙還沒翻開", body: "整份都還在，挑一篇配午飯。" }, last: { title: "只差最後一篇", body: "午休剩下的幾分鐘，剛好讀完。" } } },
  evening18: { kind: "remind", date: "2026-12-18", title: "知更鳥還沒回巢", body: "你的那一期還差一點。", url: "./#/", tag: "remind-2026-12-18", alt: { start: { title: "今天的報紙還摺著", body: "從第一篇讀起，讀到哪算哪。" }, last: { title: "只差最後一篇", body: "讀完它，今天才算收好。" } } },
};
const S2 = "2026-12-20", CODE_Y = "NEST-AAAA-BBBB", WHO = "ABCDEFGH";
const briefOf = (hs, rows) => ({ "content/push-brief.json": { push: hs, issues: rows }, "content/late.json": {}, "content/push-ping.json": {} });
const sentTo = (a) => pushes.filter((p) => p.endpoint === a.dev.endpoint);
// 數子請求：KV 的每一次呼叫＋網站讀取＋推播送出
function metered(env) {
  const c = { kv: 0 };
  for (const f of ["get", "put", "delete", "list"]) { const o = env.NEST[f]; env.NEST[f] = (...a) => { c.kv++; return o.apply(env.NEST, a); }; }
  c.total = () => c.kv + siteCalls.length + pushes.length;
  return c;
}
{ // 午間提醒 12:30–17:00：到期才送、不重送、時限外不送、文案與 push.py 一字不差
  reset(); const env = await freshEnv(); const [a] = await enroll(env, 1);
  site = briefOf([a.hash], [issueRow(D)]);
  await tick(env, tw(D, "12:25")); ok(pushes.length === 0, "午間：12:25 不送");
  await tick(env, tw(D, "12:30")); ok(pushes.length === 1, "午間：12:30 送");
  const p = pushes[0];
  ok(eq(await decrypt(a.dev, p.body), RM.noon), "午間：文案（含 alt）與 push.py 一字不差");
  ok(p.headers.TTL === "14400" && String(env.NEST.m.get(`push:sent:remind:${D}:noon:${a.hash}`)).startsWith("pending 2026-12-17T04:30"), "午間：TTL 14400，先寫旗標");
  await tick(env, tw(D, "12:35")); await tick(env, tw(D, "16:55")); ok(pushes.length === 1, "午間：已送不重送");
  await tick(env, tw(D, "17:00")); await tick(env, tw(D, "20:55")); ok(pushes.length === 1, "午間：17:00 之後、晚間之前不送");
  await tick(env, tw(D, "21:00")); ok(pushes.length === 2 && eq(await decrypt(a.dev, pushes[1].body), RM.evening), "晚間：21:00 送，文案與 push.py 一字不差");
  await tick(env, tw(D, "21:05")); ok(pushes.length === 2, "晚間：不重送");
  const e18 = await freshEnv(); const [b] = await enroll(e18, 1); reset(); site = briefOf([b.hash], [issueRow("2026-12-18")]);
  await tick(e18, tw("2026-12-18", "12:30")); await tick(e18, tw("2026-12-18", "21:00"));
  ok(pushes.length === 2 && eq(await decrypt(b.dev, pushes[0].body), RM.noon18) && eq(await decrypt(b.dev, pushes[1].body), RM.evening18), "另一天的午間與晚間文案也對");
  reset(); const e2 = await freshEnv(); const [c] = await enroll(e2, 1); site = briefOf([c.hash], [issueRow(D)]);
  await tick(e2, tw(D, "23:30")); await tick(e2, tw(D, "23:45")); ok(pushes.length === 0, "晚間：23:30 之後不送");
  await tick(e2, tw(D, "23:25")); ok(pushes.length === 1, "晚間：23:25 還在時限內，送");
}
{ // 提醒：已讀完的略過（並記旗標）、沒讀完的送；沒有當日刊、補刊保留中／放棄不送；名單外不送
  reset(); const env = await freshEnv(); const [a, b, c] = await enroll(env, 3);
  site = briefOf([a.hash, b.hash], [issueRow(D)]);
  env.NEST.m.set(`done:${D}:${a.hash}`, "1");
  await tick(env, tw(D, "12:30"));
  ok(pushes.length === 1 && sentTo(b).length === 1 && sentTo(a).length === 0 && sentTo(c).length === 0, "提醒：讀完的 a 略過、b 送、名單外的 c 不送");
  ok(String(env.NEST.m.get(`push:sent:remind:${D}:noon:${a.hash}`)).startsWith("done "), "提醒：略過的記旗標，之後重開也不補叫");
  env.NEST.m.delete(`done:${D}:${a.hash}`); await tick(env, tw(D, "13:00")); ok(pushes.length === 1, "提醒：略過之後那天重開，也不補叫");
  reset(); const e2 = await freshEnv(); const [d] = await enroll(e2, 1);
  site = briefOf([d.hash], []); await tick(e2, tw(D, "12:30")); ok(pushes.length === 0, "提醒：網站沒有當日刊，不送");
  site = briefOf([d.hash], [issueRow(D, { titled: false })]); await tick(e2, tw(D, "12:35")); ok(pushes.length === 0, "提醒：當日刊沒標題，不送");
  for (const st of ["waiting", "regenerating", "unfinished"]) {
    reset(); const e3 = await freshEnv(); const [f] = await enroll(e3, 1);
    site = briefOf([f.hash], [issueRow(S2)]); site["content/late.json"] = { [S2]: { state: st } };
    await tick(e3, tw(S2, "12:30")); await tick(e3, tw(S2, "21:00"));
    ok(pushes.filter((p) => !p.body).length === 0 && pushes.length === (st === "unfinished" ? 1 : 0), `提醒：補刊 ${st} 時提醒不送${st === "unfinished" ? "（放棄那一則另計，只有一則）" : ""}`);
  }
}
{ // 補刊完成：發在同一個 tag（issue-<日期>），只一次；放棄：道歉一次
  reset(); let env = await freshEnv(); let [a] = await enroll(env, 1);
  site = briefOf([a.hash], [issueRow(S2, { no: 321, late: "waiting" })]); site["content/late.json"] = { [S2]: { state: "waiting" } };
  await tick(env, tw(S2, "07:30")); ok(pushes.length === 1 && eq(await decrypt(a.dev, pushes[0].body), PY.late), "補刊：07:30 先發「出齊再叫你」");
  const promiseTag = (await decrypt(a.dev, pushes[0].body)).tag;
  env.NEST.m.set(`done:${S2}:${a.hash}`, "1"); // 讀完的裝置不收午間提醒，這一組只看補刊
  await tick(env, tw(S2, "13:00")); ok(pushes.length === 1, "補刊：還在重寫，不發");
  site["content/late.json"] = { [S2]: { state: "done" } };
  await tick(env, tw(S2, "15:40")); ok(pushes.length === 1, "補刊：late.json 說完成、但網站還沒部署出那一期（row.late 不是 done）：不發");
  site["content/push-brief.json"].issues = [issueRow(S2, { no: 321, late: "done" })];
  await tick(env, tw(S2, "15:45")); ok(pushes.length === 2, "補刊：完成且已部署，發");
  const j = await decrypt(a.dev, pushes[1].body);
  ok(j.title === "補刊出爐了，第 321 期" && j.kind === "issue" && j.date === S2 && j.url === "./#/" && j.badge === 1, "補刊：標題「補刊出爐了，第 N 期」");
  ok(j.tag === promiseTag && j.tag === "issue-" + S2, "補刊：與「出齊再叫你」同一個 tag，手機上取代那一則");
  ok(!j.body.includes("沒趕上") && j.body.length > 0, "補刊：內文是早安心情句、不提缺欄");
  await tick(env, tw(S2, "15:50")); await tick(env, tw(S2, "16:55")); ok(pushes.length === 2, "補刊：完成通知只發一次");
}
{ // 補刊完成之後，晚間提醒照常；放棄：道歉一次、提醒不再重複
  reset(); let env = await freshEnv(); let [a] = await enroll(env, 1);
  site = briefOf([a.hash], [issueRow(S2, { no: 321, late: "done" })]); site["content/late.json"] = { [S2]: { state: "done" } };
  await tick(env, tw(S2, "15:45")); await tick(env, tw(S2, "21:00"));
  const ks = []; for (const p of pushes) ks.push((await decrypt(a.dev, p.body)).kind);
  ok(eq(ks, ["issue", "remind"]), "補刊完成後：午間不補提醒，21:00 的提醒照常");
  reset(); env = await freshEnv(); [a] = await enroll(env, 1);
  site = briefOf([a.hash], [issueRow(S2, { late: "waiting" })]); site["content/late.json"] = { [S2]: { state: "unfinished" } };
  await tick(env, tw(S2, "17:05"));
  const u = pushes.length === 1 ? await decrypt(a.dev, pushes[0].body) : null;
  ok(u && u.title === "今天的補刊沒能全部完成，抱歉" && u.body === "明天 07:30 照常出刊。" && u.tag === "issue-" + S2 && u.kind === "issue", "放棄：道歉文案與 push.py unfinished_notice 一字不差、同一個 tag");
  await tick(env, tw(S2, "17:10")); await tick(env, tw(S2, "21:00")); ok(pushes.length === 1, "放棄：只道歉一次，21:00 不再提醒");
  reset(); env = await freshEnv(); [a] = await enroll(env, 1);
  site = briefOf([a.hash], [issueRow(S2, { late: "done" })]); site["content/late.json"] = { "2026-12-13": { state: "done" } };
  env.NEST.m.set(`done:${S2}:${a.hash}`, "1");
  await tick(env, tw(S2, "15:45")); ok(pushes.length === 0, "補刊：別天的完成紀錄不算");
}
{ // 晚安 23:00：只發給有後院、還沒說晚安的
  reset(); const env = await freshEnv(); const [a, b, c, d] = await enroll(env, 4);
  site = briefOf([a.hash, b.hash, c.hash], []); // 沒有刊期列：晚間提醒不插嘴
  env.NEST.m.set(`gnh:${a.hash}`, JSON.stringify({ c: CODE_Y, w: WHO })); env.NEST.m.set(`gnh:${b.hash}`, JSON.stringify({ c: CODE_Y, w: "ZZZZZZZZ" })); env.NEST.m.set(`gnh:${d.hash}`, JSON.stringify({ c: CODE_Y, w: WHO }));
  env.NEST.m.set(`gn:${CODE_Y}`, JSON.stringify([{ w: "ZZZZZZZZ", n: D, at: "x" }, { w: WHO, n: "2026-12-16", at: "x" }]));
  await tick(env, tw(D, "22:55")); ok(pushes.length === 0, "晚安：22:55 不送");
  await tick(env, tw(D, "23:00"));
  ok(pushes.length === 1 && sentTo(a).length === 1, "晚安：只送給有後院且今晚還沒說的 a（b 說過、c 沒後院、d 不在名單）");
  const g = await decrypt(a.dev, pushes[0].body), h = pushes[0].headers;
  ok(eq(g, { kind: "goodnight", date: D, title: "小瓜還醒著", body: "睡前跟牠說聲晚安。", url: "./#/nest", tag: "goodnight-" + D }) && h.TTL === "3600", "晚安：文案與 push.py 一字不差、TTL 3600");
  await tick(env, tw(D, "23:05")); await tick(env, tw(D, "23:55")); ok(pushes.length === 1, "晚安：不重送");
  await tick(env, tw("2026-12-18", "00:05")); ok(pushes.length === 1, "晚安：過了午夜不送");
  reset(); const e2 = await freshEnv(); const [x] = await enroll(e2, 1); site = briefOf([x.hash], []);
  e2.NEST.m.set(`gnh:${x.hash}`, JSON.stringify({ c: CODE_Y, w: WHO })); await tick(e2, tw(D, "23:50")); ok(pushes.length === 1, "晚安：23:50 還在時限內，送");
  reset(); const e3 = await freshEnv(); const [y] = await enroll(e3, 1); site = briefOf([y.hash], []);
  e3.NEST.m.set(`gnh:${y.hash}`, JSON.stringify({ c: CODE_Y, w: WHO })); e3.NEST.m.set(`gn:${CODE_Y}`, JSON.stringify([{ w: WHO, n: D, at: "x" }]));
  await tick(e3, tw(D, "23:00")); ok(pushes.length === 0, "晚安：已說晚安的不送");
}
{ // 百靈誌稀有現身：每半點、之後 20 分鐘內；稀有與傳說文案；只發給手機登記過這一格的
  const T = "0830", mk = async () => { reset(); const env = await freshEnv(); const [a, b, c, d] = await enroll(env, 4); site = briefOf([a.hash, b.hash, c.hash], [issueRow(D)]);
    for (const x of [a, b, c]) env.NEST.m.set(flag(D, x.hash), "sent x #1"); // 07:30 出刊通知都送過了：07:45 的檢查不插嘴
    env.NEST.m.set(`blpi:${D}`, JSON.stringify([T])); env.NEST.m.set(`blp:${a.hash}`, JSON.stringify({ d: D, at: [{ m: T, l: 0 }] })); env.NEST.m.set(`blp:${b.hash}`, JSON.stringify({ d: D, at: [{ m: "0800", l: 1 }, { m: T, l: 1 }] }));
    env.NEST.m.set(`blp:${c.hash}`, JSON.stringify({ d: "2026-12-16", at: [{ m: T, l: 0 }] })); env.NEST.m.set(`blp:${d.hash}`, JSON.stringify({ d: D, at: [{ m: T, l: 0 }] })); return { env, a, b, c, d }; };
  let { env, a, b, c, d } = await mk();
  await tick(env, tw(D, "08:25")); ok(pushes.length === 0, "百靈誌：08:25 不送（08:00 那格沒人要，08:30 還沒到）");
  await tick(env, tw(D, "08:30"));
  ok(pushes.length === 2 && sentTo(a).length === 1 && sentTo(b).length === 1 && sentTo(c).length === 0 && sentTo(d).length === 0, "百靈誌：08:30 只送給這一格有登記、日期對、在名單內的 a、b");
  const ra = await decrypt(a.dev, sentTo(a)[0].body), rb = await decrypt(b.dev, sentTo(b)[0].body);
  ok(eq(ra, { kind: "bailing", date: D, title: "阿姆澤爾博士的便條", body: "溫室外的灌木叢有不尋常的動靜，像是稀有的那幾種。", url: "./#/bailing", tag: "bailing-2026-12-17-0830" }), "百靈誌：稀有文案與 push.py 一字不差");
  ok(rb.title === "博士：快來！" && rb.body === "我這輩子沒見過幾次——傳說中的那一位，就在窗外。" && rb.tag === ra.tag, "百靈誌：傳說文案與 push.py 一字不差");
  ok(sentTo(a)[0].headers.TTL === "1800", "百靈誌：TTL 1800（半小時）");
  await tick(env, tw(D, "08:35")); await tick(env, tw(D, "08:50")); ok(pushes.length === 2, "百靈誌：不重送");
  ({ env, a, b, c, d } = await mk()); await tick(env, tw(D, "08:55")); ok(pushes.length === 0, "百靈誌：08:55（超過 20 分）不送");
  ({ env, a, b, c, d } = await mk()); await tick(env, tw(D, "08:50")); ok(pushes.length === 2, "百靈誌：08:50（剛好 20 分）還送");
    ({ env, a, b, c, d } = await mk()); await tick(env, tw(D, "08:20")); ok(pushes.length === 0, "百靈誌：08:20 屬於 08:00 那格，沒人要就不送");
  ({ env, a, b, c, d } = await mk()); env.NEST.m.set(`blpi:${D}`, JSON.stringify(["0900"])); await tick(env, tw(D, "08:30")); ok(pushes.length === 0, "百靈誌：中繼清單沒有這一格就不查裝置、不送");
  ({ env, a, b, c, d } = await mk()); await tick(env, tw(D, "08:40")); ok(pushes.length === 2, "百靈誌：08:40（20 分內）補送");
  for (const [T2, at, want] of [["0630", "06:30", 0], ["0700", "07:00", 1], ["2330", "23:30", 1], ["2300", "23:00", 1]]) {
    reset(); const e = await freshEnv(); const [x] = await enroll(e, 1); site = briefOf([x.hash], []);
    e.NEST.m.set(`blpi:${D}`, JSON.stringify([T2])); e.NEST.m.set(`blp:${x.hash}`, JSON.stringify({ d: D, at: [{ m: T2, l: 0 }] }));
    await tick(e, tw(D, at)); ok(pushes.length === want, `百靈誌：${at} 這一格${want ? "送" : "不送（07:00 之前）"}`);
  }
}
{ // 子請求數：8 台全開，每一輪（KV＋網站＋推播）都在 50 以內，幾輪之後每台各只收到一次
  reset(); const env = await freshEnv(); const devs = await enroll(env, 8), hs = devs.map((x) => x.hash);
  site = briefOf(hs, []);
  for (const x of devs) { env.NEST.m.set(`gnh:${x.hash}`, JSON.stringify({ c: CODE_Y, w: WHO })); env.NEST.m.set(`blp:${x.hash}`, JSON.stringify({ d: D, at: [{ m: "2300", l: 0 }] })); }
  env.NEST.m.set(`blpi:${D}`, JSON.stringify(["2300"])); env.NEST.m.set(`gn:${CODE_Y}`, JSON.stringify([]));
  const cnt = metered(env); let worst = 0;
  for (const at of ["23:00", "23:05", "23:10", "23:15", "23:20", "23:25"]) { cnt.kv = 0; siteCalls = []; const before = pushes.length; await tick(env, tw(D, at)); worst = Math.max(worst, cnt.total() - before); }
  ok(worst <= 50, `子請求：同一輪最多 ${worst} 個，在 50 以內`);
  const per = (tag) => devs.map((x) => pushes.filter((p) => p.endpoint === x.dev.endpoint).length);
  ok(pushes.length === 16, `子請求：幾輪之後晚安與百靈誌各 8 台全送到（共 ${pushes.length}）`);
  ok(devs.every((x) => sentTo(x).length === 2), "子請求：每台各兩則（晚安、百靈誌），沒有重送");
  ok(!logs.some((l) => l.includes("9999-01-01")), "紀錄裡沒有在一起日期的秘密");
}
{ // 12:30 提醒 8 台：同一輪在 50 以內，補完不重送
  reset(); const env = await freshEnv(); const devs = await enroll(env, 8), hs = devs.map((x) => x.hash);
  site = briefOf(hs, [issueRow(D)]); env.NEST.m.set(`done:${D}:${hs[0]}`, "1");
  const cnt = metered(env); let worst = 0;
  for (const at of ["12:30", "12:35", "12:40", "12:45"]) { cnt.kv = 0; siteCalls = []; const before = pushes.length; await tick(env, tw(D, at)); worst = Math.max(worst, cnt.total() - before); }
  ok(worst <= 50, `子請求：提醒同一輪最多 ${worst} 個，在 50 以內`);
  ok(pushes.length === 7 && devs.slice(1).every((x) => sentTo(x).length === 1) && sentTo(devs[0]).length === 0, "子請求：7 台各收一次，讀完的那台沒收");
}
{ // 補刊 16:50 才完成：不會緊接著發午間提醒；補刊等待中整個中午都不出聲
  reset(); const env = await freshEnv(); const [a] = await enroll(env, 1);
  site = briefOf([a.hash], [issueRow(S2, { no: 321, late: "waiting" })]); site["content/late.json"] = { [S2]: { state: "waiting" } };
  await tick(env, tw(S2, "07:30")); await tick(env, tw(S2, "12:30")); await tick(env, tw(S2, "15:00"));
  ok(eq(await kindsOf(a), [undefined]), "補刊等待中：12:30、15:00 都沒有午間提醒（只有 07:30 的延刊通知）");
  site["content/late.json"] = { [S2]: { state: "done" } }; site["content/push-brief.json"].issues = [issueRow(S2, { no: 321, late: "done" })];
  await tick(env, tw(S2, "16:50")); await tick(env, tw(S2, "16:55"));
  const ks = await kindsOf(a);
  ok(eq(ks, [undefined, "issue"]), "補刊 16:50 完成：只有「補刊出爐了」，不會緊接著發午間提醒（" + ks + "）");
}
{ // 出刊檢查：07:45–08:30 一天一次；三項各自觸發、都沒事不送、補刊保留中不叫
  const calm = (env, a, d = D) => env.NEST.m.set(flag(d, a.hash), "sent x #1");
  const run = async (rows, flagsOk, late = {}, date = D, at = "07:45") => {
    reset(); const env = await freshEnv(); const [a] = await enroll(env, 1);
    site = briefOf([a.hash], rows); site["content/late.json"] = late; if (flagsOk !== null) env.NEST.m.set(flag(date, a.hash), flagsOk ? "sent x #1" : "failed #3 x");
    await tick(env, tw(date, at)); return { env, a };
  };
  let r = await run([issueRow(D)], true); ok(pushes.length === 0, "檢查：都沒事，不送");
  r = await run([], true); let j = pushes.length === 1 ? await decrypt(r.a.dev, pushes[0].body) : null;
  ok(j && j.title === "今天出刊有狀況" && j.body === "網站上還沒有今天這期。跟編輯部說一聲就會去查。" && j.tag === "alert-" + D && j.url === "./#/" && j.kind === "alert", "檢查 a：網站沒有今天這期");
  r = await run([issueRow(D, { titled: false })], true); ok(pushes.length === 1, "檢查 a：有列但沒標題也算沒有");
  r = await run([issueRow(D, { missing: ["「x」"] })], true); j = pushes.length === 1 ? await decrypt(r.a.dev, pushes[0].body) : null;
  ok(j && j.body.startsWith("今天有欄沒趕上。") && j.tag === "alert-" + D, "檢查 b：今天缺欄");
  r = await run([issueRow(D)], false); j = pushes.length === 1 ? await decrypt(r.a.dev, pushes[0].body) : null;
  ok(j && j.body.startsWith("07:30 的出刊通知一台都沒送到。"), "檢查 c：有登記的裝置、07:30 通知一台都沒送到");
  r = await run([issueRow(D, { missing: ["「x」"] })], false); j = pushes.length === 1 ? await decrypt(r.a.dev, pushes[0].body) : null;
  ok(j && j.body === "今天有欄沒趕上、07:30 的出刊通知一台都沒送到。跟編輯部說一聲就會去查。", "檢查：兩項同時，一則話列出兩項");
  r = await run([issueRow(D)], true); await tick(r.env, tw(D, "07:50"));
  reset(); const e2 = await freshEnv(); const [a2] = await enroll(e2, 1); site = briefOf([a2.hash], []);
  await tick(e2, tw(D, "07:45")); await tick(e2, tw(D, "07:50")); await tick(e2, tw(D, "08:25")); ok(pushes.length === 1, "檢查：一天只送一次（旗標）");
  site = briefOf([a2.hash], []); await tick(e2, tw("2026-12-18", "07:44")); ok(pushes.length === 1, "檢查：07:44 還沒到");
  r = await run([issueRow(S2, { missing: ["「x」"] })], null, {}, S2, "08:15"); j = (await kindsOf(r.a)).join() === "issue,alert" ? await decrypt(r.a.dev, pushes[1].body) : null;
  ok(j && j.body === "今天有欄沒趕上。跟編輯部說一聲就會去查。", "檢查 c：週日缺欄的出刊通知 08:15 才發，同一輪不算沒送到");
  // 週日的早上檢查 08:15–08:45：07:45 網站上的 late.json 可能還沒寫成 waiting，不看
  r = await run([], true, {}, S2, "07:45"); ok(pushes.length === 0, "週日 07:45 不檢查（誤叫的風險）");
  r = await run([], true, {}, S2, "08:10"); ok(pushes.length === 0, "週日 08:10 不檢查");
  r = await run([], true, {}, S2, "08:15"); ok(pushes.length === 1, "週日 08:15 開始檢查");
  r = await run([], true, {}, S2, "08:40"); ok(pushes.length === 1, "週日 08:40 還在時限內");
  r = await run([], true, {}, S2, "08:45"); ok(pushes.length === 0, "週日 08:45 已過");
  r = await run([], true, {}, "2026-12-17", "08:40"); ok(pushes.length === 0, "平日 08:40 已過（平日 07:45–08:30）");
  // 補刊 waiting 但 07:45 的網站還沒寫上：週日這輪不看，所以不誤叫；等 08:15 網站已是 waiting 就不叫
  r = await run([], true, { [S2]: { state: "waiting" } }, S2, "08:20"); ok(pushes.length === 0, "週日 08:20 補刊保留中：不叫");
  // 旗標卡在 pending 超過 30 分鐘 = 沒送到；30 分鐘內 = 正在送；sent = 送到
  const stuck = async (value, at, wantAlert, name) => { reset(); const e = await freshEnv(); const [a] = await enroll(e, 1); site = briefOf([a.hash], [issueRow(D)]); e.NEST.m.set(flag(D, a.hash), value); await tick(e, tw(D, at)); ok(pushes.length === (wantAlert ? 1 : 0), name); };
  await stuck("pending 2026-12-16T23:30:00.000Z #1", "08:15", true, "旗標卡在 pending 超過 30 分鐘（07:30 起 45 分）：當成沒送到");
  await stuck("pending 2026-12-16T23:30:00.000Z #1", "07:55", false, "pending 才 25 分鐘：還在送，不叫");
  await stuck("sent 2026-12-16T23:30:00.000Z #1", "08:25", false, "sent：一個多小時後也算送到，不叫");
  await stuck("retry #1 2026-12-16T23:30:00.000Z", "07:55", true, "retry：沒送到");
  // 網站讀不到或簡表壞掉：07:45 那輪把「網站讀不到」叫出來，名單從登記的訂閱來
  const down = async (setup, at, want, name) => { reset(); const e = await freshEnv(); const [a, b] = await enroll(e, 2); e.NEST.m.set("push:brief:list", JSON.stringify([a.hash, b.hash])); e.NEST.m.set(flag(D, a.hash), "failed #4 x"); site = setup([a.hash]); await tick(e, tw(D, at)); ok(pushes.length === want, name); return { e, a, b }; };
  { const { a, b } = await down(() => ({}), "07:45", 2, "網站讀不到：07:45 叫全部登記的裝置");
    const j = await decrypt(a.dev, pushes.find((p) => p.endpoint === a.dev.endpoint).body); ok(j.kind === "alert" && j.body === "網站讀不到。跟編輯部說一聲就會去查。" && j.tag === "alert-site-" + D, "網站讀不到：文案與獨立的 tag"); }
  await down((hs) => ({ "content/push-brief.json": { push: "壞的", issues: [] } }), "07:45", 2, "簡表壞掉（push 不是陣列）：同樣叫");
  await down(() => ({}), "09:00", 0, "網站讀不到、不在檢查時段：不叫、不報錯");
  await down(() => ({}), "19:00", 0, "網站讀不到、非週日 19:00：不叫");
  { const { e } = await down(() => ({}), "07:45", 2, "網站讀不到：叫一次"); await tick(e, tw(D, "07:50")); await tick(e, tw(D, "08:25")); ok(pushes.length === 2, "網站讀不到：一天只叫一次"); }
  { reset(); const e = await freshEnv(); site = {}; await tick(e, tw(D, "07:45")); ok(pushes.length === 0, "網站讀不到、也沒有登記的裝置：不送"); }
  { reset(); const e = await freshEnv(); await enroll(e, 2); site = {}; await tick(e, tw(D, "07:45")); ok(pushes.length === 0, "網站讀不到、沒有快取的名單：不送（不拿 KV 裡所有登記裝置湊數）"); }
  { reset(); const e = await freshEnv(); const [a, b] = await enroll(e, 2); e.NEST.m.set("push:brief:list", JSON.stringify([a.hash])); site = {}; await tick(e, tw(D, "07:45"));
    ok(pushes.length === 1 && pushes[0].endpoint === a.dev.endpoint, "網站讀不到：只叫快取名單上的裝置，名單外的 b 不叫"); }
  { reset(); const e = await freshEnv(); const [a, b] = await enroll(e, 2); e.NEST.m.set("push:brief:list", JSON.stringify([a.hash, b.hash])); e.NEST.m.set(flag(D, b.hash), "sent x #1"); site = {}; await tick(e, tw(D, "07:45"));
    ok(pushes.length === 0, "網站讀不到、但 07:30 已有一台送成功：不叫"); }
  // 名單快取：讀到簡表就存、有變才寫
  { reset(); const e = await freshEnv(); const [a] = await enroll(e, 1); site = briefOf([a.hash], [issueRow(D)]); e.NEST.m.set(flag(D, a.hash), "sent x #1"); let w = 0; const p0 = e.NEST.put; e.NEST.put = async (k, ...r) => { if (k === "push:brief:list") w++; return p0.call(e.NEST, k, ...r); };
    await tick(e, tw(D, "07:45")); await tick(e, tw(D, "07:50")); await tick(e, tw(D, "08:00"));
    ok(e.NEST.m.get("push:brief:list") === JSON.stringify([a.hash]) && w === 1, "名單快取：讀到簡表就存，沒變不再寫（寫了 " + w + " 次）");
    const [b] = await enroll(e, 1); site = briefOf([a.hash, b.hash], [issueRow(D)]); e.NEST.m.set(flag(D, b.hash), "sent x #1"); await tick(e, tw(D, "08:05")); ok(w === 2 && e.NEST.m.get("push:brief:list") === JSON.stringify([a.hash, b.hash]), "名單快取：名單有變才再寫"); }
  // 名單快取每一輪都跟：不在檢查時段（15:00、09:00）讀到簡表也更新；沒讀到簡表就不動
  { reset(); const e = await freshEnv(); const [a] = await enroll(e, 1); site = briefOf([a.hash], []); await tick(e, tw(D, "15:00"));
    ok(e.NEST.m.get("push:brief:list") === JSON.stringify([a.hash]), "名單快取：檢查時段以外的一輪讀到簡表也存（15:00）");
    const [b] = await enroll(e, 1); site = briefOf([a.hash, b.hash], []); await tick(e, tw(D, "09:00"));
    ok(e.NEST.m.get("push:brief:list") === JSON.stringify([a.hash, b.hash]), "名單快取：名單變了，下一輪（09:00）就更新");
    site = {}; await tick(e, tw(D, "09:05")); ok(e.NEST.m.get("push:brief:list") === JSON.stringify([a.hash, b.hash]), "名單快取：讀不到簡表那輪不動它"); }
  // 同一輪先重抓：一次讀不到不算；兩次都讀不到才算
  for (const [fails, want, name] of [[2, 0, "簡表只有一次讀不到（同一輪重抓就好了）：不叫"], [3, 1, "同一輪連兩次都讀不到：叫「網站讀不到」"]]) {
    reset(); const e = await freshEnv(); const [a] = await enroll(e, 1); e.NEST.m.set("push:brief:list", JSON.stringify([a.hash])); e.NEST.m.set(flag(D, a.hash), want ? "failed #4 x" : "sent x #1");
    site = { "content/late.json": {}, "content/push-ping.json": {} }; let n = 0; const val = { push: [a.hash], issues: [issueRow(D)] };
    Object.defineProperty(site, "content/push-brief.json", { get() { return n++ < fails ? undefined : val; }, configurable: true });
    await tick(e, tw(D, "07:45")); ok(pushes.length === want, name + `（${pushes.length}）`);
  }
  // 獨立旗標：網站讀不到的警報不佔掉當天唯一一次的缺欄／沒送到警報
  { reset(); const e = await freshEnv(); const [a] = await enroll(e, 1); e.NEST.m.set("push:brief:list", JSON.stringify([a.hash])); e.NEST.m.set(flag(D, a.hash), "failed #4 x"); site = {};
    await tick(e, tw(D, "07:45")); site = briefOf([a.hash], [issueRow(D, { missing: ["「x」"] })]); await tick(e, tw(D, "07:50"));
    const al = []; for (const p of pushes) al.push((await decrypt(a.dev, p.body)).tag);
    ok(eq(al, ["alert-site-" + D, "alert-" + D]), "網站讀不到之後網站恢復、真的缺欄：還是叫（兩則各自的 tag）");
    ok(e.NEST.m.has(`push:sent:alert-site:${D}:${a.hash}`) && e.NEST.m.has(`push:sent:alert:${D}:${a.hash}`), "兩項各用各的旗標"); }
  const e3 = await freshEnv(); const [a3] = await enroll(e3, 1); reset(); site = briefOf([a3.hash], []);
  await tick(e3, tw(D, "08:30")); ok(pushes.length === 0, "檢查：08:30 已過時限，不送");
  await tick(e3, tw(D, "08:25")); ok(pushes.length === 1, "檢查：08:25 還在時限內");
  for (const st of ["waiting", "regenerating"]) {
    r = await run([], true, { [S2]: { state: st } }, S2, "08:15"); ok(pushes.length === 0, `檢查：補刊${st}：網站沒有今天這期也不叫`);
  }
  r = await run([], null, { [S2]: { state: "waiting" } }, S2, "08:15"); ok(eq(await kindsOf(r.a), [undefined]), "檢查：補刊保留中時 07:45 只有延刊通知，沒有警報");
  r = await run([issueRow(S2, { missing: ["「x」"] })], true, { [S2]: { state: "regenerating" } }, S2, "08:15"); ok(pushes.length === 0, "檢查：補刊重寫中缺欄不叫");
    reset(); const e4 = await freshEnv(); site = briefOf([], []); await tick(e4, tw(D, "07:45")); ok(pushes.length === 0, "檢查：沒有登記的裝置，什麼都不送");
  reset(); const e5 = await freshEnv(); const [a5] = await enroll(e5, 1); site = briefOf([a5.hash], [issueRow(D)]); e5.NEST.m.set(flag(D, a5.hash), "failed #3 x");
  await tick(e5, tw(D, "07:45")); ok(pushes.length === 1, "檢查 c：旗標是 failed（沒送到）也算沒送到");
}
{ // 週日 19:00–20:00：補刊還在等就叫一次；其他三種狀態與非週日不叫
  const go = async (date, late, at = "19:00") => { reset(); const env = await freshEnv(); const [a] = await enroll(env, 1);
    site = briefOf([a.hash], [issueRow(date)]); site["content/late.json"] = late === undefined ? {} : { [date]: { state: late } };
    env.NEST.m.set(`done:${date}:${a.hash}`, "1"); await tick(env, tw(date, at)); return { env, a }; };
  for (const st of ["waiting", "regenerating"]) { const { a } = await go(S2, st); const j = pushes.length === 1 ? await decrypt(a.dev, pushes[0].body) : null;
    ok(j && j.title === "週日補刊到 19:00 還沒完成" && j.tag === "alert-" + S2 + "-eve" && j.kind === "alert", `週日 19:00：${st}，叫一次`); }
  for (const st of ["done", "unfinished", undefined]) { const { a } = await go(S2, st); ok(!(await kindsOf(a)).includes("alert") && pushes.length === (st === "unfinished" ? 1 : 0), `週日 19:00：${st}：不叫（放棄的道歉在當下發，那一則另計）`); }
  { const { env, a } = await go(S2, "waiting"); await tick(env, tw(S2, "19:05")); await tick(env, tw(S2, "19:55")); ok((await kindsOf(a)).filter((k) => k === "alert").length === 1, "週日 19:00：一次（旗標）"); }
  await go(S2, "waiting", "18:55"); ok(pushes.length === 0, "週日 18:55 不叫");
  await go(S2, "waiting", "20:00"); ok(pushes.length === 0, "週日 20:00 已過，不叫");
  await go("2026-12-17", "waiting"); ok(pushes.length === 0, "非週日 19:00 不叫");
}
{ // GET /feed/<名>：白名單 wire、outdoor、football、extra_news、extra_barca，讀 KV 原樣回，不需代碼、不寫 KV
  const env = { NEST: kv({ "feed:wire": JSON.stringify({ items: [{ t: "甲" }], at: 1 }), "feed:outdoor": JSON.stringify([1, 2]) }) }; const before = JSON.stringify([...env.NEST.m]);
  for (const [n, want] of [["wire", { items: [{ t: "甲" }], at: 1 }], ["outdoor", [1, 2]]]) {
    const r = await call(env, "/feed/" + n, "GET");
    ok(r.status === 200 && eq(await r.json(), want), `feed/${n}：讀到 KV 的值、不需要代碼`);
    ok(r.headers.get("Cache-Control") === "public, max-age=60" && r.headers.get("Access-Control-Allow-Origin") === "*" && r.headers.get("Access-Control-Allow-Methods") === "GET, POST, OPTIONS" && r.headers.get("Content-Type") === "application/json", `feed/${n}：CORS 標頭與 Cache-Control 對`);
  }
  const more = { "feed:football": { updated: "u", items: [{ a: 1 }], spend: { cycle: "c", usd: 1, calls: 2 }, tried: {} }, "feed:extra_news": { items: [] }, "feed:fb_raw": { items: [] }, "ai:spend:2026-12-13": { football: { usd: 3 } }, "push:vapid": { privateJwk: "secret" }, "push:sub:abcd": { endpoint: "x" }, "feed:ai:spend:2026-12-13": { x: 1 } };
  for (const [k, v] of Object.entries(more)) env.NEST.m.set(k, JSON.stringify(v));
  for (const n of ["football", "extra_news"]) { const r = await call(env, "/feed/" + n, "GET"); ok(r.status === 200 && eq(await r.json(), more["feed:" + n]), `feed/${n}：在白名單、讀到 KV 的值`); }
  ok((await call(env, "/feed/extra_barca", "GET")).status === 404, "feed/extra_barca 沒有值：404（之後由別人寫）");
  env.NEST.m.set("feed:extra_barca", JSON.stringify({ trikot: { read: true } })); ok((await (await call(env, "/feed/extra_barca", "GET")).json()).trikot.read === true, "feed/extra_barca 有值就回");
  const snap = JSON.stringify([...env.NEST.m]), leaks = [];
  for (const path of ["/feed/fb_raw", "/feed/ai:spend:2026-12-13", "/feed/ai", "/feed/spend", "/feed/ai%3Aspend%3A2026-12-13", "/feed/feed:football", "/feed/push:sub:abcd", "/feed/push", "/ai:spend:2026-12-13", "/push/vapid", "/push/sub", "/push/ai:spend:2026-12-13", "/feed/football/ai:spend:2026-12-13", "/feed/football%2Fx"]) {
    const r = await call(env, path, "GET"), t = await r.text(); if (/usd|secret|endpoint|privateJwk/.test(t)) leaks.push(path);
  }
  ok(leaks.length === 0, "任何路由都不回傳 ai:*、push:*、fb_raw 的內容 " + leaks.join());
  for (const path of ["/feed/fb_raw", "/feed/ai:spend:2026-12-13", "/feed/push:vapid"]) ok((await call(env, path, "GET")).status === 404, `${path}：404`);
  for (const path of ["/feed/other", "/feed/", "/feed", "/feed/wire/x", "/feed/__proto__", "/feed/push:vapid"]) ok((await call(env, path, "GET")).status === 404, `${path}：不在白名單 404`);
  const empty = { NEST: kv() }; ok((await call(empty, "/feed/wire", "GET")).status === 404, "feed 沒有值：404");
  const bad = { NEST: { get: async () => { throw new Error("KV down"); } } }; ok((await call(bad, "/feed/outdoor", "GET")).status === 503, "KV 讀取失敗：503");
  ok((await call(env, "/feed/wire", "POST", {})).status === 405 && JSON.stringify([...env.NEST.m]) === snap, "feed 只收 GET，不寫 KV");
  ok((await call(env, "/feed/wire", "OPTIONS")).status === 204, "OPTIONS 照舊 204");
}
{ // init：只能一次
  const env = { NEST: kv() };
  ok((await call(env, "/push/key", "GET")).status === 404, "init 前 /push/key 404");
  const r1 = await call(env, "/push/init", "POST"), j1 = await r1.json();
  ok(r1.status === 200 && /^[\w-]{87}$/.test(j1.key) && Object.keys(j1).join() === "key", "init 第一次：只回公鑰（87 字 base64url）");
  const saved = env.NEST.m.get("push:vapid");
  const r2 = await call(env, "/push/init", "POST");
  ok(r2.status === 409 && env.NEST.m.get("push:vapid") === saved, "init 第二次 409，金鑰沒動");
  const k = await (await call(env, "/push/key", "GET")).json();
  ok(k.key === j1.key && !JSON.stringify(k).includes("privateJwk"), "/push/key 回同一把公鑰");
  const only = { NEST: kv({ "push:vapid:lock": "x" }) }; ok((await call(only, "/push/init", "POST")).status === 409 && !only.NEST.m.has("push:vapid"), "只有 lock 也 409、不補寫");
  const only2 = { NEST: kv({ "push:vapid": "{}" }) }; ok((await call(only2, "/push/init", "POST")).status === 409 && only2.NEST.m.get("push:vapid") === "{}", "只有 vapid 也 409、不覆蓋");
  ok((await call(env, "/push/init", "GET")).status === 405, "init 不接受 GET");
}
{ // 試推：新 id 只送一次；沒變不送；名單外不送；有台拒收也不重複
  reset(); const env = await freshEnv(); const [a, b, c] = await enroll(env, 3);
  site = { "content/push-brief.json": { push: [a.hash, b.hash], issues: [] }, "content/late.json": {}, "content/push-ping.json": { id: "p1" } };
  pushStatus = { [b.dev.endpoint]: 403 };
  await tick(env, tw(D, "15:00"));
  const eps = pushes.map((p) => p.endpoint).sort().join();
  ok(eps === [a.dev.endpoint, b.dev.endpoint].sort().join(), "試推：名單內兩台各一次，名單外的 c 不送");
  const t = await decrypt(a.dev, pushes.find((p) => p.endpoint === a.dev.endpoint).body);
  ok(t.title === "通知開好了" && t.tag === "test", "試推用「通知開好了」文案");
  await tick(env, tw(D, "15:05")); await tick(env, tw(D, "15:10"));
  ok(pushes.length === 2 && env.NEST.m.get("push:ping:last") === "p1", "同一個 id 之後不再送（含拒收那台）");
  site["content/push-ping.json"] = { id: "p2" }; await tick(env, tw(D, "15:15"));
  ok(pushes.length === 4, "新 id 又各送一次");
  site["content/push-ping.json"] = {}; await tick(env, tw(D, "15:20")); ok(pushes.length === 4, "ping 檔沒 id：不送");
  delete site["content/push-ping.json"]; await tick(env, tw(D, "15:25")); ok(pushes.length === 4, "ping 檔不存在：不送、不報錯");
}

// ======== AI 那一輪（scripts/nest-ai.js）：足球翻譯、新聞號外、花費帳。假 fetch、假 KV，不連網、不叫真的 API ========
{
  const AIM = await import("./nest-ai.js");
  const KEY = "sk-test-KEY-12345", AI_CRON = "12,42 * * * *", HR = 3600e3;
  const NOWAI = tw("2026-12-16", "12:12"), BOOK = "ai:spend:2026-12-13";
  const stampTW = (ms) => new Date(ms + 8 * HR).toISOString().slice(0, 16) + "+08:00";
  let ev = [], apiLog = [];
  // 假 KV：記每次讀寫（含順序）、可指定哪些 key 讀／寫會丟錯
  const aikv = (init = {}, opt = {}) => {
    const m = new Map(Object.entries(init).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)])), o = { m, n: 0, puts: [], putAt: {} };
    o.NEST = {
      async get(k, t) { o.n++; ev.push("get:" + k); if ((opt.failGet || []).includes(k)) throw new Error("KV down"); const v = m.get(k); return v == null ? null : t === "json" ? JSON.parse(v) : v; },
      async put(k, v) { o.n++; ev.push("put:" + k); if ((opt.failPut || []).includes(k)) throw new Error("KV full"); o.puts.push(k); (o.putAt[k] ||= []).push(Date.now()); m.set(k, v); },
    };
    return o;
  };
  const J = (kvo, k) => (kvo.m.has(k) ? JSON.parse(kvo.m.get(k)) : undefined);
  const reply = (answer, { inT = 1000, outT = 500, model = "claude-sonnet-5-5", stop = "end_turn", usage } = {}) => ({ status: 200, json: { model, stop_reason: stop, content: [{ type: "text", text: typeof answer === "string" ? answer : JSON.stringify(answer) }], usage: usage ?? { input_tokens: inT, output_tokens: outT } } });
  // 假 Anthropic：handler(body, n, init) → reply(...) | {status, json} | "throw"
  const useApi = (handler) => {
    apiLog = [];
    aiApi = async (url, init) => {
      const body = JSON.parse(init.body); apiLog.push({ body, headers: init.headers, url: String(url) }); ev.push("fetch");
      const r = handler(body, apiLog.length, init);
      if (r === "throw") throw new TypeError("network down");
      return new Response(JSON.stringify(r.json ?? {}), { status: r.status });
    };
  };
  const isFb = (b) => b.system === AIM.FB_PROMPT;
  const fbAnswer = (b) => reply({ items: JSON.parse(b.messages[0].content).map((x) => ({ i: x.i, title: "譯" + x.title, lead: "導" + x.desc })) });
  const raw = (k, o = {}) => ({ src: "BBC", title: "Title " + k, desc: "Desc " + k, url: "https://x.example/" + k, time: stampTW(NOWAI - k * 60e3), ...o });
  const fbRaw = (items, failed = []) => ({ updated: "u", items, window: items.map((i) => i.url), failed });
  const wireOf = (n, o = {}) => ({ updated: "u", items: Array.from({ length: n }, (_, k) => ({ src: "中央社", title: `外電 ${k}`, lead: `導言 ${k}`, url: `https://w.example/${k}`, time: stampTW(NOWAI - k * 60e3), ...o })) });
  const run = (kvo, o = {}) => AIM.runAi({ NEST: kvo.NEST }, o.now ?? NOWAI, { key: "key" in o ? o.key : KEY, gapMs: 0, ...o.deps });
  const reset2 = () => { ev = []; aiCalls = 0; logs = []; };
  const spendOK = (b, f, e) => b && Math.abs(b.football.usd - f) < 1e-9 && Math.abs(b.extra.usd - e) < 1e-9;

  { // 期：每月 13 日 00:00 UTC 換
    const c = (s) => AIM.cycleOf(Date.parse(s)).toISOString();
    ok(c("2026-12-12T23:59:59Z") === "2026-12-13T00:00:00.000Z" && c("2026-12-13T00:00:00Z") === "2026-12-13T00:00:00.000Z" && c("2026-12-13T00:00:01Z") === "2026-12-13T00:00:00.000Z", "期：第一期從 2026-12-13 00:00 UTC 起（之前也算它）");
    ok(c("2027-01-10T13:04:59Z") === "2026-12-13T00:00:00.000Z" && c("2027-01-10T13:05:00Z") === "2027-01-10T13:05:00.000Z" && c("2027-02-10T13:05:00Z") === "2027-02-10T13:05:00.000Z", "期：每月 10 日 13:05 UTC 換（13:04 還是舊期、13:05 新期）");
    ok(AIM.bookKey(AIM.cycleOf(Date.parse("2027-01-10T13:05:00Z"))) === "ai:spend:2027-01-10", "新期的 key＝ai:spend:2027-01-10");
    ok(AIM.bookKey(AIM.cycleOf(NOWAI)) === BOOK, "帳的 key＝ai:spend:<期的起日>");
  }
  { // 足球一般一輪：請求內容、帳、輸出形狀
    reset2(); const k = aikv({ "feed:fb_raw": fbRaw([raw(1), raw(2), raw(3)]) });
    useApi((b) => fbAnswer(b));
    const r = await run(k);
    ok(apiLog.length === 1 && apiLog[0].url === "https://api.anthropic.com/v1/messages", "一批新稿只送一個請求");
    const q = apiLog[0].body, h = apiLog[0].headers;
    ok(q.model === "claude-sonnet-5-5" && q.max_tokens === 8000 && q.system === AIM.FB_PROMPT && q.fallbacks === "default" && q.output_config.effort === "low" && q.output_config.format.type === "json_schema" && eq(q.output_config.format.schema, AIM.FB_SCHEMA), "足球請求：模型、max_tokens、system、fallbacks、effort、schema 照搬 football.py");
    ok(h["x-api-key"] === KEY && h["anthropic-version"] === "2026-10-21" && h["anthropic-beta"] === "server-side-fallback-2026-07-01" && h["content-type"] === "application/json", "足球請求：標頭與 claude() 同（金鑰、版本、beta）");
    ok(eq(JSON.parse(q.messages[0].content), [1, 2, 3].map((x, i) => ({ i, title: "Title " + x, desc: "Desc " + x }))), "送出的內容是 [{i,title,desc}]");
    const fb = J(k, "feed:football");
    ok(keys(fb) === "updated,items,spend,tried" && fb.items.length === 3 && fb.items.every((i) => keys(i) === "src,title,lead,url,time,came" && i.title.startsWith("譯") && i.lead.startsWith("導")), "feed:football 形狀＝舊 football.json：updated,items,spend,tried");
    ok(/^\d{4}-\d{2}-\d{2}T\d{2}:(00|30)\+08:00$/.test(fb.updated) && fb.items.every((i) => i.came === fb.updated), "updated＝半點、新稿 came＝當半點");
    const b = J(k, BOOK);
    ok(spendOK(b, (1000 * 2 + 500 * 10) / 1e6, 0) && b.football.calls === 1 && b.cycle === "2026-12-13T00:00:00+00:00", "帳：按 bill_of 記（1000 入、500 出＝0.007 美元）");
    ok(eq(fb.spend, { cycle: b.cycle, usd: b.football.usd, calls: 1 }), "feed:football 的 spend 是帳的顯示副本");
    ok(ev.indexOf("put:" + BOOK) < ev.indexOf("fetch") && ev.indexOf("put:" + BOOK) >= 0, "先記帳（put 帳）、再送請求");
    ok(r.football.wrote && r.extra.skipped, "沒有外電時號外不做事");
    ok(!logs.some((l) => l.includes(KEY)), "記錄裡沒有金鑰");
  }
  { // 只翻新條目；翻過的沿用、不再送
    reset2(); const prev = { updated: "u", items: [{ src: "BBC", title: "舊譯", lead: "舊導", url: "https://x.example/1", time: raw(1).time, came: "c0" }], spend: { cycle: "c", usd: 1, calls: 1 }, tried: {} };
    const k = aikv({ "feed:fb_raw": fbRaw([raw(1), raw(2)]), "feed:football": prev }); useApi((b) => fbAnswer(b));
    await run(k);
    ok(apiLog.length === 1 && eq(JSON.parse(apiLog[0].body.messages[0].content).map((x) => x.title), ["Title 2"]), "只送沒翻過的那一則");
    const fb = J(k, "feed:football");
    ok(fb.items.length === 2 && fb.items.find((i) => i.url.endsWith("/1")).title === "舊譯" && fb.items.find((i) => i.url.endsWith("/1")).came === "c0" && fb.items.find((i) => i.url.endsWith("/2")).title === "譯Title 2", "舊的沿用（title、came 不變）、新的是新翻的");
    await run(k); ok(apiLog.length === 1, "再跑一次：沒有新稿，不送");
    ok(J(k, "feed:football").items.length === 2, "沒有新稿時仍照常寫回（updated 照走）");
  }
  { // 每次最多 8 則、其餘等下次
    reset2(); const k = aikv({ "feed:fb_raw": fbRaw(Array.from({ length: 12 }, (_, i) => raw(i + 1))) }); useApi((b) => fbAnswer(b));
    await run(k); ok(JSON.parse(apiLog[0].body.messages[0].content).length === 8 && J(k, "feed:football").items.length === 8, "PER_RUN 8：一次送最新 8 則");
    await run(k); ok(JSON.parse(apiLog[1].body.messages[0].content).length === 4 && J(k, "feed:football").items.length === 12, "其餘 4 則下一輪送");
  }
  { // 標題 40 字、導語 90 字（碼位）；不合格記 tried，兩次後不再送
    reset2(); const k = aikv({ "feed:fb_raw": fbRaw([raw(1), raw(2), raw(3), raw(4)]) });
    useApi((b, n) => (n > 1 ? reply({ items: [] }) : reply({ items: [{ i: 0, title: "字".repeat(40), lead: "導".repeat(90) }, { i: 1, title: "字".repeat(41), lead: "" }, { i: 2, title: "😀".repeat(40), lead: "x" }, { i: 9, title: "越界", lead: "" }] })));
    await run(k); let fb = J(k, "feed:football");
    ok(fb.items.map((i) => i.url.slice(-1)).sort().join() === "1,3" && fb.tried["https://x.example/2"] === 1 && fb.tried["https://x.example/4"] === 1 && !fb.tried["https://x.example/1"], "40 字／90 字（碼位算）過；41 字、越界、沒答的記 tried 一次（emoji 一個算一字）");
    await run(k); fb = J(k, "feed:football"); ok(fb.tried["https://x.example/2"] === 2 && apiLog.length === 2, "第二次還是不合格：tried 2");
    await run(k); ok(apiLog.length === 2, "tried 到 2（GIVE_UP）：不再送");
  }
  { // 整批用不上 → 逐則重送（含 400 退路）
    reset2(); const k = aikv({ "feed:fb_raw": fbRaw([raw(1), raw(2)]) });
    useApi((b, n) => (n === 1 ? reply("not json at all") : fbAnswer(b)));
    await run(k); const fb = J(k, "feed:football");
    ok(apiLog.length === 3 && fb.items.length === 2 && JSON.parse(apiLog[1].body.messages[0].content).length === 1, "整批不是 JSON：每則各送一次");
    ok(J(k, BOOK).football.calls === 3, "三個請求三筆帳");
    reset2(); const k2 = aikv({ "feed:fb_raw": fbRaw([raw(1), raw(2)]) }); useApi((b) => reply({ items: [] }, { stop: "max_tokens" }));
    await run(k2); ok(apiLog.length === 2 && J(k2, "feed:football").tried["https://x.example/1"] === 1 && !J(k2, "feed:football").tried["https://x.example/2"], "max_tokens／拒絕也算整批沒用上；第一則單獨重送仍不能用：這一輪停（只 2 個請求），那一則記 tried、其餘下輪再試");
  }
  { // 400 → 不帶 fallback 再問一次（第二個請求另記帳，只計一次費）
    reset2(); const k = aikv({ "feed:fb_raw": fbRaw([raw(1)]) });
    useApi((b, n) => (n === 1 ? { status: 400, json: { error: { type: "invalid_request_error", message: "unknown beta" } } } : fbAnswer(b)));
    const r = await run(k);
    ok(apiLog.length === 2 && apiLog[0].headers["anthropic-beta"] && apiLog[0].body.fallbacks === "default" && !apiLog[1].headers["anthropic-beta"] && !("fallbacks" in apiLog[1].body), "400：第二次不帶 beta 標頭與 fallbacks");
    ok(spendOK(J(k, BOOK), 0.007, 0) && J(k, BOOK).football.calls === 1 && J(k, "feed:football").items.length === 1, "被 400 拒的那次不計費，只計成功那次");
  }
  { // 計費：非 Sonnet 往高算；iterations 取大；沒回應記 NO_ANSWER_USD；非 2xx 不計費
    reset2(); let k = aikv({ "feed:fb_raw": fbRaw([raw(1)]) }); useApi((b) => ({ ...fbAnswer(b), json: { ...fbAnswer(b).json, model: "claude-opus-5-5" } })); await run(k);
    ok(spendOK(J(k, BOOK), (1000 * 8 + 500 * 40) / 1e6, 0), "退路換了模型：照 PRICE_OTHER（8／40）");
    reset2(); k = aikv({ "feed:fb_raw": fbRaw([raw(1)]) }); useApi((b) => reply({ items: [{ i: 0, title: "t", lead: "" }] }, { usage: { input_tokens: 100, output_tokens: 50, cache_read_input_tokens: 10, iterations: [{ input_tokens: 800, output_tokens: 100 }, { input_tokens: 1000, output_tokens: 500 }] } })); await run(k);
    ok(spendOK(J(k, BOOK), (1800 * 2 + 600 * 10) / 1e6, 0), "iterations 各次加總（比頂層大就用加總）；快取讀算輸入");
    reset2(); k = aikv({ "feed:fb_raw": fbRaw([raw(1)]) }); useApi(() => "throw"); await run(k);
    ok(spendOK(J(k, BOOK), 0.04, 0) && J(k, BOOK).football.calls === 1 && ev.indexOf("put:" + BOOK) < ev.indexOf("fetch"), "沒有回應：按 NO_ANSWER_USD 0.04 記，且是先記再送");
    ok(!J(k, "feed:football").tried["https://x.example/1"] && J(k, "feed:football").items.length === 0, "沒有回應：稿子不記 tried、等下一輪");
    reset2(); k = aikv({ "feed:fb_raw": fbRaw([raw(1)]) }); useApi(() => ({ status: 429, json: { error: { type: "rate_limit_error" } } })); await run(k);
    ok(spendOK(J(k, BOOK), 0, 0) && J(k, BOOK).football.calls === 0 && !J(k, "feed:football")?.tried?.["https://x.example/1"], "429：沒答案不計費、不記 tried（沒有可放的稿就不寫，照舊）");
    reset2(); k = aikv({ "feed:fb_raw": fbRaw([raw(1)]) }); useApi(() => ({ status: 200, json: { model: "claude-sonnet-5-5", stop_reason: "end_turn", content: [] } })); await run(k);
    ok(spendOK(J(k, BOOK), 0.04, 0), "2xx 卻沒有 usage：帳上留 0.04");
  }
  { // 帳讀不到／壞掉／寫不進去：不花、不發
    const bad = [["讀不到", null, { failGet: [BOOK] }], ["不是 JSON", "oops{"], ["陣列", "[]"], ["期對不上", { cycle: "2026-11-10T00:00:00+00:00", football: { usd: 0, calls: 0 }, extra: { usd: 0, calls: 0 } }],
      ["usd 負數", { cycle: "2026-12-13T00:00:00+00:00", football: { usd: -1, calls: 0 }, extra: { usd: 0, calls: 0 } }], ["usd 是字串", { cycle: "2026-12-13T00:00:00+00:00", football: { usd: "3", calls: 0 }, extra: { usd: 0, calls: 0 } }],
      ["缺 extra", { cycle: "2026-12-13T00:00:00+00:00", football: { usd: 0, calls: 0 } }], ["calls 不是整數", { cycle: "2026-12-13T00:00:00+00:00", football: { usd: 0, calls: 1.5 }, extra: { usd: 0, calls: 0 } }]];
    for (const [name, v, opt] of bad) {
      reset2(); const init = { "feed:fb_raw": fbRaw([raw(1)]), "feed:wire": wireOf(2) }; if (v !== null) init[BOOK] = v;
      const k = aikv(init, opt || {}), before = k.m.get(BOOK); useApi((b) => (isFb(b) ? fbAnswer(b) : reply({ picks: [{ i: 0, why: "x" }] })));
      await run(k);
      ok(apiLog.length === 0 && aiCalls === 0 && k.m.get(BOOK) === before && !k.puts.includes(BOOK), `帳${name}：不送請求、不覆寫帳`);
      ok(!J(k, "feed:extra_news")?.items?.length, `帳${name}：號外不發`);
    }
    reset2(); let k = aikv({ "feed:fb_raw": fbRaw([raw(1), raw(2)]), "feed:wire": wireOf(2), "feed:football": { updated: "u", items: [{ src: "BBC", title: "舊譯", lead: "", url: "https://x.example/1", time: raw(1).time }], tried: {} } }, { failPut: [BOOK] }); useApi((b) => fbAnswer(b));
    await run(k); ok(apiLog.length === 0 && !k.m.has(BOOK), "帳寫不進去：不送請求（足球與號外都不送）");
    ok(J(k, "feed:football")?.items.length === 1 && J(k, "feed:football").items[0].title === "舊譯", "帳寫不進去：已有的稿照常寫回（不翻新的）");
    reset2(); k = aikv({ "feed:fb_raw": fbRaw([raw(1)]), "feed:wire": wireOf(2), [BOOK]: { cycle: "2026-12-13T00:00:00+00:00", football: { usd: 0, calls: 0 }, extra: { usd: 0, calls: 0 } } }); useApi((b) => (isFb(b) ? fbAnswer(b) : reply({ picks: [] })));
    await run(k); ok(apiLog.length === 2 && ev.filter((e) => e === "put:" + BOOK).length >= 2, "帳讀得到、寫得進去：正常花");
  }
  { // 上限：足球 20、號外 12、換期歸零
    const mk = (f, e, cyc = "2026-12-13T00:00:00+00:00") => ({ cycle: cyc, football: { usd: f, calls: 9 }, extra: { usd: e, calls: 9 } });
    reset2(); let k = aikv({ "feed:fb_raw": fbRaw([raw(1)]), "feed:wire": wireOf(2), [BOOK]: mk(20, 0) }); useApi((b) => (isFb(b) ? fbAnswer(b) : reply({ picks: [] })));
    await run(k); ok(apiLog.length === 1 && !isFb(apiLog[0].body), "足球到 20 美元：足球停、號外照做");
    ok(J(k, "feed:football") !== undefined && J(k, BOOK).football.usd === 20, "足球停了：稿照常寫回、帳不動");
    reset2(); k = aikv({ "feed:fb_raw": fbRaw([raw(1)]), "feed:wire": wireOf(2), [BOOK]: mk(0, 12) }); useApi((b) => (isFb(b) ? fbAnswer(b) : reply({ picks: [] }))); await run(k); ok(apiLog.length === 1 && isFb(apiLog[0].body), "號外到 12 美元：號外停、足球照做");
    reset2(); k = aikv({ "feed:wire": wireOf(2), [BOOK]: mk(180, 10) }); useApi(() => reply({ picks: [] })); await run(k); ok(apiLog.length === 0, "兩件合計到 190：號外不送（MONTH_CAP）");
    reset2(); k = aikv({ "feed:wire": wireOf(2), [BOOK]: mk(0, 10) }); useApi(() => reply({ picks: [] })); await run(k); ok(apiLog.length === 1, "對照：合計 10，號外照送");
    reset2(); k = aikv({ "feed:fb_raw": fbRaw([raw(1)]), "feed:wire": wireOf(2), [BOOK]: mk(19.99, 11.99) }); useApi((b) => (isFb(b) ? fbAnswer(b) : reply({ picks: [] }))); await run(k); ok(apiLog.length === 2, "差一分到上限：還能送（上限用 >=，只多一個請求）");
    reset2(); k = aikv({ "feed:fb_raw": fbRaw([raw(1)]), "feed:wire": wireOf(2), [BOOK]: mk(19.99, 0) }); useApi((b) => (isFb(b) ? ({ ...fbAnswer(b), json: { ...fbAnswer(b).json, usage: { input_tokens: 1e6, output_tokens: 0 } } }) : reply({ picks: [] })));
    await run(k); ok(J(k, BOOK).football.usd > 20, "記帳照實（一次超過也記）；下一輪就停"); reset2(); k.m.set("feed:fb_raw", JSON.stringify(fbRaw([raw(1), raw(2)]))); useApi((b) => fbAnswer(b)); await run(k); ok(apiLog.length === 0, "超過後下一輪足球不再送");
    // 換期：舊期的帳到頂，新期從零
    reset2(); k = aikv({ "feed:fb_raw": fbRaw([raw(1, { time: stampTW(Date.parse("2027-01-10T13:03:00Z")) })]) }); useApi((b) => fbAnswer(b));
    k.m.set(BOOK, JSON.stringify(mk(20, 12)));
    await run(k, { now: Date.parse("2027-01-10T13:04:00Z") }); ok(apiLog.length === 0, "2027-01-10 13:04 UTC 還是舊期（帳到頂：不送）");
    await run(k, { now: Date.parse("2027-01-10T13:12:00Z") }); const NB = "ai:spend:2027-01-10"; ok(apiLog.length === 1 && spendOK(J(k, NB), 0.007, 0) && J(k, NB).football.calls === 1 && J(k, NB).cycle === "2027-01-10T13:05:00+00:00", "13:05 後換期：新 key 從 0 起記");
    ok(J(k, BOOK).football.usd === 20, "舊期的帳不動");
  }
  { // 帳的寫入間隔：同一個 key 至少隔 gapMs
    reset2(); const k = aikv({ "feed:fb_raw": fbRaw([raw(1), raw(2)]) }); useApi((b, n) => (n === 1 ? reply("x") : fbAnswer(b)));
    await run(k, { deps: { gapMs: 120 } }); const t = k.putAt[BOOK], gaps = t.slice(1).map((x, i) => x - t[i]);
    ok(t.length >= 4 && gaps.every((g) => g >= 110), `帳的 put 兩次之間至少隔 gapMs（${t.length} 次，最短 ${Math.min(...gaps)} ms）`);
  }
  { // 一件失敗不影響另一件
    const book0 = { cycle: "2026-12-13T00:00:00+00:00", football: { usd: 0, calls: 0 }, extra: { usd: 0, calls: 0 } };
    const base = () => ({ "feed:fb_raw": fbRaw([raw(1)]), "feed:wire": wireOf(2), [BOOK]: book0 });
    reset2(); let k = aikv(base()); useApi((b) => (isFb(b) ? "throw" : reply({ picks: [{ i: 0, why: "地震" }] })));
    await run(k); ok(J(k, "feed:football") !== undefined && J(k, "feed:extra_news").items.length === 1 && spendOK(J(k, BOOK), 0.04, 0.007), "足球沒回應（記 0.04）：號外照發、照記");
    reset2(); k = aikv(base()); useApi((b) => (isFb(b) ? fbAnswer(b) : "throw")); await run(k);
    ok(J(k, "feed:football").items.length === 1 && J(k, "feed:extra_news") && spendOK(J(k, BOOK), 0.007, 0.04) && Object.keys(J(k, "feed:extra_news").tried).length === 0, "號外沒回應：足球照翻；號外的稿不記 tried");
    reset2(); k = aikv(base(), { failGet: ["feed:fb_raw"] }); useApi((b) => reply({ picks: [{ i: 1, why: "戰爭" }] })); const r = await run(k);
    ok(r.football.error && J(k, "feed:extra_news").items.length === 1 && J(k, "feed:extra_news").items[0].title === "外電 1", "足球讀不到原稿（KV 丟錯）：號外照做");
    reset2(); k = aikv(base(), { failPut: ["feed:football"] }); useApi((b) => (isFb(b) ? fbAnswer(b) : reply({ picks: [{ i: 0, why: "x" }] }))); const r2 = await run(k);
    ok(r2.football.error && J(k, "feed:extra_news").items.length === 1 && spendOK(J(k, BOOK), 0.007, 0.007), "feed:football 寫不進去：號外照發、帳都收到");
    reset2(); k = aikv(base(), { failGet: ["feed:wire"] }); useApi((b) => fbAnswer(b)); const r3 = await run(k);
    ok(r3.extra.error && J(k, "feed:football").items.length === 1, "外電讀不到：號外出錯、足球照翻");
    reset2(); k = aikv(base()); useApi((b) => (isFb(b) ? reply({ items: [] }, { stop: "refusal" }) : reply({ picks: [{ i: 0, why: "x" }] }))); await run(k);
    ok(J(k, "feed:extra_news").items.length === 1, "足球被拒絕：號外不受影響");
  }
  { // 新聞號外
    const book0 = { cycle: "2026-12-13T00:00:00+00:00", football: { usd: 0, calls: 0 }, extra: { usd: 0, calls: 0 } };
    reset2(); let k = aikv({ "feed:wire": wireOf(3), [BOOK]: book0 }); useApi(() => reply({ picks: [{ i: 1, why: "元首去世，" + "長".repeat(80) }, { i: 1, why: "重複" }, { i: 7, why: "越界" }] }, { inT: 2000, outT: 50 }));
    await run(k); const e = J(k, "feed:extra_news"), q = apiLog[0].body;
    ok(q.system === AIM.EX_PROMPT && q.max_tokens === 2000 && q.model === "claude-sonnet-5-5" && eq(q.output_config.format.schema, AIM.EX_SCHEMA) && q.fallbacks === "default", "號外請求：prompt、schema、模型、max_tokens 2000 照搬 extra.py");
    ok(eq(JSON.parse(q.messages[0].content), { wire: [0, 1, 2].map((i) => ({ i, src: "中央社", title: `外電 ${i}`, lead: `導言 ${i}` })), done: [] }), "送出 {wire:[{i,src,title,lead}], done:[]}");
    ok(keys(e) === "updated,items,judged,tried" && e.items.length === 1 && keys(e.items[0]) === "id,kind,how,title,url,at,until" && e.items[0].id === "news:https://w.example/1" && e.items[0].kind === "news" && e.items[0].how === "news" && e.items[0].title === "外電 1", "feed:extra_news：只放 news，形狀 updated,items,judged,tried；重複與越界的 pick 不發");
    ok(e.items[0].at === stampTW(NOWAI) && e.items[0].until === "2026-12-17T07:30+08:00", "號外 at＝現在、until＝隔天發刊時間 07:30");
    ok(Object.keys(e.judged).length === 3 && Object.values(e.judged).every((v) => v === "2026-12-16T12:00+08:00") && spendOK(J(k, BOOK), 0, (2000 * 2 + 50 * 10) / 1e6), "送出的 3 則記入 judged（半點時間）；帳記在號外名下");
    await run(k); ok(apiLog.length === 1, "判過的不再送");
    // done：近 3 天已發的標題
    reset2(); k = aikv({ "feed:wire": wireOf(2, { url: undefined }), [BOOK]: book0 }); // 沒有 https 網址的外電不算
    useApi(() => reply({ picks: [] })); await run(k); ok(apiLog.length === 0, "沒有 https 網址的外電不送");
    reset2(); const old = [{ id: "news:a", kind: "news", how: "news", title: "三天內", url: "https://o/1", at: stampTW(NOWAI - 2 * 864e5), until: stampTW(NOWAI + HR) }, { id: "news:b", kind: "news", how: "news", title: "四天前", url: "https://o/2", at: stampTW(NOWAI - 4 * 864e5), until: stampTW(NOWAI + HR) }, { id: "news:c", kind: "news", how: "news", title: "九天前", url: "https://o/3", at: stampTW(NOWAI - 9 * 864e5), until: stampTW(NOWAI + HR) }, { id: "barca:z", kind: "barca", how: "x", title: "巴薩", url: "", at: stampTW(NOWAI), until: stampTW(NOWAI + HR) }];
    k = aikv({ "feed:wire": wireOf(1), "feed:extra_news": { updated: "u", items: old, judged: {}, tried: {} }, [BOOK]: book0 }); useApi(() => reply({ picks: [] })); await run(k);
    ok(eq(JSON.parse(apiLog[0].body.messages[0].content).done.map((x) => x.title), ["三天內"]), "done＝近 3 天已發的標題");
    ok(J(k, "feed:extra_news").items.map((x) => x.id).join() === "news:a,news:b", "items 只留 news、8 天內（九天前的、別類的不留）");
    // 時段：07:30–23:00（以半點算）
    for (const [hm, want] of [["07:12", false], ["07:42", true], ["12:12", true], ["23:12", true], ["23:42", false], ["02:12", false]]) {
      reset2(); k = aikv({ "feed:wire": wireOf(1), [BOOK]: book0 }); useApi(() => reply({ picks: [] })); await run(k, { now: tw("2026-12-16", hm) }); ok((apiLog.length === 1) === want, `號外時段：${hm} ${want ? "判" : "不判"}`);
    }
    // 22:00 後做的號外，多留一天
    reset2(); k = aikv({ "feed:wire": wireOf(1), [BOOK]: book0 }); useApi(() => reply({ picks: [{ i: 0, why: "x" }] })); await run(k, { now: tw("2026-12-16", "22:12") });
    ok(J(k, "feed:extra_news").items[0].until === "2026-12-18T07:30+08:00", "22:00 後做的：until 再晚一天");
    // 回答不合格：記 tried、不算判過；兩次後不再送
    reset2(); k = aikv({ "feed:wire": wireOf(1), [BOOK]: book0 }); useApi(() => reply("{}")); await run(k);
    ok(J(k, "feed:extra_news").tried["https://w.example/0"] === 1 && !Object.keys(J(k, "feed:extra_news").judged).length && !J(k, "feed:extra_news").items.length, "回答沒有 picks：不發、記 tried、不算判過");
    await run(k); await run(k); ok(apiLog.length === 2 && J(k, "feed:extra_news").tried["https://w.example/0"] === 2, "tried 到 2 不再送");
    // 上一版讀不懂：不做不寫
    reset2(); k = aikv({ "feed:wire": wireOf(1), "feed:extra_news": "{oops", [BOOK]: book0 }); useApi(() => reply({ picks: [{ i: 0, why: "x" }] })); await run(k);
    ok(apiLog.length === 0 && k.m.get("feed:extra_news") === "{oops", "號外上一版讀不懂：不送、不寫（發兩次比漏發糟）");
    reset2(); k = aikv({ "feed:wire": wireOf(1), "feed:extra_news": { items: [] }, [BOOK]: book0 }, { failGet: ["feed:extra_news"] }); await run(k); ok(apiLog.length === 0, "號外上一版 KV 讀不到：不送");
    // 30 則上限
    reset2(); k = aikv({ "feed:wire": wireOf(40), [BOOK]: book0 }); useApi(() => reply({ picks: [] })); await run(k); ok(JSON.parse(apiLog[0].body.messages[0].content).wire.length === 30, "號外一次最多 30 則");
    // 沒有金鑰
    reset2(); k = aikv({ "feed:wire": wireOf(1), "feed:fb_raw": fbRaw([raw(1)]), "feed:football": { updated: "u", items: [{ src: "BBC", title: "舊譯", lead: "", url: "https://x.example/1", time: raw(1).time }], tried: {} }, [BOOK]: book0 }); useApi(() => reply({ picks: [] })); await run(k, { key: "" }); ok(apiLog.length === 0 && J(k, "feed:extra_news") && J(k, "feed:football"), "沒有金鑰：不送，稿照常寫回");
  }
  { // 子請求：最壞情況與尋常情況（KV 讀寫與 fetch 都算）
    const book0 = { cycle: "2026-12-13T00:00:00+00:00", football: { usd: 0, calls: 0 }, extra: { usd: 0, calls: 0 } };
    reset2(); let k = aikv({ "feed:fb_raw": fbRaw(Array.from({ length: 12 }, (_, i) => raw(i + 1))), "feed:wire": wireOf(30), [BOOK]: book0 });
    useApi((b) => (b.fallbacks ? { status: 400, json: { error: { message: "no" } } } : reply({ items: [] }, { stop: "max_tokens", inT: 100, outT: 10 })));
    const r = await run(k); const total = k.n + apiLog.length;
    ok(total <= 50 && r.used <= 48 && aiCalls === apiLog.length, `最壞（每個請求 400 重送、整批失敗逐則送滿）：子請求 ${total}（KV ${k.n}＋fetch ${apiLog.length}），自己數的 ${r.used}，不超過 48`);
    ok(apiLog.length >= 4, `最壞情形請求數 ${apiLog.length}（足球 批＋第一則各 400 重送＝4，之後這一輪停；號外 400 重送）`);
    ok(J(k, "feed:football") !== undefined && J(k, "feed:extra_news") !== undefined, "最壞情形：兩份稿都寫得出去（收尾的子請求有留）");
    say(`  最壞一輪：子請求 ${total}、KV 寫入 ${k.puts.length}（帳 ${k.puts.filter((x) => x === BOOK).length}）、請求 ${apiLog.length}`);
    reset2(); k = aikv({ "feed:fb_raw": fbRaw([raw(1), raw(2)]), "feed:wire": wireOf(3), [BOOK]: book0 }); useApi((b) => (isFb(b) ? fbAnswer(b) : reply({ picks: [] }))); await run(k);
    ok(k.n + apiLog.length <= 14, `尋常一輪：子請求 ${k.n + apiLog.length}（KV ${k.n}、fetch ${apiLog.length}）`);
  }
  { // 逐則重送：連續 2 則沒譯成就停；跳過寫入時紀錄不寫「已寫」
    reset2(); const k = aikv({ "feed:fb_raw": fbRaw(Array.from({ length: 8 }, (_, i) => raw(i + 1))) });
    useApi((b) => (JSON.parse(b.messages[0].content).length > 1 ? reply("x") : reply({ items: [{ i: 0, title: "長".repeat(60), lead: "" }] })));
    await run(k); ok(apiLog.length === 3 && Object.keys(J(k, "feed:football").tried).length === 2, "整批不能用、單則都不合格：批＋2 則就停（3 個請求），其餘下輪再試");
    reset2(); const k2 = aikv({ "feed:fb_raw": fbRaw(Array.from({ length: 4 }, (_, i) => raw(i + 1))) });
    useApi((b) => (JSON.parse(b.messages[0].content).length > 1 ? reply("x") : JSON.parse(b.messages[0].content)[0].title === "Title 2" ? reply({ items: [] }) : fbAnswer(b)));
    await run(k2); ok(apiLog.length === 1 + 4 && J(k2, "feed:football").items.length === 3, "沒有連續 2 則沒譯成：照常送完");
    reset2(); const k3 = aikv({ "feed:wire": wireOf(1), [BOOK]: { cycle: "2026-12-13T00:00:00+00:00", football: { usd: 0, calls: 0 }, extra: { usd: 0, calls: 0 } } }); useApi(() => reply({ picks: [] }));
    const r1 = await run(k3); const r2 = await run(k3, { now: NOWAI + 1800e3 });
    ok(r1.extra.wrote === true && r2.extra.wrote === false && k3.puts.filter((x) => x === "feed:extra_news").length === 1, "內容沒變且不到 60 分鐘：紀錄 wrote:false、沒有寫");
  }
  { // 一整天（48 輪 AI）的 KV 寫入次數：回答一直不能用、beta 一直被拒、尋常日
    const book0 = { cycle: "2026-12-13T00:00:00+00:00", football: { usd: 0, calls: 0 }, extra: { usd: 0, calls: 0 } };
    const day = async (api, grow) => {
      reset2(); const k = aikv({ "feed:fb_raw": fbRaw(Array.from({ length: 8 }, (_, i) => raw(i + 1))), "feed:wire": wireOf(30), [BOOK]: book0 }); useApi(api);
      let w = 0, f = 0;
      for (let i = 0; i < 48; i++) {
        const now = NOWAI + i * 1800e3;
        if (grow) { if (i % 2 === 0) k.m.set("feed:fb_raw", JSON.stringify(fbRaw([...JSON.parse(k.m.get("feed:fb_raw")).items, raw(100 + i, { time: stampTW(now) })]))); const wr = JSON.parse(k.m.get("feed:wire")); wr.items.unshift({ src: "中央社", title: "新" + i, lead: "", url: "https://w.example/n" + i, time: stampTW(now) }); k.m.set("feed:wire", JSON.stringify(wr)); }
        await AIM.runAi({ NEST: k.NEST }, now, { key: KEY, gapMs: 0 });
      }
      return { writes: k.puts.length, book: k.puts.filter((x) => x === BOOK).length, req: apiLog.length };
    };
    const A = await day(() => reply("not json at all"), false), Bq = await day((b) => (b.fallbacks ? { status: 400, json: { error: { message: "no" } } } : reply("not json at all")), false), N = await day((b) => (isFb(b) ? fbAnswer(b) : reply({ picks: [] })), true);
    say(`  AI 一天 48 輪 KV 寫入：回答一直不能用 ${A.writes}（帳 ${A.book}、請求 ${A.req}）；beta 也一直被拒 ${Bq.writes}（帳 ${Bq.book}、請求 ${Bq.req}）；尋常日（每小時 1 則新足球稿、每輪 1 則新外電）${N.writes}（帳 ${N.book}、請求 ${N.req}）`);
    ok(A.writes < 300 && Bq.writes < 400, `一直不能用的一天：寫入 ${A.writes}／${Bq.writes}，遠低於舊的 541／906`);
  }
  { // 推播那一輪絕不碰 AI；AI 那一輪也不碰推播
    const env = await freshEnv({ ANTHROPIC_API_KEY: KEY }); const [a] = await enroll(env, 1);
    env.NEST.m.set("feed:fb_raw", JSON.stringify(fbRaw([raw(1)]))); env.NEST.m.set("feed:wire", JSON.stringify(wireOf(2)));
    site = { "content/push-brief.json": { push: [a.hash], issues: [issueRow("2026-12-17")] }, "content/late.json": {}, "content/push-ping.json": { id: "pz" } };
    const snap = () => JSON.stringify([...env.NEST.m].filter(([k2]) => k2.startsWith("ai:") || k2 === "feed:football" || k2 === "feed:extra_news"));
    aiCalls = 0; useApi(() => reply({ items: [] }));
    for (const ev2 of [{ scheduledTime: tw("2026-12-17", "07:35") }, { cron: "*/5 * * * *", scheduledTime: tw("2026-12-17", "07:40") }, { cron: "12,42 * * * * ", scheduledTime: tw("2026-12-17", "12:12") }, { cron: "*/5 * * * *", scheduledTime: tw("2026-12-17", "12:12") }, { cron: undefined, scheduledTime: tw("2026-12-17", "12:42") }, {}]) await W.scheduled(ev2, env);
    ok(aiCalls === 0 && snap() === "[]", "推播那一輪（沒有 cron、*/5、字串打錯、同一分鐘）：不呼叫 Anthropic、不寫 ai:* 與 feed:football／extra_news");
    ok(pushes.length >= 1, "推播那一輪照常送出刊推播");
    pushes = []; siteCalls = []; reset2(); useApi((b) => (isFb(b) ? fbAnswer(b) : reply({ picks: [] }))); const pingBefore = env.NEST.m.get("push:ping:last");
    await W.scheduled({ cron: AI_CRON, scheduledTime: tw("2026-12-17", "12:12") }, env);
    ok(aiCalls === 2 && pushes.length === 0 && siteCalls.length === 0 && env.NEST.m.get("push:ping:last") === pingBefore, "AI 那一輪：只做 AI，不送推播、不抓網站、不碰推播旗標");
    ok(J(env.NEST, "feed:football").items.length === 1 && J(env.NEST, BOOK) !== undefined, "AI 那一輪（event.cron 對上）寫出 feed:football 與帳");
  }
  { // 金鑰：同一個 helper（NTHROPIC_API_KEY 也行）；TOGETHER 絕不讀；記錄裡沒有金鑰
    const read = []; const k = aikv({ "feed:fb_raw": fbRaw([raw(1)]) });
    const env = new Proxy({ NEST: k.NEST, NTHROPIC_API_KEY: KEY, TOGETHER: "2020-02-02", OWNER_YARDS: "NEST-AAAA-BBBB", LETTERS_KEY: "lk" }, { get(t, p) { read.push(String(p)); return t[p]; } });
    reset2(); useApi((b) => fbAnswer(b)); await W.scheduled({ cron: AI_CRON, scheduledTime: NOWAI }, env);
    ok(apiLog.length === 1 && apiLog[0].headers["x-api-key"] === KEY, "金鑰照 ask() 的讀法：ANTHROPIC_API_KEY || NTHROPIC_API_KEY");
    ok(!read.includes("TOGETHER") && !read.includes("OWNER_YARDS") && !read.includes("LETTERS_KEY") && !read.includes("ANTHROPIC_ADMIN_KEY"), "AI 那一輪不讀 TOGETHER 與其他秘密：實際讀了 " + [...new Set(read)].join());
    ok(![...k.m.values()].some((v) => v.includes("2020-02-02") || v.includes(KEY)) && !logs.some((l) => l.includes(KEY) || l.includes("2020-02-02")), "KV 與記錄裡沒有金鑰、沒有 TOGETHER");
  }
  { // PROMPT 與 football.py／extra.py 逐字相同（舊程式還在 repo 裡時才比）
    const { readFileSync, existsSync } = await import("node:fs"), { fileURLToPath } = await import("node:url");
    const py = (f) => { const p = fileURLToPath(new URL("./" + f, import.meta.url)); return existsSync(p) ? readFileSync(p, "utf8").match(/\nPROMPT = """([\s\S]*?)"""/)?.[1] : null; };
    const f = py("football.py"), e = py("extra.py");
    ok(f === null || f === AIM.FB_PROMPT, "足球 PROMPT 與 football.py 逐字相同"); ok(e === null || e === AIM.EX_PROMPT, "號外 PROMPT 與 extra.py 逐字相同");
    ok(f !== undefined && e !== undefined, "（比對有取到 PROMPT）");
  }
}

console.error = origErr; console.log = origLog;
for (const f of failed) say(f);
say(`push_worker.test.mjs：${pass} 過／${fail} 沒過`);
process.exit(fail ? 1 : 0);
