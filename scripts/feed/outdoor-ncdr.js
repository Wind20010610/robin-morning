// 出門前・特報備援：民生示警平台（臺中市）。parse_ncdr 移植。
import { DASHED, whenTW, stampTW } from "./util.js";
import { townsOrder } from "./outdoor-cwa.js";

const CITY = ["臺中市", "台中市"];
const KEPT = new Set(["TY", "RA", "CS", "SW", "DsF", "htW"]);
const RAINNAME = { Moderate: "大雨特報", Severe: "豪雨特報", Extreme: "大豪雨特報" };
const SEV = { Extreme: 3, Severe: 2, Moderate: 1 };
const split = (s, key) => String(s ?? "").split(",").map((a) => a.trim()).filter((a) => CITY.some((c) => a.startsWith(c)));

export function parseNcdr(d, nowMs = Date.now()) {
  if (!d || typeof d !== "object" || !Array.isArray(d.data) || d.status === false) throw new Error("not the platform's list");
  const kinds = new Map();
  for (const x of d.data) if (x && KEPT.has(x.code) && String(x.org ?? "").includes("氣象")) (kinds.get(x.code) ?? kinds.set(x.code, []).get(x.code)).push(x);
  const found = [];
  for (const [code, xs] of kinds) {
    const sent = xs.reduce((m, x) => (String(x.sentDate ?? "") > m ? String(x.sentDate ?? "") : m), "");
    const latest = xs.filter((x) => String(x.sentDate ?? "") === sent);
    if (latest.some((x) => String(x.msgType ?? "").toLowerCase() === "cancel")) continue;
    const infos = new Map();
    for (const x of latest) {
      const ends = whenTW(x.expires, DASHED);
      if (ends != null && ends < nowMs) continue;
      const area = split(x.areaDesc), county = split(x.countyName);
      if (!area.length && !county.length) continue;
      const key = String(x.headline || x.eventName || "").trim() + "\u0000" + String(x.severity ?? "");
      const info = infos.get(key) ?? infos.set(key, [x, [], []]).get(key);
      info[1].push(...area); info[2].push(...county);
    }
    for (const [key, [x, area, county]] of infos) {
      const [head, severity] = key.split("\u0000");
      const m = /^(.+?)\s*[（(]([^）)]*)[）)]$/.exec(head);
      let [name, note] = m ? [m[1], m[2]] : [head, ""];
      if (code === "RA" && RAINNAME[severity]) name = RAINNAME[severity];
      const light = /[黃橙紅]色/.exec(note);
      const areas = townsOrder([...area, ...county].filter((p) => p.length > 3).map((p) => p.slice(3)));
      const whole = area.some((p) => CITY.includes(p)) ? true : areas.length ? false : null;
      found.push([[String(stampTW(x.effective, DASHED) ?? ""), -(SEV[severity] ?? 0)],
        { name, level: light ? light[0] : null, code, areas, whole, issued: stampTW(x.effective, DASHED), validto: stampTW(x.expires, DASHED) }]);
    }
  }
  found.sort((a, b) => (a[0][0] < b[0][0] ? -1 : a[0][0] > b[0][0] ? 1 : a[0][1] - b[0][1]));
  return found.map((f) => f[1]);
}
