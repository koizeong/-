#!/usr/bin/env python3
"""
ボブルイスク攻勢 1944年6月24〜26日 のシナリオファイル(4人用・大地図 v0・概略図)を作る。

    python3 tools/scenarios/build_bobruisk_1944_06_24.py

出力: data/scenarios/bobruisk-1944-06-24.json

ユーザー判断(2026-12):1人用・2人用・4人用の作戦を6つずつ。これは4人用(各陣営4つの指揮区分)。

バグラチオン作戦の南の翼。ロコソフスキーの第1白ロシア方面軍は独第9軍を2か所で破り、ベレジナ川のほとりの要塞の町ボブルイスクを囲もうとした。
北ではロガチョフの西から第3軍(と第9戦車軍団)が、南ではパリチの近くのベレジナ川の西岸から第65軍(と第1親衛戦車軍団)が攻めた。
独第9軍のヨルダンはただ1つの予備、弱った第20装甲師団を差し向けたが、第35軍団はベレジナ川に追い詰められ、
27日には第35軍団と第41装甲軍団がボブルイスクの東で包囲された。

ソ連の師団・旅団は国ごとの実数の編制表(狙撃兵師団は1944年の狙撃兵連隊の編制表を1師団の駒に)、独は連隊。
師団の番号は確かめていないので「第3軍の狙撃兵師団(1)」のように書く。根拠と残りの裏取りは docs/research/bobruisk-1944-06.md。
前線・川・町の位置は概略、部隊の顔ぶれ・位置・戦力・時刻の多くは TODO(要裏取り):
出典候補 Glantz & Orenstein『Belorussia 1944: The Soviet General Staff Study』、Zaloga『Bagration 1944』、Niepold『Battle for White Russia』。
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
OUT = ROOT / "data/scenarios/bobruisk-1944-06-24.json"

PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "ww2-1944-us-de", "de", "su"]),
        ("toe", ["ww1-korea-generic", "ww2-1944-us-de", "de", "su"]),
    ]
)

# 64km × 64km(400m のセル 160 × 160)
S = Sketch(origin=(52.975, 29.600), cols=160, rows=160, cell=400)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("bobruisk", ("ボブルイスク(要塞の町)", 53.140, 29.220)),
        ("titovka", ("ティトフカ(ベレジナ川の東岸の橋)", 53.135, 29.255)),
        ("parichi", ("パリチ", 52.800, 29.420)),
        ("rogachev", ("ロガチョフ(ソ連の後ろ)", 53.090, 30.050)),
        ("zhlobin", ("ジュロビン", 52.890, 30.020)),
        ("kirovsk", ("キロフスク(北)", 53.240, 29.480)),
        ("ozarichi", ("オザリチ(南)", 52.770, 29.280)),
        ("glusha", ("グルシャ(西)", 53.090, 28.880)),
        ("staryedorogi", ("スタルィエ・ダロギへの道(北西)", 53.240, 29.000)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

# 前線:北のドルト川の西(ロガチョフの西)から南へ、ジュロビンの西を回って、パリチの南のベレジナ川の西岸の橋頭堡まで。ソ連は東と南、独は内側
F = Front(
    [at(53.250, 29.930), at(53.120, 29.920), at(53.000, 29.900), at(52.900, 29.860), at(52.840, 29.650), at(52.760, 29.450), at(52.740, 29.250), at(52.760, 29.050)],
    toward=P["bobruisk"],
)

S.terrain("T", "town")
S.terrain("F", "forest")
S.terrain("R", "river")
S.terrain("W", "large_river")
S.terrain("M", "tidal_flat")  # 沼地(揚陸能力のない部隊には遅い)の代わりは置かない。下の fill の森で表す
# ベレジナ川(北のキロフスクの西から南へボブルイスク、パリチ、南東へ)。ドルト川(北東)
S.line([at(53.330, 29.150), at(53.200, 29.190), at(53.140, 29.240), at(53.000, 29.330), at(52.880, 29.390), at(52.800, 29.430), at(52.720, 29.520)], "W", 0)
S.line([at(53.330, 29.950), at(53.200, 29.980), at(53.090, 30.020)], "R", 0)
for k in ("bobruisk", "parichi", "rogachev", "zhlobin", "kirovsk", "ozarichi", "glusha", "titovka"):
    S.mark(P[k], "T", 2 if k == "bobruisk" else 0)
S.fill_terrain(seed=1944062401, hill=0.02, forest=0.3, scale_m=3000, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "e_edge": S.snap((S.width, P["rogachev"][1])),
    "se_edge": S.snap((S.width, P["zhlobin"][1])),
    "s_edge": S.snap((P["ozarichi"][0], 0)),
    "sw_edge": S.snap((0, 3000)),
    "w_edge": S.snap((0, P["glusha"][1])),
    "nw_edge": S.snap((P["staryedorogi"][0], S.height)),
    "n_edge": S.snap((P["kirovsk"][0], S.height)),
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("e_edge", "rogachev"), ("rogachev", "titovka"), ("titovka", "bobruisk"), ("bobruisk", "glusha"), ("glusha", "w_edge"), ("bobruisk", "staryedorogi"),
    ("staryedorogi", "nw_edge"), ("bobruisk", "kirovsk"), ("kirovsk", "n_edge"), ("se_edge", "zhlobin"), ("zhlobin", "titovka"), ("zhlobin", "parichi"),
    ("parichi", "bobruisk"), ("parichi", "ozarichi"), ("ozarichi", "s_edge"), ("ozarichi", "sw_edge"), ("ozarichi", "glusha"), ("rogachev", "kirovsk"),
]:
    S.road(a, b)

# 時間:24日 05:00〜26日 22:00。昼は 04:00〜22:00(夏至のころ)、夜は6時間を1ターン
D = Days("1944-06-24", 5, 4, 22, 3)


def su(uid, toe, t, m, nm, form="deployed", **kw):
    return unit(uid, "su", toe, F.along(t, -m), F.facing(t, -m), form, name=nm, **kw)


def de(uid, toe, t, m, nm, **kw):
    return unit(uid, "de", toe, F.along(t, m), F.facing(t, m), name=nm, **kw)


SU = []
# ======== 第3軍(ゴルバトフ。北)と第9戦車軍団 ========
for k, t in enumerate((0.04, 0.09, 0.14, 0.19, 0.24)):
    SU.append(su(f"su-3a-{k + 1}", "su-rifle-regt-1944", t, 500, f"第3軍の狙撃兵師団({k + 1})", training="regular", strength=0.8))
SU += [su(f"su-3a-r{k + 1}", "su-rifle-regt-1944", t, 2500, f"第3軍の狙撃兵師団(第2梯団 {k + 1})", "column", training="regular", strength=0.8) for k, t in enumerate((0.08, 0.18))]
SU += [su(f"su-9tk-{k + 1}", "su-tank-bde-1944", t, 4000, f"第9戦車軍団の戦車旅団({k + 1})", "column", training="regular") for k, t in enumerate((0.1, 0.13, 0.16))]
SU += [su(f"su-3a-art{k + 1}", "su-art-bn-m30", t, 3500, f"第3軍の砲兵({k + 1})") for k, t in enumerate((0.08, 0.16))]
# ======== 第48軍(ロマネンコ。真ん中のジュロビンの西) ========
for k, t in enumerate((0.3, 0.36, 0.42)):
    SU.append(su(f"su-48a-{k + 1}", "su-rifle-regt-1944", t, 500, f"第48軍の狙撃兵師団({k + 1})", training="regular", strength=0.75))
SU += [su("su-48a-r1", "su-rifle-regt-1944", 0.36, 2500, "第48軍の狙撃兵師団(第2梯団)", "column", training="regular", strength=0.75), su("su-48a-art", "su-art-bn-m30", 0.36, 3500, "第48軍の砲兵")]
SU += [su("su-48a-sp", "su-sp-regt-su76", 0.33, 2000, "第48軍の自走砲連隊(SU-76)", training="regular")]
# ======== 第65軍(バトフ。南のベレジナ川の西岸)と第1親衛戦車軍団 ========
for k, t in enumerate((0.62, 0.68, 0.74, 0.8, 0.86)):
    SU.append(su(f"su-65a-{k + 1}", "su-rifle-regt-1944", t, 500, f"第65軍の狙撃兵師団({k + 1})", training="regular", strength=0.85))
SU += [su(f"su-65a-r{k + 1}", "su-rifle-regt-1944", t, 2500, f"第65軍の狙撃兵師団(第2梯団 {k + 1})", "column", training="regular", strength=0.85) for k, t in enumerate((0.7, 0.8))]
SU += [su(f"su-1gtk-{k + 1}", "su-tank-bde-1944", t, 4000, f"第1親衛戦車軍団の戦車旅団({k + 1})", "column", training="veteran") for k, t in enumerate((0.7, 0.74, 0.78))]
SU += [su(f"su-65a-art{k + 1}", "su-art-bn-m30", t, 3500, f"第65軍の砲兵({k + 1})") for k, t in enumerate((0.7, 0.8))]
units = list(SU)

DE = []
# ======== 第35軍団(フォン・ルッツォウ。東):5つの歩兵師団を連隊2つずつ(TODO(要裏取り):第134・第296・第6・第383・第45歩兵師団と受け持ち) ========
for k, t in enumerate((0.03, 0.09, 0.15, 0.21, 0.27, 0.33, 0.39, 0.45)):
    DE.append(de(f"de-35k-{k + 1}", "de-gr-1944", t, 600, f"第35軍団の歩兵連隊({k + 1})", training="regular", strength=0.6, entrenchment=3))
DE += [
    de("de-35k-stug", "de-stug-brigade-1944", 0.15, 3000, "第35軍団の突撃砲旅団", training="veteran", strength=0.6),
    de("de-35k-art1", "de-art-regt-1944", 0.1, 5000, "第35軍団の砲兵(北)", strength=0.6),
    de("de-35k-art2", "de-art-regt-1944", 0.35, 5000, "第35軍団の砲兵(南)", strength=0.6),
]
# ======== 第41装甲軍団(ホフマイスター。南):3つの歩兵師団(TODO(要裏取り):第36・第35・第129歩兵師団) ========
for k, t in enumerate((0.55, 0.62, 0.69, 0.76, 0.83, 0.9)):
    DE.append(de(f"de-41k-{k + 1}", "de-gr-1944", t, 600, f"第41装甲軍団の歩兵連隊({k + 1})", training="regular", strength=0.6, entrenchment=3))
DE += [
    de("de-41k-art1", "de-art-regt-1944", 0.65, 5000, "第41装甲軍団の砲兵(東)", strength=0.6),
    de("de-41k-art2", "de-art-regt-1944", 0.85, 5000, "第41装甲軍団の砲兵(西)", strength=0.6),
    de("de-41k-pak", "de-pak-abt-1944", 0.72, 2500, "軍の対戦車大隊", strength=0.6),
]
# ======== 第9軍の予備:第20装甲師団(弱った)・ボブルイスクの守備隊 ========
DE += [
    unit("de-20pz-pz", "de", "de-pz4-abt-1944", at(53.050, 29.450), 90, "column", name="第20装甲師団の戦車大隊(弱った)", training="veteran", strength=0.6),
    unit("de-20pz-gr1", "de", "de-pzgr-regt-1944", at(53.060, 29.430), 90, "column", name="第20装甲師団の装甲擲弾兵連隊(1)", training="veteran", strength=0.55),
    unit("de-20pz-gr2", "de", "de-pzgr-regt-1944", at(53.040, 29.470), 90, "column", name="第20装甲師団の装甲擲弾兵連隊(2)", training="veteran", strength=0.55),
    unit("de-bob", "de", "de-gr-1944", P["bobruisk"], 90, name="ボブルイスクの守備隊(要塞司令官)", training="green", strength=0.6, entrenchment=3),
    unit("de-9a-art", "de", "de-art-regt-1944", at(53.110, 29.300), 90, name="第9軍の砲兵(ボブルイスクの東)", strength=0.6),
]
units += DE

reinforcements = [
    reinforcement("su-1mc", "su", "su-tank-bde-1944", EDGES["se_edge"], 270, D.turn(2, 8), "第1機械化軍団の旅団(第48軍の後ろから)", training="regular"),
    reinforcement("su-1mc-b", "su", "su-rifle-regt-1944", EDGES["se_edge"], 270, D.turn(2, 9), "第1機械化軍団の機械化旅団", training="regular"),
    reinforcement("su-105rc", "su", "su-rifle-regt-1944", EDGES["s_edge"], 0, D.turn(2, 6), "第65軍の第105狙撃兵軍団の師団", training="regular", strength=0.85),
    reinforcement("su-3a-r3", "su", "su-rifle-regt-1944", EDGES["e_edge"], 270, D.turn(2, 6), "第3軍の狙撃兵師団(予備)", training="regular", strength=0.8),
    reinforcement("de-12pz", "de", "de-pz4-abt-1944", EDGES["nw_edge"], 135, D.turn(3, 10), "第12装甲師団の先頭(北西から。TODO(要裏取り):着いた時刻)", training="veteran", strength=0.6),
    reinforcement("de-12pz-gr", "de", "de-pzgr-regt-1944", EDGES["nw_edge"], 135, D.turn(3, 12), "第12装甲師団の装甲擲弾兵連隊", training="veteran", strength=0.6),
]

objectives = [
    objective("bobruisk", "ボブルイスク", P["bobruisk"], 3, "de", 1200),
    objective("titovka", "ティトフカの橋", P["titovka"], 2, "de", 800),
    objective("parichi", "パリチ", P["parichi"], 2, "de", 900),
    objective("glusha", "グルシャへの道(西)", P["glusha"], 1, "de", 1000),
    objective("kirovsk", "キロフスク(北)", P["kirovsk"], 1, "de", 1000),
]
HOLDS = [hold(o["id"], o["weight"]) for o in objectives]
victory = L(
    [
        ("su", side_victory(HOLDS + [enemy_loss(2, 0.45, "de-loss")], (8, ["hold:bobruisk", "hold:titovka", "hold:parichi"]), (4, ["hold:parichi", "hold:titovka"]), urgency=1.0)),
        ("de", side_victory(HOLDS + [enemy_loss(2, 0.25, "su-loss")], (8, ["hold:bobruisk", "hold:titovka", "hold:parichi"]), (4, ["hold:bobruisk"]))),
    ]
)

COMMANDS = [
    ("su-3a", "su", "第3軍(北。ロガチョフの西からボブルイスクの東へ)", ["su-3ak"]),
    ("su-9tk", "su", "第9戦車軍団と第48軍(北の突破と真ん中)", ["su-9tkk", "su-48ak"]),
    ("su-65a", "su", "第65軍(南。ベレジナ川の西岸からボブルイスクへ)", ["su-65ak"]),
    ("su-1gtk", "su", "第1親衛戦車軍団と第1機械化軍団", ["su-1gtkk", "su-1mck"]),
    ("de-35n", "de", "第35軍団の北半分", ["de-35kn"]),
    ("de-35s", "de", "第35軍団の南半分と軍の砲兵", ["de-35ks", "de-9aart"]),
    ("de-41", "de", "第41装甲軍団", ["de-41kk"]),
    ("de-res", "de", "第20装甲師団・ボブルイスクの守備隊・第12装甲師団", ["de-20pzd", "de-bobf", "de-12pzd"]),
]
FORMATIONS = [
    ("su-1bf", "第1白ロシア方面軍(ロコソフスキー)", "su", None, []),
    ("su-3ak", "第3軍(ゴルバトフ)", "su", "su-1bf", [u["id"] for u in SU if u["id"].startswith("su-3a-")] + ["su-3a-r3"]),
    ("su-9tkk", "第9戦車軍団", "su", "su-1bf", ["su-9tk-1", "su-9tk-2", "su-9tk-3"]),
    ("su-48ak", "第48軍(ロマネンコ)", "su", "su-1bf", [u["id"] for u in SU if u["id"].startswith("su-48a")]),
    ("su-65ak", "第65軍(バトフ)", "su", "su-1bf", [u["id"] for u in SU if u["id"].startswith("su-65a")] + ["su-105rc"]),
    ("su-1gtkk", "第1親衛戦車軍団(パノフ)", "su", "su-1bf", ["su-1gtk-1", "su-1gtk-2", "su-1gtk-3"]),
    ("su-1mck", "第1機械化軍団", "su", "su-1bf", ["su-1mc", "su-1mc-b"]),
    ("de-9a", "独第9軍(ヨルダン)", "de", None, []),
    ("de-35kn", "第35軍団の北半分", "de", "de-9a", ["de-35k-1", "de-35k-2", "de-35k-3", "de-35k-4", "de-35k-stug", "de-35k-art1"]),
    ("de-35ks", "第35軍団の南半分", "de", "de-9a", ["de-35k-5", "de-35k-6", "de-35k-7", "de-35k-8", "de-35k-art2"]),
    ("de-9aart", "第9軍の砲兵", "de", "de-9a", ["de-9a-art"]),
    ("de-41kk", "第41装甲軍団(ホフマイスター)", "de", "de-9a", [u["id"] for u in DE if u["id"].startswith("de-41k")]),
    ("de-20pzd", "第20装甲師団", "de", "de-9a", ["de-20pz-pz", "de-20pz-gr1", "de-20pz-gr2"]),
    ("de-bobf", "ボブルイスクの守備隊", "de", "de-9a", ["de-bob"]),
    ("de-12pzd", "第12装甲師団", "de", "de-9a", ["de-12pz", "de-12pz-gr"]),
]
__import__("divisional_troops").SKIP["bobruisk-1944-06-24"] = {"第20装甲師団", "第12装甲師団", "第1機械化軍団", "第9戦車軍団", "第1親衛戦車軍団"}

scenario = write_scenario(
    OUT,
    sid="bobruisk-1944-06-24",
    name="ボブルイスク攻勢 1944年6月24〜26日(4人用・大地図 v0・概略図)",
    description=(
        "バグラチオン作戦の南の翼。ロコソフスキーの第1白ロシア方面軍は、北のロガチョフの西と南のベレジナ川の西岸の2か所から独第9軍を破り、"
        "ベレジナ川のほとりの要塞の町ボブルイスクを囲もうとする。独第9軍のただ1つの予備は弱った第20装甲師団。2つの戦車軍団の挟み撃ちは閉じるか。"
        "64×64kmの森と沼の平野、3日。ソ連・独とも4つの指揮区分で、4人(2対2)・4人で AI と・2人で始めて残りは味方の AI でも遊べる。"
    ),
    notes=(
        "4人用・大地図 v0(ユーザー判断 2026-12)。前線・川・町の位置は概略、部隊の顔ぶれ(師団の番号)・位置・戦力・時刻の多くは TODO(要裏取り)。"
        "ソ連の狙撃兵師団は1944年の狙撃兵連隊の編制表を1師団の駒にする。沼は森で代える。勝利条件・指揮ポイント・補給量・航空は仮置き。"
        "根拠は docs/research/bobruisk-1944-06.md。作り直しは tools/scenarios/build_bobruisk_1944_06_24.py。"
    ),
    packs=PACKS,
    sides=[("su", "ソ連軍", "su"), ("de", "ドイツ軍", "de")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("su", 30), ("de", 24)]),
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.03), ("minHoursBetweenChanges", 6), ("improveChance", 0.6), ("allowed", ["clear", "overcast", "rain"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[depot("su-east", "su", "e_edge", 1200, 400, 400, 120), depot("su-south", "su", "s_edge", 1000, 300, 300, 100), depot("de-west", "de", "w_edge", 400, 100, 100, 20), depot("de-nw", "de", "nw_edge", 300, 80, 80, 20)],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "su",
        "decisive",
        "北の第3軍は第35軍団をベレジナ川へ追い詰め、南の第65軍と第1親衛戦車軍団は第41装甲軍団を破ってボブルイスクへ回り込んだ。"
        "27日には2つの軍団がボブルイスクの東で包囲され、29日にボブルイスクは落ちた。独の損害は戦死約5万・捕虜約2万、包囲から逃れたのは8千〜1万2千とする資料がある。",
    ),
)
add_air_forces(
    scenario,
    [
        ("su-16va", "su", "第16航空軍", 120000, [("il2", "Il-2 攻撃機", "gen_air_attack", 96), ("fi", "戦闘機(Yak-9・La-5)", "gen_air_fighter", 72)], (0.4, 0.6), "機数・出撃数は TODO(要裏取り)。仮置き"),
        ("de-6lf", "de", "第6航空艦隊", 200000, [("fi", "Bf 109・Fw 190", "gen_air_fighter", 24)], (0.1, 0.3), "仮置き"),
    ],
)
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 ソ {count(scenario['units'], scenario['rules']['reinforcements'], 'su')}・独 {count(scenario['units'], scenario['rules']['reinforcements'], 'de')})")
