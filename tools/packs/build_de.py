#!/usr/bin/env python3
"""
ドイツ軍の装備品パックと実数の編制パック(data/weapons/de.json・data/toe/de.json)を作る。

    python3 tools/packs/build_de.py

汎用のパック(ww1-korea-generic)の後ろに重ねて使う。装備品(小銃・機関銃・迫撃砲・歩兵砲・対戦車砲・砲・戦車・突撃砲・駆逐戦車・装甲車・
半装軌車)を1つずつの品目にし、編制表の要素は人員と装備品の実数で書く(撃つ武器・耐久・装甲は読み込むときに装備品から出す)。
1丁・1両あたりの威力は tools/packs/equipment_common.py の物差し(docs/research/equipment-calibration.md)。
根拠と信頼度は docs/research/equipment-de.md。この環境では資料のページを直接読めず、検索結果の要約だけで組み立てた。
中隊の人員・装備の数の多くは TODO(要裏取り)(KStN の原文を確かめていない)。

ID は「de-」で始める(米独1944年・独ソ1942年のパックの de_ と重ならないように)。
"""

import copy
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import equipment_common as c  # noqa: E402

P = c.Pack("de")
W, E, far = P.W, P.E, P.far

# ---------------------------------------------------------------- 武器(1丁・1門・1両あたり)
W["de-rifle"] = c.rifle("小銃(ボルトアクション)", c.RE["bolt_rifle"])
W["de-semi"] = c.rifle("半自動小銃", c.RE["semi_rifle"])
# 突撃銃(StG 44):半自動小銃と自動小銃の間とみなす(ゲームの見立て)。射程は400mまで
W["de-assault"] = c.rifle("突撃銃", c.RE["assault_rifle"], max_range_m=400)
W["de-smg"] = c.smg("短機関銃")
W["de-lmg-wwi"] = c.mg("軽機関銃(第一次大戦)", c.RE["lmg"])
W["de-gpmg"] = c.mg("汎用機関銃(二脚)", c.RE["gpmg"])
# MG 42:MG 34 より発射速度が高い(毎分1,200発前後と900発前後)。小銃換算を1割増し(ゲームの見立て)
W["de-gpmg42"] = c.mg("汎用機関銃 MG 42(二脚)", c.RE["gpmg"] * 1.1)
W["de-hmg"] = c.mg("重機関銃(三脚)", c.RE["hmg"], tripod=True)
W["de-hmg42"] = c.mg("重機関銃 MG 42(三脚)", c.RE["hmg"] * 1.1, tripod=True)
# 車載の機関銃:視界と射界が限られるので軽機関銃と同じ(ゲームの見立て)
W["de-mg-vehicle"] = c.mg("車載機関銃", c.RE["lmg"])
# 対戦車銃 PzB 39:30mm/100m・25mm/300m(2件で一致、角度は出典で違う。信頼度 中〜低)
W["de-pzb39"] = c.at_weapon("対戦車銃 PzB 39", [30, 25], 100, 300)
# パンツァーシュレック RPzB 54:垂直板で約210mm、有効150m(米軍資料 165yd)(信頼度 中)
W["de-rpzb54"] = c.at_weapon("パンツァーシュレック", [210, 210], 100, 150)
# パンツァーファウスト 30:140mm/30m(klein。TM-E 30-451 と Wikipedia が一致。信頼度 高)。60:200mm/60m(高)
W["de-pzf30"] = c.at_weapon("パンツァーファウスト 30", [140, 140], 20, 30)
# 火炎放射器 41:射程 25〜32m(docs/research/infantry-support.md、信頼度 中)。火力・効き目・陣地に強い割合は米独1944年のパックと同じ仮置き
W["de-flammenwerfer41"] = {
    "name": "火炎放射器 41",
    "bands": [{"maxRangeM": 32, "power": 2.0}],
    "effectiveness": {"soft": 1.0, "armored": 0.3},
    "indirect": False,
    "ammoPerMin": 0.002,
    "suppression": 1.5,
    "antiAir": 0,
    "entrenchmentPierce": 0.8,
}
W["de-pzf60"] = c.at_weapon("パンツァーファウスト 60", [200, 200], 30, 60)
# 迫撃砲(曲射):5cm leGrW 36 弾0.9kg・最大520m(中)。8cm GrW 34 弾3.5kg(kz GrW 42 と同じ弾とする記述から。中〜低)・
# 射程 TODO(要裏取り):kz GrW 42(1,100m)の「およそ倍」とする記述から 2,200m で仮置き
W["de-legrw36"] = c.mortar("5cm 軽迫撃砲 leGrW 36", 0.9, 520)
W["de-grw34"] = c.mortar("8cm 迫撃砲 GrW 34", 3.5, 2200)
# 歩兵砲:直接・曲射で使う連隊の砲。間接射撃の武器にすると部隊が砲兵の扱いになるので、曲射の直接射撃にする(太平洋のパックと同じ)。
# 7.5cm leIG 18 榴弾6kg・最大3,550m(中)。15cm sIG 33 榴弾38kg・最大4,700m(中)
W["de-leig18"] = c.mortar("7.5cm 軽歩兵砲 leIG 18", 6.0, 3550)
W["de-sig33"] = c.mortar("15cm 重歩兵砲 sIG 33", 38.0, 4700)
W["de-sig33"]["entrenchmentPierce"] = 0.5
# 12cm GrW 42:ソ連の 120mm PM-38 を写したもの(中)。弾・射程はソ連のパックと同じ**仮置き**(15.7kg・5,700m。TODO(要裏取り))
W["de-grw42"] = c.mortar("12cm 迫撃砲 GrW 42", 15.7, 5700)
W["de-grw42"]["entrenchmentPierce"] = 0.3
# 対戦車砲(30°の板、mm):
# 3.7cm Pak 36:PzGr 39 で 64/100・52/500・40/1000・30/1500(Wikipedia の表は**垂直の板**。30°の表は見つからなかった。信頼度 中)
W["de-pak36"] = c.at_gun("3.7cm 対戦車砲 Pak 36", 37, [(100, 64), (500, 52), (1000, 40), (1500, 30)], far, "de-pak36")
# 5cm Pak 38:同じ L/60 の KwK 39 の値(Pak 38 の表は見つからなかった。信頼度 低〜中)
W["de-pak38"] = c.at_gun("5cm 対戦車砲 Pak 38", 50, [(100, 67), (500, 57), (1000, 44), (1500, 34)], far, "de-pak38")
# 7.5cm Pak 40:PzGr 39 で 106/96/85/74/64(中。weapons-1944-us-de.md)
W["de-pak40"] = c.at_gun("7.5cm 対戦車砲 Pak 40", 75, [(100, 106), (500, 96), (1000, 85), (1500, 74), (2000, 64)], far, "de-pak40")
# 8.8cm Pak 43:PzGr 39/43 で 202/185/165/148/132(1000m 以上は低〜中)
W["de-pak43"] = c.at_gun("8.8cm 対戦車砲 Pak 43", 88, [(100, 202), (500, 185), (1000, 165), (1500, 148), (2000, 132)], far, "de-pak43")
# 戦車砲・突撃砲の砲
W["de-kwk30"] = c.tank_gun("2cm KwK 30(II号戦車)", 20, [(100, 35), (400, 25), (800, 17)], far, "de-kwk30")  # KwK 38 の PzGr 39 の値で代える(TODO)
W["de-kwk36"] = c.tank_gun("3.7cm KwK 36(III号戦車 E〜G)", 37, [(100, 64), (500, 52), (1000, 40), (1500, 30)], far, "de-kwk36")  # Pak 36 と同じ砲
W["de-kwk37"] = c.tank_gun("7.5cm KwK 37 L/24(IV号戦車 D〜F1・III号突撃砲 A〜E)", 75, [(100, 41), (500, 39), (1000, 35), (2000, 30)], far, "de-kwk37")
W["de-kwk38"] = c.tank_gun("5cm KwK 38 L/42(III号戦車 F〜J)", 50, [(100, 53), (500, 43), (1000, 32), (1500, 24)], far, "de-kwk38")
W["de-kwk39"] = c.tank_gun("5cm KwK 39 L/60(III号戦車 J〜M)", 50, [(100, 67), (500, 57), (1000, 44), (1500, 34)], far, "de-kwk39")
W["de-kwk40l43"] = c.tank_gun("7.5cm KwK 40 L/43(IV号戦車 F2・G)", 75, [(500, 96), (1000, 80)], far, "de-kwk40l43")
W["de-kwk40l48"] = c.tank_gun("7.5cm KwK 40 L/48(IV号戦車 H・J)", 75, [(100, 106), (500, 96), (1000, 85), (1500, 74), (2000, 64)], far, "de-kwk40l48")
W["de-kwk42"] = c.tank_gun("7.5cm KwK 42 L/70(パンター)", 75, [(100, 138), (500, 124), (1000, 111), (1500, 99), (2000, 89)], far, "de-kwk42")
W["de-kwk36-88"] = c.tank_gun("8.8cm KwK 36 L/56(ティーガー I)", 88, [(100, 132), (500, 110), (1000, 99), (1500, 91), (2000, 83)], far, "de-kwk36-88")
W["de-stuk40l43"] = c.tank_gun("7.5cm StuK 40 L/43(III号突撃砲 F)", 75, [(500, 96), (1000, 80)], far, "de-stuk40l43", td=True)
W["de-stuk40l48"] = c.tank_gun("7.5cm StuK 40 L/48(III号突撃砲 G)", 75, [(100, 106), (500, 96), (1000, 85), (1500, 74), (2000, 64)], far, "de-stuk40l48", td=True)
W["de-pak39"] = c.tank_gun("7.5cm Pak 39 L/48(IV号駆逐戦車・ヘッツァー)", 75, [(100, 106), (500, 96), (1000, 82), (1500, 74), (2000, 64)], far, "de-pak39", td=True)
W["de-pak40sf"] = c.tank_gun("7.5cm Pak 40(マルダー)", 75, [(100, 106), (500, 96), (1000, 85), (1500, 74), (2000, 64)], far, "de-pak40sf", td=True)
# 8.8cm 高射砲 Flak 18 を対戦車に使う:ティーガーの KwK 36 L/56 は同じ系統の砲(中)→ 同じ貫通力の表
W["de-flak18"] = c.at_gun("8.8cm 高射砲 Flak 18", 88, [(100, 132), (500, 110), (1000, 99), (1500, 91), (2000, 83)], far, "de-flak18", antiAir=1.0)  # 対空の力はほかの国の重高射砲と同じ(ユーザー判断 2026-12-10。前は対戦車だけで0)
# 砲(間接射撃):10.5cm leFH 18 榴弾14.8kg・最大10,675m(中〜高)。15cm sFH 18 榴弾約44kg(中)・射程は出典で13〜15km(低い方の13,000m)
# 7.7cm FK 16(1918年の野砲):榴弾7.2kg・有効9,100m(最大10,700m は流線形の弾。中:Wikipedia、historyofwar)
W["de-fk16"] = c.howitzer("7.7cm 野砲 FK 16", 7.2, 9100)
W["de-lefh18"] = c.howitzer("10.5cm 軽野戦榴弾砲 leFH 18", 14.8, 10675)
# 突撃砲の主砲は歩兵支援(陣地・機関銃座・建物を直接射撃で叩く)が本来の役目(docs/research/sp-guns.md)。陣地に強い割合 0.3 は仮置き
for _w in ["de-stuk40l43", "de-stuk40l48"]:
    W[_w]["entrenchmentPierce"] = 0.3
# 突撃榴弾砲(直接射撃の榴弾砲):10.5cm StuH 42 L/28(III号突撃砲の車台)・15cm StuH 43 L/12(ブルムベア)。
# 榴弾の威力は1発の重さ(leFH 18 と同じ弾 14.8kg・sIG 33 と同じ弾 38kg)を戦車砲の物差しで。成形炸薬弾の貫通力は仮置き(信頼度 低。TODO(要裏取り):出典候補は Jentz『Panzer Tracts 8』の StuH 42 の弾)。陣地に強い割合は歩兵砲 sIG 33 にそろえた
W["de-stuh42"] = c.tank_gun("10.5cm StuH 42 L/28(突撃榴弾砲)", 105, [(500, 90), (1500, 90)], far, "de-stuh42")
W["de-stuh42"]["effectiveness"] = {"soft": 1.0, "armored": 0.6}
W["de-stuh42"]["entrenchmentPierce"] = 0.5
W["de-stuh43"] = c.tank_gun("15cm StuH 43 L/12(ブルムベア)", 150, [(300, 100), (1000, 100)], far, "de-stuh43")
W["de-stuh43"]["effectiveness"] = {"soft": 1.0, "armored": 0.5}
W["de-stuh43"]["entrenchmentPierce"] = 0.8
W["de-stuh43"]["bands"] = [b for b in W["de-stuh43"]["bands"] if b["maxRangeM"] <= 1500]
# 2cm Flak 38(1門):汎用の対空機関砲の 0.6(ゲームの見立て。米の 20mm と同じ)。地上の掃射にも使った
W["de-flak38"] = c.piece("aa_gun", 0.6, "2cm 高射機関砲 Flak 38")
# 8.8cm Pak 43/2 L/71(フェルディナント):Pak 43 と同じ表(中)
W["de-pak43sf"] = c.tank_gun("8.8cm Pak 43/2 L/71(フェルディナント)", 88, [(100, 202), (500, 185), (1000, 165), (1500, 148), (2000, 132)], far, "de-pak43sf", td=True)
# 5cm KwK 39/1(Sd.Kfz. 234/2 プーマ):KwK 39 と同じ表
W["de-kwk39-1"] = c.tank_gun("5cm KwK 39/1(Sd.Kfz. 234/2)", 50, [(100, 67), (500, 57), (1000, 44), (1500, 34)], far, "de-kwk39-1")
# 7.5cm GebG 36(山砲):榴弾 5.75kg・最大 9,250m(中:Wikipedia)
W["de-gebg36"] = c.howitzer("7.5cm 山砲 GebG 36", 5.75, 9250)
W["de-sfh18"] = c.howitzer("15cm 重野戦榴弾砲 sFH 18", 44.0, 13000)

# 15cm ネーベルヴェルファー 41(6連装のロケット):1発 約34kg・最大 約6,900m(低。TODO(要裏取り):出典候補 Gander『Field Rocket Equipment of the German Army』)。
# 6発を約10秒で撃ち、装填に約90秒。当たりのばらつきは日本の噴進砲と同じく 0.5 倍、1分あたりの発射数が榴弾砲の倍とみて
# 威力を測る弾の重さを 34 × 0.5 × 2 = 34kg にした(ゲームの見立て)
W["de-nbw41"] = c.howitzer("15cm ネーベルヴェルファー 41(6連装ロケット)", 34.0, 6900)
# ---------------------------------------------------------------- 装備品
item = P.item
Y = c.years

# 小火器(年は TODO(要裏取り):広く知られた採用・配備の年。調査メモに出典候補)
item("de-gew98", "Gew 98 小銃", "rifle", Y(1898, 1918), [("de-rifle", 1)], specs={"口径 mm": 7.92}, short="Gew 98")
item("de-kar98k", "Kar 98k 小銃", "rifle", Y(1935, 1945), [("de-rifle", 1)], specs={"口径 mm": 7.92}, short="Kar 98k")
item("de-g43", "G 43 半自動小銃", "rifle", Y(1943, 1945), [("de-semi", 1)], specs={"口径 mm": 7.92}, short="G 43")
item("de-stg44", "StG 44 突撃銃", "rifle", Y(1944, 1945), [("de-assault", 1)], specs={"口径 mm": 7.92}, short="StG 44")
item("de-mp18", "MP 18 短機関銃", "smg", Y(1918, 1918), [("de-smg", 1)], specs={"口径 mm": 9}, short="MP 18")
item("de-mp40", "MP 38/40 短機関銃", "smg", Y(1938, 1945), [("de-smg", 1)], specs={"口径 mm": 9}, short="MP 40")
item("de-mg0815", "MG 08/15 軽機関銃", "lmg", Y(1917, 1918), [("de-lmg-wwi", 1)], crew=2, specs={"重量 kg": 18}, short="MG 08/15")
item("de-mg08", "MG 08 重機関銃", "hmg", Y(1908, 1918), [("de-hmg", 1)], crew=4, short="MG 08")
item("de-mg34", "MG 34 汎用機関銃(軽機関銃として)", "lmg", Y(1936, 1945), [("de-gpmg", 1)], crew=2, specs={"発射速度 発/分": 900}, short="MG 34")
item("de-mg34s", "MG 34 汎用機関銃(重機関銃として・三脚)", "hmg", Y(1936, 1945), [("de-hmg", 1)], crew=3, short="MG 34(重)")
item("de-mg42", "MG 42 汎用機関銃(軽機関銃として)", "lmg", Y(1942, 1945), [("de-gpmg42", 1)], crew=2, specs={"発射速度 発/分": 1200}, short="MG 42")
item("de-mg42s", "MG 42 汎用機関銃(重機関銃として・三脚)", "hmg", Y(1942, 1945), [("de-hmg42", 1)], crew=3, short="MG 42(重)")
item("de-flammenwerfer41", "火炎放射器 41", "flamethrower", Y(1941, 1945), [("de-flammenwerfer41", 1)], crew=1, specs={"射程 m": 32}, short="火炎放射器41")
item("de-pzb39", "PzB 39 対戦車銃", "at_rifle", Y(1940, 1942), [("de-pzb39", 1)], crew=1, specs={"貫通 mm/100m": 30}, short="PzB 39")
item("de-rpzb54", "RPzB 54 パンツァーシュレック", "at_launcher", Y(1943, 1945), [("de-rpzb54", 1)], crew=2, specs={"貫通 mm": 210, "有効射程 m": 150}, short="シュレック")
item("de-pzf30", "パンツァーファウスト 30", "at_launcher", Y(1943, 1945), [("de-pzf30", 1)], specs={"貫通 mm": 140, "射程 m": 30}, short="ファウスト30")
item("de-pzf60", "パンツァーファウスト 60", "at_launcher", Y(1944, 1945), [("de-pzf60", 1)], specs={"貫通 mm": 200, "射程 m": 60}, short="ファウスト60")
# 迫撃砲・歩兵砲
item("de-legrw36", "5cm 軽迫撃砲 leGrW 36", "mortar", Y(1936, 1943), [("de-legrw36", 1)], crew=3, specs={"弾 kg": 0.9, "最大射程 m": 520}, short="5cm迫")
item("de-grw34", "8cm 迫撃砲 GrW 34", "mortar", Y(1934, 1945), [("de-grw34", 1)], crew=6, specs={"弾 kg": 3.5, "最大射程 m": "2,200(TODO)"}, short="8cm迫")
item("de-grw42", "12cm 迫撃砲 GrW 42", "mortar", Y(1943, 1945), [("de-grw42", 1)], crew=6, specs={"弾 kg": "15.7(仮置き)", "最大射程 m": "5,700(仮置き)"}, desc="ソ連の 120mm PM-38 を写したもの。1944年には歩兵砲中隊・重火器中隊の一部をこれに替えた", short="12cm迫")
item("de-leig18", "7.5cm 軽歩兵砲 leIG 18", "infantry_gun", Y(1932, 1945), [("de-leig18", 1)], crew=8, specs={"弾 kg": 6, "最大射程 m": 3550}, short="leIG 18")
item("de-sig33", "15cm 重歩兵砲 sIG 33", "infantry_gun", Y(1936, 1945), [("de-sig33", 1)], crew=10, specs={"弾 kg": 38, "最大射程 m": 4700}, short="sIG 33")
# 対戦車砲
item("de-pak36", "3.7cm 対戦車砲 Pak 36", "at_gun", Y(1936, 1942), [("de-pak36", 1)], crew=5, specs={"貫通 mm/500m(垂直)": 52}, short="Pak 36")
item("de-pak38", "5cm 対戦車砲 Pak 38", "at_gun", Y(1941, 1945), [("de-pak38", 1)], crew=5, specs={"貫通 mm/500m": 57}, short="Pak 38")
item("de-pak40", "7.5cm 対戦車砲 Pak 40", "at_gun", Y(1942, 1945), [("de-pak40", 1)], crew=6, specs={"貫通 mm/500m": 96}, short="Pak 40")
item("de-pak43", "8.8cm 対戦車砲 Pak 43", "at_gun", Y(1943, 1945), [("de-pak43", 1)], crew=8, specs={"貫通 mm/500m": 185}, short="Pak 43")
# 砲
item("de-fk16", "7.7cm 野砲 FK 16", "field_gun", Y(1916, 1918), [("de-fk16", 1)], crew=6, specs={"弾 kg": 7.2, "有効射程 m": 9100, "最大射程 m": "10,700(流線形の弾)"}, short="FK 16")
item("de-flak18", "8.8cm 高射砲 Flak 18", "aa_gun", Y(1933, 1945), [("de-flak18", 1)], crew=9, specs={"貫通 mm/1000m": 99}, desc="高射砲だが、1940年のアラスでロンメルが対戦車に使い、マチルダを止めた", short="8.8cm Flak")
item("de-lefh18", "10.5cm 軽野戦榴弾砲 leFH 18", "howitzer", Y(1935, 1945), [("de-lefh18", 1)], crew=8, specs={"弾 kg": 14.8, "最大射程 m": 10675}, short="leFH 18")
item("de-sfh18", "15cm 重野戦榴弾砲 sFH 18", "heavy_artillery", Y(1934, 1945), [("de-sfh18", 1)], crew=12, specs={"弾 kg": 44, "最大射程 m": "13,000〜15,000"}, short="sFH 18")
item("de-nbw41", "15cm ネーベルヴェルファー 41", "heavy_artillery", Y(1941, 1945), [("de-nbw41", 1)], crew=6, specs={"弾 kg": "約34(低)", "最大射程 m": "約6,900(低)", "発射管": 6}, desc="6連装のロケット発射機。一斉に撃つと位置がすぐ知られた", short="NbW 41")
# 戦車・突撃砲・駆逐戦車(装甲は実質の厚さ mm。根拠は weapons-1944-us-de.md・weapons-1942-de-su.md・equipment-de.md)
HP = c.VEHICLE_HP
item("de-pz2c", "II号戦車 C型", "tank", Y(1937, 1942), [("de-kwk30", 1), ("de-mg-vehicle", 1)], crew=3, hp=HP["light_tank"], armor={"front": 14, "side": 14, "rear": 14, "turretFront": 14, "turretSide": 14}, specs={"重量 t": 8.9}, short="II号 C")
item("de-pz38t", "38(t)戦車", "tank", Y(1939, 1942), [("de-kwk36", 1), ("de-mg-vehicle", 2)], crew=4, hp=HP["light_tank"], armor={"front": 25, "side": 15, "rear": 15, "turretFront": 25, "turretSide": 15}, desc="主砲は 3.7cm KwK 38(t)。貫通力の表が見つからず、Pak 36 の値で代えた(TODO)", short="38(t)")
item("de-pz3f", "III号戦車 F型", "tank", Y(1940, 1942), [("de-kwk36", 1), ("de-mg-vehicle", 2)], crew=5, hp=HP["medium_tank"], armor={"front": 30, "side": 30, "rear": 21, "turretFront": 30, "turretSide": 30}, desc="前面の厚さは TODO(要裏取り)。側面30(E〜G)", short="III号 F")
item("de-pz3j", "III号戦車 J型(短砲身)", "tank", Y(1941, 1943), [("de-kwk38", 1), ("de-mg-vehicle", 2)], crew=5, hp=HP["medium_tank"], armor={"front": 50, "side": 30, "rear": 50, "turretFront": 50, "turretSide": 30}, short="III号 J")
item("de-pz3l", "III号戦車 L型(長砲身)", "tank", Y(1942, 1943), [("de-kwk39", 1), ("de-mg-vehicle", 2)], crew=5, hp=HP["medium_tank"], armor={"front": 50, "side": 30, "rear": 50, "turretFront": 50, "turretSide": 30}, short="III号 L")
item("de-pz4d", "IV号戦車 D型(短砲身)", "tank", Y(1939, 1942), [("de-kwk37", 1), ("de-mg-vehicle", 2)], crew=5, hp=HP["medium_tank"], armor={"front": 30, "side": 20, "rear": 20, "turretFront": 30, "turretSide": 20}, desc="車体の厚さは TODO(要裏取り)。砲塔前面30", short="IV号 D")
item("de-pz4f2", "IV号戦車 F2型", "tank", Y(1942, 1943), [("de-kwk40l43", 1), ("de-mg-vehicle", 2)], crew=5, hp=HP["medium_tank"], armor={"front": 50, "side": 30, "rear": 20, "turretFront": 50, "turretSide": 30}, short="IV号 F2")
item("de-pz4h", "IV号戦車 H型", "tank", Y(1943, 1945), [("de-kwk40l48", 1), ("de-mg-vehicle", 2)], crew=5, hp=HP["medium_tank"], armor={"front": 81, "side": 30, "rear": 20, "turretFront": 51, "turretSide": 30}, specs={"重量 t": 25}, short="IV号 H")
item("de-panther", "V号戦車 パンター A/G型", "tank", Y(1943, 1945), [("de-kwk42", 1), ("de-mg-vehicle", 2)], crew=5, hp=5.0, armor={"front": 139, "side": 40, "rear": 40, "turretFront": 100, "turretSide": 50}, specs={"重量 t": 45}, short="パンター")
# 鹵獲した T-34(ダス・ライヒの第3大隊。諸元はソ連のパックの T-34 1942年型と同じ)
W["de-f34-beute"] = c.tank_gun("76mm F-34(鹵獲した T-34)", 76, [(500, 61), (1000, 55)], far, "de-f34-beute")
item("de-t34-beute", "T-34 中戦車(鹵獲)", "tank", Y(1943, 1943), [("de-f34-beute", 1), ("de-mg-vehicle", 2)], crew=4, hp=HP["medium_tank"], armor={"front": 90, "side": 53, "rear": 40, "turretFront": 45, "turretSide": 60}, specs={"重量 t": 28}, short="T-34(鹵獲)")
item("de-tiger1", "VI号戦車 ティーガー I", "tank", Y(1942, 1944), [("de-kwk36-88", 1), ("de-mg-vehicle", 2)], crew=5, hp=HP["heavy_tank"], armor={"front": 100, "side": 60, "rear": 80, "turretFront": 100, "turretSide": 80}, specs={"重量 t": 57}, short="ティーガー")
# 短砲身の III号突撃砲(A〜E型。7.5cm L/24):歩兵支援の本来の突撃砲。前面の装甲は E型の値(信頼度 中。TODO(要裏取り):Jentz『Panzer Tracts 8』)
item("de-stug3e", "III号突撃砲 E型(短砲身)", "assault_gun", Y(1940, 1942), [("de-kwk37", 1)], crew=4, hp=HP["assault_gun"], armor={"front": 50, "side": 30, "rear": 30}, desc="7.5cm StuK 37 L/24。機関銃なし。歩兵を支える榴弾砲として作られた(A〜E型)", short="III突 E")
# 突撃榴弾砲:StuH 42(III号突撃砲 G の車台)・ブルムベア(IV号戦車の車台)。装甲は信頼度 低(TODO(要裏取り))
item("de-stuh42", "42式突撃榴弾砲(StuH 42)", "assault_gun", Y(1943, 1945), [("de-stuh42", 1), ("de-mg-vehicle", 1)], crew=4, hp=HP["assault_gun"], armor={"front": 80, "side": 30, "rear": 30}, desc="III号突撃砲 G の車台に 10.5cm 榴弾砲。長砲身の突撃砲が対戦車に回されて足りなくなった歩兵支援のために作られた", short="StuH 42")
item("de-brummbaer", "IV号突撃戦車 ブルムベア", "assault_gun", Y(1943, 1945), [("de-stuh43", 1), ("de-mg-vehicle", 1)], crew=5, hp=HP["heavy_tank"], armor={"front": 100, "side": 50, "rear": 20}, desc="IV号戦車の車台に 15cm 突撃榴弾砲。市街戦・陣地攻撃用", short="ブルムベア")
# 自走砲(自走砲兵):ヴェスペ(II号戦車の車台に leFH 18)・フンメル(III/IV号の車台に sFH 18)。オープントップの薄い装甲(信頼度 低。TODO(要裏取り):Jentz『Panzer Tracts 10』)
item("de-wespe", "10.5cm 自走榴弾砲 ヴェスペ", "spg", Y(1943, 1945), [("de-lefh18", 1)], crew=5, hp=HP["spg"], armor={"front": 18, "side": 10, "rear": 8}, specs={"弾 kg": 14.8, "最大射程 m": 10675}, desc="II号戦車の車台に leFH 18。装甲師団の自走砲大隊", short="ヴェスペ")
item("de-hummel", "15cm 自走重榴弾砲 フンメル", "spg", Y(1943, 1945), [("de-sfh18", 1)], crew=6, hp=HP["spg"], armor={"front": 20, "side": 10, "rear": 10}, specs={"弾 kg": 44, "最大射程 m": "13,000"}, desc="III/IV号戦車の車台に sFH 18。装甲師団の自走砲大隊の重砲中隊", short="フンメル")
item("de-stug3f", "III号突撃砲 F型", "assault_gun", Y(1942, 1943), [("de-stuk40l43", 1), ("de-mg-vehicle", 1)], crew=4, hp=HP["assault_gun"], armor={"front": 50, "side": 30, "rear": 30}, desc="長砲身(L/43)の最初の突撃砲。1942年10月から前面に30mm の増加装甲(ここでは入れていない)。後面は仮置き(weapons-1942-de-su.md)", short="III突 F")
item("de-stug3g", "III号突撃砲 G型", "assault_gun", Y(1943, 1945), [("de-stuk40l48", 1), ("de-mg-vehicle", 1)], crew=4, hp=HP["assault_gun"], armor={"front": 80, "side": 30, "rear": 30}, short="III突 G")
item("de-jgpz4", "IV号駆逐戦車(L/48)", "tank_destroyer", Y(1944, 1945), [("de-pak39", 1), ("de-mg-vehicle", 1)], crew=4, hp=HP["tank_destroyer"], armor={"front": 93, "side": 30, "rear": 20}, short="IV号駆逐")
item("de-hetzer", "38(t)駆逐戦車 ヘッツァー", "tank_destroyer", Y(1944, 1945), [("de-pak39", 1), ("de-mg-vehicle", 1)], crew=4, hp=3.0, armor={"front": 120, "side": 20, "rear": 8}, short="ヘッツァー")
# 装甲車・半装軌車:薄い装甲の車両は「装甲の要素」にしない(乗る兵と同じく小火器で削れる)
item("de-sdkfz222", "Sd.Kfz. 222 軽装甲車", "armored_car", Y(1937, 1945), [("de-kwk30", 1), ("de-mg-vehicle", 1)], crew=3, hp=c.VEHICLE_HP["armored_car"], desc="装甲の厚さは TODO(要裏取り)。薄い装甲として装甲の要素にしない", short="Sd.Kfz.222")
item("de-sdkfz231", "Sd.Kfz. 231 重装甲車(8輪)", "armored_car", Y(1937, 1943), [("de-kwk30", 1), ("de-mg-vehicle", 1)], crew=4, hp=c.VEHICLE_HP["armored_car"], desc="偵察大隊の装甲車中隊。装甲は前面 15mm 前後で、装甲の要素にしない", short="Sd.Kfz. 231")
item("de-sdkfz234", "Sd.Kfz. 234/2 プーマ 重装甲車", "armored_car", Y(1944, 1945), [("de-kwk39-1", 1), ("de-mg-vehicle", 1)], crew=4, hp=c.VEHICLE_HP["armored_car"], armor={"front": 30, "side": 8, "rear": 10, "turretFront": 30, "turretSide": 10}, desc="5cm 砲の砲塔を載せた8輪の装甲車(中)", short="プーマ")
item("de-flak38", "2cm 高射機関砲 Flak 38", "aa_gun", Y(1939, 1945), [("de-flak38", 1)], crew=6, short="2cm Flak")
item("de-ferdinand", "フェルディナント重駆逐戦車", "tank_destroyer", Y(1943, 1944), [("de-pak43sf", 1)], crew=6, hp=HP["heavy_tank"], armor={"front": 200, "side": 80, "rear": 80}, specs={"重量 t": 65}, desc="前面 100mm に 100mm の増加装甲。クルスクの北部で第653・第654重戦車駆逐大隊が使った。車体の機関銃はなかった(中)", short="フェルディナント")
item("de-gebg36", "7.5cm 山砲 GebG 36", "howitzer", Y(1938, 1945), [("de-gebg36", 1)], crew=6, specs={"弾 kg": 5.75, "最大射程 m": 9250}, desc="山岳師団の砲。分解して運べる", short="GebG 36")
item("de-sdkfz251", "Sd.Kfz. 251 装甲兵員輸送車", "halftrack", Y(1939, 1945), [("de-mg-vehicle", 1)], crew=2, hp=0.5, desc="前面14.5・側面8。薄い装甲として装甲の要素にしない", short="Sd.Kfz.251")
item("de-truck", "トラック(オペル・ブリッツなど)", "truck", Y(1937, 1945), short="トラック")


# ---------------------------------------------------------------- 編制表
el = P.el
toe = P.toe

# 1939〜41年の歩兵連隊(3個大隊)。小銃中隊は 1937年10月の KStN の「4名+212名」(bayonetstrength の写し。信頼度 中)。
# 小隊ごとに 5cm 迫撃砲1(同)。軽機関銃12(4個分隊 × 3個小隊)・小銃・短機関銃・対戦車銃の数は TODO(要裏取り:KStN 131(1939)、Buchner『Das Handbuch der deutschen Infanterie』)。
# 機関銃中隊・第13(歩兵砲)中隊・第14(対戦車)中隊の人員と門数も TODO(よく引かれる数:重機関銃12・8cm 迫撃砲6/中隊、軽歩兵砲6・重歩兵砲2、Pak 36 12)
toe(
    "de-ir-1939",
    "歩兵連隊(独1939〜41)",
    "infantry_regiment",
    [
        el("連隊本部・通信小隊", 1, 70, [("de-kar98k", 55), ("de-mp40", 10)], "連隊本部"),
        el("小銃中隊", 9, 216, [("de-kar98k", 180), ("de-mp40", 13), ("de-mg34", 12), ("de-legrw36", 3), ("de-pzb39", 3)], "大隊", 3),
        el("機関銃中隊", 3, 200, [("de-kar98k", 160), ("de-mp40", 8), ("de-mg34s", 12), ("de-grw34", 6)], "大隊", 3),
        el("第13中隊(歩兵砲)", 1, 180, [("de-kar98k", 130), ("de-leig18", 6), ("de-sig33", 2)], "連隊直轄"),
        el("第14中隊(対戦車)", 1, 170, [("de-kar98k", 120), ("de-mg34", 4), ("de-pak36", 12)], "連隊直轄"),
    ],
)

# ---- 1940〜41年の装甲師団の狙撃兵連隊・GD 歩兵連隊・オートバイ狙撃兵大隊(docs/research/oob-audit-2026-12.md の C)----
# 前は徒歩の3個大隊の歩兵連隊(de-ir-1939)で代えていた。
# 狙撃兵連隊(自動車化):本部中隊・2個大隊(狙撃兵中隊3・機関銃中隊・重中隊)・歩兵砲中隊・対戦車中隊(中:panzergrenadier.org
# 「Basic Organization of Schützen-Regiment (mot.) in 1940」、bayonetstrength.uk の Schützen 大隊の KStN の覚え書きの要約)。
# 重中隊は歩兵砲小隊・対戦車小隊・8cm 迫撃砲小隊(1940年の改正)。人員と門数は小銃中隊・機関銃中隊を de-ir-1939 と同じにした仮置き。
# TODO(要裏取り):KStN 1108・1114 の原文(bayonetstrength.uk の PDF)
toe(
    "de-sr-1940",
    "狙撃兵連隊(自動車化・2個大隊・独1940〜41)",
    "infantry_regiment",
    [
        el("連隊本部・本部中隊(自動車化)", 1, 120, [("de-kar98k", 90), ("de-mp40", 15), ("de-mg34", 4), ("de-truck", 15)], "連隊本部"),
        el("狙撃兵中隊(自動車化)", 6, 216, [("de-kar98k", 180), ("de-mp40", 13), ("de-mg34", 12), ("de-legrw36", 3), ("de-pzb39", 3), ("de-truck", 15)], "大隊", 2),
        el("機関銃中隊(自動車化)", 2, 200, [("de-kar98k", 160), ("de-mp40", 8), ("de-mg34s", 12), ("de-truck", 15)], "大隊", 2),
        el("重中隊(歩兵砲・対戦車・迫撃砲)", 2, 160, [("de-kar98k", 120), ("de-leig18", 2), ("de-pak36", 3), ("de-grw34", 6), ("de-truck", 20)], "大隊", 2),
        el("歩兵砲中隊(自動車化)", 1, 180, [("de-kar98k", 130), ("de-leig18", 6), ("de-sig33", 2), ("de-truck", 20)], "連隊直轄"),
        el("対戦車中隊(自動車化)", 1, 170, [("de-kar98k", 120), ("de-mg34", 4), ("de-pak36", 12), ("de-truck", 15)], "連隊直轄"),
    ],
    motorized=True,
)
# GD 歩兵連隊(1940年5月):自動車化の歩兵連隊に第4(重)大隊=歩兵砲・対戦車・工兵・突撃砲の中隊を加えた大きな連隊(中:Wikipedia
# 「Panzergrenadier Division Großdeutschland」の要約。セダンの渡河で戦った)。de-ir-1939 の3個大隊を自動車化し、第4大隊を足した仮置き。
# 突撃砲中隊(第640突撃砲中隊)は入れていない。TODO(要裏取り):出典候補 Spaeter『History of the Panzerkorps Grossdeutschland』第1巻
toe(
    "de-ir-gd-1940",
    "グロースドイッチュラント歩兵連隊(自動車化・4個大隊・独1940)",
    "infantry_regiment",
    [
        el("連隊本部・通信小隊", 1, 90, [("de-kar98k", 70), ("de-mp40", 15), ("de-truck", 10)], "連隊本部"),
        el("小銃中隊", 9, 216, [("de-kar98k", 180), ("de-mp40", 13), ("de-mg34", 12), ("de-legrw36", 3), ("de-pzb39", 3), ("de-truck", 12)], "大隊", 3),
        el("機関銃中隊", 3, 200, [("de-kar98k", 160), ("de-mp40", 8), ("de-mg34s", 12), ("de-grw34", 6), ("de-truck", 12)], "大隊", 3),
        el("歩兵砲中隊", 1, 180, [("de-kar98k", 130), ("de-leig18", 6), ("de-sig33", 2), ("de-truck", 20)], "第IV(重)大隊"),
        el("対戦車中隊", 1, 170, [("de-kar98k", 120), ("de-mg34", 4), ("de-pak36", 12), ("de-truck", 15)], "第IV(重)大隊"),
        el("工兵中隊", 1, 170, [("de-kar98k", 140), ("de-mp40", 10), ("de-mg34", 9), ("de-flammenwerfer41", 6), ("de-truck", 15)], "第IV(重)大隊", engineer=True),
    ],
    motorized=True,
)
# オートバイ狙撃兵大隊(1940〜41年の装甲師団の狙撃兵旅団):オートバイ狙撃兵中隊3・機関銃中隊・重中隊(中:Schützen 旅団の
# 要約=「2個狙撃兵連隊と別のオートバイ狙撃兵大隊」)。約1,000人という見立て。前は装甲車中隊(de-recon-coy・54人)で代えていた。
# 中隊の人員と装備は狙撃兵中隊と同じにした仮置き(オートバイの品目がないので車両は書かない)。TODO(要裏取り):KStN の原文
toe(
    "de-krad-bn-1940",
    "オートバイ狙撃兵大隊(独1940〜41)",
    "infantry_battalion",
    [
        el("大隊本部", 1, 60, [("de-kar98k", 45), ("de-mp40", 10)], "大隊本部"),
        el("オートバイ狙撃兵中隊", 3, 200, [("de-kar98k", 165), ("de-mp40", 13), ("de-mg34", 12), ("de-legrw36", 3), ("de-pzb39", 3)], "大隊"),
        el("機関銃中隊", 1, 180, [("de-kar98k", 140), ("de-mp40", 8), ("de-mg34s", 8), ("de-grw34", 6)], "大隊"),
        el("重中隊(歩兵砲・対戦車・工兵)", 1, 150, [("de-kar98k", 110), ("de-leig18", 2), ("de-pak36", 3), ("de-truck", 15)], "大隊"),
    ],
    motorized=True,
)

# 1944年の擲弾兵連隊(44年型歩兵師団、2個大隊。中)。擲弾兵中隊は KStN 131n(1944年5月):3個小隊、各分隊に機関銃1、
# 小隊本部に予備の機関銃1、重機関銃班2(中)。人員・小銃・短機関銃・パンツァーファウストの数は TODO(要裏取り)。
# 第14中隊は対戦車(パンツァーシュレック 18 × 3個小隊、小隊50名。tacticalnotebook。中)。
# 第13中隊は軽歩兵砲・重歩兵砲(1944年に一部を12cm 迫撃砲に替えた連隊が多い。12cm 迫撃砲は諸元が分からないので入れていない。TODO)
toe(
    "de-gr-1944",
    "擲弾兵連隊(独1944・44年型歩兵師団)",
    "infantry_regiment",
    [
        el("連隊本部・通信小隊", 1, 60, [("de-kar98k", 45), ("de-mp40", 10)], "連隊本部"),
        el("擲弾兵中隊", 6, 142, [("de-kar98k", 105), ("de-mp40", 16), ("de-g43", 6), ("de-mg42", 12), ("de-mg42s", 2), ("de-pzf30", 18)], "大隊", 2),
        el("重火器中隊", 2, 160, [("de-kar98k", 120), ("de-mp40", 8), ("de-mg42s", 8), ("de-grw34", 6)], "大隊", 2),
        el("第13中隊(歩兵砲)", 1, 170, [("de-kar98k", 120), ("de-leig18", 4), ("de-sig33", 2)], "連隊直轄"),
        el("第14中隊(パンツァーシュレック)", 1, 150, [("de-kar98k", 60), ("de-mp40", 20), ("de-rpzb54", 54)], "連隊直轄"),
    ],
)

# 1944年の国民擲弾兵連隊(2個大隊)。中隊は 1944年11月の表で 2名+117名(中)。2個小隊が突撃銃(StG 44)の突撃小隊、1個小隊が小銃小隊
# (理屈の上の形。実際に StG 44 がそろったのは中隊の半分に満たないとされる。中)。機関銃・突撃銃・パンツァーファウストの数は TODO(要裏取り:KStN 131V)
toe(
    "de-vgr-1944",
    "国民擲弾兵連隊(独1944)",
    "infantry_regiment",
    [
        el("連隊本部・通信小隊", 1, 50, [("de-kar98k", 35), ("de-mp40", 10)], "連隊本部"),
        el("擲弾兵中隊(突撃小隊2・小銃小隊1)", 6, 119, [("de-stg44", 60), ("de-kar98k", 40), ("de-mg42", 6), ("de-pzf30", 18)], "大隊", 2),
        el("重火器中隊", 2, 140, [("de-kar98k", 100), ("de-mg42s", 6), ("de-grw34", 6)], "大隊", 2),
        el("第13中隊(歩兵砲)", 1, 150, [("de-kar98k", 100), ("de-leig18", 4), ("de-sig33", 2)], "連隊直轄"),
        el("第14中隊(パンツァーシュレック)", 1, 150, [("de-kar98k", 60), ("de-mp40", 20), ("de-rpzb54", 54)], "連隊直轄"),
    ],
)

# 1918年の歩兵連隊(3個大隊 × 4個中隊)。人員・軽機関銃・重機関銃の数はすべて TODO(要裏取り:Gudmundsson『Stormtroop Tactics』、
# 米陸軍『Histories of Two Hundred and Fifty-One Divisions of the German Army』の付録)。突撃隊の短機関銃は1918年に一部だけ
toe(
    "de-ir-1918",
    "歩兵連隊(独1918)",
    "infantry_regiment",
    [
        el("連隊本部", 1, 60, [("de-gew98", 50)], "連隊本部"),
        el("歩兵中隊", 12, 150, [("de-gew98", 130), ("de-mg0815", 6), ("de-mp18", 2)], "大隊", 3),
        el("機関銃中隊", 3, 120, [("de-gew98", 90), ("de-mg08", 12)], "大隊", 3),
    ],
)

# 1944年の戦車大隊(パンター・IV号)。KStN 1177(fG)1944年4月1日:中隊17両(本部2+5両×3)、大隊76両(17×4+本部8)(中〜高)。
# 乗員5名/両。整備・補給の人員は入れていない(TODO)
toe(
    "de-panther-abt-1944",
    "戦車大隊(パンター・独1944)",
    "tank_battalion",
    [
        el("大隊本部(戦車)", 1, 40, [("de-panther", 8)], "大隊本部"),
        el("戦車中隊(パンター)", 4, 85, [("de-panther", 17)], "中隊"),
    ],
    modifiers=[],
)
toe(
    "de-pz4-abt-1944",
    "戦車大隊(IV号 H型・独1944)",
    "tank_battalion",
    [
        el("大隊本部(戦車)", 1, 40, [("de-pz4h", 8)], "大隊本部"),
        el("戦車中隊(IV号)", 4, 85, [("de-pz4h", 17)], "中隊"),
    ],
)
# 1940年の戦車大隊(軽戦車中隊2・中戦車中隊1)。両数と内訳は TODO(要裏取り:Jentz『Panzertruppen』)。
toe(
    "de-pz-abt-1940",
    "戦車大隊(II号・III号・IV号・独1940)",
    "tank_battalion",
    [
        el("大隊本部(戦車)", 1, 25, [("de-pz3f", 2), ("de-pz2c", 3)], "大隊本部"),
        el("軽戦車中隊(III号・II号)", 2, 90, [("de-pz3f", 10), ("de-pz2c", 7)], "中隊"),
        el("中戦車中隊(IV号・II号)", 1, 80, [("de-pz4d", 8), ("de-pz2c", 5)], "中隊"),
    ],
)
# 1940〜41年の戦車連隊:上の戦車大隊2つ(中:1940〜41年の装甲師団の戦車連隊は2個大隊、3個大隊の師団もある。docs/research/oob-audit-2026-12.md の B。
# 前はセダン・ドゥブノで連隊を大隊1つで表していた)。本部の戦車は大隊本部のまま(連隊本部の戦車は TODO(要裏取り))
_pz40 = P.T["de-pz-abt-1940"]["elements"]
toe("de-pz-regt-1940", "戦車連隊(2個大隊・独1940〜41)", "panzer_regiment", [{**e, "count": e["count"] * 2, "group": "大隊", "groupCount": 2} for e in _pz40])
# 1944年の突撃砲旅団:31両(3個中隊 × 10 + 本部1。フォーラム。KStN 446 b(1944年2月)の中隊は StuG 10・StuH 4 の14両。低〜中)。
# StuH 42(10.5cm)は入れていない(TODO)
toe(
    "de-stug-brigade-1944",
    "突撃砲旅団(III号突撃砲 G・独1944)",
    "assault_gun_battalion",
    [
        el("旅団本部(突撃砲)", 1, 12, [("de-stug3g", 1)], "旅団本部"),
        el("突撃砲中隊", 3, 60, [("de-stug3g", 10)], "中隊"),
    ],
    echelon="battalion",
    modifiers=["armored"],
)
# 1944年の突撃砲旅団に突撃榴弾砲を混ぜたもの:中隊は StuG 10・StuH 4 の14両(KStN 446 b(1944年2月)。フォーラム、低〜中)
toe(
    "de-stug-brigade-1944-stuh",
    "突撃砲旅団(III号突撃砲 G・StuH 42・独1944)",
    "assault_gun_battalion",
    [
        el("旅団本部(突撃砲)", 1, 12, [("de-stug3g", 1)], "旅団本部"),
        el("突撃砲中隊", 3, 70, [("de-stug3g", 10), ("de-stuh42", 4)], "中隊"),
    ],
    echelon="battalion",
    modifiers=["armored"],
)
# 突撃戦車大隊(ブルムベア):中隊3 × 14両+本部3=45両(第216突撃戦車大隊。信頼度 低。TODO(要裏取り):Jentz『Panzer Tracts 8』)
toe(
    "de-sturmpz-abt-1944",
    "突撃戦車大隊(ブルムベア・独1944)",
    "assault_gun_battalion",
    [
        el("大隊本部", 1, 15, [("de-brummbaer", 3)], "大隊本部"),
        el("突撃戦車中隊", 3, 70, [("de-brummbaer", 14)], "中隊"),
    ],
    modifiers=["armored"],
)
# 1941年の突撃砲大隊(短砲身):中隊3 × 6両=18両(1939年の中隊は小隊3 × 2両。中隊の数は TODO(要裏取り):Wettstein『Sturmartillerie』)
toe(
    "de-stug-abt-1941",
    "突撃砲大隊(III号突撃砲 短砲身・独1941)",
    "assault_gun_battalion",
    [
        el("大隊本部", 1, 12, [("de-kar98k", 10)], "大隊本部"),
        el("突撃砲中隊", 3, 45, [("de-stug3e", 6)], "中隊"),
    ],
    modifiers=["armored"],
)
# 1944年の戦車駆逐中隊(IV号駆逐戦車)14両(KStN の中隊の数は TODO(要裏取り))を3つで大隊に
toe(
    "de-jgpz-abt-1944",
    "戦車駆逐大隊(IV号駆逐戦車・独1944)",
    "tank_destroyer_battalion",
    [
        el("大隊本部", 1, 12, [("de-jgpz4", 2)], "大隊本部"),
        el("戦車駆逐中隊", 3, 60, [("de-jgpz4", 14)], "中隊"),
    ],
    modifiers=["armored"],
)
# 1944年の装甲擲弾兵大隊(半装軌車)。中隊ごとにパンツァーシュレック3・パンツァーファウスト18(1944年6月の通達、中)。
# 1944年4月・7月の freie Gliederung では分隊からパンツァーシュレックを外した(中)→ ここでは入れない。人員・機関銃・半装軌車の数は TODO(要裏取り:KStN 1114(fG))
toe(
    "de-pzgr-bn-1944",
    "装甲擲弾兵大隊(半装軌車・独1944)",
    "mechanized_infantry_battalion",
    [
        el("大隊本部", 1, 40, [("de-kar98k", 25), ("de-mp40", 10), ("de-sdkfz251", 3)], "大隊本部"),
        el("装甲擲弾兵中隊", 3, 150, [("de-kar98k", 90), ("de-mp40", 25), ("de-stg44", 10), ("de-mg42", 18), ("de-sdkfz251", 17), ("de-pzf30", 18)], "中隊"),
        el("重火器中隊", 1, 160, [("de-kar98k", 110), ("de-mg42s", 4), ("de-grw34", 6), ("de-pak40", 3), ("de-sdkfz251", 18)], "中隊"),
    ],
)
# 砲兵大隊(leFH 18 3個中隊 × 4門、sFH 18 3個中隊 × 4門)。人員は TODO(要裏取り)
toe(
    "de-art-abt-lefh18",
    "砲兵大隊(leFH 18・独)",
    "artillery_battalion",
    [
        el("大隊本部・観測", 1, 60, [("de-kar98k", 50)], "大隊本部"),
        el("砲兵中隊(10.5cm)", 3, 130, [("de-kar98k", 100), ("de-mg34", 2), ("de-lefh18", 4)], "中隊"),
    ],
)
toe(
    "de-art-abt-sfh18",
    "重砲兵大隊(sFH 18・独)",
    "artillery_battalion",
    [
        el("大隊本部・観測", 1, 60, [("de-kar98k", 50)], "大隊本部"),
        el("砲兵中隊(15cm)", 3, 150, [("de-kar98k", 110), ("de-mg34", 2), ("de-sfh18", 4)], "中隊"),
    ],
)
# ロケット砲連隊(Werfer-Regiment。クルスク南部の第55):15cm ネーベルヴェルファー 41 の大隊3 × 中隊3 × 6基=54基の**仮置き**
# (前は sFH 18 の重砲兵大隊で代えていた。中隊6基・大隊3個中隊は一般的な形。TODO(要裏取り):第55ロケット砲連隊の当時の編成)
toe(
    "de-werfer-regt-1943",
    "ロケット砲連隊(ネーベルヴェルファー・独1943)",
    "artillery_battalion",
    [
        el("連隊本部・大隊本部・観測", 1, 200, [("de-kar98k", 170), ("de-truck", 20)], "連隊本部"),
        el("ロケット砲中隊(15cm)", 9, 110, [("de-kar98k", 90), ("de-mg34", 2), ("de-nbw41", 6), ("de-truck", 8)], "大隊", 3),
    ],
    echelon="regiment",
)
# 装甲師団の自走砲大隊(装甲砲兵連隊の I 大隊):ヴェスペ2個中隊・フンメル1個中隊、各6門(検索の要約で一致。中)。人員は TODO(要裏取り)
toe(
    "de-pzart-abt-1943",
    "自走砲大隊(ヴェスペ・フンメル・独1943)",
    "sp_artillery_battalion",
    [
        el("大隊本部・観測", 1, 60, [("de-kar98k", 50)], "大隊本部"),
        el("自走砲中隊(ヴェスペ)", 2, 90, [("de-kar98k", 70), ("de-mg34", 2), ("de-wespe", 6)], "中隊"),
        el("自走砲中隊(フンメル)", 1, 100, [("de-kar98k", 80), ("de-mg34", 2), ("de-hummel", 6)], "中隊"),
    ],
    modifiers=["armored"],
)
# 偵察中隊(装甲車)。数は TODO(要裏取り)
toe(
    "de-recon-coy",
    "装甲偵察中隊(Sd.Kfz. 222・独)",
    "recon_squadron",
    [
        el("装甲車小隊", 3, 18, [("de-sdkfz222", 6), ("de-mp40", 6)], "小隊"),
    ],
    echelon="company",
)

# 1918年の野砲兵大隊(FK 16):中隊3 × 4門の**仮置き**(TODO(要裏取り):Cron『Imperial German Army 1914–18』)。10.5cm leFH 16 は弾の重さが分からず入れていない
toe(
    "de-art-abt-1918",
    "野砲兵大隊(FK 16・独1918)",
    "artillery_battalion",
    [
        el("大隊本部・観測", 1, 50, [("de-gew98", 40)], "大隊本部"),
        el("砲兵中隊(7.7cm)", 3, 120, [("de-gew98", 90), ("de-fk16", 4)], "中隊"),
    ],
)

# 8.8cm 高射砲の中隊(対戦車に使う):門数4は**仮置き**(TODO(要裏取り):アラスでロンメルが集めた門数)
toe(
    "de-flak88-bty-1940",
    "高射砲中隊(8.8cm・独1940)",
    "antitank_battalion",
    [el("高射砲中隊(8.8cm)", 1, 120, [("de-kar98k", 80), ("de-flak18", 4)], "中隊")],
    echelon="company",
    modifiers=[],
)
# 1940年の第7装甲師団の戦車大隊(38(t) が主)。中隊の数・両数は**仮置き**(TODO(要裏取り):Jentz『Panzertruppen 1』。第25戦車連隊は 38(t) が多かった)
toe(
    "de-pz-abt-1940-38t",
    "戦車大隊(38(t)・IV号・独1940)",
    "tank_battalion",
    [
        el("大隊本部(戦車)", 1, 20, [("de-pz38t", 2)], "大隊本部"),
        el("軽戦車中隊(38(t))", 2, 80, [("de-pz38t", 15), ("de-pz2c", 3)], "中隊"),
        el("中戦車中隊(IV号)", 1, 70, [("de-pz4d", 8), ("de-pz2c", 3)], "中隊"),
    ],
)

# ---- 1942〜43年(根拠は equipment-de.md の「1942〜43年」の節)----
# 1942年の歩兵連隊:形は1939〜41年と同じ。歩兵中隊は軽機関銃12・対戦車銃3・軽迫撃砲3(1941年5月〜42年10月の猟兵師団の表。中)。
# 第14中隊は牽引の対戦車砲9〜12門(中:Wikipedia『Panzerjäger』)→ Pak 38 9・Pak 36 3 とした(内訳は TODO(要裏取り))
toe(
    "de-ir-1942",
    "歩兵連隊(独1942)",
    "infantry_regiment",
    [
        el("連隊本部・通信小隊", 1, 70, [("de-kar98k", 55), ("de-mp40", 10)], "連隊本部"),
        el("小銃中隊", 9, 200, [("de-kar98k", 165), ("de-mp40", 13), ("de-mg34", 12), ("de-legrw36", 3), ("de-pzb39", 3)], "大隊", 3),
        el("機関銃中隊", 3, 200, [("de-kar98k", 160), ("de-mp40", 8), ("de-mg34s", 12), ("de-grw34", 6)], "大隊", 3),
        el("第13中隊(歩兵砲)", 1, 180, [("de-kar98k", 130), ("de-leig18", 6), ("de-sig33", 2)], "連隊直轄"),
        el("第14中隊(対戦車)", 1, 170, [("de-kar98k", 120), ("de-mg34", 6), ("de-pak38", 9), ("de-pak36", 3)], "連隊直轄"),
    ],
)
# 1942年の戦車大隊(III号・IV号 F2)。中隊の数・両数の内訳は TODO(要裏取り:Jentz『Panzertruppen 1』)。III号の中隊2・IV号の中隊1で置いた
toe(
    "de-pz-abt-1942",
    "戦車大隊(III号・IV号 F2・独1942)",
    "tank_battalion",
    [
        el("大隊本部(戦車)", 1, 25, [("de-pz3l", 2)], "大隊本部"),
        el("軽戦車中隊(III号)", 2, 90, [("de-pz3j", 8), ("de-pz3l", 9)], "中隊"),
        el("中戦車中隊(IV号)", 1, 80, [("de-pz4f2", 4), ("de-pz4d", 10)], "中隊"),
    ],
)
# 1942年の重戦車大隊(組織D):中隊3 ×(ティーガー9・III号10)(中:LoneSentry・panzerworld)。III号は長砲身の L 型で代えた(実際は短砲身の N 型が多い。TODO)
toe(
    "de-tiger-abt-1942",
    "重戦車大隊(ティーガー・III号・独1942)",
    "tank_battalion",
    [
        el("大隊本部(戦車)", 1, 30, [("de-tiger1", 2)], "大隊本部"),
        el("重戦車中隊", 3, 100, [("de-tiger1", 9), ("de-pz3l", 10)], "中隊"),
    ],
)
# 1943年の重戦車大隊:1943年4月22日の命令で中隊14両(本部2+小隊4両×3)、大隊45両(中:panzerworld、第506重戦車大隊)
toe(
    "de-tiger-abt-1943",
    "重戦車大隊(ティーガー・独1943)",
    "tank_battalion",
    [
        el("大隊本部(戦車)", 1, 30, [("de-tiger1", 3)], "大隊本部"),
        el("重戦車中隊(ティーガー)", 3, 85, [("de-tiger1", 14)], "中隊"),
    ],
)
# 1942年末の突撃砲大隊:中隊10両 × 3+本部1 = 31両(中隊10両は1942年末から、31両は1942年11月の改編。いずれも低〜中で2件)。
# 中隊の10両のうち3両まで StuH 42 になりえたが、ここでは入れていない
toe(
    "de-stug-abt-1942",
    "突撃砲大隊(III号突撃砲 F・独1942)",
    "assault_gun_battalion",
    [
        el("大隊本部(突撃砲)", 1, 12, [("de-stug3f", 1)], "大隊本部"),
        el("突撃砲中隊", 3, 60, [("de-stug3f", 10)], "中隊"),
    ],
    modifiers=["armored"],
)

# 1943年7月12日のライプシュタンダルテの戦車連隊:11日夜に56両(中:warhistory.org)。内訳は II号4・III号5・IV号47・ティーガー4・指揮戦車7
# (**低**:出典のないフォーラム)。IV号は1943年夏には L/48 の G 型後期・H 型が主とみなし H 型で代えた(TODO(要裏取り))。指揮戦車は入れていない
toe(
    "de-ss-pz-regt-1943",
    "SS戦車連隊(ライプシュタンダルテ・独1943年7月)",
    "panzer_regiment",
    [
        el("重戦車中隊(ティーガー)", 1, 20, [("de-tiger1", 4)], "重戦車中隊"),
        el("戦車中隊(IV号)", 4, 60, [("de-pz4h", 12)], "戦車大隊"),
        el("軽戦車小隊(III号・II号)", 1, 40, [("de-pz3l", 5), ("de-pz2c", 4)], "戦車大隊"),
    ],
)
# ---- クルスク南部(ツィタデレ作戦)の7月4〜5日の戦車連隊(docs/research/oob-audit-2026-12.md の C)----
# 上の de-ss-pz-regt-1943 はプロホロフカの前夜(7月11日)の LAH の減った形なので、7月5日の攻勢の始めには別の表を使う。
# 両数は検索の要約(フォーラムの転記を含む)で、確かさは中。出典候補は Zetterling & Frankson『Kursk 1943: A Statistical Analysis』、
# Glantz & House『The Battle of Kursk』、Nipe『Blood, Steel, and Myth』。TODO(要裏取り):原典で確かめる
# LAH 7月4日:III号13・IV号83・ティーガー13(Taylor & Francis の 2024年の論文・Osprey の記事の表。Dupuy Institute は IV号79)。II号4は 11日の表から
toe(
    "de-pz-regt-lah-1943-07",
    "SS戦車連隊(ライプシュタンダルテ・独1943年7月5日)",
    "panzer_regiment",
    [
        el("重戦車中隊(ティーガー)", 1, 65, [("de-tiger1", 13)], "重戦車中隊"),
        el("戦車中隊(IV号)", 6, 75, [("de-pz4h", 13)], "戦車大隊"),
        el("連隊本部・軽戦車小隊(III号・IV号・II号)", 1, 90, [("de-pz3l", 13), ("de-pz4h", 5), ("de-pz2c", 4)], "連隊本部"),
    ],
)
# ダス・ライヒ:III号48・IV号30・ティーガー12・鹵獲した T-34 18(Axis History Forum の書き込み。日付は書いていないが、
# 11日の Weidinger の数=III号34・IV号18・ティーガー1・T-34 8 より前の始めの数とみなす)。確かさは中〜低
toe(
    "de-pz-regt-dr-1943-07",
    "SS戦車連隊(ダス・ライヒ・独1943年7月5日)",
    "panzer_regiment",
    [
        el("重戦車中隊(ティーガー)", 1, 60, [("de-tiger1", 12)], "重戦車中隊"),
        el("戦車中隊(IV号)", 2, 75, [("de-pz4h", 15)], "第I大隊"),
        el("戦車中隊(III号)", 3, 80, [("de-pz3l", 16)], "第I大隊"),
        el("鹵獲戦車中隊(T-34)", 1, 75, [("de-t34-beute", 18)], "第III大隊(T-34)"),
    ],
)
# トーテンコップ 7月4日:III号(長砲身)59・IV号(短砲身)5・IV号(長砲身)42・ティーガー11(Glantz『The Battle of Kursk』の日ごとの表を
# 書き込みで転記したもの。1日はティーガー15)。短砲身の IV号は F2 で代えた
toe(
    "de-pz-regt-tk-1943-07",
    "SS戦車連隊(トーテンコップ・独1943年7月5日)",
    "panzer_regiment",
    [
        el("重戦車中隊(ティーガー)", 1, 55, [("de-tiger1", 11)], "重戦車中隊"),
        el("戦車中隊(IV号)", 3, 75, [("de-pz4h", 14)], "第I大隊"),
        el("戦車中隊(IV号・短砲身ほか)", 1, 30, [("de-pz4f2", 5)], "第I大隊"),
        el("戦車中隊(III号)", 4, 75, [("de-pz3l", 15)], "第II大隊"),
    ],
)
# GD 戦車連隊:ティーガー15(第3大隊の重戦車中隊)。ほかは II号4・III号12・火炎放射戦車14(III号で代えた)・IV号68 の仮置き
# (始めの戦車は 118両という要約がある。内訳の出典は未確認)。TODO(要裏取り):出典候補 Zetterling & Frankson、Spaeter『History of the Panzerkorps GD』
toe(
    "de-pz-regt-gd-1943-07",
    "戦車連隊(グロースドイッチュラント・独1943年7月5日)",
    "panzer_regiment",
    [
        el("重戦車中隊(ティーガー)", 1, 75, [("de-tiger1", 15)], "第III大隊(ティーガー)"),
        el("戦車中隊(IV号)", 5, 75, [("de-pz4h", 13)], "第I・第II大隊"),
        el("連隊本部・軽戦車・火炎放射戦車", 1, 150, [("de-pz4h", 3), ("de-pz3l", 26), ("de-pz2c", 4)], "連隊本部"),
    ],
)
# 陸軍の装甲師団の戦車連隊(第3・第6・第7・第11・第19装甲師団):始めの両数は 89〜112(修理中を含む。フォーラムの書き込み)。
# III号と IV号の割合は確かめていない=半分ずつの仮置き(90両)。師団ごとの差は部隊の戦力(strength)で表す。TODO(要裏取り):Zetterling & Frankson
toe(
    "de-pz-regt-army-1943-07",
    "戦車連隊(陸軍の装甲師団・独1943年7月)",
    "panzer_regiment",
    [
        el("戦車中隊(IV号)", 4, 70, [("de-pz4h", 11)], "戦車大隊"),
        el("戦車中隊(III号)", 4, 70, [("de-pz3l", 11)], "戦車大隊"),
        el("連隊本部・大隊本部", 1, 60, [("de-pz3l", 2)], "連隊本部"),
    ],
)
# 第39戦車連隊(第10戦車旅団):パンター D 型200両の2個大隊(Dupuy Institute「Appendix II: The 39th Panzer Regiment at Kursk」の題の記事)。
# 中隊22両・大隊本部・連隊本部の割り振りは仮置き。パンター D 型は A 型の品目で代えた
toe(
    "de-pz-regt-39-1943-07",
    "第39戦車連隊(パンター・独1943年7月)",
    "panzer_regiment",
    [
        el("戦車中隊(パンター)", 8, 90, [("de-panther", 22)], "第51・第52戦車大隊"),
        el("連隊本部・大隊本部", 1, 90, [("de-panther", 24)], "連隊本部"),
    ],
)
# 1943年の装甲擲弾兵連隊(1944年の形から、1944年の装備=突撃銃・パンツァーファウストを除き、第1大隊を半装軌車にしたもの)。**仮置き**(TODO(要裏取り))
toe(
    "de-pzgr-regt-1943",
    "装甲擲弾兵連隊(第1大隊が半装軌車・独1943)",
    "panzergrenadier_regiment",
    [
        el("連隊本部・本部中隊", 1, 120, [("de-kar98k", 80), ("de-mp40", 20), ("de-mg42", 4), ("de-truck", 15)], "連隊本部"),
        el("装甲擲弾兵中隊(半装軌車)", 3, 150, [("de-kar98k", 95), ("de-mp40", 30), ("de-mg42", 18), ("de-sdkfz251", 17)], "第I大隊(半装軌車)"),
        el("重火器中隊(半装軌車)", 1, 160, [("de-kar98k", 110), ("de-mg42s", 4), ("de-grw34", 6), ("de-pak40", 3), ("de-sdkfz251", 18)], "第I大隊(半装軌車)"),
        el("装甲擲弾兵中隊(トラック)", 3, 150, [("de-kar98k", 105), ("de-mp40", 25), ("de-mg42", 18), ("de-mg42s", 4), ("de-grw34", 2), ("de-truck", 10)], "第II大隊(トラック)"),
        el("重火器中隊(トラック)", 1, 140, [("de-kar98k", 100), ("de-mp40", 10), ("de-grw42", 4), ("de-pak38", 3), ("de-truck", 12)], "第II大隊(トラック)"),
        el("重歩兵砲中隊", 1, 110, [("de-kar98k", 70), ("de-sig33", 6)], "連隊直轄"),
    ],
)

# ---- バストーニュの部隊の大きさの編制表(シナリオの「史実の編成(実数)」で使う。根拠は equipment-de.md の 3節)----
# 1944年の戦車連隊(第2装甲師団):パンター大隊・IV号大隊。中隊は自由編成(freie Gliederung)で14両(中:Flames of War の第2装甲師団の解説)。
# 12月16日の実際の両数は TODO(要裏取り:Jentz『Panzertruppen 2』、Nevenkin『Fire Brigades』)。定数で置く
toe(
    "de-pz-regt-1944",
    "戦車連隊(パンター・IV号・独1944)",
    "panzer_regiment",
    [
        el("連隊本部(戦車)", 1, 30, [("de-panther", 3)], "連隊本部"),
        el("戦車中隊(パンター)", 4, 75, [("de-panther", 14)], "第I大隊(パンター)"),
        el("戦車中隊(IV号)", 4, 75, [("de-pz4h", 14)], "第II大隊(IV号)"),
    ],
)
# 教導戦車連隊130(装甲教導師団):12月16日にパンター30・IV号27・駆逐戦車約20(中:historyofwar、Warlord Games。駆逐戦車は IV号/70 とも
# III号突撃砲ともいわれる)。IV号/70 は武器の表がないので IV号駆逐戦車(L/48)で代えた(TODO)
toe(
    "de-pz-lehr-130-1944",
    "教導戦車連隊130(装甲教導師団・独1944年12月)",
    "panzer_regiment",
    [
        el("戦車中隊(パンター)", 2, 75, [("de-panther", 15)], "第I大隊(パンター)"),
        el("戦車中隊(IV号)", 2, 75, [("de-pz4h", 14)], "第II大隊(IV号)"),
        el("駆逐戦車中隊", 2, 50, [("de-jgpz4", 10)], "配属の駆逐戦車"),
    ],
)
# 1944年の装甲擲弾兵連隊(トラック):大隊2 ×(擲弾兵中隊3+重火器中隊)、連隊直轄に自走の重歩兵砲中隊と工兵中隊(中:1944年8月1日の米国の研究、sturmpanzer)。
# 3個中隊で 重機関銃4・軽機関銃18・8cm 迫撃砲2(同。中隊ごとか3個中隊の合計か読み取れず、中隊ごととした。中〜低)。重火器中隊は 2cm 高射機関砲6・12cm 迫撃砲4(中)。
# 2cm 高射機関砲は対空の武器の表がないので入れていない(TODO)。人員・小銃・パンツァーファウストの数は TODO(要裏取り:KStN 1114・1121)
toe(
    "de-pzgr-regt-1944",
    "装甲擲弾兵連隊(トラック・独1944)",
    "panzergrenadier_regiment",
    [
        el("連隊本部・本部中隊", 1, 120, [("de-kar98k", 80), ("de-mp40", 20), ("de-mg42", 4), ("de-truck", 15)], "連隊本部"),
        el("装甲擲弾兵中隊", 6, 150, [("de-kar98k", 100), ("de-mp40", 25), ("de-stg44", 10), ("de-mg42", 18), ("de-mg42s", 4), ("de-grw34", 2), ("de-pzf30", 18), ("de-truck", 10)], "大隊", 2),
        el("重火器中隊", 2, 140, [("de-kar98k", 100), ("de-mp40", 10), ("de-grw42", 4), ("de-truck", 12)], "大隊", 2),
        el("重歩兵砲中隊(自走)", 1, 110, [("de-kar98k", 70), ("de-sig33", 6)], "連隊直轄"),
        el("工兵中隊", 1, 150, [("de-kar98k", 110), ("de-mp40", 20), ("de-mg42", 12), ("de-pzf30", 18), ("de-truck", 10)], "連隊直轄", engineer=True),
    ],
)
# 第1大隊が半装軌車の装甲擲弾兵連隊(装甲師団の第1連隊。中:同上)。半装軌車の大隊は de-pzgr-bn-1944 と同じ形
_spw = P.T["de-pzgr-bn-1944"]["elements"]
_truck = P.T["de-pzgr-regt-1944"]["elements"]
toe(
    "de-pzgr-regt-1944-spw",
    "装甲擲弾兵連隊(第1大隊が半装軌車・独1944)",
    "panzergrenadier_regiment",
    [_truck[0]]
    + [{**e, "group": "第I大隊(半装軌車)", "groupCount": 1} for e in _spw]
    + [{**e, "count": e["count"] // 2, "group": "第II大隊(トラック)", "groupCount": 1} for e in _truck[1:3]]
    + _truck[3:],
)
# 1944年の降下猟兵連隊:大隊3 ×(猟兵中隊3=約170名+機関銃中隊=重機関銃8・8cm 迫撃砲4)、第13中隊=12cm 迫撃砲9〜12(163名)、
# 第14中隊=対戦車(186名、Pak 40 3と多くの携行対戦車火器)、連隊 約3,206名(中:Feldgrau、ww2.dk。13と14の番号は資料で逆)。
# 機関銃中隊の 7.5cm 無反動砲2 は武器の表がないので入れていない(TODO)。猟兵中隊の軽機関銃・パンツァーシュレックの数は TODO(要裏取り)
toe(
    "de-fjr-1944",
    "降下猟兵連隊(独1944)",
    "volksgrenadier_regiment",
    [
        el("連隊本部・本部中隊", 1, 200, [("de-kar98k", 150), ("de-mp40", 30), ("de-mg42", 6)], "連隊本部"),
        el("降下猟兵中隊", 9, 170, [("de-kar98k", 110), ("de-mp40", 25), ("de-stg44", 10), ("de-mg42", 16), ("de-pzf30", 12)], "大隊", 3),
        el("機関銃中隊", 3, 150, [("de-kar98k", 110), ("de-mp40", 10), ("de-mg42s", 8), ("de-grw34", 4)], "大隊", 3),
        el("迫撃砲中隊(12cm)", 1, 163, [("de-kar98k", 120), ("de-grw42", 10)], "連隊直轄"),
        el("対戦車中隊", 1, 186, [("de-kar98k", 100), ("de-mp40", 20), ("de-pak40", 3), ("de-rpzb54", 36)], "連隊直轄"),
    ],
)

W_NOTES = (
    "ドイツ軍の武器(1丁・1門・1両あたり)と装備品の一覧。汎用のパックの後ろに重ねて使う。威力の物差しは docs/research/equipment-calibration.md、"
    "射程・貫通力・装甲・年の根拠は docs/research/equipment-de.md(検索結果の要約による二次資料)。"
    f"TODO(要裏取り):表より遠い帯は表の最後の値({'、'.join(far)})。作り直しは tools/packs/build_de.py"
)
T_NOTES = (
    "ドイツ軍の実数の編制表(人員・装備品で書く)。1918年・1939〜41年・1944年。根拠は docs/research/equipment-de.md。中隊の人員・装備の数の多くは "
    "TODO(要裏取り)(KStN の原文を確かめていない)。作り直しは tools/packs/build_de.py"
)
# ---- 工兵(docs/research/engineers.md)----
# 1944年の歩兵師団の工兵大隊:中隊3(1つは自転車)。機関銃37・火炎放射器20・迫撃砲6(中:第352歩兵師団の例)。
# 人員は TODO(要裏取り:K.St.N. の Pionier-Kompanie・Stab、TM-E 30-451 の図133〜135)。中隊は装甲擲弾兵連隊の工兵中隊と同じ150人、
# 大隊本部は60人の仮置き。機関銃は中隊12・本部1、火炎放射器は中隊6・本部2、迫撃砲(8cm)は中隊2 に分けた(分け方は仮置き)
toe(
    "de-pi-bn-1944",
    "工兵大隊(独1944・歩兵師団)",
    "engineer_battalion",
    [
        el("大隊本部", 1, 60, [("de-kar98k", 45), ("de-mp40", 8), ("de-mg42", 1), ("de-flammenwerfer41", 2)], "大隊本部"),
        el("工兵中隊", 3, 150, [("de-kar98k", 110), ("de-mp40", 20), ("de-mg42", 12), ("de-flammenwerfer41", 6), ("de-grw34", 2), ("de-pzf30", 6)], "中隊"),
    ],
    echelon="battalion",
)

# ---- 汎用の編成で仮置きしていた部隊のための編制表(docs/research/equipment-de.md の「師団の砲兵・偵察・高射砲・アフリカ」の節)----
# 歩兵師団の砲兵連隊:leFH 18 の大隊3と sFH 18 の大隊1(中:1939〜44年の歩兵師団の表)。国民擲弾兵師団の砲兵連隊は約1,744名で、大隊の数と砲の内訳は資料で割れる
# (TODO(要裏取り):KStN の VGD の砲兵連隊、Nafziger『German Order of Battle Infantry』)。同じ形で置いた
_lefh = P.T["de-art-abt-lefh18"]["elements"]
_sfh = P.T["de-art-abt-sfh18"]["elements"]
toe(
    "de-art-regt-1944",
    "砲兵連隊(leFH 18 3個大隊・sFH 18 1個大隊・独)",
    "artillery_group",
    [el("連隊本部・観測", 1, 90, [("de-kar98k", 70)], "連隊本部")]
    + [{**e, "count": e["count"] * 3, "group": "軽砲兵大隊(leFH 18)", "groupCount": 3} for e in _lefh]
    + [{**e, "group": "重砲兵大隊(sFH 18)"} for e in _sfh],
)
# 1944年の擲弾兵大隊・国民擲弾兵大隊:連隊の大隊1つ分(本部を含まない)
_gr = P.T["de-gr-1944"]["elements"]
toe("de-gr-bn-1944", "擲弾兵大隊(独1944)", "infantry_battalion", [{**e, "count": e["count"] // 2, "group": "大隊", "groupCount": 1} for e in _gr if e.get("group") == "大隊"])
_vg = P.T["de-vgr-1944"]["elements"]
toe("de-vgr-bn-1944", "国民擲弾兵大隊(独1944)", "volksgrenadier_battalion", [{**e, "count": e["count"] // 2, "group": "大隊", "groupCount": 1} for e in _vg if e.get("group") == "大隊"])
# 1939〜41年の歩兵大隊:連隊の大隊1つ分(ナルヴィクの駆逐艦の乗員の大隊は、ノルウェー軍の倉庫の小銃・機関銃で武装した。陸の大隊の形で置いた。TODO(要裏取り))
_r39 = P.T["de-ir-1939"]["elements"]
toe("de-ir-bn-1939", "歩兵大隊(独1939〜41)", "infantry_battalion", [{**e, "count": e["count"] // 3, "group": "大隊", "groupCount": 1} for e in _r39 if e.get("group") == "大隊"])
# 1944年の装甲偵察大隊(装甲師団):装甲車中隊(プーマ 13〜16)・半装軌車の偵察中隊2〜3・重中隊(中:KStN 1162 系の要約)。
# 両数・人員は TODO(要裏取り:Jentz『Panzertruppen 2』)。装甲車16・偵察中隊2(Sd.Kfz. 251 17 ずつ)・重中隊(8cm 迫撃砲6・2cm 高射機関砲6)の**仮置き**
toe(
    "de-pz-aa-1944",
    "装甲偵察大隊(独1944)",
    "recon_squadron",
    [
        el("大隊本部", 1, 50, [("de-kar98k", 30), ("de-mp40", 10), ("de-sdkfz251", 3)], "大隊本部"),
        el("装甲車中隊(プーマ)", 1, 90, [("de-mp40", 40), ("de-sdkfz234", 16)], "中隊"),
        el("装甲偵察中隊(半装軌車)", 2, 150, [("de-kar98k", 80), ("de-mp40", 25), ("de-stg44", 10), ("de-mg42", 18), ("de-sdkfz251", 17), ("de-pzf30", 12)], "中隊"),
        el("重中隊", 1, 140, [("de-kar98k", 90), ("de-grw34", 6), ("de-flak38", 6), ("de-sdkfz251", 10)], "中隊"),
    ],
)
# 1942年のアフリカの偵察大隊(第3・第33・第580):装甲車中隊(Sd.Kfz. 222・231)・オートバイ(自動車化)中隊・重中隊(Pak 38・7.5cm 歩兵砲)(中〜低:検索の要約)。
# 両数・門数は TODO(要裏取り:Jentz『Tank Combat in North Africa』)。装甲車 222 8・231 6、中隊1、Pak 38 3・leIG 18 2 の**仮置き**
toe(
    "de-aa-1942",
    "偵察大隊(アフリカ・独1942)",
    "recon_squadron",
    [
        el("装甲車中隊", 1, 90, [("de-mp40", 30), ("de-sdkfz222", 8), ("de-sdkfz231", 6)], "中隊"),
        el("自動車化偵察中隊", 1, 160, [("de-kar98k", 120), ("de-mp40", 15), ("de-mg34", 12), ("de-legrw36", 3)], "中隊"),
        el("重中隊", 1, 120, [("de-kar98k", 90), ("de-pak38", 3), ("de-leig18", 2), ("de-mg34", 2)], "中隊"),
    ],
)
# ---- 1940〜42年の装甲師団の師団直轄(docs/research/oob-audit-2026-12.md の B)----
# 戦車駆逐大隊(Panzerjäger-Abteilung)1940〜41年:3.7cm Pak 36 の中隊3 × 12門=36門(中:よく引かれる形。KStN は TODO(要裏取り))。
# 人員は中隊 約170の仮置き(第14(対戦車)中隊と同じ)
toe(
    "de-pzjg-abt-1940",
    "戦車駆逐大隊(Pak 36・独1940〜41)",
    "antitank_battalion",
    [
        el("大隊本部", 1, 50, [("de-kar98k", 40), ("de-truck", 8)], "大隊本部"),
        el("対戦車中隊(3.7cm)", 3, 170, [("de-kar98k", 120), ("de-mg34", 4), ("de-pak36", 12), ("de-truck", 15)], "中隊"),
    ],
)
# 1942年(アフリカの第33・第39戦車駆逐大隊):5cm Pak 38 と、鹵獲したソ連の 7.62cm 砲(Pak 36(r))を混ぜた。
# 7.62cm の品目がないので、中隊3 × (Pak 38 6・Pak 40 3)の**仮置き**(Pak 40 で 7.62cm を代えた。TODO(要裏取り):Jentz『Tank Combat in North Africa』)
toe(
    "de-pzjg-abt-1942",
    "戦車駆逐大隊(Pak 38・7.62cm・独1942)",
    "antitank_battalion",
    [
        el("大隊本部", 1, 50, [("de-kar98k", 40), ("de-truck", 8)], "大隊本部"),
        el("対戦車中隊", 3, 160, [("de-kar98k", 110), ("de-mg34", 4), ("de-pak38", 6), ("de-pak40", 3), ("de-truck", 15)], "中隊"),
    ],
)
# 捜索大隊(Aufklärungs-Abteilung)1940〜41年の装甲師団:装甲車中隊2・オートバイ狙撃兵中隊・重中隊(中:1940年の装甲師団の編成の要約。
# 両数・人員は TODO(要裏取り))。装甲車中隊は軽装甲車12・重装甲車6 の仮置き
toe(
    "de-aa-1940",
    "捜索大隊(装甲師団・独1940〜41)",
    "recon_squadron",
    [
        el("大隊本部", 1, 50, [("de-kar98k", 35), ("de-mp40", 10)], "大隊本部"),
        el("装甲車中隊", 2, 90, [("de-mp40", 30), ("de-sdkfz222", 12), ("de-sdkfz231", 6)], "中隊"),
        el("オートバイ狙撃兵中隊", 1, 180, [("de-kar98k", 145), ("de-mp40", 13), ("de-mg34", 12), ("de-legrw36", 3)], "中隊"),
        el("重中隊", 1, 120, [("de-kar98k", 90), ("de-pak36", 3), ("de-leig18", 2), ("de-mg34", 2)], "中隊"),
    ],
)
# 1942年の戦車連隊(アフリカの第5・第8戦車連隊):戦車大隊2(中:検索の要約。Pz.Rgt. 8 は2個大隊)。大隊は 1942年の戦車大隊と同じ形
_pz42 = P.T["de-pz-abt-1942"]["elements"]
toe(
    "de-pz-regt-1942",
    "戦車連隊(III号・IV号・独1942)",
    "panzer_regiment",
    [el("連隊本部(戦車)", 1, 30, [("de-pz3l", 2)], "連隊本部")] + [{**e, "count": e["count"] * 2, "group": "戦車大隊", "groupCount": 2} for e in _pz42],
)
# 1942年のアフリカの狙撃兵連隊(第104・第115):大隊2(中:検索の要約)。中隊は 1942年の歩兵連隊の中隊をトラックで動かす形、
# 連隊の歩兵砲中隊・対戦車中隊は 1942年の歩兵連隊と同じとした(TODO(要裏取り):第15・第21装甲師団の 1942年5月の兵力)。第90軽師団の連隊も同じ形で置く
_ir42 = P.T["de-ir-1942"]["elements"]
toe(
    "de-schuetzen-regt-1942",
    "狙撃兵連隊(自動車化・独1942)",
    "panzergrenadier_regiment",
    [{**e, "count": e["count"] * 2 // 3, "groupCount": 2} if e.get("group") == "大隊" else e for e in _ir42]
    + [el("輸送段列(トラック)", 1, 60, [("de-truck", 60)], "連隊直轄")],
)
# 重戦車駆逐大隊(フェルディナント):中隊3 × 14両と本部3 で 45両(中:第654大隊の記録の要約)
toe(
    "de-ferdinand-abt-1943",
    "重戦車駆逐大隊(フェルディナント・独1943)",
    "tank_destroyer_battalion",
    [
        el("大隊本部", 1, 30, [("de-ferdinand", 3)], "大隊本部"),
        el("重戦車駆逐中隊", 3, 90, [("de-ferdinand", 14)], "中隊"),
    ],
)
# 混成高射砲大隊(重高射砲中隊 8.8cm 4門 × 3・軽高射砲中隊 2cm 12門 × 2):(中:ドイツ空軍の gemischte Flak-Abteilung の要約。人員は TODO)
toe(
    "de-flak-abt-1944",
    "混成高射砲大隊(8.8cm・2cm・独)",
    "aa_battalion",
    [
        el("重高射砲中隊(8.8cm)", 3, 130, [("de-kar98k", 90), ("de-flak18", 4), ("de-flak38", 2)], "重高射砲"),
        el("軽高射砲中隊(2cm)", 2, 150, [("de-kar98k", 110), ("de-flak38", 12)], "軽高射砲"),
    ],
)
# 師団の戦車駆逐大隊(牽引):Pak 40 の中隊3 × 12門(中:1943〜44年の歩兵師団の Panzerjäger-Abteilung のうち牽引の中隊。実際は突撃砲・自走の中隊と混ざる。TODO)
toe(
    "de-pak-abt-1944",
    "戦車駆逐大隊(牽引 Pak 40・独1944)",
    "antitank_battalion",
    [
        el("大隊本部", 1, 40, [("de-kar98k", 30)], "大隊本部"),
        el("対戦車中隊(Pak 40)", 3, 130, [("de-kar98k", 100), ("de-mg42", 6), ("de-pak40", 12)], "中隊"),
    ],
)
# 山岳砲兵大隊(GebG 36):中隊3 × 4門(中:山岳砲兵連隊の大隊)。クレタでは空輸で運べた分だけで、実数は TODO(要裏取り)
toe(
    "de-geb-art-abt-1941",
    "山岳砲兵大隊(GebG 36・独1941)",
    "artillery_battalion",
    [
        el("大隊本部・観測", 1, 60, [("de-kar98k", 50)], "大隊本部"),
        el("山砲中隊(7.5cm)", 3, 120, [("de-kar98k", 90), ("de-gebg36", 4)], "中隊"),
    ],
)

# 1942年の装甲師団の砲兵連隊(アフリカの第33・第155):leFH 18 の大隊2と sFH 18 の大隊1(中:検索の要約)。1942年5月の門数は TODO(要裏取り)
toe(
    "de-pz-art-regt-1942",
    "装甲砲兵連隊(leFH 18 2個大隊・sFH 18 1個大隊・独1942)",
    "artillery_group",
    [el("連隊本部・観測", 1, 80, [("de-kar98k", 60)], "連隊本部")]
    + [{**e, "count": e["count"] * 2, "group": "軽砲兵大隊(leFH 18)", "groupCount": 2} for e in _lefh]
    + [{**e, "group": "重砲兵大隊(sFH 18)"} for e in _sfh],
)

# 段列(docs/research/organic-recon-trains.md):歩兵師団の連隊の段列は馬で引く(TM-E 30-451『Handbook on German Military Forces』、
# Wikipedia『Horses in World War II』)。装甲擲弾兵・自動車化の連隊はトラック。
# 連隊本部の乗馬小隊・自転車小隊は1944年の KStN を確かめられないので書いていない(TODO(要裏取り):Tessin『Verbände und Truppen』第15巻の KStN)
for _t in ["de-ir-1918", "de-ir-1939", "de-ir-1942", "de-gr-1944", "de-vgr-1944", "de-gr-bn-1944", "de-vgr-bn-1944", "de-ir-bn-1939"]:
    P.support(_t, trains="horse")
# 1940〜41年の自動車化の狙撃兵連隊・GD・オートバイ狙撃兵大隊もトラック(上の編制表の自動車化の中隊)
for _t in ["de-pzgr-bn-1944", "de-pzgr-regt-1943", "de-pzgr-regt-1944", "de-pzgr-regt-1944-spw", "de-schuetzen-regt-1942", "de-sr-1940", "de-ir-gd-1940", "de-krad-bn-1940"]:
    P.support(_t, trains="motor")

# 連隊の中の工兵小隊・乗馬(自転車)小隊(ユーザー判断 2026-12、docs/research/divisional-troops.md の1)。
# 1939年の歩兵連隊の連隊本部中隊は通信小隊・工兵小隊(Pionierzug)・乗馬小隊(Reiterzug)(miniatures.de『German Infantry Regiment, 1939』、
# Lone Sentry『German Infantry Regiment』(Tactical and Technical Trends)の「乗馬の偵察小隊」)。1944年の擲弾兵連隊は乗馬小隊が自転車小隊に。
# 人員(工兵小隊約45・乗馬小隊約32・自転車小隊約30)は TODO(要裏取り):Tessin『Verbände und Truppen』第15巻の KStN 1944(Bundesarchiv の Bd_15)。
# 今までの本部は通信小隊だけを数えていたので、小隊は足す(人員が増える)
for _t, _mount in [("de-ir-1939", "horse"), ("de-ir-1942", "horse"), ("de-gr-1944", "bicycle"), ("de-vgr-1944", "bicycle")]:
    P.organic(_t, "工兵小隊(連隊本部中隊)", 1, 45, [("de-kar98k", 36), ("de-mp40", 4), ("de-mg34", 3)], "連隊本部", engineer=True)
    P.organic(_t, "乗馬小隊(連隊本部中隊)" if _mount == "horse" else "自転車小隊(連隊本部中隊)", 1, 32 if _mount == "horse" else 30,
              [("de-kar98k", 26), ("de-mp40", 3), ("de-mg34", 2)], "連隊本部", recon=_mount)
# 自動車化の狙撃兵連隊(1940)・狙撃兵連隊(1942)の連隊本部の工兵小隊(自動車化)。中(TM-E 30-451 の装甲師団の狙撃兵連隊の本部中隊)。人員は TODO(要裏取り)
P.organic("de-sr-1940", "工兵小隊(自動車化)", 1, 40, [("de-kar98k", 32), ("de-mp40", 4), ("de-mg34", 3), ("de-truck", 3)], "連隊本部", engineer=True, carve="連隊本部・本部中隊(自動車化)")
P.organic("de-schuetzen-regt-1942", "工兵小隊(自動車化)", 1, 40, [("de-kar98k", 32), ("de-mp40", 4), ("de-mg34", 3), ("de-truck", 3)], "連隊本部", engineer=True)
# 1943年の装甲擲弾兵連隊の工兵中隊(1944年の連隊と同じ形。1943年に連隊の工兵中隊が付いた時期は TODO(要裏取り):Nafziger『German Order of Battle: Panzers and Artillery』)
P.organic("de-pzgr-regt-1943", "工兵中隊", 1, 150, [("de-kar98k", 110), ("de-mp40", 20), ("de-mg42", 12), ("de-truck", 10)], "連隊直轄", engineer=True)
# 1944年の降下猟兵連隊の第15中隊(工兵)。中(Wikipedia『Fallschirmjäger-Regiment』の1944年の編成、人員は TODO(要裏取り))
P.organic("de-fjr-1944", "第15中隊(工兵)", 1, 150, [("de-kar98k", 110), ("de-mp40", 25), ("de-mg42", 10), ("de-flammenwerfer41", 3)], "連隊直轄", engineer=True)
# オートバイ狙撃兵大隊の重中隊の工兵小隊(重中隊の名前どおり。今までは人員に数えて印がなかった)。人員は TODO(要裏取り)
P.organic("de-krad-bn-1940", "工兵小隊(重中隊)", 1, 40, [("de-kar98k", 32), ("de-truck", 3)], "大隊", engineer=True, carve="重中隊(歩兵砲・対戦車・工兵)")


# ---- 師団直轄の工兵大隊・捜索(騎兵)部隊(ユーザー判断 2026-12。全作戦の師団に置く tools/scenarios/divisional_troops.py)。
# 人員・装備の多くは仮置きで TODO(要裏取り)。根拠と出典の候補は docs/research/divisional-troops.md

toe("de-pi-bn-1940", "工兵大隊(独1939〜42)", "engineer_battalion", [
    el("大隊本部", 1, 60, [("de-kar98k", 45), ("de-mp40", 8)], "大隊本部"),
    el("工兵中隊", 3, 150, [("de-kar98k", 120), ("de-mp40", 12), ("de-mg34", 9), ("de-flammenwerfer41", 3), ("de-pzb39", 3)], "大隊"),
])
toe("de-pi-bn-1918", "工兵大隊(独1918)", "engineer_battalion", [
    el("大隊本部", 1, 30, [("de-gew98", 25)], "大隊本部"),
    el("工兵中隊", 2, 220, [("de-gew98", 200), ("de-mg0815", 4)], "大隊"),
])
# 歩兵師団の捜索大隊(1939〜43):乗馬中隊・自転車中隊・重中隊(TM-E 30-451、中)
toe("de-aa-id-1940", "捜索大隊(歩兵師団・独1939〜43)", "recon_squadron", [
    el("大隊本部", 1, 40, [("de-kar98k", 30), ("de-mp40", 6)], "大隊本部"),
    {**el("乗馬中隊", 1, 210, [("de-kar98k", 180), ("de-mp40", 10), ("de-mg34", 9)], "大隊"), "recon": "horse"},
    {**el("自転車中隊", 1, 160, [("de-kar98k", 140), ("de-mp40", 8), ("de-mg34", 9)], "大隊"), "recon": "bicycle"},
    el("重中隊", 1, 140, [("de-kar98k", 100), ("de-leig18", 2), ("de-pak36", 3), ("de-sdkfz222", 3)], "大隊"),
])
# 1944年の歩兵・国民擲弾兵師団の捜索は自転車のフュージリア大隊(中:KStN 149 V 1944年9月の自転車フュージリア中隊)
toe("de-fus-bn-1944", "フュージリア大隊(自転車・独1944)", "recon_squadron", [
    el("大隊本部", 1, 50, [("de-kar98k", 35), ("de-mp40", 10)], "大隊本部"),
    {**el("フュージリア中隊(自転車)", 3, 140, [("de-kar98k", 95), ("de-mp40", 20), ("de-stg44", 10), ("de-mg42", 12), ("de-pzf30", 6)], "大隊"), "recon": "bicycle"},
    el("重中隊", 1, 130, [("de-kar98k", 90), ("de-grw34", 6), ("de-leig18", 2)], "大隊"),
])
toe("de-kav-esk-1918", "師団騎兵中隊(独1918)", "recon_squadron", [
    {**el("騎兵中隊", 1, 150, [("de-gew98", 140), ("de-mg0815", 2)], "中隊"), "recon": "horse"},
], echelon="company")

# 師団の対空砲兵(ユーザー判断 2026-12-10:推測で置く。docs/research/divisional-troops.md の対空。門数・人員は TODO(要裏取り))
# 独:歩兵の師団の高射機関砲中隊(戦車猟兵大隊の第14中隊。2cm 12門)。装甲・装甲擲弾兵の師団の1942年からは陸軍の高射砲大隊(de-flak-abt-1944)
toe("de-fla-kp-1940", "高射機関砲中隊(2cm・独1940〜45)", "aa_battalion", [
    el("中隊本部", 1, 30, [("de-kar98k", 25), ("de-truck", 3)], "本部"),
    el("高射機関砲小隊", 3, 55, [("de-kar98k", 40), ("de-flak38", 4), ("de-truck", 5)], "中隊"),
], echelon="company")

# 山岳猟兵連隊(1939〜41年。ノルウェー・クレタ島):特技の山岳(山地を速く動き、疲れにくい。ルールパックの specialties)。
# 編成は1939年の歩兵連隊の写しとし、段列は駄馬(porter)。実際は大隊ごとに重中隊(山砲 7.5cm GebG 36 ほか)を持ち、連隊の歩兵砲中隊はない。
# 人員・火器の内訳は TODO(要裏取り):出典候補は Tessin『Verbände und Truppen』の Gebirgsjäger-Regiment の KStN、Lucas『Hitler's Mountain Troops』、
# Nafziger『German Order of Battle: Infantry』の山岳師団の項
P.T["de-geb-jr-1939"] = {**copy.deepcopy(P.T["de-ir-1939"]), "name": "山岳猟兵連隊(独1939〜41)", "trains": "porter", "specialties": ["mountain"]}

P.write(W_NOTES, T_NOTES)
