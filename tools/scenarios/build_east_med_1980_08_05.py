#!/usr/bin/env python3
"""
東地中海 1980年8月5日(2人用 v0・架空の戦い)のシナリオファイルを作る(CW6f。docs/research/cold-war.md の12)。

    python3 tools/scenarios/build_east_med_1980_08_05.py

出力: data/scenarios/east-med-1980-08-05.json

ユーザー判断(2026-12):架空の米ソ大戦(核なし・指揮官はすべて架空)の海の作戦。舞台は東地中海、1980年。
米第6艦隊の空母戦闘群 対 ソ連の第5作戦戦隊(地中海戦隊)の水上の戦闘群と、黒海艦隊の海軍航空隊のミサイル爆撃機。
フルダ峡谷 1980(8月4日に戦争が始まった)の翌朝とする。

平時から互いの艦隊に張り付いていた触接艦(ソ連の「テイルテイル」)の習いを、始めの位置の知らせ(rules.knownAtStart)と、
米の空母のそばの触接艦(沈むまで位置を報せる)で表す。ソ連の対艦誘導弾 P-35 は水平線の向こうの目標を触接艦・偵察機の知らせで撃つ。

地図は概略(4km のセルで 480km × 320km。クレタ島・キプロス島・アフリカの海岸・レバントの海岸は形だけ)。
艦の顔ぶれは1980年ごろの両艦隊の典型(調査メモの 12.4)。艦名は付けず艦級だけ。位置・機数・練度はすべて仮置き。
TODO(要裏取り):出典候補は Polmar『Guide to the Soviet Navy』、Watson & Walton「Soviet Naval Presence in the Mediterranean」、
1973年の第6艦隊と第5作戦戦隊の対峙の記録(Bouchard『Command in Crisis』)。
"""

import json
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from historical_commanders import apply as apply_historical_commanders  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/east-med-1980-08-05.json"
CELL = 4000
KM = 1000
COLS, ROWS = 120, 80
W, H = COLS * CELL, ROWS * CELL


def land(x, y):
    # クレタ島(北西)・キプロス島(北東)・アフリカの海岸(南)・レバントの海岸(東)
    if ((x - 70 * KM) / (130 * KM)) ** 2 + ((y - 300 * KM) / (22 * KM)) ** 2 <= 1:
        return True
    if ((x - 420 * KM) / (55 * KM)) ** 2 + ((y - 280 * KM) / (22 * KM)) ** 2 <= 1:
        return True
    coast = 22 * KM + 10 * KM * math.sin(x / (90 * KM))
    if y < coast:
        return True
    return x > 470 * KM and y < 300 * KM


rows = []
for r in range(ROWS):
    y = (ROWS - 1 - r) * CELL + CELL / 2
    rows.append("".join("." if land(c * CELL + CELL / 2, y) else "~" for c in range(COLS)))


def polar(base, bearing_deg, dist_m):
    r = math.radians(bearing_deg)
    return (round(base[0] + math.sin(r) * dist_m), round(base[1] + math.cos(r) * dist_m))


def offmap(bearing_deg, dist_m, name):
    """地図の外の飛行場(地図の真ん中からの方位と距離)"""
    return {"name": name, "bearingDeg": bearing_deg, "distanceM": dist_m}


units = []


def ship(uid, side, toe, pos, facing, name, training=None):
    d = {"id": uid, "side": side, "toe": toe, "x": pos[0], "y": pos[1], "facing": facing, "name": name}
    if training:
        d["training"] = training
    units.append(d)
    return uid


def group(prefix, side, center, facing, members, training=None):
    """輪形陣のように真ん中のまわりに並べる。members=(ID, 艦級, 名前, 方位, 距離 km)"""
    return [ship(f"{prefix}-{sid}", side, toe, polar(center, brg, d * KM) if d else center, facing, name, training) for sid, toe, name, brg, d in members]


def air(uid, side, toe, name, base=None, field=None, training=None):
    d = {"id": uid, "side": side, "toe": toe, "facing": 0, "name": name, "air": {"baseId": base} if base else {"airfield": field}}
    if base:
        b = next(u for u in units if u["id"] == base)
        d["x"], d["y"] = b["x"], b["y"]
    if training:
        d["training"] = training
    units.append(d)


# ---- 米第6艦隊の空母戦闘群(第60任務部隊)。クレタ島の南(06:00)。TODO(要裏取り):1980年夏の第6艦隊の空母・護衛艦 ----
CVBG = (140 * KM, 150 * KM)
US_FACING = 90
cv = group("us-cv", "us", CVBG, US_FACING, [("cvn", "us80-cvn-nimitz", "空母(ニミッツ級)", 0, 0)])
screen = group("us-scr", "us", CVBG, US_FACING, [
    ("cg1", "us80-cg-belknap", "ミサイル巡洋艦(ベルナップ級)", 70, 20),
    ("cg2", "us80-cg-belknap", "ミサイル巡洋艦(ベルナップ級)", 130, 20),
    ("ddg1", "us80-ddg-adams", "ミサイル駆逐艦(アダムズ級)", 20, 15),
    ("ddg2", "us80-ddg-adams", "ミサイル駆逐艦(アダムズ級)", 180, 15),
    ("dd1", "us80-dd-spruance", "駆逐艦(スプルーアンス級)", 270, 12),
    ("ffg1", "us80-ffg-perry", "ミサイルフリゲート(ペリー級)", 320, 15),
    ("ff1", "us80-ff-knox", "フリゲート(ノックス級)", 230, 15),
])
air("us-cvw-vf1", "us", "us80-f14a-12", "F-14A 戦闘飛行隊(1)", base="us-cv-cvn")
air("us-cvw-vf2", "us", "us80-f14a-12", "F-14A 戦闘飛行隊(2)", base="us-cv-cvn")
air("us-cvw-va1", "us", "us80-a7e-12", "A-7E 攻撃飛行隊(1)", base="us-cv-cvn")
air("us-cvw-va2", "us", "us80-a7e-12", "A-7E 攻撃飛行隊(2)", base="us-cv-cvn")
air("us-cvw-va3", "us", "us80-a6e-10", "A-6E 攻撃飛行隊(ハープーン)", base="us-cv-cvn")
air("us-cvw-aew", "us", "us80-e2c-4", "E-2C 早期警戒飛行隊", base="us-cv-cvn")
# 支援の機(AIR3b)。TODO(要裏取り):1980年の空母航空団の EA-6B・KA-6D の数。出典候補:空母航空団の年次の配備表(Navy History and Heritage Command)
air("us-cvw-ecm", "us", "us80-ea6b-4", "EA-6B 電子戦飛行隊", base="us-cv-cvn")
air("us-cvw-tkr", "us", "us80-ka6d-4", "KA-6D 給油機", base="us-cv-cvn")
air("us-vp", "us", "us80-p3c-2", "P-3C 哨戒飛行隊(シゴネラ)", field=offmap(285, 900 * KM, "シゴネラ(シチリア島)"))

# ---- ソ連の第5作戦戦隊の水上の戦闘群。キプロス島の南西(06:00)。TODO(要裏取り):1980年夏の地中海戦隊の顔ぶれ ----
SAG = (400 * KM, 190 * KM)
SU_FACING = 270
sag = group("su-sag", "su", SAG, SU_FACING, [
    ("kynda", "su80-cg-kynda", "ミサイル巡洋艦(キンダ級)", 0, 0),
    ("kresta1", "su80-cg-kresta1", "ミサイル巡洋艦(クレスタ I 級)", 60, 8),
    ("kresta2", "su80-cg-kresta1", "ミサイル巡洋艦(クレスタ I 級)", 300, 8),
    ("kashin1", "su80-ddg-kashin", "大型対潜艦(カシン級)", 120, 10),
    ("krivak1", "su80-ff-krivak", "警備艦(クリヴァク I 級)", 240, 10),
    ("krivak2", "su80-ff-krivak", "警備艦(クリヴァク I 級)", 180, 10),
])
msl = group("su-msl", "su", polar(SAG, 250, 40 * KM), SU_FACING, [
    ("nan1", "su80-pg-nanuchka", "小型ロケット艦(ナヌチカ級)", 0, 0),
    ("nan2", "su80-pg-nanuchka", "小型ロケット艦(ナヌチカ級)", 90, 3),
])
# 米の空母に張り付く触接艦(平時からの習い)
tattle = group("su-tt", "su", polar(CVBG, 30, 25 * KM), US_FACING, [("kashin", "su80-ddg-kashin", "触接艦(カシン級)", 0, 0)])
# 黒海艦隊の海軍航空隊(クリミアの飛行場。トルコの上を飛ぶ)。機数・飛ぶ道は仮置き
CRIMEA = offmap(5, 1100 * KM, "クリミアの飛行場")
air("su-mrap-1", "su", "su80-tu22m2-10", "ミサイル爆撃機連隊(Tu-22M2)", field=CRIMEA)
air("su-mrap-2", "su", "su80-tu16k-10", "ミサイル爆撃機連隊(Tu-16K-26)第1飛行隊", field=CRIMEA)
air("su-mrap-3", "su", "su80-tu16k-10", "ミサイル爆撃機連隊(Tu-16K-26)第2飛行隊", field=CRIMEA)
# 電子妨害の機(AIR3b)。TODO(要裏取り):黒海艦隊の Tu-16P の部隊と数。出典候補:Gordon「Tupolev Tu-16」
air("su-mrap-ecm", "su", "su80-tu16p-2", "電子妨害機(Tu-16P)", field=CRIMEA)
air("su-odrap", "su", "su80-tu95rts-2", "洋上偵察機(Tu-95RTs。目標の指示)", field=offmap(5, 1300 * KM, "キロヴォスコエの飛行場"))

ids = lambda prefix: [u["id"] for u in units if u["id"].startswith(prefix + "-")]
CENTER = (W // 2, H // 2)
SW_EXIT = (20 * KM, 80 * KM)
scenario = {
    "id": "east-med-1980-08-05",
    "name": "東地中海 1980年8月5日(2人用 v0・架空の戦い)",
    "description": (
        "戦争の始まった翌朝、クレタ島の南の米第6艦隊の空母戦闘群と、キプロス島の南西のソ連の地中海戦隊は、互いに触接艦を張り付けたまま 260km を隔てて向き合う。"
        "ソ連は水平線の向こうへ届く P-35 と、黒海から飛んでくる Tu-22M・Tu-16 の空対艦誘導弾で空母を狙い、米は F-14 で爆撃機を落とし、A-6E のハープーンと A-7E で戦闘群を叩く。"
        "架空の戦い(核なし・指揮官は架空)。各陣営2つの指揮区分(米:空母と航空団/護衛艦、ソ:水上の戦闘群/海軍航空隊)で、1対1でも2人で1つの陣営を受け持っても遊べる。"
    ),
    "notes": (
        "2人用 v0・架空の戦い(ユーザー判断 2026-12。CW6)。地図は概略(4km のセルで 480km × 320km)。艦の顔ぶれ・機数・位置はすべて仮置きで艦名は付けない。"
        "根拠と AI 同士の結果は docs/research/cold-war.md の12。作り直しは tools/scenarios/build_east_med_1980_08_05.py。"
    ),
    "packs": {"rules": "cold-war", "branches": "ww1-korea", "weapons": ["ww1-korea-generic", "naval-generic", "cw-naval"], "toe": ["ww1-korea-generic", "naval-generic", "cw-naval"]},
    "sides": [{"id": "us", "name": "アメリカ軍", "nation": "us"}, {"id": "su", "name": "ソ連軍", "nation": "su"}],
    "time": {"turnSeconds": 1200, "stepSeconds": 60, "startHour": 6, "startDate": "1980-08-05"},
    "visibilityMultiplier": 1,
    "map": {
        "cellSizeM": CELL,
        "legend": {"~": "sea", ".": "plain"},
        "rows": rows,
        "places": [
            {"name": "クレタ島", "x": 70 * KM, "y": 300 * KM},
            {"name": "キプロス島", "x": 420 * KM, "y": 280 * KM},
            {"name": "エジプト", "x": 300 * KM, "y": 8 * KM},
            {"name": "レバント", "x": 476 * KM, "y": 150 * KM},
        ],
    },
    "roads": {"nodes": {}, "edges": []},
    "rules": {
        # 06:00 から 18:00 まで(36ターン)
        "maxTurns": 36,
        "objectives": [
            {"id": "center", "name": "東地中海の真ん中(制海)", "x": CENTER[0], "y": CENTER[1], "radiusM": 60000, "weight": 1, "initialHolder": None},
        ],
        "victory": {
            "su": {
                "urgency": 1,
                "conditions": [
                    {"id": "carrier", "type": "unitLoss", "unit": "us-cv-cvn", "minLoss": 0.5, "points": 4},
                    {"id": "us-loss", "type": "enemyLoss", "min": 0.3, "points": 3},
                    {"id": "own", "type": "ownLoss", "max": 0.5, "points": 1},
                ],
                # 空母を沈め(4)、米に3割の損害を与え(3)、自軍の損害を半分までに抑えれば決定的。空母を沈めれば限定的
                "decisive": {"minPoints": 8, "requires": ["carrier", "own"]},
                "limited": {"minPoints": 4, "requires": ["carrier"]},
            },
            "us": {
                "conditions": [
                    {"id": "own", "type": "ownLoss", "max": 0.25, "points": 2},
                    {"id": "su-loss", "type": "enemyLoss", "min": 0.5, "points": 4},
                    {"id": "sea", "type": "hold", "objective": "center", "points": 1},
                ],
                # ソ連の艦隊と航空隊の半分を沈め・落とせば限定的(空母を失ってもソ連の勝ちと相打ちの引き分け)、自軍の損害を4分の1までに抑えれば決定的
                "decisive": {"minPoints": 6, "requires": ["own", "su-loss"]},
                "limited": {"minPoints": 4, "requires": ["su-loss"]},
            },
        },
        "commandPoints": {},
        "weather": {"initial": "clear", "changeChancePerHour": 0.05, "minHoursBetweenChanges": 4, "improveChance": 0.6, "allowed": ["clear", "overcast"]},
        "air": {},
        "reinforcements": [],
        "knownAtStart": [{"side": "us", "unitId": x} for x in sag + msl + tattle] + [{"side": "su", "unitId": x} for x in cv + screen],
        "navalSignals": {"us": {"radio": True}, "su": {"radio": True}},
    },
    "units": units,
    "depots": [],
    "formations": {
        "us-6f": {"name": "第6艦隊", "side": "us", "units": []},
        "us-tf60": {"name": "第60任務部隊(空母戦闘群)", "side": "us", "parent": "us-6f", "units": []},
        "us-cv": {"name": "空母", "side": "us", "parent": "us-tf60", "units": cv + ids("us-cvw")},
        "us-scr": {"name": "護衛艦", "side": "us", "parent": "us-tf60", "units": screen},
        "us-vpg": {"name": "第67任務部隊(哨戒機)", "side": "us", "parent": "us-6f", "units": ["us-vp"]},
        "su-5e": {"name": "第5作戦戦隊(地中海戦隊)", "side": "su", "units": []},
        "su-sagf": {"name": "水上の戦闘群", "side": "su", "parent": "su-5e", "units": []},
        "su-sag": {"name": "巡洋艦・対潜艦の群", "side": "su", "parent": "su-sagf", "units": sag},
        "su-msl": {"name": "小型ロケット艦の群", "side": "su", "parent": "su-sagf", "units": msl},
        "su-tt": {"name": "触接艦", "side": "su", "parent": "su-sagf", "units": tattle},
        "su-mra": {"name": "黒海艦隊 海軍航空隊", "side": "su", "units": ids("su-mrap") + ["su-odrap"]},
    },
    "commands": [
        {"id": "us-cv", "side": "us", "name": "空母と航空団(哨戒機も)", "formations": ["us-cv", "us-vpg"]},
        {"id": "us-scr", "side": "us", "name": "護衛艦(巡洋艦・駆逐艦・フリゲート)", "formations": ["us-scr"]},
        {"id": "su-sag", "side": "su", "name": "水上の戦闘群(巡洋艦・対潜艦・小型ロケット艦・触接艦)", "formations": ["su-sagf"]},
        {"id": "su-mra", "side": "su", "name": "海軍航空隊(ミサイル爆撃機・洋上偵察機)", "formations": ["su-mra"]},
    ],
}
apply_historical_commanders(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"wrote {OUT.relative_to(ROOT)}({len(units)} 部隊)")
