#!/usr/bin/env python3
"""
スターリングラードの工場地区 1942年10月14〜15日 のシナリオファイル(2人用 v0・概略図)を作る。

    python3 tools/scenarios/build_stalingrad_factories_1942_10_14.py

出力: data/scenarios/stalingrad-factories-1942-10-14.json

ユーザー判断(2026-12):1人用と4人用の大地図の中間の規模で、2人用の作戦を作る。各陣営2つの指揮区分。

スターリングラードの3度目の総攻撃。10月14日、第8航空軍団の爆撃と砲撃の後、第6軍は第14装甲師団・第305・第389歩兵師団の
戦闘団で北の工場地区を攻め、トラクター工場を守る第37親衛狙撃兵師団の第109・第114親衛狙撃兵連隊の境を破った。
夜までに独軍はトラクター工場を抜けてヴォルガ川の岸に出て、第62軍を2つに割った。北のゴロホフ集団(第124・第149狙撃兵旅団)は
スパルタノフカ・ルイノクで孤立し、南のバリカディ工場・赤い十月工場の前の第308・第95・第193狙撃兵師団は、ヴォルガ川の
東岸の砲兵に支えられて持ちこたえた。第37親衛狙撃兵師団はほぼ全滅した。

根拠と残りの裏取りは docs/research/stalingrad-factories-1942-10.md。工場・川岸・町並みの位置は記憶の緯度経度の概略、
部隊の位置・戦力・時刻の多くは TODO(要裏取り):出典候補 Glantz・House『Armageddon in Stalingrad』(スターリングラード三部作の2巻)、
Mark『Island of Fire』(バリカディ工場)、Chuikov『The Battle for Stalingrad』、Beevor『Stalingrad』。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, hold, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/stalingrad-factories-1942-10-14.json"

# 国ごとの実数の編制表(独 de・ソ su の1942年)と、1942年の独ソのパック(汎用の後ろに重ねる)
PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "ww2-1942-de-su", "de", "su"]),
        ("toe", ["ww1-korea-generic", "ww2-1942-de-su", "de", "su"]),
    ]
)

# 30km × 26km(400m のセル 75 × 65)。origin は地図の真ん中。東の4割はヴォルガ川と東岸
S = Sketch(origin=(48.770, 44.520), cols=75, rows=65, cell=400)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("stz", ("トラクター工場(スターリングラード・トラクター工場)", 48.786, 44.585)),
        ("volga_n", ("トラクター工場の東のヴォルガ川の岸", 48.784, 44.600)),
        ("barrikady", ("バリカディ工場", 48.765, 44.566)),
        ("red_october", ("赤い十月工場", 48.752, 44.553)),
        ("mamayev", ("ママイの丘(102.0高地)", 48.742, 44.537)),
        ("landing", ("第62軍の渡し場(赤い十月の東の岸)", 48.748, 44.570)),
        ("spartanovka", ("スパルタノフカ", 48.815, 44.610)),
        ("rynok", ("ルイノク", 48.835, 44.625)),
        ("gorodishche", ("ゴロディシチェ", 48.790, 44.470)),
        ("east_bank", ("ヴォルガ川の東岸(クラスナヤ・スロボダ)", 48.715, 44.620)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("H", "hill")
S.terrain("W", "large_river")
S.terrain("T", "town")
# 市街と工場(ヴォルガ川の西岸に沿った細長い町。廃墟の町並み。幅は概略)
S.line([at(48.690, 44.545), at(48.720, 44.535), at(48.745, 44.540), at(48.765, 44.552), at(48.785, 44.570), at(48.810, 44.595), at(48.835, 44.612)], "T", 2)
for k in ("gorodishche", "east_bank"):
    S.mark(P[k], "T", 1)
S.mark(P["mamayev"], "H", 1)
# ヴォルガ川(北北東から南南西へ。幅は約1.5km。位置は概略)。中洲は表さない
S.line([at(48.887, 44.678), at(48.850, 44.655), at(48.820, 44.632), at(48.795, 44.614), at(48.770, 44.598), at(48.745, 44.590), at(48.720, 44.585), at(48.690, 44.582), at(48.653, 44.582)], "W", 1)
S.fill_terrain(seed=1942101401, hill=0.12, forest=0.0, scale_m=1800, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "w_edge": S.snap((0, P["gorodishche"][1])),  # 西(独の後ろ。カラチの方)
    "nw_edge": S.snap((0, S.height - 2000)),  # 北西(第16装甲師団の方)
    "sw_edge": S.snap((0, 3000)),  # 南西(市の中心の方)
    "e_edge": S.snap((S.width, P["east_bank"][1])),  # 東(ソ連の後ろ。アフトゥバの方)
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("w_edge", "gorodishche"), ("gorodishche", "stz"), ("gorodishche", "barrikady"), ("nw_edge", "spartanovka"),
    ("stz", "volga_n"), ("stz", "barrikady"), ("barrikady", "red_october"), ("red_october", "mamayev"), ("red_october", "landing"),
    ("stz", "spartanovka"), ("spartanovka", "rynok"), ("sw_edge", "mamayev"), ("east_bank", "e_edge"),
]:
    S.road(a, b)
# 渡し(夜の小舟と汽船。昼は航空攻撃で使いにくい)。運べる量は小さい(仮置き。TODO(要裏取り))
S.road("east_bank", "landing", cap=10)
S.road("east_bank", "volga_n", cap=4)

# 時間:14日 07:00〜15日 17:00。昼は 06:00〜17:00、夜は13時間を1ターン
D = Days("1942-10-14", 7, 6, 17, 2)

DE = [
    # ======== 北の攻め:第14装甲師団・第389歩兵師団(トラクター工場へ)。戦力は9月からの市街戦で落ちていた(TODO(要裏取り)) ========
    unit("de-14pz-pz36", "de", "de-pz-regt-1942", at(48.785, 44.520), 90, training="veteran", name="第36戦車連隊(第14装甲師団)", strength=0.35),
    unit("de-14pz-103", "de", "de-schuetzen-regt-1942", at(48.790, 44.528), 90, training="veteran", name="第103装甲擲弾兵連隊(第14装甲師団)", strength=0.6),
    unit("de-14pz-108", "de", "de-schuetzen-regt-1942", at(48.778, 44.528), 90, training="veteran", name="第108装甲擲弾兵連隊(第14装甲師団)", strength=0.6),
    unit("de-389-544", "de", "de-ir-1942", at(48.800, 44.535), 110, training="regular", name="第544歩兵連隊(第389歩兵師団)", strength=0.5),
    unit("de-389-546", "de", "de-ir-1942", at(48.808, 44.545), 110, training="regular", name="第546歩兵連隊(第389歩兵師団)", strength=0.5),
    unit("de-stug244", "de", "de_stug_battalion_1942", at(48.792, 44.515), 90, training="veteran", name="第244突撃砲大隊", strength=0.6),
    unit("de-pi-north", "de", "de-pi-bn-1940", at(48.795, 44.520), 90, training="regular", name="工兵大隊(北の攻め)", strength=0.6),
    # ======== 南の攻め:第305歩兵師団・第24装甲師団の一部・第100猟兵師団(バリカディ工場・赤い十月工場の前) ========
    unit("de-305-576", "de", "de-ir-1942", at(48.772, 44.522), 90, training="regular", name="第576歩兵連隊(第305歩兵師団)", strength=0.7),
    unit("de-305-577", "de", "de-ir-1942", at(48.765, 44.520), 90, training="regular", name="第577歩兵連隊(第305歩兵師団)", strength=0.7),
    unit("de-305-578", "de", "de-ir-1942", at(48.758, 44.515), 90, training="regular", name="第578歩兵連隊(第305歩兵師団)", strength=0.7),
    unit("de-24pz-21", "de", "de-schuetzen-regt-1942", at(48.750, 44.508), 90, training="veteran", name="第21装甲擲弾兵連隊(第24装甲師団)", strength=0.35),
    unit("de-100j", "de", "de-ir-1942", at(48.740, 44.500), 90, training="regular", name="第100猟兵師団の連隊(ママイの丘の西)", strength=0.5, entrenchment=2),
    unit("de-stug245", "de", "de_stug_battalion_1942", at(48.768, 44.505), 90, training="veteran", name="第245突撃砲大隊", strength=0.5),
    # ======== 砲兵(第51軍団) ========
    unit("de-art1", "de", "de-art-abt-sfh18", at(48.790, 44.470), 90, name="第51軍団の重砲の大隊"),
    unit("de-art2", "de", "de-art-abt-lefh18", at(48.770, 44.475), 90, name="第305歩兵師団砲兵の大隊"),
    unit("de-art3", "de", "de-art-abt-lefh18", at(48.800, 44.480), 90, name="第389歩兵師団砲兵の大隊"),
    unit("de-werfer", "de", "de-werfer-regt-1943", at(48.780, 44.460), 90, name="第2ネーベルヴェルファー連隊"),
]
units = list(DE)

SU = [
    # 14日の朝の爆撃と砲撃(第37親衛狙撃兵師団の前の陣地を砕いた)は、北の守りの始めの士気と陣地で表す(仮置き)
    # ======== 第62軍(チュイコフ)の北:第37親衛・第112狙撃兵師団・第84戦車旅団・ゴロホフ集団 ========
    unit("su-37g-109", "su", "su-rifle-regt-1942", at(48.783, 44.562), 270, training="veteran", name="第109親衛狙撃兵連隊(第37親衛狙撃兵師団)", strength=0.5, entrenchment=2, morale=0.5),
    unit("su-37g-114", "su", "su-rifle-regt-1942", at(48.792, 44.570), 270, training="veteran", name="第114親衛狙撃兵連隊(第37親衛狙撃兵師団)", strength=0.5, entrenchment=2, morale=0.5),
    unit("su-37g-118", "su", "su-rifle-regt-1942", at(48.775, 44.560), 270, training="veteran", name="第118親衛狙撃兵連隊(第37親衛狙撃兵師団)", strength=0.4, entrenchment=2, morale=0.5),
    unit("su-112rd", "su", "su-rifle-regt-1942", at(48.787, 44.582), 270, training="regular", name="第112狙撃兵師団(トラクター工場の中)", strength=0.35, entrenchment=2, morale=0.6),
    unit("su-84tb", "su", "su-tank-bde-1942", at(48.780, 44.575), 270, training="regular", name="第84戦車旅団(埋めた戦車)", strength=0.4, entrenchment=2, morale=0.6),
    unit("su-124rb", "su", "su-rifle-regt-1942", at(48.812, 44.598), 270, training="regular", name="第124狙撃兵旅団(ゴロホフ集団。スパルタノフカ)", strength=0.6, entrenchment=2),
    unit("su-149rb", "su", "su-rifle-regt-1942", at(48.830, 44.612), 300, training="regular", name="第149狙撃兵旅団(ゴロホフ集団。ルイノク)", strength=0.5, entrenchment=2),
    # ======== 南:バリカディ工場・赤い十月工場・ママイの丘 ========
    unit("su-308rd", "su", "su-rifle-regt-1942", at(48.765, 44.552), 270, training="regular", name="第308狙撃兵師団(グルチエフ。バリカディ工場)", strength=0.4, entrenchment=3),
    unit("su-95rd", "su", "su-rifle-regt-1942", at(48.770, 44.560), 270, training="regular", name="第95狙撃兵師団(バリカディの北)", strength=0.4, entrenchment=2),
    unit("su-193rd", "su", "su-rifle-regt-1942", at(48.755, 44.545), 270, training="regular", name="第193狙撃兵師団(赤い十月の前)", strength=0.4, entrenchment=3),
    unit("su-39g", "su", "su-rifle-regt-1942", at(48.750, 44.555), 270, training="veteran", name="第39親衛狙撃兵師団(赤い十月工場)", strength=0.5, entrenchment=3),
    unit("su-284rd", "su", "su-rifle-regt-1942", at(48.742, 44.545), 270, training="veteran", name="第284狙撃兵師団(ママイの丘の東の斜面)", strength=0.5, entrenchment=3),
    # ======== ヴォルガ川の東岸の砲兵(第62軍・前線の砲兵集団) ========
    unit("su-art1", "su", "su-art-bn-m30", at(48.770, 44.640), 270, name="東岸の砲兵集団(122mm 榴弾砲)"),
    unit("su-art2", "su", "su-art-bn-m30", at(48.740, 44.630), 270, name="東岸の砲兵集団(122mm 榴弾砲。第2)"),
    unit("su-art3", "su", "su_artillery_battalion_1942", at(48.800, 44.660), 270, name="東岸の砲兵集団(76mm・重砲)"),
]
units += SU

reinforcements = [
    # 夜に渡し場へ渡った増援(第138狙撃兵師団=リュドニコフの第1梯団は15〜16日の夜。TODO(要裏取り):時刻と人数)
    reinforcement("su-138rd", "su", "su-rifle-regt-1942", P["landing"], 270, D.turn(2, 6), "第138狙撃兵師団の第1梯団(夜に渡った)", training="regular", strength=0.5),
    reinforcement("su-37g-repl", "su", "su-rifle-regt-1942", P["landing"], 270, D.turn(2, 6), "夜に渡った補充(第37親衛の工兵・訓練大隊)", training="green", strength=0.3),
    # 独の後続:第24装甲師団の残り・第389歩兵師団の第545連隊(15日)
    reinforcement("de-24pz-pz24", "de", "de-pz-regt-1942", EDGES["w_edge"], 90, D.turn(1, 12), "第24戦車連隊(第24装甲師団)", training="veteran", strength=0.3),
    reinforcement("de-389-545", "de", "de-ir-1942", EDGES["nw_edge"], 110, D.turn(2, 6), "第545歩兵連隊(第389歩兵師団)", training="regular", strength=0.5),
    reinforcement("de-24pz-26", "de", "de-schuetzen-regt-1942", EDGES["w_edge"], 90, D.turn(2, 7), "第26装甲擲弾兵連隊(第24装甲師団)", training="veteran", strength=0.35),
]

objectives = [
    objective("stz", "トラクター工場", P["stz"], 3, "su", 700),
    objective("volga_n", "トラクター工場の東の岸", P["volga_n"], 2, "su", 500),
    objective("barrikady", "バリカディ工場", P["barrikady"], 2, "su", 600),
    objective("red_october", "赤い十月工場", P["red_october"], 1, "su", 600),
    objective("landing", "第62軍の渡し場", P["landing"], 2, "su", 500),
    objective("mamayev", "ママイの丘", P["mamayev"], 1, "su", 500),
]
HOLDS = [hold(o["id"], o["weight"]) for o in objectives]
victory = L(
    [
        (
            "de",
            side_victory(
                HOLDS + [enemy_loss(2, 0.5)],
                (8, ["hold:stz", "hold:volga_n", "hold:barrikady"]),
                (4, ["hold:stz"]),
                urgency=1.0,
            ),
        ),
        (
            "su",
            side_victory(
                HOLDS + [enemy_loss(2, 0.3, "de-loss")],
                (10, ["hold:stz", "hold:barrikady", "hold:landing"]),
                (6, ["hold:stz", "hold:landing"]),
            ),
        ),
    ]
)

COMMANDS = [
    ("de-north", "de", "第14装甲・第389歩兵師団(トラクター工場・ヴォルガ川の岸)", ["de-14pz", "de-389"]),
    ("de-south", "de", "第305歩兵・第24装甲・第100猟兵師団と軍団砲兵(バリカディ工場・赤い十月工場)", ["de-305", "de-24pz", "de-li-art"]),
    ("su-north", "su", "第37親衛・第112狙撃兵師団・第84戦車旅団・ゴロホフ集団(トラクター工場・北)", ["su-37g", "su-north-f", "su-gorokhov"]),
    ("su-south", "su", "第308・第95・第193・第39親衛・第284狙撃兵師団と東岸の砲兵(バリカディ・赤い十月・渡し場)", ["su-south-f", "su-art"]),
]

FORMATIONS = [
    ("de-6a", "第6軍(パウルス)", "de", None, []),
    ("de-li", "第51軍団(ザイドリッツ)", "de", "de-6a", []),
    ("de-14pz", "第14装甲師団(ハイム)", "de", "de-li", ["de-14pz-pz36", "de-14pz-103", "de-14pz-108", "de-stug244", "de-pi-north"]),
    ("de-389", "第389歩兵師団(イェネッケ)", "de", "de-li", ["de-389-544", "de-389-546", "de-389-545"]),
    ("de-305", "第305歩兵師団(オッペンレンダー)", "de", "de-li", ["de-305-576", "de-305-577", "de-305-578", "de-stug245"]),
    ("de-24pz", "第24装甲師団と第100猟兵師団", "de", "de-li", ["de-24pz-21", "de-24pz-pz24", "de-24pz-26", "de-100j"]),
    ("de-li-art", "第51軍団の砲兵", "de", "de-li", ["de-art1", "de-art2", "de-art3", "de-werfer"]),
    ("su-62a", "第62軍(チュイコフ)", "su", None, []),
    ("su-37g", "第37親衛狙撃兵師団(ジョルデフ)", "su", "su-62a", ["su-37g-109", "su-37g-114", "su-37g-118", "su-37g-repl"]),
    ("su-north-f", "第112狙撃兵師団と第84戦車旅団", "su", "su-62a", ["su-112rd", "su-84tb"]),
    ("su-gorokhov", "ゴロホフ集団", "su", "su-62a", ["su-124rb", "su-149rb"]),
    ("su-south-f", "第62軍の南(バリカディ・赤い十月・ママイの丘)", "su", "su-62a", ["su-308rd", "su-95rd", "su-193rd", "su-39g", "su-284rd", "su-138rd"]),
    ("su-art", "ヴォルガ川の東岸の砲兵集団", "su", "su-62a", ["su-art1", "su-art2", "su-art3"]),
]

# ソ連の師団は1師団を1つの駒(9月からの市街戦の残り)にしたので、師団直轄の工兵・捜索・対空はその駒に含めて足さない
__import__("divisional_troops").SKIP["stalingrad-factories-1942-10-14"] = {
    "第37親衛狙撃兵師団", "第112狙撃兵師団", "第308狙撃兵師団", "第95狙撃兵師団", "第193狙撃兵師団", "第39親衛狙撃兵師団", "第284狙撃兵師団", "第138狙撃兵師団",
}

scenario = write_scenario(
    OUT,
    sid="stalingrad-factories-1942-10-14",
    name="スターリングラードの工場地区 1942年10月14〜15日(2人用 v0・概略図)",
    description=(
        "スターリングラードの3度目の総攻撃。第8航空軍団の爆撃の後、第6軍は第14装甲・第305・第389歩兵師団で北の工場地区を攻める。"
        "トラクター工場を守る第37親衛狙撃兵師団の前で、独はヴォルガ川の岸まで抜けて第62軍を割れるか。"
        "ソ連は廃墟の工場と、ヴォルガ川の東岸の砲兵と、夜の渡しで持ちこたえる。"
        "30×26kmに両軍あわせて約35の連隊・大隊。各陣営2つの指揮区分で、1対1でも2人で1つの陣営を受け持っても遊べる。"
    ),
    notes=(
        "2人用 v0(ユーザー判断 2026-12)。工場・川岸・町並みの位置は概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り)。"
        "勝利条件・指揮ポイント・補給量・航空は仮置き。根拠は docs/research/stalingrad-factories-1942-10.md。"
        "作り直しは tools/scenarios/build_stalingrad_factories_1942_10_14.py。"
    ),
    packs=PACKS,
    sides=[("de", "ドイツ軍", "de"), ("su", "ソ連軍", "su")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("de", 20), ("su", 14)]),
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.03), ("minHoursBetweenChanges", 6), ("improveChance", 0.6), ("allowed", ["clear", "overcast"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[
        depot("de-west", "de", "w_edge", 400, 150, 150, 50),
        depot("su-east", "su", "e_edge", 400, 40, 150, 10),
    ],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "de",
        "limited",
        "14日、爆撃と砲撃の後、第14装甲師団と第305歩兵師団の戦闘団は第37親衛狙撃兵師団の連隊の境を破り、夜までにトラクター工場を抜けて"
        "ヴォルガ川の岸に出た。第62軍は南北に割られ、ゴロホフ集団はスパルタノフカで孤立した。第37親衛狙撃兵師団はほぼ全滅した。"
        "バリカディ工場と赤い十月工場は落ちず、東岸の砲兵と夜の渡しで第62軍は持ちこたえた。",
    ),
)

# 航空司令部(盤の外)。第8航空軍団(14日は約3000回の出撃とされる。TODO(要裏取り):機数。出典候補 Hayward『Stopped at Stalingrad』)と
# ソ連の第8航空軍(TODO(要裏取り))
add_air_forces(
    scenario,
    [
        (
            "de-air", "de", "第8航空軍団", 90000,
            [("sb", "急降下爆撃機(Ju 87)", "gen_air_fighter_bomber", 60), ("ft", "戦闘機(Bf 109)", "gen_air_fighter", 30)],
            (0.35, 0.6),
            "機数は仮置き。TODO(要裏取り)",
        ),
        (
            "su-air", "su", "第8航空軍", 80000,
            [("sh", "襲撃機(Il-2)", "gen_air_fighter_bomber", 30), ("ft", "戦闘機(Yak-1・LaGG-3)", "gen_air_fighter", 30)],
            (0.1, 0.3),
            "機数は仮置き。TODO(要裏取り)",
        ),
    ],
)
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 独 {count(scenario['units'], scenario['rules']['reinforcements'], 'de')}・ソ {count(scenario['units'], scenario['rules']['reinforcements'], 'su')})")
