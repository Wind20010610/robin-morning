"""舊 Python（scripts/outdoor.py、scripts/wire.py）對 fixtures 的輸出，印成 JSON，給 compare_python.mjs 比對。
跑法：python3 -I scripts/feed/compare_python.py"""
import base64, datetime as dt, json, os, sys
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(here))  # scripts/
import outdoor as o, wire as w  # noqa: E402

p = json.load(open(os.path.join(here, "fixtures", "probe-min.json"), encoding="utf-8"))
t = {r["name"]: r["body"] for r in p["results"]}
now = dt.datetime.fromisoformat(p["generatedAt"].replace("Z", "+00:00"))
out = {
    "cwa": o.parse_cwa(t["cwa_taiwan"], t["cwa_towns66"], t["cwa_content"], t["cwa_info"]),
    "ncdr": o.parse_ncdr(json.loads(t["ncdr_taichung"]), now),
    "nds": o.parse_nds(t["dgpa_nds"]),
    "air": o.station(142, "臺灣大道", o.parse_airlist(t["air_142_back0"].encode()), now.astimezone(o.TW).replace(minute=0, second=0, microsecond=0)),
}
names = {"https://feeds.feedburner.com/rsscna/intworld": "wire_cna", "https://feeds.bbci.co.uk/zhongwen/trad/rss.xml": "wire_bbc", "https://www.rfi.fr/tw/rss": "wire_rfi"}
w.fetch = lambda url: t[names[url]].encode()
for name, url, take, how in w.SOURCES:
    if url not in names:  # 德國之聲已不要（舊 wire.py 還留著它，不動）
        continue
    out[names[url]] = w.read(name, url, take, how, now)
print(json.dumps(out, ensure_ascii=False))
