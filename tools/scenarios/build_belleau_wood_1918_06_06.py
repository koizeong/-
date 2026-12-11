#!/usr/bin/env python3
"""
ベローの森の戦い 1918年6月6日 のシナリオファイル(v0・概略図)を作る。

    python3 tools/scenarios/build_belleau_wood_1918_06_06.py

出力: data/scenarios/belleau-wood-1918-06-06.json

独の春季攻勢(ブリュッヒャー=ヨルク作戦)がマルヌ川の手前で止まった後、米第2師団の第4海兵旅団が反撃に出た最初の日。
夜明け(03:45)に第5海兵連隊の第1大隊が西の142高地を取り、夕方(17:00)に第6海兵連隊がベローの森へ攻め、
第96中隊がブーレシュ村を取った。森の攻撃は機関銃に止められ、海兵隊はこの日 1,087 名を失った。
第一次大戦のルールパック ww1 を使う。部隊は国ごとの実数の編制表(data/toe/us.json・de.json・fr.json)。
根拠と残りの裏取りは docs/research/belleau-wood-1918-06.md。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import apply_names, Sketch, objective, unit  # noqa: E402
from common import formations  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/belleau-wood-1918-06-06.json"

S = Sketch(origin=(49.072, 3.290), cols=40, rows=36)  # 10km × 9km

# 村(緯度, 経度)。出典は docs/research/belleau-wood-1918-06.md(Wikipedia の各村の記事・cartesfrance)。
# トルシー・シャンピヨンは座標が確かめられず入れていない(TODO(要裏取り))
TOWNS = L(
    [
        ("lucy", ("リュシー=ル=ボカージュ", 49.0575, 3.2794)),
        ("bouresches", ("ブーレシュ", 49.0642, 3.3103)),
        ("belleau", ("ベロー", 49.0844, 3.2936)),
    ]
)
P = {k: S.at(v[1], v[2]) for k, v in TOWNS.items()}
S.terrain("T", "town")
for k in P:
    S.mark(P[k], "T", 0)

# ベローの森:リュシーの北東、ブーレシュの北西、ベロー村の南(エーヌ=マルヌ米軍墓地 49.0794, 3.2914 は森の北の麓)。
# 南北およそ 1.3km・東西 1km の岩の多い狩猟の森。輪郭は概略(TODO(要裏取り):ABMC の森の遊歩道の地図)
WOOD_SW, WOOD_NE = S.at(49.0665, 3.2870), S.at(49.0780, 3.3010)
WOOD = S.at(49.0722, 3.2940)
S.terrain("F", "forest")
S.rect(WOOD_SW, WOOD_NE, "F")
# 142高地:森の西、シャンピヨンの近くでトルシーを見下ろす小さな高地。位置は概略(リュシーの北西およそ 1.5km。TODO(要裏取り))
HILL142 = S.offset(P["lucy"], -1500, 1200)
S.terrain("H", "hill")
S.mark(HILL142, "H", 1)

for k in P:
    S.node(k, P[k])
S.node("s_edge", S.snap((P["lucy"][0], 0)))  # 米軍の後方(パリ=メス街道の方)
S.node("w_edge", S.snap((0, HILL142[1])))  # 西(シャンピヨン・仏軍の方)
S.node("n_edge", S.snap((P["belleau"][0], S.height)))  # 独軍の後方(トルシー・ブレヌの方)
S.node("e_edge", S.snap((S.width, P["bouresches"][1])))  # 独軍の東(ヴォーの方)
for a, b in [
    ("s_edge", "lucy"),
    ("w_edge", "lucy"),
    ("lucy", "bouresches"),
    ("bouresches", "e_edge"),
    ("bouresches", "belleau"),
    ("belleau", "n_edge"),
]:
    S.road(a, b)

# 時間:04:00 から 22:00 の18ターン(142高地の攻撃は 03:45、森とブーレシュは 17:00。中:usmcu.edu・Wikipedia)
MAX_TURNS = 18

LU, BO = P["lucy"], P["bouresches"]
units = [
    # 米第4海兵旅団(第5・第6海兵連隊)。海兵の連隊は陸軍の1918年の歩兵連隊と同じ編制(3個大隊・各4個中隊)として実数の編制表を使う
    # 第5海兵連隊:142高地の南の出発線(位置は TODO(要裏取り))
    unit("us-5-mar", "us", "us-ir-1918", S.offset(HILL142, 0, -1300), 0, entrenchment=1),
    # 第6海兵連隊:リュシーと、ブーレシュの南の出発線(位置は TODO(要裏取り))
    unit("us-6-mar", "us", "us-ir-1918", S.offset(LU, 1200, -400), 45, entrenchment=1),
    # 第2野砲旅団(第12・第15・第17野砲連隊)。75mm 野砲 Mle 1897 の大隊2で置いた(155mm 榴弾砲の第17連隊・門数は TODO(要裏取り))
    unit("us-2-fa-a", "us", "fr-art-grp-75", S.offset(LU, -1500, -3000), 0),
    unit("us-2-fa-b", "us", "fr-art-grp-75", S.offset(LU, 1500, -3000), 0),
    # 独軍:森に第237師団の歩兵(戦力0.6・陣地2は仮置き。6月初めに入ったばかりで塹壕線はなく、岩と機関銃座。TODO(要裏取り):連隊の名前と数)
    unit("de-237-wood", "de", "de-ir-1918", WOOD, 200, entrenchment=2, strength=0.6),
    # 142高地からトルシーの線(第197師団か第237師団の一部とされる。部隊・戦力は TODO(要裏取り))
    unit("de-hill142", "de", "de-ir-1918", S.offset(HILL142, 0, 300), 180, entrenchment=1, strength=0.4),
    # ブーレシュの守備(大きさは TODO(要裏取り))
    unit("de-bouresches", "de", "de-ir-1918", BO, 200, entrenchment=1, strength=0.3),
    # 独の砲兵(師団の野砲。数は TODO(要裏取り))
    unit("de-art-a", "de", "de-art-abt-1918", S.offset(P["belleau"], -1000, 2500), 180),
    unit("de-art-b", "de", "de-art-abt-1918", S.offset(P["belleau"], 1500, 2500), 180),
]

# 逆襲:142高地には昼までに何度か逆襲が来た(中:Wikipedia)。部隊の大きさ・時刻は TODO(要裏取り)
N, E = S.nodes["n_edge"], S.nodes["e_edge"]
reinforcements = [
    L([("turn", 4), ("id", "de-cntr-a"), ("side", "de"), ("toe", "de-ir-1918"), ("x", N["x"] - 2500), ("y", N["y"]), ("facing", 180), ("strength", 0.5)]),
    L([("turn", 12), ("id", "de-cntr-b"), ("side", "de"), ("toe", "de-ir-1918"), ("x", E["x"]), ("y", E["y"]), ("facing", 270), ("strength", 0.5)]),
]

objectives = [
    objective("hill142", "142高地", HILL142, 2, "de", 400),
    objective("bouresches", "ブーレシュ", BO, 2, "de"),
    objective("wood", "ベローの森", WOOD, 3, "de", 700),
    objective("lucy", "リュシー=ル=ボカージュ", LU, 1, "us"),
]

# 概略の地形(高地・森)を自動で敷く。資料で位置を確かめた高地・森はベローの森と142高地だけなので、
# ほかは起伏のある農地と小さな森のおよその姿をシードから作ったもの(史実の地形ではない)。
# 割合はゲームの設計。町・目標と部隊の初期位置のまわりは平地のまま
S.fill_terrain(19180606, hill=0.08, forest=0.08, scale_m=2000, keep=[(u["x"], u["y"]) for u in units] + [(o["x"], o["y"]) for o in objectives])

scenario = L(
    [
        ("id", "belleau-wood-1918-06-06"),
        ("name", "ベローの森の戦い 1918年6月6日(v0・概略図)"),
        (
            "description",
            "パリへの道で止まった独軍の突出部へ、米第4海兵旅団が反撃に出た最初の日。夜明けに西の142高地、夕方にブーレシュ村とベローの森を攻める。"
            "麦畑を越えて機関銃の待つ森へ入れるか。",
        ),
        (
            "notes",
            "v0。森と142高地のほかの高地・森は概略の自動生成で、史実の地形ではない。地図は座標が確かめられた3つの村と、概略の輪郭の森・高地。"
            "部隊は国ごとの実数の編制表(定数)、海兵連隊は陸軍の1918年の歩兵連隊で代えた。独軍の部隊・戦力・砲の数・逆襲の大きさは仮置き。"
            "根拠は docs/research/belleau-wood-1918-06.md。作り直しは tools/scenarios/build_belleau_wood_1918_06_06.py。",
        ),
        (
            "packs",
            L(
                [
                    ("rules", "ww1"),
                    ("branches", "ww1-korea"),
                    ("weapons", ["ww1-korea-generic", "us", "de", "fr"]),
                    ("toe", ["ww1-korea-generic", "us", "de", "fr"]),
                ]
            ),
        ),
        ("sides", [L([("id", "us"), ("name", "米軍")]), L([("id", "de"), ("name", "ドイツ軍")])]),
        ("time", L([("turnSeconds", 3600), ("stepSeconds", 60), ("startHour", 4), ("startDate", "1918-06-06")])),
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
                                # 米軍:142高地とブーレシュを取れば限定的(史実はここまで)、森も取れば決定的(ゲームの設計)
                                ("us", L([("decisive", L([("required", ["hill142", "bouresches", "wood"])])), ("limited", L([("required", ["hill142", "bouresches"])])), ("urgency", 1.0)])),
                                # 独軍:森とブーレシュを保てば限定的、142高地も保てば決定的
                                ("de", L([("decisive", L([("required", ["wood", "bouresches", "hill142"])])), ("limited", L([("required", ["wood", "bouresches"])]))])),
                            ]
                        ),
                    ),
                    ("commandPoints", L([("us", 3), ("de", 3)])),
                    ("weather", L([("initial", "clear"), ("changeChancePerHour", 0.05), ("minHoursBetweenChanges", 3), ("improveChance", 0.5), ("allowed", ["clear", "overcast"])])),
                    ("reinforcements", reinforcements),
                ]
            ),
        ),
        ("units", units),
        (
            "depots",
            [
                L([("id", "us-s"), ("side", "us"), ("nodeId", "s_edge"), ("ammoT", 200), ("fuelT", 20)]),
                L([("id", "de-n"), ("side", "de"), ("nodeId", "n_edge"), ("ammoT", 200), ("fuelT", 20)]),
            ],
        ),
    ]
)
scenario["historicalOutcome"] = L(
    [
        ("winner", "us"),
        ("level", "limited"),
        ("summary", "第5海兵連隊第1大隊が夜明けに142高地を取り、逆襲をしのいだ。夕方、第96中隊がブーレシュを取ったが、森への攻撃は機関銃に止められた。海兵隊はこの日 1,087 名を失い、森を取り切ったのは6月26日だった。"),
    ]
)
# 部隊の表示名(地図・ユニットの欄・作戦命令。ルールには使わない)
apply_names(scenario, {
    "us-5-mar": "第5海兵連隊",
    "us-6-mar": "第6海兵連隊",
    "us-2-fa-a": "第2野砲旅団 甲",
    "us-2-fa-b": "第2野砲旅団 乙",
    "de-237-wood": "森の守備隊",
    "de-hill142": "142高地の守備隊",
    "de-bouresches": "ブーレシュの守備隊",
    "de-art-a": "砲兵(西)",
    "de-art-b": "砲兵(東)",
    "de-cntr-a": "逆襲部隊(朝)",
    "de-cntr-b": "逆襲部隊(夕)",
})
# 上級部隊(まとめた命令・作戦命令の戦闘序列の木。所属は上のコメントと調査メモによる。独の師団の割り当ては未確認なので1つにまとめた)
scenario["formations"] = formations(
    scenario,
    [
        ("us-2id", "第2師団", "us", None, ["us-2-fa-a", "us-2-fa-b"]),
        ("us-4mb", "第4海兵旅団", "us", "us-2id", ["us-5-mar", "us-6-mar"]),
        ("de-front", "独軍(第237師団ほか)", "de", None, ["de-237-wood", "de-hill142", "de-bouresches", "de-art-a", "de-art-b", "de-cntr-a", "de-cntr-b"]),
    ],
)
# 独の師団直轄は足さない(森の前の師団の割り当てが確かめられず、上級部隊は仮のまとめのため。TODO(要裏取り))
__import__("divisional_troops").SKIP["belleau-wood-1918-06-06"] = {"第237師団"}
# 史実の指揮官(確かめた人だけ。tools/scenarios/historical_commanders.py)
__import__("historical_commanders").apply(scenario)
# 既定の編制表を国ごとの実数の編制表に(汎用は編成の選択へ。tools/scenarios/national_toes.py)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {MAX_TURNS} ターン)")
