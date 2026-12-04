#!/usr/bin/env python3
"""
ミッドウェー海戦の後日:伊168 対 ヨークタウンの救難部隊(1942年6月6日)のシナリオファイル(v0・概略図)を作る。

    python3 tools/scenarios/build_midway_i168_1942_06_06.py

出力: data/scenarios/midway-i168-1942-06-06.json

6月4日に傷ついたヨークタウンは曳航され、駆逐艦ハムマンが横付けして救難を手伝い、ほかの駆逐艦5隻が周りを警戒していた。
伊168(田辺弥八少佐)は警戒の幕をくぐって 13時30分ごろ魚雷4本を撃ち、ハムマンを沈め、ヨークタウンに2本を当てた。
その後の爆雷の攻撃を受けて傷ついたが逃れた。潜水艦の仕組み(docs/research/submarines.md)を確かめる最初の戦い。
位置・距離は概略(警戒の駆逐艦の配置と伊168の始めの位置は TODO(要裏取り):USS Hammann・各艦の戦闘報告、田辺の手記)。
"""

import json
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from historical_commanders import apply as apply_historical_commanders  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/midway-i168-1942-06-06.json"
KM = 1000
CELL = 500
W, H = 120, 120  # セルの数(60km 四方)

YORKTOWN = (30 * KM, 30 * KM)
TOW_COURSE = 90  # 曳航して東(真珠湾の方)へ。概略


def polar(base, bearing_deg, dist_m):
    r = math.radians(bearing_deg)
    return (round(base[0] + math.sin(r) * dist_m), round(base[1] + math.cos(r) * dist_m))


def ring(radius_m, start_deg, n=6):
    """ヨークタウンを中心にした哨戒の点(時計回り)"""
    return [dict(zip("xy", polar(YORKTOWN, start_deg + 360 * k / n, radius_m))) for k in range(n)]


# 警戒の駆逐艦:ヨークタウンのまわり約 2km の輪を、探信儀を使える速さで回る(配置は概略。TODO(要裏取り))。
# 艦級:シムス級(ハムマン・ヒューズ)とグリーブス級(グウィン)はベンソン級で、ファラガット級(モナハン)とポーター級(バルチ)はマハン級で代える(パックにない艦級。仮置き)
SCREEN = [
    ("gwin", "us-dd-benson", "グウィン", 0),
    ("hughes", "us-dd-benson", "ヒューズ", 60),
    ("monaghan", "us-dd-mahan", "モナハン", 120),
    ("balch", "us-dd-mahan", "バルチ", 180),
    ("benham", "us-dd-benham", "ベンハム", 240),
]
units = [
    # ヨークタウン:6月4日の2度の攻撃で大きく傾き、曳航されて 3 ノットほど。戦力は傷ついた分を仮置き
    {"id": "us-yorktown", "side": "us", "toe": "us-cv-yorktown", "x": YORKTOWN[0], "y": YORKTOWN[1], "facing": TOW_COURSE, "name": "ヨークタウン(曳航中)", "strength": 0.55, "maxSpeedKnots": 3, "training": "veteran"},
    # ハムマン:右舷に横付けして電力・ポンプを渡していた
    {"id": "us-hammann", "side": "us", "toe": "us-dd-benson", "x": YORKTOWN[0], "y": YORKTOWN[1] - 150, "facing": TOW_COURSE, "name": "ハムマン(横付け)", "maxSpeedKnots": 3, "training": "veteran"},
]
for sid, toe, name, deg in SCREEN:
    pts = ring(2000, deg)
    units.append({"id": f"us-{sid}", "side": "us", "toe": toe, "x": pts[0]["x"], "y": pts[0]["y"], "facing": (deg + 90) % 360, "name": name, "training": "veteran", "patrol": pts})

# 伊168:索敵機の報告でヨークタウンの位置を知り、北西から潜望鏡深度で寄る(始めの位置・距離は概略。TODO(要裏取り):田辺の手記)
I168 = polar(YORKTOWN, 300, 14000)
units.append({"id": "jp-i168", "side": "jp", "toe": "jp-ss-kaidai6a", "x": I168[0], "y": I168[1], "facing": 120, "name": "伊168", "subDepth": "periscope", "training": "veteran"})

screen_ids = [f"us-{s[0]}" for s in SCREEN]
TOW = polar(YORKTOWN, TOW_COURSE, 5000)

scenario = {
    "id": "midway-i168-1942-06-06",
    "name": "ミッドウェーの後日:伊168 1942年6月6日(v0・概略図)",
    "description": "傷ついたヨークタウンが曳航されて東へ向かう。駆逐艦5隻が輪になって警戒し、ハムマンが横付けしている。伊168 は警戒の幕をくぐって雷撃できるか。撃てば位置が知られ、爆雷の攻撃が始まる。",
    "notes": "v0。500m のセルで 60km 四方の外洋。潜水艦の仕組みを確かめる戦い(docs/research/submarines.md)。ヨークタウンとハムマンは 3 ノットまで(曳航・横付け)。警戒の駆逐艦は哨戒の点を回る。駆逐艦の艦級は似た艦級で代えた(仮置き)。作り直しは tools/scenarios/build_midway_i168_1942_06_06.py。",
    "packs": {
        "rules": "ww1-korea",
        "branches": "ww1-korea",
        "weapons": ["ww1-korea-generic", "naval-generic", "pacific-ships-1942"],
        "toe": ["ww1-korea-generic", "naval-generic", "pacific-ships-1942"],
    },
    "sides": [{"id": "jp", "name": "日本軍"}, {"id": "us", "name": "アメリカ軍"}],
    "time": {"turnSeconds": 1200, "stepSeconds": 60, "startHour": 12.0, "startDate": "1942-06-06"},
    "visibilityMultiplier": 1,
    "map": {"cellSizeM": CELL, "legend": {"~": "sea"}, "rows": ["~" * W for _ in range(H)]},
    "roads": {"nodes": {}, "edges": []},
    "rules": {
        "maxTurns": 12,
        "objectives": [{"id": "tow", "name": "ヨークタウンの曳航の針路", "x": TOW[0], "y": TOW[1], "radiusM": 25000, "weight": 1, "initialHolder": "us"}],
        "victory": {
            # 日本:ヨークタウンを戦力2割5分以下(沈むか、救えない)にすれば限定的。伊168 が逃れれば決定的
            # 米:ヨークタウンを戦力3割以上で曳航の針路に残せば限定的。伊168 も半分以上傷つければ決定的(ゲームの設計)
            "jp": {
                "conditions": [
                    {"id": "yorktown", "type": "unitLoss", "unit": "us-yorktown", "minLoss": 0.75, "points": 2},
                    {"id": "escape", "type": "ownLoss", "max": 0.5, "points": 1},
                ],
                "decisive": {"minPoints": 3, "requires": ["yorktown", "escape"]},
                "limited": {"minPoints": 2, "requires": ["yorktown"]},
            },
            "us": {
                "conditions": [
                    {"id": "save", "type": "unitReach", "unit": "us-yorktown", "objective": "tow", "minStrength": 0.3, "points": 2},
                    {"id": "sub", "type": "unitLoss", "unit": "jp-i168", "minLoss": 0.5, "points": 1},
                ],
                "decisive": {"minPoints": 3, "requires": ["save", "sub"]},
                "limited": {"minPoints": 2, "requires": ["save"]},
            },
        },
        "commandPoints": {},
        "weather": {"initial": "clear", "changeChancePerHour": 0, "minHoursBetweenChanges": 0, "improveChance": 0.5, "allowed": ["clear"]},
        "air": {},
        "reinforcements": [],
        # 伊168 は筑摩の水偵の報告(6月5日)でヨークタウンの位置を知らされて向かった
        "knownAtStart": [{"side": "jp", "unitId": "us-yorktown"}],
    },
    "units": units,
    "depots": [],
    "formations": {
        "us-salvage": {"name": "ヨークタウンの救難部隊", "side": "us", "units": ["us-yorktown", "us-hammann"]},
        **{f"us-screen-{s[0]}": {"name": f"警戒の駆逐艦 {s[2]}", "side": "us", "units": [f"us-{s[0]}"]} for s in SCREEN},
        "jp-6f": {"name": "第六艦隊の潜水艦(伊168)", "side": "jp", "units": ["jp-i168"]},
    },
    "historicalOutcome": {
        "winner": "jp",
        "level": "decisive",
        "summary": "13時30分ごろ、伊168 は警戒の幕をくぐって魚雷4本を撃った。1本はハムマンに当たって数分で沈め、2本はヨークタウンに当たった。駆逐艦は数十発の爆雷で伊168 を追い、損傷させて浮上させかけたが、伊168 は夕方に浮上して逃れた。ヨークタウンは7日の夜明けに転覆して沈んだ。",
    },
}
apply_historical_commanders(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"wrote {OUT.relative_to(ROOT)}")
