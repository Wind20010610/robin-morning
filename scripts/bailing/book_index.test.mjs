// 百靈誌圖鑑純函式測試（assets/bailing/book_index.js；規格 §7.A）。跑法：bun scripts/bailing/book_index.test.mjs（全過 exit 0）
// 讀真的 species.json；不碰 DOM、不碰 game.js。species.json 還沒有 rules.research.count（引擎那條線合進來才有），所以研究清單的表在記憶體裡補。
import { readFileSync } from "node:fs";
import * as B from "../../assets/bailing/book_index.js";

const here = decodeURIComponent(new URL(".", import.meta.url).pathname);
const D = JSON.parse(readFileSync(here + "../../assets/bailing/species.json", "utf8"));
const SP = D.species, FAMS = Object.keys(D.families);
let fail = 0, pass = 0;
function ok(cond, msg) { if (cond) { pass++; console.log("  ✓ " + msg); } else { fail++; console.log("  ✗ " + msg); } }
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// 假的 dex：狀態表 id → "none"|"seen"|"got"|"full"
const mkDex = (m = {}, extra = {}) => (id) => {
  const st = m[id] || "none", base = { id, seen: st !== "none", got: st === "got" || st === "full", view: B.VIEW_OF_STATE[st], count: 0, drops: 0, need: null, rep: null, keep: [], shiny: [], weathers: [], forms: { all: [], got: [] }, research: {} };
  return { ...base, ...(extra[id] || {}) };
};

console.log("1 分頁");
{
  let total = 0;
  const seenIds = new Map();
  for (const f of FAMS) {
    const p = B.paginateFamily(SP, f), lv = B.familyLeaves(SP, f);
    ok(p.lines.length === 5 && p.solo.length === 2, `${f}：進化線 ${p.lines.length} 張、不進化 ${p.solo.length} 張（5＋2）`);
    ok(p.lines.every((pg) => pg.length <= 5) && p.solo.every((pg) => pg.length <= 12), `${f}：一張不超過 5 條／12 格`);
    ok(lv.length === p.lines.length + p.solo.length && lv.every((x, j) => x.key === `fam:${f}:${j + 1}`), `${f}：頁籤數＝張數、key 連號`);
    total += lv.length;
    for (const pg of p.lines) for (const L of pg) for (const id of L.ids) seenIds.set(id, (seenIds.get(id) || 0) + 1);
    for (const pg of p.solo) for (const id of pg) seenIds.set(id, (seenIds.get(id) || 0) + 1);
  }
  ok(total === 42, `六族共 ${total} 張（42）`);
  ok(seenIds.size === SP.length && [...seenIds.values()].every((n) => n === 1), `每一種剛好出現一次（${seenIds.size}／${SP.length}）`);
  // 進化線連續：每條線的 id 在 species.json 裡是相鄰的
  const bad = [];
  for (const f of FAMS) for (const pg of B.paginateFamily(SP, f).lines) for (const L of pg) { const ix = L.ids.map((id) => SP.findIndex((s) => s.id === id)); if (ix.some((v, j) => j && v !== ix[j - 1] + 1)) bad.push(L.line); }
  ok(bad.length === 0, "每條進化線在 species.json 裡都是連續的");
  // 某族多塞 1 條進化線 → 多一張
  const extra = { id: "xtra1", family: "avis", line: "xtraline", stage: 1 };
  ok(B.paginateFamily([...SP, extra], "avis").lines.length === 6, "某族多塞 1 條進化線（25→26 條）就多一張（5→6）");
  ok(B.paginateFamily([...SP, { id: "xtra2", family: "avis" }].concat(Array.from({ length: 6 }, (_, i) => ({ id: "xs" + i, family: "avis" }))), "avis").solo.length === 3, "不進化 19＋7＝26 格 → 3 張");
  ok(B.sectionOfKey("p1") === "toc" && B.sectionOfKey("evo") === "toc" && B.sectionOfKey("p2") === "toc" && B.sectionOfKey("pt") === "toc", "快捲條：目錄那幾張屬於「目」");
  ok(B.sectionOfKey("fam:flora:3") === "flora" && B.sectionOfKey("hs:2") === "hs" && B.sectionOfKey("set") === "hs", "快捲條：族與溫室");
}

console.log("2 搜尋");
{
  const dex = mkDex({ lerche1: "none", lerche2: "seen", lerche3: "got" });
  const ctx = { species: SP, dex };
  const s = (q) => B.searchSpecies(ctx, q);
  const r1 = s("雲雀");
  ok(r1[0]?.id === "lerche2" && r1[0].tier === 0, `「雲雀」第一筆 lerche2（中文全等）：${r1.map((x) => x.id).join(",")}`);
  ok(r1.every((x, j) => !j || x.tier >= r1[j - 1].tier), "排序：tier 由小到大");
  const l = s("lerche").map((x) => x.id);
  const lt = B.searchSpecies(ctx, "lerche");
  ok(l.slice(0, 3).every((id) => id.startsWith("lerche")), `「lerche」前三筆是 lerche*：${l.join(",")}`);
  ok(l.length === 4 && l[3] === "seerose1" && lt[3].tier === 4, "第四筆 seerose1 是德文「Seerosentellerchen」中間包含 lerche（tier 4，排在後面；規格寫「三筆」是漏算這一種）");
  ok(s("fünf").some((x) => x.id.startsWith("fuenfton")) && s("funf").some((x) => x.id.startsWith("fuenfton")) && s("fuenf").some((x) => x.id.startsWith("fuenfton")), "「fünf」「funf」「fuenf」都找得到 fuenfton*");
  ok(s("FÜNF").length === s("fünf").length && s("fünf").length > 0, "不分大小寫");
  ok(s("pentaphonus").length >= 3 && s("pentaphonus").every((x) => x.kind === "la"), "「pentaphonus」找到（拉丁）");
  ok(s("p").length === 0 && s("").length === 0 && s("  ").length === 0, "1 個拉丁字母、空字串回空");
  ok(s("雲").length > 0, "中文 1 個字就找");
  ok(s("Wolkenlerche").some((x) => x.id === "lerche2") && s("wolkenlerche").length === s("Wolkenlerche").length, "德文找得到");
  ok(s("Die Wolkenlerche").length === 0 || s("Die Wolkenlerche").some((x) => x.id === "lerche2"), "冠詞不當索引（不報錯）");
  ok(s("zzzzqx").length === 0, "找不到回空");
  const all500 = SP.every((sp) => B.searchSpecies(ctx, sp.zh).some((x) => x.id === sp.id));
  ok(all500, `全部 ${SP.length} 種（含傳說、琥珀）都用中文名找得到`);
  ok(SP.filter((sp) => sp.rarity === "legendary" || sp.rarity === "amber").every((sp) => B.searchSpecies(ctx, sp.latin.toLowerCase()).some((x) => x.id === sp.id)), "沒遇過的傳說、琥珀用拉丁名也找得到");
  // 同分：收到 ＞ 遇過 ＞ 沒遇過
  const t = B.searchSpecies(ctx, "lerche").map((x) => x.id);
  ok(t[0] === "lerche3" && t[1] === "lerche2" && t[2] === "lerche1", `同分時收到的在前、再遇過、再沒遇過：${t.join(",")}`);
  ok(s("a").length === 0 && B.searchSpecies(ctx, "er", 20).length <= 20, "最多 20 筆");
  const hit = B.searchSpecies({ species: SP, dex: mkDex() }, "ie");
  ok(hit.length === 20, "太多筆時截在 20");
}

console.log("3 最近收到");
{
  const ind = (date, hm) => ({ uid: "u" + date + hm, date, hm });
  const L = [
    { id: "a", got: true, rep: ind("2026-12-01", "08:00"), keep: [], shiny: [] },
    { id: "b", got: true, rep: ind("2026-12-01", "08:00"), keep: [ind("2026-12-05", "07:10")], shiny: [] }, // 同一種只出一次，取最晚的那隻
    { id: "c", got: true, rep: null, keep: [], shiny: [] }, // 沒日期（舊存檔）排最後
    { id: "d", got: true, rep: ind("2026-12-03", "23:59"), keep: [], shiny: [ind("2026-12-03", "23:59")] },
    { id: "e", got: false, rep: null, keep: [], shiny: [] },
    { id: "f", got: true, rep: ind("2026-12-05", "07:10"), keep: [], shiny: [] }, // 跟 b 同一刻：照 species 順序
  ];
  const r = B.recentGot(L, 10);
  ok(eq(r, ["b", "f", "d", "a", "c"]), `照 date＋hm 由新到舊、同刻照順序、沒日期最後、沒收到的不算：${r.join(",")}`);
  ok(B.recentGot(Array.from({ length: 30 }, (_, i) => ({ id: "x" + i, got: true, rep: ind("2026-12-01", String(10 + (i % 40)) + ":00"), keep: [], shiny: [] })), 10).length === 10, "最多 10 種");
  ok(B.recentGot([]).length === 0, "沒收到回空");
  const via = [{ id: "evo", got: true, rep: { uid: "u1", date: "2026-12-09", hm: "10:00", via: "evolve" }, keep: [], shiny: [] }, { id: "egg", got: true, rep: { uid: "u2", date: "2026-12-10", hm: "10:00", via: "hatch" }, keep: [], shiny: [] }];
  ok(eq(B.recentGot(via), ["egg", "evo"]), "進化、孵蛋來的也算");
  ok(eq(B.splitName("雲雀"), ["雲雀"]) && eq(B.splitName("五音雀"), ["五音雀"]) && eq(B.splitName("高飛雲雀"), ["高飛雲雀"]), "斷行：4 字以內一行");
  ok(eq(B.splitName("麥田雲雀雛"), ["麥田", "雲雀雛"]) && eq(B.splitName("鐘樓灰林鴞"), ["鐘樓", "灰林鴞"]) && eq(B.splitName("冠羽小戴勝"), ["冠羽", "小戴勝"]), "斷行：5 字 2＋3");
  ok(eq(B.splitName("平安夜獨角獸"), ["平安夜", "獨角獸"]), "斷行：6 字 3＋3");
  ok(SP.every((s) => B.splitName(s.zh).every((x) => [...x].length <= 4)), "500 種名字斷完每行都放得下（≤4 字）");
}

console.log("4 可以進化");
{
  const dex = mkDex({ fuenfton1: "got", fuenfton2: "none", lerche1: "got", lerche2: "got", nacht1: "got" },
    { fuenfton1: { need: 6, drops: 6 }, lerche1: { need: 6, drops: 6 }, lerche2: { need: 18, drops: 5 }, nacht1: { need: 6, drops: 4 } });
  const can = (id) => (id === "fuenfton1" ? "fuenfton2" : id === "lerche1" ? "lerche2" : null);
  const ev = B.evolvables(SP, dex, can);
  ok(eq(ev.map((x) => x.id), ["fuenfton1", "lerche1"]), `清單＝收到且 canEvolve 有值，species.json 順序：${ev.map((x) => x.id)}`);
  ok(ev.every((x) => x.to), "每筆有下一階");
  const fast = B.fastestEvolve(SP, dex);
  ok(fast && fast.id === "fuenfton1" && fast.left === 0, "最快那隻：滴滿的（下一階沒收）");
  const dex2 = mkDex({ lerche1: "got", lerche2: "got", nacht1: "got" }, { lerche1: { need: 6, drops: 6 }, lerche2: { need: 18, drops: 5 }, nacht1: { need: 6, drops: 4 } });
  const f2 = B.fastestEvolve(SP, dex2);
  ok(f2 && f2.id === "nacht1" && f2.left === 2 && f2.to === "nacht2", `「再收 N 隻」＝need−drops（跟種頁 evoTail 一致）：${f2 && f2.id} 再收 ${f2 && f2.left}`);
  ok(B.fastestEvolve(SP.filter((x) => x.line === "lerche"), mkDex({ lerche1: "got", lerche2: "got", lerche3: "got" }, { lerche1: { need: 6, drops: 6 }, lerche2: { need: 18, drops: 18 } })) === null, "下一階都收到了就不算（沒有可進化的線＝null）");
  ok(B.fastestEvolve(SP, mkDex()) === null && B.evolvables(SP, mkDex(), () => null).length === 0, "一條進化線都沒收過＝null、空清單");
  const lk = B.likelyView([{ id: "a", p: 3 }, { id: "b", p: 2 }, { id: "c", p: 1 }, { id: "d" }, { id: "e" }, { id: "f" }, { id: "g" }], mkDex({ b: "got" }));
  ok(eq(lk.ids, ["a", "c", "d", "e", "f"]) && lk.left === 6 && lk.total === 7, "此刻會來：濾掉收到的、前 5 種、其餘寫數");
}

console.log("5 上一步疊");
{
  const st = B.makeBack();
  ok(B.pushBack(st, { id: "toc", key: "p1", off: 0 }) && B.pushBack(st, { id: "lerche1", top: 0 }), "先記兩步");
  ok(!B.pushBack(st, { id: "lerche1", top: 5 }), "同處（同 id、差 < 8px）不重記");
  ok(B.pushBack(st, { id: "lerche1", top: 40 }), "差超過 8px 才記");
  const o = B.popBack(st); ok(o.id === "lerche1" && o.top === 40, "先進後出");
  const o2 = B.popBack(st); ok(o2.id === "lerche1" && o2.top === 0, "再一步");
  const o3 = B.popBack(st); ok(o3.id === "toc", "toc 最後");
  ok(B.popBack(st) === null, "疊空回 null");
  const s2 = B.makeBack();
  for (let i = 0; i < 31; i++) B.pushBack(s2, { id: "x" + i, top: 0 });
  ok(s2.items.length === 30 && s2.items[0].id === "x1" && s2.items[29].id === "x30", "第 31 步丟最舊的（x0）");
  const s3 = B.makeBack(); B.pushBack(s3, { id: "ok", top: 0 }); B.pushBack(s3, { id: "gone", top: 0 }); B.pushBack(s3, { id: "gone2", top: 0 });
  const v = B.popBack(s3, (x) => x.id === "ok");
  ok(v && v.id === "ok" && s3.items.length === 0, "取到找不到的 id 會跳過、取下一步");
  ok(B.popBack(s3) === null && !B.pushBack(s3, null), "空疊、空步");
}

console.log("6 四態");
{
  const base = { seen: false, got: false, view: "silhouette" };
  ok(B.cellState(base) === "none" && B.cellState(null) === "none", "沒遇過 → none");
  ok(B.cellState({ seen: true, got: false, view: "sketch" }) === "seen", "遇過沒收 → seen");
  ok(B.cellState({ seen: true, got: true, view: "engraving" }) === "got", "收到 → got");
  ok(B.cellState({ seen: true, got: true, view: "plate" }) === "full", "研究滿 → full");
  ok(B.cellState({ seen: true, got: true, view: "plate", rarity: "legendary" }) === "full", "收到的傳說（view plate，研究滿放寬後）→ full");
  ok(B.VIEW_OF_STATE.none === "silhouette" && B.VIEW_OF_STATE.seen === "sketch" && B.VIEW_OF_STATE.got === "engraving" && B.VIEW_OF_STATE.full === "plate", "none 的圖是剪影、各態的圖照表");
  ok(B.cellAria("got", "五音雀") === "五音雀，收到了" && B.cellAria("full", "五音雀") === "五音雀，研究滿" && B.cellAria("seen", "五音雀") === "五音雀，遇過" && B.cellAria("none", "五音雀") === "五音雀，還沒遇見", "aria-label 四句");
}

console.log("7 研究清單");
{
  const RULES = { research: { count: { common: 3, uncommon: 2, rare: 2, legendary: 1, amber: 3 } } };
  const d = (o = {}) => ({ count: 1, weathers: ["clear"], forms: { all: [], got: [] }, research: { count: false, weathers: false, forms: null, full: false }, ...o });
  const t = (rar, dd, rules = RULES) => B.researchItems({ rarity: rar }, dd, rules);
  ok(t("common", d())[0].t === "收到 3 隻（含重複）", "常見「收到 3 隻」");
  ok(t("uncommon", d())[0].t === "收到 2 隻（含重複）" && t("rare", d())[0].t === "收到 2 隻（含重複）", "少見、稀有「收到 2 隻」");
  const R2 = { research: { count: { common: 4, uncommon: 3, rare: 5, legendary: 1, amber: 6 } } };
  const R1 = { research: { count: { common: 3, uncommon: 1, rare: 1, legendary: 1, amber: 3 } } }; // 12-16 晚起的真表
  ok(t("uncommon", d(), R1)[0].t === "收到 1 隻" && t("rare", d(), R1)[0].t === "收到 1 隻" && t("common", d(), R1)[0].t === "收到 3 隻（含重複）", "只要 1 隻時寫「收到 1 隻」，不加「含重複」");
  ok(t("common", d(), R2)[0].t === "收到 4 隻（含重複）" && t("uncommon", d(), R2)[0].t === "收到 3 隻（含重複）" && t("rare", d(), R2)[0].t === "收到 5 隻（含重複）" && t("amber", d(), R2)[0].t === "收到 6 隻（含重複）", "N 從 rules.research.count 來，改表就跟著變（不寫死）");
  ok(t("common", d()).length === 2 && t("common", d({ forms: { all: ["a", "b"], got: ["a"] }, research: { forms: false } })).length === 3, "有形態的才有形態那一行");
  ok(t("common", d({ forms: { all: ["a", "b"], got: ["a"] }, research: { forms: false } }))[2].now === "收了 1／2 種", "形態現況");
  const lg = t("legendary", d({ research: { count: true, weathers: true, trace: true, forms: true, full: true } }));
  ok(lg.length === 1 && lg[0].t === "收到就研究滿" && lg[0].now === "收到了" && lg[0].ok, "傳說只有一行「收到就研究滿」，就算 research.trace 有值也不多列");
  ok(t("legendary", d({ research: { trace: false, full: false } }))[0].ok === false, "傳說沒研究滿就不勾");
  const am = t("amber", d({ forms: { all: ["x"], got: [] } }));
  ok(!am.some((x) => /天氣/.test(x.t)) && am[0].t === "收到 3 隻（含重複）" && am.some((x) => x.t === "收齊形態"), "古生靈沒有天氣那一行、次數照 count.amber、有形態才列形態");
  ok(t("common", d({ weathers: ["rain", "clear"] }))[1].now === "遇過：晴、雨", "天氣現況照晴陰霧雨雷雨順序");
  ok(B.researchItems({ rarity: "common" }, d(), D.rules)[0].t === "收到 3 隻（含重複）", "舊 species.json（還沒有 count 表）退回舊規矩的 3，跟 game.js 那時的 count>=3 一致");
  const full = t("rare", d({ count: 2, research: { count: true, weathers: true, forms: null, full: true } }));
  ok(full.every((x) => x.ok), "旗子都真＝全部打勾");
}

console.log(`\n${pass} 過、${fail} 沒過`);
process.exit(fail ? 1 : 0);
