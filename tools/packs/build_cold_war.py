#!/usr/bin/env python3
"""
架空の米ソ大戦(1962年・1980年)の米軍・ソ連軍の装備品と実数の編制表を作る(ユーザー判断 2026-12、CW4)。

    python3 tools/packs/build_cold_war.py

書き出すもの:data/weapons/cw-us.json・data/toe/cw-us.json(米軍)、data/weapons/cw-su.json・data/toe/cw-su.json(ソ連軍)。
ID は年の入った頭(us62-・us80-・su62-・su80-)で、第二次大戦の us・su のパックと重ならない。
ルールパック cold-war(誘導弾 combat.guided・照準器 detection.sights)と合わせて使う。
根拠と信頼度は docs/research/cold-war.md の6。装甲・貫通力の多くはゲームの資料(War Thunder・Steel Beasts の wiki)と
軍の資料の要約しか確かめられず、**仮置き**が多い。編制表の火器の数はほぼ仮置き(TODO(要裏取り):FM 100-2-3、TOE 7-45H、
ROAD の Infantry Reference Data 1962)。

物差し:
- 小火器・機関銃・迫撃砲・榴弾砲は equipment_common の物差し(小銃換算・弾の重さ)。突撃銃は小銃換算 2.5
- 戦車砲:1両あたり 汎用の戦車砲 × PER_TANK × 口径ごとの榴弾の倍率(SOFT)。1980年の戦車は測遠機・射撃統制装置で遠くまで当たる帯
- 対戦車誘導弾:1基あたり 汎用の対戦車砲の 1/3 の 1km の火力(1.0)を最大射程まで平らに。TOW・スパンドレルは2倍、スピゴットは1.5倍(誘導なので遠くでも当たりは落ちない。外れは
  ルールパックの combat.guided の練度・制圧・動く目標で決まる)。成形炸薬 heat
- 成形炸薬の弾頭(RPG・無反動砲・誘導弾)は heat。複合装甲の戦車は armorMm.heatMultiplier で成形炸薬に強い
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import equipment_common as c  # noqa: E402

Y = c.years

# 大口径の戦車砲の榴弾の倍率(ゲームの見立て。equipment_common の TANK_GUN_SOFT は 90mm 1.2・122mm 1.5)
SOFT = {90: 1.2, 100: 1.3, 105: 1.35, 115: 1.45, 125: 1.55}
# 1980年の戦車の帯:レーザー測遠機・弾道計算機で 3km まで(ゲームの見立て)。1962年は汎用の戦車砲の帯(2km まで)
BANDS_1980 = [{"maxRangeM": 1000, "power": 2.0}, {"maxRangeM": 2000, "power": 1.6}, {"maxRangeM": 3000, "power": 0.9}]
# 車両の耐久(1両あたり。equipment_common の VEHICLE_HP の中戦車 4 を元に、冷戦の主力戦車は重い分を足す。ゲームの見立て)
HP = {"mbt62": 4.0, "mbt80": 4.5, "m1": 5.0, "apc": 1.5, "ifv": 2.0, "light": 1.5, "spg": 2.5}


def tank_gun(P, wid, name, cal, pen, modern=False, **over):
    w = c.piece("tank_gun", c.PER_TANK * SOFT[cal], name, **over)
    if modern:
        k = c.PER_TANK * SOFT[cal]
        w["bands"] = [{**b, "power": round(b["power"] * k, 6)} for b in BANDS_1980]
    w["bands"] = c.bands_with_pen(w["bands"], pen, P.far, wid)
    P.W[wid] = w


def atgm(P, wid, name, guidance, pen, min_m, max_m, speed, power=1.0 * c.PER_AT_GUN):
    """対戦車誘導弾(1基あたり)。誘導の方式 mclos・saclos はルールパックの combat.guided.guidance の名前"""
    g = c.GEN_W["at_gun"]
    P.W[wid] = {
        "name": name,
        "bands": [{"maxRangeM": max_m, "power": round(power, 6), "penetrationMm": pen}],
        "effectiveness": {"soft": 0.2, "armored": 1.2},
        "indirect": False,
        "ammoPerMin": round(g["ammoPerMin"] * power / 1.5, 8),
        "suppression": 0.35,
        "antiAir": 0,
        "heat": True,
        "guided": {"guidance": guidance, "minRangeM": min_m, "speedMps": speed},
    }


def heat_launcher(P, wid, name, pen, close_m, max_m, k=1.0):
    """携行の対戦車火器・無反動砲(成形炸薬)。k:汎用の携行対戦車火器の何倍の火力か"""
    w = c.at_weapon(name, [pen], close_m, max_m)
    for b in w["bands"]:
        b["power"] = round(b["power"] * k, 6)
    w["ammoPerMin"] = round(w["ammoPerMin"] * k, 8)
    w["heat"] = True
    P.W[wid] = w


def item(P, iid, name, cat, years, weapons=(), crew=0, hp=0.0, armor=None, stabilized=None, sight=None, specs=None, desc=None, short=None):
    P.item(iid, name, cat, years, weapons, crew, hp, armor, specs, desc, short)
    if stabilized:
        P.E[iid]["stabilized"] = stabilized
    if sight:
        P.E[iid]["sight"] = sight


def aa_gun(P, wid, name, factor, antiair, radius_m, alt="low"):
    """対空機関砲・機関銃(1門・1両あたり)。地上へは汎用の対空機関砲 × factor。対空の力 antiair・届く半径・狙える高さの帯(CW3a)"""
    P.W[wid] = c.piece("aa_gun", factor, name, antiAir=antiair, antiAirRadiusM=radius_m, antiAirAltitude=alt)


def sam(P, wid, name, antiair, radius_m, alt):
    """地対空誘導弾(発射機1基あたり)。地上は撃たない。対空の力 antiair・届く半径・狙える高さの帯(CW3a。docs/research/cold-war.md の7)"""
    P.W[wid] = {
        "name": name,
        "bands": [{"maxRangeM": 500, "power": 0}],
        "effectiveness": {"soft": 0, "armored": 0},
        "indirect": False,
        "ammoPerMin": 0,
        "suppression": 0,
        "antiAir": antiair,
        "antiAirRadiusM": radius_m,
        "antiAirAltitude": alt,
    }


def air_weapon(P, wid, name, power, soft, armored, max_m=500, pen=None, heat=False, suppression=1.0):
    """航空機の武器(1機分。航空司令部の攻撃は距離0の威力 × 効き目で数える。汎用の air-generic の物差し:戦闘爆撃機の爆弾 8・ロケット 6・機銃 1.5)"""
    band = {"maxRangeM": max_m, "power": power}
    if pen:
        band["penetrationMm"] = pen
    P.W[wid] = {"name": name, "bands": [band], "effectiveness": {"soft": soft, "armored": armored}, "indirect": False, "ammoPerMin": 0, "suppression": suppression, "antiAir": 0.0}
    if heat:
        P.W[wid]["heat"] = True


def helicopter(P, tid, name, role, weapons, speed_kmh, radius_km, hp, nation, desc):
    """ヘリコプターの飛行隊の編制表(1機分。航空司令部の飛行隊の toe。CW3b)。地形に隠れて低く飛ぶ(air.altitude low)"""
    P.T[tid] = {
        "name": name,
        "branch": "air_group",
        "armorRatio": 0,
        "frontageM": 0,
        "supply": {"ammoCapacityT": 1, "fuelCapacityT": 0, "fuelPerKmT": 0},
        "air": {"role": role, "speedMpm": round(speed_kmh * 1000 / 60), "radiusM": radius_km * 1000, "visionM": 4000, "altitude": "low"},
        "elements": [{"name": "機", "count": 1, "hitPoints": hp, "weapons": [{"weapon": w, "count": n} for w, n in weapons]}],
        "symbol": {"echelon": "company", "modifiers": []},
        "nation": nation,
        "notes": desc,
    }


def aircraft(P, tid, name, role, weapons, speed_kmh, radius_km, hp, nation, desc, vision_m=None):
    """固定翼の飛行隊の編制表(1機分。航空司令部の飛行隊の toe。CW5)。高さは中(省略)=高い所向けと低い所向けの対空の両方に撃たれる"""
    air = {"role": role, "speedMpm": round(speed_kmh * 1000 / 60), "radiusM": radius_km * 1000}
    if vision_m:
        air["visionM"] = vision_m
    P.T[tid] = {
        "name": name,
        "branch": "air_group",
        "armorRatio": 0,
        "frontageM": 0,
        "supply": {"ammoCapacityT": 1, "fuelCapacityT": 0, "fuelPerKmT": 0},
        "air": air,
        "elements": [{"name": "機", "count": 1, "hitPoints": hp, "weapons": [{"weapon": w, "count": n} for w, n in weapons]}],
        "symbol": {"echelon": "company", "modifiers": []},
        "nation": nation,
        "notes": desc,
    }


el = c.Pack.el

# =====================================================================================================================
# 米軍
# =====================================================================================================================
U = c.Pack("us")
W = U.W
W["us62-m14"] = c.rifle("小銃 M14(7.62mm)", c.RE["semi_rifle"])
W["us80-m16"] = c.rifle("突撃銃 M16A1(5.56mm)", c.RE["assault_rifle"], 460)
W["uscw-m60"] = c.mg("汎用機関銃 M60(7.62mm)", c.RE["gpmg"])
W["uscw-m2"] = c.mg("重機関銃 M2 12.7mm", c.RE["hmg"] * 1.2, tripod=True, antiAir=0.1)
W["uscw-mg-veh"] = c.mg("車載の機関銃(7.62mm)", c.RE["gpmg"] * 0.5)
W["uscw-m79"] = c.mortar("擲弾発射器 M79(40mm)", 0.23, 350, suppression=1.2)
W["uscw-mortar81"] = c.mortar("81mm 迫撃砲 M29", 4.2, 4700)
W["uscw-mortar107"] = c.mortar("4.2インチ(107mm)迫撃砲 M30", 12.3, 5650)
# 携行の対戦車火器:3.5インチ M20 は 280mm(build_us.py と同じ。低〜中)。M72 LAW:貫通 TODO(要裏取り)。資料の多くが 300mm 前後と言う(低)
heat_launcher(U, "us62-m20", "3.5インチ ロケット発射器 M20", 280, 150, 300)
heat_launcher(U, "us80-m72", "66mm 対戦車ロケット M72 LAW(使い捨て)", 300, 150, 200, k=0.6)
# 無反動砲:90mm M67 の成形炸薬 TODO(要裏取り:350mm は低)、有効 400m。106mm M40 は 400mm 以上(Wikipedia『M40 recoilless rifle』、中)、有効 1,100m(低)
heat_launcher(U, "uscw-m67", "90mm 無反動砲 M67", 350, 400, 800, k=1.2)
heat_launcher(U, "uscw-m40", "106mm 無反動砲 M40", 400, 1100, 1500, k=2.0)
# 対戦車誘導弾:TOW(BGM-71A)半自動指令照準線一致(SACLOS)・65〜3,000m・約 280〜320m/s・成形炸薬 約430mm(cold-war.md の2.1)。
# I-TOW(1981年〜)の 600mm 級は 1980年には入れない。Dragon(M47):65〜1,000m・成形炸薬 400〜500mm と資料で割れる(中〜低)→ 450mm、
# 速さ 約100m/s(TODO(要裏取り))
atgm(U, "us80-tow", "対戦車誘導弾 TOW(BGM-71A)", "saclos", 430, 65, 3000, 290, power=2.0 * c.PER_AT_GUN)
atgm(U, "us80-dragon", "対戦車誘導弾 ドラゴン(M47)", "saclos", 450, 65, 1000, 100)
# 戦車砲
# 90mm M41(M48A2):M318 系の徹甲弾の表は TODO(要裏取り)。いまはゲームの資料の APCR(10m 321mm・2,000m 218mm。低)
tank_gun(U, "us62-90mm-m41", "90mm M41(M48A2)", 90, [(500, 300), (1000, 275), (1500, 245), (2000, 218)])
# 105mm M68:1962年は M392 APDS(2km で 260mm。中:国防総省の比べの引用)。1980年は M735 APFSDS(1978年〜)。M735 の値は
# 資料で割れる(Steel Beasts の wiki で 3km 410mm、War Thunder の wiki で 2km 257mm。低)→ 3km 380mm、近くは少し多めの仮置き
tank_gun(U, "us62-105mm-m68", "105mm M68(M60・M392 APDS)", 105, [(1000, 275), (2000, 260)])
tank_gun(U, "us80-105mm-m68", "105mm M68(M60A1・M60A3・M1・M735 APFSDS)", 105, [(1000, 400), (2000, 390), (3000, 380)], modern=True)
# 155mm M109(1963年〜)・M109A1(1973年〜):榴弾 M107 約43kg(TODO(要裏取り))・最大射程 14.6km / 18.1km(TODO(要裏取り))
W["us62-155-m114"] = c.howitzer("155mm 榴弾砲 M114(牽引)", 43.0, 14600)
W["us80-155-m109a1"] = c.howitzer("155mm 自走榴弾砲 M109A1", 43.0, 18100)

# ---- 防空(CW3a。docs/research/cold-war.md の7)。対空の力は1門・1基あたり(物差し:40mm ボフォース 0.5・90mm 高射砲 1.0)、
# 届く半径と狙える高さの帯はルールパックの antiAir.altitude と合わせる(low=機関砲・携帯式。低く飛ぶヘリコプターに強い、high=高い所向けの誘導弾)。
# 値はすべて仮置き TODO(要裏取り):FM 44-1(防空砲兵の運用)、Jane's Land-Based Air Defence、各兵器の Wikipedia
# M55(12.7mm 4連装):有効 約1,000m(低)。M42 ダスター(40mm 連装、光学照準):有効 約2,000〜3,000m(低)→ 2,500m
aa_gun(U, "uscw-m55", "12.7mm 4連装機関銃 M55", 0.8, 0.4, 1000)
aa_gun(U, "us62-m42", "40mm 連装機関砲 M42 ダスター", 1.6, 1.0, 2500)
# M163 バルカン(20mm 6銃身、測距の電探。1968年〜):有効 約1,200〜1,500m(低)→ 1,500m
aa_gun(U, "us80-m163", "20mm 機関砲 M168 バルカン(M163)", 1.4, 0.8, 1500)
# レッドアイ(FIM-43。携帯式の赤外線誘導。1968年〜):最大 約4,500m(低)。チャパラル(MIM-72。M730 に4発。1969年〜):約6,000〜9,000m(低)→ 6,000m・両方
# ホーク(MIM-23。1960年〜、改良ホーク 1972年〜):最大 25〜40km・最低の高さ 約60m(低)→ 20km・高い所向け
sam(U, "us80-redeye", "携帯式地対空誘導弾 レッドアイ(FIM-43)", 0.4, 4500, "low")
sam(U, "us80-chaparral", "地対空誘導弾 チャパラル(MIM-72)", 1.0, 6000, "both")
sam(U, "uscw-hawk", "地対空誘導弾 ホーク(MIM-23)", 1.5, 20000, "high")

it = lambda *a, **k: item(U, *a, **k)  # noqa: E731
it("us62-m14", "M14 小銃", "rifle", Y(1959, 1970), [("us62-m14", 1)], short="M14")
it("us80-m16", "M16A1 突撃銃", "rifle", Y(1967, 1990), [("us80-m16", 1)], short="M16A1")
it("uscw-m60", "M60 汎用機関銃", "lmg", Y(1957, 1990), [("uscw-m60", 1)], crew=2, short="M60")
it("uscw-m2", "M2 重機関銃 12.7mm", "hmg", Y(1933, 1990), [("uscw-m2", 1)], crew=3, short="M2")
it("uscw-m79", "M79 擲弾発射器", "other", Y(1961, 1990), [("uscw-m79", 1)], short="M79")
it("uscw-mortar81", "81mm 迫撃砲 M29", "mortar", Y(1952, 1990), [("uscw-mortar81", 1)], crew=5, specs={"弾 kg": "4.2(TODO)", "最大射程 m": "4,700(TODO)"}, short="81mm迫")
it("uscw-mortar107", "4.2インチ迫撃砲 M30", "mortar", Y(1951, 1990), [("uscw-mortar107", 1)], crew=6, specs={"弾 kg": "12.3(TODO)", "最大射程 m": "5,650(TODO)"}, short="4.2インチ迫")
it("us62-m20", "3.5インチ ロケット発射器 M20(スーパー・バズーカ)", "at_launcher", Y(1950, 1965), [("us62-m20", 1)], crew=2, short="M20")
it("us80-m72", "M72 LAW 66mm 対戦車ロケット", "at_launcher", Y(1963, 1990), [("us80-m72", 1)], desc="使い捨ての軽い対戦車ロケット。分隊に何本も配る。貫通力は TODO(要裏取り)", short="M72 LAW")
it("uscw-m67", "M67 90mm 無反動砲", "at_launcher", Y(1959, 1980), [("uscw-m67", 1)], crew=3, short="M67 RR")
it("uscw-m40-jeep", "M40 106mm 無反動砲(ジープ搭載)", "at_gun", Y(1955, 1980), [("uscw-m40", 1)], crew=3, specs={"有効射程 m": "1,100(TODO)"}, desc="M151 ジープに載せた無反動砲。1960年代の大隊の対戦車小隊", short="M40 RR")
it("us80-dragon", "M47 ドラゴン 対戦車誘導弾", "atgm", Y(1975, 1990), [("us80-dragon", 1)], crew=1, specs={"射程 m": "65〜1,000", "貫通 mm": "400〜500(資料で割れる)"}, desc="肩に当てて撃つ中距離の誘導弾。歩兵分隊に1つ。照準を当て続ける間は撃った兵がさらされる", short="ドラゴン")
it("us80-tow", "TOW 対戦車誘導弾(地上の発射機)", "atgm", Y(1970, 1990), [("us80-tow", 1)], crew=4, specs={"射程 m": "65〜3,000", "貫通 mm": "約430(BGM-71A)"}, desc="有線の半自動指令照準線一致の誘導弾。M113 の荷台に載せた TOW やジープ搭載", short="TOW")
# 戦車
# M48A2(1956年〜):車体前面 100〜110mm @60°(実質 約200、計算)・砲塔前面 110mm 級(ゲームの資料で 178mm。低)。安定装置なし
it("us62-m48a2", "M48A2 パットン中戦車", "tank", Y(1956, 1975), [("us62-90mm-m41", 1), ("uscw-mg-veh", 1), ("uscw-m2", 1)], crew=4, hp=HP["mbt62"],
   armor={"front": 200, "side": 76, "rear": 50, "turretFront": 180, "turretSide": 76}, specs={"重量 t": 47}, desc="90mm 砲。1962年の在欧米軍の戦車の多く(TODO(要裏取り):M60 への置き換えの進み具合)", short="M48A2")
# M60(1960年〜):車体前面 109mm @65°(実質 258、中:wikipedia の引用)。砲塔前面 約250(低)。安定装置は M60A1 の AOS(1970年代)まで無し
it("us62-m60", "M60 主力戦車", "tank", Y(1960, 1975), [("us62-105mm-m68", 1), ("uscw-mg-veh", 1), ("uscw-m2", 1)], crew=4, hp=HP["mbt62"],
   armor={"front": 258, "side": 74, "rear": 45, "turretFront": 230, "turretSide": 100}, specs={"重量 t": 46}, desc="105mm M68。1960年に配備が始まった。砲塔は M48 と同じ形(A1 で長い砲塔に)", short="M60")
# M60A1(1962年〜。1970年代に AOS の安定装置):装甲は M60 の値、砲塔前面 250(中)。安定装置の打ち消しの割合 0.5 は仮置き(AOS は砲手の負担が重い)
it("us80-m60a1", "M60A1 主力戦車(AOS)", "tank", Y(1972, 1990), [("us80-105mm-m68", 1), ("uscw-mg-veh", 1), ("uscw-m2", 1)], crew=4, hp=HP["mbt80"],
   armor={"front": 258, "side": 74, "rear": 45, "turretFront": 250, "turretSide": 110}, stabilized=0.5, specs={"重量 t": 49}, desc="1980年の在欧米軍の戦車の主力。安定装置(AOS)はあるが熱線映像はない(夜は白色・赤外線の探照灯)", short="M60A1")
# M60A3(1978年〜):レーザー測遠機・弾道計算機・熱線映像の照準器(TTS は 1979年〜。cold-war.md の2.2)。打ち消し 0.7 は仮置き
it("us80-m60a3", "M60A3(TTS)主力戦車", "tank", Y(1979, 1990), [("us80-105mm-m68", 1), ("uscw-mg-veh", 1), ("uscw-m2", 1)], crew=4, hp=HP["mbt80"],
   armor={"front": 258, "side": 74, "rear": 45, "turretFront": 250, "turretSide": 110}, stabilized=0.7, sight="thermal", specs={"重量 t": 52}, desc="熱線映像の照準器(TTS)と、レーザー測遠機・弾道計算機", short="M60A3")
# M1(1980年2月〜):複合装甲。運動エネルギー弾に約350mm・成形炸薬に約700mm(Zaloga の見積もりの引用。低)→ 成形炸薬の倍率 2.0。
# 砲塔は CIA 1982年の 400 / 750(低)。安定装置と熱線映像(FLIR)。打ち消し 0.9 は仮置き
it("us80-m1", "M1 エイブラムス主力戦車", "tank", Y(1980, 1990), [("us80-105mm-m68", 1), ("uscw-mg-veh", 2), ("uscw-m2", 1)], crew=4, hp=HP["m1"],
   armor={"front": 350, "side": 70, "rear": 45, "turretFront": 400, "turretSide": 120, "heatMultiplier": 2.0}, stabilized=0.9, sight="thermal", specs={"重量 t": 54.5, "最高速度 km/h": 72},
   desc="1980年に第3機甲師団などへ配備が始まったばかり(1980年の作戦に出すかは作戦で決める)。複合装甲の値は見積もりで TODO(要裏取り:Hunnicutt『Abrams』)", short="M1")
# 装甲兵員輸送車・対戦車車両:M113 はアルミ 約38〜44mm(鋼の換算は薄い。低)→ 正面15・側面12 の仮置き
it("uscw-m113", "M113 装甲兵員輸送車", "apc", Y(1960, 1990), [("uscw-m2", 1)], crew=2, hp=HP["apc"], armor={"front": 15, "side": 12, "rear": 12}, specs={"乗せる兵 名": 11}, desc="アルミの車体。小銃弾と砲弾の破片を防ぐ程度", short="M113")
it("us80-m901", "M901 ITV(TOW の改良型発射機の車両)", "tank_destroyer", Y(1979, 1990), [("us80-tow", 1), ("uscw-mg-veh", 1)], crew=4, hp=HP["apc"], armor={"front": 15, "side": 12, "rear": 12},
   desc="M113 の車体に TOW の2連の発射機。撃つ前に止まって発射機を上げる(移動中は撃てない)", short="M901 ITV")
it("uscw-m106", "M106 自走迫撃砲(4.2インチ)", "spg", Y(1964, 1990), [("uscw-mortar107", 1)], crew=6, hp=HP["apc"], armor={"front": 15, "side": 12, "rear": 12}, short="M106")
it("uscw-m125", "M125 自走迫撃砲(81mm)", "spg", Y(1964, 1990), [("uscw-mortar81", 1)], crew=6, hp=HP["apc"], armor={"front": 15, "side": 12, "rear": 12}, short="M125")
it("us80-m109a1", "M109A1 155mm 自走榴弾砲", "spg", Y(1973, 1990), [("us80-155-m109a1", 1), ("uscw-m2", 1)], crew=6, hp=HP["spg"], armor={"front": 20, "side": 15, "rear": 15},
   specs={"弾 kg": "約43(TODO)", "最大射程 m": "18,100(TODO)"}, short="M109A1")
it("us62-m114", "M114 155mm 榴弾砲(牽引)", "howitzer", Y(1942, 1980), [("us62-155-m114", 1)], crew=11, specs={"弾 kg": "約43", "最大射程 m": "14,600(TODO)"}, short="M114")
it("uscw-m55", "M55 12.7mm 4連装機関銃(牽引)", "aa_gun", Y(1943, 1975), [("uscw-m55", 1)], crew=4, short="M55")
it("us62-m42", "M42 ダスター 40mm 自走高射機関砲", "aa_gun", Y(1953, 1975), [("us62-m42", 1), ("uscw-mg-veh", 1)], crew=6, hp=HP["light"], armor={"front": 25, "side": 15, "rear": 12},
   desc="M41 軽戦車の車台に 40mm 連装。光学照準で、1962年の師団の防空の主力。地上の目標にもよく撃った", short="M42")
it("us80-m163", "M163 バルカン 20mm 自走対空砲", "aa_gun", Y(1968, 1990), [("us80-m163", 1)], crew=4, hp=HP["apc"], armor={"front": 15, "side": 12, "rear": 12}, desc="M113 の車体に 20mm の6銃身。測距の電探", short="M163")
it("us80-redeye", "FIM-43 レッドアイ 携帯式地対空誘導弾", "sam", Y(1968, 1990), [("us80-redeye", 1)], crew=2, specs={"最大射程 m": "約4,500(TODO)", "誘導": "赤外線(後ろから)"}, desc="機の排気の熱を追う。後ろからしか狙えない", short="レッドアイ")
it("us80-chaparral", "M48 チャパラル 自走地対空誘導弾", "sam", Y(1969, 1990), [("us80-chaparral", 1)], crew=5, hp=HP["apc"], armor={"front": 15, "side": 12, "rear": 12}, specs={"発射機の弾": 4, "最大射程 m": "約6,000(TODO)"}, short="チャパラル")
it("uscw-hawk", "MIM-23 ホーク 地対空誘導弾(発射機)", "sam", Y(1960, 1990), [("uscw-hawk", 1)], crew=3, specs={"発射機の弾": 3, "最大射程 km": "25〜40(TODO)", "最低の高さ m": "約60(TODO)"},
   desc="中高度の電探誘導の誘導弾。地形に隠れて低く飛ぶヘリコプターは捉えにくい", short="ホーク")
it("uscw-truck", "2½トン・トラック(M35)", "truck", Y(1950, 1990), short="トラック")
it("uscw-jeep", "¼トン・トラック(M151)", "truck", Y(1960, 1990), short="ジープ")

toe = U.toe

# ---- 1962年(ROAD の E 系の編制。ROAD は 1963年に在欧の師団へ。1962年は再編の途中=TODO(要裏取り):usarmygermany.com の各師団の頁、
# 『Infantry Reference Data, ROAD』1962年9月)
# 戦車大隊:54両(本部2 + 中隊3 × 17両。資料の要約にない。よく引かれる形=低)
for tid, name, tank in [("us62-tank-bn-m48a2", "戦車大隊(M48A2・米1962)", "us62-m48a2"), ("us62-tank-bn-m60", "戦車大隊(M60・米1962)", "us62-m60")]:
    toe(tid, name, "tank_battalion", [
        el("大隊本部・本部中隊", 1, 120, [("us62-m14", 90), ("uscw-m60", 4), (tank, 3), ("uscw-mortar107", 4), ("uscw-truck", 15)], "大隊本部"),
        el("戦車中隊", 3, 90, [(tank, 17)], "中隊"),
    ])
# 機械化歩兵大隊:中隊3(小隊3 × M113 3両・M60 2・M20 2、中隊の 81mm 3・90mm M67 3)、本部中隊に 4.2インチ 4・106mm M40 のジープ 6(仮置き)
toe("us62-mech-bn", "機械化歩兵大隊(M113・米1962)", "mechanized_infantry_battalion", [
    el("大隊本部・本部中隊", 1, 220, [("us62-m14", 180), ("uscw-m60", 4), ("uscw-mortar107", 4), ("uscw-m40-jeep", 6), ("uscw-m113", 6), ("uscw-truck", 15)], "大隊本部"),
    el("機械化歩兵中隊", 3, 190, [("us62-m14", 150), ("uscw-m60", 8), ("us62-m20", 9), ("uscw-m67", 3), ("uscw-mortar81", 3), ("uscw-m113", 12)], "中隊"),
])
# 野砲兵大隊(155mm 牽引):中隊3 × 6門(仮置き。師団の 155mm は1962年は牽引と M44 の自走が混じる=TODO(要裏取り))
toe("us62-fa-bn-155", "野砲兵大隊(155mm・米1962)", "artillery_battalion", [
    el("大隊本部・本部中隊", 1, 120, [("us62-m14", 100), ("uscw-truck", 20)], "大隊本部"),
    el("砲兵中隊(155mm)", 3, 110, [("us62-m14", 90), ("uscw-m60", 2), ("us62-m114", 6), ("uscw-truck", 10)], "中隊"),
])

# 機甲騎兵大隊(1962年。第14機甲騎兵連隊の大隊=フルダ・バート・キッシンゲン・バート・ヘルスフェルト。1960年5月に再編:usarmygermany.com の 14th ACR の頁)。
# 騎兵中隊3(偵察班・軽戦車班・小銃班・迫撃砲班の小隊3)、戦車中隊1、榴弾砲中隊1。数は仮置き、TODO(要裏取り):1960年の TOE 17-105D、14cav.org の回想。
# 騎兵中隊の軽戦車(M41)はパックにないので M48A2 で代え、数を減らした。榴弾砲中隊は自走(M44 か M52)のはずだが牽引の M114 で代えた(どちらも TODO)
toe("us62-acr-sqn", "機甲騎兵大隊(第14機甲騎兵連隊・米1962)", "armored_task_force", [
    el("大隊本部・本部中隊", 1, 160, [("us62-m14", 130), ("uscw-m60", 4), ("uscw-m113", 8), ("uscw-truck", 20)], "大隊本部"),
    el("騎兵中隊", 3, 150, [("us62-m14", 110), ("uscw-m60", 9), ("us62-m20", 6), ("us62-m48a2", 6), ("uscw-mortar107", 3), ("uscw-m40-jeep", 2), ("uscw-m113", 9), ("uscw-jeep", 10)], "中隊"),
    el("戦車中隊", 1, 90, [("us62-m48a2", 17)], "直轄"),
    el("榴弾砲中隊", 1, 110, [("us62-m14", 90), ("us62-m114", 6), ("uscw-truck", 10)], "直轄"),
], echelon="battalion", modifiers=["armored"])

# ---- 1980年(H 系の編制。TOE 7-45H(G5) が在欧の機械化歩兵大隊の基(中:DTIC の報告)。火器の数は TODO(要裏取り:TOE 7-45H・17-35H))
for tid, name, tank in [
    ("us80-tank-bn-m60a1", "戦車大隊(M60A1・米1980)", "us80-m60a1"),
    ("us80-tank-bn-m60a3", "戦車大隊(M60A3・米1980)", "us80-m60a3"),
    ("us80-tank-bn-m1", "戦車大隊(M1・米1980)", "us80-m1"),
]:
    toe(tid, name, "tank_battalion", [
        el("大隊本部・本部中隊", 1, 150, [("us80-m16", 120), ("uscw-m60", 6), (tank, 2), ("uscw-m106", 4), ("us80-redeye", 5), ("uscw-m113", 6), ("uscw-truck", 20)], "大隊本部"),
        el("戦車中隊", 3, 90, [(tank, 17)], "中隊"),
    ])
# 戦車大隊・機械化歩兵大隊の本部中隊にレッドアイの班5(CW3a。仮置き TODO(要裏取り):TOE 17-35H・7-45H)
# 機械化歩兵大隊:中隊3(小隊3 × M113 4両、分隊にドラゴン1 → 中隊9、中隊に TOW の M113 2(低:同好の士の掲示板)・81mm 3(仮置き))、
# 対戦車中隊 ITV 12(小隊3 × 4。低:同上)、本部中隊に 4.2インチの M106 4(仮置き)
toe("us80-mech-bn", "機械化歩兵大隊(M113・米1980)", "mechanized_infantry_battalion", [
    el("大隊本部・本部中隊", 1, 200, [("us80-m16", 170), ("uscw-m60", 4), ("uscw-m106", 4), ("us80-redeye", 5), ("uscw-m113", 6), ("uscw-truck", 20)], "大隊本部"),
    el("機械化歩兵中隊", 3, 180, [("us80-m16", 140), ("uscw-m60", 9), ("uscw-m79", 9), ("us80-m72", 18), ("us80-dragon", 9), ("us80-tow", 2), ("uscw-m125", 3), ("uscw-m113", 15)], "中隊"),
    el("対戦車中隊(ITV)", 1, 70, [("us80-m16", 50), ("us80-m901", 12), ("uscw-m113", 1)], "直轄"),
])
# 野砲兵大隊(M109A1):中隊3 × 6門(1980年。師団86で 3 × 8=TODO(要裏取り))
toe("us80-fa-bn-m109", "野砲兵大隊(M109A1・米1980)", "artillery_battalion", [
    el("大隊本部・本部中隊", 1, 130, [("us80-m16", 110), ("uscw-truck", 20)], "大隊本部"),
    el("砲兵中隊(M109A1)", 3, 100, [("us80-m16", 80), ("uscw-m60", 2), ("us80-m109a1", 6), ("uscw-truck", 8)], "中隊"),
], branch="sp_artillery")
# 機甲騎兵大隊(第11機甲騎兵連隊の大隊。中隊(騎兵中隊)3 = 偵察の M113 と M60A1・ITV・81mm、戦車中隊1、自走砲中隊 M109 6。
# 数は仮置き、TODO(要裏取り):第11機甲騎兵連隊の1980年の TOE 17-105H、usarmygermany.com の 11th ACR の頁)
toe("us80-acr-sqn", "機甲騎兵大隊(第11機甲騎兵連隊・米1980)", "armored_task_force", [
    el("大隊本部・本部中隊", 1, 160, [("us80-m16", 130), ("uscw-m60", 4), ("uscw-m113", 8), ("uscw-truck", 20)], "大隊本部"),
    el("騎兵中隊", 3, 140, [("us80-m16", 100), ("uscw-m60", 9), ("us80-dragon", 6), ("us80-m60a1", 9), ("us80-m901", 2), ("uscw-m125", 3), ("uscw-m113", 9)], "中隊"),
    el("戦車中隊", 1, 90, [("us80-m60a1", 17)], "直轄"),
    el("自走砲中隊(M109A1)", 1, 100, [("us80-m16", 80), ("us80-m109a1", 6), ("uscw-truck", 6)], "直轄"),
], echelon="battalion", modifiers=["armored"])
# ---- 防空(CW3a。数は仮置き TODO(要裏取り):ROAD・師団86 の防空砲兵大隊の TOE 44-325、軍団のホーク大隊の TOE 44-235)
# 1962年:師団の防空砲兵大隊(M42 の中隊4 × 8両・M55 4。仮置き)
# 空中機動歩兵大隊(第101空挺師団(空中強襲)。CW3c。特技 airmobile=司令部コマンド airAssault でヘリコプターで運べる)。
# 中隊3(M16・M60・M79・M72・ドラゴン)、本部中隊に 81mm 4・TOW 4(ジープ。仮置き)。車両はジープだけで、地上を動くのは徒歩の足。
# 人員・火器はすべて TODO(要裏取り):TOE 7-35H(空中強襲歩兵大隊)、FM 90-4。運ぶヘリコプター(UH-1H)は駒にしない
toe("us80-aaslt-bn", "空中機動歩兵大隊(第101空挺師団・米1980)", "infantry_battalion", [
    el("大隊本部・本部中隊", 1, 220, [("us80-m16", 190), ("uscw-m60", 4), ("uscw-mortar81", 4), ("us80-tow", 4), ("us80-redeye", 5), ("uscw-jeep", 10)], "大隊本部"),
    el("小銃中隊", 3, 160, [("us80-m16", 130), ("uscw-m60", 6), ("uscw-m79", 9), ("us80-m72", 18), ("us80-dragon", 9)], "中隊"),
], specialties=["airmobile"])
toe("us62-ada-bn", "防空砲兵大隊(M42・M55・米1962)", "aa_battalion", [
    el("大隊本部・本部中隊", 1, 100, [("us62-m14", 80), ("uscw-truck", 10)], "大隊本部"),
    el("防空砲兵中隊(M42)", 4, 90, [("us62-m14", 60), ("us62-m42", 8), ("uscw-m55", 4), ("uscw-truck", 6)], "中隊"),
])
# 1980年:師団の防空砲兵大隊(チャパラル・バルカン。中隊4 × 12両=チャパラル2・バルカン2。仮置き)
toe("us80-ada-bn", "防空砲兵大隊(チャパラル・バルカン・米1980)", "aa_battalion", [
    el("大隊本部・本部中隊", 1, 110, [("us80-m16", 90), ("uscw-truck", 12)], "大隊本部"),
    el("防空砲兵中隊(チャパラル)", 2, 80, [("us80-m16", 60), ("us80-chaparral", 12), ("uscw-truck", 6)], "中隊"),
    el("防空砲兵中隊(バルカン)", 2, 80, [("us80-m16", 60), ("us80-m163", 12), ("uscw-truck", 6)], "中隊"),
])
# 軍団のホーク大隊(中隊3 × 発射機6。仮置き)。1962年・1980年とも
toe("uscw-hawk-bn", "ホーク大隊(米)", "aa_battalion", [
    el("大隊本部・本部中隊", 1, 120, [("us80-m16", 100), ("uscw-truck", 15)], "大隊本部"),
    el("ホーク中隊", 3, 110, [("us80-m16", 90), ("uscw-hawk", 6), ("uscw-truck", 12)], "中隊"),
])
U.support("us80-acr-sqn", recon="motor")
U.support("us62-acr-sqn", recon="motor")
for t in ["us62-mech-bn", "us80-mech-bn", "us62-tank-bn-m48a2", "us62-tank-bn-m60", "us80-tank-bn-m60a1", "us80-tank-bn-m60a3", "us80-tank-bn-m1", "us80-acr-sqn", "us62-acr-sqn"]:
    U.support(t, trains="motor")

# ---- 攻撃ヘリコプター(CW3b。docs/research/cold-war.md の8)。1962年の在欧米軍には攻撃ヘリコプターはない(AH-1G は 1967年〜)。
# AH-1S(改良型コブラ。1977年〜):TOW 8発・2.75インチ ロケット・20mm M197(中:Wikipedia『Bell AH-1 Cobra』)。巡航 約230km/h(TODO(要裏取り))、
# 行動半径は 120km の仮置き。1機分の威力は汎用の物差し(戦闘爆撃機の爆弾 8・ロケット 6)に合わせた仮置き:TOW 8発で 4(装甲に効く)
air_weapon(U, "us80-ah1-tow", "TOW 8発(AH-1S、1機分)", 4.0, 0.2, 1.2, max_m=3750, pen=430, heat=True, suppression=0.35)
air_weapon(U, "us80-ah1-rockets", "2.75インチ ロケット(AH-1S、1機分)", 3.0, 0.8, 0.2, suppression=0.9)
air_weapon(U, "us80-ah1-m197", "20mm 機関砲 M197(AH-1S、1機分)", 1.2, 1.0, 0.1, max_m=1500, suppression=0.8)
helicopter(U, "us80-ah1s", "攻撃ヘリコプター AH-1S コブラ(1機)", "attackHelicopter", [("us80-ah1-tow", 1), ("us80-ah1-rockets", 1), ("us80-ah1-m197", 1)], 230, 120, 2.0, "us",
           "TOW を積んだ改良型コブラ。地形に隠れて浮かび、誘導弾を撃つ。巡航・行動半径・耐久は仮置き")
# ---- 1980年の固定翼(CW5。docs/research/cold-war.md の10)。1機分の威力は汎用の物差し(戦闘爆撃機の爆弾 8・ロケット 6・機銃 1.5、襲撃機 7)に合わせた仮置き。
# 巡航の速さ・行動半径・耐久はみな仮置き TODO(要裏取り)。出典の候補:Gunston『Modern Fighting Aircraft』、USAF Fact Sheet
# A-10A(1977年〜在欧):30mm GAU-8・マーヴェリック・Mk82(中:Wikipedia『Fairchild Republic A-10 Thunderbolt II』)。装甲したバスタブの操縦席で耐久を多く
air_weapon(U, "us80-a10-gau8", "30mm GAU-8(A-10A、1機分)", 5.0, 0.8, 1.0, max_m=1200, pen=60, suppression=1.0)
air_weapon(U, "us80-a10-maverick", "AGM-65 マーヴェリック 2発(A-10A、1機分)", 3.0, 0.2, 1.3, max_m=3000, pen=700, heat=True, suppression=0.4)
air_weapon(U, "us80-a10-mk82", "Mk82 爆弾・クラスター(A-10A、1機分)", 5.0, 1.0, 0.4, suppression=1.0)
aircraft(U, "us80-a10a", "攻撃機 A-10A サンダーボルト II(1機)", "attack", [("us80-a10-gau8", 1), ("us80-a10-maverick", 1), ("us80-a10-mk82", 1)], 560, 400, 4.5, "us",
         "戦車を狩るために作られた遅く頑丈な攻撃機。30mm 機関砲とマーヴェリックで装甲を撃つ。数値は仮置き")
# F-4E(戦闘爆撃に):爆弾・クラスター 8 と 20mm(中:Wikipedia『McDonnell Douglas F-4 Phantom II』)
air_weapon(U, "us80-f4-bombs", "Mk82・クラスター爆弾(F-4E、1機分)", 10.0, 1.0, 0.5, suppression=1.2)
air_weapon(U, "us80-f4-m61", "20mm M61(F-4E、1機分)", 1.5, 1.0, 0.05, suppression=0.8)
air_weapon(U, "us80-aim", "空対空誘導弾 AIM-9・AIM-7(1機分)", 0.1, 0.1, 0.0, suppression=0.1)
U.W["us80-aim"]["antiAir"] = 4.0
U.W["us80-f4-m61"]["antiAir"] = 2.5
aircraft(U, "us80-f4e", "戦闘爆撃機 F-4E ファントム II(1機)", "fighterBomber", [("us80-f4-bombs", 1), ("us80-f4-m61", 1), ("us80-aim", 1)], 900, 500, 3.0, "us",
         "在欧米空軍の主力の戦闘爆撃機。爆弾を積んで地上を叩き、空対空の誘導弾も持つ。数値は仮置き")
# F-15A(1977年〜在欧。ビットブルク):制空(中:Wikipedia『McDonnell Douglas F-15 Eagle』)
air_weapon(U, "us80-f15-aim", "AIM-7F・AIM-9L と 20mm(F-15A、1機分)", 1.5, 1.0, 0.05, suppression=0.8)
U.W["us80-f15-aim"]["antiAir"] = 6.0
aircraft(U, "us80-f15a", "戦闘機 F-15A イーグル(1機)", "fighter", [("us80-f15-aim", 1)], 950, 600, 2.5, "us",
         "制空のための戦闘機。中距離の AIM-7 と AIM-9 で敵機を落とす。数値は仮置き")
# RF-4C(写真偵察)
aircraft(U, "us80-rf4c", "偵察機 RF-4C ファントム II(1機)", "recon", [], 950, 600, 2.5, "us", "写真偵察型のファントム。数値は仮置き", vision_m=20000)
# ---- 1962年の固定翼(CW5。docs/research/cold-war.md の11)。在欧米空軍。誘導の爆弾・空対地誘導弾はまだない。数値はみな仮置き TODO(要裏取り)。
# 出典の候補:Gunston『Modern Fighting Aircraft』、USAF Fact Sheet、Knaack『Encyclopedia of US Air Force Aircraft』
# F-100D(戦闘爆撃機):爆弾・ロケットと 20mm M39 4門(中:Wikipedia『North American F-100 Super Sabre』)
air_weapon(U, "us62-f100-bombs", "爆弾・ロケット(F-100D、1機分)", 7.0, 1.0, 0.35, suppression=1.1)
air_weapon(U, "us62-m39", "20mm M39(1機分)", 1.5, 1.0, 0.05, suppression=0.8)
U.W["us62-m39"]["antiAir"] = 1.5
aircraft(U, "us62-f100d", "戦闘爆撃機 F-100D スーパーセイバー(1機)", "fighterBomber", [("us62-f100-bombs", 1), ("us62-m39", 1)], 850, 500, 2.3, "us",
         "在欧米空軍の戦闘爆撃機の主力。爆弾とロケットで地上を叩く。数値は仮置き")
# F-105D(戦闘爆撃機。1961年〜在欧):爆弾倉と翼の爆弾、20mm M61(中:Wikipedia『Republic F-105 Thunderchief』)
air_weapon(U, "us62-f105-bombs", "爆弾(F-105D、1機分)", 9.0, 1.0, 0.4, suppression=1.2)
air_weapon(U, "us62-m61", "20mm M61(1機分)", 1.5, 1.0, 0.05, suppression=0.8)
U.W["us62-m61"]["antiAir"] = 1.5
aircraft(U, "us62-f105d", "戦闘爆撃機 F-105D サンダーチーフ(1機)", "fighterBomber", [("us62-f105-bombs", 1), ("us62-m61", 1)], 900, 600, 2.8, "us",
         "低く速く飛んで多くの爆弾を運ぶ戦闘爆撃機。数値は仮置き")
# F-102A(要撃機):AIM-4 ファルコン(中:Wikipedia『Convair F-102 Delta Dagger』)。格闘の空戦は不得手
air_weapon(U, "us62-aim4", "空対空誘導弾 AIM-4 ファルコン(F-102A、1機分)", 0.1, 0.1, 0.0, suppression=0.1)
U.W["us62-aim4"]["antiAir"] = 2.5
aircraft(U, "us62-f102a", "要撃機 F-102A デルタダガー(1機)", "fighter", [("us62-aim4", 1)], 850, 500, 2.0, "us",
         "爆撃機を迎え撃つための要撃機。誘導弾だけで機関砲はない。数値は仮置き")
# RF-101C(写真偵察。1958年〜在欧)
aircraft(U, "us62-rf101c", "偵察機 RF-101C ブードゥー(1機)", "recon", [], 900, 600, 2.3, "us", "写真偵察型のブードゥー。数値は仮置き", vision_m=18000)
# 図鑑の国(ID の頭に年が入るので、編制表の nation で書く)
for t in U.T.values():
    t["nation"] = "us"
U.write(
    "架空の米ソ大戦(1962年・1980年)の米軍の武器と装備品(ユーザー判断 2026-12、CW4)。ルールパック cold-war と使う。根拠と信頼度は docs/research/cold-war.md の6、"
    "装甲・貫通力・火器の数の多くは仮置きで TODO(要裏取り)。作り直しは tools/packs/build_cold_war.py",
    "架空の米ソ大戦の米軍の実数の編制表(1962年=ROAD の E 系、1980年=H 系)。火器の数の多くは仮置き。作り直しは tools/packs/build_cold_war.py",
    "cw-us",
)

# =====================================================================================================================
# ソ連軍
# =====================================================================================================================
S = c.Pack("su")
W = S.W
W["su62-akm"] = c.rifle("突撃銃 AKM(7.62mm)", c.RE["assault_rifle"], 400)
W["su80-ak74"] = c.rifle("突撃銃 AK-74(5.45mm)", c.RE["assault_rifle"], 450)
W["su62-rpd"] = c.mg("軽機関銃 RPD", c.RE["lmg"])
W["su80-rpk"] = c.mg("分隊支援火器 RPK-74", c.RE["auto_rifle"] * 1.5)
W["sucw-pk"] = c.mg("汎用機関銃 PK・PKM", c.RE["gpmg"])
W["su62-sgm"] = c.mg("重機関銃 SGM(三脚)", c.RE["hmg"], tripod=True)
W["sucw-kpvt"] = c.mg("重機関銃 KPVT 14.5mm(車載)", c.RE["hmg"] * 1.6, tripod=True, antiAir=0.12)
W["sucw-dshk"] = c.mg("重機関銃 DShKM 12.7mm(車載)", c.RE["hmg"] * 1.2, tripod=True, antiAir=0.1)
W["sucw-pkt"] = c.mg("車載の機関銃 PKT", c.RE["gpmg"] * 0.5)
W["su80-ags17"] = c.mortar("自動擲弾発射器 AGS-17(30mm)", 0.35 * 6, 1700, suppression=1.6)
W["sucw-mortar82"] = c.mortar("82mm 迫撃砲", 3.1, 3040)
W["sucw-mortar120"] = c.mortar("120mm 迫撃砲", 15.9, 5700)
# RPG-7(1961年〜):PG-7V 成形炸薬 260〜330mm と資料で割れる → 300mm。有効 約300m(動く目標)・500m(止まった目標)(中:Wikipedia ほか)
heat_launcher(S, "sucw-rpg7", "対戦車擲弾発射器 RPG-7(PG-7V)", 300, 200, 330)
# 無反動砲:B-10(82mm)は TODO(要裏取り:貫通 約240mm・有効400m は低)。SPG-9(73mm、1962年〜)の PG-9 は 900m で 300mm(Steel Beasts の wiki。低)
heat_launcher(S, "su62-b10", "82mm 無反動砲 B-10", 240, 400, 600, k=1.2)
heat_launcher(S, "su80-spg9", "73mm 無反動砲 SPG-9", 300, 800, 1000, k=1.5)
# BMP-1 の 73mm 2A28 グロム:PG-15V 成形炸薬(Steel Beasts の wiki で 400mm。War Thunder の wiki で 300mm。低)→ 330mm、有効 800m(TODO)
W["su80-2a28"] = c.at_weapon("73mm 低圧砲 2A28 グロム(BMP-1)", [330], 500, 800)
W["su80-2a28"]["heat"] = True
# 低圧砲は横風に流されやすく、遠くでは当たらない(よく言われる評。TODO(要裏取り):Zaloga『BMP Infantry Fighting Vehicle』)→ 携行の対戦車火器の 0.7倍の仮置き
for b in W["su80-2a28"]["bands"]:
    b["power"] = round(b["power"] * 0.7, 6)
W["su80-2a28"]["ammoPerMin"] = round(W["su80-2a28"]["ammoPerMin"] * 0.7, 8)
# 対戦車誘導弾:サガー(9M14 マリュートカ)手動指令(MCLOS)・500〜3,000m・115〜120m/s・成形炸薬 約400mm(cold-war.md の2.1。中)。
# スピゴット(9M111)SACLOS・70〜2,000m・500〜600mm(FM の要約。中)→ 500mm、速さ TODO(要裏取り:約185m/s は低)。
# スパンドレル(9M113)SACLOS・100〜4,000m・500〜650mm(中〜低)→ 550mm、速さ TODO(要裏取り:約200m/s は低)
atgm(S, "sucw-sagger", "対戦車誘導弾 9M14 マリュートカ(AT-3 サガー)", "mclos", 400, 500, 3000, 120)
atgm(S, "su80-spigot", "対戦車誘導弾 9M111 ファゴット(AT-4 スピゴット)", "saclos", 500, 70, 2000, 185, power=1.5 * c.PER_AT_GUN)
atgm(S, "su80-spandrel", "対戦車誘導弾 9M113 コンクルス(AT-5 スパンドレル)", "saclos", 550, 100, 4000, 200, power=2.0 * c.PER_AT_GUN)
# 戦車砲:100mm D-10T。1962年は BR-412D 徹甲弾(TODO(要裏取り):1,000m 約185mm は低)、1980年は 3BM8 APDS(1967年〜。ゲームの資料で 2km 265mm。低)
tank_gun(S, "su62-d10t", "100mm D-10T(T-54・T-55・BR-412D)", 100, [(500, 200), (1000, 185), (1500, 170), (2000, 155)])
tank_gun(S, "su80-d10t", "100mm D-10T2S(T-55・3BM8 APDS)", 100, [(1000, 290), (2000, 265)])
# 115mm U-5TS(T-62):3BM3 APFSDS(ゲームの資料で 1km 300mm・2km 270mm。低)
tank_gun(S, "su80-u5ts", "115mm U-5TS(T-62・3BM3 APFSDS)", 115, [(1000, 300), (2000, 270)])
# 125mm 2A46(T-64A・T-72):3BM15(1972年〜)の値は見つからず、3BM22(1976年〜)の 2km 420mm(Wikipedia、出典の要求つき。低)
tank_gun(S, "su80-2a46", "125mm 2A46(T-64A・T-72・3BM22 APFSDS)", 125, [(1000, 440), (2000, 420), (3000, 400)], modern=True)
# 榴弾砲:122mm D-30(1963年〜)・2S1(15.2km。中:FAS)、152mm 2S3(OF-540 43.5kg・18.5km。中)。M-30 は 21.8kg・11.8km(su.json と同じ値)
W["su62-m30"] = c.howitzer("122mm 榴弾砲 M-30", 21.8, 11800)
W["su80-d30"] = c.howitzer("122mm 榴弾砲 D-30(2S1)", 21.8, 15200)
W["su80-2s3"] = c.howitzer("152mm 自走榴弾砲 2S3", 43.5, 18500)

# 防空(CW3a。仮置き TODO(要裏取り):FM 100-2-3、Zaloga『Soviet Air Defence Weapons』、各兵器の Wikipedia)
# ZPU-4(14.5mm 4連装):有効 約1,400m(低)。S-60(57mm、射撃指揮の電探):有効 約4,000m・高さ 約4,000m(低)→ 両方。
# ZSU-57-2(57mm 連装、光学照準):約4,000m(低)。ZSU-23-4 シルカ(23mm 4連装、電探。1965年〜):約2,500m(中)
aa_gun(S, "sucw-zpu4", "14.5mm 4連装機関銃 ZPU-4", 0.8, 0.4, 1400)
aa_gun(S, "su62-s60", "57mm 高射機関砲 S-60", 1.0, 0.6, 4000, alt="both")
aa_gun(S, "su62-zsu57", "57mm 連装自走高射機関砲 ZSU-57-2", 1.6, 0.7, 4000, alt="both")
aa_gun(S, "sucw-zsu234", "23mm 4連装 ZSU-23-4 シルカ", 2.0, 1.2, 2500)
# SA-7(9K32 ストレラ2。1968年〜):約3,700m(中)。SA-9(9K31 ストレラ1。BRDM-2 に4発。1968年〜):約4,200m(低)。
# SA-8(9K33 オサ。1972年〜):約10km・低い所にも(中)→ 9km・両方。SA-6(2K12 クーブ。1970年〜):約24km・最低の高さ 50〜100m(中)→ 20km・高い所向け
sam(S, "su80-sa7", "携帯式地対空誘導弾 9K32 ストレラ2(SA-7)", 0.35, 3500, "low")
sam(S, "su80-sa9", "地対空誘導弾 9K31 ストレラ1(SA-9)", 0.8, 4200, "low")
sam(S, "su80-sa8", "地対空誘導弾 9K33 オサ(SA-8)", 1.5, 9000, "both")
sam(S, "su80-sa6", "地対空誘導弾 2K12 クーブ(SA-6)", 1.5, 20000, "high")

it = lambda *a, **k: item(S, *a, **k)  # noqa: E731
it("su62-akm", "AKM 突撃銃", "rifle", Y(1959, 1990), [("su62-akm", 1)], short="AKM")
it("su80-ak74", "AK-74 突撃銃", "rifle", Y(1974, 1990), [("su80-ak74", 1)], short="AK-74")
it("su62-rpd", "RPD 軽機関銃", "lmg", Y(1950, 1970), [("su62-rpd", 1)], crew=2, short="RPD")
it("su80-rpk", "RPK-74 分隊支援火器", "lmg", Y(1974, 1990), [("su80-rpk", 1)], short="RPK-74")
it("sucw-pk", "PK・PKM 汎用機関銃", "lmg", Y(1961, 1990), [("sucw-pk", 1)], crew=2, short="PKM")
it("su62-sgm", "SGM 重機関銃", "hmg", Y(1943, 1970), [("su62-sgm", 1)], crew=3, short="SGM")
it("su80-ags17", "AGS-17 自動擲弾発射器", "other", Y(1975, 1990), [("su80-ags17", 1)], crew=3, short="AGS-17")
it("sucw-mortar82", "82mm 迫撃砲", "mortar", Y(1937, 1990), [("sucw-mortar82", 1)], crew=5, short="82mm迫")
it("sucw-mortar120", "120mm 迫撃砲 M-1943(PM-43)", "mortar", Y(1943, 1990), [("sucw-mortar120", 1)], crew=6, short="120mm迫")
it("sucw-rpg7", "RPG-7 対戦車擲弾発射器", "at_launcher", Y(1961, 1990), [("sucw-rpg7", 1)], crew=2, specs={"貫通 mm": "260〜330(資料で割れる)", "有効射程 m": "約300"}, short="RPG-7")
it("su62-b10", "B-10 82mm 無反動砲", "at_launcher", Y(1954, 1975), [("su62-b10", 1)], crew=4, short="B-10")
it("su80-spg9", "SPG-9 73mm 無反動砲", "at_launcher", Y(1962, 1990), [("su80-spg9", 1)], crew=4, short="SPG-9")
it("sucw-sagger", "9M14 マリュートカ(AT-3 サガー)", "atgm", Y(1963, 1990), [("sucw-sagger", 1)], crew=3, specs={"射程 m": "500〜3,000", "誘導": "手動指令(MCLOS)", "飛ぶ時間": "3,000m まで約25秒"},
   desc="射手が操縦桿で誘導する。練度で当たりが大きく変わる(史実の実戦で約25%、試験で 2,500m 67%)", short="サガー")
it("su80-spigot", "9M111 ファゴット(AT-4 スピゴット)", "atgm", Y(1970, 1990), [("su80-spigot", 1)], crew=2, specs={"射程 m": "70〜2,000", "誘導": "半自動(SACLOS)"}, short="スピゴット")
it("su80-spandrel", "9M113 コンクルス(AT-5 スパンドレル)", "atgm", Y(1974, 1990), [("su80-spandrel", 1)], crew=2, specs={"射程 m": "100〜4,000", "誘導": "半自動(SACLOS)"}, short="スパンドレル")
# 戦車
# T-54/T-55:車体前面 100mm @60°(実質 約200)・砲塔前面 約200mm(中:wikipedia ほか)。T-55 は2軸の安定装置ツィクロン(打ち消し 0.3 は仮置き)・
# 能動式の赤外線(TPN-1 など。暗視の距離 800m は cold-war.md の3.2)
it("su62-t55", "T-55 中戦車", "tank", Y(1958, 1990), [("su62-d10t", 1), ("sucw-pkt", 1), ("sucw-dshk", 1)], crew=4, hp=HP["mbt62"],
   armor={"front": 200, "side": 80, "rear": 45, "turretFront": 200, "turretSide": 150}, stabilized=0.3, sight="activeIr", specs={"重量 t": 36},
   desc="1962年のソ連の戦車の主力(T-54 と混じる)。2軸の安定装置と赤外線の暗視", short="T-55")
it("su80-t55", "T-55A 中戦車(1980年)", "tank", Y(1962, 1990), [("su80-d10t", 1), ("sucw-pkt", 1), ("sucw-dshk", 1)], crew=4, hp=HP["mbt62"],
   armor={"front": 200, "side": 80, "rear": 45, "turretFront": 200, "turretSide": 150}, stabilized=0.3, sight="activeIr", specs={"重量 t": 36},
   desc="1980年には二線の師団。徹甲弾は APDS の 3BM8", short="T-55A")
# T-62(1961年〜):車体前面 102mm @60°(実質 約200)、砲塔前面 約240(低)。メテオールの2軸の安定装置(中:FAS)
it("su80-t62", "T-62 主力戦車", "tank", Y(1961, 1990), [("su80-u5ts", 1), ("sucw-pkt", 1)], crew=4, hp=HP["mbt80"],
   armor={"front": 200, "side": 80, "rear": 45, "turretFront": 240, "turretSide": 150}, stabilized=0.4, sight="activeIr", specs={"重量 t": 37},
   desc="115mm の滑腔砲。1980年には自動車化狙撃兵連隊の戦車大隊に多い", short="T-62")
# T-64A・T-72(1980年):車体前面は複合装甲で運動エネルギー弾に 約305〜335mm(戦術ゲームの見積もりの表。低)、砲塔 約380(TODO)、
# 成形炸薬の倍率 1.4 は仮置き(TODO(要裏取り):Zaloga『T-72』、CIA の見積もり)。安定装置 0.6・能動式の赤外線
it("su80-t64", "T-64A 主力戦車", "tank", Y(1969, 1990), [("su80-2a46", 1), ("sucw-pkt", 1), ("sucw-dshk", 1)], crew=3, hp=HP["mbt80"],
   armor={"front": 335, "side": 80, "rear": 45, "turretFront": 380, "turretSide": 160, "heatMultiplier": 1.4}, stabilized=0.6, sight="activeIr", specs={"重量 t": 38},
   desc="自動装填の 125mm 砲。在独ソ連軍集団の第一線の戦車師団に", short="T-64A")
it("su80-t72", "T-72 主力戦車", "tank", Y(1973, 1990), [("su80-2a46", 1), ("sucw-pkt", 1), ("sucw-dshk", 1)], crew=3, hp=HP["mbt80"],
   armor={"front": 305, "side": 80, "rear": 45, "turretFront": 380, "turretSide": 160, "heatMultiplier": 1.3}, stabilized=0.6, sight="activeIr", specs={"重量 t": 41},
   desc="1979年に車体の空間装甲を T-64 と同じ複合装甲に替えた(低)", short="T-72")
# 歩兵戦闘車・装甲兵員輸送車:BMP-1 の装甲は資料で 6〜33mm と割れる → 正面30・側面16(低)。BTR-60PB は 7〜10mm(TODO)、BTR-152 は無蓋
it("su80-bmp1", "BMP-1 歩兵戦闘車", "ifv", Y(1966, 1990), [("su80-2a28", 1), ("sucw-sagger", 1), ("sucw-pkt", 1)], crew=3, hp=HP["ifv"], armor={"front": 30, "side": 16, "rear": 16},
   sight="activeIr", specs={"乗せる兵 名": 8}, desc="73mm 低圧砲とサガーの発射機。降りた歩兵と組んで戦う。サガーは移動中は撃てない", short="BMP-1")
it("sucw-btr60", "BTR-60PB 装甲兵員輸送車", "apc", Y(1966, 1990), [("sucw-kpvt", 1), ("sucw-pkt", 1)], crew=2, hp=HP["apc"], armor={"front": 10, "side": 7, "rear": 7}, specs={"乗せる兵 名": 8}, short="BTR-60PB")
it("su62-btr152", "BTR-152 装甲兵員輸送車", "apc", Y(1950, 1970), [("su62-sgm", 1)], crew=2, hp=HP["light"], armor={"front": 12, "side": 9, "rear": 9}, specs={"乗せる兵 名": 17}, desc="トラックの車台の無蓋の装甲車", short="BTR-152")
it("su80-brdm-at5", "9P148(BRDM-2 のスパンドレルの発射車)", "tank_destroyer", Y(1977, 1990), [("su80-spandrel", 1)], crew=2, hp=HP["light"], armor={"front": 10, "side": 7, "rear": 7}, short="9P148")
it("su80-2s1", "2S1 グヴォズジーカ 122mm 自走榴弾砲", "spg", Y(1972, 1990), [("su80-d30", 1)], crew=4, hp=HP["spg"], armor={"front": 15, "side": 15, "rear": 15}, specs={"最大射程 m": 15200}, short="2S1")
it("su80-2s3", "2S3 アカーツィヤ 152mm 自走榴弾砲", "spg", Y(1971, 1990), [("su80-2s3", 1)], crew=4, hp=HP["spg"], armor={"front": 15, "side": 15, "rear": 15}, specs={"弾 kg": 43.5, "最大射程 m": 18500}, short="2S3")
it("su62-m30", "M-30 122mm 榴弾砲", "howitzer", Y(1938, 1970), [("su62-m30", 1)], crew=8, specs={"弾 kg": 21.8, "最大射程 m": 11800}, short="M-30")
it("sucw-zpu4", "ZPU-4 14.5mm 4連装機関銃(牽引)", "aa_gun", Y(1949, 1990), [("sucw-zpu4", 1)], crew=5, short="ZPU-4")
it("su62-s60", "S-60 57mm 高射機関砲(牽引)", "aa_gun", Y(1950, 1990), [("su62-s60", 1)], crew=7, desc="射撃指揮の電探の指示で撃つ。1962年の師団の高射砲連隊", short="S-60")
it("su62-zsu57", "ZSU-57-2 自走高射機関砲", "aa_gun", Y(1957, 1975), [("su62-zsu57", 1)], crew=6, hp=HP["light"], armor={"front": 15, "side": 13, "rear": 10}, desc="T-54 の車台に 57mm 連装。光学照準で、戦車連隊の防空", short="ZSU-57-2")
it("sucw-zsu234", "ZSU-23-4 シルカ 自走高射機関砲", "aa_gun", Y(1965, 1990), [("sucw-zsu234", 1)], crew=4, hp=HP["light"], armor={"front": 15, "side": 15, "rear": 10},
   desc="電探で狙う 23mm 4連装。低く飛ぶ機とヘリコプターに怖れられた", short="ZSU-23-4")
it("su80-sa7", "9K32 ストレラ2(SA-7)携帯式地対空誘導弾", "sam", Y(1968, 1990), [("su80-sa7", 1)], crew=1, specs={"最大射程 m": "約3,700"}, short="SA-7")
it("su80-sa9", "9K31 ストレラ1(SA-9)", "sam", Y(1968, 1990), [("su80-sa9", 1)], crew=3, hp=HP["light"], armor={"front": 10, "side": 7, "rear": 7}, specs={"発射機の弾": 4}, short="SA-9")
it("su80-sa8", "9K33 オサ(SA-8)", "sam", Y(1972, 1990), [("su80-sa8", 1)], crew=5, hp=HP["light"], armor={"front": 10, "side": 7, "rear": 7}, specs={"発射機の弾": 4, "最大射程 km": "約10"}, desc="電探と発射機を1両に載せた水陸両用の車。低い所にも撃てる", short="SA-8")
it("su80-sa6", "2K12 クーブ(SA-6)", "sam", Y(1970, 1990), [("su80-sa6", 1)], crew=3, hp=HP["light"], armor={"front": 10, "side": 7, "rear": 7}, specs={"発射機の弾": 3, "最大射程 km": "約24", "最低の高さ m": "50〜100(TODO)"},
   desc="師団の高射の誘導弾連隊。低く飛ぶヘリコプターは捉えにくい", short="SA-6")
it("sucw-truck", "トラック(GAZ-66・ZIL-131)", "truck", Y(1955, 1990), short="トラック")

toe = S.toe
# ---- 1962年:自動車化狙撃兵大隊(BTR-152)。中隊3 ×(小隊3 × BTR-152 3、分隊に RPD 1・RPG 1)、迫撃砲中隊 82mm 6・無反動砲小隊 B-10 3
# (仮置き。TODO(要裏取り):CIA 1961年の装備の一覧・FM 30-40 の前の版)
toe("su62-mr-bn", "自動車化狙撃兵大隊(BTR-152・ソ連1962)", "mechanized_infantry_battalion", [
    el("大隊本部", 1, 40, [("su62-akm", 30), ("su62-btr152", 2)], "大隊本部"),
    el("自動車化狙撃兵中隊", 3, 110, [("su62-akm", 80), ("su62-rpd", 9), ("sucw-rpg7", 9), ("su62-sgm", 2), ("su62-btr152", 10)], "中隊"),
    el("迫撃砲中隊(82mm)", 1, 60, [("su62-akm", 40), ("sucw-mortar82", 6), ("sucw-truck", 6)], "直轄"),
    el("無反動砲小隊", 1, 25, [("su62-akm", 15), ("su62-b10", 3), ("sucw-truck", 3)], "直轄"),
])
# 戦車大隊:31両(中隊3 × 10 + 本部1。cold-war.md の2.6、1980年の形を当てた。1962年は TODO(要裏取り))
toe("su62-tank-bn-t55", "戦車大隊(T-55・ソ連1962)", "tank_battalion", [
    el("大隊本部", 1, 40, [("su62-akm", 20), ("su62-t55", 1), ("sucw-truck", 8)], "大隊本部"),
    el("戦車中隊", 3, 35, [("su62-t55", 10)], "中隊"),
])
toe("su62-art-bn-m30", "砲兵大隊(M-30・ソ連1962)", "artillery_battalion", [
    el("大隊本部・観測", 1, 50, [("su62-akm", 40), ("sucw-truck", 6)], "大隊本部"),
    el("砲兵中隊(122mm)", 3, 80, [("su62-akm", 60), ("su62-m30", 6), ("sucw-truck", 8)], "中隊"),
])
# ---- 1980年:自動車化狙撃兵大隊(BMP-1・BTR-60PB)。本部・中隊3(BMP 10 = 小隊3 × 3 + 中隊長1)・120mm 迫撃砲中隊・対戦車小隊・
# 擲弾発射器小隊。大隊本部に SA-7 3(CW3a。仮置き)(中:Wikipedia『Motor Rifle Troops』の引く FM 30-40(1975)。車両の数は 31 とよく引かれる=低)。
# 分隊は AK-74・RPK-74・RPG-7、小隊に PKM。迫撃砲 6・対戦車小隊にスピゴット 2・SPG-9 2・AGS-17 6(仮置き)
for tid, name, carrier, mor in [("su80-mr-bn-bmp", "自動車化狙撃兵大隊(BMP-1・ソ連1980)", "su80-bmp1", "sucw-mortar120"), ("su80-mr-bn-btr", "自動車化狙撃兵大隊(BTR-60PB・ソ連1980)", "sucw-btr60", "sucw-mortar120")]:
    toe(tid, name, "mechanized_infantry_battalion", [
        el("大隊本部", 1, 40, [("su80-ak74", 30), (carrier, 1), ("su80-sa7", 3), ("sucw-truck", 8)], "大隊本部"),
        el("自動車化狙撃兵中隊", 3, 100, [("su80-ak74", 70), ("su80-rpk", 9), ("sucw-pk", 3), ("sucw-rpg7", 9), (carrier, 10)] + ([] if carrier == "su80-bmp1" else [("su80-spigot", 3)]), "中隊"),
        el("迫撃砲中隊(120mm)", 1, 60, [("su80-ak74", 40), (mor, 6), ("sucw-truck", 8)], "直轄"),
        el("対戦車小隊", 1, 30, [("su80-ak74", 20), ("su80-spigot", 2), ("su80-spg9", 2), (carrier, 2)], "直轄"),
        el("擲弾発射器小隊", 1, 30, [("su80-ak74", 24), ("su80-ags17", 6), (carrier, 2)], "直轄"),
    ])
# 戦車大隊:戦車連隊の大隊は 31両(中隊3 × 10 + 本部1。中:AFW の分析と組織図)、自動車化狙撃兵連隊の大隊は 40両(中隊3 × 13 + 1。中)
for tid, name, tank, per in [
    ("su80-tank-bn-t64", "戦車大隊(T-64A・ソ連1980)", "su80-t64", 10),
    ("su80-tank-bn-t72", "戦車大隊(T-72・ソ連1980)", "su80-t72", 10),
    ("su80-tank-bn-t62", "戦車大隊(T-62・自動車化狙撃兵連隊・ソ連1980)", "su80-t62", 13),
    ("su80-tank-bn-t55", "戦車大隊(T-55A・自動車化狙撃兵連隊・ソ連1980)", "su80-t55", 13),
]:
    toe(tid, name, "tank_battalion", [
        el("大隊本部", 1, 40, [("su80-ak74", 20), (tank, 1), ("sucw-truck", 8)], "大隊本部"),
        el("戦車中隊", 3, 3 * per + 5, [(tank, per)], "中隊"),
    ])
# 空中強襲大隊(独立空中強襲旅団 ДШБр の徒歩の大隊。CW3c。特技 airmobile)。中隊3(AK-74・RPK-74・PKM・RPG-7)、迫撃砲中隊 82mm 6・
# 対戦車小隊にスピゴット 4・AGS-17 6(仮置き)。ヘリコプター(Mi-8)は駒にしない。人員・火器はすべて TODO(要裏取り):FM 100-2-3、
# Isby『Weapons and Tactics of the Soviet Army』
toe("su80-dshb-bn", "空中強襲大隊(独立空中強襲旅団・ソ連1980)", "infantry_battalion", [
    el("大隊本部", 1, 40, [("su80-ak74", 30), ("su80-sa7", 3), ("sucw-truck", 4)], "大隊本部"),
    el("空中強襲中隊", 3, 100, [("su80-ak74", 70), ("su80-rpk", 9), ("sucw-pk", 3), ("sucw-rpg7", 9)], "中隊"),
    el("迫撃砲中隊(82mm)", 1, 50, [("su80-ak74", 35), ("sucw-mortar82", 6)], "直轄"),
    el("対戦車小隊", 1, 40, [("su80-ak74", 25), ("su80-spigot", 4), ("su80-ags17", 6)], "直轄"),
], specialties=["airmobile"])
# 連隊の対戦車中隊(9P148 9両。仮置き)
toe("su80-atgm-bty", "対戦車誘導弾中隊(9P148・ソ連1980)", "antitank_battalion", [
    el("中隊本部", 1, 20, [("su80-ak74", 15), ("sucw-truck", 2)], "中隊本部"),
    el("対戦車小隊(スパンドレル)", 3, 12, [("su80-ak74", 6), ("su80-brdm-at5", 3)], "中隊"),
], echelon="company")
# 砲兵大隊:中隊3 × 6門(中:1980年代のソ連の砲兵大隊はよく 18門と引かれる=低。TODO(要裏取り):FM 100-2-3)
for tid, name, gun, br in [("su80-art-bn-2s1", "砲兵大隊(2S1・ソ連1980)", "su80-2s1", "sp_artillery"), ("su80-art-bn-2s3", "砲兵大隊(2S3・ソ連1980)", "su80-2s3", "sp_artillery")]:
    toe(tid, name, "artillery_battalion", [
        el("大隊本部・観測", 1, 60, [("su80-ak74", 40), ("sucw-truck", 8)], "大隊本部"),
        el("砲兵中隊", 3, 60, [("su80-ak74", 40), (gun, 6), ("sucw-truck", 6)], "中隊"),
    ], branch=br)
# ---- 防空(CW3a。数は仮置き TODO(要裏取り):FM 100-2-3 の連隊の防空中隊・師団の高射連隊)
# 1962年:師団の高射砲大隊(S-60 の中隊3 × 6門)と、戦車連隊の防空中隊(ZSU-57-2 4・ZPU-4 4)
toe("su62-aa-bn-s60", "高射砲大隊(S-60・ソ連1962)", "aa_battalion", [
    el("大隊本部", 1, 40, [("su62-akm", 30), ("sucw-truck", 6)], "大隊本部"),
    el("高射砲中隊(57mm)", 3, 70, [("su62-akm", 50), ("su62-s60", 6), ("sucw-truck", 8)], "中隊"),
])
toe("su62-aa-bty", "連隊の防空中隊(ZSU-57-2・ZPU-4・ソ連1962)", "aa_battalion", [
    el("中隊本部", 1, 15, [("su62-akm", 12), ("sucw-truck", 2)], "中隊本部"),
    el("自走高射機関砲小隊", 1, 30, [("su62-akm", 10), ("su62-zsu57", 4)], "中隊"),
    el("高射機関銃小隊", 1, 30, [("su62-akm", 20), ("sucw-zpu4", 4), ("sucw-truck", 4)], "中隊"),
], echelon="company")
# 1980年:連隊の防空中隊(ZSU-23-4 4・SA-9 4。中:よく引かれる形=低)と、師団の高射の誘導弾連隊(SA-6 の中隊5 × 4。オサの師団もある)
toe("su80-aa-bty", "連隊の防空中隊(ZSU-23-4・SA-9・ソ連1980)", "aa_battalion", [
    el("中隊本部", 1, 15, [("su80-ak74", 12), ("sucw-truck", 2)], "中隊本部"),
    el("シルカ小隊", 1, 20, [("su80-ak74", 8), ("sucw-zsu234", 4)], "中隊"),
    el("ストレラ1小隊", 1, 20, [("su80-ak74", 8), ("su80-sa9", 4)], "中隊"),
], echelon="company")
for tid, name, launcher in [("su80-sam-regt-sa6", "高射誘導弾連隊(SA-6・ソ連1980)", "su80-sa6"), ("su80-sam-regt-sa8", "高射誘導弾連隊(SA-8・ソ連1980)", "su80-sa8")]:
    toe(tid, name, "aa_battalion", [
        el("連隊本部・電探", 1, 120, [("su80-ak74", 90), ("sucw-truck", 15)], "連隊本部"),
        el("誘導弾中隊", 5, 60, [("su80-ak74", 40), (launcher, 4), ("sucw-truck", 6)], "中隊"),
    ], echelon="regiment")
for t in list(S.T):
    if "art" not in t and "aa-" not in t and "sam-" not in t and "mi24" not in t:
        S.support(t, trains="motor")

# ---- 攻撃ヘリコプター(CW3b)。1962年のソ連軍には攻撃ヘリコプターはない(Mi-24 は 1972年〜)。
# Mi-24D(1973年〜):9M17P ファランガ(AT-2 スワッター)4発・57mm S-5 ロケット(UB-32 4基)・12.7mm ヤーク B(中:Wikipedia『Mil Mi-24』)。
# 兵8人を乗せられる。巡航 約270km/h(中:調査メモの2.5)、行動半径 160km は仮置き。スワッターの貫通 約500mm は TODO(要裏取り)。
# 機体に装甲があるので耐久はコブラより多い 3.0(仮置き)
air_weapon(S, "su80-mi24-swatter", "9M17P ファランガ 4発(Mi-24D、1機分)", 2.5, 0.2, 1.2, max_m=3500, pen=500, heat=True, suppression=0.35)
air_weapon(S, "su80-mi24-s5", "57mm S-5 ロケット(Mi-24D、1機分)", 5.0, 0.8, 0.15, suppression=1.0)
air_weapon(S, "su80-mi24-yakb", "12.7mm ヤーク B(Mi-24D、1機分)", 1.2, 1.0, 0.05, max_m=1500, suppression=0.8)
helicopter(S, "su80-mi24d", "攻撃ヘリコプター Mi-24D ハインド(1機)", "attackHelicopter", [("su80-mi24-swatter", 1), ("su80-mi24-s5", 1), ("su80-mi24-yakb", 1)], 270, 160, 3.0, "su",
           "装甲した胴と兵室を持つ大きな攻撃ヘリコプター。ロケットで地上を叩き、スワッターで戦車を撃つ。巡航・行動半径・耐久は仮置き")

# ---- 1980年の固定翼(CW5。docs/research/cold-war.md の10)。在独ソ連軍の第16航空軍。数値はみな仮置き TODO(要裏取り)
# Su-17M3(戦闘爆撃機):爆弾・S-8 ロケット・30mm(中:Wikipedia『Sukhoi Su-17』)
air_weapon(S, "su80-su17-bombs", "爆弾・S-8 ロケット(Su-17M3、1機分)", 9.0, 1.0, 0.45, suppression=1.1)
air_weapon(S, "su80-nr30", "30mm NR-30(1機分)", 1.5, 1.0, 0.1, suppression=0.8)
S.W["su80-nr30"]["antiAir"] = 1.5
aircraft(S, "su80-su17m3", "戦闘爆撃機 Su-17M3(1機)", "fighterBomber", [("su80-su17-bombs", 1), ("su80-nr30", 1)], 850, 400, 2.8, "su",
         "可変翼の戦闘爆撃機。前線の後ろの陣地と縦隊を叩く。数値は仮置き")
# MiG-27(戦闘爆撃機。1975年〜):爆弾・Kh-23・30mm 6銃身(中:Wikipedia『Mikoyan MiG-27』)
air_weapon(S, "su80-mig27-bombs", "爆弾・Kh-23・30mm GSh-6-30(MiG-27、1機分)", 9.5, 1.0, 0.5, suppression=1.1)
aircraft(S, "su80-mig27", "戦闘爆撃機 MiG-27(1機)", "fighterBomber", [("su80-mig27-bombs", 1), ("su80-nr30", 1)], 850, 350, 2.8, "su",
         "MiG-23 から作った対地の型。数値は仮置き")
# MiG-23M(戦闘機):R-23・R-60(中:Wikipedia『Mikoyan-Gurevich MiG-23』)
air_weapon(S, "su80-mig23-aam", "R-23・R-60 と 23mm(MiG-23M、1機分)", 1.5, 1.0, 0.05, suppression=0.8)
S.W["su80-mig23-aam"]["antiAir"] = 4.5
aircraft(S, "su80-mig23m", "戦闘機 MiG-23M(1機)", "fighter", [("su80-mig23-aam", 1)], 900, 450, 2.3, "su", "可変翼の前線戦闘機。数値は仮置き")
# MiG-21R(偵察機。TODO(要裏取り):1980年の在独の偵察機の機種=MiG-21R か MiG-25RB か Su-17M3R か)
aircraft(S, "su80-mig21r", "偵察機 MiG-21R(1機)", "recon", [], 850, 400, 2.0, "su", "偵察型の MiG-21。機種は TODO(要裏取り)", vision_m=20000)
# ---- 1962年の固定翼(CW5。docs/research/cold-war.md の11)。在独ソ連軍の第24航空軍(TODO(要裏取り):1962年の名前と機種の割り当て)。数値はみな仮置き
# MiG-17F(戦闘爆撃に使った旧い戦闘機):爆弾・ロケット・37mm と 23mm(中:Wikipedia『Mikoyan-Gurevich MiG-17』)
air_weapon(S, "su62-mig17-bombs", "爆弾・S-5 ロケット(MiG-17F、1機分)", 4.0, 1.0, 0.3, suppression=1.0)
air_weapon(S, "su62-n37", "37mm N-37・23mm NR-23(1機分)", 1.5, 1.0, 0.1, suppression=0.8)
S.W["su62-n37"]["antiAir"] = 1.5
aircraft(S, "su62-mig17f", "戦闘爆撃機 MiG-17F(1機)", "fighterBomber", [("su62-mig17-bombs", 1), ("su62-n37", 1)], 750, 300, 1.8, "su",
         "朝鮮戦争の MiG-15 を改めた戦闘機を、1962年には地上の攻撃に回した。積める爆弾は少ない。数値は仮置き")
# Su-7B(戦闘爆撃機。1961年〜):爆弾・ロケット・30mm(中:Wikipedia『Sukhoi Su-7』)
air_weapon(S, "su62-su7-bombs", "爆弾・S-5 ロケット(Su-7B、1機分)", 7.0, 1.0, 0.35, suppression=1.1)
aircraft(S, "su62-su7b", "戦闘爆撃機 Su-7B(1機)", "fighterBomber", [("su62-su7-bombs", 1), ("su80-nr30", 1)], 850, 300, 2.3, "su",
         "低く速く飛ぶ戦闘爆撃機。航続が短い。数値は仮置き")
# MiG-21F-13(戦闘機):R-3S(K-13)2発と 30mm 1門(中:Wikipedia『Mikoyan-Gurevich MiG-21』)
air_weapon(S, "su62-mig21-aam", "R-3S 誘導弾と 30mm(MiG-21F-13、1機分)", 1.2, 1.0, 0.05, suppression=0.8)
S.W["su62-mig21-aam"]["antiAir"] = 3.0
aircraft(S, "su62-mig21f13", "戦闘機 MiG-21F-13(1機)", "fighter", [("su62-mig21-aam", 1)], 850, 350, 1.8, "su", "軽く身軽な前線戦闘機。数値は仮置き")
# Il-28R(偵察機。TODO(要裏取り):1962年の在独の偵察機の機種=Il-28R か Yak-27R か MiG-15bisR か)
aircraft(S, "su62-il28r", "偵察機 Il-28R(1機)", "recon", [], 700, 600, 2.5, "su", "写真偵察型の Il-28 ジェット爆撃機。機種は TODO(要裏取り)", vision_m=18000)
for t in S.T.values():
    t["nation"] = "su"
S.write(
    "架空の米ソ大戦(1962年・1980年)のソ連軍の武器と装備品(ユーザー判断 2026-12、CW4)。ルールパック cold-war と使う。根拠と信頼度は docs/research/cold-war.md の6、"
    "装甲・貫通力・火器の数の多くは仮置きで TODO(要裏取り)。作り直しは tools/packs/build_cold_war.py",
    "架空の米ソ大戦のソ連軍の実数の編制表(1962年・1980年)。火器の数の多くは仮置き。作り直しは tools/packs/build_cold_war.py",
    "cw-su",
)
