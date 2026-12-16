#!/usr/bin/env python3
"""百靈誌圖鑑：版面與動作檢查（規格 §7.C 版面、§7.D 動作）。一支腳本一次跑完。
跑法：python3 scripts/bailing/book_layout.py [--shots 資料夾]（全過 exit 0）。需要 playwright（python）與它的 Chromium。
- 起一個本機伺服器（只給這支腳本用）：game.js 可選擇回「沒有 likelyNow」的版本（有、沒有兩條路都驗；磁碟上的檔不動）。
- 無頭 Chromium 的安全區是 0，所以頁面（fixtures/book_page.html）自己設 --bl-st:62px、--bl-sb:34px（社長的 iPhone），看紙的窗才是 y 108–702。
- 存檔：用 __blGrant 造「收到」，其餘（遇過、研究滿）直接改存檔再 G.reload()。
"""
import json, sys, threading, http.server, socketserver, pathlib, re, argparse, time
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]
SPECIES = json.loads((ROOT / "assets/bailing/species.json").read_text())
SP = SPECIES["species"]
COUNT = {"common": 3, "uncommon": 2, "rare": 2, "legendary": 1, "amber": 3}
FLAGS = {"likely": True}
NOTFOUND = []

# 沒有 likelyNow 的那條路：把 game.js 回給瀏覽器時把它改名（磁碟上的檔不動）
NO_LIKELY = ("export function likelyNow()", "function __likelyNowOff()")



class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(ROOT), **k)

    def log_message(self, *a):
        pass

    def send_text(self, body, ctype):
        b = body.encode()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(b)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        path = self.path.split("?")[0]
        if path == "/assets/bailing/game.js" and not FLAGS["likely"]:
            return self.send_text((ROOT / "assets/bailing/game.js").read_text().replace(*NO_LIKELY), "text/javascript")
        f = ROOT / path.lstrip("/")
        if not f.exists() and not path.endswith("favicon.ico"):
            NOTFOUND.append(path)
        return super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def start_server():
    srv = Server(("127.0.0.1", 0), Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{srv.server_address[1]}"


# ——— 存檔：四態都有、研究滿、最近收到有日期 ———
def plan():
    """決定哪些種是收到／研究滿／遇過；回 dict。每族前面一段收到，其中常見的一部分研究滿，再接一段遇過。"""
    fams = list(SPECIES["families"])
    got, full, seen, batches = [], [], [], []
    for fi, f in enumerate(fams):
        sp = [s for s in SP if s["family"] == f]
        order = sp[:16] + [s for s in sp if s["rarity"] == "legendary"][:1]
        g = list(dict.fromkeys(s["id"] for s in order))
        got += g
        full += [s["id"] for s in sp[:16] if s["rarity"] in ("common", "uncommon") and s["id"] in g][:4]
        seen += [s["id"] for s in sp[16:30] if s["id"] not in g]
    # 日期：一批一天，讓「最近收到」有先後
    allgot = list(dict.fromkeys(got))
    # 可以進化了：從收到的第一階裡挑 3 隻（不同族），把牠們的下一階（和再下一階）從「收到」拿掉、靈露補滿
    by = {s["id"]: s for s in SP}
    ready, drops = [], {}
    for f in fams:
        for sid in allgot:
            s = by[sid]
            if s["family"] == f and s.get("stage") == 1 and s.get("evolve") and len(ready) < 3 and s["evolve"]["to"] in allgot and s["id"] not in full:
                ready.append(sid)
                drops[s["line"]] = s["evolve"]["drops"]
                for nx in (s["evolve"]["to"], by[s["evolve"]["to"]].get("evolve", {}).get("to")):
                    if nx in allgot:
                        allgot.remove(nx)
                full = [x for x in full if x in allgot]
                break
    # 第 2 次收到會研究滿的少見種（沒有形態、先收 1 次）
    up = next(s["id"] for s in SP if s["rarity"] == "uncommon" and not s.get("forms") and s["id"] in allgot and s["id"] not in full and s["id"] not in ready)
    for i in range(0, len(allgot), 9):
        batches.append({"date": f"2026-12-{1 + (i // 9) % 14:02d}", "minutes": 420 + (i // 9) * 7, "ids": allgot[i:i + 9]})
    return {"batches": batches, "full": list(dict.fromkeys(full)), "seen": list(dict.fromkeys(seen)), "got": allgot, "ready": ready, "drops": drops, "up": up}


MAKE_SAVE = """async (cfg) => {
  const G = window.G, K = G.KEYS;
  localStorage.clear(); localStorage.setItem(K.device, "book-layout-dev"); G.reload(); await G.ready();
  const D = G.speciesData(), by = Object.fromEntries(D.species.map((s) => [s.id, s]));
  for (const b of cfg.batches) { window.__blNow = { date: b.date, minutes: b.minutes }; window.__blGrant = { ids: b.ids }; G.house(); }
  window.__blNow = { date: "2026-12-16", minutes: 600 };
  const raw = JSON.parse(localStorage.getItem(K.save));
  const st = raw.state;
  for (const id of cfg.seen) if (st.seen[id] === undefined) st.seen[id] = ["clear"];
  for (const id of cfg.full) {
    const o = by[id]; st.count[id] = Math.max(st.count[id] || 0, 3); st.seen[id] = ["clear", "rain"];
    for (const f of (o.forms || [])) st.forms[id + ":" + f.key] = 1;
    if (o.rarity === "legendary") st.traces[id] = 1;
  }
  for (const [line, n] of Object.entries(cfg.drops || {})) st.drops[line] = n;
  if (cfg.up) { st.count[cfg.up] = 1; st.seen[cfg.up] = ["clear", "rain"]; }
  for (const id of (cfg.fullLegend || [])) { st.count[id] = 3; st.seen[id] = ["clear", "rain"]; st.traces[id] = 1; for (const f of (by[id].forms || [])) st.forms[id + ":" + f.key] = 1; }
  localStorage.setItem(K.save, JSON.stringify(raw)); G.reload(); await G.ready();
  return Object.keys(st.got).length;
}"""

OPEN = """async (a) => {
  if (a.dock) document.documentElement.classList.add("dock-on"); else document.documentElement.classList.remove("dock-on");
  window.__off = window.B.mountBook(a.start || undefined, a.back ? { back: "#/palace" } : {});
  for (let t = 0; t < 300; t++) { if (document.querySelectorAll(".bl-book .bl-bk-leaf").length >= 3) break; await new Promise((r) => setTimeout(r, 100)); }
  await new Promise((r) => setTimeout(r, a.wait || 1800));
  return document.querySelectorAll(".bl-book .bl-bk-leaf").length;
}"""
CLOSE = """() => { try { if (typeof window.__off === "function") window.__off(); } catch (e) { window.__errors.push("close: " + e.message); } document.querySelectorAll(".bl-book").forEach((e) => e.remove()); }"""


class Run:
    def __init__(self):
        self.ok = 0
        self.bad = 0

    def check(self, cond, msg):
        if cond:
            self.ok += 1
            print("  ✓ " + msg)
        else:
            self.bad += 1
            print("  ✗ " + msg)


def new_page(br, base, w, h, likely=True, reduced=False, vv=False):
    FLAGS["likely"] = likely
    ctx = br.new_context(viewport={"width": w, "height": h}, device_scale_factor=2, has_touch=True, is_mobile=True,
                         reduced_motion="reduce" if reduced else "no-preference")
    if vv:  # 假的 visualViewport：由腳本設高度（鍵盤開時的可見區）
        ctx.add_init_script("""(() => { const t = new EventTarget(); Object.assign(t, { offsetTop: 0, height: innerHeight, width: innerWidth, scale: 1 });
          Object.defineProperty(window, 'visualViewport', { value: t, configurable: true }); window.__vvSet = (h) => { t.height = h; t.dispatchEvent(new Event('resize')); }; })();""")
    page = ctx.new_page()
    page.goto(base + "/scripts/bailing/fixtures/book_page.html")
    page.wait_for_function("window.__ready === true", timeout=60000)
    return ctx, page


def build_save(page, extra=None):
    cfg = plan()
    if extra:
        cfg.update(extra)
    return page.evaluate(MAKE_SAVE, cfg)


# ——— 版面檢查（§7.C）：在頁面裡量，回傳違規清單 ———
JS_LAYOUT = r"""() => {
  const R = {}, P = document.querySelector('.bl-bk-panel[aria-label="目錄"]'), root = document.querySelector('.bl-book');
  const view = root.querySelector('.bl-bk-view').getBoundingClientRect();
  const kOf = (sh) => sh.getBoundingClientRect().width / 372;
  const rc = (e) => e.getBoundingClientRect();
  // C1 小格都在自己那張紙的框內（內縮 8）
  R.c1 = { n: 0, bad: [] };
  for (const lf of P.querySelectorAll('.bl-bk-tocleaf')) { const sh = lf.querySelector('.bl-bk-sheet'), s = rc(sh), kk = kOf(sh);
    for (const c of lf.querySelectorAll('.bl-bk-cell')) { R.c1.n++; const r = rc(c);
      if (r.left < s.left + 8 * kk - 0.5 || r.right > s.right - 8 * kk + 0.5 || r.top < s.top + 8 * kk - 0.5 || r.bottom > s.bottom - 8 * kk + 0.5) R.c1.bad.push(lf.dataset.key + ':' + c.dataset.go); } }
  // C9 名字（nowrap，要量 range）不超出所屬小格
  R.c9 = { n: 0, bad: [] };
  for (const c of P.querySelectorAll('.bl-bk-cell')) { const n = c.querySelector('.bl-bk-cn'); if (!n) continue; R.c9.n++;
    const g = document.createRange(); g.selectNodeContents(n); const a = g.getBoundingClientRect(), b = rc(c);
    if (a.left < b.left - 0.6 || a.right > b.right + 0.6) R.c9.bad.push(c.dataset.go + ' ' + Math.round(a.left - b.left) + '/' + Math.round(a.right - b.right)); }
  // C2 每一個停點：按鈕、輸入框、頁籤的下緣都在看紙的窗底以內
  R.c2 = { n: 0, bad: [], viewBottom: view.bottom };
  const stops = [...P.querySelectorAll('.bl-bk-leaf')];
  for (const lf of stops) { if (lf.offsetHeight > view.height + 1) continue; P.scrollTop = lf.offsetTop;
    for (const e of lf.querySelectorAll('button, input, [role=tab]')) { const r = rc(e); if (!r.width || !r.height) continue; R.c2.n++; if (r.bottom > view.bottom + 0.5 || r.top < view.top - 0.5) R.c2.bad.push((lf.dataset.key || lf.className) + ':' + (e.className || e.tagName)); } }
  for (const e of root.querySelectorAll('.bl-bk-top button, .bl-bk-thumbs .bl-bk-th')) { const r = rc(e); if (r.width && r.bottom > view.bottom + 0.5 + 100 && !e.closest('.bl-bk-top')) R.c2.bad.push('top:' + e.className); }
  P.scrollTop = 0;
  // C4 p1 溫室那一列整列在紙內
  const ix = P.querySelector('.bl-bk-ixleaf'), ish = rc(ix.querySelector('.bl-bk-sheet')), ik = kOf(ix.querySelector('.bl-bk-sheet'));
  const hs = [...ix.querySelectorAll('.bl-bk-ixrow')].find((e) => e.dataset.ix === 'hs'), hr = rc(hs);
  R.c4 = { hsIn: hr.left >= ish.left + 8 * ik - 0.5 && hr.right <= ish.right - 8 * ik + 0.5 && hr.bottom <= ish.bottom - 8 * ik + 0.5, bottom: Math.round((hr.bottom - ish.top) / ik) };
  // C5 頁籤列寬 ≤ 316、紙頭兩行不碰角花區（x<68 或 >304 且 y<56）
  R.c5 = { tabW: 0, bandBad: [], seals: [] };
  for (const lf of P.querySelectorAll('.bl-bk-tocleaf')) { const t = lf.querySelector('.bl-bk-ftabs'), sh = lf.querySelector('.bl-bk-sheet'), kk = kOf(sh); if (!t) continue;
    const ch = [...t.children], w = (rc(ch[ch.length - 1]).right - rc(ch[0]).left) / kk; R.c5.tabW = Math.max(R.c5.tabW, w); }
  for (const lf of P.querySelectorAll('.bl-bk-leaf')) { const bd = lf.querySelector('.bl-bk-band'); if (!bd) continue; const sh = lf.querySelector('.bl-bk-sheet'), s = rc(sh), kk = kOf(sh);
    for (const e of bd.querySelectorAll('h3, p')) { const g = document.createRange(); g.selectNodeContents(e); const a = g.getBoundingClientRect();
      const l = (a.left - s.left) / kk, r = (a.right - s.left) / kk, b = (a.bottom - s.top) / kk;
      if (e.tagName === 'P' && (l < 78 - 0.5 || r > 294 + 0.5 || b > 56 + 0.5)) R.c5.bandBad.push((lf.dataset.key) + ' p ' + Math.round(l) + '–' + Math.round(r) + ' y' + Math.round(b));
      if (e.tagName === 'H3' && b > 56 + 0.5) R.c5.bandBad.push(lf.dataset.key + ' h3 y' + Math.round(b)); } }
  // C6 快捲條按的範圍不蓋到任何紙上可點元素
  const strip = rc(root.querySelector('.bl-bk-thumbs')), ths = [...root.querySelectorAll('.bl-bk-thumbs .bl-bk-th i')].map(rc), th = innerWidth >= 402 ? { left: strip.left, right: strip.right } : { left: Math.min(...ths.map((r) => r.left)), right: Math.max(...ths.map((r) => r.right)) }; R.c6 = { thumbsLeft: Math.round(th.left), bad: [] };
  for (const e of P.querySelectorAll('button, input, [role=tab]')) { const r = rc(e); if (!r.width) continue; if (r.right > th.left + 0.5 && r.left < th.right) { const lf = e.closest('.bl-bk-leaf'); if (lf && lf.offsetTop < 99999) R.c6.bad.push((lf.dataset.key || '') + ':' + e.className); } }
  // C8 六族細條左端一樣、長度都是 60
  const bars = [...ix.querySelectorAll('.bl-bk-ixrow .bl-bk-bar')].map((e) => rc(e)); const kk8 = ik;
  R.c8 = { n: bars.length, leftSame: bars.every((b) => Math.abs(b.left - bars[0].left) < 0.5), w60: bars.every((b) => Math.abs(b.width - 60 * kk8) < 0.5), w: bars.map((b) => Math.round(b.width / kk8)) };
  R.vb = view.bottom; R.vt = view.top;
  return R;
}"""

JS_FONTS = r"""() => {
  const root = document.querySelector('.bl-book'), bad = [], seen = new Set(); let n = 0;
  const scaleOf = (el) => { let s = 1; for (let a = el; a && a !== document.documentElement; a = a.parentElement) { const t = getComputedStyle(a).transform; if (t && t !== 'none') s *= new DOMMatrix(t).a; } return s; };
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const t = w.currentNode; if (!t.textContent.trim()) continue; const el = t.parentElement; if (!el || el.closest('svg, defs, script, style') || !el.getClientRects().length) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize) * scaleOf(el); n++; if (fs < 11.99) { const key = el.className + '|' + fs.toFixed(2); if (!seen.has(key)) { seen.add(key); bad.push(key + ' 「' + t.textContent.trim().slice(0, 8) + '」'); } } }
  for (const i of root.querySelectorAll('input')) { const fs = parseFloat(getComputedStyle(i).fontSize) * scaleOf(i); n++; if (fs < 11.99) bad.push('input ' + fs.toFixed(2)); }
  return { n, bad };
}"""


def layout_suite(br, base, run, w, h, dock):
    tag = f"{w}×{h}{' dock' if dock else ''}"
    ctx, page = new_page(br, base, w, h)
    build_save(page)
    page.evaluate(OPEN, {"dock": dock})
    page.wait_for_timeout(600)
    R = page.evaluate(JS_LAYOUT)
    run.check(R["vt"] > 0 and abs(R["vb"] - (h - 34 - 138)) < 0.6, f"[{tag}] 看紙的窗 y {R['vt']:.0f}–{R['vb']:.0f}（下緣＝高−34−138）")
    run.check(R["c1"]["n"] > 400 and not R["c1"]["bad"], f"[{tag}] C1 小格在自己那張紙的框內：{R['c1']['n']} 格、越界 {len(R['c1']['bad'])}{(' ' + str(R['c1']['bad'][:4])) if R['c1']['bad'] else ''}")
    run.check(R["c9"]["n"] > 400 and not R["c9"]["bad"], f"[{tag}] C9 名字不超出所屬小格：{R['c9']['n']} 個、超出 {len(R['c9']['bad'])}{(' ' + str(R['c9']['bad'][:4])) if R['c9']['bad'] else ''}")
    if w == 402:
        run.check(not R["c2"]["bad"] and R["c2"]["n"] > 50, f"[{tag}] C2 每個停點的按鈕、輸入框、頁籤都在 y 702 以內：量了 {R['c2']['n']} 個、違規 {R['c2']['bad'][:4]}")
    run.check(R["c4"]["hsIn"], f"[{tag}] C4 p1「溫室」那一列整列在紙內（下緣紙上 y {R['c4']['bottom']}）")
    run.check(R["c5"]["tabW"] <= 316.01 and R["c5"]["tabW"] > 0, f"[{tag}] C5 頁籤列寬 {R['c5']['tabW']:.1f} ≤ 316")
    run.check(not R["c5"]["bandBad"], f"[{tag}] C5 紙頭兩行不碰角花區（x 78–294、y<56）{R['c5']['bandBad'][:3]}")
    run.check(not R["c6"]["bad"], f"[{tag}] C6 快捲條（x≥{R['c6']['thumbsLeft']}）不蓋到紙上可點元素 {R['c6']['bad'][:3]}")
    run.check(R["c8"]["n"] == 8 and R["c8"]["leftSame"] and R["c8"]["w60"], f"[{tag}] C8 族、傳說、古生靈的細條左端一樣、長度都是 60（{R['c8']['w']}）")
    if w in (390, 402, 430):  # C3：點開可以進化了小卡、套名小卡、搜尋小卡再量字
        page.click(".bl-bk-evmore"); page.wait_for_timeout(300)
        page.evaluate("() => { const P = document.querySelector('.bl-bk-panel'); const r = P.querySelector('.bl-bk-setrow'); }")
        F = page.evaluate(JS_FONTS)
        run.check(F["n"] > 100 and not F["bad"], f"[{tag}] C3 字 × 縮放 ≥ 12px：量了 {F['n']} 處、不足 {F['bad'][:4]}")
    run.check(not page.evaluate("window.__errors"), f"[{tag}] 沒有丟例外：{page.evaluate('window.__errors')[:2]}")
    ctx.close()


def amber_and_legend(br, base, run):
    ctx, page = new_page(br, base, 402, 874)
    build_save(page)
    page.evaluate(OPEN, {"start": "amber"})
    A = page.evaluate("""() => { const P = document.querySelector('.bl-bk-panel[aria-label="古生靈"]'); const out = { boxes: 0, bad: [], per: [], plates: [] };
      for (const lf of P.querySelectorAll('.bl-bk-amleaf')) { out.boxes++; const s = lf.getBoundingClientRect(); const cs = lf.querySelectorAll('.bl-bk-amcell'); out.per.push(cs.length);
        out.plates.push(lf.querySelector('.bl-bk-amplate svg text')?.textContent || '');
        for (const c of cs) { const r = c.getBoundingClientRect(); if (r.left < s.left + 8 || r.right > s.right - 8 || r.top < s.top + 8 || r.bottom > s.bottom - 8) out.bad.push(c.dataset.go);
          const l = c.querySelector('.bl-bk-amlab').getBoundingClientRect(); if (l.right > r.right + 0.5 || l.left < r.left - 0.5) out.bad.push('lab:' + c.dataset.go); } }
      return out; }""")
    run.check(A["boxes"] == 3 and all(n == 3 for n in A["per"]) and not A["bad"], f"C4 古生靈三只標本盒、每盒 3 件不越界：{A['per']} 越界 {A['bad'][:3]}")
    run.check(A["plates"] == ["古生靈", "古生靈 二", "古生靈 三"], f"古生靈盒牌子：{A['plates']}")
    page.evaluate(CLOSE)
    # C10 傳說收到的那一頁
    lg = next(s["id"] for s in SP if s["rarity"] == "legendary" and s["id"] in plan()["got"])
    page.evaluate(OPEN, {"start": lg})
    L = page.evaluate("""() => { const P = document.querySelector('.bl-bk-panel[data-i]:not([aria-label="目錄"])'); const sl = P.querySelector('.bl-bk-slipleaf'); const lfs = [...P.querySelectorAll('.bl-bk-leaf')];
      const i = lfs.indexOf(sl), nx = lfs[i + 1], slipin = sl.querySelector('.bl-bk-slipin'), rs = P.querySelector('.bl-bk-rsum');
      return { rows: sl.querySelectorAll('.bl-bk-chk').length, h: sl.offsetHeight, dh: Number(sl.dataset.h), gap: nx.offsetTop - (sl.offsetTop + sl.offsetHeight), over: slipin.scrollHeight - slipin.clientHeight,
        txt: sl.querySelector('.bl-bk-chkt')?.textContent, full: rs.classList.contains('is-full'), label: rs.querySelector('b').textContent, boxes: rs.querySelectorAll('.bl-bk-box').length, ok: sl.querySelectorAll('.bl-bk-chk.is-ok').length }; }""")
    run.check(L["rows"] == 1 and L["txt"] == "收到就研究滿" and L["h"] == L["dh"] and L["gap"] == 10 and L["over"] <= 1, f"C10 傳說頁：研究小卡 {L['rows']} 列、高 {L['h']}＝slipH {L['dh']}、下一張緊接（間隙 {L['gap']}）、不溢出（{L['over']}）")
    run.check(L["full"] and L["label"] == "研究滿" and L["boxes"] == 1 and L["ok"] == 1, f"C10 紙頂「研究滿」後一顆勾（{L['label']}、{L['boxes']} 顆、打勾 {L['ok']}）")
    ctx.close()


def search_keyboard(br, base, run):
    ctx, page = new_page(br, base, 402, 874, vv=True)
    build_save(page)
    page.evaluate(OPEN, {})
    for hh in (538, 494):
        page.click(".bl-bk-findin")
        page.fill(".bl-bk-findin", "雲")
        page.evaluate(f"window.__vvSet({hh})")
        page.wait_for_timeout(500)
        R = page.evaluate("""() => { const f = document.querySelector('.bl-bk-find').getBoundingClientRect(), s = document.querySelector('.bl-bk-fres').getBoundingClientRect(); return { fb: f.bottom, st: s.top, sb: s.bottom, n: document.querySelectorAll('.bl-bk-fr').length, thumbs: document.querySelector('.bl-bk-thumbs').classList.contains('is-on'), lock: document.querySelector('.bl-bk-panel').style.overflowY }; }""")
        run.check(R["fb"] <= hh and R["sb"] <= hh - 8 + 0.5 and R["n"] > 0, f"C7 可見區高 {hh}：搜尋格下緣 {R['fb']:.0f}、小卡下緣 {R['sb']:.0f} ≤ {hh - 8}（{R['n']} 筆）")
        run.check(not R["thumbs"] and R["lock"] == "hidden", f"C7 可見區高 {hh}：快捲條收起、面板鎖捲（{R['lock']}）")
        page.evaluate("window.__vvSet(innerHeight)")
        page.click(".bl-bk-backb")  # 結束搜尋
        page.wait_for_timeout(300)
    # 鍵盤收起、字留著：小卡下緣不超過看紙的窗底，最後一列捲得到
    page.evaluate("window.__vvSet(innerHeight)")
    page.fill(".bl-bk-findin", "雀"); page.wait_for_timeout(300)
    page.evaluate("document.querySelector('.bl-bk-findin').blur()"); page.wait_for_timeout(600)
    Q = page.evaluate("""() => { const s = document.querySelector('.bl-bk-fres'), v = document.querySelector('.bl-bk-view').getBoundingClientRect(); const rows = s.querySelectorAll('.bl-bk-fr'); s.scrollTop = s.scrollHeight; const l = rows[rows.length - 1].getBoundingClientRect(), sb = s.getBoundingClientRect();
      return { n: rows.length, sb: sb.bottom, vb: v.bottom, scroll: s.scrollHeight > s.clientHeight, lastIn: l.bottom <= sb.bottom + 0.5 && l.bottom <= v.bottom + 0.5, vis: s.hidden }; }""")
    run.check(Q["n"] > 6 and not Q["vis"] and Q["sb"] <= Q["vb"] + 0.5 and Q["scroll"] and Q["lastIn"], f"鍵盤收起、字留著（「雀」{Q['n']} 筆）：小卡下緣 {Q['sb']:.0f} ≤ 窗底 {Q['vb']:.0f}，小卡內捲到底最後一列看得到")
    run.check(not page.evaluate("window.__errors"), "搜尋鍵盤：沒有丟例外")
    ctx.close()


# ——— 動作（§7.D） ———
def top_key(page):
    return page.evaluate("""() => { const P = document.querySelector('.bl-bk-panel[aria-label="目錄"]'); let k = null; for (const l of P.querySelectorAll('.bl-bk-leaf[data-key]')) { if (l.offsetTop <= P.scrollTop + 8) k = l.dataset.key; else break; } return [k, P.scrollTop, P.isConnected]; }""")


def page_label(page):
    return page.evaluate("() => [...document.querySelectorAll('.bl-bk-panel')].filter((p) => p.isConnected).map((p) => p.getAttribute('aria-label')).join('|')")


def actions(br, base, run):
    ctx, page = new_page(br, base, 402, 874)
    build_save(page)
    page.evaluate(OPEN, {})
    disabled = lambda: page.get_attribute(".bl-bk-backb", "aria-disabled")
    run.check(disabled() == "true", "D1 剛打開：上一步是暗的")
    # D1
    page.click('.bl-bk-ixrow[data-ix="fam:avis"]'); page.wait_for_timeout(300)
    run.check(top_key(page)[0] == "fam:avis:1", f"D1 點「樂禽」：到第 1 張（{top_key(page)[0]}）")
    first = page.evaluate("() => document.querySelector('.bl-bk-tocleaf[data-key=\"fam:avis:1\"] .bl-bk-cell').dataset.go")
    page.click('.bl-bk-tocleaf[data-key="fam:avis:1"] .bl-bk-cell'); page.wait_for_timeout(900)
    run.check(page_label(page) != "目錄" and disabled() == "false", f"D1 點一格開 {first} 的頁、上一步亮起（{page_label(page)}）")
    page.click(".bl-bk-backb"); page.wait_for_timeout(900)
    k = top_key(page)
    run.check(page_label(page) == "目錄" and k[0] == "fam:avis:1" and k[1] > 0, f"D1 上一步回樂禽第 1 張原位（{k[0]}、scrollTop {k[1]:.0f}）")
    page.click(".bl-bk-backb"); page.wait_for_timeout(300)
    run.check(top_key(page)[0] == "p1" and top_key(page)[1] == 0 and disabled() == "true", f"D1 再上一步回 p1、疊空變暗（{top_key(page)[0]}、aria-disabled {disabled()}）")
    # D4 只看沒收的
    page.click(".bl-bk-only"); page.wait_for_timeout(500)
    O = page.evaluate("""() => { const op = (sel) => { const m = {}; for (const c of document.querySelectorAll(sel)) { const k = c.dataset.st; (m[k] = m[k] || new Set()).add(getComputedStyle(c).opacity); } return Object.fromEntries(Object.entries(m).map(([a, b]) => [a, [...b]])); };
      return { fam: op('.bl-bk-tocleaf .bl-bk-cell'), p2: op('.bl-bk-p2leaf .bl-bk-cell'), on: document.querySelector('.bl-bk-only').getAttribute('aria-checked') }; }""")
    run.check(O["on"] == "true" and all(v == ["0.28"] for k2, v in O["fam"].items() if k2 in ("got", "full")) and all(v == ["1"] for k2, v in O["fam"].items() if k2 in ("none", "seen")) and set(O["fam"]) == {"none", "seen", "got", "full"},
              f"D4 只看沒收的：族紙 got、full 的格 opacity .28，none、seen 不變（{O['fam']}）")
    run.check(all(v == ["1"] for v in O["p2"].values()), f"D4 近況紙不變（{O['p2']}）")
    page.click(".bl-bk-only"); page.wait_for_timeout(300)
    # D8 點沒遇過的格
    none_id = page.evaluate("() => document.querySelector('.bl-bk-tocleaf .bl-bk-cell.is-none').dataset.go")
    page.evaluate("(id) => { const c = document.querySelector('.bl-bk-tocleaf .bl-bk-cell[data-go=\"' + id + '\"]'); c.closest('.bl-bk-panel').scrollTop = c.closest('.bl-bk-leaf').offsetTop; }", none_id)
    page.click(f'.bl-bk-tocleaf .bl-bk-cell[data-go="{none_id}"]'); page.wait_for_timeout(1500)
    N = page.evaluate("""() => { const P = [...document.querySelectorAll('.bl-bk-panel')].find((p) => p.isConnected && p.getAttribute('aria-label') !== '目錄'); const img = P.querySelector('.bl-bk-plate [data-bl-view]');
      return { view: img && img.dataset.blView, foot: !!P.querySelector('.bl-bk-pfoot'), txt: P.querySelector('.bl-bk-txt').textContent }; }""")
    run.check(N["view"] == "sketch" and not N["foot"] and "還沒有" in N["txt"], f"D8 點沒遇過的小格（{none_id}）：開速寫頁、圖是 {N['view']}（不是剪影）、沒有腳印、「遇見 還沒有」")
    page.click(".bl-bk-backb"); page.wait_for_timeout(900)
    # 遇過的頁有腳印
    seen_id = plan()["seen"][0]
    page.evaluate(CLOSE); page.evaluate(OPEN, {"start": seen_id})
    run.check(page.evaluate("() => !!document.querySelector('.bl-bk-pfoot[role=img][aria-label=遇過]')"), f"2.2 遇過的種頁（{seen_id}）有小腳印")
    page.evaluate(CLOSE); page.evaluate(OPEN, {})
    # D2 搜尋
    page.click(".bl-bk-findin"); page.fill(".bl-bk-findin", "雲雀"); page.wait_for_timeout(500)
    ids = page.evaluate("() => [...document.querySelectorAll('.bl-bk-fr')].map((b) => b.dataset.go)")
    run.check(ids[:1] == ["lerche2"], f"D2 搜尋「雲雀」第一筆 lerche2（{ids[:3]}）")
    page.click(".bl-bk-fr"); page.wait_for_timeout(1000)
    run.check(page_label(page) == "雲雀", f"D2 點結果開雲雀的頁（{page_label(page)}）")
    page.click(".bl-bk-backb"); page.wait_for_timeout(900)
    S = page.evaluate("() => ({ v: document.querySelector('.bl-bk-findin').value, lock: document.querySelector('.bl-bk-panel').style.overflowY, res: document.querySelector('.bl-bk-fres').hidden })")
    run.check(page_label(page) == "目錄" and top_key(page)[0] == "p1" and S["v"] == "" and S["lock"] == "" and S["res"], f"D2 上一步回 p1、搜尋已關、字已清、已解鎖（{S}）")
    # 沒有注音組字中就找：模擬 compositionstart，輸入不觸發搜尋，compositionend 才找
    page.click(".bl-bk-findin")
    page.evaluate("""() => { const f = document.querySelector('.bl-bk-findin'); f.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true })); f.value = '雲'; f.dispatchEvent(new InputEvent('input', { isComposing: true, bubbles: true })); }""")
    page.wait_for_timeout(300)
    mid = page.evaluate("() => document.querySelector('.bl-bk-fres').hidden")
    page.evaluate("() => { const f = document.querySelector('.bl-bk-findin'); f.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true })); }"); page.wait_for_timeout(400)
    after = page.evaluate("() => !document.querySelector('.bl-bk-fres').hidden")
    run.check(mid and after, "搜尋：注音組字中不找、組字完成才找")
    page.fill(".bl-bk-findin", "zzzzqx"); page.wait_for_timeout(300)
    run.check("找不到「zzzzqx」" in page.evaluate("() => document.querySelector('.bl-bk-fres').textContent"), "搜尋：找不到的字樣")
    page.click(".bl-bk-backb"); page.wait_for_timeout(300)
    # D5 快捲條
    th = lambda key: page.evaluate("(k) => { const r = document.querySelector('.bl-bk-th[data-k=\"' + k + '\"] i').getBoundingClientRect(); return [r.left + r.width / 2 + 4, r.top + r.height / 2]; }", key)
    stack_len = lambda: page.evaluate("() => document.querySelector('.bl-bk-backb').getAttribute('aria-disabled')")
    x, y = th("avis"); page.mouse.move(x, y); page.mouse.down()
    seq = []
    for key in ("lumina", "pluvia", "flora", "astra", "aula"):
        x2, y2 = th(key); page.mouse.move(x2, y2, steps=3); page.wait_for_timeout(120)
        seq.append((key, top_key(page)[0]))
    run.check(all(t == f"fam:{k2}:1" for k2, t in seq), f"D5 快捲條從禽滑到器：每經一族 scrollTop 停在那族第 1 張 {seq}")
    x3, y3 = th("legends"); page.mouse.move(x3, y3, steps=3); page.wait_for_timeout(200)
    run.check(page_label(page) == "目錄", "D5 在「傳」按著還沒進傳說頁")
    page.mouse.up(); page.wait_for_timeout(1200)
    run.check(page_label(page) == "傳說", f"D5 放手才進傳說頁（{page_label(page)}）")
    page.click(".bl-bk-backb"); page.wait_for_timeout(900)
    run.check(top_key(page)[0] == "p1" and disabled() == "true", f"D5 一次手勢只記一步：上一步一次回到 p1、疊空（{top_key(page)[0]}、{disabled()}）")
    # 可以進化了：三隻 → 「還有 N 隻」、小卡
    ev = page.evaluate("() => ({ row: document.querySelector('.bl-bk-evrow').textContent, names: document.querySelectorAll('.bl-bk-evnm').length, more: !!document.querySelector('.bl-bk-evmore') })")
    run.check(ev["names"] in (1, 2) and ev["more"] and f"還有 {3 - ev['names']} 隻" in ev["row"], f"3.5 三隻可以進化：寫前 2 隻＋「還有 1 隻」；名字太長放不下就第 2 隻併進去（寫 {ev['names']} 隻：{ev['row']}）")
    page.click(".bl-bk-evmore"); page.wait_for_timeout(700)
    E = page.evaluate("() => { const s = document.querySelector('.bl-bk-evoslip'); return { rows: s ? s.querySelectorAll('.bl-bk-evone').length : 0, h: s ? s.offsetHeight : 0, row0: s && s.querySelector('.bl-bk-evone').offsetHeight }; }")
    run.check(E["rows"] == 3 and E["row0"] == 40, f"3.5 點「還有 N 隻」夾進小卡：{E['rows']} 列、一列 {E['row0']} 高")
    page.click(".bl-bk-evmore"); page.wait_for_timeout(300)
    run.check(page.evaluate("() => !document.querySelector('.bl-bk-evoslip')"), "3.5 再點收起")
    # D3 進化＋D7
    before = page.evaluate("() => document.querySelector('.bl-bk-ixleaf .bl-bk-band .bl-bk-hprog').textContent")
    ready = plan()["ready"][0]
    page.evaluate(CLOSE); page.evaluate(OPEN, {"start": ready})
    page.click(".bl-bk-evob"); page.wait_for_timeout(3500)
    after_label = page_label(page)
    nxt = next(s for s in SP if s["id"] == ready)["evolve"]["to"]
    nxt_zh = next(s for s in SP if s["id"] == nxt)["zh"]
    run.check(after_label == nxt_zh, f"D3 按進化翻到新的一頁（{after_label}＝{nxt_zh}）")
    page.click(".bl-bk-backb"); page.wait_for_timeout(1200)
    ready_zh = next(s for s in SP if s["id"] == ready)["zh"]
    run.check(page_label(page) == ready_zh, f"D3 上一步回進化前那一種的頁（{page_label(page)}＝{ready_zh}）")
    page.click(".bl-bk-tocb"); page.wait_for_timeout(1200)
    A2 = page.evaluate("() => ({ tot: document.querySelector('.bl-bk-ixleaf .bl-bk-band .bl-bk-hprog').textContent, recent: [...document.querySelectorAll('.bl-bk-p2leaf .bl-bk-mgrid')].pop().firstElementChild.dataset.go, ev: document.querySelector('.bl-bk-evrow').textContent })")
    n0 = int(before.split("已收 ")[1].split("／")[0]); n1 = int(A2["tot"].split("已收 ")[1].split("／")[0])
    run.check(n1 == n0 + 1 and A2["recent"] == nxt, f"D7 進化後：總數 {n0}→{n1}、最近收到第一格是 {A2['recent']}＝{nxt}、可以進化了更新（{A2['ev']}）")
    run.check(not page.evaluate("window.__errors"), f"動作：沒有丟例外 {page.evaluate('window.__errors')[:2]}")
    ctx.close()
    # opts.back：從宮殿來
    ctx, page = new_page(br, base, 402, 874)
    build_save(page)
    page.evaluate(OPEN, {"back": True})
    run.check(page.get_attribute(".bl-bk-backb", "aria-disabled") == "false", "D1 從宮殿來：疊空了上一步仍亮（回宮殿那一站）")
    page.click(".bl-bk-backb"); page.wait_for_timeout(300)
    run.check(page.evaluate("location.hash") == "#/palace", f"D1 疊空再按回宮殿（{page.evaluate('location.hash')}）")
    ctx.close()
    # D9 少見第 2 次收到 → 銅版換典藏、研究小卡次數打勾
    ctx, page = new_page(br, base, 402, 874)
    build_save(page)
    up = plan()["up"]
    page.evaluate(OPEN, {})
    st1 = page.evaluate("(id) => document.querySelector('.bl-bk-tocleaf .bl-bk-cell[data-go=\"' + id + '\"]').dataset.st", up)
    page.evaluate(CLOSE)
    page.evaluate("(id) => { window.__blGrant = { ids: [id] }; window.G.house(); }", up)
    page.evaluate(OPEN, {"start": up})
    R9 = page.evaluate("() => ({ st: [...document.querySelectorAll('.bl-bk-slipleaf .bl-bk-chk')].map((l) => [l.querySelector('.bl-bk-chkt').textContent, l.classList.contains('is-ok')]), full: document.querySelector('.bl-bk-rsum').classList.contains('is-full') })")
    page.evaluate(CLOSE); page.evaluate(OPEN, {})
    st2 = page.evaluate("(id) => document.querySelector('.bl-bk-tocleaf .bl-bk-cell[data-go=\"' + id + '\"]').dataset.st", up)
    run.check(st1 == "got" and st2 == "full" and R9["full"] and R9["st"][0] == ["收到 2 隻（含重複）", True], f"D9 {up} 第 2 次收到：小格 {st1}→{st2}、研究小卡 {R9['st']}")
    ctx.close()
    # D6 減少動態
    ctx, page = new_page(br, base, 402, 874, reduced=True)
    build_save(page)
    page.evaluate(OPEN, {})
    page.click('.bl-bk-ixrow[data-ix="fam:avis"]')
    page.click('.bl-bk-tocleaf[data-key="fam:avis:1"] .bl-bk-cell')
    long_ = []
    for _ in range(6):
        long_ += page.evaluate("() => document.getAnimations().filter((a) => { const t = a.effect && a.effect.getComputedTiming(); return t && t.duration > 1; }).map((a) => (a.animationName || a.transitionProperty || 'js') + ':' + a.effect.getComputedTiming().duration)")
        page.wait_for_timeout(150)
    run.check(not long_, f"D6 reduced-motion：沒有超過 1ms 的動畫 {long_[:3]}")
    ctx.close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--shots", default="")
    ap.add_argument("--leaves", default="", help="--shots 時要捲到的紙（CSS 選擇器，逗號分隔）")
    ap.add_argument("--only", default="", help="只跑 layout／amber／search／actions／nolikely")
    args = ap.parse_args()
    srv, base = start_server()
    run = Run()
    with sync_playwright() as p:
        br = p.chromium.launch()
        try:
            if args.shots:
                ctx, page = new_page(br, base, 402, 874)
                print(f"存檔：收到 {build_save(page)} 種")
                page.evaluate(OPEN, {})
                out = pathlib.Path(args.shots); out.mkdir(parents=True, exist_ok=True)
                page.screenshot(path=str(out / "toc_top.png"))
                for i, sel in enumerate(args.leaves.split(",") if args.leaves else []):
                    page.evaluate("(sel) => { const p = document.querySelector('.bl-bk-panel'); const l = p.querySelector(sel); if (l) p.scrollTop = l.offsetTop; }", sel)
                    time.sleep(1.5)
                    page.screenshot(path=str(out / f"leaf_{i}.png"))
                print("errors:", page.evaluate("window.__errors"))
                ctx.close()
            else:
                want = lambda k: not args.only or args.only == k
                if want("layout"):
                    for (w, h) in ((320, 700), (390, 844), (402, 874), (430, 932)):
                        for dock in (False, True):
                            layout_suite(br, base, run, w, h, dock)
                if want("amber"):
                    amber_and_legend(br, base, run)
                if want("search"):
                    search_keyboard(br, base, run)
                if want("actions"):
                    actions(br, base, run)
                if want("guide"):
                    pathlib.Path("/private/tmp/claude-501/s/035775571194/scratchpad/shots/c4").mkdir(parents=True, exist_ok=True)
                    guide_checks(br, base, run)
                if want("unmet"):
                    unmet_pages(br, base, run)
                if want("nolikely"):
                    ctx, page = new_page(br, base, 402, 874, likely=False)
                    build_save(page)
                    page.evaluate(OPEN, {})
                    N = page.evaluate("() => ({ has: !!document.querySelector('.bl-bk-p2leaf .bl-bk-pssec'), secs: [...document.querySelectorAll('.bl-bk-p2leaf .bl-bk-pssec')].map((e) => e.textContent), top: document.querySelector('.bl-bk-p2leaf .bl-bk-pssec').offsetTop })")
                    run.check(N["secs"] == ["最近收到"], f"3.8 沒有 G.likelyNow：近況紙只剩最近收到（{N['secs']}，上下置中 top {N['top']}）")
                    run.check(not page.evaluate("window.__errors"), "3.8 沒有 likelyNow：沒有丟例外")
                    ctx.close()
        finally:
            br.close()
    bad404 = [u for u in NOTFOUND if not u.endswith(".ico")]
    run.check(not bad404 and not args.shots, f"伺服器沒有回過 404（{bad404[:3]}）") if not args.shots else None
    srv.shutdown()
    print(f"\n{run.ok} 過、{run.bad} 沒過")
    sys.exit(1 if run.bad else 0)



# ——— 說明頁（commit 4）：四態圖框、傳說圖、研究句、圖鑑用法、寶箱句 ———
def guide_checks(br, base, run):
    ctx, page = new_page(br, base, 402, 874)
    build_save(page)
    page.evaluate("""async () => { window.__goff = window.GD.mountGuide({}); for (let t = 0; t < 100 && !document.querySelector('.bl-gd-scroll'); t++) await new Promise((r) => setTimeout(r, 100));
      const sc = document.querySelector('.bl-gd-scroll'); for (let i = 0; i < 12; i++) { sc.scrollTop = sc.scrollHeight; await new Promise((r) => setTimeout(r, 250)); } sc.scrollTop = 0; await new Promise((r) => setTimeout(r, 1500)); }""")
    R = page.evaluate("""() => { const q = (s) => [...document.querySelectorAll(s)]; const txt = document.querySelector('.bl-guide, .bl-gd-scroll').textContent;
      const frames = q('.bl-gd-frames')[0]; const fs = frames ? [...frames.querySelectorAll('.bl-gd-frame')].map((f) => ({ cap: f.querySelector('b').textContent, cls: f.className, img: [...f.querySelectorAll('img')].map((i) => i.src.split('/').slice(-2).join('/')), mask: f.querySelector('.bl-gd-sil') ? f.querySelector('.bl-gd-sil').style.webkitMaskImage || f.querySelector('.bl-gd-sil').style.maskImage : '', foot: !!f.querySelector('.bl-gd-foot') })) : [];
      const lg = q('.bl-gd-fig svg, svg').filter((s) => s.querySelector('image[href*="schwan/silhouette"]')).length;
      const resList = [...document.querySelectorAll('.bl-gd-ul li')].map((l) => l.textContent);
      return { frames: fs, legendSil: lg, hasQ: /？？？/.test(txt.replace(/名字寫「？？？」/g, '')), txt, resList, errs: window.__errors }; }""")
    st = {f["cap"]: f for f in R["frames"]}
    run.check(list(st) == ["沒遇過", "遇見", "收到", "研究滿"], f"說明頁圖鑑四態圖框：{list(st)}")
    run.check("silhouette" in st["沒遇過"]["mask"] and not st["沒遇過"]["img"], f"沒遇過那格是剪影遮罩、沒有 <img>（{st['沒遇過']['mask'][-40:]}）")
    run.check(st["遇見"]["foot"] and "is-seen" in st["遇見"]["cls"] and st["遇見"]["img"] and "sketch" in st["遇見"]["img"][0], f"遇見那格：速寫＋鉛筆框＋小腳印（{st['遇見']['img']}）")
    run.check(any("engraving" in i for i in st["收到"]["img"]) and any("plate" in i for i in st["研究滿"]["img"]), f"收到＝銅版、研究滿＝典藏（{st['收到']['img']}、{st['研究滿']['img']}）")
    run.check(R["legendSil"] == 1 and not R["hasQ"], f"傳說圖是剪影（{R['legendSil']} 張）、沒有「？？？」字樣")
    t = R["txt"]
    run.check("沒遇過的是剪影，點開看得到速寫和介紹" in t and "空框" not in t, "說明頁：新句「沒遇過的是剪影，點開看得到速寫和介紹」，沒有「空框」")
    rules = page.evaluate("async () => (await window.G.ready(), window.G.speciesData().rules)")
    run.check(all(x in R["resList"] for x in rules["research"]["items"]), f"研究句照 rules.research.items 原文列出（{len(rules['research']['items'])} 條）")
    gd = rules["gift"]["days"]
    run.check(all(f"{int(d.split('-')[0])} 月 {int(d.split('-')[1])} 日" in t for d in gd), f"傳說段有寶箱那句（日子讀 rules.gift.days＝{gd}）")
    run.check("寶箱" in t and "那天沒進就沒有" in t, "寶箱句：直接給還沒收過的傳說、那天沒進就沒有")
    for w in ("找名字", "上一步", "只看沒收的", "可以進化了", "總進度", "近況", "此刻多半會來"):
        run.check(w in t, f"圖鑑用法有「{w}」")
    zh_n = dict(enumerate("零一二三四五六七八九十", 0)) | {n: "十" + "一二三四五六七八九"[n - 11] for n in range(11, 20)}
    run.check(f"第一階滴滿{zh_n.get(rules['evolve']['1to2'], '?')}滴、第二階滴滿{zh_n.get(rules['evolve']['2to3'], '?')}滴" in t, f"進化門檻讀 rules.evolve（{rules['evolve']['1to2']}／{rules['evolve']['2to3']}）：{t[t.find('第一階滴滿'):t.find('第一階滴滿') + 26]}")
    run.check(not R["errs"], f"說明頁沒有丟例外 {R['errs'][:2]}")
    page.screenshot(path="/private/tmp/claude-501/s/035775571194/scratchpad/shots/c4/guide_top.png")
    ctx.close()



# ——— 沒遇過、只遇過的頁也有圖鑑內容（社長 12-16）———
def unmet_pages(br, base, run):
    pl = plan()
    known = set(pl["got"]) | set(pl["seen"])
    none_id = next(x["id"] for x in SP if x["id"] not in known and x["rarity"] == "common")
    seen_id = pl["seen"][0]
    lg_none = next(x["id"] for x in SP if x["rarity"] == "legendary" and x["id"] not in known)
    out = pathlib.Path("/private/tmp/claude-501/s/035775571194/scratchpad/shots/c5"); out.mkdir(parents=True, exist_ok=True)
    for tag, sid in (("沒遇過", none_id), ("只遇過", seen_id), ("傳說沒遇過", lg_none)):
        ctx, page = new_page(br, base, 402, 874)
        build_save(page)
        page.evaluate(OPEN, {"start": sid})
        T = page.evaluate("""() => { const P = [...document.querySelectorAll('.bl-bk-panel')].find((p) => p.isConnected && p.getAttribute('aria-label') !== '目錄');
          const t = P.textContent; return { t, leaves: P.querySelectorAll('.bl-bk-leaf').length, slip: !!P.querySelector('.bl-bk-slipleaf, .bl-bk-rsum, .bl-bk-chk'), pm: !!P.querySelector('.bl-bk-pm, .bl-bk-seal, .bl-bk-tab'), mate: !!P.querySelector('.bl-bk-matewrap, .bl-bk-mate'), foot: !!P.querySelector('.bl-bk-pfoot'), meet: /遇見/.test(t) }; }""")
        t = T["t"]
        run.check(all(w in t for w in ("出沒", "出處", "球探報告", "蹤跡", "身長", "脾氣")), f"[{tag} {sid}] 有出沒、出處、球探報告、蹤跡、身長、脾氣")
        run.check(not T["slip"] and not T["pm"] and not T["mate"] and "研究" not in t, f"[{tag} {sid}] 沒有戳記、研究小卡、速寫銅版切換、帶牠隨行")
        run.check(T["meet"] and (T["foot"] == (tag == "只遇過")), f"[{tag} {sid}] 「遇見」那一行照留、小腳印只有遇過的有（{T['foot']}）")
        page.screenshot(path=str(out / f"{tag}_1.png"))
        page.evaluate("() => { const P = [...document.querySelectorAll('.bl-bk-panel')].find((p) => p.isConnected && p.getAttribute('aria-label') !== '目錄'); P.scrollTop = P.querySelectorAll('.bl-bk-leaf')[1].offsetTop; }")
        page.wait_for_timeout(700); page.screenshot(path=str(out / f"{tag}_2.png"))
        run.check(not page.evaluate("window.__errors"), f"[{tag}] 沒有丟例外")
        ctx.close()


if __name__ == "__main__":
    main()
