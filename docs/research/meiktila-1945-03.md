# メイクテーラの飛行場の争奪 1945年3月18〜19日 — 2人用の作戦 v0 の根拠

2人用の作戦(各陣営2つの指揮区分)。シナリオは `data/scenarios/meiktila-1945-03-18.json`、作り直しは `tools/scenarios/build_meiktila_1945_03_18.py`。

## 経過(検索の要約で確かめた分)

- 第255インド戦車旅団は第17インド師団とともにメイクテーラで戦い、このころはアメリカ製のシャーマン V を持っていた
- メイクテーラを攻めるとき、戦車旅団は町の北と東へ回って東から、ほかの旅団は北と西から攻めた
- 飛行場が作戦の要だった。第17インド師団はタブトコンの滑走路を取り、第99旅団の部隊を空輸で入れた
- 新しく着いた旅団が第17インド師団の指揮下に入ったのとちょうど同じころ、3月18日に飛行場は日本軍に攻められて使えなくなった
- 木村の予備は第2師団・第49師団の残り・独立混成第24旅団。日本軍の最後の必死の奪回の試みの後、メイクテーラの囲みは終わった
- 第18師団の役割は検索の要約では確かめられなかった(TODO(要裏取り))

## シナリオでの表し方

- 地図 32×28km・400m のセル。町の北と南の湖(通れない水)・東の飛行場は概略
- 18日 06:00〜19日 18:00、昼12ターン+夜1ターン
- 英連邦:第48・第63・第99インド旅団を大隊ごと(古参・戦力0.8、第99旅団は飛行場の箱の陣地2)、第255インド戦車旅団の2つの連隊(シャーマン・戦力0.6)と第16軽騎兵(装甲車)、師団砲兵。19日に空輸の第9インド旅団の大隊と砲兵(TODO(要裏取り))
- 日本:第18師団の歩兵第55・第56・第114連隊、第49師団の歩兵第106・第168・第153連隊(戦力4〜5割)、山砲・野砲・15cm 榴弾砲・速射砲・工兵。18日の午後に歩兵第214連隊(第33師団)、19日に戦車第14連隊の残り。どの連隊がいたかと戦力は TODO(要裏取り)
- 指揮区分:英=町の守り(第48・第63旅団・砲兵)と飛行場と打撃部隊(第99旅団・戦車旅団)、日本=第18師団と軍の砲兵・第49師団と第33師団の連隊
- 勝利条件:日本は飛行場を取り勝利点5で限定的、加えて町で決定的。英は町と飛行場で限定的、加えて日本の損耗35%で決定的

## AI 同士の結果

- 始め(日本の限定的=飛行場+4点):4戦で日本の限定的3・英の限定的1、英の損耗が3割を超える回も
- 第99旅団の陣地を2に:同じ結果(日本の連隊が飛行場のまわりに寄るだけで持ち主になり、陣地は効かなかった)
- 日本の限定的を飛行場+5点に:6戦で日本の限定的3・英の限定的1・引き分け2
- この2日に日本軍が飛行場を閉ざしたのは史実どおり。英が町を守り抜き日本軍が退いたのは28日ごろで、このシナリオの外

## 残りの裏取り

- 日本軍の連隊の顔ぶれ・戦力と攻撃の時刻、町・湖・飛行場の位置。出典候補:Kirby『The War Against Japan』4巻、Slim『Defeat into Victory』、『戦史叢書 イラワジ会戦』
- 英の空輸の増援の時刻と、第221航空群の出撃数

Sources:
- [255th Indian Tank Brigade (Wikipedia)](https://en.wikipedia.org/wiki/255th_Indian_Tank_Brigade)
- [Battle of Meiktila and Mandalay (Wikipedia)](https://en.wikipedia.com/wiki/Battle_of_Mandalay)
- [Daring British Attack on Meiktila (Warfare History Network)](https://warfarehistorynetwork.com/article/daring-british-attack-on-meiktila/)
- [The Burma Campaign: Meiktila (indiaburmasoldiers.co.uk)](https://indiaburmasoldiers.co.uk/meiktila.htm)
- [USI Journal Jul–Sep 2020](https://usiofindia.org/pdf/12--USI%20Journal%20Jul-Sep%202020-113-121.pdf)
- [255 Indian Armoured Brigade (British Military History)](https://www.britishmilitaryhistory.co.uk/wp-content/uploads/sites/124/2020/08/255-Indian-Armoured-Brigade.pdf)
