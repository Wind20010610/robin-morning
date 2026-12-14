// 主日晚禱 (the owner, 2026-12-14, from the list of ideas: 主日晚禱管風琴, 以視覺呈現即可; sample 乙 譜卡 chosen the same
// day): on a Sunday evening, 18:00 to midnight Taiwan time, the front page carries a card under the masthead, above 今日禱告,
// with one line of a Bach four-part chorale on a grand staff. Each time the app is opened the notes are gilded one by one
// as they would sound, and when the line is done a small bell appears after the last bar. Nothing is heard: it is all
// colour. Once played, the card stays as played — the whole line gold, the bell there — until it is drawn again.
//
// The piece follows the church year (feasts.js churchSeason): one chorale for each season, the first phrase only.
// 主顯期 is not one of churchSeason's seasons (the masthead's ear says nothing then): here it is a Sunday in what
// churchSeason calls Ordinary Time that comes before the year's Easter, i.e. from 6 January to the Sunday before Ash
// Wednesday; Ordinary Time after Pentecost is 平常主日.
//
// app.js decides when the card is there and when it plays (viewFront, the visibility handler): it is drawn with the
// front page or not at all, at a fixed height, so the page never grows or shrinks under the reader (iPhone Safari has no
// scroll anchoring). This file only knows the pieces, the hours, how to draw the card and how to play it.
//
// The score is drawn here, path by path — clefs, sharps, flats and naturals included, no music font — and has nothing to
// do with any other score in the app.
import { esc, twNow } from "./util.js";
import { churchSeason, easter } from "./feasts.js";

// 音高與時值取自 Craig Sapp bach-370-chorales 數位版（CC BY-NC-SA 4.0）；巴哈原作為公版。
// Copyright (C) 2009 Craig Stuart Sapp; licence: CC BY-NC-SA 4.0, https://creativecommons.org/licenses/by-nc-sa/4.0/
// 本檔 PIECES 為改編（只取第一樂句、改寫記法），依 CC BY-NC-SA 4.0 提供。
// https://github.com/craigsapp/bach-370-chorales — the Breitkopf & Härtel edition of the 371 four-part chorales (4th ed.,
// Alfred Dörffel, c. 1875); `src` is the file there (kern/chorNNN.krn). Copied note by note from the file, to the first
// fermata, and checked against it a second time by another hand (2026-12-14).
//
// One token a note: pitch and octave (C4 = middle C; # sharp, b flat, n a natural the edition prints), a colon, the length
// in sixteenths (2 an eighth, 4 a quarter, 6 a dotted quarter, 8 a half), then flags: ~ tied to the next note, ; fermata,
// L and J the first and last note under one beam (as the edition beams them), ! the accidental printed although the bar
// does not need it. | is a barline. The accidentals shown are worked out from the key and the bar (layout below).
// The Chinese names are the paper's own. `de` is what the card's one line has room for beside the Chinese name and the
// BWV number (the full title, `title`, is in the card's label for VoiceOver).
export const PIECES = {
  advent: {
    season: "降臨期", zh: "醒來吧", de: "Wachet auf", title: "Wachet auf, ruft uns die Stimme", bwv: "BWV 140/7", src: "chor179", key: -3,
    S: "Eb4:4 G4:4 Bb4:6 Bb4:2 | Bb4:4 Bb4:4 C5:8 | Bb4:8;",
    A: "Bb3:4 Eb4:4 G4:4 F4:4 | G4:4 F4:4 G4:4 F4:4 | F4:8;",
    T: "G3:4 Bb3:4 Eb4:4 D4:4 | Eb4:4 Bb3:4 Bb3:4 A3:4 | D4:8;",
    B: "Eb3:8~ Eb3:2L G3:2 Bb3:2 Ab3:2J | G3:2L F3:2J Eb3:2L D3:2J Eb3:2L C3:2J F3:4 | Bb2:8;",
  },
  christmas: {
    season: "聖誕期", zh: "晨光破曉", de: "Brich an", title: "Brich an, o schönes Morgenlicht（曲調 Ermuntre dich, mein schwacher Geist）", bwv: "BWV 248/12", src: "chor009", key: 1,
    S: "G4:4 | G4:4 A4:4 B4:2L C#5:2J D5:4 | D5:4 C#5:4 D5:4;",
    A: "D4:4 | E4:4 F#4:4 D4:2L E4:2J F#4:4 | E4:2L F#4:2J G4:4 F#4:4;",
    T: "B3:4 | B3:2L C4:2J~ C4:2L D4:2J B3:2L A3:2J A3:4 | A3:4 A3:4 A3:4;",
    B: "G3:2L F#3:2J | E3:4 D3:4 G3:4 F#3:2L G3:2J | A3:4 A2:4 D3:4;",
  },
  epiphany: {
    season: "主顯期", zh: "晨星明亮", de: "Wie schön leuchtet", title: "Wie schön leuchtet der Morgenstern", bwv: "BWV 436", src: "chor278", key: 4,
    S: "E4:4 | B4:4 G#4:4 E4:4 B4:4 | C#5:4 C#5:4 B4:4;",
    A: "B3:4 | B3:4 B3:4 C#4:4 D#4:4 | G#4:4 F#4:4 F#4:4;",
    T: "G#3:4 | F#3:4 E3:2L F#3:2J G#3:2L A#3:2J B3:4 | B3:4 A#3:4 D#4:4;",
    B: "E3:4 | D#3:4 E3:4 C#3:4 G#3:4 | E3:4 F#3:4 B2:4;",
  },
  lent: {
    season: "大齋期", zh: "我從深處求告", de: "Aus tiefer Not", title: "Aus tiefer Not schrei ich zu dir", bwv: "BWV 38/6", src: "chor010", key: 0,
    S: "B4:8 E4:4 B4:4 | C5:4 B4:2L A4:2J G4:4 A4:4 | B4:8;",
    A: "E4:8 E4:4 G#4:4 | A4:4 Gn4:2L! F#4:2J E4:4 F#4:4 | G#4:8;",
    T: "G#3:8 A3:4 D4:4 | E4:4 D4:4 E4:2L D4:2J C4:4 | B3:8;",
    B: "D3:8 C3:4 B2:4 | A2:4 B2:4 C3:2L B2:2J A2:4 | E3:8;",
  },
  holyweek: {
    season: "受難週", zh: "至聖之首", de: "O Haupt voll Blut", title: "O Haupt voll Blut und Wunden", bwv: "BWV 244/54", src: "chor074", key: -1,
    S: "A4:4 | D5:4 C5:4 Bb4:4 A4:4 | G4:8 A4:4;",
    A: "F4:4 | F4:2L G4:2J A4:4 D4:2L E4:2J F4:4 | F4:4 E4:4 F4:4;",
    T: "D4:4 | D4:2L E4:2J F4:4 G4:4 C4:4 | D4:4 C4:4 C4:4;",
    B: "D4:2L C4:2J | Bb3:4 A3:4 G3:4 F3:4 | Bb2:4 C3:4 F3:4;",
  },
  easter: {
    season: "復活期", zh: "基督曾在死亡捆鎖", de: "Christ lag", title: "Christ lag in Todes Banden", bwv: "BWV 4/8", src: "chor184", key: 0,
    S: "A4:4 | G#4:4 A4:2L B4:2J C5:4 D5:4 | C5:4 B4:4 A4:4;",
    A: "F4:4 | E4:4 E4:4 E4:4 E4:4 | E4:4 E4:2L D4:2J C#4:4;",
    T: "D4:2L C4:2J | B3:4 C4:2L G#3:2J A3:4 B3:4 | A3:4 G#3:4 E3:4;",
    B: "D3:4 | E3:2L D3:2 C3:2 B2:2J A2:4 G#2:4 | A2:4 E2:4 A2:4;",
  },
  pentecost: {
    season: "五旬節", zh: "求造物聖靈降臨", de: "Komm, Gott", title: "Komm, Gott Schöpfer, heiliger Geist", bwv: "BWV 370", src: "chor187", key: 0,
    S: "G4:4 | A4:4 G4:4 F4:4 G4:4 | C5:4 D5:4 C5:4;",
    A: "D4:2L E4:2J | F4:4~ F4:2L E4:2J~ E4:2L D4:1 C4:1J B3:2L E4:2J~ | E4:2L C4:2J G4:2L F4:2J E4:4;",
    T: "B3:4 | C4:4 C4:4 A3:4 G3:2L C4:1 B3:1J | C4:2L F4:2J B3:4 G3:4;",
    B: "G3:4 | F3:4 C3:4 D3:4 E3:4 | A2:4 G2:4 C3:4;",
  },
  ordinary: {
    season: "平常主日", zh: "如今眾林都安息", de: "Nun ruhen", title: "Nun ruhen alle Wälder（曲調 Innsbruck, ich muss dich lassen）", bwv: "BWV 392", src: "chor289", key: -2,
    S: "D5:4 | Bb4:4 C5:4 D5:2L Eb5:2J F5:4 | Eb5:8 D5:4;",
    A: "Bb4:4 | G4:4 A4:4 Bb4:4 Bb4:4 | Bb4:4 A4:4 Bb4:4;",
    T: "F4:4 | Eb4:4 Eb4:4 F4:4 F4:4 | G4:4 F4:4 F4:4;",
    B: "Bb2:4 | Eb3:2L D3:2J C3:4 Bb2:4 D3:4 | C3:4 F3:4 Bb2:4;",
  },
};

// ——— When, and which ———
// The season's piece for a date (YYYY-MM-DD).
export function vesperPiece(date) {
  const s = churchSeason(date);
  if (s.startsWith("降臨期")) return "advent";
  if (s === "聖誕期") return "christmas";
  if (s === "大齋期") return "lent";
  if (s === "受難週") return "holyweek";
  if (s === "復活期") return "easter";
  if (s === "五旬節") return "pentecost";
  return date < easter(Number(date.slice(0, 4))) ? "epiphany" : "ordinary";
}
// The piece for a moment ({ date, minutes } in Taiwan time, util.js twNow), or null outside Sunday 18:00–24:00.
export const FROM = 18 * 60;
export function vesperOf(now = twNow()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(now?.date || "")) return null;
  const sunday = new Date(`${now.date}T00:00:00Z`).getUTCDay() === 0;
  return sunday && now.minutes >= FROM ? vesperPiece(now.date) : null;
}

// ——— Timing ———
// The first note 1.2 s after the card is drawn (the masthead's entrance has played by then); a quarter note 0.62 s.
const START = 1.2, SIXTEENTH = 0.155, BELL_AFTER = 0.55;
const at = (t) => `${(START + t * SIXTEENTH).toFixed(3)}s`;

// ——— Geometry ———
// One staff space is 4.5 units; the treble staff's top line (F5) is at TT, the bass staff's (A3) at `bt`, which each
// piece sets for itself between BT_MIN and BT_MAX (pickBt): the staves stand as far apart as the inner voices need, the
// alto's stems down and the tenor's up meeting between them. The box is W × VBH whatever the piece, the last barline at
// XF, the bell after it. A stem reaching into the space between the staves is a little shorter (STEM_IN).
const SP = 4.5, HS = SP / 2, TT = 19, BT_MIN = 64, BT_MAX = 76, W = 336, VBH = 102, XF = 304, STEM = 13.5, STEM_IN = 10;
const LETTERS = "CDEFGAB";
const TOP = { tr: 38, bs: 26 }; // the top line's diatonic number: F5, A3
const yOf = (staff, dia, bt) => (staff === "tr" ? TT : bt) + (TOP[staff] - dia) * HS;
const STAFF = { S: "tr", A: "tr", T: "bs", B: "bs" };
const UP = { S: true, A: false, T: true, B: false };
// Key signatures, in the order they are written, as diatonic numbers on each staff.
const SHARPS = { tr: [38, 35, 39, 36, 33, 37, 34], bs: [24, 21, 25, 22, 19, 23, 20] };
const FLATS = { tr: [34, 37, 33, 36, 32, 35, 31], bs: [20, 23, 19, 22, 18, 21, 17] };
const ORDER_SHARP = "FCGDAEB", ORDER_FLAT = "BEADGCF";
const keyAlt = (key, letter) => (key > 0 && ORDER_SHARP.indexOf(letter) < key ? 1 : key < 0 && ORDER_FLAT.indexOf(letter) < -key ? -1 : 0);

const f = (n) => Number(n.toFixed(2));
// The marks, drawn in staff spaces about their own origin (the note's line or space for an accidental).
const FLAT = (x, y) => `<path class="vp-ac" d="M${f(x + .2)} ${f(y - 1.9 * SP)}V${f(y + .5 * SP)}" /><path class="vp-acf" d="M${f(x + .2)} ${f(y + .5 * SP)}C${f(x + .95 * SP)} ${f(y + .08 * SP)} ${f(x + 1.12 * SP)} ${f(y - .42 * SP)} ${f(x + .82 * SP)} ${f(y - .62 * SP)}C${f(x + .55 * SP)} ${f(y - .8 * SP)} ${f(x + .3 * SP)} ${f(y - .55 * SP)} ${f(x + .2)} ${f(y - .35 * SP)}V${f(y - .05 * SP)}C${f(x + .4 * SP)} ${f(y - .42 * SP)} ${f(x + .72 * SP)} ${f(y - .45 * SP)} ${f(x + .7 * SP)} ${f(y - .22 * SP)}C${f(x + .68 * SP)} ${f(y + .02 * SP)} ${f(x + .45 * SP)} ${f(y + .26 * SP)} ${f(x + .2)} ${f(y + .4 * SP)}z"/>`;
const SHARP = (x, y) => `<path class="vp-ac" d="M${f(x + .32 * SP)} ${f(y - 1.25 * SP)}V${f(y + 1.05 * SP)}M${f(x + .82 * SP)} ${f(y - 1.05 * SP)}V${f(y + 1.25 * SP)}"/><path class="vp-acf" d="M${f(x)} ${f(y - .2 * SP)}L${f(x + 1.14 * SP)} ${f(y - .55 * SP)}V${f(y - .28 * SP)}L${f(x)} ${f(y + .07 * SP)}zM${f(x)} ${f(y + .55 * SP)}L${f(x + 1.14 * SP)} ${f(y + .2 * SP)}V${f(y + .47 * SP)}L${f(x)} ${f(y + .82 * SP)}z"/>`;
const NATURAL = (x, y) => `<path class="vp-ac" d="M${f(x + .12 * SP)} ${f(y - 1.3 * SP)}V${f(y + .6 * SP)}M${f(x + .8 * SP)} ${f(y - .6 * SP)}V${f(y + 1.3 * SP)}"/><path class="vp-acf" d="M${f(x + .12 * SP)} ${f(y - .28 * SP)}L${f(x + .8 * SP)} ${f(y - .52 * SP)}V${f(y - .24 * SP)}L${f(x + .12 * SP)} ${f(y)}zM${f(x + .12 * SP)} ${f(y + .34 * SP)}L${f(x + .8 * SP)} ${f(y + .1 * SP)}V${f(y + .38 * SP)}L${f(x + .12 * SP)} ${f(y + .62 * SP)}z"/>`;
const ACC = { "-1": [FLAT, 1.15 * SP], 0: [NATURAL, .95 * SP], 1: [SHARP, 1.2 * SP] };
// 高音譜號 and 低音譜號, in staff spaces from the top line (x to the right, y down), drawn as strokes with a ball.
const G_CLEF = "M1.48 2.6C.96 2.42.58 2.9.78 3.3C1 3.72 1.76 3.66 2 3.1C2.26 2.5 1.86 1.88 1.18 1.9C.42 1.92-.02 2.66.13 3.38C.3 4.18 1.28 4.46 1.98 4.04C2.72 3.6 2.66 2.62 2.06 1.96C1.5 1.36.92.82.94-.02C.96-.82 1.36-1.5 1.74-1.52C2.08-1.54 2.12-.92 1.86-.4C1.56.18 1.12.5 1.16 1.1L1.66 5.05C1.74 5.6 1.3 5.88.9 5.72";
const F_CLEF = "M.34 1.02C.2.28.92-.12 1.58.06C2.34.28 2.58 1.18 2.22 1.98C1.86 2.78.96 3.38.1 3.78";
function clefs(bt) {
  const g = `<g class="vp-clef" transform="translate(9 ${TT}) scale(${SP})"><path d="${G_CLEF}" fill="none" stroke-width=".22" stroke-linecap="round"/><circle cx="1.02" cy="5.38" r=".36"/></g>`;
  const fc = `<g class="vp-clef" transform="translate(9 ${bt}) scale(${SP})"><path d="${F_CLEF}" fill="none" stroke-width=".24" stroke-linecap="round"/><circle cx=".44" cy="1" r=".38"/><circle cx="2.95" cy=".5" r=".2"/><circle cx="2.95" cy="1.5" r=".2"/></g>`;
  return g + fc;
}
const brace = (bt) => { const m = (TT + bt + 20) / 2; return `M5 ${TT}C1.2 ${TT + 8} 5.6 ${m - 8} 1 ${m}C5.6 ${m + 8} 1.2 ${bt + 12} 5 ${bt + 20}C2.6 ${bt + 10} 4.2 ${m + 8}.2 ${m}C4.2 ${m - 8} 2.6 ${TT + 10} 5 ${TT}z`; };
const BELL = `<path class="b" d="M12 3.2c-4.1 0-6.2 3.2-6.4 7.6-.2 4.4-.9 7.1-3.3 9.6h19.4c-2.4-2.5-3.1-5.2-3.3-9.6C18.2 6.4 16.1 3.2 12 3.2z"/><path class="h" d="M8.3 9.5c.3-2.4 1.3-3.8 2.7-4.3M7.6 13.6c0 2.6-.5 4.6-1.6 6.1"/><path class="rim" d="M2.2 20.4h19.6"/><circle class="cl" cx="12" cy="23.2" r="1.9"/><circle class="top" cx="12" cy="2.2" r="1.3"/>`;

// One voice's tokens to notes: { dia, alt, t (sixteenths from the start), dur, tie, ferm, bl, bj, force }, and the
// times of its barlines.
const TOKEN = /^([A-G])(#|b|n)?(\d):(\d+)([~;LJ!]*)$/;
export function parseVoice(str) {
  const notes = [], bars = [];
  let t = 0;
  for (const tok of String(str).trim().split(/\s+/)) {
    if (tok === "|") { bars.push(t); continue; }
    const m = tok.match(TOKEN);
    if (!m) throw new Error(`vespers: bad note ${tok}`);
    const [, letter, a, oct, dur, fl] = m;
    notes.push({ letter, dia: Number(oct) * 7 + LETTERS.indexOf(letter), alt: a === "#" ? 1 : a === "b" ? -1 : 0, t, dur: Number(dur),
      tie: fl.includes("~"), ferm: fl.includes(";"), bl: fl.includes("L"), bj: fl.includes("J"), force: fl.includes("!") });
    t += Number(dur);
  }
  return { notes, bars, end: t };
}

// The whole layout of a piece: every mark with its position and the time it is gilded. Also used by the test
// (bounding box, bar lengths).
export function layout(key, bt = BT_MIN) {
  const p = PIECES[key];
  const V = {};
  for (const v of ["S", "A", "T", "B"]) V[v] = parseVoice(p[v]);
  const end = V.S.end, bars = V.S.bars;
  for (const v of ["A", "T", "B"]) {
    if (V[v].end !== end || V[v].bars.join() !== bars.join()) throw new Error(`vespers: ${key} ${v} does not line up with S`);
  }
  // whole bars of 16 between the first and the last barline; a pickup before, the phrase's last bar cut at the fermata
  bars.forEach((b, i) => { if (i > 0 && b - bars[i - 1] !== 16) throw new Error(`vespers: ${key} bar ${i} is not 4/4`); });
  if (bars[0] > 16 || end - bars[bars.length - 1] > 16) throw new Error(`vespers: ${key} bar too long`);
  const all = [];
  for (const v of ["S", "A", "T", "B"]) V[v].notes.forEach((n, i, list) => { n.v = v; n.staff = STAFF[v]; n.up = UP[v]; n.prevTie = i > 0 && list[i - 1].tie; all.push(n); });
  // accidentals: per staff, through each bar in time order; a tied note carries its sign over
  const barOf = (t) => bars.filter((b) => b <= t).length;
  for (const staff of ["tr", "bs"]) {
    const list = all.filter((n) => n.staff === staff).sort((a, b) => a.t - b.t);
    let bar = -1, state = new Map();
    for (const n of list) {
      if (barOf(n.t) !== bar) { bar = barOf(n.t); state = new Map(); }
      const cur = state.has(n.dia) ? state.get(n.dia) : keyAlt(p.key, n.letter);
      n.acc = !n.prevTie && (n.force || cur !== n.alt) ? n.alt : null;
      if (!n.prevTie) state.set(n.dia, n.alt);
    }
    // a unison of the two voices shows its sign once
    list.forEach((n) => { if (n.acc != null && list.some((o) => o !== n && o.t === n.t && o.dia === n.dia && o.acc != null && o.v < n.v)) n.acc = null; });
  }
  // a second between the voices of a staff at one moment: the lower voice's note steps to the right of the upper's;
  // so does a unison where one head is open and the other filled
  for (const n of all) {
    if (n.v !== "A" && n.v !== "B") continue;
    const up = all.find((o) => o.v === (n.v === "A" ? "S" : "T") && o.t === n.t);
    n.shift = Boolean(up) && (Math.abs(up.dia - n.dia) === 1 || (up.dia === n.dia && (up.dur >= 8) !== (n.dur >= 8)));
  }
  const times = [...new Set(all.map((n) => n.t))].sort((a, b) => a - b);
  const barAt = new Set(bars.filter((b) => b > 0));
  const accAt = new Set(all.filter((n) => n.acc != null).map((n) => n.t)), shiftAt = new Set(all.filter((n) => n.shift).map((n) => n.t));
  // the prefix: brace, clefs, the key signature
  const keyN = Math.abs(p.key), keyStep = p.key > 0 ? 1.2 * SP : 1.08 * SP;
  const X0 = 26 + keyN * keyStep + 3;
  // spacing: a fixed room for barlines, accidentals and stepped heads, the rest shared out by length (a quarter about
  // twice a sixteenth's room, a half a little under three times)
  const ROOM = (dt) => dt ** .6, BAR_W = 7, ACC_W = 6.4, SHIFT_W = 6;
  let fixed = 0, prop = 0;
  times.forEach((t, i) => {
    fixed += 3.2; // the head's left half
    if (barAt.has(t)) fixed += BAR_W;
    if (accAt.has(t)) fixed += ACC_W;
    if (shiftAt.has(t)) fixed += SHIFT_W;
    prop += ROOM((times[i + 1] ?? end) - t);
  });
  const k = (XF - 5 - X0 - fixed) / prop;
  const xAt = new Map(), barX = [];
  let cur = X0;
  times.forEach((t, i) => {
    if (barAt.has(t)) { barX.push(cur + 2.4); cur += BAR_W; }
    if (accAt.has(t)) cur += ACC_W;
    const x = cur + 3.2;
    xAt.set(t, x);
    cur = x + (shiftAt.has(t) ? SHIFT_W : 0) + k * ROOM((times[i + 1] ?? end) - t);
  });
  for (const n of all) {
    n.x = xAt.get(n.t) + (n.shift ? SHIFT_W : 0);
    n.y = yOf(n.staff, n.dia, bt);
    const out = n.staff === "tr" ? (!n.up && n.dia < 30) : (n.up && n.dia > 26); // a stem reaching into the space between the staves
    n.sx = n.x + (n.up ? 2.95 : -2.95);
    n.tip = n.y + (n.up ? -1 : 1) * (out ? STEM_IN : STEM);
    n.when = at(n.t);
  }
  // beams: L to J in each voice (none here cross a barline); the stems meet a straight beam no steeper than 1 in 8
  const beams = [];
  for (const v of ["S", "A", "T", "B"]) {
    let g = null;
    for (const n of V[v].notes) {
      if (n.bl) g = [];
      if (g) g.push(n);
      if (n.bj && g) {
        const up = UP[v], a = g[0], z = g[g.length - 1], inner = v === "A" || v === "T", min = (g.some((m) => m.dur < 2) ? 14 : 11.5) - (inner ? 2 : 0);
        let slope = (z.tip - a.tip) / (z.sx - a.sx || 1);
        slope = Math.max(-.125, Math.min(.125, slope));
        let c = a.tip;
        for (const m of g) { const need = m.y + (up ? -min : min) - slope * (m.sx - a.sx); c = up ? Math.min(c, need) : Math.max(c, need); }
        g.forEach((m) => { m.tip = c + slope * (m.sx - a.sx); m.beamed = true; });
        beams.push({ up, g });
        g = null;
      }
    }
  }
  return { p, V, all, times, bars, barX, end, X0, xAt, beams, k, bt };
}
// The staves' distance for a piece: the nearest at which every tenor stem near an alto stem ends below it (no crossed
// stems or beams between the staves), as long as the bass and its fermata still fit in the box; else the farthest that fits.
export function pickBt(key) {
  let fit = null;
  for (let bt = BT_MIN; bt <= BT_MAX; bt++) {
    const L = layout(key, bt);
    const low = Math.max(...L.all.filter((n) => n.v === "B").map((n) => Math.max(n.tip, n.y + 3) + (n.ferm ? 2.6 + 4.6 : 0)), ...L.all.filter((n) => n.v === "B" && n.dia <= 16).map((n) => n.y + 1));
    if (low > VBH - 1) break;
    fit = L;
    const ten = L.all.filter((n) => n.v === "T"), alt = L.all.filter((n) => n.v === "A");
    if (ten.every((t) => alt.every((a) => Math.abs(t.sx - a.sx) >= 14 || t.tip - a.tip >= 1))) return L;
  }
  return fit || layout(key, BT_MIN);
}

// The card's score: staff, prefix, barlines, and one <g class="vp-n"> per mark that is gilded, with the moment it is
// gilded (--t). Returns the markup and the box it actually takes (the test checks it stays inside the frame).
export function scoreSvg(key) {
  const L = pickBt(key), { p, all, barX, beams, bt } = L;
  const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  const grow = (x0, y0, x1, y1) => { box.x0 = Math.min(box.x0, x0); box.y0 = Math.min(box.y0, y0); box.x1 = Math.max(box.x1, x1); box.y1 = Math.max(box.y1, y1); };
  let s = "";
  // staves, the system's left line, the brace, the barlines, the closing double bar
  for (const y0 of [TT, bt]) for (let i = 0; i < 5; i++) s += `<path class="vp-sl" d="M7 ${y0 + i * SP}H${XF + 3}"/>`;
  s += `<path class="vp-bar" d="M7 ${TT}V${bt + 4 * SP}"/><path class="vp-brace" d="${brace(bt)}"/>`;
  barX.forEach((x) => { s += `<path class="vp-bar" d="M${f(x)} ${TT}V${bt + 4 * SP}"/>`; });
  s += `<path class="vp-bar" d="M${XF} ${TT}V${bt + 4 * SP}"/><path class="vp-bar fin" d="M${XF + 2.6} ${TT}V${bt + 4 * SP}"/>`;
  grow(0, TT, XF + 3.5, bt + 4 * SP);
  s += clefs(bt);
  grow(9 - .2 * SP, TT - 1.75 * SP, 9 + 2.95 * SP, TT + 5.95 * SP);
  // key signature
  const keyStep = p.key > 0 ? 1.2 * SP : 1.08 * SP;
  for (const staff of ["tr", "bs"]) {
    const pos = (p.key > 0 ? SHARPS : FLATS)[staff].slice(0, Math.abs(p.key));
    pos.forEach((dia, i) => { s += `<g class="vp-key">${(p.key > 0 ? SHARP : FLAT)(26 + i * keyStep, yOf(staff, dia, bt))}</g>`; });
  }
  // the notes, a group each, gilded at its own time
  const groups = new Map(); // note -> markup
  for (const n of all) {
    let g = "";
    // ledger lines stay ink, like the staff
    const lines = [];
    if (n.staff === "tr") { for (let d = 28; d >= n.dia; d -= 2) lines.push(d); for (let d = 40; d <= n.dia; d += 2) lines.push(d); }
    else { for (let d = 16; d >= n.dia; d -= 2) lines.push(d); for (let d = 28; d <= n.dia; d += 2) lines.push(d); }
    const led = lines.map((d) => `<path class="vp-led" d="M${f(n.x - 4.6)} ${f(yOf(n.staff, d, bt))}H${f(n.x + 4.6)}"/>`).join("");
    const open = n.dur >= 8;
    const rot = `transform="rotate(-20 ${f(n.x)} ${f(n.y)})"`;
    if (open) {
      const c = Math.cos(-20 * Math.PI / 180), si = Math.sin(-20 * Math.PI / 180), ri = 2.05, rj = 1.05;
      g += `<path class="vp-hd" fill-rule="evenodd" ${rot} d="M${f(n.x - 3.15)} ${f(n.y)}a3.15 2.3 0 1 0 6.3 0a3.15 2.3 0 1 0-6.3 0zM${f(n.x - ri * c)} ${f(n.y - ri * si)}a${ri} ${rj} -20 1 0 ${f(2 * ri * c)} ${f(2 * ri * si)}a${ri} ${rj} -20 1 0 ${f(-2 * ri * c)} ${f(-2 * ri * si)}z"/>`;
    } else g += `<ellipse class="vp-hd" cx="${f(n.x)}" cy="${f(n.y)}" rx="3.15" ry="2.3" ${rot}/>`;
    grow(n.x - 4.6, n.y - 3, n.x + 4.6, n.y + 3);
    // stem, and a flag on an eighth or sixteenth without a beam
    const y1 = n.y + (n.up ? -.4 : .4);
    g += `<path class="vp-st" d="M${f(n.sx)} ${f(y1)}V${f(n.tip)}"/>`;
    grow(n.sx, Math.min(y1, n.tip), n.sx, Math.max(y1, n.tip));
    if (n.dur < 4 && !n.beamed) {
      const d = n.up ? 1 : -1;
      for (let i = 0; i < (n.dur < 2 ? 2 : 1); i++) {
        const ty = n.tip + d * i * 3.2;
        g += `<path class="vp-fl" d="M${f(n.sx)} ${f(ty)}c.4 ${f(d * 2.6)} 4.6 ${f(d * 3.6)} 3.6 ${f(d * 8.4)}c.3 ${f(d * -3.6)} -2.4 ${f(d * -4.6)} -3.6 ${f(d * -6.2)}z"/>`;
        grow(n.sx, Math.min(ty, ty + d * 8.4), n.sx + 4.4, Math.max(ty, ty + d * 8.4));
      }
    }
    // the dot of a dotted note, in the space above when the note sits on a line
    if (n.dur === 6 || n.dur === 12 || n.dur === 3) {
      const onLine = (n.dia - (n.staff === "tr" ? 30 : 18)) % 2 === 0;
      g += `<circle class="vp-dot" cx="${f(n.x + 5.6)}" cy="${f(n.y - (onLine ? HS : 0))}" r=".95"/>`;
    }
    // accidental, left of the head (a stepped head keeps its sign by the unstepped column)
    if (n.acc != null) {
      const [draw, w] = ACC[n.acc], ax = xAt(L, n) - 3.6 - w - .6;
      g += draw(ax, n.y);
      grow(ax, n.y - 1.9 * SP, ax + w, n.y + 1.3 * SP);
    }
    groups.set(n, { led, g });
  }
  // ties: on the stem side of the staff's voice — over the heads in the upper voice (S, T), under them in the lower
  // (A, B) — from the first note to the one it is tied to, gilded with the second
  const ties = [];
  for (const v of ["S", "A", "T", "B"]) {
    const ns = L.V[v].notes, over = v === "S" || v === "T";
    ns.forEach((n, i) => {
      if (!n.tie || !ns[i + 1]) return;
      const m = ns[i + 1];
      const x1 = over ? Math.max(n.x + 3.4, n.up ? n.sx + 1.2 : -Infinity) : n.x + (n.up ? 3.4 : 3.6);
      const x2 = over ? m.x - 3.4 : Math.min(m.x - 3.4, m.up ? Infinity : m.sx - 1.3);
      const y = over ? Math.min(n.y, m.y) - 3.3 : Math.max(n.y, m.y) + 3.3, h = over ? -2.6 : 2.6, k = over ? -1.1 : 1.1;
      const w = x2 - x1;
      ties.push({ when: m.when, d: `M${f(x1)} ${f(y)}C${f(x1 + w * .3)} ${f(y + h)} ${f(x2 - w * .3)} ${f(y + h)} ${f(x2)} ${f(y)}C${f(x2 - w * .3)} ${f(y + h - k)} ${f(x1 + w * .3)} ${f(y + h - k)} ${f(x1)} ${f(y)}z` });
      grow(x1, Math.min(y, y + h), x2, Math.max(y, y + h));
    });
  }
  // beams, segment by segment, each gilded with the later note; a second beam between neighbouring sixteenths
  const segs = [];
  for (const { up, g } of beams) {
    const th = 2.3 * (up ? 1 : -1);
    for (let i = 0; i + 1 < g.length; i++) {
      const a = g[i], b = g[i + 1];
      segs.push({ when: b.when, d: `M${f(a.sx - (up ? .35 : -.35))} ${f(a.tip)}L${f(b.sx + (up ? .35 : -.35))} ${f(b.tip)}L${f(b.sx + (up ? .35 : -.35))} ${f(b.tip + th)}L${f(a.sx - (up ? .35 : -.35))} ${f(a.tip + th)}z` });
      grow(Math.min(a.sx, b.sx), Math.min(a.tip, b.tip, a.tip + th, b.tip + th), Math.max(a.sx, b.sx), Math.max(a.tip, b.tip, a.tip + th, b.tip + th));
      if (a.dur < 2 && b.dur < 2) {
        const o = 3.6 * (up ? 1 : -1);
        segs.push({ when: b.when, d: `M${f(a.sx)} ${f(a.tip + o)}L${f(b.sx)} ${f(b.tip + o)}L${f(b.sx)} ${f(b.tip + o + th)}L${f(a.sx)} ${f(a.tip + o + th)}z` });
      }
    }
  }
  // fermatas: over the soprano, under the bass, at the phrase's last chord
  const fer = [];
  const sF = all.find((n) => n.v === "S" && n.ferm), bF = all.find((n) => n.v === "B" && n.ferm);
  if (sF) {
    const base = Math.min(TT - 3, sF.tip - 2.6, sF.y - 5);
    fer.push({ when: sF.when, d: `M${f(sF.x - 4.6)} ${f(base)}C${f(sF.x - 4.4)} ${f(base - 5.6)} ${f(sF.x + 4.4)} ${f(base - 5.6)} ${f(sF.x + 4.6)} ${f(base)}C${f(sF.x + 4)} ${f(base - 4.3)} ${f(sF.x - 4)} ${f(base - 4.3)} ${f(sF.x - 4.6)} ${f(base)}z`, dot: [sF.x, base - .9] });
    grow(sF.x - 4.6, base - 4.6, sF.x + 4.6, base);
  }
  if (bF) {
    const base = Math.max(bt + 4 * SP + 3, bF.tip + 2.6, bF.y + 5);
    fer.push({ when: bF.when, d: `M${f(bF.x - 4.6)} ${f(base)}C${f(bF.x - 4.4)} ${f(base + 5.6)} ${f(bF.x + 4.4)} ${f(base + 5.6)} ${f(bF.x + 4.6)} ${f(base)}C${f(bF.x + 4)} ${f(base + 4.3)} ${f(bF.x - 4)} ${f(base + 4.3)} ${f(bF.x - 4.6)} ${f(base)}z`, dot: [bF.x, base + .9] });
    grow(bF.x - 4.6, base, bF.x + 4.6, base + 4.6);
  }
  // in time order, so the ledger lines sit under every head
  for (const n of all) s += groups.get(n).led;
  const gild = (when, inner) => `<g class="vp-n" style="--t:${when}">${inner}</g>`;
  for (const n of all) s += gild(n.when, groups.get(n).g);
  for (const t of ties) s += gild(t.when, `<path class="vp-tie" d="${t.d}"/>`);
  for (const b of segs) s += gild(b.when, `<path class="vp-bm" d="${b.d}"/>`);
  for (const q of fer) s += gild(q.when, `<path class="vp-fer" d="${q.d}"/><circle class="vp-fer" cx="${f(q.dot[0])}" cy="${f(q.dot[1])}" r=".95"/>`);
  // the bell, after the closing bar, between the staves
  const bellAt = `${(START + L.end * SIXTEENTH + BELL_AFTER).toFixed(3)}s`;
  s += `<g class="vp-bell" style="--t:${bellAt}" transform="translate(${XF + 10} ${f((TT + bt + 4 * SP) / 2 - 13)}) scale(.92)">${BELL}</g>`;
  grow(XF + 10 + 2 * .92, (TT + bt + 4 * SP) / 2 - 13, XF + 10 + 22 * .92, (TT + bt + 4 * SP) / 2 - 13 + 25.1 * .92);
  return { svg: `<svg class="vp-score" viewBox="0 0 ${W} ${VBH}" width="${W}" height="${VBH}" aria-hidden="true">${s}</svg>`, box, end: L.end };
}
// The unstepped column of a note's moment (where its accidental lines up).
const xAt = (L, n) => L.xAt.get(n.t);

// ——— The card ———
// `play`: drawn ready to be played (ink; playVesper starts it); otherwise drawn as played (gold, the bell there).
export function vesperHtml(key, play = false) {
  const p = PIECES[key];
  if (!p) return "";
  const { svg } = scoreSvg(key);
  return `<section class="vp-card${play ? "" : " done"}" data-piece="${esc(key)}" aria-label="主日晚禱：〈${esc(p.zh)}〉，${esc(p.title)}，巴哈 ${esc(p.bwv)}">
    <div class="vp-head" aria-hidden="true"><span class="lbl">主日晚禱</span><span class="t">〈${esc(p.zh)}〉</span><span class="de">${esc(p.de)} · ${esc(p.bwv)}</span></div>${svg}</section>`;
}
// Play the card from the first note (also again, in place, when the app comes back to the front page). When the bell is
// in, the card is set as played, so a redraw meanwhile or later shows it so.
export function playVesper(card) {
  if (!card) return;
  card.classList.remove("go", "done");
  void card.getBoundingClientRect(); // a fresh start for the animations
  card.classList.add("go");
  const bell = card.querySelector(".vp-bell");
  if (!bell) return;
  bell.onanimationend = (e) => { // the bell's own fade-in
    if (e.target !== bell || !card.classList.contains("go")) return;
    card.classList.remove("go"); card.classList.add("done");
  };
}
// Back to ink (the app going into the background), so that coming back it does not show gold before it plays.
export function holdVesper(root) {
  root?.querySelector(".vp-card")?.classList.remove("go", "done");
}
