# 防空の半径・庇護と、高射砲の対地戦闘(ユーザー判断 2026-12)

## 1. 史実:高射砲は地上の敵と戦ったか

戦ったが、どの軍でも本来の任務は防空で、地上で戦うのは急場か、空の敵が来ないときだった。

- 米軍:4連装 .50 の M16 は、ドイツ空軍が弱った後は主に歩兵の支援(地上射撃)に使われた。バルジでは 90mm 高射砲の大隊(第110・第143)と自動火器大隊の中隊が第30歩兵師団の対戦車の守りに付いた(HQ ETO "Antiaircraft Artillery Notes" 1945年1月。4連装は 90mm が撃つまで撃たずに位置を隠せ、とある)。第184高射砲大隊はナミュールで野砲の代わりの支援に備えた
- ドイツ軍:教範は防空が主・対戦車が従・例外として野砲の役目、だったが、米軍の評価では対戦車の役目が事実上の主任務になった。東部戦線では高射砲師団を前線に入れ、装甲車両に撃たせた。重い 8.8cm と軽い機関砲を組み合わせた対地用の戦闘隊(Flakkampftrupp)も作られた(ただし出来がよくなかったという記述もある。1つの資料だけ)
- ソ連軍:85mm の 52-K は徹甲弾を積み、急場で対戦車に使われた。1941〜42年の個別の戦いの記録は見つからなかった

TODO(要裏取り):各軍の師団の対空砲兵が地上射撃に使われた割合・時期。出典候補は FM 44-2、HQ ETO の Antiaircraft Artillery Notes の全文、Westermann『Flak』

## 2. ゲームの決まり(ルールパックの `antiAir`。数値は仮置き)

前は、敵の部隊の対空の力が一律の半径(航空司令部 2.5km・前の空 2km)の内で全部効き、高射砲はいつも地上を満の火力で撃っていた。全師団に対空砲兵を置いたので(`docs/research/divisional-troops.md` の2.1)、地上戦の布陣が厚くなりすぎるおそれがあった。

- 防空の半径 `radiusClasses`:武器の1門あたりの対空の力で段を決める。重高射砲(1.0 前後。8.8cm・90mm・3.7インチ・85mm・75mm)は 5km、機関砲(0.3〜0.5。20mm・37mm・40mm・4連装 .50)は 2km、機関銃は 800m。武器に `antiAirRadiusM` を書けばそれが先
- 庇護 `cover`:味方の対空の届く範囲の内の部隊は、航空司令部の攻撃で受ける損害が最大3割減る(照準が乱れる)。覆う対空の力 F に対して 1 − 0.3 × (1 − e^(−F/5))
- 高射砲の対地戦闘 `groundFire`(兵科 `anti_aircraft` の部隊。独の 8.8cm の対戦車の砲列は兵科が対戦車なので入らない):
  - ふだんは防空が主の配置で、地上への火力は4割
  - 敵の陸の部隊が 1.5km の内に来れば満の火力で地上を撃ち、その間の対空は半分
  - 相手の陣営に飛べる航空戦力(航空司令部・前の空・盤上の航空隊)がなければ、満の火力で地上を撃つ
  - 構えは小ステップごとに決める(`antiair.ts` の `updateAntiAirRoles`、ユニットの `aaRole`)。補正の札に「防空の配置(地上は控えめに撃つ)」
- 画面:対空の部隊を選ぶと防空の半径の輪と構え(防空が主・地上の敵を撃っている・相手に空なし)。試合の情報の `antiAirRanges`

## 3. 測り直し

AI 同士の4戦ずつ、決まりの前(ルールパックの antiAir を外す)と後:

| 作戦 | 前 | 後 |
|---|---|---|
| バストーニュ8日間 | 独の決定的2・限定的2(米の損耗 36〜50%) | 独の決定的3・限定的1(米 37〜68%) |
| アラクール | 独の決定的4 | 独の決定的4(独の損耗 16〜46%、前 19〜46%) |
| プロホロフカ | 独の限定的2・引き分け2 | 独の限定的1・ソの限定的1・引き分け2 |

勝ち負けはほとんど変わらない。バストーニュは米の損耗がやや増えた(米の対空砲兵の地上への火力が4割に落ちたため)。
注:バストーニュ・アラクールは決まりの前から独の決定的が多く、`validation.md` の前の測りより独寄りになっている(この変更の前から。原因は未調査)。

## 出典

- [M16 Multiple Gun Motor Carriage (historyofwar.org)](https://www.historyofwar.org/articles/weapons_M16_MGMC.html)
- [184th AAA Battalion (Wikipedia)](https://wikipedia.com/wiki/184th_AAA_Battalion_(United_States))
- [Lone Sentry(HQ ETO の Antiaircraft Artillery Notes の抜粋)](https://www.lonesentry.com/blog/?p=4506)
- [DTIC ADA499787](https://apps.dtic.mil/sti/pdfs/ADA499787.pdf)
- [Lone Sentry: German Tactical Employment of Flak in the Field](https://lonesentry.com/articles/flak/index.html)
- [Lone Sentry: Flak in the field army](https://lonesentry.com/articles/ttt09/flak-field-army.html)
- [Flak division (Wikipedia)](https://en.wikipedia.org/wiki/Flak_division)
- [85 mm air defense gun M1939 (52-K) (Wikipedia)](https://en.wikipedia.org/wiki/85_mm_air_defense_gun_M1939_(52-K))
