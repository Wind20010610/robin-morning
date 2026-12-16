// 額度的「期」：每月 10 日 13:05 UTC 發放新額度，第一期從 2026-12-13 00:00 UTC 起（2026-12-13 與社長在 Console 帳單頁核對過）。
// 額度頁（nest-worker.js credits）與 AI 花費帳 ai:spend:<期的起日>（nest-ai.js）共用這一個，不各算各的。
// 說明見 nest-worker.js credits 上方的註解。
export const GRANT = { day: 10, h: 13, m: 5 };
export function creditCycle(now) {
  const at = (y, mo) => new Date(Date.UTC(y, mo, GRANT.day, GRANT.h, GRANT.m));
  let start = at(now.getUTCFullYear(), now.getUTCMonth());
  if (start > now) start = at(now.getUTCFullYear(), now.getUTCMonth() - 1);
  const ends = at(start.getUTCFullYear(), start.getUTCMonth() + 1);
  const first = new Date("2026-12-13T00:00:00Z");
  return { from: start < first ? first : start, ends };
}
