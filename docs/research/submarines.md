# 潜水艦(海戦の盤上と戦役の命令)の下調べと設計(2026-12)

ユーザー判断 2026-12:潜水艦を入れる。範囲は「海戦の盤上+戦役の群れへの命令」、対潜戦は「簡単に」、最初に確かめる戦いは「ミッドウェーの伊168」。
段取りは SUB1 下調べ(この文書)→ SUB2 sim-core → SUB3 命令・AI・画面 → SUB4 伊168のシナリオ → SUB5 戦役の命令。

確からしさ:高=一次資料か複数の資料で一致、中=二次資料1つか資料で割れる、低=推定・仮置き。

## 1. 史実:伊168 対 ヨークタウン(1942年6月6日)

- 6月4日に損傷したヨークタウンを曳航・救難していた。駆逐艦ハムマンが横付けして作業を手伝い、ほかの駆逐艦(グウィン・ヒューズ・モナハンほか)が周りを警戒していた(高:米海軍の DANFS・戦闘報告の要約)
- 伊168(海大六型a。艦長 田辺弥八少佐)は警戒の駆逐艦の幕をくぐり、13時30分ごろ魚雷4本を発射。1本は外れ、2本はハムマンの下を抜けてヨークタウンの右舷に当たり、1本はハムマンの中央に当たった(高:DANFS のハムマン、複数の資料で一致)。発射の時刻は 1330・1331・1335 と資料で割れる
- 発射の距離は約1,100m(Wikipedia の要約)と 1,900ヤード(ファンのサイト)で割れる(低。TODO(要裏取り):田辺の手記 USNI Proceedings 1963年5月 "I Sank the Yorktown at Midway"。この環境からは開けなかった)
- ハムマンは数分で沈み(1339)、沈むときに自艦の爆雷が爆発して水中の乗員を殺した(高)。戦死80〜84(資料で割れる)
- 発射の後、伊168は深さ約60m(200フィート)へ潜り、3ノットでヨークタウンの真下へ回った(中)
- 駆逐艦の爆雷攻撃:グウィン・ヒューズ・モナハンが約60発(中)、または64分で40発(低:National Interest)。15時30分ごろに損傷し、電池が漏れて塩素ガスが出た(中)。伊168は沈まずに逃れた(高)
- ヨークタウンは7日の夜明けに転覆して沈んだ(高)

ゲームでの見どころ:警戒の幕(数隻の駆逐艦)があっても、潜った潜水艦は近づける。撃つと位置が知られ、爆雷の攻撃を長く受けるが、1回の爆雷の攻撃で沈む見込みは小さい。

## 2. 潜水艦の諸元(仮置きの元)

| 艦級 | 水上の速さ | 水中の速さ | 水中の持続 | 発射管・魚雷 | 確からしさ |
|---|---|---|---|---|---|
| 海大六型a(伊168) | 23ノット | 8〜8.2ノット | 3ノットで65浬・約22時間 | 6門(艦首4・艦尾2)・14本、10cm 砲 | 中(Navypedia・Wikipedia) |
| ガトー級(米) | 20.25〜21ノット | 8.75〜9ノット(長くは出せない) | 48時間、5ノットで95浬 | 10門(艦首6・艦尾4)・24本 | 中(NavSource・Wikipedia) |
| VIIC 型(独) | 17〜17.6ノット | 7.5〜7.6ノット | 4ノットで80浬 | 5門(艦首4・艦尾1)・14本 | 中(Britannica・Wikipedia) |

ゲームでは電池を「満充電で何分潜れるか」を速さで割り引いて持つ:
- 電池の量 = 低速(3〜4ノット)で潜れる時間(海大六型a 約22時間・ガトー 約48時間・VIIC 約20時間=80浬÷4ノット)
- 速く走ると消費は速さの2乗にざっと比例するとみる(仮置き。電池の放電は速いほど効率が落ちる)。全速の水中ではおよそ1時間で空になる(低。TODO(要裏取り))
- 浮上していればディーゼルで充電する(満充電まで数時間。仮置き)

## 3. 対潜戦(簡単に)

史実の数字:
- 探信儀(米の QC、英のアズディック)の届く距離は最大で約3,500ヤード(約3.2km)、近くに約200ヤードの死角(中)。速く走ると使えない(15ノット前後が上限、ドームつきは20ノット)(中)
- 1942年初めの戦闘の記録では、爆雷の1回の攻撃(1つの散布)で沈める見込みは約3%、5回で約10%(中:米海軍の対潜戦の報告 ASW-51 の要約)
- 300ポンドの爆雷は30ヤードの内で損傷、10ヤードの内で撃沈(中)

ユーザー判断で「簡単に」するので、次だけを持つ(数値はルールパックの `naval.submarines`、どれも仮置き):
- **見つける**:潜った潜水艦は、敵の対潜の艦(編制表の `ship.asw`=探信儀を持つ駆逐艦・護衛艦)から `sonarRangeM`(2,000m)の内で、その艦の速さが `sonarMaxKnots`(15ノット)以下のときだけ、1分ごとに確率で探知する。深深度は探知しにくい。潜望鏡深度は見張りにも近ければ見える(潜望鏡・航跡)。浮上していれば普通の艦と同じ
- **撃ったら知られる**:魚雷を撃つと、雷跡と発射の位置がおおよそ知られる(撃った位置のまわり `revealRadiusM` に、`revealMinutes` だけ「いるらしい」の印)
- **攻める**:探知した(か、知られた位置の近くの)対潜の艦は爆雷の攻撃をする。1回の攻撃で、撃沈の見込み・損傷の見込み・浮上を強いられる見込み(損傷が重なると浮上)を出す。爆雷は艦ごとの数(`ship.asw.depthCharges`=攻撃の回数)
- **航空機**:浮上中・潜望鏡深度の潜水艦は、哨戒の航空隊の見張りに見える(浮上していれば普通の艦の目標。爆弾で攻撃できる)
- 水温の層・深さの数値・ヘッジホッグ・方向探知(ハフダフ)は入れない

## 4. 盤上の潜水艦の設計(SUB2・SUB3)

- 編制表の `ship.type` に `submarine`、`ship.submarine` に 水中の速さ・電池(低速で潜れる分)・深深度の速さの上限
- 艦の状態:深さ `depth`(`surface` 浮上 / `periscope` 潜望鏡深度 / `deep` 深深度)・電池 `battery`(0〜1)。深さを変えるのに数分(`diveMinutes`)
- 速さ:浮上は編制表の速さ、潜っていれば水中の速さ(電池が尽きれば浮上するしかない)
- 撃てるもの:魚雷は浮上か潜望鏡深度から。砲は浮上だけ。深深度では撃てない
- 撃たれるもの:艦砲・航空の爆弾は浮上か(航空は)潜望鏡深度だけ。潜っている間は爆雷だけ
- 霧:潜っている潜水艦は、探知されるまで敵の霧の情報に出さない
- 命令:戦隊の命令(`SeaOrder`)に深さ `depth` を足す(潜水艦の戦隊だけに効く)。CLAUDE.md の設計ルール9の例外(海戦の艦の命令)の中で増やす
- AI(SUB3):潜水艦は見えた敵の大きな艦の前へ潜望鏡深度で回り込んで雷撃し、撃ったら深深度へ潜って離れる。電池が減れば敵から離れて浮上して充電する。対潜の艦は、知られた位置へ向かって爆雷の攻撃をする

## 5. 戦役の潜水艦の群れへの命令(SUB5)

いまは段階ごとに、届く海域でいちばん大きな敵の艦隊を自動で雷撃する(`packages/campaign/src/submarines.ts`)。これに命令を足す:
- 哨戒する海域(届く海域から1つ。選ばなければ今の自動)
- 狙うもの:艦隊(主力艦)・船団(海を渡る増援と補給)・自動
- 作戦の AI は今の決め方で命令を出す。画面は戦役地図の潜水艦の群れの札に命令の欄

## 出典

- [Japanese submarine I-168(Wikipedia)](https://en.wikipedia.org/wiki/Japanese_submarine_I-168)
- [Hammann I (DD-412)(米海軍 DANFS)](https://history.navy.mil/research/histories/ship-histories/danfs/h/hammann-i.html)
- [USS Hammann action report(米海軍歴史遺産司令部)](https://www.history.navy.mil/research/archives/digital-exhibits-highlights/action-reports/wwii-battle-of-midway/uss-hammann-action-report.html)
- [I Sank the Yorktown at Midway(USNI Proceedings 1963年5月。未読)](https://www.usni.org/magazines/proceedings/1963/may/i-sank-yorktown-midway)
- [I-168(National Interest)](https://nationalinterest.org/node/208408)
- [Kaidai VIa(Navypedia)](https://navypedia.org/ships/japan/jap_ss_kd6a.htm)
- [Gato-class submarine(Wikipedia)](https://en.wikipedia.org/wiki/Gato-class_submarine)、[NavSource の Gato](https://www.navsource.org/archives/08/08212.htm)
- [Type VIIC(Britannica)](https://www.britannica.com/technology/Type-VIIC)、[Type VII submarine(Wikipedia)](https://en.wikipedia.org/wiki/Type_VII_submarine)
- [ASW-51 第11章(米海軍 対潜戦の報告)](https://ibiblio.org/hyperwar/USN/rep/ASW-51/ASW-11.html)、[NavWeaps の米の対潜兵器](https://navweaps.com/Weapons/WAMUS_ASW.php)
- [ASDIC(warhistory.org)](https://warhistory.org/2021/08/07/asdic/)
