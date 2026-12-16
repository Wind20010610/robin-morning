// 足球快訊翻譯與新聞號外判斷（AI 兩件），從 GitHub Actions 的 scripts/football.py、scripts/extra.py 的 AI 段搬到 robin-nest。
// 由 nest-worker.js 的 scheduled 在「AI 那一輪」（AI_CRON）呼叫 runAi；推播那一輪絕不進來。
// 要用的 KV（同一個 NEST）：讀 feed:fb_raw（robin-feed 寫的足球原稿）、feed:wire（外電）、feed:football、feed:extra_news（上一版）；
//   寫 feed:football、feed:extra_news（兩者由 GET /feed/<名> 公開讀）與 ai:spend:<期>（花費帳，任何路由都不回傳）。
//
// 花費帳（紅線）：ai:spend:<期>＝{cycle, football:{usd,calls}, extra:{usd,calls}}。期＝creditCycle(now).from（每月 10 日 13:05 UTC 換期，第一期從 2026-12-13 00:00 UTC 起）
//   （key 用期的起日，例 ai:spend:2026-12-13、ai:spend:2027-01-10）。一輪只讀一次，兩件共用記憶體那一份、整份寫回。
//   - 帳讀不到（KV 丟錯）、壞掉（JSON 壞、欄位缺、數字不是有限的非負數、cycle 對不上）、寫不進去：本輪不花、不發。回 null 才當新期的 0。
//   - 先記帳、再送請求：每個請求先 put「用量＋NO_ANSWER_USD」，put 成功才 fetch。有回應就把那筆改成 bill_of 的實數；
//     非 2xx 回應照舊程式不計費、退回；逾時或斷線（可能仍被計費）留著 NO_ANSWER_USD。改帳只動記憶體，併進下一次 put（或這件事結束時的一次 put），
//     所以逐則重送時「結前一筆＋訂下一筆」是同一次寫入；同一個 key 兩次 put 至少隔 gapMs（KV 同 key 每秒一次）。
//   - 上限：足球 CYCLE_MAX 20、號外 CYCLE_MAX 12、兩件合計 MONTH_CAP 190（舊程式還加班次帳，Worker 上沒有那本帳）。除此之外不加安靜時段、軟上限
//     （社長 2026-11-26「我不希望有停的」）。唯一的時段是號外自己的 07:30–23:00，那是 extra.py may_judge 既有的規則，原樣保留（EX.JUDGE_FROM／JUDGE_TO；要全天判，改這兩個字串）。
//
// 子請求（免費方案 50 個，KV 讀寫也算）：本輪自己數（不碰推播那一輪的 RUN／meter），最多 MAX_SUBREQ=48；每個請求先確認「這次的 put＋fetch 加上收尾」放得下，
// 放不下就停止再送。最壞：足球 3 讀＋(1 批＋8 逐則)×(400 重送 ×2)×(put＋fetch)＝36＋收尾 2，號外 2 讀＋2 個請求×2＋收尾 2 ＝ 48 以內。
// KV 寫入（每輪最壞）：足球 (請求數 + 1) + feed:football 1；號外 (請求數 + 1) + feed:extra_news 1。尋常一輪：足球 0–3、號外 1–3。
import { TW_MS, isoTW } from "./feed/util.js";
import { creditCycle } from "./credit-cycle.js";

export const MODEL = "claude-sonnet-5-5";
const SONNET = "claude-sonnet-5"; // 名字以此起頭的（Sonnet 5.5、退路的 Sonnet 5）照 PRICE 算
export const PRICE = [2.0, 10.0];        // 每百萬 token（輸入, 輸出）：快取寫入與讀取算輸入
export const PRICE_OTHER = [8.0, 40.0];  // 退路把請求交給別的模型：往高算
export const NO_ANSWER_USD = 0.04;       // 沒有回應（逾時、斷線）的請求，照這個估計記
export const MONTH_CAP = 190.0, FOOTBALL_CYCLE_MAX = 20.0, EXTRA_CYCLE_MAX = 12.0;
export const MAX_SUBREQ = 48;
const TIMEOUT_MS = 60000;
// 與 nest-worker.js claude() 同一組版本與 beta（問這篇、日記用 Opus；這裡的模型與參數照舊 football.py／extra.py）
const API = "https://api.anthropic.com/v1/messages", API_VERSION = "2026-10-21", BETA = "server-side-fallback-2026-07-01";

// ---- 足球（football.py）----
const FB = { PER_RUN: 8, GIVE_UP: 2, MAX_ITEMS: 12, ONE_BY_ONE_S: 90, MAX_TOKENS: 8000, TITLE_MAX: 40, LEAD_MAX: 90, WINDOW_MS: 26 * 3600e3 };
export const FB_PROMPT = `你是台灣一份私人晨報的外電編譯，把英文、西班牙文的足球新聞譯成台灣繁體中文，放在首頁的足球快訊。讀者是台灣的巴薩球迷，但不一定認識每個球員。輸入是 JSON 陣列，每則有 i、title、desc。每則輸出 i、title、lead。

- title：一行，最多 28 字，直述「誰、怎麼了」。原標題故弄玄虛（只說「下一步」「表態」「預感成真」之類）時，用 desc 裡的事實寫成直述句。不加原文沒有的事實、評語或驚嘆號。
- lead：desc 第一句的意思，最多 60 字；desc 空白就給空字串。desc 若在句中被截斷，只寫確定的部分，不要猜後面。
- 不寫相對時間（今天、今晚、明天、昨天、本週、下週末、今天下午等）：原文的時間是西班牙或英國當地說法，讀者在台灣。原文有明確日期才寫「11 月 29 日」這種寫法，否則省略。
- 用台灣體育媒體的通行寫法：巴薩、皇馬、馬競、曼聯、曼城、利物浦、兵工廠、切爾西、熱刺、拜仁；歐冠、西甲、英超、德甲、義甲、青年歐冠；紅牌說「紅牌罰下」。人名用台灣常見譯法（Flick 弗里克、Fermín López 費爾明、Lamine Yamal 亞馬爾、Lewandowski 萊萬多夫斯基、Pedri 佩德里、Joan Garcia 霍安·加西亞、Bellingham 貝林漢、Raheem Sterling 斯特林）；冷門人名拿不準就保留原文拼法。球隊也一樣：沒有台灣通行中文名的球隊（尤其冷門的外國球隊）保留原文拼法，不要意譯或自己音譯（例如 Sabah 不要寫成「巴庫海洋」）。
- 比分寫成「3:2」。`;
export const FB_SCHEMA = {
  "type": "object",
  "properties": {
    "items": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "i": {
            "type": "integer"
          },
          "title": {
            "type": "string"
          },
          "lead": {
            "type": "string"
          }
        },
        "required": [
          "i",
          "title",
          "lead"
        ],
        "additionalProperties": false
      }
    }
  },
  "required": [
    "items"
  ],
  "additionalProperties": false
};
// ---- 新聞號外（extra.py）----
const EX = { PER_RUN: 30, GIVE_UP: 2, MAX_TOKENS: 2000, KEEP_MS: 8 * 864e5, SHOWN_MS: 3 * 864e5, JUDGED_KEEP_MS: 36 * 3600e3, JUDGE_FROM: "07:30", JUDGE_TO: "23:00", LATE_MIN: 22 * 60, PUBLISH_MIN: 7 * 60 + 30 };
export const EX_PROMPT = `你是台灣一份私人晨報的值班總編輯，讀者只有一位，住在台灣。首頁有一條「號外」細帶，只在真正的大事發生時才亮。你的工作：從剛進來的電訊裡，判斷有沒有哪一則夠格。

號外一個月只有寥寥幾次。發錯一次比漏掉一次更糟：拿不準就不選。大多數時候答案是一則都沒有。

輸入是 JSON：
- wire：剛進來的外電（i、src、title、lead）。
- done：最近幾天已經發過的號外標題。

外電（wire）只有到下面這個等級才算：
- 大地震、大海嘯：台灣本地有明顯傷亡或嚴重破壞，或世界上死傷慘重的。
- 戰爭爆發：國與國開戰、大規模入侵，或對一國首都、本土的大規模軍事攻擊；台海發生軍事衝突。
- 國家元首或政府首長去世、遇刺、被推翻；主要國家（台灣、美國、中國、日本等）選出新的元首或政府首長、或大選結果揭曉；教宗去世或選出新教宗。
- 死傷極為慘重的重大災難：大空難、大規模恐怖攻擊、核災等。
- 台灣重大政治事件：總統選舉或全國性公投結果、總統被罷免或彈劾、戒嚴、內閣總辭這一級。

外電裡不算的（就算是今天的頭條也不算）：
- 外交訪問、會談、聲明、譴責、制裁、關稅、談判、民調、示威。
- 選前的造勢、辯論、提名，地方選舉，部分內閣改組。
- 軍演、持續中衝突的每日戰況、停火談判。
- 股市、匯率、經濟數據、企業、科技產品。
- 元首以外的名人去世、體育賽事。
- 沒有重大傷亡的天災、颱風或天氣預報。
- done 裡已經發過的同一件事的後續報導、更新數字、各方反應。

同一件事有好幾則報導時，只選一則（最早、最清楚說出事實的那則）。

輸出 picks 陣列：每則選中的給 i 和 why（一句話，20 字內，說它屬於哪一類）。沒有夠格的就給空陣列。`;
export const EX_SCHEMA = {
  "type": "object",
  "properties": {
    "picks": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "i": {
            "type": "integer"
          },
          "why": {
            "type": "string"
          }
        },
        "required": [
          "i",
          "why"
        ],
        "additionalProperties": false
      }
    }
  },
  "required": [
    "picks"
  ],
  "additionalProperties": false
};

// ---- 期：用額度頁的 creditCycle（scripts/credit-cycle.js，每月 10 日 13:05 UTC，第一期從 2026-12-13 00:00 UTC 起）----
export const cycleOf = (ms) => creditCycle(new Date(ms)).from;
export const cycleIso = (start) => start.toISOString().replace(".000Z", "+00:00"); // 與舊 football.json spend.cycle 同格式（api_shift 的 isoformat）
export const bookKey = (start) => `ai:spend:${start.toISOString().slice(0, 10)}`;

const round6 = (x) => Math.round(x * 1e6) / 1e6;
const num = (x) => typeof x === "number" && Number.isFinite(x) && x >= 0;
const len = (s) => [...s].length; // Python 的 len 算碼位，不是 UTF-16 單位
const when = (s) => { const t = typeof s === "string" ? Date.parse(s) : NaN; return Number.isNaN(t) ? null : t; };
const asList = (v) => (Array.isArray(v) ? v : []);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class NoAnswer extends Error {}

// ---- 一輪的環境：子請求計數、KV、帳 ----
function makeCtx(env, now, deps) {
  const ctx = {
    env, now, key: deps.key || "", gapMs: deps.gapMs ?? 1100, t0: Date.now(), n: 0,
    fetchFn: deps.fetch || ((...a) => globalThis.fetch(...a)),
    book: null, bookKey: "", bookWhy: "", lastPut: 0, dirty: false, notes: [],
    room(k) { return ctx.n + k <= MAX_SUBREQ; },
    async kvText(key) { ctx.n++; return await env.NEST.get(key); },       // 丟錯就讓呼叫端決定
    async kvPut(key, text) { ctx.n++; await env.NEST.put(key, text); },
    // 讀一個 JSON：{state:"none"|"ok"|"bad", v}；KV 本身丟錯會往外丟（讀不到就不動）
    async kvJson(key) {
      const raw = await ctx.kvText(key);
      if (raw === null || raw === undefined) return { state: "none", v: null };
      try { const v = JSON.parse(raw); return v && typeof v === "object" && !Array.isArray(v) ? { state: "ok", v } : { state: "bad", v: null }; } catch { return { state: "bad", v: null }; }
    },
  };
  return ctx;
}

async function openBook(ctx) {
  const start = cycleOf(ctx.now), cycle = cycleIso(start), key = bookKey(start);
  let raw;
  try { raw = await ctx.kvText(key); } catch (e) { ctx.bookWhy = `花費帳讀不到（${e?.message || e}）`; return; }
  let book;
  if (raw === null || raw === undefined) book = { cycle, football: { usd: 0, calls: 0 }, extra: { usd: 0, calls: 0 } };
  else {
    try { book = JSON.parse(raw); } catch { ctx.bookWhy = "花費帳壞掉（不是 JSON）"; return; }
    const part = (p) => p && typeof p === "object" && num(p.usd) && Number.isInteger(p.calls) && p.calls >= 0;
    if (!book || typeof book !== "object" || book.cycle !== cycle || !part(book.football) || !part(book.extra)) { ctx.bookWhy = "花費帳壞掉（欄位不對）"; return; }
    book = { cycle, football: { usd: book.football.usd, calls: book.football.calls }, extra: { usd: book.extra.usd, calls: book.extra.calls } };
  }
  ctx.book = book; ctx.bookKey = key;
}

// 整份帳寫回。同一個 key 兩次 put 至少隔 gapMs。丟錯就把帳標成壞掉：本輪兩件都不再花。
async function putBook(ctx) {
  const wait = ctx.lastPut + ctx.gapMs - Date.now();
  if (wait > 0) await sleep(wait);
  ctx.lastPut = Date.now();
  try { await ctx.kvPut(ctx.bookKey, JSON.stringify(ctx.book)); ctx.dirty = false; }
  catch (e) { ctx.book = null; ctx.bookWhy = `花費帳寫不進去（${e?.message || e}）`; throw e; }
}
async function flushBook(ctx) { if (ctx.book && ctx.dirty && ctx.room(1)) { try { await putBook(ctx); } catch (e) { console.error(`ai: ${ctx.bookWhy}`); } } }

const capOf = { football: FOOTBALL_CYCLE_MAX, extra: EXTRA_CYCLE_MAX };
// 這件事現在能不能花：null＝可以，否則是原因
function capWhy(ctx, job) {
  if (!ctx.key) return "沒有 ANTHROPIC_API_KEY";
  if (!ctx.book) return ctx.bookWhy || "花費帳不能用";
  const b = ctx.book, name = job === "football" ? "足球" : "號外";
  if (b.football.usd + b.extra.usd >= MONTH_CAP) return `本期足球 ${b.football.usd.toFixed(2)}、號外 ${b.extra.usd.toFixed(2)} 美元，到了 ${MONTH_CAP} 的線`;
  if (b[job].usd >= capOf[job]) return `本期${name}已花 ${b[job].usd.toFixed(2)} 美元，到了 ${capOf[job]} 的上限`;
  return null;
}

// ---- 一個請求（先記帳再送）----
export function tokens(u) {
  return [(u?.input_tokens || 0) + (u?.cache_creation_input_tokens || 0) + (u?.cache_read_input_tokens || 0), u?.output_tokens || 0];
}
export function billOf(resp) {
  let [nIn, nOut] = tokens(resp.usage);
  const steps = asList(resp.usage?.iterations); // 退路之後，頂層 usage 只有最後答的那次；iterations 列出每一次
  if (steps.length) { nIn = Math.max(nIn, steps.reduce((s, x) => s + tokens(x)[0], 0)); nOut = Math.max(nOut, steps.reduce((s, x) => s + tokens(x)[1], 0)); }
  const [pIn, pOut] = String(resp.model || "").startsWith(SONNET) ? PRICE : PRICE_OTHER;
  return { in: nIn, out: nOut, usd: (nIn * pIn + nOut * pOut) / 1e6, model: resp.model };
}

// 一次 HTTP：先在帳上記 NO_ANSWER_USD（put 成功才送），回 {skip} 或 {status, body}；沒有回應丟 NoAnswer，回了就依結果改帳。
async function send(ctx, job, args, beta) {
  const why = capWhy(ctx, job);
  if (why) return { skip: why };
  const tail = job === "football" ? 2 + 6 : 2; // 這件事收尾的 flush＋put；足球還要留給號外的最小一輪（2 讀＋put＋fetch＋flush＋put）
  if (!ctx.room(2 + tail)) return { skip: "子請求快用完了，其餘下次再送" };
  const part = ctx.book[job];
  part.usd = round6(part.usd + NO_ANSWER_USD); part.calls += 1; ctx.dirty = true;
  try { await putBook(ctx); } catch { return { skip: ctx.bookWhy }; } // 寫不進去：不送
  const headers = { "content-type": "application/json", "x-api-key": ctx.key, "anthropic-version": API_VERSION };
  if (beta) headers["anthropic-beta"] = BETA;
  const body = { model: MODEL, max_tokens: args.maxTokens, system: args.system, messages: [{ role: "user", content: args.content }], output_config: { effort: "low", format: { type: "json_schema", schema: args.schema } } };
  if (beta) body.fallbacks = "default";
  ctx.n++;
  let res, out;
  try {
    res = await ctx.fetchFn(API, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT_MS) });
    out = await res.json().catch((e) => { if (res.ok) throw e; return null; }); // 2xx 的本文讀不出來＝沒有可用的回應，可能已計費
  } catch (e) { throw new NoAnswer(`${e?.name || "Error"}: ${String(e?.message || e).slice(0, 200)}`); }
  if (!res.ok) { // 有明確的錯誤回應：不計費，退回那一筆
    part.usd = round6(Math.max(0, part.usd - NO_ANSWER_USD)); part.calls = Math.max(0, part.calls - 1); ctx.dirty = true;
    return { status: res.status, body: out };
  }
  if (!out || typeof out.usage !== "object" || !out.usage) return { skip: "回應沒有 usage，帳上留 NO_ANSWER_USD", status: res.status, body: out, unbilled: true };
  const bill = billOf(out);
  part.usd = round6(Math.max(0, part.usd - NO_ANSWER_USD + bill.usd)); ctx.dirty = true;
  return { status: res.status, body: out, bill };
}

// 帶退路模型的請求被 400 拒了，就不帶再問一次（舊程式的做法；這是第二個請求，另記一筆帳）。回 {resp, bill} 或 {skip}。
async function call(ctx, job, args) {
  let r = await send(ctx, job, args, true);
  if (r.status === 400) {
    ctx.notes.push(`${job}：帶退路模型的請求被拒（${String(r.body?.error?.message || "").slice(0, 120)}），不帶再問一次`);
    r = await send(ctx, job, args, false);
  }
  if (r.skip && !r.status) return { skip: r.skip };
  if (r.skip) return { resp: r.body, bill: { in: 0, out: 0, usd: NO_ANSWER_USD, model: r.body?.model }, noUsage: true };
  if (r.status !== 200) throw new Error(`HTTP ${r.status}${r.body?.error?.type ? " " + r.body.error.type : ""}`);
  return { resp: r.body, bill: r.bill };
}
const textOf = (resp) => { const b = asList(resp?.content).find((x) => x && x.type === "text"); return b && typeof b.text === "string" ? b.text : null; };

// ---- 足球 ----
// 翻一批：回 {got:{批內編號→{title,lead}}, bill, why} 或 {skip}
async function translate(ctx, batch) {
  const content = JSON.stringify(batch.map((b, k) => ({ i: k, title: b.title, desc: b.desc })));
  const r = await call(ctx, "football", { maxTokens: FB.MAX_TOKENS, system: FB_PROMPT, content, schema: FB_SCHEMA });
  if (r.skip) return { skip: r.skip };
  const { resp, bill } = r;
  if (resp.stop_reason === "refusal" || resp.stop_reason === "max_tokens") return { got: {}, bill, why: `stop_reason=${resp.stop_reason}` };
  let answer;
  try { answer = JSON.parse(textOf(resp) ?? "\u0000"); } catch { return { got: {}, bill, why: "回答不是 JSON" }; }
  const got = {};
  for (const a of answer && typeof answer === "object" ? asList(answer.items) : []) {
    if (!a || typeof a !== "object") continue;
    const { i, title, lead } = a;
    if (!Number.isInteger(i) || i < 0 || i >= batch.length || i in got || typeof title !== "string" || typeof lead !== "string") continue;
    const t = title.trim(), l = lead.trim();
    if (t && len(t) <= FB.TITLE_MAX && len(l) <= FB.LEAD_MAX) got[i] = { title: t, lead: l };
  }
  return { got, bill, why: "" };
}

const triesOf = (prev) => {
  const t = prev?.tried, out = {};
  if (t && typeof t === "object" && !Array.isArray(t)) for (const [u, n] of Object.entries(t)) if (Number.isInteger(n) && n > 0) out[u] = n;
  return out;
};
// 稿的內容（不含 updated）沒變、且上一版寫入距今不到 60 分鐘就不寫（KV 免費方案每天寫入 1,000 次，三個 Worker 共用）。
// 上一版的 updated 是它寫入的半點，所以最久每 60–90 分鐘仍會寫一次，App 的「更新時間」不會停太久。
const stable = (v) => JSON.stringify(v, (k, x) => (k === "updated" ? undefined : x));
const KEEP_FRESH_MS = 60 * 60e3;
function sameAsKept(prev, data, now) {
  const at = Date.parse(prev?.updated);
  return Boolean(prev) && !Number.isNaN(at) && now - at < KEEP_FRESH_MS && stable(prev) === stable(data);
}
const halfOf = (ms) => Math.floor((ms + TW_MS) / 1800e3) * 1800e3 - TW_MS;

export async function runFootball(ctx) {
  const now = ctx.now;
  const rawR = await ctx.kvJson("feed:fb_raw");
  if (rawR.state !== "ok" || !Array.isArray(rawR.v.items)) return { skipped: "feed:fb_raw 沒有可用的原稿" };
  const prevR = await ctx.kvJson("feed:football");
  if (prevR.state === "ok" && !Array.isArray(prevR.v.items ?? [])) prevR.state = "bad";
  const prev = prevR.state === "ok" ? prevR.v : null, notes = [];
  const inWindow = (i) => { const t = Date.parse(i?.time); return !Number.isNaN(t) && now - t <= FB.WINDOW_MS; };
  const fresh = rawR.v.items.filter((i) => i && typeof i.url === "string" && typeof i.title === "string" && i.src && inWindow(i))
    .sort((a, b) => (a.time < b.time ? 1 : a.time > b.time ? -1 : 0));
  const windowUrls = new Set(asList(rawR.v.window)), failed = asList(rawR.v.failed);
  const known = new Map(asList(prev?.items).filter((i) => i && typeof i === "object" && i.url && i.title).map((i) => [i.url, i]));
  let tried = triesOf(prev);
  const kept = [], todo = [];
  let dropped = 0;
  for (const i of fresh) {
    const k = known.get(i.url);
    if (k) kept.push({ src: i.src, title: k.title, lead: k.lead || "", url: i.url, time: i.time });
    else if ((tried[i.url] || 0) >= FB.GIVE_UP) dropped++;
    else todo.push(i);
  }
  const batch = todo.slice(0, FB.PER_RUN);
  let got = {}, misses = [];
  let why = todo.length ? (prevR.state === "bad" ? "上一版讀得到卻讀不懂：不知道翻過哪些" : capWhy(ctx, "football") || "") : "沒有新稿";
  const asked = todo.length > 0 && !why;
  const bills = [];
  if (asked) {
    try {
      const r = await translate(ctx, batch);
      if (r.skip) { why = r.skip; }
      else {
        bills.push(r.bill);
        if (!r.why || batch.length === 1) { // （一則的批就是它自己的一次嘗試）
          got = r.got; misses = batch.map((_, k) => k).filter((k) => !(k in r.got));
          if (r.why) notes.push(`沒用上（${r.why}）`);
        } else { // 整批用不上：每則各送一次，一則不會卡住其餘
          notes.push(`整批沒用上（${r.why}），逐則再送`);
          let bad = 0; // 連續沒譯成幾則：連續 2 則就停，其餘下一輪再試（每則都要先記帳寫 KV）
          for (let k = 0; k < batch.length; k++) {
            if (Date.now() - ctx.t0 > FB.ONE_BY_ONE_S * 1000) { notes.push("時間到，其餘下次再送"); break; }
            const r1 = await translate(ctx, [batch[k]]);
            if (r1.skip) { notes.push(`其餘下次再送（${r1.skip}）`); break; }
            bills.push(r1.bill);
            if (0 in r1.got) { got[k] = r1.got[0]; bad = 0; } else { misses.push(k); bad++; }
            if (bad >= 2) { notes.push("連續 2 則沒譯成，這一輪不再逐則送"); break; }
            // 第一則單獨重送後回答還是整個不能用（不是 JSON、被拒、截斷）：問題在回答本身，不在那一則。這一輪停，不再逐則重送
            //（每則都要先記帳寫 KV）；那一則記一次 tried，其餘下一輪照常再試。
            if (k === 0 && r1.why) { notes.push(`單獨重送仍不能用（${r1.why}），這一輪不再逐則送`); break; }
          }
        }
      }
    } catch (e) {
      if (e instanceof NoAnswer) notes.push(`沒有回應（${e.message}），按估計記 ${NO_ANSWER_USD} 美元`);
      else notes.push(`翻譯失敗（${e?.name}: ${String(e?.message || e).slice(0, 200)}）`);
      console.error(`足球：${notes[notes.length - 1]}，沿用上一版`);
    }
    for (const k of misses) tried[batch[k].url] = (tried[batch[k].url] || 0) + 1; // 有答案但沒過：記一次
    if (misses.length) notes.push(`${misses.length} 則沒譯成，記一次`);
  }
  const added = batch.map((b, k) => (k in got ? { src: b.src, title: got[k].title, lead: got[k].lead, url: b.url, time: b.time } : null)).filter(Boolean);
  const done = new Set(added.map((n) => n.url));
  tried = Object.fromEntries(Object.entries(tried).filter(([u]) => !done.has(u) && (windowUrls.has(u) || failed.length)));
  const out = [...kept, ...added].sort((a, b) => (a.time < b.time ? 1 : a.time > b.time ? -1 : 0)).slice(0, FB.MAX_ITEMS);
  const spend = ctx.book ? { cycle: ctx.book.cycle, usd: ctx.book.football.usd, calls: ctx.book.football.calls } : (prev?.spend ?? null); // 顯示用副本；上限看帳本，不看這個
  if (!out.length && prevR.state === "none" && !(spend?.calls) && !Object.keys(tried).length) return { skipped: "沒有可放的稿，feed:football 不寫", why };
  const stamp = isoTW(halfOf(now)), cameOf = (u) => (known.has(u) ? known.get(u).came || "" : stamp);
  const data = { updated: stamp, items: out.map((i) => ({ ...i, came: cameOf(i.url) })), ...(spend ? { spend } : {}), tried };
  await flushBook(ctx); // 帳先寫（收尾那一次），再寫稿
  if (!ctx.room(1)) throw new Error("子請求用完，feed:football 沒寫");
  const wrote = !sameAsKept(prevR.state === "ok" ? prev : null, data, now);
  if (wrote) await ctx.kvPut("feed:football", JSON.stringify(data));
  return { wrote, count: out.length, added: added.length, requests: bills.length, usd: round6(bills.reduce((s, b) => s + b.usd, 0)), why, notes, dropped };
}

// ---- 新聞號外 ----
const stampOf = (ms) => isoTW(ms);
export function untilOf(atMs) { // 發刊時間（07:30）：做成當天的隔天；22:00 後做的再晚一天
  const tw = atMs + TW_MS, day = Math.floor(tw / 864e5) * 864e5, late = tw - day >= EX.LATE_MIN * 60e3;
  return day + (late ? 2 : 1) * 864e5 + EX.PUBLISH_MIN * 60e3 - TW_MS;
}
export function inHours(nowMs) {
  const t = new Date(halfOf(nowMs) + TW_MS).toISOString().slice(11, 16);
  return EX.JUDGE_FROM <= t && t <= EX.JUDGE_TO;
}
async function judge(ctx, wire, done) {
  const content = JSON.stringify({ wire: wire.map((i, k) => ({ i: k, src: i.src || "", title: i.title, lead: i.lead || "" })), done });
  const r = await call(ctx, "extra", { maxTokens: EX.MAX_TOKENS, system: EX_PROMPT, content, schema: EX_SCHEMA });
  if (r.skip) return { skip: r.skip };
  const { resp, bill } = r;
  if (resp.stop_reason === "refusal" || resp.stop_reason === "max_tokens") return { picks: [], bill, why: `stop_reason=${resp.stop_reason}` };
  let answer;
  try { answer = JSON.parse(textOf(resp) ?? "\u0000"); } catch { return { picks: [], bill, why: "回答不是 JSON" }; }
  if (!answer || typeof answer !== "object" || !Array.isArray(answer.picks)) return { picks: [], bill, why: "回答沒有 picks" };
  const picks = [], seen = new Set();
  for (const p of answer.picks) {
    if (!p || typeof p !== "object") continue;
    const { i, why } = p;
    if (!Number.isInteger(i) || i < 0 || i >= wire.length || seen.has(i)) continue;
    seen.add(i); picks.push([i, String(why ?? "").slice(0, 60)]);
  }
  return { picks, bill, why: "" };
}

export async function runExtra(ctx) {
  const now = ctx.now;
  const wireR = await ctx.kvJson("feed:wire");
  if (wireR.state !== "ok") return { skipped: "feed:wire 沒有可用的外電" };
  const prevR = await ctx.kvJson("feed:extra_news");
  if (prevR.state === "bad") return { skipped: "上一版讀不懂：已經發過、判過、花過什麼不知道，這次不做、不寫" }; // 發兩次比漏發糟
  const prev = prevR.state === "ok" ? prevR.v : null, notes = [], made = [];
  const items = asList(prev?.items).filter((x) => {
    if (!x || typeof x !== "object" || !["id", "title"].every((k) => typeof x[k] === "string" && x[k]) || x.kind !== "news" || typeof (x.url ?? "") !== "string") return false;
    const at = when(x.at), until = when(x.until);
    return at !== null && until !== null && now - at <= EX.KEEP_MS;
  });
  const have = new Set(items.map((x) => x.id));
  const wire = asList(wireR.v.items).filter((i) => i && typeof i.title === "string" && i.title.trim() && String(i.url ?? "").startsWith("https://"));
  const listed = new Set(wire.map((i) => i.url)), half = halfOf(now);
  const judged = {};
  if (prev?.judged && typeof prev.judged === "object") for (const [u, t] of Object.entries(prev.judged)) { const ms = when(t); if (ms !== null && (listed.has(u) || now - ms <= EX.JUDGED_KEEP_MS)) judged[u] = t; }
  const tried = triesOf(prev);
  const newW = wire.filter((i) => !(i.url in judged) && (tried[i.url] || 0) < EX.GIVE_UP).slice(0, EX.PER_RUN);
  let why = newW.length ? (!inHours(now) ? `不在 ${EX.JUDGE_FROM}–${EX.JUDGE_TO}` : capWhy(ctx, "extra") || "") : "沒有新稿";
  let bill = null;
  if (!why) {
    const done = items.filter((x) => now - when(x.at) <= EX.SHOWN_MS).map((x) => ({ title: x.title, at: x.at })), sent = newW.map((i) => i.url);
    try {
      const r = await judge(ctx, newW, done);
      if (r.skip) why = r.skip;
      else {
        bill = r.bill;
        if (r.why) { notes.push(`回答沒用上（${r.why}）`); for (const u of sent) tried[u] = (tried[u] || 0) + 1; }
        else for (const u of sent) { judged[u] = stampOf(half); delete tried[u]; }
        for (const [i, w] of r.picks) { // 每一個選中的都發（一半小時兩件事就是兩則號外）
          const src = newW[i], id = "news:" + src.url;
          if (have.has(id)) { notes.push(`模型選了「${src.title}」（${w}），沒發：已經發過`); continue; }
          items.unshift({ id, kind: "news", how: "news", title: src.title.trim(), url: src.url, at: stampOf(now), until: stampOf(untilOf(now)) });
          have.add(id); made.push(src.title.trim());
          notes.push(`模型選了「${src.title}」（${w}）`);
        }
      }
    } catch (e) {
      if (e instanceof NoAnswer) notes.push(`沒有回應（${e.message}），按估計記 ${NO_ANSWER_USD} 美元`); // 這些稿等下一輪
      else notes.push(`判斷失敗（${e?.name}: ${String(e?.message || e).slice(0, 200)}）`);
      console.error(`號外：${notes[notes.length - 1]}`);
    }
  }
  const triedKept = Object.fromEntries(Object.entries(tried).filter(([u]) => listed.has(u)));
  const data = { updated: stampOf(half), items: items.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)), judged, tried: triedKept };
  await flushBook(ctx);
  if (!ctx.room(1)) throw new Error("子請求用完，feed:extra_news 沒寫");
  const wrote = !sameAsKept(prev, data, now);
  if (wrote) await ctx.kvPut("feed:extra_news", JSON.stringify(data));
  return { wrote, made, sent: newW.length, usd: bill ? round6(bill.usd) : 0, why, notes };
}

// ---- 一輪 ----
// env.NEST 是 KV；deps.key 是 API 金鑰（nest-worker.js 的 apiKey(env)）；deps.fetch、deps.gapMs 給測試換。
export async function runAi(env, now, deps = {}) {
  const ctx = makeCtx(env, now, deps), result = {};
  await openBook(ctx);
  if (!ctx.book) console.error(`ai: ${ctx.bookWhy}：本輪不花、不發`);
  for (const [name, job] of [["football", runFootball], ["extra", runExtra]]) {
    try { result[name] = await job(ctx); }
    catch (e) { console.error(`ai ${name}: ${e?.stack || e}`); result[name] = { error: String(e?.message || e) }; await flushBook(ctx); } // 一件出錯不影響另一件；帳照樣收
    console.log(`ai ${name}: ${JSON.stringify(result[name])}`);
  }
  await flushBook(ctx);
  return { ...result, used: ctx.n, notes: ctx.notes };
}
