// 舊 Python 與 JS 解析模組逐項比對（同一份 fixtures）。跑法：~/.bun/bin/bun scripts/feed/compare_python.mjs（需要 python3）
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { readFeed } from "./wire.js";
import { parseCwa } from "./outdoor-cwa.js";
import { parseNcdr } from "./outdoor-ncdr.js";
import { parseNds } from "./outdoor-nds.js";
import { parseAirlist, station } from "./outdoor-air.js";

const here = (f) => fileURLToPath(new URL(f, import.meta.url));
const p = JSON.parse(readFileSync(here("./fixtures/probe-min.json"), "utf8"));
const t = (k) => p.results.find((r) => r.name === k).body;
const now = Date.parse(p.generatedAt);
const py = JSON.parse(execFileSync("python3", ["-I", here("./compare_python.py")], { encoding: "utf8" }));
const hour = Math.floor((now + 8 * 3600e3) / 3600e3) * 3600e3 - 8 * 3600e3;
const js = {
  cwa: parseCwa(t("cwa_taiwan"), t("cwa_towns66"), t("cwa_content"), t("cwa_info")),
  ncdr: parseNcdr(JSON.parse(t("ncdr_taichung")), now), nds: parseNds(t("dgpa_nds")),
  air: station(142, "臺灣大道", parseAirlist(t("air_142_back0")), hour),
};
[["wire_cna", "中央社", 5, ""], ["wire_bbc", "BBC", 2, "words"], ["wire_rfi", "法廣", 2, "words"]]
  .forEach(([k, name, take, how]) => { js[k] = readFeed(t(k), { name, take, how }, now); });
let bad = 0;
for (const k of Object.keys(py)) {
  const same = JSON.stringify(py[k]) === JSON.stringify(js[k]);
  if (!same) { bad++; console.log("DIFF", k, "\n py", JSON.stringify(py[k]).slice(0, 400), "\n js", JSON.stringify(js[k]).slice(0, 400)); }
}
console.log(`compare_python: ${Object.keys(py).length - bad} 項相同、${bad} 項不同`);
process.exit(bad ? 1 : 0);
