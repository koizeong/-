#!/usr/bin/env python3
"""
ノモンハン事件・バインツァガンの戦い 1939年7月3〜4日 のシナリオファイル(2人用 v0・概略図)を作る。

    python3 tools/scenarios/build_nomonhan_1939_07_03.py

出力: data/scenarios/nomonhan-1939-07-03.json

ユーザー判断(2026-12):1人用と4人用の大地図の中間の規模で、2人用の作戦を作る。各陣営2つの指揮区分。

7月の日本軍の攻勢。第23師団の小林支隊(歩兵第71・第72連隊と第7師団の歩兵第26連隊)は2〜3日の夜にハルハ河を渡り、
西岸のバインツァガン山を取って南へ進み、ソ蒙軍の東岸の橋頭堡の後ろの橋(川又の橋)を断とうとした。東岸では安岡支隊
(戦車第3・第4連隊と歩兵第64連隊)が橋頭堡を攻めた。ジューコフは第11戦車旅団・第7自動車化装甲旅団・第24自動車化狙撃兵連隊を
歩兵を待たずに行軍のまま西岸の日本軍へぶつけ、多くの戦車・装甲車を失いながらも日本軍を押し返した。日本軍は4〜5日に西岸を捨てて
橋を落とし、東岸の攻めも橋頭堡を抜けなかった。

根拠と残りの裏取りは docs/research/nomonhan-1939-07.md。地名の位置は記憶の緯度経度の概略、
連隊ごとの位置・戦力・時刻の多くは TODO(要裏取り):出典候補 Coox『Nomonhan: Japan Against Russia, 1939』、
『戦史叢書 関東軍(1)』、Kondratiev『Халхин-Гол: Война в воздухе и на земле』、Drea『Nomonhan: Japanese-Soviet Tactical Combat, 1939』(Leavenworth Papers 2)。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, hold, loss_ratio, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/nomonhan-1939-07-03.json"

PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "ww2-1942-de-su", "jp", "su"]),
        ("toe", ["ww1-korea-generic", "ww2-1942-de-su", "jp", "su"]),
    ]
)

# 36km × 36km(400m のセル 90 × 90)。origin は地図の真ん中
S = Sketch(origin=(47.780, 118.620), cols=90, rows=90, cell=400)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        # ---- 西岸(モンゴル側。東岸より高い) ----
        ("bain_tsagan", ("バインツァガン山", 47.850, 118.535)),
        ("west_heights", ("西岸の高地(ソ蒙軍の砲兵陣地)", 47.755, 118.560)),
        ("jp_bridge", ("日本軍の渡河点(バインツァガンの舟橋)", 47.848, 118.556)),
        # ---- 合流点と東岸 ----
        ("kawamata", ("川又の橋(ハルハ河とホルステン河の合流点)", 47.730, 118.605)),
        ("hill733", ("733高地(レミゾフ高地)", 47.720, 118.660)),
        ("fui", ("フイ高地", 47.790, 118.660)),
        ("east_dunes", ("東岸の砂丘(安岡支隊の出発点)", 47.755, 118.760)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("H", "hill")
S.terrain("W", "large_river")
S.terrain("~", "river")

# ハルハ河(深く渡れない。北北西へ流れる)とホルステン河(東から合流)。位置は概略
S.line([at(47.620, 118.660), at(47.680, 118.630), at(47.730, 118.603), at(47.790, 118.580), at(47.848, 118.555), at(47.940, 118.505)], "W")
S.line([at(47.700, 118.860), at(47.715, 118.760), at(47.725, 118.660), at(47.730, 118.605)], "~")
# バインツァガン山・西岸の高地・733高地・フイ高地
S.mark(P["bain_tsagan"], "H", 3)
S.mark(P["west_heights"], "H", 3)
S.mark(P["hill733"], "H", 2)
S.mark(P["fui"], "H", 2)
S.fill_terrain(seed=1939070301, hill=0.05, forest=0.0, scale_m=2500, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "w_tamsag": S.snap((0, P["west_heights"][1] + 3000)),  # 西(タムスク。ソ蒙軍の後ろ)
    "nw_mongol": S.snap((0, P["bain_tsagan"][1] + 8000)),  # 北西(モンゴル第8騎兵師団)
    "sw_mongol": S.snap((0, P["kawamata"][1] - 8000)),  # 南西(第7自動車化装甲旅団)
    "e_nomonhan": S.snap((S.width, P["east_dunes"][1])),  # 東(ノモンハン・将軍廟。日本軍の後ろ)
    "ne_jp": S.snap((S.width, P["fui"][1] + 6000)),  # 北東(小林支隊の来た道)
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    # 西岸の道(ソ蒙軍の行軍路)
    ("w_tamsag", "west_heights"), ("west_heights", "kawamata"), ("west_heights", "bain_tsagan"), ("nw_mongol", "bain_tsagan"),
    ("sw_mongol", "west_heights"), ("bain_tsagan", "jp_bridge"),
    # 日本軍の舟橋(ハルハ河を渡る区間が橋になる)と川又の橋
    ("west_heights", "kawamata"), ("kawamata", "hill733"),
    # 東岸
    ("fui", "ne_jp"), ("fui", "east_dunes"), ("hill733", "east_dunes"), ("east_dunes", "e_nomonhan"), ("fui", "hill733"),
]:
    S.road(a, b)
# 日本軍の舟橋(バインツァガン)。渡河点はこの1本だけで、軽い舟橋はトラックを通せず、西岸への弾薬は細々としか届かなかった
# (小林支隊の補給の細さ)。運べる量は仮置き。TODO(要裏取り):舟橋の構造と1日に渡せた量。出典候補 Coox・Drea
S.road("jp_bridge", "fui", cap=4)

# 時間:3日 05:00〜4日 20:00。昼は 05:00〜20:00 の15ターン、夜は9時間を1ターン
D = Days("1939-07-03", 5, 5, 20, 2)

# 小林支隊は舟橋1本で渡り、持って渡れた分の弾薬しかない(仮置き。TODO(要裏取り):渡河時の携行弾薬。出典候補 Drea・『戦史叢書 関東軍(1)』)
KOB_LOAD = {"ammo": 0.6, "indirectAmmo": 0.5}

JP = [
    # ======== 小林支隊(第23師団歩兵団長 小林少将)。2〜3日の夜に渡河し、バインツァガン山の上(TODO(要裏取り):各連隊の位置) ========
    unit("jp-23d-71i", "jp", "jp-inf-regt-1941", at(47.848, 118.525), 200, training="regular", name="歩兵第71連隊(第23師団)", **KOB_LOAD),
    unit("jp-23d-72i", "jp", "jp-inf-regt-1941", at(47.838, 118.540), 200, training="regular", name="歩兵第72連隊(第23師団)", **KOB_LOAD),
    unit("jp-7d-26i", "jp", "jp-inf-regt-1941", at(47.862, 118.540), 220, "column", training="veteran", name="歩兵第26連隊(第7師団。須見連隊)", strength=0.8, **KOB_LOAD),
    unit("jp-23d-art", "jp", "jp-field-art-bn-1941", at(47.852, 118.548), 200, name="野砲兵第13連隊の一部(第23師団)", **KOB_LOAD),
    # ======== 安岡支隊(第1戦車団長 安岡中将。東岸) ========
    unit("jp-yas-3tk", "jp", "jp-tank-regt-3-1939", at(47.760, 118.745), 270, "column", training="regular", name="戦車第3連隊(安岡支隊)"),
    unit("jp-yas-4tk", "jp", "jp-tank-regt-4-1939", at(47.745, 118.760), 270, "column", training="regular", name="戦車第4連隊(安岡支隊)"),
    unit("jp-23d-64i", "jp", "jp-inf-regt-1941", at(47.765, 118.725), 250, training="regular", name="歩兵第64連隊(第23師団)"),
    unit("jp-yas-art", "jp", "jp-how-bn-105", at(47.770, 118.770), 260, name="独立野砲兵第1連隊(安岡支隊)"),
]
units = list(JP)

SU = [
    # ======== ソ蒙軍の東岸の橋頭堡(第36自動車化狙撃兵師団の第149連隊・第9自動車化装甲旅団) ========
    unit("su-36d-149", "su", "su-rifle-regt-1941", at(47.722, 118.662), 90, training="regular", name="第149自動車化狙撃兵連隊(第36自動車化狙撃兵師団)", entrenchment=2),
    # 橋頭堡の対戦車砲(45mm)。安岡支隊の戦車の多くは 45mm 砲に撃たれた。数は仮置き。TODO(要裏取り):第36自動車化狙撃兵師団の独立対戦車大隊の位置と門数
    unit("su-36d-at", "su", "su_antitank_regiment_1942", at(47.728, 118.680), 90, training="regular", name="独立対戦車大隊(45mm。第36自動車化狙撃兵師団)", entrenchment=2),
    unit("su-9mab-1", "su", "su-armd-car-bn-1939", at(47.725, 118.645), 60, training="regular", name="第9自動車化装甲旅団の装甲車大隊"),
    unit("su-9mab-2", "su", "su-armd-car-bn-1939", at(47.733, 118.625), 60, training="regular", name="第9自動車化装甲旅団の装甲車大隊(第2)"),
    # ======== 西岸の砲兵(東岸より高い西岸から撃つ。TODO(要裏取り):連隊・門数。ZiS-3 で 76mm の F-22・1902/30年型を代えた) ========
    unit("su-36d-art", "su", "su-art-bn-zis3", at(47.752, 118.565), 80, name="第175砲兵連隊(第36自動車化狙撃兵師団)"),
    unit("su-185-art", "su", "su-art-bn-m30", at(47.760, 118.550), 80, name="第185重砲兵連隊の大隊(第1軍集団)"),
    # 東岸の橋頭堡を支えた西岸の砲兵の厚み(TODO(要裏取り):第175砲兵連隊の大隊の数)
    unit("su-36d-art2", "su", "su-art-bn-zis3", at(47.745, 118.570), 80, name="第175砲兵連隊(第36自動車化狙撃兵師団。第2大隊)"),
]
units += SU

reinforcements = [
    # 第11戦車旅団(ヤコヴレフ)。3日の朝、歩兵を待たずに行軍のまま北西・西から日本軍の西岸の陣地へ(TODO(要裏取り):大隊ごとの時刻)
    reinforcement("su-11tb-1", "su", "su-bt5-tank-bn-1939", EDGES["nw_mongol"], 120, D.turn(1, 9), "第11戦車旅団 第1戦車大隊", training="regular"),
    reinforcement("su-11tb-2", "su", "su-bt5-tank-bn-1939", EDGES["w_tamsag"], 60, D.turn(1, 10), "第11戦車旅団 第2戦車大隊", training="regular"),
    reinforcement("su-11tb-3", "su", "su-bt5-tank-bn-1939", EDGES["w_tamsag"], 60, D.turn(1, 10), "第11戦車旅団 第3戦車大隊", training="regular"),
    reinforcement("su-11tb-4", "su", "su-bt5-tank-bn-1939", EDGES["nw_mongol"], 120, D.turn(1, 11), "第11戦車旅団 第4戦車大隊", training="regular"),
    # 第7自動車化装甲旅団(南西から)・第24自動車化狙撃兵連隊(フェデュニンスキー。西から)
    reinforcement("su-7mab-1", "su", "su-armd-car-bn-1939", EDGES["sw_mongol"], 30, D.turn(1, 11), "第7自動車化装甲旅団の装甲車大隊", training="regular"),
    reinforcement("su-7mab-2", "su", "su-armd-car-bn-1939", EDGES["sw_mongol"], 30, D.turn(1, 12), "第7自動車化装甲旅団の装甲車大隊(第2)", training="regular"),
    reinforcement("su-36d-24", "su", "su-rifle-regt-1941", EDGES["w_tamsag"], 60, D.turn(1, 13), "第24自動車化狙撃兵連隊(第36自動車化狙撃兵師団)", training="regular"),
    # モンゴル人民革命軍 第8騎兵師団の装甲車(北西から。TODO(要裏取り))
    reinforcement("su-185-art2", "su", "su-art-bn-m30", EDGES["w_tamsag"], 60, D.turn(1, 12), "第185重砲兵連隊の大隊(第2)"),
    reinforcement("mn-6cd-ba", "su", "su-armd-car-bn-1939", EDGES["sw_mongol"], 30, D.turn(1, 14), "モンゴル第6騎兵師団の装甲車大隊", training="green", strength=0.6),
    reinforcement("mn-8cd-ba", "su", "su-armd-car-bn-1939", EDGES["nw_mongol"], 120, D.turn(1, 8), "モンゴル第8騎兵師団の装甲車大隊", training="green", strength=0.6),
]

objectives = [
    objective("bain_tsagan", "バインツァガン山", P["bain_tsagan"], 3, "jp", 1000),
    objective("kawamata", "川又の橋(橋頭堡の後ろ)", P["kawamata"], 3, "su", 700),
    objective("hill733", "733高地(東岸の橋頭堡)", P["hill733"], 2, "su", 700),
    objective("jp_bridge", "日本軍の舟橋", P["jp_bridge"], 1, "jp", 500),
    objective("west_heights", "西岸の高地(ソ蒙軍の砲兵陣地)", P["west_heights"], 1, "su", 800),
]
HOLDS = [hold("bain_tsagan", 3), hold("kawamata", 3), hold("hill733", 2), hold("jp_bridge", 1), hold("west_heights", 1)]
victory = L(
    [
        (
            "jp",
            side_victory(
                HOLDS + [enemy_loss(2, 0.3)],
                (10, ["hold:bain_tsagan", "hold:kawamata", "enemy-loss"]),
                (6, ["hold:bain_tsagan", "hold:hill733", "hold:jp_bridge"]),
                urgency=1.0,
            ),
        ),
        (
            "su",
            side_victory(
                HOLDS + [loss_ratio(2)],
                (10, ["hold:bain_tsagan", "hold:kawamata", "hold:hill733"]),
                (4, ["hold:kawamata"]),
                # 史実のジューコフは歩兵を待たずに戦車を西岸の日本軍へぶつけた。AI もバインツァガン山へ攻めかかるように急ぎ度を付ける
                urgency=0.8,
            ),
        ),
    ]
)

COMMANDS = [
    ("jp-kob", "jp", "小林支隊(西岸のバインツァガン山から川又の橋へ)", ["jp-23d", "jp-kob"]),
    ("jp-yas", "jp", "安岡支隊(東岸の橋頭堡へ)", ["jp-yas"]),
    ("su-west", "su", "西岸の反撃(第11戦車旅団・第7自動車化装甲旅団・第24連隊・モンゴル軍)", ["su-11tb", "su-7mab", "mn-8cd", "mn-6cd"]),
    ("su-east", "su", "東岸の橋頭堡と西岸の砲兵(第36自動車化狙撃兵師団・第9自動車化装甲旅団)", ["su-36d", "su-9mab", "su-1ag"]),
]

FORMATIONS = [
    ("jp-kwantung", "関東軍", "jp", None, []),
    ("jp-23d", "第23師団", "jp", "jp-kwantung", ["jp-23d-art"]),
    ("jp-kob", "小林支隊(第23師団歩兵団)", "jp", "jp-23d", ["jp-23d-71i", "jp-23d-72i", "jp-7d-26i"]),
    ("jp-yas", "安岡支隊(第1戦車団)", "jp", "jp-kwantung", ["jp-yas-3tk", "jp-yas-4tk", "jp-23d-64i", "jp-yas-art"]),
    ("su-1ag", "第1軍集団(ジューコフ)", "su", None, ["su-185-art", "su-185-art2"]),
    ("su-36d", "第36自動車化狙撃兵師団", "su", "su-1ag", ["su-36d-149", "su-36d-24", "su-36d-art", "su-36d-art2", "su-36d-at"]),
    ("su-11tb", "第11戦車旅団", "su", "su-1ag", ["su-11tb-1", "su-11tb-2", "su-11tb-3", "su-11tb-4"]),
    ("su-7mab", "第7自動車化装甲旅団", "su", "su-1ag", ["su-7mab-1", "su-7mab-2"]),
    ("su-9mab", "第9自動車化装甲旅団", "su", "su-1ag", ["su-9mab-1", "su-9mab-2"]),
    ("mn-8cd", "モンゴル人民革命軍 第8騎兵師団", "su", "su-1ag", ["mn-8cd-ba"]),
    ("mn-6cd", "モンゴル人民革命軍 第6騎兵師団", "su", "su-1ag", ["mn-6cd-ba"]),
]

# 第7師団は歩兵第26連隊だけ、モンゴル第8騎兵師団は装甲車だけ(師団の工兵・捜索は足さない)
__import__("divisional_troops").SKIP["nomonhan-1939-07-03"] = {"第7師団", "第8騎兵師団", "第6騎兵師団"}

scenario = write_scenario(
    OUT,
    sid="nomonhan-1939-07-03",
    name="ノモンハン・バインツァガン 1939年7月3〜4日(2人用 v0・概略図)",
    description=(
        "ノモンハン事件の7月攻勢。小林支隊はハルハ河を渡って西岸のバインツァガン山を取り、川又の橋を断とうとする。東岸では安岡支隊の戦車が"
        "ソ蒙軍の橋頭堡を攻める。ジューコフは第11戦車旅団と装甲車の旅団を歩兵を待たずにぶつける。BT-5 と BA-10 の 45mm 砲 対 日本軍の速射砲と肉薄攻撃。"
        "36×36kmに両軍あわせて約25の連隊・大隊。各陣営2つの指揮区分で、1対1でも2人で1つの陣営を受け持っても遊べる。"
        "史実では日本軍は西岸を捨てて舟橋を落とし、東岸の攻めも橋頭堡を抜けなかった。"
    ),
    notes=(
        "2人用 v0(ユーザー判断 2026-12)。地名の位置は概略、連隊ごとの位置・戦力・時刻の多くは TODO(要裏取り)。"
        "パックに八九式中戦車・戦車第3・第4連隊(1939)、BT-5・BA-10・快速戦車大隊・装甲車大隊(1939)を足した(両数は仮置き)。"
        "日本の歩兵連隊・砲兵は1941年の編制表、ソの狙撃兵連隊は1941年、76mm 砲は ZiS-3 で代えた。九四式軽装甲車・モンゴル軍の騎兵は表さない。"
        "勝利条件・指揮ポイント・補給量・航空は仮置き。根拠は docs/research/nomonhan-1939-07.md。作り直しは tools/scenarios/build_nomonhan_1939_07_03.py。"
    ),
    packs=PACKS,
    sides=[("jp", "日本軍", "jp"), ("su", "ソ蒙軍", "su")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("jp", 12), ("su", 12)]),
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.02), ("minHoursBetweenChanges", 6), ("improveChance", 0.7), ("allowed", ["clear", "overcast"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[
        depot("jp-nomonhan", "jp", "e_nomonhan", 500, 150, 100, 30),
        depot("su-tamsag", "su", "w_tamsag", 700, 300, 150, 60),
    ],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "su",
        "limited",
        "3日、ソ蒙軍の第11戦車旅団・第7自動車化装甲旅団・第24自動車化狙撃兵連隊はバインツァガン山の日本軍を三方から攻め、多くの戦車・装甲車を"
        "失いながらも小林支隊を押し込んだ。安岡支隊の東岸の攻めは橋頭堡を抜けなかった。日本軍は4日の夜から5日に西岸を捨てて舟橋を落とした。"
        "ソ蒙軍は西岸を守り、東岸の橋頭堡を保った。",
    ),
)

# 航空司令部(盤の外)。両軍とも大きな航空戦力があった(TODO(要裏取り):機数・出撃数。出典候補 Kondratiev、秦郁彦『ノモンハン戦争』)
add_air_forces(
    scenario,
    [
        (
            "jp-2hs", "jp", "第2飛行集団", 120000,
            [("ftr", "戦闘機(九七式戦闘機)", "gen_air_fighter", 60), ("lb", "軽爆撃機(九七式軽爆撃機)", "gen_air_attack", 30)],
            (0.3, 0.6),
            "機数は仮置き。TODO(要裏取り)",
        ),
        (
            "su-1ag-vvs", "su", "第1軍集団の空軍", 120000,
            [("ftr", "戦闘機(I-16・I-153)", "gen_air_fighter", 80), ("sb", "爆撃機(SB)", "gen_air_attack", 40)],
            (0.3, 0.6),
            "機数は仮置き。TODO(要裏取り)",
        ),
    ],
)
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 日 {count(scenario['units'], scenario['rules']['reinforcements'], 'jp')}・ソ蒙 {count(scenario['units'], scenario['rules']['reinforcements'], 'su')})")
