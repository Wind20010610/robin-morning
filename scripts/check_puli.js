// Checks 譜例會響 (assets/puli.js): every music piece's motif in content/ and the 朱彼特 ones in editorial/music-canon.md is
// printed; the beams of the ten motifs checked against a score are the score's, exactly; the staff's notes, rests, dots,
// ties, triplets, accidentals and ledger lines land where they should; the SVG holds no text (朗讀, 劃線 and the search's
// highlights walk text); nest.js parseMotif and scripts/validate.py read the same grammar as puli.js (the optional [ ] and ~),
// and the music box sings each motif as before. Run: bun scripts/check_puli.js
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { NOTE, parse, layout, staffSvg, puliHtml } from "../assets/puli.js";

let bad = 0, n = 0;
const fail = (where, why) => { bad++; console.log(`${where}：${why}`); };
const ok = (cond, where, why) => { n++; if (!cond) fail(where, why); };
const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");

// nest.js parseMotif, as the music box and the robin run it (cut from its source: nest.js itself needs a browser)
const nestSrc = read("assets/nest.js");
const cut = nestSrc.slice(nestSrc.indexOf("const NOTE ="), nestSrc.indexOf("export function playMotif"));
const nest = new Function(`${cut.replace("export function", "function")}; return { NOTE, parseMotif };`)();
// …and as it was before the marks (2026-12-14), to show the motifs written without them sound the same
const OLD = /^([A-G])(#|b)?(\d)(?::(\d+(?:\.\d+)?))?$|^R(?::(\d+(?:\.\d+)?))?$/, SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const oldParse = (str) => {
  const out = [];
  for (const tok of String(str || "").trim().split(/\s+/).slice(0, 32)) {
    const m = tok.match(OLD);
    if (!m) return null;
    if (tok[0] === "R") out.push({ f: 0, b: Number(m[5] || 1) });
    else out.push({ f: 440 * 2 ** ((12 * (Number(m[3]) + 1) + SEMI[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) - 69) / 12), b: Number(m[4] || 1) });
  }
  return out.length ? out : null;
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const beats = (p) => p.reduce((s, x) => s + x.b, 0);

// the same grammar in three places
ok(nest.NOTE.source === NOTE.source, "nest.js NOTE", `和 puli.js 不同：${nest.NOTE.source}`);
const vpy = read("scripts/validate.py").match(/re\.fullmatch\(r"(\\\[\?\(\?:\[A-G\][^"]+)", t\)/);
ok(vpy, "validate.py", "找不到 motif 的 token 規則");
const VPY = vpy ? new RegExp(`^(?:${vpy[1]})$`) : /$^/;
const TOKS = ["G4:1", "Eb4:4", "R:0.5", "R", "C#5", "[E5:0.25", "D#5:0.25]", "[C4:0.5]", "C#5:1.5~", "[C#5:0.5~", "B#4:0.25]", "R:1]", "[R:0.5"];
const NOT = ["H4:1", "C#5:", "C5~~", "R~", "[[C4", "C4]]", "~C4", "C4:1.", "c4", "C#b4", "C 4"];
for (const t of TOKS) { ok(NOTE.test(t), `「${t}」`, "puli.js 不認得"); ok(VPY.test(t), `「${t}」`, "validate.py 不認得"); }
for (const t of NOT) { ok(!NOTE.test(t), `「${t}」`, "puli.js 不該認得"); ok(!VPY.test(t), `「${t}」`, "validate.py 不該認得"); }

// every motif: printed, no text in it, the staff's length the music box's, and sung as before
const motifs = [];
for (const d of readdirSync(new URL("content/issues/", root)).sort()) {
  const f = `content/issues/${d}/music.json`;
  if (!existsSync(new URL(f, root))) continue;
  const m = JSON.parse(read(f)).motif;
  if (typeof m === "string" && m.trim()) motifs.push([d, m.trim()]);
}
const canon = [...read("editorial/music-canon.md").matchAll(/\| (music:mozart-k551-\d) \| `([^`]+)` \|/g)].map((x) => [x[1], x[2]]);
ok(canon.length === 4, "music-canon.md", `朱彼特 motif 找到 ${canon.length} 條，應該 4 條`);
// the two motifs given beam marks on 2026-12-14, as they were written before (the music box must sing them the same)
const BEFORE = {
  "2026-10-17": "C#5:2.25 B4:0.25 A#4:0.167 A4:0.167 G#4:0.167 G4:0.75 A4:0.25 B4:0.25 B#4:0.25",
  "2026-11-05": "B2:0.5 C#3:0.5 D3:0.5 E3:0.5 F#3:0.5 D3:0.5 F#3:1 E#3:0.5 C#3:0.5 E#3:1 E3:0.5 C3:0.5 E3:1",
};
for (const [d, m] of [...motifs, ...canon]) {
  const html = puliHtml(m), p = parse(m), sung = nest.parseMotif(m);
  ok(html.includes("<svg class=\"puli-staff\""), d, "沒有印出譜");
  ok(!/<(text|title|desc|foreignObject|image|use)\b/.test(html), d, "譜裡有文字或外部參照");
  ok(sung && p && Math.abs(p.length - beats(sung)) < 0.02, d, `譜 ${p?.length} 拍，音樂盒 ${sung && beats(sung)} 拍`);
  ok(same(sung, oldParse(BEFORE[d] ?? m)), d, "音樂盒彈的和加記號前不同");
}
for (const d of Object.keys(BEFORE)) ok(motifs.some(([x, m]) => x === d && m !== BEFORE[d] && m.includes("[")), d, "motif 沒有加連尾記號");

// the eleven motifs with a score to hand (Wikipedia's LilyPond engravings: 《命運》 and 《牧神》 beamed by hand there, the rest
// LilyPond's own beaming for the score's time signature): beams exactly the score's, every other short note flagged
const SCORE = {
  "2026-10-15": ["Bb3 Eb4 G4 Eb5", "Eb4 G4 Bb4 G5", "G4 Bb4 Eb5"], // 孟德爾頌 八重奏
  "2026-10-16": ["F#5 E5 D5 C#5"], // 莫札特 K622
  "2026-10-17": ["C#5 C#5 B4 A#4 A4 G#4", "G4 A4 B4 B#4"], // 德布西《牧神》（記號）
  "2026-10-19": [], // 普賽爾《狄朵》
  "2026-10-22": [], // 艾爾加
  "2026-10-26": ["G4 G4 G4", "F4 F4 F4"], // 貝多芬《命運》
  "2026-10-28": ["E5 D#5", "E5 D#5 E5 B4 D5 C5", "C4 E4 A4"], // 給愛麗絲
  "2026-10-31": ["B4 C#5 D5 E5", "D5 B4 G4 D5"], // 天鵝湖
  "2026-11-05": ["B2 C#3 D3 E3", "F#3 D3", "E#3 C#3", "E3 C3"], // 葛利格〈山魔王的宮殿〉（記號）
  "2026-11-14": [], // 薩替
  "2026-11-17": ["D5 D5", "F#5 F#5", "A4 A4", "E5 D5 C#5 B4"], // 舒伯特《鱒魚》
};
const name = (e) => `${e.L}${e.alt > 0 ? "#" : e.alt < 0 ? "b" : ""}${e.oct}`;
for (const [d, want] of Object.entries(SCORE)) {
  const m = motifs.find((x) => x[0] === d)?.[1], L = m && layout(m);
  if (!L) { fail(d, "找不到 motif 或印不出"); continue; }
  const got = L.groups.map((g) => g.map((i) => name(L.ev[i])).join(" "));
  ok(same(got, want), d, `連尾 [${got.join("] [")}]，原譜 [${want.join("] [")}]`);
}
const at = (m) => layout(m);
const ev = (m) => at(m).ev;
// 《命運》 2/4: the rest's place, the G's beamed, the D tied over the bar is printed as one whole note
const fate = ev("R:0.5 G4:0.5 G4:0.5 G4:0.5 Eb4:2 R:0.5 F4:0.5 F4:0.5 F4:0.5 D4:4");
ok(fate[0].rest && fate[0].t === "8" && fate[4].t === "h" && fate[9].t === "w", "命運", "休止符或長音的時值不對");
// 天鵝湖's last note, 2.5 beats: a half tied to an eighth
const swan = ev("F#5:2 B4:0.5 C#5:0.5 D5:0.5 E5:0.5 F#5:1.5 D5:0.5 F#5:1.5 D5:0.5 F#5:1.5 B4:0.5 D5:0.5 B4:0.5 G4:0.5 D5:0.5 B4:2.5");
ok(swan.length === 17 && swan[15].t === "h" && swan[15].tieNext && swan[16].t === "8" && swan[16].tiedPrev, "天鵝湖", "最後 2.5 拍不是二分音符連八分");

// the staff itself
const one = (m) => ev(m)[0];
ok(one("E4:4").y === 4 && one("F5:4").y === 0 && one("B4:4").y === 2, "高音譜號", "E4／F5／B4 不在下線／上線／中線");
ok(one("C4:4").y === 5 && one("A5:4").y === -1, "加線", "C4／A5 的位置不對");
const led = staffSvg("C4:1 A5:1 E4:1 F5:1").match(/<path d="([^"]*)" fill="none" stroke="currentColor" stroke-width=".13"/)?.[1] ?? "";
ok((led.match(/ 5H/g) || []).length === 1 && (led.match(/ -1H/g) || []).length === 1 && (led.match(/H/g) || []).length === 2, "加線", `C4、A5 各要一條加線，E4、F5 不要：${led}`);
const bassL = at("G2:1 B2:1 D3:1 A3:1");
ok(bassL.bass && bassL.ev[0].y === 4 && bassL.ev[3].y === 0, "低音譜號", "G2／A3 不在下線／上線");
ok(!at("C4:1 E4:1 G4:1 C5:1").bass && at("C3:1 E3:1 G3:1 C4:1").bass, "譜號", "高低音譜號選錯");
const acc = ev("F#4:1 F4:1 F#4:1 F#4:1 Bb4:1~ Bb4:1");
ok(same(acc.map((e) => e.acc), ["sharp", "natural", "sharp", "sharp", "flat", undefined]), "臨時記號", `得到 ${acc.map((e) => e.acc)}`);
ok(same(ev("C5:0.75 D5:0.25 E5:0.875 F5:0.125 G5:1.75 A5:0.25 B4:3 C5:1").map((e) => e.dots), [1, 0, 2, 0, 2, 0, 1, 0]), "附點", "附點數不對");
const rests = ev("R:4 R:2 R:1 R:0.5 R:0.25 R:0.125 R:1.5 C5:0.5");
ok(same(rests.map((e) => `${e.t}${e.dots}`), ["w0", "h0", "q0", "80", "160", "320", "q1", "80"]), "休止符", `得到 ${rests.map((e) => e.t + e.dots)}`);
const ties = ev("C5:2.25 D5:5 E5:1~ E5:1 F5:1~ G5:1 C#5:1~ Db5:1");
ok(same(ties.map((e) => `${e.t}${e.tieNext ? "~" : ""}`), ["h~", "16", "w~", "q", "q~", "q", "q", "q", "q", "q"]), "連結線", `得到 ${ties.map((e) => e.t + (e.tieNext ? "~" : ""))}`);
const trip = at("C5:1 D5:0.333 E5:0.333 F5:0.333 G5:2"), trip16 = at("C5:0.167 D5:0.167 E5:0.167 F5:0.5 G5:2 A5:1");
ok(same(trip.ev.map((e) => e.unit), [undefined, [1, 3], [1, 3], [1, 3], undefined]) && same(trip.groups, [[1, 2, 3]]), "三連音", `八分三連音：${JSON.stringify(trip.groups)}`);
ok(same(trip16.groups, [[0, 1, 2, 3]]) && same(trip16.ev.slice(0, 3).map((e) => e.t), ["16", "16", "16"]), "三連音", `十六分三連音和同一拍的八分：${JSON.stringify(trip16.groups)}`);
ok((staffSvg("C5:1 D5:0.333 E5:0.333 F5:0.333 G5:2").match(/<path d="M-\.24/g) || []).length === 1, "三連音", "少了 3");
ok(same(at("G4:0.5 A4:0.5 B4:0.5 C5:0.5").groups, [[0, 1], [2, 3]]) && same(at("[G4:0.5 A4:0.5 B4:0.5 C5:0.5]").groups, [[0, 1, 2, 3]]) && same(at("G4:0.5 [A4:0.5 B4:0.5] C5:0.5").groups, [[1, 2]]) && same(at("[G4:0.5 A4:0.5][B4:0.5 C5:0.5]")?.groups, undefined), "連尾記號", "[ ] 沒有照寫的分組");
ok(same(at("[G4:0.5 A4:0.5] [B4:0.5 C5:0.5]").groups, [[0, 1], [2, 3]]), "連尾記號", "兩組並排沒有分開");
ok(same(at("[G4:0.5 R:0.5 A4:0.5 B4:1 C5:0.5 D5:0.5]").groups, [[4, 5]]), "連尾記號", "括號裡的休止符或四分音符沒有斷開");
ok(at("C5:0.3 D5:1") === null && at("C5:1 D5:0.167 E5:1") === null, "印不出", "0.3 拍、落單的三連音不該印");
ok(puliHtml("C5:0.3 D5:1 E5:1 F5:1") === "" && puliHtml("") === "" && puliHtml("H4:1") === "" && puliHtml(undefined) === "", "印不出", "印不出的 motif 應該不出現譜");
ok(at(Array(40).fill("C5:0.5").join(" ")).ev.length === 32, "32 個", "只該讀前 32 個");
const t0 = performance.now();
ok(puliHtml("C5:17 D5:1 E5:1 F5:1") === "" && puliHtml("C5:999999999 D5:1 E5:1 F5:1") === "" && puliHtml("R:20 D5:1 E5:1 F5:1") === "" && puliHtml("C5:16 D5:1 E5:1 F5:1") !== "", "長音", "超過 16 拍的音或休止不該印，16 拍要印");
ok(performance.now() - t0 < 500, "長音", "超長的音拖慢了");
// the sharp's and natural's strokes cross solid; only the flat's bowl is a hole
const accPaths = staffSvg("F#4:1 F4:1 Bb4:1 B4:1").match(/<path d="M\.(?:25|05|08)[^"]*"[^>]*>/g) || [];
ok(accPaths.length === 4 && accPaths.every((x) => x.includes("evenodd") === x.startsWith('<path d="M.08')), "臨時記號", `升、還原記號不該用 evenodd：${accPaths.map((x) => x.slice(9, 14) + (x.includes("evenodd") ? "＋evenodd" : "")).join(" ")}`);
const h = puliHtml("G4:1 G4:1 G4:1 Eb4:4");
ok(/^<div class="puli" role="button" tabindex="0" aria-label="[^"]+" style="height:76px">/.test(h) && h.includes('class="puli-box"'), "按鈕", "缺 role／tabindex／aria-label／固定高度／音樂盒");
// the music box: a tie sings one note, its beats added; brackets change nothing
ok(same(nest.parseMotif("C#5:1.5~ [C#5:0.5~ C#5:0.25 B4:0.25]"), oldParse("C#5:2.25 B4:0.25")) && same(nest.parseMotif("C#5:1~ Db5:1"), oldParse("C#5:1 Db5:1")) && nest.parseMotif("C4 H4") === null, "音樂盒", "~ 或 [ ] 的讀法不對");

console.log(bad ? `有 ${bad} 處不對（共 ${n} 項）` : `${motifs.length} 篇古典欄 motif、${canon.length} 條朱彼特 motif 都印得出；原譜對過的 ${Object.keys(SCORE).length} 篇連尾一致；共 ${n} 項通過`);
process.exit(bad ? 1 : 0);
