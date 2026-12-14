// 跨年倒蠟 (Wachsgießen; sample 甲「銅版線刻」, picked by the owner on 2026-12-14): on New Year's Eve the front page has
// a card under 今日禱告 — a little engraving of a spoon and a basin, 倒一勺蠟. Tapped, a page comes over the front page:
// the spoon over a candle, the wax melting; a finger drawn down tips it into the cold water, rings go out; the wax sets
// and steams; then what it became, engraved in an oval, with the old Austrian reading in German and a line in Chinese.
// The owner's answers (2026-12-14): the card is there all of 12-31 from the 07:30 paper, and until the front page turns
// to the 01-01 issue — later if that paper runs late, but an issue holding only the serial (written ahead, in the index
// from the evening before) turns it all the same (after midnight it can still be poured); one pour a year, kept; the
// shape follows from the year of the 12-31 paper (not the phone's clock: two phones get the same), never fetched, nothing
// through the backyard; what was poured is printed on the 12-31 stamp (stamps.js stampHtml: the shape and its German
// name, no Chinese on a stamp); the reading in German and Chinese, under Guten Rutsch ins Jahr <the year to come>.
// - Drawn with the page (app.js viewFront), at a fixed height before and after the pour (an iPhone keeps no scroll anchor).
// - The page is a <dialog> over the front page (pull.js leaves a dialog alone, so the drag down is not 下拉更新); only
//   transform and opacity move, each moving part its own layer.
// - 20 shapes, good readings only; a year's shape is SHAPES[(year - 2026) mod 20], so twenty years in a row never repeat.
//   Kept on this phone only: rm.wachs = { "2026": "vogel", … }.
import { esc, store } from "./util.js";
import { calm } from "./motion.js";

// A circle as path data (eyes, nail holes, the anchor's ring).
const O = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
// A part turned about a point, for the petals and the clover's leaves.
const T = (d, a, cx = 100, cy = 100) => ({ d, t: `rotate(${a} ${cx} ${cy})` });

// The shapes, in the order of the years from 2026. Each drawn on 200 × 200: `o` the outlines (filled, hatched, ruled
// in gold, later ones over earlier ones), `l` the engraved lines inside, `e` small solid marks (an eye). The German is
// the editors' own short line after two or more of the Austrian and German lists (oe24, stubai.at, t-online,
// familie.de, desired.de, heimwerker.de, basic-tutorials.de, wochenblatt-reporter.de, Ruhr Nachrichten, web.de); the
// Chinese is the editors' plain wish, not a translation. No shape any list reads as bad (snake, broom, cross, apple,
// dragon, pipe; nor the mushroom, the bell or the butterfly, which some lists read as a warning).
export const SHAPES = [
  { k: "vogel", de: "Ein Vogel", zh: "一隻鳥", read: "Ein Vogel bringt das Glück ins Haus.", bless: "有隻鳥會把好運叼來給你，就像每天早上送報的這隻。",
    o: ["M157 68 L179 75 L157 82 C 158 98, 153 116, 140 129 C 126 142, 104 147, 87 141 L 60 150 L 24 161 L 31 149 L 21 139 L 62 126 C 66 104, 84 85, 111 73 C 116 56, 144 49, 157 68 Z"],
    l: ["M80 113 C 96 97, 121 98, 136 116 C 120 125, 98 127, 80 113 Z", "M92 112 C 104 109, 116 111, 126 116", "M88 105 C 100 101, 112 102, 122 107",
      "M150 96 C 147 112, 139 124, 127 133", "M31 150 L 63 137", "M27 144 L 62 131", "M108 145 L 104 170 M98 172 L 112 170", "M121 142 L 120 170 M114 172 L 128 170",
      "M140 60 C 146 56, 152 58, 155 64"],
    e: [O(144, 69, 3.4)] },
  { k: "kleeblatt", de: "Ein Kleeblatt", zh: "一片四葉草", read: "Glück, und dazu gute Nachrichten.", bless: "好消息會一個接一個來，好運氣也一路跟著你。",
    o: ["M99 104 C 104 132, 113 158, 128 180 L 121 183 C 105 160, 96 134, 93 106 Z",
      ...[0, 90, 180, 270].map((a) => T("M100 98 C 84 86, 68 66, 78 49 C 86 36, 98 40, 100 51 C 102 40, 114 36, 122 49 C 132 66, 116 86, 100 98 Z", a, 100, 99))],
    l: [...[0, 90, 180, 270].map((a) => T("M100 94 L 100 56 M100 80 L 90 68 M100 80 L 110 68 M100 68 L 93 60 M100 68 L 107 60", a, 100, 99))],
    e: [O(100, 99, 3)] },
  { k: "schiff", de: "Ein Schiff", zh: "一艘帆船", read: "Eine Reise, und Rückenwind im Beruf.", bless: "這一年會有一趟好旅行，回來時工作也正好順風。",
    o: ["M99 20 L 104 20 L 104 130 L 99 130 Z", "M106 22 L 128 29 L 106 36 Z",
      "M98 42 C 76 64, 58 94, 46 122 L 98 122 Z", "M108 52 C 128 70, 146 96, 156 122 L 108 122 Z",
      "M26 128 L 176 128 C 170 142, 160 154, 148 162 L 54 162 C 42 154, 32 142, 26 128 Z"],
    l: ["M60 108 L 98 108 M70 92 L 98 92 M80 76 L 98 76 M89 60 L 98 60", "M108 108 L 148 108 M108 92 L 138 92 M108 76 L 126 76",
      "M34 140 L 168 140", "M44 151 L 158 151", ...[64, 82, 100, 118, 136].map((x) => O(x, 134, 2.4)),
      "M20 176 Q 36 168 52 176 T 84 176 T 116 176 T 148 176 T 180 176", "M40 188 Q 56 181 72 188 T 104 188 T 136 188 T 168 188"] },
  { k: "herz", de: "Ein Herz", zh: "一顆心", read: "Liebe, Nähe und viel Freude.", bless: "新的一年，愛你的人和你愛的人都在身邊，日子有說有笑。",
    o: ["M100 172 C 62 142, 22 114, 26 74 C 30 40, 68 30, 86 54 C 93 63, 98 70, 100 77 C 104 66, 112 54, 123 46 C 146 31, 178 46, 174 82 C 170 117, 136 143, 100 172 Z"],
    l: ["M42 78 C 43 60, 58 50, 74 56", "M150 112 C 140 128, 126 140, 112 151", "M160 96 C 152 116, 136 132, 118 146", "M100 160 C 96 150, 92 144, 86 138", "M132 54 C 146 50, 160 58, 162 72"] },
  { k: "anker", de: "Ein Anker", zh: "一只錨", read: "Wenn es schwer wird, ist Hilfe nah.", bless: "遇到難處的時候，幫手已經在路上了。",
    o: ["M94 46 L 106 46 L 106 170 L 94 170 Z",
      "M35 124 C 43 160, 73 183, 100 183 C 127 183, 157 160, 165 124 L 152 127 C 145 153, 123 169, 100 169 C 77 169, 55 153, 48 127 Z",
      "M26 133 L 41 106 L 57 131 Z", "M143 131 L 159 106 L 174 133 Z",
      "M64 58 C 64 54, 68 53, 72 53 L 128 53 C 132 53, 136 54, 136 58 C 136 62, 132 65, 128 65 L 72 65 C 68 65, 64 62, 64 58 Z",
      O(100, 32, 16) + O(100, 32, 7.5)],
    l: ["M100 70 L 100 164", "M58 140 C 66 156, 82 164, 100 166", "M142 140 C 134 156, 118 164, 100 166", "M72 59 L 128 59", "M118 176 C 134 170, 148 158, 156 142"] },
  { k: "krone", de: "Eine Krone", zh: "一頂王冠", read: "Reichtum und verdiente Anerkennung.", bless: "你做的事會被看見，該有的肯定和報酬都會來。",
    o: ["M40 150 L 34 72 L 54 110 L 67 54 L 85 101 L 100 42 L 115 101 L 133 54 L 146 110 L 166 72 L 160 150 Z",
      "M38 150 L 162 150 L 162 170 L 38 170 Z", O(34, 66, 7), O(67, 48, 7), O(100, 35, 8), O(133, 48, 7), O(166, 66, 7)],
    l: ["M100 54 L 100 140", "M67 64 L 72 140", "M133 64 L 128 140", "M40 84 L 50 140", "M160 84 L 150 140", "M44 156 L 156 156", "M44 164 L 156 164"],
    e: [O(70, 160, 4), O(100, 160, 5), O(130, 160, 4), O(100, 120, 5)] },
  { k: "fisch", de: "Ein Fisch", zh: "一條魚", read: "Geld fließt herein, die Kasse stimmt.", bless: "新的一年手頭寬鬆，該花的錢都花得安心。",
    o: ["M80 64 C 92 46, 114 44, 124 58 C 108 61, 94 62, 80 64 Z", "M98 134 C 104 146, 116 152, 126 150 C 120 142, 116 136, 114 128 Z",
      "M26 100 C 46 60, 118 50, 148 90 L 182 62 C 175 88, 175 112, 184 140 L 148 112 C 118 152, 50 144, 26 100 Z"],
    l: ["M60 78 C 70 90, 70 110, 60 122", "M82 82 C 88 90, 88 98, 82 104 M82 104 C 88 110, 88 118, 82 124", "M100 80 C 106 88, 106 96, 100 102 M100 102 C 106 108, 106 116, 100 122",
      "M118 84 C 124 92, 124 100, 118 106 M118 106 C 124 112, 124 120, 118 126", "M154 96 L 176 74", "M156 101 L 178 101", "M154 106 L 176 128", "M36 104 C 40 108, 46 110, 52 110"],
    e: [O(46, 92, 4)] },
  { k: "engel", de: "Ein Engel", zh: "一位天使", read: "Innerer Frieden und ein ruhiges Herz.", bless: "心裡平安，夜裡睡得好，早上醒來不慌不忙。",
    o: ["M86 90 C 62 70, 36 62, 20 74 C 32 82, 38 96, 42 112 C 56 104, 70 106, 84 116 Z",
      "M114 90 C 138 70, 164 62, 180 74 C 168 82, 162 96, 158 112 C 144 104, 130 106, 116 116 Z",
      "M100 68 C 88 70, 82 80, 80 94 L 62 172 C 84 180, 116 180, 138 172 L 120 94 C 118 80, 112 70, 100 68 Z", O(100, 54, 14)],
    l: ["M84 30 C 88 24, 112 24, 116 30 C 112 36, 88 36, 84 30 Z", "M34 80 C 50 84, 66 92, 80 104", "M40 96 C 54 98, 66 102, 78 110",
      "M166 80 C 150 84, 134 92, 120 104", "M160 96 C 146 98, 134 102, 122 110", "M92 100 L 80 168", "M108 100 L 120 168", "M100 106 L 100 174", "M88 94 C 96 98, 104 98, 112 94"] },
  { k: "hufeisen", de: "Ein Hufeisen", zh: "一枚馬蹄鐵", read: "Das Glück steht vor der Tür, auch im Beruf.", bless: "好日子就在門口，工作上的事也會一件件順下來。",
    o: ["M46 40 L 72 40 C 68 102, 78 146, 100 146 C 122 146, 132 102, 128 40 L 154 40 C 162 110, 142 172, 100 172 C 58 172, 38 110, 46 40 Z"],
    l: ["M59 44 C 54 110, 72 160, 100 160 C 128 160, 146 110, 141 44", "M46 50 L 72 50", "M128 50 L 154 50",
      O(57, 74, 3), O(58, 102, 3), O(66, 130, 3), O(143, 74, 3), O(142, 102, 3), O(134, 130, 3)] },
  { k: "baum", de: "Ein Baum", zh: "一棵樹", read: "Was man kann, wächst und gedeiht.", bless: "你會的本事，這一年又會長高一截。",
    o: ["M100 30 C 124 30, 140 46, 140 64 C 160 66, 172 84, 166 102 C 162 118, 146 126, 128 124 C 120 132, 112 134, 108 134 L 112 170 L 128 182 L 72 182 L 88 170 L 92 134 C 86 134, 78 132, 72 124 C 54 126, 38 118, 34 102 C 28 84, 40 66, 60 64 C 60 46, 76 30, 100 30 Z"],
    l: ["M100 132 L 100 98 M100 116 L 82 100 M100 108 L 120 92", "M62 66 C 68 78, 80 84, 92 80", "M138 66 C 132 80, 120 86, 108 82",
      "M72 122 C 80 110, 94 108, 102 114", "M128 122 C 122 112, 110 108, 100 112", "M96 138 L 95 172", "M104 138 L 105 172", "M78 180 L 92 170 M122 180 L 108 170"] },
  { k: "hund", de: "Ein Hund", zh: "一隻狗", read: "Treue Freunde, auf die Verlass ist.", bless: "老朋友都還在，有事一通電話就有人來。",
    o: ["M54 140 C 38 134, 28 116, 34 100 C 40 104, 44 120, 60 128 Z",
      "M118 40 C 126 30, 142 30, 150 40 L 168 52 C 176 56, 176 66, 168 68 L 150 72 C 146 82, 144 92, 144 104 L 146 168 L 156 176 L 128 176 L 128 140 C 120 152, 110 160, 98 166 L 104 176 L 64 176 C 48 172, 44 150, 52 132 C 56 112, 76 92, 100 84 C 108 72, 112 52, 118 40 Z",
      "M122 42 C 112 48, 108 62, 114 76 C 122 72, 128 60, 128 46 Z"],
    l: ["M128 78 C 136 84, 146 86, 150 82", "M96 120 C 80 124, 72 144, 82 166", "M136 110 L 137 168", "M150 176 L 150 170 M142 176 L 142 170", "M78 176 L 78 170 M90 176 L 90 170"],
    e: [O(147, 48, 3), O(170, 60, 2.6)] },
  { k: "stern", de: "Ein Stern", zh: "一顆星", read: "Hoffnung, und ein Wunsch erfüllt sich.", bless: "心裡惦記的那個願望，這一年會慢慢走近。",
    o: ["M100 20 L 121 74 L 178 76 L 133 111 L 150 168 L 100 134 L 51 169 L 67 111 L 22 77 L 79 74 Z"],
    l: ["M100 104 L 100 24", "M100 104 L 172 78", "M100 104 L 147 163", "M100 104 L 54 164", "M100 104 L 28 79",
      "M100 104 L 121 74", "M100 104 L 133 111", "M100 104 L 100 134", "M100 104 L 67 111", "M100 104 L 79 74"] },
  { k: "schwein", de: "Ein Schwein", zh: "一隻小豬", read: "Wohlstand, und Glück im Spiel.", bless: "荷包會鼓起來，偶爾抽個獎也可能輪到你。",
    o: ["M40 108 C 40 80, 70 64, 108 64 C 132 64, 150 72, 160 86 L 176 88 C 182 92, 182 106, 176 110 L 162 112 C 158 124, 150 132, 142 136 L 142 160 L 128 160 L 126 140 C 108 144, 90 144, 76 140 L 74 160 L 60 160 L 58 134 C 46 128, 40 118, 40 108 Z",
      "M130 70 L 140 48 L 152 78 Z"],
    l: ["M41 100 C 29 98, 26 86, 34 84 C 42 82, 41 94, 31 95", "M168 90 L 168 108", "M70 132 C 90 138, 112 138, 130 132", "M134 76 L 140 58"],
    e: [O(150, 90, 3), O(174, 96, 2), O(174, 103, 2)] },
  { k: "blume", de: "Eine Blume", zh: "一朵花", read: "Neue Bekanntschaften, die zu Freunden werden.", bless: "新的一年會認識新朋友，其中幾個會留很久。",
    o: ["M97 100 C 95 132, 97 160, 93 186 L 101 186 C 105 160, 104 132, 103 100 Z", "M97 150 C 80 136, 62 138, 54 150 C 68 162, 86 160, 97 150 Z",
      ...[0, 72, 144, 216, 288].map((a) => T("M100 82 C 86 66, 86 42, 100 30 C 114 42, 114 66, 100 82 Z", a, 100, 84)), O(100, 84, 10)],
    l: ["M95 151 C 82 149, 70 150, 60 151", ...[0, 72, 144, 216, 288].map((a) => T("M100 72 L 100 42", a, 100, 84))],
    e: [O(100, 84, 3), O(94, 80, 1.6), O(106, 80, 1.6), O(97, 90, 1.6), O(104, 90, 1.6)] },
  { k: "adler", de: "Ein Adler", zh: "一隻老鷹", read: "Im Beruf geht es aufwärts.", bless: "工作上會往上走一步，看得更遠，也做得更順手。",
    o: ["M92 146 L 78 178 L 100 170 L 122 178 L 108 146 Z",
      "M88 88 C 70 70, 46 52, 22 48 C 28 58, 26 66, 34 72 C 28 78, 30 86, 40 90 C 34 96, 38 104, 48 106 C 44 112, 50 120, 62 118 C 70 116, 80 110, 86 106 Z",
      "M112 88 C 130 70, 154 52, 178 48 C 172 58, 174 66, 166 72 C 172 78, 170 86, 160 90 C 166 96, 162 104, 152 106 C 156 112, 150 120, 138 118 C 130 116, 120 110, 114 106 Z",
      "M90 132 L 76 152 L 85 152 L 95 140 Z", "M110 132 L 124 152 L 115 152 L 105 140 Z",
      "M100 70 C 112 74, 116 92, 114 112 C 112 132, 106 146, 100 152 C 94 146, 88 132, 86 112 C 84 92, 88 74, 100 70 Z",
      "M98 74 C 96 58, 104 46, 116 46 C 126 46, 134 51, 139 57 C 144 62, 144 69, 137 71 L 135 65 C 128 70, 116 74, 106 78 Z"],
    l: ["M40 60 C 58 70, 72 82, 84 96", "M36 78 C 54 84, 70 92, 84 102", "M48 98 C 60 100, 72 104, 84 108",
      "M160 60 C 142 70, 128 82, 116 96", "M164 78 C 146 84, 130 92, 116 102", "M152 98 C 140 100, 128 104, 116 108",
      "M93 98 L 100 104 L 107 98", "M93 110 L 100 116 L 107 110", "M93 122 L 100 128 L 107 122", "M100 154 L 100 170"],
    e: [O(119, 55, 2.4)] },
  { k: "kugel", de: "Eine Kugel", zh: "一顆球", read: "Das Glück kommt ins Rollen.", bless: "好運已經開始滾了，不一定馬上到，但會一路滾到你腳邊。",
    o: [O(100, 100, 62)],
    l: ["M52 138 C 80 166, 132 164, 158 122", "M66 150 C 96 166, 136 154, 154 132", "M84 158 C 110 164, 136 152, 150 140",
      "M62 70 C 70 58, 84 50, 96 48", "M66 82 C 72 72, 80 66, 88 62", "M48 178 C 76 186, 124 186, 152 178"] },
  { k: "flasche", de: "Eine Flasche", zh: "一個瓶子", read: "Gesellige Abende, viel zu lachen.", bless: "新的一年常有好酒、好朋友，熱熱鬧鬧。",
    o: ["M88 26 L 112 26 L 112 56 C 112 70, 136 78, 136 106 L 136 172 C 136 180, 130 186, 122 186 L 78 186 C 70 186, 64 180, 64 172 L 64 106 C 64 78, 88 70, 88 56 Z",
      "M90 14 L 110 14 L 112 28 L 88 28 Z"],
    l: ["M88 38 L 112 38", "M88 44 L 112 44", "M66 118 L 134 118", "M66 154 L 134 154", "M80 130 L 120 130 M86 140 L 114 140", "M74 104 C 74 92, 80 84, 88 80", "M73 166 L 73 160"] },
  { k: "elefant", de: "Ein Elefant", zh: "一頭大象", read: "Viel Kraft und ein langer Atem.", bless: "再長的路你都走得完，有耐心，也有力氣。",
    o: ["M40 100 C 40 70, 70 54, 104 56 C 120 50, 146 50, 158 64 C 168 76, 170 92, 166 106 C 164 122, 168 140, 176 150 C 180 156, 176 162, 170 160 C 160 150, 152 132, 150 118 L 146 120 C 144 128, 140 132, 136 134 L 136 168 L 118 168 L 116 140 C 102 144, 86 144, 72 140 L 70 168 L 52 168 L 50 132 C 42 124, 40 112, 40 100 Z",
      "M118 64 C 104 70, 100 92, 108 112 C 120 116, 134 108, 138 92 C 140 78, 132 66, 118 64 Z", "M150 116 C 156 126, 166 130, 176 128 C 168 124, 160 120, 154 112 Z"],
    l: ["M42 96 C 34 104, 32 116, 34 124", "M164 118 L 170 116", "M166 128 L 172 127", "M169 138 L 175 138", "M114 78 C 112 88, 114 98, 118 106", "M60 140 L 60 166", "M126 142 L 126 166"],
    e: [O(152, 80, 2.8)] },
  { k: "ei", de: "Ein Ei", zh: "一顆蛋", read: "Neues Leben, die Familie wächst.", bless: "家族裡有新生命要來，團圓照上會多一張小臉。",
    o: ["M100 28 C 136 28, 160 88, 160 122 C 160 156, 134 176, 100 176 C 66 176, 40 156, 40 122 C 40 88, 64 28, 100 28 Z"],
    l: ["M146 110 C 150 132, 142 154, 122 164", "M136 124 C 138 140, 132 154, 118 160", "M64 70 C 70 56, 80 46, 90 42", "M60 186 C 84 192, 116 192, 140 186"] },
  { k: "ring", de: "Ein Ring", zh: "一枚戒指", read: "Bald gibt es eine Hochzeit.", bless: "這一年會收到喜帖，身邊有人要成家了。",
    o: ["M42 124 C 42 92, 68 72, 100 72 C 132 72, 158 92, 158 124 C 158 156, 132 178, 100 178 C 68 178, 42 156, 42 124 Z M56 126 C 56 150, 76 166, 100 166 C 124 166, 144 150, 144 126 C 144 102, 124 86, 100 86 C 76 86, 56 102, 56 126 Z",
      "M86 66 L 114 66 L 110 80 L 90 80 Z", "M100 30 L 122 50 L 100 70 L 78 50 Z"],
    l: ["M78 50 L 122 50", "M100 30 L 91 50 L 100 70 L 109 50 Z", "M50 112 C 56 96, 70 84, 86 80", "M150 140 C 144 156, 130 168, 112 172"] },
];
const BY = new Map(SHAPES.map((s) => [s.k, s]));
const FIRST = 2026; // the first New Year of the paper: SHAPES[0]
// The year's shape: the year of the 12-31 paper, never the phone's.
export const shapeFor = (year) => SHAPES[(((Number(year) - FIRST) % SHAPES.length) + SHAPES.length) % SHAPES.length];

// What was poured, kept on this phone (rm.wachs: the year of the 12-31 paper → the shape's key).
const kept = () => { const v = store.get("wachs", {}); return v && typeof v === "object" ? v : {}; };
export const pouredOf = (year) => BY.get(kept()[String(year)]) || null;

// The card is there while the front page carries a 12-31 paper: from its 07:30 until the front page turns to the 01-01
// issue — later if that paper runs late, but an issue holding only the serial (written ahead, in the index from the
// evening before) is the front page from 07:30 all the same (app.js publishedIssues goes by the date alone), and the card
// goes. By the issue alone, never by the phone's clock. `frontDate`: the date of the issue on the front page (app.js
// viewFront). Returns the year of the 12-31 paper, or 0.
export function wachsYear(frontDate) {
  return /^\d{4}-12-31$/.test(frontDate || "") ? Number(frontDate.slice(0, 4)) : 0;
}

// ——— The engravings ———
let uid = 0;
// The patterns of one picture: the hatching inside a shape and the closer cross-hatching of its shadow (ids of its own:
// a picture drawn twice on a page must not borrow the other's).
const hatch = (u, step = 4.4) => `<pattern id="${u}a" patternUnits="userSpaceOnUse" width="${step}" height="${step}" patternTransform="rotate(38)"><path class="wx-h" d="M0 -1V${step + 1}"/></pattern>`
  + `<pattern id="${u}b" patternUnits="userSpaceOnUse" width="${(step * .7).toFixed(2)}" height="${(step * .7).toFixed(2)}" patternTransform="rotate(-42)"><path class="wx-h2" d="M0 -1V${(step * .7 + 1).toFixed(2)}"/></pattern>`;
const part = (p, attrs) => (typeof p === "string" ? `<path d="${p}"${attrs}/>` : `<path d="${p.d}" transform="${p.t}"${attrs}/>`);
// A shape as a group on its 200 × 200: the shadow cross-hatched a little down and right, each outline on paper and
// hatched, the engraved lines, the marks. `seal`: for the stamp, solid ink with the lines cut in paper, no hatching.
export function shapeArt(sh, u, { seal = false } = {}) {
  const o = sh.o || [], ev = ` fill-rule="evenodd"`;
  let s = seal ? "" : `<g transform="translate(6 7)">${o.map((p) => part(p, ` fill="url(#${u}b)"${ev}`)).join("")}</g>`;
  for (const p of o) s += part(p, ` class="wx-o"${ev}`) + (seal ? "" : part(p, ` fill="url(#${u}a)"${ev}`));
  s += (sh.l || []).map((p) => part(p, ` class="wx-d"`)).join("") + (sh.e || []).map((p) => part(p, ` class="wx-e"`)).join("");
  return s;
}
// A shape in an <svg> of its own, at `size` in a box `box` wide and high, where it sits at x, y.
function shapeSvg(sh, { cls = "", box = "0 0 200 200", x = 0, y = 0, size = 200, step = 4.4 } = {}) {
  const u = `wx${++uid}`;
  return `<svg class="wx-svg ${cls}" viewBox="${box}" aria-hidden="true"><defs>${hatch(u, step)}</defs><g transform="translate(${x} ${y}) scale(${size / 200})">${shapeArt(sh, u)}</g></svg>`;
}

// The card's little picture: a basin of water, a spoon tipping a thread of wax into it.
function vignette() {
  const u = `wx${++uid}`;
  return `<svg class="wx-svg wx-vig" viewBox="0 0 92 70" aria-hidden="true"><defs><pattern id="${u}w" patternUnits="userSpaceOnUse" width="10" height="4"><path class="wx-s" fill="none" stroke-width=".6" d="M0 2Q2.5 1 5 2T10 2"/></pattern><pattern id="${u}h" patternUnits="userSpaceOnUse" width="4" height="4" patternTransform="rotate(84)"><path class="wx-h" d="M0 -1V5"/></pattern></defs>
    <path class="wx-s" fill="url(#${u}h)" stroke-width="1" d="M8 40 C 10 58, 28 66, 46 66 C 64 66, 82 58, 84 40"/><ellipse class="wx-s wx-p" stroke-width="1" cx="46" cy="40" rx="38" ry="11"/><ellipse class="wx-s" fill="url(#${u}w)" stroke-width=".6" cx="46" cy="41.5" rx="33" ry="8"/>
    <g transform="translate(40 14) rotate(-28)"><path class="wx-s wx-p" stroke-width=".8" d="M10 -1 L 50 -4 L 50 -1.5 L 10 1.5 Z"/><ellipse class="wx-s wx-p" stroke-width="1" cx="0" cy="0" rx="11" ry="5"/></g>
    <path class="wx-s" fill="none" stroke-width="1.6" stroke-linecap="round" d="M33 22 C 31 28, 34 34, 34 40"/><ellipse class="wx-s" fill="none" stroke-width=".6" cx="34" cy="41.5" rx="9" ry="2.4"/></svg>`;
}
// After the pour: what came out, in a small oval.
const gotVig = (sh) => `<span class="wx-got"><svg class="wx-svg wx-oval" viewBox="0 0 92 70" aria-hidden="true"><ellipse class="wx-s wx-p" stroke-width="1" cx="46" cy="35" rx="30" ry="32"/><ellipse class="wx-s" fill="none" stroke-width=".5" cx="46" cy="35" rx="27" ry="29"/></svg>${shapeSvg(sh, { cls: "wx-gs", step: 8 })}</span>`;

function entryInner(y) {
  const got = pouredOf(y);
  return got
    ? `${gotVig(got)}<span class="wx-tx"><span class="k">WACHSGIESSEN · SILVESTER</span><span class="h">倒出了${esc(got.zh)}</span><span class="s"><i>${esc(got.de)}</i>・看結果</span></span><span class="ar" aria-hidden="true">›</span>`
    : `${vignette()}<span class="wx-tx"><span class="k">WACHSGIESSEN · SILVESTER</span><span class="h">倒一勺蠟，看明年的樣子</span><span class="s">一年一次，元旦那期出刊前都能倒</span></span><span class="ar" aria-hidden="true">›</span>`;
}
// The card under 今日禱告 (app.js viewFront: the front page only, not an archive issue); "" on any other day — no gap.
export function wachsHtml(issue) {
  const y = wachsYear(issue?.date);
  return y ? `<button type="button" class="wx-entry${pouredOf(y) ? " got" : ""}" data-wx="${y}" aria-haspopup="dialog">${entryInner(y)}</button>` : "";
}

// ——— The page: the pour, then what came of it ———
// The scene is a stack of layers on one 362 × 440 grid, each its own <svg>, so that each moves alone (style.css .wx-ly:
// transform and opacity only). The spoon starts with its bowl at 74, 316 over the candle and goes to 214, 150 over the
// basin; the wax enters the water at 194, 258.
function sceneHtml(sh) {
  const u = `wx${++uid}`, ly = (cls, body, defs = "") => `<svg class="wx-svg wx-ly ${cls}" viewBox="0 0 362 440" aria-hidden="true">${defs ? `<defs>${defs}</defs>` : ""}${body}</svg>`;
  let floor = "";
  for (let t = 0; t < 21; t++) floor += `M${14 + t * 16} 422 L${30 + t * 16} 334 `;
  const base = ly("wx-base", `<rect class="wx-s" fill="none" stroke-width="1.2" x="6" y="6" width="350" height="428"/><rect class="wx-s" fill="none" stroke-width=".6" x="11" y="11" width="340" height="418"/>
    <path class="wx-s" stroke-width=".6" opacity=".6" d="M14 330 L348 330"/><path class="wx-s" stroke-width=".5" opacity=".35" d="${floor}"/>
    <path class="wx-s" fill="url(#${u}k)" stroke-width="1.4" d="M46 250 C 52 330, 120 372, 196 372 C 272 372, 340 330, 346 250"/>
    <ellipse class="wx-s wx-p" stroke-width="1.3" cx="196" cy="250" rx="150" ry="44"/><ellipse class="wx-s" fill="url(#${u}w)" stroke-width=".9" cx="196" cy="256" rx="136" ry="36"/>`,
  `<pattern id="${u}w" patternUnits="userSpaceOnUse" width="12" height="5"><path class="wx-s" fill="none" stroke-width=".7" opacity=".8" d="M0 2.5 Q3 1.2 6 2.5 T12 2.5"/></pattern>`
    + `<pattern id="${u}k" patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(84)"><path class="wx-h" d="M0 -1V6"/></pattern>`);
  const candle = ly("wx-candle", `<path class="wx-s" fill="url(#${u}c)" stroke-width="1.2" d="M40 372 L 40 394 C 40 400, 100 400, 100 394 L 100 372"/><ellipse class="wx-s wx-p" stroke-width="1.3" cx="70" cy="372" rx="30" ry="8"/><path class="wx-s" stroke-width="1.2" d="M70 372 L 70 366"/>`,
    `<pattern id="${u}c" patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(84)"><path class="wx-h" d="M0 -1V6"/></pattern>`);
  const flame = ly("wx-flame", `<path class="wx-s wx-p" stroke-width="1.3" d="M70 368 C 60 356, 64 342, 70 330 C 76 342, 80 356, 70 368 Z"/><path class="wx-s" fill="none" stroke-width="1.1" d="M70 364 C 66 356, 67 348, 70 342 C 73 348, 74 356, 70 364 Z"/>`);
  const glow = ly("wx-glow", `<path class="wx-s" fill="none" stroke-width=".9" stroke-linecap="round" d="M52 346 L 44 342 M88 346 L 96 342 M56 334 L 50 326 M84 334 L 90 326"/>`);
  const heat = ly("wx-heat", `<path class="wx-s" fill="none" stroke-width="1" stroke-linecap="round" d="M62 298 c -4 -5, 4 -9, 0 -15 M76 296 c -4 -5, 4 -9, 0 -15 M90 298 c -4 -5, 4 -9, 0 -15"/>`);
  const spoon = `<div class="wx-spoon">${ly("wx-sp", `<path class="wx-s wx-p" stroke-width="1.2" d="M96 314 L 242 306 L 242 312 L 96 320 Z"/><ellipse class="wx-s wx-p" stroke-width="1.4" cx="74" cy="316" rx="28" ry="12"/><path class="wx-s" fill="none" stroke-width="1.3" d="M50 318 C 60 326, 88 326, 98 318"/>`)}
    ${ly("wx-solid", `<path class="wx-s" fill="url(#${u}s)" stroke-width="1" d="M58 314 C 60 307, 69 305, 75 307 C 83 304, 91 308, 90 313 C 88 318, 63 319, 58 314 Z"/>`,
      `<pattern id="${u}s" patternUnits="userSpaceOnUse" width="3" height="3" patternTransform="rotate(38)"><path class="wx-h2" d="M0 -1V4"/></pattern>`)}
    ${ly("wx-melt", `<ellipse class="wx-s wx-p" stroke-width=".9" cx="74" cy="315" rx="21" ry="6.5"/><path class="wx-s" fill="none" stroke-width=".7" d="M60 314 Q 66 312 72 314 T 84 314 M64 317.5 Q 70 315.5 76 317.5 T 86 317.5"/><path class="wx-s" fill="none" stroke-width="1.2" stroke-linecap="round" d="M66 312 L 72 311"/>`)}</div>`;
  const stream = ly("wx-stream", `<path class="wx-s" fill="none" stroke-width="5" stroke-linecap="round" d="M191 166 C 186 196, 192 222, 194 254"/><path class="wx-ps" stroke-width="2.4" stroke-linecap="round" d="M191 166 C 186 196, 192 222, 194 254"/>`);
  const drops = ly("wx-drops", `<g class="wx-s wx-p" stroke-width="1.2"><circle cx="176" cy="240" r="2.4"/><circle cx="214" cy="236" r="2"/><circle cx="206" cy="226" r="1.5"/><circle cx="183" cy="230" r="1.4"/></g>`);
  const ring = (i) => ly(`wx-ring r${i}`, `<ellipse class="wx-s" fill="none" stroke-width="1.6" cx="194" cy="258" rx="74" ry="19"/>`);
  const wax = ly("wx-wax", `<g transform="translate(152 196) scale(.44)">${shapeArt(sh, `${u}x`)}</g>`, hatch(`${u}x`, 6));
  const steam = (i, d) => ly(`wx-steam s${i}`, `<path class="wx-s" fill="none" stroke-width="1.3" stroke-linecap="round" d="${d}"/>`);
  return `<div class="wx-stage">${base}${candle}${glow}${flame}${heat}${spoon}${ring(1)}${ring(2)}${ring(3)}${stream}${drops}${wax}
    ${steam(1, "M168 210 C 160 196, 176 186, 168 170")}${steam(2, "M196 204 C 188 188, 204 178, 196 158")}${steam(3, "M224 210 C 216 196, 232 186, 224 170")}</div>`;
}
// What it became: the shape in an oval with four studs, its German name and Chinese, the reading, the wish.
function resultHtml(y, sh) {
  const u = `wx${++uid}`;
  let studs = "";
  for (let t = 0; t < 4; t++) {
    const a = t * Math.PI / 2, cx = +(150 + 138 * Math.cos(a)).toFixed(1), cy = +(115 + 104 * Math.sin(a)).toFixed(1);
    studs += `<path class="wx-s wx-p" stroke-width="1" d="M${cx} ${cy - 5} L${cx + 5} ${cy} L${cx} ${cy + 5} L${cx - 5} ${cy} Z"/>`;
  }
  return `<div class="wx-res"><p class="wx-kick">Guten Rutsch ins Jahr ${y + 1}</p>
    <svg class="wx-svg wx-art" viewBox="0 0 300 230" aria-hidden="true"><defs>${hatch(u)}</defs><ellipse class="wx-s" fill="none" stroke-width="1.3" cx="150" cy="115" rx="138" ry="104"/><ellipse class="wx-s" fill="none" stroke-width=".6" cx="150" cy="115" rx="131" ry="97"/>${studs}<g transform="translate(72 38) scale(.78)">${shapeArt(sh, u)}</g></svg>
    <h2 class="wx-name"><span class="de">${esc(sh.de)}</span><span class="zh">${esc(sh.zh)}</span></h2>
    <p class="wx-read" lang="de">„${esc(sh.read)}“</p><i class="wx-rule" aria-hidden="true"></i><p class="wx-bless">${esc(sh.bless)}</p></div>`;
}
const CAP = { melt: ["先在燭火上，把湯匙裡的蠟化開", "等蠟全化成水"], ready: ["手指往下一拖，一口氣倒進冷水", "Wachs ins Wasser"], set: ["嘶的一聲，蠟在水裡凝住了", "看它變成了什麼"] };
CAP.pour = CAP.ready;
const STEP = { melt: "1 / 3", ready: "2 / 3", pour: "2 / 3", set: "3 / 3", done: "" };
const MELT = 3600, POUR = 1600, SET = 2800; // ms: the wax melting, pouring, setting
const GLIDE = 1000; // ms: the spoon's way from the candle to over the basin once the wax is ready (style.css .wx-spoon, 1s)
const SPOON = "translate(38.674%, -37.727%)"; // from over the candle to over the basin, in the stage's own size (style.css .wx-spoon)

let open = null; // the page on screen
function setState(S, st) {
  S.d.dataset.st = st;
  S.st = st;
  words(S, st === "ready" && !S.there ? "melt" : st); // 「2 / 3」and「手指往下一拖」only once the spoon is over the basin
}
// The step and the words under the scene, together: the first set at once, then the old words fade and the new ones
// come with their step (style.css .wx-caps). The result has neither.
function words(S, k) {
  const cap = CAP[k], n = S.d.querySelector(".wx-top .n");
  if (!cap) { n.textContent = STEP[k]; return; }
  if (cap === S.cap) return;
  const el = S.d.querySelector(".wx-caps"), first = !S.cap;
  const put = () => { n.textContent = STEP[k]; el.children[0].textContent = cap[0]; el.children[1].textContent = cap[1]; };
  S.cap = cap;
  if (first) { put(); return; }
  el.classList.add("swap");
  S.later(250, () => { put(); el.classList.remove("swap"); });
}
// The pour itself: kept at once (closed now, it is still poured), then the wax runs, sets, and the page shows the result.
// Under ?preview (S.dry) it plays the same but keeps nothing: the year's one pour is not spent, no stamp is printed.
const keep = (S) => { if (!S.dry) store.set("wachs", { ...kept(), [String(S.y)]: S.sh.k }); };
function pour(S) {
  if (S.st !== "ready") return;
  S.d.classList.remove("drag");
  S.spoon.style.transform = "";
  keep(S);
  setState(S, "pour");
  S.later(POUR, () => setState(S, "set"));
  S.later(POUR + SET, () => setState(S, "done"));
}
// The card on the front page, put right after a pour (in place, at its fixed height); the front page may have been drawn
// again meanwhile (refreshFront), so it is looked up afresh.
function refreshCard(y) {
  const b = document.querySelector(`.wx-entry[data-wx="${y}"]`);
  if (!b || !pouredOf(y) || b.classList.contains("got")) return;
  b.classList.add("got");
  b.innerHTML = entryInner(y);
}
function openPage(y, dry) {
  if (open || !y) return;
  const got = pouredOf(y), sh = got || shapeFor(y), d = document.createElement("dialog");
  d.className = "wx-dlg";
  d.setAttribute("aria-label", "跨年倒蠟");
  d.innerHTML = `<div class="wx-top"><button type="button" class="x" data-close>收起</button><span class="t">WACHSGIESSEN</span><span class="n"></span></div>
    <div class="wx-fold"><div class="wx-body">${sceneHtml(sh)}<div class="wx-caps" aria-live="polite"><p class="wx-cap"></p><p class="wx-sub"></p></div></div>${resultHtml(y, sh)}</div>`;
  document.body.append(d);
  const timers = [];
  const S = { d, y, sh, dry, st: "", spoon: d.querySelector(".wx-spoon"), later: (ms, f) => timers.push(setTimeout(f, ms)), there: false, cap: null, id: null, y0: null, p: 0 };
  open = S;
  const shut = () => {
    if (!d.open || d.classList.contains("out")) return;
    d.classList.add("out"); // fades (style.css .wx-dlg.out), then goes
    setTimeout(() => d.open && d.close(), calm() ? 0 : 220);
  };
  d.addEventListener("cancel", (e) => { e.preventDefault(); shut(); });
  d.querySelector("[data-close]").addEventListener("click", shut);
  d.addEventListener("close", () => { timers.forEach(clearTimeout); d.remove(); if (open === S) open = null; refreshCard(y); });
  // A finger drawn down anywhere on the scene tips the spoon as far as it goes; past the bottom (or let go past half
  // way) the wax goes in, else the spoon comes back. A finger already down while the wax melts is held, and its drag
  // starts where it is at its first move once the spoon is over the basin (S.there: earlier, .drag would cut its way
  // short and it would jump). Only the first finger down counts: a second one neither moves the start nor ends the drag.
  const body = d.querySelector(".wx-body");
  const start = (e) => { S.y0 = e.clientY; S.p = 0; d.classList.add("drag"); };
  body.addEventListener("pointerdown", (e) => {
    if (S.id != null || (S.st !== "melt" && S.st !== "ready")) return;
    S.id = e.pointerId; S.y0 = null;
    try { body.setPointerCapture(e.pointerId); } catch { /* a pointer the page does not own */ }
    if (S.st === "ready" && S.there) start(e);
  });
  body.addEventListener("pointermove", (e) => {
    if (e.pointerId !== S.id || S.st !== "ready") return;
    if (S.y0 == null) { if (S.there) start(e); return; }
    S.p = Math.max(0, Math.min(1, (e.clientY - S.y0) / 130));
    S.spoon.style.transform = `${SPOON} rotate(${(-8 - 26 * S.p).toFixed(2)}deg)`;
    if (S.p >= 1) { S.y0 = null; pour(S); }
  });
  const up = (e) => {
    if (e.pointerId !== S.id) return;
    S.id = null;
    if (S.y0 == null) return;
    S.y0 = null;
    if (S.p >= .5 && e.type === "pointerup") { pour(S); return; } // a gesture the phone took over (pointercancel) pours nothing
    d.classList.remove("drag");
    S.spoon.style.transform = "";
  };
  body.addEventListener("pointerup", up);
  body.addEventListener("pointercancel", up);
  d.showModal();
  if (got) setState(S, "done");
  else if (calm()) { keep(S); setState(S, "done"); } // no motion asked for: the tap pours, the result at once
  else { setState(S, "melt"); S.later(MELT, () => setState(S, "ready")); S.later(MELT + GLIDE, () => { S.there = true; if (S.st === "ready") words(S, "ready"); }); }
}
// app.js viewFront: the card's tap; `dry` under ?preview (nothing kept).
export function wireWachs(root, dry = false) {
  const b = root?.querySelector(".wx-entry");
  if (b) b.addEventListener("click", () => openPage(Number(b.dataset.wx), dry));
}
// app.js route: the page does not outlive the front page it was opened from.
export function closeWachs() {
  if (open?.d.open) open.d.close();
}

// stamps.js stampHtml: the 12-31 stamp, once the wax was poured on this phone — the shape on a small oval pressed on the
// picture's corner and its German name (Latin letters only, as on every stamp). null on any other day, or before a pour.
export function wachsMark(date) {
  if (!/^\d{4}-12-31$/.test(date || "")) return null;
  const sh = pouredOf(date.slice(0, 4));
  if (!sh) return null;
  return { de: sh.de, seal: `<span class="wx-seal" aria-hidden="true"><svg class="wx-svg" viewBox="0 0 200 220"><ellipse class="wx-p" cx="100" cy="110" rx="99" ry="109"/><ellipse class="wx-s" fill="none" stroke-width="7" cx="100" cy="110" rx="88" ry="98"/><ellipse class="wx-s" fill="none" stroke-width="2.5" cx="100" cy="110" rx="76" ry="86"/><g transform="translate(37 47) scale(.63)">${shapeArt(sh, "", { seal: true })}</g></svg></span>` };
}
