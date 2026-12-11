#!/usr/bin/env python3
"""
アミアンの戦いの初日 1918年8月8日(豪軍団の正面)のシナリオファイル(v0・概略図)を作る。

    python3 tools/scenarios/build_amiens_1918_08_08.py

出力: data/scenarios/amiens-1918-08-08.json

04:20、試射なしの砲撃と濃い朝霧の中で、豪軍団が Mark V 戦車と並んでヴィレール=ブルトンヌーから東へ進んだ。
第1波(第2・第3師団)が緑の線を 07:15 ごろに取り、第4・第5師団が追い越して赤の線・青の線へ進み、
アルボニエールの先まで約11km を1日で進んだ。ルーデンドルフの言う「独軍の暗黒の日」。
第一次大戦のルールパック ww1 を使う。部隊は国ごとの実数の編制表(data/toe/uk.json・de.json)。
根拠と残りの裏取りは docs/research/amiens-1918-08.md。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import apply_names, Sketch, objective, unit  # noqa: E402
from common import formations  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/amiens-1918-08-08.json"

S = Sketch(origin=(49.862, 2.600), cols=64, rows=36)  # 16km × 9km

# 町と村(緯度, 経度)。出典は docs/research/amiens-1918-08.md(Wikipedia ほかの各村の記事)
TOWNS = L(
    [
        ("villers", ("ヴィレール=ブルトンヌー", 49.8667, 2.5200)),
        ("warfusee", ("ラモット=ヴァルフュゼ", 49.8722, 2.5961)),
        ("marcelcave", ("マルセルカーヴ", 49.8500, 2.5744)),
        ("wiencourt", ("ヴィアンクール=レキペ", 49.8461, 2.6119)),
        ("bayonvillers", ("バイヨンヴィレール", 49.8620, 2.6278)),
        ("harbonnieres", ("アルボニエール", 49.8494, 2.6706)),
    ]
)
P = {k: S.at(v[1], v[2]) for k, v in TOWNS.items()}
S.terrain("T", "town")
for k in P:
    S.mark(P[k], "T", 1 if k in ("villers", "harbonnieres") else 0)

for k in P:
    S.node(k, P[k])
S.node("w_edge", S.snap((0, P["villers"][1])))  # 豪の後方(アミアンの方)
S.node("sw_edge", S.snap((0, P["marcelcave"][1] - 1000)))
S.node("e_edge", S.snap((S.width, P["warfusee"][1])))  # 独の後方(エストレ・サン=カンタンの方)
S.node("se_edge", S.snap((S.width, P["harbonnieres"][1] - 1500)))
# ローマ街道(アミアン〜サン=カンタン)は東西にまっすぐ:ヴィレール=ブルトンヌー〜ラモット=ヴァルフュゼ〜東。
# 鉄道(アミアン〜ショーヌ)沿いにマルセルカーヴ〜ヴィアンクール〜アルボニエール(道路として描く。概略)
for a, b in [
    ("w_edge", "villers"),
    ("villers", "warfusee"),
    ("warfusee", "e_edge"),
    ("sw_edge", "marcelcave"),
    ("villers", "marcelcave"),
    ("marcelcave", "wiencourt"),
    ("wiencourt", "harbonnieres"),
    ("harbonnieres", "se_edge"),
    ("warfusee", "bayonvillers"),
    ("bayonvillers", "harbonnieres"),
    ("wiencourt", "bayonvillers"),
]:
    S.road(a, b)

# 時間:04:00 から 16:00 の12ターン(零時 04:20。中:Wikipedia)
MAX_TURNS = 12

# 線(概略。TODO(要裏取り):豪の公刊戦史 Bean 第6巻の地図)。
# 出発線はヴィレール=ブルトンヌーの東 約1.5km。緑の線はそこから 3,500〜4,000yd(約3.4km)、赤の線はさらに 2,000〜5,000yd、
# 青の線(アミアンの外郭陣地の線)はアルボニエールの東(中:Wikipedia『Battle of Amiens (1918)』、AWM)
START_X = P["villers"][0] + 1500
GREEN_X = START_X + 3400
RED = S.offset(P["harbonnieres"], -400, 1200)
BLUE = S.offset(P["harbonnieres"], 1600, 600)
DE_FWD_X = START_X + 700  # 独の前線は4月の進撃の後の浅い線

# 第1波:第2師団(南、第5・第7旅団)・第3師団(北、第9・第10旅団)の旅団4(中:AWM の要約。旅団の割り当ては TODO(要裏取り))。
# 豪の旅団は1918年の半ばに大隊が1,000名を大きく割っていた(中:AWM)。戦力 0.75 は仮置き
units = [
    unit("au-9-bde", "au", "uk-inf-bde-1918", (START_X - 400, P["warfusee"][1] + 2200), 90, strength=0.75),
    unit("au-10-bde", "au", "uk-inf-bde-1918", (START_X - 400, P["warfusee"][1] + 500), 90, strength=0.75),
    unit("au-7-bde", "au", "uk-inf-bde-1918", (START_X - 400, P["marcelcave"][1] + 900), 90, strength=0.75),
    unit("au-5-bde", "au", "uk-inf-bde-1918", (START_X - 400, P["marcelcave"][1] - 900), 90, strength=0.75),
    # 第5戦車旅団の Mark V の大隊(豪軍団についた大隊の数・名前は TODO(要裏取り))
    unit("uk-tk-a", "au", "uk-tank-bn-mk5-1918", (START_X - 900, P["warfusee"][1] + 1300), 90),
    unit("uk-tk-b", "au", "uk-tank-bn-mk5-1918", (START_X - 900, P["marcelcave"][1]), 90),
    # 砲兵:豪軍団の野砲旅団(数は TODO(要裏取り)。第4軍は約2,000門と言われる)。ここでは野砲旅団6
    unit("au-fa-a", "au", "uk-rfa-bde-1918", S.offset(P["villers"], -1500, 2500), 90),
    unit("au-fa-b", "au", "uk-rfa-bde-1918", S.offset(P["villers"], -1500, 800), 90),
    unit("au-fa-c", "au", "uk-rfa-bde-1918", S.offset(P["villers"], -1500, -800), 90),
    unit("au-fa-d", "au", "uk-rfa-bde-1918", S.offset(P["villers"], -1500, -2500), 90),
    unit("au-fa-e", "au", "uk-rfa-bde-1918", S.offset(P["villers"], -2500, 1600), 90),
    unit("au-fa-f", "au", "uk-rfa-bde-1918", S.offset(P["villers"], -2500, -1600), 90),
    # 独第2軍の前線の師団の連隊(師団名は TODO(要裏取り))。インフルエンザと損耗で大隊は弱く、4月の進撃の後の浅い陣地(中:Wikipedia)
    unit("de-ir-n", "de", "de-ir-1918", (DE_FWD_X, P["warfusee"][1] + 1800), 270, entrenchment=2, strength=0.5),
    unit("de-ir-c", "de", "de-ir-1918", (DE_FWD_X, P["warfusee"][1] - 300), 270, entrenchment=2, strength=0.5),
    unit("de-ir-s", "de", "de-ir-1918", (DE_FWD_X, P["marcelcave"][1] - 800), 270, entrenchment=2, strength=0.5),
    # 予備の連隊(緑の線と赤の線の間)
    unit("de-ir-r", "de", "de-ir-1918", S.offset(P["bayonvillers"], 300, -300), 270, entrenchment=1, strength=0.5),
    # 砲兵:第2軍の砲は英の約半分以下(比は TODO(要裏取り))
    unit("de-art-a", "de", "de-art-abt-1918", S.offset(P["bayonvillers"], 1500, 1500), 270, strength=0.8),
    unit("de-art-b", "de", "de-art-abt-1918", S.offset(P["harbonnieres"], 500, 800), 270, strength=0.8),
]
# 独の兵は1918年の夏には疲れ切り、士気が落ちていた(中:Wikipedia「独軍の暗黒の日」)。前線の連隊を未熟とする(ゲームの見立て)
for u in units:
    if u["id"] in ("de-ir-n", "de-ir-c", "de-ir-s", "de-ir-r"):
        u["training"] = "green"
    if u["id"].startswith("au-") and u["id"].endswith("-bde"):
        u["training"] = "veteran"  # 豪軍団は1918年の英軍で最も攻めに長けた軍団の1つ(中:AWM)

# 両軍の線の間は4月の戦いの砲弾穴の地帯(狭い。幅は概略)
S.terrain("C", "cratered")
S.rect((START_X + 250, P["marcelcave"][1] - 2200), (DE_FWD_X + 250, P["warfusee"][1] + 2700), "C")
S.mark(P["villers"], "T", 1)

W, E = S.nodes["w_edge"], S.nodes["e_edge"]
# 第2波(第4師団・第5師団)は零時にヴィレール=ブルトンヌーの後ろに集まっていて、第1波の後から進み、緑の線で追い越した(07:15〜08:20。中:AWM)。
# 始めから出発線の約2.5km 後ろに置く(位置は概略)
for bid, dy in [("au-4-bde", 2000), ("au-12-bde", 800), ("au-8-bde", -700), ("au-15-bde", -1900)]:
    units.append(unit(bid, "au", "uk-inf-bde-1918", (START_X - 2600, P["villers"][1] + dy), 90, strength=0.75))
    units[-1]["training"] = "veteran"
# ホイペットの大隊は騎兵と組んで後から(TODO(要裏取り))
reinforcements = [
    L([("turn", 4), ("id", "uk-whippet"), ("side", "au"), ("toe", "uk-tank-bn-whippet-1918"), ("x", W["x"]), ("y", W["y"] - 500), ("facing", 90), ("strength", 0.5)]),
    # 独の予備の師団の連隊(午後。時刻・数は TODO(要裏取り))
    L([("turn", 7), ("id", "de-ir-x"), ("side", "de"), ("toe", "de-ir-1918"), ("x", E["x"]), ("y", E["y"]), ("facing", 270), ("strength", 0.6)]),
]

objectives = [
    objective("green", "緑の線(ラモット=ヴァルフュゼ)", P["warfusee"], 2, "de", 600),
    objective("marcelcave", "マルセルカーヴ", P["marcelcave"], 1, "de"),
    objective("bayonvillers", "赤の線(バイヨンヴィレール)", P["bayonvillers"], 2, "de"),
    objective("harbonnieres", "アルボニエール", P["harbonnieres"], 2, "de", 600),
    objective("blue", "青の線(外郭陣地)", BLUE, 2, "de", 700),
    objective("villers", "ヴィレール=ブルトンヌー", P["villers"], 1, "au", 800),
]

S.fill_terrain(19180808, hill=0.04, forest=0.05, scale_m=2500, keep=[(u["x"], u["y"]) for u in units] + [(o["x"], o["y"]) for o in objectives])

PRE = [L([("x", DE_FWD_X), ("y", P["warfusee"][1] + 1800)]), L([("x", DE_FWD_X), ("y", P["warfusee"][1] - 300)]), L([("x", DE_FWD_X), ("y", P["marcelcave"][1] - 800)]), L([("x", P["warfusee"][0]), ("y", P["warfusee"][1])]), L([("x", P["marcelcave"][0]), ("y", P["marcelcave"][1])])]

scenario = L(
    [
        ("id", "amiens-1918-08-08"),
        ("name", "アミアンの戦い 1918年8月8日(v0・概略図)"),
        (
            "description",
            "連合の百日攻勢の初日。試射なしの砲撃と朝霧の中、豪軍団が Mark V 戦車と並んでヴィレール=ブルトンヌーから東へ進む。"
            "緑・赤・青の線を1日で越えられるか。独軍は弱った師団で砲兵の線と予備で食い止める。",
        ),
        (
            "notes",
            "v0。高地・森は概略の自動生成で、史実の地形ではない。地図は座標が確かめられた6つの町と村と、概略の緑・赤・青の線。"
            "連合の砲撃は前もって標定した地点で表す(音源標定と地図の測量で、試射をせずに撃った)。朝の霧は8時に晴れる予定(時刻は仮置き)。"
            "豪の旅団は英の1918年の旅団の編制表で代え、戦力0.75。師団・部隊の名前・砲の数・戦車の大隊の数・独の兵力は仮置き。"
            "根拠は docs/research/amiens-1918-08.md。作り直しは tools/scenarios/build_amiens_1918_08_08.py。",
        ),
        (
            "packs",
            L(
                [
                    ("rules", "ww1"),
                    ("branches", "ww1-korea"),
                    ("weapons", ["ww1-korea-generic", "uk", "de"]),
                    ("toe", ["ww1-korea-generic", "uk", "de"]),
                ]
            ),
        ),
        ("sides", [L([("id", "au"), ("name", "豪軍団")]), L([("id", "de"), ("name", "ドイツ軍")])]),
        ("time", L([("turnSeconds", 3600), ("stepSeconds", 60), ("startHour", 4), ("startDate", "1918-08-08")])),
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
                                # 豪軍団:緑と赤の線で限定的、アルボニエールと青の線まで取れば決定的(史実)
                                ("au", L([("decisive", L([("required", ["green", "bayonvillers", "harbonnieres", "blue"])])), ("limited", L([("required", ["green", "bayonvillers"])])), ("urgency", 1.0)])),
                                # 独軍:赤の線から奥を保てば限定的、緑の線も保てば決定的
                                ("de", L([("decisive", L([("required", ["green", "bayonvillers", "harbonnieres"])])), ("limited", L([("required", ["bayonvillers", "harbonnieres"])]))])),
                            ]
                        ),
                    ),
                    # 指揮ポイント:豪軍団の攻撃は数日前から段取りを決めた計画どおりの攻撃(旅団ごとに線と時刻が決まっていた。中:AWM)。
                    # 部隊の数(豪20)に合わせて 10。独は弱った師団の 4(ゲームの見立て)
                    ("commandPoints", L([("au", 10), ("de", 4)])),
                    # 濃い朝霧(中:Wikipedia・AWM)。晴れた時刻は TODO(要裏取り)
                    ("weather", L([("initial", "fog"), ("changeChancePerHour", 0.0), ("minHoursBetweenChanges", 3), ("improveChance", 0.5), ("allowed", ["fog", "overcast"]), ("schedule", [L([("turn", 5), ("weather", "overcast"), ("allowed", ["overcast", "clear"])])])])),
                    # 連合の砲撃は試射なしで独の前線と村へ(中:Wikipedia。音源標定・閃光標定)
                    ("preRegistered", L([("au", PRE)])),
                    ("reinforcements", reinforcements),
                ]
            ),
        ),
        ("units", units),
        (
            "depots",
            [
                L([("id", "au-w"), ("side", "au"), ("nodeId", "w_edge"), ("ammoT", 300), ("fuelT", 40)]),
                L([("id", "de-e"), ("side", "de"), ("nodeId", "e_edge"), ("ammoT", 150), ("fuelT", 20)]),
            ],
        ),
    ]
)
scenario["historicalOutcome"] = L(
    [
        ("winner", "au"),
        ("level", "decisive"),
        ("summary", "霧の中で豪軍団は緑の線を07:15ごろ、赤の線を10:30ごろに取り、昼過ぎには青の線(アルボニエールの東)まで届いた。第4軍の全体で独は約27,000名(うち捕虜約12,000)と砲約400門を失い、ルーデンドルフは「独軍の暗黒の日」と書いた。戦車は414両が出て、翌日に動けたのは145両。"),
    ]
)
apply_names(scenario, {
    "au-9-bde": "第9旅団(第3師団)",
    "au-10-bde": "第10旅団(第3師団)",
    "au-7-bde": "第7旅団(第2師団)",
    "au-5-bde": "第5旅団(第2師団)",
    "au-4-bde": "第4旅団(第4師団)",
    "au-12-bde": "第12旅団(第4師団)",
    "au-8-bde": "第8旅団(第5師団)",
    "au-15-bde": "第15旅団(第5師団)",
    "uk-tk-a": "戦車大隊 甲(Mark V)",
    "uk-tk-b": "戦車大隊 乙(Mark V)",
    "uk-whippet": "ホイペットの大隊",
    "au-fa-a": "野砲旅団 甲",
    "au-fa-b": "野砲旅団 乙",
    "au-fa-c": "野砲旅団 丙",
    "au-fa-d": "野砲旅団 丁",
    "au-fa-e": "野砲旅団 戊",
    "au-fa-f": "野砲旅団 己",
    "de-ir-n": "前線の連隊(北)",
    "de-ir-c": "前線の連隊(中)",
    "de-ir-s": "前線の連隊(南)",
    "de-ir-r": "予備の連隊",
    "de-ir-x": "予備の師団の連隊",
    "de-art-a": "砲兵 甲",
    "de-art-b": "砲兵 乙",
})
# 上級部隊。旅団の師団への割り当ては AWM の要約(中)。独の師団の割り当ては確かめられないので仮のまとめ
scenario["formations"] = formations(
    scenario,
    [
        ("au-corps", "豪軍団", "au", None, ["au-fa-a", "au-fa-b", "au-fa-c", "au-fa-d", "au-fa-e", "au-fa-f"]),
        ("au-2d", "豪第2師団", "au", "au-corps", ["au-5-bde", "au-7-bde"]),
        ("au-3d", "豪第3師団", "au", "au-corps", ["au-9-bde", "au-10-bde"]),
        ("au-4d", "豪第4師団", "au", "au-corps", ["au-4-bde", "au-12-bde"]),
        ("au-5d", "豪第5師団", "au", "au-corps", ["au-8-bde", "au-15-bde"]),
        ("uk-5tb", "第5戦車旅団", "au", None, ["uk-tk-a", "uk-tk-b", "uk-whippet"]),
        ("de-2a", "独第2軍の前線の師団", "de", None, ["de-ir-n", "de-ir-c", "de-ir-s", "de-ir-r", "de-ir-x", "de-art-a", "de-art-b"]),
    ],
)
# 師団直轄の工兵・捜索は足さない(英の1918年の野戦工兵中隊・騎兵の編制表がまだなく、1941年のものになるため。TODO(要裏取り))
__import__("divisional_troops").SKIP["amiens-1918-08-08"] = {"第2師団", "第3師団", "第4師団", "第5師団", "豪第2師団", "豪第3師団", "豪第4師団", "豪第5師団"}
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {MAX_TURNS} ターン)")
