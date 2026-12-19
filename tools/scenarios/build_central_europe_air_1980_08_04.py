#!/usr/bin/env python3
"""
中部ヨーロッパの航空戦 1980年8月4日(2人用 v0・架空の戦い)のシナリオファイルを作る(BVR3。docs/research/bvr.md の4.2)。

    python3 tools/scenarios/build_central_europe_air_1980_08_04.py

出力: data/scenarios/central-europe-air-1980-08-04.json

ユーザー判断(2026-12):1980年代の航空戦の主戦場は視程外(BVR)。広い航空の地図を、海戦の盤上の航空隊の仕組みで動かす。
架空の米ソ大戦(核なし・指揮官はすべて架空)のフルダ峡谷 1980(8月4日に戦争が始まった)と同じ日の、空の戦い。
ワルシャワ条約機構の空軍は開戦の朝の航空作戦(NATO の飛行場・防空の陣地を叩いて制空を取る)に出て、
NATO は開戦の日を防空に当て、F-15・F-4E と E-3A、ホークの帯とナイキで迎え撃つ。陸の部隊は出さない(飛行場・電探・地対空誘導弾の陣地は動かない施設)。

地図は概略(4km のセルで 480km × 320km。西が NATO、東がワルシャワ条約機構、真ん中の南北の線が国境)。
飛行場・陣地の位置・機数・練度はすべて仮置きで、実在の飛行場の名前は場所の目安だけ(1980年にどの部隊がいたかは裏取りしていない)。
TODO(要裏取り):出典候補は 1980年ごろの第4連合戦術空軍(4ATAF)・第16航空軍の配置(『Jane's』・Zaloga『The Soviet Air Force in Germany』)、
NATO のホーク・ナイキの帯(米陸軍 第32防空コマンド)、Higby「Promise and Reality」(2005)。
"""

import json
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from historical_commanders import apply as apply_historical_commanders  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/central-europe-air-1980-08-04.json"
CELL = 4000
KM = 1000
COLS, ROWS = 120, 80
W, H = COLS * CELL, ROWS * CELL


def border_x(y):
    """国境(南北に少し曲がる線)の x"""
    return 240 * KM + 12 * KM * math.sin(y / (70 * KM))


def cell(x, y):
    # 森と丘(見た目だけ。航空戦には効かない)
    if math.sin(x / (37 * KM)) * math.cos(y / (29 * KM)) + 0.5 * math.sin((x + y) / (53 * KM)) > 1.05:
        return "f"
    if math.cos(x / (61 * KM)) * math.sin(y / (43 * KM)) > 0.9:
        return "h"
    return "."


rows = []
for r in range(ROWS):
    y = (ROWS - 1 - r) * CELL + CELL / 2
    rows.append("".join(cell(c * CELL + CELL / 2, y) for c in range(COLS)))

units = []


def put(uid, side, toe, xy_km, name, entrench=0, training=None, facing=None):
    d = {
        "id": uid, "side": side, "toe": toe, "x": int(xy_km[0] * KM), "y": int(xy_km[1] * KM),
        "facing": facing if facing is not None else (90 if side == "nato" else 270),
        "formation": "deployed", "stance": "defense", "entrenchment": entrench, "name": name,
    }
    if training:
        d["training"] = training
    units.append(d)
    return uid


def air(uid, side, toe, name, base, training=None):
    b = next(u for u in units if u["id"] == base)
    d = {"id": uid, "side": side, "toe": toe, "facing": b["facing"], "name": name, "air": {"baseId": base}, "x": b["x"], "y": b["y"]}
    if training:
        d["training"] = training
    units.append(d)
    return uid


# ---- NATO(西)。飛行場の名前は場所の目安。TODO(要裏取り):1980年8月の各飛行場の部隊 ----
ab1 = put("nato-ab1", "nato", "cwa-us-airbase", (40, 180), "飛行場(ビットブルクのあたり)")
ab2 = put("nato-ab2", "nato", "cwa-us-airbase", (60, 100), "飛行場(シュパングダーレムのあたり)")
ab3 = put("nato-ab3", "nato", "cwa-us-airbase", (95, 245), "飛行場(ハーンのあたり)")
crc = put("nato-crc", "nato", "cwa-us-crc", (120, 165), "管制報告所")
hawks = [put(f"nato-hawk{i + 1}", "nato", "cwa-us-hawk-bty", (border_x(y * KM) / KM - 55, y), f"改良ホークの中隊({i + 1})", entrench=2) for i, y in enumerate([45, 105, 165, 225, 280])]
nikes = [put(f"nato-nike{i + 1}", "nato", "cwa-us-nike-bty", (140, y), f"ナイキ・ハーキュリーズの中隊({i + 1})", entrench=2) for i, y in enumerate([110, 230])]
f15 = [air(f"nato-f15-{i}", "nato", "cwa-us-f15a-12", f"F-15A 戦闘飛行隊({i})", ab1) for i in (1, 2)]
# NATO は開戦の日を防空に当てる(F-4E も防空の装備で上がる。対地の F-4E の編制表 cwa-us-f4e-12s はパックにあるが、この作戦では使わない)
f4d = [air(f"nato-f4d-{i}", "nato", "cwa-us-f4e-12", f"F-4E 戦闘飛行隊({i})", b) for i, b in ((1, ab2), (2, ab2), (3, ab3))]
e3 = [air("nato-e3a", "nato", "cwa-us-e3a-2", "E-3A 早期警戒管制機", ab1)]
rf4 = [air("nato-rf4c", "nato", "cwa-us-rf4c-4", "RF-4C 偵察飛行隊", ab3)]
# 支援の機(AIR3b)。TODO(要裏取り):1980年8月に欧州にいた F-4G の数(第52戦術戦闘航空団への配備の時期)と給油機の数。出典候補:USAFE の年史、Thornborough「F-4 Phantom II」
sup_nato = [air("nato-f4g", "nato", "cwa-us-f4g-8", "F-4G ワイルド・ウィーゼル飛行隊", ab2), air("nato-kc135", "nato", "cwa-us-kc135-2", "KC-135A 給油機", ab1)]

# ---- ワルシャワ条約機構(東)。TODO(要裏取り):1980年の第16航空軍の連隊と飛行場 ----
ba1 = put("wp-ab1", "wp", "cwa-su-airbase", (420, 90), "飛行場(北)")
ba2 = put("wp-ab2", "wp", "cwa-su-airbase", (440, 170), "飛行場(中)")
ba3 = put("wp-ab3", "wp", "cwa-su-airbase", (410, 250), "飛行場(南)")
ba4 = put("wp-ab4", "wp", "cwa-su-airbase", (460, 120), "飛行場(後方)")
gcis = [put(f"wp-gci{i + 1}", "wp", "cwa-su-gci", (330, y), f"地上の要撃管制の電探の基地({i + 1})") for i, y in enumerate([110, 225])]
sa6 = [put(f"wp-sa6-{i + 1}", "wp", "cwa-su-sa6-bty", (border_x(y * KM) / KM + 30, y), f"2K12 クーブの中隊({i + 1})", entrench=1) for i, y in enumerate([60, 130, 195, 260])]
sa3 = [put(f"wp-sa3-{i + 1}", "wp", "cwa-su-sa3-bn", xy, f"S-125 の大隊({i + 1})", entrench=2) for i, xy in enumerate([(395, 100), (390, 235)])]
sa2 = [put(f"wp-sa2-{i + 1}", "wp", "cwa-su-sa2-bn", xy, f"S-75 の大隊({i + 1})", entrench=2) for i, xy in enumerate([(365, 165), (440, 215)])]
mig23 = [air(f"wp-mig23-{i}", "wp", "cwa-su-mig23ml-12", f"MiG-23ML 戦闘機連隊の飛行隊({i})", b) for i, b in ((1, ba1), (2, ba1), (3, ba2))]
mig21 = [air(f"wp-mig21-{i}", "wp", "cwa-su-mig21bis-12", f"MiG-21bis 戦闘機連隊の飛行隊({i})", b) for i, b in ((1, ba2), (2, ba3))]
su17 = [air(f"wp-su17-{i}", "wp", "cwa-su-su17m3-12", f"Su-17M3 戦闘爆撃機連隊の飛行隊({i})", ba3) for i in (1, 2)]
mig27 = [air("wp-mig27-1", "wp", "cwa-su-mig27-12", "MiG-27 戦闘爆撃機連隊の飛行隊", ba4)]
su24 = [air("wp-su24-1", "wp", "cwa-su-su24-12", "Su-24 爆撃機連隊の飛行隊", ba4)]
mig21r = [air("wp-mig21r", "wp", "cwa-su-mig21r-4", "MiG-21R 偵察飛行隊", ba2)]
# 電子妨害の機(AIR3b)。TODO(要裏取り):1980年の在独ソ連軍の Yak-28PP の部隊と数。出典候補:Gordon「Yakovlev Yak-28」
sup_wp = [air("wp-yak28pp", "wp", "cwa-su-yak28pp-4", "Yak-28PP 電子妨害飛行隊", ba4)]

nato_sites = [ab1, ab2, ab3, crc] + hawks + nikes
wp_known = [ba1, ba2, ba3, ba4] + gcis + sa3 + sa2  # 平時から知られていた固定の施設(移動式のクーブは知られていない)

scenario = {
    "id": "central-europe-air-1980-08-04",
    "name": "中部ヨーロッパの航空戦 1980年8月4日(2人用 v0・架空の戦い)",
    "description": (
        "戦争の始まった朝、ワルシャワ条約機構の空軍は NATO の飛行場と防空の陣地を叩いて空を取りに来る。"
        "数で勝る MiG-23ML・MiG-21bis が Su-17M3・MiG-27・Su-24 を守り、NATO は E-3A の見下ろしの電探で低く来る攻撃機を捉え、"
        "F-15A のスパローで視程の外から撃ち、ホークの帯とナイキで迎え撃つ。飛行場は戦力6割を割ると発着できない。"
        "架空の戦い(核なし・指揮官は架空)。各陣営2つの指揮区分(NATO:F-15A と早期警戒機/F-4E とホークの帯、ワルシャワ条約機構:戦闘機と防空/攻撃機と飛行場)で、1対1でも2人で1つの陣営を受け持っても遊べる。"
    ),
    "notes": (
        "2人用 v0・架空の戦い(ユーザー判断 2026-12。BVR3)。地図は概略(4km のセルで 480km × 320km)。飛行場・陣地の位置・機数はすべて仮置き。"
        "根拠と AI 同士の結果は docs/research/bvr.md の4.2。作り直しは tools/scenarios/build_central_europe_air_1980_08_04.py。"
    ),
    "packs": {"rules": "cold-war", "branches": "ww1-korea", "weapons": ["ww1-korea-generic", "naval-generic", "cw-air"], "toe": ["ww1-korea-generic", "naval-generic", "cw-air"]},
    "sides": [{"id": "nato", "name": "北大西洋条約機構(NATO)", "nation": "us"}, {"id": "wp", "name": "ワルシャワ条約機構", "nation": "su"}],
    "time": {"turnSeconds": 1200, "stepSeconds": 60, "startHour": 5, "startDate": "1980-08-04"},
    "visibilityMultiplier": 1,
    "map": {
        "cellSizeM": CELL,
        "legend": {".": "plain", "f": "forest", "h": "hill"},
        "rows": rows,
        "places": [
            {"name": "西ドイツ", "x": 120 * KM, "y": 300 * KM},
            {"name": "東ドイツ", "x": 360 * KM, "y": 300 * KM},
            {"name": "国境", "x": int(border_x(20 * KM)), "y": 20 * KM},
        ],
    },
    "roads": {"nodes": {}, "edges": []},
    "rules": {
        # 05:00 から 17:00 まで(36ターン)
        "maxTurns": 36,
        "objectives": [],
        "victory": {
            "wp": {
                "urgency": 1,
                "conditions": [
                    {"id": "ab1", "type": "unitLoss", "unit": ab1, "minLoss": 0.35, "points": 2},
                    {"id": "ab2", "type": "unitLoss", "unit": ab2, "minLoss": 0.35, "points": 2},
                    {"id": "ab3", "type": "unitLoss", "unit": ab3, "minLoss": 0.35, "points": 2},
                    {"id": "nato-loss", "type": "enemyLoss", "min": 0.3, "points": 2},
                    {"id": "own", "type": "ownLoss", "max": 0.4, "points": 1},
                ],
                # NATO の飛行場を2つ閉じ(4)、NATO に3割の損害を与え(2)、自軍の損害を4割までに抑えれば決定的。飛行場を1つ閉じて損害を与えれば限定的
                "decisive": {"minPoints": 7, "requires": ["own"]},
                "limited": {"minPoints": 4},
            },
            "nato": {
                "conditions": [
                    {"id": "own", "type": "ownLoss", "max": 0.2, "points": 2},
                    {"id": "wp-loss", "type": "enemyLoss", "min": 0.25, "points": 3},
                ],
                # ワルシャワ条約機構に2割の損害を与えれば限定的(地上の施設は叩かないので、航空隊の4割ほど)、自軍の損害を2割までに抑えれば決定的
                "decisive": {"minPoints": 5, "requires": ["own", "wp-loss"]},
                "limited": {"minPoints": 3, "requires": ["wp-loss"]},
            },
        },
        "commandPoints": {},
        "weather": {"initial": "clear", "changeChancePerHour": 0.05, "minHoursBetweenChanges": 4, "improveChance": 0.6, "allowed": ["clear", "overcast"]},
        "air": {},
        "reinforcements": [],
        # 交戦規則:どちらも視程外で撃てる(電探の識別があれば)。NATO は E-3A と管制報告所、ワルシャワ条約機構は地上の要撃管制で識別する
        "airRoe": {"nato": "bvr", "wp": "bvr"},
        # 上空直衛は守る施設から 60km まで迎え撃ちに出て、持ち場は敵の来る向きへ 30km 前に出す(艦隊の外周の値のままでは、敵の地対空誘導弾の内まで深追いする)
        "airCap": {"pursuitM": 60000, "stationM": 30000},
        "knownAtStart": [{"side": "wp", "unitId": x} for x in nato_sites] + [{"side": "nato", "unitId": x} for x in wp_known],
    },
    "units": units,
    "depots": [],
    "formations": {
        "nato-4ataf": {"name": "第4連合戦術空軍", "side": "nato", "units": []},
        "nato-f15": {"name": "F-15A・早期警戒機と管制報告所・ナイキ", "side": "nato", "parent": "nato-4ataf", "units": f15 + e3 + [crc] + nikes + [ab1]},
        "nato-f4": {"name": "F-4E・偵察機と飛行場・ホークの帯", "side": "nato", "parent": "nato-4ataf", "units": f4d + rf4 + sup_nato + [ab2, ab3] + hawks},
        "wp-16va": {"name": "第16航空軍", "side": "wp", "units": []},
        "wp-def": {"name": "戦闘機連隊と防空", "side": "wp", "parent": "wp-16va", "units": mig23 + mig21 + gcis + sa6 + sa3 + sa2},
        "wp-off": {"name": "戦闘爆撃機・爆撃機と飛行場", "side": "wp", "parent": "wp-16va", "units": su17 + mig27 + su24 + mig21r + sup_wp + [ba1, ba2, ba3, ba4]},
    },
    "commands": [
        {"id": "nato-f15", "side": "nato", "name": "F-15A・早期警戒機と管制報告所・ナイキ", "formations": ["nato-f15"]},
        {"id": "nato-f4", "side": "nato", "name": "F-4E・偵察機と飛行場・ホークの帯", "formations": ["nato-f4"]},
        {"id": "wp-def", "side": "wp", "name": "戦闘機連隊と防空", "formations": ["wp-def"]},
        {"id": "wp-off", "side": "wp", "name": "戦闘爆撃機・爆撃機と飛行場", "formations": ["wp-off"]},
    ],
}
apply_historical_commanders(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"wrote {OUT.relative_to(ROOT)}({len(units)} 部隊)")
