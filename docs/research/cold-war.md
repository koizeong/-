# 架空の米ソ大戦(1962年・1980年)の下調べ(CW1)

ユーザー判断 2026-12:架空の米ソ大戦の作戦を作る。1962年と1980年。対地・対空・対艦の誘導弾、空中機動歩兵、主力戦車(MBT)などを入れる。
決めたこと(ユーザー判断で計画を承認):
- 時代のルールパック `cold-war`(1960〜1990年)を新しく作る。ww1-korea を元に build スクリプトで書き換える(`tools/rulepacks/build_ww1_rulepack.py` と同じやり方)。1962年と1980年の違いはルールパックの年の分岐ではなく、**装備品のデータ**で出す
- 核兵器は使わない(通常戦力だけ)
- 指揮官はすべて架空(架空の戦争なので史実の人を出さない)
- 最初の戦場は西ドイツ(1980年のフルダ峡谷=米第5軍団・第11機甲騎兵連隊 対 ソ連第8親衛軍。次に1962年=ベルリン危機が熱戦になった想定)
- 段取り:CW1 下調べ(この文書)→ CW2 ルールパックと sim-core(対戦車誘導弾・安定装置・熱線映像)→ CW3 ヘリコプター・空中機動・地対空誘導弾 → CW4 装備品と編制表のパック → CW5 作戦(1980年のフルダ、次に1962年)と AI 同士の測り → CW6 艦の対艦誘導弾

この文書の数値は、確かめた値と仮置きを分けて書く。仮置きと確かめていない値は TODO(要裏取り) と出典の候補を添える。

**調べ方の断り**:この環境の出口では en.wikipedia.org・man.fas.org・irp.fas.org・apps.dtic.mil のページを直に開けなかった(名前の解決ができない)。下の「確かめたこと」は検索の要約に出た値と、その出典の URL で、原文のページ・表は見ていない。信頼度はそのぶん「中」以下にした。原文で確かめるのは CW4 で装備品のパックを作るとき。

## 1. 今の仕組みとの差

- 誘導弾・ヘリコプター・熱線映像・砲の安定装置にあたる仕組みは、sim-core にもデータにもない(2026-12 の検索)
- 直接射撃の当たりは武器の距離帯 `bands` の火力で決まり、遠いほど弱くなる。誘導弾は「遠くでも当たりがあまり落ちない・近すぎると当たらない・飛ぶ間射手が目標を見続ける」ので、帯の形だけでは足りない
- 動きながらの射撃は、ルールパックの `combatMoveFirepowerMultiplier`(ww1-korea は戦闘移動で一律)。戦車の砲の安定装置で差をつける口がない
- 夜・煙・霧の中の探知と射撃は一律の倍率。熱線映像の照準器で差をつける口がない
- 防空は `antiAir.radiusClasses`(重高射砲 5km・機関砲 2km・機関銃 800m)と航空司令部 `airOps`。地対空誘導弾の段と、低く飛ぶヘリコプターへの撃ちやすさの差がない
- 空から部隊を運ぶのは司令部コマンドの空挺降下 `airborneDrop`(シナリオの `airborne` に前もって書いた部隊)。ヘリコプターで前線の近くへ運び、帰り道もある空中機動はない
- 艦の武器は砲・魚雷・爆弾。水平線の先から撃つ対艦誘導弾はない

## 2. 確かめたこと

### 2.1 対戦車誘導弾

| 項目 | 値 | 信頼度 | 出典 |
|---|---|---|---|
| 9M14 マリュートカ(AT-3 サガー) | 有線・手動指令照準(MCLOS)、1963年に就役。最短 500m・最大 3,000m。500m より内は死角で、ロケット発射器で埋める | 中 | [Wikipedia 9M14](https://en.wikipedia.org/wiki/9M14_Malyutka)、[weaponsystems.net](https://weaponsystems.net/system/1033-BB06%20-%20AT-3%20Sagger) |
| 同・速さと飛ぶ時間 | 最大約 115m/s(9M14M)、平均約 120m/s。1,500m まで 12.5秒・3,000m まで 25秒 | 中 | [FAS AT-3 Sagger](https://man.fas.org/dod-101/sys/land/row/at3sagger.htm)、[globalmilitary.net](https://www.globalmilitary.net/missiles/malyutka/) |
| 同・貫通力 | 成形炸薬 2.6kg、約 400mm(均質圧延鋼板) | 中 | [armyrecognition.com](https://www.armyrecognition.com/military-products/army/anti-tank-systems-and-vehicles/anti-tank-guided-missiles/at-3-sagger-russia-uk) |
| 同・当たり | 手動指令の型は約25%、半自動(SACLOS)の型は60%余り。捕獲した弾の米の試験では平均 2,500m で撃破の見込み 0.67。並の兵が最大射程で撃つと25%未満、緊張と対抗手段で落ちるという評価(DIA) | 中(数字は出典によって大きく違う) | [weaponsystems.net](https://old.weaponsystems.net/weaponsystem/BB06%20-%20AT-3%20Sagger.html)、[weaponsman.com](https://weaponsman.com/)、[DTIC ADA392783](https://apps.dtic.mil/sti/pdfs/ADA392783.pdf) |
| BGM-71 TOW | 半自動指令照準(SACLOS)・有線。射手は飛ぶ間ずっと照準を目標に置く。初期型は約 3,000m、改良型(ITOW 以降)は 3,750m。最短は約 65m(FM 23-34) | 中 | [Wikipedia BGM-71](https://en.wikipedia.org/wiki/BGM-71_TOW)、[FAS TOW](https://man.fas.org/dod-101/sys/land/tow.htm)、[globalsecurity FM 23-34](https://www.globalsecurity.org/military/library/policy/army/fm/23-34/) |
| 同・速さと貫通力 | 最大約 280〜320m/s(資料で割れる)。貫通力は初期型 約430mm・ITOW 約630mm・TOW-2 約800mm(ゲームの wiki の値) | 低〜中 | [Wikipedia BGM-71](https://en.wikipedia.org/wiki/BGM-71_TOW)、[War Thunder wiki の弾薬](https://old-wiki.warthunder.com/BGM-71_TOW/Ammunition) |
| 1970年代の対戦車火器の一般的な見積もり | 止まった戦車に 1,500m で1発 50%(第二次大戦の戦車砲は13発) | 中(政策文書の要約) | [Reagan Library の NSC 文書](https://www.reaganlibrary.gov/public/digitallibrary/smof/nsc-europeanandsovietaffairs/europeanandsovietaffairs-records/r19/40-170-7451593-R19-052-2018.pdf) |
| ソ連の見積もり | 誘導弾の車両は戦車に対して作戦の条件で約 4対1 の交換比 | 低(論文の紹介) | [The Soviet Anti-Tank Debate](https://www.scribd.com/doc/138731005/The-Soviet-Anti-Tank-Debate) |
| 反論 | 「NATO の誘導弾がワルシャワ条約の戦車の数の優位を打ち消す」という見方への反論(ゴーマン少将) | — | [CIA FOIA](https://www.cia.gov/readingroom/print/1822394) |

TODO(要裏取り):M47 ドラゴン(約 1,000m)・9M113 コンクルス(AT-5)・9M17(AT-2)・3M6(AT-1)・SS.11 の諸元(出典の候補:FM 100-2-3 の付録、Jane's、Wikipedia の各項)。TOW の最短 65m は FM 23-34 の要約で、版を確かめる。

### 2.2 主力戦車

| 項目 | 値 | 信頼度 | 出典 |
|---|---|---|---|
| T-72 と M60A1 | 1980年の米陸軍の研究(2014年に秘密解除)は、T-72 を火力と装甲で M60A1 より優れると判断した | 中 | [Sandboxx](https://www.sandboxx.us/news/in-1980-the-us-army-feared-russian-tanks-were-invincible/) |
| 主砲 | T-72 は 125mm 滑腔砲(2A46)、M60 は 105mm ライフル砲(M68) | 高 | [FAS T-72](https://man.fas.org/dod-101/sys/land/row/t72tank.htm)、[Wikipedia 2A46](https://en.wikipedia.org/wiki/2A46) |
| 熱線映像 | M60A3 TTS の AN/VSG-2 熱線映像照準器は1979年に欧州の部隊へ初めて配られた。M1 も熱線映像(FLIR)、T-72 は能動式の赤外線の暗視 | 中 | [Wikipedia M60](https://en.wikipedia.org/wiki/M60_tank)、[SlashGear](https://www.slashgear.com/1469455/t-72-vs-m1-abrams-tank-comparison-guide) |
| M1 の配備 | 1980年2月から部隊へ | 中 | 検索の要約(CW1 の前半) |

TODO(要裏取り):
- 各戦車の装甲厚の目安(車体・砲塔の正面の均質圧延鋼板の換算)と、主砲弾(APDS・APFSDS・HEAT)の距離ごとの貫通力。M48・M60・M60A1・M60A3・M1、T-54・T-55・T-62・T-64・T-72・T-80。出典の候補:Hunnicutt『Patton』『Abrams』、Zaloga『T-54/55』『T-62』『T-72』(Osprey New Vanguard)、FM 100-2-3 の付録
- 砲の安定装置:M60A1 の初期は不完全で行進間射撃は効かず、M60A1(AOS)・M60A3 で良くなったとされる。T-55 の STP-2 はあったが行進間射撃の当たりは低いとされる。M1・T-64B・T-72B 以後は行進間射撃が実用。いずれも確かめていない(出典の候補:同上、TRADOC の評価)
- 1962年の米の戦車大隊の戦車の数(ROAD は約54両とされる)と、ソ連の戦車連隊・自動車化狙撃兵連隊の戦車大隊の数(1980年は戦車連隊の小隊3両・自動車化狙撃兵連隊の戦車中隊は小隊4両とされる=battleorder.org の要約)

### 2.3 歩兵戦闘車と装甲兵員輸送車

TODO(要裏取り)。今回の検索では確かめられなかった。CW4 で入れるもの:
- 米:M113(1960〜)、M2 ブラッドレー(1981年〜。1980年の作戦ではまだ配られていない扱いか、配備直前の想定かをユーザーに確かめる)
- ソ:BTR-152・BTR-50P(1962年)、BTR-60PB(1960年代半ば以降に BTR-152 を置き換え=[DTIC ADA216368](https://apps.dtic.mil/sti/pdfs/ADA216368.pdf) の要約)、BMP-1(73mm 低圧砲と AT-3)、BMP-2(1980年代前半から)
- 出典の候補:FM 100-2-3、Zaloga『BMP Infantry Fighting Vehicle』

### 2.4 防空

| 項目 | 値 | 信頼度 | 出典 |
|---|---|---|---|
| 2K12 クーブ(SA-6) | 射程 3,000〜24,000m・高度 100〜15,000m(米陸軍の付録)。資料によって低い方は 30m、高い方は 11〜18km と割れる | 中 | [米陸軍軍事史センターの付録](https://webdoc.gwdg.de/ebook/p/2005/CMH_2/www.army.mil/cmh-pg/books/www/288a.htm)、[globalmilitary.net](https://www.globalmilitary.net/missiles/sa-6-gainful/) |
| 9K33 オサ(SA-8) | 有効射程 約8km・高度 6,500m まで | 低(1つの掲示板の表) | [DCS forum](https://forum.dcs.world/topic/345670-sam-threat-rings-unreliable) |

TODO(要裏取り):MIM-23 ホーク(射程・高度)、MIM-72 チャパラル、M163 バルカン(20mm)、ZSU-23-4 シルカ(有効射程 約2,500m とよく言われる)、9K32 ストレラ2(SA-7)、FIM-43 レッドアイ、S-75(SA-2)・2K11 クルーグ(SA-4)、1962年の野戦防空(米の M42 ダスター・ソの ZSU-57-2 と S-60 57mm)。出典の候補:FM 44-series、FM 100-2-3、Zaloga『Soviet Air Defence Missiles』

### 2.5 ヘリコプター

| 項目 | 値 | 信頼度 | 出典 |
|---|---|---|---|
| Mi-24 ハインド | 兵8人(か担架4・吊り下げ 2,400kg)。巡航 約310km/h | 中 | [Wikipedia Mi-24](https://en.wikipedia.org/wiki/Mil_Mi-24)、[FAS Mi-24](https://man.fas.org/dod-101/sys/ac/row/mi-24.htm) |
| UH-1 | 最大の速さ 約222km/h | 中 | [globalmilitary.net の比べ](https://www.globalmilitary.net/compare/aircraft/mi-24-hind-vs-uh-1-huey/) |

TODO(要裏取り):UH-1H の運べる兵の数(11〜14人とされる)、Mi-8 の兵の数(24人とされる)、CH-47、AH-1G(1962年にはまだない。1967年〜)・AH-1S/Q の TOW の数(8発とされる)、Mi-24 の 9M17 ファランガ(AT-2)、1962年のヘリコプター(H-21・H-34・UH-1A/B、Mi-4)。米の攻撃ヘリコプターの評価(統合攻撃ヘリコプター計測評価=[Wikipedia JAWS](https://en.wikipedia.org/wiki/Joint_Attack_Helicopter_Instrumented_Evaluation))と、M60A1 と TOW コブラを比べた陸軍の研究([DTIC ADB006705](https://apps.dtic.mil/sti/pdfs/ADB006705.pdf) ほか)は原文を見ていない

### 2.6 編制

| 項目 | 値 | 信頼度 | 出典 |
|---|---|---|---|
| ROAD 師団(1963年〜) | 師団の基幹(司令部・旅団司令部3・砲兵など)に、戦車・歩兵・空挺歩兵・機械化歩兵の大隊を組み合わせる。1963年に装甲歩兵大隊は機械化歩兵大隊に、中戦車大隊は「〇〇機甲連隊第〇大隊」に | 中 | [マクナマラからケネディへの覚書 1963年1月21日](https://history.state.gov/historicaldocuments/frus1961-63v07-09mSupp/d251)、[usarmygermany.com の ROAD 機械化歩兵師団](https://usarmygermany.com/Units/ROAD%20Mech%20Inf%20Div%201963.htm) |
| ソ連の自動車化狙撃兵師団 | 自動車化狙撃兵連隊3・戦車連隊1・砲兵連隊・地対空誘導弾の連隊・専門の大隊(時期は書いていない)。1968年の CIA の研究で約9,500人・主な装備品約2,600 | 中 | [Wikipedia Motor Rifle Troops](https://en.wikipedia.org/wiki/Motor_Rifle_Troops_(Soviet_Union))、[CIA 1968-03-01](https://www.cia.gov/readingroom/docs/1968-03-01.pdf) |
| 1960年代初めのソ連の師団の装備 | T-54・PT-76・BTR-50P/60P・BTR-152・BRDM(1961年の CIA の費用表) | 中 | [CIA FOIA 452471](https://www.cia.gov/readingroom/print/452471) |
| 師団の組織の最も詳しい資料 | 1970年11月の CIA の報告(自動車化狙撃兵師団と戦車師団の組織・大きさ・兵站) | — | [CIA 1970-11-01](https://cia.gov/readingroom/docs/1970-11-01.pdf) |
| 1980年頃のソ連の連隊 | FM 100-2-3 の第4章に BMP・BTR の連隊 | — | [FM 100-2-3](https://irp.fas.org/doddir/army/fm100-2-3.pdf) |
| 1970年代初めの戦車の数 | ワルシャワ条約 約14,000 両 対 NATO 約5,500 両 | 中 | [Wikipedia JAWS](https://en.wikipedia.org/wiki/Joint_Attack_Helicopter_Instrumented_Evaluation) |

TODO(要裏取り):ROAD の戦車大隊・機械化歩兵大隊の数(戦車約54両・M113 の歩兵大隊の中隊3〜4とされる。出典の候補:DTIC CORG-M-365 の ROAD の組織の図、TO&E 17-35E)、1962年のソ連の自動車化狙撃兵師団の表(CIA の1963年の文書)、Division 86 の機甲師団(戦車大隊6・機械化歩兵大隊4とされる=二次資料。戦車大隊58両は未確認=候補 DTIC ADA269724)、機甲騎兵連隊(騎兵大隊3・航空騎兵中隊)

### 2.7 フルダ峡谷(1980年)

| 項目 | 値 | 信頼度 | 出典 |
|---|---|---|---|
| 第11機甲騎兵連隊 | 1972年にヴェトナムから戻って第14機甲騎兵連隊と交代し、冷戦の終わりまでフルダ峡谷の偵察・警戒の任務。戦時は第5軍団が動員・展開するまでソ連の攻撃を遅らせる | 中 | [Wikipedia Fulda Gap](https://en.wikipedia.org/wiki/Fulda_Gap)、[usarmygermany.com の第11機甲騎兵連隊](https://usarmygermany.com/Units/ArmoredCav/USAREUR_11thACR.htm) |
| 最初の増援 | 1979年から、ヴィルトフレッケンの第8歩兵師団の第68機甲連隊第1大隊 | 中 | [Wikipedia Fulda Gap](https://en.wikipedia.org/wiki/Fulda_Gap) |
| 第5軍団 | 第3機甲師団と第8歩兵師団(機械化)。冷戦の終わりまで変わらず | 中 | 同上 |
| 向かいのソ連軍 | 第8親衛軍 | 中 | 同上 |

TODO(要裏取り):第8親衛軍の隷下の師団(第39・第57・第79親衛の自動車化狙撃兵・戦車師団とされる。1980年の構成)、第1親衛戦車軍との境、第5軍団の防御の計画(GDP)の陣地。出典の候補:Isby『Weapons and Tactics of the Soviet Army』、Feskov ほか『Советская Армия в годы «холодной войны»』、usarmygermany.com の各師団

### 2.8 対艦誘導弾

TODO(要裏取り)。CW6 で調べる:P-15 テルミート(SS-N-2 スティクス。1967年のエイラート撃沈)、RGM-84 ハープーン(1977年〜)、艦の防空(シースパロー・ファランクスは1980年頃)。出典の候補:Friedman『World Naval Weapons Systems』

## 3. ゲームへの落とし込みの案

数値はみな仮置き。CW2 以降で決める。

### 3.1 対戦車誘導弾(CW2)

武器に `guided` を足す(書かない武器は今までどおり):
```
guided: {
  guidance: "mclos" | "saclos",
  minRangeM: 500,          // これより近いと撃てない(帯の火力を0に)
  speedMps: 120,           // 飛ぶ時間 = 距離 ÷ 速さ。この間に射手が動く・制圧される・見失うと外れる
  hitAtRange: 0.5,         // 遠くでも落ちない当たり(帯の火力の代わり。距離による落ち方は小さく)
  trainingMultiplier: { green: 0.5, regular: 1, veteran: 1.2, elite: 1.3 }  // 手動指令は練度で大きく変わる
}
```
- 遠くでも当たりが落ちない(戦車砲は遠いほど落ちる)。だから遠い間合いは誘導弾、近い間合いは戦車砲が強い
- 撃つのは止まっているときだけ(戦闘移動では撃てない)
- 射手が撃たれる:撃つと位置が知られる(砲撃の対砲兵の標定と同じ考え)。飛ぶ間に制圧が大きくなると外れる(`suppressionMissAbove`)
- 煙・夜は見えなければ撃てない(熱線映像があれば撃てる)
- 1発の重みが大きいので、撃つ回数を弾数で持つ(砲弾の `basicLoadRounds` と同じ考え)。尽きたら撃てない

### 3.2 戦車の砲の安定装置と熱線映像(CW2)

編制表の要素に:
- `stabilized`(0〜1):動きながらの射撃の火力 = 今の `combatMoveFirepowerMultiplier` と 1 の間を、この割合で埋める(1962年の M60・T-55 は 0〜0.3、1980年の M1・T-64B は 0.8 くらい)
- `thermal: true`:夜・煙・霧での探知と射撃の倍率を和らげる(能動式の赤外線は夜だけ少し和らげる `activeIr`)

### 3.3 地対空誘導弾と低く飛ぶヘリコプター(CW3)

- `antiAir.radiusClasses` に誘導弾の段(ホーク・SA-6 は 20km 級、チャパラル・SA-8 は 5〜8km 級)を足す。武器の `antiAirRadiusM` で個別に書ける(今もある)
- 武器に高さの帯 `antiAirAltitude: "low" | "high" | "both"`。ヘリコプターは低く飛ぶので、高い所向けの誘導弾(ホーク・SA-6 の最短高度)には当たりにくく、機関砲・携帯式の誘導弾に弱い
- 対空の飽和(`airOps.flight.flakSaturation`)はそのまま使う

### 3.4 空中機動歩兵(CW3)

司令部コマンド `airAssault`(支援ポイント1つ。命令の種類は増やさない=設計の決まり9):
- シナリオの `airmobile` に前もって書いた部隊(とヘリコプターの数)を、前線の近くの降りる地点へ運ぶ。空挺降下と違い、運ぶのは味方の後ろから降りる地点まで、ターンの途中で降りる(ヘリコプターの速さで数分〜十数分)
- 行き帰りの道の上の敵の防空(機関砲・携帯式の誘導弾)が運ぶヘリコプターを撃ち、落ちた分だけ部隊の戦力が減る
- 降りた直後は展開した姿勢で、上陸と同じく少し混乱する(`landing` の考え方)
- 同じ部隊を後で拾い上げる(引き揚げ)は、同じコマンドの逆向き(CW3 で決める)

### 3.5 攻撃ヘリコプター(CW3)

航空司令部 `airOps` の役割に `attackHelicopter` を足す:
- 基地は前線から 20〜50km(地図の外)、往復が短く、1日の出撃の回数が多い、上空にいられる時間が長い
- 兵装は対戦車誘導弾(3.1 の当たりを使う)。地形に隠れて撃つので、戦闘機には狙われにくく、地上の機関砲・携帯式の誘導弾に弱い
- 要請(支援ポイント1つ)と武装偵察の両方で飛ぶ(今の攻撃機と同じ)

### 3.6 対艦誘導弾(CW6)

艦の武器に誘導弾(射程・速さ・索敵の情報が要る・迎撃の見込み)。海戦の仕組み(`sea/`)に足す。後で決める。

### 3.7 作戦(CW5)

- 1980年のフルダ:第11機甲騎兵連隊の遅滞戦 → 第3機甲師団・第8歩兵師団の増援 対 第8親衛軍の先頭の師団。勝利条件は遅滞戦(道の分かれを期限まで渡さない・敵の損耗)。夜は暗い時間。航空司令部(A-10・攻撃ヘリコプター 対 Su-17・Mi-24)
- 1962年の西ドイツ:同じ地図か近い地図で、M60・M113・ダスター・オネスト・ジョンなし(核なし)対 T-54/55・BTR-152・初期の誘導弾なし。誘導弾とヘリコプターの差が見えるように、1980年と並べて遊べるようにする
- 名簿(生成器の編成)`1962-cold-war`・`1980-cold-war` も作る(地域:西ドイツ)

## 4. CW2 で入れたこと(ユーザー判断 2026-12)

- ルールパック `cold-war`(`data/rulepacks/cold-war.json`、作り直しは `tools/rulepacks/build_cold_war_rulepack.py`)。ww1-korea の写しに下を足した。「調整中」の札つき
- 誘導弾:武器の `guided`(`guidance`・`minRangeM`・`speedMps`)とルールパックの `combat.guided`(`packages/sim-core/src/combat.ts` の `guidedHitMultiplier`)
  - 最短射程より近いと撃てない(`weaponPowerAt`)。動いたステップには撃たない
  - 当たりの倍率 = 練度(手動指令 未熟0.4・標準0.8・古参1.0・精鋭1.1、半自動指令 0.85〜1.1)× 射手の制圧(1 − 制圧 × 0.8)× 動く目標(1 − 1秒あたりの外れ × 飛ぶ時間。手動指令 2%、半自動指令 0.5%)
  - 遠くでも落ちない当たりは、武器の帯の power を平らに書いて表す(CW4 のデータで)
- 砲の安定装置:編制表の要素・装備品の `stabilized`(0〜1)。動きながらの射撃の倍率 `combatMoveFirepowerMultiplier`(0.7)と1の間を、要素ごとにこの割合だけ埋める。ユニットの欄の内訳「戦闘移動中の射撃」は安定装置と撃てない誘導弾の分を含めた比
- 暗視・熱線映像:編制表の要素・装備品の `sight` と、ルールパックの `detection.sights`(`detection.ts` の `sightOf`)。熱線映像=夜・霧・雨の視界を 0.8 まで・煙幕を通す見通しを 0.7 まで戻す。能動式の赤外線=夜の視界を 0.6 まで、ただし 800m まで。部隊のどれかの生きている要素が持てば部隊まるごとに効く
- 数値はすべて仮置き TODO(要裏取り)。試験 `packages/sim-core/test/cold-war.test.ts`
- まだ入れていないもの:撃った誘導弾の射手の位置が知られること、誘導弾の弾数(1発の重みが大きいので弾数で持つ案)、熱線映像が射撃(探知の外)にも効くこと。CW4 の装備品を入れて測ってから決める

## 5. 残りの確かめ

- 2.2〜2.5 の TODO の諸元を原文で確かめる(この環境で開けない所は、開ける出典で。開けなければ TODO のまま仮置き)
- 第8親衛軍の師団の構成と、第5軍団の陣地(CW5 で)

## 6. CW4 で入れたこと(ユーザー判断 2026-12)

装備品パック `cw-us`・`cw-su`(`data/weapons/cw-*.json`・`data/toe/cw-*.json`、作り直しは `tools/packs/build_cold_war.py`)。ID は年の入った頭(us62-・us80-・su62-・su80-、両方の年で使う物は uscw-・sucw-)。試験 `packages/sim-core/test/cold-war-packs.test.ts`。

### 6.1 足した仕組み:成形炸薬と複合装甲

- 武器の `heat`(成形炸薬の弾頭。RPG・無反動砲・誘導弾・BMP-1 の 73mm)と、装甲の `armorMm.heatMultiplier`(成形炸薬に対する厚さの倍率)。成形炸薬は貫通力をこの倍率で割って比べる(`toe.ts` の `platesPenetrationFactor`)。今までのパックは書いていないので変わらない
- M1 は 2.0(運動エネルギー弾に約350mm・成形炸薬に約700mm の見積もり、2.2)、T-64A は 1.4・T-72 は 1.3(仮置き)
- 装備品の種類に `apc`(装甲兵員輸送車)・`ifv`(歩兵戦闘車)・`atgm`(対戦車誘導弾)。図鑑の絵も足した

### 6.2 装備品(値と信頼度)

| 装備品 | 値 | 信頼度・出典 |
|---|---|---|
| M48A2 | 90mm、正面 実質200・砲塔180、安定装置なし | 低(Wikipedia・ゲームの資料) |
| M60(1962) | 105mm M392 APDS(2km 260mm)、正面 実質258 | 中(国防総省の比べの引用・Wikipedia) |
| M60A1(AOS)・M60A3(TTS) | 105mm M735(3km 380mm の仮置き)、安定装置 0.5・0.7、A3 は熱線映像 | 低(M735 は Steel Beasts の wiki で 3km 410mm、War Thunder の wiki で 2km 257mm と割れる) |
| M1(1980) | 正面 350・砲塔 400、成形炸薬の倍率 2.0、安定装置 0.9、熱線映像 | 低(Zaloga・CIA 1982 の見積もりの引用) |
| T-55 | 100mm(1962 は BR-412D 1km 185mm・1980 は 3BM8 2km 265mm)、正面 実質200、安定装置 0.3、能動式の赤外線 | 低(BR-412D は TODO、3BM8 はゲームの資料) |
| T-62 | 115mm 3BM3(1km 300・2km 270)、正面200・砲塔240、メテオールの安定装置 0.4 | 安定装置は中(FAS)、ほかは低 |
| T-64A・T-72 | 125mm 3BM22(2km 420mm。3BM15 の値が見つからず)、正面 335・305、成形炸薬の倍率 1.4・1.3 | 低(戦術ゲームの見積もりの表・Wikipedia の出典の要求つきの値) |
| TOW(BGM-71A) | SACLOS・65〜3,000m・290m/s・430mm | 中(2.1) |
| ドラゴン | SACLOS・65〜1,000m・450mm・100m/s | 射程は中、貫通は 400〜500 と割れる、速さは TODO |
| サガー | MCLOS・500〜3,000m・120m/s・400mm | 中(2.1) |
| スピゴット・スパンドレル | SACLOS・70〜2,000m・500mm / 100〜4,000m・550mm | 射程は中(FM の要約)、速さは TODO |
| RPG-7(PG-7V) | 300mm・有効 330m | 中(260〜330 と割れる) |
| SPG-9・B-10・M40・M67 | 300・240・400・350mm | 低〜中(Steel Beasts の wiki・Wikipedia、B-10・M67 は TODO) |
| BMP-1 | 正面30・側面16、73mm(330mm)とサガー | 装甲は 6〜33mm と割れる(低) |
| M113・BTR-60PB・BTR-152 | 正面 15・10・12 | 低(M113 のアルミの鋼の換算は TODO) |
| 2S1・2S3 | 122mm 15.2km・152mm 43.5kg 18.5km | 中(FAS ほか) |
| M109A1・M114 | 155mm 約43kg・18.1km / 14.6km | TODO |

威力の物差し:戦車砲は汎用の戦車砲 × 1両の割合 × 口径ごとの榴弾の倍率(90mm 1.2〜125mm 1.55)。1980年の戦車はレーザー測遠機・弾道計算機で 3km まで当たる帯。対戦車誘導弾は1基 汎用の対戦車砲の1門ぶん(0.33)を最大射程まで平らに、TOW・スパンドレルは2倍・スピゴットは1.5倍(当たりの落ち方はルールパックの `combat.guided`)。BMP-1 の 73mm は横風に弱いとされるので携行の対戦車火器の 0.7倍。すべて仮置き。

### 6.3 編制表(火器の数はほぼ仮置き)

- 米1962(ROAD):戦車大隊 54両(M48A2・M60)、機械化歩兵大隊(M113・M14・M20・90mm・106mm・81mm・4.2インチ)、野砲兵大隊(M114 18門)
- 米1980(H 系):戦車大隊 54両(M60A1・M60A3・M1)、機械化歩兵大隊(中隊にドラゴン9・TOW 2、対戦車中隊に ITV 12。低:同好の士の掲示板)、野砲兵大隊(M109A1 18門)、第11機甲騎兵連隊の大隊(騎兵中隊3・戦車中隊・自走砲中隊)
- ソ連1962:自動車化狙撃兵大隊(BTR-152 31両)、戦車大隊(T-55 31両)、砲兵大隊(M-30 18門)
- ソ連1980:自動車化狙撃兵大隊(BMP-1・BTR-60PB 各31両、120mm 迫撃砲・スピゴット・SPG-9・AGS-17)、戦車大隊(戦車連隊の T-64A・T-72 31両、自動車化狙撃兵連隊の T-62・T-55A 40両。中:AFW の分析)、対戦車中隊(9P148 9両)、砲兵大隊(2S1・2S3 18門)
- 出典の候補:FM 100-2-3(1984・1991)、TOE 7-45H・17-35H・17-105H、『Infantry Reference Data, ROAD』(1962年9月)、usarmygermany.com、Zaloga の Osprey、Isby『Weapons and Tactics of the Soviet Army』

### 6.4 汎用の編制表との比べ(試験の幅)

- 戦車大隊は汎用の戦車大隊の 0.8〜1.6 倍(500m の対装甲)。1980年は 2km の対装甲が1962年の2倍以上
- 1980年の機械化歩兵大隊・BMP の大隊は、誘導弾で 1.5km の対装甲の火力が同じ年の戦車大隊の 米5割・ソ8〜9割(汎用の機械化歩兵大隊の10倍以上)。1962年の大隊の5倍以上
- 砲兵大隊は 18門なので汎用の大隊の2〜3.4倍(間接射撃)

## 7. CW3a で入れたこと:地対空誘導弾と高さの帯(ユーザー判断 2026-12)

### 7.1 仕組み

- 武器の `antiAirAltitude`(狙える高さの帯):`low`=機関砲・携帯式の誘導弾、`high`=ホーク・SA-6 のような高い所向けの誘導弾、`both`=SA-8・S-60 など(書かない武器も both)
- 航空隊の編制表の `air.altitude`(飛ぶ高さ):`low`=地形に隠れて低く飛ぶヘリコプター(CW3b で使う)、`medium`(省略)、`high`
- 倍率はルールパックの `antiAir.altitude`(cold-war だけに書く。ほかのルールパックは倍率なし)。仮置き:
  - low の武器 × 高い所の機 = 0.2(届かない)
  - high の武器 × 低く飛ぶ機 = 0.3(最低の高さより下・電探の陰)
  - ほかの組 = 1
- 航空司令部の対空砲火(`airops/flights.ts`)は、攻撃する編隊の機の高さで数える。前の空(`rules.air`)と庇護は medium のまま
- 誘導弾の届く半径は武器の `antiAirRadiusM` で書く(半径の段 `radiusClasses` には足さない。1基の対空の力と届く距離が比例しないため)。誘導弾は地上を撃たない(火力0)
- 装備品の種類に `sam`(地対空誘導弾)を足した。図鑑に絵

### 7.2 装備品(値はすべて仮置き。TODO(要裏取り):FM 44-1、FM 100-2-3、Zaloga『Soviet Air Defence Weapons』、Jane's Land-Based Air Defence、各兵器の Wikipedia)

対空の力は1門・1基あたり。物差しは前からの 40mm ボフォース 0.5・90mm 高射砲 1.0。対空砲火の飽和(`airOps.flight.flakSaturation` 5)があるので、厚く置いても損耗は頭打ち。

| 装備品 | 年 | 対空の力 | 届く半径 | 高さの帯 | 根拠 |
|---|---|---|---|---|---|
| M55 12.7mm 4連装 | 1962・1980 | 0.4 | 1,000m | low | 有効 約1,000m(低) |
| M42 ダスター 40mm 連装 | 1962 | 1.0 | 2,500m | low | 光学照準、有効 2〜3km(低) |
| M163 バルカン 20mm | 1980 | 0.8 | 1,500m | low | 有効 1.2〜1.5km(低) |
| レッドアイ FIM-43 | 1980 | 0.4 | 4,500m | low | 約4.5km(低) |
| チャパラル MIM-72 | 1980 | 1.0 | 6,000m | both | 6〜9km(低) |
| ホーク MIM-23 | 1962・1980 | 1.5 | 20km | high | 最大 25〜40km・最低の高さ 約60m(低) |
| ZPU-4 14.5mm | 1962・1980 | 0.4 | 1,400m | low | 約1.4km(低) |
| S-60 57mm | 1962 | 0.6 | 4,000m | both | 電探の指示、約4km(低) |
| ZSU-57-2 | 1962 | 0.7 | 4,000m | both | 光学照準(低) |
| ZSU-23-4 シルカ | 1980 | 1.2 | 2,500m | low | 約2.5km(中) |
| SA-7 ストレラ2 | 1980 | 0.35 | 3,500m | low | 約3.7km(中) |
| SA-9 ストレラ1 | 1980 | 0.8 | 4,200m | low | 約4.2km(低) |
| SA-8 オサ | 1980 | 1.5 | 9,000m | both | 約10km・低い所にも(中) |
| SA-6 クーブ | 1980 | 1.5 | 20km | high | 約24km・最低の高さ 50〜100m(中) |

1962年のソ連の前線の SA-2 は入れていない(軍・前線の部隊で、師団の戦いに出ない。TODO(要裏取り))。

### 7.3 編制表(数はすべて仮置き)

- 米:師団の防空砲兵大隊 1962年 `us62-ada-bn`(M42 の中隊4 × 8両・M55 4)、1980年 `us80-ada-bn`(チャパラルの中隊2・バルカンの中隊2 × 12両)、軍団のホーク大隊 `uscw-hawk-bn`(中隊3 × 発射機6)。1980年の戦車大隊・機械化歩兵大隊の本部中隊にレッドアイの班5(TODO(要裏取り):TOE 44-325・44-235・17-35H・7-45H)
- ソ:1962年の師団の高射砲大隊 `su62-aa-bn-s60`(S-60 18門)・連隊の防空中隊 `su62-aa-bty`(ZSU-57-2 4・ZPU-4 4)、1980年の連隊の防空中隊 `su80-aa-bty`(ZSU-23-4 4・SA-9 4。よく引かれる形=低)・師団の高射誘導弾連隊 `su80-sam-regt-sa6`・`-sa8`(中隊5 × 発射機4)。1980年の自動車化狙撃兵大隊の本部に SA-7 3

試験は `packages/sim-core/test/cold-war-air-defence.test.ts`。

## 8. CW3b で入れたこと:攻撃ヘリコプター(ユーザー判断 2026-12)

### 8.1 仕組み
- ヘリコプターは盤上の部隊ではなく、航空司令部(`rules.airForces`)の飛行隊。地上の要請(近接支援)と武装偵察で飛ぶ。
- 役割 `attackHelicopter`(ルールパック cold-war の `airOps.roles`):1機1日3回・積み直し30分・4機の編隊・上空40分・**攻撃にかける時間15分**(役割の `strikeMinutes`。戦闘爆撃機は `flight.strikeMinutes` の5分)。地形に隠れて止まり、誘導弾を1発ずつ撃つので長くとどまる。基地は前線の20〜50km 後ろで、往復が短いぶん回数を増やした。数値はすべて仮置き。TODO(要裏取り):FM 1-112(攻撃ヘリコプターの運用)、FM 17-50。
- 低く飛ぶ機は戦闘機に撃ちにくい:`airOps.flight.altitudeAirCombatTaken.low` 0.3(空戦で受ける損害の倍率。地形に隠れる。仮置き)。
- 対空砲火は CW3a の高さの帯がそのまま効く(ヘリコプターの編制表は `air.altitude: "low"`。SA-6・ホークのような高い所向けの誘導弾には 0.3 倍、機関砲・携帯式には満の力)。ただし攻撃の時間が3倍なので、1回の出撃で浴びる対空砲火は戦闘爆撃機とあまり変わらない。

### 8.2 機種(仮置き)

| 編制表 | 機 | 武装(1機) | 速さ・行動半径 | 耐久 |
|---|---|---|---|---|
| `us80-ah1s` | AH-1S | TOW 8・2.75インチ・ロケット弾・20mm 機関砲 | 230km/h・120km | 2.0 |
| `su80-mi24d` | Mi-24D | AT-2 スワッター 4・S-5 ロケット弾・12.7mm 機関銃 | 270km/h・160km | 3.0 |

- 値の出典候補:Jane's All the World's Aircraft 1980–81、FM 1-112。どれも TODO(要裏取り)。
- 1962年は攻撃ヘリコプターなし(AH-1G は1967年、Mi-24 は1972年から)。

### 8.3 残したこと
- 航空司令部の攻撃は武器の対装甲の効き(`weaponEffectAgainst`)だけを見て、貫通力・成形炸薬の倍率(`armorMm.heatMultiplier`)を見ない。ヘリコプターの TOW も M1 の複合装甲で割り引かれない。TODO。
- 1980年の固定翼(A-10・Su-17 など)は CW5 で作る。
- 試験 `cold-war-helicopters.test.ts`(戦車大隊への1回の攻撃の損害が戦闘爆撃機の1.5倍より大きい・戦闘機に襲われても落ちにくい・SA-6 の上で同じ時間あたり落ちにくい)。
