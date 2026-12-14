#!/usr/bin/env python3
"""
エリニャの突出部 1941年8月30日〜9月1日 のシナリオファイル(2人用 v0・概略図)を作る。

    python3 tools/scenarios/build_yelnya_1941_08_30.py

出力: data/scenarios/yelnya-1941-08-30.json

ユーザー判断(2026-12):1人用・2人用・4人用の作戦を6つずつ。これは2人用(各陣営2つの指揮区分)。

スモレンスクの戦いの終わり。独第4軍はスモレンスクの南東、エリニャのまわりにデスナ川へ向けた半円の突出部を張り出していた。
予備方面軍(ジューコフ)の第24軍(ラクーチン)は8月30日、突出部の両肩を攻めて中の独第20軍団を囲もうとした。
突出部を守ったのは、装甲部隊と入れ替わった独の歩兵師団で、陣地と砲で何日も持ちこたえた。
9月5〜6日、独軍は突出部を捨てて退き、6日に第24軍はエリニャに入った。赤軍の初めての大きな反攻の成功とされ、
2つの師団が最初の親衛狙撃兵師団になった。8月30日〜9月8日の赤軍の損害は約3万2千人と見積もられる。

部隊は国ごとの実数の編制表。ソ連の狙撃兵師団は1師団を2つの駒、独の歩兵師団は1師団を2つの駒。
根拠と残りの裏取りは docs/research/yelnya-1941-08.md。地名・突出部の形は概略、師団の顔ぶれ・位置・戦力・時刻の多くは TODO(要裏取り):
出典候補 Glantz『Barbarossa Derailed』2巻、Wikipedia『Yelnya offensive』、McTaggart「Meat Grinder at Yelnya」(Warfare History Network)。
"""

import json
import math
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, hold, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/yelnya-1941-08-30.json"

PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "ww2-1942-de-su", "de", "su"]),
        ("toe", ["ww1-korea-generic", "ww2-1942-de-su", "de", "su"]),
    ]
)

# 36km × 30km(400m のセル 90 × 75)。エリニャは地図の西寄り、突出部は東へ張り出す
S = Sketch(origin=(54.575, 33.230), cols=90, rows=75, cell=400)


def at(lat, lon):
    return S.at(lat, lon)


YELNYA = at(54.570, 33.170)
# 突出部の前線:エリニャを中心に半径約11km の半円(東向き)。肩は北と南(概略。TODO(要裏取り):8月30日の前線)
R_FRONT = 11000


def arc(deg, r=R_FRONT):
    """エリニャから方位 deg(0=北・90=東)・距離 r の点"""
    return (round(YELNYA[0] + math.sin(math.radians(deg)) * r), round(YELNYA[1] + math.cos(math.radians(deg)) * r))


PLACES = L(
    [
        ("yelnya", ("エリニャ", None)),
        ("n_shoulder", ("北の肩(ウスチノヴォの高み)", arc(10))),
        ("s_shoulder", ("南の肩(レオノヴォ)", arc(170))),
        ("tip", ("突出部の先(ウシャコヴォ)", arc(90))),
        ("ne", ("北東の村(ヴィドリノ)", arc(50))),
        ("se", ("南東の村(クレミャチノ)", arc(130))),
        ("rail", ("エリニャの西の鉄道の分かれ", None)),
    ]
)
P = {k: (v[1] if v[1] else None) for k, v in PLACES.items()}
P["yelnya"] = YELNYA
P["rail"] = (YELNYA[0] - 6000, YELNYA[1] + 1500)

S.terrain("T", "town")
S.terrain("F", "forest")
S.terrain("H", "hill")
S.terrain("R", "river")
# デスナ川(突出部の東の外を南北に)とウストロム川(エリニャの東)。概略
S.line([at(54.720, 33.430), at(54.620, 33.420), at(54.520, 33.410), at(54.430, 33.400)], "R", 0)
S.line([at(54.650, 33.200), at(54.600, 33.210), at(54.560, 33.215), at(54.500, 33.230)], "R", 0)
S.mark(YELNYA, "T", 2)
for k in ("n_shoulder", "s_shoulder", "tip", "ne", "se"):
    S.mark(P[k], "T", 0)
S.mark(P["n_shoulder"], "H", 2)
S.fill_terrain(seed=1941083001, hill=0.06, forest=0.18, scale_m=2500, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {"w_edge": S.snap((0, YELNYA[1])), "e_edge": S.snap((S.width, YELNYA[1])), "ne_edge": S.snap((S.width - 3000, S.height)), "se_edge": S.snap((S.width - 3000, 0)), "n_edge": S.snap((YELNYA[0], S.height)), "s_edge": S.snap((YELNYA[0], 0))}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("w_edge", "rail"), ("rail", "yelnya"), ("yelnya", "tip"), ("tip", "e_edge"), ("yelnya", "n_shoulder"), ("n_shoulder", "n_edge"), ("yelnya", "s_shoulder"),
    ("s_shoulder", "s_edge"), ("n_shoulder", "ne"), ("ne", "tip"), ("tip", "se"), ("se", "s_shoulder"), ("ne", "ne_edge"), ("se", "se_edge"),
]:
    S.road(a, b)

# 時間:30日 07:00〜9月1日 20:00。昼は 05:00〜20:00、夜は9時間を1ターン
D = Days("1941-08-30", 7, 5, 20, 3)


def out_of(deg, extra):
    return arc(deg, R_FRONT + extra)


def face_in(deg):
    return (deg + 180) % 360


SU = []
# ======== 第24軍(ラクーチン)。北の組:第107・第100狙撃兵師団と第102戦車師団。南の組:第19・第120・第103・第309狙撃兵師団 ========
for uid, nm, deg, tr in [
    ("su-107-a", "第107狙撃兵師団(第1)", 0, "regular"), ("su-107-b", "第107狙撃兵師団(第2)", 20, "regular"),
    ("su-100-a", "第100狙撃兵師団(第1)", 40, "regular"), ("su-100-b", "第100狙撃兵師団(第2)", 60, "regular"),
    ("su-103", "第103狙撃兵師団", 90, "green"),
    ("su-19-a", "第19狙撃兵師団(第1)", 120, "green"), ("su-19-b", "第19狙撃兵師団(第2)", 140, "green"),
    ("su-120-a", "第120狙撃兵師団(第1)", 160, "regular"), ("su-120-b", "第120狙撃兵師団(第2)", 180, "regular"),
    ("su-309", "第309狙撃兵師団", 195, "green"),
]:
    SU.append(unit(uid, "su", "su-rifle-regt-1941", out_of(deg, 1500), face_in(deg), name=nm, training=tr, strength=0.8))
SU += [
    unit("su-102td-a", "su", "su-bt-tank-bn-1941", out_of(25, 4000), 205, "column", name="第102戦車師団の戦車(BT)", training="green", strength=0.6),
    unit("su-102td-b", "su", "su-lt-tank-bn-1941", out_of(45, 4500), 225, "column", name="第102戦車師団の戦車(T-26)", training="green", strength=0.5),
    unit("su-106md", "su", "su-rifle-regt-1941", out_of(150, 4500), 330, "column", name="第106自動車化師団", training="green", strength=0.6),
    unit("su-art-n", "su", "su-art-bn-m30", out_of(30, 5000), 210, name="第24軍の砲兵(北。122mm)"),
    unit("su-art-c", "su", "su_artillery_battalion_1942", out_of(90, 5000), 270, name="第24軍の砲兵(東。76mm)"),
    unit("su-art-s", "su", "su-art-bn-m30", out_of(150, 5000), 330, name="第24軍の砲兵(南。122mm)"),
    unit("su-art-rgk", "su", "su-art-bn-m30", out_of(60, 6000), 240, name="最高司令部予備の砲兵連隊(152mm を 122mm で代える)"),
]
units = list(SU)

DE = []
# ======== 独第20軍団(マテルナ)。北から第78・第15・第137・第268・第292歩兵師団(TODO(要裏取り):師団の受け持ち) ========
for uid, nm, deg in [
    ("de-78-a", "第78歩兵師団(第1)", 5), ("de-78-b", "第78歩兵師団(第2)", 30),
    ("de-15-a", "第15歩兵師団(第1)", 55), ("de-15-b", "第15歩兵師団(第2)", 80),
    ("de-137-a", "第137歩兵師団(第1)", 105), ("de-137-b", "第137歩兵師団(第2)", 130),
    ("de-268", "第268歩兵師団", 155), ("de-292", "第292歩兵師団", 178),
]:
    DE.append(unit(uid, "de", "de-ir-1939", arc(deg, R_FRONT - 600), deg, name=nm, training="veteran", strength=0.75, entrenchment=2))
DE += [
    unit("de-art-n", "de", "de-art-abt-lefh18", arc(35, 6000), 35, name="砲兵(北。第78・第15師団)", strength=0.8),
    unit("de-art-c", "de", "de-art-abt-sfh18", arc(90, 5500), 90, name="軍団の重砲(150mm)", strength=0.8),
    unit("de-art-s", "de", "de-art-abt-lefh18", arc(145, 6000), 145, name="砲兵(南。第137・第268師団)", strength=0.8),
    unit("de-stug", "de", "de-stug-abt-1941", arc(90, 3000), 90, name="第202突撃砲大隊(予備)", training="veteran", strength=0.6),
    unit("de-res", "de", "de-ir-1939", P["yelnya"], 90, "column", name="第20軍団の予備の連隊(エリニャ)", training="veteran", strength=0.6),
]
units += DE

reinforcements = [
    reinforcement("su-303", "su", "su-rifle-regt-1941", EDGES["ne_edge"], 225, D.turn(2, 5), "第303狙撃兵師団(北東から)", training="green", strength=0.7),
    reinforcement("su-art2", "su", "su-art-bn-m30", EDGES["e_edge"], 270, D.turn(2, 5), "第24軍の砲兵(増援)", training="regular"),
    reinforcement("de-263", "de", "de-ir-1939", EDGES["w_edge"], 90, D.turn(2, 8), "第263歩兵師団の連隊(西から)", training="veteran", strength=0.7),
    reinforcement("de-art-w", "de", "de-art-abt-lefh18", EDGES["w_edge"], 90, D.turn(3, 6), "第4軍の砲兵(増援)", strength=0.8),
]

objectives = [
    objective("yelnya", "エリニャ", P["yelnya"], 3, "de", 900),
    objective("n_shoulder", "北の肩", P["n_shoulder"], 2, "de", 700),
    objective("s_shoulder", "南の肩", P["s_shoulder"], 2, "de", 700),
    objective("tip", "突出部の先", P["tip"], 1, "de", 700),
    objective("rail", "エリニャの西の鉄道の分かれ", P["rail"], 2, "de", 700),
]
HOLDS = [hold(o["id"], o["weight"]) for o in objectives]
victory = L(
    [
        ("su", side_victory(HOLDS + [enemy_loss(2, 0.35, "de-loss")], (8, ["hold:yelnya", "hold:n_shoulder", "hold:s_shoulder"]), (4, ["hold:tip"]), urgency=1.0)),
        ("de", side_victory(HOLDS + [enemy_loss(2, 0.3, "su-loss")], (9, ["hold:yelnya", "hold:n_shoulder", "hold:s_shoulder", "hold:tip"]), (5, ["hold:yelnya", "hold:n_shoulder", "hold:s_shoulder"]))),
    ]
)

COMMANDS = [
    ("su-north", "su", "北の組(第107・第100狙撃兵師団・第102戦車師団)", ["su-n-f", "su-102-f"]),
    ("su-south", "su", "南と東の組(第19・第120・第103・第309狙撃兵師団・砲兵)", ["su-s-f", "su-art-f"]),
    ("de-north", "de", "突出部の北半分(第78・第15歩兵師団)", ["de-78-f", "de-15-f"]),
    ("de-south", "de", "突出部の南半分(第137・第268・第292歩兵師団)", ["de-137-f", "de-268-f", "de-292-f", "de-corps-f"]),
]
FORMATIONS = [
    ("su-24a", "第24軍(ラクーチン)", "su", None, []),
    ("su-n-f", "北の組", "su", "su-24a", ["su-107-a", "su-107-b", "su-100-a", "su-100-b", "su-303"]),
    ("su-102-f", "第102戦車師団", "su", "su-24a", ["su-102td-a", "su-102td-b", "su-art-n", "su-art-rgk"]),
    ("su-s-f", "南と東の組", "su", "su-24a", ["su-103", "su-19-a", "su-19-b", "su-120-a", "su-120-b", "su-309", "su-106md"]),
    ("su-art-f", "第24軍の砲兵", "su", "su-24a", ["su-art-c", "su-art-s", "su-art2"]),
    ("de-20k", "第20軍団(マテルナ)", "de", None, []),
    ("de-78-f", "第78歩兵師団", "de", "de-20k", ["de-78-a", "de-78-b", "de-art-n"]),
    ("de-15-f", "第15歩兵師団", "de", "de-20k", ["de-15-a", "de-15-b"]),
    ("de-137-f", "第137歩兵師団", "de", "de-20k", ["de-137-a", "de-137-b", "de-art-s"]),
    ("de-268-f", "第268歩兵師団", "de", "de-20k", ["de-268"]),
    ("de-292-f", "第292歩兵師団", "de", "de-20k", ["de-292"]),
    ("de-corps-f", "第20軍団の直轄", "de", "de-20k", ["de-art-c", "de-stug", "de-res", "de-263", "de-art-w"]),
]
# 1師団を1〜2つの駒にした両軍の師団には師団直轄の部隊を足さない
__import__("divisional_troops").SKIP["yelnya-1941-08-30"] = {
    "第107狙撃兵師団", "第100狙撃兵師団", "第103狙撃兵師団", "第19狙撃兵師団", "第120狙撃兵師団", "第309狙撃兵師団", "第303狙撃兵師団", "第102戦車師団", "第106自動車化師団",
    "第78歩兵師団", "第15歩兵師団", "第137歩兵師団", "第268歩兵師団", "第292歩兵師団", "第263歩兵師団",
}

scenario = write_scenario(
    OUT,
    sid="yelnya-1941-08-30",
    name="エリニャの突出部 1941年8月30日〜9月1日(2人用 v0・概略図)",
    description=(
        "スモレンスクの戦いの終わり。独第4軍がデスナ川へ向けて張り出したエリニャの突出部を、ジューコフの予備方面軍の第24軍が両肩から攻め、"
        "中の独第20軍団を囲もうとする。陣地にこもった独の歩兵師団と砲は、数で勝る赤軍の攻撃に耐えられるか。"
        "36×30kmに両軍あわせて約35の連隊・師団。各陣営2つの指揮区分で、1対1でも2人で1つの陣営を受け持っても遊べる。"
    ),
    notes=(
        "2人用 v0(ユーザー判断 2026-12)。突出部の形は半円の概略、師団の顔ぶれ・位置・戦力・時刻の多くは TODO(要裏取り)。"
        "勝利条件・指揮ポイント・補給量・航空は仮置き。根拠は docs/research/yelnya-1941-08.md。作り直しは tools/scenarios/build_yelnya_1941_08_30.py。"
    ),
    packs=PACKS,
    sides=[("su", "ソ連軍", "su"), ("de", "ドイツ軍", "de")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("su", 14), ("de", 12)]),
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.04), ("minHoursBetweenChanges", 6), ("improveChance", 0.6), ("allowed", ["clear", "overcast", "rain"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[
        depot("su-east", "su", "e_edge", 600, 150, 200, 40),
        depot("su-ne", "su", "ne_edge", 300, 80, 100, 20),
        depot("su-se", "su", "se_edge", 300, 80, 100, 20),
        depot("de-west", "de", "w_edge", 500, 100, 150, 30),
    ],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "su",
        "limited",
        "8月30日からの第24軍の攻撃は、陣地にこもった独の歩兵師団に大きな損害を出しながら少しずつ両肩を押した。9月5〜6日、独軍は突出部を捨てて退き、"
        "6日に第24軍はエリニャに入った。中の独軍は囲めなかった。8月30日〜9月8日の赤軍の損害は約3万2千人と見積もられる。",
    ),
)
add_air_forces(
    scenario,
    [
        ("su-vvs", "su", "予備方面軍の航空隊", 80000, [("il2", "Il-2・旧式の攻撃機", "gen_air_attack", 30), ("fi", "戦闘機(I-16・MiG-3)", "gen_air_fighter", 40)], (0.2, 0.4), "仮置き"),
        ("de-lf2", "de", "第2航空艦隊の一部", 120000, [("stg", "Ju 87", "gen_air_dive_bomber", 30), ("jg", "Bf 109", "gen_air_fighter", 30)], (0.1, 0.3), "主力は南(キエフ)へ回っていた。仮置き"),
    ],
)
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 ソ {count(scenario['units'], scenario['rules']['reinforcements'], 'su')}・独 {count(scenario['units'], scenario['rules']['reinforcements'], 'de')})")
