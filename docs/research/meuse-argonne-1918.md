# ムーズ=アルゴンヌ攻勢 1918年9月26日〜11月11日(戦役 v0・概略図)

作り直し:`tools/campaigns/build_meuse_argonne_1918.py` → `data/campaigns/meuse-argonne-1918.json`。生成器の編成 `1918-west`(ルールパック ww1)に米のパック `us` を足した。

## 1. 確かめたこと(検索結果の要約)

- パーシングは3つの段で攻める計画だった。第1段はモンフォコンを取って主陣地のクリームヒルト陣地へ、第2段は北へロマーニュ、最後の段(11月1日〜)はムーズ川の東の高地を払う(ABMC の教材・UCF の要約)。
- 独の陣地は3つ:第1のエッツェル=ギーゼルヘア陣地(モンフォコンを含む)、第2で最も強いクリームヒルト陣地(ヒンデンブルク線の一部。ロマーニュとキュネルの高地)、その約5km 北のフライア陣地(ABMC)。
- 9月26日の第1線(右から):第3軍団=第33・第80・第4師団、第5軍団=第79・第37・第91師団、第1軍団=第35・第28・第77師団(ABMC・米陸軍の地図の説明)。第1線に9個師団、予備に5個師団(warfarehistorynetwork)。
- 独は第1線に5個師団・予備に12個師団で、ガルヴィッツが数日のうちに6個師団ほどを投じた。相手は独の第5軍と第3軍(warfarehistorynetwork・army.mil)。
- 初日に最も深く進んだのは右の第3軍団(第33・第80師団、約8km)。
- 10月14日、ロマーニュとキュネルの高地を取り、コート・ダム・マリーの堡塁を落としてヒンデンブルク線を破った。ロマーニュの墓地は第32・第5師団が取った土地(ABMC)。
- 11月1日から最後の段。第5軍団がバリクールの高地を取り、2日までにビュザンシーに届いた。11月10日ころにセダンの鉄道を断った(ABMC・1919年の仏語の資料・UCF)。

出典:
- [Meuse–Argonne offensive (Wikipedia)](https://en.wikipedia.com/wiki/Meuse-Argonne)
- [ABMC, Teaching and Mapping the Geography of the Meuse-Argonne Offensive](https://abmc.gov/education/teaching-aid/teaching-and-mapping-geography-meuse-argonne-offensive-where-why-there)
- [ABMC, American Armies and Battlefields in Europe, Section 4](https://Abmc.gov/sites/default/files/publications/Section4.pdf)
- [ABMC, Meuse-Argonne American Cemetery brochure](https://abmc.gov/sites/default/files/2024-11/EN_MAAC_Brochure_2024-05.pdf)
- [UCF, Meuse-Argonne Offensive](https://vlp.cah.ucf.edu/popups/maoffensive.html)
- [Warfare History Network, Pershing pushes for Meuse-Argonne](https://warfarehistorynetwork.com/article/world-war-i-western-front-general-pershing-pushes-for-meuse-argonne/)
- [army.mil, Final Allied offensive of World War I](https://www.army.mil/article/212491)
- [Britannica, battles of the Meuse-Argonne](https://www.britannica.com/event/battles-of-the-Meuse-Argonne)

確かめられなかったこと(TODO(要裏取り)):予備の5個師団と10月・11月に入った師団の名と日付(第32・第5のほか)、独の師団の名と強さ、砲の数、戦車の稼働数、段階ごとの天候、町の座標。
出典候補:米陸軍軍史センター『The Meuse-Argonne Offensive』、ABMC『American Armies and Battlefields in Europe』、Ferrell『America's Deadliest Battle』、Lengel『To Conquer Hell』。

## 2. 戦役の作り

- 1段階は4日、12段階(9月26日〜11月11日)。23の地域:連合の後方3つ(サント=ムヌー・クレルモン・ヴェルダン=補給の源)、出発の線3つ、独の第1の陣地5つ、クリームヒルト陣地のあたり5つ、フライア陣地と後方5つ、独の補給の源2つ(セダン・モンメディ)。アルゴンヌの森とグランプレは深い森の地形の傾向(冬のアルデンヌ。雪は季節で置かないので出ない)。
- 築城した地域:独の第1の陣地(アルゴンヌの森・モンフォコン)・クリームヒルト陣地(ロマーニュ・キュネル・ランドル・グランプレ)・ムーズ高地は独の塹壕線、ヴェルダンは連合の塹壕線(AI 同士で独がヴェルダンへ攻めかかり続けたため。仏の要塞の町)。
- 部隊:米の師団は1918年の歩兵連隊2つ(旅団ほど。初日の師団は未熟、第28師団は標準)。独の師団は1918年の歩兵連隊1つ(戦力0.75〜0.9)。仏第4軍の一部(西)と仏第17軍団(ムーズ川の東)は仏の1918年の歩兵連隊2つずつ。第304戦車旅団はルノー FT の大隊1つ(戦力0.7)。砲兵は `add_artillery` で米仏は部隊4つにつき75mm の砲兵群1つ、独は3つにつき野砲兵大隊1つ(目安)。
- 増援:第32師団(9月30日。古参)・第5師団(10月8日)・10月の増援(歩兵連隊4つ、10月2日。古参)・11月1日の攻撃の師団(連隊3つ、10月24日)。独は投じられた予備の6個師団(9月28日)と、10月の4個師団(10月12日)。日付の多くは見立て。
- 地形の寄せ(`tools/campaigns/historical_terrain.py`):モンフォコンの丘、コート・ダム・マリー、キュネルの高地、アルゴンヌの森、エール川、バリクールの高地、ムーズ川(大河)、ムーズ高地、セダンの町。
- 補給:米は道の渋滞で弾が届かなかったので、弾薬・燃料の戻りを8割まで(仮置き)。独は燃料6割。補充は米3%・独2%。
- 勝利の条件:米仏はロマーニュとキュネル(クリームヒルト陣地)で限定的、ビュザンシー・ボーモンまで進めば決定的(史実)。独はロマーニュを保てば限定的、モンフォコン・ロマーニュ・キュネルを保てば決定的。

## 3. AI 同士の結果(3戦)

| 段階 | 結果 |
|---|---|
| 最初(独の師団の戦力0.6〜0.75) | 連合の決定的3(独の損耗73〜79%、セダンまで落ちる) |
| 独の師団 0.75〜0.9、米の11月の増援を3つに | 引き分け3(独がヴェルダンへ攻めかかり続け、クリームヒルト陣地を取り返す) |
| 独の師団 0.75〜0.85、ヴェルダンを塹壕線に | **連合の決定的3**(損耗 米18〜30%・独53〜75%) |

史実の勝敗どおり。クリームヒルト陣地は8〜10段階目(10月24日〜11月3日)に落ち、史実(10月14日=5段階目)より遅い。独の損耗は史実より大きい。値の差でぶれやすい(独の師団の戦力 0.05 で引き分けと決定的が入れ替わる)。
