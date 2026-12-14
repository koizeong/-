#!/usr/bin/env python3
"""
カンブレーの戦いの初日と2日目 1917年11月20〜21日 のシナリオファイル(2人用 v0・概略図)を作る。

    python3 tools/scenarios/build_cambrai_1917_11_20.py

出力: data/scenarios/cambrai-1917-11-20.json

ユーザー判断(2026-12):1人用と4人用の大地図の中間の規模で、2人用の作戦を作る。各陣営2つの指揮区分。
第一次大戦のルールパック ww1 を使う。

06:20、英第3軍(ビング)の第3軍団・第4軍団は、試射なしの砲撃(砲約1,000門。前もって測った予測射撃)と476両の戦車で、
ヒンデンブルク線の深い鉄条網を戦車で押し潰して進んだ。第62師団はアヴランクールからグランクールへ約7km 進んだが、
真ん中のフレスキエールの尾根では第51師団が戦車と歩兵の離れた隙を独第54師団の野砲に突かれて止まった。
南ではマルコワン・マニエールでサン=カンタン運河を渡ろうとしたが、マニエールの橋は戦車の重みで落ちた。
2日目、独は第107師団を投じて立て直し、ブルロンの森の前で英の前進は鈍った。

根拠と残りの裏取りは docs/research/cambrai-1917-11.md。村の位置は記憶の緯度経度の概略、線の位置・師団ごとの位置・戦力・
時刻の多くは TODO(要裏取り):出典候補 Miles『Military Operations France and Belgium 1917』3巻(英公刊戦史)、
Cooper『The Ironclads of Cambrai』、Hammond『Cambrai 1917』、独の連隊史。
"""

import json
import math
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, hold, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/cambrai-1917-11-20.json"

PACKS = L(
    [
        ("rules", "ww1"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "uk", "de"]),
        ("toe", ["ww1-korea-generic", "uk", "de"]),
    ]
)

# 32km × 24km(400m のセル 80 × 60)。origin は地図の真ん中
S = Sketch(origin=(50.120, 3.130), cols=80, rows=60, cell=400)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("havrincourt", ("アヴランクール", 50.110, 3.085)),
        ("flesquieres", ("フレスキエール", 50.122, 3.115)),
        ("graincourt", ("グランクール", 50.143, 3.103)),
        ("ribecourt", ("リベクール", 50.098, 3.123)),
        ("marcoing", ("マルコワン", 50.120, 3.180)),
        ("masnieres", ("マニエール(運河の橋)", 50.115, 3.207)),
        ("bourlon_wood", ("ブルロンの森", 50.168, 3.140)),
        ("bourlon", ("ブルロン", 50.177, 3.115)),
        ("cantaing", ("カンタン", 50.148, 3.180)),
        ("villers_plouich", ("ヴィレール=プルイシュ", 50.077, 3.135)),
        ("gouzeaucourt", ("グーゾークール", 50.058, 3.095)),
        ("hermies", ("エルミ", 50.111, 3.040)),
        ("lavacquerie", ("ラ・ヴァクリー", 50.085, 3.160)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("T", "town")
S.terrain("F", "forest")
S.terrain("H", "hill")
S.terrain("R", "river")
S.terrain("C", "cratered")
S.terrain("X", "trench")

# 英の出発線(デミクール〜ゴヌリュー)と、北東へ向いた法線。ヒンデンブルク線の本線は出発線の 1km 先、支援線(フレスキエールの線)は 3km 先。
# どれも直線の概略(TODO(要裏取り):英公刊戦史の地図)
A, B = at(50.128, 3.040), at(50.062, 3.170)
dx, dy = B[0] - A[0], B[1] - A[1]
ln = math.hypot(dx, dy)
NX, NY = -dy / ln, dx / ln  # 北東向き(左手)
if NX < 0:
    NX, NY = -NX, -NY


def shifted(m):
    return [(round(A[0] + NX * m), round(A[1] + NY * m)), (round(B[0] + NX * m), round(B[1] + NY * m))]


FRONT = shifted(0)
MAIN = shifted(1000)
SUPPORT = shifted(3000)
# 無人地帯(出発線と本線の間)は砲弾穴の地帯。本線と支援線は塹壕線
for m in range(150, 900, 300):
    S.line(shifted(m), "C", 0)
S.line(MAIN, "X")
S.line(SUPPORT, "X")
# サン=カンタン運河(エスコー川。マルコワン・マニエールを北へ)と、乾いた北運河(アヴランクールの西)
S.line([at(50.040, 3.195), at(50.090, 3.190), at(50.120, 3.185), at(50.130, 3.205), at(50.175, 3.230), at(50.230, 3.235)], "R")
S.line([at(50.050, 3.062), at(50.120, 3.067), at(50.170, 3.075), at(50.230, 3.080)], "R")
# フレスキエールの尾根・ブルロンの尾根と森・アヴランクールの森
S.line([at(50.118, 3.095), at(50.124, 3.135)], "H", 1)
S.mark(P["bourlon_wood"], "F", 3)
S.mark(at(50.172, 3.128), "H", 1)
S.mark(at(50.098, 3.080), "F", 2)
for k in P:
    if k != "bourlon_wood":
        S.mark(P[k], "T", 0)
S.fill_terrain(seed=1917112001, hill=0.04, forest=0.05, scale_m=2500, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "sw_bapaume": S.snap((0, P["hermies"][1] - 6000)),  # 南西(英の後ろ)
    "s_peronne": S.snap((P["gouzeaucourt"][0], 0)),  # 南(英の後ろ)
    "ne_cambrai": S.snap((S.width, S.height - 6000)),  # 北東(カンブレー。独の後ろ)
    "n_arras": S.snap((P["bourlon"][0], S.height)),  # 北(独の後ろ)
    "e_edge": S.snap((S.width, P["masnieres"][1] - 4000)),  # 東(独の後ろ)
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("sw_bapaume", "hermies"), ("hermies", "havrincourt"), ("havrincourt", "flesquieres"), ("flesquieres", "graincourt"),
    ("graincourt", "bourlon"), ("bourlon", "n_arras"), ("bourlon", "bourlon_wood"), ("bourlon_wood", "cantaing"),
    ("cantaing", "ne_cambrai"), ("s_peronne", "gouzeaucourt"), ("gouzeaucourt", "villers_plouich"), ("villers_plouich", "ribecourt"),
    ("ribecourt", "flesquieres"), ("ribecourt", "marcoing"), ("marcoing", "masnieres"), ("masnieres", "e_edge"), ("marcoing", "cantaing"),
    ("villers_plouich", "lavacquerie"), ("lavacquerie", "masnieres"), ("havrincourt", "ribecourt"), ("masnieres", "ne_cambrai"),
]:
    S.road(a, b)

# 時間:20日 06:00〜21日 17:00。昼は 07:00〜17:00(1日目は 06:00 から11ターン)、夜は14時間を1ターン。朝は靄(10時に晴れる。仮置き)
D = Days("1917-11-20", 6, 7, 17, 2)


def front_pt(t, m=-400):
    """出発線の上の割合 t(0=北西の端、1=南東の端)から、法線の向きに m(負は英の側)"""
    return S.snap((round(A[0] + dx * t + NX * m), round(A[1] + dy * t + NY * m)))


def de_pt(t, m):
    return front_pt(t, m)


UK = [
    # ======== 第4軍団(ウリー):第62師団(アヴランクール)・第51師団(フレスキエール) ========
    unit("uk-62d-185", "uk", "uk-inf-bde-1918", front_pt(0.12), 45, training="regular", name="第185旅団(第62師団)"),
    unit("uk-62d-186", "uk", "uk-inf-bde-1918", front_pt(0.2), 45, training="regular", name="第186旅団(第62師団)"),
    unit("uk-51d-152", "uk", "uk-inf-bde-1918", front_pt(0.32), 45, training="veteran", name="第152旅団(第51師団)"),
    unit("uk-51d-153", "uk", "uk-inf-bde-1918", front_pt(0.42), 45, training="veteran", name="第153旅団(第51師団)"),
    unit("uk-tk-g", "uk", "uk-tank-bn-mk5-1918", front_pt(0.15, -900), 45, "column", training="regular", name="戦車軍団 G 大隊(Mark IV。第62師団と)"),
    unit("uk-tk-e", "uk", "uk-tank-bn-mk5-1918", front_pt(0.37, -900), 45, "column", training="regular", name="戦車軍団 E 大隊(Mark IV。第51師団と)"),
    unit("uk-tk-d", "uk", "uk-tank-bn-mk5-1918", front_pt(0.28, -900), 45, "column", training="regular", name="戦車軍団 D 大隊(Mark IV)"),
    unit("uk-4c-art1", "uk", "uk-rfa-bde-1918", front_pt(0.15, -2500), 45, name="第4軍団の野砲旅団"),
    unit("uk-4c-art2", "uk", "uk-rfa-bde-1918", front_pt(0.38, -2500), 45, name="第4軍団の野砲旅団(第2)"),
    # ======== 第3軍団(パルトニー):第6師団(リベクール)・第20師団(ラ・ヴァクリー)・第12師団(南の側面) ========
    unit("uk-6d-71", "uk", "uk-inf-bde-1918", front_pt(0.55), 45, training="regular", name="第71旅団(第6師団)"),
    unit("uk-6d-16", "uk", "uk-inf-bde-1918", front_pt(0.63), 45, training="regular", name="第16旅団(第6師団)"),
    unit("uk-20d-60", "uk", "uk-inf-bde-1918", front_pt(0.75), 45, training="regular", name="第60旅団(第20師団)"),
    unit("uk-20d-61", "uk", "uk-inf-bde-1918", front_pt(0.83), 45, training="regular", name="第61旅団(第20師団)"),
    unit("uk-12d-35", "uk", "uk-inf-bde-1918", front_pt(0.95), 45, training="regular", name="第35旅団(第12師団。南の側面)"),
    unit("uk-tk-c", "uk", "uk-tank-bn-mk5-1918", front_pt(0.6, -900), 45, "column", training="regular", name="戦車軍団 C 大隊(Mark IV。第6師団と)"),
    unit("uk-tk-a", "uk", "uk-tank-bn-mk5-1918", front_pt(0.8, -900), 45, "column", training="regular", name="戦車軍団 A 大隊(Mark IV。第20師団と)"),
    unit("uk-tk-f", "uk", "uk-tank-bn-mk5-1918", front_pt(0.9, -900), 45, "column", training="regular", name="戦車軍団 F 大隊(Mark IV。第12師団と)"),
    unit("uk-3c-art1", "uk", "uk-rfa-bde-1918", front_pt(0.6, -2500), 45, name="第3軍団の野砲旅団"),
    unit("uk-3c-art2", "uk", "uk-rfa-bde-1918", front_pt(0.85, -2500), 45, name="第3軍団の野砲旅団(第2)"),
]
units = list(UK)

DE = [
    # ======== 第20ラントヴェーア師団(アヴランクールの正面)・第54師団(フレスキエール〜リベクール)・第9予備師団(南) ========
    unit("de-20lw-a", "de", "de-ir-1918", de_pt(0.15, 1000), 225, training="green", name="第20ラントヴェーア師団の連隊", strength=0.5, entrenchment=3),
    unit("de-20lw-b", "de", "de-ir-1918", de_pt(0.25, 1000), 225, training="green", name="第20ラントヴェーア師団の連隊(第2)", strength=0.5, entrenchment=3),
    unit("de-54d-84", "de", "de-ir-1918", de_pt(0.38, 1000), 225, training="regular", name="第84予備歩兵連隊(第54師団)", strength=0.5, entrenchment=3),
    unit("de-54d-27", "de", "de-ir-1918", de_pt(0.38, 3000), 225, training="veteran", name="第27予備歩兵連隊(第54師団。フレスキエールの尾根)", strength=0.5, entrenchment=3),
    unit("de-54d-art", "de", "de-art-abt-1918", de_pt(0.36, 3600), 225, training="veteran", name="第108野砲兵連隊の砲台(第54師団。フレスキエールの尾根の裏)"),
    unit("de-9r-a", "de", "de-ir-1918", de_pt(0.6, 1000), 225, training="regular", name="第9予備師団の連隊", strength=0.5, entrenchment=3),
    unit("de-9r-b", "de", "de-ir-1918", de_pt(0.8, 1000), 225, training="regular", name="第9予備師団の連隊(第2)", strength=0.5, entrenchment=3),
    unit("de-9r-c", "de", "de-ir-1918", de_pt(0.65, 3000), 225, training="regular", name="第9予備師団の連隊(第3。支援線)", strength=0.5, entrenchment=2),
    unit("de-20lw-art", "de", "de-art-abt-1918", de_pt(0.2, 3600), 225, name="第20ラントヴェーア師団の砲兵"),
    unit("de-9r-art", "de", "de-art-abt-1918", de_pt(0.7, 3600), 225, name="第9予備師団の砲兵"),
]
units += DE

reinforcements = [
    # 独:第107師団(ロシアから着いたばかり。20日の午後からカンブレーの方から)・第20師団の一部(21日。TODO(要裏取り):時刻)
    reinforcement("de-107d-52", "de", "de-ir-1918", EDGES["ne_cambrai"], 225, D.turn(1, 11), "第52予備歩兵連隊(第107師団)", training="regular", strength=0.7),
    reinforcement("de-107d-227", "de", "de-ir-1918", EDGES["e_edge"], 250, D.turn(1, 13), "第227予備歩兵連隊(第107師団)", training="regular", strength=0.7),
    reinforcement("de-107d-232", "de", "de-ir-1918", EDGES["n_arras"], 180, D.turn(2, 8), "第232予備歩兵連隊(第107師団)", training="regular", strength=0.7),
    reinforcement("de-107d-art", "de", "de-art-abt-1918", EDGES["ne_cambrai"], 225, D.turn(2, 7), "第107師団の砲兵"),
    reinforcement("de-20d-a", "de", "de-ir-1918", EDGES["n_arras"], 180, D.turn(2, 10), "第20師団の連隊(ブルロンへ)", training="regular", strength=0.6),
    # 英:各師団の予備の旅団(20日の昼から)。騎兵軍団はマルコワンの先へ出られなかったので入れない
    reinforcement("uk-62d-187", "uk", "uk-inf-bde-1918", EDGES["sw_bapaume"], 45, D.turn(1, 9), "第187旅団(第62師団)", training="regular"),
    reinforcement("uk-51d-154", "uk", "uk-inf-bde-1918", EDGES["sw_bapaume"], 45, D.turn(1, 10), "第154旅団(第51師団)", training="veteran"),
    reinforcement("uk-6d-18", "uk", "uk-inf-bde-1918", EDGES["s_peronne"], 30, D.turn(1, 9), "第18旅団(第6師団)", training="regular"),
    reinforcement("uk-29d-88", "uk", "uk-inf-bde-1918", EDGES["s_peronne"], 30, D.turn(1, 10), "第88旅団(第29師団。マルコワン・マニエールへ)", training="veteran"),
]

# ヒンデンブルク線の前の深い鉄条網(本線の前と支援線の前)。戦車が押し潰して通路を開けた。位置は概略
def wire(wid, line, t0, t1, off=-250):
    (x0, y0), (x1, y1) = line
    p = lambda t: L([("x", round(x0 + (x1 - x0) * t + NX * off)), ("y", round(y0 + (y1 - y0) * t + NY * off))])  # noqa: E731
    return L([("id", wid), ("side", "de"), ("kind", "wire"), ("density", "dense"), ("from", p(t0)), ("to", p(t1)), ("known", True)])


WIRE = [wire(f"wire-main-{i}", MAIN, i / 4, (i + 1) / 4) for i in range(4)] + [wire(f"wire-sup-{i}", SUPPORT, i / 4, (i + 1) / 4) for i in range(4)]

objectives = [
    objective("havrincourt", "アヴランクール", P["havrincourt"], 1, "de", 600),
    objective("flesquieres", "フレスキエール", P["flesquieres"], 2, "de", 700),
    objective("ribecourt", "リベクール", P["ribecourt"], 1, "de", 600),
    objective("graincourt", "グランクール", P["graincourt"], 1, "de", 600),
    objective("marcoing", "マルコワン", P["marcoing"], 2, "de", 700),
    objective("masnieres", "マニエール(運河の橋)", P["masnieres"], 2, "de", 600),
    objective("bourlon_wood", "ブルロンの森", P["bourlon_wood"], 3, "de", 1000),
]
HOLDS = [hold(o["id"], o["weight"]) for o in objectives]
victory = L(
    [
        (
            "uk",
            side_victory(
                HOLDS + [enemy_loss(2, 0.35)],
                (11, ["hold:flesquieres", "hold:marcoing", "hold:bourlon_wood"]),
                (6, ["hold:havrincourt", "hold:ribecourt"]),
                urgency=1.0,
            ),
        ),
        (
            "de",
            side_victory(
                HOLDS + [enemy_loss(2, 0.3, "uk-loss")],
                (10, ["hold:flesquieres", "hold:bourlon_wood", "hold:masnieres"]),
                (5, ["hold:bourlon_wood"]),
            ),
        ),
    ]
)

COMMANDS = [
    ("uk-4c", "uk", "第4軍団(第62・第51師団。アヴランクール・フレスキエール・ブルロン)", ["uk-4c"]),
    ("uk-3c", "uk", "第3軍団(第6・第20・第12・第29師団。リベクール・マルコワン・マニエール)", ["uk-3c"]),
    ("de-caudry", "de", "カウドリ集団の北(第20ラントヴェーア師団・第54師団・第20師団)", ["de-20lw", "de-54d", "de-20d"]),
    ("de-south", "de", "カウドリ集団の南(第9予備師団・第107師団)", ["de-9r", "de-107d"]),
]

FORMATIONS = [
    ("uk-3a", "第3軍(ビング)", "uk", None, []),
    ("uk-4c", "第4軍団(ウリー)", "uk", "uk-3a", ["uk-tk-g", "uk-tk-e", "uk-tk-d", "uk-4c-art1", "uk-4c-art2"]),
    ("uk-62d", "第62(西ライディング)師団", "uk", "uk-4c", ["uk-62d-185", "uk-62d-186", "uk-62d-187"]),
    ("uk-51d", "第51(ハイランド)師団", "uk", "uk-4c", ["uk-51d-152", "uk-51d-153", "uk-51d-154"]),
    ("uk-3c", "第3軍団(パルトニー)", "uk", "uk-3a", ["uk-tk-c", "uk-tk-a", "uk-tk-f", "uk-3c-art1", "uk-3c-art2"]),
    ("uk-6d", "第6師団", "uk", "uk-3c", ["uk-6d-71", "uk-6d-16", "uk-6d-18"]),
    ("uk-20d", "第20(軽)師団", "uk", "uk-3c", ["uk-20d-60", "uk-20d-61"]),
    ("uk-12d", "第12(東部)師団", "uk", "uk-3c", ["uk-12d-35"]),
    ("uk-29d", "第29師団", "uk", "uk-3c", ["uk-29d-88"]),
    ("de-2a", "第2軍(マルヴィッツ)", "de", None, []),
    ("de-20lw", "第20ラントヴェーア師団", "de", "de-2a", ["de-20lw-a", "de-20lw-b", "de-20lw-art"]),
    ("de-54d", "第54師団", "de", "de-2a", ["de-54d-84", "de-54d-27", "de-54d-art"]),
    ("de-9r", "第9予備師団", "de", "de-2a", ["de-9r-a", "de-9r-b", "de-9r-c", "de-9r-art"]),
    ("de-107d", "第107師団", "de", "de-2a", ["de-107d-52", "de-107d-227", "de-107d-232", "de-107d-art"]),
    ("de-20d", "第20師団", "de", "de-2a", ["de-20d-a"]),
]
# 一部だけの師団・独の師団には師団直轄の工兵・捜索を自動で足さない(1917年の師団の直轄部隊は確かめていない)
__import__("divisional_troops").SKIP["cambrai-1917-11-20"] = {f[1] for f in FORMATIONS}

scenario = write_scenario(
    OUT,
    sid="cambrai-1917-11-20",
    name="カンブレー 1917年11月20〜21日(2人用 v0・概略図)",
    description=(
        "戦車がはじめて大群で使われた戦い。英第3軍は試射なしの砲撃と Mark IV 戦車でヒンデンブルク線の鉄条網を押し潰し、"
        "フレスキエールの尾根とブルロンの森、サン=カンタン運河の橋を目指す。独は尾根の裏の野砲で戦車を狙い、ロシアから着いた第107師団で立て直す。"
        "32×24kmに両軍あわせて約40の旅団・連隊。各陣営2つの指揮区分で、1対1でも2人で1つの陣営を受け持っても遊べる。"
        "史実では英は1日で約7km 進んだが、フレスキエールで止まり、ブルロンの森は取れなかった。"
    ),
    notes=(
        "2人用 v0(ユーザー判断 2026-12)。第一次大戦のルールパック ww1。村の位置と線(出発線・ヒンデンブルク線の本線・支援線)は直線の概略、"
        "旅団・連隊ごとの位置・戦力・時刻の多くは TODO(要裏取り)。Mark IV は Mark V の戦車大隊の編制表で代えた(TODO(要裏取り):Mark IV の装備品)。"
        "騎兵軍団・第36師団(運河の北)は入れていない。勝利条件・指揮ポイント・補給量は仮置き。"
        "根拠は docs/research/cambrai-1917-11.md。作り直しは tools/scenarios/build_cambrai_1917_11_20.py。"
    ),
    packs=PACKS,
    sides=[("uk", "英軍", "uk"), ("de", "ドイツ軍", "de")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("uk", 12), ("de", 8)]),
    weather=L(
        [
            ("initial", "fog"),
            ("changeChancePerHour", 0.05),
            ("minHoursBetweenChanges", 4),
            ("improveChance", 0.5),
            ("allowed", ["fog"]),
            ("schedule", [L([("turn", D.turn(1, 10)), ("weather", "overcast"), ("allowed", ["overcast", "rain"])])]),
        ]
    ),
    units=units,
    reinforcements=reinforcements,
    depots=[
        depot("uk-bapaume", "uk", "sw_bapaume", 900, 120, 300, 40),
        depot("uk-peronne", "uk", "s_peronne", 900, 120, 300, 40),
        depot("de-cambrai", "de", "ne_cambrai", 600, 40, 200, 15),
    ],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "uk",
        "limited",
        "20日、英は試射なしの砲撃と戦車でヒンデンブルク線を破り、アヴランクール・グランクール・リベクール・マルコワンを取って約7km 進んだ。"
        "フレスキエールでは第51師団が止まり、マニエールの橋は戦車の重みで落ちて運河の先へ出られなかった。21日にフレスキエールは取ったが、"
        "第107師団の着いた独はブルロンの森の前で持ちこたえた(30日の独の反撃で英は取った地の多くを失う)。",
    ),
    extra_rules={
        "obstacles": WIRE,
        # 英の砲撃は前もって測った予測射撃(試射なし)。ヒンデンブルク線の本線と支援線の上の点を標定した地点とする
        "preRegistered": L([("uk", [L([("x", x), ("y", y)]) for t in (0.2, 0.4, 0.6, 0.8) for (x, y) in [front_pt(t, 1000), front_pt(t, 3000)]])]),
    },
)

__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 英 {count(scenario['units'], scenario['rules']['reinforcements'], 'uk')}・独 {count(scenario['units'], scenario['rules']['reinforcements'], 'de')})")
