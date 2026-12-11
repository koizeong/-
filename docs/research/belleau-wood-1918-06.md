# ベローの森の戦い 1918年6月6日(シナリオ v0 の根拠)

シナリオ:`data/scenarios/belleau-wood-1918-06-06.json`(作り直しは `tools/scenarios/build_belleau_wood_1918_06_06.py`)。
第一次大戦のルールパック `ww1`(`docs/research/ww1-tanks-trenches.md`)で戦う2つ目の作戦。

## 1. あらまし(確かめたこと)

- 独の春季攻勢の3つ目(ブリュッヒャー=ヨルク作戦)がマルヌ川の手前のシャトー=ティエリで止まり、米第2師団の第4海兵旅団(第5・第6海兵連隊)がパリへの道をふさいだ。
- 6月6日 03:45、第5海兵連隊の第1大隊と仏軍がトルシーを見下ろす142高地を攻め、昼までに取って逆襲をしのいだ。昼までの損害は士官16・兵544(Marine Corps University の小史)。
- 同日 17:00、第6海兵連隊がベローの森とブーレシュを攻めた。ブーレシュは取ったが、森の攻撃は機関銃に止められた。海兵隊のこの日の損害は 1,087 名で、それまでの歴史で最悪の1日。
- 相手は独第28師団と第237師団(HistoryNet)。森を取り切ったのは6月26日。

出典:
- Marine Corps University「Belleau Wood」小史 https://www.usmcu.edu/Portals/218/HD/Brief%20Histories/Belleau%20Wood.pdf
- Marine Corps History 2018年冬「How Will the Americans Behave in a Pitched Battle」 https://www.usmcu.edu/Outreach/Marine-Corps-University-Press/MCH/Marine-Corps-History-Winter-2018/-How-Will-the-Americans-Behave-in-a-Pitched-Battle-/
- Wikipedia「Battle of Belleau Wood」 https://en.wikipedia.org/wiki/Battle_of_Belleau_Wood
- ABMC のベローの森の遊歩道の地図(2019年) https://abmc.gov/sites/default/files/2020-12/Belleau%20Wood%20%20Trail%20Map%20%282019%20brochure%29.pdf
- HistoryNet「Belleau Wood: One Man's Initiation」 https://historynet.com/belleau-wood-one-mans-initiation/

食い違い:142高地を取った大隊を War on the Rocks は第6海兵連隊の第1大隊(1/6)とするが、Wikipedia と Marine Corps University は第5海兵連隊の第1大隊(1/5)。シナリオは後者。

## 2. 地図

- 村の座標:リュシー=ル=ボカージュ 49.0575, 3.2794、ブーレシュ 49.0642, 3.3103、ベロー 49.0844, 3.2936(Wikipedia の各村の記事・cartesfrance)。
- 森:エーヌ=マルヌ米軍墓地(49.0794, 3.2914)の南。輪郭は南北およそ 1.3km・東西 1km の長方形で置いた(TODO(要裏取り):ABMC の遊歩道の地図で輪郭を)。
- 142高地:リュシーの北西およそ 1.5km に置いた(TODO(要裏取り):シャンピヨン・トルシーの座標と高地の位置)。
- ほかの高地・森は概略の自動生成(史実の地形ではない)。

## 3. 部隊(仮置きが多い)

| 部隊 | 編制表 | 根拠 |
|---|---|---|
| 第5・第6海兵連隊 | `us-ir-1918` | 海兵連隊は陸軍の1918年の歩兵連隊と同じ3個大隊・12個中隊。第6機関銃大隊は入れていない(TODO(要裏取り)) |
| 第2野砲旅団 | `fr-art-grp-75` ×2 | 75mm 野砲 Mle 1897。第17野砲連隊の 155mm と門数は TODO(要裏取り) |
| 第2工兵連隊・師団の騎兵 | 自動(`divisional_troops`) | 第2工兵連隊は6月に森で歩兵として戦った |
| 森・142高地・ブーレシュの独軍 | `de-ir-1918`(戦力 0.6・0.4・0.3) | 連隊の名前・大きさは TODO(要裏取り)(候補:第237師団の第460・第461歩兵連隊、第197師団) |
| 独の砲兵 | `de-art-abt-1918` ×2 | 数は TODO(要裏取り) |
| 逆襲 | `de-ir-1918` 戦力 0.5 ×2(4ターン目・12ターン目) | 142高地への逆襲の大きさ・時刻は TODO(要裏取り) |

独の師団直轄の工兵・捜索は、師団の割り当てが確かめられないので足していない(`divisional_troops.SKIP`)。

## 4. 勝敗と AI 同士の結果

- 米:142高地とブーレシュで限定的、森も取れば決定的(史実は限定的)。独:森とブーレシュを保てば限定的、142高地も保てば決定的。
- AI 同士 6戦(シード1〜6):米の限定的1・引き分け4・独の決定的1。米の損耗 8〜18%(史実の海兵隊の1日の損害は旅団のおよそ1割強)、独 1〜8%。
- 独の師団直轄の2部隊を入れた形では独の決定的4・限定的1・米の限定的1だった。米の AI は 10km の小さな地図で敵の部隊が多いと「囲まれかけ」と見て南の端へ下がり(`packages/ai/src/exposure.ts`)、目標の取り合いにならなかった。カンティニーの独寄りも同じ原因が疑われる(残りの課題)。

### AI の総攻撃の直しの後(`docs/research/michael-1918-03.md` の4)

- 6戦:米の決定的2・限定的2・引き分け2。米の損耗 4〜18%・独 2〜15%。森まで取る回が出て、史実(限定的)より米寄りになった。
