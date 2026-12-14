# 天王星作戦・セラフィモヴィチの橋頭堡 1942年11月19〜20日 — 2人用の作戦 v0 の根拠

2人用の作戦(両陣営に指揮区分2つずつ)。ソ連軍は第1戦車軍団と第47親衛・第119狙撃兵師団(西)、第26戦車軍団と第14親衛狙撃兵師団・砲兵(東)、枢軸軍はルーマニア第2軍団と第1機甲師団(西)、ルーマニア第5軍団と独第22装甲師団(東)を分けて受け持つ。
シナリオは `data/scenarios/uranus-serafimovich-1942-11-19.json`、作り直しは `tools/scenarios/build_uranus_serafimovich_1942_11_19.py`。

## 経過(要約。検索の要約で確かめた分)

- 第5戦車軍はセラフィモヴィチの橋頭堡からルーマニア第3軍の左の翼を、第21軍はクレツカヤから右の翼を攻めた(第1親衛軍はイタリア第8軍を釘付けにした)
- 大きく成功したのは第26戦車軍団で、第8騎兵軍団も一部成功した。第26戦車軍団はルーマニアの第5・第14歩兵師団を押しのけ、ルーマニア軍団の司令部のあったペレラゾフスキーに着いた
- ルーマニアの戦車師団は第5戦車軍を止めに投じられたが、たやすく押しのけられた。第22装甲師団の残りとルーマニア軍はボリシエ・ドンシチンキで守りについた
- 22日の夜明けに第26戦車軍団の先遣隊がカラチの近くのドン川の橋に着き、23日 16:00 に第4機械化軍団と手をつないだ
- 第47親衛狙撃兵師団の受け持ち、各師団の位置と時刻、ルーマニア軍の連隊の番号は検索の要約では確かめられなかった(TODO(要裏取り):Glantz・House『Endgame at Stalingrad』1巻、Axworthy『Third Axis, Fourth Ally』)
- 霧と雪で航空はほとんど飛ばなかったとされる(TODO(要裏取り))

## 兵力と置き方(概略)

- ソ連:第47親衛・第119・第14親衛狙撃兵師団(1師団を2つの駒。狙撃兵連隊の編制表・戦力9割)、第1戦車軍団(第89・第117・第159戦車旅団)と第26戦車軍団(第19・第157・第216戦車旅団)は橋頭堡の後ろで縦隊、砲兵3つ。増援に20日の第8騎兵軍団(狙撃兵連隊で代える)
- 枢軸:ルーマニア軍の編制表はないので、独の1942年の歩兵連隊・砲兵・対戦車・35(t) の大隊を未熟・戦力6〜8割で代える(戦役「スターリングラードの包囲」と同じやり方)。第14・第5歩兵師団の連隊3つずつ(陣地2・1)、第9歩兵師団の連隊、各師団の砲兵、対戦車砲の大隊、軍の重砲。増援に独第22装甲師団(第204戦車連隊・第129装甲擲弾兵連隊。戦力3〜4割・燃料5割)とルーマニア第1機甲師団(19日の昼すぎ)、ルーマニア第15歩兵師団の連隊(20日)
- 師団直轄の工兵・捜索・対空は足さない(`divisional_troops.SKIP`。1師団を2つの駒にしたソ連、代わりの編制表のルーマニア軍、戦車の少ない第22装甲師団)。軍団の重高射砲は自動
- 地図:36×28km・400m のセル。北の端にドン川、ステップを刻む谷の小川2本、第2線の高み、村3つ。位置は概略、ほかは自動の概略
- 天候:始めは霧、11時から雪と曇りと霧。航空司令部は置かない

## 勝利条件

- 目標の保持:橋頭堡1・第1線(西)1・第1線(東)1・第2線の高み2・南の道の分かれ2・ペレラゾフスキーへの道3
- ソ連(急ぎ度1):敵の損耗40%で2点。決定的10点(第2線・道の分かれ・ペレラゾフスキーへの道)、限定的5点(第2線)
- 枢軸:敵の損耗30%で2点。決定的8点(第1線の東西・第2線)、限定的5点(第2線・ペレラゾフスキーへの道)
- 史実の結果(`historicalOutcome`):ソ連の決定的勝利

## AI 同士の結果(10戦)

- ソの決定的4・ソの限定的4・枢軸の限定的1・引き分け1。損耗はソ 2〜10%・枢軸 29〜58%
- 史実どおりソ連寄り。ソ連の損耗は史実(戦車軍団は突破の後の数日で多くの戦車を失った)より軽い

## 出典

- [Operation Uranus(Wikipedia)](https://Wikipedia.com/wiki/Operation_Uranus)
- [Operation Uranus Soviet order of battle(Wikipedia)](https://www.wikipedia.com/wiki/Operation_Uranus_Soviet_order_of_battle)
- [Operation Blau – Part Four: The Soviet Counterattack(historyofwar.org)](https://www.historyofwar.org/articles/battles_stalingrad_4_soviet_offensive.html)
- [World of Tanks history section: 5th Tank Army(Tank Archives)](https://www.tankarchives.com/2017/01/world-of-tanks-history-section-5th-tank.html)
- [Operation Uranus: Marshal Georgi Zhukov's Stalingrad Trap(Warfare History Network)](https://warfarehistorynetwork.com/article/operation-uranus-marshal-georgi-zhukovs-stalingrad-trap/)
- [Operation Uranus – Closing the Jaws of the Trap(warhistory.org)](https://warhistory.org/2017/04/25/operation-uranus-closing-the-jaws-of-the-trap/)
