#!/bin/bash
# 百靈誌油畫圖庫：上傳兼同步檢查（在本機跑，不放進 GitHub Actions）。
#
# 用法（在這個庫的工作樹內執行；工作樹必須就是這支腳本所在的庫）：
#   art_upload.sh --check-only          只檢查：圖庫上每張 .webp 都要 HEAD 回 200，缺的列出來並 exit 1
#   art_upload.sh --dry-run             做完全部準備（stage、補清單），印統計後不部署
#   art_upload.sh                       上傳，推完自動跑一次 --check-only 與清單筆數檢查
#
# 只加不刪：Pages 每次部署是整站快照，沒放進去的檔會從圖庫消失。
#   所以每次上傳都帶一份 _files.txt（圖庫上所有檔的清單），上傳前先抓線上的清單，
#   把 HEAD 沒有、線上還有的檔從線上下載補進 stage，再整份部署。補不齊就中止，絕不部署。
#   stage 來自 git archive HEAD（不碰工作樹、不帶 .DS_Store），assets/bailing 不乾淨就中止。
#
# 環境變數（只准搭配 --dry-run，沒帶 --dry-run 卻設了就中止，避免拿別處的清單蓋掉真圖庫）：
#   ART_LIB 覆寫抓清單與補檔的網址（測試用）；ART_LOCK 覆寫鎖的位置（測試用）。
#   ART_KEEP_STAGE=1 讓 --dry-run 保留 stage（測試用）。
# 圖庫網址與專案名都只由 assets/bailing/oils.js 的 ART_ROOT 推出（取 origin），兩者綁在一起。
set -euo pipefail
export LC_ALL=C

BUN="$HOME/.bun/bin/bun"
BUNX="$HOME/.bun/bin/bunx"
CACHE="$HOME/Library/Caches/palace_上線"
LOCK="$CACHE/art_upload.lock"
MAX_FILES=18000

die() { echo "中止：$*" >&2; exit 1; }

MODE=deploy
for a in "$@"; do
  case "$a" in
    --check-only) MODE=check;;
    --dry-run)    MODE=dry;;
    *) echo "用法：$0 [--check-only | --dry-run]" >&2; exit 2;;
  esac
done
if [ "$MODE" != dry ]; then
  [ -z "${ART_LIB+x}" ] || die "沒帶 --dry-run 卻設了 ART_LIB；ART_LIB 只准用在 --dry-run，否則會拿別處的清單蓋掉真圖庫"
  [ -z "${ART_LOCK+x}" ] || die "沒帶 --dry-run 卻設了 ART_LOCK；ART_LOCK 只准用在 --dry-run"
elif [ -n "${ART_LOCK:-}" ]; then
  LOCK="$ART_LOCK"
fi

# ---- 1. 根目錄檢查：目前所在的 git 根目錄必須就是這支腳本所在的庫 ----
SELF_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd -P)" || die "推不出腳本所在的庫根目錄"
TOP="$(git rev-parse --show-toplevel)" || die "目前不在 git 工作樹內（請在這個庫裡執行）"
TOP="$(cd "$TOP" && pwd -P)" || die "進不了 git 根目錄 $TOP"
[ "$TOP" = "$SELF_ROOT" ] || die "目前的 git 根目錄 $TOP 不是腳本所在的庫 $SELF_ROOT"
cd "$TOP"
ROOT="$TOP"
[ -f "$ROOT/assets/bailing/oils.js" ] || die "找不到 assets/bailing/oils.js"
grep -q 'ART_ROOT' "$ROOT/assets/bailing/oils.js" || die "oils.js 裡沒有 ART_ROOT"

# 圖庫該有的檔：每行「網址<TAB>相對 assets/bailing/art 的路徑」（只列 .webp）
list() {
  "$BUN" -e '
    const b = process.argv[1] + "/assets/bailing/";
    const { ART_ROOT, oilFile } = await import(b + "oils.js");
    const { catalog } = await import(b + "oil-catalog.js");
    const { objectURL } = await import(b + "objects.js");
    const { objects } = await import(b + "objects-catalog.js");
    const urls = new Set();
    for (const [id, rec] of Object.entries(catalog)) for (const k of Object.keys(rec.files)) urls.add(oilFile(id, k));
    for (const k of Object.keys(objects)) if (!k.startsWith("field-")) urls.add(objectURL(k));
    for (const u of [...urls].sort()) console.log(u + "\t" + u.slice(ART_ROOT.length));
  ' "$ROOT"
}
art_root() { "$BUN" -e 'console.log((await import(process.argv[1] + "/assets/bailing/oils.js")).ART_ROOT)' "$ROOT"; }

# 圖庫 origin 與 wrangler 專案名都從 ART_ROOT 推出；推不出來就中止
ORIGIN="$(art_root | sed -nE 's#^(https://[a-z0-9-]+\.pages\.dev)/.*#\1#p')" || die "讀 ART_ROOT 失敗"
[ -n "$ORIGIN" ] || die "從 ART_ROOT 推不出 *.pages.dev 的 origin"
PROJECT="${ORIGIN#https://}"; PROJECT="${PROJECT%.pages.dev}"
case "$PROJECT" in ''|*[!a-z0-9-]*) die "從 ART_ROOT 解析不出專案名：$PROJECT";; esac
if [ "$MODE" = dry ] && [ -n "${ART_LIB:-}" ]; then LIB="${ART_LIB%/}"; else LIB="$ORIGIN"; fi

check() {
  local tmp; tmp="$(mktemp -d)"
  list > "$tmp/list" || { echo "讀目錄失敗" >&2; rm -rf "$tmp"; return 2; }
  local n; n=$(wc -l < "$tmp/list" | tr -d ' ')
  [ "$n" -gt 0 ] || { echo "目錄是空的" >&2; rm -rf "$tmp"; return 2; }
  cut -f1 "$tmp/list" | xargs -P 16 -I{} sh -c \
    'c=$(curl -s -o /dev/null -I --retry 3 --retry-all-errors --max-time 30 -w "%{http_code}" "$1"); [ "$c" = 200 ] || echo "$c $1"' _ {} > "$tmp/bad"
  if [ -s "$tmp/bad" ]; then
    echo "圖庫缺 $(wc -l < "$tmp/bad" | tr -d ' ') / $n 張（非 200）："
    sort "$tmp/bad"; rm -rf "$tmp"; return 1
  fi
  echo "圖庫 $n 張 .webp 全部 200"; rm -rf "$tmp"
}

if [ "$MODE" = check ]; then check; exit $?; fi

# ---- 2. 鎖（mkdir 是原子操作）與清理 ----
LOCK_OWNED=0; STAGE=""; RUN=""; META=""
cleanup() {
  [ -z "$STAGE" ] || rm -rf "$STAGE"
  [ -z "$RUN" ] || rm -rf "$RUN"
  [ -z "$META" ] || rm -rf "$META"
  if [ "$LOCK_OWNED" = 1 ]; then rm -rf "$LOCK"; fi
}
trap cleanup EXIT
trap 'exit 130' INT TERM HUP

mkdir -p "$CACHE"
if ! mkdir "$LOCK" 2>/dev/null; then
  echo "中止：已有另一個上傳在跑（或上次沒清掉的鎖）：$LOCK" >&2
  cat "$LOCK"/* >&2 2>/dev/null || true
  echo "確定沒有別的上傳在跑，才手動 rm -rf 這個鎖。" >&2
  exit 1
fi
LOCK_OWNED=1
printf 'pid=%s\ntime=%s\nroot=%s\n' "$$" "$(date '+%Y-%m-%d %H:%M:%S')" "$ROOT" > "$LOCK/info"

# ---- 3. 乾淨檢查 ----
DIRTY="$(git status --porcelain -- assets/bailing)" || die "git status 失敗"
[ -z "$DIRTY" ] || { echo "中止：assets/bailing 不乾淨，先提交或還原：" >&2; echo "$DIRTY" >&2; exit 1; }
SHORT="$(git rev-parse --short HEAD)" || die "git rev-parse --short 失敗"
HEAD_TREE="$(git rev-parse HEAD:assets/bailing/art)" || die "HEAD 裡沒有 assets/bailing/art"

# ---- 4. stage：git archive HEAD，路徑 stage/bailing/art/…（META 放在 stage 外，不會被上傳）----
STAGE="$(mktemp -d "$CACHE/artstage.XXXXXX")" || die "建不了 stage"
META="$(mktemp -d "$CACHE/artmeta.XXXXXX")" || die "建不了暫存資料夾"
mkdir "$STAGE/_x"
git archive --format=tar HEAD assets/bailing/art | tar -xf - -C "$STAGE/_x" || die "git archive 解開失敗"
[ -d "$STAGE/_x/assets/bailing/art" ] || die "archive 裡沒有 assets/bailing/art"
mv "$STAGE/_x/assets/bailing" "$STAGE/bailing"
rm -rf "$STAGE/_x"

# 清單只收圖庫檔：不含 _headers、404.html、_files.txt
stage_list() { ( cd "$STAGE" && find . -type f ! -name _headers ! -name 404.html ! -name _files.txt | sed 's#^\./##' | LC_ALL=C sort ); }
stage_list > "$META/stage.txt"
N_STAGE=$(wc -l < "$META/stage.txt" | tr -d ' ')
[ "$N_STAGE" -gt 0 ] || die "stage 是空的"

# ---- 5. 累加：抓線上清單，補進 stage ----
CODE="$(curl -sS --max-time 60 --retry 3 --retry-all-errors -o "$META/remote.raw" -w '%{http_code}' "$LIB/_files.txt?cb=$(date +%s)")" \
  || die "抓 $LIB/_files.txt 失敗（連線錯誤）"
N_FETCH=0; N_UNVER=0; HAVE_OLD=0
case "$CODE" in
  200)
    LC_ALL=C sort -u "$META/remote.raw" | sed '/^$/d' > "$META/remote.txt"
    [ -s "$META/remote.txt" ] || die "線上 _files.txt 是空的"
    # 路徑檢查：只收安全字元，不可為絕對路徑、不可含 ..
    if grep -Evq '^[A-Za-z0-9._/@+=,-]+$' "$META/remote.txt" \
       || grep -Eq '(^|/)\.\.(/|$)|^/' "$META/remote.txt"; then
      die "線上 _files.txt 含不安全的路徑"
    fi
    # 清單每一筆都必須在 bailing/art/ 底下
    if grep -Evq '^bailing/art/.' "$META/remote.txt"; then
      die "線上 _files.txt 有不在 bailing/art/ 底下的路徑：$(grep -Ev '^bailing/art/.' "$META/remote.txt" | head -3 | tr '\n' ' ')"
    fi
    HAVE_OLD=1
    comm -13 "$META/stage.txt" "$META/remote.txt" > "$META/need.txt"
    N_FETCH=$(wc -l < "$META/need.txt" | tr -d ' ')
    if [ "$N_FETCH" -gt 0 ]; then
      # 檔名形如 名字.<12 碼十六進位>.副檔名 的要驗內容；沒有雜湊段的不驗，只數數
      N_UNVER=$(awk -F/ '{print $NF}' "$META/need.txt" | grep -Evc '^.+\.[0-9a-f]{12}\.[^.]+$' || true)
      echo "從圖庫補下載 $N_FETCH 個檔（驗雜湊 $((N_FETCH - N_UNVER)) 個，檔名無雜湊段未驗 $N_UNVER 個）…"
      export LIB STAGE
      tr '\n' '\0' < "$META/need.txt" | xargs -0 -n 1 -P 16 sh -c '
        rel="$1"; dest="$STAGE/$rel"
        mkdir -p "$(dirname "$dest")" || exit 1
        curl -sS --fail --retry 3 --retry-all-errors --max-time 120 -o "$dest.part" "$LIB/$rel" \
          || { echo "下載失敗：$rel" >&2; rm -f "$dest.part"; exit 1; }
        want=$(basename "$rel" | sed -nE "s/^.+\.([0-9a-f]{12})\.[^.]+\$/\1/p")
        if [ -n "$want" ]; then
          got=$(shasum -a 256 "$dest.part" | cut -c1-12)
          [ "$got" = "$want" ] || { echo "雜湊不符：$rel（檔名 $want，內容 $got）" >&2; rm -f "$dest.part"; exit 1; }
        fi
        mv "$dest.part" "$dest" || { echo "改名失敗：$rel" >&2; exit 1; }
      ' _ || die "有檔從圖庫補不回來，不部署（部署會讓它們從圖庫消失）"
    fi
    ;;
  *) die "抓 _files.txt 回 HTTP $CODE，不是 200（圖庫上一定要有清單；12-16 第一次上傳後就有）";;
esac

# 新清單＝stage 全部的檔（舊的加新的）
stage_list > "$META/new.txt"
N_NEW=$(wc -l < "$META/new.txt" | tr -d ' ')
if [ "$HAVE_OLD" = 1 ]; then
  LOST="$(comm -23 "$META/remote.txt" "$META/new.txt")" || die "比對新舊清單失敗"
  [ -z "$LOST" ] || { echo "舊清單有 $(echo "$LOST" | wc -l | tr -d ' ') 筆不在新清單：" >&2; printf '%s\n' "$LOST" | sed -n '1,5p' >&2; die "新清單少了舊清單上的檔，不部署"; }
fi
if [ "$N_NEW" -gt "$MAX_FILES" ]; then echo "警告：新清單 $N_NEW 筆，Pages 上限 20,000" >&2; fi
cp "$META/new.txt" "$STAGE/_files.txt"

# ---- 6. _headers 與 404.html ----
cat > "$STAGE/_headers" <<'H'
/*
  Access-Control-Allow-Origin: *
  X-Robots-Tag: noindex
/bailing/art/oils/*.webp
  Cache-Control: public, max-age=31536000, immutable
/_files.txt
  Cache-Control: no-cache
H
printf '<!doctype html><meta charset="utf-8"><title>404</title>\n' > "$STAGE/404.html"

# ---- 7. --dry-run ----
if [ "$MODE" = dry ]; then
  echo "dry-run：HEAD=$SHORT  stage 檔數（HEAD）=$N_STAGE  從圖庫補下載=$N_FETCH  新清單筆數=$N_NEW  未驗雜湊=$N_UNVER"
  if [ "${ART_KEEP_STAGE:-0}" = 1 ]; then echo "stage 保留：$STAGE"; STAGE=""; fi
  exit 0
fi

# ---- 8. 正式上傳 ----
RUN="$(mktemp -d)" || die "建不了空資料夾"
( cd "$RUN" && "$BUNX" --bun wrangler@4.171.0 pages deploy "$STAGE" --project-name "$PROJECT" --branch main \
    --commit-dirty=true --commit-hash "$SHORT" --commit-message "bailing art $SHORT" </dev/null ) || die "上傳失敗"

check || { echo "部署後檢查未過" >&2; exit 1; }
got=-1
for _ in 1 2 3 4 5; do
  got=$(curl -sS --max-time 60 "$LIB/_files.txt?cb=$(date +%s)" | wc -l | tr -d ' ') || got=-1
  [ "$got" = "$N_NEW" ] && break
  sleep 5
done
[ "$got" = "$N_NEW" ] || { echo "線上 _files.txt 有 $got 筆，應為 $N_NEW" >&2; exit 1; }
echo "完成：_files.txt $N_NEW 筆"
