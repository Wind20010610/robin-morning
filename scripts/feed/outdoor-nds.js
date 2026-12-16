// 出門前・停班停課：人事行政總處 nds.html（regex 解析）。parse_nds 移植。
import { unescapeHtml, SLASHED, whenTW, TW_MS } from "./util.js";

const CITY = ["臺中市", "台中市"];
const plain = (s) => unescapeHtml(s.replace(/<[^>]+>/g, "")).trim();

export function parseNds(page) {
  const m = /class="Header_YMD">\s*(\d{2,3})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/.exec(page);
  if (!m) throw new Error("no date at the head of the page");
  const date = new Date(Date.UTC(+m[1] + 1911, +m[2] - 1, +m[3])).toISOString().slice(0, 10);
  const u = new RegExp("更新時間：?\\s*" + SLASHED.source).exec(page);
  const upd = u ? whenTW(u[0], SLASHED) : null;
  const body = /<TBODY[^>]*class="Table_Body"[^>]*>([\s\S]*?)(?:<!--|<\/TBODY>)/i.exec(page);
  if (!body) throw new Error("no table on the page");
  const rowRe = /<TD[^>]*headers='city_Name'[^>]*>([\s\S]*?)<\/TD>\s*<TD[^>]*headers='StopWorkSchool_Info'[^>]*>([\s\S]*?)<\/TD>/gi;
  let taichung = null, any = false, r;
  while ((r = rowRe.exec(body[1]))) {
    any = true;
    if (CITY.includes(plain(r[1]))) {
      taichung = r[2].split(/<br\s*\/?>/i).map(plain).filter(Boolean).join("\n") || null;
      break;
    }
  }
  if (!any && !body[1].includes("無停班停課訊息")) throw new Error("neither county rows nor 無停班停課訊息");
  return { date, updated: upd == null ? null : new Date(upd + TW_MS).toISOString().slice(0, 19) + "+08:00", taichung };
}
