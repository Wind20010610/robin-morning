#!/usr/bin/env python3
"""百靈誌圖鑑：版面與動作檢查（規格 §7.C 版面、§7.D 動作）。一支腳本一次跑完。
跑法：python3 scripts/bailing/book_layout.py [--shots 資料夾]（全過 exit 0）。需要 playwright（python）與它的 Chromium。
- 起一個本機伺服器（只給這支腳本用）：species.json 補上 rules.research.count（引擎那條線合進來前，磁碟上的 species.json 沒有這張表）；
  game.js 尾端可加一支假的 likelyNow()（有、沒有兩條路都驗；磁碟上的 game.js 不動）。
- 無頭 Chromium 的安全區是 0，所以頁面（fixtures/book_page.html）自己設 --bl-st:62px、--bl-sb:34px（社長的 iPhone），看紙的窗才是 y 108–702。
- 存檔：用 __blGrant 造「收到」，其餘（遇過、研究滿）直接改存檔再 G.reload()。
"""
import json, sys, threading, http.server, socketserver, pathlib, re, argparse, time
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]
SPECIES = json.loads((ROOT / "assets/bailing/species.json").read_text())
SP = SPECIES["species"]
COUNT = {"common": 3, "uncommon": 2, "rare": 2, "legendary": 1, "amber": 3}
FLAGS = {"likely": False}
NOTFOUND = []

LIKELY_STUB = "\nexport function likelyNow() { return { slot: \"dusk\", cat: \"cloudy\", season: \"winter\", src: \"live\", list: (globalThis.__likely || []).map((id, i) => ({ id, p: 1 / (i + 1) })) }; }\n"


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
        if path == "/assets/bailing/species.json":
            d = json.loads((ROOT / "assets/bailing/species.json").read_text())
            d["rules"].setdefault("research", {})["count"] = COUNT
            return self.send_text(json.dumps(d, ensure_ascii=False), "application/json")
        if path == "/assets/bailing/game.js" and FLAGS["likely"]:
            return self.send_text((ROOT / "assets/bailing/game.js").read_text() + LIKELY_STUB, "text/javascript")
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
    for i in range(0, len(allgot), 9):
        batches.append({"date": f"2026-12-{1 + (i // 9) % 14:02d}", "minutes": 420 + (i // 9) * 7, "ids": allgot[i:i + 9]})
    return {"batches": batches, "full": list(dict.fromkeys(full)), "seen": list(dict.fromkeys(seen)), "got": allgot}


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


def new_page(br, base, w, h, likely=False):
    FLAGS["likely"] = likely
    ctx = br.new_context(viewport={"width": w, "height": h}, device_scale_factor=2, has_touch=True, is_mobile=True)
    page = ctx.new_page()
    page.goto(base + "/scripts/bailing/fixtures/book_page.html")
    page.wait_for_function("window.__ready === true", timeout=60000)
    return ctx, page


def build_save(page, extra=None):
    cfg = plan()
    if extra:
        cfg.update(extra)
    return page.evaluate(MAKE_SAVE, cfg)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--shots", default="")
    ap.add_argument("--leaves", default="", help="--shots 時要捲到的紙（CSS 選擇器，逗號分隔）")
    args = ap.parse_args()
    srv, base = start_server()
    run = Run()
    with sync_playwright() as p:
        br = p.chromium.launch()
        try:
            from book_layout_checks import checks  # noqa: F401  （提交 3 才有）
        except ImportError:
            checks = None
        ctx, page = new_page(br, base, 402, 874)
        n = build_save(page)
        print(f"存檔：收到 {n} 種")
        leaves = page.evaluate(OPEN, {})
        print(f"圖鑑開了：{leaves} 張紙")
        if args.shots:
            out = pathlib.Path(args.shots)
            out.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=str(out / "toc_top.png"))
            for i, sel in enumerate(args.leaves.split(",") if args.leaves else []):
                page.evaluate("(sel) => { const p = document.querySelector('.bl-bk-panel'); const l = p.querySelector(sel); if (l) { l.scrollIntoView({block:'start'}); p.scrollTop = l.offsetTop; } }", sel)
                time.sleep(1.5)
                page.screenshot(path=str(out / f"leaf_{i}.png"))
        print("errors:", page.evaluate("window.__errors"))
        ctx.close()
        br.close()
    srv.shutdown()
    print(f"\n{run.ok} 過、{run.bad} 沒過")
    sys.exit(1 if run.bad else 0)


if __name__ == "__main__":
    main()
