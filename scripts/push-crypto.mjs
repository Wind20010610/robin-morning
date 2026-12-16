// Web Push 加密（RFC 8291 aes128gcm）與 VAPID 簽章（RFC 8292）。只用 WebCrypto，不 import 任何東西（之後打包進 Worker 單檔）。
const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder();

export function b64u(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function unb64u(str) {
  const s = String(str).replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(s + "=".repeat((4 - (s.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

async function hmac(key, data) {
  const k = await subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await subtle.sign("HMAC", k, data));
}

// 公鑰 raw(65) 轉 JWK 的 x、y
function pubToXY(raw) {
  return { x: b64u(raw.slice(1, 33)), y: b64u(raw.slice(33, 65)) };
}

export async function generateVapidKeys() {
  const kp = await subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const publicKey = b64u(new Uint8Array(await subtle.exportKey("raw", kp.publicKey)));
  const privateJwk = await subtle.exportKey("jwk", kp.privateKey);
  return { publicKey, privateJwk };
}

export async function vapidAuth({ endpoint, subject, publicKey, privateJwk, now }) {
  const nowMs = now instanceof Date ? now.getTime() : now ?? Date.now();
  const nowSec = nowMs > 1e11 ? Math.floor(nowMs / 1000) : Math.floor(nowMs); // 容許傳毫秒或秒
  const header = { typ: "JWT", alg: "ES256" };
  const claims = { aud: new URL(endpoint).origin, exp: nowSec + 12 * 3600, sub: subject };
  const input = b64u(enc.encode(JSON.stringify(header))) + "." + b64u(enc.encode(JSON.stringify(claims)));
  const key = await subtle.importKey("jwk", privateJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  // WebCrypto ECDSA 輸出本來就是 r||s（IEEE P1363，64 bytes），不轉 DER
  const sig = new Uint8Array(await subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(input)));
  return `vapid t=${input}.${b64u(sig)}, k=${publicKey}`;
}

// RFC 8291 第 3.3/3.4 節金鑰推導；回傳中間值供測試比對
export async function deriveKeys({ asPrivateJwk, asPublic, uaPublic, auth, salt, swap = false }) {
  const asKey = await subtle.importKey("jwk", asPrivateJwk, { name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
  // swap＝接收端視角：私鑰是 ua 的，對方公鑰是 as 的；key_info 永遠是 ua||as
  const uaKey = await subtle.importKey("raw", swap ? asPublic : uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdhSecret = new Uint8Array(await subtle.deriveBits({ name: "ECDH", public: uaKey }, asKey, 256));
  const prkKey = await hmac(auth, ecdhSecret);
  const keyInfo = concat(enc.encode("WebPush: info\0"), uaPublic, asPublic);
  const ikm = await hmac(prkKey, concat(keyInfo, new Uint8Array([1])));
  const prk = await hmac(salt, ikm);
  const cekInfo = enc.encode("Content-Encoding: aes128gcm\0");
  const nonceInfo = enc.encode("Content-Encoding: nonce\0");
  const cek = (await hmac(prk, concat(cekInfo, new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, concat(nonceInfo, new Uint8Array([1])))).slice(0, 12);
  return { ecdhSecret, prkKey, keyInfo, ikm, prk, cekInfo, cek, nonceInfo, nonce };
}

export async function encryptPayload({ plaintext, p256dh, auth, _asKeyPair, _salt }) {
  const uaPublic = typeof p256dh === "string" ? unb64u(p256dh) : p256dh;
  const authSecret = typeof auth === "string" ? unb64u(auth) : auth;
  const data = typeof plaintext === "string" ? enc.encode(plaintext) : plaintext;
  if (uaPublic.length !== 65 || uaPublic[0] !== 4) throw new Error("p256dh must be 65-byte uncompressed P-256 point");

  let asPublic, asPrivateJwk;
  if (_asKeyPair) {
    asPublic = unb64u(_asKeyPair.publicKey);
    const { x, y } = pubToXY(asPublic);
    asPrivateJwk = _asKeyPair.privateJwk ?? { kty: "EC", crv: "P-256", x, y, d: _asKeyPair.d };
  } else {
    const kp = await subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    asPublic = new Uint8Array(await subtle.exportKey("raw", kp.publicKey));
    asPrivateJwk = await subtle.exportKey("jwk", kp.privateKey);
  }
  const salt = _salt ? (typeof _salt === "string" ? unb64u(_salt) : _salt) : globalThis.crypto.getRandomValues(new Uint8Array(16));

  const { cek, nonce } = await deriveKeys({ asPrivateJwk, asPublic, uaPublic, auth: authSecret, salt });
  const rs = 4096;
  if (data.length > rs - 17 - 1) throw new Error("payload too large for a single record");
  const padded = concat(data, new Uint8Array([2]));
  const aes = await subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await subtle.encrypt({ name: "AES-GCM", iv: nonce }, aes, padded));
  const header = new Uint8Array(21);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, rs, false);
  header[20] = 65;
  return concat(header, asPublic, ct);
}

export async function sendPush({ subscription, payload, vapid, ttl = 86400, urgency, topic }) {
  const body = await encryptPayload({ plaintext: payload, p256dh: subscription.keys.p256dh, auth: subscription.keys.auth });
  const headers = {
    "Content-Encoding": "aes128gcm",
    "Content-Type": "application/octet-stream",
    TTL: String(ttl),
    Authorization: await vapidAuth({ endpoint: subscription.endpoint, ...vapid }),
  };
  if (urgency) headers.Urgency = urgency;
  if (topic) headers.Topic = topic;
  const res = await fetch(subscription.endpoint, { method: "POST", headers, body });
  return { status: res.status, gone: res.status === 404 || res.status === 410 };
}
