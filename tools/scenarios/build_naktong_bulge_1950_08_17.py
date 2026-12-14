#!/usr/bin/env python3
"""
第1次洛東江突出部の戦い・オボンニ稜線 1950年8月17〜18日 のシナリオファイル(2人用 v0・概略図)を作る。

    python3 tools/scenarios/build_naktong_bulge_1950_08_17.py

出力: data/scenarios/naktong-bulge-1950-08-17.json

ユーザー判断(2026-12):1人用と4人用の大地図の中間の規模で、2人用の作戦を作る。各陣営2つの指揮区分。

釜山円陣の西の端。6日の夜半、朝鮮人民軍第4師団の第16連隊の大隊がオハンの渡しで洛東江を渡り、川の曲がり(突出部)に
橋頭堡を作った。米第24歩兵師団は兵力が足りず、橋頭堡は広がって霊山(ヨンサン)に迫った。8軍は予備の第1臨時海兵旅団と
第2歩兵師団の第9連隊を投じ、17日、海兵隊はオボンニ稜線(トゥゴク)を、第24師団はクローバーリーフ高地とオハン高地を攻めた。
17日の夕方には人民軍の T-34 が海兵の陣地へ来て撃破され、18日に橋頭堡は崩れ、19日に第4師団は川の西へ退いた。

根拠と残りの裏取りは docs/research/naktong-bulge-1950-08.md。地名の位置は記憶の緯度経度の概略、
大隊ごとの位置・戦力・時刻の多くは TODO(要裏取り):出典候補 Appleman『South to the Naktong, North to the Yalu』(米陸軍公刊戦史)、
Robertson『Counterattack on the Naktong, 1950』(Leavenworth Papers 13)、Montross・Canzona『The Pusan Perimeter』(海兵隊公刊戦史1巻)。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, hold, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/naktong-bulge-1950-08-17.json"

PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "us", "su", "korea-north"]),
        ("toe", ["ww1-korea-generic", "us", "su", "korea-north"]),
    ]
)

# 32km × 24km(400m のセル 80 × 60)。origin は地図の真ん中
S = Sketch(origin=(35.450, 128.450), cols=80, rows=60, cell=400)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("obongni", ("オボンニ稜線(102高地〜147高地)", 35.440, 128.445)),
        ("cloverleaf", ("クローバーリーフ高地(165高地)", 35.455, 128.448)),
        ("tugok", ("トゥゴク", 35.442, 128.432)),
        ("ohang_hill", ("オハン高地", 35.465, 128.415)),
        ("ferry", ("オハンの渡し(人民軍の渡河点)", 35.468, 128.392)),
        ("yongsan", ("霊山(ヨンサン)", 35.440, 128.505)),
        ("pugong", ("プゴンニ", 35.425, 128.420)),
        ("miryang_road", ("密陽への道", 35.445, 128.570)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("H", "hill")
S.terrain("W", "large_river")
S.terrain("T", "town")
# 洛東江(西へ張り出した曲がり。位置は概略)。人民軍は浅瀬と水中の橋で渡った。川の西は人民軍の側
S.line([at(35.560, 128.440), at(35.520, 128.405), at(35.480, 128.385), at(35.450, 128.378), at(35.420, 128.390), at(35.390, 128.420), at(35.360, 128.460), at(35.342, 128.520)], "W")
# 稜線と高地(ほかは自動の概略。突出部の中は低い丘と田)
S.line([at(35.432, 128.440), at(35.448, 128.447)], "H", 1)
S.mark(P["cloverleaf"], "H", 1)
S.mark(P["ohang_hill"], "H", 1)
for k in ("tugok", "yongsan", "pugong"):
    S.mark(P[k], "T", 0)
S.fill_terrain(seed=1950081701, hill=0.25, forest=0.05, scale_m=1500, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "e_miryang": S.snap((S.width, P["miryang_road"][1])),  # 東(密陽。米の後ろ)
    "ne_edge": S.snap((S.width, S.height - 2000)),  # 北東(昌寧の方)
    "se_edge": S.snap((S.width, 2000)),  # 南東(南の第25師団の方)
    "w_edge": S.snap((0, P["ferry"][1])),  # 西(人民軍の後ろ。陜川の方)
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("e_miryang", "miryang_road"), ("miryang_road", "yongsan"), ("yongsan", "obongni"), ("obongni", "tugok"), ("yongsan", "cloverleaf"),
    ("cloverleaf", "ohang_hill"), ("ohang_hill", "ferry"), ("tugok", "ferry"), ("tugok", "pugong"), ("ne_edge", "yongsan"),
    ("se_edge", "yongsan"), ("ferry", "w_edge"),
]:
    S.road(a, b)
# 人民軍の水中の橋(浅瀬に土嚢と丸太を沈めた)。運べる量は小さい(仮置き。TODO(要裏取り))
S.road("ferry", "w_edge", cap=8)

# 時間:17日 06:00〜18日 20:00。昼は 05:00〜20:00、夜は9時間を1ターン
D = Days("1950-08-17", 6, 5, 20, 2)

KP = [
    # ======== 朝鮮人民軍第4師団(李権武)。橋頭堡の中。戦力は10日あまりの戦いで落ちていた(TODO(要裏取り):各連隊の人数) ========
    unit("kp-4d-18-1", "kp", "kp-inf-bn-1950", at(35.441, 128.443), 90, training="veteran", name="第18連隊の大隊(オボンニ稜線)", strength=0.9, entrenchment=3),
    unit("kp-4d-18-2", "kp", "kp-inf-bn-1950", at(35.436, 128.440), 90, training="veteran", name="第18連隊の大隊(オボンニ稜線の南)", strength=0.9, entrenchment=3),
    unit("kp-4d-16-1", "kp", "kp-inf-bn-1950", P["cloverleaf"], 90, training="veteran", name="第16連隊の大隊(クローバーリーフ高地)", strength=0.9, entrenchment=3),
    unit("kp-4d-16-2", "kp", "kp-inf-bn-1950", P["ohang_hill"], 90, training="veteran", name="第16連隊の大隊(オハン高地)", strength=0.9, entrenchment=3),
    unit("kp-4d-5-1", "kp", "kp-inf-bn-1950", P["tugok"], 90, training="veteran", name="第5連隊の大隊(トゥゴク)", strength=0.8, entrenchment=1),
    unit("kp-4d-5-2", "kp", "kp-inf-bn-1950", P["pugong"], 60, training="regular", name="第5連隊の大隊(プゴンニ)", strength=0.5, entrenchment=1),
    unit("kp-4d-18-3", "kp", "kp-inf-bn-1950", at(35.448, 128.436), 90, training="veteran", name="第18連隊の大隊(稜線の後ろ)", strength=0.8, entrenchment=2),
    unit("kp-4d-16-3", "kp", "kp-inf-bn-1950", at(35.460, 128.432), 90, training="veteran", name="第16連隊の大隊(高地の間)", strength=0.8, entrenchment=2),
    unit("kp-4d-repl", "kp", "kp-inf-bn-1950", at(35.455, 128.420), 90, training="green", name="南で集めた補充兵の大隊", strength=0.5),
    unit("kp-4d-art", "kp", "kp-art-bn-1950", at(35.462, 128.405), 90, name="第4師団の砲兵の大隊(渡した砲)", strength=0.6),
    unit("kp-4d-art2", "kp", "kp-art-bn-1950", at(35.470, 128.370), 90, name="第4師団の砲兵の大隊(川の西)", strength=0.7),
]
units = list(KP)

US = [
    # ======== 第1臨時海兵旅団(クレイグ)の第5海兵連隊。オボンニ稜線を東から攻める ========
    unit("usmc-5-2", "us", "usmc-bn-1950", at(35.440, 128.498), 270, training="veteran", name="第5海兵連隊 第2大隊"),
    unit("usmc-5-1", "us", "usmc-bn-1950", at(35.448, 128.506), 270, training="veteran", name="第5海兵連隊 第1大隊"),
    unit("usmc-5-3", "us", "usmc-bn-1950", at(35.432, 128.513), 270, training="veteran", name="第5海兵連隊 第3大隊(予備)"),
    unit("usmc-1tk", "us", "us-tank-bn-1950-m26", at(35.440, 128.518), 270, training="veteran", name="第1戦車大隊 A 中隊(M26)", strength=0.3),
    unit("usmc-11-1", "us", "us-fa-bn-105", at(35.442, 128.533), 270, name="第11海兵連隊 第1大隊(105mm)"),
    # ======== 第24歩兵師団(チャーチ)と第2歩兵師団の第9連隊。クローバーリーフ高地・オハン高地を北東から ========
    unit("us-2d-9-1", "us", "us-inf-bn-1950", at(35.460, 128.498), 250, training="green", name="第9歩兵連隊 第1大隊(第2歩兵師団)", strength=0.8),
    unit("us-2d-9-2", "us", "us-inf-bn-1950", at(35.466, 128.496), 250, training="green", name="第9歩兵連隊 第2大隊(第2歩兵師団)", strength=0.8),
    unit("us-24d-19", "us", "us-inf-bn-1950", at(35.475, 128.483), 230, training="regular", name="第19歩兵連隊の大隊(第24歩兵師団)", strength=0.7),
    unit("us-24d-34", "us", "us-inf-bn-1950", at(35.480, 128.473), 210, training="regular", name="第34歩兵連隊の大隊(第24歩兵師団)", strength=0.5),
    unit("us-24d-21", "us", "us-inf-bn-1950", at(35.420, 128.488), 300, training="regular", name="第21歩兵連隊の大隊(第24歩兵師団。南の側面)", strength=0.6),
    unit("us-24d-art", "us", "us-fa-bn-105", at(35.455, 128.528), 250, name="第24歩兵師団砲兵の野砲兵大隊(105mm)"),
    unit("us-24d-art2", "us", "us-fa-bn-155", at(35.448, 128.548), 250, name="第24歩兵師団砲兵の野砲兵大隊(155mm)"),
]
units += US

reinforcements = [
    # 17日の夕方、人民軍の T-34 4両が海兵の陣地へ(海兵の M26・3.5インチ・無反動砲に撃破された。TODO(要裏取り):両数と時刻)
    reinforcement("kp-tk", "kp", "kp-tank-regt-1950", EDGES["w_edge"], 90, D.turn(1, 17), "第105機甲師団の T-34(数両)", training="regular", strength=0.12),
    reinforcement("kp-4d-repl2", "kp", "kp-inf-bn-1950", EDGES["w_edge"], 90, D.turn(1, 20), "夜に渡った補充兵の大隊", training="green", strength=0.5),
    reinforcement("us-24d-19b", "us", "us-inf-bn-1950", EDGES["ne_edge"], 230, D.turn(1, 10), "第19歩兵連隊の第2の大隊(第24歩兵師団)", training="regular", strength=0.7),
]

objectives = [
    objective("obongni", "オボンニ稜線", P["obongni"], 3, "kp", 700),
    objective("cloverleaf", "クローバーリーフ高地", P["cloverleaf"], 3, "kp", 600),
    objective("ohang_hill", "オハン高地", P["ohang_hill"], 2, "kp", 600),
    objective("tugok", "トゥゴク", P["tugok"], 1, "kp", 500),
    objective("ferry", "オハンの渡し", P["ferry"], 2, "kp", 700),
    objective("yongsan", "霊山(ヨンサン)", P["yongsan"], 3, "us", 800),
]
HOLDS = [hold(o["id"], o["weight"]) for o in objectives]
victory = L(
    [
        (
            "us",
            side_victory(
                HOLDS + [enemy_loss(2, 0.4)],
                (11, ["hold:obongni", "hold:cloverleaf", "hold:ferry"]),
                (6, ["hold:obongni", "hold:cloverleaf"]),
                urgency=1.0,
            ),
        ),
        (
            "kp",
            side_victory(
                HOLDS + [enemy_loss(2, 0.25, "us-loss")],
                (10, ["hold:yongsan"]),
                (5, ["hold:cloverleaf"]),
            ),
        ),
    ]
)

COMMANDS = [
    ("us-mar", "us", "第1臨時海兵旅団(オボンニ稜線)", ["usmc-1pb"]),
    ("us-24d", "us", "第24歩兵師団と第9連隊(クローバーリーフ高地・オハン高地)", ["us-24d", "us-2d"]),
    ("kp-north", "kp", "第16連隊・砲兵・戦車(クローバーリーフ高地・オハン高地・渡し)", ["kp-4d-16", "kp-4d-sup"]),
    ("kp-south", "kp", "第18・第5連隊(オボンニ稜線・トゥゴク)", ["kp-4d-18", "kp-4d-5"]),
]

FORMATIONS = [
    ("us-8a", "第8軍(ウォーカー)", "us", None, []),
    ("usmc-1pb", "第1臨時海兵旅団(クレイグ)", "us", "us-8a", ["usmc-5-1", "usmc-5-2", "usmc-5-3", "usmc-1tk", "usmc-11-1"]),
    ("us-24d", "第24歩兵師団(チャーチ)", "us", "us-8a", ["us-24d-19", "us-24d-19b", "us-24d-34", "us-24d-21", "us-24d-art", "us-24d-art2"]),
    ("us-2d", "第2歩兵師団の第9連隊戦闘団", "us", "us-8a", ["us-2d-9-1", "us-2d-9-2"]),
    ("kp-4d", "朝鮮人民軍第4師団(李権武)", "kp", None, []),
    ("kp-4d-16", "第16連隊", "kp", "kp-4d", ["kp-4d-16-1", "kp-4d-16-2", "kp-4d-16-3"]),
    ("kp-4d-18", "第18連隊", "kp", "kp-4d", ["kp-4d-18-1", "kp-4d-18-2", "kp-4d-18-3"]),
    ("kp-4d-5", "第5連隊", "kp", "kp-4d", ["kp-4d-5-1", "kp-4d-5-2", "kp-4d-repl", "kp-4d-repl2"]),
    ("kp-4d-sup", "第4師団の砲兵と配属の戦車", "kp", "kp-4d", ["kp-4d-art", "kp-4d-art2", "kp-tk"]),
]

scenario = write_scenario(
    OUT,
    sid="naktong-bulge-1950-08-17",
    name="洛東江突出部・オボンニ稜線 1950年8月17〜18日(2人用 v0・概略図)",
    description=(
        "釜山円陣の西の端。朝鮮人民軍第4師団は洛東江を渡って川の曲がりに橋頭堡を作り、霊山に迫った。"
        "米第8軍は予備の海兵旅団と第9連隊を投じ、海兵隊はオボンニ稜線を、第24師団はクローバーリーフ高地を攻める。"
        "32×24kmに両軍あわせて約25の大隊。各陣営2つの指揮区分で、1対1でも2人で1つの陣営を受け持っても遊べる。"
        "史実では17日の攻めは高い代価を払い、18日に橋頭堡が崩れて人民軍は川の西へ退いた。"
    ),
    notes=(
        "2人用 v0(ユーザー判断 2026-12)。地名の位置・川の曲がりは概略、大隊ごとの位置・戦力・時刻の多くは TODO(要裏取り)。"
        "勝利条件・指揮ポイント・補給量・航空は仮置き。根拠は docs/research/naktong-bulge-1950-08.md。作り直しは tools/scenarios/build_naktong_bulge_1950_08_17.py。"
    ),
    packs=PACKS,
    sides=[("us", "国連軍", "us"), ("kp", "朝鮮人民軍", "kp")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("us", 12), ("kp", 8)]),
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.03), ("minHoursBetweenChanges", 6), ("improveChance", 0.7), ("allowed", ["clear", "overcast"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[
        depot("us-miryang", "us", "e_miryang", 700, 300, 250, 100),
        depot("kp-west", "kp", "w_edge", 150, 20, 50, 5),
    ],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "us",
        "decisive",
        "17日、海兵隊はオボンニ稜線に攻めかかって大きな損害を出し、夕方には人民軍の T-34 を撃破した。第9・第19・第34連隊はクローバーリーフ高地と"
        "オハン高地を攻めた。18日、稜線と高地は落ち、橋頭堡は崩れた。第4師団は重火器の多くを捨てて19日に川の西へ退いた。",
    ),
)

# 航空司令部(盤の外)。海兵の F4U コルセア(空母から)と第5空軍(TODO(要裏取り):機数。出典候補 Montross・Canzona、Futrell『The United States Air Force in Korea』)
add_air_forces(
    scenario,
    [
        (
            "us-air", "us", "第1海兵航空団・第5空軍", 100000,
            [("fb", "戦闘爆撃機(F4U コルセア)", "gen_air_fighter_bomber", 40), ("fb2", "戦闘爆撃機(F-51)", "gen_air_fighter_bomber", 40)],
            (0.15, 0.35),
            "機数は仮置き。TODO(要裏取り)",
        ),
    ],
)
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 国連 {count(scenario['units'], scenario['rules']['reinforcements'], 'us')}・人民軍 {count(scenario['units'], scenario['rules']['reinforcements'], 'kp')})")
