#!/usr/bin/env python3
"""
架空の米ソ大戦(1980年)の艦級と海の航空隊の武器と編制表を作る(CW6d。docs/research/cold-war.md の12)。

    python3 tools/packs/build_cold_war_naval.py

出力: data/weapons/cw-naval.json・data/toe/cw-naval.json
使い方:シナリオの packs に ["ww1-korea-generic", "naval-generic", "cw-naval"] と重ねる(艦の対空機銃 naval_aa・旋回機銃 gunner_mg は naval-generic のもの)。
ルールパックは cold-war(naval.missiles・naval.damage・naval.fireControl がある)。

ID は us80- と su80-(陸の cw-us・cw-su と重ならない名前)。
数値はすべて仮置き。排水量・速力・兵装の数は一般に知られた値の概数、誘導弾の諸元は調査メモの 12.1 の表、
誘導弾への備え(届く距離・1分に撃てる数・撃墜の見込み)と耐久はゲームの目安。
TODO(要裏取り):出典候補は Friedman『U.S. Destroyers』『U.S. Cruisers』『U.S. Aircraft Carriers』『World Naval Weapons Systems』、
Polmar『Guide to the Soviet Navy』(1983年版)、『Jane's Fighting Ships 1980-81』、NavWeaps の各砲・誘導弾の頁。
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
KN = 30.87  # 1ノット(m/分)
TOD = "TODO(要裏取り)"


def w(name, bands, armored=0.5, aa=0.0, ammo=0.0001, suppression=0.5, **extra):
    d = {"name": name, "bands": [{"maxRangeM": r, "power": p} for r, p in bands], "effectiveness": {"soft": 1.0, "armored": armored}, "indirect": False, "ammoPerMin": ammo, "suppression": suppression, "antiAir": aa}
    d.update(extra)
    return d


def gun(rof, kg, belt, deck):
    return {
        "rofPerMin": rof,
        "shellKg": kg,
        "beltPenetration": [{"rangeM": int(r * 1000), "mm": mm} for r, mm in belt],
        "deckPenetration": [{"rangeM": int(r * 1000), "mm": mm} for r, mm in deck],
    }


def missile(name, range_km, mach, warhead_kg, seeker_km, sea_skimming, reliability=0.9, pen=0):
    """対艦誘導弾(武器の missile)。速さはマッハ × 330m/s の概数。直接射撃には使わない(bands は形だけ)"""
    return w(name, [(1, 0)], armored=0.0, ammo=0.0, missile={
        "rangeM": int(range_km * 1000), "speedMps": round(mach * 330), "warheadKg": warhead_kg, "penMm": pen,
        "seekerRangeM": int(seeker_km * 1000), "seaSkimming": sea_skimming, "reliability": reliability,
    })


WEAPONS = {
    # ---- 艦砲(1門)。現代の艦に装甲はほぼないので、貫通は小さな概数 ----
    "us80-5in54": w("5in/54 砲 Mk42・Mk45(1門)", [(5000, 10), (15000, 7), (23000, 3)], aa=1.5, naval=gun(20, 31.8, [(5, 60), (10, 40), (15, 25)], [(5, 10), (10, 20), (15, 30)])),
    "us80-76mm": w("76mm/62 砲 Mk75(1門)", [(5000, 5), (12000, 3), (16000, 1)], aa=1.2, naval=gun(40, 6.3, [(5, 25), (10, 15)], [(5, 5), (10, 10)])),
    "su80-76mm": w("76mm/59 砲 AK-726(1門)", [(5000, 5), (12000, 3), (15000, 1)], aa=1.2, naval=gun(45, 5.9, [(5, 25), (10, 15)], [(5, 5), (10, 10)])),
    "su80-57mm": w("57mm/75 砲 AK-725(1門)", [(4000, 3), (8000, 1.5), (12000, 0.5)], aa=1.5, naval=gun(100, 2.8, [(3, 15), (6, 8)], [(3, 3), (6, 5)])),
    # ---- 対艦誘導弾(調査メモの 12.1。射程・速さ・弾頭は公開の概数、シーカーの届く距離・信頼性は仮置き)----
    "us80-harpoon": missile("対艦誘導弾 RGM-84A ハープーン", 110, 0.75, 221, 20, True, reliability=0.9),
    "us80-harpoon-air": missile("空対艦誘導弾 AGM-84A ハープーン", 120, 0.75, 221, 20, True, reliability=0.9),
    "su80-p15m": missile("対艦誘導弾 P-15M テルミート(SS-N-2C スティクス)", 80, 0.9, 513, 15, False, reliability=0.85),
    "su80-p120": missile("対艦誘導弾 P-120 マラヒート(SS-N-9 サイレン)", 120, 0.9, 500, 20, True, reliability=0.85),
    "su80-p35": missile("対艦誘導弾 P-35(SS-N-3B シャドック)", 300, 1.4, 800, 25, False, reliability=0.8),
    "su80-ksr5": missile("空対艦誘導弾 KSR-5(AS-6 キングフィッシュ)", 300, 3.0, 850, 30, False, reliability=0.8, pen=200),
    "su80-kh22": missile("空対艦誘導弾 Kh-22(AS-4 キッチン)", 400, 3.5, 960, 30, False, reliability=0.8, pen=300),
    # ---- 艦の対空誘導弾・近接防御(航空隊への対空の力。誘導弾への備えは編制表の ship.missileDefense)----
    "us80-sm1": w("艦対空誘導弾 SM-1・テリア(1基)", [(1, 0)], armored=0.0, aa=6.0, antiAirAltitude="both", antiAirRadiusM=40000),
    "us80-seasparrow": w("個艦防空誘導弾 シースパロー(1基)", [(1, 0)], armored=0.0, aa=3.0, antiAirAltitude="both", antiAirRadiusM=14000),
    "su80-san1": w("艦対空誘導弾 M-1 ヴォルナ(SA-N-1)(1基)", [(1, 0)], armored=0.0, aa=4.5, antiAirAltitude="both", antiAirRadiusM=22000),
    "su80-san4": w("個艦防空誘導弾 オサ-M(SA-N-4)(1基)", [(1, 0)], armored=0.0, aa=3.0, antiAirAltitude="both", antiAirRadiusM=12000),
    # ---- 艦上機・陸上の攻撃機の武器(1機分)----
    "us80-f14-aim": w("F-14A のミサイル(AIM-54・AIM-7・AIM-9)と機関砲(1機分)", [(500, 0.5)], armored=0.05, aa=6.0, ammo=0.0),
    "us80-a7e-bombs": w("A-7E の爆弾(Mk 83 4発・1機分)", [(500, 120)], armored=0.6, aa=0.5, ammo=0.0, airOrdnance={"kind": "bomb", "kg": 454, "deckPenetrationMm": 40}),
    "us80-a6e-bombs": w("A-6E の爆弾(Mk 83 8発・1機分)", [(500, 200)], armored=0.6, aa=0.0, ammo=0.0, airOrdnance={"kind": "bomb", "kg": 454, "deckPenetrationMm": 40}),
    "su80-tail-gun": w("爆撃機の尾部機関砲(1機分)", [(500, 0.1)], armored=0.02, aa=0.8, ammo=0.0),
}

SUPPLY = {"ammoCapacityT": 60, "fuelCapacityT": 600, "fuelPerKmT": 0.3}


def b(weapon, guns, bow=None, beam=None, stern=None):
    """砲・発射機の群れ。誘導弾は向きによらず撃つので、省略すれば全方位"""
    return {"weapon": weapon, "guns": guns, "bow": guns if bow is None else bow, "beam": guns if beam is None else beam, "stern": guns if stern is None else stern}


def area(name, range_km, per_min, pk):
    return {"name": name, "kind": "area", "rangeM": int(range_km * 1000), "perMin": per_min, "pk": pk}


def point(name, range_km, per_min, pk):
    return {"name": name, "kind": "point", "rangeM": int(range_km * 1000), "perMin": per_min, "pk": pk}


def ship(name, type_, disp, kn, batteries, defence, aa=1, sams=(), reloads=0, chaff=True, carrier=False, radar=35000, abbr=None, note=None, nation="us"):
    hp = round(60 * (disp / 1000) ** 0.85)
    weapons = [{"weapon": x["weapon"], "count": x["guns"]} for x in batteries] + [{"weapon": s, "count": n} for s, n in sams] + [{"weapon": "naval_aa", "count": 1} for _ in range(aa)]
    t = {
        "name": name,
        "branch": "naval",
        "armorRatio": 0.1,
        "frontageM": 0,
        "naval": True,
        "speedMpm": round(kn * KN),
        "supply": SUPPLY,
        "elements": [{"name": name, "count": 1, "hitPoints": hp, "weapons": weapons}],
        "ship": {"type": type_, "displacementT": disp, "beltMm": 0, "deckMm": 0, "turretMm": 0, "batteries": batteries, "missileDefense": defence, "chaff": chaff},
        "symbol": {"modifiers": []},
        "radarRangeM": radar,
        "fireControlRadar": {"rangeM": 20000},
        "nation": nation,
        "notes": note or TOD,
    }
    if reloads:
        t["ship"]["missileReloads"] = reloads
    if carrier:
        t["carrier"] = True
    if abbr:
        t["ship"]["abbr"] = abbr
    return t


# 誘導弾への備えの目安(仮置き):区域防空の SM-1 は 1分に2発(Mk10・Mk13 の発射機の速さの概数)で撃墜の見込み 0.5、
# 個艦防空のシースパロー・SA-N-4 は 0.4、近接防御の機関砲(ファランクス・AK-630)は 1.5km で 0.3。
TOES = {
    # ---- 米第6艦隊(1980年)----
    "us80-cvn-nimitz": ship("ニミッツ級原子力空母", "carrier", 91400, 31.5, [], [point("シースパロー", 14, 2, 0.4), point("ファランクス", 1.5, 2, 0.3)],
        aa=6, sams=[("us80-seasparrow", 3)], carrier=True, radar=40000,
        note=f"ファランクスは1980年から順に積まれた。{TOD}"),
    "us80-cg-belknap": ship("ベルナップ級ミサイル巡洋艦", "light_cruiser", 7900, 32.5, [b("us80-5in54", 1, 1, 1, 1)],
        [area("テリア・SM-1ER", 60, 2, 0.5), point("ファランクス", 1.5, 2, 0.3)], aa=2, sams=[("us80-sm1", 2)], radar=40000, abbr="CG",
        note=f"ハープーンは1980年代の初めに後付け(ここでは載せない)。{TOD}"),
    "us80-ddg-adams": ship("チャールズ・F・アダムズ級ミサイル駆逐艦", "destroyer", 4500, 33.0, [b("us80-5in54", 2, 1, 2, 1), b("us80-harpoon", 4)],
        [area("ターター・SM-1MR", 35, 1, 0.5)], aa=1, sams=[("us80-sm1", 1)], reloads=0, abbr="DDG",
        note=f"Mk13・Mk11 の発射機から SM-1 とハープーンを撃つ(ハープーンを積んだ艦の数・時期は {TOD})"),
    "us80-dd-spruance": ship("スプルーアンス級駆逐艦", "destroyer", 7800, 32.5, [b("us80-5in54", 2, 1, 2, 1)],
        [point("シースパロー", 14, 2, 0.4)], aa=2, sams=[("us80-seasparrow", 1)],
        note=f"ハープーン・ファランクスは1980年ごろから順に後付け(ここでは載せない)。{TOD}"),
    "us80-ffg-perry": ship("オリバー・ハザード・ペリー級ミサイルフリゲート", "escort", 4100, 29.0, [b("us80-76mm", 1, 1, 1, 1), b("us80-harpoon", 4)],
        [area("SM-1MR", 35, 1, 0.5), point("ファランクス", 1.5, 2, 0.3)], aa=1, sams=[("us80-sm1", 1)], abbr="FFG",
        note=f"1980年はまだ数隻。Mk13 の発射機の弾庫は SM-1 36・ハープーン 4。{TOD}"),
    "us80-ff-knox": ship("ノックス級フリゲート", "escort", 4200, 27.0, [b("us80-5in54", 1, 1, 0, 1), b("us80-harpoon", 2)],
        [point("シースパロー(BPDMS)", 10, 1, 0.35)], aa=1, sams=[("us80-seasparrow", 1)], abbr="FF",
        note=f"アスロックの発射機からハープーンを撃つ(弾の数は {TOD})"),
    # ---- ソ連の第5作戦戦隊(地中海。1980年)----
    "su80-cg-kynda": ship("キンダ級ミサイル巡洋艦(58型)", "light_cruiser", 5500, 34.0, [b("su80-76mm", 4, 2, 4, 2), b("su80-p35", 8)],
        [area("SA-N-1", 22, 1, 0.4), point("AK-630", 1.5, 1, 0.25)], aa=1, sams=[("su80-san1", 1)], reloads=1, radar=35000, abbr="CG", nation="su",
        note=f"P-35 の4連装発射機2基と予備8発(水平線の向こうの目標は Tu-95RTs・ヘリコプターの誘導)。AK-630 は後の改装({TOD})"),
    "su80-cg-kresta1": ship("クレスタ I 級ミサイル巡洋艦(1134型)", "light_cruiser", 7500, 34.0, [b("su80-57mm", 4, 2, 4, 2), b("su80-p35", 4)],
        [area("SA-N-1", 22, 2, 0.4)], aa=1, sams=[("su80-san1", 2)], radar=35000, abbr="CG", nation="su", note=TOD),
    "su80-ddg-kashin": ship("カシン級大型対潜艦(61型)", "destroyer", 4500, 35.0, [b("su80-76mm", 4, 2, 4, 2)],
        [area("SA-N-1", 22, 2, 0.4)], aa=1, sams=[("su80-san1", 2)], radar=30000, abbr="DDG", nation="su",
        note=f"改装した61M型は P-15M を4発積む(ここでは載せない)。{TOD}"),
    "su80-ff-krivak": ship("クリヴァク I 級警備艦(1135型)", "escort", 3600, 32.0, [b("su80-76mm", 4, 2, 4, 2)],
        [point("SA-N-4", 12, 1, 0.4)], aa=1, sams=[("su80-san4", 2)], radar=25000, abbr="FFG", nation="su",
        note=f"前の4連装の発射機は対潜の URPK-4(対艦には使わない)。{TOD}"),
    "su80-pg-nanuchka": ship("ナヌチカ級小型ロケット艦(1234型)", "escort", 670, 35.0, [b("su80-57mm", 2, 2, 2, 2), b("su80-p120", 6)],
        [point("SA-N-4", 12, 1, 0.35)], aa=0, sams=[("su80-san4", 1)], chaff=False, radar=20000, abbr="PG", nation="su", note=TOD),
    "su80-pgg-osa2": ship("オーサ II 級ミサイル艇(205型)", "escort", 245, 40.0, [b("su80-p15m", 4)],
        [point("AK-230", 1.0, 1, 0.15)], aa=1, chaff=False, radar=15000, abbr="PTG", nation="su",
        note=f"P-15M 4発。ソ連の地中海の戦隊には付いていない(シリア・リビアの海軍の艦。{TOD})"),
}


# 対空の捜索電探の探知距離(km)。SPS-48・SPS-49・MR-310 などの概数(大きな機を高い所で)。TODO(要裏取り):Friedman『Naval Radar』
AIR_RADAR_KM = {"us80-cvn-nimitz": 350, "us80-cg-belknap": 350, "us80-ddg-adams": 250, "us80-dd-spruance": 200, "us80-ffg-perry": 250, "us80-ff-knox": 150,
                "su80-cg-kynda": 200, "su80-cg-kresta1": 250, "su80-ddg-kashin": 200, "su80-ff-krivak": 120, "su80-pg-nanuchka": 60, "su80-pgg-osa2": 40}
for k, km in AIR_RADAR_KM.items():
    TOES[k]["airSearchRadarM"] = km * 1000


def air_group(tid, name, role, n, weapons, speed_kmh, radius_km, hp, nation, vision_m=None):
    a = {"role": role, "speedMpm": round(speed_kmh * 1000 / 60), "radiusM": int(radius_km * 1000)}
    if vision_m:
        a["visionM"] = vision_m
    TOES[tid] = {
        "name": name, "branch": "air_group", "armorRatio": 0, "frontageM": 0,
        "supply": {"ammoCapacityT": 1, "fuelCapacityT": 0, "fuelPerKmT": 0},
        "air": a,
        "elements": [{"name": "機", "count": n, "hitPoints": hp, "weapons": [{"weapon": wid, "count": c} for wid, c in weapons]}],
        "symbol": {"echelon": "company", "modifiers": []},
        "nation": nation,
        "notes": TOD,
    }


# 速さは巡航(km/時)、行動半径(km)は兵装を積んだ概数。ミサイル爆撃機の見つける距離(vision_m)は機首の捜索電探で大きな艦を捉える距離の概数。TODO(要裏取り)
air_group("us80-f14a-12", "F-14A 戦闘機隊(12機)", "fighter", 12, [("us80-f14-aim", 1)], 900, 800, 3.0, "us")
air_group("us80-a7e-12", "A-7E 攻撃機隊(12機)", "strike", 12, [("us80-a7e-bombs", 1), ("gunner_mg", 1)], 850, 800, 3.0, "us")
air_group("us80-a6e-10", "A-6E 攻撃機隊(10機。ハープーン)", "strike", 10, [("us80-harpoon-air", 2), ("gunner_mg", 1)], 780, 900, 3.5, "us")
air_group("us80-e2c-4", "E-2C 早期警戒機(4機)", "scout", 4, [("gunner_mg", 1)], 500, 300, 2.5, "us", vision_m=250000)
TOES["us80-e2c-4"]["airSearchRadarM"] = 400000  # APS-125 の対空の探知の概数。TODO(要裏取り)
air_group("us80-p3c-2", "P-3C 哨戒機(2機。シゴネラ)", "scout", 2, [("gunner_mg", 1)], 600, 2500, 3.0, "us", vision_m=150000)
air_group("su80-tu16k-10", "Tu-16K-26 ミサイル爆撃機隊(10機)", "strike", 10, [("su80-ksr5", 1), ("su80-tail-gun", 1)], 800, 2000, 5.0, "su", vision_m=200000)
air_group("su80-tu22m2-10", "Tu-22M2 ミサイル爆撃機隊(10機)", "strike", 10, [("su80-kh22", 1), ("su80-tail-gun", 1)], 900, 2200, 5.5, "su", vision_m=250000)
air_group("su80-tu95rts-2", "Tu-95RTs 洋上偵察機(2機。目標の指示)", "scout", 2, [("su80-tail-gun", 1)], 700, 4000, 6.0, "su", vision_m=250000)

# 電子妨害・空中給油(AIR3。docs/air-missions.md の12)。1980年の空母航空団は EA-6B 4機・KA-6D 4機ほど(TODO(要裏取り))。妨害の強さ・届く距離は仮置き
air_group("us80-ea6b-4", "EA-6B 電子妨害機(4機)", "scout", 4, [("gunner_mg", 1)], 780, 800, 3.5, "us")
TOES["us80-ea6b-4"]["air"]["jammer"] = {"radiusM": 80000, "multiplier": 0.5}
air_group("us80-ka6d-4", "KA-6D 空中給油機(4機)", "scout", 4, [("gunner_mg", 1)], 780, 900, 3.5, "us")
TOES["us80-ka6d-4"]["air"]["tanker"] = {"radiusM": 40000}
air_group("su80-tu16p-2", "Tu-16P 電子妨害機(2機。ミサイル爆撃機隊の付き添い)", "scout", 2, [("su80-tail-gun", 1)], 800, 2000, 5.0, "su")
TOES["su80-tu16p-2"]["air"]["jammer"] = {"radiusM": 60000, "multiplier": 0.6}

TOES["us80-a6e-10"]["notes"] = f"ハープーンを A-6E が撃てるようになった時期は1980年代の初め({TOD})。1機2発は仮置き"

weapons = {"id": "cw-naval", "notes": "架空の米ソ大戦(1980年)の艦砲・対艦誘導弾・艦対空誘導弾・海の航空隊の武器。naval-generic の後ろに重ねる。数値は仮置き(tools/packs/build_cold_war_naval.py)。", "weapons": WEAPONS}
# 急降下爆撃の装備(ダイブブレーキ・急降下に耐える機体・降下の照準器。ジェットはスピードブレーキと降下の投弾)のある攻撃機(ユーザー判断 2026-12)。
# 攻撃機は書かなければ急降下爆撃に出せない(双発でも装備があれば出せる。例:銀河・Ju 88)
for _k, _t in TOES.items():
    if _k.startswith(("us80-a7e-", "us80-a6e-")):
        _t["air"]["diveCapable"] = True
toe = {"id": "cw-naval", "notes": "架空の米ソ大戦(1980年)の米第6艦隊・ソ連の第5作戦戦隊の艦級と、艦上機・陸上の攻撃機。naval-generic の後ろに重ねる。数値は仮置き(tools/packs/build_cold_war_naval.py)。", "toes": TOES}
(ROOT / "data/weapons/cw-naval.json").write_text(json.dumps(weapons, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
(ROOT / "data/toe/cw-naval.json").write_text(json.dumps(toe, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"wrote data/weapons/cw-naval.json, data/toe/cw-naval.json ({len(WEAPONS)} weapons, {len(TOES)} toes)")
