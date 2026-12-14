// 譜例會響 (the owner's pick of 2026-12-14, 甲「銅版譜」: samples in 流程盤點/修改包/譜例會響_1214/樣張): a music article's
// motif printed as one engraved line after its first paragraph, between two gold double rules, a small music box at its
// right; a tap plays it once on the music box (app.js viewArticle wires it to records.js playRecord). Only on the article
// page, only when the article has a motif. Everything here is pure (no DOM, no imports), so scripts/check_puli.js runs it
// under bun; the glyphs (clefs, accidentals, rests, flags, the triplet's 3) are drawn here, from no font, and the SVG holds
// no text, so 朗讀, 劃線 and the search's highlights never meet it.
//
// The motif's grammar is written down here only (nest.js parseMotif and scripts/validate.py accept the same):
//   notes and rests as columns/music.md has them — "G4:1 Eb4:4 R:0.5": letter, # or b, octave, beats after the colon
//   (a quarter = 1, the colon part may be left off for 1), R a rest — plus two optional marks, for this staff only (the
//   music box and the robin sing the motif the same with or without them):
//   [ … ]  round notes beamed together: "[E5:0.25 D#5:0.25]". A motif with any bracket is beamed exactly as bracketed
//          (a rest, or a quarter or longer, inside breaks the beam); one without is beamed by the rule below.
//   ~      after a note: tied to the next note when it is the same pitch: "C#5:1.5~ C#5:0.75" is one note of 2.25 beats.
//   Only the first 32 tokens count, as in nest.js. A motif that cannot be printed exactly (or has a note or rest longer
//   than 16 beats) is not printed at all.
//
// Beams without brackets (the owner's samples beamed, the scores decide; checked on the eleven motifs with a score to hand,
// scripts/check_puli.js — two of them, 《牧神》 and 葛利格, needed brackets): the motif has no time signature or barlines, so the beat is read from the durations. Each way
// to count it — a quarter a beat (2/4, 3/4, 4/4) or a dotted quarter (6/8, 9/8, 3/8), from any start — must fit every
// note (half notes and longer and dotted eighths on a beat, eighths on a half beat; in 6/8 dotted quarters on a beat);
// of those that fit, the one putting most eighths-and-longer on a beat wins (a tie: quarter beats, then the earliest
// start). Short notes are then beamed beat by beat, a rest breaking the beam; with quarter beats, a half bar of plain
// eighths is one beam when the motif's dotted quarters and longer all fall on half-bar starts (two at least). When no
// count fits every note, nothing is beamed. Long notes that are no single value are tied, the longest value first.

export const NOTE = /^\[?(?:([A-G])(#|b)?(\d)(?::(\d+(?:\.\d+)?))?(~)?|R(?::(\d+(?:\.\d+)?))?)\]?$/;
const STEP = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 };
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const EPS = 1e-3;
const near = (a, b, e = 0.006) => Math.abs(a - b) < e;
const n2 = (v) => { const s = (Math.round(v * 100) / 100).toString(); return s === "-0" ? "0" : s; };
// one value each: [beats, head, dots]; and the triplet values (three in the time of two)
const VALUES = [[6, "w", 1], [4, "w", 0], [3.5, "h", 2], [3, "h", 1], [2, "h", 0], [1.75, "q", 2], [1.5, "q", 1], [1, "q", 0],
  [0.875, "8", 2], [0.75, "8", 1], [0.5, "8", 0], [0.375, "16", 1], [0.25, "16", 0], [0.1875, "32", 1], [0.125, "32", 0]];
const TRIPLETS = [[2 / 3, "q"], [1 / 3, "8"], [1 / 6, "16"], [1 / 12, "32"]];
const BEAMS = { 8: 1, 16: 2, 32: 3 };

function pieces(d) {
  for (const [v, t, dots] of VALUES) if (near(d, v)) return [{ d: v, t, dots }];
  for (const [v, t] of TRIPLETS) if (near(d, v)) return [{ d: v, t, dots: 0, trip: true }];
  const out = [];
  let left = d;
  while (left > EPS) {
    const v = VALUES.find(([x]) => x <= left + EPS);
    if (!v) return null;
    out.push({ d: v[0], t: v[1], dots: v[2] }); left -= v[0];
  }
  return Math.abs(left) < 0.006 ? out : null;
}

// The motif as printed pieces (a long note split into tied ones), each with its place in beats from the start.
export function parse(str) {
  const toks = String(str || "").trim().split(/\s+/).slice(0, 32), ev = [];
  let explicit = false, open = false;
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i], m = tok.match(NOTE);
    if (!m) return null;
    if (tok[0] === "[" || tok.endsWith("]")) explicit = true;
    if (tok[0] === "[") open = true;
    const rest = !m[1], d = Number((rest ? m[6] : m[4]) || 1);
    const ps = d > 0 && d <= 16 ? pieces(d) : null; // one note of more than four bars is a typo, and would be split into thousands
    if (!ps) return null;
    const base = rest ? { rest: true } : { L: m[1], alt: m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0, oct: Number(m[3]) };
    if (!rest) { base.step = STEP[base.L] + 7 * base.oct; base.midi = 12 * (base.oct + 1) + SEMI[base.L] + base.alt; }
    ps.forEach((p, k) => ev.push({ ...base, ...p, tok: i, group: open, tokOpen: k === 0 && tok[0] === "[",
      tieNext: !rest && k < ps.length - 1, tiedPrev: !rest && k > 0, tie: !rest && Boolean(m[5]) && k === ps.length - 1 }));
    if (tok.endsWith("]")) open = false;
  }
  if (!ev.length) return null;
  // ~ ties a note to the next only when that one is the same pitch, spelled the same
  for (let i = 0; i < ev.length; i++) {
    const a = ev[i]; if (!a.tie) continue;
    const b = ev[i + 1];
    if (b && !b.rest && b.L === a.L && b.alt === a.alt && b.oct === a.oct) { a.tieNext = true; b.tiedPrev = true; }
  }
  // triplets: a run of them in units three of its shortest note long (three sixteenths in an eighth's time…)
  for (let i = 0; i < ev.length;) {
    if (!ev[i].trip) { i++; continue; }
    let j = i; while (ev[j + 1]?.trip) j++;
    const run = ev.slice(i, j + 1), unit = 3 * Math.min(...run.map((e) => e.d));
    let sum = 0, first = i;
    for (let k = i; k <= j; k++) {
      sum += ev[k].d;
      if (near(sum, unit, 0.002)) { for (let q = first; q <= k; q++) ev[q].unit = [first, k]; first = k + 1; sum = 0; } else if (sum > unit) return null;
    }
    if (sum > EPS) return null;
    i = j + 1;
  }
  let p = 0;
  for (const e of ev) { e.p = p; p += e.d; }
  return { ev, explicit, length: p };
}

// ── which count of the beat fits ──
const on = (p, unit, phase) => { const q = (p - phase) / unit; return Math.abs(q - Math.round(q)) < EPS; };
// the motif's sounding notes (tied pieces as one), and its triplet units, for reading the beat
function sounding(ev) {
  const out = [];
  for (let i = 0; i < ev.length; i++) {
    const e = ev[i];
    if (e.rest || e.tiedPrev) continue;
    if (e.unit) { if (e.unit[0] === i) out.push({ p: e.p, d: ev.slice(e.unit[0], e.unit[1] + 1).reduce((s, x) => s + x.d, 0), unit: true }); continue; }
    let d = e.d; for (let j = i; ev[j].tieNext; j++) d += ev[j + 1].d;
    out.push({ p: e.p, d });
  }
  return out;
}
function fits(notes, b, ph) {
  for (const { p, d, unit } of notes) {
    if (unit) { if (!on(p, d >= 1 && b === 1 ? 1 : d >= 0.5 ? 0.5 : 0.25, ph)) return false; continue; }
    if (b === 1) {
      if (d >= 2 || near(d, 0.75) || near(d, 0.875) || near(d, 1.75)) { if (!on(p, 1, ph)) return false; }
      else if (d >= 0.5) { if (!on(p, 0.5, ph)) return false; }
      else if (d >= 0.25 && !on(p, 0.25, ph)) return false;
    } else {
      if (d >= 1.5) { if (!on(p, 1.5, ph)) return false; }
      else if (d >= 1) { if (!on(p, 1.5, ph) && !on(p - 0.5, 1.5, ph)) return false; }
      else if (d >= 0.5) { if (!on(p, 0.5, ph)) return false; }
      else if (d >= 0.25 && !on(p, 0.25, ph)) return false;
    }
  }
  return true;
}
export function meter(ev) {
  const notes = sounding(ev);
  let best = null;
  for (const b of [1, 1.5]) for (let ph = 0; ph < b - EPS; ph += 0.25) {
    if (!fits(notes, b, ph)) continue;
    const score = notes.reduce((s, n) => s + (!n.unit && n.d >= 0.5 - EPS && on(n.p, b, ph) ? (n.d >= 1 - EPS ? 2 : 1) : 0), 0);
    if (!best || score > best.score) best = { b, phase: ph, score };
  }
  if (!best) return null;
  if (best.b === 1) { // half bars: every dotted quarter and longer on a half-bar start, under one of the two ways to pair the beats
    const longs = notes.filter((n) => !n.unit && n.d >= 1.5 - EPS);
    const ok = [best.phase, best.phase + 1].filter((h) => longs.every((n) => on(n.p, 2, h)));
    if (longs.length >= 2 && ok.length === 1) best.half = ok[0];
  }
  return best;
}

// ── beams ──
const beamable = (e) => !e.rest && BEAMS[e.t] > 0;
const cell = (p, size, phase) => Math.floor((p - phase) / size + EPS); // the beat (or half bar) a time falls in
const cellEnd = (p, size, phase) => Math.ceil((p - phase) / size - EPS) - 1; // …and the one a span ending there ends in
const span = (ev, e) => (e.unit ? [ev[e.unit[0]].p, ev[e.unit[1]].p + ev[e.unit[1]].d] : [e.p, e.p + e.d]);
function beamGroups(ev, explicit, m) {
  const groups = [];
  let g = [];
  const close = () => { if (g.length > 1) groups.push(g); g = []; };
  for (let i = 0; i < ev.length; i++) {
    const e = ev[i];
    if (!beamable(e)) { close(); continue; }
    const lead = e.unit && e.unit[0] === i;
    if (!(e.unit && !lead && g.includes(e.unit[0]))) { // a triplet's notes stay on one beam
      if (explicit) { if (!e.group || e.tokOpen) close(); if (!e.group && !lead) continue; }
      else if (!m) { close(); if (!lead) continue; }
      else if (g.length && cell(span(ev, ev[g[0]])[0], m.b, m.phase) !== cellEnd(span(ev, e)[1], m.b, m.phase)) close();
    }
    g.push(i);
  }
  close();
  return !explicit && m && m.half != null ? halfBars(ev, groups, m.half) : groups;
}
// a half bar holding nothing but (rests and then) plain eighths, to its end or the motif's: those eighths are one beam
function halfBars(ev, groups, half) {
  const cells = new Map();
  ev.forEach((e, i) => { const c = cell(e.p, 2, half); if (!cells.has(c)) cells.set(c, []); cells.get(c).push(i); });
  const merged = new Set(), extra = [];
  for (const [c, idx] of cells) {
    const k = idx.findIndex((i) => !ev[i].rest), notes = k < 0 ? [] : idx.slice(k);
    if (notes.length < 2 || !notes.every((i) => { const e = ev[i]; return !e.rest && e.t === "8" && !e.dots && !e.trip && !e.tiedPrev && !e.tieNext; })) continue;
    const prev = ev[idx[0] - 1], start = c * 2 + half, last = ev[idx[idx.length - 1]];
    if (prev && prev.p + prev.d > start + EPS) continue; // a note from before still sounds in this half bar
    if (idx[idx.length - 1] !== ev.length - 1 && !near(last.p + last.d, start + 2, EPS)) continue; // or the eighths stop short of its end
    notes.forEach((i) => merged.add(i)); extra.push(notes);
  }
  return [...groups.filter((g) => !g.some((i) => merged.has(i))), ...extra].sort((a, b) => a[0] - b[0]);
}

// ── layout ──
const HX = 0.6; // half a notehead
const ACC_W = { sharp: 0.95, flat: 0.8, natural: 0.62 };
export function layout(str, { width = 56 } = {}) {
  const parsed = parse(str); if (!parsed) return null;
  const { ev, explicit } = parsed;
  const notes = ev.filter((e) => !e.rest);
  const mids = notes.map((e) => e.midi).sort((a, b) => a - b), bass = mids.length ? mids[mids.length >> 1] < 57 : false;
  const bot = bass ? 18 : 30, mid = bot + 4; // the bottom line: G2 or E4
  const Y = (s) => 4 - (s - bot) / 2;
  const seen = {};
  for (const e of notes) {
    e.y = Y(e.step);
    if (e.tiedPrev) continue;
    const k = e.L + e.oct;
    e.acc = e.alt ? (e.alt > 0 ? "sharp" : "flat") : seen[k] ? "natural" : null;
    seen[k] = e.alt;
  }
  const m = explicit ? null : meter(ev);
  const groups = beamGroups(ev, explicit, m);
  const groupOf = new Map(); groups.forEach((g) => g.forEach((i) => groupOf.set(i, g)));
  // stems: below the middle line up, on or above it down; a beam's notes all one way, the one furthest out deciding
  for (const e of notes) e.up = e.step < mid;
  for (const g of groups) {
    const ns = g.map((i) => ev[i]).filter((e) => !e.rest);
    const above = Math.max(...ns.map((e) => e.step - mid)), below = Math.max(...ns.map((e) => mid - e.step));
    const up = below > above ? true : above > below ? false : ns.reduce((s, e) => s + e.step - mid, 0) < 0;
    ns.forEach((e) => { e.up = up; });
  }
  // horizontal: each piece's room on either side, a distance by duration, stretched to fill the line
  const clefW = bass ? 2.8 : 2.65;
  ev.forEach((e, i) => {
    e.left = e.rest ? 0.6 : HX + (e.acc ? ACC_W[e.acc] + 0.25 : 0);
    const flagged = !e.rest && BEAMS[e.t] && !groupOf.has(i) && e.up;
    e.right = (e.rest ? 0.6 : e.t === "w" ? 0.8 : HX) + (flagged ? 1.0 : 0) + (e.dots ? 0.35 + 0.45 * e.dots : 0);
  });
  const ideal = ev.map((e) => 1.3 + 2.1 * Math.sqrt(e.d));
  const least = ev.map((e, i) => (i < ev.length - 1 ? e.right + ev[i + 1].left + (e.tieNext ? 0.9 : 0.35) : 0));
  const x0 = 0.25 + clefW + 1.0 + ev[0].left, end = (k) => ev.slice(0, -1).reduce((s, e, i) => s + Math.max(least[i], k * ideal[i]), 0);
  let k = 1;
  const room = width - 0.6 - x0 - ev[ev.length - 1].right;
  if (ev.length > 1) { let lo = 0.3, hi = 1.6; for (let t = 0; t < 30; t++) { k = (lo + hi) / 2; if (end(k) > room) hi = k; else lo = k; } k = lo; }
  let x = x0;
  ev.forEach((e, i) => { e.x = x; if (i < ev.length - 1) x += Math.max(least[i], k * ideal[i]); });
  const W = Math.max(width, x + ev[ev.length - 1].right + 0.6);
  return { ev, groups, meter: m, explicit, bass, bot, mid, W, Y };
}

// ── drawing ──
const G_CLEF = "M.65 5.24C.66 5.27 .68 5.34 .71 5.4C.74 5.45 .77 5.54 .82 5.58C.86 5.61 .93 5.63 .99 5.63C1.05 5.63 1.13 5.6 1.17 5.55C1.22 5.51 1.25 5.43 1.28 5.36C1.31 5.28 1.33 5.19 1.34 5.09C1.35 4.99 1.36 4.89 1.36 4.77C1.36 4.66 1.36 4.54 1.36 4.4C1.37 4.27 1.37 4.12 1.38 3.97C1.38 3.82 1.39 3.66 1.39 3.5C1.4 3.34 1.41 3.18 1.41 3.01C1.42 2.84 1.43 2.67 1.43 2.5C1.44 2.33 1.45 2.17 1.45 2C1.46 1.84 1.47 1.67 1.47 1.5C1.48 1.34 1.49 1.17 1.5 1C1.51 .83 1.52 .67 1.52 .5C1.53 .34 1.54 .17 1.55 .02C1.56 -.14 1.58 -.3 1.58 -.45C1.59 -.59 1.6 -.73 1.61 -.87C1.62 -1 1.63 -1.13 1.64 -1.24C1.65 -1.36 1.66 -1.48 1.68 -1.58C1.69 -1.68 1.71 -1.77 1.73 -1.84C1.76 -1.92 1.79 -1.98 1.82 -2.03C1.84 -2.07 1.87 -2.1 1.9 -2.11C1.92 -2.12 1.94 -2.11 1.97 -2.09C2 -2.06 2.03 -2.03 2.06 -1.98C2.09 -1.93 2.12 -1.87 2.14 -1.79C2.16 -1.72 2.17 -1.63 2.18 -1.54C2.18 -1.45 2.17 -1.34 2.15 -1.24C2.14 -1.13 2.11 -1.02 2.08 -.91C2.05 -.81 2 -.7 1.95 -.6C1.9 -.49 1.84 -.39 1.77 -.28C1.7 -.17 1.61 -.06 1.53 .05C1.44 .17 1.35 .29 1.26 .4C1.17 .5 1.09 .6 1.01 .71C.93 .82 .85 .93 .77 1.04C.7 1.16 .63 1.28 .57 1.4C.51 1.52 .46 1.65 .41 1.78C.36 1.91 .32 2.04 .29 2.18C.27 2.31 .24 2.45 .24 2.59C.23 2.72 .23 2.86 .25 2.99C.27 3.13 .29 3.26 .34 3.38C.38 3.5 .44 3.62 .51 3.73C.57 3.84 .65 3.94 .74 4.02C.82 4.1 .92 4.17 1.02 4.23C1.12 4.28 1.23 4.32 1.34 4.34C1.45 4.37 1.56 4.37 1.67 4.36C1.78 4.35 1.89 4.33 1.99 4.29C2.1 4.25 2.19 4.19 2.28 4.12C2.37 4.05 2.45 3.97 2.52 3.88C2.58 3.78 2.64 3.67 2.68 3.56C2.71 3.45 2.74 3.32 2.74 3.21C2.75 3.09 2.73 2.97 2.7 2.85C2.67 2.74 2.63 2.63 2.57 2.54C2.51 2.44 2.43 2.35 2.35 2.28C2.27 2.21 2.18 2.15 2.09 2.1C1.99 2.05 1.89 2.01 1.78 1.99C1.68 1.97 1.57 1.96 1.47 1.97C1.37 1.98 1.27 2.01 1.19 2.06C1.1 2.1 1.01 2.16 .95 2.24C.89 2.32 .84 2.43 .81 2.53C.78 2.63 .76 2.74 .77 2.84C.78 2.95 .82 3.05 .86 3.13C.9 3.22 .96 3.31 1.02 3.36C1.09 3.42 1.17 3.45 1.25 3.46C1.32 3.48 1.41 3.49 1.47 3.46C1.54 3.44 1.59 3.37 1.63 3.33C1.68 3.29 1.71 3.22 1.72 3.2L1.68 3.16C1.66 3.18 1.61 3.25 1.58 3.28C1.54 3.32 1.5 3.36 1.45 3.38C1.4 3.39 1.33 3.38 1.27 3.37C1.21 3.35 1.15 3.33 1.1 3.28C1.04 3.23 1 3.16 .96 3.08C.93 3.01 .89 2.92 .89 2.84C.88 2.75 .9 2.65 .93 2.56C.96 2.48 1 2.39 1.05 2.32C1.1 2.26 1.17 2.21 1.24 2.18C1.32 2.14 1.4 2.11 1.49 2.11C1.57 2.1 1.66 2.12 1.74 2.15C1.83 2.17 1.92 2.21 1.99 2.26C2.07 2.31 2.13 2.38 2.19 2.44C2.25 2.51 2.29 2.58 2.33 2.66C2.37 2.74 2.4 2.83 2.41 2.92C2.43 3.01 2.44 3.1 2.44 3.19C2.43 3.28 2.41 3.38 2.39 3.47C2.36 3.56 2.33 3.65 2.28 3.72C2.24 3.8 2.18 3.87 2.12 3.93C2.06 3.98 1.98 4.04 1.91 4.07C1.83 4.11 1.74 4.13 1.65 4.15C1.56 4.16 1.47 4.16 1.38 4.14C1.29 4.12 1.21 4.08 1.13 4.04C1.05 3.99 .97 3.93 .9 3.86C.83 3.79 .77 3.7 .72 3.6C.68 3.51 .63 3.4 .6 3.3C.58 3.19 .56 3.08 .55 2.97C.55 2.85 .55 2.73 .56 2.61C.58 2.5 .6 2.38 .63 2.26C.66 2.14 .7 2.02 .75 1.9C.79 1.79 .84 1.68 .9 1.57C.96 1.46 1.02 1.34 1.09 1.24C1.15 1.13 1.22 1.04 1.3 .93C1.38 .82 1.46 .72 1.54 .6C1.62 .49 1.71 .37 1.79 .25C1.88 .13 1.96 0 2.03 -.12C2.1 -.24 2.16 -.36 2.21 -.48C2.25 -.61 2.29 -.73 2.32 -.85C2.35 -.97 2.36 -1.1 2.37 -1.22C2.38 -1.34 2.38 -1.45 2.36 -1.56C2.35 -1.66 2.32 -1.76 2.29 -1.84C2.26 -1.93 2.22 -2 2.18 -2.06C2.14 -2.12 2.09 -2.16 2.03 -2.19C1.98 -2.22 1.91 -2.23 1.86 -2.21C1.81 -2.19 1.77 -2.14 1.73 -2.09C1.69 -2.03 1.65 -1.96 1.63 -1.88C1.6 -1.79 1.58 -1.7 1.56 -1.59C1.55 -1.49 1.53 -1.38 1.52 -1.26C1.51 -1.14 1.5 -1.01 1.48 -.88C1.47 -.74 1.47 -.6 1.46 -.45C1.45 -.31 1.43 -.15 1.42 .01C1.41 .17 1.4 .33 1.4 .5C1.39 .66 1.38 .83 1.37 .99C1.36 1.16 1.35 1.33 1.35 1.5C1.34 1.66 1.33 1.83 1.32 2C1.32 2.16 1.31 2.33 1.31 2.5C1.3 2.67 1.29 2.84 1.28 3C1.28 3.17 1.27 3.34 1.27 3.5C1.26 3.66 1.25 3.82 1.25 3.97C1.24 4.12 1.24 4.26 1.24 4.4C1.23 4.53 1.23 4.66 1.23 4.77C1.22 4.88 1.21 4.98 1.2 5.07C1.19 5.16 1.16 5.24 1.14 5.31C1.12 5.37 1.09 5.42 1.07 5.45C1.04 5.48 1.01 5.48 .99 5.48C.96 5.48 .93 5.49 .9 5.46C.87 5.44 .84 5.39 .82 5.35C.79 5.3 .76 5.22 .75 5.2ZM.36 5.16a.3 .3 0 1 0 .6 0a.3 .3 0 1 0 -.6 0Z";
const F_CLEF = "M.38 .8C.39 .76 .41 .64 .43 .56C.46 .48 .49 .37 .54 .31C.59 .24 .66 .19 .74 .15C.81 .11 .9 .07 .99 .06C1.08 .06 1.19 .07 1.28 .09C1.38 .12 1.47 .16 1.56 .21C1.64 .27 1.71 .35 1.77 .43C1.83 .51 1.89 .6 1.92 .69C1.96 .78 1.97 .87 1.98 .97C1.99 1.07 1.99 1.17 1.98 1.28C1.97 1.39 1.95 1.5 1.92 1.62C1.89 1.73 1.85 1.85 1.8 1.97C1.76 2.09 1.7 2.21 1.63 2.33C1.57 2.45 1.5 2.57 1.42 2.68C1.34 2.79 1.25 2.89 1.16 2.99C1.07 3.09 .98 3.19 .89 3.27C.79 3.36 .69 3.44 .6 3.51C.5 3.58 .41 3.65 .34 3.7C.27 3.75 .21 3.79 .17 3.82C.13 3.85 .09 3.88 .07 3.89L.09 3.91C.11 3.91 .15 3.89 .2 3.87C.25 3.85 .31 3.82 .38 3.78C.46 3.74 .57 3.68 .67 3.62C.77 3.56 .89 3.48 .99 3.41C1.1 3.33 1.21 3.24 1.31 3.15C1.42 3.05 1.53 2.95 1.62 2.84C1.72 2.73 1.81 2.61 1.89 2.49C1.97 2.37 2.05 2.24 2.12 2.11C2.18 1.98 2.23 1.85 2.27 1.72C2.32 1.59 2.35 1.45 2.36 1.32C2.37 1.19 2.37 1.05 2.35 .92C2.33 .8 2.3 .66 2.24 .55C2.18 .43 2.09 .32 2 .22C1.91 .13 1.8 .04 1.68 -.01C1.57 -.07 1.44 -.1 1.32 -.11C1.2 -.13 1.08 -.13 .97 -.1C.86 -.08 .75 -.04 .66 .01C.57 .07 .48 .13 .42 .21C.36 .3 .32 .43 .28 .52C.25 .61 .23 .72 .22 .76ZM.04 1a.33 .33 0 1 0 .66 0a.33 .33 0 1 0 -.66 0ZM2.47 .5a.15 .15 0 1 0 .3 0a.15 .15 0 1 0 -.3 0ZM2.47 1.5a.15 .15 0 1 0 .3 0a.15 .15 0 1 0 -.3 0Z";
const ACC = { // the flat's bowl is a hole (drawn evenodd); the sharp's and the natural's strokes cross solid (nonzero, all wound one way)
  sharp: "M.25-1.25h.1v2.7h-.1zM.62-1.45h.1v2.7h-.1zM0-.47L.95-.79v.27L0-.2zM0 .53L.95.21v.27L0 .8z",
  flat: "M.08-1.9h.12v2.45h-.12zM.2-.1C.45-.5.95-.5.92-.1C.9.2.5.4.2.55zM.2.3C.45.15.7 0 .68-.15C.66-.32.4-.28.2-.02z",
  natural: "M.05-1.45h.1v2.05h-.1zM.47-.6h.1v2.05h-.1zM.05-.32L.57-.5v.25L.05-.07zM.05.45L.57.27v.25L.05.7z",
};
const QUARTER_REST = "M.3 0L.96.82C.72 1.05.6 1.32.68 1.6C.72 1.78.85 1.95 1 2.1C.72 1.98.42 2.02.36 2.3C.32 2.55.48 2.8.68 3L.62 3.04C.28 2.86.02 2.56.06 2.22C.1 1.92.4 1.8.72 1.88L.18 1.2C.44 1 .56.76.5.5C.46.32.38.16.3 0z";
const THREE = "M-.24-.36C-.1-.5.25-.48.24-.24C.23-.06.06-.01-.06-.01C.12-.01.3.05.28.27C.26.52-.13.54-.28.34";
const ellipse = (rx, ry, rot) => { // a closed ellipse path round (0,0), turned rot degrees
  const a = (rot * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return `M${n2(-rx * c)} ${n2(-rx * s)}A${rx} ${ry} ${rot} 1 0 ${n2(rx * c)} ${n2(rx * s)}A${rx} ${ry} ${rot} 1 0 ${n2(-rx * c)} ${n2(-rx * s)}Z`;
};
const HEAD = ellipse(0.62, 0.44, -20), HALF = `${ellipse(0.62, 0.44, -20)}${ellipse(0.5, 0.22, -32)}`, WHOLE = `${ellipse(0.8, 0.5, 0)}${ellipse(0.42, 0.28, -45)}`;

export function staffSvg(str, opts) {
  const L = layout(str, opts); if (!L) return "";
  const { ev, groups, W, Y, bot, mid } = L;
  const fill = [], stems = [], ledgers = [], hollow = [];
  const groupOf = new Map(); groups.forEach((g) => g.forEach((i) => groupOf.set(i, g)));
  // clef
  fill.push(`<path d="${L.bass ? F_CLEF : G_CLEF}" transform="translate(.25 0)"/>`);
  // beams first: they set the stems' far ends
  const stemEnd = new Map();
  for (const g of groups) {
    const ns = g.map((i) => ev[i]).filter((e) => !e.rest), up = ns[0].up;
    const sx = (e) => (up ? e.x + HX - 0.06 : e.x - HX + 0.06);
    const a = ns[0], b = ns[ns.length - 1], dx = sx(b) - sx(a) || 1;
    const rise = Math.max(-1, Math.min(1, (b.y - a.y) * 0.5)), s = ns.length > 1 ? rise / dx : 0;
    const need = (e) => 3.25 + 0.75 * (BEAMS[e.t] - 1);
    let y0 = up ? Math.min(...ns.map((e) => e.y - need(e) - s * (sx(e) - sx(a)))) : Math.max(...ns.map((e) => e.y + need(e) - s * (sx(e) - sx(a))));
    const ends = [y0, y0 + s * dx];
    if (up && Math.min(...ends) > 2) y0 -= Math.min(...ends) - 2; // far below the staff: the beam comes up to the middle line
    if (!up && Math.max(...ends) < 2) y0 += 2 - Math.max(...ends);
    const at = (x) => y0 + s * (x - sx(a)), dir = up ? 1 : -1, TH = 0.5, GAP = 0.75;
    const bar = (x1, x2, lvl) => { const o = dir * lvl * GAP, t = up ? 0 : -TH; fill.push(`<path d="M${n2(x1)} ${n2(at(x1) + o + t)}L${n2(x2)} ${n2(at(x2) + o + t)}V${n2(at(x2) + o + t + TH)}L${n2(x1)} ${n2(at(x1) + o + t + TH)}z"/>`); };
    bar(sx(a) - 0.06, sx(b) + 0.06, 0);
    for (let lvl = 1; lvl < 3; lvl++) {
      ns.forEach((e, i) => {
        if (BEAMS[e.t] <= lvl) return;
        const nx = ns[i + 1], pv = ns[i - 1];
        const joins = (p, q) => p && q && BEAMS[p.t] > lvl && BEAMS[q.t] > lvl && Boolean(p.trip) === Boolean(q.trip); // the inner beams part where a triplet starts or ends
        if (joins(e, nx)) bar(sx(e) - 0.06, sx(nx) + 0.06, lvl);
        else if (!joins(pv, e)) { const right = i === 0 || (i < ns.length - 1 && !(pv && pv.d > e.d)); bar(right ? sx(e) : sx(e) - 0.95, right ? sx(e) + 0.95 : sx(e), lvl); } // a lone short note's stub points to the longer note it goes with
      });
    }
    ns.forEach((e) => stemEnd.set(e, at(sx(e))));
  }
  for (let i = 0; i < ev.length; i++) {
    const e = ev[i];
    if (e.rest) { fill.push(rest(e)); continue; }
    for (let s = bot - 2; s >= e.step; s -= 2) ledgers.push(`M${n2(e.x - 0.95)} ${n2(Y(s))}H${n2(e.x + 0.95)}`);
    for (let s = bot + 10; s <= e.step; s += 2) ledgers.push(`M${n2(e.x - 0.95)} ${n2(Y(s))}H${n2(e.x + 0.95)}`);
    if (e.acc) fill.push(`<path d="${ACC[e.acc]}"${e.acc === "flat" ? ' fill-rule="evenodd"' : ""} transform="translate(${n2(e.x - HX - 0.25 - ACC_W[e.acc])} ${n2(e.y)})"/>`);
    const head = e.t === "w" ? WHOLE : e.t === "h" ? HALF : HEAD;
    (e.t === "w" || e.t === "h" ? hollow : fill).push(`<path d="${head}" transform="translate(${n2(e.x)} ${n2(e.y)})"${e.t === "w" || e.t === "h" ? ' fill-rule="evenodd"' : ""}/>`);
    const onLine = (e.step - bot) % 2 === 0;
    for (let d = 0; d < e.dots; d++) fill.push(`<circle cx="${n2(e.x + (e.t === "w" ? 0.8 : HX) + 0.4 + d * 0.45)}" cy="${n2(onLine ? e.y - 0.5 : e.y)}" r=".16"/>`);
    if (e.t === "w") continue;
    const sx = e.up ? e.x + HX - 0.06 : e.x - HX + 0.06, nb = BEAMS[e.t] || 0;
    let sy = stemEnd.get(e);
    if (sy == null) { const len = 3.5 + (nb > 1 ? 0.25 * nb : 0); sy = e.up ? Math.min(e.y - len, 2) : Math.max(e.y + len, 2); }
    stems.push(`M${n2(sx)} ${n2(e.y + (e.up ? -0.15 : 0.15))}V${n2(sy)}`);
    if (nb && !groupOf.has(i)) for (let f = 0; f < nb; f++) fill.push(flag(sx, sy + (e.up ? 0.8 : -0.8) * f, e.up));
  }
  // ties: on the side away from the stem
  for (let i = 0; i < ev.length - 1; i++) {
    const a = ev[i]; if (!a.tieNext) continue;
    const b = ev[i + 1], dn = a.t === "w" ? 1 : a.up ? 1 : -1, y = a.y + dn * 0.55, x1 = a.x + 0.55, x2 = b.x - 0.55, c = y + dn * 0.75;
    fill.push(`<path d="M${n2(x1)} ${n2(y)}Q${n2((x1 + x2) / 2)} ${n2(c)} ${n2(x2)} ${n2(y)}Q${n2((x1 + x2) / 2)} ${n2(c - dn * 0.22)} ${n2(x1)} ${n2(y)}z"/>`);
  }
  // triplets: a 3 past the beam's middle, or over a bracket when the triplet is not one beam
  const threes = [];
  for (let i = 0; i < ev.length; i++) {
    const e = ev[i]; if (!e.unit || e.unit[0] !== i) continue;
    const ns = ev.slice(e.unit[0], e.unit[1] + 1), heads = ns.filter((x) => !x.rest), up = heads.length ? heads[0].up : true;
    const xa = ns[0].x, xb = ns[ns.length - 1].x, xm = (xa + xb) / 2;
    const g = groupOf.get(i), beamed = g && ns.every((_, k) => g.includes(i + k));
    if (beamed) {
      const ends = heads.map((h) => stemEnd.get(h)), yb = up ? Math.min(...ends) - 0.85 : Math.max(...ends) + 0.95;
      threes.push(`<path d="${THREE}" transform="translate(${n2(xm + (up ? HX : -HX) * 0.9)} ${n2(yb)})"/>`);
    } else {
      const ys = heads.map((h) => (up ? h.y - 3.5 : h.y + 3.5)), yb = up ? Math.min(-0.5, ...ys) - 0.6 : Math.max(4.5, ...ys) + 0.6, h = up ? 0.35 : -0.35;
      stems.push(`M${n2(xa - 0.5)} ${n2(yb + h)}V${n2(yb)}H${n2(xm - 0.45)}M${n2(xm + 0.45)} ${n2(yb)}H${n2(xb + 0.5)}V${n2(yb + h)}`);
      threes.push(`<path d="${THREE}" transform="translate(${n2(xm)} ${n2(yb)})"/>`);
    }
  }
  const lines = [0, 1, 2, 3, 4].map((y) => `M0 ${y}H${n2(W)}`).join("");
  return `<svg class="puli-staff" viewBox="0 -2 ${n2(W)} 8" preserveAspectRatio="xMinYMid meet" aria-hidden="true" focusable="false">`
    + `<path d="${lines}" fill="none" stroke="currentColor" stroke-width=".1" opacity=".55"/>`
    + `<g fill="currentColor">${fill.join("")}${hollow.join("")}</g>`
    + `<path d="${ledgers.join("")}${stems.join("")}" fill="none" stroke="currentColor" stroke-width=".13"/>`
    + (threes.length ? `<g fill="none" stroke="currentColor" stroke-width=".13" stroke-linecap="round">${threes.join("")}</g>` : "")
    + `</svg>`;

  function flag(x, y, up) {
    const d = up ? 1 : -1;
    return `<path d="M${n2(x)} ${n2(y)}C${n2(x + 0.08)} ${n2(y + d * 0.85)} ${n2(x + 1.15)} ${n2(y + d * 1.15)} ${n2(x + 0.92)} ${n2(y + d * 2.55)}C${n2(x + 1.02)} ${n2(y + d * 1.45)} ${n2(x + 0.42)} ${n2(y + d * 1.12)} ${n2(x)} ${n2(y + d * 0.92)}z"/>`;
  }
  function rest(e) {
    const x = e.x, dots = (yy) => Array.from({ length: e.dots }, (_, d) => `<circle cx="${n2(x + 0.75 + d * 0.45)}" cy="${yy}" r=".16"/>`).join("");
    if (e.t === "w") return `<path d="M${n2(x - 0.55)} 1h1.1v.5h-1.1z"/>${dots(0.5)}`;
    if (e.t === "h") return `<path d="M${n2(x - 0.55)} 1.5h1.1v.5h-1.1z"/>${dots(1.5)}`;
    if (e.t === "q") return `<path d="${QUARTER_REST}" transform="translate(${n2(x - 0.5)} .5)"/>${dots(1.5)}`;
    const n = BEAMS[e.t], y0 = n === 3 ? 0.5 : 1.5;
    let s = "";
    for (let k = 0; k < n; k++) {
      const yk = y0 + k, xs = x + 0.45 - 0.3 * k, bx = xs - 0.72, by = yk + 0.24;
      s += `<circle cx="${n2(bx)}" cy="${n2(by)}" r=".21"/><path d="M${n2(bx + 0.05)} ${n2(by + 0.1)}C${n2(bx + 0.35)} ${n2(by + 0.22)} ${n2(xs - 0.2)} ${n2(yk + 0.15)} ${n2(xs)} ${n2(yk - 0.02)}L${n2(xs + 0.06)} ${n2(yk + 0.06)}C${n2(xs - 0.2)} ${n2(yk + 0.4)} ${n2(bx + 0.35)} ${n2(by + 0.42)} ${n2(bx)} ${n2(by + 0.2)}z"/>`;
    }
    const yb = y0 + n + 0.5;
    s += `<path d="M${n2(x + 0.4)} ${n2(y0 - 0.02)}L${n2(x + 0.53)} ${n2(y0 + 0.02)}L${n2(x + 0.53 - 0.3 * (yb - y0))} ${n2(yb)}L${n2(x + 0.4 - 0.3 * (yb - y0))} ${n2(yb)}z"/>`;
    return s + dots(2.5 - (n === 3 ? 1 : 0));
  }
}

// 甲 銅版譜: the line, and the music box at its right that turns wine while it plays (style.css .puli). Its height is on
// the element as well, so the page is laid out at its final height in the same pass as the text.
const BOX = `<svg class="puli-box" viewBox="0 0 28 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round"><path d="M3 10h17v10H3z"/><path d="M3 10l2.2-4h12.6l2.2 4"/><path d="M3 14h17" stroke-width=".6"/><path d="M20 15h3.2v-3.4"/><circle cx="23.2" cy="10.4" r="1.3" fill="currentColor" stroke="none"/></g><g fill="currentColor"><circle cx="8.5" cy="17.2" r=".9"/><circle cx="11.5" cy="17.2" r=".9"/><circle cx="14.5" cy="17.2" r=".9"/></g></svg>`;
export function puliHtml(motif) {
  const svg = staffSvg(motif);
  return svg ? `<div class="puli" role="button" tabindex="0" aria-label="主旋律譜例，點一下用音樂盒彈一遍" style="height:76px">${svg}${BOX}</div>` : "";
}
