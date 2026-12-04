#!/usr/bin/env python3
"""
清川江の戦い 1950年11月25〜27日 のシナリオファイル(4人用・大地図 v0・概略図)を作る。

    python3 tools/scenarios/build_chongchon_1950_11_25.py

出力: data/scenarios/chongchon-1950-11-25.json

ユーザー判断(2026-11):バルジの戦い 北部と同じくらいの規模の4人用の大地図を、ほかの題材でも作る。
中国人民志願軍の第二次攻勢の始め。第13兵団(第38・第39・第40・第42軍)が25日の夜から、清川江の谷の米第2・第25歩兵師団と、
右翼の韓国第2軍団(徳川)を山伝いに攻める。夜は暗い時間として1時間ごとに解く(チピョンニと同じ)。

根拠と残りの裏取りは docs/research/chongchon-1950-11.md(戦役の調査は docs/research/korea-winter-1950.md)。
地名の位置は記憶の緯度経度の概略、川・山も概略、連隊の位置も確かめていない(TODO(要裏取り):出典候補 Appleman『Disaster in Korea』、
Mossman『Ebb and Flow』第4〜7章、Marshall『The River and the Gauntlet』、Wikipedia『Battle of the Ch'ongch'on River』)。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import count, depot, enemy_loss, hold, loss_ratio, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/chongchon-1950-11-25.json"

# 米の1950年の編制表(us)・北側(korea-north の cn-。ソ連の装備品 su を使う。チピョンニと同じ)。韓国軍・トルコ旅団は汎用の歩兵連隊
PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "us", "su", "korea-north"]),
        ("toe", ["ww1-korea-generic", "us", "su", "korea-north"]),
    ]
)

# 60km × 55km(400m のセル 150 × 138)
S = Sketch(origin=(39.800, 126.050), cols=150, rows=138, cell=400)


class Hourly:
    """1ターン1時間を通しで(夜も1時間ごと。暗い時間は darkTurns)"""

    def __init__(self, date, start_hour, turns):
        self.date, self.start_hour, self.max_turns = date, start_hour, turns

    def turn(self, day, hour):
        """day 日目(1始まり)の hour 時のターン番号"""
        return 1 + (day - 1) * 24 + hour - self.start_hour

    def night(self):
        return None

    def time(self):
        return L([("turnSeconds", 3600), ("stepSeconds", 60), ("startHour", self.start_hour), ("startDate", self.date)])


# 25日 16:00〜27日 17:00(49ターン)。暗い時間は 17:00〜07:00(TODO(要裏取り):日の出・日の入り)
D = Hourly("1950-11-25", 16, 49)
DARK = [L([("from", D.turn(1, 17)), ("to", D.turn(2, 6))]), L([("from", D.turn(2, 17)), ("to", D.turn(3, 6))])]

PLACES = L(
    [
        ("anju", ("安州", 39.620, 125.665)),
        ("kaechon", ("价川", 39.700, 125.890)),
        ("kunuri", ("軍隅里", 39.690, 125.965)),
        ("pass", ("軍隅里の南の峠(順川への道)", 39.600, 126.000)),
        ("ipsok", ("立石", 39.850, 125.900)),
        ("kujangdong", ("球場洞", 39.860, 126.040)),
        ("wawon", ("瓦院", 39.720, 126.150)),
        ("yongwon", ("寧遠の方角", 39.850, 126.230)),
        ("tokchon", ("徳川", 39.760, 126.310)),
    ]
)
P = {k: S.at(v[1], v[2]) for k, v in PLACES.items()}


def at(lat, lon):
    return S.at(lat, lon)


S.terrain("T", "town")
S.terrain("F", "forest")
S.terrain("H", "hill")
S.terrain("~", "river")

# 川(概略。冬で浅く、渡れる川):清川江(北東から球場洞・軍隅里の北を通って安州へ)、大同江の上流(徳川)
S.line([at(40.050, 126.250), at(39.950, 126.120), at(39.860, 126.050), at(39.760, 126.000), at(39.705, 125.950), at(39.660, 125.800), at(39.620, 125.680), at(39.600, 125.600)], "~")
S.line([at(39.950, 126.400), at(39.850, 126.350), at(39.760, 126.320), at(39.600, 126.300), at(39.550, 126.280)], "~")

for k in P:
    if k != "pass":
        S.mark(P[k], "T", 0)

# 山がち(谷の道のほかは山と森。自動で敷いた。史実の地形ではない)
S.fill_terrain(seed=1950112501, hill=0.40, forest=0.15, scale_m=2000, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "s_sunchon": S.snap((P["pass"][0], 0)),  # 南:順川(国連軍の後ろ・第1騎兵師団)
    "sw_anju": S.snap((0, P["anju"][1])),  # 西:安州の西(国連軍の後ろ)
    "n_huichon": S.snap((at(40.050, 126.200)[0], S.height)),  # 北:熙川(志願軍)
    "n_unsan": S.snap((at(40.050, 125.850)[0], S.height)),  # 北西:雲山(志願軍)
    "e_maengsan": S.snap((S.width, at(39.700, 126.400)[1])),  # 東:孟山(志願軍の回り込み)
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("s_sunchon", "pass"), ("pass", "kunuri"), ("kunuri", "kaechon"), ("kaechon", "anju"), ("anju", "sw_anju"),
    ("kunuri", "wawon"), ("wawon", "tokchon"), ("tokchon", "e_maengsan"), ("kunuri", "kujangdong"), ("kujangdong", "n_huichon"),
    ("kaechon", "ipsok"), ("ipsok", "n_unsan"), ("ipsok", "kujangdong"), ("kujangdong", "yongwon"), ("yongwon", "tokchon"), ("pass", "wawon"),
]:
    S.road(a, b)

units = [
    # ======== 米第2歩兵師団(清川江の谷、球場洞の辺り)。歩兵連隊は未熟(清川江と長津湖の戦役と同じ。仮置き) ========
    unit("un-2id-9", "un", "us-ir-1950", at(39.885, 126.060), 0, training="green", name="第9歩兵連隊"),
    unit("un-2id-38", "un", "us-ir-1950", at(39.835, 126.120), 30, training="green", name="第38歩兵連隊"),
    unit("un-2id-23", "un", "us-ir-1950", at(39.800, 126.020), 0, training="green", name="第23歩兵連隊"),
    unit("un-2id-72tk", "un", "us-tank-bn-1950-e8", at(39.740, 126.000), 0, training="regular", name="第72戦車大隊"),
    unit("un-2id-fa105", "un", "us-fa-bn-105", at(39.780, 126.030), 0, name="第2歩兵師団砲兵(105mm)"),
    unit("un-2id-fa155", "un", "us-fa-bn-155", at(39.720, 125.990), 0, name="第2歩兵師団砲兵(155mm)"),
    # ======== 米第25歩兵師団(西、立石の北) ========
    unit("un-25id-24", "un", "us-ir-1950", at(39.920, 125.850), 0, training="green", name="第24歩兵連隊"),
    unit("un-25id-35", "un", "us-ir-1950", at(39.900, 125.780), 0, training="regular", name="第35歩兵連隊"),
    unit("un-25id-27", "un", "us-ir-1950", at(39.810, 125.880), 0, training="regular", name="第27歩兵連隊"),
    unit("un-25id-89tk", "un", "us-tank-bn-1950-e8", at(39.780, 125.900), 0, training="regular", name="第89戦車大隊"),
    unit("un-25id-fa105", "un", "us-fa-bn-105", at(39.800, 125.850), 0, name="第25歩兵師団砲兵(105mm)"),
    unit("un-25id-fa155", "un", "us-fa-bn-155", at(39.760, 125.870), 0, name="第25歩兵師団砲兵(155mm)"),
    # ======== 韓国第2軍団(右翼、徳川の辺り)。汎用の歩兵連隊で代えた ========
    unit("un-rok7-a", "un", "infantry_regiment", at(39.860, 126.250), 0, training="green", strength=0.7, name="韓国第7師団の連隊(西)"),
    unit("un-rok7-b", "un", "infantry_regiment", at(39.870, 126.320), 0, training="green", strength=0.7, name="韓国第7師団の連隊(東)"),
    unit("un-rok8-a", "un", "infantry_regiment", at(39.810, 126.370), 60, training="green", strength=0.7, name="韓国第8師団の連隊(北)"),
    unit("un-rok8-b", "un", "infantry_regiment", at(39.770, 126.380), 90, training="green", strength=0.7, name="韓国第8師団の連隊(南)"),
    unit("un-rok6", "un", "infantry_regiment", at(39.780, 126.250), 0, training="green", strength=0.7, name="韓国第6師団の連隊"),
    unit("un-rok-arty", "un", "us-fa-bn-105", at(39.760, 126.290), 0, name="韓国第2軍団砲兵"),
    # ======== 第9軍団の予備:トルコ旅団(26日に徳川へ向かった)・軍団砲兵 ========
    unit("un-turk", "un", "infantry_regiment", at(39.700, 125.985), 90, "column", training="regular", name="トルコ旅団"),
    unit("un-ix-fa155", "un", "us-fa-bn-155", at(39.680, 125.950), 0, name="第9軍団砲兵"),
]
# 国連軍は攻勢(24日〜)の途中で、陣地は浅い(仮置き)
for u in units:
    if u["formation"] == "deployed" and "fa-bn" not in u["toe"]:
        u["entrenchment"] = 1


def cn(uid, name, lat, lon, facing, training="regular", strength=1.0):
    # 最初は寒さと補給の苦しさで戦力を 0.85 に下げていたが、AI 同士で国連の限定的4・決定的1・引き分け1と国連に寄ったので外した
    return unit(uid, "cn", "cn-inf-regt-1950", at(lat, lon), facing, training=training, strength=strength, name=name)


units += [
    # ======== 志願軍 第40軍(北、米第2歩兵師団へ) ========
    cn("cn-40-118a", "第118師の連隊(1)", 39.950, 126.050, 180),
    cn("cn-40-118b", "第118師の連隊(2)", 39.960, 126.000, 180),
    cn("cn-40-119a", "第119師の連隊(1)", 39.965, 126.120, 200),
    cn("cn-40-119b", "第119師の連隊(2)", 39.940, 126.150, 200),
    cn("cn-40-120a", "第120師の連隊(1)", 39.990, 126.080, 180),
    cn("cn-40-120b", "第120師の連隊(2)", 40.000, 126.030, 180),
    # ======== 志願軍 第39軍(北西、米第25歩兵師団へ) ========
    cn("cn-39-115a", "第115師の連隊(1)", 39.990, 125.850, 180),
    cn("cn-39-115b", "第115師の連隊(2)", 40.000, 125.800, 180),
    cn("cn-39-116a", "第116師の連隊(1)", 39.980, 125.750, 160),
    cn("cn-39-116b", "第116師の連隊(2)", 40.010, 125.720, 160),
    cn("cn-39-117a", "第117師の連隊(1)", 39.970, 125.930, 180),
    cn("cn-39-117b", "第117師の連隊(2)", 40.010, 125.900, 180),
    # ======== 志願軍 第38軍(東、韓国第7師団を破って徳川から軍隅里の後ろへ。精鋭) ========
    cn("cn-38-112a", "第112師の連隊(1)", 39.950, 126.260, 180, "veteran"),
    cn("cn-38-112b", "第112師の連隊(2)", 39.960, 126.220, 180, "veteran"),
    cn("cn-38-112c", "第112師の連隊(3)", 39.980, 126.240, 180, "veteran"),
    cn("cn-38-113a", "第113師の連隊(1)", 39.940, 126.330, 200, "veteran"),
    cn("cn-38-113b", "第113師の連隊(2)", 39.950, 126.370, 200, "veteran"),
    cn("cn-38-113c", "第113師の連隊(3)", 39.970, 126.350, 200, "veteran"),
    cn("cn-38-114a", "第114師の連隊(1)", 39.990, 126.300, 180, "veteran"),
    cn("cn-38-114b", "第114師の連隊(2)", 40.010, 126.280, 180, "veteran"),
    cn("cn-38-114c", "第114師の連隊(3)", 40.020, 126.320, 180, "veteran"),
    # ======== 志願軍 第42軍(東の端、韓国第8師団へ) ========
    cn("cn-42-124a", "第124師の連隊(1)", 39.850, 126.395, 250),
    cn("cn-42-124b", "第124師の連隊(2)", 39.880, 126.395, 250),
    cn("cn-42-125a", "第125師の連隊(1)", 39.800, 126.395, 270),
    cn("cn-42-125b", "第125師の連隊(2)", 39.730, 126.395, 270),
    cn("cn-42-126a", "第126師の連隊(1)", 39.920, 126.395, 230),
]

reinforcements = [
    # 米第1騎兵師団(第9軍団の予備):27日の朝に順川から(TODO(要裏取り):時刻)
    reinforcement("un-1cd-5", "un", "us-ir-1950", EDGES["s_sunchon"], 0, D.turn(3, 7), "第5騎兵連隊", training="regular"),
    reinforcement("un-1cd-8", "un", "us-ir-1950", EDGES["s_sunchon"], 0, D.turn(3, 9), "第8騎兵連隊", training="regular", strength=0.7),
    reinforcement("un-1cd-7", "un", "us-ir-1950", EDGES["sw_anju"], 90, D.turn(3, 11), "第7騎兵連隊", training="regular"),
    reinforcement("un-1cd-fa", "un", "us-fa-bn-105", EDGES["s_sunchon"], 0, D.turn(3, 10), "第1騎兵師団砲兵"),
    # 志願軍 第42軍の残り・第38軍の後続(26日の夜。TODO(要裏取り))
    reinforcement("cn-42-126b", "cn", "cn-inf-regt-1950", EDGES["e_maengsan"], 270, D.turn(2, 18), "第126師の連隊(2)", formation="deployed"),
]

objectives = [
    objective("kunuri", "軍隅里", P["kunuri"], 3, "un", 800),
    objective("pass", "軍隅里の南の峠(順川への道)", P["pass"], 2, "un", 800),
    objective("tokchon", "徳川", P["tokchon"], 2, "un", 700),
    objective("wawon", "瓦院", P["wawon"], 1, "un"),
    objective("kujangdong", "球場洞", P["kujangdong"], 1, "un"),
    objective("ipsok", "立石", P["ipsok"], 1, "un"),
    objective("anju", "安州(清川江の渡し)", P["anju"], 2, "un", 800),
]
victory = L(
    [
        (
            "cn",
            side_victory(
                [hold("kunuri", 3), hold("pass", 3), hold("tokchon", 2), hold("wawon", 1), hold("kujangdong", 1), hold("ipsok", 1), hold("anju", 1), enemy_loss(2, 0.3)],
                (10, ["hold:kunuri", "hold:pass"]),
                # 段階は4人で遊ぶ釣り合いのため(AI 同士の結果は docs/research/chongchon-1950-11.md)
                (4, ["hold:tokchon"]),
                urgency=1.0,
            ),
        ),
        (
            "un",
            side_victory(
                [hold("kunuri", 3), hold("pass", 2), hold("tokchon", 2), hold("wawon", 1), hold("kujangdong", 1), hold("ipsok", 1), hold("anju", 2), loss_ratio(2)],
                (12, ["hold:kunuri", "hold:pass", "hold:tokchon"]),
                (9, ["hold:kunuri", "hold:pass"]),
            ),
        ),
    ]
)

COMMANDS = [
    ("un-2id", "un", "米第2歩兵師団(清川江の谷)", ["un-2id"]),
    ("un-25id", "un", "米第25歩兵師団(立石)", ["un-25id"]),
    ("un-rok", "un", "韓国第2軍団(徳川)", ["un-rokii"]),
    ("un-ix", "un", "第9軍団の予備(トルコ旅団・第1騎兵師団)", ["un-ixres"]),
    ("cn-40", "cn", "第40軍", ["cn-40a"]),
    ("cn-39", "cn", "第39軍", ["cn-39a"]),
    ("cn-38", "cn", "第38軍", ["cn-38a"]),
    ("cn-42", "cn", "第42軍", ["cn-42a"]),
]

FORMATIONS = [
    ("un-8a", "米第8軍", "un", None, []),
    ("un-ix", "第9軍団", "un", "un-8a", []),
    ("un-2id", "米第2歩兵師団", "un", "un-ix", ["un-2id-9", "un-2id-38", "un-2id-23", "un-2id-72tk", "un-2id-fa105", "un-2id-fa155"]),
    ("un-25id", "米第25歩兵師団", "un", "un-ix", ["un-25id-24", "un-25id-35", "un-25id-27", "un-25id-89tk", "un-25id-fa105", "un-25id-fa155"]),
    ("un-ixres", "第9軍団の予備", "un", "un-ix", ["un-turk", "un-ix-fa155", "un-1cd-5", "un-1cd-8", "un-1cd-7", "un-1cd-fa"]),
    ("un-rokii", "韓国第2軍団", "un", "un-8a", ["un-rok7-a", "un-rok7-b", "un-rok8-a", "un-rok8-b", "un-rok6", "un-rok-arty"]),
    ("cn-13", "第13兵団", "cn", None, []),
    ("cn-40a", "第40軍", "cn", "cn-13", ["cn-40-118a", "cn-40-118b", "cn-40-119a", "cn-40-119b", "cn-40-120a", "cn-40-120b"]),
    ("cn-39a", "第39軍", "cn", "cn-13", ["cn-39-115a", "cn-39-115b", "cn-39-116a", "cn-39-116b", "cn-39-117a", "cn-39-117b"]),
    ("cn-38a", "第38軍", "cn", "cn-13", ["cn-38-112a", "cn-38-112b", "cn-38-112c", "cn-38-113a", "cn-38-113b", "cn-38-113c", "cn-38-114a", "cn-38-114b", "cn-38-114c"]),
    ("cn-42a", "第42軍", "cn", "cn-13", ["cn-42-124a", "cn-42-124b", "cn-42-125a", "cn-42-125b", "cn-42-126a", "cn-42-126b"]),
]

scenario = write_scenario(
    OUT,
    sid="chongchon-1950-11-25",
    name="清川江の戦い 1950年11月25〜27日(4人用・大地図 v0・概略図)",
    description=(
        "朝鮮戦争。国連軍の「クリスマスまでに帰る」攻勢の2日目の夕方、中国人民志願軍の第13兵団が山伝いに夜襲をかける。"
        "米第2・第25歩兵師団は清川江の谷に、韓国第2軍団は右翼の徳川にいる。第38軍が徳川を破れば、軍隅里の後ろ(順川への道)が危うい。"
        "60×55kmの山地に両軍あわせて約50の連隊。夜は暗い時間として1時間ごとに解く。両軍とも4つの指揮区分に分けてあり、4人までで遊べる。"
        "史実では韓国第2軍団が崩れ、第8軍は清川江から退き、第2歩兵師団は30日に軍隅里の南の道で大きな損害を受けた。"
    ),
    notes=(
        "4人用・大地図 v0(ユーザー判断)。地名の位置・川・山は概略(起伏と森は自動で敷いた)、連隊の位置・戦力・時刻の多くは TODO(要裏取り)。"
        "韓国軍・トルコ旅団は汎用の歩兵連隊、志願軍の師団は2〜3部隊で表した。勝利条件・指揮ポイント・補給量・航空は仮置き。"
        "根拠は docs/research/chongchon-1950-11.md。作り直しは tools/scenarios/build_chongchon_1950_11_25.py。"
    ),
    packs=PACKS,
    sides=[("un", "国連軍", "us"), ("cn", "中国人民志願軍", "cn")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("un", 20), ("cn", 20)]),
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.05), ("minHoursBetweenChanges", 3), ("improveChance", 0.5), ("allowed", ["clear", "overcast", "snow"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[
        depot("un-sunchon", "un", "s_sunchon", 1200, 400),
        depot("un-anju", "un", "sw_anju", 800, 250),
        depot("un-kunuri", "un", "kunuri", 400, 150),
        depot("cn-huichon", "cn", "n_huichon", 300, 20),
        depot("cn-unsan", "cn", "n_unsan", 300, 20),
        depot("cn-maengsan", "cn", "e_maengsan", 200, 10),
    ],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "cn",
        "decisive",
        "25日の夜からの攻撃で韓国第2軍団は徳川で崩れ、第38軍は第8軍の右翼の後ろへ回った。第8軍は清川江から退き始め、"
        "第2歩兵師団は30日に軍隅里の南の道(ガントレット)で大きな損害を受けた。",
    ),
)
# 夜は1時間ごとの暗い時間(bigmap の夜1ターンは使わない)
del scenario["rules"]["night"]
scenario["rules"]["darkTurns"] = DARK

# 航空司令部(盤の外。docs/air-design.md)。国連軍の近接航空支援(昼だけ。暗い時間は飛べない)。機数はチピョンニと同じ仮置き。志願軍は航空なし
add_air_forces(
    scenario,
    [
        (
            "un-5af", "un", "第5空軍(近接航空支援)", 150000,
            [("fb", "戦闘爆撃機(F-51・F-80・F4U ほか)", "gen_air_fighter_bomber", 45)],
            (0.4, 0.7),
            "機数はチピョンニと同じ仮置き。TODO(要裏取り)",
        ),
    ],
)
# 史実の指揮官(確かめた人だけ。tools/scenarios/historical_commanders.py)
__import__("historical_commanders").apply(scenario)
# 既定の編制表を国ごとの実数の編制表に(汎用は編成の選択へ。tools/scenarios/national_toes.py)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 国連 {count(units, reinforcements, 'un')}・志願 {count(units, reinforcements, 'cn')})")
