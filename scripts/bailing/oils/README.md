# 百靈誌油畫版 C

六族沿用 `assets/bailing/species.json` 的物種代碼、形態、進化線和收藏進度。每一種有典藏、速寫、銅版、剪影與三種異色。10 種另有兩張形態。12 種傳說各有自己的信物。

## 檔案

- `assets/bailing/art/oils/<id>/` 收錄按內容雜湊命名的 WebP。典藏和額外形態來自各自的 PNG。速寫、銅版、剪影、月光白、金箔和青花依據典藏原畫輸出。
- `oil-catalog.js` 列出各種圖檔、可見範圍、眼睛及關節。調整姿勢時編輯 `pivots.json`。每筆第一組為若干組眼睛的 x、y、半徑，其餘各組為部位名、樞紐及裁切多邊形的頂點。座標以整張畫的百分比計。眼睛半徑為 0 表示不用眼瞼層。
- `objects-catalog.js` 連到 `art/oils/objects/` 的 114 幅器物和場景畫，以及 `weather.cjs` 輸出的 5 組天候圖層。首頁的小觀測鏡使用 `lens-art.js` 裡的縮圖。
- `art/kupfer/{page,scene,trace}/manifest.json` 仍提供圖鑑版面與場景定位。原始圖檔保留供查閱和回退。常用入口會先查油畫清單。
- 正式 App 只包含遊戲本身。預覽站專用的全部解鎖、試遇、畫廊與時段選單不在這個版本內。

## 重建

將「百靈誌原畫集.zip」解壓縮。根目錄應含 `selection.json`、`forms.json`、`objects.json` 和兩個中文圖片資料夾。原稿獨立保存。換圖時保留圖像比例和透明邊界，並檢查眼睛及翅尾座標。

從專案根目錄執行。這版使用 Node.js 24、sharp 0.35.5。若使用獨立安裝的 sharp，可用 NODE_PATH 指到其 node_modules。

```sh
node scripts/bailing/oils/build.cjs "/path/to/百靈誌原畫集" "/tmp/bailing-art-output"
```

輸出目錄應為新路徑。產物包括 `art/oils/`、`oil-catalog.js`、`objects-catalog.js` 與 `lens-art.js`。更新時整組放進 `assets/bailing/`，避免留下上一版的同名舊圖。只換圖不用重寫物種表。

## 核對

```sh
node scripts/bailing/oils/verify.mjs
bun scripts/bailing/game.test.mjs
bun scripts/bailing/world.test.mjs
bun scripts/bailing/blank.test.mjs   # 三種沒有圖的假新種（scripts/bailing/fixtures/）：抽得到、收得進圖鑑、空位、圖鑑頁與遭遇頁不丟例外（頁面層要有 Chrome）
```

第一個指令逐一比對圖檔、索引、形態、族印與快取清單。還沒有油畫的種（圖先留白，畫家之後才畫）不算錯，只印一行「留白 N 種」；有油畫的照舊逐一核對。沒有圖的種在畫面上一律是 art.js 的空位（`data-bl-empty`），不借別種的圖。它也接受已組裝的網站根目錄。每種圖檔和目錄記錄的總容量依照 `rules.art.maxKBPerSpecies` 判斷。
