// 推播加密與 VAPID 測試。跑法：~/.bun/bin/bun scripts/push_crypto.test.mjs（全過 exit 0）
// 金鑰全是 RFC 8291 第 5 節公開的範例金鑰；VAPID 的鑰是每次臨時產的。
import { b64u, unb64u, generateVapidKeys, vapidAuth, encryptPayload, deriveKeys } from "./push-crypto.mjs";

let fail = 0, pass = 0;
function ok(cond, msg) { if (cond) { pass++; console.log("  ✓ " + msg); } else { fail++; console.log("  ✗ " + msg); } }
const eq = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const strip = (s) => s.replace(/\s+/g, "");

const UA_PRIV = "q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94";
const UA_PUB = strip("BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcx aOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4");
const AS_PRIV = "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw";
const AS_PUB = strip("BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIg Dll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8");
const SALT = "DGv6ra1nlYgDCS1FRnbzlw";
const AUTH = "BTBZMqHH6r4Tts7J_aSIgg";
const PLAIN = "V2hlbiBJIGdyb3cgdXAsIEkgd2FudCB0byBiZSBhIHdhdGVybWVsb24";
const FINAL = strip(`DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml
   mlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPT
   pK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN`);

console.log("RFC 8291 第 5 節範例");
const plaintext = unb64u(PLAIN);
ok(new TextDecoder().decode(plaintext) === "When I grow up, I want to be a watermelon", "明文解出來是 watermelon 那句");
const out = await encryptPayload({ plaintext, p256dh: UA_PUB, auth: AUTH, _asKeyPair: { publicKey: AS_PUB, d: AS_PRIV }, _salt: SALT });
ok(b64u(out) === FINAL, "最終訊息與文件逐位元相同");
ok(out.length === 144, "長度 144（86 表頭＋41 明文＋1 分隔＋16 tag；文件範例標的 Content-Length: 145 與實際 base64 解碼長度不符）");
const out2 = await encryptPayload({ plaintext, p256dh: UA_PUB, auth: AUTH, _asKeyPair: { publicKey: AS_PUB, d: AS_PRIV }, _salt: unb64u(SALT) });
ok(eq(out, out2), "_salt 給 bytes 也行");

console.log("附錄 A 中間值");
const asPub = unb64u(AS_PUB), uaPub = unb64u(UA_PUB);
const { x, y } = { x: b64u(asPub.slice(1, 33)), y: b64u(asPub.slice(33, 65)) };
const k = await deriveKeys({ asPrivateJwk: { kty: "EC", crv: "P-256", x, y, d: AS_PRIV }, asPublic: asPub, uaPublic: uaPub, auth: unb64u(AUTH), salt: unb64u(SALT) });
ok(b64u(k.ecdhSecret) === "kyrL1jIIOHEzg3sM2ZWRHDRB62YACZhhSlknJ672kSs", "ecdh_secret");
ok(b64u(k.prkKey) === "Snr3JMxaHVDXHWJn5wdC52WjpCtd2EIEGBykDcZW32k", "PRK_key");
ok(b64u(k.keyInfo) === strip("V2ViUHVzaDogaW5mbwAEJXGyvs3942BVGq8e0PTNNmwRzr5VX4m8t7GGpTM5FzFo7OLr4BhZe9MEebhuPI-OztV3ylkYfpJGmQ22ggCLDgT-M_SrDepxkU21WCP3O1SUj0EwbZIHMtu5pZpTKGSCIA5Zent7wmC6HCJ5mFgJkuk5cwAvMBKiiujwa7t45ewP"), "key_info");
ok(b64u(k.ikm) === "S4lYMb_L0FxCeq0WhDx813KgSYqU26kOyzWUdsXYyrg", "IKM");
ok(b64u(k.prk) === "09_eUZGrsvxChDCGRCdkLiDXrReGOEVeSCdCcPBSJSc", "PRK");
ok(b64u(k.cekInfo) === "Q29udGVudC1FbmNvZGluZzogYWVzMTI4Z2NtAA", "cek_info");
ok(b64u(k.cek) === "oIhVW04MRdy2XN9CiKLxTg", "CEK");
ok(b64u(k.nonceInfo) === "Q29udGVudC1FbmNvZGluZzogbm9uY2UA", "nonce_info");
ok(b64u(k.nonce) === "4h_95klXJ5E_qnoN", "NONCE");
ok(b64u(out.slice(0, 86)) === strip("DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8"), "86 bytes 表頭");
ok(b64u(out.slice(86)) === strip("8pfeW0KbunFT06SuDKoJH9Ql87S1QUrdirN6GcG7sFz1y1sqLgVi1VhjVkHsUoEsbI_0LpXMuGvnzQ"), "密文（含 tag）");

console.log("不給注入值（隨機金鑰與 salt）");
const rnd = await encryptPayload({ plaintext, p256dh: UA_PUB, auth: AUTH });
ok(rnd.length === 144 && rnd[20] === 65 && rnd[21] === 4, "長度、idlen、公鑰首位正確");
ok(!eq(rnd, out), "與固定值結果不同");
// 用接收端私鑰解回來
{
  const salt = rnd.slice(0, 16), asp = rnd.slice(21, 86);
  // 接收端與送端的 ECDH 相同、key_info 順序也是 ua||as，故以接收端私鑰＋送端公鑰重算 CEK/NONCE 即可解密
  const kk = await deriveKeys({ asPrivateJwk: { kty: "EC", crv: "P-256", x: b64u(uaPub.slice(1, 33)), y: b64u(uaPub.slice(33, 65)), d: UA_PRIV }, asPublic: asp, uaPublic: uaPub, auth: unb64u(AUTH), salt, swap: true });
  const key = await crypto.subtle.importKey("raw", kk.cek, "AES-GCM", false, ["decrypt"]);
  const pt = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: kk.nonce }, key, rnd.slice(86)));
  ok(eq(pt.slice(0, -1), plaintext) && pt[pt.length - 1] === 2, "接收端私鑰能解回原文（尾端 0x02）");
}

console.log("VAPID");
const vk = await generateVapidKeys();
const pubRaw = unb64u(vk.publicKey);
ok(pubRaw.length === 65 && pubRaw[0] === 0x04, "k 是 65 bytes、首位 0x04");
const NOW = 1_800_000_000;
const endpoint = "https://web.push.apple.com/QWxhZGRpbjpvcGVuIHNlc2FtZQ";
const hdr = await vapidAuth({ endpoint, subject: "mailto:test@example.com", publicKey: vk.publicKey, privateJwk: vk.privateJwk, now: NOW * 1000 });
const m = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(hdr);
ok(!!m, "格式 vapid t=<JWT>, k=<key>");
const [, h64, c64, s64, kk64] = m;
const header = JSON.parse(new TextDecoder().decode(unb64u(h64)));
const claims = JSON.parse(new TextDecoder().decode(unb64u(c64)));
ok(header.typ === "JWT" && header.alg === "ES256", "header typ/alg");
ok(claims.aud === "https://web.push.apple.com", "aud 是 origin");
ok(claims.exp === NOW + 43200 && claims.exp - NOW <= 86400, "exp = now + 12 小時（不超過 24 小時）");
ok(claims.sub === "mailto:test@example.com", "sub");
ok(kk64 === vk.publicKey, "k 等於公鑰");
const sig = unb64u(s64);
ok(sig.length === 64, "簽章 64 bytes（r||s，非 DER）");
const vkey = await crypto.subtle.importKey("raw", pubRaw, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
const data = new TextEncoder().encode(h64 + "." + c64);
ok(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, vkey, sig, data), "公鑰驗簽成功");
const bad = sig.slice(); bad[10] ^= 1;
ok(!(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, vkey, bad, data)), "打亂一個位元後驗簽失敗");
const badData = new TextEncoder().encode(h64 + "." + c64 + "x");
ok(!(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, vkey, sig, badData)), "內容被改驗簽失敗");

console.log(`\n${pass} 過、${fail} 沒過`);
process.exit(fail ? 1 : 0);
