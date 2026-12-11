#!/usr/bin/env python3
"""
英連邦軍の装備品パックと実数の編制パック(data/weapons/uk.json・data/toe/uk.json)を作る。

    python3 tools/packs/build_uk.py

汎用のパック(ww1-korea-generic)の後ろに重ねて使う。書き方は build_de.py と同じ(equipment_common.Pack)。
1丁・1両あたりの威力は tools/packs/equipment_common.py の物差し(docs/research/equipment-calibration.md)。
根拠と信頼度は docs/research/equipment-uk.md(小火器・ボーイズ・2ポンド砲・3インチ迫撃砲・25ポンド砲の射程は pacific-weapons-1941-45.md の値を流用)。
この環境では資料のページを直接読めず、検索結果の要約だけで組み立てた。**仮置き**の値は調査メモに一覧。

ID は「uk-」で始める(太平洋のパックの uk_ と重ならないように)。距離はヤードの表をメートルに直した(500yd = 457m)。
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import equipment_common as c  # noqa: E402

P = c.Pack("uk")
W, far = P.W, P.far
YD = 0.9144


def yd(table):
    return [(round(d * YD), mm) for d, mm in table]


# ---------------------------------------------------------------- 武器(1丁・1門・1両あたり)
W["uk-rifle"] = c.rifle("小銃(ボルトアクション)", c.RE["bolt_rifle"])
W["uk-smg"] = c.smg("短機関銃")
W["uk-lmg"] = c.mg("軽機関銃 ブレン", c.RE["lmg"])
W["uk-hmg"] = c.mg("重機関銃 ヴィッカース(三脚・水冷)", c.RE["hmg"], tripod=True)
W["uk-mg-vehicle"] = c.mg("車載機関銃 ベサ", c.RE["lmg"])
# ボーイズ:垂直で 23.2/91m・18.8/460m(中)。ほかの国の対戦車銃と同じく表のまま
W["uk-boys"] = c.at_weapon("対戦車銃 ボーイズ", [23, 19], 91, 460)
# PIAT:75mm(2件)と 100mm(2件)で食い違い → 少ない方の 75mm。有効 105m(115yd。中)
W["uk-piat"] = c.at_weapon("PIAT", [75, 75], 50, 105)
# 迫撃砲:2インチ 弾1.0kg・最大460m は**仮置き**(TODO(要裏取り))。3インチ 弾4.5kg は**仮置き**、射程は1942年の改良後 2,500m(中)
W["uk-mortar2in"] = c.mortar("2インチ迫撃砲", 1.0, 460)
W["uk-mortar3in"] = c.mortar("3インチ迫撃砲", 4.5, 2500)
W["uk-mortar3in-early"] = c.mortar("3インチ迫撃砲(改良前)", 4.5, 1460)
# 対戦車砲(30°の板):2ポンド 53/91m・47/460m・40/910m・34/1400m(低)。6ポンド(APCBC)95/100yd・87/500yd・80/1000yd・74/1500yd(低〜中:2件がほぼ一致)。
# 17ポンド(APCBC)127/600yd・120/1000yd(Osprey。Wikipedia の 140/500m・131/1000m より低い方。中)
PEN2 = [(91, 53), (460, 47), (910, 40), (1400, 34)]
PEN6 = yd([(100, 95), (500, 87), (1000, 80), (1500, 74)])
PEN17 = yd([(600, 127), (1000, 120)])
# 75mm OQF:6ポンド砲を広げて米国の 75mm 弾を撃つ(中)→ 米 75mm M3 の表(M61、30°)を使う
PEN75 = yd([(500, 61), (1000, 56), (1500, 51), (2000, 46)])
W["uk-2pdr"] = c.at_gun("2ポンド対戦車砲", 40, PEN2, far, "uk-2pdr")
W["uk-6pdr"] = c.at_gun("6ポンド対戦車砲", 57, PEN6, far, "uk-6pdr")
W["uk-17pdr"] = c.at_gun("17ポンド対戦車砲", 76, PEN17, far, "uk-17pdr")
W["uk-2pdr-tank"] = c.tank_gun("2ポンド砲(戦車)", 40, PEN2, far, "uk-2pdr-tank")
W["uk-6pdr-tank"] = c.tank_gun("6ポンド砲(クルセーダー III)", 57, PEN6, far, "uk-6pdr-tank")
W["uk-75mm-m2"] = c.tank_gun("75mm(グラント。米の M2/M3 砲)", 75, PEN75, far, "uk-75mm-m2")
W["uk-75mm"] = c.tank_gun("75mm OQF(クロムウェル・チャーチル)", 75, PEN75, far, "uk-75mm")
W["uk-17pdr-tank"] = c.tank_gun("17ポンド砲(ファイアフライ)", 76, PEN17, far, "uk-17pdr-tank")
W["uk-17pdr-td"] = c.tank_gun("17ポンド砲(アキリーズ)", 76, PEN17, far, "uk-17pdr-td", td=True)
# 20ポンド砲(センチュリオン Mk 3):APDS で 330mm/910m(垂直。中:Wikipedia)→ ほかの国の 30° の値にそろえて 0.85 倍(ゲームの見立て)。傾いた装甲には弱かった
W["uk-20pdr"] = c.tank_gun("20ポンド砲(センチュリオン Mk 3)", 85, [(910, round(330 * 0.85))], far, "uk-20pdr")
# ストークス 3インチ迫撃砲(1918年):弾 4.84kg・最大約800yd=732m(中:Wikipedia ほか。1,200yd とする資料もある)
W["uk-stokes"] = c.mortar("ストークス 3インチ迫撃砲", 4.84, 732)
# 1918年の戦車の武装:Mark V 雄型の 6ポンド砲(57mm、6cwt の短砲身。弾は名前の通り 6ポンド=約2.7kg。中:Wikipedia『Mark V tank』)。
# 主に機関銃座・陣地を榴弾で潰した。射程 1,000m は**仮置き**(TODO(要裏取り):Fletcher『British Mark IV/V Tanks』)。対戦車の貫通力は書かない
W["uk-6pdr-6cwt"] = c.mortar("6ポンド砲 6cwt(Mark V 雄型)", 2.7, 1000, arcing=False)
# 戦車の機関銃:オチキス .303(中:Wikipedia『Mark V tank』『Medium Mark A Whippet』)。車載の軽機関銃とした
W["uk-hotchkiss-tank"] = c.mg("車載機関銃 オチキス .303", c.RE["lmg"])
# 砲(間接射撃):25ポンド砲 弾11.3kg(名前の通り25ポンド。中)・最大12,253m(中〜高)
# 75mm パック榴弾砲 M1A1(米からの供与。空輸軽砲兵連隊):米のパックと同じ値(弾 6.24kg・最大 8,790m)
W["uk-75-pack"] = c.howitzer("75mm 榴弾砲 M1A1(パック・米国製)", 6.24, 8790)
W["uk-25pdr"] = c.howitzer("25ポンド砲", 11.3, 12253)
# 1918年の野砲:18ポンド砲 弾 約8.4kg(名前の通り18ポンド。中)・最大 約6,000m(Mk I・II の砲架 6,525yd。1918年の Mk IV の砲架では 9,300yd。TODO(要裏取り):Wikipedia『QF 18-pounder gun』)
W["uk-18pdr"] = c.howitzer("18ポンド砲", 8.4, 5966)
# 4.5インチ榴弾砲 弾 16kg(35ポンド。中:Victoria War Memorial Archive)・最大 約6,700m(7,300yd。TODO(要裏取り))
W["uk-45in-how"] = c.howitzer("4.5インチ榴弾砲", 16.0, 6675)
W["uk-bofors"] = c.piece("aa_gun", 1.0, "40mm 機関砲(ボフォース)")
W["uk-37in"] = c.at_gun("3.7インチ高射砲", 94, [(500, 125), (1000, 117), (1500, 108), (2000, 100)], far, "uk-37in", antiAir=1.0)

# ---------------------------------------------------------------- 装備品
item = P.item
Y = c.years
HP = c.VEHICLE_HP

item("uk-lewis", "ルイス軽機関銃", "lmg", Y(1915, 1945), [("uk-lmg", 1)], crew=2, desc="47発の円盤弾倉。1918年には小隊ごとに1挺の班を持ち、夏から増やした", short="ルイス")
item("uk-smle", "リー・エンフィールド No.1 Mk III 小銃", "rifle", Y(1907, 1945), [("uk-rifle", 1)], specs={"口径": ".303", "有効射程 m": 503}, short="SMLE")
item("uk-no4", "リー・エンフィールド No.4 小銃", "rifle", Y(1941, 1953), [("uk-rifle", 1)], specs={"口径": ".303"}, desc="年は TODO(要裏取り)", short="No.4")
item("uk-thompson", "トンプソン短機関銃", "smg", Y(1940, 1943), [("uk-smg", 1)], specs={"口径": ".45"}, desc="ステンが行き渡るまでの米国製", short="トンプソン")
item("uk-sten", "ステン短機関銃", "smg", Y(1941, 1953), [("uk-smg", 1)], specs={"口径 mm": 9}, short="ステン")
item("uk-bren", "ブレン軽機関銃", "lmg", Y(1938, 1953), [("uk-lmg", 1)], crew=2, specs={"発射速度 発/分": "480〜540", "有効射程 m": 550}, desc="小銃分隊ごとに1挺。弾倉式で銃身を替えて撃ち続けられる", short="ブレン")
item("uk-vickers", "ヴィッカース重機関銃", "hmg", Y(1912, 1953), [("uk-hmg", 1)], crew=4, specs={"発射速度 発/分": "450〜500"}, desc="第二次大戦では歩兵大隊ではなく、師団の機関銃大隊が持った", short="ヴィッカース")
item("uk-boys", "ボーイズ対戦車銃", "at_rifle", Y(1937, 1943), [("uk-boys", 1)], crew=2, specs={"貫通 mm/91m(垂直)": 23.2}, short="ボーイズ")
item("uk-piat", "PIAT 対戦車擲弾発射器", "at_launcher", Y(1943, 1950), [("uk-piat", 1)], crew=2, specs={"貫通 mm": "75〜100(異説)", "有効射程 m": 105}, desc="ばねで成形炸薬の弾を撃ち出す。中隊本部に3つで、小隊に1つずつ配る", short="PIAT")
item("uk-mortar2in", "2インチ迫撃砲", "mortar", Y(1938, 1953), [("uk-mortar2in", 1)], crew=2, specs={"弾 kg": "1.0(仮置き)", "最大射程 m": "460(仮置き)"}, desc="小隊本部に1門", short="2インチ迫")
item("uk-mortar3in-early", "3インチ迫撃砲 Mk II(1942年の改良前)", "mortar", Y(1932, 1942), [("uk-mortar3in-early", 1)], crew=6, specs={"弾 kg": "4.5(仮置き)", "最大射程 m": 1460}, short="3インチ迫(初期)")
item("uk-mortar3in", "3インチ迫撃砲(改良後)", "mortar", Y(1942, 1953), [("uk-mortar3in", 1)], crew=6, specs={"弾 kg": "4.5(仮置き)", "最大射程 m": 2500}, short="3インチ迫")
item("uk-2pdr", "2ポンド対戦車砲", "at_gun", Y(1938, 1943), [("uk-2pdr", 1)], crew=5, specs={"貫通 mm/460m": 47}, short="2ポンド砲")
item("uk-6pdr", "6ポンド対戦車砲", "at_gun", Y(1942, 1950), [("uk-6pdr", 1)], crew=6, specs={"貫通 mm/457m": 87}, short="6ポンド砲")
item("uk-17pdr", "17ポンド対戦車砲", "at_gun", Y(1943, 1953), [("uk-17pdr", 1)], crew=7, specs={"貫通 mm/549m": 127}, desc="パンター・ティーガーを正面から相手にできた英軍の砲。徹甲弾の値で、APDS は入れていない", short="17ポンド砲")
item("uk-25pdr", "25ポンド砲", "field_gun", Y(1940, 1953), [("uk-25pdr", 1)], crew=6, specs={"弾 kg": 11.3, "最大射程 m": 12253}, desc="野砲兼榴弾砲。直接照準で対戦車にも使った", short="25ポンド砲")
# 戦車・駆逐戦車(装甲は実質の厚さ mm)
item("uk-matilda1", "マチルダ I 歩兵戦車(A11)", "tank", Y(1938, 1940), [("uk-mg-vehicle", 1)], crew=2, hp=HP["light_tank"], armor={"front": 60, "side": 60, "rear": 60, "turretFront": 60, "turretSide": 60}, desc="機関銃1挺だけの歩兵戦車。装甲は最大60mm(10〜60mm。中:Wikipedia)で、面ごとの厚さは**仮置き**。アラスでは独の 37mm 対戦車砲が通らなかった", short="マチルダ I")
item("uk-matilda2", "マチルダ II 歩兵戦車", "tank", Y(1939, 1942), [("uk-2pdr-tank", 1), ("uk-mg-vehicle", 1)], crew=4, hp=HP["medium_tank"], armor={"front": 78, "side": 65, "rear": 55, "turretFront": 75, "turretSide": 75}, desc="装甲の値は**仮置き**(広く引かれる値。TODO(要裏取り))。1940〜41年はドイツ・イタリアの多くの対戦車砲で抜けなかった", short="マチルダ II")
item("uk-crusader3", "クルセーダー III 巡航戦車", "tank", Y(1942, 1943), [("uk-6pdr-tank", 1), ("uk-mg-vehicle", 1)], crew=3, hp=HP["medium_tank"], armor={"front": 51, "side": 28, "rear": 28, "turretFront": 51, "turretSide": 28}, desc="最大51mm(中:Wikipedia、The Tank Museum)。側面・後面は**仮置き**(TODO(要裏取り))。速いが故障が多かった", short="クルセーダー III")
item("uk-crusader2", "クルセーダー II 巡航戦車(2ポンド砲)", "tank", Y(1941, 1942), [("uk-2pdr-tank", 1), ("uk-mg-vehicle", 1)], crew=4, hp=HP["medium_tank"], armor={"front": 49, "side": 28, "rear": 28, "turretFront": 49, "turretSide": 24}, desc="クルセーダー作戦(1941年11月)の主力の巡航戦車。前面49mm は広く引かれる値で、ほかの面は**仮置き**(TODO(要裏取り):The Tank Museum、Fletcher『The Great Tank Scandal』)。故障が多かった", short="クルセーダー II")
item("uk-a13", "巡航戦車 Mk IV(A13 Mk II)", "tank", Y(1939, 1941), [("uk-2pdr-tank", 1), ("uk-mg-vehicle", 1)], crew=4, hp=HP["light_tank"], armor={"front": 30, "side": 14, "rear": 14, "turretFront": 30, "turretSide": 20}, desc="クリスティー式の足の速い巡航戦車。装甲は最大30mm(中)で、面ごとの厚さは**仮置き**(TODO(要裏取り))。1941年の第7機甲旅団には A10・A13 が混じっていた", short="A13")
item("uk-valentine", "ヴァレンタイン歩兵戦車(2ポンド砲)", "tank", Y(1940, 1944), [("uk-2pdr-tank", 1), ("uk-mg-vehicle", 1)], crew=3, hp=HP["medium_tank"], armor={"front": 65, "side": 60, "rear": 60, "turretFront": 65, "turretSide": 60}, desc="前面65mm(中)。側面60は確かめられず**仮置き**(TODO(要裏取り))。ソ連にも多く送られた", short="ヴァレンタイン")
item("uk-grant", "グラント中戦車(M3 の英軍型)", "tank", Y(1942, 1943), [("uk-75mm-m2", 1), ("uk-2pdr-tank", 1), ("uk-mg-vehicle", 2)], crew=6, hp=HP["medium_tank"], armor={"front": 51, "side": 38, "rear": 38, "turretFront": 51, "turretSide": 51}, desc="米の M3 リーの砲塔を英軍向けにしたもの。装甲は M3 リーと同じ。砲塔の 37mm は2ポンド砲とほぼ同じ威力とみなした", short="グラント")
item("uk-cromwell", "クロムウェル巡航戦車", "tank", Y(1944, 1950), [("uk-75mm", 1), ("uk-mg-vehicle", 2)], crew=5, hp=HP["medium_tank"], armor={"front": 76, "side": 32, "rear": 32, "turretFront": 76, "turretSide": 60}, desc="最大76mm(中)。どの面かと側面・砲塔側面は**仮置き**(TODO(要裏取り))。足が速い", short="クロムウェル")
item("uk-firefly", "シャーマン VC ファイアフライ", "tank", Y(1944, 1945), [("uk-17pdr-tank", 1), ("uk-mg-vehicle", 1)], crew=4, hp=HP["medium_tank"], armor={"front": 91, "side": 38, "rear": 38, "turretFront": 76, "turretSide": 51}, desc="シャーマンに17ポンド砲を積んだもの。小隊(troop)に1両で、残りはクロムウェルやシャーマン。装甲は米の M4 と同じとした", short="ファイアフライ")
item("uk-churchill7", "チャーチル VII 歩兵戦車", "tank", Y(1944, 1950), [("uk-75mm", 1), ("uk-mg-vehicle", 2)], crew=5, hp=HP["heavy_tank"], armor={"front": 152, "side": 95, "rear": 51, "turretFront": 152, "turretSide": 95}, specs={"重量 t": 41}, desc="車体・砲塔の前面152mm、側面95mm(中)。遅いが重装甲で歩兵の直協に使った", short="チャーチル VII")
item("uk-stuart", "スチュアート軽戦車(ハニー)", "tank", Y(1941, 1945), [("uk-2pdr-tank", 1), ("uk-mg-vehicle", 2)], crew=4, hp=HP["light_tank"], armor={"front": 43, "side": 25, "rear": 25, "turretFront": 44, "turretSide": 32}, desc="米国の M5A1。主砲 37mm は 2ポンド砲とほぼ同じ威力とみなした(装甲は米の M5A1 と同じ)", short="スチュアート")
# 自走砲(自走砲兵):セクストン(ラム/シャーマンの車台に25ポンド砲)。オープントップの薄い装甲(信頼度 低。TODO(要裏取り))
item("uk-sexton", "25ポンド自走砲 セクストン", "spg", Y(1943, 1956), [("uk-25pdr", 1), ("uk-lmg", 1)], crew=6, hp=c.VEHICLE_HP["spg"], armor={"front": 32, "side": 25, "rear": 25}, specs={"弾 kg": 11.3, "最大射程 m": 12253}, desc="機甲師団の野砲連隊", short="セクストン")
item("uk-achilles", "17ポンド自走砲 アキリーズ", "tank_destroyer", Y(1944, 1945), [("uk-17pdr-td", 1)], crew=5, hp=HP["tank_destroyer"], armor={"front": 66, "side": 19, "rear": 19}, desc="米の M10 に17ポンド砲を積んだもの。装甲は M10 と同じ", short="アキリーズ")
item("uk-carrier", "ユニバーサル・キャリア", "halftrack", Y(1939, 1953), [("uk-lmg", 1)], crew=3, hp=0.5, desc="装甲は 7〜10mm。薄い装甲として装甲の要素にしない。ブレンを積む", short="キャリア")
item("uk-centurion3", "センチュリオン Mk 3 巡航戦車", "tank", Y(1948, 1953), [("uk-20pdr", 1), ("uk-mg-vehicle", 1)], crew=4, hp=5.0, armor={"front": 143, "side": 51, "rear": 51, "turretFront": 152, "turretSide": 89}, specs={"重量 t": 50}, desc="車体前面 76.2mm @ 58°(実質 約143、計算)・砲塔前面152(ゲームの wiki の値。中〜低)。側面・後面・砲塔側面は**仮置き**(TODO(要裏取り))。1950年に第8軽騎兵連隊が朝鮮へ持ち込んだ", short="センチュリオン")
item("uk-18pdr", "18ポンド砲", "field_gun", Y(1904, 1940), [("uk-18pdr", 1)], crew=6, specs={"弾 kg": 8.4, "最大射程 m": "約6,000(1918年の Mk IV の砲架で約8,500)"}, desc="第一次大戦の英の主力の野砲。榴散弾と榴弾", short="18ポンド砲")
item("uk-45in-how", "4.5インチ榴弾砲", "field_gun", Y(1909, 1940), [("uk-45in-how", 1)], crew=6, specs={"弾 kg": 16.0, "最大射程 m": "約6,700"}, desc="野砲旅団の D 中隊の軽榴弾砲", short="4.5インチ榴")
# 1918年の戦車。装甲は Mark V が前面16・側面12・上下8(中:Wikipedia。8〜14mm とする資料もある)、ホイペットは最大14(中:Wikipedia)
item("uk-mk5-male", "Mark V 戦車(雄型)", "tank", Y(1918, 1919), [("uk-6pdr-6cwt", 2), ("uk-hotchkiss-tank", 4)], crew=8, hp=HP["heavy_tank"], armor={"front": 16, "side": 12, "rear": 12}, specs={"重量 t": 29, "最高速度 km/h": 7.4}, desc="リカードのエンジンと遊星歯車の操向で、1人で操縦できた初めての英の重戦車。アミアンでは第5戦車旅団の Mark V が豪軍団と進んだ", short="Mark V 雄")
item("uk-mk5-female", "Mark V 戦車(雌型)", "tank", Y(1918, 1919), [("uk-hotchkiss-tank", 6)], crew=8, hp=HP["heavy_tank"], armor={"front": 16, "side": 12, "rear": 12}, specs={"重量 t": 28, "最高速度 km/h": 7.4}, desc="機関銃だけの型。雄型と組んで歩兵を支えた。機関銃の数は TODO(要裏取り)", short="Mark V 雌")
item("uk-whippet", "中戦車 Mark A ホイペット", "tank", Y(1918, 1919), [("uk-hotchkiss-tank", 4)], crew=3, hp=HP["medium_tank"], armor={"front": 14, "side": 14, "rear": 14}, specs={"重量 t": 14, "最高速度 km/h": 13.4}, desc="騎兵と組んで突破口を広げるための速い戦車。アミアンでは「ミュージカル・ボックス」が1両で敵の後方を9時間荒らした", short="ホイペット")
item("uk-stokes", "ストークス 3インチ迫撃砲", "mortar", Y(1915, 1918), [("uk-stokes", 1)], crew=5, specs={"弾 kg": 4.84, "最大射程 m": "約730(1,100 とする資料も)"}, desc="塹壕戦のための軽い迫撃砲。旅団の迫撃砲中隊に8門", short="ストークス")
item("uk-sherman5", "シャーマン V(M4A4・英)", "tank", Y(1943, 1945), [("uk-75mm", 1), ("uk-mg-vehicle", 2)], crew=5, hp=HP["medium_tank"], armor={"front": 91, "side": 38, "rear": 38, "turretFront": 76, "turretSide": 51}, desc="米の M4A4 の英軍型。近衛機甲師団の主力。装甲は米の M4 と同じとみなした(中)", short="シャーマン V")
item("uk-daimler-ac", "ダイムラー装甲車", "armored_car", Y(1941, 1953), [("uk-2pdr-tank", 1), ("uk-mg-vehicle", 1)], crew=3, hp=c.VEHICLE_HP["armored_car"], desc="2ポンド砲の砲塔を持つ装甲車。装甲は 16mm 前後で、装甲の要素にしない(中)", short="ダイムラー装甲車")
item("uk-dingo", "ダイムラー偵察車(ディンゴ)", "armored_car", Y(1939, 1953), [("uk-lmg", 1)], crew=2, hp=0.5, short="ディンゴ")
item("uk-jeep", "ジープ(英)", "truck", Y(1942, 1953), short="ジープ")
item("uk-vickers-k", "ヴィッカース K 機関銃(ジープ載せ)", "lmg", Y(1940, 1945), [("uk-lmg", 1)], crew=2, desc="空挺偵察中隊のジープに2挺ずつ載せた(中)", short="ヴィッカース K")
item("uk-75-pack", "75mm パック榴弾砲 M1A1(米国製)", "howitzer", Y(1942, 1953), [("uk-75-pack", 1)], crew=6, specs={"弾 kg": "6.24(TODO)", "最大射程 m": 8790}, desc="米国から受け取り、グライダーで運んだ", short="75mm 山砲")
item("uk-truck", "トラック(3トン)", "truck", Y(1939, 1953), short="トラック")
item("uk-bofors", "40mm 機関砲(ボフォース)", "aa_gun", Y(1938, 1953), [("uk-bofors", 1)], crew=8, desc="師団の軽対空砲連隊の砲。地上の目標にも撃った", short="ボフォース")
item("uk-37in", "3.7インチ高射砲 Mk 3", "aa_gun", Y(1938, 1953), [("uk-37in", 1)], crew=10, desc="英の重高射砲。対戦車にはあまり使われなかった", short="3.7インチ")

# ---------------------------------------------------------------- 編制表
el = P.el
toe = P.toe

# 1944年の歩兵大隊(1944年11月の WE II/233/3):845名(36+809。中:bayonetstrength)。ライフル中隊4(5+120名、小隊3、分隊にブレン1、
# 小隊本部に2インチ迫撃砲1、中隊本部に PIAT 3。中)。支援中隊:3インチ迫撃砲6(2門とする資料もある。中〜低)・キャリア13(中)・
# 6ポンド砲6(**未確認**:検索では1941年の2ポンド砲8しか出なかった。TODO(要裏取り))。小銃・ステンの数は TODO
toe(
    "uk-inf-bn-1944",
    "歩兵大隊(英1944)",
    "infantry_battalion",
    [
        el("大隊本部・本部中隊", 1, 120, [("uk-no4", 90), ("uk-sten", 15), ("uk-bren", 2)], "大隊本部"),
        el("ライフル中隊", 4, 125, [("uk-no4", 95), ("uk-sten", 15), ("uk-bren", 9), ("uk-mortar2in", 3), ("uk-piat", 3)], "中隊"),
        el("迫撃砲小隊", 1, 40, [("uk-no4", 30), ("uk-mortar3in", 6), ("uk-carrier", 7)], "支援中隊"),
        el("キャリア小隊", 1, 64, [("uk-no4", 40), ("uk-sten", 13), ("uk-bren", 13), ("uk-mortar2in", 4), ("uk-carrier", 13)], "支援中隊"),
        el("対戦車小隊(6ポンド砲)", 1, 55, [("uk-no4", 45), ("uk-6pdr", 6), ("uk-carrier", 6)], "支援中隊"),
        el("工兵小隊", 1, 22, [("uk-no4", 20)], "支援中隊", engineer=True),
    ],
)
# 1944年の歩兵旅団(大隊3)。旅団本部の人員は TODO(要裏取り)
bn = P.T["uk-inf-bn-1944"]["elements"]
toe(
    "uk-inf-bde-1944",
    "歩兵旅団(英1944)",
    "infantry_regiment",
    [el("旅団本部・通信", 1, 120, [("uk-no4", 90), ("uk-sten", 20)], "旅団本部")]
    + [{**e, "count": e["count"] * 3, "group": "大隊", "groupCount": 3} for e in bn],
    echelon="brigade",
)
# 1941年の歩兵大隊(マレーの英国の大隊。定数760名。中)。ライフル中隊4、ブレン・ボーイズ・2インチ迫撃砲、3インチ迫撃砲2(本部中隊。中〜低)。
# 中隊の人員・数とキャリアの数は TODO(要裏取り:1941年6月の WE、bayonetstrength)。マレーではブレン・迫撃砲が足りない部隊が多かった
toe(
    "uk-inf-bn-1941",
    "歩兵大隊(英1941)",
    "infantry_battalion",
    [
        el("大隊本部・本部中隊", 1, 160, [("uk-smle", 130), ("uk-thompson", 6), ("uk-bren", 4), ("uk-mortar3in-early", 2), ("uk-carrier", 10)], "大隊本部"),
        el("ライフル中隊", 4, 120, [("uk-smle", 100), ("uk-thompson", 6), ("uk-bren", 9), ("uk-boys", 3), ("uk-mortar2in", 3)], "中隊"),
    ],
)
# 1918年の歩兵大隊:中隊4 × 小隊4、小隊にルイス機関銃の班1(1918年4月で大隊16挺。夏から増やし、36挺とする資料もある。中:Great War Forum、Wikipedia)。
# 爆弾兵の班は1918年にはなくなり、全員が手榴弾・小銃擲弾を習った(中)。人員は TODO(要裏取り:1918年10月31日の WE(Nafziger のコレクション))。
# 旅団のストークス迫撃砲中隊(8門。中)は武器の諸元がないので入れていない
toe(
    "uk-inf-bn-1918",
    "歩兵大隊(英1918)",
    "infantry_battalion",
    [
        el("大隊本部", 1, 120, [("uk-smle", 110)], "大隊本部"),
        el("歩兵中隊", 4, 180, [("uk-smle", 170), ("uk-lewis", 4)], "中隊"),
    ],
)
# 1918年の師団の機関銃大隊:中隊4 × ヴィッカース16 = 64挺(中:Wikipedia『British Army during the First World War』)。人員は TODO
toe(
    "uk-mg-bn-1918",
    "機関銃大隊(ヴィッカース・英1918)",
    "infantry_battalion",
    [
        el("大隊本部", 1, 60, [("uk-smle", 50)], "大隊本部"),
        el("機関銃中隊", 4, 180, [("uk-smle", 150), ("uk-vickers", 16)], "中隊"),
    ],
)

# 1918年の歩兵旅団:大隊3+旅団の迫撃砲中隊(ストークス8。中:Wikipedia『British infantry brigades of the First World War』)。機関銃は1918年に師団の機関銃大隊へ移した
_bn18 = P.T["uk-inf-bn-1918"]["elements"]
toe(
    "uk-inf-bde-1918",
    "歩兵旅団(英1918)",
    "infantry_regiment",
    [el("旅団本部", 1, 60, [("uk-smle", 50)], "旅団本部")]
    + [{**e, "count": e["count"] * 3, "group": "大隊", "groupCount": 3} for e in _bn18]
    + [el("迫撃砲中隊(ストークス)", 1, 50, [("uk-smle", 30), ("uk-stokes", 8)], "旅団直轄")],
    echelon="brigade",
)
# 1918年の野砲旅団(王立野砲兵):1917年2月から 18ポンド砲の中隊3(A〜C)+4.5インチ榴弾砲の中隊1(D)(中:Wikipedia『Royal Field Artillery』)。
# 榴弾砲の中隊は1917年1月から6門(中:AWM)、18ポンド砲の中隊の6門と人員は TODO(要裏取り)
toe(
    "uk-rfa-bde-1918",
    "野砲旅団(18ポンド砲・英1918)",
    "artillery_battalion",
    [
        el("旅団本部・観測", 1, 60, [("uk-smle", 40)], "大隊本部"),
        el("砲兵中隊(18ポンド砲)", 3, 160, [("uk-smle", 60), ("uk-18pdr", 6)], "中隊"),
        el("砲兵中隊(4.5インチ榴弾砲)", 1, 160, [("uk-smle", 60), ("uk-45in-how", 6)], "中隊"),
    ],
)
# 1918年の戦車大隊(戦車軍団):中隊3 × 12両=36両(中隊は4両の小隊3。中〜低:Wikipedia『Royal Tank Regiment』『Tank Corps』の要約)。
# 雄型と雌型の割合は半々の**仮置き**、人員は TODO(要裏取り:Fletcher『British Mark IV/V Tanks』、Tank Corps の WE)
toe(
    "uk-tank-bn-mk5-1918",
    "戦車大隊(Mark V・英1918)",
    "tank_battalion",
    [
        el("大隊本部", 1, 40, [("uk-smle", 30)], "大隊本部"),
        el("戦車中隊(Mark V)", 3, 110, [("uk-mk5-male", 6), ("uk-mk5-female", 6)], "中隊"),
    ],
)
# ホイペットの大隊:アミアンでは第3・第6大隊の96両(中:Wikipedia『Battle of Amiens (1918)』)→ 1大隊48両=中隊3 × 16両とした(低。TODO(要裏取り))
toe(
    "uk-tank-bn-whippet-1918",
    "軽戦車大隊(ホイペット・英1918)",
    "tank_battalion",
    [
        el("大隊本部", 1, 40, [("uk-smle", 30)], "大隊本部"),
        el("戦車中隊(ホイペット)", 3, 60, [("uk-whippet", 16)], "中隊"),
    ],
)
# 第一次大戦の戦車の遅さ・故障・擱座・車内の疲れ(docs/research/ww1-tanks-trenches.md の1)。最高速度 Mark V 7.4km/h・ホイペット 13.4km/h(中:Wikipedia)。
# 故障・擱座はカンブレーの初日の Mark IV から出した目安(fr-ca1-grp-1918 と同じ)。ホイペットは軽く、塹壕の少ない野外を走るので擱座を 2/3 とした(仮置き)。
# アミアンの稼働数 414 → 145 → 85 → 38 → 6 両は、故障のほか砲火による損失・乗員の疲れを含む(Wikipedia)。乗員の疲れ 1.5倍は仮置き
P.ww1_tank("uk-tank-bn-mk5-1918", road_kmh=7.4, breakdown_per_km=0.025, ditch_per_km=0.015, crew_fatigue=1.5)
P.ww1_tank("uk-tank-bn-whippet-1918", road_kmh=13.4, breakdown_per_km=0.025, ditch_per_km=0.01, crew_fatigue=1.5)
# 1950年の機甲連隊(センチュリオン):形は1944年の機甲連隊と同じ中隊3 × 20+本部4 の**仮置き**(TODO(要裏取り):第8軽騎兵連隊の中隊ごとの両数)
toe(
    "uk-armd-regt-1950",
    "機甲連隊(センチュリオン・英1950)",
    "tank_battalion",
    [
        el("連隊本部(戦車)", 1, 30, [("uk-centurion3", 4)], "連隊本部"),
        el("戦車中隊(センチュリオン)", 3, 90, [("uk-centurion3", 20)], "中隊"),
    ],
    echelon="regiment",
)

# 1944年の機甲連隊(クロムウェル・ファイアフライ)。中隊3 ×(小隊4 × 4両=クロムウェル3+ファイアフライ1、中隊本部4)、連隊本部4、偵察小隊スチュアート11。
# ファイアフライが小隊に1両なのは中。両数の内訳は TODO(要裏取り:1944年の WE、Fletcher『The Universal Tank』)
toe(
    "uk-armd-regt-1944",
    "機甲連隊(クロムウェル・英1944)",
    "tank_battalion",
    [
        el("連隊本部(戦車)", 1, 30, [("uk-cromwell", 4)], "連隊本部"),
        el("偵察小隊(スチュアート)", 1, 44, [("uk-stuart", 11)], "連隊本部"),
        el("戦車中隊(クロムウェル・ファイアフライ)", 3, 100, [("uk-cromwell", 16), ("uk-firefly", 4)], "中隊"),
    ],
    echelon="regiment",
)
# 機甲連隊(シャーマン):第11機甲師団・近衛機甲師団。中隊は4両の小隊4(うち1両ファイアフライ)と中隊本部3=19両(中)。
# 連隊本部4・偵察小隊のスチュアート11 はクロムウェルの連隊と同じ(TODO(要裏取り))
toe(
    "uk-armd-regt-sherman-1944",
    "機甲連隊(シャーマン・英1944)",
    "tank_battalion",
    [
        el("連隊本部(戦車)", 1, 30, [("uk-sherman5", 4)], "連隊本部"),
        el("偵察小隊(スチュアート)", 1, 44, [("uk-stuart", 11)], "連隊本部"),
        el("戦車中隊(シャーマン V・ファイアフライ)", 3, 100, [("uk-sherman5", 15), ("uk-firefly", 4)], "中隊"),
    ],
    echelon="regiment",
)
toe(
    "uk-churchill-regt-1944",
    "戦車連隊(チャーチル・英1944)",
    "tank_battalion",
    [
        el("連隊本部(戦車)", 1, 30, [("uk-churchill7", 4)], "連隊本部"),
        el("偵察小隊(スチュアート)", 1, 44, [("uk-stuart", 11)], "連隊本部"),
        el("戦車中隊(チャーチル)", 3, 100, [("uk-churchill7", 19)], "中隊"),
    ],
    echelon="regiment",
)
# 1941年の戦車大隊(マチルダ II)。両数は TODO(要裏取り)
toe(
    "uk-matilda-bn-1941",
    "陸軍戦車大隊(マチルダ II・英1941)",
    "tank_battalion",
    [
        el("大隊本部(戦車)", 1, 30, [("uk-matilda2", 4)], "大隊本部"),
        el("戦車中隊(マチルダ II)", 3, 80, [("uk-matilda2", 16)], "中隊"),
    ],
)
# 1942年の機甲連隊(西方砂漠):グラントの中隊1・クルセーダーの中隊2・連隊本部4。**形も両数も仮置き**(TODO(要裏取り:Joslen『Orders of Battle』、
# Fletcher『The Great Tank Scandal』))
toe(
    "uk-armd-regt-1942",
    "機甲連隊(グラント・クルセーダー・英1942)",
    "tank_battalion",
    [
        el("連隊本部(戦車)", 1, 30, [("uk-crusader3", 4)], "連隊本部"),
        el("戦車中隊(グラント)", 1, 100, [("uk-grant", 12)], "中隊"),
        el("戦車中隊(クルセーダー)", 2, 70, [("uk-crusader3", 16)], "中隊"),
    ],
    echelon="regiment",
)
# 1941年11月(クルセーダー作戦)の巡航戦車連隊・軽戦車連隊:連隊本部4・中隊3(各16)の**仮置き**(TODO(要裏取り):Joslen『Orders of Battle』、
# Jentz『Tank Combat in North Africa』の連隊ごとの両数。第7機甲旅団は A10・A13・クルセーダーが混じる)
for _tid, _name, _tank, _crew in [
    ("uk-cruiser-regt-1941", "巡航戦車連隊(クルセーダー II・英1941)", "uk-crusader2", 70),
    ("uk-a13-regt-1941", "巡航戦車連隊(A13・英1941)", "uk-a13", 70),
    ("uk-stuart-regt-1941", "軽戦車連隊(スチュアート・英1941)", "uk-stuart", 70),
]:
    toe(
        _tid,
        _name,
        "tank_battalion",
        [
            el("連隊本部(戦車)", 1, 30, [(_tank, 4)], "連隊本部"),
            el("戦車中隊", 3, _crew, [(_tank, 16)], "中隊"),
        ],
        echelon="regiment",
    )
toe(
    "uk-valentine-bn-1942",
    "陸軍戦車大隊(ヴァレンタイン・英1942)",
    "tank_battalion",
    [
        el("大隊本部(戦車)", 1, 30, [("uk-valentine", 4)], "大隊本部"),
        el("戦車中隊(ヴァレンタイン)", 3, 70, [("uk-valentine", 16)], "中隊"),
    ],
)

# 1940年の陸軍戦車大隊(アラスの反撃):第4王立戦車連隊=マチルダ I 37・II 7、第7王立戦車連隊=マチルダ I 23・II 9(Axis History Forum の内訳。
# 合計はマチルダ I 58・II 16 とする Wikipedia にほぼ合う。Rommel's View の内訳は違う。中〜低)。中隊への分け方・人員は TODO(要裏取り:Saunders『Arras Counter-Attack 1940』)
for tid, name, m1, m2 in [("uk-4rtr-1940", "第4王立戦車連隊(マチルダ I・II・英1940)", 37, 7), ("uk-7rtr-1940", "第7王立戦車連隊(マチルダ I・II・英1940)", 23, 9)]:
    toe(
        tid,
        name,
        "tank_battalion",
        [
            el("各中隊のマチルダ I", 1, m1 * 2, [("uk-matilda1", m1)], "中隊(3個)"),
            el("各中隊のマチルダ II", 1, m2 * 4, [("uk-matilda2", m2)], "中隊(3個)"),
        ],
    )

# 対戦車連隊(王立砲兵):中隊4。牽引の17ポンド砲中隊2・アキリーズの中隊2(1944年。中隊12門)。分け方・人員は TODO(要裏取り)
toe(
    "uk-atk-regt-1944",
    "対戦車連隊(17ポンド砲・英1944)",
    "antitank_battalion",
    [
        el("連隊本部", 1, 40, [("uk-no4", 30)], "連隊本部"),
        el("対戦車中隊(17ポンド砲・牽引)", 2, 120, [("uk-no4", 90), ("uk-bren", 4), ("uk-17pdr", 12)], "中隊"),
        el("対戦車中隊(アキリーズ)", 2, 100, [("uk-no4", 60), ("uk-bren", 4), ("uk-achilles", 12)], "中隊"),
    ],
    echelon="regiment",
    modifiers=[],
)
# 野砲連隊(25ポンド砲):中隊3 × 8門=24門(中)。人員は TODO(要裏取り)
toe(
    "uk-field-regt-25pdr",
    "野砲連隊(25ポンド砲・英)",
    "artillery_battalion",
    [
        el("連隊本部・観測", 1, 90, [("uk-no4", 70), ("uk-bren", 2)], "連隊本部"),
        el("砲兵中隊(25ポンド砲)", 3, 190, [("uk-no4", 150), ("uk-bren", 4), ("uk-25pdr", 8)], "中隊"),
    ],
    echelon="regiment",
)

# 野砲連隊(自走・セクストン):中隊3 × 8門=24門(牽引の野砲連隊と同じ。中)。人員は TODO(要裏取り)
toe(
    "uk-field-regt-sexton",
    "野砲連隊(セクストン・英)",
    "sp_artillery_battalion",
    [
        el("連隊本部・観測", 1, 90, [("uk-no4", 70), ("uk-bren", 2)], "連隊本部"),
        el("自走砲中隊(25ポンド砲)", 3, 170, [("uk-no4", 130), ("uk-bren", 4), ("uk-sexton", 8)], "中隊"),
    ],
    echelon="regiment",
    modifiers=["armored"],
)

# ---- 汎用の編成で仮置きしていた部隊のための編制表(docs/research/equipment-uk.md の「空挺・近衛機甲・1942年の西方砂漠」の節)----
# 1944年の落下傘大隊:約613名、ライフル中隊3、3インチ迫撃砲8・ヴィッカース4・PIAT 10(中:検索の要約、paradata)。中隊の人員・ブレンの数は TODO(要裏取り:WE II/1931/2)
toe(
    "uk-para-bn-1944",
    "落下傘大隊(英1944)",
    "airborne_battalion",
    [
        el("大隊本部・本部中隊", 1, 140, [("uk-no4", 80), ("uk-sten", 40), ("uk-vickers", 4), ("uk-mortar3in", 8), ("uk-piat", 1)], "大隊本部"),
        el("ライフル中隊", 3, 124, [("uk-no4", 80), ("uk-sten", 30), ("uk-bren", 9), ("uk-mortar2in", 3), ("uk-piat", 3)], "中隊"),
        el("工兵・信号など", 1, 101, [("uk-no4", 70), ("uk-sten", 25)], "直轄"),
    ],
    modifiers=["airborne"],
)
_pb = P.T["uk-para-bn-1944"]["elements"]
toe(
    "uk-para-bde-1944",
    "落下傘旅団(英1944)",
    "airborne_regiment",
    [el("旅団本部・防衛小隊", 1, 120, [("uk-no4", 80), ("uk-sten", 30)], "旅団本部")] + [{**e, "count": e["count"] * 3, "group": "大隊", "groupCount": 3} for e in _pb],
    echelon="brigade",
    modifiers=["airborne"],
)
# 1944年の空輸(エアランディング)大隊:約806〜864名、ライフル中隊4 × 小隊4、6ポンド砲8、3インチ迫撃砲(4〜12)(中:検索の要約)。
# 迫撃砲は8、ヴィッカースは4 とした(TODO(要裏取り):WE II/1931/3)
toe(
    "uk-airlanding-bn-1944",
    "空輸大隊(英1944)",
    "glider_infantry_regiment",
    [
        el("大隊本部・本部中隊", 1, 140, [("uk-no4", 100), ("uk-sten", 30)], "大隊本部"),
        el("ライフル中隊", 4, 136, [("uk-no4", 90), ("uk-sten", 30), ("uk-bren", 12), ("uk-mortar2in", 4), ("uk-piat", 4)], "中隊"),
        el("支援中隊(迫撃砲・機関銃・対戦車)", 1, 180, [("uk-no4", 120), ("uk-sten", 20), ("uk-mortar3in", 8), ("uk-vickers", 4), ("uk-6pdr", 8), ("uk-jeep", 16)], "支援中隊"),
    ],
    echelon="battalion",
    modifiers=["glider"],
)
_alb = P.T["uk-airlanding-bn-1944"]["elements"]
toe(
    "uk-airlanding-bde-1944",
    "空輸旅団(英1944)",
    "glider_infantry_regiment",
    [el("旅団本部・防衛小隊", 1, 120, [("uk-no4", 80), ("uk-sten", 30)], "旅団本部")] + [{**e, "count": e["count"] * 3, "group": "大隊", "groupCount": 3} for e in _alb],
    echelon="brigade",
    modifiers=["glider"],
)
# 第1空挺偵察中隊:約180〜275名、ジープにヴィッカース K を2挺ずつ(中:検索の要約)。ジープの数・中隊の分け方は TODO(要裏取り)。ジープ30 の**仮置き**
toe(
    "uk-ab-recon-sqn-1944",
    "空挺偵察中隊(ジープ・英1944)",
    "recon_squadron",
    [el("偵察隊(ジープ)", 2, 90, [("uk-no4", 40), ("uk-sten", 40), ("uk-vickers-k", 30), ("uk-bren", 4), ("uk-piat", 2), ("uk-jeep", 15)], "隊")],
    echelon="company",
    modifiers=["airborne"],
)
# 第1空輸軽砲兵連隊:米の 75mm パック榴弾砲 24門(中隊3 × 8門。中)。人員は TODO(要裏取り)。米のパックの装備品を使う
toe(
    "uk-ab-lt-regt-1944",
    "空輸軽砲兵連隊(75mm パック・英1944)",
    "artillery_battalion",
    [
        el("連隊本部・観測", 1, 90, [("uk-no4", 70)], "連隊本部"),
        el("砲兵中隊(75mm パック)", 3, 120, [("uk-no4", 90), ("uk-bren", 2), ("uk-75-pack", 8)], "中隊"),
    ],
    echelon="regiment",
    modifiers=["airborne"],
)
# 近衛機甲師団の戦闘群(1944年9月):近衛の機甲連隊1と、同じ連隊の近衛歩兵大隊1を組ませた(中:Joslen、検索の要約)。
# 機甲連隊はシャーマン V 中隊3(15両のうちファイアフライ 3〜4)と本部4(定数。9月17日の実際の両数は TODO(要裏取り))。ウェルシュ・ガーズはクロムウェルだった(中)が、同じ形で置いた
_ib = P.T["uk-inf-bn-1944"]["elements"]
toe(
    "uk-guards-group-1944",
    "近衛の戦闘群(機甲連隊+歩兵大隊・英1944)",
    "armor_combat_command",
    [
        el("連隊本部(戦車)", 1, 30, [("uk-sherman5", 4)], "機甲連隊"),
        el("戦車中隊(シャーマン V・ファイアフライ)", 3, 90, [("uk-sherman5", 12), ("uk-firefly", 4)], "機甲連隊"),
    ]
    + [{**e, "group": "歩兵大隊"} for e in _ib],
)
# 機甲車連隊(近衛騎兵連隊など、1944年):中隊4 ×(ダイムラー装甲車・偵察車)(中:検索の要約)。両数は TODO(要裏取り)。中隊に装甲車5・偵察車10 の**仮置き**
toe(
    "uk-ac-regt-1944",
    "機甲車連隊(ダイムラー・英1944)",
    "recon_squadron",
    [
        el("連隊本部", 1, 60, [("uk-no4", 40), ("uk-daimler-ac", 2), ("uk-dingo", 4)], "連隊本部"),
        el("装甲車中隊", 4, 110, [("uk-no4", 60), ("uk-sten", 20), ("uk-bren", 6), ("uk-daimler-ac", 5), ("uk-dingo", 10)], "中隊"),
    ],
    echelon="regiment",
)
# 師団の砲兵(野砲連隊3 × 25ポンド砲 24門=72門。中)。人員は TODO
_fr = P.T["uk-field-regt-25pdr"]["elements"]
toe(
    "uk-divarty-25pdr",
    "師団砲兵(野砲連隊3・25ポンド砲・英)",
    "artillery_group",
    [el("砲兵司令部(CRA)・観測", 1, 80, [("uk-no4", 60)], "砲兵司令部")] + [{**e, "count": e["count"] * 3, "group": "野砲連隊", "groupCount": 3} for e in _fr],
)
# ---- 1942年の西方砂漠(ガザラ)----
# 歩兵旅団:大隊3(英・インド・南アフリカとも)。大隊は 1941年の歩兵大隊の形で、旅団の対戦車中隊(2ポンド砲 9)を加えた(TODO(要裏取り):1942年の旅団の WE)。
# インド・南アフリカ・自由フランスの旅団は人員・火器が違う(TODO(要裏取り))。同じ形で置いた
_b41 = P.T["uk-inf-bn-1941"]["elements"]
toe(
    "uk-inf-bde-1942",
    "歩兵旅団(英連邦1942)",
    "infantry_regiment",
    [el("旅団本部・通信", 1, 120, [("uk-smle", 90), ("uk-thompson", 10)], "旅団本部"), el("旅団対戦車中隊(2ポンド砲)", 1, 110, [("uk-smle", 80), ("uk-2pdr", 9)], "旅団直轄")]
    + [{**e, "count": e["count"] * 3, "group": "大隊", "groupCount": 3} for e in _b41],
    echelon="brigade",
)
# 自動車化大隊(モーター大隊、1942年):自動車化中隊3(キャリア・トラック)と対戦車中隊(6ポンド砲 16。ガザラで初めて配られた。中〜低)(TODO(要裏取り):1942年の WE)
toe(
    "uk-motor-bn-1942",
    "自動車化大隊(英1942)",
    "mechanized_infantry_battalion",
    [
        el("大隊本部", 1, 100, [("uk-smle", 70), ("uk-thompson", 10), ("uk-carrier", 4)], "大隊本部"),
        el("自動車化中隊", 3, 130, [("uk-smle", 90), ("uk-thompson", 10), ("uk-bren", 13), ("uk-boys", 3), ("uk-mortar2in", 3), ("uk-carrier", 11), ("uk-truck", 10)], "中隊"),
        el("対戦車中隊(6ポンド砲)", 1, 130, [("uk-smle", 100), ("uk-6pdr", 16)], "中隊"),
    ],
)
_mb = P.T["uk-motor-bn-1942"]["elements"]
toe(
    "uk-motor-bde-1942",
    "自動車化旅団(英1942)",
    "infantry_regiment",
    [el("旅団本部・通信", 1, 120, [("uk-smle", 90), ("uk-thompson", 10)], "旅団本部")] + [{**e, "count": e["count"] * 3, "group": "自動車化大隊", "groupCount": 3} for e in _mb],
    echelon="brigade",
    motorized=True,
)
# 機甲旅団(1942年5月):機甲連隊3・自動車化大隊1・王立騎馬砲兵の連隊1(25ポンド砲 24)(中:検索の要約、Joslen)。機甲連隊は 1942年の機甲連隊の形
_ar = P.T["uk-armd-regt-1942"]["elements"]
toe(
    "uk-armd-bde-1942",
    "機甲旅団(英1942)",
    "armor_combat_command",
    [el("旅団本部(戦車)", 1, 40, [("uk-crusader3", 4)], "旅団本部")]
    + [{**e, "count": e["count"] * 3, "group": "機甲連隊", "groupCount": 3} for e in _ar]
    + [{**e, "group": "自動車化大隊"} for e in _mb]
    + [{**e, "group": "騎馬砲兵連隊(25ポンド砲)"} for e in _fr],
)
# 陸軍戦車旅団(第1・第32):歩兵戦車の大隊3(マチルダ II・ヴァレンタイン)(中)。マチルダの大隊1・ヴァレンタインの大隊2 の**仮置き**(TODO(要裏取り):1942年5月の各大隊の車種)
_mat = P.T["uk-matilda-bn-1941"]["elements"]
_val = P.T["uk-valentine-bn-1942"]["elements"]
toe(
    "uk-army-tank-bde-1942",
    "陸軍戦車旅団(マチルダ・ヴァレンタイン・英1942)",
    "armored_task_force",
    [{**e, "group": "戦車大隊(マチルダ II)"} for e in _mat] + [{**e, "count": e["count"] * 2, "group": "戦車大隊(ヴァレンタイン)", "groupCount": 2} for e in _val],
    echelon="brigade",
)

W_NOTES = (
    "英連邦軍の武器(1丁・1門・1両あたり)と装備品の一覧。汎用のパックの後ろに重ねて使う。威力の物差しは docs/research/equipment-calibration.md、"
    "射程・貫通力・装甲・年の根拠は docs/research/equipment-uk.md(検索結果の要約による二次資料。仮置きの値あり)。"
    f"TODO(要裏取り):表より遠い帯は表の最後の値({'、'.join(far)})。作り直しは tools/packs/build_uk.py"
)
T_NOTES = (
    "英連邦軍の実数の編制表(人員・装備品で書く)。1941年・1944年。根拠は docs/research/equipment-uk.md。小銃の数・両数の内訳などの多くは "
    "TODO(要裏取り)(War Establishment の原文を確かめていない)。作り直しは tools/packs/build_uk.py"
)
# 段列(docs/research/organic-recon-trains.md):1941年以後の英の歩兵大隊は自動車化した輸送小隊を持つ(TODO(要裏取り):WE の歩兵大隊の表)。
# 1918年の大隊の第1線輸送は馬車。空挺の大隊は輸送が少ないので書かない
for _t in ["uk-inf-bn-1941", "uk-inf-bn-1944", "uk-inf-bde-1944", "uk-inf-bde-1942", "uk-motor-bn-1942", "uk-motor-bde-1942"]:
    P.support(_t, trains="motor")
for _t in ["uk-inf-bn-1918", "uk-mg-bn-1918", "uk-inf-bde-1918", "uk-rfa-bde-1918"]:
    P.support(_t, trains="horse")


# 大隊の中の工兵小隊とキャリア小隊(ユーザー判断 2026-12、docs/research/divisional-troops.md の1)。
# 英の歩兵大隊の支援中隊(1941年に「本部中隊」から分けた)は迫撃砲・キャリア・対戦車・工兵の小隊。キャリア小隊は大隊の偵察と機動の予備
# (中:WW2Talk『British Infantry Battalion 1944』・bayonetstrength.uk)。キャリア小隊を偵察の要素(車両)にする。
for _t in ["uk-inf-bn-1944", "uk-inf-bde-1944"]:
    next(e for e in P.T[_t]["elements"] if e["name"] == "キャリア小隊")["recon"] = "motor"
# 1941〜42年の大隊は本部中隊にまとめて書いていたので、工兵小隊(約22)とキャリア小隊(約40・キャリア10)を分ける。人員は TODO(要裏取り):War Establishment II/233/1(1941)
for _t, _n in [("uk-inf-bn-1941", 1), ("uk-inf-bde-1942", 3)]:
    _g = "大隊本部" if _n == 1 else "大隊"
    P.organic(_t, "工兵小隊", _n, 22, [("uk-smle", 20)], _g, engineer=True, carve="大隊本部・本部中隊")
    P.organic(_t, "キャリア小隊", _n, 40, [("uk-smle", 30), ("uk-bren", 0), ("uk-carrier", 10)], _g, recon="motor", carve="大隊本部・本部中隊")
# 自動車化大隊(1942)の大隊本部のキャリアを偵察の要素に(自動車化大隊の偵察小隊。人員は TODO(要裏取り))
next(e for e in P.T["uk-motor-bde-1942"]["elements"] if e["name"] == "大隊本部")["recon"] = "motor"


# ---- 師団直轄の工兵大隊・捜索(騎兵)部隊(ユーザー判断 2026-12。全作戦の師団に置く tools/scenarios/divisional_troops.py)。
# 人員・装備の多くは仮置きで TODO(要裏取り)。根拠と出典の候補は docs/research/divisional-troops.md

toe("uk-re-fd-coys-1944", "師団工兵(野戦中隊3・野戦工兵廠・英1944)", "engineer_battalion", [
    el("師団工兵本部", 1, 40, [("uk-no4", 30)], "本部"),
    el("野戦中隊", 3, 250, [("uk-no4", 220), ("uk-sten", 20), ("uk-bren", 6), ("uk-piat", 3)], "野戦中隊"),
    el("野戦工兵廠中隊", 1, 150, [("uk-no4", 130), ("uk-truck", 20)], "直轄"),
])
toe("uk-re-fd-coys-1941", "師団工兵(野戦中隊3・野戦工兵廠・英1940〜42)", "engineer_battalion", [
    el("師団工兵本部", 1, 40, [("uk-smle", 30)], "本部"),
    el("野戦中隊", 3, 250, [("uk-smle", 230), ("uk-thompson", 6), ("uk-bren", 6), ("uk-boys", 3)], "野戦中隊"),
    el("野戦工兵廠中隊", 1, 150, [("uk-smle", 130), ("uk-truck", 20)], "直轄"),
])
toe("uk-recce-regt-1944", "偵察連隊(歩兵師団・英1944)", "recon_squadron", [
    el("連隊本部", 1, 80, [("uk-no4", 60), ("uk-dingo", 3)], "連隊本部"),
    {**el("偵察中隊", 3, 150, [("uk-no4", 80), ("uk-sten", 30), ("uk-bren", 10), ("uk-piat", 3), ("uk-carrier", 13), ("uk-daimler-ac", 3), ("uk-dingo", 3)], "中隊"), "recon": "motor"},
], echelon="regiment")
toe("uk-recce-regt-1941", "師団騎兵・偵察連隊(英1940〜42)", "recon_squadron", [
    el("連隊本部", 1, 80, [("uk-smle", 60)], "連隊本部"),
    {**el("偵察中隊", 3, 140, [("uk-smle", 100), ("uk-thompson", 10), ("uk-bren", 10), ("uk-boys", 3), ("uk-carrier", 13)], "中隊"), "recon": "motor"},
], echelon="regiment")
toe("uk-ab-eng-sqn-1944", "空挺工兵(落下傘中隊・英1944)", "engineer_battalion", [
    el("本部", 1, 30, [("uk-no4", 20), ("uk-sten", 10)], "本部"),
    el("落下傘工兵中隊", 2, 140, [("uk-no4", 100), ("uk-sten", 30), ("uk-bren", 4), ("uk-piat", 2)], "中隊"),
], modifiers=["airborne"])

# 師団の対空砲兵(ユーザー判断 2026-12-10:推測で置く。docs/research/divisional-troops.md の対空。門数・人員は TODO(要裏取り))
# 英:歩兵師団・機甲師団の軽対空砲連隊(王立砲兵)。定数は3個中隊 × 18門(1944)。1941〜42年は12門の中隊が多かったとみなす
for _tid, _y, _n, _r in [("uk-laa-regt-1941", "1940〜42", 12, "uk-smle"), ("uk-laa-regt-1944", "1943〜45", 18, "uk-no4")]:
    toe(_tid, f"軽対空砲連隊(ボフォース・英{_y})", "aa_battalion", [
        el("連隊本部", 1, 60, [(_r, 45), ("uk-truck", 8)], "連隊本部"),
        el("軽対空砲中隊", 3, 10 * _n + 40, [(_r, 8 * _n + 20), ("uk-bofors", _n), ("uk-truck", _n + 6)], "中隊"),
    ], echelon="regiment")

# 野戦の重高射砲(ユーザー判断 2026-12-10:推測。対空の力は1門 1.0、地上の目標・戦車にも撃てる。貫通力・門数・人員は TODO(要裏取り)。docs/research/divisional-troops.md の2.2)
toe("uk-haa-regt-1941", "重対空砲連隊(3.7インチ・英1940〜45)", "aa_battalion", [
    el("本部", 1, 60, [("uk-smle", 40)], "本部"),
    el("重対空砲中隊", 3, 160, [("uk-smle", 80), ("uk-37in", 8)] + ([("uk-truck", 11)] if "uk-truck" else []), "中隊"),
], echelon="regiment")

P.write(W_NOTES, T_NOTES)
