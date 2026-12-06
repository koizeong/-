#!/usr/bin/env python3
"""
ドゥブノ〜ブロディの戦車戦 1941年6月26〜28日 のシナリオファイル(4人用・大地図 v0・概略図)を作る。

    python3 tools/scenarios/build_dubno_1941_06_26.py

出力: data/scenarios/dubno-1941-06-26.json

ユーザー判断(2026-11):バルジの戦い 北部と同じくらいの規模の4人用の大地図を、ほかの題材でも作る。
独第1装甲集団(第48自動車化軍団の第11・第16装甲師団、第3自動車化軍団の第13装甲師団、後続の歩兵師団)が
ドゥブノへ突進したところへ、ソ連南西方面軍の機械化軍団(南から第8、西から第15、北東から第9・第19)が反撃する。

根拠と残りの裏取りは docs/research/dubno-1941-06.md。地名の位置は記憶の緯度経度の概略、川・森・高地も概略、
師団の位置と時刻も確かめていない(TODO(要裏取り):出典候補 Isaev『Dubno 1941』、Glantz『Barbarossa: Hitler's Invasion of Russia 1941』、
Wikipedia『Battle of Brody (1941)』『8th Mechanized Corps (Soviet Union)』、operationbarbarossa.net)。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, hold, loss_ratio, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/dubno-1941-06-26.json"

# 国ごとの実数の編制表(独 de・ソ su の1941年)と、KV・T-34 は1942年の独ソのパック(汎用の後ろに重ねる)
PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "ww2-1942-de-su", "de", "su"]),
        ("toe", ["ww1-korea-generic", "ww2-1942-de-su", "de", "su"]),
    ]
)

# 60km × 60km(400m のセル 150 × 150)
S = Sketch(origin=(50.320, 25.470), cols=150, rows=150, cell=400)

PLACES = L(
    [
        ("dubno", ("ドゥブノ", 50.400, 25.735)),
        ("mlynov", ("ムリニウ", 50.513, 25.610)),
        ("ostrozhets", ("オストロジェツ", 50.570, 25.800)),
        ("berestechko", ("ベレステチコ", 50.360, 25.110)),
        ("demidovka", ("デミドフカ", 50.390, 25.360)),
        ("ptycha", ("プティチャ", 50.370, 25.600)),
        ("verba", ("ヴェルバ", 50.270, 25.600)),
        ("kozin", ("コジン", 50.240, 25.470)),
        ("sitno", ("スィトノ", 50.210, 25.330)),
        ("leshnev", ("レシニウ", 50.150, 25.090)),
        ("radzivilov", ("ラジヴィリウ", 50.130, 25.255)),
        ("brody", ("ブロディ", 50.080, 25.150)),
        ("kremenets", ("クレメネツ", 50.100, 25.725)),
        ("smyga", ("スミハ", 50.270, 25.860)),
    ]
)
P = {k: S.at(v[1], v[2]) for k, v in PLACES.items()}


def at(lat, lon):
    return S.at(lat, lon)


S.terrain("T", "town")
S.terrain("F", "forest")
S.terrain("H", "hill")
S.terrain("~", "river")

# 高地と森(概略):クレメネツの丘陵、ブロディの北の森
S.rect(at(50.050, 25.550), at(50.140, 25.890), "H")
S.rect(at(50.110, 25.100), at(50.170, 25.250), "F")
# 川(概略。どれも渡れる川):イクヴァ川(クレメネツ〜ドゥブノ〜ムリニウ)、スティル川(ブロディの西〜ベレステチコ)、スロニウカ川
S.line([at(50.050, 25.700), at(50.100, 25.725), at(50.250, 25.740), at(50.400, 25.745), at(50.450, 25.690), at(50.513, 25.620), at(50.590, 25.560)], "~")
S.line([at(50.050, 25.120), at(50.150, 25.060), at(50.260, 25.080), at(50.360, 25.120), at(50.480, 25.150), at(50.590, 25.200)], "~")
S.line([at(50.150, 25.400), at(50.260, 25.420), at(50.360, 25.420), at(50.470, 25.400)], "~")

for k in P:
    S.mark(P[k], "T", 1 if k in ("dubno", "brody") else 0)

S.fill_terrain(seed=1941062601, hill=0.06, forest=0.14, scale_m=2500, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "nw_lutsk": S.snap((at(50.590, 25.300)[0], S.height)),  # 北西:ルツクの方角(独の後続)
    "w_sokal": S.snap((0, P["berestechko"][1])),  # 西:ソカリ・ラジェヒウの方角(独の後続・ソ第15機械化軍団)
    "sw_radekhov": S.snap((0, P["leshnev"][1] - 2000)),  # 南西:ラジェヒウの方角(ソ第15機械化軍団)
    "s_brody": S.snap((P["brody"][0] + 3000, 0)),  # 南:ブロディの南(ソ第8機械化軍団の集結地)
    "e_rovno": S.snap((S.width, at(50.500, 25.890)[1])),  # 東:ロウノの方角(ソ第9・第19機械化軍団)
    "e_ostrog": S.snap((S.width, P["dubno"][1] - 2000)),  # 東:オストロフの方角(第11装甲師団の先鋒)
    "s_kremenets": S.snap((P["kremenets"][0], 0)),  # 南東:クレメネツの南(ソ第36狙撃兵軍団)
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    # ルツク〜ムリニウ〜ドゥブノ〜オストロフ(独の突進の道)
    ("nw_lutsk", "mlynov"), ("mlynov", "dubno"), ("dubno", "e_ostrog"), ("mlynov", "ostrozhets"), ("ostrozhets", "e_rovno"), ("dubno", "smyga"),
    # ソカリ〜ベレステチコ〜デミドフカ〜ドゥブノ
    ("w_sokal", "berestechko"), ("berestechko", "demidovka"), ("demidovka", "ptycha"), ("ptycha", "dubno"), ("demidovka", "mlynov"),
    # ブロディ〜ドゥブノの街道
    ("s_brody", "brody"), ("brody", "radzivilov"), ("radzivilov", "sitno"), ("sitno", "kozin"), ("kozin", "verba"), ("verba", "dubno"),
    ("brody", "leshnev"), ("leshnev", "berestechko"), ("sw_radekhov", "leshnev"), ("sitno", "demidovka"), ("kozin", "ptycha"),
    ("s_kremenets", "kremenets"), ("kremenets", "verba"), ("kremenets", "smyga"), ("radzivilov", "kremenets"),
]:
    S.road(a, b)

# 時間:26日 05:00〜28日 21:00。昼は 05:00〜21:00 の16ターン、夜は8時間を1ターン(TODO(要裏取り):反撃の始めの時刻)
D = Days("1941-06-26", 5, 5, 21, 3)

units = [
    # ======== 独 第11装甲師団(25日にドゥブノ。先鋒はオストロフへ) ========
    # 戦車連隊は2個大隊(de-pz-regt-1940。前は大隊1つ。docs/research/oob-audit-2026-12.md の B)。
    # 師団直轄の捜索大隊・戦車駆逐大隊も入れた(番号と位置は TODO(要裏取り):Glantz『Barbarossa』、師団の戦闘序列)。師団の後ろに暫定配置
    unit("de-11pz-pz15", "de", "de-pz-regt-1940", at(50.390, 25.800), 90, training="veteran", name="第15戦車連隊"),
    unit("de-11pz-sr110", "de", "de-sr-1940", at(50.405, 25.745), 90, training="veteran", name="第110狙撃兵連隊"),
    unit("de-11pz-sr111", "de", "de-sr-1940", at(50.380, 25.700), 180, training="veteran", name="第111狙撃兵連隊"),
    unit("de-11pz-k61", "de", "de-krad-bn-1940", at(50.370, 25.860), 90, training="veteran", name="第61オートバイ狙撃兵大隊"),
    unit("de-11pz-arty", "de", "de-art-abt-lefh18", at(50.420, 25.720), 90, name="第11装甲師団砲兵"),
    unit("de-11pz-aa", "de", "de-aa-1940", at(50.410, 25.740), 90, training="regular", name="第11装甲師団 捜索大隊"),
    unit("de-11pz-pzjg", "de", "de-pzjg-abt-1940", at(50.428, 25.732), 90, training="regular", name="第11装甲師団 戦車駆逐大隊"),
    # ======== 独 第16装甲師団(ベレステチコからコジン・ヴェルバへ) ========
    unit("de-16pz-pz2", "de", "de-pz-regt-1940", at(50.290, 25.420), 135, training="veteran", name="第2戦車連隊"),
    unit("de-16pz-sr64", "de", "de-sr-1940", at(50.310, 25.380), 135, training="veteran", name="第64狙撃兵連隊"),
    unit("de-16pz-sr79", "de", "de-sr-1940", at(50.340, 25.300), 180, training="veteran", name="第79狙撃兵連隊"),
    unit("de-16pz-arty", "de", "de-art-abt-lefh18", at(50.330, 25.340), 135, name="第16装甲師団砲兵"),
    unit("de-16pz-aa", "de", "de-aa-1940", at(50.320, 25.360), 135, training="regular", name="第16装甲師団 捜索大隊"),
    unit("de-16pz-pzjg", "de", "de-pzjg-abt-1940", at(50.338, 25.352), 135, training="regular", name="第16装甲師団 戦車駆逐大隊"),
    # ======== 独 第13装甲師団(ムリニウからロウノへ) ========
    unit("de-13pz-pz4", "de", "de-pz-regt-1940", at(50.540, 25.680), 60, training="regular", name="第4戦車連隊"),
    unit("de-13pz-sr66", "de", "de-sr-1940", at(50.520, 25.640), 60, training="regular", name="第66狙撃兵連隊"),
    unit("de-13pz-sr93", "de", "de-sr-1940", at(50.555, 25.620), 60, training="regular", name="第93狙撃兵連隊"),
    unit("de-13pz-arty", "de", "de-art-abt-lefh18", at(50.530, 25.600), 60, name="第13装甲師団砲兵"),
    unit("de-13pz-aa", "de", "de-aa-1940", at(50.520, 25.620), 60, training="regular", name="第13装甲師団 捜索大隊"),
    unit("de-13pz-pzjg", "de", "de-pzjg-abt-1940", at(50.538, 25.612), 60, training="regular", name="第13装甲師団 戦車駆逐大隊"),
    # ======== 独 後続の歩兵(第44・第111・第75歩兵師団の連隊。TODO(要裏取り):26日の位置) ========
    unit("de-44id", "de", "de-ir-1939", at(50.470, 25.520), 90, training="regular", name="第44歩兵師団の連隊"),
    unit("de-111id", "de", "de-ir-1939", at(50.370, 25.170), 90, training="regular", name="第111歩兵師団の連隊"),
    unit("de-75id", "de", "de-ir-1939", at(50.180, 25.060), 135, training="regular", name="第75歩兵師団の連隊"),
    unit("de-inf-arty", "de", "de-art-abt-sfh18", at(50.400, 25.200), 90, name="第29軍団砲兵"),
]

SU = [
    # ======== ソ 第8機械化軍団(ブロディの南。第12・第34戦車師団と第7自動車化師団)。長い行軍で疲れていた ========
    unit("su-12td-bt", "su", "su-bt-tank-bn-1941", at(50.060, 25.180), 0, training="green", strength=0.8, name="第12戦車師団の戦車連隊(BT)"),
    unit("su-12td-kv", "su", "su_kv_battalion_1942", at(50.055, 25.220), 0, training="green", strength=0.6, name="第12戦車師団の KV・T-34"),
    unit("su-12td-mr", "su", "su-rifle-regt-1941", at(50.075, 25.150), 0, training="green", name="第12自動車化狙撃兵連隊"),
    unit("su-34td-bt", "su", "su-bt-tank-bn-1941", at(50.060, 25.300), 0, training="green", strength=0.8, name="第34戦車師団の戦車連隊(BT・T-26)"),
    unit("su-34td-kv", "su", "su_kv_battalion_1942", at(50.055, 25.340), 0, training="green", strength=0.6, name="第34戦車師団の KV・T-34"),
    unit("su-34td-mr", "su", "su-rifle-regt-1941", at(50.075, 25.280), 0, training="green", name="第34自動車化狙撃兵連隊"),
    unit("su-7md", "su", "su-rifle-regt-1941", at(50.090, 25.050), 0, training="green", name="第7自動車化師団(第1の連隊)"),
    unit("su-7md-b", "su", "su-rifle-regt-1941", at(50.070, 25.090), 0, training="green", name="第7自動車化師団(第2の連隊)"),
    unit("su-8mc-arty", "su", "su-art-bn-m30", at(50.055, 25.250), 0, name="第8機械化軍団砲兵"),
    # ======== ソ 第36狙撃兵軍団(ドゥブノの南東・クレメネツ)。TODO(要裏取り) ========
    unit("su-140rd", "su", "su-rifle-regt-1941", at(50.330, 25.820), 300, training="green", name="第140狙撃兵師団"),
    unit("su-146rd", "su", "su-rifle-regt-1941", at(50.250, 25.760), 330, training="green", name="第146狙撃兵師団"),
    unit("su-228rd", "su", "su-rifle-regt-1941", at(50.130, 25.700), 330, training="green", name="第228狙撃兵師団"),
    unit("su-36rc-arty", "su", "su-art-bn-m30", at(50.200, 25.780), 330, name="第36狙撃兵軍団砲兵"),
]
units += SU

reinforcements = [
    # ソ 第15機械化軍団(第10・第37戦車師団・第212自動車化師団):西・南西から(TODO(要裏取り):時刻)
    reinforcement("su-10td-bt", "su", "su-bt-tank-bn-1941", EDGES["sw_radekhov"], 60, D.turn(1, 7), "第10戦車師団の戦車連隊(BT)", training="green", strength=0.7),
    reinforcement("su-10td-kv", "su", "su_kv_battalion_1942", EDGES["sw_radekhov"], 60, D.turn(1, 8), "第10戦車師団の KV・T-34", training="green", strength=0.5),
    reinforcement("su-37td-bt", "su", "su-lt-tank-bn-1941", EDGES["w_sokal"], 90, D.turn(1, 9), "第37戦車師団の戦車連隊(T-26・BT)", training="green", strength=0.7),
    reinforcement("su-37td-mr", "su", "su-rifle-regt-1941", EDGES["sw_radekhov"], 60, D.turn(1, 10), "第37自動車化狙撃兵連隊", training="green"),
    reinforcement("su-212md", "su", "su-rifle-regt-1941", EDGES["sw_radekhov"], 60, D.turn(2, 6), "第212自動車化師団", training="green"),
    reinforcement("su-15mc-arty", "su", "su-art-bn-m30", EDGES["sw_radekhov"], 60, D.turn(1, 11), "第15機械化軍団砲兵"),
    # ソ 第19機械化軍団(第40・第43戦車師団・第213自動車化師団)と第9機械化軍団(第20・第35戦車師団・第131自動車化師団):東・北東から
    reinforcement("su-43td", "su", "su-lt-tank-bn-1941", EDGES["e_rovno"], 240, D.turn(1, 7), "第43戦車師団(T-26 と少しの KV・T-34)", training="green", strength=0.8),
    reinforcement("su-40td", "su", "su-lt-tank-bn-1941", EDGES["e_rovno"], 240, D.turn(1, 9), "第40戦車師団(T-26)", training="green", strength=0.8),
    reinforcement("su-213md", "su", "su-rifle-regt-1941", EDGES["e_ostrog"], 270, D.turn(1, 11), "第213自動車化師団", training="green"),
    reinforcement("su-20td", "su", "su-lt-tank-bn-1941", EDGES["e_rovno"], 240, D.turn(2, 6), "第20戦車師団(第9機械化軍団)", training="green", strength=0.7),
    reinforcement("su-35td", "su", "su-lt-tank-bn-1941", EDGES["e_rovno"], 240, D.turn(2, 8), "第35戦車師団(第9機械化軍団)", training="green", strength=0.7),
    reinforcement("su-131md", "su", "su-rifle-regt-1941", EDGES["e_rovno"], 240, D.turn(2, 10), "第131自動車化師団(第9機械化軍団)", training="green"),
    reinforcement("su-ne-arty", "su", "su-art-bn-m30", EDGES["e_rovno"], 240, D.turn(1, 12), "第19機械化軍団砲兵"),
    # ソ 第8機械化軍団の後から:第8戦車師団の残り(TODO(要裏取り))
    reinforcement("su-8mc-res", "su", "su-bt-tank-bn-1941", EDGES["s_brody"], 0, D.turn(2, 8), "第8機械化軍団の予備の戦車", training="green", strength=0.6),
    # 独 後続:第16自動車化歩兵師団・第14装甲師団の一部、第57・第299歩兵師団の連隊(TODO(要裏取り))
    reinforcement("de-16mot", "de", "de-ir-1939", EDGES["w_sokal"], 90, D.turn(1, 10), "第16自動車化歩兵師団の連隊", training="regular"),
    reinforcement("de-14pz", "de", "de-pz-regt-1940", EDGES["nw_lutsk"], 150, D.turn(2, 6), "第14装甲師団の第36戦車連隊", training="regular"),
    reinforcement("de-299id", "de", "de-ir-1939", EDGES["nw_lutsk"], 150, D.turn(2, 8), "第299歩兵師団の連隊", training="regular"),
    reinforcement("de-57id", "de", "de-ir-1939", EDGES["w_sokal"], 90, D.turn(2, 8), "第57歩兵師団の連隊", training="regular"),
    reinforcement("de-670pzj", "de", "de-stug-abt-1941", EDGES["w_sokal"], 90, D.turn(2, 10), "第670戦車駆逐大隊ほか", training="regular", strength=0.6),
    reinforcement("de-iii-arty", "de", "de-art-abt-sfh18", EDGES["nw_lutsk"], 150, D.turn(2, 10), "第3自動車化軍団砲兵"),
]

objectives = [
    objective("dubno", "ドゥブノ", P["dubno"], 3, "de", 800),
    objective("mlynov", "ムリニウ", P["mlynov"], 1, "de"),
    objective("berestechko", "ベレステチコ", P["berestechko"], 2, "de", 700),
    objective("kozin", "コジン", P["kozin"], 1, None),
    objective("verba", "ヴェルバ(ブロディ〜ドゥブノの街道)", P["verba"], 1, None),
    objective("brody", "ブロディ", P["brody"], 2, "su", 800),
    objective("kremenets", "クレメネツ", P["kremenets"], 1, "su"),
]
victory = L(
    [
        (
            "de",
            side_victory(
                [hold("dubno", 3), hold("mlynov", 1), hold("berestechko", 2), hold("kozin", 1), hold("verba", 1), hold("brody", 2), hold("kremenets", 1), enemy_loss(3, 0.4)],
                (10, ["hold:dubno", "hold:berestechko"]),
                (6, ["hold:dubno"]),
            ),
        ),
        (
            "su",
            side_victory(
                [hold("dubno", 3), hold("mlynov", 1), hold("berestechko", 2), hold("kozin", 1), hold("verba", 1), hold("brody", 2), hold("kremenets", 1), loss_ratio(2)],
                (10, ["hold:dubno", "hold:brody"]),
                # 限定的はブロディを持って3点(5点では AI 同士で独の限定的4・決定的1・ソの限定的1と独に寄った。4人で遊ぶ釣り合いのため下げた)
                (3, ["hold:brody"]),
                urgency=1.0,
            ),
        ),
    ]
)

COMMANDS = [
    ("de-11pz", "de", "第11装甲師団(ドゥブノ)", ["de-11pzd"]),
    ("de-16pz", "de", "第16装甲師団と第16自動車化歩兵師団(コジン・ベレステチコ)", ["de-16pzd", "de-16mot"]),
    ("de-iii", "de", "第3自動車化軍団(ムリニウ・ロウノ)", ["de-iiik"]),
    ("de-inf", "de", "後続の歩兵師団", ["de-inf"]),
    ("su-8mc", "su", "第8機械化軍団(ブロディから北へ)", ["su-8mc"]),
    ("su-15mc", "su", "第15機械化軍団(西から)", ["su-15mc"]),
    ("su-ne", "su", "第19・第9機械化軍団(北東から)", ["su-19mc", "su-9mc"]),
    ("su-36rc", "su", "第36狙撃兵軍団(ドゥブノの南東・クレメネツ)", ["su-36rc"]),
]

FORMATIONS = [
    ("de-pg1", "第1装甲集団", "de", None, []),
    ("de-48k", "第48自動車化軍団", "de", "de-pg1", []),
    ("de-11pzd", "第11装甲師団", "de", "de-48k", ["de-11pz-pz15", "de-11pz-sr110", "de-11pz-sr111", "de-11pz-k61", "de-11pz-arty", "de-11pz-aa", "de-11pz-pzjg"]),
    ("de-16pzd", "第16装甲師団", "de", "de-48k", ["de-16pz-pz2", "de-16pz-sr64", "de-16pz-sr79", "de-16pz-arty", "de-16pz-aa", "de-16pz-pzjg"]),
    ("de-16mot", "第16自動車化歩兵師団", "de", "de-48k", ["de-16mot", "de-670pzj"]),
    ("de-iiik", "第3自動車化軍団", "de", "de-pg1", ["de-13pz-pz4", "de-13pz-sr66", "de-13pz-sr93", "de-13pz-arty", "de-13pz-aa", "de-13pz-pzjg", "de-14pz", "de-iii-arty"]),
    ("de-inf", "後続の歩兵師団", "de", "de-pg1", ["de-44id", "de-111id", "de-75id", "de-inf-arty", "de-299id", "de-57id"]),
    ("su-swf", "南西方面軍", "su", None, []),
    ("su-8mc", "第8機械化軍団", "su", "su-swf", ["su-12td-bt", "su-12td-kv", "su-12td-mr", "su-34td-bt", "su-34td-kv", "su-34td-mr", "su-7md", "su-7md-b", "su-8mc-arty", "su-8mc-res"]),
    ("su-15mc", "第15機械化軍団", "su", "su-swf", ["su-10td-bt", "su-10td-kv", "su-37td-bt", "su-37td-mr", "su-212md", "su-15mc-arty"]),
    ("su-19mc", "第19機械化軍団", "su", "su-swf", ["su-43td", "su-40td", "su-213md", "su-ne-arty"]),
    ("su-9mc", "第9機械化軍団", "su", "su-swf", ["su-20td", "su-35td", "su-131md"]),
    ("su-36rc", "第36狙撃兵軍団", "su", "su-swf", ["su-140rd", "su-146rd", "su-228rd", "su-36rc-arty"]),
]

scenario = write_scenario(
    OUT,
    sid="dubno-1941-06-26",
    name="ドゥブノ〜ブロディの戦車戦 1941年6月26〜28日(4人用・大地図 v0・概略図)",
    description=(
        "バルバロッサ作戦の初めの週。独第1装甲集団の第11・第16・第13装甲師団がドゥブノへ突き進んだところへ、"
        "ソ連南西方面軍の機械化軍団が南(第8)・西(第15)・北東(第19・第9)から反撃する。KV・T-34 は少なく、多くは BT・T-26。"
        "60×60kmに両軍あわせて約55の連隊・師団。両軍とも4つの指揮区分に分けてあり、4人までで遊べる。"
        "史実では反撃はまとまらず逐次の戦いになり、機械化軍団は戦車の大半を失ったが、独の進撃は1週間ほど遅れた。"
    ),
    notes=(
        "4人用・大地図 v0(ユーザー判断)。地名の位置・川・森は概略、師団の位置・戦力・着いた時刻の多くは TODO(要裏取り)。"
        "ソ連の師団は1〜3部隊で表した。勝利条件・指揮ポイント・補給量・航空は仮置き。根拠は docs/research/dubno-1941-06.md。"
        "作り直しは tools/scenarios/build_dubno_1941_06_26.py。"
    ),
    packs=PACKS,
    sides=[("de", "ドイツ軍", "de"), ("su", "ソ連軍", "su")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("de", 24), ("su", 20)]),
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.04), ("minHoursBetweenChanges", 4), ("improveChance", 0.6), ("allowed", ["clear", "overcast", "rain"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[
        depot("de-mlynov", "de", "mlynov", 700, 220),
        depot("de-berestechko", "de", "berestechko", 600, 180),
        depot("de-lutsk", "de", "nw_lutsk", 800, 250),
        depot("su-brody", "su", "s_brody", 900, 250),
        depot("su-radekhov", "su", "sw_radekhov", 500, 150),
        depot("su-rovno", "su", "e_rovno", 700, 200),
        depot("su-kremenets", "su", "s_kremenets", 500, 120),
    ],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "de",
        "decisive",
        "ソ連の機械化軍団の反撃はまとまらず、第8機械化軍団の第34戦車師団(ポペリの集団)は27日にドゥブノの近くまで出たが囲まれた。"
        "機械化軍団は戦車の大半を失い、独は勝ったが、キエフへの進撃は1週間ほど遅れた。",
    ),
)

# 航空司令部(盤の外。docs/air-design.md)。独の第4航空艦隊・ソ連の南西方面軍の航空は機数が確かめられず、仮置き(TODO(要裏取り))。
# ソ連の航空は開戦の数日で大きく減っていた
add_air_forces(
    scenario,
    [
        (
            "de-v-fk", "de", "第5航空軍団", 100000,
            [("jg", "戦闘機(Bf 109)", "gen_air_fighter", 60), ("stg", "急降下爆撃機(Ju 87)", "gen_air_dive_bomber", 60), ("kg", "爆撃機(He 111・Ju 88)", "gen_air_attack", 60)],
            (0.4, 0.7),
            "機数は仮置き。TODO(要裏取り):出典候補 Bergström『Barbarossa: The Air Battle』",
        ),
        (
            "su-swf-vvs", "su", "南西方面軍の航空隊", 80000,
            [("iap", "戦闘機(I-16 ほか)", "gen_air_fighter", 60), ("bap", "爆撃機(SB ほか)", "gen_air_attack", 60)],
            (0.2, 0.4),
            "機数は仮置き。TODO(要裏取り)",
        ),
    ],
)
# 史実の指揮官(確かめた人だけ。tools/scenarios/historical_commanders.py)
__import__("historical_commanders").apply(scenario)
# 既定の編制表を国ごとの実数の編制表に(汎用は編成の選択へ。tools/scenarios/national_toes.py)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 独 {count(units, reinforcements, 'de')}・ソ {count(units, reinforcements, 'su')})")
