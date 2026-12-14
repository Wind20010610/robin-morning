// 新年拍手（Radetzky-Marsch；規格 12-14，甲「金色大廳」）：01-01 那期出刊（07:30）到隔天 07:30 下一期，首頁「今日紀念郵票」
// 卡正下方一張入口卡，跟首頁同一輪畫出來、高度固定（iPhone 沒有捲動錨定，不能後插）。點了整頁蓋上拍手畫面：一個 <dialog>，
// 在頂層，開關都不動首頁（照 outdoor-card.js）。跟著〈拉德茨基進行曲〉點畫面任何地方都算拍手；前後 0.15 秒內算拍準
// （規格 12-14：寬）；連續拍準 8 拍，指揮從背影轉過身來朝你點頭，再轉回去（編輯部自訂 8 拍）。整首拍完、至少點過一次頭，
// 郵票冊裡當年的元旦郵票多蓋一個小金戳「Radetzky <年>」（stamps.js 讀 rzMarked；一天一枚郵票的規矩不變）。
// 插畫在 radetzky-art.js。這裡的時段、拍點表、判定、計數都是純函式，不碰畫面（測試直接載這個檔）。
import { esc, store } from "./util.js";
import { calm } from "./motion.js";
import { stageHtml } from "./radetzky-art.js";

// ——— 時段：每年 01-01 出刊起，到 01-02 下一期出刊前（pubMin：出刊的分鐘數，app.js publishMin）———
export function rzOn(now, pubMin) {
  const md = String(now?.date || "").slice(5), m = Number(now?.minutes);
  return (md === "01-01" && m >= pubMin) || (md === "01-02" && m < pubMin);
}
export const rzDay = (now) => `${String(now?.date || "").slice(0, 4)}-01-01`; // 這段時間屬於哪一年的元旦（01-02 清晨也還是同一年）

// ——— 錄音與拍點表 ———
// 錄音：美國海軍陸戰隊樂隊（The President's Own）《Sound Off!》第 16 首，1992 年 5 月 18–21 日錄，John R. Bourgeois 指揮；
// 美國聯邦政府作品，屬公版（Commons 授權欄 PD-USMC；曲子是老史特勞斯 1848 年寫的）。專輯內頁這首沒有列編曲者（有編曲者的
// 曲目都有寫）。來源：Wikimedia Commons File:Radetzky_March.ogg（2,853,092 位元組），用 afconvert 轉成 AAC 96 kbps 的
// radetzky/radetzky-march.m4a（153.21 秒，1,896,024 位元組），轉檔前後時間差 0 ms。只在打開拍手畫面時才抓（不在 sw.js 的 SHELL）。
const SONG = new URL("./radetzky/radetzky-march.m4a", import.meta.url).href;
// 拍點：對這份錄音量的（解碼後算頻譜通量的起音包絡，動態規劃抓拍，再用前後各 4 拍擬合成平滑格線；低頻在拍點上的起音
// 是半拍上的 2 倍，確定是正拍）。跟抓到的拍點差：中位數 9 ms、九成 21 ms 內；反覆段同位置的拍點對不齊的量：中位數
// 10 ms、九成 30 ms 內。開頭 1 秒和最後一個和弦（146.50 秒）以後是靜音，裡面沒有拍。存的是相鄰兩拍的毫秒差。
const STEPS = "992,588,587,584,582,584,577,581,575,575,572,571,572,573,573,573,572,575,580,584,589,592,590,586,591,590,590,585,583,583,582,586,589,588,590,590,594,592,587,586,583,584,582,579,582,577,578,580,581,582,580,584,585,581,582,587,589,588,587,585,587,587,589,589,584,586,588,584,587,588,587,586,588,586,581,581,583,581,581,581,582,581,583,585,588,592,595,592,591,591,591,589,591,591,589,589,590,594,594,596,601,603,600,597,596,593,593,593,591,587,586,584,584,586,586,585,583,586,585,583,586,586,586,587,589,592,588,591,591,591,590,591,591,590,587,587,586,586,588,590,591,592,593,596,596,597,596,594,592,590,588,587,587,587,590,590,590,592,591,592,593,595,594,593,593,592,591,592,590,589,590,589,592,594,595,596,594,597,597,595,595,592,590,589,587,592,590,592,592,593,594,594,594,596,597,599,598,597,597,595,596,595,594,595,597,598,599,600,600,598,601,603,599,592,588,589,585,583,587,583,581,581,583,583,583,589,589,589,595,595,596,597,596,597,593,593,592,591,592,595,596,598,596,600,603,601,598,593";
export const BEATS = (() => { let t = 0; return STEPS.split(",").map((d) => (t += Number(d)) / 1000); })();
// 哪幾段要拍（編輯部自訂，照量到的音量分：這份錄音每次主題都是先弱奏、再強奏反覆——第一遍輕輕拍、反覆時大聲拍；
// 前奏不拍，中段三重奏不拍，從頭反覆起又拍）。[第幾拍起, 到第幾拍, 0 不拍／1 輕輕拍／2 大聲拍, 不拍時的提示]
const SEGS = [[0, 6, 0, "前奏・準備"], [7, 22, 1], [23, 38, 2], [39, 62, 1], [63, 68, 2], [69, 86, 1], [87, 110, 2], [111, 207, 0, "中段・不拍"], [208, 214, 2], [215, 230, 1], [231, 247, 2]];
export const MODE = BEATS.map((_, i) => SEGS.find(([a, z]) => i >= a && i <= z)[2]);
export const WINDOW = 0.15; // 前後幾秒內算拍準
export const NOD_EVERY = 8; // 連續拍準幾拍點一次頭
const LAST = BEATS.length - 1;
export const END = BEATS[LAST] + WINDOW + 1.2; // 最後一個和弦過了再一下就算拍完（後面約 6 秒是靜音，不等 ended）
export function cueAt(t) {
  if (t < BEATS[0] - .3) return SEGS[0][3];
  const s = SEGS.find(([a, z]) => t <= BEATS[z] + .3 && t >= BEATS[a] - .3) || SEGS.find(([a]) => t < BEATS[a]) || SEGS[SEGS.length - 1];
  return s[2] === 1 ? "輕輕拍" : s[2] === 2 ? "大聲拍" : s[3];
}

// ——— 判定與計數 ———
// 一次從頭拍到尾的紀錄。規則：要拍的那一拍，前後 WINDOW 內點到就算拍準，連續數加一，每到 NOD_EVERY 的倍數點一次頭（數字
// 繼續累加）；漏掉一拍，或在要拍的段落裡點在兩拍之間（窗外），連續數歸零；同一拍點兩下只算一次，第二下不罰；不拍的段落裡
// 點了不算也不罰；最後一拍過了以後點也不算。
export const newRun = () => ({ next: 0, hit: new Set(), streak: 0, nods: 0, hits: 0, misses: 0 });
// 把 t 秒以前判定窗已經過去、卻沒點到的要拍的拍子記成漏拍；回傳這次新漏的拍號
export function settle(run, t, beats = BEATS, mode = MODE) {
  const out = [];
  while (run.next < beats.length && beats[run.next] + WINDOW < t) {
    const i = run.next++;
    if (mode[i] && !run.hit.has(i)) { run.streak = 0; run.misses++; out.push(i); }
  }
  return out;
}
export function nearest(t, beats = BEATS) {
  let lo = 0, hi = beats.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (beats[m] <= t) lo = m; else hi = m; }
  return Math.abs(beats[lo] - t) <= Math.abs(beats[hi] - t) ? lo : hi;
}
// 在歌曲的第 t 秒點了一下。kind：hit 拍準／off 窗外（歸零）／again 同一拍第二下／ignore 不拍的段落或曲子外
export function tap(run, t, beats = BEATS, mode = MODE) {
  settle(run, t, beats, mode);
  if (!(t >= beats[0] - WINDOW) || t > beats[beats.length - 1] + WINDOW) return { kind: "ignore" };
  const k = nearest(t, beats);
  if (!mode[k]) return { kind: "ignore", beat: k };
  if (Math.abs(t - beats[k]) <= WINDOW + 1e-9) { // 加一點容差：浮點的 0.15 不能被當成 0.1500001
    if (run.hit.has(k)) return { kind: "again", beat: k };
    run.hit.add(k); run.hits++; run.streak++;
    const nod = run.streak % NOD_EVERY === 0;
    if (nod) run.nods++;
    return { kind: "hit", beat: k, nod };
  }
  run.streak = 0;
  return { kind: "off", beat: k };
}

// ——— 金戳：拍完整首、至少點過一次頭的年份（rm.radetzky）———
const KEPT = "radetzky";
const kept = () => { const v = store.get(KEPT, []); return Array.isArray(v) ? v.map(String) : []; };
export const rzMarked = (year) => kept().includes(String(year));
function keep(year) { const list = kept(); return list.includes(String(year)) || store.set(KEPT, [...list, String(year)]); }
// 郵票上的小金戳（stamps.js 蓋在元旦郵票畫面的右上角）：雙圈，上緣 RADETZKY，中間年份，下緣三個小菱形。
// 裡面的 class 都帶 pm-：郵票本身有 .stamp .yr 等樣式，不能撞名
export function rzPostmark(year) {
  const y = esc(String(year).replace(/\D/g, "").slice(0, 4)), id = `rzpm-${y}`;
  const sq = (x, yy) => `<rect x="-1.2" y="-1.2" width="2.4" height="2.4" transform="translate(${x} ${yy}) rotate(45)"/>`;
  return `<span class="rz-pm" aria-hidden="true"><svg viewBox="0 0 64 64"><defs><path id="${id}" d="M11.2 34 A21 21 0 1 1 52.8 34"/></defs><circle class="pm-o" cx="32" cy="32" r="29.5"/><circle class="pm-i" cx="32" cy="32" r="23"/>
    <text class="pm-arc"><textPath href="#${id}" startOffset="50%">RADETZKY</textPath></text><text class="pm-yr" x="32" y="38.6">${y}</text><path class="pm-ln" d="M17 42.5H47"/><g class="pm-sq">${sq(26, 49)}${sq(32, 50)}${sq(38, 49)}</g></svg></span>`;
}

// ——— 首頁入口卡（app.js viewFront 在今日紀念郵票卡後面畫；高度固定 276 點）———
export function rzEntryHtml() {
  return `<button type="button" class="rz-entry" aria-haspopup="dialog" aria-label="新年拍手：拉德茨基進行曲。拍準了，指揮會轉身朝你點頭">
    <span class="pic" aria-hidden="true">${stageHtml()}</span>
    <span class="txt"><span class="lbl"><b>新年拍手</b><span class="de">Radetzky-Marsch</span></span><span class="t">金色大廳的最後一首，換你拍手</span><span class="d">拍準了，指揮會轉身朝你點頭。</span></span><span class="go" aria-hidden="true">›</span></button>`;
}

// ——— 播放的規則（純函式，測試直接載）———
export const GRACE = 0.05; // 每一幀結算漏拍時往回讓 0.05 秒：窗尾那一下的點擊事件可能比那一幀晚到，不能先被算成漏拍
export const RESTART_AFTER = 1.6; // 拍完、出錯或被打斷後幾秒內再點不算重來：手還在跟著拍
export const MIN_SONG = 1 << 20; // 抓下來的錄音至少要這麼大（整檔 1.9 MB）
// 抓下來的是不是錄音：只擋 text/html（旅館 Wi-Fi 的登入頁會對每個網址回 200 text/html），其他型別都收（正式站對 .m4a
// 回什麼型別沒人實際看過，列白名單對不上的話元旦整天都放不出來），再看大小
export const isSong = (type, size) => !/^\s*text\/html\b/i.test(String(type || "")) && size > MIN_SONG;
export const STALL_AFTER = 5; // 按了開始幾秒後錄音還沒往前走，就當這次沒開始
// 錄音有沒有卡在起點：看 currentTime 有沒有往前走，不看 play() 回了沒（WebKit 被打斷時 play() 可能一直不回、paused 一直是 true）
export const stalled = (sinceMs, ct) => sinceMs >= STALL_AFTER * 1000 && !(ct > .05);
// 一幀：t 是換算出來的歌曲時間，ct 是錄音實際播到的地方。錄音停著就不往前走；t 不超過 ct 太多（牆上時鐘不算數）；
// 結算漏拍往回讓 GRACE；到 END 就算播完。回傳 { kind: hold|go|end, t, missed }
export function step(run, t, ct, paused) {
  if (paused || !Number.isFinite(ct)) return { kind: "hold", t: ct || 0, missed: [] };
  const s = Math.min(t, ct + .3), missed = settle(run, s - GRACE);
  return { kind: s >= END ? "end" : "go", t: s, missed };
}
// 算不算拍完整首：錄音真的播過最後一拍，而且至少點過一次頭
export const fullRun = (run, ct) => ct >= BEATS[LAST] && run.nods > 0;
// 這一下點擊要不要（重新）開始：準備好時點哪裡都行，拍完或出錯後只認那顆鈕；拍完、出錯、被打斷後都要過了 RESTART_AFTER
// （sinceMs：離那一刻多久；剛打開畫面時是 Infinity）
export const mayRestart = (state, sinceMs, onPad) => sinceMs >= RESTART_AFTER * 1000 && (state === "ready" || ((state === "end" || state === "err") && onPad));
// play() 被拒：NotAllowedError 是這一下不算播放手勢（回到「點一下開始」）；其他是錄音本身放不出來
export const playFail = (e) => (e?.name === "NotAllowedError" ? "ready" : "err");

// ——— 拍手畫面 ———
let dlg = null, ctx = null, run = newRun(), state = "load", audio = null, songUrl = null, loading = null, raf = 0, lastBeat = -1, sayTimer = 0, endedAt = -Infinity, lock = null, stallTimer = 0;
let samples = []; // 最近幾格的 audio.currentTime − performance.now()；取最大值當換算偏移（currentTime 偶爾是舊值，只會偏小）
const $ = (s) => dlg?.querySelector(s);
const mmss = (t) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, "0")}`;
const DOTS = Array.from({ length: NOD_EVERY }, () => "<i></i>").join("");
const LINE = {
  load: "音樂載入中……",
  ready: "第一遍輕輕拍，反覆時大聲拍，中段不拍。連續拍準 8 拍，指揮會轉身朝你點頭。",
  net: "音樂沒載下來。連上網路，再點一次。",
  broken: "這次放不出來。過一下再點一次試試。",
  paused: "音樂停了（來電、耳機拔掉或按了暫停）。再點一下，從頭開始。",
  hidden: "離開了一下，音樂停了。再點一下，從頭開始。",
  short: "音樂沒放完，這次不算。再點一下，從頭開始。",
  denied: "手機沒讓音樂開始，再點一下試試。",
  stall: "音樂一直沒有開始。再點一下試試。",
  seek: "音樂被拖動了，這次不算。再點一下，從頭開始。",
};

function build() {
  dlg = document.createElement("dialog");
  dlg.id = "rzD";
  dlg.className = "rz-d";
  dlg.setAttribute("aria-label", "新年拍手：拉德茨基進行曲");
  dlg.innerHTML = `<div class="rz-in">
    <div class="rz-top"><button type="button" class="rz-x" data-close>收起 ✕</button><span class="rz-cue"></span></div>
    <div class="rz-title"><b>拉德茨基進行曲</b><span>Radetzky-Marsch · Op. 228 · 1848</span></div>
    <figure class="rz-hall">${stageHtml(true)}<figcaption>Goldener Saal・從觀眾席看（本報插畫）</figcaption></figure>
    <p class="rz-say" aria-live="polite"></p>
    <div class="rz-dots" aria-hidden="true">${DOTS}</div><p class="rz-cnt"></p>
    <button type="button" class="rz-pad"><span class="k">拍</span><small></small></button>
    <div class="rz-prog"><span class="a">0:00</span><i><b></b></i><span class="z">2:33</span></div></div>`;
  // 收起：鈕、Esc（dialog 自己的 cancel）都走 close 事件
  dlg.addEventListener("click", (e) => {
    if (e.target.closest?.("[data-close]")) { dlg.close(); return; }
    // 開始要在 click 裡（iPhone 的播放手勢、防自動鎖定也要手勢），pointerdown 不算；拍完以後只有「再拍一次」那顆鈕會重來，
    // 而且要等 RESTART_AFTER 秒（手還在拍，不能一碰就重播）
    if (mayRestart(state, performance.now() - endedAt, Boolean(e.target.closest?.(".rz-pad")))) start();
  });
  dlg.addEventListener("pointerdown", (e) => {
    if (state !== "play" || e.button > 0 || e.target.closest?.("[data-close]")) return;
    clap(e.timeStamp);
  });
  dlg.addEventListener("close", stop);
  document.addEventListener("visibilitychange", () => { if (document.hidden && state === "play") halt(LINE.hidden); }); // 收到背景就停，回來從頭
  document.body.append(dlg);
}

// 錄音整檔抓下來交給 <audio>（blob 網址）：Safari 播網址會送 Range，sw.js 的 cacheFirst 回不了 206。回的是 text/html（登入頁）
// 或不到 1 MB 就當沒抓到，其他型別都收；給播放器的型別自己定成 audio/mp4，不靠主機回的 Content-Type。
function load() {
  if (songUrl) return Promise.resolve(songUrl);
  return (loading ||= fetch(SONG).then(async (r) => {
    const type = r.headers.get("content-type"), b = r.ok ? await r.blob() : null;
    if (!b || !isSong(type, b.size)) throw new Error(`not the recording: ${r.status} ${type} ${b?.size ?? "-"}`);
    return (songUrl = URL.createObjectURL(b.slice(0, b.size, "audio/mp4")));
  }).finally(() => { loading = null; }));
}
function forget() { if (songUrl) URL.revokeObjectURL(songUrl); songUrl = null; } // 放不出來的那份不留，下次重新抓
function fetchSong() {
  state = "load"; render();
  load().then(() => { if (state === "load") { state = "ready"; render(); } }, () => { if (state === "load") fail(LINE.net); });
}

export function openRadetzky({ day, earned = () => false } = {}) {
  if (!dlg) build();
  ctx = { day, year: String(day).slice(0, 4), earned };
  stop();
  endedAt = -Infinity; // 重新打開畫面：上一次的冷卻不算
  state = songUrl ? "ready" : "load";
  render();
  if (!dlg.open) dlg.showModal();
  if (!songUrl) fetchSong();
}
export function closeRadetzky() { if (dlg?.open) dlg.close(); } // 不比打開它的那一頁活得久（app.js route）

function start() {
  if (!songUrl) { fetchSong(); return; }
  stop();
  const a = (audio = new Audio());
  a.src = songUrl;
  a.preload = "auto";
  // 自己從不拖動；播放中被拖（鎖定畫面、控制中心的進度條）就不算這一次，免得拖到曲尾就蓋戳
  a.addEventListener("seeking", () => { samples = []; if (a === audio && state === "play" && a.currentTime > .5) halt(LINE.seek); });
  a.addEventListener("waiting", () => { samples = []; });
  // 不是自己按停的暫停（來電、拔掉耳機、控制中心、Siri）：停在這裡，從頭再來；播過最後一拍以後的暫停是曲子放完了
  a.addEventListener("pause", () => { if (a !== audio || state !== "play") return; if (a.ended || a.currentTime >= BEATS[LAST]) finish(); else halt(LINE.paused); });
  a.addEventListener("error", () => { if (a === audio && state === "play") fail(LINE.broken); });
  run = newRun(); lastBeat = -1; samples = [];
  state = "play";
  render();
  awake();
  const p = a.play(), t0 = performance.now();
  p?.catch?.((e) => { if (a !== audio || state !== "play") return; if (playFail(e) === "ready") halt(LINE.denied, false); else fail(LINE.broken); });
  // 5 秒後錄音還在起點（play() 沒回、被打斷、沒聲音）：別讓畫面一直停在「畫面哪裡都能拍」
  stallTimer = setTimeout(() => { if (a === audio && state === "play" && stalled(performance.now() - t0, a.currentTime)) halt(LINE.stall, false); }, STALL_AFTER * 1000);
  raf = requestAnimationFrame(frame);
}
function stop() {
  cancelAnimationFrame(raf); raf = 0; clearTimeout(sayTimer); clearTimeout(stallTimer);
  const a = audio;
  audio = null; // 先放開：接著自己 pause() 送出的 pause 事件就認不得這個播放器，不會當成被打斷
  if (a) { try { a.pause(); } catch { /* gone */ } a.removeAttribute("src"); }
  rest();
  $(".rz-cond")?.classList.remove("nod");
  if (state === "play") state = songUrl ? "ready" : "load";
}
// 停下來，回到「點一下開始」並說為什麼。被打斷時冷卻 RESTART_AFTER，不然正在跟拍的下一下就從頭播了；音樂根本沒開始時
// （手機不讓放、一直沒動）不冷卻，再點一下就重試
function halt(line = "", cool = true) { stop(); state = songUrl ? "ready" : "load"; if (line && cool) endedAt = performance.now(); render(line); }
function fail(line) { stop(); forget(); state = "err"; endedAt = performance.now(); render(line); }

// 防自動鎖定：三重奏有將近一分鐘不碰螢幕。在開始的那一下（手勢）要，停了就放；不支援的瀏覽器略過
function awake() {
  try {
    navigator.wakeLock?.request?.("screen").then((l) => { if (state === "play" && !lock) lock = l; else l.release().catch(() => {}); }, () => {});
  } catch { /* not here */ }
}
function rest() { const l = lock; lock = null; l?.release?.().catch?.(() => {}); }

function sample() {
  if (!audio || audio.paused) return;
  samples.push([performance.now(), audio.currentTime - performance.now() / 1000]);
  while (samples.length > 40 || (samples.length && performance.now() - samples[0][0] > 600)) samples.shift();
}
const offset = () => (samples.length ? Math.max(...samples.map((s) => s[1])) : (audio?.currentTime || 0) - performance.now() / 1000);
// 點下去那一刻是歌曲的第幾秒：事件的時間戳（跟 performance.now 同一個鐘）加上換算偏移
function songAt(ts) { const now = performance.now(), at = Number.isFinite(ts) && ts > 0 && Math.abs(now - ts) < 1000 ? ts : now; return at / 1000 + offset(); }

function frame() {
  raf = 0;
  const a = audio;
  if (state !== "play" || !a) return;
  sample();
  const s = step(run, songAt(performance.now()), a.currentTime, a.paused);
  if (s.kind === "hold") { raf = requestAnimationFrame(frame); return; } // 錄音停著：畫面、判定都不往前走（pause 事件會收尾）
  const t = s.t;
  if (s.missed.length) renderRun();
  // 背影的右臂跟著拍子揮
  const b = nearest(t);
  if (b !== lastBeat && Math.abs(BEATS[b] - t) < .06 && t >= BEATS[0] - .1) { lastBeat = b; beatArm(); }
  $(".rz-prog b").style.width = `${Math.min(100, (100 * t) / (a.duration || 153.2))}%`;
  $(".rz-prog .a").textContent = mmss(t);
  const cue = cueAt(t);
  if ($(".rz-cue").textContent !== cue) $(".rz-cue").textContent = cue;
  if (s.kind === "end") { finish(); return; }
  raf = requestAnimationFrame(frame);
}
function beatArm() {
  const arm = $(".rz-back .rz-b-arm"), cond = $(".rz-cond");
  if (!arm?.animate || calm() || cond?.classList.contains("nod")) return;
  arm.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(-9deg)", offset: .35 }, { transform: "rotate(0deg)" }], { duration: 430, easing: "ease-out" });
}
function clap(ts) {
  const r = tap(run, songAt(ts));
  if (r.kind === "ignore" || r.kind === "again") return;
  const pad = $(".rz-pad");
  pad.classList.remove("hit", "off"); void pad.offsetWidth; pad.classList.add(r.kind === "hit" ? "hit" : "off");
  renderRun();
  if (r.nod) nod();
}
// 指揮轉身、點頭、轉回去（style.css .rz-cond.nod，2.6 秒，只動 transform 與 opacity）
function nod() {
  const cond = $(".rz-cond");
  cond.classList.remove("nod"); void cond.offsetWidth; cond.classList.add("nod");
  say("指揮轉過身來，朝你點了點頭。");
  clearTimeout(sayTimer);
  sayTimer = setTimeout(() => { cond.classList.remove("nod"); if (state === "play") say(""); }, 2700);
}
function finish() {
  const ct = audio?.currentTime || 0;
  if (ct < BEATS[LAST]) { halt(LINE.short); return; } // 錄音沒真的播到最後一拍：不算拍完，不蓋戳
  const full = fullRun(run, ct), was = rzMarked(ctx.year);
  stop();
  state = "end";
  endedAt = performance.now();
  let line;
  if (!full) line = "拍完了。連續拍準 8 拍，指揮才會轉身；再來一次？";
  else if (was) line = `元旦郵票上的金戳 Radetzky ${ctx.year} 已經蓋好了。`;
  else if (!keep(ctx.year)) line = "手機的儲存空間滿了，金戳蓋不下去。";
  else if (ctx.earned()) line = `元旦郵票蓋上了金戳 Radetzky ${ctx.year}，收在郵票冊。`;
  else line = `金戳 Radetzky ${ctx.year} 先留著；今天這一份讀到最後一行，元旦郵票收進郵票冊時就會蓋上。`;
  render(line);
}
function say(s) { const el = $(".rz-say"); if (el && el.textContent !== s) el.textContent = s; }
function renderRun() {
  const lit = run.streak && run.streak % NOD_EVERY === 0 ? NOD_EVERY : run.streak % NOD_EVERY;
  dlg.querySelectorAll(".rz-dots i").forEach((d, i) => d.classList.toggle("on", i < lit));
  $(".rz-cnt").textContent = run.streak || run.nods ? `連續拍準 ${run.streak} 拍${run.nods ? `・點頭 ${run.nods} 次` : ""}` : "";
}
// line：這一次要說的話（拍完的結果、為什麼停了、為什麼放不出來）；沒給就用那個狀態平常的說明
function render(line = "") {
  if (!dlg) return;
  dlg.dataset.state = state;
  const small = { load: "載入中", ready: "點一下開始", play: "畫面哪裡都能拍", end: "再拍一次", err: "再試一次" }[state];
  $(".rz-pad small").textContent = small;
  $(".rz-cue").textContent = state === "play" ? cueAt(0) : "";
  say({ load: LINE.load, ready: line || LINE.ready, play: "", end: line, err: line || LINE.net }[state]);
  if (state === "ready" || state === "load" || state === "err") { run = newRun(); $(".rz-prog b").style.width = "0%"; $(".rz-prog .a").textContent = "0:00"; }
  renderRun();
}
