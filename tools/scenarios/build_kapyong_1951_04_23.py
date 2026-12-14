#!/usr/bin/env python3
"""
加平(カピョン)の戦い 1951年4月23〜25日 のシナリオファイル(1人用 v0・概略図)を作る。

    python3 tools/scenarios/build_kapyong_1951_04_23.py

出力: data/scenarios/kapyong-1951-04-23.json

ユーザー判断(2026-12):1人用・2人用・4人用の作戦を6つずつ。これは1人用(指揮区分なし)。

志願軍の春季攻勢(第5次戦役)の西の中央。韓国第6師団が崩れて加平川の谷を退くと、英連邦第27旅団は谷の出口をふさいだ。
第3大隊オーストラリア連隊(3 RAR)は東の504高地、第2大隊プリンセス・パトリシア軽歩兵(2 PPCLI)は西の677高地、
第1大隊ミドルセックスは後ろに控え、ニュージーランド第16野砲連隊と米第72戦車大隊の中隊が支えた。
23日の夜から志願軍第118師団が攻め、3 RAR は24日の夕方に谷へ戦いながら下がった。2 PPCLI は24〜25日の夜に囲まれて踏みとどまり、
25日の午後に道が開いて救われた。谷は破られず、志願軍の攻勢を鈍らせた。

国連軍は大隊、志願軍は連隊。英連邦の大隊は英の1944年の歩兵大隊、韓国第6師団の残りは韓国の歩兵連隊で代える。
根拠と残りの裏取りは docs/research/kapyong-1951-04.md。地名・高地の位置は概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り):
出典候補 O'Neill『Australia in the Korean War』2巻、Wood『Strange Battleground』、Johnston『A Duty Done』、AWM「Battle of Kapyong」。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Hourly, count, depot, enemy_loss, hold, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/kapyong-1951-04-23.json"

PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "ww2-1944-us-de", "us", "uk", "korea-north", "korea-south"]),
        ("toe", ["ww1-korea-generic", "ww2-1944-us-de", "us", "uk", "korea-north", "korea-south"]),
    ]
)

# 16km × 14km(250m のセル 64 × 56)。origin は地図の真ん中
S = Sketch(origin=(37.880, 127.520), cols=64, rows=56, cell=250)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("h504", ("504高地(3 RAR)", 37.900, 127.540)),
        ("h677", ("677高地(2 PPCLI)", 37.895, 127.495)),
        ("valley", ("谷の出口(ミドルセックス)", 37.870, 127.520)),
        ("kapyong", ("加平の町(後ろ)", 37.830, 127.510)),
        ("chuktun", ("竹屯里(谷の北の村)", 37.935, 127.530)),
        ("ford", ("加平川の浅瀬", 37.885, 127.525)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("H", "hill")
S.terrain("M", "hill")
S.terrain("F", "forest")
S.terrain("R", "river")
S.terrain("T", "town")
# 山がちな地図。加平川は北東から谷を下って南西へ(概略)
S.rect((0, 0), (S.width, S.height), "H")
S.line([at(37.950, 127.545), at(37.920, 127.535), at(37.890, 127.522), at(37.860, 127.512), at(37.820, 127.505)], "R", 0)
# 谷の底は開けた田畑
S.terrain("P", "plain")
S.line([at(37.950, 127.540), at(37.920, 127.530), at(37.890, 127.520), at(37.860, 127.512), at(37.815, 127.505)], "P", 2)
S.line([at(37.950, 127.545), at(37.920, 127.535), at(37.890, 127.522), at(37.860, 127.512), at(37.820, 127.505)], "R", 0)
# 2つの高地(急な山)
S.mark(P["h504"], "M", 2)
S.mark(P["h677"], "M", 3)
for k in ("kapyong", "chuktun"):
    S.mark(P[k], "T", 1)
S.fill_terrain(seed=1951042301, hill=0.0, forest=0.18, scale_m=1200, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {"n_edge": S.snap((P["chuktun"][0], S.height)), "s_edge": S.snap((P["kapyong"][0], 0)), "nw_edge": S.snap((0, S.height - 1000)), "ne_edge": S.snap((S.width, S.height - 2000))}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [("n_edge", "chuktun"), ("chuktun", "ford"), ("ford", "valley"), ("valley", "kapyong"), ("kapyong", "s_edge"), ("nw_edge", "h677"), ("h677", "valley"), ("ne_edge", "h504"), ("h504", "ford")]:
    S.road(a, b)

# 23日 20:00〜25日 15:00(44ターン)。暗い時間は 19:00〜05:00(TODO(要裏取り):日の出・日の入り)
D = Hourly("1951-04-23", 20, 44)
DARK = D.dark([((1, 20), (2, 5)), ((2, 19), (3, 5))])

UN = [
    # ======== 英連邦第27旅団(バーク)。TODO(要裏取り):中隊の置き方 ========
    unit("un-3rar", "un", "uk-inf-bn-1944", P["h504"], 0, name="第3大隊オーストラリア連隊(504高地)", training="veteran", entrenchment=2),
    unit("un-2ppcli", "un", "uk-inf-bn-1944", P["h677"], 0, name="第2大隊プリンセス・パトリシア軽歩兵(677高地)", training="regular", entrenchment=2),
    unit("un-1mx", "un", "uk-inf-bn-1944", P["valley"], 0, name="第1大隊ミドルセックス(谷の出口)", training="veteran", entrenchment=2),
    unit("un-16nz", "un", "uk-field-regt-25pdr", at(37.850, 127.515), 0, name="ニュージーランド第16野砲連隊(25ポンド砲)", training="regular"),
    unit("un-72tk", "un", "us-tank-bn-1950-e8", at(37.890, 127.522), 0, name="米第72戦車大隊 A中隊(谷の中)", training="regular", strength=0.3),
    unit("un-213fa", "un", "us-fa-bn-155", at(37.840, 127.500), 0, name="米の砲兵大隊(第9軍団の155mm)", training="regular", strength=0.5),
    # 韓国第6師団の退く連隊(戦力・士気が低い)
    unit("un-rok-19", "un", "rok-inf-regt-1950", at(37.925, 127.525), 180, "column", name="韓国第6師団 第19連隊(退却中)", training="green", strength=0.4, morale=0.35),
    unit("un-rok-2", "un", "rok-inf-regt-1950", at(37.930, 127.505), 180, "column", name="韓国第6師団 第2連隊(退却中)", training="green", strength=0.35, morale=0.3),
]
units = list(UN)

CN = [
    # ======== 志願軍第118師団(第40軍)。TODO(要裏取り):連隊の受け持ち ========
    unit("cn-352", "cn", "cn-inf-regt-1950", at(37.955, 127.545), 180, "column", name="第352連隊(第118師団)", training="veteran", strength=0.8),
    unit("cn-353", "cn", "cn-inf-regt-1950", at(37.950, 127.510), 180, "column", name="第353連隊(第118師団)", training="veteran", strength=0.8),
    unit("cn-354", "cn", "cn-inf-regt-1950", at(37.960, 127.480), 180, "column", name="第354連隊(第118師団)", training="regular", strength=0.8),
    unit("cn-118-art", "cn", "kp-art-bn-1950", at(37.965, 127.525), 180, name="第118師団の砲兵(迫撃砲・山砲)", training="regular", strength=0.5),
]
units += CN

reinforcements = [
    reinforcement("cn-60-a", "cn", "cn-inf-regt-1950", EDGES["ne_edge"], 225, D.turn(2, 2), "第60師団の連隊(東から)", training="regular", strength=0.8),
    reinforcement("cn-60-b", "cn", "cn-inf-regt-1950", EDGES["nw_edge"], 135, D.turn(2, 18), "第120師団の連隊(西から)", training="regular", strength=0.8),
    # 国連:米第5騎兵連隊の大隊(25日。TODO(要裏取り))
    reinforcement("un-5cav", "un", "us-inf-bn-1950", EDGES["s_edge"], 0, D.turn(2, 12), "米第5騎兵連隊の大隊(第1騎兵師団)", training="regular"),
]

objectives = [
    objective("h504", "504高地", P["h504"], 2, "un", 500),
    objective("h677", "677高地", P["h677"], 2, "un", 500),
    objective("valley", "谷の出口", P["valley"], 3, "un", 600),
    objective("kapyong", "加平の町", P["kapyong"], 2, "un", 500),
]
HOLDS = [hold(o["id"], o["weight"]) for o in objectives]
victory = L(
    [
        (
            "cn",
            side_victory(
                HOLDS + [enemy_loss(2, 0.4, "un-loss")],
                (7, ["hold:valley", "hold:kapyong"]),
                (4, ["hold:valley"]),
                urgency=1.0,
            ),
        ),
        (
            "un",
            side_victory(
                HOLDS + [enemy_loss(2, 0.3, "cn-loss")],
                (9, ["hold:valley", "hold:h677", "hold:kapyong"]),
                (5, ["hold:valley", "hold:kapyong"]),
            ),
        ),
    ]
)

FORMATIONS = [
    ("un-9c", "米第9軍団", "un", None, ["un-213fa", "un-72tk", "un-5cav"]),
    ("un-27", "英連邦第27旅団(バーク)", "un", "un-9c", ["un-3rar", "un-2ppcli", "un-1mx", "un-16nz"]),
    ("un-rok6", "韓国第6師団", "un", "un-9c", ["un-rok-19", "un-rok-2"]),
    ("cn-40a", "志願軍第40軍", "cn", None, ["cn-60-a", "cn-60-b"]),
    ("cn-118", "第118師団", "cn", "cn-40a", ["cn-352", "cn-353", "cn-354", "cn-118-art"]),
]

__import__("divisional_troops").SKIP["kapyong-1951-04-23"] = {"第118師団", "韓国第6師団", "第6師団"}

scenario = write_scenario(
    OUT,
    sid="kapyong-1951-04-23",
    name="加平の戦い 1951年4月23〜25日(1人用 v0・概略図)",
    description=(
        "志願軍の春季攻勢。韓国第6師団が崩れて加平川の谷を退き、英連邦第27旅団が谷の出口をふさぐ。"
        "オーストラリアの大隊は504高地、カナダの大隊は677高地。夜ごとに攻め寄せる志願軍第118師団から、谷を2晩守り抜けるか。"
        "夜は1時間ごとの暗い時間。16×14kmの山地。"
    ),
    notes=(
        "1人用 v0(ユーザー判断 2026-12)。地名・高地の位置・川は概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り)。"
        "英連邦の大隊は英の1944年の歩兵大隊、韓国第6師団は韓国の歩兵連隊で代える。勝利条件・指揮ポイント・補給量・航空は仮置き。"
        "根拠は docs/research/kapyong-1951-04.md。作り直しは tools/scenarios/build_kapyong_1951_04_23.py。"
    ),
    packs=PACKS,
    sides=[("un", "国連軍", "uk"), ("cn", "中国人民志願軍", "cn")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("un", 8), ("cn", 8)]),
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.03), ("minHoursBetweenChanges", 6), ("improveChance", 0.6), ("allowed", ["clear", "overcast"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[depot("un-kapyong", "un", "s_edge", 400, 100, 150, 40), depot("cn-north", "cn", "n_edge", 120, 10, 40, 5)],
    formation_spec=FORMATIONS,
    commands=[],
    outcome=(
        "un",
        "limited",
        "23日の夜から第118師団が攻め、3 RAR は504高地で一晩もちこたえて24日の夕方に谷へ戦いながら下がった。"
        "2 PPCLI は677高地で囲まれて24〜25日の夜を踏みとどまり、25日の午後に道が開いて救われた。谷は破られず、志願軍の攻勢は鈍った。",
    ),
)
del scenario["rules"]["night"]
scenario["rules"]["darkTurns"] = DARK

# 航空司令部(昼だけ。暗い時間は飛べない)。機数はチピョンニと同じくらいの仮置き。志願軍は航空なし
add_air_forces(
    scenario,
    [("un-5af", "un", "米第5空軍(近接航空支援)", 120000, [("fb", "戦闘爆撃機(F-80・F-51・コルセア)", "gen_air_fighter_bomber", 48)], (0.2, 0.4), "機数・出撃数は TODO(要裏取り)。仮置き")],
)
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 国連 {count(scenario['units'], scenario['rules']['reinforcements'], 'un')}・志願 {count(scenario['units'], scenario['rules']['reinforcements'], 'cn')})")
