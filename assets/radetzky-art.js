// 新年拍手的插畫（radetzky.js；規格 12-14 甲「金色大廳」）：從觀眾席看維也納音樂協會的金色大廳——上面是格子天花板
// 和吊燈，兩側牆上金色的女像柱和窗、一圈包廂欄杆，正面是管風琴，台上坐滿樂團，台口一排花，指揮站在花後面，最下面是
// 前排觀眾的後腦勺。
// 銅版線刻：每一塊都是一組平行的刻線，線寬跟著明暗變（亮處細、斷，暗處粗），最暗處再交叉一組；墨線勾邊；底下鋪一層
// 淡淡的金褐淡彩。照 cat.js 的作法用程式刻，不用網底圖樣，也不載任何圖檔。墨色和紙色是這幅畫自己的（一張印在紙上的
// 版畫），夜間也一樣，跟郵票一樣不跟著主題換。
// 分三層疊在同一個框裡（.rz-stage）：大廳（底）、指揮（中）、花和前排觀眾（上，蓋住指揮的腿）。指揮分背影、會打拍子的
// 右臂、正面、會點頭的頭四張，座標系都一樣，疊滿整個指揮框；轉身點頭只動這幾張的 transform 和 opacity。
// 每一張刻好就交給 <img>（blob 網址，這一次打開 app 只刻一次）：一張畫上千條刻線，放成 <img> 首頁不多一堆節點，
// 指揮動的時候大廳也不重畫；首頁入口卡和拍手畫面共用同一份。

const INK = "#3B2513"; // 刻線的墨：深金褐
const PAPER = "#F3E7CB"; // 紙
const f = (v) => Math.round(v * 10) / 10;
const pt = ([x, y]) => `${f(x)} ${f(y)}`;
const poly = (ps) => `M${ps.map(pt).join("L")}Z`;
const ell = (cx, cy, rx, ry) => `M${f(cx - rx)} ${f(cy)}a${f(rx)} ${f(ry)} 0 1 0 ${f(2 * rx)} 0a${f(rx)} ${f(ry)} 0 1 0 ${f(-2 * rx)} 0Z`;
function rand(seed) { let s = seed >>> 0 || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
function inPoly(ps) {
  return (x, y) => {
    let c = false;
    for (let i = 0, j = ps.length - 1; i < ps.length; j = i++) {
      const [xi, yi] = ps[i], [xj, yj] = ps[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
}
const inEll = (cx, cy, rx, ry) => (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.15;
const bboxOf = (ps) => { const xs = ps.map((p) => p[0]), ys = ps.map((p) => p[1]); const x = Math.min(...xs), y = Math.min(...ys); return [x, y, Math.max(...xs) - x, Math.max(...ys) - y]; };
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// 一組刻線：box 裡、角度 ang 的平行線，間距 gap。每條線切成 piece 長的小段，各段照 tone(x, y)（0 亮到 1 暗）定線寬
// （分 5 級），太亮的段落空掉（線斷開，像刻刀抬起來）。bow 讓線中間鼓起來（順著圓的東西刻）。inside 是粗略的範圍
// 判斷：範圍外的小段不輸出（clip 也會切掉，只是省字）。回傳 Map(線寬 → path d)。
function cut({ box, ang = 0, gap = 1.7, tone, bow = 0, piece = 13, wmin = .17, wmax = .95, floor = .08, inside = null, wob = .12, seed = 7 }) {
  const [bx, by, bw, bh] = box, a = (ang * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux;
  const cs = [[bx, by], [bx + bw, by], [bx, by + bh], [bx + bw, by + bh]];
  const on = cs.map(([x, y]) => x * nx + y * ny), ou = cs.map(([x, y]) => x * ux + y * uy);
  const o0 = Math.min(...on), o1 = Math.max(...on), u0 = Math.min(...ou), u1 = Math.max(...ou), span = u1 - u0 || 1;
  const out = new Map(), R = rand(seed), steps = Math.max(1, Math.ceil(span / piece));
  // 同一線寬連著的小段併成一筆：直線只留頭尾，弧線每段留一點
  const flush = (w, pts) => { if (w !== null && pts.length > 1) out.set(w, (out.get(w) || "") + `M${pts.map(pt).join("L")}`); };
  for (let o = o0 + gap * (.3 + .4 * R()); o < o1; o += gap * (1 + (R() - .5) * wob)) {
    let runW = null, pts = [];
    const at = (k) => { const u = u0 + (span * k) / steps, s = (u - u0) / span, d = o + bow * 4 * s * (1 - s); return [nx * d + ux * u, ny * d + uy * u]; };
    let p0 = at(0);
    for (let k = 1; k <= steps; k++) {
      const p1 = at(k), mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2;
      let w = null;
      if (mx >= bx - 1 && mx <= bx + bw + 1 && my >= by - 1 && my <= by + bh + 1 && (!inside || inside(mx, my))) {
        const t = clamp(tone(mx, my));
        if (t >= floor) w = f(wmin + (wmax - wmin) * Math.round(((t - floor) / (1 - floor)) ** .85 * 4) / 4);
      }
      if (w !== null && w === runW) { if (bow) pts.push(p1); else pts[pts.length - 1] = p1; }
      else { flush(runW, pts); runW = w; pts = w === null ? [] : [p0, p1]; }
      p0 = p1;
    }
    flush(runW, pts);
  }
  return out;
}

// 一張版：收集 clipPath 和刻線，最後包成一張 SVG。
function plate(id) {
  let n = 0;
  const defs = [], body = [];
  const P = {
    // 一塊範圍：d 是它的形狀（clip），box／inside 給刻線用；回傳可以刻好幾組線的物件
    region(d, box, inside = null) {
      const cid = `${id}-${n++}`;
      defs.push(`<clipPath id="${cid}"><path d="${d}"/></clipPath>`);
      const R = {
        cut(o) { const m = cut({ box, inside, ...o }); if (m.size) body.push(`<g clip-path="url(#${cid})">${[...m].map(([w, p]) => `<path d="${p}" stroke-width="${w}"/>`).join("")}</g>`); return R; },
      };
      return R;
    },
    polyRegion(ps) { return P.region(poly(ps), bboxOf(ps), inPoly(ps)); },
    fill(d, color, op = 1) { body.push(`<path d="${d}" fill="${color}"${op < 1 ? ` fill-opacity="${op}"` : ""} stroke="none"/>`); return P; },
    line(d, w = .55, extra = "") { body.push(`<path d="${d}" stroke-width="${w}"${extra}/>`); return P; },
    raw(s) { body.push(s); return P; },
    svg(vb) {
      const [, , w, h] = vb.split(" ");
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${w}" height="${h}" fill="none" stroke="${INK}" stroke-linecap="round" stroke-linejoin="round"><defs>${defs.join("")}</defs>${body.join("")}</svg>`;
    },
  };
  return P;
}

// ——— 透視：消失點 (200, 120)。側牆在 s（1 是畫框，越小越遠，0.52 是正面牆）、v（0 天花板，1 舞台面）上的點 ———
const VP = [200, 120], SB = .52;
const wallPt = (side, s, v) => [VP[0] + side * 200 * s, VP[1] + s * (-146 + 257.5 * v)];
const depth = (d) => 1 / (1 + (1 / SB - 1) * d); // 0 近、1 遠，等距的進深換成 s

// 吊燈附近亮：亮光把周圍的刻線推淡
const LAMPS = [[.16, -1], [.16, 1], [.46, -1], [.46, 1], [.8, -1], [.8, 1]].map(([d, side]) => { const s = depth(d); return { s, x: 200 + side * .5 * 200 * s, y: 120 - 146 * s + 30 * s, r: 23 * s }; });
const glow = (x, y) => { let g = 0; for (const L of LAMPS) { const q = Math.hypot(x - L.x, (y - L.y) * 1.2) / (L.r * 2.6); if (q < 1) g = Math.max(g, .7 * (1 - q) ** 1.8); } return g; };

function hall(id) {
  const P = plate(id), R = rand(11);
  // 紙與淡彩：整面淡金，越往下越暖
  P.raw(`<defs><linearGradient id="${id}-w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E9CF8E" stop-opacity=".55"/><stop offset=".55" stop-color="#DDB66A" stop-opacity=".5"/><stop offset="1" stop-color="#B98E4E" stop-opacity=".45"/></linearGradient>
    <radialGradient id="${id}-g"><stop offset="0" stop-color="#FFF8E2" stop-opacity=".8"/><stop offset=".4" stop-color="#FFF3D0" stop-opacity=".35"/><stop offset="1" stop-color="#FFF3D0" stop-opacity="0"/></radialGradient></defs>`);
  P.fill("M0 0H400V300H0Z", PAPER).fill("M0 0H400V300H0Z", `url(#${id}-w)`);

  // ——— 天花板：格子藻井，越近越暗 ———
  const ceil = [[-60, -60], [400 + 60, -60], [304, 44], [96, 44]];
  P.polyRegion(ceil).cut({ ang: 0, gap: 1.85, tone: (x, y) => .52 - y / 150 + .1 * Math.abs(x - 200) / 200 - glow(x, y) * .9 });
  P.polyRegion(ceil).cut({ ang: 64, gap: 2.7, tone: (x, y) => .62 - y / 70 - glow(x, y), wmax: .5, seed: 3 });
  // 藻井的格線：朝消失點的放射線，加上一道道橫樑；交點上一朵小圓花
  const beams = [0, .2, .42, .66, 1].map((d) => depth(d));
  for (let i = 0; i <= 8; i++) {
    const u = i / 8, a = [96 + 208 * u, 44], b = [VP[0] + (a[0] - VP[0]) * 3, VP[1] + (a[1] - VP[1]) * 3];
    P.line(`M${pt(a)}L${pt(b)}`, .9).line(`M${f(a[0] + 1.6)} ${f(a[1])}L${f(b[0] + 3.4)} ${f(b[1])}`, .35);
  }
  for (const s of beams) {
    const y = 120 - 146 * s, x0 = 200 - 200 * s, x1 = 200 + 200 * s;
    P.fill(`M${f(x0)} ${f(y)}H${f(x1)}V${f(y + 2.6 * s)}H${f(x0)}Z`, "#C9A04E", .55).line(`M${f(x0)} ${f(y)}H${f(x1)}`, .8).line(`M${f(x0)} ${f(y + 2.6 * s)}H${f(x1)}`, .4);
    for (let i = 0; i <= 8; i++) { const x = 200 + (96 + 26 * i - 200) * s / SB; P.raw(`<circle cx="${f(x)}" cy="${f(y + 1.3 * s)}" r="${f(1.6 * s)}" fill="#E8C978" stroke-width=".35"/>`); }
  }

  // ——— 兩側牆 ———
  for (const side of [-1, 1]) {
    const wall = [wallPt(side, 1.3, 0), wallPt(side, SB, 0), wallPt(side, SB, 1), wallPt(side, 1.3, 1)];
    // 底色刻線：直線，越靠畫框（越近）越暗，下半更暗
    P.polyRegion(wall).cut({ ang: 90, gap: 1.85, tone: (x, y) => .3 + .25 * Math.abs(x - 200) / 200 + (y > 100 ? (y - 100) / 260 : 0) - glow(x, y) * .7, seed: 5 + side });
    // 樓座欄杆以下（v .45 起）再交叉一組，壓暗
    const low = [wallPt(side, 1.3, .45), wallPt(side, SB, .45), wallPt(side, SB, 1), wallPt(side, 1.3, 1)];
    P.polyRegion(low).cut({ ang: side * -32, gap: 2.4, tone: (x, y) => .45 + (y - 120) / 300, wmax: .7, seed: 9 });
    // 簷口
    const corn = (v) => `M${pt(wallPt(side, 1.3, v))}L${pt(wallPt(side, SB, v))}`;
    P.line(corn(0), 1).line(corn(.025), .45).line(corn(.05), .8);
    P.fill(poly([wallPt(side, 1.3, .025), wallPt(side, SB, .025), wallPt(side, SB, .05), wallPt(side, 1.3, .05)]), "#D7B060", .6);
    // 窗與女像柱：七個開間
    for (let k = 0; k < 7; k++) {
      const s0 = depth(k / 7), s1 = depth((k + 1) / 7), sm = (s0 + s1) / 2;
      if (200 + side * 200 * s1 < -10 || 200 + side * 200 * s1 > 410) continue;
      // 窗：圓拱、亮（幾乎不刻）、窗櫺
      const wa = s0 + (s1 - s0) * .26, wb = s0 + (s1 - s0) * .74;
      const win = [wallPt(side, wa, .11), wallPt(side, wb, .11), wallPt(side, wb, .36), wallPt(side, wa, .36)];
      P.fill(poly(win), "#FBF2DA", .92);
      P.polyRegion(win).cut({ ang: 0, gap: 1.9, tone: () => .14, wmax: .3, floor: .05, seed: k });
      P.line(poly(win), .7);
      const mid = (wa + wb) / 2;
      P.line(`M${pt(wallPt(side, mid, .11))}L${pt(wallPt(side, mid, .36))}M${pt(wallPt(side, wa, .235))}L${pt(wallPt(side, wb, .235))}`, .4);
      // 拱頂（三角楣）
      P.line(`M${pt(wallPt(side, wa, .11))}L${pt(wallPt(side, mid, .075))}L${pt(wallPt(side, wb, .11))}`, .6);
      // 女像柱：開間交界處一尊金色的細長人像
      const c = wallPt(side, s0, .06), cb = wallPt(side, s0, .4), hgt = cb[1] - c[1], wd = 9 * s0;
      const cx = c[0], top = c[1];
      const body = [[cx - wd * .45, top + hgt * .12], [cx + wd * .45, top + hgt * .12], [cx + wd * .5, top + hgt * .45], [cx + wd * .32, top + hgt * .98], [cx - wd * .32, top + hgt * .98], [cx - wd * .5, top + hgt * .45]];
      P.fill(poly(body), "#E2BE68", .9);
      P.polyRegion(body).cut({ ang: 90, gap: 1.05 * Math.max(.7, s0), bow: side * wd * .25, tone: (x) => .2 + .65 * clamp(((x - cx) * -side) / wd + .5), wmax: .6, seed: 20 + k });
      P.line(poly(body), .45);
      // 頭、柱頭、衣褶
      P.raw(`<ellipse cx="${f(cx)}" cy="${f(top + hgt * .07)}" rx="${f(wd * .3)}" ry="${f(hgt * .055)}" fill="#E8C878" stroke-width=".45"/>`);
      P.line(`M${f(cx - wd * .65)} ${f(top + hgt * .01)}H${f(cx + wd * .65)}`, .9);
      for (let j = 1; j < 4; j++) P.line(`M${f(cx - wd * .3 + j * wd * .15)} ${f(top + hgt * .5)}Q${f(cx - wd * .2 + j * wd * .15)} ${f(top + hgt * .75)} ${f(cx - wd * .32 + j * wd * .16)} ${f(top + hgt * .96)}`, .3);
    }
    // 樓座欄杆：金色一道，下面是陰影
    const rail = [wallPt(side, 1.3, .4), wallPt(side, SB, .4), wallPt(side, SB, .455), wallPt(side, 1.3, .455)];
    P.fill(poly(rail), "#D9B25E", .85);
    P.polyRegion(rail).cut({ ang: 0, gap: 1.2, tone: (x, y) => .3 + .3 * Math.abs(x - 200) / 200, wmax: .45, seed: 31 });
    for (let k = 0; k <= 24; k++) { const s = depth(k / 24); P.line(`M${pt(wallPt(side, s, .41))}L${pt(wallPt(side, s, .445))}`, .45); }
    P.line(`M${pt(wallPt(side, 1.3, .4))}L${pt(wallPt(side, SB, .4))}`, .9).line(`M${pt(wallPt(side, 1.3, .455))}L${pt(wallPt(side, SB, .455))}`, .7);
    // 樓座底下的門：深色
    for (let k = 1; k < 7; k += 2) {
      const a = depth(k / 7 + .02), b = depth((k + 1) / 7 - .02);
      const door = [wallPt(side, a, .56), wallPt(side, b, .56), wallPt(side, b, .9), wallPt(side, a, .9)];
      P.polyRegion(door).cut({ ang: side * 40, gap: 1.3, tone: () => .78, seed: 40 + k }).cut({ ang: side * -40, gap: 1.6, tone: () => .6, wmax: .6, seed: 50 + k });
      P.line(poly(door), .6);
    }
    // 正面牆和側牆的交角
    P.line(`M${pt(wallPt(side, SB, 0))}L${pt(wallPt(side, SB, 1))}`, .8);
  }

  // ——— 正面牆與管風琴 ———
  const back = [[96, 44], [304, 44], [304, 178], [96, 178]];
  P.polyRegion(back).cut({ ang: 90, gap: 1.8, tone: (x, y) => .34 + (y - 44) / 400 - glow(x, y) * .6, seed: 61 });
  // 牆面的壁柱
  for (const x of [104, 116, 284, 296]) P.line(`M${x} 46V176`, .5).line(`M${x + 3} 46V176`, .3);
  // 管風琴：五座管塔，管子是一根根亮左暗右的圓柱
  const towers = [[124, 150, 64, 3], [150, 186, 76, -1], [186, 214, 56, 0], [214, 250, 76, 1], [250, 276, 64, 3]];
  const pipeTop = (x) => { for (const [a, b, top, curve] of towers) if (x >= a && x < b) { const s = (x - a) / (b - a); return curve === 3 ? top + 6 * (1 - Math.sin(Math.PI * s)) : curve === 0 ? top + 4 * Math.abs(s - .5) * 2 : top + 8 * (curve < 0 ? 1 - s : s); } return 200; };
  const PW = 3.4, pipes = [];
  for (let x = 125; x < 275; x += PW + .5) pipes.push([x, pipeTop(x + PW / 2)]);
  const pipeD = pipes.map(([x, t]) => `M${f(x)} ${f(t + 1.6)}a${f(PW / 2)} 1.4 0 0 1 ${f(PW)} 0V132H${f(x)}Z`).join("");
  P.fill(`M118 56H282V152H118Z`, "#C99A45", .5);
  P.region(`M118 52H282V152H118Z`, [118, 52, 164, 100]).cut({ ang: 90, gap: 1.5, tone: (x, y) => .55 + (y - 52) / 300, seed: 62 }).cut({ ang: 20, gap: 2.4, tone: () => .55, wmax: .55, seed: 63 });
  P.fill(pipeD, "#F0D592", .95);
  P.region(pipeD, [125, 50, 152, 84]).cut({ ang: 90, gap: .62, piece: 6, tone: (x, y) => { const q = ((x - 125) % (PW + .5)) / PW; return q > 1 ? 0 : .04 + .9 * q ** 2.2 + (y > 118 ? .1 : 0); }, wmin: .14, wmax: .5, floor: .12, wob: 0, seed: 64 });
  P.line(pipes.map(([x, t]) => `M${f(x)} ${f(t + 1.6)}V132M${f(x + PW)} ${f(t + 1.6)}V132`).join(""), .3);
  P.line(pipes.map(([x, t]) => { const m = t + (132 - t) * .72; return `M${f(x + .3)} ${f(m)}Q${f(x + PW / 2)} ${f(m - 2.2)} ${f(x + PW - .3)} ${f(m)}`; }).join(""), .45);
  // 管塔頂上的小冠、底座與檯面
  for (const [a, b, top] of towers) {
    P.fill(`M${a} ${top - 3}H${b}V${top}H${a}Z`, "#D6AE5A", .9).line(`M${a - 1} ${top - 3}H${b + 1}M${a} ${top}H${b}`, .6);
    P.line(`M${(a + b) / 2 - 4} ${top - 3}Q${(a + b) / 2} ${top - 10} ${(a + b) / 2 + 4} ${top - 3}`, .55);
  }
  P.fill("M116 132H284V152H116Z", "#D3A852", .85);
  P.region("M116 132H284V152H116Z", [116, 132, 168, 20]).cut({ ang: 0, gap: 1.1, tone: (x, y) => .32 + (y - 132) / 40, wmax: .55, seed: 65 });
  for (let x = 116; x <= 284; x += 21) P.line(`M${x} 134V150`, .45);
  P.line("M114 132H286M114 152H286", .8).line("M114 54H286", .6);
  // 管風琴上方的弧形頂飾
  P.line("M150 54Q200 34 250 54", .9).line("M156 54Q200 39 244 54", .4);
  P.fill("M150 54Q200 34 250 54Z", "#E2BF6C", .7);

  // ——— 吊燈（畫在牆前面）———
  for (const L of LAMPS) {
    const { x, y, r } = L;
    P.raw(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 2.1)}" fill="url(#${id}-g)" stroke="none"/>`);
    P.line(`M${f(x)} ${f(y - r * 2.4)}V${f(y - r * .55)}`, .45);
    for (const [k, dy, rx] of [[0, -.45, .42], [1, -.05, .78], [2, .35, 1], [3, .62, .62]]) {
      const ry = rx * r * .2, cy = y + dy * r;
      P.raw(`<ellipse cx="${f(x)}" cy="${f(cy)}" rx="${f(rx * r)}" ry="${f(ry)}" stroke-width="${f(.3 + .1 * (k % 2))}"/>`);
      // 垂下的水晶：一圈短線
      const n = Math.max(6, Math.round(rx * r * .9));
      let d = "";
      for (let j = 0; j <= n; j++) { const th = Math.PI * (j / n); const px = x - Math.cos(th) * rx * r, py = cy + Math.sin(th) * ry; d += `M${f(px)} ${f(py)}v${f(r * .16)}`; }
      P.line(d, .3);
      // 燭火：上緣一排小亮點
      for (let j = 1; j < n; j += 2) { const th = Math.PI * (j / n); P.raw(`<circle cx="${f(x - Math.cos(th) * rx * r)}" cy="${f(cy - ry * Math.sin(th) * .6 - r * .08)}" r="${f(Math.max(.35, r * .045))}" fill="#FFF6D6" stroke="none"/>`); }
    }
    P.line(`M${f(x)} ${f(y + .62 * r)}V${f(y + .95 * r)}`, .5).raw(`<circle cx="${f(x)}" cy="${f(y + r)}" r="${f(r * .07)}" stroke-width=".35"/>`);
  }

  // ——— 舞台與樂團（由後排往前排畫，前排蓋住後排）———
  const stage = [[-30, 176], [430, 176], [430, 252], [-30, 252]];
  P.polyRegion(stage).cut({ ang: 0, gap: 1.75, tone: (x, y) => .42 + (y - 176) / 220, seed: 70 });
  P.fill(poly(stage), "#8E6230", .25);
  const ROWS = [
    { y: 180, k: .6, x0: 106, x1: 294, n: 15, stand: true },
    { y: 194, k: .7, x0: 96, x1: 304, n: 15 },
    { y: 209, k: .8, x0: 74, x1: 326, n: 14 },
    { y: 226, k: .9, x0: 50, x1: 350, n: 14 },
    { y: 246, k: 1, x0: 30, x1: 370, n: 12, gap: [176, 224] },
  ];
  ROWS.forEach((row, ri) => {
    const { y, k, x0, x1, n } = row, figs = [];
    // 每個人都不一樣：胖瘦、高矮、往左右靠、頭歪一點；四成是黑衣女樂手（沒有白領）
    for (let i = 0; i < n; i++) {
      const x = x0 + ((x1 - x0) * (i + .5)) / n + (R() - .5) * 6 * k;
      if (row.gap && x > row.gap[0] && x < row.gap[1]) continue;
      figs.push({ x, w: .88 + R() * .26, h: .9 + R() * .18, lean: (R() - .5) * 2.6 * k, tilt: (R() - .5) * 22, dress: R() < .4, dy: (R() - .5) * 1.2 * k });
    }
    // 台階的邊
    P.line(`M-10 ${y}H410`, .7).line(`M-10 ${f(y + 1.4)}H410`, .3);
    // 這一排的身體：一個 clip 一起刻（深色燕尾服），再一個個勾邊
    const TH = 17 * k, SW = 8.2 * k, HR = 3.9 * k, bodies = [];
    for (const { x, w, h, lean, dy } of figs) {
      const sw = SW * w, th = TH * h, yy = y + dy;
      bodies.push([[x - sw, y], [x - sw * .94 + lean * .4, yy - th * .62], [x - sw * .58 + lean, yy - th + 1.2 * k], [x - sw * .3 + lean, yy - th], [x + sw * .3 + lean, yy - th], [x + sw * .58 + lean, yy - th + 1.2 * k], [x + sw * .94 + lean * .4, yy - th * .62], [x + sw, y]]);
    }
    const bd = bodies.map(poly).join("");
    P.fill(bd, "#2E1E10", .2); // 黑衣的深淺靠刻線疊出來，底色只墊一點
    P.region(bd, [x0 - 14, y - TH * 1.1 - 3, x1 - x0 + 28, TH * 1.1 + 5]).cut({ ang: 62, gap: 1.2 * Math.max(.8, k), tone: () => .85, wmax: .8, seed: 80 + ri }).cut({ ang: -55, gap: 1.65 * Math.max(.8, k), tone: (xx, yy) => .5 + (yy - (y - TH)) / TH * .4, wmax: .6, seed: 90 + ri });
    P.line(bd, .4);
    figs.forEach((fg, i) => {
      const { w, h, lean, tilt, dress, dy } = fg, sw = SW * w, th = TH * h, hr = HR * (.92 + .16 * R()), top = y + dy - th, x = fg.x + lean;
      const hy = top - hr * .95;
      // 襯衫領口：白色小三角（黑衣女樂手沒有，只露一點脖子）
      if (!dress) {
        P.fill(`M${f(x - sw * .3)} ${f(top)}L${f(x + sw * .3)} ${f(top)}L${f(x)} ${f(top + th * .42)}Z`, PAPER);
        P.line(`M${f(x - sw * .3)} ${f(top)}L${f(x)} ${f(top + th * .42)}L${f(x + sw * .3)} ${f(top)}`, .3);
      } else P.fill(`M${f(x - sw * .22)} ${f(top)}Q${f(x)} ${f(top + th * .16)} ${f(x + sw * .22)} ${f(top)}Z`, "#EED9B4");
      // 頭：紙色、勾邊，頭髮刻深；頭歪一點
      const rot = ` transform="rotate(${f(tilt)} ${f(x)} ${f(hy + hr)})"`;
      P.raw(`<ellipse cx="${f(x)}" cy="${f(hy)}" rx="${f(hr * .86)}" ry="${f(hr)}" fill="#EED9B4" stroke-width=".45"${rot}/>`);
      const hair = dress ? ell(x, hy - hr * .2, hr * 1.02, hr * .95) : ell(x, hy - hr * .35, hr * .9, hr * .72), ht = .5 + .45 * R();
      P.region(hair, [x - hr * 1.1, hy - hr * 1.3, hr * 2.2, hr * 1.9]).cut({ ang: 20 + 40 * R() + tilt, gap: .8 * Math.max(.8, k), tone: () => ht, wmax: .55, seed: 100 + i + ri * 20 });
      // 樂器
      if (ri === 4 && x < 176) { // 前排左：小提琴與弓
        P.raw(`<ellipse cx="${f(x - 4.5)}" cy="${f(y - th * .78)}" rx="${f(4.6 * k)}" ry="${f(2.3 * k)}" transform="rotate(-28 ${f(x - 4.5)} ${f(y - th * .78)})" fill="#9A5E26" fill-opacity=".8" stroke-width=".45"/>`);
        P.line(`M${f(x - 12 * k)} ${f(y - th * 1.25)}L${f(x + 8 * k)} ${f(y - th * .2)}`, .45);
      }
      if (ri === 4 && x > 224) { // 前排右：大提琴
        P.raw(`<ellipse cx="${f(x - 1)}" cy="${f(y - th * .28)}" rx="${f(4.8 * k)}" ry="${f(7.2 * k)}" fill="#8E5420" fill-opacity=".85" stroke-width=".5"/>`);
        P.line(`M${f(x - 1)} ${f(y - th * .7)}L${f(x + 1.5)} ${f(y - th * 1.75)}`, .7).raw(`<circle cx="${f(x + 1.7)}" cy="${f(y - th * 1.8)}" r=".9" stroke-width=".4"/>`);
        P.line(`M${f(x - 9 * k)} ${f(y - th * .5)}L${f(x + 9 * k)} ${f(y - th * .2)}`, .4);
      }
      if (ri === 0 && x < 150) { // 後排左：低音提琴，琴頸高過頭
        P.raw(`<ellipse cx="${f(x + 3)}" cy="${f(y - th * .45)}" rx="${f(4.2)}" ry="${f(7)}" fill="#7E4A1C" fill-opacity=".8" stroke-width=".45"/>`);
        P.line(`M${f(x + 3)} ${f(y - th * .9)}L${f(x + 4)} ${f(y - th * 2.25)}`, .7).raw(`<path d="M${f(x + 4)} ${f(y - th * 2.25)}q1.6 -.4 1.2 -2" stroke-width=".45"/>`);
      }
      if (ri === 1 && x > 236) { // 法國號：金色的喇叭口
        P.raw(`<circle cx="${f(x + 5)}" cy="${f(y - th * .45)}" r="${f(3.2 * k)}" fill="#E1BC62" stroke-width=".45"/><circle cx="${f(x + 5)}" cy="${f(y - th * .45)}" r="${f(1.4 * k)}" stroke-width=".3"/>`);
      }
      // 譜架：兩人一架，擋在膝前，斜斜一片譜（中間三排）
      if (ri >= 1 && ri <= 3 && i % 2 === 0) {
        const sx = fg.x + sw * (.9 + .3 * R()), sy = y - th * .5, sw2 = 5.2 * k, sh2 = 3.4 * k, sk = (R() - .5) * 1.2;
        P.line(`M${f(sx)} ${f(sy + sh2)}V${f(y)}`, .4);
        const pg = `M${f(sx - sw2)} ${f(sy + sk)}L${f(sx + sw2)} ${f(sy - sk)}L${f(sx + sw2 * .9)} ${f(sy + sh2 - sk)}L${f(sx - sw2 * .9)} ${f(sy + sh2 + sk)}Z`;
        P.fill(pg, "#F2E3C0").line(pg, .35).line(`M${f(sx - sw2 * .7)} ${f(sy + sh2 * .4)}H${f(sx + sw2 * .7)}M${f(sx - sw2 * .7)} ${f(sy + sh2 * .7)}H${f(sx + sw2 * .6)}`, .2);
      }
    });
    if (ri === 0) { // 定音鼓：右後方三只銅鼓
      for (const [x, r] of [[228, 7], [244, 8], [261, 7]]) {
        const d = `M${x - r} ${y - 7}a${r} 2.2 0 0 0 ${2 * r} 0q-1 ${r * 1.1} -${r} ${r * 1.1}q-${r - 1} 0 -${r} -${r * 1.1}Z`;
        P.fill(d, "#C9934A", .9).region(d, [x - r, y - 10, 2 * r, r * 1.6]).cut({ ang: 90, gap: .9, bow: 2, tone: (xx) => .2 + .6 * clamp((xx - x + r) / (2 * r)), wmax: .5, seed: 120 + x });
        P.line(d, .45).raw(`<ellipse cx="${x}" cy="${y - 7}" rx="${r}" ry="2.2" fill="#F1E2BF" stroke-width=".45"/>`);
      }
    }
  });
  return P.svg("0 0 400 300");
}

// ——— 上層：台口的花、舞台邊、前排觀眾 ———
function front(id) {
  const P = plate(id), R = rand(29);
  // 舞台前緣（木板）
  const face = [[-10, 250], [410, 250], [410, 266], [-10, 266]];
  P.fill("M-10 250H410V302H-10Z", PAPER).fill(poly(face), "#7A4F24", .55).polyRegion(face).cut({ ang: 0, gap: 1.05, tone: (x, y) => .55 + (y - 250) / 40, seed: 3 });
  for (let x = 8; x < 400; x += 44) P.line(`M${x} 252V264M${x + 2} 252V264`, .4);
  P.line("M-10 250H410", 1).line("M-10 252.4H410", .35).line("M-10 266H410", .7);
  // 觀眾席：台口以下暗下來
  const stalls = [[-10, 266], [410, 266], [410, 302], [-10, 302]];
  P.fill(poly(stalls), "#2A1B0E", .3).polyRegion(stalls).cut({ ang: 0, gap: 1.3, tone: (x, y) => .55 + (y - 266) / 90, seed: 5 }).cut({ ang: 38, gap: 1.9, tone: () => .55, wmax: .6, seed: 6 });
  // 花：一叢一叢沿著台口，指揮前面那叢最大
  const bunch = (cx, cy, s, seed) => {
    const r = rand(seed);
    // 葉子：尖橢圓，中脈，斜刻
    for (let j = 0; j < 7; j++) {
      const a = -Math.PI * (.05 + .9 * r()), L = (9 + 6 * r()) * s, x = cx + Math.cos(a) * L * .55, y = cy + 4 * s + Math.sin(a) * L * .35;
      const rot = (a * 180) / Math.PI;
      const d = `M${f(cx)} ${f(cy + 4 * s)}Q${f(x + Math.cos(a + 1.2) * 3 * s)} ${f(y + Math.sin(a + 1.2) * 3 * s)} ${f(cx + Math.cos(a) * L)} ${f(cy + 4 * s + Math.sin(a) * L * .7)}Q${f(x + Math.cos(a - 1.2) * 3 * s)} ${f(y + Math.sin(a - 1.2) * 3 * s)} ${f(cx)} ${f(cy + 4 * s)}Z`;
      const lt = .5 + .3 * r();
      P.fill(d, "#6F7A3A", .45).region(d, [cx - L - 2, cy - L, 2 * L + 4, 2 * L]).cut({ ang: rot + 60, gap: 1.15, tone: () => lt, wmax: .5, seed: seed * 7 + j });
      P.line(d, .35);
    }
    // 花朵：圓形花頭，幾圈花瓣線，淡彩三色
    const tints = ["#D9A08C", "#E2B57A", "#EEDDB0", "#C98C80"];
    for (let j = 0; j < 12; j++) {
      const a = -Math.PI * (.06 + .88 * r()), rr = (1.5 + 1.6 * r()) * s, x = cx + Math.cos(a) * (5 + 7 * r()) * s, y = cy + Math.sin(a) * (3 + 6 * r()) * s;
      P.raw(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(rr)}" fill="${tints[Math.floor(r() * 4)]}" fill-opacity=".6" stroke-width=".38"/>`);
      P.raw(`<path d="M${f(x - rr * .55)} ${f(y)}a${f(rr * .55)} ${f(rr * .5)} 0 1 1 ${f(rr * .9)} ${f(rr * .2)}M${f(x - rr * .2)} ${f(y + rr * .05)}a${f(rr * .25)} ${f(rr * .22)} 0 1 1 ${f(rr * .4)} 0" stroke-width=".3"/>`);
      P.raw(`<path d="M${f(x + rr * .95)} ${f(y - rr * .1)}a${f(rr)} ${f(rr)} 0 0 1 ${f(-rr * 1.2)} ${f(rr * 1.05)}M${f(x + rr * .7)} ${f(y + rr * .2)}a${f(rr * .8)} ${f(rr * .8)} 0 0 1 ${f(-rr * .8)} ${f(rr * .62)}" stroke-width=".3"/>`);
    }
  };
  for (let x = 6, i = 0; x < 410; x += 30 + R() * 8, i++) bunch(x, 246 - R() * 3, .85 + R() * .25, 200 + i);
  bunch(185, 245, 1.1, 778); bunch(215, 245, 1.1, 779); bunch(200, 244, 1.3, 777); // 指揮台前那叢最大，蓋住指揮的腿
  // 前排觀眾：兩排後腦勺和肩膀
  const heads = [];
  for (let x = 14, i = 0; x < 400; x += 34 + R() * 6, i++) heads.push([x, 279 + R() * 3, 9.5 + R() * 1.5, i, 0]);
  for (let x = -6, i = 0; x < 420; x += 50 + R() * 8, i++) heads.push([x, 297 + R() * 3, 14 + R() * 2, i + 40, 1]);
  for (const [x, y, r, i, row] of heads) {
    const sh = `M${f(x - r * 2.3)} ${f(y + r * 2.6)}Q${f(x - r * 2.2)} ${f(y + r * .9)} ${f(x - r * .7)} ${f(y + r * .75)}H${f(x + r * .7)}Q${f(x + r * 2.2)} ${f(y + r * .9)} ${f(x + r * 2.3)} ${f(y + r * 2.6)}Z`;
    P.fill(sh, "#2A1B0E", .28).region(sh, [x - r * 2.4, y + r * .6, r * 4.8, r * 2.2]).cut({ ang: 70, gap: 1.1, tone: () => .85, seed: 300 + i }).cut({ ang: -60, gap: 1.5, tone: () => .65, wmax: .6, seed: 400 + i });
    P.line(sh, .45);
    const grey = R() < .3, hd = ell(x, y, r * .82, r);
    P.fill(hd, grey ? "#C9BC9F" : "#4A2F18", grey ? .6 : .3).region(hd, [x - r, y - r - 1, 2 * r, 2 * r + 2]).cut({ ang: 80 + R() * 20, gap: grey ? 1.25 : .95, bow: r * .4, tone: (xx) => (grey ? .3 : .7) + .25 * clamp((xx - x) / r + .3), wmax: grey ? .45 : .75, piece: 7, seed: 500 + i + row * 50 });
    P.line(hd, .5);
    P.raw(`<path d="M${f(x - r * .74)} ${f(y - r * .35)}A${f(r * .82)} ${f(r)} 0 0 1 ${f(x + r * .5)} ${f(y - r * .8)}" stroke="#F1DDB0" stroke-width=".55" stroke-opacity=".45"/>`); // 台上的光照在頭頂
  }
  return P.svg("0 0 400 300");
}

// ——— 指揮：同一個框（x 140–260、y 104–262），背影、右臂、正面、頭各一張 ———
const CVB = "140 104 120 158";
const COAT = (P, d, box, seed, lit = 0) => { P.line(d, 1.5, ` stroke="#EADCB9"`).fill(d, "#24170C", .2); P.region(d, box).cut({ ang: 66, gap: 1.05, tone: (x) => .9 - lit * clamp((x - 186) / 30), wmax: .8, piece: 8, seed }).cut({ ang: -48, gap: 1.45, tone: () => .7, wmax: .6, piece: 8, seed: seed + 1 }); P.line(d, .6); };
const LEGS = "M189 262L190 232H210L211 262H203L200 240L197 262Z";
function condBack(id) {
  const P = plate(id);
  COAT(P, LEGS, [186, 228, 28, 36], 11);
  // 燕尾服背面：肩、腰、兩片燕尾
  const coat = "M181 186Q182 180 190 178H210Q218 180 219 186L216 226L212 252L204 250L200 232L196 250L188 252L184 226Z";
  COAT(P, coat, [178, 176, 44, 78], 13, .35);
  P.line("M200 180V232M190 226Q200 230 210 226", .45);
  // 左臂（觀眾看過去的左邊）舉起
  const arm = "M184 187Q172 184 166 170L160 152L166 150L172 166Q178 176 188 180Z";
  COAT(P, arm, [158, 148, 32, 42], 15, .5);
  P.raw(`<ellipse cx="163" cy="148.5" rx="3" ry="3.6" fill="#EBD3AE" stroke-width=".5"/>`);
  // 領口與頭的背面（深色頭髮，兩鬢灰白）
  P.fill("M191 179Q200 175.5 209 179L208 181Q200 178.5 192 181Z", PAPER).line("M191 179Q200 175.5 209 179", .4);
  const head = ell(200, 166, 9, 11.2);
  P.fill(head, "#4A301A", .35).region(head, [190, 154, 20, 24]).cut({ ang: 84, gap: .62, bow: 3.4, tone: (x, y) => .55 + .35 * clamp((x - 193) / 14) - (y > 170 && Math.abs(x - 200) > 5 ? .35 : 0), wmax: .7, piece: 6, seed: 17 }).cut({ ang: 20, gap: .9, tone: (x, y) => (y < 163 ? .6 : 0), wmax: .45, piece: 6, seed: 18 });
  P.line(head, .65);
  P.raw(`<path d="M190.6 165q-2.6 -.8 -2.4 2.2q.3 2.6 2.6 2.4" fill="#E2C49C" stroke-width=".45"/><path d="M209.4 165q2.6 -.8 2.4 2.2q-.3 2.6 -2.6 2.4" fill="#E2C49C" stroke-width=".45"/>`);
  return P.svg(CVB);
}
function condBackArm(id) {
  const P = plate(id);
  const arm = "M216 187Q228 184 234 170L240 150L234 148L228 164Q222 176 212 180Z";
  COAT(P, arm, [210, 146, 32, 44], 21, .7);
  P.raw(`<ellipse cx="237.5" cy="147" rx="3" ry="3.6" fill="#EBD3AE" stroke-width=".5"/>`);
  P.line("M238.5 145L252 118", 1.6, ` stroke="${INK}"`).line("M238.5 145L252 118", .7, ` stroke="#FBF3DF"`);
  return P.svg(CVB);
}
function condFront(id) {
  const P = plate(id);
  COAT(P, LEGS, [186, 228, 28, 36], 31);
  // 正面：燕尾服兩襟敞開，白背心、白襯衫、白領結
  const coat = "M181 186Q182 180 191 178L200 196L209 178Q218 180 219 186L216 226L211 236H205L200 214L195 236H189L184 226Z";
  COAT(P, coat, [178, 176, 44, 62], 33, .4);
  const vest = "M193 181L200 194L207 181L208 214L200 222L192 214Z";
  P.fill(vest, "#FBF4E2").region(vest, [191, 180, 18, 43]).cut({ ang: 0, gap: 1.6, tone: (x) => .15 + .3 * clamp((x - 200) / 9), wmax: .3, floor: .12, seed: 35 });
  P.line(vest, .45).line("M200 196V221", .3);
  for (const y of [201, 207, 213]) P.raw(`<circle cx="200" cy="${y}" r=".7" fill="${INK}" stroke="none"/>`);
  P.raw(`<path d="M195.6 179.6l4.4 1.6l4.4 -1.6v3.4l-4.4 -1.6l-4.4 1.6Z" fill="#FFFDF5" stroke-width=".45"/>`);
  // 兩臂往觀眾這邊張開，像在帶大家拍手
  const armL = "M184 187Q172 186 166 176L160 160L166 158L172 172Q178 179 188 181Z", armR = "M216 187Q228 186 234 176L240 160L234 158L228 172Q222 179 212 181Z";
  COAT(P, armL, [158, 156, 32, 34], 37, .3);
  COAT(P, armR, [210, 156, 32, 34], 39, .6);
  P.raw(`<ellipse cx="163" cy="156" rx="3.2" ry="3.8" fill="#EBD3AE" stroke-width=".5"/><ellipse cx="237" cy="156" rx="3.2" ry="3.8" fill="#EBD3AE" stroke-width=".5"/>`);
  P.line("M238 153L247 128", 1.6, ` stroke="${INK}"`).line("M238 153L247 128", .7, ` stroke="#FBF3DF"`);
  P.fill("M193 178Q200 182 207 178L206 175H194Z", "#EBD3AE").line("M193 178Q200 182 207 178", .4);
  return P.svg(CVB);
}
function condHead(id) {
  const P = plate(id);
  const face = ell(200, 166, 8.6, 10.8);
  P.fill(face, "#EFD7B2");
  // 臉的陰影：右側刻幾道順著臉型的線
  P.region(face, [191, 155, 18, 23]).cut({ ang: 92, gap: .7, bow: 2.6, tone: (x, y) => clamp((x - 202) / 8) * .7 + (y > 173 ? .12 : 0), wmax: .4, piece: 6, floor: .1, seed: 41 });
  P.line(face, .6);
  // 頭髮：深色往後梳，兩鬢灰白
  const hair = "M191.2 165Q190 153 200 152.5Q210 153 208.8 165Q207 158.5 200 158Q193 158.5 191.2 165Z";
  P.fill(hair, "#4A301A", .4).region(hair, [190, 152, 20, 14]).cut({ ang: 8, gap: .6, bow: -1.5, tone: (x) => .62 + .3 * clamp((x - 194) / 12), wmax: .6, piece: 6, seed: 43 });
  P.line(hair, .55);
  P.raw(`<path d="M191.4 162q-.3 3 .3 5.4M208.6 162q.3 3 -.3 5.4" stroke="#9C8C76" stroke-width="1.1"/>`);
  // 耳朵
  P.raw(`<path d="M191.6 165q-2.4 -.9 -2.2 2q.3 2.8 2.4 2.6" fill="#E6C9A0" stroke-width=".45"/><path d="M208.4 165q2.4 -.9 2.2 2q-.3 2.8 -2.4 2.6" fill="#E6C9A0" stroke-width=".45"/>`);
  // 眉、笑瞇的眼、鼻、嘴
  P.line("M193.4 161.6q2.4 -1.3 4.6 -.2M202 161.4q2.3 -1.1 4.6 .2", .55);
  P.line("M194 164.6q1.9 1.4 3.8 0M202.2 164.6q1.9 1.4 3.8 0", .55);
  P.line("M200.4 163.6q.7 3.4 1.4 4.6q-.8 .6 -2.2 .3", .45);
  P.line("M196 171.2q4 3 8 0", .6).line("M197.4 172.4q2.6 1.4 5.2 0", .3);
  P.line("M195.2 168.8q-.6 .8 -.4 1.8M204.8 168.8q.6 .8 .4 1.8", .3);
  return P.svg(CVB);
}

// 每一張只刻一次，交給 <img> 的網址（blob；沒有 Blob 的環境退回 data 網址）
const DRAW = { w: hall, p: front, b: condBack, a: condBackArm, f: condFront, h: condHead };
export const artSvg = (k) => DRAW[k](`rz${k}`); // 原始的 SVG 字串（測試量大小用）
const urls = new Map();
function src(k) {
  if (!urls.has(k)) {
    const svg = artSvg(k);
    let u;
    try { u = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })); } catch { u = `data:image/svg+xml,${encodeURIComponent(svg)}`; }
    urls.set(k, u);
  }
  return urls.get(k);
}
const img = (k, cls, alt = "") => `<img class="${cls}" src="${src(k)}" alt="${alt}" decoding="sync" draggable="false">`;
// 整個框的 HTML。live：拍手畫面用（多了正面與頭，會轉身點頭）；首頁入口卡只有背影。
export function stageHtml(live = false) {
  const fr = live ? `<div class="rz-front">${img("f", "rz-f-body")}${img("h", "rz-f-head")}</div>` : "";
  return `<div class="rz-stage">${img("w", "rz-bg", "從觀眾席看金色大廳：天花板、吊燈、女像柱、管風琴與台上的樂團，指揮背對著你（本報插畫）")}<div class="rz-cond"><div class="rz-back">${img("b", "rz-b-body")}${img("a", "rz-b-arm")}</div>${fr}</div>${img("p", "rz-fg")}</div>`;
}
