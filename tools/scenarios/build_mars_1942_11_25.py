#!/usr/bin/env python3
"""
火星作戦・ヴァズザ川の突破 1942年11月25〜28日 のシナリオファイル(4人用・大地図 v0・概略図)を作る。

    python3 tools/scenarios/build_mars_1942_11_25.py

出力: data/scenarios/mars-1942-11-25.json

ユーザー判断(2026-12):1人用・2人用・4人用の作戦を6つずつ。これは4人用(各陣営4つの指揮区分)。

天王星作戦の6日後、ジューコフが指揮した西部方面軍・カリーニン方面軍のルジェフ突出部への攻勢(火星作戦)。
突出部の東の肩では、西部方面軍の第20軍(キリュヒン)がヴァズザ川の橋頭堡から西へ攻め、ヴァズザ川とオスガ川の間の独第39装甲軍団
(フォン・アルニム。第102・第78歩兵師団)の陣地を破って、ルジェフ〜シチョフカの鉄道を断とうとした。霧と雪で砲撃は効かず、
第1梯団の狙撃兵師団は大きな損害を出した。第6戦車軍団と第2親衛騎兵軍団は狭い突破口から鉄道の近くまで出たが、
第5装甲師団と、北から来た第9装甲師団・グロースドイッチュラントの反撃で切られ、作戦は12月に失敗に終わった。

部隊はソ連の狙撃兵連隊・戦車旅団・騎兵師団と独の連隊・大隊(国ごとの実数の編制表と1942年の独ソのパック)。
根拠と残りの裏取りは docs/research/mars-1942-11.md。地名・川の位置は概略、師団の名と位置・戦力・時刻の多くは TODO(要裏取り):
出典候補 Glantz『Zhukov's Greatest Defeat』(1999)、Wikipedia『Operation Mars』、Getman『Tanki idut na Berlin』。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, hold, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402
from front import Front  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/mars-1942-11-25.json"

PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "ww2-1942-de-su", "de", "su"]),
        ("toe", ["ww1-korea-generic", "ww2-1942-de-su", "de", "su"]),
    ]
)

# 56km × 56km(400m のセル 140 × 140)。origin は地図の真ん中
S = Sketch(origin=(56.000, 34.450), cols=140, rows=140, cell=400)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("osuga_n", ("オスガ川の渡り(北)", 56.070, 34.475)),
        ("osuga_s", ("オスガ川の渡り(南)", 55.960, 34.480)),
        ("rail", ("ルジェフ〜シチョフカの鉄道(オスガ駅)", 56.010, 34.345)),
        ("bridgehead", ("ヴァズザ川の西岸の橋頭堡", 56.020, 34.590)),
        ("zubtsov", ("ズプツォフ(北。ヴァズザ川とヴォルガ川の合流)", 56.170, 34.580)),
        ("sychevka", ("シチョフカ(南西)", 55.830, 34.280)),
        ("rzhev_road", ("ルジェフへの道(北西)", 56.200, 34.330)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

# 前線:ヴァズザ川の西岸に沿って北のズプツォフの南から南へ。第20軍は東、独は西
F = Front([at(56.150, 34.600), at(56.080, 34.605), at(56.020, 34.575), at(55.960, 34.600), at(55.880, 34.620), at(55.800, 34.630)], toward=at(56.000, 34.400))

S.terrain("R", "river")
S.terrain("F", "forest")
S.terrain("H", "hill")
S.terrain("T", "town")
# ヴァズザ川(前線のすぐ東を南北に)・オスガ川(独の陣地の奥を南北に)。位置は概略
S.line([at(55.750, 34.650), at(55.880, 34.635), at(55.960, 34.615), at(56.020, 34.595), at(56.080, 34.615), at(56.170, 34.590), at(56.250, 34.560)], "R", 0)
S.line([at(55.800, 34.430), at(55.900, 34.470), at(55.960, 34.480), at(56.070, 34.475), at(56.160, 34.540)], "R", 0)
for k in ("zubtsov", "sychevka"):
    S.mark(P[k], "T", 1)
S.fill_terrain(seed=1942112501, hill=0.06, forest=0.30, scale_m=2500, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "e_su": S.snap((S.width, P["bridgehead"][1])),  # 東(第20軍の後ろ)
    "ne_su": S.snap((S.width, S.height - 4000)),  # 北東(ズプツォフの東)
    "nw_de": S.snap((P["rzhev_road"][0], S.height)),  # 北西(ルジェフ。第9装甲師団・GD の来る方)
    "sw_de": S.snap((0, P["sychevka"][1])),  # 南西(シチョフカの後ろ)
    "s_de": S.snap((P["sychevka"][0] + 8000, 0)),  # 南
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("e_su", "bridgehead"), ("ne_su", "zubtsov"), ("zubtsov", "bridgehead"), ("bridgehead", "osuga_n"), ("bridgehead", "osuga_s"),
    ("osuga_n", "rail"), ("osuga_s", "rail"), ("rail", "rzhev_road"), ("rzhev_road", "nw_de"), ("rail", "sychevka"), ("sychevka", "sw_de"),
    ("sychevka", "s_de"), ("zubtsov", "osuga_n"), ("osuga_s", "sychevka"),
]:
    S.road(a, b)

# 時間:25日 09:00〜28日 16:00。冬の短い昼(08:00〜16:00)、夜は16時間を1ターン
D = Days("1942-11-25", 9, 8, 16, 4)


def su(uid, toe, t, m, nm, form="deployed", **kw):
    return unit(uid, "su", toe, F.along(t, -m), F.facing(t, -m), form, name=nm, **kw)


def de(uid, toe, t, m, nm, form="deployed", **kw):
    return unit(uid, "de", toe, F.along(t, m), F.facing(t, m), form, name=nm, **kw)


SU = []
# ======== 第1梯団の狙撃兵師団(TODO(要裏取り):師団の番号と並び。出典候補 Glantz の付録) ========
for d, t in [("326", 0.12), ("42g", 0.30), ("251", 0.42), ("331", 0.60), ("247", 0.75)]:
    nm = "第42親衛狙撃兵師団" if d == "42g" else f"第{d}狙撃兵師団"
    m = -300 if d == "251" else 700  # 第251狙撃兵師団は西岸の橋頭堡の中
    SU.append(su(f"su-{d}-a", "su-rifle-regt-1942", t, m, f"{nm}の狙撃兵連隊(1)", training="regular"))
    SU.append(su(f"su-{d}-b", "su-rifle-regt-1942", t + 0.04, m + 300, f"{nm}の狙撃兵連隊(2)", training="regular"))
SU += [
    su("su-art1", "su-art-bn-m30", 0.25, 5000, "第20軍の砲兵(北)"),
    su("su-art2", "su-art-bn-m30", 0.50, 5000, "第20軍の砲兵(中)"),
    su("su-art3", "su-art-bn-m30", 0.70, 5000, "第20軍の砲兵(南)"),
    su("su-sap1", "su-sap-bn-1942", 0.42, 2500, "第20軍の工兵大隊(橋頭堡の架橋)", training="regular"),
    su("su-sap2", "su-sap-bn-1942", 0.62, 2500, "第20軍の工兵大隊(南)", training="regular"),
    # 歩兵の支援の戦車旅団
    su("su-80tb", "su-tank-bde-1942", 0.35, 2500, "第80戦車旅団(歩兵の支援)", training="regular"),
    su("su-240tb", "su-tank-bde-1942", 0.62, 2500, "第240戦車旅団(歩兵の支援)", training="regular"),
    # ======== 第6戦車軍団(アルマン)・第2親衛騎兵軍団(クリュコフ):突破口の後ろで待つ ========
    su("su-6tc-22", "su-tank-bde-1942", 0.40, 7000, "第22戦車旅団(第6戦車軍団)", "column", training="regular"),
    su("su-6tc-100", "su-tank-bde-1942", 0.45, 7500, "第100戦車旅団(第6戦車軍団)", "column", training="regular"),
    su("su-6tc-200", "su-tank-bde-1942", 0.50, 7000, "第200戦車旅団(第6戦車軍団)", "column", training="regular"),
    su("su-6tc-6mr", "su-rifle-regt-1942", 0.47, 8000, "第6自動車化狙撃兵旅団(第6戦車軍団)", "column", training="regular"),
    su("su-2gcc-3", "su-rifle-regt-1942", 0.40, 10000, "第3親衛騎兵師団(第2親衛騎兵軍団)", "column", training="veteran", strength=0.7),
    su("su-2gcc-4", "su-rifle-regt-1942", 0.47, 10500, "第4親衛騎兵師団(第2親衛騎兵軍団)", "column", training="veteran", strength=0.7),
    su("su-2gcc-20", "su-rifle-regt-1942", 0.55, 10000, "第20騎兵師団(第2親衛騎兵軍団)", "column", training="regular", strength=0.7),
]
units = list(SU)

DE = []
# ======== 第39装甲軍団(フォン・アルニム):第102歩兵師団(北)・第78歩兵師団(南) ========
for k, t in enumerate((0.10, 0.22, 0.34)):
    DE.append(de(f"de-102-{k + 1}", "de-ir-1942", t, 600, f"第102歩兵師団の歩兵連隊({k + 1})", training="regular", strength=0.7, entrenchment=3))
for k, t in enumerate((0.48, 0.62, 0.78)):
    DE.append(de(f"de-78-{k + 1}", "de-ir-1942", t, 600, f"第78歩兵師団の歩兵連隊({k + 1})", training="veteran", strength=0.75, entrenchment=3))
DE += [
    de("de-102-art", "de-art-abt-lefh18", 0.22, 4500, "第102歩兵師団の砲兵", strength=0.8),
    de("de-78-art", "de-art-abt-lefh18", 0.62, 4500, "第78歩兵師団の砲兵", strength=0.8),
    de("de-39-art", "de-art-abt-sfh18", 0.45, 7000, "第39装甲軍団の重砲", strength=0.8),
    de("de-39-pak", "de-pzjg-abt-1942", 0.42, 3500, "軍団の戦車駆逐大隊", training="regular", strength=0.8, entrenchment=1),
    de("de-39-stug", "de-stug-abt-1942", 0.30, 4000, "突撃砲大隊", training="veteran", strength=0.7),
    # ======== 第5装甲師団(オスガ川の近くの予備) ========
    de("de-5pz-31", "de-pz-regt-1942", 0.45, 9000, "第31戦車連隊(第5装甲師団)", "column", training="veteran", strength=0.7),
    de("de-5pz-13", "de-schuetzen-regt-1942", 0.40, 8000, "第13狙撃兵連隊(第5装甲師団)", training="veteran", strength=0.7),
    de("de-5pz-14", "de-schuetzen-regt-1942", 0.55, 8000, "第14狙撃兵連隊(第5装甲師団)", training="veteran", strength=0.7),
]
units += DE

reinforcements = [
    # 独:北のルジェフから第9装甲師団・グロースドイッチュラントの一部(26〜27日。TODO(要裏取り):着いた時刻)
    reinforcement("de-9pz-33", "de", "de-pz-regt-1942", EDGES["nw_de"], 180, D.turn(2, 10), "第33戦車連隊(第9装甲師団)", training="veteran", strength=0.7),
    reinforcement("de-9pz-10", "de", "de-schuetzen-regt-1942", EDGES["nw_de"], 180, D.turn(2, 12), "第10狙撃兵連隊(第9装甲師団)", training="veteran", strength=0.7),
    reinforcement("de-9pz-11", "de", "de-schuetzen-regt-1942", EDGES["nw_de"], 180, D.turn(3, 8), "第11狙撃兵連隊(第9装甲師団)", training="veteran", strength=0.7),
    reinforcement("de-gd-gr", "de", "de-ir-1942", EDGES["nw_de"], 180, D.turn(3, 9), "グロースドイッチュラント擲弾兵連隊の戦闘団", training="veteran", strength=0.6),
    reinforcement("de-gd-pz", "de", "de-pz-abt-1942", EDGES["nw_de"], 180, D.turn(3, 10), "グロースドイッチュラントの戦車大隊", training="veteran", strength=0.6),
    # ソ:第8親衛狙撃兵軍団(26日から突破口へ。TODO(要裏取り))
    reinforcement("su-8g-26a", "su", "su-rifle-regt-1942", EDGES["e_su"], 270, D.turn(2, 9), "第26親衛狙撃兵師団の連隊(第8親衛狙撃兵軍団)", training="regular"),
    reinforcement("su-8g-26b", "su", "su-rifle-regt-1942", EDGES["e_su"], 270, D.turn(2, 10), "第26親衛狙撃兵師団の連隊(2)", training="regular"),
    reinforcement("su-8g-148", "su", "su-rifle-regt-1942", EDGES["e_su"], 270, D.turn(2, 12), "第148狙撃兵旅団(第8親衛狙撃兵軍団)", training="regular"),
    reinforcement("su-8g-150", "su", "su-rifle-regt-1942", EDGES["ne_su"], 270, D.turn(3, 9), "第150狙撃兵旅団(第8親衛狙撃兵軍団)", training="regular"),
]

objectives = [
    objective("osuga_n", "オスガ川の渡り(北)", P["osuga_n"], 2, "de", 800),
    objective("osuga_s", "オスガ川の渡り(南)", P["osuga_s"], 2, "de", 800),
    objective("rail", "ルジェフ〜シチョフカの鉄道", P["rail"], 2, "de", 900),
    objective("bridgehead", "ヴァズザ川の橋頭堡", P["bridgehead"], 1, "su", 800),
]
HOLDS = [hold(o["id"], o["weight"]) for o in objectives]
victory = L(
    [
        ("su", side_victory(HOLDS + [enemy_loss(2, 0.35, "de-loss")], (8, ["hold:osuga_n", "hold:osuga_s", "hold:rail"]), (4, ["hold:osuga_s", "hold:bridgehead"]), urgency=1.0)),
        ("de", side_victory(HOLDS + [enemy_loss(2, 0.3, "su-loss")], (8, ["hold:osuga_n", "hold:osuga_s", "hold:rail", "hold:bridgehead"]), (4, ["hold:rail", "hold:osuga_n"]))),
    ]
)

COMMANDS = [
    ("su-north", "su", "第20軍の北の狙撃兵師団(第326・第42親衛・第251)と北の砲兵", ["su-20n"]),
    ("su-south", "su", "第20軍の南の狙撃兵師団(第331・第247)と支援の戦車旅団・工兵", ["su-20s"]),
    ("su-6tc", "su", "第6戦車軍団と第8親衛狙撃兵軍団", ["su-6tc-f", "su-8g"]),
    ("su-2gcc", "su", "第2親衛騎兵軍団", ["su-2gcc-f"]),
    ("de-102", "de", "第102歩兵師団と軍団の重砲(北)", ["de-102d", "de-39-sup"]),
    ("de-78", "de", "第78歩兵師団(南)", ["de-78d"]),
    ("de-5pz", "de", "第5装甲師団(オスガ川の予備)", ["de-5pzd"]),
    ("de-res", "de", "北から来る第9装甲師団・グロースドイッチュラント", ["de-9pzd", "de-gd"]),
]
FORMATIONS = [
    ("su-20a", "第20軍(キリュヒン)", "su", None, []),
    ("su-20n", "第20軍の北の狙撃兵師団", "su", "su-20a", ["su-326-a", "su-326-b", "su-42g-a", "su-42g-b", "su-251-a", "su-251-b", "su-art1", "su-art2", "su-80tb", "su-sap1"]),
    ("su-20s", "第20軍の南の狙撃兵師団", "su", "su-20a", ["su-331-a", "su-331-b", "su-247-a", "su-247-b", "su-art3", "su-240tb", "su-sap2"]),
    ("su-6tc-f", "第6戦車軍団(アルマン)", "su", "su-20a", ["su-6tc-22", "su-6tc-100", "su-6tc-200", "su-6tc-6mr"]),
    ("su-8g", "第8親衛狙撃兵軍団", "su", "su-20a", ["su-8g-26a", "su-8g-26b", "su-8g-148", "su-8g-150"]),
    ("su-2gcc-f", "第2親衛騎兵軍団(クリュコフ)", "su", "su-20a", ["su-2gcc-3", "su-2gcc-4", "su-2gcc-20"]),
    ("de-39pzk", "第39装甲軍団(フォン・アルニム)", "de", None, []),
    ("de-102d", "第102歩兵師団", "de", "de-39pzk", ["de-102-1", "de-102-2", "de-102-3", "de-102-art"]),
    ("de-39-sup", "軍団の直轄(重砲・戦車駆逐・突撃砲)", "de", "de-39pzk", ["de-39-art", "de-39-pak", "de-39-stug"]),
    ("de-78d", "第78歩兵師団", "de", "de-39pzk", ["de-78-1", "de-78-2", "de-78-3", "de-78-art"]),
    ("de-5pzd", "第5装甲師団", "de", "de-39pzk", ["de-5pz-31", "de-5pz-13", "de-5pz-14"]),
    ("de-9pzd", "第9装甲師団", "de", "de-39pzk", ["de-9pz-33", "de-9pz-10", "de-9pz-11"]),
    ("de-gd", "グロースドイッチュラント師団の一部", "de", "de-39pzk", ["de-gd-gr", "de-gd-pz"]),
]

# 連隊・旅団を駒にしたので、師団直轄の部隊は足さない(部隊が増えすぎるため)
__import__("divisional_troops").SKIP["mars-1942-11-25"] = {
    "第326狙撃兵師団", "第42親衛狙撃兵師団", "第251狙撃兵師団", "第331狙撃兵師団", "第247狙撃兵師団", "第26親衛狙撃兵師団",
    "第3親衛騎兵師団", "第4親衛騎兵師団", "第20騎兵師団", "第102歩兵師団", "第78歩兵師団", "第5装甲師団", "第9装甲師団",
}

scenario = write_scenario(
    OUT,
    sid="mars-1942-11-25",
    name="火星作戦・ヴァズザ川の突破 1942年11月25〜28日(4人用・大地図 v0・概略図)",
    description=(
        "ジューコフのルジェフ突出部への攻勢。第20軍はヴァズザ川の橋頭堡から霧と雪の中を西へ攻め、第6戦車軍団と第2親衛騎兵軍団を"
        "突破口から放ってルジェフ〜シチョフカの鉄道を断とうとする。独第39装甲軍団は2つの歩兵師団の陣地と第5装甲師団で持ちこたえ、"
        "北から来る第9装甲師団・グロースドイッチュラントで突破口を切れるか。56×56km、4日。"
        "両軍とも4つの指揮区分で、4人(2対2)・4人で AI と・2人で始めて残りは味方の AI でも遊べる。"
    ),
    notes=(
        "4人用・大地図 v0(ユーザー判断 2026-12)。地名・川の位置は概略、師団の番号と並び・部隊の位置・戦力・時刻の多くは TODO(要裏取り)。"
        "騎兵師団は狙撃兵連隊の編制表で代える。勝利条件・指揮ポイント・補給量・航空は仮置き。"
        "根拠は docs/research/mars-1942-11.md。作り直しは tools/scenarios/build_mars_1942_11_25.py。"
    ),
    packs=PACKS,
    sides=[("su", "ソ連軍", "su"), ("de", "ドイツ軍", "de")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("su", 26), ("de", 22)]),
    weather=L(
        [
            ("initial", "fog"),
            ("changeChancePerHour", 0.05),
            ("minHoursBetweenChanges", 4),
            ("improveChance", 0.4),
            ("allowed", ["fog", "snow", "overcast"]),
        ]
    ),
    units=units,
    reinforcements=reinforcements,
    depots=[
        depot("su-east", "su", "e_su", 800, 300, 250, 100),
        depot("de-nw", "de", "nw_de", 500, 150, 150, 40),
        depot("de-sw", "de", "sw_de", 400, 100, 120, 30),
    ],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "de",
        "limited",
        "25日、霧と雪で砲撃は効かず、第20軍の第1梯団は大きな損害を出してヴァズザ川の西に狭い突破口を開いただけだった。"
        "第6戦車軍団と第2親衛騎兵軍団は26〜27日に突破口から鉄道の近くまで出たが、第5装甲師団と北から来た第9装甲師団・グロースドイッチュラントに"
        "突破口を切られ、前に出た部隊は囲まれて大きな損害を出して戻った。ヴァズザ川の橋頭堡は残ったが、鉄道は断てなかった。",
    ),
)

# 航空司令部(盤の外)。天候が悪く両軍とも少なかった(TODO(要裏取り):機数。出典候補 Glantz)
add_air_forces(
    scenario,
    [
        ("su-1va", "su", "第1航空軍", 80000, [("sh", "Il-2 襲撃機", "gen_air_attack", 30), ("ftr", "戦闘機", "gen_air_fighter", 30)], (0.1, 0.3), "機数は仮置き。TODO(要裏取り)"),
        ("de-lf6", "de", "第6航空艦隊", 120000, [("stuka", "Ju 87", "gen_air_dive_bomber", 20), ("jg", "Bf 109", "gen_air_fighter", 20)], (0.1, 0.3), "機数は仮置き。TODO(要裏取り)"),
    ],
)
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 ソ {count(scenario['units'], scenario['rules']['reinforcements'], 'su')}・独 {count(scenario['units'], scenario['rules']['reinforcements'], 'de')})")
