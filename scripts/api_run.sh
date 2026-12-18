#!/usr/bin/env bash
# API 版班次的啟動器（claude.ai 排程，雲端環境「知更鳥 API」）。12-16 搬家時拿掉了 .github/workflows/api-shift.yml
# （GitHub守則：GitHub 上不跑 AI、不放金鑰），這支照它原本的步驟做同一件事：
#   bash scripts/api_run.sh start <shift>   在背景跑整班，立刻返回
#   bash scripts/api_run.sh wait  <shift>   最多等 9 分鐘：做完了印出結果、結束碼 0；還在跑結束碼 3；失敗、被中止或背景不見了結束碼 1
# 背景那一班：football／extra 的花費（讀網站，讀不到交給 api_shift.py 估計）→ api_shift.py decide → 先照預算上限
# 預扣一筆（pending）並推上 main → 另開的 claude -p（只用 ROBIN_CONSOLE_KEY，扣 Console 的 API 額度）→ 拿掉預扣、
# api_shift.py record 記實際花費並推上 main。記帳只拿 origin/main 最新的帳改，提交只動 state/api/spend.json：
# 班次自己留下沒推的東西一律不碰。外層斷掉、記不到實際花費時，預扣那一筆照預算留著（上限寧可早停）。
# 外層排程要一直執行 wait：雲端工作階段閒置幾分鐘會被暫停，背景這一班也會跟著停。
# 這個 repo 是公開的：金鑰只從環境變數讀，不印、不寫進任何檔案。
set -u
cmd=${1:-}
SHIFT=${2:-}
case "$SHIFT" in
  serial|reserve|concerts|rescue|column|mend|sweep) ;;
  *) echo "用法：bash scripts/api_run.sh start|wait <serial|reserve|concerts|rescue|column|mend|sweep>"; exit 2 ;;
esac
ROOT=$(cd "$(dirname "$0")/.." && pwd)
W=/tmp/robin-api/$SHIFT   # checkout 外面：班次指示裡的 git 操作碰不到
now() { TZ=Asia/Taipei date +%H:%M; }

case "$cmd" in
  start)
    if [ -d "$W" ] && [ ! -f "$W/done" ] && kill -0 "$(cat "$W/pid" 2>/dev/null)" 2>/dev/null; then
      echo "$SHIFT 已經在跑了，不再開一次：改執行 wait"; exit 0
    fi
    rm -rf "$W"; mkdir -p "$W"
    nohup bash "$0" run "$SHIFT" > "$W/log.txt" 2>&1 < /dev/null &
    echo $! > "$W/pid"
    echo "$SHIFT 已在背景開跑（$(now)）。之後反覆執行：bash scripts/api_run.sh wait $SHIFT"
    exit 0 ;;
  wait)
    [ -d "$W" ] || { echo "$SHIFT 沒有開跑過（先執行 start）"; exit 2; }
    for _ in $(seq 1 54); do
      [ -f "$W/done" ] && break
      if ! kill -0 "$(cat "$W/pid" 2>/dev/null)" 2>/dev/null; then
        sleep 2; [ -f "$W/done" ] && break
        cat "$W/log.txt"; echo "背景那一班已經不在了，沒有做完（花費照預扣那一筆記）"; exit 1
      fi
      sleep 10
    done
    if [ -f "$W/done" ]; then
      cat "$W/log.txt"
      [ -f "$W/ok" ] && exit 0
      echo "這一班沒有正常結束"; exit 1
    fi
    echo "$SHIFT 還在跑（$(now)）：$(tail -n 1 "$W/log.txt" 2>/dev/null)"
    exit 3 ;;
  run) ;;
  *) echo "用法：bash scripts/api_run.sh start|wait <shift>"; exit 2 ;;
esac

# ---- 背景整班（由 start 叫起） ----
# 只有真的做完（不動工，或記好實際花費）才寫 ok；wait 靠它分辨「做完了」和「中途失敗或被中止」。
# 不靠結束碼判斷：被 SIGTERM 砍掉時，有些 bash 的 EXIT trap 看到的 $? 仍是 0。
trap 'touch "$W/done"' EXIT
finish_ok() { touch "$W/ok"; exit 0; }
cd "$ROOT" || exit 1
export GH_REPO=Wind20010610/robin-morning   # api_shift.py activity()（停刊保險）用
# 記帳的提交要有作者：雲端沒設時用機器帳號的 noreply（GitHub守則 第 9 條）
if ! git config user.email >/dev/null; then
  export GIT_AUTHOR_NAME=Wind20010610 GIT_COMMITTER_NAME=Wind20010610 \
    GIT_AUTHOR_EMAIL=369666073+Wind20010610@users.noreply.github.com GIT_COMMITTER_EMAIL=369666073+Wind20010610@users.noreply.github.com
fi

# 記帳：拿 origin/main 最新的 state/api/spend.json（與 api_shift.py）到 $W/rec 改，再用獨立的 index 組一個只動
# state/api/spend.json 的提交推上 main。不碰工作目錄、HEAD、index：班次自己留下沒推的東西一律不碰，兩班同時記帳也不互卡。
# 推不上去（別的班剛推）就整個重來：重新抓 main、重新記一次，最多五次。
# book hold：照預算上限預扣一筆 pending。book final <out.json> <budget|not-run>：拿掉那筆 pending，再 record。
book() {
  local mode=$1 R="$W/rec" msg i base blob tree commit hit
  for i in 1 2 3 4 5; do
    rm -rf "$R"; mkdir -p "$R/scripts" "$R/state/api"
    if ! git fetch -q origin main || ! base=$(git rev-parse --verify -q FETCH_HEAD^{commit}) \
       || ! git show "$base:scripts/api_shift.py" > "$R/scripts/api_shift.py" \
       || ! git show "$base:scripts/common.py" > "$R/scripts/common.py"; then
      echo "記帳：抓不到 main（第 $i 次）"; sleep 5; continue
    fi
    # 帳本不存在才從空的開始；存在卻讀不到（網路、partial clone）就重來，絕不拿空帳蓋掉
    if ! hit=$(git ls-tree --name-only "$base" -- state/api/spend.json); then
      echo "記帳：讀不到 main 的目錄（第 $i 次）"; sleep 5; continue
    fi
    if [ -n "$hit" ]; then
      git show "$base:state/api/spend.json" > "$R/state/api/spend.json" || { echo "記帳：讀不到帳本（第 $i 次）"; sleep 5; continue; }
    fi
    if [ "$mode" = hold ]; then
      python3 - "$R/state/api/spend.json" "$SHIFT" "$budget" "$HOLD_AT" <<'PY' || return 1
import json, sys
p, shift, usd, at = sys.argv[1:]
try:
    d = json.load(open(p, encoding="utf-8"))
except FileNotFoundError:
    d = {"runs": []}
d.setdefault("runs", []).append({"at": at, "shift": shift, "usd": round(float(usd), 3), "status": "pending"})
with open(p, "w", encoding="utf-8") as f:
    json.dump(d, f, ensure_ascii=False, indent=1)
    f.write("\n")
PY
      msg="API 班次預扣：$SHIFT"
    else
      python3 - "$R/state/api/spend.json" "$SHIFT" "$HOLD_AT" <<'PY' || return 1
import json, sys
p, shift, at = sys.argv[1:]
try:
    d = json.load(open(p, encoding="utf-8"))
except FileNotFoundError:
    d = {"runs": []}
d["runs"] = [r for r in d.get("runs", []) if not (r.get("shift") == shift and r.get("at") == at and r.get("status") == "pending")]
with open(p, "w", encoding="utf-8") as f:
    json.dump(d, f, ensure_ascii=False, indent=1)
    f.write("\n")
PY
      python3 "$R/scripts/api_shift.py" record "$SHIFT" "$2" "$3" || { echo "record 失敗"; return 1; }
      msg="API 班次花費：$SHIFT"
    fi
    if ! blob=$(git hash-object -w "$R/state/api/spend.json") \
       || ! GIT_INDEX_FILE="$R/index" git read-tree "$base" \
       || ! GIT_INDEX_FILE="$R/index" git update-index --add --cacheinfo "100644,$blob,state/api/spend.json" \
       || ! tree=$(GIT_INDEX_FILE="$R/index" git write-tree) \
       || ! commit=$(git commit-tree "$tree" -p "$base" -m "$msg"); then
      echo "記帳：組不出提交"; return 1
    fi
    if git push -q origin "$commit:refs/heads/main"; then return 0; fi
    echo "記帳：推送被拒（第 $i 次），重來"; sleep 5
  done
  return 1
}

if [ -z "${ROBIN_CONSOLE_KEY:-}" ]; then
  echo "沒有 ROBIN_CONSOLE_KEY：這個排程要用雲端環境「知更鳥 API」。沒動工、沒花錢。"
  exit 1
fi

# 足球與號外花的是同一份額度：跟舊 workflow 一樣到網站讀（只讀），讀不到 api_shift.py 會用估計值
for k in football extra; do
  f="$W/$k.json"
  code=$(curl -s --retry 2 --retry-all-errors -A "robin-morning/1.0" --max-time 15 -o "$f" -w '%{http_code}' \
    "https://wiener-morgen-private.duckdns.org/content/$k.json?t=$(date +%s)") || code=000
  [ "$code" = 200 ] || rm -f "$f"
  echo "$k.json：HTTP $code"
done
export FOOTBALL_JSON="$W/football.json" EXTRA_JSON="$W/extra.json"

# decide 只看 ANTHROPIC_API_KEY 有沒有值：給佔位字，不把真金鑰交給它
if ! dec=$(ANTHROPIC_API_KEY=present python3 scripts/api_shift.py decide "$SHIFT"); then
  echo "$dec"; echo "api_shift.py decide 失敗：這一班沒動工"; exit 1
fi
echo "$dec"
go=$(printf '%s\n' "$dec" | sed -n 's/^go=//p')
budget=$(printf '%s\n' "$dec" | sed -n 's/^budget=//p')
[ "$go" = yes ] || { echo "不動工（$(now)）"; finish_ok; }

HOLD_AT=$(TZ=Asia/Taipei date +%Y-%m-%dT%H:%M:%S+08:00)
if ! book hold; then
  echo "預扣那一筆推不上 main：不動工、沒花錢（推送權限或網路有問題）"; exit 1
fi
echo "已預扣 $budget USD；開工（$(now)）"

B=$budget
if command -v claude >/dev/null 2>&1; then
  # 拿掉外層的訂閱登入（ANTHROPIC_*、CLAUDE_CODE_*、CLAUDECODE，代理與憑證除外），只留這把 Console 金鑰
  U=$(env | cut -d= -f1 | grep -E '^(ANTHROPIC_|CLAUDE_CODE_|CLAUDECODE$)' | grep -vE 'PROXY|CERT' | sed 's/^/-u /' | tr '\n' ' ')
  # shellcheck disable=SC2086
  env $U -u ROBIN_CONSOLE_KEY ANTHROPIC_API_KEY="$ROBIN_CONSOLE_KEY" CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1 \
    timeout 7000 claude -p "$(cat "editorial/api-shifts/$SHIFT.md")" \
      --model sonnet \
      --allowedTools "Bash,Read,Write,Edit,Glob,Grep,Agent,WebSearch,WebFetch" \
      --max-turns 300 \
      --max-budget-usd "$budget" \
      --output-format json > "$W/out.json" 2> "$W/err.txt"
  rc=$?
  [ "$rc" = 127 ] && B=not-run
  echo "claude 結束（$(now)，結束碼 $rc）"
else
  B=not-run
  echo "找不到 claude 指令：沒有開工"
fi

if book final "$W/out.json" "$B"; then
  echo "實際花費已推上 main"
  finish_ok
else
  echo "推送失敗：$SHIFT 的實際花費記不上去，帳上留著預扣的 $budget USD"
  exit 1
fi
