#!/usr/bin/env python3
"""
シディ・レゼグの戦い 1941年11月21〜23日 のシナリオファイル(2人用 v0・概略図)を作る。

    python3 tools/scenarios/build_sidi_rezegh_1941_11_21.py

出力: data/scenarios/sidi-rezegh-1941-11-21.json

ユーザー判断(2026-12):1人用と4人用の大地図の中間の規模で、2人用の作戦を作る。各陣営2つの指揮区分。

クルセーダー作戦の山場。英第7機甲師団はトブルクの南東のシディ・レゼグの飛行場を取り、トブルクの守備隊(第70歩兵師団)が
包囲の輪の内から打って出て、エド・ドゥダで手を結ぼうとした。ロンメルはアフリカ軍団(第15・第21装甲師団)を南東から戻して
飛行場の英軍を挟み、23日(死者の日曜日 Totensonntag)にはアリエテと合わせて南アフリカ第5旅団を潰した。枢軸は戦場を押さえたが、
戦車を大きく失った。

根拠と残りの裏取りは docs/research/sidi-rezegh-1941-11.md。地名の位置は記憶の緯度経度の概略、
連隊ごとの位置・戦力・時刻の多くは TODO(要裏取り):出典候補 Playfair『The Mediterranean and Middle East Vol. III』(英公刊戦史)、
Agar-Hamilton & Turner『The Sidi Rezeg Battles 1941』(南アフリカ公刊戦史)、Jentz『Tank Combat in North Africa』、Carver『Tobruk』。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, hold, loss_ratio, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/sidi-rezegh-1941-11-21.json"

PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "de", "it", "uk"]),
        ("toe", ["ww1-korea-generic", "de", "it", "uk"]),
    ]
)

# 36km × 36km(400m のセル 90 × 90)。origin は地図の真ん中
S = Sketch(origin=(31.925, 24.240), cols=90, rows=90, cell=400)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        # ---- トブルクの南東の包囲の輪とその外 ----
        ("tobruk_gate", ("トブルクの包囲の輪の南東の角", 32.050, 24.085)),
        ("ed_duda", ("エド・ドゥダ", 32.000, 24.120)),
        ("belhamed", ("ベルハメド", 32.002, 24.180)),
        ("zaafran", ("ザアフラン", 31.998, 24.285)),
        # ---- シディ・レゼグの2つの崖の間 ----
        ("sidi_rezegh", ("シディ・レゼグ(聖者の墓)", 31.968, 24.230)),
        ("airfield", ("シディ・レゼグの飛行場", 31.950, 24.215)),
        ("pt175", ("175高地", 31.975, 24.320)),
        # ---- 南の砂漠 ----
        ("hagfet", ("ハグフェト・エン・ネズ", 31.880, 24.160)),
        ("bir_reghem", ("ビル・エル・レゲム", 31.840, 24.300)),
        ("trigh_abd", ("トリグ・エル・アブド", 31.800, 24.240)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("T", "town")
S.terrain("H", "hill")

# 崖(エスカープメント):北のベルハメドの崖と、飛行場の北のシディ・レゼグの崖。ところどころ下りられる隙間を残す(位置は概略)
S.line([at(32.012, 24.090), at(32.010, 24.150)], "H")
S.line([at(32.012, 24.165), at(32.008, 24.240), at(32.010, 24.300)], "H")
S.line([at(31.962, 24.150), at(31.960, 24.205)], "H")
S.line([at(31.961, 24.225), at(31.962, 24.290), at(31.966, 24.340)], "H")
for k in ("sidi_rezegh",):
    S.mark(P[k], "T", 0)
S.fill_terrain(seed=1941112101, hill=0.02, forest=0.0, scale_m=2500, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "nw_tobruk": S.snap((0, P["tobruk_gate"][1])),  # 北西(トブルクの包囲の輪の内。英の守備隊)
    "e_gambut": S.snap((S.width, P["zaafran"][1])),  # 東(トリグ・カプッツォ。ガンブト・バルディアから。枢軸の来た道)
    "se_gabr": S.snap((S.width, P["trigh_abd"][1] - 4000)),  # 南東(ガブル・サレハ。第4機甲旅団・アフリカ軍団の来た方角)
    "sw_gubi": S.snap((0, P["hagfet"][1] - 6000)),  # 南西(ビル・エル・グビ。第22機甲旅団・アリエテ)
    "s_desert": S.snap((P["trigh_abd"][0], 0)),  # 南(第30軍団の補給)
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    # トリグ・カプッツォ(東西の砂漠の道)と枢軸の迂回路
    ("nw_tobruk", "tobruk_gate"), ("tobruk_gate", "ed_duda"), ("ed_duda", "belhamed"), ("belhamed", "zaafran"), ("zaafran", "e_gambut"),
    # 崖の間と南の砂漠の踏み跡
    ("ed_duda", "sidi_rezegh"), ("belhamed", "sidi_rezegh"), ("sidi_rezegh", "airfield"), ("sidi_rezegh", "pt175"), ("pt175", "zaafran"),
    ("airfield", "hagfet"), ("hagfet", "sw_gubi"), ("airfield", "bir_reghem"), ("bir_reghem", "trigh_abd"), ("trigh_abd", "s_desert"),
    ("trigh_abd", "se_gabr"), ("bir_reghem", "se_gabr"), ("hagfet", "trigh_abd"), ("pt175", "bir_reghem"),
]:
    S.road(a, b)

# 時間:21日 07:00〜23日 17:00。昼は 07:00〜17:00 の10ターン、夜は14時間を1ターン
D = Days("1941-11-21", 7, 7, 17, 3)

BR = [
    # ======== 英 第7機甲旅団(飛行場の南)。19〜20日の戦いの後(戦力は TODO(要裏取り)) ========
    unit("uk-7ab-7h", "br", "uk-a13-regt-1941", at(31.935, 24.230), 0, training="regular", name="第7軽騎兵連隊(第7機甲旅団。A10・A13)", strength=0.6),
    unit("uk-7ab-2rtr", "br", "uk-a13-regt-1941", at(31.940, 24.200), 0, training="regular", name="第2王立戦車連隊(第7機甲旅団。A13)", strength=0.6),
    unit("uk-7ab-6rtr", "br", "uk-cruiser-regt-1941", at(31.945, 24.250), 0, training="regular", name="第6王立戦車連隊(第7機甲旅団。クルセーダー)", strength=0.7),
    # ======== 英 第7支援群(飛行場) ========
    unit("uk-7sg-1krrc", "br", "uk-motor-bn-1942", at(31.952, 24.225), 0, training="veteran", name="第1王立ライフル軍団大隊(第7支援群)", entrenchment=1),
    unit("uk-7sg-2rb", "br", "uk-motor-bn-1942", at(31.950, 24.195), 0, training="veteran", name="第2ライフル旅団大隊(第7支援群)", entrenchment=1),
    unit("uk-7sg-60fd", "br", "uk-field-regt-25pdr", at(31.935, 24.215), 0, name="第60野砲連隊(第7支援群)"),
    unit("uk-7sg-4rha", "br", "uk-field-regt-25pdr", at(31.930, 24.245), 0, name="第4王立騎馬砲兵連隊(第7機甲師団)"),
    # ======== トブルクの守備隊の突破部隊(第70歩兵師団・第32陸軍戦車旅団。包囲の輪の内) ========
    unit("uk-70d-2bw", "br", "uk-inf-bn-1941", at(32.050, 24.065), 120, training="veteran", name="第2ブラックウォッチ大隊(第70歩兵師団)"),
    unit("uk-70d-2york", "br", "uk-inf-bn-1941", at(32.060, 24.075), 120, training="veteran", name="第2ヨーク・アンド・ランカスター大隊(第70歩兵師団)"),
    unit("uk-70d-2leic", "br", "uk-inf-bn-1941", at(32.045, 24.055), 120, training="veteran", name="第2レスター大隊(第70歩兵師団)"),
    unit("uk-32atb-4rtr", "br", "uk-matilda-bn-1941", at(32.055, 24.060), 120, training="veteran", name="第4王立戦車連隊(第32陸軍戦車旅団。マチルダ II)", strength=0.8),
    unit("uk-32atb-1rtr", "br", "uk-a13-regt-1941", at(32.060, 24.060), 120, training="veteran", name="第1王立戦車連隊(第32陸軍戦車旅団。巡航戦車)", strength=0.6),
    unit("uk-70d-art", "br", "uk-field-regt-25pdr", at(32.065, 24.055), 120, name="第70歩兵師団砲兵(トブルクの砲兵)"),
]
units = list(BR)

AX = [
    # ======== 独 第21装甲師団(南東から戻る。北の道) ========
    unit("de-21pz-pz5", "ax", "de-pz-regt-1940", at(31.880, 24.390), 300, "column", training="veteran", name="第5戦車連隊(第21装甲師団)", strength=0.7),
    unit("de-21pz-sr104", "ax", "de-sr-1940", at(31.995, 24.320), 250, training="veteran", name="第104狙撃兵連隊(第21装甲師団)"),
    unit("de-21pz-art", "ax", "de-art-abt-lefh18", at(31.990, 24.350), 250, name="第21装甲師団砲兵(第155砲兵連隊)"),
    unit("de-21pz-aa3", "ax", "de-aa-1940", at(31.975, 24.265), 200, training="veteran", name="第3捜索大隊(第21装甲師団)"),
    # ======== 独 第15装甲師団(南東から戻る。南の道) ========
    unit("de-15pz-pz8", "ax", "de-pz-regt-1940", at(31.860, 24.420), 300, "column", training="veteran", name="第8戦車連隊(第15装甲師団)", strength=0.8),
    unit("de-15pz-sr115", "ax", "de-sr-1940", at(31.870, 24.425), 300, "column", training="veteran", name="第115狙撃兵連隊(第15装甲師団)"),
    unit("de-15pz-art", "ax", "de-art-abt-lefh18", at(31.865, 24.435), 300, name="第15装甲師団砲兵(第33砲兵連隊)"),
    unit("de-15pz-pzjg33", "ax", "de-pzjg-abt-1940", at(31.875, 24.410), 300, "column", training="veteran", name="第33戦車駆逐大隊(第15装甲師団)"),
    unit("de-15pz-aa33", "ax", "de-aa-1940", at(31.900, 24.400), 300, training="veteran", name="第33捜索大隊(第15装甲師団)"),
    # ======== アフリカ師団(特別編成。のちの第90軽師団)とアフリカ軍団の砲兵(トブルクの包囲の南東の角) ========
    unit("de-afd-155", "ax", "de-ir-1939", at(32.015, 24.110), 300, training="regular", name="第155歩兵連隊(アフリカ師団)", entrenchment=2, strength=0.8),
    unit("de-afd-361", "ax", "de-ir-1939", at(32.005, 24.175), 300, training="regular", name="第361アフリカ連隊(アフリカ師団)", entrenchment=1, strength=0.7),
    unit("de-afd-flak", "ax", "de-flak88-bty-1940", at(31.990, 24.205), 180, name="第33高射砲連隊の 8.8cm の中隊"),
    unit("de-dak-art", "ax", "de-art-abt-sfh18", at(32.020, 24.150), 300, name="アフリカ軍団の重砲兵(第104砲兵司令部)"),
]
units += AX

reinforcements = [
    # 英 第22機甲旅団(ビル・エル・グビでアリエテと戦った後、21日の午後に西から。TODO(要裏取り):着いた時刻・両数)
    reinforcement("uk-22ab-2rgh", "br", "uk-cruiser-regt-1941", EDGES["sw_gubi"], 60, D.turn(1, 13), "第2王立グロスターシャー軽騎兵連隊(第22機甲旅団)", training="green", strength=0.7),
    reinforcement("uk-22ab-3cly", "br", "uk-cruiser-regt-1941", EDGES["sw_gubi"], 60, D.turn(1, 13), "第3ロンドン州ヨーマンリー(第22機甲旅団)", training="green", strength=0.7),
    reinforcement("uk-22ab-4cly", "br", "uk-cruiser-regt-1941", EDGES["sw_gubi"], 60, D.turn(1, 14), "第4ロンドン州ヨーマンリー(第22機甲旅団)", training="green", strength=0.7),
    # 英 第4機甲旅団(スチュアート。アフリカ軍団を追って南東から。TODO(要裏取り))
    reinforcement("uk-4ab-8h", "br", "uk-stuart-regt-1941", EDGES["se_gabr"], 300, D.turn(1, 14), "第8軽騎兵連隊(第4機甲旅団。スチュアート)", training="regular", strength=0.8),
    reinforcement("uk-4ab-3rtr", "br", "uk-stuart-regt-1941", EDGES["se_gabr"], 300, D.turn(1, 15), "第3王立戦車連隊(第4機甲旅団。スチュアート)", training="regular", strength=0.8),
    reinforcement("uk-4ab-5rtr", "br", "uk-stuart-regt-1941", EDGES["se_gabr"], 300, D.turn(1, 15), "第5王立戦車連隊(第4機甲旅団。スチュアート)", training="regular", strength=0.8),
    reinforcement("uk-4ab-2rha", "br", "uk-field-regt-25pdr", EDGES["se_gabr"], 300, D.turn(1, 16), "第2王立騎馬砲兵連隊(第4機甲旅団)"),
    # 南アフリカ第5旅団(22日に南から。23日に潰された)
    reinforcement("sa-5bde", "br", "uk-inf-bde-1942", EDGES["s_desert"], 0, D.turn(2, 9), "南アフリカ第5歩兵旅団(南アフリカ第1歩兵師団)", training="green"),
    reinforcement("sa-5bde-art", "br", "uk-field-regt-25pdr", EDGES["s_desert"], 0, D.turn(2, 10), "南アフリカ第3野砲連隊(南アフリカ第5歩兵旅団)"),
    # 伊 アリエテ装甲師団(23日の朝に南西から。TODO(要裏取り):来た部隊・時刻)
    reinforcement("it-ari-132a", "ax", "it-m13-bn-1941", EDGES["sw_gubi"], 60, D.turn(3, 8), "第132戦車連隊 第8大隊(アリエテ装甲師団)", training="regular", strength=0.7),
    reinforcement("it-ari-132b", "ax", "it-m13-bn-1941", EDGES["sw_gubi"], 60, D.turn(3, 8), "第132戦車連隊 第9大隊(アリエテ装甲師団)", training="regular", strength=0.7),
    reinforcement("it-ari-8bers", "ax", "it-ir-1940", EDGES["sw_gubi"], 60, D.turn(3, 9), "第8ベルサリエリ連隊(アリエテ装甲師団)", training="regular", strength=0.7),
    reinforcement("it-ari-art", "ax", "it-art-grp-75", EDGES["sw_gubi"], 60, D.turn(3, 9), "第132砲兵連隊(アリエテ装甲師団)"),
]

objectives = [
    objective("airfield", "シディ・レゼグの飛行場", P["airfield"], 3, "br", 900),
    objective("sidi_rezegh", "シディ・レゼグの崖(聖者の墓)", P["sidi_rezegh"], 2, "ax", 700),
    objective("ed_duda", "エド・ドゥダ(トブルクへの回廊)", P["ed_duda"], 2, "ax", 800),
    objective("belhamed", "ベルハメド", P["belhamed"], 2, "ax", 700),
    objective("pt175", "175高地", P["pt175"], 1, "ax", 600),
]
HOLDS = [hold("airfield", 3), hold("sidi_rezegh", 2), hold("ed_duda", 2), hold("belhamed", 2), hold("pt175", 1)]
victory = L(
    [
        (
            "ax",
            side_victory(
                HOLDS + [enemy_loss(2, 0.3)],
                (10, ["hold:airfield", "hold:ed_duda", "hold:belhamed", "enemy-loss"]),
                (5, ["hold:ed_duda"]),
                urgency=1.0,
            ),
        ),
        (
            "br",
            side_victory(
                HOLDS + [loss_ratio(2)],
                (10, ["hold:airfield", "hold:ed_duda", "loss-ratio"]),
                (4, ["hold:airfield"]),
            ),
        ),
    ]
)

COMMANDS = [
    ("ax-21pz", "ax", "第21装甲師団・アフリカ師団・軍団砲兵(トブルクの南東の角と北の崖)", ["ax-21pzd", "ax-afd", "ax-dak-art"]),
    ("ax-15pz", "ax", "第15装甲師団とアリエテ(南から飛行場へ)", ["ax-15pzd", "ax-ariete"]),
    ("br-7ad", "br", "第7機甲師団(飛行場と南の砂漠)と南アフリカ第5旅団", ["br-7ad", "br-sa1"]),
    ("br-tob", "br", "トブルクの守備隊の突破部隊(エド・ドゥダへ)", ["br-tob"]),
]

FORMATIONS = [
    ("ax-pzgr", "アフリカ装甲集団", "ax", None, []),
    ("ax-dak", "アフリカ軍団", "ax", "ax-pzgr", []),
    ("ax-dak-art", "アフリカ軍団の砲兵(第104砲兵司令部)", "ax", "ax-dak", ["de-dak-art", "de-afd-flak"]),
    ("ax-21pzd", "第21装甲師団", "ax", "ax-dak", ["de-21pz-pz5", "de-21pz-sr104", "de-21pz-art", "de-21pz-aa3"]),
    ("ax-15pzd", "第15装甲師団", "ax", "ax-dak", ["de-15pz-pz8", "de-15pz-sr115", "de-15pz-art", "de-15pz-pzjg33", "de-15pz-aa33"]),
    ("ax-afd", "アフリカ師団(特別編成)", "ax", "ax-dak", ["de-afd-155", "de-afd-361"]),
    ("ax-ariete", "アリエテ装甲師団", "ax", "ax-pzgr", ["it-ari-132a", "it-ari-132b", "it-ari-8bers", "it-ari-art"]),
    ("br-8a", "英第8軍", "br", None, []),
    ("br-30c", "第30軍団", "br", "br-8a", []),
    ("br-7ad", "第7機甲師団", "br", "br-30c", ["uk-7sg-4rha"]),
    ("br-7ab", "第7機甲旅団", "br", "br-7ad", ["uk-7ab-7h", "uk-7ab-2rtr", "uk-7ab-6rtr"]),
    ("br-7sg", "第7支援群", "br", "br-7ad", ["uk-7sg-1krrc", "uk-7sg-2rb", "uk-7sg-60fd"]),
    ("br-22ab", "第22機甲旅団", "br", "br-7ad", ["uk-22ab-2rgh", "uk-22ab-3cly", "uk-22ab-4cly"]),
    ("br-4ab", "第4機甲旅団", "br", "br-7ad", ["uk-4ab-8h", "uk-4ab-3rtr", "uk-4ab-5rtr", "uk-4ab-2rha"]),
    ("br-sa1", "南アフリカ第1歩兵師団", "br", "br-30c", ["sa-5bde", "sa-5bde-art"]),
    ("br-tob", "トブルクの守備隊(第70歩兵師団・第32陸軍戦車旅団)", "br", "br-8a", ["uk-70d-2bw", "uk-70d-2york", "uk-70d-2leic", "uk-70d-art"]),
    ("br-32atb", "第32陸軍戦車旅団", "br", "br-tob", ["uk-32atb-4rtr", "uk-32atb-1rtr"]),
]

# 南アフリカ第1歩兵師団は第5旅団だけ、第70歩兵師団は突破の部隊だけ(師団の工兵・捜索は足さない)。アリエテは戦車と歩兵の一部だけ
__import__("divisional_troops").SKIP["sidi-rezegh-1941-11-21"] = {"第1歩兵師団", "第70歩兵師団", "アリエテ装甲師団"}  # 南アフリカ第1歩兵師団は「第1歩兵師団」で見分ける

scenario = write_scenario(
    OUT,
    sid="sidi-rezegh-1941-11-21",
    name="シディ・レゼグ 1941年11月21〜23日(2人用 v0・概略図)",
    description=(
        "クルセーダー作戦の山場。英第7機甲師団がトブルクの南東のシディ・レゼグの飛行場を取り、トブルクの守備隊が包囲の輪の内から"
        "エド・ドゥダへ打って出る。ロンメルのアフリカ軍団(第15・第21装甲師団)は南東から戻って飛行場の英軍を挟み、23日にはアリエテと合わせて"
        "南アフリカ第5旅団を襲う。英の戦車は数が多いが、ばらばらに来る。36×36kmの砂漠に両軍あわせて約40の連隊・大隊。"
        "各陣営2つの指揮区分で、1対1でも2人で1つの陣営を受け持っても遊べる。史実では枢軸が戦場を押さえたが、戦車を大きく失った。"
    ),
    notes=(
        "2人用 v0(ユーザー判断 2026-12)。地名の位置は概略、連隊ごとの位置・戦力・時刻の多くは TODO(要裏取り)。"
        "崖は高地の線で表し、下りられる隙間は概略。英の巡航戦車連隊・軽戦車連隊の両数、独の1941年の戦車連隊(1940年の形で代えた)は仮置き。"
        "第7支援群の自動車化大隊は1942年の編制表(6ポンド砲)で代えた(1941年は2ポンド砲)。ニュージーランド第2師団(22日から東)・"
        "トブルクの包囲の伊軍(ボローニャ師団)は表していない。勝利条件・指揮ポイント・補給量・航空は仮置き。"
        "根拠は docs/research/sidi-rezegh-1941-11.md。作り直しは tools/scenarios/build_sidi_rezegh_1941_11_21.py。"
    ),
    packs=PACKS,
    sides=[("ax", "枢軸軍", "de"), ("br", "英連邦軍", "uk")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("ax", 14), ("br", 14)]),
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.02), ("minHoursBetweenChanges", 6), ("improveChance", 0.7), ("allowed", ["clear", "overcast"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[
        depot("ax-gambut", "ax", "e_gambut", 700, 300, 150, 60),
        depot("br-fmc", "br", "s_desert", 700, 400, 150, 80),
        depot("br-tobruk", "br", "nw_tobruk", 900, 150, 200, 30),
    ],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "ax",
        "limited",
        "21〜22日、アフリカ軍団は南東から戻って第7機甲旅団と第7支援群を飛行場から追い、第22・第4機甲旅団もばらばらに戦って戦車を大きく失った。"
        "トブルクの守備隊は包囲の輪を一部破ったが、エド・ドゥダには届かなかった。23日(死者の日曜日)、アフリカ軍団とアリエテは南アフリカ第5旅団を潰した。"
        "枢軸は戦場を押さえたが、戦車の多くを失い、ロンメルは24日に国境への突進に出た。",
    ),
)

# 航空司令部(盤の外)。英の西方砂漠空軍は数で勝っていた(TODO(要裏取り):機数・出撃数。出典候補 Shores『Fighters over the Desert』)
add_air_forces(
    scenario,
    [
        (
            "br-dwaf", "br", "西方砂漠空軍", 90000,
            [("ftr", "戦闘機(ハリケーン・トマホーク)", "gen_air_fighter", 80), ("bmb", "軽爆撃機(ブレニム・メリーランド)", "gen_air_attack", 50)],
            (0.3, 0.6),
            "機数は仮置き。TODO(要裏取り)",
        ),
        (
            "ax-fliegerfuhrer", "ax", "アフリカ航空司令部とイタリア第5航空団", 80000,
            [("jg27", "戦闘機(Bf 109・G.50)", "gen_air_fighter", 50), ("stg", "急降下爆撃機(Ju 87)", "gen_air_dive_bomber", 40)],
            (0.3, 0.6),
            "機数は仮置き。TODO(要裏取り)",
        ),
    ],
)
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 枢軸 {count(scenario['units'], scenario['rules']['reinforcements'], 'ax')}・英 {count(scenario['units'], scenario['rules']['reinforcements'], 'br')})")
