#!/usr/bin/env python3
"""
雲山(ウンサン)の戦い 1950年11月1〜2日 のシナリオファイル(2人用 v0・概略図)を作る。

    python3 tools/scenarios/build_unsan_1950_11_01.py

出力: data/scenarios/unsan-1950-11-01.json

ユーザー判断(2026-12):1人用・2人用・4人用の作戦を6つずつ。これは2人用(各陣営2つの指揮区分)。

志願軍の第一次戦役。鴨緑江へ向けて北上した国連軍の西の先頭、韓国第1師団と、その交代に来た米第1騎兵師団の第8騎兵連隊が
雲山のまわりにいた。11月1日の夕方から志願軍第39軍が雲山を囲み、韓国第15連隊が崩れて第8騎兵連隊の側面が開いた。
第1・第2大隊は雲山の町へ下がって南へ抜けようとしたが、町の南の道は断たれ、第3大隊は南面川の南で囲まれた。
救援に来た第5騎兵連隊は道の封鎖を破れず退いた。第8騎兵連隊は600人以上を失ったとされる。

国連軍は米の大隊と韓国の連隊、志願軍は連隊。根拠と残りの裏取りは docs/research/unsan-1950-11.md。
雲山の位置・川・道は概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り):
出典候補 Appleman『South to the Naktong, North to the Yalu』(米陸軍公刊戦史)の第37章、Mossman『Ebb and Flow』、
米陸軍軍事史センター「Disaster at Unsan」、中国側の『抗美援朝戦争史』。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Hourly, count, depot, enemy_loss, hold, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/unsan-1950-11-01.json"

PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "ww2-1944-us-de", "us", "su", "korea-north", "korea-south"]),
        ("toe", ["ww1-korea-generic", "ww2-1944-us-de", "us", "su", "korea-north", "korea-south"]),
    ]
)

# 32km × 28km(400m のセル 80 × 70)。雲山の位置は概略(TODO(要裏取り))
S = Sketch(origin=(39.960, 125.850), cols=80, rows=70, cell=400)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("unsan", ("雲山の町", 39.975, 125.850)),
        ("ford", ("南面川の渡り(第3大隊)", 39.955, 125.855)),
        ("roadblock", ("町の南の道の分かれ(封鎖の地点)", 39.935, 125.840)),
        ("yongsan", ("龍山洞(後ろの分かれ道)", 39.880, 125.820)),
        ("north", ("雲山の北の高地(第8騎兵連隊の第1大隊)", 40.010, 125.835)),
        ("east", ("雲山の東の高地(韓国第15連隊)", 39.990, 125.900)),
        ("bugle", ("ラッパ高地(救援の道)", 39.910, 125.880)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("H", "hill")
S.terrain("P", "plain")
S.terrain("F", "forest")
S.terrain("R", "river")
S.terrain("T", "town")
# 山地の中の谷。谷の底と川(九龍江の支流・南面川)は概略
S.rect((0, 0), (S.width, S.height), "H")
VALLEY = [at(40.080, 125.840), at(40.010, 125.845), at(39.975, 125.850), at(39.940, 125.840), at(39.880, 125.820), at(39.840, 125.810)]
S.line(VALLEY, "P", 3)
S.line([at(39.960, 125.700), at(39.958, 125.780), at(39.955, 125.855), at(39.958, 125.950), at(39.965, 126.000)], "P", 1)
S.line([at(39.960, 125.700), at(39.958, 125.780), at(39.955, 125.855), at(39.958, 125.950), at(39.965, 126.000)], "R", 0)
S.mark(P["unsan"], "T", 2)
S.mark(P["yongsan"], "T", 1)
S.fill_terrain(seed=1950110101, hill=0.0, forest=0.2, scale_m=1500, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "n_edge": S.snap((P["north"][0], S.height)),
    "s_edge": S.snap((P["yongsan"][0], 0)),
    "w_edge": S.snap((0, P["unsan"][1] + 2000)),
    "e_edge": S.snap((S.width, P["east"][1])),
    "se_edge": S.snap((S.width, P["bugle"][1] - 3000)),
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("n_edge", "north"), ("north", "unsan"), ("unsan", "ford"), ("ford", "roadblock"), ("roadblock", "yongsan"), ("yongsan", "s_edge"),
    ("w_edge", "unsan"), ("e_edge", "east"), ("east", "unsan"), ("roadblock", "bugle"), ("bugle", "se_edge"),
]:
    S.road(a, b)

# 1日 15:00 から 30時間。暗い時間は 1日 17:00〜2日 06:00 と 2日 18:00 から
D = Hourly("1950-11-01", 15, 30)
DARK = D.dark([((1, 17), (2, 6)), ((2, 18), (2, 21))])

UN = [
    # ======== 第8騎兵連隊(第1騎兵師団)。大隊ごと ========
    unit("un-8cav-1", "un", "us-inf-bn-1950", P["north"], 0, name="第8騎兵連隊 第1大隊(北の高地)", training="regular", entrenchment=1),
    unit("un-8cav-2", "un", "us-inf-bn-1950", at(39.995, 125.825), 315, name="第8騎兵連隊 第2大隊(北西の高地)", training="regular", entrenchment=1),
    unit("un-8cav-3", "un", "us-inf-bn-1950", P["ford"], 90, name="第8騎兵連隊 第3大隊(南面川の南)", training="regular"),
    unit("un-99fa", "un", "us-fa-bn-105", at(39.965, 125.845), 0, name="第99野砲大隊", training="regular"),
    unit("un-70tk", "un", "us-tank-bn-1950-e8", at(39.968, 125.852), 0, name="第70戦車大隊の中隊", training="regular", strength=0.25),
    # ======== 韓国第1師団(白善燁)。東と北の高地 ========
    unit("un-rok-15", "un", "rok-inf-regt-1950", P["east"], 45, name="韓国第15連隊(東の高地)", training="green", strength=0.8, morale=0.6, entrenchment=1),
    unit("un-rok-12", "un", "rok-inf-regt-1950", at(40.030, 125.880), 0, name="韓国第12連隊(北東の高地)", training="green", strength=0.8, morale=0.6, entrenchment=1),
    unit("un-rok-11", "un", "rok-inf-regt-1950", at(39.985, 125.780), 270, name="韓国第11連隊(西の高地)", training="green", strength=0.8, morale=0.6, entrenchment=1),
    unit("un-rok-art", "un", "us-fa-bn-105", at(39.950, 125.860), 0, name="韓国第1師団の砲兵(米の砲兵大隊で代える)", training="green", strength=0.6),
]
units = list(UN)

CN = [
    # ======== 志願軍第39軍。第116師団が北と東から、第115師団が西と南へ回る ========
    unit("cn-346", "cn", "cn-inf-regt-1950", at(40.055, 125.860), 180, "column", name="第346連隊(第116師団)", training="veteran", strength=1.0),
    unit("cn-347", "cn", "cn-inf-regt-1950", at(40.020, 125.930), 225, "column", name="第347連隊(第116師団)", training="veteran", strength=1.0),
    unit("cn-348", "cn", "cn-inf-regt-1950", at(40.060, 125.820), 180, "column", name="第348連隊(第116師団)", training="veteran", strength=1.0),
    unit("cn-343", "cn", "cn-inf-regt-1950", at(39.930, 125.720), 90, "column", name="第343連隊(第115師団。南へ回る)", training="veteran", strength=1.0),
    unit("cn-344", "cn", "cn-inf-regt-1950", at(39.990, 125.720), 90, "column", name="第344連隊(第115師団)", training="veteran", strength=1.0),
    unit("cn-345", "cn", "cn-inf-regt-1950", at(39.960, 125.950), 270, "column", name="第345連隊(第115師団。東から)", training="veteran", strength=1.0),
    unit("cn-116-art", "cn", "kp-art-bn-1950", at(40.050, 125.880), 180, name="第116師団の砲兵(迫撃砲・山砲)", training="regular", strength=0.5),
    unit("cn-115-art", "cn", "kp-art-bn-1950", at(39.970, 125.730), 90, name="第115師団の砲兵(迫撃砲・山砲)", training="regular", strength=0.5),
]
units += CN

reinforcements = [
    reinforcement("un-5cav-1", "un", "us-inf-bn-1950", EDGES["se_edge"], 300, D.turn(2, 7), "第5騎兵連隊 第1大隊(救援)", training="regular"),
    reinforcement("un-5cav-2", "un", "us-inf-bn-1950", EDGES["s_edge"], 0, D.turn(2, 9), "第5騎兵連隊 第2大隊(救援)", training="regular"),
    reinforcement("un-61fa", "un", "us-fa-bn-105", EDGES["s_edge"], 0, D.turn(2, 9), "第61野砲大隊", training="regular"),
    reinforcement("cn-349", "cn", "cn-inf-regt-1950", EDGES["n_edge"], 180, D.turn(1, 20), "第117師団の連隊(北から)", training="regular", strength=0.9),
    reinforcement("cn-350", "cn", "cn-inf-regt-1950", EDGES["e_edge"], 270, D.turn(2, 1), "第117師団の連隊(東から)", training="regular", strength=0.9),
]

objectives = [
    objective("unsan", "雲山の町", P["unsan"], 2, "un", 700),
    objective("ford", "南面川の渡り", P["ford"], 1, "un", 500),
    objective("roadblock", "町の南の道の分かれ", P["roadblock"], 2, "un", 500),
    objective("yongsan", "龍山洞", P["yongsan"], 2, "un", 600),
    objective("east", "東の高地", P["east"], 1, "un", 500),
]
HOLDS = [hold(o["id"], o["weight"]) for o in objectives]
victory = L(
    [
        # 志願軍は雲山と国連の損耗35%で決定的、勝利点5で限定的(目標の組み合わせを細かく決めると、町を取り国連に4割の損害を出しても引き分けになったため)
    ("cn", side_victory(HOLDS + [enemy_loss(3, 0.35, "un-loss")], (7, ["hold:unsan", "un-loss"]), (5, []), urgency=1.0)),
        # 国連の勝ちは自軍の損耗35%以下も要る(道を守っても部隊が崩れていれば勝ちにしない。両陣営が限定的を満たして引き分けが多かったため)
        ("un", side_victory(HOLDS + [enemy_loss(2, 0.3, "cn-loss"), L([("id", "un-intact"), ("type", "ownLoss"), ("max", 0.35), ("points", 1)])], (9, ["hold:unsan", "hold:roadblock", "hold:yongsan", "un-intact"]), (6, ["hold:roadblock", "hold:yongsan", "un-intact"]))),
    ]
)

COMMANDS = [
    ("un-cav", "un", "第1騎兵師団(第8騎兵連隊と救援の第5騎兵連隊)", ["un-8cav-f", "un-5cav-f"]),
    ("un-rok", "un", "韓国第1師団", ["un-rok1"]),
    ("cn-116c", "cn", "第116師団と第117師団", ["cn-116", "cn-117"]),
    ("cn-115c", "cn", "第115師団", ["cn-115"]),
]
FORMATIONS = [
    ("un-1c", "米第1軍団", "un", None, []),
    ("un-1cd", "第1騎兵師団", "un", "un-1c", []),
    ("un-8cav-f", "第8騎兵連隊", "un", "un-1cd", ["un-8cav-1", "un-8cav-2", "un-8cav-3", "un-99fa", "un-70tk"]),
    ("un-5cav-f", "第5騎兵連隊", "un", "un-1cd", ["un-5cav-1", "un-5cav-2", "un-61fa"]),
    ("un-rok1", "韓国第1師団(白善燁)", "un", "un-1c", ["un-rok-15", "un-rok-12", "un-rok-11", "un-rok-art"]),
    ("cn-39a", "志願軍第39軍", "cn", None, []),
    ("cn-116", "第116師団", "cn", "cn-39a", ["cn-346", "cn-347", "cn-348", "cn-116-art"]),
    ("cn-115", "第115師団", "cn", "cn-39a", ["cn-343", "cn-344", "cn-345", "cn-115-art"]),
    ("cn-117", "第117師団", "cn", "cn-39a", ["cn-349", "cn-350"]),
]
__import__("divisional_troops").SKIP["unsan-1950-11-01"] = {"第1騎兵師団", "韓国第1師団", "第1師団", "第116師団", "第115師団", "第117師団"}

scenario = write_scenario(
    OUT,
    sid="unsan-1950-11-01",
    name="雲山の戦い 1950年11月1〜2日(2人用 v0・概略図)",
    description=(
        "鴨緑江を目指した国連軍の西の先頭。雲山のまわりの韓国第1師団と米第8騎兵連隊を、夕暮れから志願軍第39軍が囲む。"
        "夜の山から攻め寄せる志願軍は町の南の道を断てるか。国連軍は道を守って南へ抜けられるか。"
        "夜は1時間ごとの暗い時間。32×28kmの山地。各陣営2つの指揮区分で、1対1でも2人で1つの陣営を受け持っても遊べる。"
    ),
    notes=(
        "2人用 v0(ユーザー判断 2026-12)。雲山の位置・川・道は概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り)。"
        "勝利条件・指揮ポイント・補給量・航空は仮置き。根拠は docs/research/unsan-1950-11.md。作り直しは tools/scenarios/build_unsan_1950_11_01.py。"
    ),
    packs=PACKS,
    sides=[("un", "国連軍", "us"), ("cn", "中国人民志願軍", "cn")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("un", 10), ("cn", 10)]),
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.03), ("minHoursBetweenChanges", 6), ("improveChance", 0.6), ("allowed", ["clear", "overcast"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[depot("un-south", "un", "s_edge", 400, 100, 150, 40), depot("cn-north", "cn", "n_edge", 120, 10, 40, 5)],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "cn",
        "decisive",
        "1日の夕方から志願軍第39軍が雲山を囲み、韓国第15連隊が崩れて第8騎兵連隊の側面が開いた。第1・第2大隊は町の南の道の封鎖で大きな損害を出し、"
        "第3大隊は南面川の南で囲まれた。救援の第5騎兵連隊は封鎖を破れず退いた。第8騎兵連隊は600人以上を失ったとされる。",
    ),
)
del scenario["rules"]["night"]
scenario["rules"]["darkTurns"] = DARK

add_air_forces(
    scenario,
    [("un-5af", "un", "米第5空軍(近接航空支援)", 150000, [("fb", "戦闘爆撃機(F-80・F-51)", "gen_air_fighter_bomber", 32)], (0.2, 0.4), "機数・出撃数は TODO(要裏取り)。仮置き")],
)
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 国連 {count(scenario['units'], scenario['rules']['reinforcements'], 'un')}・志願 {count(scenario['units'], scenario['rules']['reinforcements'], 'cn')})")
