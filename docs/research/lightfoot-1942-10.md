# ライトフット作戦(第二次エル・アラメイン)1942年10月23〜25日 — 4人用の作戦 v0 の根拠

4人用の大地図の作戦(各陣営4つの指揮区分)。シナリオは `data/scenarios/lightfoot-1942-10-23.json`、作り直しは `tools/scenarios/build_lightfoot_1942_10_23.py`。

## 経過(検索の要約で確かめた分)

- モントゴメリーは北で枢軸の地雷原に2本の回廊を開くつもりだった。1本は第2ニュージーランド師団の正面を南西へミテイリヤ尾根の真ん中へ、もう1本は西へ
- 北の主攻は第30軍団、南は第13軍団、第10軍団(ラムズデン)は戦果の拡張に待つ。第30軍団長はリースとする資料とノリーとする要約があり割れている(ここでは第二次エル・アラメインの時のリース。TODO(要裏取り))
- 歩兵は通路を開いたが予定より遅く、ミテイリヤでは尾根とその先に通路が開かなかった
- 26日までに第30軍団は地雷原の向こうに橋頭堡を作り、キドニー尾根(地雷原の奥の端の小さな高み)を取った
- ミテイリヤの辺りは第164軽師団とトレント師団が守っていた
- 戦いは23日に始まり、終わりの日は資料で11月4・5・11日と割れる

## シナリオでの表し方

- 地図 50×64km・400m のセル。北の端は地中海、南の端はカッタラ低地の崖(通れない)。尾根・地雷原の帯は概略
- 23日 21:00〜25日 18:00、1時間ごと(夜は暗い時間。満月に近い月明かりは表さない)
- 英連邦:第30軍団(豪第9・第51ハイランド・第2ニュージーランド・南ア第1・第4インド師団の旅団、第9・第23機甲旅団、砲兵)、第10軍団(第1・第10機甲師団の機甲旅団・自動車化旅団)、第13軍団(第50・第44師団の旅団、ギリシア旅団、第7機甲師団の2つの旅団、自由フランス旅団)。旅団を1つの駒に。ギリシア・自由フランスの旅団は英の旅団の編制表で代える
- 枢軸:北に第164軽師団の3つの連隊とトレント師団の2つの連隊(交互に)、対戦車砲の幕、後ろに第15装甲師団とリットリオ、予備に第90軽師団とトリエステ、南にボローニャ・ブレシア・パヴィア・フォルゴーレ・ラムケ旅団、後ろに第21装甲師団とアリエテ。燃料6割・弾8割
- 地雷原(悪魔の園):前線の西 600m の第1の帯(全正面)と、北の 3.5km の第2の帯。どちらも薄い(light)
- 指揮区分:英=第30軍団の北/南/第10軍団/第13軍団、枢軸=北の歩兵/北の装甲と予備/中と南の歩兵/南の装甲
- 勝利条件:目標は29地点1・キドニー尾根2・ミテイリヤ尾根2・ムナシブ1・ヒメイマト1(枢軸)とルウェイサト尾根1(英)。英はミテイリヤで限定的、加えてキドニー・29地点で決定的。枢軸はミテイリヤとキドニーを保てば限定的

## AI 同士の結果

- 始めは第90軽師団の2つの連隊が海の上に出たので、ガザルの近くへ直接置いた
- 4戦で英の限定的2・決定的1・引き分け1(史実は英の限定的=回廊は開いたが機甲は尾根の先へ出られなかった)
- 損耗は英12〜18%・枢軸23〜30%。1試合 約50〜65秒

## 残りの裏取り

- 各旅団・連隊の位置と戦力、地雷原の帯の位置と深さ、砂漠空軍と枢軸の航空の機数。出典候補:Playfair『The Mediterranean and Middle East』4巻、Walker『Alam Halfa and Alamein』、Maughan『Tobruk and El Alamein』

Sources:
- [Second Battle of El Alamein order of battle (Wikipedia)](https://www.Wikipedia.org/wiki/Second_Battle_of_El_Alamein_order_of_battle)
- [Defence of Outpost Snipe (Wikipedia)](https://en.wikipedia.com/wiki/Outpost_Snipe)
- [Second Battle of El Alamein (IWM)](https://www.iwm.org.uk/history/second-world-war/north-africa-campaign/second-battle-of-el-alamein)
- [How the Second Battle of El Alamein was won (IWM)](https://www.iwm.org.uk/history/how-the-second-battle-of-el-alamein-was-won)
- [Schneck, 6th New Zealand Brigade minefield breaching (DTIC)](https://apps.dtic.mil/sti/pdfs/ADA447540.pdf)
- [London Gazette, Alexander's despatch](https://www.thegazette.co.uk/London/issue/38196/supplement/854/data.pdf)
- [Cambridge excerpt (9780521194808)](https://assets.cambridge.org/97805211/94808/excerpt/9780521194808_excerpt.pdf)
