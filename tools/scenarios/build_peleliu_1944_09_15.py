#!/usr/bin/env python3
"""
ペリリュー島の戦い 1944年9月15〜17日 のシナリオファイル(v0・概略図)を作る。

    python3 tools/scenarios/build_peleliu_1944_09_15.py

出力: data/scenarios/peleliu-1944-09-15.json

第1海兵師団(ルパータス少将)が島の南西の海岸(ホワイト1・2、オレンジ1〜3)に上がる。左の第1海兵連隊(プラー大佐)は
北の「ポイント」の岩の突端と、その奥のウムルブロゴル山の稜線へ、真ん中の第5海兵連隊は飛行場へ、右の第7海兵連隊は南の端へ。
日本軍は中川州男大佐の歩兵第2連隊(第14師団)と独立歩兵第346大隊ほか。水際で撃退する戦法をやめ、ウムルブロゴルの
珊瑚の洞窟を坑道でつないだ縦深の陣地に籠った。初日の夕方に九五式軽戦車と歩兵が飛行場を横切って逆襲し、ほぼ全滅した。
飛行場は2日目に落ちたが、稜線の「ブラッディ・ノーズ」の洞窟の陣地は11月末まで持ちこたえた。
根拠と残りの裏取りは docs/research/peleliu-1944-09.md。この環境では資料を確かめられず、一般に知られた経過の概略から組み立てた。

島の形は概略(南の飛行場の平地・東のマングローブの湿地・北へ伸びるウムルブロゴルの稜線)。位置・陣地の場所は TODO(要裏取り)。
上陸の流れは表さず、第1波が海岸に着いた 08:30 から始める。上陸した米軍は海から補給を受ける(rules.seaLifeline。海を背にしただけでは包囲されない)。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import Sketch, formations, objective, unit  # noqa: E402
from common import add_air_forces  # noqa: E402
from build_slim_river_1942_01_07 import PACKS_PACIFIC  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/peleliu-1944-09-15.json"

# 100m のセル 50 × 76(5km × 7.6km)。ペリリュー島(北緯7度0分・東経134度15分)の南と真ん中
S = Sketch(origin=(7.0050, 134.2470), cols=50, rows=76, cell=100)
CX, CY = S.width / 2, S.height / 2


def p(dx, dy):
    """地図の真ん中からの東西 dx・南北 dy(m)の点"""
    return S.snap((CX + dx, CY + dy))


S.legend["."] = "plain"  # 飛行場と南の平地
S.terrain("W", "large_river")  # 海
S.terrain("~", "tidal_flat")  # 西の礁
S.terrain("J", "jungle")  # 低木の茂み
S.terrain("M", "tidal_flat")  # 東のマングローブの湿地(揚陸能力のある部隊だけ)
S.terrain("H", "hill")
S.terrain("C", "cave")  # ウムルブロゴルの洞窟の陣地(坑道陣地。陣地の上限5)
S.terrain("T", "trench")  # 海岸の防御線・ポイントのトーチカ(陣地の上限4)


def land(x, y):
    """島の形(概略)。南の胴体・北へ伸びる稜線の腕"""
    if -3600 <= y <= -400 and -1500 <= x <= 1400:
        # 南の胴体。南の端は細くなる
        if y < -3000 and not (-900 <= x <= 700):
            return False
        return True
    if -400 < y <= 3700 and -1300 + (y + 400) * 0.1 <= x <= 300 - (y + 400) * 0.05:
        return True  # 北へ伸びる腕(西に稜線、東は湿地と道)
    return False


for r in range(S.rows):
    for c in range(S.cols):
        x, y = c * S.cell + S.cell / 2 - CX, r * S.cell + S.cell / 2 - CY
        if land(x, y):
            ch = "."
            if x > 700 and y > -2600:
                ch = "M"  # 東の湿地
            elif y > -700:
                ch = "J"  # 北の腕は茂み
            elif x > 200 and y < -2800:
                ch = "J"
        elif land(x + 300, y) or land(x - 300, y) and x > 0:
            ch = "~"  # 西の礁(約300m。東は湿地の先の浅瀬)
        else:
            ch = "W"
        S.grid[S.rows - 1 - r][c] = ch

PTS = L(
    [
        ("white1", p(-1450, -600)),
        ("white2", p(-1450, -1000)),
        ("orange1", p(-1450, -1500)),
        ("orange2", p(-1450, -1950)),
        ("orange3", p(-1450, -2450)),
        ("point", p(-1450, -450)),  # 北の端の岩の突端(「ポイント」)
        ("airfield", p(-300, -1700)),  # 飛行場の真ん中(滑走路の交わる所)
        ("hangar", p(-500, -900)),  # 飛行場の北の格納庫
        ("ridge", p(-700, 300)),  # ウムルブロゴルの稜線の南の端(ブラッディ・ノーズ)
        ("umur", p(-500, 1300)),  # ウムルブロゴルの奥
        ("north", p(-250, 3300)),  # 北の端(ガレコル・北の守備隊の方)
        ("south", p(-100, -3300)),  # 南の端
        ("east_road", p(400, -300)),  # 東の道(島の東を北へ)
    ]
)

# 海岸の防御線:西の岸から 150m と、ポイントのトーチカ
for r in range(S.rows):
    for c in range(S.cols):
        if S.grid[S.rows - 1 - r][c] not in ".J":
            continue
        x, y = c * S.cell + S.cell / 2 - CX, r * S.cell + S.cell / 2 - CY
        if y < -300 and not land(x - 150, y):
            S.grid[S.rows - 1 - r][c] = "T"
# ウムルブロゴルの稜線:北の腕の西半分の y -500〜2500 は高地、その中の芯が洞窟の陣地
for r in range(S.rows):
    for c in range(S.cols):
        if S.grid[S.rows - 1 - r][c] not in ".J":
            continue
        x, y = c * S.cell + S.cell / 2 - CX, r * S.cell + S.cell / 2 - CY
        if -600 <= y <= 2600 and x < -400 + (y + 400) * 0.1:
            S.grid[S.rows - 1 - r][c] = "C" if -200 <= y <= 2000 and x > -1100 + (y + 400) * 0.1 else "H"

for k, v in PTS.items():
    S.node(k, v)
for a, b, cap in [
    ("white1", "white2", 20),
    ("white2", "orange1", 20),
    ("orange1", "orange2", 20),
    ("orange2", "orange3", 20),
    ("orange1", "airfield", 30),
    ("orange2", "airfield", 30),
    ("airfield", "hangar", 30),
    ("hangar", "white2", 20),
    ("hangar", "ridge", 20),
    ("hangar", "east_road", 20),
    ("east_road", "umur", 20),  # 東の道(稜線の東のふもと)
    ("ridge", "umur", 10),
    ("umur", "north", 20),
    ("airfield", "south", 20),
    ("orange3", "south", 20),
]:
    S.road(a, b, cap)

# 時間:15日 08:00 から17日 18:00 まで。昼は 06:00〜18:00、夜は 18:00〜06:00 を1ターン(日の出・日の入りは TODO(要裏取り))
FIRST_DAY_TURNS = 10
DAY_TURNS = 12
PER_DAY = DAY_TURNS + 1
NIGHT1 = FIRST_DAY_TURNS + 1


def at_hour(day, hour):
    """15日を day=1 として、その日の hour 時に始まるターン(昼だけ)"""
    if day == 1:
        return hour - 8 + 1
    return NIGHT1 + 1 + (day - 2) * PER_DAY + (hour - 6)


MAX_TURNS = at_hour(3, 17)


def rf(turn, uid, side, toe, pos, facing, **extra):
    r = L([("turn", turn), ("id", uid), ("side", side), ("toe", toe), ("x", pos[0]), ("y", pos[1]), ("facing", facing)])
    r.update(extra)
    return r


MAR = "usmc_infantry_battalion_1944"
JPB = "jp_infantry_battalion_1944"
units = [
    # 米軍の第1波(連隊ごとに2個大隊が並んで上がった)。礁と海岸の砲火で水陸両用トラクター26両を失った(始めの戦力の割合は仮置き TODO)
    unit("us-3-1", "us", MAR, PTS["white1"], 90, training="veteran", strength=0.8),
    unit("us-2-1", "us", MAR, PTS["white2"], 90, training="veteran", strength=0.85),
    unit("us-1-5", "us", MAR, PTS["orange1"], 90, training="veteran", strength=0.9),
    unit("us-3-5", "us", MAR, PTS["orange2"], 90, training="veteran", strength=0.85),
    unit("us-3-7", "us", MAR, PTS["orange3"], 120, training="veteran", strength=0.85),
    # 日本軍:歩兵第2連隊の3個大隊・独立歩兵第346大隊・歩兵第15連隊第3大隊・戦車隊・海軍の部隊。戦う兵は約6,500(TODO(要裏取り))。
    # 水際は薄く、ポイントと南の端だけを堅く守った
    unit("jp-2-2", "jp", JPB, S.offset(PTS["white1"], 400, 0), 270, entrenchment=4, stance="defense", strength=0.7),
    unit("jp-point", "jp", JPB, PTS["point"], 270, entrenchment=4, stance="defense", strength=0.4),
    unit("jp-346", "jp", JPB, PTS["south"], 270, entrenchment=4, stance="defense", strength=0.8),
    unit("jp-2-3", "jp", JPB, S.offset(PTS["airfield"], 300, 300), 270, entrenchment=3, stance="defense", strength=0.8),
    unit("jp-2-1", "jp", JPB, PTS["ridge"], 225, entrenchment=5, stance="defense"),
    unit("jp-3-15", "jp", JPB, PTS["umur"], 225, entrenchment=5, stance="defense"),
    unit("jp-navy", "jp", "jp_snlf_battalion_1944", S.offset(PTS["umur"], 200, 1000), 225, entrenchment=4, stance="defense", strength=0.6, training="green"),
    # 九五式軽戦車約17両(第14師団の戦車隊。初日の夕方に飛行場を横切って逆襲)。戦車連隊の割合で表す(TODO(要裏取り))
    unit("jp-tanks", "jp", "jp-tank-regt-1941", PTS["hangar"], 225, strength=0.35),
    # 砲と迫撃砲:稜線の洞窟から海岸と飛行場を撃った。門数は TODO(要裏取り)
    unit("jp-guns", "jp", "jp-mtn-art-bn-1941", S.offset(PTS["ridge"], 100, 400), 200, entrenchment=5, strength=0.7),
    unit("jp-mortar", "jp", "jp-med-mortar-bn-1944", S.offset(PTS["ridge"], 300, 100), 200, entrenchment=5, strength=0.5),
]

reinforcements = [
    # 連隊の予備の大隊・師団の予備(15日の午後)、戦車大隊(M4A2 約30両)、第11海兵連隊の砲(夕方)
    rf(at_hour(1, 10), "us-1-7", "us", MAR, PTS["orange3"], 120, training="veteran", strength=0.9),
    rf(at_hour(1, 11), "us-1tank", "us", "usmc_tank_company_1944", PTS["orange2"], 90, strength=0.9),
    rf(at_hour(1, 13), "us-1-1", "us", MAR, PTS["white2"], 90, training="veteran"),
    rf(at_hour(1, 14), "us-2-5", "us", MAR, PTS["orange1"], 90, training="veteran"),
    rf(at_hour(1, 16), "us-11-1", "us", "usmc_pack_howitzer_battalion", PTS["orange2"], 90),
    rf(at_hour(1, 17), "us-2-7", "us", MAR, PTS["orange2"], 90, training="veteran"),
    rf(at_hour(2, 8), "us-11-4", "us", "artillery_battalion", PTS["orange1"], 60),
]

objectives = [
    objective("beach", "オレンジ・ビーチ", PTS["orange1"], 1, "us", radius=300),
    objective("point", "ポイント(岩の突端)", PTS["point"], 1, "jp", radius=200),
    objective("airfield", "飛行場", PTS["airfield"], 3, "jp", radius=500),
    objective("south", "南の端", PTS["south"], 1, "jp", radius=300),
    objective("ridge", "ブラッディ・ノーズの稜線", PTS["ridge"], 2, "jp", radius=300),
]

scenario = L(
    [
        ("id", "peleliu-1944-09-15"),
        ("name", "ペリリュー島 1944年9月15〜17日(v0・概略図)"),
        (
            "description",
            "第1海兵師団がペリリュー島の南西の海岸に上がり、飛行場を目指す。中川大佐の歩兵第2連隊は水際で戦わず、"
            "ウムルブロゴル山の珊瑚の洞窟を坑道でつないで籠った。初日の夕方には戦車と歩兵が飛行場を横切って逆襲する。"
            "日本軍は投降しない。史実では2日目に飛行場を取ったが、稜線の洞窟の陣地は11月末まで落ちなかった。",
        ),
        (
            "notes",
            "v0・概略図。島の形・海岸の境・陣地の位置、両軍の兵力の内訳、砲の数、日の出・日の入りは TODO(要裏取り)"
            "(この環境では資料を確かめられず、一般に知られた経過の概略から組み立てた)。上陸の流れは表さず、礁を渡る損害は始めの戦力で表した。"
            "米軍は海から補給を受ける(rules.seaLifeline)。勝利条件・指揮ポイント・補給量・航空の機数・艦砲の回数は仮置き。"
            "根拠は docs/research/peleliu-1944-09.md。作り直しは tools/scenarios/build_peleliu_1944_09_15.py。",
        ),
        ("packs", PACKS_PACIFIC),
        ("sides", [L([("id", "us"), ("name", "米軍(第1海兵師団)")]), L([("id", "jp"), ("name", "日本軍(歩兵第2連隊)")])]),
        ("time", L([("turnSeconds", 3600), ("stepSeconds", 60), ("startHour", 8), ("startDate", "1944-09-15")])),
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
                                # 史実の結末:17日までに飛行場とポイント・南の端を取ったが、稜線は落ちなかった → 米軍の限定的勝利
                                ("us", L([("decisive", L([("required", ["airfield", "point", "south", "ridge"])])), ("limited", L([("required", ["airfield", "point"])])), ("urgency", 0.5)])),
                                # 飛行場を保てば日本軍の勝ち
                                ("jp", L([("decisive", L([("required", ["airfield", "ridge", "point"])])), ("limited", L([("required", ["airfield", "ridge"])]))])),
                            ]
                        ),
                    ),
                    ("commandPoints", L([("us", 6), ("jp", 4)])),
                    # 暑さ(40度を超えた)と水の不足は表していない
                    ("weather", L([("initial", "clear"), ("changeChancePerHour", 0.0), ("minHoursBetweenChanges", 3), ("improveChance", 0.5)])),
                    ("naval", L([("us", L([("gunfire", L([("missionsPerDay", 6), ("weapon", "naval_gun"), ("count", 12), ("rangeFromSeaM", 8000)]))]))])),
                    ("night", L([("turn", NIGHT1), ("hours", 12), ("everyTurns", PER_DAY)])),
                    ("noSurrender", ["jp"]),
                    ("seaLifeline", ["us"]),
                    ("reinforcements", reinforcements),
                ]
            ),
        ),
        ("units", units),
        (
            "depots",
            [
                L([("id", "us-beach"), ("side", "us"), ("nodeId", "orange1"), ("ammoT", 800), ("fuelT", 150), ("ammoPerDayT", 400), ("fuelPerDayT", 60)]),
                L([("id", "jp-caves"), ("side", "jp"), ("nodeId", "umur"), ("ammoT", 600), ("fuelT", 40)]),
                L([("id", "jp-south"), ("side", "jp"), ("nodeId", "south"), ("ammoT", 150), ("fuelT", 10)]),
            ],
        ),
    ]
)

scenario["formations"] = formations(
    scenario,
    [
        ("us-1mardiv", "第1海兵師団", "us", None, ["us-1tank", "us-11-1", "us-11-4"]),
        ("us-1mar", "第1海兵連隊", "us", "us-1mardiv", ["us-1-1", "us-2-1", "us-3-1"]),
        ("us-5mar", "第5海兵連隊", "us", "us-1mardiv", ["us-1-5", "us-2-5", "us-3-5"]),
        ("us-7mar", "第7海兵連隊", "us", "us-1mardiv", ["us-1-7", "us-2-7", "us-3-7"]),
        ("jp-peleliu", "ペリリュー地区隊", "jp", None, ["jp-346", "jp-3-15", "jp-navy", "jp-tanks", "jp-guns", "jp-mortar"]),
        ("jp-2ir", "歩兵第2連隊", "jp", "jp-peleliu", ["jp-2-1", "jp-2-2", "jp-2-3", "jp-point"]),
    ],
)
scenario["customization"] = L([("us", L([("units", "all"), ("budgetMultiplier", 1.0)])), ("jp", L([("units", "all"), ("budgetMultiplier", 1.0)]))])
scenario["historicalOutcome"] = L([("winner", "us"), ("level", "limited"), ("summary", "16日に飛行場を取り、ポイントと南の端も落としたが、ウムルブロゴルの洞窟の陣地は11月27日まで持ちこたえた。")])
# 航空司令部:護衛空母と空母群の艦上機。機数・距離は仮置き TODO(要裏取り):出典候補 Morison 第12巻、Hough『The Assault on Peleliu』
add_air_forces(
    scenario,
    [
        ("us-cve", "us", "護衛空母群の艦上機(近接航空支援)", 80000,
         [("fb", "戦闘機(F6F・FM-2)", "gen_air_fighter_bomber", 100), ("vt", "雷撃機(TBM。爆弾・ロケット)", "gen_air_attack", 50)],
         (0.3, 0.5), "機数・距離は仮置き。docs/research/peleliu-1944-09.md"),
    ],
)

__import__("divisional_troops").SKIP["peleliu-1944-09-15"] = {"第1海兵師団"}
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {MAX_TURNS} ターン)")
    for row in S.grid:
        print("".join(row))
