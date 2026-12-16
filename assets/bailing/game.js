// 百靈誌的接線層（三、10 第一波，2026-12-08，編輯部自訂）。畫面（觀測鏡、遭遇、圖鑑）只呼叫這一支：
// 存檔、時鐘、天氣、世界、遭遇、圖鑑查詢都在這裡；規則一律呼叫 world.js（不重寫、不改它）。
// 不碰 DOM；只用 localStorage、fetch 與 window 的幾個覆寫點（都先判斷存不存在）。瀏覽器與 bun 都跑得動。
// 測試：bun scripts/bailing/game.test.mjs（假 localStorage＋固定天氣檔 scripts/bailing/fixtures/wx_2026-12-08.json）。
//
// ══════════════ 怎麼用（第二波只看這一段） ══════════════
// import * as G from "./game.js";
//
// await G.ready()              先等它：抓 species.json（整個 app 只抓一次）、prepare 一次、讀存檔、裝置 id。
//                              下面除了 look() 以外都是同步的，ready() 之前呼叫會丟錯。
// await G.look()               「打開一次」：此刻的台灣時間與天氣 → 那天第一次開就 beginDay、每次 openNow（來的時鐘走到此刻），
//                              這次給的每一隻 drawStir 一次、存檔、更新首頁「一眼」。重開只讀存檔、不重抽。
//                              回 Scene：
//   { date: 遊戲日期 "YYYY-MM-DD"（夜算傍晚那一天）, t: 那天 00:00 起的分鐘（過午夜的夜 >1440）, slot: dawn|day|dusk|night,
//     until: 這個時辰結束的分鐘（同 t 的算法）, cal: { date, minutes }＝真的日曆日期與分鐘,
//     wx: { cat: clear|cloudy|fog|rain|storm, temp, code, rise, set, moonAge, source: live|cache|stale|offline,
//           offline: bool（一筆天氣都沒有，用保守天氣：陰、20°C）, filled: 補了幾個整點 },
//     stirs: [Stir…] 還在的每一處（不管哪個時辰給出來的，來了還不到 rules.arrive.stayHours；傳說待到那個時辰結束）＋這個時辰收到、逃走的（畫面照 status 畫）,
//     waiting: 還沒處理的處數,
//     next: 下一個可能有變化的時刻（同 t 的算法；來的時鐘的下一場、還沒到的傳說、天氣一變、還在的哪一隻滿四小時要走，2026-12-15）或 null,
//     items: { nectar, silver, shards, gold }, fx: [那天第一次開才有：egg、new(via amber)…；__blAmber={revive:true} 那一次也有 new(via amber)],
//     music: 同 G.music()（今日曲目，三、11）, mig: 今天是不是遷徙日（含 __blMig） }
//   Stir＝{ uid: "日期|key"（meet 用它）, key, kind: base|weather|legend, status: wait|caught|fled,
//           id, tier: common|uncommon|rare|legendary, legend: bool, shiny: null|"moon"|"gold"|"blue"（art.js 的異色鍵）,
//           size: null|"giant"|"palm", form: 形態 key|null, habitat: eaves|edge|terrace|null, temper: 一句脾氣,
//           music, fork, tune（三、11）：music=true 且 fork=false＝今日曲目招來的樂靈；fork=true＝報紙到了但沒有樂靈對得上、
//             由音叉一線回應（這時 music 也是 true）；兩個都 false＝一般動靜。tune＝招牠的那一首 { key: topic_key, title: 曲名|null,
//             comp: 作曲家鍵|null }（只有 music=true 才有，其他 null）,
//           forced: 被 __blForce 改過, isNew: 還沒收過這一種, seen: 遇過或收過這一種,
//           trace: { kind, text, known }（蹤跡先行，規則見下）}
// G.clock()                    此刻 { cal, date, t, slot, until }（不抓網路；天氣沒載過就用天文算的日出日落）。
//
// ── 遭遇（一處動靜從開始到結束）──
// const m = G.meet(uid, { nectar: 0..2 })   開始遭遇、撒幾口花蜜（封頂 rules.catch.nectarMax 與手上的）。
//   回 { uid, id, tier, legend, isNew, shiny, size, form, music, fork, tune（同 Stir）, nectar: 真的撒了幾口, meetIdx, last, item: 預設拿哪一樣,
//        items, fx: [legend_meet…], moves: [{ t:"move", key, by, kind, say }…]（隨行絕技：抽種時與遇見時發動的，遭遇頁一行一行寫 say） }
//        或 null（這處已經收到／逃走／不存在）。存檔（花蜜用掉、遇見記上；傳說另記「遇過幾次」）。
// const r = G.throwBell(uid, { item?: bronze|silver|gold, timing: bool })   拋一次。timing＝畫面判的「最亮那一刻放手」。
//   item 不給就用 pickItem 的預設；手上沒有那一樣自動換銅鈴。
//   回 { result: caught|fled|stay, caught, fled, shakes, item: 真的用了哪一樣, p, throws, done, next, fx, made, indiv }
//     shakes：收到＝3（搖三下）；沒收到＝1 或 2（第幾下掙脫；差越多越早，v0 第 5 節）。
//     stay：牠還在，next＝下一拋的預設道具，可以再拋。caught／fled：done=true，這處標成收到／逃走、存檔、更新「一眼」，
//     fx＝這一拋的事件（每拋各一串，畫面照它播）；all＝done 時才有：這次遭遇從第一拋到結束的整串（含前幾拋的 silver_used／gold_used，見下）；
//     made＝這次多出來的個體（收到的、孵出的…），indiv＝收到的那一隻。
//     隨行絕技（2026-12-16）：fx 裡的 move{key,by,id,kind,say,back?,to?}＝那一拋發動的招（say＝遭遇頁寫的那一行，{名} 換成那一隻的名字）；
//     多一拋的招（流星豹、火鳥的羽毛）記在那一處的紀錄上（bonus、feather），走開再回來、重開 app 也照算。
// G.leave(uid)                 不拋了、走開：牠留在原處（status 仍是 wait），下次 meet 重新開始。
// G.suggestItem(uid)           進行中的遭遇此刻預設拿哪一樣。
//
// ── fx（事件，依發生順序；world.js 推的＋這裡補的，補的帶 g:true）──
//   world.js：caught{id,tier,isNew,shiny,size,indiv}、new{id,via,rarity,skill}、form{id,key}、gold_got{src}、silver_made、
//     silver_used／gold_used{id}、legend_meet{id,idx,last,isNew,gold}、trace{id,n}（傳說留蹤跡）、letter_done{id}、
//     amber_found{due}、egg、hatch{id}。三、10 畫 caught、new、evolve、form、gold_got、silver_made 與異色；
//     legend_meet、trace、amber_found、letter_done 是三、11 的畫面；egg、hatch 是三、12。
//     三、11 在 world.js 的事件上補欄位（不是新事件）：letter_done 加 week（第幾週）、text（信文，species.json letters[].text）、
//     reward（"gold"）；緊接著的 gold_got{src:"letter"}＝那枚金笛。amber_found 加 date（"YYYY-MM-DD"，學會說哪一天復原）。
//     legend_meet 的 idx＝這次是第幾格（0 初遇 5%、1、2＝最後一格）、last＝第三次見面起（最後一格，金笛最有用；沒有必收）、gold＝手上有沒有金笛。
//   這裡補：drop{line,id,n,need,ready}（重複收到變一滴靈露；n＝現在幾滴，need＝下一次進化要幾滴，ready＝可以進化成的 id）、
//     nectar_got{n}、shard_got{n}（碎片；湊滿換銀環時另有 silver_made）。
//
// ── 圖鑑 ──
// G.dex(id) / G.dexAll()       一種／全部（species.json 的順序）。每一種：
//   { id, zh, family, rarity, line, step: 第幾階|null, view: silhouette|sketch|engraving|plate（art.js 的看法：沒遇過／遇過＝速寫／
//     收到＝銅版／研究滿＝典藏，研究滿照 world.js researchFull）, seen, got, count: 收到幾次（含重複、進化、孵蛋、琥珀）,
//     weathers: 遇過的天氣類別, drops: 這條線的靈露, need: 這一種進化要幾滴|null, evolveTo: 現在就能進化成的 id|null,
//     next／prev: 進化線的下一階／上一階 id, forms: { all, got }, rep: 代表那一隻|null, keep: 留著的其他個體, shiny: [異色個體],
//     research: { count, weathers, trace, forms, full }（不適用時 null：傳說的 weathers、trace、forms，古生靈的 weathers；次數看 species.json rules.research.count）, trace: { kind, text, known },
//     follows: [生態鏈：先要收到其中一種牠才會來], followsMet: bool, brings: [收到牠以後才會來的], legendTraces: 傳說留的蹤跡數 }
//   個體＝{ uid, id, via: catch|evolve|hatch|amber|gift, date, hm, wx, temp（郵戳：真的日期、時刻、收到那一刻台中的天氣類別與氣溫）,
//           gd: 遊戲日期, size, shiny, form, temper, name? }
// G.canEvolve(id)              這一頁現在能不能進化：回要進化成的 id 或 null（world.js evolveReady）。
// G.evolveNow(id)              長按進化：回 { to, fx, made } 或 null。新的一頁＝dex(to)。
// G.setRep(id, uid)            換代表（rep、keep、shiny 裡的任一隻）；換過以後不再自動換。
// G.rename(id, name)           給代表那一隻取名（去頭尾空白、去控制字元，最多 NAME_MAX＝12 個字；空字串＝拿掉名字）。回存下的名字或 null。
// G.items()                    { nectar, silver, shards, gold }。
// G.species(id) / G.speciesData() / G.world()   種類表那一筆／整份 species.json／prepare 好的 W（給 world.js 純函式用，例如 catchProbability(G.world(), …)）。
// G.status()                   { ready, device, saved: 最後一次寫得進去, blocked: 存檔壞了不寫回, wx: 天氣來源, engine, game }。
// G.reload()                   丟掉記憶體裡的存檔與天氣，下一次 ready() 從 localStorage 重讀（測試、別的分頁改過時用）。
//
// ── 三、11：世界連動與特別日子（都同步、不抓網路；「此刻」＝clock() 那一刻，覆寫點照用；ready() 之後才能叫）──
// G.music()                    今日曲目 { date: 遊戲日期, key: topic_key|null, title: 曲名|null（music.json 的 title；覆寫且不是同一首時 null）,
//                                comp: 作曲家鍵|null, state: match（有樂靈對得上）|fork（報紙到了、沒對上→音叉一線）|wait（還沒抓到）,
//                                source: paper|override|null, pending: 正在抓 }。規則見下「今日曲目」。
// G.sky()                      天象 { date, t, slot, night: 是不是夜,
//                                moon: { age: 月齡天數, phase: new|waxingCrescent|firstQuarter|waxingGibbous|full|waningGibbous|lastQuarter|waningCrescent,
//                                        name: 新月／眉月／上弦月／盈凸月／滿月／虧凸月／下弦月／殘月, lit: 亮的比例 0–1, waxing: 漸盈（亮右邊）,
//                                        new／full／crescent: 照 rules.moon 的判法（world.js 用的同一套） },
//                                minAlt: rules.star.altitude, stars: [{ key: Lyr…, zh, alt: 此刻在台中的高度°, up: 高度夠（≥ minAlt） }], up: [頭頂的星座 key],
//                                astra: [{ id, zh, rarity, star, starZh, up: 牠的星座在頭頂, now: 此刻合牠的時機（再加季節、天氣、生態鏈；不看時辰。2026-12-15 起不合也可能碰上，只是少）, got }]（帶 star 的種）,
//                                moonKin: [{ id, zh, rarity, moon: new|full|crescent, ok: 月相對, now, form: 此刻的形態|null, got }]（帶 moon 的非傳說種：
//                                  滿月大梟、新月黑貓、弦月梟） }。
//                                ※「滿月變大」world.js 沒有這條規則（沒有「滿月時某種變大」的欄位），所以不給；滿月相關只有滿月大梟與滿月鵝（傳說，看 legends()）。
// G.migration()                遷徙日 { date: 遊戲日期, today: 是不是（含 __blMig）, forced: 是 __blMig 造的, next: 下一個遷徙日, days: ["03-20",…] }。
// G.letter()                   這一週的學會委託信 { week, key: "YYYY-週", id: l01…l52, season, text: 信文（照 species.json，不另加字）, goal,
//                                need: 要收幾隻, prog: 收了幾隻, done: 完成了沒, reward: "gold", society: { zh, de, secretaries } }。
//                                prog／need 只給畫面判斷，不印成「2／3」（v0 第 12 節）。完成那一刻＝throwBell 的 fx 裡 letter_done＋gold_got{src:"letter"}。
// G.amber()                    琥珀 { pending: [{ found: 撿到那天, due: 復原那天, days: 還有幾天 }]（送在學會的；world.js 撿到就自動送，沒有「拿在手上」）,
//                                reviveDays, revived: [復原來的個體（圖鑑留著的，舊→新）], today: [今天復原的],
//                                kinds: [{ id, zh, got, count, first: 第一次復原的日期 }]（rarity amber 的每一種） }。
//                                復原成哪一種在復原那天才抽（world.js beginDay：沒收過的優先），之前不知道。
// G.gift()                     傳說寶箱（rules.gift，2026-12-15）：觀測鏡要演的時候才叫（首頁小鏡不叫）。今天（打開那一刻的日曆日，00:30 已算新的一天）
//                                是 rules.gift.days 之一、還沒領過，就直接收一隻傳說（world.js openGift；不經遭遇，個體 via "gift"）、存檔，
//                                回 { date, id, uid: 那一隻個體, isNew, fx }；不是那兩天、今天領過了回 null。
// G.legends()                  傳說與追蹤 [{ id, zh, family, window, windowZh: 窗口說法（windows[].zh）, kind: date|moon|weather, months,
//                                got, count, meets: 遇過幾次（三、11 起算；同一處走開再回來不重算）, traces: 留過幾次蹤跡（畫成一根根羽毛／鱗片）,
//                                nextIdx: 下次見面是第幾格, nextP: 那一格不帶金笛的收服機會（rules.legendary.meetingCatch）,
//                                gold: 手上有金笛（沒有必收：2026-12-11 拿掉 sure）,
//                                open: [今天窗口開的時辰], openNow: 此刻這個時辰窗口開而且此刻天氣也對, spent: 這一片已經現身過（oncePerRun，這一片不再抽）,
//                                next: { date, slots }|null＝今天以後第一個窗口開的日子（日期與月相的窗口才算得出；看天氣的寒流、雷雨、豪雨、梅雨＝null） }]
// G.legendWeek(n)              觀測鏡的傳說便條：今天起 n 天（預設 7）傳說還有機會出沒的時候 [{ id, window, line, tag, days: [{ date, slots }] }]（規則見那一段的註解）。
//
// ── 覆寫點（驗收台用；三、10 的 __blNow／__blWx／__blMoon／__blForce 照舊；設了以後發 bl:clock）──
//   window.__blMusic = "music:xxx"     當今天（遊戲日期）的 topic_key，不抓報紙；只影響之後新抽的動靜（已存的不換）。對不上的鍵＝看音叉一線。
//   window.__blMig = true              今天當遷徙日：還沒打開過的時辰照遷徙日抽（2–4 處、候鳥加權）；已經打開過的時辰不重抽。
//                                      要看「整天都是遷徙日」：__blNow 跳到下一個遷徙日（G.migration().next）也可以。
//   window.__blLetter = { done: true } 下一次收到（任何一隻）就算這週的信達成：letter_done＋金笛照 world.js 給。同一個物件只用一次；
//                                      這週已完成就沒有作用。社長在 iPhone 走一遍：G.letter() 看信 → 設它 → 收一隻 → 完成、拿到金笛。
//   window.__blAmber = { find: true }  下一次遭遇結束（收到或逃走）一定撿到琥珀（送學會、reviveDays 天後復原）。同一個物件只用一次。
//   window.__blAmber = { revive: true } 下一次 look()：學會裡的琥珀現在就復原（look().fx 有 new{via:"amber"}）；學會裡沒有就不用掉、留到有。
//
// ── 一次打開到收服（呼叫範例）──
//   await G.ready();
//   const sc = await G.look();                                  // 畫窗外：sc.wx、sc.slot；動靜＝sc.stirs 裡 status==="wait" 的
//   const s = sc.stirs.find((x) => x.status === "wait");        // 玩家點了這一處（先看 s.trace：蹤跡先行）
//   const m = G.meet(s.uid, { nectar: 1 });                    // 現身、撒一口花蜜；m.item＝預設道具
//   let r;
//   do r = G.throwBell(s.uid, { item: r?.next ?? m.item, timing: 玩家放手時環最亮 });  // 每拋一次：r.shakes 下、r.result
//   while (r.result === "stay");
//   for (const e of r.fx) 播動畫(e);                             // caught → new → form → gold_got → drop…；r.indiv＝收到的那一隻
//   G.dex(s.id).view                                            // "engraving"（收到了，銅版）
//
// ══════════════ 規則（編輯部自訂，寫在這裡；數字從 species.json rules 讀） ══════════════
// 時鐘：台灣時間（UTC+8，不看手機時區）；window.__blNow = { date, minutes } 就用它。遊戲日期照 rules.slots：
//   日出前 30 分（dawnStartMin）以前算前一天的夜，t＝分鐘＋1440（world.js makeCtx 吃得下 >1440 的 t，逐時天氣照 hours[24+h] 取）。
//   日出日落用天氣回應的 daily（台中），沒有就 astro.sunRiseSet。
// 天氣：抓 WX_URL（Open-Meteo，台中；比 brief 多抓一天 past_days=2：過午夜的夜屬於前一天，要那天的「昨天」逐時）；
//   切出遊戲日期的前一天 00:00 起 72 筆給 dayWorld；rainDays3＝今天、明天、後天的 daily weather_code 是雨或雷雨
//   （world.js 檔頭：app 用每日預報），daily 沒有那天才看逐時有沒有雨。快取 rm.bailing.wx = { at: 抓取時刻 ms, for: 遊戲日期, data }。
//   重抓：沒有快取、或已經 60 分鐘（WX_MAX_AGE_MIN）、或遊戲日期換了（for 不同）。抓不到：用最後一份快取（source=stale），
//   5 分鐘內不再試；一份都沒有＝每個整點都用保守天氣（陰、20°C、不下雨；source=offline，offline=true），觀測鏡照樣開。
//   快取缺的整點也補保守天氣（filled 記幾個）。window.__blWx 蓋掉此刻這個整點的類別（只改那一個整點，不會因此多一處「天氣一變」）；
//   window.__blMoon 蓋掉月齡（此刻的 ctx 與看月相的傳說窗口）。不動 assets/wetter.js。
// 動靜（2026-12-15 起，rules.arrive）：每支手機一條來的時鐘，一直照走；打開那一刻只給來了還不到 stayHours（四小時）的，一次最多最新的 6 場。
//   每次打開，把 openNow 這次給的每一隻 drawStir 的結果（種、級別、大小、異色、形態、棲地、脾氣、是不是傳說）、牠來的那一刻（at，絕對分鐘＝日序×1440＋分鐘）
//   與那一刻的 ctx 存進 rm.bailing.save 的 slots（記在打開那個時辰的紀錄裡）；之後只讀存檔，給過的不會再給。
//   級別、種類、異色是哪一種、脾氣哪一句：種子都是裝置＋這一場的 key＋牠來的那一天，ctx 是牠來的那一刻（world.js openNow），跟什麼時候打開、推播有沒有先算無關。
//   遭遇、收服、形態、委託信都用那一隻抽的時候的 ctx（畫的跟收到的是同一個形態）；郵戳用收到那一刻。
//   給出來但沒處理完的（看到沒點、點進去沒拋完先走開）不管換不換時辰都還在，從牠來的那一刻算滿四小時才不再出現（傳說照舊待到那個時辰結束）；
//   收到、逃走的本來就不再出現。存檔只留今天與昨天的時辰紀錄。
//   一次遇見最多拋 rules.catch.maxThrows 次（存在那一隻的紀錄上：走開再回來也接著算），拋完還沒收到牠就走了（傳說照樣留蹤跡）。
//   2026-12-15 前的存檔：上一版留下來的動靜（legacyCarry）第一次打開照舊給完、不設四小時的期限，再接新的時鐘；
//   升級前就給出來的那幾隻（紀錄裡沒有 at）照舊只在那個時辰的紀錄裡出現。
// window.__blForce = { tier, shiny, id? }：只改下一處新抽的動靜（同一個物件只用一次；驗收台要再用就給一個新物件）。
//   有 id 照 id（琥珀種不收）；只有 tier 就從這一刻出得來的那一級抽，沒有就那一級任一種；legendary 走傳說那一套。
// 個體（v0 第 4、7 節）：每次收到（含進化、孵蛋、琥珀）都是一隻個體。每種留「代表」一隻＋最新一隻，其他只記數量；異色全部另外留。
//   代表：第一隻；之後自動換成比較好的（有「巨型／掌心」的勝過沒有的；異色不自動當代表，除非只有異色）；setRep 或取名以後不再自動換。
// 蹤跡先行認不認得：那一種收到過至少一隻就認得（known=true）；之前只看得到痕跡、不知道是誰。
// 生態鏈：species.drawnBy 裡任一種收到過，牠才出得來（world.js dynOk）；follows＝drawnBy，brings＝反查。
// 遭遇的亂數：同一處、第幾次 meet 一個種子（重開 app 重新遭遇＝新的一串）；那天第一次的 beginDay 用（裝置、日期、"begin"）。
// 存檔：rm.bailing.save = { v: SAVE_V, game, created, state: world.js 的 state（整份，三、11／12 的欄位照存）, slots, dex, seq }。
//   讀不出來（JSON 壞、v 不認得、沒有 state）：原字串另存 rm.bailing.save.bad.<台灣時間 YYYYMMDD-HHMMSS>（同內容只存一份），
//   這次當新玩家玩、絕不寫回 rm.bailing.save（status().blocked）。寫不進去（私密模式、滿了）照玩，只是不記（status().saved=false）。
//   每次存檔都更新 rm.bailing.glance = { date, slot, until, waiting, next, rise, set }（brief 的格式；next＝look() 的 next；date＝遊戲日期，until 跟 t 同算法：
//   夜的 until 會 >1440，例如 1798＝隔天 05:58；首頁要比，日曆日期＝date 就用此刻分鐘，＝date 隔天就用分鐘＋1440）。
//   rise／set＝date 那一天台中日出日落（午夜後分鐘，同 riseSet）：首頁小鏡 lens.js 紀錄過期時拿它算時辰（主線 12-08）。
//   這個時辰還沒打開過（沒抽）就不寫，舊的那份過了 until 自然作廢。
// 今日曲目（三、11 接上，拿掉三、10 的 MUSIC_HOLD；編輯部自訂 12-08，窗 4）：
//   哪一天：遊戲日期（rules.slots.nightDate＝夜算傍晚那一天）的報紙古典欄 content/issues/<遊戲日期>/music.json 的 topic_key，
//   world.js musicKeyOf 換成作曲家鍵當 ctx.musicKey。game.js 自己抓（不 import app.js），ready() 與每次 look() 都先踢一下、不等它
//   （不擋畫面第一格；look() 本來就在等天氣，等完時曲子到了就用，沒到就照下面 a）。
//   抓到就存 rm.bailing.music = { "YYYY-MM-DD": { key: topic_key|null, title: 曲名|null, at } }（留最近 3 天；同一天抓到一次就記住，離線重開也用）。
//   抓不到（離線、404、還沒出刊、逾時）不記，5 分鐘內不再試（MUSIC_RETRY_MIN）。那一天 07:30 以前不抓（還沒出刊；晨用不到曲子），
//   免得 404 留在 console。
//   兩種要分清楚：
//   a. 還沒抓到（state "wait"）：夜裡「曲子那一隻」先保留、不消耗——openNow 前把 today.music 暫時標成用過、openNow 後還原，
//      所以這一隻照一般抽、音叉一線也不頂上去；同一晚之後曲子到了、又有新的動靜才由曲子招來。
//   b. 抓到了但沒有種類對得上（musicKeyOf 回 null，或 music.json 沒有 topic_key；state "fork"）：照 world.js 由音叉一線回應（設計，不是錯）。
//   已經存下的動靜不會因為曲子晚到而換隻（動靜照三、10 的規矩：第一次打開就存、之後只讀存檔）。
//   window.__blMusic = "music:xxx"：驗收台的覆寫，設了就當今天（遊戲日期）的 topic_key（不抓網路；曲名有那天快取且同一首才給），
//   照三、10 發 bl:clock 重畫；只影響之後新抽的那一處（已存的不換）。

import * as E from "./world.js";
import * as A from "./astro.js";

export const GAME = "game.js 2026-12-08 v2";
export const SAVE_V = 1;
export const KEYS = { save: "rm.bailing.save", bad: "rm.bailing.save.bad.", device: "rm.bailing.device", wx: "rm.bailing.wx", glance: "rm.bailing.glance", music: "rm.bailing.music" };
export const MUSIC_RETRY_MIN = 5;
const PAPER_MIN = 450; // 07:30 出刊
export const WX_URL = "https://api.open-meteo.com/v1/forecast?latitude=24.1477&longitude=120.6736&hourly=weather_code,temperature_2m,precipitation,precipitation_probability,visibility,cape&daily=sunrise,sunset,weather_code,precipitation_sum&timezone=Asia%2FTaipei&past_days=2&forecast_days=3";
export const WX_MAX_AGE_MIN = 60;
export const NAME_MAX = 12;
const WX_RETRY_MIN = 5;
const WX_TIMEOUT_MS = 8000;
const CATS = ["clear", "cloudy", "fog", "rain", "storm"];
const FORCE_TIERS = ["common", "uncommon", "rare", "legendary"];
const SHINY_ART = { moonwhite: "moon", goldleaf: "gold", blueware: "blue" }; // species.json rules.shiny.kinds → art.js 的異色鍵
const OFF_HOUR = { code: 3, temp: 20, precip: 0, precipProb: 0, visibility: 20000, cape: 0 }; // 保守天氣：陰、20°C（不會觸發寒流、雷雨、霧）
const SPECIES_URL = new URL("./species.json", import.meta.url).href;
const ISSUES_URL = new URL("../../content/issues/", import.meta.url).href; // 報紙：<遊戲日期>/music.json
const MUSIC_KEEP_DAYS = 3;
const PHASES = [["new", "新月"], ["waxingCrescent", "眉月"], ["firstQuarter", "上弦月"], ["waxingGibbous", "盈凸月"],
  ["full", "滿月"], ["waningGibbous", "虧凸月"], ["lastQuarter", "下弦月"], ["waningCrescent", "殘月"]];

// ───────────── 模組狀態 ─────────────
let D = null, W = null, SPD = null, BRINGS = null; // 種類表、prepare 好的、id → 那一筆、生態鏈反查
let loadP = null; // species.json 抓取中（只抓一次）
let dev = null, S = null; // 裝置 id、存檔
let blocked = false, saved = true;
let superseded = false; // 守衛擋下過：別份引擎寫過原鍵，這份不再寫（S 留著給還在跑的呼叫用完），等整頁重載或 reload()
let myRaw = null; // 本份引擎上次讀到或寫入成功的存檔原文（沒存檔＝null）；換版時兩份引擎同開（舊的不帶任何標記），靠原文不同發現別人寫過
let wxMem = null, wxP = null, wxSrc = "offline", wxFailAt = -Infinity;
let muMem = null; const muP = new Map(), muFail = new Map(); // 今日曲目：快取（記憶體）、抓取中（日期 → promise）、上次抓不到的時刻
const live = new Map(); // 進行中的遭遇：uid → { enc, rng, stir, throws }
const onceUsed = new WeakSet(); // __blForce／__blLetter／__blAmber：同一個物件只用一次

// ───────────── 小工具 ─────────────
const pad = (n) => String(n).padStart(2, "0");
const hhmm = (m) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
const numOr = (v, d) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const dayN = (date) => Math.round(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / 864e5);
const copy = (o) => (o == null ? o : JSON.parse(JSON.stringify(o)));
const rainy = (c) => c === "rain" || c === "storm";
function need() { if (!W || !S) throw new Error("game.js：先 await ready()"); }

function ov(k) {
  try { return typeof window !== "undefined" && window ? window[k] : undefined; } catch { return undefined; }
}
function store() {
  try { return typeof localStorage !== "undefined" && localStorage ? localStorage : null; } catch { return null; }
}
function lsGet(k) { const s = store(); if (!s) return null; try { return s.getItem(k); } catch { return null; } }
function lsSet(k, v) { const s = store(); if (!s) return false; try { s.setItem(k, v); return true; } catch { return false; } }
function lsKeys(prefix) {
  const s = store(), out = [];
  if (!s) return out;
  try { for (let i = 0; i < s.length; i++) { const k = s.key(i); if (k && k.startsWith(prefix)) out.push(k); } } catch { /* 讀不到就當沒有 */ }
  return out;
}

// ───────────── 載入 ─────────────
function loadSpecies() {
  if (!loadP) {
    loadP = (async () => {
      if (typeof fetch !== "function") throw new Error("game.js：沒有 fetch，讀不到 species.json");
      const r = await fetch(SPECIES_URL);
      if (!r.ok) throw new Error("game.js：species.json HTTP " + r.status);
      const data = await r.json();
      D = data;
      W = E.prepare(data, { autoEvolve: false }); // app 是長按進化
      SPD = Object.fromEntries(data.species.map((s) => [s.id, s]));
      BRINGS = {};
      for (const s of data.species) for (const x of s.drawnBy || []) (BRINGS[x] ||= []).push(s.id);
    })().catch((e) => { loadP = null; throw e; });
  }
  return loadP;
}

/** 先等它：species.json、prepare、裝置 id、存檔。可以重複呼叫。 */
export async function ready() {
  await loadSpecies();
  if (!S) { dev = deviceId(); S = loadSave(); }
  try { kickMusic(gameClock().date); } catch { /* 曲子抓不到不影響開頁 */ }
  return true;
}

/** 丟掉記憶體裡的存檔、天氣、進行中的遭遇；下一次 ready() 從 localStorage 重讀。種類表不重抓。 */
export function reload() {
  S = null; dev = null; blocked = false; saved = true; myRaw = null; superseded = false; reloadQueued = false;
  wxMem = null; wxP = null; wxSrc = "offline"; wxFailAt = -Infinity;
  muMem = null; muP.clear(); muFail.clear();
  live.clear(); reLeft.clear();
}

function deviceId() {
  const id = lsGet(KEYS.device);
  if (id && /^[\w-]{6,80}$/.test(id)) return id;
  let nid = null;
  try { nid = globalThis.crypto && typeof globalThis.crypto.randomUUID === "function" ? globalThis.crypto.randomUUID() : null; } catch { nid = null; }
  if (!nid) nid = "d" + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
  lsSet(KEYS.device, nid); // 私密模式寫不進去：這一趟用記憶體裡的
  return nid;
}

function freshSave() {
  const gc = gameClock();
  return { v: SAVE_V, game: GAME, created: gc.cal.date, state: E.newState(dayN(gc.date)), slots: {}, dex: {}, seq: 0, lg: {}, house: { party: [] } };
}

function stampTw() {
  const d = new Date(Date.now() + 8 * 3600e3);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}-${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`;
}

function backupBad(raw) {
  for (const k of lsKeys(KEYS.bad)) if (lsGet(k) === raw) return; // 同一份已經備份過
  let k = KEYS.bad + stampTw(), j = 1;
  while (lsGet(k) != null) k = KEYS.bad + stampTw() + "-" + j++;
  lsSet(k, raw);
}

function loadSave() {
  blocked = false; myRaw = null;
  const raw = lsGet(KEYS.save);
  if (raw == null) return freshSave();
  let o = null;
  try { o = JSON.parse(raw); } catch { o = null; }
  if (!o || typeof o !== "object" || Array.isArray(o) || o.v !== SAVE_V || !o.state || typeof o.state !== "object") {
    backupBad(raw);
    blocked = true; // 絕不拿新存檔蓋掉原鍵
    return freshSave();
  }
  myRaw = raw;
  // 補欄位：world.js 之後多的欄位補上預設，原有的（含三、11／12 的蛋、琥珀、委託信、傳說追蹤）照留
  const base = E.newState(numOr(o.state.startN, 0));
  const st = o.state;
  o.state = { ...base, ...st,
    items: { ...base.items, ...(st.items || {}) },
    letter: { ...base.letter, ...(st.letter || {}) },
    legend: { ...base.legend, ...(st.legend || {}) } };
  if (!o.slots || typeof o.slots !== "object") o.slots = {};
  // 2026-12-15 前算好的推播釘子：「天氣一變」那一處的 key 是 `${時辰}:${編號}`，新版是 `${時辰}:w${j}`：換成新版的，免得上線當天同一處給兩次；
  //   舊版已經把那一處給了（時辰紀錄裡有舊 key）的照留舊 key，look() 才認得出已經給過。只換那種舊 key（2026-12-15 W2b 起時鐘給的 key 是 `a${場}.${隻}`、`w${…}.${隻}`，不動）
  if (o.pins && o.pins.slots && typeof o.pins.slots === "object") {
    for (const [sl, p] of Object.entries(o.pins.slots)) {
      const r = o.slots[`${o.pins.date}|${sl}`], given = (k) => !!(r && Array.isArray(r.stirs) && r.stirs.some((y) => y.key === k));
      let j = 0;
      for (const x of (p && Array.isArray(p.recs) ? p.recs : [])) if (x.kind === "weather" && /^[a-z]+:\d+$/.test(String(x.key)) && !given(x.key)) x.key = `${sl}:w${j++}`;
    }
  }
  if (!Array.isArray(o.state.gifts)) o.state.gifts = []; // 2026-12-15 前的存檔：傳說寶箱還沒領過
  if (!o.dex || typeof o.dex !== "object") o.dex = {};
  o.seq = numOr(o.seq, 0);
  if (!o.lg || typeof o.lg !== "object" || Array.isArray(o.lg)) o.lg = {};
  if (!o.house || typeof o.house !== "object" || Array.isArray(o.house)) o.house = { party: [] }; // 三、12
  if (!Array.isArray(o.house.party)) o.house.party = [];
  o.state.party = o.house.party.map((id) => E.partyKey(W, id)).filter(Boolean); // 隨行的專長照隨行的種重算（種類表改過專長也跟著；安撫帶族）
  o.state.moves = E.partyMoves(W, o.house.party); // 隨行絕技也照隨行的種重算（2026-12-16；種類表改了招也跟著）
  if (!o.state.marks || typeof o.state.marks !== "object" || Array.isArray(o.state.marks)) o.state.marks = {}; // 2026-12-16 前的存檔：還沒點過燭
  return o;
}

let reloadQueued = false;
/** 整頁重載一次；使用者正在打字（INPUT／TEXTAREA）就等該欄位 blur 或下一次 hashchange 再重載。 */
function reloadPage() {
  try {
    if (typeof location === "undefined" || !location || typeof location.reload !== "function" || reloadQueued) return;
    reloadQueued = true;
    const el = typeof document !== "undefined" && document ? document.activeElement : null;
    const typing = !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA");
    if (!typing) { location.reload(); return; }
    let done = false;
    const go = () => { if (done) return; done = true; location.reload(); };
    if (typeof el.addEventListener === "function") el.addEventListener("blur", go, { once: true });
    if (typeof window !== "undefined" && window && typeof window.addEventListener === "function") window.addEventListener("hashchange", go, { once: true });
  } catch { /* 不在瀏覽器 */ }
}

function save() {
  if (!S || superseded) return;
  S.at = Date.now();
  if (!blocked) {
    // 存檔守衛：換版時舊頁的舊引擎與新載入的新引擎可能同時在記憶體（兩份各有自己的 S）。寫之前先看原鍵的原文：
    //   不是我上次讀到／寫入的＝別份寫過（舊引擎不帶任何標記，所以比原文），不寫（免得蓋掉）、之後都不寫、整頁重載成一致的新版。
    const cur = lsGet(KEYS.save);
    if (cur !== myRaw) {
      superseded = true;
      reloadPage();
      return;
    }
    const txt = JSON.stringify(S);
    saved = lsSet(KEYS.save, txt);
    if (saved) myRaw = txt; // 寫失敗：myRaw 維持舊值，原鍵沒變，下一次照常比對
  }
  writeGlance();
}

// ───────────── 時鐘 ─────────────
function calNow() {
  const o = ov("__blNow");
  if (o && typeof o === "object" && /^\d{4}-\d{2}-\d{2}$/.test(String(o.date)) && Number.isFinite(+o.minutes)) {
    return { date: o.date, minutes: Math.min(1439, Math.max(0, Math.floor(+o.minutes))), fake: true };
  }
  const d = new Date(Date.now() + 8 * 3600e3);
  return { date: d.toISOString().slice(0, 10), minutes: d.getUTCHours() * 60 + d.getUTCMinutes(), fake: false };
}

function hmOf(s) { const m = /T(\d{2}):(\d{2})/.exec(s || ""); return m ? +m[1] * 60 + +m[2] : null; }

/** 那一天台中的 [日出, 日落]（午夜後分鐘）：天氣回應的 daily 優先，沒有就天文算。 */
function riseSet(date) {
  const dl = wxMem && wxMem.data && wxMem.data.daily;
  if (dl && Array.isArray(dl.time)) {
    const i = dl.time.indexOf(date);
    if (i >= 0) {
      const r = hmOf(dl.sunrise && dl.sunrise[i]), s = hmOf(dl.sunset && dl.sunset[i]);
      if (r != null && s != null && s > r) return [r, s];
    }
  }
  return A.sunRiseSet(date, W.lat, W.lon);
}

function gameClock(cal = calNow()) {
  const [rise] = riseSet(cal.date);
  if (cal.minutes < rise + W.dawnStart) return { date: A.addDays(cal.date, -1), t: cal.minutes + 1440, cal };
  return { date: cal.date, t: cal.minutes, cal };
}

function slotSpan(date, t) {
  const [rise, set] = riseSet(date);
  const b = E.slotBounds(W, rise, set);
  const slot = E.slotOf(b, t);
  const until = slot === "dawn" ? b[1] : slot === "day" ? b[2] : slot === "dusk" ? b[3] : 1440 + riseSet(A.addDays(date, 1))[0] + W.dawnStart;
  return { slot, until: Math.round(until) };
}

/** 此刻（不抓網路）：{ cal, date, t, slot, until }。 */
export function clock() {
  need();
  const gc = gameClock();
  return { cal: { date: gc.cal.date, minutes: gc.cal.minutes }, date: gc.date, t: gc.t, ...slotSpan(gc.date, gc.t) };
}

// ───────────── 天氣 ─────────────
function readWxCache() {
  try {
    const o = JSON.parse(lsGet(KEYS.wx) || "null");
    return o && o.data && o.data.hourly && Array.isArray(o.data.hourly.time) && Array.isArray(o.data.hourly.code) ? o : null;
  } catch { return null; }
}

function trimWx(raw) {
  const h = raw && raw.hourly, d = (raw && raw.daily) || {};
  if (!h || !Array.isArray(h.time) || !h.time.length || !Array.isArray(h.weather_code) || h.weather_code.length !== h.time.length) {
    throw new Error("天氣回應少了 hourly.time／weather_code");
  }
  const col = (a) => (Array.isArray(a) && a.length === h.time.length ? a : h.time.map(() => null));
  return {
    hourly: { time: h.time, code: h.weather_code, temp: col(h.temperature_2m), precip: col(h.precipitation), prob: col(h.precipitation_probability), vis: col(h.visibility), cape: col(h.cape) },
    daily: { time: d.time || [], sunrise: d.sunrise || [], sunset: d.sunset || [], code: d.weather_code || [] },
  };
}

async function fetchWx() {
  if (typeof fetch !== "function") throw new Error("沒有 fetch");
  const ac = typeof AbortController === "function" ? new AbortController() : null;
  const tm = ac ? setTimeout(() => ac.abort(), WX_TIMEOUT_MS) : null;
  try {
    const r = await fetch(WX_URL, ac ? { signal: ac.signal } : undefined);
    if (!r.ok) throw new Error("天氣 HTTP " + r.status);
    return trimWx(await r.json());
  } finally { if (tm) clearTimeout(tm); }
}

async function ensureWx(gd) {
  if (!wxMem) wxMem = readWxCache();
  const now = Date.now();
  const age = wxMem ? now - wxMem.at : Infinity;
  if (wxMem && wxMem.for === gd && age >= 0 && age < WX_MAX_AGE_MIN * 60e3) return (wxSrc = "cache");
  if (now - wxFailAt < WX_RETRY_MIN * 60e3) return (wxSrc = wxMem ? "stale" : "offline");
  if (!wxP) {
    wxP = fetchWx().then(
      (data) => { wxMem = { at: Date.now(), for: gd, data }; lsSet(KEYS.wx, JSON.stringify(wxMem)); return "live"; },
      () => { wxFailAt = Date.now(); return wxMem ? "stale" : "offline"; },
    );
    wxP.then(() => { wxP = null; });
  }
  wxSrc = await wxP;
  return wxSrc;
}

// ───────────── 今日曲目 ─────────────
function readMuCache() {
  try {
    const o = JSON.parse(lsGet(KEYS.music) || "null");
    return o && typeof o === "object" && !Array.isArray(o) ? o : {};
  } catch { return {}; }
}
function muGet(gd) {
  if (!muMem) muMem = readMuCache();
  const e = muMem[gd];
  return e && typeof e === "object" ? e : null;
}
function muOverride() {
  const v = ov("__blMusic");
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

/** 踢一下：遊戲日期 gd 的報紙古典欄還沒抓到、也沒在抓、5 分鐘內沒失敗過，就背景去抓（不等）。回抓取中的 promise 或 null。 */
function kickMusic(gd) {
  if (muOverride() != null || muGet(gd)) return null;
  if (muP.has(gd)) return muP.get(gd);
  const cal = calNow();
  if (cal.date <= gd && cal.minutes < PAPER_MIN) return null; // 報紙 07:30 才出刊：那天的晨（用不到曲子）不去抓，免得 404
  if (typeof fetch !== "function" || Date.now() - (muFail.get(gd) ?? -Infinity) < MUSIC_RETRY_MIN * 60e3) return null;
  const p = (async () => {
    const ac = typeof AbortController === "function" ? new AbortController() : null;
    const tm = ac ? setTimeout(() => ac.abort(), WX_TIMEOUT_MS) : null;
    try {
      const r = await fetch(`${ISSUES_URL}${gd}/music.json`, ac ? { signal: ac.signal } : undefined);
      if (!r.ok) throw new Error("music.json HTTP " + r.status);
      const j = await r.json();
      if (!j || typeof j !== "object" || Array.isArray(j) || (typeof j.date === "string" && j.date !== gd)) throw new Error("music.json 不是那一天的");
      const key = typeof j.topic_key === "string" && j.topic_key.trim() ? j.topic_key.trim() : null;
      const title = typeof j.title === "string" && j.title.trim() ? j.title.trim() : null;
      const all = { ...readMuCache(), ...(muMem || {}), [gd]: { key, title, at: Date.now() } };
      muMem = Object.fromEntries(Object.keys(all).sort().slice(-MUSIC_KEEP_DAYS).map((k) => [k, all[k]]));
      lsSet(KEYS.music, JSON.stringify(muMem));
      muFail.delete(gd);
    } finally { if (tm) clearTimeout(tm); }
  })().catch(() => { muFail.set(gd, Date.now()); }).finally(() => { muP.delete(gd); });
  muP.set(gd, p);
  return p;
}

/** 遊戲日期 gd 的今日曲目（同步、不抓網路）。state：match＝有樂靈對得上、fork＝抓到了但沒對上（音叉一線回應）、wait＝還沒抓到。 */
function musicOf(gd) {
  const o = muOverride();
  const e = muGet(gd);
  const key = o != null ? o : e ? e.key : null;
  const title = e && e.key === key ? e.title || null : null;
  const comp = key ? E.musicKeyOf(W, key) : null;
  const got = o != null || !!e;
  return { date: gd, key, title, comp, state: !got ? "wait" : comp ? "match" : "fork", source: o != null ? "override" : e ? "paper" : null, pending: muP.has(gd) };
}

/** 遊戲日期 gd 的 dayInput（world.js 檔頭的形狀）＋補了幾個整點。 */
function dayInputOf(gd) {
  const data = wxMem && wxMem.data;
  const H = data && data.hourly;
  const at = new Map();
  if (H) H.time.forEach((s, i) => at.set(s, i));
  const hourAt = (date, hh) => { const i = at.get(`${date}T${pad(hh)}:00`); return i == null || !Number.isFinite(H.code[i]) ? null : i; };
  const rec = (i) => ({ code: H.code[i], temp: numOr(H.temp[i], OFF_HOUR.temp), precip: numOr(H.precip[i], 0), visibility: numOr(H.vis[i], null), cape: numOr(H.cape[i], null), precipProb: numOr(H.prob[i], null) });
  const hours = [];
  let filled = 0;
  for (let g = 0; g < 72; g++) {
    const i = H ? hourAt(A.addDays(gd, Math.floor(g / 24) - 1), g % 24) : null;
    if (i == null) { hours.push({ ...OFF_HOUR }); filled++; } else hours.push(rec(i));
  }
  const rainDays3 = [0, 1, 2].map((k) => {
    const date = A.addDays(gd, k);
    const dl = data && data.daily;
    const j = dl && Array.isArray(dl.time) ? dl.time.indexOf(date) : -1;
    if (j >= 0 && Number.isFinite(dl.code[j])) return rainy(E.catOfCode(W, dl.code[j]));
    let any = null;
    if (H) for (let hh = 0; hh < 24; hh++) { const i = hourAt(date, hh); if (i != null) any = !!any || rainy(E.classifyHour(W, rec(i))); }
    return !!any;
  });
  const [rise, set] = riseSet(gd);
  return { inp: { date: gd, n: dayN(gd), rise, set, nextRise: riseSet(A.addDays(gd, 1))[0], hours, rainDays3 }, filled };
}

function moonOv() {
  const v = ov("__blMoon");
  if (v == null || !Number.isFinite(+v)) return null;
  const syn = W.moon.synodicDays;
  return ((+v % syn) + syn) % syn;
}

/** 一天的世界（每次都新算，便宜）；__blMoon 改月相窗口的傳說。 */
function buildDay(gd) {
  const { inp, filled } = dayInputOf(gd);
  const day = E.dayWorld(W, inp);
  if (ov("__blMig") === true) day.mig = true; // 驗收台：今天當遷徙日（只影響還沒打開過的時辰）
  const mo = moonOv();
  if (mo != null) {
    for (const o of W.legends) {
      const w = W.WIN[o.window];
      if (!w || !w.moon) continue;
      day.legendSlots[o.id] = (!w.months || w.months.includes(day.month)) && A.moonIs(w.moon, mo, W.moon) ? E.SLOTS.filter((x) => (w.slot || []).includes(x)) : [];
    }
  }
  return { day, filled };
}

/** 此刻的 ctx：__blWx 蓋掉這個整點的類別、__blMoon 蓋掉月齡；musicKey＝今日曲目的作曲家鍵（look() 才給）。 */
function ctxAt(day, t, musicKey = null) {
  const g = 24 + Math.floor(t / 60);
  const wo = ov("__blWx");
  if (CATS.includes(wo) && g >= 0 && g < day.cat.length) day.cat[g] = wo;
  const ctx = E.makeCtx(W, day, t, { musicKey });
  const mo = moonOv();
  if (mo != null) ctx.moonAge = mo;
  return ctx;
}

function nowMoment() {
  const gc = gameClock();
  const { day, filled } = buildDay(gc.date);
  return { gc, day, ctx: ctxAt(day, gc.t), filled };
}

// ───────────── 動靜 ─────────────
function slotRec(date, slot, t) {
  const k = `${date}|${slot}`;
  return (S.slots[k] ||= { date, slot, at: t, stirs: [] });
}

/** 驗收台的一次性覆寫（__blForce／__blLetter／__blAmber）：同一個物件只用一次；pred 不合就不拿（留給別處）。 */
function takeOnce(name, pred) {
  const f = ov(name);
  if (!f || typeof f !== "object" || onceUsed.has(f) || (pred && !pred(f))) return null;
  onceUsed.add(f);
  return f;
}

function forced(f, r, ctx, rng) {
  let o = typeof f.id === "string" && W.byId[f.id] && W.byId[f.id].rarity !== "amber" ? W.byId[f.id] : null;
  const tier = o ? o.rarity : FORCE_TIERS.includes(f.tier) ? f.tier : r ? r.tier : "common";
  if (!o) {
    if (tier === "legendary") o = rng.choice(W.legends);
    else if (r && r.tier === tier && !r.legend) o = W.byId[r.id];
    else {
      let c = (W.static[`${tier}|${ctx.slot}|${ctx.season}|${ctx.cat}`] || []).filter((x) => E.dynOk(W, S.state, x, ctx));
      if (!c.length) c = W.sp.filter((x) => x.rarity === tier);
      o = rng.choice(c);
    }
  }
  const I = W.R.individual, q = rng.random();
  const size = r ? r.size : q < I.giant ? "giant" : q < I.giant + I.palm ? "palm" : null;
  const habitat = o.habitat.length ? o.habitat[rng.int(o.habitat.length)] : null;
  const shiny = typeof f.shiny === "boolean" ? f.shiny : r ? !!r.shiny : false;
  return { id: o.id, tier: o.rarity, legend: o.rarity === "legendary", music: false, fork: false, shiny, size, habitat, forced: true };
}

/** 抽到的結果補上異色種類、脾氣、形態、那一刻的 ctx（曲子招來的再記是哪一首），成為存檔裡的一處。
 *  s＝openNow 給的那一隻：異色種類與脾氣的種子跟抽籤同一天（s.sd，牠來的那一天）；at＝牠來的那一刻（絕對分鐘，滿四小時就走）；carry＝上一版留下來的。 */
function stirRecord(date, key, i, kind, r, ctx, mu = null, s = null) {
  const o = W.byId[r.id];
  const xr = E.makeRng(E.slotSeed(dev, (s && s.sd) || date, key + ":look"));
  const kinds = Object.keys(W.R.shiny.kinds || {});
  const ki = kinds.length ? xr.int(kinds.length) : 0;
  const tempers = (SPD[o.id] && SPD[o.id].tempers) || [];
  const ti = tempers.length ? xr.int(tempers.length) : 0;
  return {
    key, i, kind, status: "wait", date,
    id: o.id, tier: o.rarity, legend: o.rarity === "legendary",
    shiny: r.shiny ? SHINY_ART[kinds[ki]] || kinds[ki] || "moon" : null,
    size: r.size || null, form: o.forms.length ? E.formOf(W, o, ctx) : null, habitat: r.habitat || null,
    temper: tempers.length ? tempers[ti] : null, music: !!r.music, fork: !!r.fork, forced: !!r.forced,
    tune: r.music && mu ? { key: mu.key, title: mu.title, comp: mu.comp } : null,
    ctx: copy(ctx), tries: 0,
    ...(s && Number.isFinite(s.abs) ? { at: s.abs } : {}), ...(s && s.carry ? { carry: true } : {}),
    ...(Array.isArray(r.moves) && r.moves.length ? { moves: r.moves.map(copy) } : {}), // 抽種時發動的絕技（遇見時寫那一行）
    ...(r.stay > 0 ? { stay: r.stay } : {}), // 夜之后星蛾：這一處多待幾分鐘（alive／leaveAt）
  };
}

/** __blMoon 也蓋掉牠來的那一刻的月齡（驗收台）。 */
function moonCtx(c) {
  const mo = moonOv();
  if (c && mo != null) c.moonAge = mo;
  return c;
}

function drawOne(day, ctx0, s, kind, mu) {
  // 種、形態、遭遇、委託信都照牠來的那一刻（openNow、legacyCarry 給的 s.ctx），郵戳照收到那一刻
  const ctx = s.ctx ? moonCtx(s.ctx) : ctx0;
  const rng = E.makeRng(E.stirSeed(dev, day, s)); // 裝置＋這一場＋牠來的那一天（推播偷看同一個，跟哪個時辰打開無關）
  let r = E.drawStir(W, S.state, ctx, rng, s, E.makeRng(E.moveSeed(dev, day, s))); // 抽種時的絕技另起一串（沒帶招的人照舊）
  const f = takeOnce("__blForce");
  if (f) r = forced(f, r, ctx, rng);
  if (!r) return { key: s.key, i: s.i, kind, status: "none", date: day.date };
  return stirRecord(day.date, s.key, s.i, kind, r, r.ctx || ctx, mu, s); // r.ctx＝傳說改過的此刻（雨、夜、春、曲子），那一處照它記
}

// 傳說那一處的 key 不帶時辰（2026-12-15）：一天最多擲中一次，推播偷看與真的打開不在同一個時辰也認得出是同一處。
// w＝openNow 的 legendWhen[id]（{ at, until, by?, mv? }）：記在紀錄上，待到 until（那個時辰結束）；by＝隨行的「追蹤傳說」替你找來的
function drawLegend(day, ctx, id, w = null) {
  const r = E.legendStir(W, id, E.makeRng(E.slotSeed(dev, day.date, `legend-size:${id}`)));
  const x = stirRecord(day.date, `legend:${id}`, -1, "legend", r, ctx);
  if (w && Number.isFinite(w.at)) x.at = w.at;
  if (w && Number.isFinite(w.until)) x.until = w.until;
  if (w && w.by && w.mv) x.moves = [{ by: w.by, key: w.mv }];
  return x;
}

/** 這一處此刻（絕對分鐘 T）還在不在（還沒處理、也還沒走）。傳說待到 until；有 at 的從牠來的那一刻算滿 rules.arrive.stayHours 就走；
 *  上一版留下來的（carry）不設期限；升級前就給出來的（沒有 at）照舊只在給出來的那個時辰紀錄裡（inCur＝牠在此刻這個時辰的紀錄）。 */
function alive(x, T, inCur) {
  if (x.status !== "wait") return false;
  if (x.legend && Number.isFinite(x.until)) return T < x.until;
  if (Number.isFinite(x.at)) return T < x.at + W.arr.stay + (x.stay > 0 ? x.stay : 0);
  return !!x.carry || inCur;
}
/** 這一處還在的話，哪一刻走（絕對分鐘）；不設期限的回 null。 */
const leaveAt = (x) => (x.legend && Number.isFinite(x.until) ? x.until : Number.isFinite(x.at) ? x.at + W.arr.stay + (x.stay > 0 ? x.stay : 0) : null);
const absNow = (gc) => dayN(gc.date) * 1440 + gc.t;

/** dayOf(日序) → 那一天的世界（world.js openNow 看天氣一變、遷徙日、沒打開的日子的傳說）；一次打開裡同一天只算一次。 */
function dayOfFn(day) {
  const m = new Map([[day.n, day]]);
  return (n) => { if (!m.has(n)) m.set(n, buildDay(dateOfN(n)).day); return m.get(n); };
}

function traceOf(id) {
  const t = (SPD[id] && SPD[id].trace) || null;
  return t ? { kind: t.kind, text: t.text, known: (S.state.count[id] || 0) > 0 } : null;
}

function stirView(x) {
  return {
    uid: `${x.date}|${x.key}`, key: x.key, kind: x.kind, status: x.status,
    id: x.id, tier: x.tier, legend: x.legend, shiny: x.shiny, size: x.size, form: x.form, habitat: x.habitat, temper: x.temper,
    music: x.music, fork: x.fork, forced: x.forced, tune: x.tune ? copy(x.tune) : null,
    isNew: S.state.got[x.id] === undefined, seen: S.state.seen[x.id] !== undefined || S.state.got[x.id] !== undefined, trace: traceOf(x.id),
  };
}

const shown = (x) => x.status === "wait" || x.status === "caught" || x.status === "fled";

function prune(gd) {
  const keep = A.addDays(gd, -1);
  for (const k of Object.keys(S.slots)) if (k.slice(0, 10) < keep) delete S.slots[k];
}

/** 打開一次（見檔頭）。 */
export async function look() {
  await ready();
  const cal = calNow();
  const gd0 = gameClock(cal).date;
  kickMusic(gd0); // 不等：天氣等完時到了就用
  await ensureWx(gd0);
  const gc = gameClock(cal); // 天氣到了以後日出可能改成 daily 的，重算一次
  if (gc.date !== gd0) kickMusic(gc.date);
  const { day, filled } = buildDay(gc.date);
  const mu = musicOf(day.date);
  const ctx = ctxAt(day, gc.t, mu.comp);
  const st = S.state;
  const fx = [];
  const before = snap();
  let gotMore = false;
  const carry = E.legacyCarry(W, st, day, ctx, dev); // 2026-12-15 前的存檔：上一版留下來的動靜，第一次打開照舊給完（要在 beginDay 換掉 today 之前）
  if (!st.today || st.today.date !== day.date) {
    E.beginDay(W, st, day, ctx, E.makeRng(E.slotSeed(dev, day.date, "begin")), fx);
    E.dawnGift(W, st, E.makeRng(E.slotSeed(dev, day.date, "dawnGift")), fx, day.n); // 三博士星駝：自己的種子（沒帶的人一個數都不多取）
    gotMore = true;
  }
  if (st.amber.length && takeOnce("__blAmber", (f) => f.revive === true)) { reviveAmberNow(day, ctx, fx); gotMore = true; }
  if (gotMore) collect(before, fx, null, ctx, gc);
  // 曲子還沒抓到：這一晚「曲子那一隻」先保留（openNow 不標、也不讓音叉一線頂上去），之後抓到了、有新的動靜才用
  const hold = mu.state === "wait" && !st.today.music;
  if (hold) st.today.music = true;
  const o = E.openNow(W, st, day, ctx, dev, dayOfFn(day));
  if (hold) st.today.music = false;
  const rec = slotRec(day.date, o.slot, gc.t);
  const T = day.n * 1440 + gc.t;
  const had = (key) => hadKey(day.date, key);
  // 稀有現身推播（三、13）：推過的那一隻照推的時候抽的（種子與牠來的那一刻都一樣，只防預報、收藏在這之間變了）；
  //   夜裡看到的第一隻（曲子招來的那一隻看打開那一刻）照這次抽，推播偷看不替牠定種類
  const pinned = (key) => pinRec(day.date, key);
  for (const s of [...carry, ...o.stirs]) {
    if (had(s.key)) continue;
    const p = s.music ? null : pinned(s.key);
    rec.stirs.push(p ? copy(p) : drawOne(day, ctx, s, s.kind, mu));
  }
  for (const id of o.legends) {
    if (legendToday(day.date, id)) continue;
    const p = pinned(`legend:${id}`);
    rec.stirs.push(p ? copy(p) : drawLegend(day, ctx, id, o.legendWhen[id]));
  }
  const pin = pinOf(day.date, o.slot);
  if (pin) { // 推過的那個時辰打開：推的時候有、這次卻沒給的（預報改了：天氣一變那一場沒了、傳說的窗口沒了），只要牠已經來了、還沒走就照給，推了點開才一定是牠。
    //          時鐘的場跟預報無關（這次沒給＝還沒來、已經走了、或超過 6 場算走掉了），不補；還沒來的不提早給
    const left = new Set(o.left || []);
    for (const x of pin.recs) {
      if (had(x.key) || (x.legend && legendToday(day.date, x.id))) continue;
      if (!x.legend && (x.kind !== "weather" || left.has(String(x.key).replace(/\.\d+$/, "")))) continue;
      if (!(Number.isFinite(x.at) && x.at <= T && alive(x, T, false))) continue;
      rec.stirs.push(copy(x));
      if (x.legend) { st.legend.hit[x.id] = true; st.legend.pend = (st.legend.pend || []).filter((y) => y.id !== x.id); } // 這一片算現身過了，擲中的那一筆不再給
    }
  }
  prune(day.date);
  // 畫面上的：這個時辰的紀錄（收到、逃走的，與還在的）在前，再來是別的時辰給出來、還在的
  const list = rec.stirs.filter((x) => shown(x) && (x.status !== "wait" || alive(x, T, true)));
  for (const r of Object.values(S.slots)) if (r !== rec) for (const x of r.stirs) if (alive(x, T, false)) list.push(x);
  let nx = o.next; // 下一個可能有變化的時刻：觀測鏡、首頁小鏡過了這一刻再看一次（多一處來、或哪一隻滿四小時走了）
  for (const x of list) { const e = x.status === "wait" ? leaveAt(x) : null; if (e != null && e > T && (nx == null || e - day.n * 1440 < nx)) nx = e - day.n * 1440; }
  rec.next = nx;
  synth(before, fx);
  save();
  const sp = slotSpan(day.date, gc.t);
  const g = 24 + Math.floor(gc.t / 60);
  const stirs = list.map(stirView);
  return {
    date: day.date, t: gc.t, slot: sp.slot, until: sp.until, cal: { date: cal.date, minutes: cal.minutes },
    wx: { cat: ctx.cat, temp: ctx.temp, code: day.hours[g] ? day.hours[g].code : null, rise: day.rise, set: day.set, moonAge: ctx.moonAge,
      source: wxSrc, offline: filled >= 72, filled },
    stirs, waiting: stirs.filter((x) => x.status === "wait").length, next: rec.next ?? null, items: items(), fx,
    music: musicOf(day.date), mig: !!day.mig,
  };
}

// ───────────── 稀有現身推播（三、13，編輯部自訂；社長 12-05 23:4x 留「稀有現身推播」） ─────────────
// 存檔、裝置 id 都只在手機上，iPhone 也不在背景跑：所以 app 每次打開（任何一頁，app.js 呼叫 notify.js tellBailing），
// 手機先替今天還沒打開過的時辰「偷看」推播那一刻（world.js pushTick）打開會遇到什麼——跟 look() 同一套：存檔副本、beginDay、openNow（來的時鐘
// 走到那一刻）、drawStir——有稀有（抽到的種是稀有）或傳說，就把那一刻登記到後院 Worker（只送時刻，不送種名）。
// 半小時接力到那一格才由 scripts/push.py bailing 推出去。一隻的級別與種類只看裝置＋這一場＋牠來的那一刻（world.js openNow），所以一隻只抽一次（peekOne），
// 在哪個時辰偷看都一樣，也等於真的打開會抽到的（2026-12-15 審查：之前每個時辰各抽一次、有稀有就釘，訂了推播的手機稀有變多）。
// 偷看的結果照「那一隻」（key＝第幾場第幾隻）釘進存檔 S.pins：之後不管在哪個時辰把那一隻給出來，都是推的時候那一隻（預報改了也一樣）；
// 推的時候在、這次預報改了沒給的（天氣一變那一場、傳說），在推的那個時辰打開照給（look()）。牠一樣只待四小時，太晚才開就走了。
// 同一隻只推一次：前面的時辰釘過的，後面的時辰不再算。
// 在那個時辰自己先打開過，或釘的那幾隻都已經給出來了（早一點自己開了），下次登記就不再列（推播只給沒開的時辰）。
// 限制：那一天一次都沒打開 app，就沒有人替那一天算，那天不會有推播。
const pinOf = (date, slot) => (S && S.pins && S.pins.date === date && S.pins.slots && S.pins.slots[slot]) || null;
/** 今天釘過的那一隻（任何時辰的釘子；照 key 找）。 */
function pinRec(date, key) {
  if (!S || !S.pins || S.pins.date !== date || !S.pins.slots) return null;
  for (const p of Object.values(S.pins.slots)) { const x = p && Array.isArray(p.recs) ? p.recs.find((y) => y.key === key) : null; if (x) return x; }
  return null;
}
/** 這隻傳說今天（遊戲日期）已經給出來過沒（一天最多擲中一次；舊版釘子的傳說 key 帶時辰，照 id 比）。 */
const legendToday = (date, id) => Object.values(S.slots).some((r) => r.date === date && r.stirs.some((x) => x.legend && x.id === id));
// 同一處已經存過沒：今天、昨天的時辰紀錄都看（推播的釘子可能已經把那一處提早放進去了，甚至是昨天放的：當天沒再開、隔天才走到那一場）。
//   新版的 key（a${場}.${隻}、w${日序}.${分鐘}.${隻}）一支手機只會出現一次，不管日期直接比；上一版的 key 照「哪一天、哪一處」比
//   （`${時辰}:${i}` 補上那筆紀錄的日期；上一版昨天留下來的帶昨天的日期，`${日期}:${時辰}:${i}`）。
const keyId = (date, key) => (/^[aw]\d+\./.test(key) || /^\d{4}-\d\d-\d\d:/.test(key) ? key : `${date}:${key}`);
const hadKey = (date, key) => { const id = keyId(date, key); return Object.values(S.slots).some((r) => r.stirs.some((x) => keyId(r.date, x.key) === id)); };

/** 替今天還沒打開過的時辰算推播：回 { date, at: [{ m: "HHMM", slot, legend }] }（at 照時刻排）；沒玩過（沒存檔）、存檔讀不出來回 null。
 *  就地寫 S.pins 並存檔（已經打開過的時辰，舊的釘子照留）。存檔還沒有來的時鐘（新版第一次）：時鐘從這一刻起算、記進真的存檔，偷看才跟之後真的打開一樣。 */
export async function pushPlan() {
  if (lsGet(KEYS.save) == null) return null; // 沒玩過的人不替他建存檔
  await ready();
  if (blocked) return null;
  const cal = calNow();
  const gd0 = gameClock(cal).date;
  kickMusic(gd0);
  await ensureWx(gd0);
  const gc = gameClock(cal);
  const { day } = buildDay(gc.date);
  const mu = musicOf(day.date);
  const dayOf = dayOfFn(day);
  if (!S.state.arrive) E.arriveInit(W, S.state, day.n * 1440 + gc.t, dev, dayOf);
  const base = E.cloneState(S.state);
  if (!base.today || base.today.date !== day.date) {
    E.beginDay(W, base, day, ctxAt(day, gc.t, mu.comp), E.makeRng(E.slotSeed(dev, day.date, "begin")), null);
  }
  const old = S.pins && S.pins.date === day.date ? S.pins.slots || {} : {};
  const slots = {}, at = [], claimed = new Set();
  const drawn = new Map(); // 一隻只抽一次（key → 存檔紀錄｜null）：種子與 ctx 都是牠來的那一刻，在哪個時辰偷看都一樣
  for (const p of Object.values(old)) for (const x of (p && p.recs) || []) claimed.add(x.legend ? `legend:${x.id}` : x.key);
  const soon = (t) => t > gc.t + 1; // 這一格的接力還沒跑過（過了的格不再登記）
  const gone = (x) => (x.legend ? legendToday(day.date, x.id) : hadKey(day.date, x.key)); // 釘的那一隻已經給出來了
  for (const sl of E.SLOTS) {
    // 已經釘過的時辰原樣留著（推的那一刻、那一隻都不重看）：預報改了、這一格過了也一樣，推了點開才一定是那一隻、一個時辰最多一則
    if (old[sl]) {
      slots[sl] = old[sl];
      if (!base.today.done[sl] && soon(old[sl].t) && !old[sl].recs.every(gone)) at.push({ m: pad(Math.floor(old[sl].t / 60)) + pad(old[sl].t % 60), slot: sl, legend: old[sl].recs.some((x) => x.legend) });
      continue;
    }
    if (base.today.done[sl]) continue;
    const t = E.pushTick(W, day, dev, sl); // 這一天這個時辰固定一格（不隨現在幾點換）；已經過了就不排
    if (t == null || !soon(t)) continue;
    const ctx = ctxAt(day, t, mu.comp);
    const o = E.openNow(W, E.cloneState(base), day, ctx, dev, dayOf); // 推的那一刻還在的有哪幾隻（來了還不到四小時）
    const recs = [];
    for (const s of o.stirs) {
      if (claimed.has(s.key) || hadKey(day.date, s.key)) continue; // 前面的時辰已經為牠推過、或已經給出來了
      if (!drawn.has(s.key)) drawn.set(s.key, peekOne(day, base, s, mu));
      const x = drawn.get(s.key);
      if (x && x.tier === "rare") recs.push(x);
    }
    for (const id of o.legends) if (!claimed.has(`legend:${id}`) && !legendToday(day.date, id)) recs.push(drawLegend(day, ctx, id, o.legendWhen[id]));
    if (!recs.length) continue;
    for (const x of recs) claimed.add(x.legend ? `legend:${x.id}` : x.key);
    slots[sl] = { t, recs };
    at.push({ m: pad(Math.floor(t / 60)) + pad(t % 60), slot: sl, legend: recs.some((x) => x.legend) });
  }
  S.pins = { date: day.date, slots };
  save();
  return { date: day.date, at };
}

/** 推播偷看抽一隻：跟 look() 的 drawOne 同一個種子、同一個 ctx（牠來的那一刻）、同一份收藏，所以抽到的＝真的打開會抽到的。
 *  不替曲子那一隻定種類（music 一律當 false；真的打開時夜裡看到的第一隻照那一刻抽，look() 不用這份），級別照樣一樣。 */
function peekOne(day, st, s, mu) {
  const ctx = moonCtx(s.ctx);
  const r = E.drawStir(W, st, ctx, E.makeRng(E.stirSeed(dev, day, s)), { ...s, music: false }, E.makeRng(E.moveSeed(dev, day, s)));
  return r ? stirRecord(day.date, s.key, s.i, s.kind, r, r.ctx || ctx, mu, s) : null; // 傳說改過的此刻照存（跟 drawOne 一樣）
}

/** 驗收台「琥珀馬上復原」：送在學會的每一塊現在就復原。挑法照 world.js beginDay 的琥珀那一段（pickAmber：沒收過的加權、obtain via amber）。 */
function reviveAmberNow(day, ctx, fx) {
  const st = S.state;
  const rng = E.makeRng(E.slotSeed(dev, day.date, `amber-now:${S.seq || 0}`));
  const n = st.amber.splice(0).length;
  for (let k = 0; k < n; k++) E.obtain(W, st, E.pickAmber(W, st, rng), "amber", ctx, rng, fx, day.n);
}

function writeGlance() {
  if (!S || !W) return;
  const gc = gameClock();
  const sp = slotSpan(gc.date, gc.t);
  const rec = S.slots[`${gc.date}|${sp.slot}`];
  if (!rec) return; // 這個時辰還沒打開過：不知道
  const T = absNow(gc);
  let waiting = 0; // 此刻還在的（不管哪個時辰給出來的，來了還不到四小時）
  for (const r of Object.values(S.slots)) for (const x of r.stirs) if (alive(x, T, r === rec)) waiting++;
  const [rise, set] = riseSet(gc.date);
  lsSet(KEYS.glance, JSON.stringify({ date: gc.date, slot: sp.slot, until: sp.until, waiting, next: rec.next ?? null, rise: Math.round(rise), set: Math.round(set) }));
}

// ───────────── 個體與事件 ─────────────
function snap() {
  const st = S.state;
  return { count: { ...st.count }, drops: { ...st.drops }, items: { ...st.items } };
}

function score(ind) { return ind && ind.size ? 1 : 0; }

function findInd(e, uid) {
  if (!uid) return null;
  return e.keep.find((x) => x.uid === uid) || e.shiny.find((x) => x.uid === uid) || null;
}

function dexAdd(ind) {
  const e = (S.dex[ind.id] ||= { rep: null, keep: [], shiny: [], picked: false });
  if (ind.shiny) { e.shiny.push(ind); if (!e.rep) e.rep = ind.uid; return; }
  const cur = findInd(e, e.rep);
  const curNormal = cur && !cur.shiny ? cur : null;
  const best = curNormal || e.keep.reduce((a, b) => (!a || score(b) > score(a) ? b : a), null);
  e.keep = best ? [best, ind] : [ind];
  if (!cur) e.rep = ind.uid;
  else if (!e.picked && (cur.shiny || score(ind) > score(cur))) e.rep = ind.uid;
}

function makeIndiv(id, via, stir, ctx, gc) {
  S.seq = (S.seq || 0) + 1;
  const uid = "i" + S.seq;
  const o = W.byId[id];
  const now = nowWx(gc);
  let temper = stir ? stir.temper : null;
  if (!stir) {
    const tempers = (SPD[id] && SPD[id].tempers) || [];
    if (tempers.length) temper = tempers[E.makeRng(E.slotSeed(dev, gc.date, "temper:" + uid)).int(tempers.length)];
  }
  return {
    uid, id, via, date: gc.cal.date, hm: hhmm(gc.cal.minutes), wx: now.cat, temp: now.temp, gd: gc.date,
    size: stir ? stir.size : null, shiny: stir ? stir.shiny : null,
    form: stir ? stir.form : o.forms.length ? E.formOf(W, o, ctx) : null, temper,
  };
}

/** 此刻（收到那一刻）台中的天氣類別與氣溫：用記憶體裡的天氣（不抓網路）。 */
function nowWx(gc) {
  const { day } = buildDay(gc.date);
  const c = ctxAt(day, gc.t);
  return { cat: c.cat, temp: c.temp };
}

/** count 變多的每一隻都做成個體；來源照 fx 的順序（caught→catch、hatch→hatch、evolve→evolve、gift→gift、其餘→amber）。 */
function collect(before, fx, catchStir, ctx, gc) {
  const st = S.state;
  const src = [];
  for (const e of fx) {
    if (e.t === "caught") src.push({ id: e.id, via: "catch", e });
    else if (e.t === "hatch") src.push({ id: e.id, via: "hatch", e });
    else if (e.t === "evolve") src.push({ id: e.to, via: "evolve", e });
    else if (e.t === "gift") src.push({ id: e.id, via: "gift", e });
    else if (e.t === "pack") src.push({ id: e.id, via: "pack", e }); // 絕技「一窩小狼」：同伴跟來的那一隻
  }
  const made = [];
  for (const id of Object.keys(st.count)) {
    let d = (st.count[id] || 0) - (before.count[id] || 0);
    for (const s of src) {
      if (d <= 0) break;
      if (s.id !== id || s.used) continue;
      s.used = true;
      const ind = makeIndiv(id, s.via, s.via === "catch" ? catchStir : null, ctx, gc);
      dexAdd(ind);
      made.push(ind);
      if (s.via === "catch") s.e.indiv = copy(ind);
      else s.e.uid = ind.uid;
      d--;
    }
    while (d-- > 0) { const ind = makeIndiv(id, "amber", null, ctx, gc); dexAdd(ind); made.push(ind); }
  }
  return made;
}

/** 補 world.js 沒推的事件：靈露、花蜜、碎片。 */
function synth(before, fx) {
  const st = S.state;
  for (const ln of Object.keys(st.drops)) {
    const n = st.drops[ln] || 0;
    if (n > (before.drops[ln] || 0)) {
      const L = W.lines[ln] || [];
      const ready = E.evolveReady(W, st, ln);
      const from = ready ? L[L.findIndex((x) => x.id === ready) - 1] : nextEvolver(ln);
      fx.push({ t: "drop", g: true, line: ln, id: from ? from.id : null, n, need: from && from.evolve ? from.evolve.drops : null, ready });
    }
  }
  const dn = (st.items.nectar || 0) - (before.items.nectar || 0);
  if (dn > 0) fx.push({ t: "nectar_got", g: true, n: dn });
  const made = fx.filter((e) => e.t === "silver_made").length;
  const ds = (st.items.shards || 0) - (before.items.shards || 0) + made * W.R.silverRing.shards;
  if (ds > 0) fx.push({ t: "shard_got", g: true, n: ds });
}

/** 這條線下一個要進化的那一階（還沒到滴數也算）：有第二階沒第三階→第二階；有第一階沒第二階→第一階。 */
function nextEvolver(ln) {
  const L = W.lines[ln];
  if (!L) return null;
  const has = (o) => o && S.state.got[o.id] !== undefined;
  if (L[2] && has(L[1]) && !has(L[2])) return L[1];
  if (has(L[0]) && !has(L[1])) return L[0];
  return null;
}

// ───────────── 遭遇 ─────────────
function findStir(uid, withRec = false) {
  if (typeof uid !== "string") return null;
  const date = uid.slice(0, 10), key = uid.slice(11);
  for (const rec of Object.values(S.slots)) {
    if (rec.date !== date) continue;
    const x = rec.stirs.find((y) => y.key === key);
    if (x) return withRec ? { x, rec } : x;
  }
  return null;
}

/** 開始遭遇（見檔頭）。遭遇一開始就算數：進行中的遭遇撒了花蜜，meet.js 先 leave 再 meet 重開同一次（commitNectar），
 *  這一對（leave 後 1 分鐘內同一處的 meet）不再看「走了沒」，免得剛好跨過走的那一刻（待四小時、傳說 until）把遭遇弄斷；只有還沒開始的動靜才看。 */
export function meet(uid, { nectar = 0 } = {}) {
  need();
  const f = findStir(uid, true), stir = f && f.x;
  if (!stir || stir.status !== "wait") return null;
  const gc = gameClock();
  // 寬限只給撒花蜜那一次（meet.js commitNectar 一次遭遇只做一次、花蜜照扣）：不撒花蜜的 leave→meet 照看走了沒，免得一直續（第三輪審查）
  const resumed = nectar > 0 && reLeft.has(uid) && Math.abs(absNow(gc) - reLeft.get(uid)) <= 1;
  reLeft.delete(uid);
  if (!resumed && !alive(stir, absNow(gc), f.rec === S.slots[`${gc.date}|${slotSpan(gc.date, gc.t).slot}`])) return null; // 來了滿四小時，已經走了
  stir.tries = (stir.tries || 0) + 1;
  if (stir.legend && stir.tries === 1) S.lg[stir.id] = (S.lg[stir.id] || 0) + 1; // 傳說遇過幾次（同一處走開再回來不重算）
  const fx = [];
  const mr = E.makeRng(E.slotSeed(dev, stir.date, `${stir.key}:move`)); // 絕技：這一處固定一串（走開再回來、撒花蜜重開都同一個結果）
  // 遇見時的絕技：這一處第一次遇見擲一次、記在紀錄上（stir.boosts），之後照記下的重播（換隨行、走開再回來都刷不了）
  const enc = E.startEncounter(W, S.state, { id: stir.id, shiny: !!stir.shiny, size: stir.size, music: !!stir.music }, stir.ctx,
    { nectar: Math.max(0, Math.floor(+nectar) || 0), mr, ...(Array.isArray(stir.boosts) ? { boosts: stir.boosts } : {}) }, fx);
  if (!Array.isArray(stir.boosts)) stir.boosts = (enc.boosts || []).map(copy);
  stir.bonus = enc.bonusT || 0; // 遇見時擲中的「多一拋」（照記下的，每次 meet 都一樣；直接記，不累加）
  const rng = E.makeRng(E.slotSeed(dev, stir.date, `${stir.key}:enc:${stir.tries}`));
  live.set(uid, { enc, rng, stir, throws: 0 });
  sayMoves(fx);
  // 三博士星駝那一行：那一天第一次打開時送的，寫在當天第一場遭遇（只寫一次）
  const st0 = S.state.today, news = st0 && Array.isArray(st0.news) && !st0.newsSaid ? st0.news.map((x) => ({ t: "move", key: x.key, by: x.by, id: stir.id })) : [];
  if (news.length) st0.newsSaid = true;
  save();
  return {
    uid, id: stir.id, tier: stir.tier, legend: stir.legend, isNew: enc.isNew, shiny: stir.shiny, size: stir.size, form: stir.form,
    music: !!stir.music, fork: !!stir.fork, tune: stir.tune ? copy(stir.tune) : null,
    nectar: enc.nectar, meetIdx: enc.meetIdx, last: enc.last, item: E.pickItem(W, S.state, enc), items: items(), fx,
    moves: [...sayMoves(news), ...sayMoves((stir.moves || []).map((x) => ({ t: "move", key: x.key, by: x.by, id: stir.id }))), ...fx.filter((e) => e.t === "move")],
  };
}

// ───────────── 隨行絕技的那一行（2026-12-16）─────────────
// fx 的 move 補上 kind 與 say：{名}＝帶招的那一隻（取了名用名字，沒取用種名），{to}＝躍龍門變成的那一種；萬靈燭光用掉時（back）寫 sayBack。
// 種類表拿掉了的招沒有字（say 空的），畫面就不寫。回同一個陣列裡的 move。
function sayMoves(fx) {
  const out = [];
  for (const e of fx || []) {
    if (!e || e.t !== "move") continue;
    const d = W.moves && W.moves[e.key];
    e.kind = e.as || (d ? d.kind : null); // 火舌替別隻再擲的那一行（as）照被幫的那一招歸類（遭遇頁決定什麼時候寫）
    const tpl = d ? (e.back && d.sayBack ? d.sayBack : d.say) || "" : "";
    e.say = tpl.replace(/\{名\}/g, mateName(e.by)).replace(/\{to\}/g, e.to && SPD[e.to] ? SPD[e.to].zh : "");
    out.push(e);
  }
  return out;
}
function mateName(id) {
  const e = S.dex && S.dex[id];
  const rep = e ? findInd(e, e.rep) || (e.keep || [])[0] || (e.shiny || [])[0] : null;
  return (rep && rep.name) || (SPD[id] && SPD[id].zh) || "夥伴";
}
/** 這一種隨行時帶的專長（圖鑑用；2026-12-16 晚起一種一個，species.json 牠自己的 move）：{ key, zh, desc, legend: 傳說 } 或 null。 */
export function moveOf(id) {
  need();
  const o = W.byId[id], d = o && o.move ? W.moves[o.move.key] : null;
  return d ? { key: d.key, zh: d.zh || "", desc: d.desc || "", legend: !!d.legend } : null;
}

/** 進行中的遭遇此刻預設拿哪一樣。 */
export function suggestItem(uid) {
  need();
  const h = live.get(uid);
  return h ? E.pickItem(W, S.state, h.enc) : null;
}

/** 走開：不拋了，牠留著。 */
const reLeft = new Map(); // uid → leave 那一刻的絕對分鐘（進行中、還沒拋的遭遇才記；給 meet 認「同一次遭遇重開」）
export function leave(uid) {
  if (live.has(uid) && live.get(uid).throws === 0) { need(); reLeft.set(uid, absNow(gameClock())); }
  live.delete(uid);
}

/** 這一處最多拋幾次：rules.catch.maxThrows＋遇見時擲中的多一拋（bonus）＋火鳥的羽毛（feather）。 */
function maxOf(stir) { return W.maxThrows + (stir.bonus || 0) + (stir.feather ? 1 : 0); }

/** 拋一次（見檔頭）。 */
export function throwBell(uid, { item, timing = false } = {}) {
  need();
  const h = live.get(uid);
  if (!h) return null;
  const { enc, rng, stir } = h;
  const st = S.state;
  let used = item || E.pickItem(W, st, enc);
  if (!["bronze", "silver", "gold"].includes(used)) used = "bronze";
  if (used !== "bronze" && !(st.items[used] > 0)) used = "bronze";
  const tm = !!timing || !!enc.autoT; // 獵戶流星豹：這一場每一拋都算抓準時機
  const roll = E.makeRng(rng.state()).random(); // throwOnce 判收服用的下一個亂數（只為了算掙脫在第幾下）
  const before = snap();
  const fx = [];
  const n0 = stir.thrown || 0, cap = maxOf(stir);
  // 絕技：第幾拋一個種子。用只增不減的 stir.mt（謝幕把拋數歸零、金雞不算那一拋，都不重用同一個種子）；舊的進行中那一處從拋數接著
  const mi = Number.isFinite(stir.mt) ? stir.mt : n0;
  stir.mt = mi + 1;
  const mr = E.makeRng(E.slotSeed(dev, stir.date, `${stir.key}:move:t${mi}`));
  const fk = stir.featherKey, fd = fk && W.moves ? W.moves[fk] : null; // 火鳥的羽毛多給的那一拋：不耗道具、另乘 catch（用一次）
  if (fk) stir.featherKey = null;
  const res0 = E.throwOnce(W, st, enc, { item: used, timing: tm, mr, last: n0 + 1 >= cap, free: !!(fd && fd.free), bonus: fd && fd.catch > 0 ? fd.catch : 1 }, rng, fx);
  const p = enc.lastP; // throwOnce 這一拋真的用的收服率（含絕技的倍數）
  h.throws++;
  stir.thrown = n0 + 1; // 這一隻總共拋了幾次（存在紀錄上：走開再回來、重開 app 也接著算）
  // 金雞（hold 的 noCount）：拉住的那一拋不算
  if (res0 === "stay" && fx.some((e) => e.t === "move" && !e.as && W.moves[e.key] && W.moves[e.key].kind === "hold" && W.moves[e.key].noCount)) stir.thrown = n0;
  let res = res0;
  if (res0 !== "caught" && stir.thrown >= maxOf(stir)) { // 拋完還沒收到：牠走了（傳說照樣留蹤跡）——隨行的 lastChance 一處只擲一次，中了多留一拋
    res = "fled";
    if (!stir.lastTried) {
      stir.lastTried = true;
      const lc = E.lastChance(W, st, enc, E.makeRng(E.slotSeed(dev, stir.date, `${stir.key}:move:last`)), fx);
      if (lc) { stir.feather = true; res = "stay"; const d = W.moves[lc.key]; if (d && (d.free || d.catch > 0)) stir.featherKey = lc.key; }
    }
  }
  // 天鵝湖月鵝（encore）：逃走了（拋滿或逃掉；傳說除外），一處擲一次，中了整場重來（拋數歸零，結束的事都還沒發生）
  if (res === "fled" && !stir.encoreTried) {
    stir.encoreTried = true;
    if (E.encore(W, st, enc, E.makeRng(E.slotSeed(dev, stir.date, `${stir.key}:move:encore`)), fx)) { stir.thrown = 0; res = "stay"; }
  }
  sayMoves(fx);
  (h.fxAll || (h.fxAll = [])).push(...fx);
  const out = { result: res, caught: res === "caught", fled: res === "fled", shakes: res === "caught" ? 3 : roll - p > (1 - p) / 2 ? 1 : 2,
    item: used, p, throws: h.throws, done: false, next: null, fx, made: [], indiv: null };
  if (res === "stay") {
    out.next = E.pickItem(W, st, enc);
    save();
    return out;
  }
  const gc = gameClock();
  // 驗收台：__blLetter={done:true}＝這一隻收到就算這週的信達成（換成沒有條件的同一封，world.js letterCheck 照常給獎）；
  // __blAmber={find:true}＝這次遭遇結束一定撿到琥珀（rules.amber.perEncounter 暫時當 1，world.js afterEncounter 照常排復原日）。
  const lf = res === "caught" ? takeOnce("__blLetter", (f) => f.done === true) : null;
  const af = takeOnce("__blAmber", (f) => f.find === true);
  const wk = lf ? E.letterWeek(st.today ? st.today.date : stir.date) - 1 : -1;
  const keepL = wk >= 0 ? W.LETTERS[wk] : null, keepP = W.R.amber.perEncounter;
  if (keepL) W.LETTERS[wk] = { ...keepL, goal: {} };
  if (af) W.R.amber.perEncounter = 1;
  const nf = fx.length;
  try { E.finishEncounter(W, st, enc, res === "caught", stir.ctx, rng, fx, dayN(stir.date), E.makeRng(E.slotSeed(dev, stir.date, `${stir.key}:move:end`))); }
  finally { if (keepL) W.LETTERS[wk] = keepL; W.R.amber.perEncounter = keepP; }
  sayMoves(fx.slice(nf));
  if (enc.maskKind) stir.shiny = SHINY_ART[enc.maskKind] || enc.maskKind; // 金假面：收到那一刻變異色，個體照這個做
  for (const e of fx) if (e.t === "letter_done") letterFx(e);
  for (const e of fx) if (e.t === "amber_found") e.date = dateOfN(e.due);
  stir.status = res === "caught" ? "caught" : "fled";
  stir.end = { date: gc.cal.date, minutes: gc.cal.minutes };
  out.made = collect(before, fx, stir, stir.ctx, gc).map(copy);
  out.indiv = out.made.find((x) => x.via === "catch") || null;
  synth(before, fx);
  out.all = [...h.fxAll, ...fx.filter((e) => !h.fxAll.includes(e))]; // 整串（含前幾拋的 silver_used／gold_used）
  live.delete(uid);
  out.done = true;
  save();
  return out;
}

/** letter_done 補上畫面要的：第幾週、信文、獎勵、寄信的學會。 */
function letterFx(e) {
  const l = W.LETTERS.find((x) => x.id === e.id);
  if (!l) return;
  e.week = W.LETTERS.indexOf(l) + 1; e.text = l.text; e.reward = W.R.letters.reward;
}

const dateOfN = (n) => new Date(n * 864e5).toISOString().slice(0, 10);

// ───────────── 圖鑑 ─────────────
/** 一種的圖鑑資料（見檔頭）。 */
export function dex(id) {
  need();
  const o = W.byId[id];
  if (!o) return null;
  const st = S.state, sd = SPD[id];
  const count = st.count[id] || 0;
  const got = st.got[id] !== undefined;
  const seen = st.seen[id] !== undefined || got; // 進化、孵出、琥珀來的種沒有 seen 紀錄，收到就算認得
  const weathers = [...(st.seen[id] || [])];
  const full = researchSet().has(id);
  const L = o.line ? W.lines[o.line] : null;
  const li = L ? L.findIndex((x) => x.id === id) : -1;
  const ready = o.line ? E.evolveReady(W, st, o.line) : null;
  const e = S.dex[id] || { rep: null, keep: [], shiny: [] };
  const rep = findInd(e, e.rep) || e.keep[0] || e.shiny[0] || null;
  const formsAll = o.forms.map(([k]) => k);
  return {
    id, zh: sd.zh, family: o.family, rarity: o.rarity, line: o.line, step: o.line ? o.stage : null,
    view: full ? "plate" : got ? "engraving" : seen ? "sketch" : "silhouette",
    seen, got, count, firstN: got ? st.got[id].n : null, via: got ? st.got[id].via : null, weathers,
    drops: o.line ? st.drops[o.line] || 0 : 0, need: o.evolve ? o.evolve.drops : null,
    evolveTo: ready && o.evolve && o.evolve.to === ready ? ready : null,
    next: li >= 0 && L[li + 1] ? L[li + 1].id : null, prev: li > 0 ? L[li - 1].id : null,
    forms: { all: formsAll, got: formsAll.filter((k) => st.forms[`${id}:${k}`] !== undefined) },
    rep: copy(rep), keep: copy(e.keep.filter((x) => x !== rep)), shiny: copy(e.shiny),
    research: {
      count: count >= W.researchCount[o.rarity],
      weathers: o.rarity === "legendary" || o.rarity === "amber" ? null : weathers.length >= 2,
      trace: null,
      forms: o.rarity !== "legendary" && formsAll.length ? formsAll.every((k) => st.forms[`${id}:${k}`] !== undefined) : null,
      full,
    },
    trace: traceOf(id),
    follows: [...o.drawnBy], followsMet: !o.drawnBy.length || o.drawnBy.some((x) => st.got[x] !== undefined), brings: [...(BRINGS[id] || [])],
    legendTraces: o.rarity === "legendary" ? st.traces[id] || 0 : null,
  };
}

let rsCache = null;
function researchSet() {
  const k = JSON.stringify([S.state.count, S.state.seen, S.state.forms, S.state.traces]);
  if (!rsCache || rsCache.k !== k) rsCache = { k, s: new Set(E.researchFull(W, S.state)) };
  return rsCache.s;
}

/** 全部（species.json 的順序）。 */
export function dexAll() {
  need();
  return D.species.map((s) => dex(s.id));
}

/** 這一頁現在能進化成哪一種（或 null）。 */
export function canEvolve(id) {
  need();
  const o = W.byId[id];
  if (!o || !o.line || !o.evolve) return null;
  const to = E.evolveReady(W, S.state, o.line);
  return to && o.evolve.to === to ? to : null;
}

/** 長按進化（見檔頭）。 */
export function evolveNow(id) {
  need();
  if (!canEvolve(id)) return null;
  const o = W.byId[id];
  const { gc, ctx } = nowMoment();
  const before = snap();
  const fx = [];
  const rng = E.makeRng(E.slotSeed(dev, gc.date, `evolve:${o.line}:${S.seq || 0}`));
  const to = E.evolve(W, S.state, o.line, ctx, rng, fx, dayN(gc.date));
  if (!to) return null;
  const made = collect(before, fx, null, ctx, gc).map(copy);
  synth(before, fx);
  save();
  return { to, fx, made };
}

/** 換代表。 */
export function setRep(id, uid) {
  need();
  const e = S.dex[id];
  if (!e || !findInd(e, uid)) return false;
  e.rep = uid; e.picked = true;
  save();
  return true;
}

/** 給代表那一隻取名。 */
export function rename(id, name) {
  need();
  const e = S.dex[id];
  if (!e) return null;
  const rep = findInd(e, e.rep) || e.keep[0] || e.shiny[0];
  if (!rep) return null;
  const clean = Array.from(String(name ?? "").replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, "").trim()).slice(0, NAME_MAX).join("").trim();
  if (clean) rep.name = clean; else delete rep.name;
  e.rep = rep.uid; e.picked = true; // 取了名的那一隻不會被自動換掉
  save();
  return clean || null;
}

export function items() {
  need();
  const it = S.state.items;
  return { nectar: it.nectar || 0, silver: it.silver || 0, shards: it.shards || 0, gold: it.gold || 0 };
}

// ───────────── 三、11：給畫面用的狀態（都同步、不抓網路；此刻＝clock() 的那一刻，覆寫點照用） ─────────────
/** 今日曲目（見檔頭「今日曲目」）。 */
export function music() {
  need();
  return musicOf(gameClock().date);
}

/** 此刻合不合牠的時機（季節、天氣、生態鏈、星座高度、月相…；不看時辰、不看級別抽籤）。2026-12-15 起不合也可能碰上，只是少（world.js weightOf）。 */
function canNow(o, ctx) {
  return o.season.has(ctx.season) && E.wxOk(W, ctx.cat, o.weather) && E.dynOk(W, S.state, o, ctx);
}

/** 天象：月齡與月相、此刻台中頭頂的星座、星夜獸與看月相的生靈出不出得來。 */
export function sky() {
  need();
  const { gc, ctx } = nowMoment();
  const M = W.moon, syn = M.synodicDays, age = ctx.moonAge;
  const is = (k) => A.moonIs(k, age, M);
  let pi = Math.floor((age / syn) * 8 + 0.5) % 8;
  if (is("new")) pi = 0; else if (is("full")) pi = 4;
  else if (pi === 0) pi = age < syn / 2 ? 1 : 7; // 引擎說不是新月／滿月，就不叫它新月／滿月
  else if (pi === 4) pi = age < syn / 2 ? 3 : 5;
  const min = W.R.star.altitude;
  const stars = Object.entries(W.STARS).map(([key, st]) => {
    const alt = A.starAltitude(st.ra_h, st.dec, ctx.jd, W.lat, W.lon);
    return { key, zh: st.zh, alt: Math.round(alt * 10) / 10, up: alt >= min };
  });
  const zhOf = (id) => (SPD[id] && SPD[id].zh) || id;
  return {
    date: gc.date, t: gc.t, slot: ctx.slot, night: ctx.slot === "night",
    moon: { age: Math.round(age * 100) / 100, phase: PHASES[pi][0], name: PHASES[pi][1], lit: Math.round(((1 - Math.cos((2 * Math.PI * age) / syn)) / 2) * 100) / 100,
      waxing: age < syn / 2, new: is("new"), full: is("full"), crescent: is("crescent") },
    minAlt: min, stars, up: stars.filter((x) => x.up).map((x) => x.key),
    astra: W.sp.filter((o) => o.star).map((o) => {
      const st = stars.find((x) => x.key === o.star);
      return { id: o.id, zh: zhOf(o.id), rarity: o.rarity, star: o.star, starZh: st ? st.zh : o.star, up: !!(st && st.up), now: canNow(o, ctx), got: S.state.got[o.id] !== undefined };
    }),
    moonKin: W.sp.filter((o) => o.moon && o.rarity !== "legendary").map((o) => ({
      id: o.id, zh: zhOf(o.id), rarity: o.rarity, moon: o.moon, ok: A.moonIs(o.moon, age, M), now: canNow(o, ctx),
      form: o.forms.length ? E.formOf(W, o, ctx) : null, got: S.state.got[o.id] !== undefined,
    })),
  };
}

/** 此刻多半會來（圖鑑近況紙，圖鑑好用_規格 3.8）：{ slot, cat, season, src, list: [{ id, p }] }。
 *  純讀：不抽亂數、不寫存檔、不讀等著的動靜（S.slots、state.arrive、state.legend.pend），所以不會洩漏等著的是誰。
 *  list＝非傳說、非琥珀、E.matchOf && E.dynOk 的種；p＝下一處抽到牠的相對機會＝級的機率（rules.tiers，含雨夜現形）
 *  × weightOf ÷ 同級全部種的 weightOf 之和（drawStir 的候選就是同級全部）；由大到小，同值照 species.json 的順序。 */
export function likelyNow() {
  need();
  const { ctx } = nowMoment(), st = S.state, t = W.R.tiers, k = E.tierK(W, st, ctx);
  const pr = { rare: t.rare * k, uncommon: t.uncommon * k, common: 1 - (t.rare + t.uncommon) * k };
  const sum = {};
  for (const o of W.sp) if (pr[o.rarity] !== undefined) sum[o.rarity] = (sum[o.rarity] || 0) + E.weightOf(W, st, ctx, o);
  const list = [];
  for (const o of W.sp) {
    if (pr[o.rarity] === undefined || !E.matchOf(W, o, ctx) || !E.dynOk(W, st, o, ctx)) continue;
    list.push({ id: o.id, p: (pr[o.rarity] * E.weightOf(W, st, ctx, o)) / sum[o.rarity] });
  }
  list.sort((a, b) => b.p - a.p);
  return { slot: ctx.slot, cat: ctx.cat, season: ctx.season, src: wxSrc, list };
}

/** 遷徙日：今天（遊戲日期）是不是、下一個是哪天。window.__blMig = true：今天當遷徙日（還沒打開過的時辰照遷徙日抽 2–4 處、候鳥加權）。 */
export function migration() {
  need();
  const gd = gameClock().date;
  const real = E.isMigrationDay(W, gd), forced = ov("__blMig") === true;
  let next = null;
  for (let k = 1; k <= 366 && !next; k++) { const d = A.addDays(gd, k); if (E.isMigrationDay(W, d)) next = d; }
  return { date: gd, today: real || forced, forced: forced && !real, next, days: [...W.R.migration.days] };
}

/** 這一週的學會委託信（照遊戲日期的週次，rules.letters）。prog／need 給畫面判斷，不印成數字（v0 第 12 節）。 */
export function letter() {
  need();
  const gd = gameClock().date;
  const wk = E.letterWeek(gd), key = `${gd.slice(0, 4)}-${wk}`;
  const l = W.LETTERS[wk - 1], L = S.state.letter, cur = L.key === key;
  return { week: wk, key, id: l.id, season: l.season, text: l.text, goal: copy(l.goal), need: l.goal.count || 1,
    prog: cur ? L.prog || 0 : 0, done: !!(cur && L.done), reward: W.R.letters.reward, society: copy(D.society || null) };
}

/** 琥珀：world.js 撿到就送去學會（afterEncounter 直接排復原日），沒有「拿在手上」那一段。
 *  pending＝送在學會、還沒復原的每一塊；kinds＝rarity amber 的每一種；revived＝復原來的個體（圖鑑留著的那幾隻，新的在後）。 */
export function amber() {
  need();
  const st = S.state, gd = gameClock().date, n0 = dayN(gd), rd = W.R.amber.reviveDays;
  const pending = [...st.amber].sort((a, b) => a - b).map((n) => ({ found: dateOfN(n - rd), due: dateOfN(n), days: n - n0 }));
  const revived = [];
  for (const o of W.ambers) {
    const e = S.dex[o.id];
    if (e) for (const ind of [...e.keep, ...e.shiny]) if (ind.via === "amber") revived.push(copy(ind));
  }
  revived.sort((a, b) => +a.uid.slice(1) - +b.uid.slice(1));
  return {
    pending, reviveDays: rd, revived, today: revived.filter((x) => x.gd === gd),
    kinds: W.ambers.map((o) => ({ id: o.id, zh: (SPD[o.id] && SPD[o.id].zh) || o.id, got: st.got[o.id] !== undefined, count: st.count[o.id] || 0,
      first: st.got[o.id] ? dateOfN(st.got[o.id].n) : null })),
  };
}

const nextCache = new Map();
/** 日期或月相決定的窗口：from 之後第一個開的日子（world.js legendSlotsOfDay 一天一天看，最多一年多）；看天氣的窗口回 null（預報以外說不準）。 */
function nextWindow(o, from) {
  const w = W.WIN[o.window];
  if (!w || !(w.moon || w.dates || w.slotsByDate || w.easterOffsetDays != null)) return null;
  const ck = `${o.id}|${from}`;
  if (nextCache.has(ck)) return nextCache.get(ck);
  let hit = null;
  for (let k = 1; k <= 400 && !hit; k++) {
    const date = A.addDays(from, k);
    const d = { date, month: +date.slice(5, 7), mmdd: date.slice(5), year: +date.slice(0, 4), jd0: A.jdLocalMidnight(date) };
    const sl = E.legendSlotsOfDay(W, o, d);
    if (sl.length) hit = { date, slots: sl };
  }
  if (nextCache.size > 200) nextCache.clear();
  nextCache.set(ck, hit);
  return hit && copy(hit);
}

/** 傳說與追蹤：每一隻遇過幾次、留過幾次蹤跡、下次的收服機會、窗口今天開不開、下一次（日期與月相的窗口才有）、
 *  run：最近還有機會出沒的那一片（同便條的規矩；看天氣的只看預報那三天，沒有就 null）。 */
export function legends() {
  need();
  const { gc, day, ctx } = nowMoment();
  const st = S.state, last = W.meet.length - 1, cx = legendCx();
  const nearD = [day]; const near = (k) => nearD[k] || (nearD[k] = buildDay(A.addDays(gc.date, k)).day);
  return W.legends.map((o) => {
    const w = W.WIN[o.window] || {};
    const traces = st.traces[o.id] || 0, idx = Math.min(traces, last);
    const open = [...(day.legendSlots[o.id] || [])];
    const kind = w.moon ? "moon" : w.dates || w.slotsByDate || w.easterOffsetDays != null ? "date" : "weather";
    return {
      id: o.id, zh: (SPD[o.id] && SPD[o.id].zh) || o.id, family: o.family, window: o.window, windowZh: w.zh || null, kind, months: w.months ? [...w.months] : null,
      got: st.got[o.id] !== undefined, count: st.count[o.id] || 0, meets: S.lg[o.id] || 0, traces,
      nextIdx: idx, nextP: W.meet[idx], gold: (st.items.gold || 0) > 0,
      open, openNow: open.includes(ctx.slot) && E.legendMomentOk(W, o, ctx), spent: legendSpent(o.id, cx),
      next: nextWindow(o, gc.date), run: legendRun(o, cx, kind, near),
    };
  });
}

// ══════════════ 傳說便條（2026-12-11，社長 12-11 勾選「觀測鏡便條」；畫面在 scope.js） ══════════════
// G.legendWeek(n = 7)   從今天（遊戲日期：過午夜還算前一天的夜）起 n 天裡，傳說還有機會出沒的時候。
//   回 [{ id, window, line: 出沒那一句（不寫名字）, tag: 短稱, days: [{ date, slots }] }]：同一隻連著的日子併成一段，照第一個時候排；沒有就 []。
//   日期、月相的窗口照算；看天氣的（寒流、雷雨…）照預報算——預報只有今天起三天，沒有預報的時數 dayInputOf 補成 20°C、陰，所以那幾天不會列。
//   不列：今天已經過去的時辰；今天已經擲過、沒中的（2026-12-15 起每天擲一次，那一隻的窗口今天第一次出現時的 look() 擲：沒中，今天就不會來了；
//   中了還沒來的照列，此刻起的時辰都有機會）；這一片已經現身過的（oncePerRun：連成一片的窗口中過一次，這一片剩下的日子不再擲；隔了 runBreakDays 整天才算下一片）。
//   列出來的是「有機會」不是「一定」：每一天另外照各隻的 chance 擲（world.js rollLegends）。
//   圖鑑的傳說星曆用 legends() 的 run（同一套規矩，legendDays），所以便條上有的，星曆也蓋「這週」。
// RARITY_ZH：稀有度的字（遭遇名牌、圖鑑、說明頁共用；2026-12-14 從 book.js 與 meet.js 各一份收成這一份）。
export const RARITY_ZH = { common: "常見", uncommon: "少見", rare: "稀有", legendary: "傳說", amber: "琥珀" };
// LEGEND_LINE：出沒那一句（便條與圖鑑傳說星曆共用）。
export const LEGEND_LINE = {
  fullMoon: "月亮最圓的那幾夜", newMoon: "看不見月亮的那幾夜", summerStorm: "盛夏，雷雨的黃昏與夜裡",
  coldWave: "寒流南下、冷到十度以下的夜與清晨", downpour: "颱風或豪雨，雨下了一整夜", plumRain: "梅雨季，一連三天都是雨的夜",
  meteor: "流星雨最盛的那一夜", equinox: "春分前後的清晨與黃昏", solstice: "冬至，一年最長的那一夜",
  christmasEve: "平安夜的黃昏，到聖誕節的清晨", easterDawn: "復活節的清晨", newYear: "除夕的黃昏，到元旦的清晨",
  // 2026-12-15（500 種）多的十二個窗口：照 species.json windows 的 zh 改寫
  pentecost: "聖靈降臨節的清晨", stMartin: "聖馬丁節前一天的黃昏，到聖馬丁節的夜裡", stJohnsEve: "仲夏聖約翰夜的黃昏，到隔天的清晨",
  allSouls: "諸聖節的黃昏，到萬靈節的夜裡", lateWinterRain: "冬末春初，下雨的夜", springStorm: "春末，雷雨的黃昏與夜裡",
  palmSunday: "棕枝主日的清晨", winterFog: "冬春之交，起霧的夜與清晨", epiphany: "主顯節前一夜，到主顯節的清晨",
  orionids: "獵戶座流星雨最盛的那兩夜", mozartBirthday: "莫札特生日的那一整天", fasching: "狂歡節的最後一夜",
};
// LEGEND_TAG：便條上一行放得下的短稱（日期後面那兩三個字）。
export const LEGEND_TAG = {
  fullMoon: "滿月", newMoon: "新月", summerStorm: "雷雨", coldWave: "寒流", downpour: "豪雨", plumRain: "梅雨",
  meteor: "流星雨", equinox: "春分", solstice: "冬至", christmasEve: "平安夜", easterDawn: "復活節", newYear: "除夕",
  pentecost: "聖靈降臨", stMartin: "聖馬丁", stJohnsEve: "仲夏夜", allSouls: "萬靈節", lateWinterRain: "冬雨", springStorm: "春雷",
  palmSunday: "棕枝主日", winterFog: "冬霧", epiphany: "主顯節", orionids: "獵戶流星", mozartBirthday: "莫札特", fasching: "狂歡節",
};
// legendWhen(days, today)：一片 [{ date, slots }] 怎麼寫（便條與傳說星曆共用）。時辰一樣的連著幾天併成一段：
//   「12/13（日）、12/14（一）夜裡」「3/19（五）～3/22（一）清晨和黃昏」（三天以上「～」）；
//   一夜跨到隔天清晨：「12/24（四）黃昏到12/25（五）清晨」；其他照段落用「，」接。給 today 就把今天、明天寫成「今天」「明天」。
const WHEN_SAY = { dawn: "清晨", day: "白天", dusk: "黃昏", night: "夜裡" }, WD7 = "日一二三四五六";
export function legendWhen(days, today = null) {
  const dz = (date) => {
    if (today && date === today) return "今天";
    if (today && date === A.addDays(today, 1)) return "明天";
    return `${+date.slice(5, 7)}/${+date.slice(8, 10)}（${WD7[new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10))).getUTCDay()]}）`;
  };
  const gs = [];
  for (const x of days || []) { const g = gs[gs.length - 1], key = x.slots.join(); if (g && g.key === key) g.d.push(x.date); else gs.push({ key, sl: x.slots, d: [x.date] }); }
  const run = (sl) => sl.every((x, i) => i === 0 || E.SLOTS.indexOf(x) === E.SLOTS.indexOf(sl[i - 1]) + 1);
  const [a, b] = gs;
  if (gs.length === 2 && a.d.length === 1 && b.d.length === 1 && b.d[0] === A.addDays(a.d[0], 1) && run(a.sl) && run(b.sl) && a.sl[a.sl.length - 1] === "night" && b.sl[0] === "dawn")
    return `${dz(a.d[0])}${WHEN_SAY[a.sl[0]]}到${dz(b.d[0])}${WHEN_SAY[b.sl[b.sl.length - 1]]}`;
  return gs.map((g) => `${g.d.length >= 3 ? `${dz(g.d[0])}～${dz(g.d[g.d.length - 1])}` : g.d.map(dz).join("、")}${g.sl.map((x) => WHEN_SAY[x]).join("和")}`).join("，");
}
// 一隻傳說從今天起還有機會出沒的日子（便條 legendWeek 與傳說星曆 legends().run 共用這一套規矩，見上面「不列」）。
// cx＝legendCx()；slotsAt(k)＝第 k 天（0＝今天）這隻的 { date, slots }；看到第 maxK 天為止；firstRun＝只要最近的一片（連著的日子）就停。
// 2026-12-15 起傳說每天擲一次（world.js rollLegends，那一隻的窗口今天第一次出現時打開觀測鏡或首頁小鏡擲）：擲中的在 state.legend.pend 等著來（還沒來不算現身過）。
//   rolled＝今天已經擲過的那幾隻（lastQ[id]＝今天；照 id）；waiting＝擲中、還沒來或還在的那幾隻（照 id）。
function legendCx() {
  const { gc, day } = nowMoment(), st = S.state, slotNow = slotSpan(gc.date, gc.t).slot, n = dayN(gc.date), T = n * 1440 + gc.t;
  const waiting = new Set((st.legend.pend || []).filter((x) => x.until > T).map((x) => x.id));
  const rolled = new Set(W.legends.filter((o) => st.legend.lastQ[o.id] != null && st.legend.lastQ[o.id] >= n).map((o) => o.id));
  return { gc, day, slotNow, at: E.SLOTS.indexOf(slotNow), rolled, waiting };
}
/** 這一片已經現身過（擲中而且已經來過、或來了又走了）：oncePerRun，這一片剩下的日子不再擲。擲中、還沒來的不算。 */
const legendSpent = (id, cx) => !!(W.oncePerRun && S.state.legend.hit[id] && !cx.waiting.has(id));
function legendDays(o, cx, slotsAt, maxK, firstRun) {
  const st = S.state, out = [];
  let lastN = st.legend.lastQ[o.id], spent = legendSpent(o.id, cx), prev = null;
  for (let k = 0; k < maxK; k++) {
    const { date, slots } = slotsAt(k);
    let sl = slots || [];
    if (!sl.length) continue;
    const dn = dayN(date);
    const same = lastN != null && dn - lastN < 1 + W.runBreak; // 跟上一個有窗口的日子連著＝同一片
    lastN = dn;
    if (spent && same) continue;
    spent = false;
    if (k === 0) sl = cx.rolled.has(o.id) && !cx.waiting.has(o.id) ? [] : sl.filter((x) => E.SLOTS.indexOf(x) >= cx.at); // 今天擲過沒中＝今天不會來了；擲中還沒來、還沒擲＝此刻起的時辰都有機會
    if (!sl.length) continue;
    if (firstRun && prev != null && dn - prev > 1) break;
    out.push({ date, dn, slots: [...sl] });
    prev = dn;
    if (k === 0 && cx.waiting.has(o.id)) spent = true; // 今天擲中、還在等牠來：這一片剩下的日子不會再擲
  }
  return out;
}

export function legendWeek(n = 7) {
  need();
  const cx = legendCx(), days = [cx.day];
  for (let k = 1; k < n; k++) days.push(buildDay(A.addDays(cx.gc.date, k)).day);
  const out = [];
  for (const o of W.legends) {
    let seg = null, prev = null;
    for (const x of legendDays(o, cx, (k) => ({ date: days[k].date, slots: days[k].legendSlots[o.id] }), n, false)) {
      if (!seg || x.dn - prev > 1) out.push(seg = { id: o.id, window: o.window, line: LEGEND_LINE[o.window] || "", tag: LEGEND_TAG[o.window] || "", days: [] });
      seg.days.push({ date: x.date, slots: x.slots });
      prev = x.dn;
    }
  }
  const first = (x) => x.days[0].date + E.SLOTS.indexOf(x.days[0].slots[0]);
  return out.sort((a, b) => (first(a) < first(b) ? -1 : first(a) > first(b) ? 1 : 0));
}

// legends() 的 run：這隻最近的一片 [{ date, slots }]（規矩同便條）或 null。今天起七天跟便條一樣用 buildDay（看天氣的窗口只看這七天，
// 實際上只有預報那三天會有）；之後日期與月相的窗口一天一天看到第 400 天（跟 nextWindow 同一做法）。
const runCache = new Map();
function legendRun(o, cx, kind, near) {
  const st = S.state;
  const ck = [o.id, cx.gc.date, Math.floor(cx.gc.t / 60), cx.slotNow, !!st.legend.hit[o.id], st.legend.lastQ[o.id], cx.rolled.has(o.id), cx.waiting.has(o.id)].join("|");
  if (runCache.has(ck)) return copy(runCache.get(ck));
  const slotsAt = (k) => {
    if (k < 7) { const d = near(k); return { date: d.date, slots: d.legendSlots[o.id] }; }
    const date = A.addDays(cx.gc.date, k);
    return { date, slots: E.legendSlotsOfDay(W, o, { date, month: +date.slice(5, 7), mmdd: date.slice(5), year: +date.slice(0, 4), jd0: A.jdLocalMidnight(date) }) };
  };
  const ds = legendDays(o, cx, slotsAt, kind === "weather" ? 7 : 400, true);
  const run = ds.length ? ds.map(({ date, slots }) => ({ date, slots })) : null;
  if (runCache.size > 200) runCache.clear();
  runCache.set(ck, run);
  return copy(run);
}

// ══════════════ 三、12：水池圖鑑與夥伴（2026-12-09，編輯部自訂；溫室的畫面在 assets/rooms/ballsaal.js） ══════════════
// 社長 12-09 22:5x：溫室不住生靈（住客、作息、躲雨、溜出都拿掉），池邊點水池開圖鑑；這裡留隨行、蛋、套組與族印。
// 都同步、不抓網路、不抽動靜（不叫 look()：look() 是「打開一次」，會發今天的蛋與琥珀）。ready() 之後才能叫。
// 存檔多一格 S.house = { party: [隨行的種 id，最多 PARTY_MAX] }（12-09 粗版存過的 stray／back 兩格留著不讀）。
// 規則引擎只認專長（state.party＝隨行那幾隻的 skill，world.js 檔頭）；誰隨行記在這裡，換隨行時兩邊一起改。
// G.party() / G.setParty(ids)   隨行的種（只留收到過的、去重、最多三隻）；回存下的陣列。
// G.eggs()                      [{ n: 經歷了幾次遭遇, need: rules.eggs.hatchAfterEncounters }]，最早的在前。
// G.house()                     { date, party, eggs, sets, seals }。
//   sets＝[{ id, zh, have, total, done, lamp, medal }]（套組：溫室多亮一盞燈、門上多一枚銅章）；seals＝[{ family, zh, have, total, done, look, text }]（族印）。
// 覆寫點（驗收台用，跟上面幾個一樣設了才有作用）：
//   window.__blGrant = { ids: [...], eggs: [經歷次數…] }   下一次 house() 先把這幾種當作收到（照收到的路走：圖鑑多一隻、靈露、進化不自動），
//                                     eggs 有給就多放這幾顆蛋；同一個物件只用一次。
export const PARTY_MAX = 3;
function houseRec() {
  const h = S.house;
  if (!h || typeof h !== "object" || Array.isArray(h)) S.house = { party: [] };
  if (!Array.isArray(S.house.party)) S.house.party = [];
  return S.house;
}
function syncParty() { S.state.party = houseRec().party.map((id) => E.partyKey(W, id)).filter(Boolean); S.state.moves = E.partyMoves(W, houseRec().party); }
const owns = (id) => S.state.got[id] !== undefined;

export function party() { need(); return houseRec().party.filter(owns); }
export function setParty(ids) {
  need();
  const out = [];
  for (const id of Array.isArray(ids) ? ids : []) if (typeof id === "string" && owns(id) && !out.includes(id) && out.length < PARTY_MAX) out.push(id);
  houseRec().party = out;
  syncParty();
  save();
  return out.slice();
}
/** 隨行裡有沒有這一種的同族安撫（遭遇頁讓緊張少一級）。 */
export function soothed(id) { need(); return E.soothed(W, S.state, id); }
export function eggs() { need(); const n = W.R.eggs.hatchAfterEncounters; return (S.state.eggs || []).map((e) => ({ n: e, need: n })); }

// 傳說寶箱（社長 12-15 晚「1/6號跟6/10送大家必中傳說的寶箱」，點「丙 一打開就送到」「不含限定、開沒有的」）。介面見檔頭 G.gift()。
export function gift() {
  need();
  const cal = calNow();
  if (!E.giftDay(W, cal.date) || S.state.gifts.includes(cal.date)) return null;
  const { gc, ctx } = nowMoment(), before = snap(), fx = [];
  const o = E.openGift(W, S.state, cal.date, ctx, E.makeRng(E.slotSeed(dev, "gift", cal.date)), fx, dayN(gc.date));
  if (!o) return null;
  const made = collect(before, fx, null, ctx, gc);
  synth(before, fx);
  save();
  const e = fx.find((x) => x.t === "gift"), ind = made.find((x) => x.uid === e.uid) || null;
  return { date: cal.date, id: o.id, uid: ind ? ind.uid : null, isNew: fx.some((x) => x.t === "new" && x.id === o.id), fx };
}

function grantOnce() {
  const g = takeOnce("__blGrant", (o) => o && typeof o === "object" && Array.isArray(o.ids));
  if (!g) return false;
  const { gc, ctx } = nowMoment(), n = dayN(gc.date), rng = E.makeRng(E.slotSeed(dev, gc.date, "grant:" + (S.seq || 0)));
  const before = snap(), fx = [];
  for (const id of g.ids) { const o = W.byId[id]; if (!o) continue; fx.push({ t: "caught", id, tier: o.rarity }); E.obtain(W, S.state, o, "catch", ctx, rng, fx, n); }
  collect(before, fx, null, ctx, gc);
  if (Array.isArray(g.eggs)) for (const e of g.eggs) if (Number.isInteger(e) && e >= 0) S.state.eggs.push(e);
  S.state.eggs.sort((a, b) => b - a); // world.js 孵化只看排頭：經歷最多的（最早的）排前面
  save();
  return true;
}
export function house() {
  need();
  grantOnce();
  const { gc } = nowMoment();
  const sp = E.setProgress(W, S.state), fp = E.sealProgress(W, S.state);
  const sets = (D.sets || []).map((x) => ({ id: x.id, zh: x.zh, ...sp[x.id], lamp: x.lamp || null, medal: x.medal || null }));
  const seals = Object.keys(fp).map((f) => ({ family: f, zh: D.families[f] && D.families[f].seal ? D.families[f].seal.zh : f, ...fp[f],
    look: D.families[f] && D.families[f].seal ? D.families[f].seal.look : null, text: D.families[f] && D.families[f].seal ? D.families[f].seal.text : null }));
  return { date: gc.date, party: party(), eggs: eggs(), sets, seals };
}

export function species(id) { need(); return SPD[id] || null; }
export function speciesData() { need(); return D; }
export function world() { need(); return W; }

export function status() {
  return { ready: !!(W && S), device: dev, saved, blocked, superseded, wx: wxSrc, engine: E.ENGINE, game: GAME };
}
