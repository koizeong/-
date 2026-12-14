#!/usr/bin/env python3
"""
コブラ作戦 1944年7月25〜26日 のシナリオファイル(4人用・大地図 v0・概略図)を作る。

    python3 tools/scenarios/build_cobra_1944_07_25.py

出力: data/scenarios/cobra-1944-07-25.json

ユーザー判断(2026-12):1人用・2人用・4人用の作戦を6つずつ。これは4人用(各陣営4つの指揮区分)。

ノルマンディーの生垣の戦いを破った米第1軍の突破。7月25日の昼、サン=ロー〜ペリエの道の南の細長い枠を重爆撃機が絨毯爆撃し、
第7軍団(コリンズ)の第9・第4・第30歩兵師団が枠を越えて南へ攻めた。枠の中の装甲教導師団はほとんど戦えなくなった。
26日から第2・第3機甲師団と第1歩兵師団がマリニー・サン=ジルの道の分かれを抜けて南と南西へ走り、
西の第8軍団もペリエとレセから南へ押して、独第7軍の西の翼は崩れた。

部隊は米の連隊・戦闘コマンドと独の連隊・大隊(国ごとの実数の編制表)。絨毯爆撃は枠の中の独の部隊の始めの戦力・士気で表す。
根拠と残りの裏取りは docs/research/cobra-1944-07.md。前線・町の位置は概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り):
出典候補 Blumenson『Breakout and Pursuit』(米陸軍公刊戦史)、Carafano『After D-Day: Operation Cobra』、Wikipedia『Operation Cobra order of battle』。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, hold, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402
from front import Front  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/cobra-1944-07-25.json"

PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "ww2-1944-us-de", "us", "de"]),
        ("toe", ["ww1-korea-generic", "ww2-1944-us-de", "us", "de"]),
    ]
)

# 60km × 50km(400m のセル 150 × 125)
S = Sketch(origin=(49.100, -1.250), cols=150, rows=125, cell=400)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("stlo", ("サン=ロー", 49.116, -1.090)),
        ("periers", ("ペリエ", 49.187, -1.409)),
        ("lessay", ("レセ", 49.218, -1.532)),
        ("marigny", ("マリニー", 49.100, -1.243)),
        ("stgilles", ("サン=ジル", 49.105, -1.175)),
        ("canisy", ("カニジー", 49.077, -1.175)),
        ("chapelle", ("ラ・シャペル=アン=ジュジェ", 49.128, -1.200)),
        ("coutances", ("クタンス", 49.048, -1.443)),
        ("tessy", ("テシー=シュル=ヴィール", 49.027, -1.065)),
        ("cerisy", ("セリジー=ラ=サル", 49.030, -1.285)),
        ("hebecrevon", ("エベクルヴォン", 49.125, -1.157)),
        ("carentan", ("カランタン(米の後ろ)", 49.303, -1.248)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

# 前線:サン=ロー〜ペリエの道のすぐ北(西のレセから東のサン=ローの東まで)。米は北、独は南
F = Front([at(49.240, -1.600), at(49.205, -1.520), at(49.197, -1.410), at(49.160, -1.290), at(49.142, -1.200), at(49.130, -1.120), at(49.125, -1.040), at(49.110, -0.900)], toward=P["marigny"])

S.terrain("T", "town")
S.terrain("F", "forest")
S.terrain("H", "hill")
S.terrain("R", "river")
# ヴィール川(サン=ローの東を南北に)とセーヴ川・タウト川の湿地(北西。概略)
S.line([at(49.300, -1.100), at(49.200, -1.085), at(49.116, -1.085), at(49.050, -1.070), at(48.900, -1.050)], "R", 0)
S.line([at(49.300, -1.450), at(49.250, -1.420), at(49.215, -1.380)], "R", 0)
for k in P:
    S.mark(P[k], "T", 1 if k in ("stlo", "coutances", "periers", "carentan") else 0)
S.fill_terrain(seed=1944072501, hill=0.08, forest=0.25,  # 生垣(ボカージュ)の畑を森で代える
    scale_m=2500, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "n_edge": S.snap((P["carentan"][0], S.height)),
    "nw_edge": S.snap((S.width // 5, S.height)),
    "ne_edge": S.snap((S.width - 8000, S.height)),
    "s_edge": S.snap((P["canisy"][0], 0)),
    "sw_edge": S.snap((P["coutances"][0], 0)),
    "se_edge": S.snap((P["tessy"][0] + 4000, 0)),
    "e_edge": S.snap((S.width, P["tessy"][1])),
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("n_edge", "carentan"), ("carentan", "periers"), ("carentan", "stlo"), ("nw_edge", "lessay"), ("lessay", "periers"), ("periers", "marigny"),
    ("periers", "coutances"), ("lessay", "coutances"), ("stlo", "hebecrevon"), ("hebecrevon", "stgilles"), ("chapelle", "marigny"), ("chapelle", "hebecrevon"),
    ("marigny", "stgilles"), ("stgilles", "canisy"), ("marigny", "cerisy"), ("cerisy", "coutances"), ("canisy", "s_edge"), ("coutances", "sw_edge"),
    ("stlo", "tessy"), ("tessy", "se_edge"), ("tessy", "e_edge"), ("ne_edge", "stlo"), ("marigny", "coutances"), ("canisy", "tessy"),
]:
    S.road(a, b)

# 時間:25日 09:00〜26日 21:00。昼は 06:00〜21:00、夜は9時間を1ターン(3日にすると AI 同士で米がクタンスまで取りきり一方的だったので、史実のマリニー・サン=ジルの突破までの2日に)
D = Days("1944-07-25", 9, 6, 21, 2)


def us(uid, toe, t, m, nm, form="deployed", **kw):
    return unit(uid, "us", toe, F.along(t, -m), F.facing(t, -m), form, name=nm, **kw)


def de(uid, toe, t, m, nm, **kw):
    return unit(uid, "de", toe, F.along(t, m), F.facing(t, m), name=nm, **kw)


US = []
# ======== 第8軍団(西。ミドルトン):第79・第8・第90・第83歩兵師団 ========
for uid, nm, t in [("us-79-a", "第79歩兵師団の連隊(レセ)", 0.05), ("us-8-a", "第8歩兵師団の連隊", 0.16), ("us-90-a", "第90歩兵師団の連隊(ペリエの北)", 0.26), ("us-83-a", "第83歩兵師団の連隊", 0.34)]:
    US.append(us(uid, "us-ir-1944", t, 500, nm, training="regular", entrenchment=1))
for uid, nm, t in [("us-79-b", "第79歩兵師団の連隊(第2)", 0.07), ("us-8-b", "第8歩兵師団の連隊(第2)", 0.18), ("us-90-b", "第90歩兵師団の連隊(第2)", 0.28), ("us-83-b", "第83歩兵師団の連隊(第2)", 0.36)]:
    US.append(us(uid, "us-ir-1944", t, 2500, nm, "column", training="regular"))
US += [us("us-viii-art", "us-fa-bn-155", 0.18, 4500, "第8軍団の砲兵大隊(まとめ)"), us("us-viii-art2", "us-fa-bn-155", 0.3, 5000, "第8軍団の155mm 砲兵大隊")]
# ======== 第7軍団(コリンズ)の歩兵:第9・第4・第30歩兵師団(枠の北) ========
for uid, nm, t in [("us-9-a", "第9歩兵師団 第47歩兵連隊", 0.44), ("us-9-b", "第9歩兵師団 第60歩兵連隊", 0.47), ("us-4-a", "第4歩兵師団 第8歩兵連隊", 0.52),
                   ("us-30-a", "第30歩兵師団 第117歩兵連隊", 0.57), ("us-30-b", "第30歩兵師団 第120歩兵連隊", 0.60)]:
    US.append(us(uid, "us-ir-1944", t, 1300, nm, training="veteran"))
US += [
    us("us-vii-art1", "us-fa-bn-155", 0.47, 4500, "第9歩兵師団の砲兵大隊"),
    us("us-vii-art2", "us-fa-bn-155", 0.57, 4500, "第30歩兵師団の砲兵大隊"),
    us("us-vii-art3", "us-fa-bn-155", 0.52, 5500, "第7軍団の155mm 砲兵大隊"),
]
# ======== 第7軍団の突破の部隊:第2・第3機甲師団・第1歩兵師団(後ろで待つ) ========
for uid, toe, nm, t in [
    ("us-2ad-a", "us-cc-1944", "第2機甲師団 A 戦闘コマンド", 0.58), ("us-2ad-b", "us-cc-1944", "第2機甲師団 B 戦闘コマンド", 0.6),
    ("us-3ad-a", "us-cc-1944", "第3機甲師団 A 戦闘コマンド", 0.48), ("us-3ad-b", "us-cc-1944", "第3機甲師団 B 戦闘コマンド", 0.5),
    ("us-1-a", "us-ir-1944", "第1歩兵師団 第18歩兵連隊", 0.46), ("us-1-b", "us-ir-1944", "第1歩兵師団 第16歩兵連隊", 0.5),
]:
    US.append(us(uid, toe, t, 5000, nm, "column", training="veteran"))
US.append(us("us-vii-art4", "us-armd-divarty-1944", 0.54, 6000, "機甲師団の砲兵"))
# ======== 第19軍団(東。サン=ローとヴィール川):第35・第29・第28歩兵師団 ========
for uid, nm, t in [("us-35-a", "第35歩兵師団の連隊(サン=ローの東)", 0.70), ("us-29-a", "第29歩兵師団の連隊", 0.80), ("us-28-a", "第28歩兵師団の連隊", 0.90)]:
    US.append(us(uid, "us-ir-1944", t, 500, nm, training="regular", entrenchment=1))
for uid, nm, t in [("us-35-b", "第35歩兵師団の連隊(第2)", 0.72), ("us-29-b", "第29歩兵師団の連隊(第2)", 0.82)]:
    US.append(us(uid, "us-ir-1944", t, 2500, nm, "column", training="regular"))
US.append(us("us-xix-art", "us-fa-bn-155", 0.8, 4500, "第19軍団の砲兵大隊(まとめ)"))
units = list(US)

DE = []
# ======== 第84軍団(西。フォン・ヒョルティッツ):第243・第91・第77師団の残り、第17SS装甲擲弾兵師団、第2SS装甲師団 ========
for uid, toe, nm, t, m, st in [
    ("de-243", "de-gr-1944", "第243歩兵師団の残り(レセ)", 0.05, 500, 0.5), ("de-91", "de-gr-1944", "第91空輸師団の残り", 0.13, 500, 0.5),
    ("de-77", "de-gr-1944", "第77歩兵師団の残り", 0.20, 600, 0.45), ("de-17ss-a", "de-pzgr-regt-1944", "第17SS装甲擲弾兵師団 第37連隊", 0.27, 600, 0.6),
    ("de-17ss-b", "de-pzgr-regt-1944", "第17SS装甲擲弾兵師団 第38連隊", 0.33, 600, 0.6), ("de-2ss-gr", "de-pzgr-regt-1944", "第2SS装甲師団 デア・フューラー連隊", 0.38, 1200, 0.65),
]:
    DE.append(de(uid, toe, t, m, nm, training="veteran" if "ss" in uid else "regular", strength=st, entrenchment=3))
DE += [
    de("de-2ss-pz", "de-pz-regt-1944", 0.32, 3500, "第2SS装甲師団 第2SS戦車連隊(ダス・ライヒ)", training="veteran", strength=0.65),
    de("de-17ss-stug", "de-stug-brigade-1944", 0.25, 2500, "第17SS突撃砲大隊", training="veteran", strength=0.5),
    de("de-84-art", "de-art-regt-1944", 0.2, 5000, "第84軍団の砲兵", strength=0.6),
]
# ======== 枠の中:装甲教導師団(バイエルライン)と第5降下猟兵師団の一部。絨毯爆撃で戦力・士気が落ちた ========
DE += [
    de("de-lehr-a", "de-pzgr-regt-1944", 0.47, 800, "装甲教導師団 第901装甲擲弾兵連隊(爆撃の枠の中)", training="veteran", strength=0.4, morale=0.5, entrenchment=2),
    de("de-lehr-b", "de-pzgr-regt-1944", 0.53, 800, "装甲教導師団 第902装甲擲弾兵連隊(爆撃の枠の中)", training="veteran", strength=0.4, morale=0.5, entrenchment=2),
    de("de-lehr-pz", "de-pz-lehr-130-1944", 0.5, 2500, "装甲教導師団 第130戦車連隊", training="veteran", strength=0.4, morale=0.5),
    de("de-5fj-a", "de-fjr-1944", 0.42, 800, "第5降下猟兵師団 第14降下猟兵連隊(装甲教導に付く)", training="green", strength=0.45, morale=0.5, entrenchment=2),
    de("de-275", "de-gr-1944", 0.5, 5000, "第275歩兵師団(軍の予備。装甲教導の後ろ)", training="regular", strength=0.5),
    de("de-lehr-art", "de-art-regt-1944", 0.5, 4500, "装甲教導師団の砲兵", strength=0.4, morale=0.5),
]
# ======== 第2降下猟兵軍団(東。マインドル):第352師団の残り・第3降下猟兵師団 ========
DE += [
    de("de-352", "de-gr-1944", 0.64, 600, "第352歩兵師団の残り(ヴィール川の西)", training="regular", strength=0.35, entrenchment=3),
    de("de-353", "de-gr-1944", 0.58, 1500, "第353歩兵師団の戦闘団", training="regular", strength=0.45, entrenchment=1),
    de("de-3fj-a", "de-fjr-1944", 0.74, 500, "第3降下猟兵師団 第5降下猟兵連隊", training="veteran", strength=0.6, entrenchment=3),
    de("de-3fj-b", "de-fjr-1944", 0.82, 500, "第3降下猟兵師団 第9降下猟兵連隊", training="veteran", strength=0.6, entrenchment=3),
    de("de-3fj-c", "de-fjr-1944", 0.9, 500, "第3降下猟兵師団 第8降下猟兵連隊", training="veteran", strength=0.6, entrenchment=3),
    de("de-2fj-art", "de-art-regt-1944", 0.8, 5000, "第2降下猟兵軍団の砲兵", strength=0.6),
]
units += DE

reinforcements = [
    # 独:26日に東から第2装甲師団(TODO(要裏取り):着いた時刻と位置。第116装甲師団は27日以降なので入れない)
    reinforcement("de-2pz-pz", "de", "de-pz-regt-1944", EDGES["e_edge"], 270, D.turn(2, 10), "第2装甲師団 第3戦車連隊", training="veteran", strength=0.6),
    reinforcement("de-2pz-gr", "de", "de-pzgr-regt-1944", EDGES["se_edge"], 300, D.turn(2, 12), "第2装甲師団 第304装甲擲弾兵連隊", training="veteran", strength=0.6),
    reinforcement("de-353-b", "de", "de-gr-1944", EDGES["sw_edge"], 30, D.turn(1, 18), "第353歩兵師団の残り", training="regular", strength=0.4),
    reinforcement("us-4-b", "us", "us-ir-1944", EDGES["n_edge"], 180, D.turn(1, 15), "第4歩兵師団 第22歩兵連隊", training="veteran"),
]

objectives = [
    objective("marigny", "マリニー", P["marigny"], 2, "de", 800),
    objective("stgilles", "サン=ジル", P["stgilles"], 2, "de", 800),
    objective("canisy", "カニジー", P["canisy"], 1, "de", 700),
    objective("chapelle", "ラ・シャペル=アン=ジュジェ", P["chapelle"], 1, "de", 700),
    objective("periers", "ペリエ", P["periers"], 1, "de", 800),
    objective("coutances", "クタンス", P["coutances"], 2, "de", 900),
    objective("stlo", "サン=ロー", P["stlo"], 1, "us", 900),
]
HOLDS = [hold(o["id"], o["weight"]) for o in objectives]
victory = L(
    [
        ("us", side_victory(HOLDS + [enemy_loss(2, 0.4, "de-loss")], (11, ["hold:marigny", "hold:stgilles", "hold:canisy", "hold:periers", "hold:coutances"]), (5, ["hold:marigny", "hold:stgilles"]), urgency=1.0)),
        ("de", side_victory(HOLDS + [enemy_loss(2, 0.25, "us-loss")], (8, ["hold:marigny", "hold:stgilles", "hold:coutances"]), (4, ["hold:coutances"]))),
    ]
)

COMMANDS = [
    ("us-viii", "us", "第8軍団(西。ペリエ・レセからクタンスへ)", ["us-viii-k"]),
    ("us-vii-inf", "us", "第7軍団の歩兵(第9・第4・第30歩兵師団。枠を越える)", ["us-9", "us-4", "us-30", "us-vii-arty"]),
    ("us-vii-arm", "us", "第7軍団の突破の部隊(第2・第3機甲師団・第1歩兵師団)", ["us-2ad", "us-3ad", "us-1"]),
    ("us-xix", "us", "第19軍団(東。サン=ローとヴィール川)", ["us-xix-k"]),
    ("de-84w", "de", "第84軍団の西(第243・第91・第77師団・第17SS装甲擲弾兵師団)", ["de-84"]),
    ("de-2ss", "de", "第2SS装甲師団と第353歩兵師団", ["de-2ssd", "de-353d"]),
    ("de-lehr", "de", "装甲教導師団と第5降下猟兵師団・第275歩兵師団(爆撃の枠)", ["de-lehrd", "de-275d"]),
    ("de-2fj", "de", "第2降下猟兵軍団と東から来る第2装甲師団", ["de-2fjk", "de-pzres"]),
]
FORMATIONS = [
    ("us-1a", "米第1軍(ブラッドレー)", "us", None, []),
    ("us-viii-k", "第8軍団(ミドルトン)", "us", "us-1a", ["us-79-a", "us-79-b", "us-8-a", "us-8-b", "us-90-a", "us-90-b", "us-83-a", "us-83-b", "us-viii-art", "us-viii-art2"]),
    ("us-vii-k", "第7軍団(コリンズ)", "us", "us-1a", []),
    ("us-9", "第9歩兵師団", "us", "us-vii-k", ["us-9-a", "us-9-b"]),
    ("us-4", "第4歩兵師団", "us", "us-vii-k", ["us-4-a", "us-4-b"]),
    ("us-30", "第30歩兵師団", "us", "us-vii-k", ["us-30-a", "us-30-b"]),
    ("us-vii-arty", "第7軍団の砲兵", "us", "us-vii-k", ["us-vii-art1", "us-vii-art2", "us-vii-art3", "us-vii-art4"]),
    ("us-2ad", "第2機甲師団", "us", "us-vii-k", ["us-2ad-a", "us-2ad-b"]),
    ("us-3ad", "第3機甲師団", "us", "us-vii-k", ["us-3ad-a", "us-3ad-b"]),
    ("us-1", "第1歩兵師団", "us", "us-vii-k", ["us-1-a", "us-1-b"]),
    ("us-xix-k", "第19軍団(コーレット)", "us", "us-1a", ["us-35-a", "us-35-b", "us-29-a", "us-29-b", "us-28-a", "us-xix-art"]),
    ("de-7a", "独第7軍(ハウサー)", "de", None, []),
    ("de-84", "第84軍団(フォン・ヒョルティッツ)", "de", "de-7a", ["de-243", "de-91", "de-77", "de-17ss-a", "de-17ss-b", "de-17ss-stug", "de-84-art"]),
    ("de-2ssd", "第2SS装甲師団(ダス・ライヒ)", "de", "de-7a", ["de-2ss-gr", "de-2ss-pz"]),
    ("de-353d", "第353歩兵師団", "de", "de-7a", ["de-353", "de-353-b"]),
    ("de-lehrd", "装甲教導師団(バイエルライン)", "de", "de-7a", ["de-lehr-a", "de-lehr-b", "de-lehr-pz", "de-lehr-art", "de-5fj-a"]),
    ("de-275d", "第275歩兵師団", "de", "de-7a", ["de-275"]),
    ("de-2fjk", "第2降下猟兵軍団(マインドル)", "de", "de-7a", ["de-352", "de-3fj-a", "de-3fj-b", "de-3fj-c", "de-2fj-art"]),
    ("de-pzres", "東から来る第2装甲師団", "de", "de-7a", ["de-2pz-pz", "de-2pz-gr"]),
]

# 師団直轄の部隊は足さない(足すと部隊が147になり1ターン4秒近くかかった。どの師団も連隊の駒で表す)
_dt = __import__("divisional_troops")
_dt.SKIP["cobra-1944-07-25"] = {_dt.division_of(u["name"]) for u in units + reinforcements} - {None}

scenario = write_scenario(
    OUT,
    sid="cobra-1944-07-25",
    name="コブラ作戦 1944年7月25〜26日(4人用・大地図 v0・概略図)",
    description=(
        "ノルマンディーの生垣の戦いを破る米第1軍の突破。サン=ロー〜ペリエの道の南を重爆撃機が絨毯爆撃し、第7軍団の歩兵が枠を越え、"
        "2つの機甲師団がマリニーとサン=ジルの道の分かれを抜けて南と南西へ走る。崩れかけの独第7軍は穴をふさぎ、クタンスへの道を守れるか。"
        "60×50km、2日。米・独とも4つの指揮区分で、4人(2対2)・4人で AI と・2人で始めて残りは味方の AI でも遊べる。"
    ),
    notes=(
        "4人用・大地図 v0(ユーザー判断 2026-12)。前線・町・川の位置は概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り)。"
        "絨毯爆撃は枠の中の装甲教導師団と第5降下猟兵師団の始めの戦力・士気で表す(味方の米への誤爆は表さない)。勝利条件・指揮ポイント・補給量・航空は仮置き。"
        "根拠は docs/research/cobra-1944-07.md。作り直しは tools/scenarios/build_cobra_1944_07_25.py。"
    ),
    packs=PACKS,
    sides=[("us", "米軍", "us"), ("de", "ドイツ軍", "de")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("us", 30), ("de", 24)]),
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.04), ("minHoursBetweenChanges", 6), ("improveChance", 0.6), ("allowed", ["clear", "overcast", "rain"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[depot("us-north", "us", "n_edge", 1500, 600, 500, 200), depot("us-nw", "us", "nw_edge", 600, 250, 200, 80), depot("de-south", "de", "s_edge", 400, 100, 120, 30), depot("de-se", "de", "se_edge", 400, 100, 120, 30)],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "us",
        "limited",
        "25日の絨毯爆撃(一部は米の味方に落ちた)の後、第7軍団の歩兵は枠を越えたが初日の前進は数キロにとどまった。26日に第1歩兵師団と機甲師団が入り、"
        "サン=ジルを抜けてマリニーに迫った。装甲教導師団はほとんど戦えなくなり、27日からは機甲師団が南と南西へ走って、28日には第8軍団がクタンスに入った"
        "(この作戦は26日の夜まで)。",
    ),
)
add_air_forces(
    scenario,
    [
        ("us-9af", "us", "米第9空軍(第9戦術航空軍団)", 150000, [("fb", "P-47 戦闘爆撃機", "gen_air_fighter_bomber", 20), ("fi", "P-51・P-38", "gen_air_fighter", 48)], (0.4, 0.6), "機数・出撃数は TODO(要裏取り)。重爆撃機の絨毯爆撃は始めの状態で表す"),
        ("de-3lf", "de", "第3航空艦隊", 250000, [("fi", "Bf 109・Fw 190", "gen_air_fighter", 24)], (0.1, 0.3), "仮置き"),
    ],
)
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 米 {count(scenario['units'], scenario['rules']['reinforcements'], 'us')}・独 {count(scenario['units'], scenario['rules']['reinforcements'], 'de')})")
