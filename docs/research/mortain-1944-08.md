# モルタンの反撃(リュティヒ作戦)1944年8月7〜8日 — 2人用の作戦 v0 の根拠

2人用の作戦(両陣営に指揮区分2つずつ)。独は北の攻め(第47装甲軍団)と南の攻め(第2SS 装甲師団)、米は第30歩兵師団と第7軍団の手当てを分けて受け持つ。
シナリオは `data/scenarios/mortain-1944-08-07.json`、作り直しは `tools/scenarios/build_mortain_1944_08_07.py`。

## 経過(要約。検索の要約で確かめた分)

- リュティヒ作戦は8月7〜13日の、モルタンからアヴランシュへの独の反撃。連合はウルトラで4日までに命令を読んでいた
- 第30歩兵師団は第117連隊がサン=バルテルミー、第120連隊が314高地とまわりの高み、第119連隊が予備
- 第2SS 装甲師団は町の北と南の2つの縦隊で攻め、町の中の第120連隊第2大隊の指揮所を取った。第2大隊の主力は314高地の頂で囲まれ、12日に救われるまで持ちこたえた(高地の上の約半数の400人が死傷)
- 主攻は真ん中のサン=バルテルミー・ジュヴィニーで、第2装甲師団から。第2装甲師団は夜のうちにル・メニル=トーヴ、朝6時にル・メニル=アドレまで約15km 進んだ
- 第117連隊第1大隊(フランクランド)と第823戦車駆逐大隊の約200人がサン=バルテルミーで攻めを6時間遅らせた(大隊の死傷350)
- ル・メニル=アドレには第119連隊・第3機甲師団 B 戦闘団・第4歩兵師団の一部が三方から寄せ、第2装甲師団の前進を止めた。第35歩兵師団も南から
- 第1SS 装甲師団の戦車は主な道の障害で詰まり、南ではサン=バルテルミーの第117連隊にぶつかった
- 昼過ぎからタイフーンの中隊がサン=バルテルミー・シェランス=ル=ルーセルのあたりでロケット攻撃(「タイフーンの日」)
- 第2装甲師団・第1SS・第2SS 装甲師団の合わせて IV号 75両・パンター 70両・自走砲 32両という数がある(1つの資料。TODO(要裏取り))

## 兵力と置き方(概略)

- 独:第2装甲師団(戦車連隊・装甲擲弾兵連隊2・砲兵)、第1SS 装甲師団の先陣(パンター)と遅れて来る主力、第116装甲師団の一部(北の側面で増援)、第2SS 装甲師団(装甲擲弾兵連隊2・戦車・砲兵)、第17SS 装甲擲弾兵師団の戦闘団(増援)。始めの位置は夜の前進の後(7日 05:00)の概略
- 米:第30歩兵師団(314高地の第2大隊は連隊の編制表の3割5分・陣地3、第120連隊の残り・第117・第119、第823戦車駆逐大隊=牽引の3インチ砲を M10 の大隊で代えた、師団砲兵3個大隊)、増援に第3機甲師団 B 戦闘団・第4歩兵師団の第12連隊と砲兵・第35歩兵師団の2個連隊と砲兵・第2機甲師団 A 戦闘団
- 第116装甲師団の攻めへの加わり方、第17SS の戦闘団、第2機甲師団の動きは TODO(要裏取り)
- 地図:36×32km・400m のセル。村の位置は記憶の緯度経度の概略。ボカージュは森として自動で敷いた(史実の地形ではない)。セ川・セリューヌ川の線も概略
- 天候:朝は霧、11時に晴れる(天候の予定)。航空司令部:英第2戦術航空軍・米第9空軍の戦闘爆撃機と独の第3航空艦隊(機数は仮置き)
- 出典候補:Blumenson『Breakout and Pursuit』24章、Reardon『Victory at Mortain』、Hewitt『Workhorse of the Western Front』、Reynolds『Steel Inferno』、英作戦研究班のタイフーンの戦果の調査

## 勝利条件

- 目標:314高地3点・モルタン1点・サン=バルテルミー2点・ジュヴィニー2点・ル・メニル=アドレ3点・サン=ティレール2点の保持
- 独(急ぎ度1):敵の損耗30%で2点。決定的10点(ル・メニル=アドレと314高地)、限定的7点(ジュヴィニーとサン=バルテルミー)
- 米:敵の損耗25%で2点。決定的10点(314高地・ル・メニル=アドレ・サン=バルテルミー)、限定的6点(314高地・ル・メニル=アドレ)
- 史実の結果(`historicalOutcome`):米の決定的勝利

## AI 同士の結果(6戦)

- 引き分け4・米の限定的1・独の限定的1。損耗は独 12〜35%・米 14〜30%
- 史実(米の決定的)より独寄りだが、2人用として釣り合いを先にした
- 直したこと:始めは第2SS の連隊が314高地の 1km の内にいて2ターン目に高地の大隊が消えた(独の決定的・限定的が多かった)。第2SS の始めの位置を高地の東 2〜3km へ下げ、高地の大隊を陣地3・戦力3割5分に。独の限定的を6点(ジュヴィニー)から7点(ジュヴィニーとサン=バルテルミー)へ

## 出典

- [Operation Lüttich(Wikipedia)](https://EN.wikipedia.com/wiki/Operation_Luttich)
- [The 30th Infantry Division's Heroic Stand at Mortain(National WWII Museum)](https://www.nationalww2museum.org/war/articles/30th-infantry-division-battle-mortain)
- [Desperate Days on Hill 314(Warfare History Network)](https://warfarehistorynetwork.com/article/desperate-days-on-hill-314/)
- [US 30th Infantry Division at Operation Lüttich(Warfare History Network)](https://warfarehistorynetwork.com/article/us-30th-infantry-division-operation-luttich/)
- [Adolf Hitler's Elite Bodyguard at Mortain(Reynolds、Warfare History Network)](https://warfarehistorynetwork.com/article/adolf-hitlers-elite-bodyguard-at-mortain/)
- [Operation Lüttich(dday-overlord.com)](https://www.dday-overlord.com/?p=133535)
