// 推播搬到 Worker 第一組：scripts/nest-worker.js 的 /push/* 與 scheduled。假 KV、假網站、假推播服務、固定時間，不連網。
// 預期文案與雜湊由 scripts/push.py（Python）算出後抄在這裡。跑法：bun scripts/push_worker.test.mjs
import { deriveKeys } from "./push-crypto.mjs";
import { unb64u, b64u } from "./push-crypto.mjs";

const W = (await import("./nest-worker.js")).default;
let pass = 0, fail = 0;
const ok = (c, name) => { if (c) pass++; else { fail++; console.log("沒過：" + name); } };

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
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url));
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

{ // 時間：07:25 不送；07:30 送；07:35 不重送
  reset(); const env = await freshEnv(); const [a] = await enroll(env, 1);
  site = { "content/push-brief.json": { push: [a.hash], issues: [issueRow(D)] }, "content/late.json": {}, "content/push-ping.json": {} };
  await tick(env, tw(D, "07:25")); ok(pushes.length === 0, "07:25 不送");
  await tick(env, tw(D, "07:30")); ok(pushes.length === 1, "07:30 有刊就送");
  const p = pushes[0], h = p.headers;
  ok(p.endpoint === a.dev.endpoint && h.TTL === "14400" && h.Urgency === "high" && h["Content-Encoding"] === "aes128gcm" && h.Authorization.startsWith("vapid t="), "送的標頭：TTL 14400、Urgency high、aes128gcm、vapid");
  ok(eq(await decrypt(a.dev, p.body), PY[D]), "07:30 的內容與 push.py 的出刊文案一字不差");
  ok(String(env.NEST.m.get(flag(D, a.hash))).startsWith("pending 2026-12-16T23:30"), "送之前先寫旗標（pending＋時間），2xx 後保留");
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
  await tick(env, tw(S, "08:10")); ok(pushes.length === 0, "週日缺欄 08:10 還等");
  await tick(env, tw(S, "08:15")); ok(pushes.length === 1, "週日缺欄 08:15 才發");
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
{ // 失敗處理：410／404 刪訂閱；403 不刪、不寫旗標、下一輪再試；5xx 同
  reset(); const env = await freshEnv(); const [a, b, c, d] = await enroll(env, 4);
  site = { "content/push-brief.json": { push: [a.hash, b.hash, c.hash, d.hash], issues: [issueRow(D)] }, "content/late.json": {}, "content/push-ping.json": {} };
  pushStatus = { [a.dev.endpoint]: 410, [b.dev.endpoint]: 404, [c.dev.endpoint]: 403, [d.dev.endpoint]: 500 };
  await tick(env, tw(D, "07:30"));
  ok(!env.NEST.m.has(`push:sub:${a.hash}`) && !env.NEST.m.has(`push:sub:${b.hash}`), "410、404 刪該訂閱");
  ok(env.NEST.m.has(`push:sub:${c.hash}`) && env.NEST.m.has(`push:sub:${d.hash}`), "403、500 不刪訂閱");
  ok(env.NEST.m.has(flag(D, a.hash)) && env.NEST.m.has(flag(D, b.hash)) && !env.NEST.m.has(flag(D, c.hash)) && !env.NEST.m.has(flag(D, d.hash)), "404／410 旗標保留；403、5xx 旗標刪掉");
  pushes = []; pushStatus = {};
  await tick(env, tw(D, "07:35"));
  ok(pushes.length === 2 && pushes.map((p) => p.endpoint).sort().join() === [c.dev.endpoint, d.dev.endpoint].sort().join(), "下一輪只重試 403、500 那兩台（410／404 已刪的不再送）");
  ok(env.NEST.m.has(flag(D, c.hash)) && env.NEST.m.has(flag(D, d.hash)), "重試成功才寫旗標");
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
  await tick(env, tw(D, "07:40")); ok(pushes.length === 1 && !env.NEST.m.has(flag(D, a.hash)), "5xx：送了一次、旗標被刪");
  pushStatus = {}; await tick(env, tw(D, "07:45")); ok(pushes.length === 2 && env.NEST.m.has(flag(D, a.hash)), "下一輪重送，成功後旗標在");
  await tick(env, tw(D, "07:50")); await tick(env, tw(D, "07:55")); ok(pushes.length === 2, "2xx 後不再重送");
  // 5xx 之後連旗標都刪不掉：紀錄、不爆
  reset(); env = await freshEnv(); const [b] = await enroll(env, 1);
  site["content/push-brief.json"] = { push: [b.hash], issues: [issueRow(D)] }; pushStatus = { [b.dev.endpoint]: 500 };
  env.NEST.delete = async () => { throw new Error("KV down"); };
  await tick(env, tw(D, "07:30")); ok(pushes.length === 1 && logs.some((l) => l.includes("flag not deleted")), "刪旗標失敗：紀錄、接受這次漏送");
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
  const timed = (env) => { const t = { put: 0, del: [] }; const p0 = env.NEST.put, d0 = env.NEST.delete;
    env.NEST.put = async (k, ...a) => { if (k.startsWith("push:sent:")) t.put = Date.now(); return p0.call(env.NEST, k, ...a); };
    env.NEST.delete = async (k) => { if (k.startsWith("push:sent:")) t.del.push(Date.now()); return d0.call(env.NEST, k); }; return t; };
  const setT0 = globalThis.setTimeout;
  for (const [name, mode, status] of [["5xx（0.2 秒內回來）", null, 500], ["網路錯誤（fetch 丟例外）", "throw"], ["逾時", "hang"]]) {
    reset(); env = await freshEnv(); const [a] = await enroll(env, 1);
    site = { "content/push-brief.json": { push: [a.hash], issues: [issueRow(D)] }, "content/late.json": {}, "content/push-ping.json": {} };
    if (mode) pushMode = { [a.dev.endpoint]: mode }; if (status) pushStatus = { [a.dev.endpoint]: status };
    if (mode === "hang") globalThis.setTimeout = (f, ms, ...x) => setT0(f, ms === 10000 ? 50 : ms, ...x); // 10 秒逾時縮成 50 毫秒
    const t = timed(env); const t1 = Date.now();
    await tick(env, tw(D, "07:30")); globalThis.setTimeout = setT0;
    ok(pushes.length === 1 && !env.NEST.m.has(flag(D, a.hash)), `${name}：送一次、旗標被刪`);
    ok(t.del.length === 1 && t.del[0] - t.put >= 1090, `${name}：刪旗標在寫入之後至少 1.1 秒（${t.del[0] - t.put} ms）`);
    if (mode === "hang") ok(logs.some((l) => l.includes("timeout")), "逾時：紀錄一行");
    reset(); await tick(env, tw(D, "07:35")); ok(pushes.length === 1 && env.NEST.m.has(flag(D, a.hash)), `${name}：下一輪重送一次，成功後旗標在`);
    await tick(env, tw(D, "07:40")); ok(pushes.length === 1, `${name}：成功後不再重送`);
  }
  // 刪失敗：等 1.1 秒重刪一次，仍失敗才記
  reset(); env = await freshEnv(); const [b] = await enroll(env, 1);
  site = { "content/push-brief.json": { push: [b.hash], issues: [issueRow(D)] }, "content/late.json": {}, "content/push-ping.json": {} };
  pushStatus = { [b.dev.endpoint]: 500 }; const dels = []; const d1 = env.NEST.delete; let n = 0;
  env.NEST.delete = async (k) => { if (k.startsWith("push:sent:")) { dels.push(Date.now()); if (++n === 1) throw new Error("KV 429"); } return d1.call(env.NEST, k); };
  await tick(env, tw(D, "07:30"));
  ok(dels.length === 2 && dels[1] - dels[0] >= 1090 && !env.NEST.m.has(flag(D, b.hash)) && !logs.some((l) => l.includes("flag not deleted")), "刪失敗：隔 1.1 秒重刪一次，成功就不記");
  reset(); env = await freshEnv(); const [c] = await enroll(env, 1);
  site["content/push-brief.json"] = { push: [c.hash], issues: [issueRow(D)] }; pushStatus = { [c.dev.endpoint]: 500 }; const dels2 = [];
  env.NEST.delete = async (k) => { if (k.startsWith("push:sent:")) dels2.push(Date.now()); throw new Error("KV down"); };
  await tick(env, tw(D, "07:30"));
  ok(dels2.length === 2 && dels2[1] - dels2[0] >= 1090 && logs.some((l) => l.includes("flag not deleted")), "兩次都刪失敗：只重刪一次、紀錄");
}
{ // 缺欄文案不許出現「補上了會再叫你」（即使 promise 為 true）
  reset(); const env = await freshEnv(); const [a] = await enroll(env, 1);
  site = { "content/push-brief.json": { push: [a.hash], issues: [issueRow(D, { missing: ["「x」"], promise: true })] }, "content/late.json": {}, "content/push-ping.json": {} };
  await tick(env, tw(D, "07:40")); const j = await decrypt(a.dev, pushes[0].body);
  ok(pushes.length === 1 && !j.body.includes("補上了會再叫你"), "缺欄文案不含「補上了會再叫你」");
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

console.error = origErr; console.log = origLog;
say(`push_worker.test.mjs：${pass} 過／${fail} 沒過`);
process.exit(fail ? 1 : 0);
