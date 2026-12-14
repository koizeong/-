#!/usr/bin/env python3
"""
天王星作戦の初日・セラフィモヴィチの橋頭堡からの突破 1942年11月19〜20日 のシナリオファイル(2人用 v0・概略図)を作る。

    python3 tools/scenarios/build_uranus_serafimovich_1942_11_19.py

出力: data/scenarios/uranus-serafimovich-1942-11-19.json

ユーザー判断(2026-12):1人用と4人用の大地図の中間の規模で、2人用の作戦を作る。各陣営2つの指揮区分。

スターリングラードの包囲の始まり。19日の朝、霧と雪の中で80分の砲撃の後、南西方面軍の第5戦車軍(ロマネンコ)は
ドン川の南のセラフィモヴィチの橋頭堡から、ルーマニア第3軍の第2軍団(第14・第9歩兵師団)と第5軍団(第5歩兵師団)の境を攻めた。
狙撃兵師団が第1線を割ると、昼すぎに第1・第26戦車軍団が穴へ入り、第26戦車軍団はルーマニア軍の後ろのペレラゾフスキーへ向かった。
予備のルーマニア第1機甲師団(35(t))と独第22装甲師団(戦車は約40両で、燃料と故障に苦しんだ)が反撃に出たが、
戦車軍団の流れを止められなかった。23日、第26戦車軍団はカラチの南で第4機械化軍団と手をつなぎ、第6軍は囲まれた。

ルーマニア軍の編制表はないので、独の歩兵連隊・砲兵・35(t) の大隊を未熟・戦力6〜8割で代える(戦役「スターリングラードの包囲」と同じ)。
根拠と残りの裏取りは docs/research/uranus-serafimovich-1942-11.md。地名の位置は記憶の緯度経度の概略、ドン川・村・線の位置、
部隊の位置・戦力・時刻の多くは TODO(要裏取り):出典候補 Glantz・House『Endgame at Stalingrad』1巻、Glantz『From the Don to the Dnepr』、
Axworthy『Third Axis, Fourth Ally』(ルーマニア軍)、Wikipedia『Operation Uranus』『Operation Uranus Soviet order of battle』。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, hold, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/uranus-serafimovich-1942-11-19.json"

# 国ごとの実数の編制表(独 de・ソ su)と、1942年の独ソのパック(汎用の後ろに重ねる)
PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "ww2-1942-de-su", "de", "su"]),
        ("toe", ["ww1-korea-generic", "ww2-1942-de-su", "de", "su"]),
    ]
)

# 36km × 28km(400m のセル 90 × 70)。origin は地図の真ん中。北の端はドン川
S = Sketch(origin=(49.450, 42.700), cols=90, rows=70, cell=400)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("bridgehead", ("セラフィモヴィチの橋頭堡", 49.545, 42.700)),
        ("line_w", ("ルーマニア軍の第1線(西。第14歩兵師団)", 49.500, 42.620)),
        ("line_e", ("ルーマニア軍の第1線(東。第5歩兵師団)", 49.500, 42.780)),
        ("second", ("第2線の高み(ルーマニア軍の砲兵陣地)", 49.440, 42.700)),
        ("crossroads", ("南の道の分かれ", 49.390, 42.660)),
        ("road_s", ("ペレラゾフスキーへの道", 49.335, 42.720)),
        ("village_w", ("西の村(ルーマニア第2軍団の後ろ)", 49.420, 42.540)),
        ("village_e", ("東の村(ルーマニア第5軍団の後ろ)", 49.420, 42.850)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("H", "hill")
S.terrain("F", "forest")
S.terrain("R", "river")
S.terrain("W", "large_river")
S.terrain("T", "town")
# ドン川(北の端を東西に。橋頭堡の後ろ。位置は概略)と、ステップを南北に刻む谷(バルカ)の小川
S.line([at(49.570, 42.45), at(49.565, 42.60), at(49.572, 42.75), at(49.566, 42.95)], "W", 0)
S.line([at(49.480, 42.540), at(49.430, 42.560), at(49.370, 42.580)], "R", 0)
S.line([at(49.480, 42.880), at(49.420, 42.880), at(49.360, 42.860)], "R", 0)
S.line([at(49.445, 42.680), at(49.440, 42.720)], "H", 1)
for k in ("village_w", "village_e", "crossroads"):
    S.mark(P[k], "T", 0)
S.fill_terrain(seed=1942111901, hill=0.06, forest=0.04, scale_m=3000, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "n_edge": S.snap((P["bridgehead"][0], S.height - 2400)),  # 北(ドン川の橋。ソ連の後ろ)
    "s_edge": S.snap((P["road_s"][0], 0)),  # 南(ペレラゾフスキー。枢軸の後ろ)
    "se_edge": S.snap((S.width, 2000)),  # 南東(第22装甲師団の来る方)
    "sw_edge": S.snap((0, 3000)),  # 南西(ルーマニア第1機甲師団の来る方)
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("n_edge", "bridgehead"), ("bridgehead", "line_w"), ("bridgehead", "line_e"), ("line_w", "second"), ("line_e", "second"),
    ("second", "crossroads"), ("crossroads", "road_s"), ("road_s", "s_edge"), ("line_w", "village_w"), ("village_w", "crossroads"),
    ("line_e", "village_e"), ("village_e", "road_s"), ("se_edge", "village_e"), ("sw_edge", "village_w"),
]:
    S.road(a, b)
# 橋頭堡へのドン川の橋(浮橋。運べる量は仮置き)
S.road("n_edge", "bridgehead", cap=60)

# 時間:19日 07:00〜20日 17:00。昼は 07:00〜17:00、夜は14時間を1ターン
D = Days("1942-11-19", 7, 7, 17, 2)

RO = dict(training="green")
AX = [
    # ======== ルーマニア第2軍団の第14歩兵師団(西)。独の歩兵連隊で代える(TODO(要裏取り):連隊の番号・位置) ========
    unit("ro-14-a", "ax", "de-ir-1942", at(49.505, 42.600), 0, name="ルーマニア第14歩兵師団の連隊(第1)", strength=0.7, entrenchment=2, **RO),
    unit("ro-14-b", "ax", "de-ir-1942", at(49.505, 42.650), 0, name="ルーマニア第14歩兵師団の連隊(第2)", strength=0.7, entrenchment=2, **RO),
    unit("ro-14-c", "ax", "de-ir-1942", at(49.470, 42.620), 0, name="ルーマニア第14歩兵師団の連隊(予備)", strength=0.6, entrenchment=1, **RO),
    unit("ro-9", "ax", "de-ir-1942", at(49.500, 42.520), 30, name="ルーマニア第9歩兵師団の連隊(西の隣)", strength=0.6, entrenchment=2, **RO),
    unit("ro-14-art", "ax", "de-art-abt-lefh18", at(49.450, 42.640), 0, name="ルーマニア第14歩兵師団の砲兵", strength=0.7, **RO),
    # ======== ルーマニア第5軍団の第5歩兵師団(東) ========
    unit("ro-5-a", "ax", "de-ir-1942", at(49.505, 42.750), 0, name="ルーマニア第5歩兵師団の連隊(第1)", strength=0.7, entrenchment=2, **RO),
    unit("ro-5-b", "ax", "de-ir-1942", at(49.505, 42.805), 0, name="ルーマニア第5歩兵師団の連隊(第2)", strength=0.7, entrenchment=2, **RO),
    unit("ro-5-c", "ax", "de-ir-1942", at(49.470, 42.780), 0, name="ルーマニア第5歩兵師団の連隊(予備)", strength=0.6, entrenchment=1, **RO),
    unit("ro-5-art", "ax", "de-art-abt-lefh18", at(49.450, 42.760), 0, name="ルーマニア第5歩兵師団の砲兵", strength=0.7, **RO),
    unit("ro-at", "ax", "de-pzjg-abt-1940", at(49.445, 42.700), 0, name="ルーマニア軍の対戦車砲の大隊(37mm・47mm)", strength=0.6, **RO),
    unit("ro-corps-art", "ax", "de-art-abt-sfh18", at(49.420, 42.700), 0, name="ルーマニア第3軍の重砲の大隊", strength=0.6, **RO),
]
units = list(AX)

SU = [
    # ======== 第5戦車軍(ロマネンコ)の狙撃兵師団。橋頭堡の中(1師団を2つの駒) ========
    unit("su-47g-a", "su", "su-rifle-regt-1942", at(49.535, 42.610), 180, training="regular", name="第47親衛狙撃兵師団(第1)", strength=0.9),
    unit("su-47g-b", "su", "su-rifle-regt-1942", at(49.540, 42.650), 180, training="regular", name="第47親衛狙撃兵師団(第2)", strength=0.9),
    unit("su-119-a", "su", "su-rifle-regt-1942", at(49.540, 42.700), 180, training="regular", name="第119狙撃兵師団(第1)", strength=0.9),
    unit("su-119-b", "su", "su-rifle-regt-1942", at(49.535, 42.730), 180, training="regular", name="第119狙撃兵師団(第2)", strength=0.9),
    unit("su-14g-a", "su", "su-rifle-regt-1942", at(49.535, 42.770), 180, training="regular", name="第14親衛狙撃兵師団(第1)", strength=0.9),
    unit("su-14g-b", "su", "su-rifle-regt-1942", at(49.540, 42.810), 180, training="regular", name="第14親衛狙撃兵師団(第2)", strength=0.9),
    # ======== 戦車軍団(橋頭堡の後ろで待つ。狙撃兵が第1線を割ってから入る) ========
    unit("su-1tc-89", "su", "su_tank_brigade_1942", at(49.555, 42.640), 180, "column", training="regular", name="第89戦車旅団(第1戦車軍団)"),
    unit("su-1tc-117", "su", "su_tank_brigade_1942", at(49.558, 42.660), 180, "column", training="regular", name="第117戦車旅団(第1戦車軍団)"),
    unit("su-1tc-159", "su", "su_tank_brigade_1942", at(49.556, 42.680), 180, "column", training="green", name="第159戦車旅団(第1戦車軍団)"),
    unit("su-26tc-19", "su", "su_tank_brigade_1942", at(49.556, 42.730), 180, "column", training="regular", name="第19戦車旅団(第26戦車軍団)"),
    unit("su-26tc-157", "su", "su_tank_brigade_1942", at(49.558, 42.750), 180, "column", training="regular", name="第157戦車旅団(第26戦車軍団)"),
    unit("su-26tc-216", "su", "su_tank_brigade_1942", at(49.555, 42.770), 180, "column", training="green", name="第216戦車旅団(第26戦車軍団)"),
    # ======== 砲兵(80分の砲撃) ========
    unit("su-art1", "su", "su_artillery_battalion_1942", at(49.552, 42.620), 180, name="第5戦車軍の砲兵(76mm・122mm)"),
    unit("su-art2", "su", "su_artillery_battalion_1942", at(49.552, 42.780), 180, name="第5戦車軍の砲兵(第2)"),
    unit("su-art3", "su", "su-art-bn-m30", at(49.560, 42.700), 180, name="最高司令部予備の砲兵(122mm 榴弾砲)"),
]
units += SU

reinforcements = [
    # 枢軸の予備:独第22装甲師団(戦車約40両。燃料と故障に苦しんだ)とルーマニア第1機甲師団(35(t))。TODO(要裏取り):着いた時刻と両数
    reinforcement("de-22pz-pz204", "ax", "de-pz-regt-1942", EDGES["se_edge"], 315, D.turn(1, 13), "第204戦車連隊(第22装甲師団)", training="regular", strength=0.3, fuel=0.5),
    reinforcement("de-22pz-129", "ax", "de-schuetzen-regt-1942", EDGES["se_edge"], 315, D.turn(1, 14), "第129装甲擲弾兵連隊(第22装甲師団)", training="regular", strength=0.4, fuel=0.5),
    reinforcement("ro-1ad-pz", "ax", "de-pz-abt-1940-38t", EDGES["sw_edge"], 45, D.turn(1, 13), "ルーマニア第1機甲師団の第1戦車連隊(R-2=35(t))", training="green", strength=0.8),
    reinforcement("ro-1ad-inf", "ax", "de-schuetzen-regt-1942", EDGES["sw_edge"], 45, D.turn(1, 15), "ルーマニア第1機甲師団の自動車化歩兵", training="green", strength=0.6),
    reinforcement("ro-15", "ax", "de-ir-1942", EDGES["s_edge"], 0, D.turn(2, 8), "ルーマニア第15歩兵師団の連隊(南から)", training="green", strength=0.6),
    # ソ連:第8騎兵軍団(20日。突破口へ。騎兵は狙撃兵連隊で代える)
    reinforcement("su-8cc", "su", "su-rifle-regt-1942", EDGES["n_edge"], 180, D.turn(2, 7), "第8騎兵軍団の騎兵師団", training="regular", strength=0.7),
]

objectives = [
    objective("bridgehead", "セラフィモヴィチの橋頭堡", P["bridgehead"], 1, "su", 700),
    objective("line_w", "第1線(西)", P["line_w"], 1, "ax", 700),
    objective("line_e", "第1線(東)", P["line_e"], 1, "ax", 700),
    objective("second", "第2線の高み", P["second"], 2, "ax", 700),
    objective("crossroads", "南の道の分かれ", P["crossroads"], 2, "ax", 600),
    objective("road_s", "ペレラゾフスキーへの道", P["road_s"], 3, "ax", 700),
]
HOLDS = [hold(o["id"], o["weight"]) for o in objectives]
victory = L(
    [
        (
            "su",
            side_victory(
                HOLDS + [enemy_loss(2, 0.4, "ax-loss")],
                (10, ["hold:second", "hold:crossroads", "hold:road_s"]),
                (5, ["hold:second"]),
                urgency=1.0,
            ),
        ),
        (
            "ax",
            side_victory(
                HOLDS + [enemy_loss(2, 0.3, "su-loss")],
                (8, ["hold:line_w", "hold:line_e", "hold:second"]),
                (5, ["hold:second", "hold:road_s"]),
            ),
        ),
    ]
)

COMMANDS = [
    ("su-1tc", "su", "第1戦車軍団と第47親衛・第119狙撃兵師団(西)", ["su-1tc-f", "su-west"]),
    ("su-26tc", "su", "第26戦車軍団と第14親衛狙撃兵師団・砲兵(東)", ["su-26tc-f", "su-east", "su-art-f"]),
    ("ro-2c", "ax", "ルーマニア第2軍団と第1機甲師団(西)", ["ro-2c-f", "ro-1ad-f"]),
    ("ro-5c", "ax", "ルーマニア第5軍団と独第22装甲師団(東)", ["ro-5c-f", "de-22pz-f"]),
]

FORMATIONS = [
    ("su-5ta", "第5戦車軍(ロマネンコ)", "su", None, []),
    ("su-1tc-f", "第1戦車軍団(ブトコフ)", "su", "su-5ta", ["su-1tc-89", "su-1tc-117", "su-1tc-159"]),
    ("su-26tc-f", "第26戦車軍団(ロジン)", "su", "su-5ta", ["su-26tc-19", "su-26tc-157", "su-26tc-216"]),
    ("su-west", "第47親衛・第119狙撃兵師団", "su", "su-5ta", ["su-47g-a", "su-47g-b", "su-119-a", "su-119-b", "su-8cc"]),
    ("su-east", "第14親衛狙撃兵師団", "su", "su-5ta", ["su-14g-a", "su-14g-b"]),
    ("su-art-f", "第5戦車軍の砲兵", "su", "su-5ta", ["su-art1", "su-art2", "su-art3"]),
    ("ro-3a", "ルーマニア第3軍(ドゥミトレスク)", "ax", None, ["ro-at", "ro-corps-art"]),
    ("ro-2c-f", "ルーマニア第2軍団", "ax", "ro-3a", ["ro-14-a", "ro-14-b", "ro-14-c", "ro-9", "ro-14-art", "ro-15"]),
    ("ro-1ad-f", "ルーマニア第1機甲師団", "ax", "ro-3a", ["ro-1ad-pz", "ro-1ad-inf"]),
    ("ro-5c-f", "ルーマニア第5軍団", "ax", "ro-3a", ["ro-5-a", "ro-5-b", "ro-5-c", "ro-5-art"]),
    ("de-22pz-f", "第22装甲師団(第48装甲軍団)", "ax", None, ["de-22pz-pz204", "de-22pz-129"]),
]

# 1師団を2つの駒にしたソ連の狙撃兵師団、代わりの編制表のルーマニア軍の師団、戦車の少ない第22装甲師団には師団直轄の部隊を足さない
__import__("divisional_troops").SKIP["uranus-serafimovich-1942-11-19"] = {
    "第47親衛狙撃兵師団", "第119狙撃兵師団", "第14親衛狙撃兵師団", "ルーマニア第14歩兵師団", "ルーマニア第9歩兵師団", "ルーマニア第5歩兵師団",
    "ルーマニア第15歩兵師団", "ルーマニア第1機甲師団", "第22装甲師団", "第14歩兵師団", "第9歩兵師団", "第5歩兵師団", "第15歩兵師団", "第1機甲師団",
}

scenario = write_scenario(
    OUT,
    sid="uranus-serafimovich-1942-11-19",
    name="天王星作戦・セラフィモヴィチの橋頭堡 1942年11月19〜20日(2人用 v0・概略図)",
    description=(
        "スターリングラードの包囲の始まり。霧と雪の朝、80分の砲撃の後、第5戦車軍はドン川の南の橋頭堡からルーマニア第3軍の陣地を攻める。"
        "狙撃兵が第1線を割れば、第1・第26戦車軍団が穴へ入って南のペレラゾフスキーへ向かう。ルーマニア軍は、予備の第1機甲師団と"
        "独第22装甲師団の反撃まで持ちこたえられるか。ルーマニア軍は独の編制表を未熟・戦力6〜8割で代える。"
        "36×28kmに両軍あわせて約35の連隊・旅団。各陣営2つの指揮区分で、1対1でも2人で1つの陣営を受け持っても遊べる。"
    ),
    notes=(
        "2人用 v0(ユーザー判断 2026-12)。地名の位置・ドン川・線は概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り)。ルーマニア軍は独の編制表で代える。"
        "勝利条件・指揮ポイント・補給量は仮置き。霧と雪で航空は飛ばない。根拠は docs/research/uranus-serafimovich-1942-11.md。"
        "作り直しは tools/scenarios/build_uranus_serafimovich_1942_11_19.py。"
    ),
    packs=PACKS,
    sides=[("su", "ソ連軍", "su"), ("ax", "枢軸軍(ルーマニア軍・独軍)", "de")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("su", 14), ("ax", 12)]),
    weather=L(
        [
            ("initial", "fog"),
            ("changeChancePerHour", 0.04),
            ("minHoursBetweenChanges", 4),
            ("improveChance", 0.3),
            ("allowed", ["fog"]),
            ("schedule", [L([("turn", D.turn(1, 11)), ("weather", "snow"), ("allowed", ["snow", "overcast", "fog"])])]),
        ]
    ),
    units=units,
    reinforcements=reinforcements,
    depots=[
        depot("su-don", "su", "n_edge", 700, 300, 250, 120),
        depot("ax-south", "ax", "s_edge", 400, 100, 120, 30),
    ],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "su",
        "decisive",
        "19日、霧と雪の中の砲撃の後、狙撃兵師団はルーマニア軍の第1線を割り、昼すぎに第1・第26戦車軍団が穴へ入った。"
        "ルーマニア第1機甲師団と独第22装甲師団の反撃は戦車軍団を止められず、第26戦車軍団はペレラゾフスキーへ進んだ。"
        "ルーマニア第3軍の第2・第5軍団は崩れ、一部はラスポピンスカヤで囲まれた。23日に第6軍の包囲が閉じた。",
    ),
)

# 霧と雪で両陣営の航空はほとんど飛ばなかった。航空司令部は置かない
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 ソ {count(scenario['units'], scenario['rules']['reinforcements'], 'su')}・枢軸 {count(scenario['units'], scenario['rules']['reinforcements'], 'ax')})")
