# エル・ゲッタールの戦い 1943年3月23〜24日 — 2人用の作戦 v0 の根拠

2人用の作戦(各陣営2つの指揮区分)。シナリオは `data/scenarios/el-guettar-1943-03-23.json`、作り直しは `tools/scenarios/build_el_guettar_1943_03_23.py`。

## 経過(検索の要約で確かめた分)

- 23日の夜明け前に第10装甲師団の攻撃が始まり、06:00ごろ約50両の戦車が東の峠からエル・ゲッタールの谷へ出た
- 米の砲兵と対戦車砲、着いたばかりの M10 戦車駆逐車(31両)が撃ち、約1時間で多くを撃破。09:00ごろ独軍は谷から退いた(第10装甲師団は約30両を失ったとする記述)
- 第601戦車駆逐大隊は M3 75mm の半装軌の戦車駆逐車31両のうち21両を失った
- 336高地には第18歩兵連隊の指揮所があった。夜に浸透して336高地の敵の陣地を回り込み、400人以上を捕らえたとする記述もある(どの連隊が取ったかは資料で割れる)
- 戦い全体の戦車の損失は資料で大きく割れる(米22・枢軸37 とするもの、ほか)

## シナリオでの表し方

- 地図 32×28km・400m のセル。谷の北と南の山並みは通れない高地(概略。TODO(要裏取り):地形・位置)
- 米:第1歩兵師団の3つの連隊とレンジャー、師団砲兵と第2軍団の155mm、第601(M10 で代える)・第899戦車駆逐大隊。24日に第1機甲師団の戦車の一部(来たかは TODO(要裏取り))
- 枢軸:第10装甲師団(戦車連隊は戦力0.5≒約50両)、チェンタウロ師団の第7ベルサリエリ連隊と砲兵・戦車、夕方に戦車の残り、24日に独の戦闘団(TODO(要裏取り))
- 指揮区分:米=道の北(第16・第26連隊・砲兵・戦車駆逐)と南(第18連隊・レンジャー)、枢軸=第10装甲師団とチェンタウロ師団
- 勝利条件:枢軸は336高地と砲兵陣地を取れば限定的、または米に12%の損耗を強いれば限定的。米は2つを守れば限定的、加えてケダブの涸れ川と枢軸の損耗30%で決定的

## AI 同士の結果

- 始め:4戦で米の限定的3・決定的1、米の損耗3〜9%・枢軸35〜40%と一方的
- 枢軸の限定的を「米の損耗12%」へ(史実どおり高地を取れなくても、米に血を流させれば引き分け以上の道を残す)
- 直した後:4戦で米の限定的2・決定的1・引き分け1(米の損耗3〜12%・枢軸19〜35%)。史実の勝敗どおり

## 残りの裏取り

- 第10装甲師団の戦車の数と、23日の夕方の2度目の攻撃に出た部隊。出典候補:Howe『Northwest Africa』(米陸軍公刊戦史)の29章、第1歩兵師団の戦闘報告
- 336高地・369高地の位置と、取った連隊

Sources:
- [Battle of El Guettar (Wikipedia)](https://en.wikipedia.org/wiki/Battle_of_El_Guettar)
- [American Tank Destroyers at El Guettar (Warfare History Network)](https://warfarehistorynetwork.com/article/american-tank-destroyers-at-el-guettar/)
- [US II Corps at El Guettar (The National WWII Museum)](https://www.nationalww2museum.org/war/articles/us-ii-corps-el-guettar)
- [Remembering the Fight at El Guettar (ABMC)](https://www.abmc.gov/news-events/news/north-africa-campaign-remembering-fight-el-guettar)
