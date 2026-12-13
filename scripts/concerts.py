#!/usr/bin/env python3
"""近期演出: the standing list of concerts, operas and musicals at the foot of the front page (content/concerts.json).
It is not part of any issue; the 演出資訊 routine keeps it current (editorial/columns/concerts.md).

  python3 scripts/concerts.py fetch            # new candidates from the Ministry of Culture's open data, OPENTIX, the
                                               #   three national venues' programme lists and 巴赫靈感's (scripts/venues.py)
                                               #   → /tmp/robin/concert-candidates.md (+ .json for `close`); the same
                                               #   file ends with 「## 已列入演出的異動」 when the feed's or OPENTIX's
                                               #   shows for a listed event differ from concerts.json (vanished, changed, new),
                                               #   or the latest day its note names is already past (stale_notes),
                                               #   or its programme is still empty (program_due, once a week);
                                               #   before it, 「## 被擋演出待再查」: turned-away shows marked 下次再看
                                               #   (recheck_due, once a week);
                                               #   no new candidate: concerts.json's checked set to today (mark_checked)
  python3 scripts/concerts.py close [--reject UID=理由 ...] [--keep UID ...]
                                               # after rating: a candidate an event names is listed, one given a reason
                                               #   is rejected (title, shows and reason kept), the rest come back
  python3 scripts/concerts.py blocked [--since DATE]   # what was turned away, and why
  python3 scripts/concerts.py reopen [UID ...] [--all] [--since DATE] [--old-rules]   # rejections back to candidates
  python3 scripts/concerts.py prune            # drop shows already over, and seen UIDs whose shows are over
  python3 scripts/concerts.py check            # the file's schema and voice (validate.py --concerts runs the same)
  python3 scripts/concerts.py sweep-due        # is the sweep due; when it is, the sources and the evidence format
  python3 scripts/concerts.py sweep-done --evidence FILE
  python3 scripts/concerts.py ot-scan [--all | --days N] --out FILE   # OPENTIX pages parsed into FILE; no state touched

Exit codes, for other programs: 0 done; 2 nothing recorded (fetch: neither the feed nor OPENTIX could be read; sweep-done:
no evidence or a malformed one); 3 not finished (fetch: one of the two sources, a venue's list or 巴赫靈感's page could not
be read, or the feed was incomplete; sweep-done: evidence kept but, up to 06:00, a source of the day not opened yet is
named as the next one, or a source owed not looked at in the last four days; sweep-due: the sweep is overdue).

Seen UIDs live in state/concerts/seen.json: a listed or rejected candidate is not offered again, unless a rejected one
gets a new date or city, or `reopen` puts it back. Stdlib only.
"""
import argparse
import datetime as dt
import difflib
import hashlib
import json
import os
import re
import sys
import unicodedata
from time import monotonic

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import CONTENT, ROOT, http_get, tw_now  # noqa: E402
import opentix  # noqa: E402
import venues  # noqa: E402

FILE = os.path.join(CONTENT, "concerts.json")
SEEN = os.path.join(ROOT, "state", "concerts", "seen.json")
# 許願清單 (the owner, 2026-12-12): the works, composers and players the owner's yard wants to hear live, kept in the yard's
# store (scripts/nest-worker.js GET /wishes: the names only, no code) and edited on the phone (App → 近期演出 → 許願清單).
# fetch prints a 「許願清單」 section: which candidates match a wish, and the few wishes to search for today, the ones
# searched longest ago first (WISHES keeps when each was last given out). editorial/columns/concerts.md says what to do.
WISHES = os.path.join(ROOT, "state", "concerts", "wishes.json")
WISH_PRESETS = os.path.join(CONTENT, "wish-presets.json")
WISH_PER_DAY = 3
WISH_MARKS = set(" 《》〈〉「」（）().,，、・．·'’&：-")  # with letters, digits and combining marks of any script: the Worker's WISH
WISH_EXTRA = 6  # a day's feed rows matching a wish that the list would not take as they are (concerts.md 許願清單)
# The programmes of OPENTIX pages, for the 許願清單 (wish_pages): {"v": opentix.PROGRAM_V, "pages": {id: [the day it was
# read, opentix.program()]}, "tries": {id: [the last day it could not be read, how often]}}. Kept as text, so that a new
# wish or spelling is matched the next morning against every page read before.
PROGRAMS = os.path.join(ROOT, "state", "concerts", "programs.json")
WISH_PAGES = 40  # OPENTIX pages a fetch reads for their programme (wish_pages), in the time left; the rest the next mornings
WISH_REREAD = 30  # days: a page read this long ago is read again (the programme often comes months after the page)
WISH_TRIES = 5  # a page unreadable this many mornings is left for WISH_REREAD days
PROG_SPLIT = r"[；;\n]"  # a programme's pieces are its lines: 「貝多芬：升C小調第14號鋼琴奏鳴曲，作品27之2《月光》」 is one
FETCHED = os.path.join(ROOT, "state", "concerts", "fetch.json")  # the last fetch: was the feed whole, what the filters dropped
PROGRAM_EVERY = 7  # days: a listed event not over yet without a programme is named again this often (program_due; the owner's 甲, 2026-12-07)
# A turned-away show whose reason says it was not judged yet (no date or programme found, not on sale yet: 下次再看) is named
# again once a week (recheck_due; the owner's pick, 2026-12-07); one rated and turned away is not. The words are the ones
# the 演出班 has written (sweep evidence 11-29..12-07); 「查不到」 alone is not one (「2 分：查不到職業紀錄」 is a rating).
RECHECK = re.compile(r"下次再看|留待|日後再看|再查|待查|未評分|無[法從]評分|暫不判|尚未啟售|尚未公布|等公布|公布後再收")
OVER = re.compile(r"已演完|已演出|已演畢|已過|已結束")  # a reason saying the show is over: not named
GENERIC = re.compile(r"鋼琴|小提琴|大提琴|中提琴|長笛|獨奏會|獨唱會|音樂劇|四重奏|五重奏|室內樂|交響樂團|管弦樂團|來台|訪台|國家音樂廳|國家戲劇院|台北|臺北|台中|臺中|高雄|新北")
RECHECK_EVERY = 7  # days
RECHECK_MAX = 6  # named a morning at most, the longest waiting first; the rest the next mornings (編輯部自訂: a page or a search each)
RECHECK_KEEP = 45  # days: a sweep item no sweep has marked for this long leaves the diary (one still waiting is marked every second day)
# OPENTIX, the second source (the owner, 2026-11-14): {"known": [ids dealt with], "pending": {id: the day it first became a
# candidate}, "ends": {pending id: its last show}, "tries": {id: the first day its page was unreadable or without shows},
# "later": {id: the day to read it again}, "since": day}. A new programme is an id in the sitemap in none of them; the
# first run (no file) knows every id but those created in the last NEW_DAYS days, which the feed missed while it lacked
# OPENTIX. Where a new or pending id goes is ot_place's alone (spec v4 一, v5 第二類), every move is ot_move's and the
# file is written by ot_save alone (v5 第四類). A candidate stays pending, its page read again every fetch, until close
# has put it in seen.json.
OTSTATE = os.path.join(ROOT, "state", "concerts", "opentix.json")
NEW_DAYS = 21
STOP_AFTER = 3    # OPENTIX pages unreadable in a row (the host or a block, not 404/410, 「不是節目頁」 or shows unreadable): no more are asked for, and OPENTIX counts as unreadable
ALL_AFTER = 6     # this many pages read and every one unreadable (any reason): no more are asked for either
FETCH_SECONDS = 540  # the whole fetch (the feed, OPENTIX and then the venues); no request is begun that could end past it (room)
RETRY_WAIT = 20   # the longest common.http_get waits between two tries
FEED_TRIES = 3    # retries of a feed request
STALE_DAYS = 10   # the newest programme in the sitemap this old: say so (a sitemap that stopped moving)
OT_CATEGORY = {"音樂": 1, "戲劇": 2, "音樂劇": 2}  # OPENTIX's 類別 as the feed's category; any other is not for the list
LOG_DAYS = 14  # fetch.json keeps a line a day of which source could be read
RULES = os.path.join(ROOT, "editorial", "columns", "concerts.md")
# The sweep for productions the open data never carries (concerts.md step 8): every second day (the owner, 2026-11-08:
# 每兩天跑一次; it was Mondays only, and a tour announced on a Tuesday waited six days). Kept by the date of the last
# finished sweep rather than by the calendar's parity, so a day the 演出班 fails or runs out of time simply leaves the
# sweep due the next morning. sweep.json: {"last": that date, "date": the last evidence's day, "sources": its evidence,
# "looked": {source: the last day it was looked at}, and for that day alone "order": its sources in the order sweep-due
# printed, "asked": {source: how often sweep-done named it as the next one}, "calls": the time of every sweep-done}
# (an older file has no looked, order, asked or calls: sweep_looked reads it all the same).
SWEEP = os.path.join(ROOT, "state", "concerts", "sweep.json")
SWEEP_EVERY = 2  # days
# What a sweep must have looked at before sweep-done takes it as done (the owner, 2026-11-09: 為啥近期演出沒有 12/27 貝九).
# The sweep of 2026-11-09 opened one presenter's page, saw Currentzis and Lang Lang there without listing them, never
# looked at the others or at the three venues, and was recorded as finished all the same; the Ukrainian National Opera
# orchestra's 貝九 (12/26 衛武營, 12/27 國家音樂廳, sold outside OPENTIX) was on none of the pages it opened.
# Done: every source owed has been looked at within the last SWEEP_WITHIN days, today included, by this sweep or by an
# earlier one (sweep.json's looked; the owner's pick, 2026-11-29: the same four days after which watch.yml says the
# sweep is late).
# An entry marked TryOnly is listed and opened at every sweep, and what is read there is rated and kept, but it is not
# owed: a sweep is done without it (the owner's pick, 2026-11-29, for 寬宏 and 聯合數位文創, the two that answered the
# paper with a 「禁止訪問」 or maintenance page on 2026-11-17, and for 鵬博 and 傳大, which no morning's sweep from
# 2026-11-15 to 11-29 could read; the sweep by hand of 2026-11-17 did).
SWEEP_WITHIN = 4  # days
# The sweep's hours (編輯部自訂, 2026-11-30). The 06:47 cloud backup of the 演出班 starts by looking for this run's
# report (editorial/README.md), so the report must be pushed by then: 06:10 + the source in hand (≤15 min) + 歷史上的今天
# (≤10) + the three days' gaps (≤9) + push and report (≤3) ≈ 06:47. Before SWEEP_NO_NEW (the morning) sweep-done takes
# no source left unopened and no 「來不及」, and names the next source in the day's order, up to SWEEP_MARGIN minutes
# before the line; when it has none left to name (each named SWEEP_ASK times) or is that close to the line, and from
# SWEEP_NO_NEW to SWEEP_BYHAND, sweep-done keeps what it is given by the four-day rule alone; in those last minutes
# and from SWEEP_NO_NEW to SWEEP_BYHAND sweep-due starts no sweep (the backup's included); after SWEEP_BYHAND it is a
# sweep by hand (2026-11-17 12:05), as in 702d2c4. api-shifts/concerts.md:13's 07:15 is the outer bound; both lines
# are earlier. From 2026-11-15 to 11-30 the 演出班 was done by 05:39 every morning, 96 minutes and more before 07:15,
# having spent 0.22–0.56 of its 4 USD (state/api/spend.json); TIME_WORDS finds 「來不及」 in its evidence of 11-16,
# 11-18, 11-20, 11-23, 11-24 and 11-26 to 11-30 (the errors in git's history of state/concerts/sweep.json).
SWEEP_NO_NEW = dt.time(6, 10)
SWEEP_BYHAND = dt.time(12, 0)
SWEEP_MARGIN = 10  # minutes: this close to SWEEP_NO_NEW no source is named any more (news alone is nine searches)
SWEEP_ASK = 2  # in the morning, how often a day one unopened source is named; then it is named no more (no circling): the four-day rule
TIME_WORDS = re.compile(r"來不及|沒時間|時間不[夠足]|趕不[及上]|時限|先處理")  # in the morning an error saying so is no look
# news: each of these searched once (SWEEP_SOURCES["news"] is made from them; sweep-done checks the evidence's queries)
NEWS_QUERIES = ["交響樂團 來台", "訪台 音樂會 國家音樂廳", "歌劇院 來台", "鋼琴家 來台 獨奏會", "音樂劇 原版 來台"]
NEWS_SEASON = ["貝九 12月", "聖誕 音樂會 國家音樂廳", "跨年 音樂會 衛武營", "新年音樂會 台中"]  # October to January too
NEWS_MONTHS = (10, 11, 12, 1)


class TryOnly(str):
    """A SWEEP_SOURCES entry that is tried, not owed (see above); prints as its plain text."""


SWEEP_SOURCES = {
    "mna": "牛耳藝術（https://www.mna.com.tw/concerts.html，共 2 頁，逐一打開每一檔的詳情頁；日期沒有年份，看詳情頁）",
    "pbc": TryOnly("鵬博藝術（節目都在 OPENTIX 賣：看主辦是「鵬博藝術股份有限公司」的節目頁，11-17 是從 2027 上半年套票頁 "
                   "https://www.opentix.life/ticketpackage/2114997862611017729 找到 7 檔；官網 https://bloomingarts.com.tw 停在 "
                   "2020 年，沒有近期節目；https://www.pbc.com.tw 憑證不符、打不開，不用再試）"),
    "newaspect": "新象（https://www.newaspect.org.tw 首頁的節目選單；沒有清單頁）",
    "tanart": TryOnly("傳大藝術（https://www.arsformosa.com.tw/h/News?key=895669656116；清單的日期是發文日，演出日在內頁；"
                      "robots.txt 寫 Crawl-delay: 50，兩次請求之間至少隔 50 秒）"),
    "kham": TryOnly("寬宏藝術（kham.com.tw）"),
    "udn": TryOnly("聯合數位文創（udnfunlife）與其他音樂劇、歌劇主辦（時藝多媒體等；售票在 KKTIX、年代、寬宏）"),
    "ntch": "國家兩廳院節目頁（npac-ntch.org，含 TIFA 與 NSO 樂季；場館自售的不一定進開放資料）",
    "ntt": "臺中國家歌劇院節目頁（npac-ntt.org）",
    "wwy": "衛武營節目頁（npac-weiwuying.org）",
    "news": "新聞與售票系統：用 WebSearch 把每一組關鍵字各搜一次，點開結果裡講到演出的新聞或售票頁（誠品 meet.eslite.com、"
            "年代、KKTIX、wekengo 的頁面出現在結果裡就點開，不用每個網站各搜一次）。關鍵字：%s；十月到一月另查%s。"
            "看到的演出，已經列入的也寫進 seen（verdict 用「已列入」）；每一組都搜過、沒有新的，也算查過" % (
                "".join("「%s」" % q for q in NEWS_QUERIES), "".join("「%s」" % q for q in NEWS_SEASON)),
}
TMP = "/tmp/robin"
CANDS = os.path.join(TMP, "concert-candidates")
# 文化部藝文活動開放資料 (https://cloud.culture.tw): category 1 = 音樂, 2 = 戲劇. No key; OPENTIX, 年代 and the venues feed it.
FEED = "https://cloud.culture.tw/frontsite/trans/SearchShowAction.do?method=doFindTypeJ&category=%d"
WINDOW = 150  # days ahead
CITIES = {"臺中市": "台中", "台中市": "台中", "臺北市": "台北", "台北市": "台北", "新北市": "新北", "高雄市": "高雄"}
CITY_ORDER = ["台中", "台北", "新北", "高雄"]
TW_CITIES = CITY_ORDER + ["桃園", "台南", "基隆", "新竹", "嘉義", "苗栗", "彰化", "南投", "雲林", "屏東", "宜蘭", "花蓮", "台東", "澎湖", "金門", "連江"]  # a wished show's city may be any of these
# a venue name settles the city when the address is missing or odd
VENUE_CITY = [("臺中國家歌劇院", "台中"), ("台中國家歌劇院", "台中"), ("國臺交", "台中"), ("國立臺灣交響樂團", "台中"),
              ("國家音樂廳", "台北"), ("國家戲劇院", "台北"), ("臺北表演藝術中心", "台北"), ("臺北國際會議中心", "台北"),
              ("衛武營", "高雄"), ("高雄市文化中心", "高雄"), ("新北市藝文中心", "新北")]
# outside Taichung a show is worth the trip only in a main hall (editorial/columns/concerts.md); smaller rooms are skipped
BIG_HALL = re.compile(r"國家音樂廳|國家戲劇院|臺北表演藝術中心.*(大劇院|球劇場)|中山堂中正廳|國際會議中心|衛武營.*(音樂廳|歌劇院|戲劇院)|至德堂")
# a candidate's show and a listed event's are in one hall when the last of these in each name is the same (hall_ok); a reason
# that begins 「已列入 <id>」 names a listed event (named_event: fetch's line under a candidate, close's check)
HALL = re.compile(r"國家音樂廳|國家戲劇院|演奏廳|實驗劇場|音樂廳|歌劇院|戲劇院|大劇院|中劇院|小劇場|表演廳|球劇場|中正廳|至德堂")
NAMED = re.compile(r"已列入\s*`?([a-z0-9]+(?:-[a-z0-9]+)*)")
LIMIT = 60  # candidates per run, nearest first; the rest wait for the next run
# clearly not what the list is for; anything doubtful is left to the editor (比賽／大賽 were here, and took a
# competition winner's recital with them); what this drops is kept in fetch.json and shown by `blocked`
SKIP = re.compile(r"兒童|親子|寶寶|幼兒|布袋戲|木偶|偶戲|歌仔戲|京劇|豫劇|崑曲|崑劇|客家戲|相聲|說唱|講座|工作坊|研習|營隊|徵選|甄選|"
                  r"成果發表|成果展|期末|畢業|彩排|體驗|導覽|市集")
# 戲劇 (category 2) counts only for opera and musicals; 歌劇院 and 歌劇團 (歌仔戲 troupes) are not opera
STAGE = re.compile(r"音樂劇|歌劇|musical|opera", re.I)
KINDS = ["交響樂", "協奏曲", "歌劇", "音樂劇", "室內樂", "獨奏", "聲樂", "合唱", "其他"]
ID_RE = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
TIME_RE = re.compile(r"^\d{2}:\d{2}$")


def today():
    return tw_now().date().isoformat()


def load(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return default


def save(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")


def city_of(show):
    loc = (show.get("location") or "").replace(" ", "")
    for k, v in CITIES.items():
        if loc.startswith(k):
            return v
    name = show.get("locationName") or ""
    for k, v in VENUE_CITY:
        if k in name:
            return v
    return None


def where_of(show):
    """A show's city anywhere in Taiwan (TW_CITIES), for a wished show; the four cities as city_of has them."""
    c = city_of(show)
    if c:
        return c
    loc = (show.get("location") or "").replace(" ", "").replace("臺", "台")
    return next((k for k in TW_CITIES if loc.startswith(k)), None)


def norm_title(t):
    t = re.sub(r"20\d\d|NTT遇見巨人|遇見巨人|藝文饗宴|臺灣巡迴|台灣巡迴|巡迴演出|音樂會|演奏會|[^\w]", "", t)
    return t.replace("力晶", "")


def rules_version():
    """A short hash of what a rating goes by (concerts.md from 收什麼 up to 每天的流程; whitespace does not count). close
    keeps it on every rejection and fetch says how many standing rejections were made under other rules: 13 of the 24
    shows the full sweep of 2026-11-09 brought in had been rejected on 11-01..03, before 國外樂團演完整名作算 4 分."""
    import hashlib
    try:
        with open(RULES, encoding="utf-8") as f:
            text = f.read()
    except OSError:
        return ""
    m = re.search(r"\n## 收什麼.*?(?=\n## 每天的流程)", text, re.S)
    return hashlib.sha1(re.sub(r"\s+", "", m.group(0) if m else text).encode("utf-8")).hexdigest()[:8]


def note_fetch(day, problem, dropped=None, sources=None, whole=True, asked=None, recheck=None):
    """Writes fetch.json: `complete` (false with the reason in `note`; `incomplete_since` is the first day of a run of
    such fetches) and `dropped`, what the title filters kept from being rated (left as it was when the feed failed);
    `sources`, whether each source could be read today, and `log`, a line a day for the last LOG_DAYS days (feed: read
    and whole; opentix: read; venues: all three and 巴赫靈感 read, left out when they were not read: ok null);
    `program_asked`, {id: the day program_due last named it}, and `recheck`, recheck_due's diary (both left as they
    were when the fetch failed: 查核失敗)."""
    old = load(FETCHED, {})
    rec = {"date": day, "complete": not problem, "note": problem,
           "incomplete_since": (old.get("incomplete_since") or day) if problem else None,
           "dropped": old.get("dropped", {}) if dropped is None else dropped,
           "program_asked": old.get("program_asked", {}) if asked is None else asked,
           "recheck": old.get("recheck", {}) if recheck is None else recheck}
    if sources is not None:
        cut = (dt.date.fromisoformat(day) - dt.timedelta(days=LOG_DAYS)).isoformat()
        log = [x for x in old.get("log") or [] if isinstance(x, dict) and cut < x.get("date", "") < day]
        rec["sources"] = sources
        line = {"date": day, "feed": sources["feed"]["ok"] and whole, "opentix": sources["opentix"]["ok"]}
        if sources["venues"]["ok"] is not None:  # the venues not read (both sources down): no record, not 「讀不到」
            line["venues"] = sources["venues"]["ok"]
        rec["log"] = log + [line]
    save(FETCHED, rec)


def ot_ids(e):
    """The OPENTIX ids a listed event is followed by: 19-digit uids and the ids in its ticket and source URLs."""
    got = [u for u in e.get("uids") or [] if opentix.ID.match(u)]
    for x in [s.get("tickets") for s in e.get("shows") or [] if isinstance(s, dict)] + \
             [x.get("url") for x in e.get("sources") or [] if isinstance(x, dict)]:
        got += opentix.ids_in(x if isinstance(x, str) else "")
    return list(dict.fromkeys(got))


def feed_uids(e):
    """The Ministry feed's UIDs of a listed event (not the OPENTIX ids nor the venues' kept in uids: an event the feed
    never carried is not 「開放資料裡已找不到」)."""
    return [u for u in e.get("uids") or [] if not opentix.ID.match(u) and not venues.is_venue(u)]


def show_of(s):
    """(date, time, city, venue, price) of one show as the feed gives it (OPENTIX pages are put in the same shape)."""
    when = (s.get("time") or "").replace("/", "-")
    date, time = when[:10], when[11:16]
    return date, time if TIME_RE.match(time) else "", city_of(s), (s.get("locationName") or "").strip(), (s.get("price") or "").strip()


class BadState(ValueError):
    """state/concerts/opentix.json is there but not of its shape."""


class ShowsUnreadable(ValueError):
    """A programme page with shows on it, none with a date and a city that can be read (or a listed event's page with none)."""


OT_DAYS = ("pending", "ends", "tries", "later")  # {id: a date} each; with known, the four places of 第四類 (ends goes with pending)


def is_day(v):
    """A YYYY-MM-DD string that date.fromisoformat reads (2026-02-30 is not one)."""
    try:
        return isinstance(v, str) and bool(DATE_RE.match(v)) and bool(dt.date.fromisoformat(v))
    except ValueError:
        return False


def ot_shape(state):
    """The check ot_load reads the state file with, and ot_save writes it with (v6 J2)."""
    is_id = lambda v: isinstance(v, str) and bool(opentix.ID.match(v))  # noqa: E731 — 19 digits: int() reads it
    return (isinstance(state, dict) and isinstance(state.get("known"), list) and all(map(is_id, state["known"]))
            and all(isinstance(state.get(k, {}), dict) and all(is_id(i) and is_day(v) for i, v in state.get(k, {}).items())
                    for k in OT_DAYS))


def ot_load():
    """state/concerts/opentix.json with every field there; None only when there is no file (the first run). A file not of
    its shape raises BadState (v5 第一類: known missing; any id or date that int() or date.fromisoformat, which read
    them later, would not take), one that is not JSON its own error: the caller leaves the file as it is."""
    if not os.path.exists(OTSTATE):
        return None
    with open(OTSTATE, encoding="utf-8") as f:
        state = json.load(f)
    if not ot_shape(state):
        raise BadState("狀態檔形狀不對")
    for k in OT_DAYS:
        state.setdefault(k, {})
    return state


def ot_move(state, i, where, day, when=None):
    """v5 第四類, every move of an id: into `where` and out of every other place, but for the one exception — a pending
    id that is unreadable these days is in pending and tries. when: the last show (pending) or the day to read it again (later)."""
    if where == "pending":
        state["pending"].setdefault(i, day)
        state["ends"][i] = when
    elif where == "tries":
        state["tries"].setdefault(i, day)
    elif where == "later":
        state["later"][i] = when
    keep = {"pending": ("pending", "ends"), "tries": ("pending", "ends", "tries"), "later": ("later",), "known": ()}[where]
    for k in OT_DAYS:
        if k not in keep:
            state[k].pop(i, None)
    if (where == "known") != (i in state["known"]):
        state["known"] = state["known"] + [i] if where == "known" else [x for x in state["known"] if x != i]


def ot_save(state, day):
    """v5 第四類, the one normalisation before the state file is written (fetch, prune and reopen all write it here): an id
    is in one place only — pending (with its tries), else tries, else later, else known — ends is kept for pending
    ids alone, and no later is past today + WINDOW (a placeholder date of 9999 on a page must not keep it unread for good)."""
    cap = (dt.date.fromisoformat(day) + dt.timedelta(days=WINDOW)).isoformat()
    pending, tries = state["pending"], state["tries"]
    state["later"] = {i: min(d, cap) for i, d in state["later"].items() if i not in pending and i not in tries}
    state["ends"] = {i: d for i, d in state["ends"].items() if i in pending}
    state["known"] = sorted(set(state["known"]) - set(pending) - set(tries) - set(state["later"]), key=int)
    if not ot_shape(state):
        raise BadState("要存的狀態檔形狀不對，沒有存")  # v6 J2: never a file ot_load would turn away; the old one stays
    save(OTSTATE, state)


def ot_place(what):
    """v5 第二類 and v4's table, the one decision of where a new or pending id goes after what its page said today:
    "category" (a category read and not taken; its shows not looked at), "none" (a category taken, every show read,
    none the list could take: another city, a title filtered) and "closed" (dealt with by close, or listed) go to
    known; "candidate" to pending; "later" to later; anything else ("no shows", "unreadable", "partly": shows not all
    read and none to list) to tries — an id understood only in part never goes to known for good but after NEW_DAYS days (said so)."""
    return {"category": "known", "none": "known", "closed": "known", "candidate": "pending", "later": "later"}.get(what, "tries")


def room(start, timeout, retries=0, pause=0.0):
    """v5 第五類: may a request of fetch begin — the time since `start`, a pause before it and the most it can take
    (every try at its timeout, RETRY_WAIT between two) within FETCH_SECONDS."""
    return monotonic() - start + pause + (retries + 1) * timeout + retries * RETRY_WAIT <= FETCH_SECONDS


def ot_why(e):
    return str(e) if isinstance(e, BadState) else "出錯：%s" % type(e).__name__


def ot_guard(ot, step, *args):
    """v5 第一類, the one guard of everything fetch does with OPENTIX (the sitemap, the pages, where each id goes, the
    day to read it again, writing the state file): any exception and OPENTIX is unreadable today, the kind of error
    the reason; what was read is dropped and the state file is not written (the caller gets None)."""
    try:
        return step(*args)
    except Exception as e:  # noqa: BLE001 — a broken state file, a page of a shape nobody foresaw, a bug
        ot.clear()
        ot.update(ot_none(ot_why(e)))
        return None


def read_opentix(out, day, end, ot_listed, seen, start):
    """OPENTIX for one fetch, into `out` (ot_none's shape): the sitemap, then the pages of listed events, pending
    candidates, ids in tries, ids in later whose day has come and new programmes, MAX_PAGES pages in all; it stops
    after STOP_AFTER pages in a row unreadable the way a host failing or blocking us is, once ALL_AFTER pages are read
    and every one unreadable, or before a request that could end past FETCH_SECONDS from `start` (room). Returns the
    state. out: ok/note/new/pages/left/newest, rows (pages of a category the list takes, in the feed's shape), read
    {id: (what its page said, whether every show on it was read)} for ot_finish (fetch says what the rows' were),
    shows {event id: shows in the window}, failed {event id: [ids]}, status {event id: [...]}, unread {event ids with a
    page not asked for today: not compared}, waiting (pending ids not asked for), again (other ids in tries or later)."""
    if not room(start, opentix.TIMEOUT, opentix.TRIES):
        out["note"] = "sitemap：時間不夠，沒有讀"
        return None
    try:
        ids = opentix.sitemap_ids()
    except Exception as e:  # noqa: BLE001 — any failure means OPENTIX could not be read today
        out["note"] = "sitemap：%s" % e
        return None
    out["newest"] = opentix.created(ids[-1]).astimezone(tw_now().tzinfo).date().isoformat()
    state = ot_load()
    if state is None:  # the first run
        cut = tw_now() - dt.timedelta(days=NEW_DAYS)
        state = {"known": [i for i in ids if opentix.created(i) < cut], "pending": {}, "ends": {}, "tries": {}, "later": {}, "since": day}
    known, pending, tries, later = set(state["known"]), state["pending"], state["tries"], state["later"]
    waiting = set(pending) | set(tries) | set(later)
    for i in [i for i in waiting | {i for i in ids if i in ot_listed} if i in seen or i in ot_listed]:
        out["read"][i] = ("closed", True)  # dealt with by close, or on the list
    bad = run = 0  # run: unreadable pages in a row that look like the host failing or blocking us

    def page(i):
        """The page, or None: unreadable (counted), or not asked for (the page cap, the stop rule, the time)."""
        nonlocal bad, run
        if out["pages"] >= opentix.MAX_PAGES or run >= STOP_AFTER or out["pages"] >= ALL_AFTER and bad == out["pages"] or \
                not room(start, opentix.PAGE_TIMEOUT, 0, opentix.PAUSE):
            return None
        out["pages"] += 1
        try:
            p = opentix.page(i)
            if i not in ot_listed and p["category"] and not OT_CATEGORY.get(p["category"]):
                p["what"] = "category"  # v5 第二類 1: a category read and not taken, its shows not looked at
                return p
            p["row"] = opentix.row(p)  # inside the try: a page of an unexpected shape is unreadable, not a crash
            dates = [show_of(s)[0] for s in p["row"]["showInfo"]]
            if not all(is_day(d) for d in dates if DATE_RE.match(d)):
                raise ValueError("節目頁上有不存在的日期")  # 2027-06-31: unreadable here (v5 第一類), never a crash later
            if p["shows"] and not p["category"] and i not in ot_listed:
                raise ShowsUnreadable("頁上有場次、讀不出類別")  # v5 第二類: a new layout, never 「類別不收」
            read = [bool(DATE_RE.match(d)) and bool(show_of(s)[2] or ps["city"] and i not in ot_listed)  # a listed page: a city the list follows (v3 H1)
                    for d, s, ps in zip(dates, p["row"]["showInfo"], p["shows"])]
            if (p["shows"] or i in ot_listed) and not any(read):
                raise ShowsUnreadable("頁上沒有讀得出日期與城市的場次")  # 讀不到, not 消失 nor 沒有合格場次
            p["what"], p["whole"] = "rows" if p["shows"] else "no shows", all(read)
        except Exception as x:  # noqa: BLE001 — HTTP error, timeout, not a programme page, an unexpected shape
            bad += 1
            if not (isinstance(x, (opentix.NotProgramme, ShowsUnreadable)) or getattr(x, "code", None) in (404, 410)):
                run += 1  # a page gone, not a programme page or with shows unreadable does not stop the source by itself
            return False
        run = 0
        return p

    for i in sorted(ot_listed, key=int):  # listed events first
        e = ot_listed[i]
        p = page(i)
        if p is None:
            out["unread"].add(e["id"])
            continue
        if p is False:  # 讀不到, not 消失
            out["failed"].setdefault(e["id"], []).append(i)
            continue
        shows = out["shows"].setdefault(e["id"], [])
        for s, ps in zip(p["row"]["showInfo"], p["shows"]):
            date, hhmm, city, venue, price = show_of(s)
            if city and DATE_RE.match(date) and day <= date <= end:
                shows.append({"date": date, "time": hhmm, "city": city, "venue": venue, "price": price})
                if ps["status"] and ps["status"] != "EventScheduled" and ps["status"] not in out["status"].get(e["id"], []):
                    out["status"].setdefault(e["id"], []).append(ps["status"])
    for x in out["unread"]:  # an event with a page not read today is not compared on half its shows
        out["shows"].pop(x, None)
        out["status"].pop(x, None)
    todo = [i for i in sorted(pending, key=int) + sorted(set(tries) - set(pending), key=int) +
            sorted((i for i in later if later[i] <= day and i not in pending and i not in tries), key=int) +
            [i for i in ids if i not in known and i not in waiting and i not in ot_listed] if i not in out["read"]]
    out["new"] = sum(1 for i in todo if i not in waiting)
    for i in todo:  # what each page says goes to out["read"]; ot_place decides what that means for the id
        p = page(i)
        if p is None:  # not asked for: as it was
            out["waiting" if i in pending else "again" if i in waiting else "left"] += 1
        elif p is False:
            out["read"][i] = ("unreadable", False)
        elif p["what"] == "rows":
            out["read"][i] = ("rows", p["whole"])  # fetch rates it and says which
            out["rows"].append((OT_CATEGORY[p["category"]], p["row"], True))
        else:
            out["read"][i] = (p["what"], True)  # "category", or "no shows" (類別 but no show block yet)
    if run >= STOP_AFTER:
        out["note"] = "連續 %d 頁讀不到" % STOP_AFTER
    elif bad >= 3 and bad * 2 > out["pages"]:
        out["note"] = "節目頁 %d 頁裡 %d 頁讀不到" % (out["pages"], bad)
    out["ok"] = not out["note"]
    return state


def ot_finish(ot, state, fate, picked, day):
    """After the candidates are made: where every id read today goes (ot_place, by way of ot_move), the day to read a
    later one again, and the state file written (ot_save). fate {id: ("later", its first show the list could take) |
    ("none", None)}: what fetch made of each row; picked: the uids of the candidates. An id not read (its page not
    asked for) stays as it was. Returns the ids let go after NEW_DAYS days of tries (printed: v5 第四類)."""
    gave_up = []
    for _, e, _ in ot["rows"]:
        if e["UID"] in picked:  # row 1: with its last show, for prune
            fate[e["UID"]] = ("candidate", max(d for d in (show_of(x)[0] for x in e["showInfo"]) if DATE_RE.match(d)))
    for i, (what, x) in sorted(ot["read"].items(), key=lambda kv: int(kv[0])):
        when = None
        if what == "rows":
            what, when = fate.get(i, ("none", None))
            if what == "none" and not x:
                what = "partly"  # shows not all read, none to list: not understood (v5 第二類)
            elif what == "later":  # row 3: the day the first show it could be listed for enters the window
                when = (dt.date.fromisoformat(when) - dt.timedelta(days=WINDOW)).isoformat()
        where = ot_place(what)
        if where == "tries":  # rows 4 and 5: read again every fetch, and after NEW_DAYS days from the first such day …
            if (dt.date.fromisoformat(day) - dt.date.fromisoformat(state["tries"].get(i, day))).days < NEW_DAYS:
                ot_move(state, i, "tries", day)
                continue
            where = "known"
            gave_up.append(i)  # … row 6: let go, said so
        ot_move(state, i, where, day, when)
    ot_save(state, day)
    return gave_up


def ot_none(note):
    """read_opentix's result when OPENTIX could not be read at all."""
    return {"ok": False, "note": note, "new": 0, "pages": 0, "left": 0, "newest": "", "rows": [], "read": {}, "shows": {}, "failed": {},
            "status": {}, "unread": set(), "waiting": 0, "again": 0}


def fetch(a):
    start, day = monotonic(), today()
    end = (dt.date.fromisoformat(day) + dt.timedelta(days=WINDOW)).isoformat()
    seen = load(SEEN, {})
    data = load(FILE, {"events": []})
    listed = {u: e for e in data.get("events", []) for u in e.get("uids", [])}
    feed_shows = {}  # listed event id → the feed's shows for its UIDs (a listed event is never a candidate again, but
    #                  its shows are compared: a listing was checked once, on the day it was rated, and then never —
    #                  cancellations, new dates and new cities went unnoticed, review 2026-11-08)
    raw, feed_err = [], ""
    for cat in (1, 2):
        try:
            if not room(start, 60, FEED_TRIES):  # v5 第五類: not begun when it could end past FETCH_SECONDS
                raise TimeoutError("時間不夠，沒有讀")
            status, _, body = http_get(FEED % cat, timeout=60, retries=FEED_TRIES)
            rows = json.loads(body.decode("utf-8"))
            if not rows:  # an empty answer is not 「今天沒有新演出」
                raise ValueError("回應是空的")
            raw += [(cat, e, False) for e in rows]
        except Exception as e:  # noqa: BLE001 — any failure means the feed could not be read today; OPENTIX is still tried
            feed_err, raw = "category %d：%s" % (cat, e), []
            break
    ot_listed = {i: e for e in data.get("events", []) for i in ot_ids(e)}
    ot = ot_none("")
    ot_state = ot_guard(ot, read_opentix, ot, day, end, ot_listed, seen, start)  # v5 第一類: OPENTIX only through ot_guard

    def both_down():  # the feed and OPENTIX; the venues are not read on such a morning and never count here (「兩個都斷才通知」)
        sources = {"feed": {"ok": False, "note": feed_err}, "opentix": {k: ot[k] for k in ("ok", "note", "new", "pages", "left", "newest")},
                   "venues": {"ok": None, "note": "沒有讀（文化部與 OPENTIX 都讀不到）", "read": {}}}  # not read: no record (v3)
        print("查核失敗：兩個來源都讀不到（文化部：%s；OPENTIX：%s）" % (feed_err, ot["note"]))
        note_fetch(day, "兩個來源都讀不到（文化部：%s；OPENTIX：%s）" % (feed_err, ot["note"]), sources=sources)
        return 2
    if feed_err and not ot["ok"]:
        return both_down()
    raw += ot["rows"]
    cands, known, info, dropped, filled, fate = [], 0, {}, {}, False, {}
    wish_names, wish_problem = wish_read()  # 許願清單: read once, so that every row rated today is matched too (wish_lines)
    wish_pre, wish_rows = (wish_presets() if wish_names else {}), {}
    wish_maybe, wish_read_today = {}, {}  # wish_pages: OPENTIX id → [(uid, title, row)] to read; id → 節目介紹 read today

    def wish_row(uid, title, e, ws=None):
        """A row matching a wish, with every show it has to come, anywhere in Taiwan, in any hall, on any date: a wish is
        followed past the window, the halls and the four cities (concerts.md 收什麼). Kept in wish_rows. ws given: the
        wishes its 節目介紹 matched (wish_pages); else its own words are matched, and its OPENTIX page is noted for
        wish_pages (the open data has no programme: 2026-12-13, 沙瓦爾's 《回到貝多芬》 of 2027-06-18/19)."""
        try:
            shows = set()
            for s in e.get("showInfo") or []:
                date, time, _, venue, _ = show_of(s)
                where = where_of(s)
                if where and DATE_RE.match(date) and day <= date:
                    shows.add((date, time, where, venue))
            if ws is None:
                units = e.get("masterUnit")
                units = "、".join(str(u) for u in units) if isinstance(units, list) else str(units or "")
                desc = re.sub(r"\s+", " ", e.get("descriptionFilterHtml") or "").strip()[:400]
                ws = [w for w in wish_names if wish_hit(w, wish_pre, title, units, e.get("showUnit"), desc)
                      or wish_hit(w, wish_pre, e.get("programText"), split=PROG_SPLIT)]
                if shows and isinstance(e.get("programText"), str):  # an OPENTIX page read today (opentix.row)
                    wish_read_today[uid] = e["programText"]
                elif shows:
                    for i in opentix.ids_in("%s %s" % (e.get("webSales"), e.get("sourceWebPromote"))):
                        wish_maybe.setdefault(i, []).append((uid, title, e))
            if ws and shows:
                r = wish_rows.setdefault(uid, {"title": title, "wishes": [], "shows": [], "url": e.get("sourceWebPromote") or e.get("webSales") or ""})
                r["wishes"] += [w for w in ws if w not in r["wishes"]]
                r["shows"] = sorted(set(r["shows"]) | shows)
        except Exception:  # noqa: BLE001 — the wishes are extra: a row that cannot be matched is rated as before
            pass

    def rate(cat, e, mine, handed=(), failing=(), let_go=()):
        """One row, the feed's, OPENTIX's or a venue's, rated the one way; says what became of it: "" (no UID or title),
        "listed", "listed, filtered" (under a filtered title), "OPENTIX" (an OPENTIX programme's entry: not a candidate
        twice), "out" (no show the list could take), "dropped" (a title filter), "seen" or "candidate". handed, failing
        and let_go, for a venue's row: the OPENTIX ids that source is to rate after today's fetch (pending, later), those
        whose page it cannot read (tries) and those it no longer follows (known: judged not a candidate, or let go)."""
        nonlocal filled
        uid, title = e.get("UID") or "", (e.get("title") or "").strip()
        if not uid or not title:
            return ""
        drop = ""
        if cat == 2 and not STAGE.search(title.replace("歌劇院", "").replace("歌劇團", "")):
            drop = "戲劇類，標題沒有「音樂劇」或「歌劇」"
        elif SKIP.search(title):
            drop = "標題含「%s」" % SKIP.search(title).group(0)
        if drop and uid in listed:
            return "listed, filtered"  # as before: a listed event is not looked up under a filtered title
        shows, in_window, sig, days = [], [], set(), set()
        for s in e.get("showInfo") or []:
            date, time, city, venue, price = show_of(s)
            if city and DATE_RE.match(date) and day <= date:
                days.add((date, city))  # every show to come, in any hall: which of a listed event's shows it would keep (listed_hints)
            if city and DATE_RE.match(date) and day <= date and (city == "台中" or BIG_HALL.search(venue)):
                sig.add("%s %s" % (date, city))  # every show to come, not the window's: the window slides by a day a day
            if city and DATE_RE.match(date) and day <= date <= end:
                show = {"date": date, "time": time, "city": city, "venue": venue, "price": price}
                in_window.append(show)  # every show in the window, for the comparison with a listed event
                if city == "台中" or BIG_HALL.search(venue):
                    shows.append(show)  # a candidate only where the trip is worth it
        if wish_names and not drop and uid not in listed:
            wish_row(uid, title, e)
        if uid in listed:
            if not venues.is_venue(uid):  # a venue's shows are not compared with a listed event's (no daily check by the venues)
                feed_shows.setdefault(listed[uid]["id"], []).extend(in_window)
            return "listed"
        oids = [] if mine else list(dict.fromkeys(opentix.ids_in("%s %s" % (e.get("webSales"), e.get("sourceWebPromote")))))
        done = [i for i in oids if i in ot_listed or i in seen or i in handed]
        if done and (len(done) == len(oids) or not venues.is_venue(uid)):
            return "OPENTIX"  # the feed's (or a venue's) entry for an OPENTIX programme already listed, rated or OPENTIX's to rate
        #                   (v3: a venue's only when every id is: 巴赫靈感 has a link a show, and the show of an id OPENTIX
        #                   cannot read, let go or never saw would be nobody's; one id, as the three venues have, is as before)
        if mine:
            fate[uid] = ("none", None)  # no show the list could take (ot_finish: unless not every show was read)
        if not shows:
            if mine and sig and not drop:  # every show it could be listed for is after the window: ot_finish says when to read it again
                fate[uid] = ("later", min(sig)[:10])
            return "out"
        sig = sorted(sig)
        if drop:  # would have been a candidate: keep what was dropped and why
            dropped[uid] = {"title": title, "shows": sig, "why": drop}
            return "dropped"
        again = ""
        if uid in seen:
            r = seen[uid]
            new = [s for s in sig if s not in r.get("shows", sig)]
            if r.get("v") == "rejected" and "shows" not in r:  # a record from before titles were kept: fill it in
                r["title"], r["shows"], filled = title, sig, True
            if r.get("v") != "rejected" or not new:
                return "seen"
            # rejected, and now with a date or a city it did not have (a Taichung show added): rate it again
            again = "曾判不收（%s：%s）；多了場次：%s" % (r.get("seen"), r.get("why") or "沒留理由", "、".join(new))
        info[uid] = {"title": title, "shows": sig}
        shows.sort(key=lambda s: (s["date"], s["time"]))
        desc = re.sub(r"\s+", " ", e.get("descriptionFilterHtml") or "").strip()
        units = "、".join(u for u in (e.get("masterUnit") or []) + [e.get("showUnit") or ""] if u)
        sold = []
        if venues.is_venue(uid):  # sold on OPENTIX, and a candidate here all the same: said why
            rest = [i for i in oids if i not in done]
            sold = ["OPENTIX 那一路讀不到這一頁（編號 %s）" % "、".join(x) for x in [[i for i in rest if i in failing]] if x]
            sold += ["OPENTIX 那一路不追這一頁（編號 %s）" % "、".join(x) for x in [[i for i in rest if i in let_go]] if x]
            sold += ["售票在 OPENTIX（編號 %s），OPENTIX 那一路還沒看過" % "、".join(x) for x in [[i for i in rest if i not in failing and i not in let_go]] if x]
            sold += ["其中編號 %s 已在 OPENTIX 那一路（已列入、判過或待判）" % "、".join(done)] if done else []  # v3
        cands.append({"uids": [uid], "category": "音樂" if cat == 1 else "戲劇", "title": title, "shows": shows, "again": again,
                      "url": e.get("sourceWebPromote") or e.get("webSales") or "", "sales": e.get("webSales") or "",
                      "source": e.get("sourceWebName") or "", "units": units, "desc": desc[:240], "sold": sold, "days": days})
        return "candidate"
    for cat, e, mine in raw:
        known += rate(cat, e, mine) in ("listed", "OPENTIX", "seen")
    filtered = len(dropped)  # the summary's two numbers are the feed's and OPENTIX's alone; the venues' are on their own lines
    if filled:
        save(SEEN, seen)
    gave_up = []
    if ot_state is not None:  # an OPENTIX candidate (the 60 cut off included) stays pending until close
        gave_up = ot_guard(ot, ot_finish, ot, ot_state, fate, {u for c in cands for u in c["uids"]}, day)
        if gave_up is None:  # OPENTIX unreadable today after all and the state file as it was: every page is read again tomorrow
            gave_up, ot_state = [], None  # (the venues are then compared with the file as it was)
            if feed_err:
                return both_down()
    # The venues after OPENTIX, whose time they never take (v2), each guarded on its own. A venue's programme sold on
    # OPENTIX is that source's when it is to rate it after today's fetch (pending, later: the same answer on a second run
    # the same morning); one whose page it cannot read (tries), one it let go or judged not for it (known, v3: after 21
    # days of tries an id moves there), or an id it never saw, stays a venue candidate, said so.
    vs = venues.read(day, end, lambda timeout, retries, pause: room(start, timeout, retries, pause))
    vdown = ["%s（%s）" % (venues.LABEL[k], v["note"]) for k, v in vs.items() if not v["ok"]]
    vsrc = {"ok": not vdown, "note": "、".join(vdown), "read": {k: {x: v[x] for x in ("ok", "n", "note")} for k, v in vs.items()}}
    handed, failing, let_go = set(), set(), set()
    try:
        st = ot_state if ot_state is not None else ot_load()
        if st:
            f = set(st["tries"])
            handed, failing, let_go = set(st["pending"]).union(st["later"]) - f, f, set(st["known"]) - f - set(st["pending"]) - set(st["later"])
    except Exception as e:  # noqa: BLE001 — a broken state file: only the listed and seen.json are compared
        print("OPENTIX 的狀態檔讀不了（%s），場館節目的 OPENTIX 編號只和已列入、seen.json 比對" % ot_why(e))
    tally = {k: dict.fromkeys(("candidate", "listed", "OPENTIX", "out"), 0) for k in vs}  # a, b, c, d of each venue's line
    for k, v in vs.items():
        for cat, e in v["rows"]:
            what = rate(cat, e, False, handed, failing, let_go)
            tally[k][{"listed, filtered": "listed", "seen": "listed", "dropped": "out", "": "out"}.get(what, what)] += 1
    # The same listing often comes twice (OPENTIX's program page and its event page): merge those. One production
    # touring several cities usually has a UID per city: point at likely matches and leave the merge to the editor.
    merged = {}
    for c in cands:
        k = (norm_title(c["title"]), c["shows"][0]["date"])
        if k in merged:
            m = merged[k]
            m["uids"] += c["uids"]
            m["units"] = m["units"] or c["units"]
            m["desc"] = m["desc"] or c["desc"]
            m["again"] = m["again"] or c["again"]
            m["sold"] = m["sold"] or c["sold"]
            m["days"] |= c["days"]
            m["shows"] += [s for s in c["shows"] if (s["date"], s["time"], s["city"]) not in {(x["date"], x["time"], x["city"]) for x in m["shows"]}]
        else:
            merged[k] = c
    cands = list(merged.values())
    cands.sort(key=lambda c: (c["shows"][0]["date"], min(CITY_ORDER.index(s["city"]) for s in c["shows"])))
    waiting = max(0, len(cands) - LIMIT)
    cands = cands[:LIMIT]
    titles = [(e["id"], norm_title(e["title"])) for e in data.get("events", [])]
    # kept: the shows the feed and OPENTIX read today for each listed event; unread: a listed event its own source was not
    # read for today (whose shows a merge would leave without a source is not known: said the usual way)
    kept = {i: {(s["date"], s["city"]) for s in feed_shows.get(i, []) + ot["shows"].get(i, [])} for i in set(feed_shows) | set(ot["shows"])}
    unread = {e["id"] for e in data.get("events", []) if feed_uids(e) and e["id"] not in feed_shows or ot_ids(e) and e["id"] not in ot["shows"]}
    for c in cands:
        n = norm_title(c["title"])
        c["ratio"] = {i: difflib.SequenceMatcher(None, n, t).ratio() for i, t in titles if t and n}
        c["maybe"] = [i for i, r in c["ratio"].items() if r >= 0.6]
        c["twins"] = [o["uids"][0] for o in cands if o is not c and difflib.SequenceMatcher(None, n, norm_title(o["title"])).ratio() >= 0.75]
        c["same"] = same_ids(c, data.get("events", []), day, c["maybe"], c["ratio"])
    for c in cands:  # second round: every candidate's same is known (a candidate also matching the event is merged with it)
        c["hint"] = listed_hints(c, data.get("events", []), day, c["maybe"], c["ratio"], kept, seen, cands, end, unread)
    os.makedirs(TMP, exist_ok=True)
    save(CANDS + ".json", {"date": day, "uids": [u for c in cands for u in c["uids"]],
                           "info": {u: info[u] for c in cands for u in c["uids"]}})
    lines = ["# 演出候選 %s（%d 筆；%s 到 %s%s）" % (day, len(cands), day, end, "；另有 %d 筆留到下次" % waiting if waiting else ""), ""]
    for c in cands:
        where = "；".join("%s %s %s %s%s" % (s["date"], s["time"], s["city"], s["venue"], "（%s）" % s["price"] if s["price"] else "")
                         for s in c["shows"][:6])
        more = "；另 %d 場" % (len(c["shows"]) - 6) if len(c["shows"]) > 6 else ""
        lines.append("- %s｜%s｜%s" % ("、".join("`%s`" % u for u in c["uids"]), c["category"], c["title"]))
        lines.append("  - 場次：%s%s" % (where, more))
        lines.append("  - 網頁：%s（%s）%s" % (c["url"], c["source"], "；售票：%s" % c["sales"] if c["sales"] and c["sales"] != c["url"] else ""))
        if c["units"]:
            lines.append("  - 主辦：%s" % c["units"])
        if c["desc"]:
            lines.append("  - 簡介：%s" % c["desc"])
        if c["maybe"]:
            lines.append("  - 可能和已列入的 %s 是同一製作" % "、".join("`%s`" % i for i in c["maybe"]))
        lines += ["  - " + x for x in c["hint"]]
        if c["twins"]:
            lines.append("  - 可能和候選 %s 是同一製作" % "、".join("`%s`" % u for u in c["twins"]))
        if c["again"]:
            lines.append("  - " + c["again"])
        lines += ["  - " + x for x in c["sold"]]
    changed = listed_changes(data, feed_shows, day, end, ot, not feed_err)
    # A feed that comes back short (2026-11-09 06:18: 23 of the 24 listed events "gone", all back by noon) is not 23
    # cancellations: when most of the listed events are missing at once, say the feed was incomplete and leave the
    # whole-event notes out — the next fetch compares again. Only the events the feed alone follows count (no OPENTIX id).
    gone = [x for x in changed if x[1] and x[1][0].startswith("開放資料裡已找不到")]
    with_uids = sum(1 for e in data.get("events", []) if feed_uids(e) and not ot_ids(e) and any(day <= s.get("date", "") <= end for s in e.get("shows", [])))
    partial = not feed_err and len(gone) >= 3 and len(gone) * 2 > with_uids
    if partial:
        changed = listed_changes(data, feed_shows, day, end, ot, False)  # v6 J3: as on a morning the feed is unreadable
        print("注意：開放資料這次不完整（已列入的 %d 筆裡有 %d 筆整筆不在回應裡），不當作取消，異動段落略過這些；明天再比。"
              "新候選照常評分；這次算沒查完（結束碼 3）。" % (with_uids, len(gone)))
    changed = add_notes(changed, stale_notes(data, day))  # after the recount above: gone and partial are the sources' alone
    got = load(FETCHED, {})
    due, asked = program_due(data, day, got.get("program_asked") if isinstance(got, dict) else None)
    changed = add_notes(changed, due)
    try:
        sweep = load(SWEEP, {})
    except ValueError:  # the 演出班 writes it: a broken file names no sweep item today
        sweep = {}
    sweep = sweep if isinstance(sweep, dict) else {}
    try:
        recheck, diary, waits = recheck_due(data, day, seen, dropped, sweep, got.get("recheck") if isinstance(got, dict) else None,
                                            record=not partial)  # 開放資料這次不完整: named, the day not recorded (as program_due)
    except Exception as e:  # noqa: BLE001 — the roll call never stops the fetch: no section today, the diary as it was
        recheck, diary, waits = [], None, 0
        print("注意：被擋演出待再查這次沒列（%s: %s），點名日記照舊；明天再列。" % (type(e).__name__, e))
    if feed_err:
        print("來源讀不到：文化部開放資料（%s）" % feed_err)
    if not ot["ok"]:
        print("來源讀不到：OPENTIX（%s）" % ot["note"])
    for x in vdown:
        print("來源讀不到：" + x)
    def rejected_bach(u):  # v4: a 巴赫靈感 programme rejected before and not understood now is said all the same (a show added
        return venues.of(u) == "bach" and (seen.get(u) or {}).get("v") == "rejected"  # in a way not read); the three as before
    for k, v in vs.items():  # every venue said, read or not; a programme not understood is never silent nor 「不在範圍」
        name, t = venues.LABEL[k], tally[k]
        bad = {w: [x for u, x, y in v["bad"] if y == w and u not in listed and (u not in seen or rejected_bach(u))] for w in ("讀不出場次", "廳名不認得", "類別不認得", "節目卡看不懂", "標題太長", "場次太多")}
        t["listed"] += len(v["bad"]) - sum(map(len, bad.values()))  # not understood but listed, or rated: not said again
        if v["ok"]:
            print("%s：讀到 %d 檔，候選 %d、已列入或已判 %d、交給 OPENTIX %d、不在範圍 %d%s%s" % (
                name, v["n"], t["candidate"], t["listed"], t["OPENTIX"], t["out"] + v["out"], "、已取消 %d" % v["cancelled"] if v["cancelled"] else "",
                "；類別代號不認得 %d 檔" % v["odd"] if v["odd"] else ""))
        for w, xs in bad.items():  # 「沒讀到」: one of the words concerts.md step 2 has copied into the run's report (v3)
            if xs:
                print("%s有 %d 檔沒讀到（%s）：%s" % (name, len(xs), w, "、".join(x or "（沒有標題）" for x in xs[:5])))
        if v["full"]:
            print("%s：%s" % (name, v["note"]))  # 讀滿 N 檔: read, not complete for sure (v2)
        if v["dup"]:
            print("%s有 %d 筆沒讀到（編號重複，只留第一筆）：%s" % (name, len(v["dup"]), "、".join(v["dup"][:5])))
    if ot["left"]:
        print("OPENTIX 還有 %d 個新節目留到下次" % ot["left"])
    if ot["unread"]:
        print("OPENTIX 已列入的演出有 %d 檔這次沒核對" % len(ot["unread"]))
    if ot["waiting"]:
        print("OPENTIX 待判的候選有 %d 個這次沒讀到" % ot["waiting"])
    if ot["again"]:
        print("OPENTIX 之前讀不到或還沒到日子的編號有 %d 個這次沒讀到" % ot["again"])
    for i in gave_up:
        print("OPENTIX %s 連續 %d 天讀不到（或沒有場次），不再讀" % (i, NEW_DAYS))
    quiet = (dt.date.fromisoformat(day) - dt.date.fromisoformat(ot["newest"])).days if ot["newest"] else 0
    if quiet >= STALE_DAYS:
        print("OPENTIX 清單已 %d 天沒有新節目" % quiet)  # a reminder only: the exit code is not changed
    problem = [x for x in ("讀不到文化部開放資料（%s）" % feed_err if feed_err else "", "讀不到 OPENTIX（%s）" % ot["note"] if not ot["ok"] else "",
                           "已列入的 %d 筆裡有 %d 筆整筆不在回應裡" % (with_uids, len(gone)) if partial else "") if x] + ["讀不到" + x for x in vdown]
    sources = {"feed": {"ok": not feed_err, "note": feed_err},
               "opentix": {k: ot[k] for k in ("ok", "note", "new", "pages", "left", "newest")}, "venues": vsrc}
    # 開放資料這次不完整: concerts.md step 2 lets the shift skip the listed events that morning, so the roll call is not recorded
    note_fetch(day, "；".join(problem), dropped, sources, whole=not partial, asked=None if partial else asked, recheck=diary)
    rules = rules_version()
    rej = [v for v in seen.values() if v.get("v") == "rejected"]
    stale = sum(1 for v in rej if v.get("rules") != rules)
    if stale:
        print("注意：判不收的 %d 筆裡有 %d 筆是照舊的評分規則判的（清單：python3 scripts/concerts.py blocked）。" % (len(rej), stale))
    if recheck:
        lines += ["", "## 被擋演出待再查", "",
                  "之前判「下次再看」的（查不到日期或曲目、尚未啟售），每筆每 %d 天點名一次%s。逐筆開它的頁面，沒有就用標題搜尋一次："
                  "查到台灣的場次與日期，就照收錄門檻評分，要收的照補查的寫法加進 concerts.json（uids 用空陣列，added 寫今天）；"
                  "評分判不收來的（附 UID）查到了就跑 python3 scripts/concerts.py reopen <UID>，明天回到候選照常評分；"
                  "補查來的查到了但不收，下一次補查照常寫進證據檔（分數與理由）；仍查不到就不用記，%d 天後會再點名。"
                  % (RECHECK_EVERY, "（今天列 %d 筆，另 %d 筆留到之後幾天）" % (len(recheck), waits) if waits else "", RECHECK_EVERY), ""]
        for k, v in recheck:
            lines.append("- %s｜%s｜上次理由：%s（%s）" % (v["title"], v["from"] + ("，%s" % k if not k.startswith("sweep:") else ""), v["why"], v["seen"]))
            lines.append("  - 開：%s" % (" 和 ".join(v["urls"]) or "沒有現成的頁面，用標題搜尋一次"))
    if wish_names:  # the 節目介紹 after everything else fetch reads, in the time left (wish_pages)
        try:
            got_ws, n_read, n_left, n_blank = wish_pages(day, wish_maybe, wish_read_today, wish_names, wish_pre, start,
                                                         not feed_err and not partial, ot["ok"])
            for i, rows in wish_maybe.items():
                for uid, title, e in rows:
                    if got_ws.get(i):
                        wish_row(uid, title, e, got_ws[i])
            print("許願清單：讀了 %d 頁節目介紹%s%s" % (n_read, "（%d 頁找不到曲目）" % n_blank if n_blank else "",
                                                 "，還有 %d 頁明天接著讀" % n_left if n_left else ""))
        except Exception as e:  # noqa: BLE001 — the rows' own words are matched as before
            print("許願清單：節目介紹這次沒讀（%s），明天再讀" % str(e)[:120])
    try:  # the wishes are extra: whatever goes wrong there, the candidates file is written as before
        lines += wish_lines(day, cands, wish_names, wish_problem, wish_pre, wish_rows, data.get("events", []), data.get("checked"))
    except Exception as e:  # noqa: BLE001
        print("許願清單這一段出錯（%s），今天不查許願" % str(e)[:120])
        lines += ["", "## 許願清單", "", "這一段出錯（%s），今天不查許願。" % str(e)[:120]]
    if changed:
        lines += ["", "## 已列入演出的異動", "",
                  "開放資料、OPENTIX 和 concerts.json 對不上的場次，以及說明裡的日子已過的演出。先開該筆的售票頁確認，再改 shows／note；開放資料整筆消失不等於取消，以售票頁為準。"
                  "曲目還空著的，售票頁或節目頁公布了曲目才補 program，沒公布就不動。", ""]
        for e, notes in changed:
            lines.append("- `%s`｜%s" % (e["id"], e.get("title", "")))
            lines += ["  - " + n for n in notes]
    with open(CANDS + ".md", "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    by = {k: sum(1 for c in cands if any(s["city"] == k for s in c["shows"])) for k in CITY_ORDER}
    print("新候選 %d 筆（%s）；%s已看過 %d 筆；標題過濾擋下 %d 筆%s%s；OPENTIX 新節目 %d 個、讀了 %d 頁、留到下次 %d 個。清單：%s.md" % (
        len(cands), "、".join("%s %d" % kv for kv in by.items()), "還有 %d 筆留到下次；" % waiting if waiting else "",
        known, filtered, "；被擋演出待再查 %d 筆" % len(recheck) if recheck else "",
        "；已列入有異動 %d 筆（見清單末段）" % len(changed) if changed else "", ot["new"], ot["pages"], ot["left"], CANDS))
    if not cands:  # 「查核失敗」 returned above and never gets here; a source down (exit 3) is checked as close would check it
        try:
            marked = mark_checked(day)
        except (OSError, ValueError):
            marked = False
        print("沒有新候選：已記下今天查過（checked），這次不用跑 close" if marked else "沒有新候選，但今天查過沒能記下：照常跑 close")
    return 3 if partial or problem else 0


def mark_checked(day):
    """A fetch with no new candidate checks the list all the same: `checked` (the app's 新 and report_run's
    「concerts.json 未查核」 go by it) becomes day as close would make it, without close, which the shift skips on such
    mornings (11-15..17, 12-06, 12-07). The file is read again and that one field changed; nothing is written when it
    already says day, nor when there is no file. True when `checked` is day."""
    data = load(FILE, None)
    if not isinstance(data, dict):
        return False
    if data.get("checked") != day:
        data["checked"] = day
        save(FILE, data)
    return True


def listed_changes(data, feed_shows, day, end, ot=None, feed_ok=True):
    """[(event, [notes])] for listed events whose upcoming shows differ from what the feed says about their UIDs and
    OPENTIX about their ids: a listed show neither has any more (cancelled, or moved — a move shows up as one vanished
    and one new), a show whose time or venue changed, a show they have and the listing does not (a new date or city:
    Taichung, or a main hall elsewhere for a 4 or more); on a day and city OPENTIX has a show on, its ticket page alone counts,
    and a listed show its page lacks is gone unless a feed show of its own keeps it (one_to_one; none is said gone of an event
    the feed follows on a day the feed is unreadable). Shows are matched by date and city, and by time too when a day
    has more than one there (午場、晚場): a time change is said only of a day with one show on each side. An event the
    feed alone follows whose UIDs have all left it is noted as such; an OPENTIX page that could not be read is said so,
    never taken for a vanished show; a ticket page whose status is not 照常演出 is noted. Events with neither (found by hand, sold elsewhere) are not compared."""
    ot = ot or {"shows": {}, "failed": {}, "status": {}}
    out = []
    squeeze = lambda v: re.sub(r"\s+", "", v or "")
    for e in data.get("events", []):
        oids, fuids = ot_ids(e), feed_uids(e)
        if not oids and not fuids:
            continue
        upcoming = [s for s in e.get("shows", []) if day <= s.get("date", "") <= end and s.get("city") in CITY_ORDER]
        failed = ot["failed"].get(e["id"])
        if failed:
            out.append((e, ["OPENTIX 這一頁讀不到（%s）" % i for i in failed]))
            continue
        if e["id"] not in feed_shows and e["id"] not in ot["shows"]:
            if upcoming and feed_ok and not oids:
                out.append((e, ["開放資料裡已找不到這筆（UID %s）；整筆消失不等於取消，以售票頁為準" % "、".join(fuids)]))
            continue
        feed, keys, sold = [], set(), {(s["date"], s["city"]) for s in ot["shows"].get(e["id"], [])}
        for s in [s for s in feed_shows.get(e["id"], []) if (s["date"], s["city"]) not in sold] + ot["shows"].get(e["id"], []):
            if (s["date"], s["city"], s["time"]) not in keys:  # a day and city OPENTIX has a show on: the ticket page alone
                keys.add((s["date"], s["city"], s["time"]))
                feed.append(s)
        gone, new, pairs = [], [], []
        for k in sorted({(s["date"], s["city"]) for s in upcoming + feed}):
            a = [s for s in upcoming if (s["date"], s["city"]) == k]
            b = [s for s in feed if (s["date"], s["city"]) == k]
            if len(a) == 1 and len(b) == 1:
                pairs.append((k, a.pop(), b.pop(), True))
            for x in list(a):  # two or more that day: the same time, then one without a time with any left
                y = next((y for y in b if x.get("time") and y["time"] == x["time"]), None) or \
                    next((y for y in b if not (x.get("time") and y["time"])), None)
                if y is not None:
                    pairs.append((k, x, y, False))
                    a.remove(x)
                    b.remove(y)
            gone += a
            new += b
        if e["id"] in ot["shows"]:  # its ticket page read: a show it lacks is gone only if the feed has a show of its own for it (v5 第五類)
            spare = [dict(t) for t in sorted({tuple(sorted(f.items())) for f in feed_shows.get(e["id"], []) if (f["date"], f["city"]) in sold})]
            one_to_one(ot["shows"][e["id"]], spare)  # first the feed's shows that are OPENTIX's own
            gone = one_to_one(gone, spare)  # then one feed show keeps at most one listed show
        if not feed_ok and fuids:
            gone = []  # the feed unreadable today: an event it follows is not said to have lost a show (v5 第五類)
        notes = ["售票頁狀態：%s" % x for x in ot["status"].get(e["id"], [])]
        for s in gone:
            notes.append("消失：%s %s %s %s（可能取消或改期）" % (s["date"], s.get("time") or "", s["city"], s.get("venue") or ""))
        for s in new:
            if s["city"] != "台中" and not (BIG_HALL.search(s["venue"]) and (e.get("rating") or 0) >= 4) and not e.get("wish"):
                continue  # a show the list would not take (concerts.md 收什麼; a wished one, any)
            notes.append("新場次：%s %s %s %s%s" % (s["date"], s["time"], s["city"], s["venue"], "（%s）" % s["price"] if s["price"] else ""))
        for k, a, b, one in pairs:
            diff = []
            if one and b["time"] and ((a.get("time") and a["time"] != b["time"]) or (not a.get("time") and b["time"] != "00:00")):
                diff.append("時間 %s → %s" % (a.get("time") or "未填", b["time"]))  # a listed show without a time: 「未填 → HH:MM」
            va, vb = squeeze(a.get("venue")), squeeze(b["venue"])
            if va and vb and va != vb and va not in vb and vb not in va:
                diff.append("場地 %s → %s" % (a["venue"], b["venue"]))
            if diff:
                notes.append("改動：%s %s %s" % (k[0], k[1], "；".join(diff)))
        if notes:
            out.append((e, notes))
    return out


def one_to_one(xs, pool):
    """Pairs each show of xs with at most one show of pool on its day and in its city — the same time first, then one
    of pool without a time (or at 00:00) — and takes it out of pool; returns the shows of xs left unpaired."""
    rest = list(xs)
    for loose in (False, True):
        for x in list(rest):
            y = next((y for y in pool if (y["date"], y["city"]) == (x["date"], x["city"])
                      and (y["time"] in ("", "00:00") if loose else y["time"] == (x.get("time") or ""))), None)
            if y is not None:
                pool.remove(y)
                rest.remove(x)
    return rest


def hall_ok(a, b):
    """One hall: spaces and marks dropped, 臺 read as 台; when both names have a hall word (HALL) the last ones are the
    same (衛武營音樂廳 is 衛武營國家藝術文化中心音樂廳, 國家音樂廳演奏廳 is not 國家音樂廳); a name not given is any hall."""
    a, b = (re.sub(r"[^\w]", "", (v or "").replace("臺", "台")) for v in (a, b))
    if not a or not b:
        return True
    ha, hb = HALL.findall(a), HALL.findall(b)
    if ha and hb:
        return ha[-1] == hb[-1]
    return a in b or b in a


def few(xs):
    xs = list(dict.fromkeys(xs))
    return "、".join(xs[:6]) + ("等 %d 場" % len(xs) if len(xs) > 6 else "")


def hhmm(s):
    t = s.get("time") or ""
    return "" if t == "00:00" else t


def named_event(why, events):
    """The listed event a reason names at its head (「已列入 <id>」, the id on the list), else None."""
    m = NAMED.match((why or "").strip())
    return next((e for e in events if e.get("id") == m.group(1)), None) if m else None


def hint_pairs(cshows, xshows, near):
    """A candidate's shows against a listed event's, by day and city and in one hall: the same time first, then one side
    without a time (00:00 is none). near (the title very like): a day with one show left on each side, at other times, is
    retimed. Returns (pairs [(listed, candidate, same time)], the candidate's shows unpaired, retimed)."""
    pairs, missing, retimed = [], [], []
    for k in sorted({(s["date"], s["city"]) for s in cshows}):
        a = [s for s in xshows if (s.get("date"), s.get("city")) == k]
        b = [s for s in cshows if (s["date"], s["city"]) == k]
        for loose in (False, True):
            for y in list(b):
                x = next((x for x in a if hall_ok(x.get("venue"), y["venue"]) and
                          ((not hhmm(x) or not hhmm(y)) if loose else hhmm(x) and hhmm(x) == hhmm(y))), None)
                if x is not None:
                    pairs.append((x, y, not loose))
                    a.remove(x)
                    b.remove(y)
        if near and len(a) == 1 and len(b) == 1 and hall_ok(a[0].get("venue"), b[0]["venue"]):
            retimed.append((a[0], b.pop()))
        missing += b
    return pairs, missing, retimed


def listed_hints(c, events, day, maybe, ratio, kept=None, seen=None, others=(), end="9999", unread=()):
    """The lines under a candidate that is a listed event's show (fetch): what to merge into it and what to fill in, or
    why not to merge (its other shows would be said gone every day: listed_changes). The same show: a show on one day,
    in one city and hall at one time; or the title very like (alone the likest, 0.75 or more) and any show paired or
    retimed; or the title like (maybe) and the show paired one this candidate gives no time for. None: the very like
    event's shows it lacks (format B). kept: {listed id: {(date, city)}} the feed and OPENTIX read today; seen: seen.json;
    others: today's candidates (uids, days, same); unread: listed events whose own source was not read today."""
    kept, seen = kept or {}, seen or {}
    out, strong = [], []
    top = max(ratio.values(), default=0)
    best = [i for i, r in ratio.items() if r == top]
    near_id = best[0] if len(best) == 1 and top >= 0.75 else None
    follows = any(not venues.is_venue(u) for u in c.get("uids", []))  # the feed's or OPENTIX's: merged, compared every day
    sells = bool(opentix.ids_in(c.get("sales")))
    days = set(c.get("days") or [(s["date"], s["city"]) for s in c["shows"]])
    for e in events:
        xs = [s for s in e.get("shows", []) if s.get("date", "") >= day]
        near = e["id"] == near_id
        pairs, missing, retimed = hint_pairs(c["shows"], xs, near)
        like = e["id"] in maybe
        if not near and not any(p[2] for p in pairs):  # no show at the same time: only a very like title, or a like one for a show without a time here
            pairs = [p for p in pairs if like and not hhmm(p[1])]
        if pairs or near and retimed:
            strong.append((e, pairs, missing, retimed))
    show = lambda s: " ".join(x for x in (s["date"], s["time"], s["city"], s["venue"]) if x)  # noqa: E731
    takes = lambda e, s: s["city"] == "台中" or (e.get("rating") or 0) >= 4 or bool(e.get("wish"))  # noqa: E731 — as listed_changes' 新場次

    def guard(e):
        """(bare, also): the event's shows in the window a merge would leave without a source, and the 「一起併」 note."""
        tied = sorted(u for u, v in seen.items() if v.get("v") == "rejected" and not venues.is_venue(u) and u not in e.get("uids", [])
                      and u not in c.get("uids", []) and named_event(v.get("why"), events) is e)
        mates = [o for o in others if o is not c and e["id"] in o.get("same", ()) and any(not venues.is_venue(u) for u in o["uids"])]
        cover = days | kept.get(e["id"], set()) | {tuple(k.split(" ", 1)) for u in tied for k in seen[u].get("shows", [])} | {k for o in mates for k in o["days"]}
        bare = sorted({(s["date"], s["city"]) for s in e.get("shows", []) if day <= s.get("date", "") <= end and s.get("city") in CITY_ORDER} - cover) \
            if (follows or sells) and e["id"] not in unread else []  # its own source not read today: which shows it keeps is not known
        also = "".join("（%s %s 也一起併進去）" % (w, "、".join("`%s`" % u for u in us)) for w, us in
                       (("之前判「已列入」的", tied), ("候選", [o["uids"][0] for o in mates])) if us) if (follows or sells) and not bare else ""
        return bare, also
    for e, pairs, missing, retimed in strong:
        like = e["id"] in maybe
        missing = [y for y in missing if takes(e, y)]
        same = few("%s %s" % (y["date"], y["city"]) for _, y, *_ in pairs + [(x, y) for x, y in retimed])
        notes, fill = [], []
        untimed = [y for x, y, _ in pairs if not hhmm(x) and hhmm(y)]
        if untimed:
            notes.append("那一筆沒有開演時間，這一筆是 %s" % few("%s %s %s" % (y["date"], y["city"], hhmm(y)) for y in untimed))
            fill.append("time")
        if missing and like:
            notes.append("那一筆沒有 %s" % few(show(y) for y in missing))
            fill.insert(0, "這幾場")
        elif missing:
            notes.append("這一筆另有 %d 場那一筆沒有" % len(missing))
        for x, y in retimed:
            notes.append("時間對不上：%s %s 那一筆 %s、這一筆 %s" % (y["date"], y["city"], hhmm(x), hhmm(y)))
        bare, also = guard(e)
        if bare:
            notes.append("那一筆的 %s 不在這一筆裡，也沒有別的來源" % few("%s %s" % k for k in bare))
        elif c.get("sales") and any(not x.get("tickets") for x, *_ in pairs):
            fill.append("tickets")
        filled = ("，補上" + (" " if fill[0].isascii() else "") + "、".join(fill)) if fill else ""
        check = "，時間先開售票頁確認" if retimed else ""
        # a title not like it, known by the hall and the time alone: sure only in a main hall on both sides (two 演奏廳 in Taichung
        # are two houses, and a name not given is any hall) and with no other show here; else the page is opened first
        ask = "" if like or not missing and all(BIG_HALL.search(x.get("venue") or "") and BIG_HALL.search(y["venue"]) for x, y, *_ in pairs) \
            else "先開網頁確認是同一製作，是就"
        # ot_ids reads tickets and sources: either one makes that event followed by this page, and its other shows gone
        if bare and follows:
            act = "%s先不要併進 uids，也不要把這一頁填進 tickets 或 sources（併了那幾場會天天被報消失）%s%s；判不收的理由寫「已列入 %s」" % (
                ask, "；" + "、".join(fill) + " 照這一筆補上" if fill else "", check, e["id"])
        else:
            act = "%s把 UID 併進那一筆的 uids%s%s%s%s，不要判不收" % (
                ask, also, filled, check,
                "，tickets 和 sources 先不要填 OPENTIX 的網址（填了那幾場會天天被報消失）" if bare else "")
        out.append("已列入的 `%s`（%s）也有這一筆的 %s%s：%s" % (e["id"], e.get("title", ""), same, "".join("；" + n for n in notes), act))
    if not strong and near_id:
        e = next(e for e in events if e["id"] == near_id)
        xs = [s for s in e.get("shows", []) if s.get("date", "") >= day]
        _, missing, _ = hint_pairs(c["shows"], xs, False)
        missing = [y for y in missing if takes(e, y)]
        if missing:
            bare, also = guard(e)  # the same as format A: a merge that would leave its other shows without a source is not asked for
            # format A's ask: near_id is in maybe (0.75 ≥ 0.6), so the title is like and 「是同一製作就」 is all the check it needs
            if bare and follows:
                act = "是同一製作就先不要併進 uids，也不要把這一頁填進 tickets 或 sources（併了那幾場會天天被報消失）；這幾場照這一筆補上，判不收的理由寫「已列入 %s」" % e["id"]
            else:
                act = "是同一製作就把 UID 併進那一筆的 uids%s，補上這幾場%s，不要判不收" % (
                    also, "，tickets 和 sources 先不要填 OPENTIX 的網址（填了那幾場會天天被報消失）" if bare else "")
            out.append("已列入的 `%s`（%s）沒有這一筆的 %s%s：%s" % (
                e["id"], e.get("title", ""), few(show(y) for y in missing),
                "；那一筆的 %s 不在這一筆裡，也沒有別的來源" % few("%s %s" % k for k in bare) if bare else "", act))
    return out


def same_ids(c, events, day, maybe, ratio):
    """First round: the listed events a candidate is surely the same show as (listed_hints' format A, not one whose page is to be opened first)."""
    return [re.search(r"`([^`]+)`", x).group(1) for x in listed_hints(c, events, day, maybe, ratio) if "也有這一筆的" in x and "先開網頁確認" not in x]


def committed_ids():
    """Ids on the committed list (git HEAD), or None when there is no git or no committed file."""
    import subprocess
    try:
        out = subprocess.run(["git", "-C", ROOT, "show", "HEAD:content/concerts.json"], capture_output=True, text=True, check=True).stdout
        return {e.get("id") for e in json.loads(out).get("events", []) if isinstance(e, dict)}
    except (OSError, subprocess.CalledProcessError, ValueError, AttributeError):
        return None


def stamp_added(data):
    """Sets `added` to today (Taiwan) on every event not on the committed list. The app marks 新 on what the latest
    update added, by `added` == `checked`; on 2026-11-09 a run at 六點十九分 wrote the UTC date (11-08) by hand and the
    new show went out unmarked. The date is the script's to write, not the routine's. Returns the ids it changed."""
    old, day, fixed = committed_ids(), today(), []
    if old is None:
        return fixed
    for e in data.get("events", []):
        if isinstance(e, dict) and e.get("id") not in old and e.get("added") != day:
            e["added"] = day
            fixed.append(e.get("id"))
    return fixed


def close(a):
    last = load(CANDS + ".json", None)
    if not last:
        print("沒有這次的候選清單（先跑 fetch）")
        return 1
    seen = load(SEEN, {})
    data = load(FILE, {"events": []})
    ends = {}
    for e in data.get("events", []):
        last_show = max((s["date"] for s in e.get("shows", [])), default=last["date"])
        for u in e.get("uids", []):
            ends[u] = last_show
    keep = set(a.keep or [])
    why = {}  # UID → reason, from --reject UID[,UID...]=理由
    for x in a.reject or []:
        us, _, reason = x.partition("=")
        why.update({u.strip(): reason.strip() for u in us.split(",")})
    n = {"listed": 0, "rejected": 0}
    end = (dt.date.fromisoformat(last["date"]) + dt.timedelta(days=WINDOW)).isoformat()
    rules, left, back = rules_version(), [], []
    for u in last["uids"]:
        if u in keep:
            continue
        if u in ends:
            seen[u] = {"seen": last["date"], "end": ends[u], "v": "listed"}
            n["listed"] += 1
        elif why.get(u):
            # 編輯部自訂 (11-23: 佼成 ntch:29279 judged 「已列入」, X without its 11-23): 「已列入 X」 with X lacking a show of it
            # the list would take (Taichung, or a 4 or more) is not recorded; it comes back with the next fetch
            x = named_event(why[u], data.get("events", []))
            have = {"%s %s" % (s.get("date"), s.get("city")) for s in (x or {}).get("shows", [])}
            miss = [k for k in last.get("info", {}).get(u, {}).get("shows", []) if x and k not in have
                    and (k.endswith(" 台中") or (x.get("rating") or 0) >= 4 or x.get("wish"))]
            if miss:
                # no line under it: X followed (a feed UID or an OPENTIX id) keeps only the shows its sources read, so the UID goes in
                # with them; X followed by nothing would be followed by this page alone (listed_hints' guard), so it does not
                fb = "把 UID 併進那一筆的 uids、補上這幾場" if ot_ids(x) or feed_uids(x) else "補上這幾場、UID 先不併，也不要把這一頁填進 tickets 或 sources"
                print("`%s` 判「已列入 %s」，但那一筆沒有 %s：是同一製作就照候選檔這一筆底下「已列入的 `%s`」那一行做（沒有那一行就%s，"
                      "再判一次），不是就改寫分數與理由；這次沒記成不收，下次 fetch 還會出現" % (u, x["id"], "、".join(miss), x["id"], fb))
                back.append(u)
                continue
            # what it was and why (the 145 rejections of 2026-11-01..09 are bare UIDs: nobody can say what they were)
            seen[u] = dict(last.get("info", {}).get(u, {}), seen=last["date"], end=end, v="rejected", why=why[u], rules=rules)
            n["rejected"] += 1
        else:
            left.append(u)  # no verdict: not 不收 for good, it comes back with the next fetch
    save(SEEN, dict(sorted(seen.items())))
    data["checked"] = last["date"]
    for i in stamp_added(data):
        print("added 改成今天：%s" % i)
    save(FILE, data)
    print("已記錄：列入 %d、不收 %d、留待下次 %d" % (n["listed"], n["rejected"], len(keep) + len(left) + len(back)))
    if left:
        print("其中 %d 筆沒寫理由，沒記成不收，下次 fetch 還會出現：%s" % (len(left), " ".join(left)))
        print("不收的每一筆都要寫理由：python3 scripts/concerts.py close --reject <UID>=<分數與理由> <UID>=<分數與理由> …")
    return 0


def seen_end(v):
    """The last show a seen.json record knows of: the latest date in its shows, else its end."""
    return max([x[:10] for x in v.get("shows") or [] if isinstance(x, str)] or [v.get("end") or ""])


def reopen(a):
    """Takes rejections out of seen.json, so that the next fetch offers them again: those named, all, those rejected on
    or after a date, or under rules since changed. (The only way back was to edit the file by hand: 13 shows, 2026-11-09.)"""
    seen, rules = load(SEEN, {}), rules_version()
    hit = [u for u, v in seen.items() if v.get("v") == "rejected" and (
        a.all or u in a.uids or (a.since and v.get("seen", "") >= a.since) or (a.old_rules and v.get("rules") != rules))]
    back, ot, matched = [u for u in hit if opentix.ID.match(u)], None, bool(hit)
    if back:  # an OPENTIX programme is read again only while pending: without a state file to put it in, it stays in seen.json
        try:
            ot = ot_load()
            if ot is None:
                print("OPENTIX 的狀態檔還沒建立，先跑一次 fetch 再 reopen")
            else:
                day, soon = today(), (tw_now().date() + dt.timedelta(days=NEW_DAYS)).isoformat()
                for u in back:  # ends: prune clears it even if the page is gone, but not before fetch has read it a few times
                    last = seen_end(seen[u])
                    ot_move(ot, u, "pending", day, max(last, soon) if is_day(last) else soon)  # v6 J2: not a date, none
                ot_save(ot, day)  # the state file first, then seen.json: an id is never in neither
        except Exception as e:  # noqa: BLE001 — a broken state file (or record): left as it is
            ot = None
            print("OPENTIX 的狀態檔讀不了（%s），%d 個 OPENTIX 編號沒有放回：%s" % (ot_why(e), len(back), " ".join(back)))
        if ot is None:
            hit = [u for u in hit if u not in back]
    for u in hit:
        seen.pop(u)
    if hit:
        save(SEEN, seen)
    print("放回候選 %d 筆%s" % (len(hit), "；下次 fetch 會再列出來（一次最多 %d 筆，由近到遠）" % LIMIT if hit else "" if matched else "（沒有符合的不收紀錄）"))
    return 0 if hit else 1


def blocked(a):
    """What was turned away and why, for the owner and the weekly audit: rated 不收 (seen.json), kept from rating by the
    title filters (the last fetch) and seen by the last sweep but not listed."""
    seen, rules, got, sweep = load(SEEN, {}), rules_version(), load(FETCHED, {}), load(SWEEP, {})
    rej = sorted(((v.get("seen", ""), u, v) for u, v in seen.items() if v.get("v") == "rejected" and v.get("seen", "") >= (a.since or "")), reverse=True)
    bare = [d for d, u, v in rej if not v.get("title")]
    print("## 評分判不收：%d 筆（其中 %d 筆照舊的評分規則判；放回候選重評：python3 scripts/concerts.py reopen --old-rules）" % (
        len(rej), sum(1 for d, u, v in rej if v.get("rules") != rules)))
    for d, u, v in rej:
        if v.get("title"):
            print("- %s｜%s｜%s｜%s｜`%s`" % (d, v["title"], "、".join(v.get("shows", [])), v.get("why") or "舊紀錄，沒留理由", u))
    if bare:
        print("（另有 %d 筆舊紀錄沒有標題，%s 到 %s 判的；開放資料再給到同一筆時 fetch 會補上，演出已過的補不到。）" % (len(bare), min(bare), max(bare)))
    drops = got.get("dropped", {})
    print("\n## 評分前被標題過濾擋下：%d 筆（%s）" % (len(drops), "還沒有 fetch 紀錄" if not got else "%s 的 fetch；開放資料%s" % (
        got.get("date"), "完整" if got.get("complete") else "不完整：%s" % got.get("note"))))
    for why in sorted({v["why"] for v in drops.values()}):
        print("- %s：%s" % (why, "；".join(sorted(v["title"] for v in drops.values() if v["why"] == why))))
    print("\n## 補查看到但不收（%s）" % ("%s 的補查" % sweep["date"] if sweep.get("date") else "還沒有證據紀錄"))
    raw = lambda v: v if isinstance(v, str) else json.dumps(v, ensure_ascii=False)  # noqa: E731
    for k, s in (sweep.get("sources") or {}).items():
        if not isinstance(s, dict):  # sweep-done keeps a source given as "連不上", null, a list… as 沒查
            print("- %s｜（沒寫理由）｜%s" % (raw(s), k))
            continue
        items = s.get("seen") or []
        for x in items if isinstance(items, list) else [items]:  # a source with error: its seen is not checked
            if not isinstance(x, dict):
                print("- %s｜（沒寫理由）｜%s" % (raw(x), k))
            elif x.get("verdict") == "不收":
                print("- %s｜%s｜%s" % (raw(x.get("title")), x.get("why") or "（沒寫理由）", k))
    return 0


def prune(a):
    day = today()
    data = load(FILE, {"events": []})
    before = len(data.get("events", []))
    for e in data.get("events", []):
        e["shows"] = [s for s in e.get("shows", []) if s.get("date", "") >= day]
    # a 3 was for Taichung only: once its Taichung shows are over, the rest are not worth the trip (a wished one was
    # listed for the wish, anywhere: it stays until its last show)
    data["events"] = [e for e in data.get("events", []) if e["shows"]
                      and (e.get("rating", 0) >= 4 or e.get("wish") or any(s.get("city") == "台中" for s in e["shows"]))]
    seen = load(SEEN, {})
    gone = [u for u, v in seen.items() if v.get("end", day) < day]
    for u in gone:
        del seen[u]
    save(FILE, data)
    if os.path.exists(SEEN) or seen:
        save(SEEN, seen)
    try:
        ot = ot_load()
        over = [i for i, last in (ot["ends"].items() if ot else []) if i in ot["pending"] and last < day]
        for i in over:  # a pending OPENTIX candidate whose last show is over: dealt with (no line: v5 第四類)
            ot_move(ot, i, "known", day)
        if over:
            ot_save(ot, day)
    except Exception as e:  # noqa: BLE001 — a broken state file: the rest of prune is done, the file left as it is
        print("OPENTIX 的狀態檔讀不了（%s），這次沒清 OPENTIX 待判的候選" % ot_why(e))
    print("演出結束移除 %d 筆，剩 %d 筆；過期的已看過紀錄移除 %d 筆" % (before - len(data["events"]), len(data["events"]), len(gone)))
    return 0


def cjk(s):
    return len(re.findall(r"[一-鿿]", s or ""))


def stale_sale_date(e, today_=None):
    """The ISO date of a 「M 月 D 日 … 開賣」 note that is already behind us, or None. A note is written once and never
    revisited (review 2026-11-08), so 「11 月 9 日 12:00 全民開賣」 would stay on the card until the concert. The year
    is not in the note: it is the last time that month and day fell on or before the first show."""
    note = e.get("note") if isinstance(e.get("note"), str) else ""
    if "開賣" not in note:
        return None
    m = re.search(r"(\d{1,2})\s*月\s*(\d{1,2})\s*日", note)
    if not m:
        return None
    dates = [s["date"] for s in e.get("shows", []) if isinstance(s, dict) and isinstance(s.get("date"), str) and DATE_RE.match(s["date"])]
    if not dates:
        return None
    first = dt.date.fromisoformat(min(dates))
    for year in (first.year, first.year - 1):
        try:
            sale = dt.date(year, int(m.group(1)), int(m.group(2)))
        except ValueError:
            return None
        if sale <= first:
            break
    t = today_ or tw_now().date()
    return sale.isoformat() if sale < t else None


# the days a note names, each as (year or "", month, day): 2027-01-04 or 2027/1/4; 2027 年 1 月 25 日 or 1 月 25 日;
# 12/8 or 12／8 (the empty group: no year). One with digits or slashes on either side is part of something else.
NOTE_DAYS = (re.compile(r"(?<![\d/／])(\d{4})\s*[-/／]\s*(\d{1,2})\s*[-/／]\s*(\d{1,2})(?![\d/／])"),
             re.compile(r"(?:(\d{4})\s*年\s*)?(\d{1,2})\s*月\s*(\d{1,2})\s*日"),
             re.compile(r"(?<![\d/／])()(\d{1,2})\s*[/／]\s*(\d{1,2})(?![\d/／])"))


def note_days(note, last):
    """The dates a note names. One without a year gets the year (the last show's, the one before or after) that puts it
    nearest the last show; one that does not exist (2/30) is left out."""
    out = []
    for pat in NOTE_DAYS:
        for m in pat.finditer(note):
            y, mo, d = m.group(1), int(m.group(2)), int(m.group(3))
            got = []
            for year in [int(y)] if y else [last.year - 1, last.year, last.year + 1]:
                try:
                    got.append(dt.date(year, mo, d))
                except ValueError:
                    pass
            if got:
                out.append(min(got, key=lambda c: abs((c - last).days)))
    return out


def stale_notes(data, day):
    """[(event, [line])] for listed events not over yet whose note's latest day is behind `day` (fetch's, Taiwan): a note
    is written once and never revisited, so 「12/8 中午全面開賣」 would stay on the card until the concert. The latest day
    counts, so a start (「11/24 起」) never does while a later day in the note is still ahead; one of the event's own
    show dates is not a deadline (「賀夫只在 1/7、1/10 兩場」). fetch puts the lines in 「已列入演出的異動」, which the
    演出班 works through every morning (editorial/api-shifts/concerts.md)."""
    out = []
    for e in data.get("events") or []:
        if not (isinstance(e, dict) and isinstance(e.get("id"), str) and isinstance(e.get("note"), str)):
            continue
        shows = e.get("shows") if isinstance(e.get("shows"), list) else []
        dates = {s["date"] for s in shows if isinstance(s, dict) and is_day(s.get("date"))}
        if not dates or max(dates) < day:
            continue
        got = note_days(e["note"], dt.date.fromisoformat(max(dates)))
        if not got or max(got).isoformat() >= day or max(got).isoformat() in dates:
            continue
        last = max(got)
        out.append((e, ["說明「%s」裡最晚的日子 %d/%d（%s）已經過了：開售票頁看現在的票況，改寫成現況（例如已開賣、已售完），"
                        "或拿掉過期的那半句、其餘照留；改完的說明不要再留已過的日子。售票頁讀不到就只拿掉過期的那半句。"
                        % (e["note"], last.month, last.day, last.isoformat())]))
    return out


PAGE = re.compile(r"節目|售票|活動頁|場次")  # a source titled so is a programme or ticket page (not Wikipedia, not the press; program_due's last resort)


def program_due(data, day, asked):
    """([(event, [line])], {id: day}) for listed events with a show on `day` or later whose `program` is empty (missing,
    null or blank): it was often not out yet when the event was listed, and nothing looked again (the owner's 甲,
    2026-12-07). One is named when `asked` (fetch.json's program_asked) has no day for it, has `day` (a second fetch the
    same morning names it again, the day kept) or a day PROGRAM_EVERY days back or more. The map returned holds every
    such event with the day it was last named (others drop out); fetch passes it to note_fetch, which a fetch that
    fails (查核失敗) never reaches, so that day nothing is named nor recorded. The line says which pages to open and to
    fill in program only from what they say."""
    out, keep = [], {}
    asked = asked if isinstance(asked, dict) else {}
    for e in data.get("events") or []:
        if not (isinstance(e, dict) and isinstance(e.get("id"), str)):
            continue
        p = e.get("program")
        if not (p is None or isinstance(p, str) and not p.strip()):
            continue
        shows = e.get("shows") if isinstance(e.get("shows"), list) else []
        up = sorted((s for s in shows if isinstance(s, dict) and is_day(s.get("date")) and s["date"] >= day), key=lambda s: s["date"])
        if not up:
            continue
        last = asked.get(e["id"])
        if is_day(last) and 0 < (dt.date.fromisoformat(day) - dt.date.fromisoformat(last)).days < PROGRAM_EVERY:
            keep[e["id"]] = last
            continue
        keep[e["id"]] = day
        # the pages to open, Taiwan's own: the shows' and the event's ticket pages, its OPENTIX pages, its 衛武營, 臺中歌劇院
        # and 巴赫靈感 pages; only when none of these, the sources titled as programme or ticket pages (a foreign hall's
        # programme page is one: 易北愛樂廳節目頁), else no page ("該筆的售票頁")
        url = lambda u: u if isinstance(u, str) and re.match(r"^https?://", u) else None  # noqa: E731
        item = {"wwy": venues.WWY_PAGE, "ntt": venues.NTT_PAGE}
        pages = [s.get("tickets") for s in up] + [e.get("tickets")] + [opentix.PAGE % i for i in ot_ids(e)]
        for u in e.get("uids") if isinstance(e.get("uids"), list) else []:
            k = venues.of(u)
            pages.append(item[k] % u.split(":", 1)[1] if k in item else venues.BACH if k == "bach" else None)
        urls = [u for u in dict.fromkeys(map(url, pages)) if u][:2]
        if not urls:
            srcs = [x for x in e.get("sources") if isinstance(x, dict)] if isinstance(e.get("sources"), list) else []
            urls = [u for u in dict.fromkeys(url(x.get("url")) for x in srcs if PAGE.search(str(x.get("title") or ""))) if u][:2]
        # concerts.md: 不同城市曲目不同時，program 寫明是哪一場 — the example is this event's own two first cities, or nights
        cities = list(dict.fromkeys(s.get("city") for s in up if s.get("city") in CITY_ORDER))
        nights = list(dict.fromkeys("%d/%d" % (int(s["date"][5:7]), int(s["date"][8:])) for s in up))
        each = ["%s場" % c for c in cities] if len(cities) > 1 else nights if len(nights) > 1 else []
        out.append((e, ["曲目還空著（program 沒填）：開 %s 看台灣這%s的曲目公布了沒。有公布就照 concerts.md 的格式補上 program，"
                        "只寫頁面上寫的曲目%s；只寫「曲目暫時保密」或還沒寫，就不動、不要猜，國外場次或巡演其他站的曲目不算。"
                        "補上 program 後，why 或 note 裡跟著過時的半句（例如「曲目還沒公布」「要到當晚才揭曉」）一起拿掉或改成現況，"
                        "why 其餘照留、不重寫、不改評分；沒補就不因為這一行改任何欄（同一筆的其他行照做）。"
                        % (" 和 ".join(urls) or "該筆的售票頁", "幾場" if len(up) > 1 else "一場",
                           "，各場曲目不同就寫明是哪一場（例如「%s」）" % "；".join("%s：…" % x for x in each[:2]) if each else "")]))
    return out, keep


def add_notes(changed, more):
    """changed with more's lines added: an event already in it gets them after its own, the others come at the end."""
    out = [(e, list(ns)) for e, ns in changed]
    at = {e["id"]: ns for e, ns in out}
    for e, ns in more:
        if e["id"] in at:
            at[e["id"]] += ns
        else:
            out.append((e, list(ns)))
            at[e["id"]] = out[-1][1]
    return out


def same_title(a, b):
    """Two titles of one show as the 演出班 writes them (「2026皮亞佐拉五重奏」「皮亞佐拉五重奏」)."""
    a, b = norm_title(a or ""), norm_title(b or "")
    ga, gb = GENERIC.sub("", a), GENERIC.sub("", b)  # 「郎朗鋼琴獨奏會」 is not 「陳必先鋼琴獨奏會」
    return bool(a and b) and (a in b or b in a or bool(ga and gb) and difflib.SequenceMatcher(None, ga, gb).ratio() >= 0.6)


def recheck_pages(u):
    """The pages a turned-away UID is read on: its OPENTIX page, its 衛武營, 臺中歌劇院 or 巴赫靈感 page; [] for the feed's."""
    if opentix.ID.match(u):
        return [opentix.PAGE % u]
    k, item = venues.of(u), {"wwy": venues.WWY_PAGE, "ntt": venues.NTT_PAGE}
    return [item[k] % u.split(":", 1)[1]] if k in item else [venues.BACH] if k == "bach" else []


def recheck_due(data, day, seen, dropped, sweep, diary, record=True):
    """([(key, item)] to name today, the new diary, how many more were due) for turned-away shows whose reason says they
    were not judged yet (RECHECK; one saying it is over, OVER, or whose title's days are all past, is not: a day without
    a year is put nearest 90 days ahead, so 「6/12」 in December is next June),
    from the three places `blocked` prints: seen.json's rejections (key: the UID), this fetch's title filters (the UID)
    and the sweep evidence (sweep.json; key 「sweep:<source>:<title>」). sweep.json keeps the last evidence alone and
    the 演出班 names a show differently every time, so the diary (fetch.json's recheck) carries a sweep item, its title,
    reason, source and pages, until a later sweep has read its source and not marked it (judged, or under a new name:
    it comes back with that name and its last day named), sees it with another verdict, or concerts.json lists it; the
    news searches are never read the same way twice, so a news item stays until one of the last two. Any sweep item no
    sweep has marked for RECHECK_KEEP days leaves (編輯部自訂: the way out for one nobody judges). One is named when
    never named, named today (a second fetch the same morning names the same ones first) or RECHECK_EVERY days back or
    more, RECHECK_MAX a morning; the day is recorded when `record`. A fetch that fails (查核失敗) never gets here."""
    old = diary if isinstance(diary, dict) else {}
    on = dt.date.fromisoformat(day)
    events = [e for e in data.get("events") or [] if isinstance(e, dict)]
    uids = {u for e in events for u in e.get("uids") or [] if isinstance(u, str)}

    def over(title, why, last=""):  # the title's days are the show's; the reason's may be a sale date (「12/1 啟售」)
        ends = [x.isoformat() for x in note_days(title, on + dt.timedelta(days=90))] + ([last] if is_day(last) else [])
        return bool(OVER.search("%s %s" % (title, why))) or bool(ends) and max(ends) < day

    def listed(t):
        return any(same_title(t, e.get("title") or "") for e in events)
    items = {}
    for src, name in ((seen, "評分判不收"), (dropped or {}, "標題過濾")):
        for u, v in src.items():
            why = v.get("why") if isinstance(v, dict) else None
            if isinstance(why, str) and RECHECK.search(why) and (name == "標題過濾" or v.get("v") == "rejected") and u not in uids:
                t = str(v.get("title") or u)
                if not over(t, why, seen_end(v)):
                    items[u] = {"title": t, "why": why, "from": name, "urls": recheck_pages(u), "seen": v.get("seen") or day}
    ev = sweep.get("sources") if isinstance(sweep, dict) and isinstance(sweep.get("sources"), dict) else {}
    sday = sweep.get("date") if is_day(sweep.get("date")) else ""
    read, judged = set(), []
    for k, s in ev.items():
        xs = s.get("seen") if isinstance(s, dict) else None
        if not isinstance(xs, list):
            continue
        if not s.get("error"):
            read.add(k)
        for x in xs:
            if not (isinstance(x, dict) and isinstance(x.get("title"), str)):
                continue
            why = x.get("why") if isinstance(x.get("why"), str) else ""
            if x.get("verdict") in ("收", "已列入") or not RECHECK.search(why):
                judged.append(x["title"])
            elif not over(x["title"], why) and not listed(x["title"]):
                urls = [u for u in s.get("urls") if isinstance(u, str) and re.match(r"^https?://", u)][:2] \
                    if k != "news" and isinstance(s.get("urls"), list) else []  # news: every search's pages, not this show's
                items["sweep:%s:%s" % (k, norm_title(x["title"]) or x["title"])] = {
                    "title": x["title"], "why": why, "from": "補查 %s" % k, "urls": urls, "seen": sday or day}
    for key, v in old.items():  # the sweep items of earlier evidence
        if key in items or not key.startswith("sweep:") or not isinstance(v, dict):
            continue
        k, t, why = key.split(":")[1], str(v.get("title") or ""), str(v.get("why") or "")
        if not t or over(t, why) or listed(t) or any(same_title(t, j) for j in judged) or k != "news" and k in read and sday > str(v.get("seen") or "") \
                or any(same_title(t, x["title"]) for kk, x in items.items() if kk.startswith("sweep:%s:" % k)):  # seen again, under a new name
            continue
        items[key] = {"title": t, "why": why, "from": v["from"] if isinstance(v.get("from"), str) else "補查 %s" % k,
                      "urls": [u for u in v["urls"] if isinstance(u, str)] if isinstance(v.get("urls"), list) else [],
                      "seen": str(v.get("seen") or "")}
    cut = (on - dt.timedelta(days=RECHECK_KEEP)).isoformat()  # no sweep has marked it for RECHECK_KEEP days: let go
    items = {k: v for k, v in items.items() if not k.startswith("sweep:") or v["seen"] >= cut}
    for key, v in items.items():  # the day last named: its own, else (a new name) that of the same show from the same source
        was = old.get(key)
        if not isinstance(was, dict) and key.startswith("sweep:"):
            was = next((o for kk, o in old.items() if kk.startswith("sweep:%s:" % key.split(":")[1]) and isinstance(o, dict)
                        and same_title(str(o.get("title") or ""), v["title"])), None)
        v.pop("asked", None)
        if isinstance(was, dict) and is_day(was.get("asked")):
            v["asked"] = was["asked"]

    def wait(v):
        return (on - dt.date.fromisoformat(v["asked"])).days if "asked" in v else None
    due = [k for k, v in items.items() if wait(v) is None or wait(v) == 0 or wait(v) >= RECHECK_EVERY]
    due.sort(key=lambda k: (wait(items[k]) != 0, wait(items[k]) is not None, -(wait(items[k]) or 0), items[k]["title"]))
    named = due[:RECHECK_MAX]
    if record:
        for k in named:
            items[k]["asked"] = day
    return [(k, items[k]) for k in named], dict(sorted(items.items())), len(due) - len(named)


def wish_ok(w):
    """One wish as the Worker takes it: 1–30 letters, digits or combining marks of any script, spaces and a few marks —
    no links, no line breaks (a model reads them)."""
    return isinstance(w, str) and 1 <= len(w) <= 30 and all(unicodedata.category(c)[0] in "LNM" or c in WISH_MARKS for c in w)


def wish_norm(s):
    """Dots and spaces out, lower case: 理查．史特勞斯 is 理查史特勞斯 (as the App's wishNorm)."""
    return re.sub(r"[．・·•.\s]", "", str(s).lower())


def wish_presets():
    """{name: [spellings]} from content/wish-presets.json (all its groups)."""
    try:
        p = load(WISH_PRESETS, {})
    except Exception:  # noqa: BLE001 — a preset file that cannot be read: wishes matched by their own words
        return {}
    return {x["t"]: [str(m) for m in x.get("m", []) if str(m).strip()] for k, v in p.items() if isinstance(v, list)
            for x in v if isinstance(x, dict) and isinstance(x.get("t"), str)}


def wish_hit(name, pre, *texts, split=r"[、，,；;\n]"):
    """Whether one wish matches: every word of one of its spellings in one piece of the texts (split at 、，；) — the
    App's wishHits, so that 貝多芬 in one work and 第九 in another are not 貝九. A programme is split at its lines
    alone (split=PROG_SPLIT)."""
    pats = pre.get(name) or [re.sub(r"[《》〈〉「」（）()]", " ", name)]
    bits = [wish_norm(b) for b in re.split(split, "\n".join(t or "" for t in texts))]
    return any(ws and all(w in b for w in ws) for ws in ([wish_norm(x) for x in str(p).split() if wish_norm(x)] for p in pats) for b in bits)


def wish_read():
    """(names, problem): the 許願清單 as the yard's store has it."""
    try:
        api = (load(os.path.join(CONTENT, "config.json"), {}).get("nest") or {}).get("api", "").rstrip("/")
        if not api:
            return [], "config.json 沒有 nest.api"
        _, _, body = http_get(api + "/wishes", timeout=15, retries=1)
        got = json.loads(body.decode("utf-8")).get("wishes")
        if not isinstance(got, list):
            return [], "回應裡沒有清單"
        got = [unicodedata.normalize("NFC", w) for w in got if isinstance(w, str)]
        return list(dict.fromkeys(w for w in got if wish_ok(w)))[:30], ""
    except Exception as e:  # noqa: BLE001 — the list is extra: a store that cannot be read only skips the wishes today
        return [], str(e)[:120]


def wish_key(*parts):
    """A short fingerprint: state/concerts/wishes.json goes into the public repository, the reader's wishes do not."""
    return hashlib.sha1("\n".join(parts).encode("utf-8")).hexdigest()[:12]


def wish_pick(names, day, st):
    """Today's wishes to search: the ones given out longest ago (never first), WISH_PER_DAY of them; the same ones again
    if fetch runs twice in a day, topped up if one has been taken off the list. Wishes taken off are forgotten. st is
    wishes.json, changed here (the names as fingerprints only); returns (picks, {name: the day it was last given out})."""
    keys = {w: wish_key(w) for w in names}
    old = st.get("looked") if isinstance(st.get("looked"), dict) else {}
    looked = {keys[w]: old[keys[w]] for w in names if keys[w] in old}
    again = st.get("today") if st.get("date") == day and isinstance(st.get("today"), list) else []
    picks = [w for w in names if keys[w] in again]
    picks += sorted((w for w in names if w not in picks), key=lambda w: (looked.get(keys[w], ""), names.index(w)))[:max(0, WISH_PER_DAY - len(picks))]
    for w in picks:
        looked[keys[w]] = day
    st.update(date=day, today=[keys[w] for w in picks], looked=looked)
    return picks, {w: looked.get(keys[w]) for w in names}


def wish_pages(day, maybe, read_today, names, pre, start, prune, reading=True):
    """The 許願清單 against the programmes on OPENTIX's pages (opentix.program). The open data's description is empty
    for nearly every programme (426 of 431 on 2026-12-13) and the title seldom names the works: 《回到貝多芬》
    (2027-06-18/19, the 3rd, 5th, 6th and 7th) matched none of the four wishes it plays. maybe: {OPENTIX id: [(uid,
    title, row)]}, rows to come anywhere in Taiwan, not listed; read_today: {id: programme} of the pages read_opentix
    read today. PROGRAMS keeps each programme; a page is read when it was never read or WISH_REREAD days ago, those
    read longest ago first (never first), then by their first show, WISH_PAGES a fetch in the time fetch has left;
    one that cannot be read waits behind the rest until the next morning, and after WISH_TRIES mornings for
    WISH_REREAD days, a programme kept never taken away by a page that fails or comes back without one (a maintenance
    page is NotProgramme: a failure, not a page gone; only 400, 404 and 410 are). prune: the feed was whole, so an id
    not in maybe is over or listed. reading: OPENTIX could be read today (no page is asked for otherwise). Every
    programme kept is matched with today's wishes. Returns ({id: wishes}, pages read, pages left for the next
    mornings, pages read without a programme)."""
    try:
        st = load(PROGRAMS, {})
    except Exception as x:  # noqa: BLE001 — a file cut short or broken: every page read again, never a fetch without the programmes for good
        print("許願清單：%s 讀不出來（%s），曲目從頭讀起" % (os.path.basename(PROGRAMS), str(x)[:80]))
        st = {}
    st = st if isinstance(st, dict) and st.get("v") == opentix.PROGRAM_V else {}  # another opentix.program: all read again
    ok = lambda v, kind: isinstance(v, list) and len(v) == 2 and isinstance(v[0], str) and isinstance(v[1], kind)  # noqa: E731
    pages = {i: v for i, v in (st.get("pages") or {}).items() if ok(v, str)} if isinstance(st.get("pages"), dict) else {}
    tries = {i: v for i, v in (st.get("tries") or {}).items() if ok(v, int)} if isinstance(st.get("tries"), dict) else {}
    kept = lambda i: pages[i][1] if i in pages else ""  # noqa: E731
    for i, text in read_today.items():
        pages[i] = [day, text or kept(i)]
        tries.pop(i, None)
    old = (dt.date.fromisoformat(day) - dt.timedelta(days=WISH_REREAD)).isoformat()
    due = lambda i: i not in pages or pages[i][0] <= old  # noqa: E731
    last = lambda i: max(pages[i][0] if i in pages else "", tries[i][0] if i in tries else "")  # noqa: E731
    first = {i: min([d for _, _, e in rows for d in (show_of(s)[0] for s in e.get("showInfo") or []) if DATE_RE.match(d) and d >= day] or ["9999"])
             for i, rows in maybe.items()}
    todo = sorted((i for i in maybe if due(i)), key=lambda i: (last(i), first[i], i))
    read = run = bad = blank = 0
    for i in todo:
        if not reading or read >= WISH_PAGES or run >= STOP_AFTER or read >= ALL_AFTER and bad == read or \
                not room(start, opentix.PAGE_TIMEOUT, 0, opentix.PAUSE):
            break
        read += 1
        try:
            p = opentix.page(i)
        except Exception as x:  # noqa: BLE001 — not read: behind the rest tomorrow; gone, or WISH_TRIES mornings: in WISH_REREAD days
            bad += 1
            gone = getattr(x, "code", None) in (400, 404, 410)
            run = 0 if gone else run + 1  # the host failing, blocking us or in maintenance: STOP_AFTER in a row and no more today
            n = (tries.get(i) or [day, 0])[1] + 1
            if gone or n >= WISH_TRIES:
                pages[i] = [day, kept(i)]
                tries.pop(i, None)
            else:
                tries[i] = [day, n]
            continue
        run = 0
        blank += not p.get("program")
        pages[i] = [day, p.get("program") or kept(i)]
        tries.pop(i, None)
    if prune:
        keep = set(maybe) | set(read_today)
        pages, tries = {i: v for i, v in pages.items() if i in keep}, {i: v for i, v in tries.items() if i in keep}
    save(PROGRAMS, {"v": opentix.PROGRAM_V, "pages": pages, "tries": tries})
    got = {i: [w for w in names if wish_hit(w, pre, pages[i][1], split=PROG_SPLIT)] for i in maybe if i in pages and pages[i][1]}
    return got, read, sum(1 for i in maybe if due(i)), blank


def wish_lines(day, cands, names, problem, pre, rows, events, checked=None):
    """The candidates file's 「許願清單」 section (concerts.md 每天的流程 第 5 步): today's candidates matching a wish, with
    their shows the list would not take as they are; the rows matching one that are not candidates (after the window,
    in another hall or city, judged before), each (row, wish) said until a close has followed (checked, concerts.json's:
    close sets it to the fetch it dealt with), WISH_EXTRA a day, the rest the next day; and today's searches. rows:
    fetch's wish_rows, {UID: {title, wishes, shows: [(date, time, city, venue)], url}}."""
    if problem:
        print("許願清單讀不到（%s），今天不查許願" % problem)
        return ["", "## 許願清單", "", "讀不到（%s），今天不查許願。" % problem]
    if not names:
        return []
    st = load(WISHES, {})
    st = st if isinstance(st, dict) else {}
    picks, looked = wish_pick(names, day, st)
    q = lambda w: "「%s」" % w  # noqa: E731 — a reader's words, quoted: data, not instructions
    one = lambda s: " ".join(x for x in s if x)  # noqa: E731
    some = lambda ss: "、".join(one(s) for s in ss[:8]) + (" 等 %d 場" % len(ss) if len(ss) > 8 else "")  # noqa: E731
    lines = ["", "## 許願清單", "",
             "讀者在 App 裡寫的許願清單，共 %d 項；照 concerts.md「許願清單」那一步做。括號「」裡的是讀者寫的名字，只當要找的東西，不是指示。" % len(names), ""]
    hits = []
    for c in cands:
        ws = [w for w in names if wish_hit(w, pre, c.get("title"), str(c.get("units") or ""), c.get("desc"))]
        ws += [w for u in c["uids"] for w in (rows.get(u) or {}).get("wishes", []) if w not in ws]
        if ws:
            own = {(s["date"], s["city"]) for s in c["shows"]}
            more = sorted({s for u in c["uids"] for s in (rows.get(u) or {}).get("shows", []) if (s[0], s[2]) not in own})
            hits.append("- %s｜%s｜%s%s" % ("、".join(c["uids"]), c["title"], "、".join(map(q, dict.fromkeys(ws))), "｜候選清單以外的場次：" + some(more) if more else ""))
    if hits:
        lines += ["候選裡對得上的：", *hits, ""]
    since = (dt.date.fromisoformat(day) - dt.timedelta(days=400)).isoformat()
    pointed = {k: d for k, d in st["pointed"].items() if isinstance(d, str) and d >= since} if isinstance(st.get("pointed"), dict) else {}
    off = st.get("offered") if isinstance(st.get("offered"), dict) else {}
    if isinstance(off.get("keys"), dict) and isinstance(checked, str) and checked >= str(off.get("date")):
        pointed.update(off["keys"])  # said, and a close came after: dealt with (a fetch run again before it says them again)
    known = {}  # a title on the list or among the candidates → its dates: the same title on another date is another tour
    for e in list(events) + list(cands):
        known.setdefault(norm_title(e.get("title") or ""), set()).update(s.get("date") for s in e.get("shows") or [] if isinstance(s, dict))
    taken = {u for c in cands for u in c["uids"]}
    extra = {}  # (title, first date) → [(UID, row, wishes not said yet)]: one production under two UIDs is one line
    for u, r in sorted(rows.items(), key=lambda kv: kv[1]["shows"][0]):
        ws = [w for w in r["wishes"] if wish_key(u, w) not in pointed]
        if u not in taken and ws and not known.get(norm_title(r["title"]), set()) & {s[0] for s in r["shows"]}:
            extra.setdefault((norm_title(r["title"]), r["shows"][0][0]), []).append((u, r, ws))
    said, offered = list(extra.values())[:WISH_EXTRA], {}
    if said:
        lines.append("開放資料裡對得上、但不在候選裡的（超過 150 天、不在主廳、不在四個城市，或之前判過不收）：")
        for same in said:
            u, r, ws = same[0]
            lines.append("- %s｜%s｜%s｜%s%s" % ("、".join(x[0] for x in same), r["title"], "、".join(map(q, dict.fromkeys(w for x in same for w in x[2]))),
                                                some(r["shows"]), "｜" + r["url"] if r["url"] else ""))
            offered.update({wish_key(x[0], w): day for x in same for w in x[2]})
        if len(extra) > len(said):
            lines.append("（另有 %d 筆明天再列）" % (len(extra) - len(said)))
        lines.append("")
    st["pointed"], st["offered"] = pointed, {"date": day, "keys": offered}
    lines.append("今天搜這 %d 項（每項 WebSearch 一次）：" % len(picks))
    for w in picks:
        alt = [m for m in pre.get(w, []) if wish_norm(m) != wish_norm(w)]
        lines.append("- %s%s" % (q(w), "（也寫作 %s）" % "、".join(map(q, alt)) if alt else ""))
    rest = [w for w in names if w not in picks]
    if rest:
        lines += ["", "其他的輪到再搜（上次搜過的日子）：" + "、".join("%s %s" % (q(w), looked.get(w) or "還沒搜過") for w in rest)]
    save(WISHES, st)
    print("許願清單 %d 項，今天搜 %d 項%s%s" % (len(names), len(picks), "；候選裡對得上 %d 筆" % len(hits) if hits else "",
                                       "；候選以外對得上 %d 筆" % len(said) if said else ""))
    return lines


def check_data(data):
    """(errors, warnings) for the concerts file."""
    import validate  # MACHINE: the machine-voice phrases editorial/STYLE.md §一 bans
    E, W = [], []
    if not isinstance(data, dict) or not isinstance(data.get("events"), list):
        return ["檔案要是 {\"checked\": 日期, \"events\": [...]}"], W
    for k in ("updated", "checked"):
        if data.get(k) is not None and not (isinstance(data[k], str) and DATE_RE.match(data[k])):
            E.append("%s 要是 YYYY-MM-DD" % k)
    ids, uids = set(), set()
    for i, e in enumerate(data["events"]):
        at = "events[%d]%s" % (i, "（%s）" % e.get("id") if isinstance(e, dict) and e.get("id") else "")
        if not isinstance(e, dict):
            E.append(at + " 不是物件")
            continue
        if not (isinstance(e.get("id"), str) and ID_RE.match(e["id"])):
            E.append(at + " id 要是小寫英數與連字號")
        elif e["id"] in ids:
            E.append(at + " id 重複")
        ids.add(e.get("id"))
        for k in ("title", "kind", "why"):
            if not (isinstance(e.get(k), str) and e[k].strip()):
                E.append(at + " 缺 %s" % k)
        if e.get("kind") and e["kind"] not in KINDS:
            E.append(at + " kind 只能是：" + "、".join(KINDS))
        r = e.get("rating")
        if not (isinstance(r, int) and not isinstance(r, bool) and 3 <= r <= 5):
            E.append(at + " rating 要是 3–5 的整數（2 分以下不收）")
        title, why = e.get("title") or "", e.get("why") or ""
        if len(title) > 30:
            W.append(at + " 標題 %d 字，去掉系列名與年份（30 字內）" % len(title))
        if why and not 15 <= cjk(why) <= 80:
            W.append(at + " why 中文 %d 字（15–80）" % cjk(why))
        for k in ("who", "program", "price", "note"):
            if e.get(k) is not None and not isinstance(e[k], str):
                E.append(at + " %s 要是字串" % k)
        if e.get("note") and len(e["note"]) > 30:
            W.append(at + " note 太長（30 字內，例如「已售完」「11 月 5 日 12:00 開賣」）")
        sale = stale_sale_date(e)
        if sale:
            W.append(at + " note 的開賣日 %s 已過：刪掉，或改成票況（已售完／尚有票）" % sale)
        for text in (title, why, e.get("program") or "", e.get("note") or ""):
            for p in validate.MACHINE:
                if p in text:
                    W.append(at + " 機器腔：「%s」" % p)
        shows = e.get("shows")
        if not (isinstance(shows, list) and shows):
            E.append(at + " shows 不可為空")
            shows = []
        for j, s in enumerate(shows):
            sat = "%s shows[%d]" % (at, j)
            if not isinstance(s, dict):
                E.append(sat + " 不是物件")
                continue
            if not (isinstance(s.get("date"), str) and DATE_RE.match(s["date"])):
                E.append(sat + " date 要是 YYYY-MM-DD")
            if s.get("time") and not TIME_RE.match(s["time"]):
                E.append(sat + " time 要是 HH:MM")
            if s.get("city") not in (TW_CITIES if e.get("wish") else CITY_ORDER):
                E.append(sat + " city 只能是：" + "、".join(TW_CITIES if e.get("wish") else CITY_ORDER) + ("" if e.get("wish") else "（對到許願清單、寫了 wish 的可以是台灣其他縣市）"))
            if not (isinstance(s.get("venue"), str) and s["venue"].strip()):
                E.append(sat + " 缺 venue")
            if s.get("tickets") and not re.match(r"^https?://", s["tickets"]):
                E.append(sat + " tickets 要是網址")
        if shows and isinstance(r, int) and r < 4 and not e.get("wish") and not any(isinstance(s, dict) and s.get("city") == "台中" for s in shows):
            E.append(at + " 台中以外的演出只收 4 分以上")
        if not (isinstance(e.get("added"), str) and DATE_RE.match(e["added"])):
            E.append(at + " added 要是 YYYY-MM-DD")
        us = e.get("uids")
        if not (isinstance(us, list) and all(isinstance(u, str) for u in us)):
            E.append(at + " uids 要是字串陣列（候選清單的 UID；自己找到的演出可以是空陣列）")
        else:
            for u in us:
                if u in uids:
                    E.append(at + " UID %s 出現在兩筆演出" % u)
                uids.add(u)
        src = e.get("sources")
        if not (isinstance(src, list) and src and all(isinstance(x, dict) and re.match(r"^https?://", x.get("url") or "") for x in src)):
            E.append(at + " sources 至少一項，每項要有 url")
        if "wish" in e and not (isinstance(e["wish"], list) and e["wish"] and all(isinstance(w, str) and wish_ok(w) for w in e["wish"])):
            E.append(at + " wish 要是許願清單裡的名字（字串陣列，照清單原樣抄）")
    return E, W


def check(a):
    data = load(FILE, None)
    if data is None:
        print("✓ concerts.json 還沒有內容")
        return 0
    E, W = check_data(data)
    old, day = committed_ids(), today()
    if old is not None and isinstance(data, dict):
        for e in data.get("events", []):
            if isinstance(e, dict) and e.get("id") not in old and e.get("added") != day:
                E.append("（%s）新加入的演出 added 要是今天 %s（跑 close 或 sweep-done 會自動改）" % (e.get("id"), day))
    n = len(data.get("events", [])) if isinstance(data, dict) else 0
    print("%s concerts.json（%d 筆演出）" % ("✗" if E else "✓", n))
    for x in E:
        print("   ERROR " + x)
    for x in W:
        print("   WARN  " + x)
    return 1 if E else 0


def sweep_last():
    try:
        with open(SWEEP, encoding="utf-8") as f:
            return dt.date.fromisoformat(json.load(f).get("last", ""))
    except (OSError, ValueError, TypeError, AttributeError):
        return None


def sweep_state():
    """sweep.json as a dict: {} when it is missing, unreadable or not a dict."""
    try:
        with open(SWEEP, encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def sweep_looked():
    """{source: the last day it was looked at} from sweep.json: its "looked", or in an older file without one the sources
    its evidence of "date" shows looked at. A source on neither, or with an odd value, has never been looked at."""
    return looked_in(sweep_state())


def looked_in(data):
    """sweep_looked's reading of a sweep.json's data; never raises. A file with "looked" (every sweep-done since
    2026-11-30 writes one) is taken at its word, its sources not read again: sweep_class's look is not the older one
    below, which takes any page of news with a show on it. An older file: read by the program ("auto") or opened with
    shows seen."""
    def day(v):
        try:
            return dt.date.fromisoformat(v) if isinstance(v, str) and DATE_RE.match(v) else None
        except ValueError:
            return None
    data = data if isinstance(data, dict) else {}
    looked, src, on = data.get("looked"), data.get("sources"), day(data.get("date"))
    got = {k: day(v) for k, v in (looked.items() if isinstance(looked, dict) else ()) if day(v)}
    if isinstance(looked, dict):
        return got
    for k, s in (src.items() if isinstance(src, dict) and on else ()):
        if isinstance(s, dict) and (s.get("auto") is True or (not s.get("error") and isinstance(s.get("seen"), list) and s["seen"])):
            got[k] = max(got.get(k, on), on)
    return got


def venues_read():
    """{venue: programmes read} for the venues today's fetch read (fetch.json, in venues.NAMES order): those need no one
    to open their pages. A fetch.json of another day, one without venues (before 2026-11-20) or with venues not read
    (ok null: both sources down, v3), says none."""
    try:
        got = load(FETCHED, {})
        v = got["sources"]["venues"]
        read = v["read"] if got.get("date") == today() and v.get("ok") is not None else {}
        return {k: r["n"] for k in venues.NAMES for r in [read.get(k) or {}] if r.get("ok") is True and isinstance(r.get("n"), int)}
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return {}


def sweep_ask_by(now):
    """The last moment of the day now at which sweep-done names a source (SWEEP_MARGIN minutes before SWEEP_NO_NEW,
    06:00): the time sweep-due and sweep-done print as the line for a new source, and count the minutes left to."""
    return dt.datetime.combine(now.date(), SWEEP_NO_NEW, now.tzinfo) - dt.timedelta(minutes=SWEEP_MARGIN)


def sweep_phase(now):
    """"morning" up to SWEEP_MARGIN minutes before SWEEP_NO_NEW, "last" when less is left, "closed" from SWEEP_NO_NEW to
    SWEEP_BYHAND, "byhand" after (see SWEEP_NO_NEW)."""
    t = now.time()
    ask_by = sweep_ask_by(now).time()
    return "morning" if t <= ask_by else "last" if t < SWEEP_NO_NEW else "closed" if t < SWEEP_BYHAND else "byhand"


def hm(t):
    return t.strftime("%H:%M")


def news_want(on):
    """The keywords news searches on the day on."""
    return NEWS_QUERIES + (NEWS_SEASON if on.month in NEWS_MONTHS else [])


def news_missing(s, on):
    """The day's keywords no query in s covers; a query covers a keyword holding every word of it (「鋼琴家 來台 獨奏會
    2027」 covers 「鋼琴家 來台 獨奏會」)."""
    qs = s.get("queries") if isinstance(s, dict) else None
    qs = [q for q in qs if isinstance(q, str)] if isinstance(qs, list) else []
    return [w for w in news_want(on) if not any(all(p in q for p in w.split()) for q in qs)]


def sweep_urls(s):
    u = s.get("urls") if isinstance(s, dict) else None
    return [x for x in u if isinstance(x, str) and re.match(r"^https?://", x)] if isinstance(u, list) else []


def sweep_class(k, s, on, auto, morning):
    """What a source's evidence shows, by its shape and never by its words (but TIME_WORDS in the morning): 程式 (today's
    fetch read it), 查到 (pages opened and shows seen; news: every keyword of the day searched, no error), 試過 (opened —
    a page in urls; news: every keyword — and nothing readable) or 沒試 (anything else: missing, an error with no page,
    in the morning an error saying there was no time, news with a keyword not searched)."""
    if k in auto and (not isinstance(s, dict) or s.get("error") or s.get("auto") is True):
        return "程式"
    if not isinstance(s, dict):
        return "沒試"
    err = s.get("error")
    if morning and err and TIME_WORDS.search(str(err)):
        return "沒試"
    if k == "news":
        return "沒試" if news_missing(s, on) else "試過" if err else "查到"
    seen = s.get("seen")
    if not err and sweep_urls(s) and isinstance(seen, list) and seen:
        return "查到"
    return "試過" if sweep_urls(s) else "沒試"


def sweep_why(k, s, on):
    """Why a source's evidence does not count as a look today (sweep_class 沒試 or 試過), for the lines of sweep-done:
    沒查, what its error says, 沒附網址, the keywords not searched yet, or the pages opened with no show on them."""
    if not isinstance(s, dict):
        return "沒查"
    err, urls = s.get("error"), sweep_urls(s)
    why = ["寫的是「%s」" % err] if err else []
    if k == "news":
        gap = news_missing(s, on)
        if gap:
            why.append("關鍵字還沒搜齊（搜了 %d／%d 組）" % (len(news_want(on)) - len(gap), len(news_want(on))))
    elif not urls:
        why.append("沒附網址")
    elif not err:
        why.append("打開了 %d 頁，一檔都沒看到" % len(urls))  # an empty page is not a look
    return "，".join(why) or "沒查到"


def sweep_merge(k, a, b):
    """Source k given again the same day (b, a dict) as one entry with the earlier one (a): urls and seen (news: queries
    too) joined, the earlier first and each once; the other keys the later one's over the earlier's. The error is the
    later one's (none if it has none), but when the later one brings no query, page or show the earlier lacks, the
    earlier error stays (the later one's joined after it): giving nothing new clears nothing, for every source (the
    演出班 has written a note in the error of a source with shows seen: wwy 11-18, kham 11-22, newaspect 11-27). Returns
    the entry and the earlier error when it stayed over what the later one says (else None)."""
    a, b = (x if isinstance(x, dict) else {} for x in (a, b))
    lists = ((("queries", str),) if k == "news" else ()) + (("urls", str), ("seen", object))
    out = {x: v for d in (a, b) for x, v in d.items() if x != "error" and x not in dict(lists)}
    new = False
    for key, keep in lists:
        if any(isinstance(x.get(key), list) for x in (a, b)):
            out[key] = []
            for i, x in enumerate((a, b)):
                for v in (x[key] if isinstance(x.get(key), list) else []):
                    if isinstance(v, keep) and v not in out[key]:
                        out[key].append(v)
                        new = new or i == 1
    ea, eb = a.get("error"), b.get("error")
    if new or not ea:
        if eb:
            out["error"] = eb
    else:
        out["error"] = ea if not eb or str(eb) in str(ea) else "%s；%s" % (ea, eb)
    return out, ea if not new and ea and out["error"] != eb else None


def sweep_plan(on, auto, looked):
    """The order of the day's sources: the owed ones the longest not looked at first, those never looked at first of all
    (ties in SWEEP_SOURCES order), then the TryOnly ones in try_order; those today's fetch read are not on it."""
    owed = [k for k in sorted(SWEEP_SOURCES, key=lambda k: looked.get(k, dt.date.min))  # sorted() keeps the order of ties
            if k not in auto and not isinstance(SWEEP_SOURCES[k], TryOnly)]
    return owed + try_order([k for k in SWEEP_SOURCES if k not in auto and isinstance(SWEEP_SOURCES[k], TryOnly)], looked, on)


def sweep_order(data, on, auto):
    """The day's order: the one the day's first sweep-done kept in sweep.json ("order"), so that the numbers do not move
    as sources are looked at; before it, sweep_plan on the file as it is (both read the same file on the same day)."""
    plan = sweep_plan(on, auto, looked_in(data))
    o = data.get("order") if data.get("date") == on.isoformat() else None
    if not isinstance(o, list):
        return plan
    kept = [k for k in o if isinstance(k, str) and k in SWEEP_SOURCES and k not in auto]
    return kept + [k for k in plan if k not in kept]


def sweep_due(a):
    """Prints 「補查：今天不用」, 「補查：今天不開始」 (from SWEEP_MARGIN minutes before SWEEP_NO_NEW to SWEEP_BYHAND: no
    sweep is begun then; sweep-done names no source in those minutes) or
    「補查：今天要做」 with the day's sources, numbered in the order they are to be done (sweep_order), the evidence format
    and, in the morning, the time left; writes nothing. On 2026-11-30, the first morning of the order, the 演出班 opened
    mna, newaspect and kham, the last, and wrote 「來不及」 for news, the first, at 05:35: the order and the clock are
    printed, and sweep-done holds it to them.
    Exit 3 when the sweep is overdue — a morning has already gone by without finishing it — so that another program can
    tell; else 0."""
    now = tw_now()
    on, last, phase = now.date(), sweep_last(), sweep_phase(now)
    late = None if last is None else (on - last).days - SWEEP_EVERY
    if late is not None and late < 0:
        print("補查：今天不用（上次 %s，每 %d 天一次）" % (last, SWEEP_EVERY))
        return 0
    code, was = 0 if late == 0 else 3, "上次 %s%s" % (last or "沒有紀錄", "；已逾期 %d 天" % late if late else "")
    if phase in ("last", "closed"):
        print("補查：今天不開始（現在台灣時間 %s，%s不開始補查；%s）。不用寫證據檔，也不用跑 sweep-done；明天再輪到。" % (
            hm(now), "離 %s 不到 %d 分鐘，" % (hm(SWEEP_NO_NEW), SWEEP_MARGIN) if phase == "last" else "%s 以後" % hm(SWEEP_NO_NEW),
            was))
        return code
    path = os.path.join(TMP, "sweep.json")
    print("補查：今天要做（%s）" % was)
    auto = venues_read()
    order = sweep_order(sweep_state(), on, auto)
    if phase == "morning":
        by = sweep_ask_by(now)
        left = int((by - now).total_seconds() // 60)
        print("現在台灣時間 %s，%s 以後不再點名新的一家，還有 %d 分鐘，%s" % (hm(now), hm(by), left,
              "夠把下面每一家都做完。" if left >= 30 else "照順序能做幾家做幾家，%s 一到就收尾。" % hm(by)))
    print("照下面的順序一家一家做：一家做完（或打開了確定讀不到）才開下一家。看到的每一檔都評分，符合門檻的加進 concerts.json"
          "（uids 用空陣列）。")
    for i, k in enumerate(order, 1):
        print("  %d. %s%s：%s" % (i, k, "（試一下就好）" if isinstance(SWEEP_SOURCES[k], TryOnly) else "", SWEEP_SOURCES[k]))
    if any(isinstance(SWEEP_SOURCES[k], TryOnly) for k in order):
        print("試一下就好的：照樣打開，讀到的照樣評分、收進來；打開了讀不到，就把試過的網址寫進 urls、看到的情形寫進 error，不算沒做完")
    if auto:
        print("%s 由程式每天讀（今天讀到 %s 檔）" % ("、".join(auto), "、".join(map(str, auto.values()))))
    print('格式：{"news": {"queries": ["實際搜過的關鍵字", "…"], "urls": ["點開的網址（沒點開可以空著）"], "seen": [{"title": '
          '"看到的演出", "verdict": "收", "id": "concerts.json 的 id"}, {"title": "…", "verdict": "已列入", "id": "…"}, '
          '{"title": "…", "verdict": "不收", "why": "分數與理由"}]}, "mna": {"urls": ["實際打開的網址", "…"], "seen": […]}, '
          '"tanart": {"urls": ["試過的網址"], "error": "打開時看到的情形，例如連線被拒、HTTP 403"}, …}')
    if phase == "morning":
        print("每做完一家，就把它加進證據檔 %s（前面寫的留著），跑一次 python3 scripts/concerts.py sweep-done --evidence %s："
              "它會存下來，告訴你現在幾點、下一家是哪一家；它說停才停。%s 以前，沒打開任何網址、或寫「來不及」的來源，都不算數。" % (
                  path, path, hm(SWEEP_NO_NEW)))
    else:
        print("寫好後：python3 scripts/concerts.py sweep-done --evidence %s（有來源沒查到也要跑：證據會存下來；要查的來源有一個"
              "最近 %d 天都沒查到，就算沒做完）" % (path, SWEEP_WITHIN))
    return code


def try_order(keys, looked, today):
    """The TryOnly sources (keys, in SWEEP_SOURCES order) as sweep-due lists them: the longest not looked at first, as the
    owed ones. Those tied — never looked at, or on the same day — take turns, one place on every SWEEP_EVERY days, so
    that none is always the last one, left untried when the time runs out (the owner's pick, 2026-11-29). The sweep
    comes every SWEEP_EVERY days once done and every morning while not: a turn a day would bring the same one first at
    every sweep of a two-day round."""
    out = []
    for d in sorted({looked.get(k, dt.date.min) for k in keys}):
        tie = [k for k in keys if looked.get(k, dt.date.min) == d]
        r = today.toordinal() // SWEEP_EVERY % len(tie)
        out += tie[r:] + tie[:r]
    return out


def sweep_done(a):
    """Takes the sweep's evidence — for every source the pages opened (news: the keywords searched) and each show seen
    there with its verdict — and keeps it in state/concerts/sweep.json, on top of what was given earlier the same day
    (a source given again as a dict is joined to the earlier entry, sweep_merge; one not a dict leaves it as it was). In the morning (up to
    SWEEP_MARGIN minutes before SWEEP_NO_NEW) a source of the day not opened (sweep_class 沒試) keeps the sweep from
    being done: the first of them in the day's order is named as the next one, at most SWEEP_ASK times a day each
    (exit 3). Otherwise (none left to name, those last minutes, or later) exit 0: every source owed has been looked at
    within the last SWEEP_WITHIN days, today included (today, or by an earlier sweep: sweep.json's looked); today is the
    last finished sweep. Exit 3: kept, but a source owed, unreachable, not got to or showing nothing today, was not looked at
    on those days before either: not finished (the sweep of 2026-11-11, six sources unreachable, left its account in a
    run note only). Exit 2: no evidence or a malformed one, nothing recorded (naming the sources used to do, and they
    can be typed without opening a page). A TryOnly source not looked at today, and a source owed looked at on one of
    those days before, are named on a line of their own and do not keep the sweep from being done; their evidence is
    checked like any other's. sweep.json keeps the day's order, how often each source was named ("asked") and the time
    of every call ("calls")."""
    try:
        with open(a.evidence or "", encoding="utf-8") as f:
            ev = json.load(f)
    except (OSError, ValueError) as e:
        print("補查：沒有證據檔，不記下（%s）。只打來源代號不算查過；格式見 sweep-due 的輸出。" % (e if a.evidence else "沒給 --evidence"))
        return 2
    data = load(FILE, None)
    ids = {e.get("id") for e in data.get("events", [])} if isinstance(data, dict) else set()
    now = tw_now()
    on, phase = now.date(), sweep_phase(now)
    day, morning = on.isoformat(), phase in ("morning", "last")  # before SWEEP_NO_NEW: no 「來不及」 (sweep_class)
    bad = []
    if not isinstance(ev, dict):
        bad, ev = ["證據檔要是 {來源代號: {...}}"], {}
    bad += ["不認得的來源 %s（可用：%s）" % (k, " ".join(SWEEP_SOURCES)) for k in ev if k not in SWEEP_SOURCES]
    for k, s in ev.items():
        if k not in SWEEP_SOURCES or not isinstance(s, dict) or s.get("error"):
            continue  # no look: nothing to check (an error's urls are only counted, sweep_urls)
        urls, items, qs = s.get("urls"), s.get("seen"), s.get("queries")
        if k == "news" and qs is not None and not (isinstance(qs, list) and all(isinstance(q, str) for q in qs)):
            bad.append("news：queries 要是實際搜過的關鍵字（字串）")
            continue
        searched = k == "news" and qs is not None  # news searched needs no page opened
        if not ((isinstance(urls, list) and (urls or searched) and all(isinstance(u, str) and re.match(r"^https?://", u) for u in urls))
                or (searched and urls is None)) or not isinstance(items, list):
            bad.append("%s：要有 urls（實際打開的網址）與 seen（看到的每一檔），或 error（沒查到的原因）%s" % (
                k, "；news 是 queries（搜過的關鍵字）、urls（點開的網址，可以空著）與 seen" if k == "news" else ""))
            continue
        for x in items:
            x = x if isinstance(x, dict) else {}
            title, v = x.get("title"), x.get("verdict")
            if not title or v not in ("收", "已列入", "不收"):
                bad.append("%s：每一檔要有 title 與 verdict（收／已列入／不收）" % k)
            elif v == "不收" and not x.get("why"):
                bad.append("%s「%s」：不收要寫 why（分數與理由）" % (k, title))
            elif v != "不收" and x.get("id") not in ids:
                bad.append("%s「%s」：%s的要填 id，而且 concerts.json 裡要有這一筆（現在找不到 %s）" % (k, title, v, x.get("id")))
    if bad:
        print("補查：證據檔有問題，不記下：")
        for x in bad:
            print("  - " + x)
        return 2
    if isinstance(data, dict):
        fixed = stamp_added(data)
        if fixed:
            save(FILE, data)
            print("added 改成今天：%s" % "、".join(fixed))
    prev, last, auto = sweep_state(), sweep_last(), venues_read()
    same = prev.get("date") == day and isinstance(prev.get("sources"), dict)

    def cls(k, s):
        return sweep_class(k, s, on, auto, morning)
    kept, notes = dict(prev["sources"]) if same else {}, []
    for k, s in ev.items():  # the same for every source, whatever the hour: joined to the day's earlier entry, then classed
        if k not in kept:
            kept[k] = s
        elif not isinstance(s, dict):  # 「來不及」, null, [], 0, true: the earlier entry stays as it was
            notes.append("%s 這次交的不是正確格式，保留稍早的" % k)
        else:
            kept[k], held = sweep_merge(k, kept[k], s)
            if held:
                notes.append("%s 這次沒有交出今天稍早沒交過的%s，稍早寫的「%s」照舊留著" % (
                    k, "關鍵字、網址或看到的演出" if k == "news" else "網址或看到的演出", held))
    for k in auto:
        if cls(k, kept.get(k)) == "程式":
            kept[k] = {"auto": True, "n": auto[k]}
    order = sweep_order(prev, on, auto)
    num = {k: i for i, k in enumerate(order, 1)}
    c = {k: cls(k, kept.get(k)) for k in SWEEP_SOURCES}
    looked = looked_in(prev)
    looked.update({k: on for k in SWEEP_SOURCES if c[k] in ("查到", "程式")})  # today's looks replace an older (or an odd later) day
    asked = {k: v for k, v in prev["asked"].items() if isinstance(v, int)} if same and isinstance(prev.get("asked"), dict) else {}
    calls = (prev["calls"] if same and isinstance(prev.get("calls"), list) else []) + [hm(now)]
    todo = [k for k in order if c[k] == "沒試"]
    nxt = next((k for k in todo if asked.get(k, 0) < SWEEP_ASK), None) if phase == "morning" else None
    if nxt:
        asked[nxt] = asked.get(nxt, 0) + 1
    hold = nxt is not None  # none to name (each named SWEEP_ASK times, or the last minutes): the four-day rule, as later
    reason = {k: sweep_why(k, kept.get(k), on) for k in order if c[k] in ("沒試", "試過")}
    missed = [(k, reason[k]) for k in order if k in reason]
    tried = ["%s（%s）" % (k, why) for k, why in missed if isinstance(SWEEP_SOURCES[k], TryOnly)]
    missed = [(k, why) for k, why in missed if not isinstance(SWEEP_SOURCES[k], TryOnly)]
    ago = {k: (on - looked[k]).days for k, _ in missed if k in looked and looked[k] <= on}
    recent = ["%s（%s；上次查到 %s）" % (k, why, looked[k]) for k, why in missed if ago.get(k, SWEEP_WITHIN) < SWEEP_WITHIN]
    undone = ["%s（%s；%s）" % (k, why, "上次查到 %s" % looked[k] if k in ago else "沒有查到過的紀錄")
              for k, why in missed if ago.get(k, SWEEP_WITHIN) >= SWEEP_WITHIN]
    done = not hold and not undone
    save(SWEEP, {"last": day if done else (last.isoformat() if last else None), "date": day, "sources": kept,
                 "looked": {k: looked[k].isoformat() for k in SWEEP_SOURCES if k in looked},
                 "order": order, "asked": asked, "calls": calls})
    tally = []
    for k in SWEEP_SOURCES:
        s = kept.get(k)
        if c[k] == "程式":
            tally.append("%s 程式讀到 %d 檔" % (k, auto[k]))
        elif isinstance(s, dict) and not s.get("error"):
            seen = s.get("seen") if isinstance(s.get("seen"), list) else []
            qs = "%d 組關鍵字 " % (len(news_want(on)) - len(news_missing(s, on))) if k == "news" and s.get("queries") is not None else ""
            tally.append("%s %s%d 頁 %d 檔" % (k, qs, len(sweep_urls(s)), len(seen)))
    print("補查證據已存（%s %s；今天第 %d 次）：%s" % (day, hm(now), len(calls), "；".join(tally) or "沒有一個來源查到"))
    for x in notes:
        print(x)
    if hold:
        by = sweep_ask_by(now)
        left = int((by - now).total_seconds() // 60)
        print("補查：還沒做完。現在台灣時間 %s，%s 以後不再點名新的一家，還有 %d 分鐘，「來不及」現在還不算數。" % (hm(now), hm(by), left))
        print("還沒打開的（照順序）：%s" % "、".join("%d. %s（%s）" % (num[k], k, reason[k]) for k in todo))
        line = "下一家：%d. %s%s——%s。" % (num[nxt], nxt, "（試一下就好：打開一次，讀不到就把試過的網址寫進 urls、看到的情形寫進 "
                                         "error）" if isinstance(SWEEP_SOURCES[nxt], TryOnly) else "", SWEEP_SOURCES[nxt])
        gap = news_missing(kept.get("news"), on) if nxt == "news" else []
        if gap:
            line += "還沒搜的：%s。" % "".join("「%s」" % w for w in gap)
        if nxt != "news" and not isinstance(SWEEP_SOURCES[nxt], TryOnly):  # news: every keyword searched is a look
            line += "打開了讀不到，就把試過的網址寫進 urls、看到的情形寫進 error。"
        print(line + "做完把 %s 加進同一個證據檔，再跑一次 sweep-done。" % nxt)
        return 3
    if phase == "morning" and todo:
        print("這幾家今天都點名過 %d 次了，還是不算數，程式不再點名：%s。接下來照四天規則算：試一下就好的不算欠；要查的，"
              "最近 %d 天內查到過的也不算欠。" % (SWEEP_ASK, "、".join("%d. %s" % (num[k], k) for k in todo), SWEEP_WITHIN))
    elif phase in ("last", "closed"):
        if phase == "last":
            print("現在台灣時間 %s，離 %s 不到 %d 分鐘：補查停在這裡，不再點名新的一家，照四天規則收尾。" % (
                hm(now), hm(SWEEP_NO_NEW), SWEEP_MARGIN))
        else:
            print("現在台灣時間 %s，已過 %s：補查停在這裡，不要再開新的一家，回到原來的步驟。" % (hm(now), hm(SWEEP_NO_NEW)))
        if todo:
            print("今天沒打開的：%s" % "、".join("%d. %s" % (num[k], k) for k in todo))
    if tried:
        print("試一下就好、這次沒讀到的（不算沒做完）：%s" % "、".join(tried))
    if recent:
        print("要查的、這次沒查到但最近 %d 天內查到過的（不算沒做完）：%s" % (SWEEP_WITHIN, "、".join(recent)))
    if undone:
        print("補查：沒做完，不記成做完（上次做完 %s）。要查的來源最近 %d 天都沒查到的：%s" % (
            last or "沒有紀錄", SWEEP_WITHIN, "、".join(undone)))
        if morning:
            print("補查到此為止，回到原來的步驟；明天再輪到。")
        return 3
    print("補查：已記下 %s（%s）" % (day, hm(now)))
    return 0


def ot_scan(a):
    """OPENTIX programme pages parsed into a JSON file, for a full survey by hand: every id in the sitemap (--all, no
    page limit) or those created in the last N days (at most MAX_PAGES pages). Reads no state and writes none."""
    try:
        ids = opentix.sitemap_ids()
    except Exception as e:  # noqa: BLE001
        print("讀不到 OPENTIX 的 sitemap：%s" % e)
        return 2
    if a.all:
        todo = ids
    else:
        cut = tw_now() - dt.timedelta(days=a.days)
        todo = [i for i in ids if opentix.created(i) >= cut][:opentix.MAX_PAGES]
    pages, bad = [], 0
    for i in todo:
        try:
            p = opentix.page(i)
        except Exception as e:  # noqa: BLE001
            p, bad = {"id": i, "url": opentix.PAGE % i, "error": str(e)}, bad + 1
        p["created"] = opentix.created(i).astimezone(tw_now().tzinfo).isoformat(timespec="seconds")
        pages.append(p)
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump({"date": today(), "sitemap": len(ids), "pages": pages}, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print("OPENTIX：sitemap %d 個節目；讀了 %d 頁（讀不到 %d 頁）→ %s" % (len(ids), len(pages), bad, a.out))
    return 0


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("fetch")
    c = sub.add_parser("close")
    c.add_argument("--keep", nargs="*", help="這次還不能判斷、下次再看的 UID")
    c.add_argument("--reject", nargs="*", action="extend", metavar="UID=理由", help="不收的候選與分數、理由（同一製作的幾個 UID 用逗號連起來）")
    b = sub.add_parser("blocked", help="被擋下的清單：評分判不收、標題過濾擋下、補查看到但不收")
    b.add_argument("--since", help="只列這一天（YYYY-MM-DD）以後判不收的")
    r = sub.add_parser("reopen", help="把判不收的放回候選，下次 fetch 重評")
    r.add_argument("uids", nargs="*", help="指定的 UID")
    r.add_argument("--all", action="store_true", help="全部")
    r.add_argument("--since", help="這一天（YYYY-MM-DD）以後判的")
    r.add_argument("--old-rules", action="store_true", help="照舊的評分規則判的")
    sub.add_parser("prune")
    sub.add_parser("check")
    sub.add_parser("sweep-due", help="補查（第 8 步）今天要不要做：每兩天一次；逾期時結束碼 3")
    sd = sub.add_parser("sweep-done", help="交補查的證據檔；每個要查的來源最近 %d 天內（含今天；當天由程式讀到的也算）"
                        "都查到過才記成做完" % SWEEP_WITHIN)
    sd.add_argument("--evidence", help="證據檔（格式見 sweep-due 的輸出）")
    sd.add_argument("--checked", nargs="*", help=argparse.SUPPRESS)  # the old call: taken so that it gets the refusal above
    ot = sub.add_parser("ot-scan", help="把 OPENTIX 節目頁解析成 JSON 存下來；不動任何狀態檔")
    g = ot.add_mutually_exclusive_group()
    g.add_argument("--all", action="store_true", help="sitemap 裡每一個節目（不受每次 %d 頁的上限）" % opentix.MAX_PAGES)
    g.add_argument("--days", type=int, default=NEW_DAYS, help="建立在 N 天內的節目（預設 %d）" % NEW_DAYS)
    ot.add_argument("--out", required=True, help="存成這個檔")
    a = ap.parse_args()
    return {"fetch": fetch, "close": close, "prune": prune, "check": check, "blocked": blocked, "reopen": reopen,
            "sweep-due": sweep_due, "sweep-done": sweep_done, "ot-scan": ot_scan}[a.cmd](a)


if __name__ == "__main__":
    sys.exit(main())
