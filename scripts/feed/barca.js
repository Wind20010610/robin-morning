// 巴薩（football-data.org v4）：球衣資料與「贏皇馬」號外的純函式（舊 scripts/extra.py 的 trikot 與德比段移植）。寫入由 feed-worker.js 的 runBarca 做。
// 這裡不碰網路、不碰 KV，每輪最多處理約 30 場，沒有重的迴圈。
export const BAR_ID = 81, REAL_ID = 86;
const H = 3600e3, DAY = 864e5;
export const TRIKOT_BACK_MS = 2 * DAY, TRIKOT_AHEAD_MS = 10 * DAY; // 球衣：現在−2 天到現在+10 天開賽的比賽
export const DERBY_WITHIN_MS = 36 * H;                              // 贏皇馬：開賽 36 小時內才新增
// 淘汰賽的德比牽涉兩回合加總，留第二段：歐冠只有這兩個 stage（白名單）才發；缺值或沒見過的 stage 一律不發
const CL_OK = new Set(["LEAGUE_STAGE", "GROUP_STAGE"]);

// 各隊自己的名字（社長 2026-12-07 選的，舊檔 NATIVE 的值），用在球衣郵戳。對不上的用 football-data 的 shortName、name。
export const NATIVE = {
  "Real Madrid": "Real Madrid",
  "Atlético Madrid": "Atlético de Madrid",
  "Athletic Club": "Athletic Club",
  "Real Sociedad": "Real Sociedad",
  "Villarreal": "Villarreal",
  "Real Betis": "Real Betis",
  "Sevilla": "Sevilla",
  "Valencia": "Valencia",
  "Celta Vigo": "Celta de Vigo",
  "Osasuna": "Osasuna",
  "Getafe": "Getafe",
  "Rayo Vallecano": "Rayo Vallecano",
  "Espanyol": "Espanyol",
  "Alavés": "Alavés",
  "Elche": "Elche",
  "Levante": "Levante",
  "Málaga": "Málaga",
  "Deportivo": "Deportivo",
  "Deportivo La Coruña": "Deportivo",
  "Racing Santander": "Racing Santander",
  "Mallorca": "Mallorca",
  "Girona": "Girona",
  "Las Palmas": "Las Palmas",
  "Leganés": "Leganés",
  "Real Valladolid": "Real Valladolid",
  "Real Oviedo": "Real Oviedo",
  "Cádiz": "Cádiz",
  "Granada": "Granada",
  "Almería": "Almería",
  "Real Zaragoza": "Real Zaragoza",
  "Sporting Gijón": "Sporting de Gijón",
  "Eibar": "Eibar",
  "Huesca": "Huesca",
  "Tenerife": "Tenerife",
  "Córdoba": "Córdoba",
  "Albacete": "Albacete",
  "Burgos": "Burgos",
  "Mirandés": "Mirandés",
  "Castellón": "Castellón",
  "Andorra": "FC Andorra",
  "Racing Ferrol": "Racing de Ferrol",
  "Bayern Munich": "Bayern München",
  "Borussia Dortmund": "Borussia Dortmund",
  "Bayer Leverkusen": "Bayer Leverkusen",
  "RB Leipzig": "RB Leipzig",
  "Eintracht Frankfurt": "Frankfurt",
  "VfB Stuttgart": "VfB Stuttgart",
  "Internazionale": "Inter",
  "AC Milan": "Milan",
  "Juventus": "Juventus",
  "Napoli": "Napoli",
  "Atalanta": "Atalanta",
  "AS Roma": "Roma",
  "Lazio": "Lazio",
  "Como": "Como",
  "Paris Saint-Germain": "Paris Saint-Germain",
  "AS Monaco": "AS Monaco",
  "Monaco": "AS Monaco",
  "Marseille": "Marseille",
  "Lyon": "Lyon",
  "Lille": "LOSC Lille",
  "Brest": "Stade Brestois",
  "Benfica": "Benfica",
  "Porto": "FC Porto",
  "FC Porto": "FC Porto",
  "Sporting CP": "Sporting CP",
  "Braga": "SC Braga",
  "Ajax Amsterdam": "Ajax",
  "Ajax": "Ajax",
  "PSV Eindhoven": "PSV",
  "Feyenoord Rotterdam": "Feyenoord",
  "Feyenoord": "Feyenoord",
  "Club Brugge": "Club Brugge",
  "Union St.-Gilloise": "Union SG",
  "Galatasaray": "Galatasaray",
  "Fenerbahce": "Fenerbahçe",
  "Besiktas": "Beşiktaş",
  "Olympiacos": "Olympiakos",
  "Shakhtar Donetsk": "Shakhtar Donetsk",
  "Red Bull Salzburg": "Red Bull Salzburg",
  "Sturm Graz": "Sturm Graz",
  "Young Boys": "Young Boys",
  "Slavia Prague": "Slavia Praha",
  "Sparta Prague": "Sparta Praha",
  "Dinamo Zagreb": "Dinamo Zagreb",
  "Red Star Belgrade": "Crvena zvezda",
  "Crvena Zvezda": "Crvena zvezda",
  "FC Copenhagen": "FC København",
  "Bodo/Glimt": "Bodø/Glimt",
  "Qarabag": "Qarabağ",
  "Kairat Almaty": "Kairat",
  "Sabah FK": "Sabah",
  "Celtic": "Celtic",
  "Rangers": "Rangers",
  "Manchester City": "Manchester City",
  "Manchester United": "Manchester United",
  "Liverpool": "Liverpool",
  "Arsenal": "Arsenal",
  "Chelsea": "Chelsea",
  "Tottenham Hotspur": "Tottenham Hotspur",
  "Aston Villa": "Aston Villa",
  "Newcastle United": "Newcastle United",
};

// 名字比對用：去重音、小寫、去掉 FC／CF／SAD／RCD／CD／UD／SD／Club／de Fútbol 這類字頭字尾
const DROP = new Set(["fc", "cf", "sad", "rcd", "rc", "cd", "ud", "sd", "ca", "ac", "as", "club", "de", "futbol"]);
export function normName(s) {
  const t = String(s ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const kept = t.filter((w) => !DROP.has(w));
  return (kept.length ? kept : t).join(" ");
}
let NATIVE_BY_NORM = null;
function nativeOf(team) {
  if (!NATIVE_BY_NORM) { NATIVE_BY_NORM = new Map(); for (const k of Object.keys(NATIVE)) NATIVE_BY_NORM.set(normName(k), NATIVE[k]); for (const v of Object.values(NATIVE)) NATIVE_BY_NORM.set(normName(v), v); } // 鍵與值都建索引，都比得上就用 NATIVE 的值
  for (const x of [team.shortName, team.name]) { const v = x && NATIVE_BY_NORM.get(normName(x)); if (v) return v; }
  return String(team.shortName || team.name || "").trim();
}
const clean = (x) => String(x ?? "").replace(/[\s\x00-\x1f\x7f-\x9f]+/g, " ").trim();

const ST = { SCHEDULED: "pre", TIMED: "pre", IN_PLAY: "in", PAUSED: "in", FINISHED: "post", AWARDED: "post", POSTPONED: "off", SUSPENDED: "off", CANCELLED: "off" };
const int = (x) => Number.isInteger(x) && x >= 0;
const pair = (o) => (o && typeof o === "object" && int(o.home) && int(o.away) ? [o.home, o.away] : null);

// 當天比分 [home, away]，讀不出回 null：有 regularTime 就用它加 extraTime（沒有當 0）；沒有就用 fullTime，
// 點球大戰時 fullTime 可能把 PK 進球加進去，要減掉 penalties，減完必須平手才採用。
export function goalsOf(score) {
  if (!score || typeof score !== "object") return null;
  const reg = pair(score.regularTime), ex = pair(score.extraTime), full = pair(score.fullTime);
  // 有 regularTime 就用它加 extraTime；延長賽（EXTRA_TIME、PENALTY_SHOOTOUT）卻沒有 extraTime，regularTime 只是 90 分鐘，不能用，改走 fullTime
  const cut = (score.duration === "EXTRA_TIME" || score.duration === "PENALTY_SHOOTOUT") && !ex;
  if (reg && !cut) { const e = ex || [0, 0]; return [reg[0] + e[0], reg[1] + e[1]]; }
  if (!full) return null;
  if (score.duration !== "PENALTY_SHOOTOUT" || full[0] === full[1]) return full; // fullTime 已平手：不含 PK 進球
  const pen = pair(score.penalties); // 不平手：可能把 PK 進球加進去，減掉後必須平手
  if (!pen) return null;
  const g = [full[0] - pen[0], full[1] - pen[1]];
  return g[0] === g[1] && g[0] >= 0 ? g : null;
}

// 一場比賽 → 球衣的一列（讀不懂回 null）。rawOpp 與 name 在 row 裡。
export function rowOf(m) {
  if (!m || typeof m !== "object" || m.id == null || !m.homeTeam || !m.awayTeam) return null;
  const at = Date.parse(m.utcDate);
  if (Number.isNaN(at)) return null;
  const home = m.homeTeam.id === BAR_ID, away = m.awayTeam.id === BAR_ID;
  if (!home && !away) return null;
  const team = home ? m.awayTeam : m.homeTeam;
  const row = { id: String(m.id), at: m.utcDate, opp: clean(team.name || team.shortName), name: clean(nativeOf(team)), tbd: m.status === "SCHEDULED", st: ST[m.status] || "pre" };
  if (row.st === "post") {
    const g = goalsOf(m.score);
    if (!g) { row.st = "in"; return row; } // 讀不出比分的完賽：當作還在踢（不蓋章），下一輪再讀
    const [a, b] = home ? g : [g[1], g[0]];
    const p = m.score.duration === "PENALTY_SHOOTOUT" ? pair(m.score.penalties) : null;
    const pens = a === b && p && p[0] !== p[1] ? (home ? p : [p[1], p[0]]) : null;
    row.a = a; row.b = b; row.pens = pens; row.won = a > b || (a === b && pens !== null && pens[0] > pens[1]);
  }
  return row;
}

// 贏皇馬：對手 id 86、西甲（PD），或歐冠（CL）非淘汰賽 stage；完賽、巴薩贏（平手不算）。回 {id, a, b, at} 或 null
export function derbyOf(m, row) {
  if (!row || row.st !== "post" || row.won !== true || row.a <= row.b) return null;
  const oppId = m.homeTeam.id === BAR_ID ? m.awayTeam.id : m.homeTeam.id;
  const code = m.competition && m.competition.code;
  if (oppId !== REAL_ID || m.status !== "FINISHED") return null;
  if (!(code === "PD" || (code === "CL" && CL_OK.has(m.stage)))) return null;
  return { id: row.id, a: row.a, b: row.b, at: row.at };
}
export const derbyTitle = (d) => `巴薩 ${d.a}：${d.b} 皇馬，國家德比贏了`;

// 整份回應 → {rows（球衣窗內）, derbies（贏皇馬、36 小時內）}；形狀不對丟錯
export function readMatches(json, now) {
  if (!json || typeof json !== "object" || !Array.isArray(json.matches)) throw new Error("matches 不是陣列");
  const rows = [], derbies = [];
  for (const m of json.matches) {
    const row = rowOf(m);
    if (!row) continue;
    const at = Date.parse(row.at);
    if (at >= now - TRIKOT_BACK_MS && at <= now + TRIKOT_AHEAD_MS) rows.push(row);
    const d = derbyOf(m, row);
    if (d && now - at >= 0 && now - at <= DERBY_WITHIN_MS) derbies.push(d);
  }
  rows.sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : 0));
  return { rows, derbies };
}
