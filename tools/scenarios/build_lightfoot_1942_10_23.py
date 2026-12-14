#!/usr/bin/env python3
"""
ライトフット作戦(第二次エル・アラメインの戦いの始め)1942年10月23〜25日 のシナリオファイル(4人用・大地図 v0・概略図)を作る。

    python3 tools/scenarios/build_lightfoot_1942_10_23.py

出力: data/scenarios/lightfoot-1942-10-23.json

ユーザー判断(2026-12):1人用・2人用・4人用の作戦を6つずつ。これは4人用(各陣営4つの指揮区分)。

23日 21:40、第8軍の約900門の砲が一斉に撃ち始め、北の第30軍団(リース)の4つの歩兵師団(豪第9・第51ハイランド・
第2ニュージーランド・南ア第1)が枢軸の地雷原(悪魔の園)に2本の回廊を開きに出た。その後ろから第10軍団(ラムズデン)の
第1・第10機甲師団が回廊を抜けてミテイリヤ尾根の向こうへ出るはずだったが、地雷原と対戦車砲で24〜25日は回廊の中で詰まった。
南では第13軍団(ホロックス)の第7機甲師団と第44師団がヒメイマトの北で牽制の攻撃をした。
枢軸は北に第164軽師団とイタリアのトレント師団が交互に入り、後ろに第15装甲師団とリットリオ、南にボローニャ・ブレシア・
フォルゴーレ・パヴィア師団とラムケ旅団、後ろに第21装甲師団とアリエテ、予備に第90軽師団とトリエステ。
24日の朝、装甲軍の司令官シュトゥンメが前線で死に、ロンメルが25日の夕方に戻った。

部隊は英連邦の旅団・機甲旅団と、独の連隊・伊の連隊・戦車大隊(国ごとの実数の編制表)。地雷原は帯の数か所の線で概略。
根拠と残りの裏取りは docs/research/lightfoot-1942-10.md。地名の位置は概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り):
出典候補 Playfair『The Mediterranean and Middle East』4巻、Walker『Alam Halfa and Alamein』(NZ 公刊戦史)、
Maughan『Tobruk and El Alamein』(豪公刊戦史)、Wikipedia『Order of battle for the Second Battle of El Alamein』。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Hourly, count, depot, enemy_loss, hold, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402
from front import Front  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/lightfoot-1942-10-23.json"

PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "ww2-1942-de-su", "de", "uk", "it"]),
        ("toe", ["ww1-korea-generic", "ww2-1942-de-su", "de", "uk", "it"]),
    ]
)

# 50km × 64km(400m のセル 125 × 160)。origin は地図の真ん中。北の端は地中海
S = Sketch(origin=(30.720, 28.820), cols=125, rows=160, cell=400)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("trig29", ("29地点(テル・エル・エイサの南西)", 30.905, 28.885)),
        ("kidney", ("キドニー尾根", 30.868, 28.858)),
        ("miteirya", ("ミテイリヤ尾根", 30.835, 28.840)),
        ("ruweisat", ("ルウェイサト尾根(東。第4インド師団)", 30.800, 28.860)),
        ("munassib", ("デイル・エル・ムナシブ", 30.700, 28.790)),
        ("himeimat", ("カレト・エル・ヒメイマト", 30.560, 28.805)),
        ("alamein", ("エル・アラメイン駅(第8軍の後ろ)", 30.830, 28.950)),
        ("ghazal", ("ガザル駅(枢軸の後ろ)", 30.925, 28.720)),
        ("tel", ("テル・エル・アッカキル", 30.868, 28.795)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

# 前線:北の海岸(テル・エル・エイサの東)から南へ、ミテイリヤ尾根の東・ルウェイサト尾根を横切り、ヒメイマトの東まで。英連邦は東、枢軸は西
F = Front(
    [at(30.955, 28.915), at(30.905, 28.900), at(30.860, 28.878), at(30.820, 28.858), at(30.790, 28.830), at(30.740, 28.805),
     at(30.680, 28.795), at(30.620, 28.815), at(30.560, 28.825), at(30.500, 28.830)],
    toward=at(30.750, 28.650),
)

S.terrain("H", "hill")
S.terrain("S", "sea")
S.terrain("X", "impassable_high")
# 地中海(北の端。海岸線は概略)
S.rect(at(30.975, 28.55), at(31.010, 29.10), "S")
S.line([at(30.968, 28.55), at(30.962, 28.75), at(30.958, 28.90), at(30.952, 29.10)], "S", 0)
# カッタラ低地の北の崖(南の端。車両の通れない塩の沼と崖。崖の線は概略)
S.rect(at(30.430, 28.55), at(30.475, 29.10), "X")
S.line([at(30.480, 28.55), at(30.500, 28.70), at(30.495, 28.80), at(30.490, 29.10)], "X", 0)
# 尾根(ほとんど平らな砂漠の中の数メートル〜数十メートルの高み。位置は概略)
S.line([at(30.840, 28.815), P["miteirya"], at(30.828, 28.870)], "H", 0)
S.line([at(30.868, 28.850), P["kidney"]], "H", 0)
S.line([at(30.802, 28.700), at(30.800, 28.800), P["ruweisat"]], "H", 0)
S.mark(P["himeimat"], "H", 1)
S.fill_terrain(seed=1942102301, hill=0.03, forest=0.0, scale_m=4000, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "w_axis": S.snap((0, P["ghazal"][1])),  # 西(枢軸の後ろ。海岸道路)
    "sw_axis": S.snap((0, P["munassib"][1])),  # 南西(南の枢軸の後ろ)
    "e_br": S.snap((S.width, P["alamein"][1])),  # 東(第8軍の後ろ。海岸道路)
    "se_br": S.snap((S.width, P["munassib"][1])),  # 南東(第13軍団の後ろ)
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("w_axis", "ghazal"), ("ghazal", "tel"), ("ghazal", "trig29"), ("tel", "kidney"), ("tel", "miteirya"), ("trig29", "alamein"),
    ("kidney", "alamein"), ("miteirya", "ruweisat"), ("ruweisat", "alamein"), ("alamein", "e_br"), ("ruweisat", "munassib"),
    ("munassib", "himeimat"), ("sw_axis", "munassib"), ("se_br", "munassib"), ("tel", "sw_axis"),
]:
    S.road(a, b)

# 時間:23日 21:00(砲撃の始まりの直前)〜25日 18:00。1ターン1時間で、夜は暗い時間(満月に近かったが、月明かりは表さない)
D = Hourly("1942-10-23", 21, 46)
DARK = D.dark([((1, 21), (2, 5)), ((2, 18), (3, 5))])

# 枢軸は燃料と弾が乏しかった(TODO(要裏取り):各師団の燃料・弾。出典候補 Playfair 4巻)
AX_LOAD = {"fuel": 0.6, "ammo": 0.8}


def br(uid, toe, t, m, nm, form="deployed", **kw):
    return unit(uid, "br", toe, F.along(t, -m), F.facing(t, -m), form, name=nm, **kw)


def ax(uid, toe, t, m, nm, form="deployed", **kw):
    return unit(uid, "ax", toe, F.along(t, m), F.facing(t, m), form, name=nm, **kw)


BR = [
    # ======== 第30軍団(リース)の北:豪第9師団・第51ハイランド師団 ========
    br("br-9au-20", "uk-inf-bde-1942", 0.04, 800, "豪第20旅団(第9師団)", training="veteran"),
    br("br-9au-26", "uk-inf-bde-1942", 0.09, 800, "豪第26旅団(第9師団)", training="veteran"),
    br("br-9au-24", "uk-inf-bde-1942", 0.02, 3000, "豪第24旅団(第9師団。海岸)", training="veteran", entrenchment=1),
    br("br-51-153", "uk-inf-bde-1942", 0.14, 800, "第153旅団(第51ハイランド師団)", training="green"),
    br("br-51-154", "uk-inf-bde-1942", 0.19, 800, "第154旅団(第51ハイランド師団)", training="green"),
    br("br-51-152", "uk-inf-bde-1942", 0.16, 3000, "第152旅団(第51ハイランド師団)", training="green"),
    br("br-xxx-art1", "uk-divarty-25pdr", 0.12, 5000, "第30軍団の北の砲兵(豪第9・第51師団砲兵)"),
    # ======== 第30軍団の南:第2ニュージーランド師団・南ア第1師団・第4インド師団・第23機甲旅団 ========
    br("br-nz-5", "uk-inf-bde-1942", 0.24, 800, "第5ニュージーランド旅団", training="veteran"),
    br("br-nz-6", "uk-inf-bde-1942", 0.28, 800, "第6ニュージーランド旅団", training="veteran"),
    br("br-nz-9ab", "uk-armd-bde-1942", 0.26, 3500, "第9機甲旅団(第2ニュージーランド師団)", "column", training="veteran"),
    br("br-sa-1", "uk-inf-bde-1942", 0.32, 800, "南ア第1旅団(南ア第1師団)", training="regular"),
    br("br-sa-2", "uk-inf-bde-1942", 0.36, 800, "南ア第2旅団(南ア第1師団)", training="regular"),
    br("br-sa-3", "uk-inf-bde-1942", 0.34, 3000, "南ア第3旅団(南ア第1師団)", training="regular", entrenchment=1),
    br("br-4in-5", "uk-inf-bde-1942", 0.44, 800, "第5インド旅団(第4インド師団。ルウェイサト尾根)", training="veteran", entrenchment=2),
    br("br-4in-7", "uk-inf-bde-1942", 0.49, 800, "第7インド旅団(第4インド師団)", training="veteran", entrenchment=2),
    br("br-23ab", "uk-valentine-bn-1942", 0.30, 3500, "第23機甲旅団(ヴァレンタイン。歩兵の支援)", "column", training="regular"),
    br("br-xxx-art2", "uk-divarty-25pdr", 0.30, 5000, "第30軍団の南の砲兵(第2ニュージーランド・南ア第1師団砲兵)"),
    # ======== 第10軍団(ラムズデン):第1・第10機甲師団(回廊の後ろで待つ) ========
    br("br-1ad-2ab", "uk-armd-bde-1942", 0.14, 7000, "第2機甲旅団(第1機甲師団)", "column", training="veteran"),
    br("br-1ad-7mb", "uk-motor-bde-1942", 0.12, 7500, "第7自動車化旅団(第1機甲師団)", "column", training="veteran"),
    br("br-10ad-8ab", "uk-armd-bde-1942", 0.26, 7000, "第8機甲旅団(第10機甲師団)", "column", training="regular"),
    br("br-10ad-24ab", "uk-armd-bde-1942", 0.22, 7500, "第24機甲旅団(第10機甲師団)", "column", training="green"),
    br("br-10ad-133", "uk-motor-bde-1942", 0.28, 7500, "第133自動車化歩兵旅団(第10機甲師団)", "column", training="green"),
    br("br-x-art", "uk-field-regt-25pdr", 0.20, 6500, "第10軍団の野砲連隊"),
    # ======== 第13軍団(ホロックス):第7機甲師団・第44師団・第50師団・自由フランス ========
    br("br-50-69", "uk-inf-bde-1942", 0.58, 800, "第69旅団(第50師団)", training="veteran", entrenchment=2),
    br("br-50-gr", "uk-inf-bde-1942", 0.63, 800, "ギリシア第1旅団(第50師団に付く)", training="green", strength=0.7, entrenchment=2),
    br("br-44-131", "uk-inf-bde-1942", 0.72, 800, "第131旅団(第44師団)", training="regular"),
    br("br-44-132", "uk-inf-bde-1942", 0.77, 800, "第132旅団(第44師団)", training="regular"),
    br("br-7ad-22ab", "uk-armd-bde-1942", 0.80, 3500, "第22機甲旅団(第7機甲師団)", "column", training="veteran"),
    br("br-7ad-4lab", "uk-armd-bde-1942", 0.86, 3000, "第4軽機甲旅団(第7機甲師団)", training="veteran", strength=0.7),
    br("br-ff-1", "uk-inf-bde-1942", 0.93, 800, "自由フランス第1旅団(ケーニグ。ヒメイマトへ)", training="veteran", strength=0.7),
    br("br-xiii-art", "uk-divarty-25pdr", 0.78, 5000, "第13軍団の砲兵(第7機甲・第44・第50師団砲兵)"),
]
units = list(BR)

AX = [
    # ======== 北:第164軽師団とトレント師団(交互に入る。地雷原の中の前哨と主陣地) ========
    ax("de-164-382", "de-ir-1942", 0.05, 2500, "第382歩兵連隊(第164軽師団)", training="veteran", entrenchment=3, **AX_LOAD),
    ax("de-164-433", "de-ir-1942", 0.17, 2500, "第433歩兵連隊(第164軽師団)", training="veteran", entrenchment=3, **AX_LOAD),
    ax("de-164-125", "de-ir-1942", 0.11, 4500, "第125歩兵連隊(第164軽師団)", training="veteran", entrenchment=2, **AX_LOAD),
    ax("it-trento-61", "it-ir-1940", 0.10, 1500, "第61歩兵連隊(トレント師団)", training="regular", entrenchment=3, **AX_LOAD),
    ax("it-trento-62", "it-ir-1940", 0.22, 1500, "第62歩兵連隊(トレント師団)", training="regular", entrenchment=3, **AX_LOAD),
    ax("ax-pak-n", "de-pzjg-abt-1942", 0.14, 4000, "対戦車砲の幕(北。第164軽師団の後ろ)", training="veteran", entrenchment=2, **AX_LOAD),
    ax("ax-art-n", "de-pz-art-regt-1942", 0.12, 8000, "第164軽師団と第104砲兵司令部の砲兵", **AX_LOAD),
    # ======== 北の後ろ:第15装甲師団・リットリオ(混ぜて3つの戦闘団に)と予備の第90軽師団・トリエステ ========
    ax("de-15pz-pz8", "de-pz-regt-1942", 0.18, 8000, "第8戦車連隊(第15装甲師団)", "column", training="veteran", **AX_LOAD),
    ax("de-15pz-115", "de-schuetzen-regt-1942", 0.22, 7000, "第115装甲擲弾兵連隊(第15装甲師団)", training="veteran", **AX_LOAD),
    ax("it-litt-133", "it-m13-bn-1941", 0.14, 8500, "第133戦車連隊(リットリオ)", "column", training="regular", **AX_LOAD),
    ax("it-litt-12", "it-ir-1940", 0.26, 7500, "第12ベルサリエリ連隊(リットリオ)", training="regular", **AX_LOAD),
    unit("de-90l-155", "ax", "de-schuetzen-regt-1942", at(30.912, 28.735), 90, "column", name="第155連隊(第90軽師団。ガザルの近く)", training="veteran", **AX_LOAD),
    unit("de-90l-200", "ax", "de-schuetzen-regt-1942", at(30.895, 28.715), 90, "column", name="第200連隊(第90軽師団)", training="veteran", **AX_LOAD),
    ax("it-trieste", "it-ir-1940", 0.06, 15000, "トリエステ自動車化師団の連隊", "column", training="regular", **AX_LOAD),
    # ======== 中と南の歩兵:ボローニャ・ブレシア・パヴィア・フォルゴーレ・ラムケ旅団 ========
    ax("it-bol-39", "it-ir-1940", 0.38, 1500, "第39歩兵連隊(ボローニャ師団)", training="regular", entrenchment=3, **AX_LOAD),
    ax("it-bol-40", "it-ir-1940", 0.46, 1500, "第40歩兵連隊(ボローニャ師団)", training="regular", entrenchment=3, **AX_LOAD),
    ax("de-ramcke", "de-ir-1942", 0.53, 1500, "ラムケ降下猟兵旅団", training="veteran", entrenchment=3, **AX_LOAD),
    ax("it-bre", "it-ir-1940", 0.60, 1500, "ブレシア師団の連隊", training="regular", entrenchment=3, **AX_LOAD),
    ax("it-pav", "it-ir-1940", 0.68, 1500, "パヴィア師団の連隊", training="regular", entrenchment=3, **AX_LOAD),
    ax("it-fol-186", "it-ir-1940", 0.78, 1500, "第186空挺歩兵連隊(フォルゴーレ師団)", training="veteran", entrenchment=3, **AX_LOAD),
    ax("it-fol-187", "it-ir-1940", 0.88, 1500, "第187空挺歩兵連隊(フォルゴーレ師団。ヒメイマト)", training="veteran", entrenchment=3, **AX_LOAD),
    ax("it-art-s", "it-art-regt-1942", 0.60, 7000, "イタリア第10軍団の砲兵", **AX_LOAD),
    # ======== 南の後ろ:第21装甲師団・アリエテ ========
    ax("de-21pz-pz5", "de-pz-regt-1942", 0.76, 9000, "第5戦車連隊(第21装甲師団)", "column", training="veteran", **AX_LOAD),
    ax("de-21pz-104", "de-schuetzen-regt-1942", 0.72, 8000, "第104装甲擲弾兵連隊(第21装甲師団)", training="veteran", **AX_LOAD),
    ax("it-ari-132", "it-m13-bn-1941", 0.84, 9000, "第132戦車連隊(アリエテ)", "column", training="regular", **AX_LOAD),
    ax("it-ari-8", "it-ir-1940", 0.80, 8000, "第8ベルサリエリ連隊(アリエテ)", training="regular", **AX_LOAD),
    ax("de-art-s", "de-pz-art-regt-1942", 0.78, 10000, "第21装甲師団とアリエテの砲兵", **AX_LOAD),
]
units += AX

reinforcements = [
    # 英:第10軍団の後ろの残り(第1機甲師団の第2の機甲旅団はなかった。ここでは第8軍の予備の野砲連隊のみ)
    reinforcement("br-8a-art", "br", "uk-field-regt-25pdr", EDGES["e_br"], 270, D.turn(2, 8), "第8軍の予備の野砲連隊", training="regular"),
    # 枢軸:ドイツ・アフリカ軍団の砲兵の残り(TODO(要裏取り))
    reinforcement("de-art-r", "ax", "de-pz-art-regt-1942", EDGES["w_axis"], 90, D.turn(2, 10), "アフリカ装甲軍の陸軍砲兵", training="regular", **AX_LOAD),
]


def line_seg(i, side, t0, t1, m, density):
    a, b = F.along(t0, m), F.along(t1, m)
    return L([("id", f"{side}-mines-{i}"), ("side", side), ("kind", "minefield"), ("mines", "mixed"), ("density", density),
              ("from", L([("x", a[0]), ("y", a[1])])), ("to", L([("x", b[0]), ("y", b[1])])), ("known", False)])


# 枢軸の地雷原(悪魔の園):前哨の前の第1の帯と、主陣地の前の第2の帯。帯の深さと密度は概略(TODO(要裏取り):帯の位置・数。出典候補 Playfair 4巻の地図)
MINES = []
for i, (t0, t1) in enumerate([(0.02, 0.12), (0.12, 0.22), (0.22, 0.32), (0.32, 0.45), (0.45, 0.58), (0.58, 0.70), (0.70, 0.82), (0.82, 0.95)]):
    MINES.append(line_seg(f"a{i}", "ax", t0, t1, 600, "light"))
for i, (t0, t1) in enumerate([(0.03, 0.13), (0.13, 0.23), (0.23, 0.33)]):
    MINES.append(line_seg(f"b{i}", "ax", t0, t1, 3500, "light"))

objectives = [
    objective("trig29", "29地点", P["trig29"], 1, "ax", 700),
    objective("kidney", "キドニー尾根", P["kidney"], 2, "ax", 700),
    objective("miteirya", "ミテイリヤ尾根", P["miteirya"], 2, "ax", 800),
    objective("ruweisat", "ルウェイサト尾根", P["ruweisat"], 1, "br", 800),
    objective("munassib", "デイル・エル・ムナシブ", P["munassib"], 1, "ax", 700),
    objective("himeimat", "ヒメイマト", P["himeimat"], 1, "ax", 700),
]
HOLDS = [hold(o["id"], o["weight"]) for o in objectives]
victory = L(
    [
        ("br", side_victory(HOLDS + [enemy_loss(2, 0.3, "ax-loss")], (7, ["hold:miteirya", "hold:kidney", "hold:trig29"]), (4, ["hold:miteirya"]), urgency=1.0)),
        ("ax", side_victory(HOLDS + [enemy_loss(2, 0.2, "br-loss")], (8, ["hold:miteirya", "hold:kidney", "hold:trig29", "hold:himeimat"]), (4, ["hold:miteirya", "hold:kidney"]))),
    ]
)

COMMANDS = [
    ("br-xxx-n", "br", "第30軍団の北(豪第9師団・第51ハイランド師団)", ["br-9au", "br-51"]),
    ("br-xxx-s", "br", "第30軍団の南(第2ニュージーランド・南ア第1・第4インド師団・第23機甲旅団)", ["br-nz", "br-sa", "br-4in", "br-xxx-r"]),
    ("br-x", "br", "第10軍団(第1・第10機甲師団)", ["br-x-k"]),
    ("br-xiii", "br", "第13軍団(第7機甲・第44・第50師団・自由フランス)", ["br-xiii-k"]),
    ("ax-north", "ax", "北の歩兵(第164軽師団・トレント師団)", ["de-164", "it-trento", "ax-n-sup"]),
    ("ax-pz15", "ax", "北の装甲(第15装甲師団・リットリオ)と予備(第90軽師団・トリエステ)", ["de-15pz", "it-litt", "ax-res"]),
    ("ax-south", "ax", "中と南の歩兵(ボローニャ・ブレシア・パヴィア・フォルゴーレ・ラムケ旅団)", ["it-x", "it-xxi-s", "de-ramcke-f"]),
    ("ax-pz21", "ax", "南の装甲(第21装甲師団・アリエテ)", ["de-21pz", "it-ari"]),
]
FORMATIONS = [
    ("br-8a", "第8軍(モントゴメリー)", "br", None, ["br-8a-art"]),
    ("br-xxx-k", "第30軍団(リース)", "br", "br-8a", []),
    ("br-9au", "豪第9師団(モースヘッド)", "br", "br-xxx-k", ["br-9au-20", "br-9au-26", "br-9au-24", "br-xxx-art1"]),
    ("br-51", "第51ハイランド師団(ウィンバリー)", "br", "br-xxx-k", ["br-51-153", "br-51-154", "br-51-152"]),
    ("br-nz", "第2ニュージーランド師団(フライバーグ)", "br", "br-xxx-k", ["br-nz-5", "br-nz-6", "br-nz-9ab", "br-xxx-art2"]),
    ("br-sa", "南ア第1師団(ピーナール)", "br", "br-xxx-k", ["br-sa-1", "br-sa-2", "br-sa-3"]),
    ("br-4in", "第4インド師団(タッカー)", "br", "br-xxx-k", ["br-4in-5", "br-4in-7"]),
    ("br-xxx-r", "第30軍団の直轄(第23機甲旅団)", "br", "br-xxx-k", ["br-23ab"]),
    ("br-x-k", "第10軍団(ラムズデン)", "br", "br-8a", ["br-1ad-2ab", "br-1ad-7mb", "br-10ad-8ab", "br-10ad-24ab", "br-10ad-133", "br-x-art"]),
    ("br-xiii-k", "第13軍団(ホロックス)", "br", "br-8a", ["br-50-69", "br-50-gr", "br-44-131", "br-44-132", "br-7ad-22ab", "br-7ad-4lab", "br-ff-1", "br-xiii-art"]),
    ("ax-pzaa", "ドイツ・イタリア装甲軍(シュトゥンメ。25日からロンメル)", "ax", None, []),
    ("de-164", "第164軽師団", "ax", "ax-pzaa", ["de-164-382", "de-164-433", "de-164-125"]),
    ("it-trento", "トレント師団", "ax", "ax-pzaa", ["it-trento-61", "it-trento-62"]),
    ("ax-n-sup", "北の対戦車砲と砲兵", "ax", "ax-pzaa", ["ax-pak-n", "ax-art-n", "de-art-r"]),
    ("de-15pz", "第15装甲師団", "ax", "ax-pzaa", ["de-15pz-pz8", "de-15pz-115"]),
    ("it-litt", "リットリオ機甲師団", "ax", "ax-pzaa", ["it-litt-133", "it-litt-12"]),
    ("ax-res", "軍の予備(第90軽師団・トリエステ)", "ax", "ax-pzaa", ["de-90l-155", "de-90l-200", "it-trieste"]),
    ("it-x", "イタリア第10軍団(ボローニャ・ブレシア)", "ax", "ax-pzaa", ["it-bol-39", "it-bol-40", "it-bre", "it-art-s"]),
    ("it-xxi-s", "パヴィア・フォルゴーレ師団", "ax", "ax-pzaa", ["it-pav", "it-fol-186", "it-fol-187"]),
    ("de-ramcke-f", "ラムケ降下猟兵旅団", "ax", "ax-pzaa", ["de-ramcke"]),
    ("de-21pz", "第21装甲師団", "ax", "ax-pzaa", ["de-21pz-pz5", "de-21pz-104", "de-art-s"]),
    ("it-ari", "アリエテ機甲師団", "ax", "ax-pzaa", ["it-ari-132", "it-ari-8"]),
]

# 旅団・連隊を駒にした師団には、師団直轄の工兵・捜索・対空を足さない(部隊が増えすぎて1ターンが重くなるため)
__import__("divisional_troops").SKIP["lightfoot-1942-10-23"] = {
    "第9師団", "第51ハイランド師団", "第2ニュージーランド師団", "第1師団", "第4インド師団", "第1機甲師団", "第10機甲師団", "第7機甲師団",
    "第44師団", "第50師団", "第164軽師団", "第15装甲師団", "第21装甲師団", "第90軽師団",
}

scenario = write_scenario(
    OUT,
    sid="lightfoot-1942-10-23",
    name="ライトフット作戦・第二次エル・アラメイン 1942年10月23〜25日(4人用・大地図 v0・概略図)",
    description=(
        "第二次エル・アラメインの戦いの始め。23日の夜、約900門の砲撃の後、第30軍団の4つの歩兵師団が枢軸の地雷原(悪魔の園)に回廊を開き、"
        "第10軍団の2つの機甲師団がミテイリヤ尾根の向こうへ出ようとする。南では第13軍団が牽制する。燃料の乏しい枢軸は、"
        "交互に入れた独伊の歩兵と後ろの2つの装甲師団で尾根を守れるか。50×64km、海岸からカッタラ低地まで。"
        "英連邦・枢軸とも4つの指揮区分で、4人(2対2)・4人で AI と・2人で始めて残りは味方の AI でも遊べる。"
    ),
    notes=(
        "4人用・大地図 v0(ユーザー判断 2026-12)。地名・尾根・地雷原の位置は概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り)。"
        "開戦の砲撃は始めのターンの英の司令部コマンドで撃つ(弾の量は表さない)。夜は暗い時間(満月に近い月明かりは表さない)。勝利条件・指揮ポイント・補給量・航空は仮置き。"
        "根拠は docs/research/lightfoot-1942-10.md。作り直しは tools/scenarios/build_lightfoot_1942_10_23.py。"
    ),
    packs=PACKS,
    sides=[("br", "英連邦軍", "uk"), ("ax", "枢軸軍", "de")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("br", 32), ("ax", 28)]),
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.02), ("minHoursBetweenChanges", 8), ("improveChance", 0.7), ("allowed", ["clear", "overcast"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[
        depot("br-east", "br", "e_br", 1500, 800, 500, 300),
        depot("br-se", "br", "se_br", 600, 300, 200, 100),
        depot("ax-west", "ax", "w_axis", 400, 60, 100, 15),
        depot("ax-sw", "ax", "sw_axis", 300, 40, 80, 10),
    ],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "br",
        "limited",
        "23〜24日の夜、第30軍団はミテイリヤ尾根とキドニー尾根の手前まで地雷原に2本の回廊を開いたが、第10軍団の機甲師団は24〜25日、"
        "回廊の中で地雷と対戦車砲に詰まり、尾根の向こうへは出られなかった。第15装甲師団とリットリオの反撃は砲兵と戦車に撃退された。"
        "南の第13軍団の牽制は第21装甲師団とアリエテを南に留めた。戦いはこの後、豪第9師団の北への攻撃とスーパーチャージ作戦へ続いた。",
    ),
    extra_rules={"obstacles": MINES},
)
del scenario["rules"]["night"]
scenario["rules"]["darkTurns"] = DARK

# 航空司令部(盤の外)。砂漠空軍は枢軸の空軍を数で圧した(TODO(要裏取り):機数・出撃数。出典候補 Playfair 4巻、Shores『Fighters over the Desert』)
add_air_forces(
    scenario,
    [
        (
            "br-daf", "br", "砂漠空軍", 60000,
            [("bb", "軽爆撃機(ボストン・ボルチモア)", "gen_air_attack", 60), ("fb", "戦闘爆撃機(ハリケーン・キティホーク)", "gen_air_fighter_bomber", 72), ("ftr", "戦闘機(スピットファイア・ハリケーン)", "gen_air_fighter", 72)],
            (0.15, 0.3),
            "機数は仮置き。TODO(要裏取り)",
        ),
        (
            "ax-lf", "ax", "アフリカ航空司令部・イタリア第5航空隊", 100000,
            [("stuka", "急降下爆撃機(Ju 87)", "gen_air_attack", 24), ("jg", "戦闘機(Bf 109・MC.202)", "gen_air_fighter", 48)],
            (0.1, 0.3),
            "機数は仮置き。TODO(要裏取り)",
        ),
    ],
)
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 英 {count(scenario['units'], scenario['rules']['reinforcements'], 'br')}・枢軸 {count(scenario['units'], scenario['rules']['reinforcements'], 'ax')})")
