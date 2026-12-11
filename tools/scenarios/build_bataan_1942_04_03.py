#!/usr/bin/env python3
"""
バターンの最後の攻勢 1942年4月3〜5日 のシナリオファイル(v0・概略図)を作る。

    python3 tools/scenarios/build_bataan_1942_04_03.py

出力: data/scenarios/bataan-1942-04-03.json

日本軍の第65旅団と第4師団が、約300門の砲と約100機の航空機の6時間の砲爆撃の後、比米軍の第2軍団の左翼(D地区)を突き、
第41師団を崩してサマット山を取る。守る側は1日約1,000カロリーの糧食とマラリアで弱っている。
根拠と残りの裏取りは docs/research/bataan-1942-04.md。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import apply_names, Sketch, objective, unit  # noqa: E402
from common import add_air_forces  # noqa: E402
from common import formations  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/bataan-1942-04-03.json"

# 地図:16km × 16km、250m のセル。中心はサマット山の北(概略)。オリオン〜バガックの線(約13マイル)の西半分の一部=第2軍団の左翼。
# 線の位置・川(ティアウィル川ほか)・道の形は**概略**(TODO(要裏取り):Morton『The Fall of the Philippines』第24章の地図)
S = Sketch(origin=(14.625, 120.505), cols=64, rows=64)
W, H = S.width, S.height

S.terrain("J", "jungle")
S.terrain("H", "hill")
S.terrain("~", "river")
SAMAT = S.snap((8500, 5500))  # サマット山(概略)
S.mark(SAMAT, "H", 4)
# 南西のマリベレス山地の裾(概略)
S.rect((0, 0), (4000, 4500), "H")
# ティアウィル川:北から南へ、D地区の真ん中を流れる(概略。戦車がこの川を渡って第43連隊と第21連隊の境を突いた)
S.line([(8000, H), (7800, 12000), (8200, 9500), (7600, 7500)], "~", 0)
S.line([(12500, H), (12800, 11000), (13200, 8500)], "~", 0)

# 道:北のピラール〜バガックの道(線の後ろ。形は概略)と、日本軍の来る北からの道、サマット山の東を南へ下る後ろの道
S.node("w_edge", S.snap((125, 10500)))
S.node("e_edge", S.snap((W - 125, 10000)))
S.node("pilar_bagac", S.snap((8000, 10300)))
S.node("n_edge", S.snap((7000, H - 125)))
S.node("ne_edge", S.snap((13000, H - 125)))
S.node("rear", S.snap((11000, 2500)))  # 後ろの道の分かれ(目標)
S.node("s_edge", S.snap((11500, 125)))
for a, b in [("w_edge", "pilar_bagac"), ("pilar_bagac", "e_edge"), ("n_edge", "pilar_bagac"), ("ne_edge", "e_edge"),
             ("pilar_bagac", "rear"), ("rear", "s_edge")]:
    S.road(a, b)

# 線:北緯の帯 y≈11km に置く(概略)。第41師団が西(左端)、第21師団が東。それぞれ連隊3
LINE_Y = 11200
units = []
# 糧食は1月から半分以下、3月には1日約1,000カロリー。マラリアの入院は4月1日に1日1,000人。病院の外の兵の半分足らずしか戦えない(Morton 第21章ほかの要約)。
# → 比米軍の戦力0.5・疲労0.5・士気0.6(ゲームの置き方。数値は仮置き)。
# フィリピン陸軍の歩兵連隊の編制表がないので、米の1942年の歩兵連隊で代えた(装備はエンフィールド銃・機関銃が少なく、実際はずっと弱い。TODO(要裏取り))
WEAK = dict(strength=0.45, fatigue=0.5, morale=0.6, training="green", entrenchment=3)
for i, (uid, x) in enumerate([("pa-41", 1500), ("pa-42", 3700), ("pa-43", 6200)]):
    units.append(unit(uid, "fa", "us-ir-1942", S.snap((x, LINE_Y)), 0, **WEAK))
for i, (uid, x) in enumerate([("pa-21", 9000), ("pa-22", 11300), ("pa-23", 13600)]):
    units.append(unit(uid, "fa", "us-ir-1942", S.snap((x, LINE_Y + 200)), 0, **WEAK))
# 師団の砲兵:75mm 野砲(第一次大戦の型)。汎用の砲兵大隊の0.5で代えた(TODO(要裏取り))
units += [
    unit("pa-41fa", "fa", "artillery_battalion", S.snap((4000, 8000)), 0, strength=0.5, fatigue=0.5, morale=0.6, training="green"),
    unit("pa-21fa", "fa", "artillery_battalion", S.snap((11500, 8000)), 0, strength=0.5, fatigue=0.5, morale=0.6, training="green"),
    # 第57歩兵連隊(フィリピン・スカウト)は第2軍団にいた(要約)。ここでは軍団の予備としてサマット山の南に置く(位置は仮置き)
    unit("ps-57", "fa", "us-ir-1942", S.snap((10000, 3500)), 0, strength=0.6, fatigue=0.4, morale=0.7, training="veteran"),
]
# 日本軍:第65旅団と第4師団(「ともに大きく増強」)、第7戦車連隊。連隊の番号と数は検索の要約では確かめられず、旅団・師団ごとに歩兵連隊3で置いた(TODO(要裏取り))。
# 約300門の砲(第2軍団の正面全体)のうちこの正面の分として、野砲・十榴・十五榴の大隊を置いた(数は仮置き)
def jp(uid, toe, p, **kw):
    return unit(uid, "jp", toe, S.snap(p), 180, "column", **kw)


units += [
    jp("jp-65-1", "jp-inf-regt-1941", (2500, 14500), strength=0.7),
    jp("jp-65-2", "jp-inf-regt-1941", (5000, 15000), strength=0.7),
    jp("jp-65-3", "jp-inf-regt-1941", (3500, 15600), strength=0.7),
    jp("jp-4-1", "jp-inf-regt-1941", (7500, 14500), strength=0.8),
    jp("jp-4-2", "jp-inf-regt-1941", (10000, 14800), strength=0.8),
    jp("jp-4-3", "jp-inf-regt-1941", (12500, 15300), strength=0.8),
    jp("jp-7tk", "jp-tank-regt-1941", (8000, 15600)),
    jp("jp-art-1", "jp-field-art-bn-1941", (5000, 13800)),
    jp("jp-art-2", "jp-field-art-bn-1941", (10000, 13800)),
    jp("jp-art-3", "jp-how-bn-105", (7500, 13500)),
    jp("jp-art-4", "jp-how-bn-150", (7000, 15000)),
]
for u in units:
    if u["side"] == "jp" and u["toe"] != "jp-tank-regt-1941":
        u["training"] = "veteran"

objectives = [
    objective("line", "第2軍団の左翼(D地区)", S.snap((7500, LINE_Y)), 1, "fa", 1500),
    objective("samat", "サマット山", SAMAT, 3, "fa", 800),
    objective("rear", "後ろの道の分かれ", S.snap((11000, 2500)), 2, "fa", 700),
]

S.fill_terrain(19420403, hill=0.25, forest=0.0, scale_m=2000,
               keep=[(u["x"], u["y"]) for u in units] + [(o["x"], o["y"]) for o in objectives])
# 平地のほとんどは密林(バターン半島の山地の森)。道と町はない所だけ
for r in range(S.rows):
    for c in range(S.cols):
        if S.grid[r][c] == ".":
            S.grid[r][c] = "J"


def cond(cid, kind, points, **kw):
    return L([("id", cid), ("type", kind), *kw.items(), ("points", points)])


# 時間:3日8時から、昼は1時間ごと・夜(19〜6時)は暗い時間。3日の昼=1〜11、夜=12〜22、4日の昼=23〜35、夜=36〜46、5日の昼=47〜59
MAX_TURNS = 59
DARK = [L([("from", 12), ("to", 22)]), L([("from", 36), ("to", 46)])]

scenario = L(
    [
        ("id", "bataan-1942-04-03"),
        ("name", "バターンの最後の攻勢 1942年4月3〜5日(v0・概略図)"),
        (
            "description",
            "フィリピン、バターン半島。日本軍の第65旅団と第4師団が、6時間の砲爆撃の後に比米軍の第2軍団の左翼を突き、サマット山へ向かう。"
            "飢えとマラリアで弱った比米軍は、どこまで持ちこたえられるか。",
        ),
        (
            "notes",
            "v0。線・川・道・サマット山の位置は概略で、高地は自動生成(史実の地形ではない)。フィリピン陸軍の連隊は米の1942年の歩兵連隊で代え、"
            "飢えと病は戦力・疲労・士気で表した(仮置き)。日本軍の連隊の数と砲兵の数は仮置き。根拠は docs/research/bataan-1942-04.md。"
            "作り直しは tools/scenarios/build_bataan_1942_04_03.py。",
        ),
        (
            "packs",
            L(
                [
                    ("rules", "ww1-korea"),
                    ("branches", "ww1-korea"),
                    ("weapons", ["ww1-korea-generic", "us", "jp"]),
                    ("toe", ["ww1-korea-generic", "us", "jp"]),
                ]
            ),
        ),
        ("sides", [L([("id", "fa"), ("name", "比米軍(第2軍団)")]), L([("id", "jp"), ("name", "日本軍(第14軍)")])]),
        ("time", L([("turnSeconds", 3600), ("stepSeconds", 60), ("startHour", 8), ("startDate", "1942-04-03")])),
        ("map", S.map()),
        ("roads", S.roads()),
        (
            "rules",
            L(
                [
                    ("maxTurns", MAX_TURNS),
                    ("objectives", objectives),
                    (
                        "victory",
                        L(
                            [
                                # 日本軍:サマット山と後ろの道の分かれを取れば決定的(史実:サマット山は4〜5日の夜に落ち、第2軍団は崩れた)、サマット山で限定的。急ぎ度 0.7
                                ("jp", L([
                                    ("conditions", [cond("hold:samat", "hold", 3, objective="samat"), cond("hold:rear", "hold", 2, objective="rear"),
                                                    cond("hold:line", "hold", 1, objective="line"), cond("enemy-loss", "enemyLoss", 1, min=0.4)]),
                                    ("decisive", L([("minPoints", 5), ("requires", ["hold:samat", "hold:rear"])])),
                                    ("limited", L([("minPoints", 3), ("requires", ["hold:samat"])])),
                                    ("urgency", 0.7),
                                ])),
                                # 比米軍:サマット山を終わりまで保てば限定的、さらに線も保てば決定的(ゲームの設計)
                                ("fa", L([
                                    ("conditions", [cond("hold:samat", "hold", 3, objective="samat"), cond("hold:line", "hold", 2, objective="line"),
                                                    cond("hold:rear", "hold", 1, objective="rear")]),
                                    ("decisive", L([("minPoints", 6), ("requires", ["hold:samat", "hold:line"])])),
                                    ("limited", L([("minPoints", 3), ("requires", ["hold:samat"])])),
                                ])),
                            ]
                        ),
                    ),
                    ("commandPoints", L([("fa", 3), ("jp", 6)])),
                    ("weather", L([("initial", "clear"), ("changeChancePerHour", 0.03), ("minHoursBetweenChanges", 4), ("improveChance", 0.6), ("allowed", ["clear", "overcast"])])),
                    ("darkTurns", DARK),
                ]
            ),
        ),
        ("units", units),
        (
            "depots",
            [
                # 量は TODO(要裏取り)。比米軍は弾も足りなかった(史実の量は未確認)
                L([("id", "fa-rear"), ("side", "fa"), ("nodeId", "s_edge"), ("ammoT", 120), ("fuelT", 30), ("ammoPerDayT", 20), ("fuelPerDayT", 5)]),
                L([("id", "jp-north"), ("side", "jp"), ("nodeId", "n_edge"), ("ammoT", 300), ("fuelT", 60), ("ammoPerDayT", 80), ("fuelPerDayT", 20)]),
                L([("id", "jp-ne"), ("side", "jp"), ("nodeId", "ne_edge"), ("ammoT", 200), ("fuelT", 40), ("ammoPerDayT", 60), ("fuelPerDayT", 10)]),
            ],
        ),
    ]
)
scenario["historicalOutcome"] = L(
    [
        ("winner", "jp"),
        ("level", "decisive"),
        (
            "summary",
            "3日の砲爆撃で第41師団は戦う力を失い、戦車と歩兵の攻撃で崩れた。サマット山は4〜5日の夜に落ち、第2軍団は側面を回られて総崩れになった。"
            "4月9日にバターンの比米軍は降伏した。",
        ),
    ]
)
apply_names(scenario, {
    "pa-41": "第41歩兵連隊(フィリピン陸軍)",
    "pa-42": "第42歩兵連隊(フィリピン陸軍)",
    "pa-43": "第43歩兵連隊(フィリピン陸軍)",
    "pa-21": "第21歩兵連隊(フィリピン陸軍)",
    "pa-22": "第22歩兵連隊(フィリピン陸軍)",
    "pa-23": "第23歩兵連隊(フィリピン陸軍)",
    "pa-41fa": "第41野砲連隊",
    "pa-21fa": "第21野砲連隊",
    "ps-57": "第57歩兵連隊(フィリピン・スカウト)",
    "jp-65-1": "第65旅団の連隊",
    "jp-65-2": "第65旅団の連隊",
    "jp-65-3": "第65旅団の連隊",
    "jp-4-1": "第4師団の連隊",
    "jp-4-2": "第4師団の連隊",
    "jp-4-3": "第4師団の連隊",
    "jp-7tk": "戦車第7連隊",
    "jp-art-1": "野砲兵大隊",
    "jp-art-2": "野砲兵大隊",
    "jp-art-3": "野戦重砲兵大隊(十榴)",
    "jp-art-4": "野戦重砲兵大隊(十五榴)",
})
scenario["formations"] = formations(
    scenario,
    [
        ("fa-2c", "第2軍団", "fa", None, ["ps-57"]),
        ("pa-41d", "第41師団", "fa", "fa-2c", ["pa-41", "pa-42", "pa-43", "pa-41fa"]),
        ("pa-21d", "第21師団", "fa", "fa-2c", ["pa-21", "pa-22", "pa-23", "pa-21fa"]),
        ("jp-14a", "第14軍", "jp", None, ["jp-7tk", "jp-art-1", "jp-art-2", "jp-art-3", "jp-art-4"]),
        ("jp-65b", "第65旅団", "jp", "jp-14a", ["jp-65-1", "jp-65-2", "jp-65-3"]),
        ("jp-4d", "第4師団", "jp", "jp-14a", ["jp-4-1", "jp-4-2", "jp-4-3"]),
    ],
)
# 航空:3日は約100機が砲兵とともに線を叩いた(要約)。クラーク飛行場の爆撃機約60機(要約)から、爆撃機60・戦闘機20 を仮置き。基地まで約80km(クラーク〜バターン。仮置き)
add_air_forces(
    scenario,
    [
        ("jp-air", "jp", "第22航空戦隊・陸軍飛行隊(クラーク)", 80000,
         [("bb", "爆撃機", "gen_air_bomber", 60), ("ft", "戦闘機", "gen_air_fighter", 20)],
         None, "約100機の砲爆撃と、クラーク飛行場の爆撃機約60機から仮置き。機種・機数・部隊名は TODO(要裏取り)。docs/research/bataan-1942-04.md"),
    ],
)

# 師団直轄の工兵・捜索は足さない(フィリピン陸軍の師団は直轄がほとんどなかった。日本の第4師団の直轄は TODO)
__import__("divisional_troops").SKIP["bataan-1942-04-03"] = {"第41師団", "第21師団", "第4師団", "第65旅団"}
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {MAX_TURNS} ターン)")
