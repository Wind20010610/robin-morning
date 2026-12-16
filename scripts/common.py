"""Shared helpers for the Robin Morning production scripts (stdlib only)."""
import datetime as dt
import json
import os
import re
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONTENT = os.path.join(ROOT, "content")
ISSUES = os.path.join(CONTENT, "issues")
RESERVE = os.path.join(CONTENT, "reserve")
# Reserve articles kept per column (editorial/RESERVE.md): a main column runs every day, a supplement twice a week,
# so the main columns keep one more. Lowered from 3/2 on 2026-11-04: reserves were used on four days in a month, all
# of them the quota running out, and every reserve costs a full Opus rewrite — the stock now covers a bad day, not three.
RESERVE_TARGET = {"main": 2, "verse": 2, "supplement": 1}
TARGET_NOTE = "正刊每欄 2 篇、副刊每欄 1 篇"
# {column: "YYYY-MM-DD"}: no new reserves for that column before this day, Taiwan time (RESERVE.md 寫法改了以後).
# Whoever changes a column's way of writing fills it in the same commit; the entry lapses by itself on that day.
RESERVE_PAUSE = {"artwork": "2026-11-23", "concept": "2026-11-27", "architecture": "2026-11-24", "philosophy": "2026-11-24", "civilization": "2026-11-25", "geography": "2026-12-09"}


def reserve_target(cfg, col):
    return RESERVE_TARGET.get(cfg["columns"][col]["group"], 2)


def reserve_pause(cfg, day=None):
    """({column: date} paused on `day` (default: today, Taiwan time), [lines on entries it could not read]). A paused
    column is never 不足 (reserve.py, plan_day.py); an unreadable date or an unknown column counts as no pause."""
    day = day or tw_now().date()
    paused, notes = {}, []
    if not isinstance(RESERVE_PAUSE, dict):  # a typo ({"x"}, [...], None) must not stop plan_day, which every shift runs
        return paused, ["RESERVE_PAUSE 不是 {欄位: 日期}（%r），當作沒有暫停。" % (RESERVE_PAUSE,)]
    for col, until in RESERVE_PAUSE.items():  # each entry on its own: one it cannot read is no pause and one line
        try:
            until = dt.date.fromisoformat(until)
        except Exception:  # noqa: BLE001 — a number, a list, None, "11/20": anything but "YYYY-MM-DD"
            notes.append("RESERVE_PAUSE 的 %s 日期看不懂（%r），當作沒有暫停。" % (col, until))
            continue
        if not isinstance(col, str) or col not in reserve_columns(cfg):  # a tuple, a number, None
            notes.append("RESERVE_PAUSE 的 %s 不是有備稿的欄位，當作沒有暫停。" % (col,))
        elif day < until:
            paused[col] = until
    return paused, notes
UA = "RobinMorningBot/1.0 (https://github.com/Wind20010610/robin-morning) python-urllib"
TW = dt.timezone(dt.timedelta(hours=8))
WEEKDAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
WEEKDAY_ZH = ["一", "二", "三", "四", "五", "六", "日"]

# Shifts (Taiwan time) — editorial/README.md. Shift 5 is the safety net: every column of the day.
GROUPS = {
    1: ["devotion", "music", "perio"],
    2: ["@supp0", "@supp2"],  # three supplements every day from 2026-11-03 (two on 11-02 only)
    3: ["@supp1", "football"],
    4: ["news", "football", "fm-watch", "cosmere-watch", "obituary"],  # news last thing at 05:17: the freshest it can be
    5: ["@all"],
}
# The night shifts that have to report for an issue (state/runs/<date>.json, report_run.py) — the one place that says
# so: late.py (a silent one on a Sunday is the quota), api_shift.py (the rescue) and report_run.py read it from here.
# Stopping a shift is taking its number out; GROUPS keeps its columns (週日補刊 runs plan_day --group 5).
SHIFTS = ("1", "2", "3", "4", "5")


def load_config():
    with open(os.path.join(CONTENT, "config.json"), encoding="utf-8") as f:
        return json.load(f)


def tw_now():
    return dt.datetime.now(TW)


def default_issue_date():
    """Routines run before noon Taiwan time for that day's issue; later runs prepare tomorrow's."""
    now = tw_now()
    d = now.date()
    if now.hour >= 12:
        d += dt.timedelta(days=1)
    return d


def parse_date(s):
    return dt.date.fromisoformat(s) if s else default_issue_date()


def issue_number(cfg, d):
    launch = dt.date.fromisoformat(cfg["launch_date"])
    return (d - launch).days + 1


def column_meta(cfg, col, d=None):
    """config.json's entry for a column as it stood on day d. A column that changed meaning keeps its old entry under
    "was", with the last day it applied in "until" (devotion: an essay until 2026-10-31, the verse and prayer since).
    None for a column config.json does not know."""
    meta = cfg["columns"].get(col)
    was = (meta or {}).get("was")
    if was and d is not None and str(d) != "reserve" and str(d) <= was["until"]:
        return was
    return meta


def active(cfg, col, d):
    """Whether the column runs on day d: from its `since` (a new column is not missing before it starts) to its `until`
    (a retired column keeps its past issues in the app, but is no longer expected, written or stocked). A column
    config.json does not know is never active: a code misspelt in rotation_by_weekday used to pass here and become an
    expected column nothing could write (check_config reports the misspelling itself)."""
    meta = cfg["columns"].get(col)
    if meta is None:
        return False
    return meta.get("since", "") <= str(d) <= meta.get("until", "9999-12-31")


def supplements_for(cfg, d):
    return [c for c in cfg["rotation_by_weekday"][WEEKDAY_KEYS[d.weekday()]] if active(cfg, c, d)]


def columns_for_group(cfg, d, group):
    supp = supplements_for(cfg, d)
    out = []
    for c in GROUPS[group]:
        if c == "@all":
            out += expected_columns(cfg, d)
        else:
            if c.startswith("@supp"):
                if int(c[-1]) < len(supp):
                    out.append(supp[int(c[-1])])
            elif active(cfg, c, d):
                out.append(c)
    return out


def watch_columns(cfg, d=None):
    """The conditional columns (group "watch": fm-watch, cosmere-watch, obituary): published only when there is
    something to report, never expected, never stocked. Given a day, only the stations active on it: one retired with
    `until` is no longer checked, so it must not stay on the unchecked list for ever."""
    return [k for k, v in cfg["columns"].items() if v.get("group") == "watch" and (d is None or active(cfg, k, d))]


# Each watch column keeps its check log in state/watch/<file>: one line per issue day, "- <date> 已查（…）：…", written
# by the shift that checked (editorial/columns/*.md). The owner's rule (2026-11-08): 沒有寫紀錄就不算查過 — a shift that
# reports 靜默 without a line here has not checked. config.json's watch entries do not name the file, so the map lives
# here, where plan_day.py, late.py and validate.py can share it.
WATCH_STATE = {"fm-watch": "fm27.md", "cosmere-watch": "cosmere.md", "obituary": "obituary.md"}
WATCH_DIR = os.path.join(ROOT, "state", "watch")


def watch_checked(col, d):
    """Whether watch column `col` was checked for issue day d: either an article (update or undetermined) exists for
    that day, or its log in state/watch/ has a line containing "<d> 已查" (the current format of all three files is
    "- <d> 已查（刊期 …）：…"). Reads only; the log is written by the shift itself."""
    if os.path.exists(article_path(d, col)):
        return True
    fn = WATCH_STATE.get(col)
    if not fn:
        return False
    try:
        with open(os.path.join(WATCH_DIR, fn), encoding="utf-8") as f:
            needle = "%s 已查" % d
            return any(needle in line for line in f)
    except OSError:
        return False


def last_watch_article(col, d):
    """The latest issue of watch column `col` before day d, as (date_str, article) — or None. plan_day.py uses it to
    carry an undetermined short piece (查核失敗) over to the next shift, which must settle it."""
    best = None
    for day, c, p in iter_articles():
        if c == col and day < str(d):
            best = (day, p)
    if not best:
        return None
    try:
        return best[0], load_json(best[1])
    except (OSError, ValueError):
        return best[0], {}


def reserve_columns(cfg):
    """Every column that must appear daily keeps a reserve: not the conditional watches, not retired columns, and not a
    column marked "reserve": false (news: a reserve would be stale by the time it ran)."""
    return [k for k, v in cfg["columns"].items() if v["group"] != "watch" and "until" not in v and v.get("reserve", True)]


def expected_columns(cfg, d):
    """Everything the day's issue needs: the main columns, the daily verse and prayer (group "verse": devotion, which
    is not an article; the app shows its verse at the top and its prayer on the front page), and the supplements."""
    mains = sorted([k for k, v in cfg["columns"].items() if v["group"] == "main" and active(cfg, k, d)],
                   key=lambda k: cfg["columns"][k].get("order", 99))  # no order (check_config reports it): last, not a KeyError
    verse = [k for k, v in cfg["columns"].items() if v["group"] == "verse" and active(cfg, k, d)]
    return mains + verse + supplements_for(cfg, d)


def article_path(d, column):
    return os.path.join(ISSUES, str(d), column + ".json")


def iter_articles():
    """Yield (date_str, column, path) for every article file."""
    if not os.path.isdir(ISSUES):
        return
    for day in sorted(os.listdir(ISSUES)):
        ddir = os.path.join(ISSUES, day)
        if not os.path.isdir(ddir) or not re.match(r"^\d{4}-\d{2}-\d{2}$", day):
            continue
        for fn in sorted(os.listdir(ddir)):
            if fn.endswith(".json"):
                yield day, fn[:-5], os.path.join(ddir, fn)


def iter_reserve(column=None):
    """Yield (column, path) for every reserve article in content/reserve/<column>/."""
    if not os.path.isdir(RESERVE):
        return
    for col in sorted(os.listdir(RESERVE)):
        cdir = os.path.join(RESERVE, col)
        if (column and col != column) or not os.path.isdir(cdir):
            continue
        for fn in sorted(os.listdir(cdir)):
            if fn.endswith(".json"):
                yield col, os.path.join(cdir, fn)


def load_json(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


# IIIF Image API tail: {region}/{size}/{rotation}/{quality}.{format}; everything before it is the identifier
# (LOC: /image-services/iiif/service:pnp:…/full/pct:25/0/default.jpg, NGA: /iiif/<uuid>/full/!1280,1280/0/default.jpg).
IIIF_TAIL = re.compile(r"^(.*?/iiif/.+?)/(full|square|pct:[^/]+|\d+,\d+,\d+,\d+)/[^/]+/[^/]+/[^/]+\.[A-Za-z0-9]+$")
# What every browser can draw in <img> and CSS background-image. Commons originals in other formats
# (DjVu, TIFF, PDF, XCF) must be used through their JPEG/PNG thumbnails.
BROWSER_IMAGE_TYPES = {"image/jpeg", "image/jpg", "image/pjpeg", "image/png", "image/gif", "image/webp",
                       "image/avif", "image/svg+xml"}
RAW_IMAGE_EXT = (".djvu", ".djv", ".tif", ".tiff", ".pdf", ".xcf")


def image_key(url):
    """Stable identity of an image regardless of thumbnail size, page or query string."""
    if not url:
        return ""
    u = urllib.parse.urlsplit(url)
    path = urllib.parse.unquote(u.path)
    if u.netloc.endswith("wikimedia.org"):
        parts = path.split("/")
        if "thumb" in parts and len(parts) > parts.index("thumb") + 3:  # …/thumb/6/6e/<file>/<size>-<file>
            i = parts.index("thumb")
            return "commons:" + parts[i + 3]
        return "commons:" + parts[-1]
    if "/iiif/" in path:
        m = IIIF_TAIL.search(path)
        if m:
            return u.netloc + ":" + m.group(1)
    return u.netloc + path


WM_WIDTHS = (250, 330, 500, 960, 1280, 1920)  # widths Wikimedia serves; others are refused
WM_THUMB = re.compile(r"^(/wikipedia/commons/thumb/[0-9a-f]/[0-9a-f]{2}/[^/]+)/((?:lossy-|lossless-)?(?:page\d+-)?)(\d+)px-([^/]+)$")
WM_ORIG = re.compile(r"^/wikipedia/commons/([0-9a-f]/[0-9a-f]{2})/([^/]+)$")


def wm_thumb(url, width, orig_width=None):
    """The same Wikimedia Commons image at a smaller standard width, or None (not Commons, or already small)."""
    if not url:
        return None
    u = urllib.parse.urlsplit(url)
    if not u.netloc.endswith("wikimedia.org"):
        return None
    m = WM_THUMB.match(u.path)
    if m:
        if int(m.group(3)) <= width:
            return None
        return "%s://%s%s/%s%dpx-%s" % (u.scheme, u.netloc, m.group(1), m.group(2), width, m.group(4))
    m = WM_ORIG.match(u.path)
    if m:
        name = m.group(2)
        if name.lower().endswith(RAW_IMAGE_EXT) or (orig_width and orig_width <= width):
            return None
        thumb_name = name + ".png" if name.lower().endswith(".svg") else name
        return "https://upload.wikimedia.org/wikipedia/commons/thumb/%s/%s/%dpx-%s" % (m.group(1), name, width, thumb_name)
    return None


def image_page(url):
    """Page of a Commons thumbnail of a multi-page file (…/page5-1280px-X.djvu.jpg → 5); None otherwise."""
    if not url:
        return None
    name = urllib.parse.unquote(urllib.parse.urlsplit(url).path).rsplit("/", 1)[-1]
    m = re.match(r"(?:lossy-|lossless-)?page(\d+)-\d+px-", name)
    return int(m.group(1)) if m else None


def raw_image_ext(url):
    """The extension when url points straight at a file browsers cannot display (e.g. a .djvu original)."""
    name = urllib.parse.unquote(urllib.parse.urlsplit(url or "").path).rsplit("/", 1)[-1].lower()
    for ext in RAW_IMAGE_EXT:
        if name.endswith(ext):
            return ext
    return None


def walk_blocks(article):
    """Yield every block, including hero, in reading order. Malformed parts are skipped (validate.py reports them)."""
    if not isinstance(article, dict):
        return
    hero = article.get("hero")
    if isinstance(hero, dict):
        h = dict(hero)
        h["type"] = h.get("type") or "figure"  # like the App: an empty or null type is a figure too
        h.setdefault("id", "hero")
        yield h
    body = article.get("body")
    for b in body if isinstance(body, list) else []:
        if isinstance(b, dict):
            yield b


def figures_of(article):
    for b in walk_blocks(article):
        if b.get("type", "figure") == "figure" and isinstance(b.get("src"), str) and b["src"]:
            yield b


CJK = re.compile(r"[㐀-鿿豈-﫿]")


def _items(v, typ):
    """The items of list v that are typ. Wrong shapes are skipped here; validate.py reports them as ERROR."""
    return [x for x in v if isinstance(x, typ)] if isinstance(v, list) else []


def text_of_block(b):
    t = b.get("type")
    parts = []
    for k in ("text", "label", "title", "note"):
        v = b.get(k)
        if isinstance(v, str) and t not in ("figure",):
            parts.append(v)
    if t in ("list",):
        parts += _items(b.get("items"), str)
    if t == "news":
        for it in _items(b.get("items"), dict):
            parts += [it.get("headline", ""), it.get("summary", "")]
    if t == "scripture":
        parts += [v.get("text", "") for v in _items(b.get("verses"), dict)]
    if t == "exercise":
        parts += _items(b.get("steps"), str) + _items(b.get("criteria"), str)
    if t == "callout":
        parts += _items(b.get("items"), str)
    if t == "timeline":
        for it in _items(b.get("items"), dict):
            parts += [it.get("label", ""), it.get("note", "")]
    if t == "table":
        for row in _items(b.get("rows"), list):
            parts += [str(c) for c in row]
    if t == "pitch":
        parts += [s.get("note", "") for s in _items(b.get("steps"), dict)]
    return "\n".join(p for p in parts if isinstance(p, str) and p)


def cjk_count(article):
    total = 0
    body = article.get("body") if isinstance(article, dict) else None
    for b in body if isinstance(body, list) else []:
        if isinstance(b, dict):
            total += len(CJK.findall(text_of_block(b)))
    return total


RETRY_STATUS = (429, 500, 502, 503, 504)


def retry_after(value, attempt):
    """Seconds to wait from a Retry-After header (seconds or an HTTP date), at most 20."""
    import email.utils
    try:
        wait = int(value)
    except (TypeError, ValueError):
        try:
            wait = (email.utils.parsedate_to_datetime(value) - dt.datetime.now(dt.timezone.utc)).total_seconds()
        except (TypeError, ValueError, IndexError, OverflowError):
            wait = 0
    return min(wait, 20) if wait > 0 else 3 * (attempt + 1)


def http_get(url, headers=None, timeout=20, data=None, method=None, retries=3):
    """GET/POST with a descriptive User-Agent; retries politely on HTTP 429/5xx, and at most twice on
    timeouts or dropped connections (a host that is down should not stall a whole run)."""
    import http.client
    import socket
    import time
    import urllib.error
    h = {"User-Agent": UA}
    h.update(headers or {})
    for attempt in range(retries + 1):
        req = urllib.request.Request(url, headers=h, data=data, method=method)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.status, dict(r.headers), r.read()
        except urllib.error.HTTPError as e:
            if e.code in RETRY_STATUS and attempt < retries:
                time.sleep(retry_after((e.headers or {}).get("Retry-After"), attempt))
                continue
            raise
        except (OSError, http.client.HTTPException) as e:
            # URLError, timeouts, ConnectionResetError/RemoteDisconnected, IncompleteRead.
            # A DNS failure will not fix itself in a few seconds, so it is raised at once.
            if isinstance(getattr(e, "reason", None), socket.gaierror) or attempt >= min(retries, 2):
                raise
            time.sleep(2 * (attempt + 1))
