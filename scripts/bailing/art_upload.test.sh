#!/bin/bash
# art_upload.sh 的防線測試：全程只跑 --dry-run，不部署、不呼叫 wrangler。
# 用法：scripts/bailing/art_upload.test.sh [--real]   （--real 另外對真的圖庫跑一次 --dry-run）
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
ROOT="$(cd "$HERE/../.." && pwd -P)"
UP="$HERE/art_upload.sh"
CACHE="$HOME/Library/Caches/palace_上線"
REAL_LOCK="$CACHE/art_upload.lock"   # 真鎖：測試絕不碰
T="$(mktemp -d)"; PORT=18765; SRV=""
LOCK="$T/test.lock"                  # 測試用鎖，靠 ART_LOCK（只准 --dry-run）覆寫
export ART_LOCK="$LOCK"
fail=0
ok()  { echo "PASS $1"; }
bad() { echo "FAIL $1"; fail=1; }
cleanup() { [ -z "$SRV" ] || kill "$SRV" 2>/dev/null; rm -f "$ROOT/assets/bailing/art/_test_dirty.tmp"; rm -rf "$T"; }
trap cleanup EXIT

bash -n "$UP" && ok "bash -n" || bad "bash -n"

# 1. 非 git 資料夾要被擋
( cd "$T" && bash "$UP" --dry-run >/dev/null 2>&1 ) && bad "非 git 資料夾沒被擋" || ok "非 git 資料夾被擋"

# 2. 鎖已存在要被擋，而且不能把別人的鎖刪掉
real_lock_before=0; [ -e "$REAL_LOCK" ] && real_lock_before=1
mkdir -p "$LOCK" && echo "pid=1 time=test" > "$LOCK/info"
out="$( cd "$ROOT" && bash "$UP" --dry-run 2>&1 )" && bad "鎖存在沒被擋" || ok "鎖存在被擋"
echo "$out" | grep -q 'pid=1 time=test' && ok "印出鎖內容" || bad "沒印鎖內容"
[ -d "$LOCK" ] && ok "別人的鎖沒被刪" || bad "別人的鎖被刪了"
rm -rf "$LOCK"

# 3. 工作樹有改動要被擋
touch "$ROOT/assets/bailing/art/_test_dirty.tmp"
( cd "$ROOT" && bash "$UP" --dry-run >/dev/null 2>&1 ) && bad "髒工作樹沒被擋" || ok "髒工作樹被擋"
rm -f "$ROOT/assets/bailing/art/_test_dirty.tmp"
[ ! -e "$LOCK" ] && ok "被擋後鎖已釋放" || bad "鎖沒釋放"

# 4. 假圖庫：_files.txt 多列 2 個 HEAD 沒有的檔
mkdir -p "$T/lib/bailing/art/oils"
( cd "$ROOT" && git ls-tree -r --name-only HEAD assets/bailing/art | sed 's#^assets/##' ) > "$T/lib/_files.txt"
n_head=$(wc -l < "$T/lib/_files.txt" | tr -d ' ')
printf 'x' > "$T/lib/bailing/art/oils/zz_fake1.webp"; printf 'y' > "$T/lib/bailing/art/oils/zz_fake2.webp"
printf '%s\n' bailing/art/oils/zz_fake1.webp bailing/art/oils/zz_fake2.webp >> "$T/lib/_files.txt"
( cd "$T/lib" && exec python3 -m http.server "$PORT" --bind 127.0.0.1 >/dev/null 2>&1 ) & SRV=$!
sleep 1
out="$( cd "$ROOT" && ART_LIB="http://127.0.0.1:$PORT" ART_KEEP_STAGE=1 bash "$UP" --dry-run 2>&1 )"; rc=$?
echo "$out" | tail -3
[ $rc = 0 ] && ok "假圖庫 dry-run 成功" || bad "假圖庫 dry-run 失敗"
echo "$out" | grep -q "從圖庫補下載=2  新清單筆數=$((n_head + 2))" && ok "補 2 個、清單 $((n_head + 2)) 筆" || bad "統計不對"
st="$(echo "$out" | sed -n 's/^stage 保留：//p')"
if [ -n "$st" ]; then
  [ -f "$st/bailing/art/oils/zz_fake1.webp" ] && [ -f "$st/bailing/art/oils/zz_fake2.webp" ] && ok "2 個檔已補進 stage" || bad "stage 缺補進的檔"
  grep -q '^/_files.txt' "$st/_headers" && ok "_headers 有 /_files.txt" || bad "_headers 沒有 /_files.txt"
  [ "$(wc -l < "$st/_files.txt" | tr -d ' ')" = "$((n_head + 2))" ] && ok "stage/_files.txt 筆數對" || bad "stage/_files.txt 筆數不對"
  grep -qE '_headers|404.html|_files.txt' "$st/_files.txt" && bad "清單含不該有的檔" || ok "清單不含 _headers/404/_files.txt"
  rm -rf "$st"
else bad "沒拿到保留的 stage"; fi

# 4b. 沒帶 --dry-run 卻設了 ART_LIB／ART_LOCK 要被擋（用 --check-only，保證不會部署）
out="$( cd "$ROOT" && ART_LIB="http://127.0.0.1:$PORT" bash "$UP" --check-only 2>&1 )"; rc=$?
[ $rc != 0 ] && echo "$out" | grep -q 'ART_LIB' && ok "沒帶 --dry-run 設 ART_LIB 被擋" || bad "ART_LIB 沒被擋（rc=$rc）"
out="$( cd "$ROOT" && bash "$UP" --check-only 2>&1 )"; rc=$?
[ $rc != 0 ] && echo "$out" | grep -q 'ART_LOCK' && ok "沒帶 --dry-run 設 ART_LOCK 被擋" || bad "ART_LOCK 沒被擋（rc=$rc）"

# 4c. 清單有一筆不在 bailing/art/ 底下要中止
cp "$T/lib/_files.txt" "$T/files.good"
echo "other/evil.webp" >> "$T/lib/_files.txt"
out="$( cd "$ROOT" && ART_LIB="http://127.0.0.1:$PORT" bash "$UP" --dry-run 2>&1 )"; rc=$?
[ $rc != 0 ] && echo "$out" | grep -q 'bailing/art/' && ok "清單有 bailing/art/ 以外的路徑中止" || bad "清單越界路徑沒中止（rc=$rc）"
cp "$T/files.good" "$T/lib/_files.txt"

# 4d. 補檔內容和檔名雜湊不符要中止；相符要通過並計入已驗
printf 'q' > "$T/lib/bailing/art/oils/zz_ok.$(printf 'q' | shasum -a 256 | cut -c1-12).webp"
good="zz_ok.$(printf 'q' | shasum -a 256 | cut -c1-12).webp"
echo "bailing/art/oils/$good" >> "$T/lib/_files.txt"
out="$( cd "$ROOT" && ART_LIB="http://127.0.0.1:$PORT" bash "$UP" --dry-run 2>&1 )"; rc=$?
[ $rc = 0 ] && echo "$out" | grep -q '驗雜湊 1 個' && ok "雜湊相符通過、數出已驗 1 個" || { bad "雜湊相符的補檔沒通過（rc=$rc）"; echo "$out" | tail -3; }
printf 'z' > "$T/lib/bailing/art/oils/zz_bad.0123456789ab.webp"
echo "bailing/art/oils/zz_bad.0123456789ab.webp" >> "$T/lib/_files.txt"
out="$( cd "$ROOT" && ART_LIB="http://127.0.0.1:$PORT" bash "$UP" --dry-run 2>&1 )"; rc=$?
[ $rc != 0 ] && echo "$out" | grep -q '雜湊不符' && ok "補檔雜湊不符中止" || bad "雜湊不符沒中止（rc=$rc）"
cp "$T/files.good" "$T/lib/_files.txt"

# 4e. 舊清單的檔不會出現在新清單（stage_list 不收 _headers）要中止
printf 'h' > "$T/lib/bailing/art/oils/_headers"
echo "bailing/art/oils/_headers" >> "$T/lib/_files.txt"
out="$( cd "$ROOT" && ART_LIB="http://127.0.0.1:$PORT" bash "$UP" --dry-run 2>&1 )"; rc=$?
[ $rc != 0 ] && echo "$out" | grep -q '不在新清單' && ok "舊清單有檔不在新清單中止" || bad "舊清單缺漏沒中止（rc=$rc）"
cp "$T/files.good" "$T/lib/_files.txt"

# 4f. C 語系比對：含大寫、底線、在 en_US 下排序會不同的假檔名，從非 C 語系環境呼叫
for f in zz_Bfake.webp zz_afake.webp zz__x.webp zz-Y.webp; do printf '%s' "$f" > "$T/lib/bailing/art/oils/$f"; echo "bailing/art/oils/$f" >> "$T/lib/_files.txt"; done
out="$( cd "$ROOT" && LC_ALL=en_US.UTF-8 LANG=en_US.UTF-8 ART_LIB="http://127.0.0.1:$PORT" ART_KEEP_STAGE=1 bash "$UP" --dry-run 2>&1 )"; rc=$?
[ $rc = 0 ] && echo "$out" | grep -q "從圖庫補下載=6  新清單筆數=$((n_head + 6))" && ok "非 C 語系環境下比對仍正確（再補 4 筆）" || { bad "C 語系比對失敗（rc=$rc）"; echo "$out" | tail -3; }
st="$(echo "$out" | sed -n 's/^stage 保留：//p')"
if [ -n "$st" ]; then
  LC_ALL=C sort -c "$st/_files.txt" 2>/dev/null && ok "新清單是 C 語系排序" || bad "新清單不是 C 語系排序"
  rm -rf "$st"
else bad "沒拿到保留的 stage"; fi
cp "$T/files.good" "$T/lib/_files.txt"
rm -f "$T"/lib/bailing/art/oils/zz_ok.* "$T"/lib/bailing/art/oils/zz_bad.* "$T"/lib/bailing/art/oils/_headers "$T"/lib/bailing/art/oils/zz_Bfake.webp "$T"/lib/bailing/art/oils/zz_afake.webp "$T"/lib/bailing/art/oils/zz__x.webp "$T"/lib/bailing/art/oils/zz-Y.webp
printf '%s\n' bailing/art/oils/zz_fake1.webp bailing/art/oils/zz_fake2.webp >> "$T/lib/_files.txt"   # 還原成第 4 段的清單

# 5. 拿掉其中一個檔要中止
rm "$T/lib/bailing/art/oils/zz_fake2.webp"
( cd "$ROOT" && ART_LIB="http://127.0.0.1:$PORT" bash "$UP" --dry-run >/dev/null 2>&1 ) && bad "缺檔沒中止" || ok "缺檔中止"
ls -d "$CACHE"/artstage.* >/dev/null 2>&1 && bad "stage 沒被刪" || ok "中止後 stage 已刪"
[ ! -e "$LOCK" ] && ok "中止後鎖已釋放" || bad "鎖沒釋放"

# 6. 圖庫回 404（埠上沒有 _files.txt）要中止
rm "$T/lib/_files.txt"
( cd "$ROOT" && ART_LIB="http://127.0.0.1:$PORT" bash "$UP" --dry-run >/dev/null 2>&1 ) && bad "404 沒中止" || ok "404 中止"

# 6b. 全程沒碰真鎖
if [ $real_lock_before = 0 ] && [ -e "$REAL_LOCK" ]; then bad "測試動到真鎖 $REAL_LOCK"; else ok "沒動到真鎖"; fi

# 7. 真的圖庫（選用）
if [ "${1:-}" = "--real" ]; then
  ( cd "$ROOT" && bash "$UP" --dry-run ) && ok "真圖庫 --dry-run" || bad "真圖庫 dry-run 失敗"
  ls -d "$CACHE"/artstage.* >/dev/null 2>&1 && bad "stage 沒被刪" || ok "stage 已刪"
fi
[ $fail = 0 ] && echo "全部通過" || { echo "有失敗"; exit 1; }
