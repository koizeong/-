#!/usr/bin/env python3
"""
ソンムの戦いの初日 1916年7月1〜2日 のシナリオファイル(4人用・大地図 v0・概略図。ルールパック ww1)を作る。

    python3 tools/scenarios/build_somme_1916_07_01.py

出力: data/scenarios/somme-1916-07-01.json

ユーザー判断(2026-12):1人用・2人用・4人用の作戦を6つずつ。これは4人用(各陣営4つの指揮区分)。

1週間の砲撃の後、7月1日 07:30、英第4軍(ローリンソン)と第3軍の第7軍団はゴムクールからマリクールまで約25kmの正面で
独第2軍の第14予備軍団(フォン・シュタイン)の陣地へ一斉に攻めた。北のセール・ボーモン=アメル・ティエプヴァル・
ラ・ボワッセルでは鉄条網が切れておらず深い掩蔽壕の機関銃が残っていて、英軍は1日で約5万7千人を失った。
南の第15・第13軍団はマメッツとモントーバンを取り、仏第6軍もソンム川の両岸で進んだ。

部隊は英の旅団と独の連隊(1918年の編制表で代える。1916年の歩兵の装備は違う。TODO(要裏取り))。1週間の砲撃は前もって標定した地点
(rules.preRegistered)と独の第1線の始めの戦力で表す。北の鉄条網が切れていなかったことは、北の独の部隊の陣地と戦力の高さで表す。
根拠と残りの裏取りは docs/research/somme-1916-07.md。地名の位置は概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り):
出典候補 Edmonds『Military Operations France and Belgium 1916』1巻(英公刊戦史)、Middlebrook『The First Day on the Somme』、
Sheldon『The German Army on the Somme』、Wikipedia『First day on the Somme』。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, hold, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, objective, unit  # noqa: E402
from front import Front  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/somme-1916-07-01.json"

PACKS = L(
    [
        ("rules", "ww1"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "uk", "de"]),
        ("toe", ["ww1-korea-generic", "uk", "de"]),
    ]
)

# 56km × 56km(400m のセル 140 × 140)。origin は地図の真ん中
S = Sketch(origin=(50.040, 2.720), cols=140, rows=140, cell=400)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("gommecourt", ("ゴムクール", 50.140, 2.648)),
        ("serre", ("セール", 50.105, 2.665)),
        ("beaumont", ("ボーモン=アメル", 50.085, 2.660)),
        ("thiepval", ("ティエプヴァル", 50.054, 2.688)),
        ("ovillers", ("オヴィレール・ラ・ボワッセル", 50.027, 2.702)),
        ("fricourt", ("フリクール", 49.998, 2.716)),
        ("mametz", ("マメッツ", 49.998, 2.742)),
        ("montauban", ("モントーバン", 50.006, 2.782)),
        ("pozieres", ("ポジエール(独の第2線)", 50.040, 2.725)),
        ("albert", ("アルベール(英の後ろ)", 50.002, 2.652)),
        ("bapaume", ("バポーム(独の後ろ)", 50.103, 2.849)),
        ("maricourt", ("マリクール", 49.985, 2.790)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

# 前線:北のゴムクールの西から南へ、セール・ボーモン=アメル・ティエプヴァルの森・ラ・ボワッセル・フリクールで東へ折れ、マリクールの北まで。英は西と南、独は東と北
F = Front(
    [at(50.150, 2.640), at(50.105, 2.652), at(50.083, 2.648), at(50.050, 2.677), at(50.020, 2.696), at(49.997, 2.706),
     at(49.990, 2.740), at(49.993, 2.785), at(49.975, 2.800)],
    toward=P["bapaume"],
)


def line_at(m, n=40):
    return F.line(m, n)


S.terrain("T", "town")
S.terrain("F", "forest")
S.terrain("H", "hill")
S.terrain("R", "river")
S.terrain("C", "cratered")
S.terrain("X", "trench")
for m in (-200, 150):
    S.line(line_at(m), "C", 0)  # 無人地帯(1週間の砲撃の砲弾穴)
S.line(line_at(400), "X")  # 独の第1の陣地
S.line(line_at(-500), "X")  # 英の前線の塹壕
S.line([(x + 3000, y + 2500) for (x, y) in line_at(0)[8:]], "X")  # 独の第2の陣地(ポジエール〜ロンゲヴァルの尾根。概略)
# ソンム川(南の端)・アンクル川(ティエプヴァルの西を南北に)。位置は概略
S.line([at(49.940, 2.400), at(49.950, 2.600), at(49.940, 2.750), at(49.955, 2.850), at(49.940, 3.000)], "R", 0)
S.line([at(50.120, 2.700), at(50.080, 2.672), at(50.040, 2.672), at(50.002, 2.660), at(49.960, 2.620)], "R", 0)
S.mark(at(50.045, 2.672), "F", 1)  # ティエプヴァルの森(概略)
S.mark(at(50.020, 2.760), "F", 1)  # マメッツの森(概略)
for k in ("serre", "beaumont", "thiepval", "ovillers", "fricourt", "mametz", "montauban", "pozieres", "albert", "bapaume", "maricourt", "gommecourt"):
    S.mark(P[k], "T", 1 if k in ("albert", "bapaume") else 0)
S.fill_terrain(seed=1916070101, hill=0.05, forest=0.04, scale_m=2500, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "w_br": S.snap((0, P["albert"][1])),  # 西(アミアンへ)
    "nw_br": S.snap((0, P["gommecourt"][1])),  # 北西(第7軍団の後ろ)
    "e_de": S.snap((S.width, P["bapaume"][1])),  # 東(カンブレーへ)
    "ne_de": S.snap((S.width - 6000, S.height)),  # 北東(アラスの方)
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("w_br", "albert"), ("albert", "ovillers"), ("albert", "fricourt"), ("albert", "maricourt"), ("maricourt", "montauban"), ("albert", "beaumont"),
    ("nw_br", "gommecourt"), ("beaumont", "serre"), ("serre", "gommecourt"), ("ovillers", "pozieres"), ("thiepval", "pozieres"), ("pozieres", "bapaume"),
    ("bapaume", "e_de"), ("serre", "ne_de"), ("fricourt", "mametz"), ("mametz", "montauban"), ("thiepval", "beaumont"), ("montauban", "bapaume"),
    ("ovillers", "thiepval"),
]:
    S.road(a, b)

# 時間:1日 07:00(攻撃の30分前)〜2日 21:00。昼は 04:00〜21:00、夜は7時間を1ターン
D = Days("1916-07-01", 7, 4, 21, 2)


def br(uid, toe, t, m, nm, form="deployed", **kw):
    return unit(uid, "br", toe, F.along(t, -m), F.facing(t, -m), form, name=nm, **kw)


def de(uid, toe, t, m, nm, form="deployed", **kw):
    return unit(uid, "de", toe, F.along(t, m), F.facing(t, m), form, name=nm, **kw)


# 師団の並び(北から)。t は前線の上の位置(TODO(要裏取り):各師団の正面の幅)
BR_DIVS = [
    ("46", "第46(ノース・ミッドランド)師団", 0.02, "br-vii"), ("56", "第56(ロンドン)師団", 0.07, "br-vii"),
    ("31", "第31師団", 0.14, "br-viii"), ("4", "第4師団", 0.20, "br-viii"), ("29", "第29師団", 0.26, "br-viii"),
    ("36", "第36(アルスター)師団", 0.34, "br-x"), ("32", "第32師団", 0.41, "br-x"),
    ("8", "第8師団", 0.47, "br-iii"), ("34", "第34師団", 0.53, "br-iii"),
    ("21", "第21師団", 0.59, "br-xv"), ("7", "第7師団", 0.67, "br-xv"),
    ("18", "第18(イースタン)師団", 0.78, "br-xiii"), ("30", "第30師団", 0.88, "br-xiii"),
]
BR = []
for d, nm, t, _ in BR_DIVS:
    tr = "regular" if d in ("4", "7", "8", "29") else "green"  # 正規軍の師団と、志願兵の新軍の師団(TODO(要裏取り))
    BR.append(br(f"br-{d}-a", "uk-inf-bde-1918", t - 0.015, 700, f"{nm}の旅団(1)", training=tr))
    BR.append(br(f"br-{d}-b", "uk-inf-bde-1918", t + 0.015, 700, f"{nm}の旅団(2)", training=tr))
# 軍団の予備の師団(第48・第49・第19・第17・第9師団)
for d, nm, t in [("48", "第48(サウス・ミッドランド)師団", 0.18), ("49", "第49(ウェスト・ライディング)師団", 0.38), ("19", "第19(ウェスタン)師団", 0.50),
                 ("17", "第17(ノーザン)師団", 0.63), ("9", "第9(スコティッシュ)師団", 0.85)]:
    BR.append(br(f"br-{d}-r", "uk-inf-bde-1918", t, 5000, f"{nm}(軍団の予備)", "column", training="green"))
for k, t in [("vii", 0.05), ("viii", 0.20), ("x", 0.38), ("iii", 0.50), ("xv", 0.63), ("xiii", 0.83)]:
    BR.append(br(f"br-{k}-art", "uk-rfa-bde-1918", t, 4000, f"第{ {'vii': 7, 'viii': 8, 'x': 10, 'iii': 3, 'xv': 15, 'xiii': 13}[k] }軍団の砲兵"))
units = list(BR)

DE = []
# ======== 第14予備軍団(フォン・シュタイン)。北は鉄条網が切れず掩蔽壕が残った(戦力を高く)、南は砲撃がよく効いた(低く) ========
DE_DIVS = [
    ("2gr", "第2近衛予備師団", (0.02, 0.07), 0.7),
    ("52", "第52歩兵師団", (0.12, 0.17), 0.75),
    ("26r", "第26予備師団", (0.22, 0.30, 0.38), 0.75),
    ("28r", "第28予備師団", (0.47, 0.55, 0.63), 0.6),
    ("12", "第12歩兵師団", (0.72, 0.85), 0.45),
]
for d, nm, ts, st in DE_DIVS:
    for k, t in enumerate(ts):
        DE.append(de(f"de-{d}-{k + 1}", "de-ir-1918", t, 600, f"{nm}の連隊({k + 1})", training="veteran" if st >= 0.7 else "regular", strength=st, morale=st, entrenchment=4))
DE += [
    de("de-art-n", "de-art-abt-1918", 0.12, 4500, "第14予備軍団の砲兵(北)", strength=0.8),
    de("de-art-c", "de-art-abt-1918", 0.35, 4500, "第14予備軍団の砲兵(ティエプヴァル)", strength=0.8),
    de("de-art-s", "de-art-abt-1918", 0.62, 4500, "第14予備軍団の砲兵(フリクール)", strength=0.6),
    de("de-art-se", "de-art-abt-1918", 0.82, 4500, "第12歩兵師団の砲兵(モントーバン)", strength=0.4),
    de("de-2l-a", "de-ir-1918", 0.45, 3500, "第2の陣地の守備(ポジエール)", training="regular", strength=0.6, entrenchment=3),
    de("de-2l-b", "de-ir-1918", 0.75, 3500, "第2の陣地の守備(ロンゲヴァル)", training="regular", strength=0.5, entrenchment=3),
]
units += DE

reinforcements = [
    # 独:第10バイエルン師団と第185歩兵師団の連隊(1日の午後から。TODO(要裏取り):着いた時刻と場所)
    reinforcement("de-10b-a", "de", "de-ir-1918", EDGES["e_de"], 270, D.turn(1, 14), "第10バイエルン師団の連隊(1)", training="regular"),
    reinforcement("de-10b-b", "de", "de-ir-1918", EDGES["e_de"], 270, D.turn(1, 16), "第10バイエルン師団の連隊(2)", training="regular"),
    reinforcement("de-185-a", "de", "de-ir-1918", EDGES["ne_de"], 200, D.turn(2, 6), "第185歩兵師団の連隊", training="regular"),
    # 英:第4軍の予備の騎兵(使われなかった)の代わりに第23師団の旅団
    reinforcement("br-23-r", "br", "uk-inf-bde-1918", EDGES["w_br"], 90, D.turn(2, 5), "第23師団の旅団(第4軍の予備)", training="green"),
]

objectives = [
    objective("serre", "セール", P["serre"], 1, "de", 600),
    objective("beaumont", "ボーモン=アメル", P["beaumont"], 1, "de", 600),
    objective("thiepval", "ティエプヴァル", P["thiepval"], 2, "de", 600),
    objective("ovillers", "オヴィレール・ラ・ボワッセル", P["ovillers"], 1, "de", 600),
    objective("fricourt", "フリクール", P["fricourt"], 1, "de", 600),
    objective("mametz", "マメッツ", P["mametz"], 1, "de", 600),
    objective("montauban", "モントーバン", P["montauban"], 2, "de", 600),
    objective("pozieres", "ポジエール", P["pozieres"], 1, "de", 700),
]
HOLDS = [hold(o["id"], o["weight"]) for o in objectives]
victory = L(
    [
        ("br", side_victory(HOLDS + [enemy_loss(2, 0.35, "de-loss")], (9, ["hold:thiepval", "hold:montauban", "hold:serre"]), (5, ["hold:thiepval", "hold:montauban"]), urgency=1.0)),
        ("de", side_victory(HOLDS + [enemy_loss(2, 0.25, "br-loss")], (9, ["hold:thiepval", "hold:serre", "hold:ovillers", "hold:montauban"]), (4, ["hold:thiepval", "hold:serre"]))),
    ]
)

COMMANDS = [
    ("br-north", "br", "第7・第8軍団(ゴムクール・セール・ボーモン=アメル)", ["br-vii-k", "br-viii-k"]),
    ("br-x", "br", "第10軍団(ティエプヴァル)", ["br-x-k"]),
    ("br-iii", "br", "第3軍団(オヴィレール・ラ・ボワッセル)", ["br-iii-k"]),
    ("br-south", "br", "第15・第13軍団(フリクール・マメッツ・モントーバン)", ["br-xv-k", "br-xiii-k"]),
    ("de-north", "de", "第2近衛予備師団・第52歩兵師団(ゴムクール・セール)と北の砲兵", ["de-2grd", "de-52d", "de-art-nf"]),
    ("de-26r", "de", "第26予備師団(ボーモン=アメル・ティエプヴァル)", ["de-26rd"]),
    ("de-28r", "de", "第28予備師団(ラ・ボワッセル・フリクール)と第2の陣地", ["de-28rd", "de-2l"]),
    ("de-12", "de", "第12歩兵師団(モントーバン)と来援の師団", ["de-12d", "de-res"]),
]
CORPS = {"br-vii": "第7軍団(スノー。第3軍)", "br-viii": "第8軍団(ハンター=ウェストン)", "br-x": "第10軍団(モーランド)", "br-iii": "第3軍団(パルトニー)", "br-xv": "第15軍団(ホーン)", "br-xiii": "第13軍団(コングリーヴ)"}
RES = {"br-viii": ["br-48-r"], "br-x": ["br-49-r"], "br-iii": ["br-19-r"], "br-xv": ["br-17-r", "br-23-r"], "br-xiii": ["br-9-r"], "br-vii": []}
FORMATIONS = [("br-4a", "英第4軍(ローリンソン)", "br", None, [])]
for c, nm in CORPS.items():
    members = [u for d, _, _, cc in BR_DIVS if cc == c for u in (f"br-{d}-a", f"br-{d}-b")] + RES[c] + [f"{c}-art"]
    FORMATIONS.append((f"{c}-k", nm, "br", "br-4a", members))
FORMATIONS += [
    ("de-14rk", "第14予備軍団(フォン・シュタイン)", "de", None, []),
    ("de-2grd", "第2近衛予備師団", "de", "de-14rk", ["de-2gr-1", "de-2gr-2"]),
    ("de-52d", "第52歩兵師団", "de", "de-14rk", ["de-52-1", "de-52-2"]),
    ("de-art-nf", "北の砲兵", "de", "de-14rk", ["de-art-n"]),
    ("de-26rd", "第26予備師団", "de", "de-14rk", ["de-26r-1", "de-26r-2", "de-26r-3", "de-art-c"]),
    ("de-28rd", "第28予備師団", "de", "de-14rk", ["de-28r-1", "de-28r-2", "de-28r-3", "de-art-s"]),
    ("de-2l", "第2の陣地の守備", "de", "de-14rk", ["de-2l-a", "de-2l-b"]),
    ("de-12d", "第12歩兵師団", "de", "de-14rk", ["de-12-1", "de-12-2", "de-art-se"]),
    ("de-res", "来援の師団(第10バイエルン・第185歩兵師団)", "de", "de-14rk", ["de-10b-a", "de-10b-b", "de-185-a"]),
]

# 旅団・連隊を駒にしたので、師団直轄の部隊は足さない(部隊が増えすぎるため)
_dt = __import__("divisional_troops")
_dt.SKIP["somme-1916-07-01"] = {_dt.division_of(u["name"]) for u in units + reinforcements} - {None}

PRE = [L([("x", x), ("y", y)]) for t in (0.05, 0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.95) for (x, y) in [F.along(t, 600), F.along(t, 3500)]]

scenario = write_scenario(
    OUT,
    sid="somme-1916-07-01",
    name="ソンムの戦いの初日 1916年7月1〜2日(4人用・大地図 v0・概略図)",
    description=(
        "1週間の砲撃の後、7月1日 07:30、英第4軍と第7軍団はゴムクールからマリクールまで約25kmの正面で独第14予備軍団の陣地へ一斉に攻める。"
        "北では鉄条網が切れておらず、深い掩蔽壕の機関銃が残っている。南の陣地は砲撃でよく崩れた。"
        "英はティエプヴァルとモントーバンを取れるか、独は第1の陣地を保てるか。56×56km、2日。"
        "両軍とも4つの指揮区分で、4人(2対2)・4人で AI と・2人で始めて残りは味方の AI でも遊べる。ルールパックは第一次大戦(ww1)。"
    ),
    notes=(
        "4人用・大地図 v0(ユーザー判断 2026-12)。地名・陣地の位置は概略、師団の正面の幅・部隊の位置・戦力・時刻の多くは TODO(要裏取り)。"
        "英の旅団・独の連隊は1918年の編制表で代える(1916年はルイス機関銃・迫撃砲が少なく、独の機関銃の配りも違う)。1週間の砲撃は前もって標定した地点と独の始めの戦力で、"
        "北の鉄条網が切れていなかったことは北の独の部隊の戦力の高さで表す(鉄条網の障害物は置かない)。仏第6軍(ソンム川の南)は入れない。"
        "勝利条件・指揮ポイント・補給量は仮置き。根拠は docs/research/somme-1916-07.md。作り直しは tools/scenarios/build_somme_1916_07_01.py。"
    ),
    packs=PACKS,
    sides=[("br", "英軍", "uk"), ("de", "ドイツ軍", "de")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("br", 36), ("de", 22)]),
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.03), ("minHoursBetweenChanges", 6), ("improveChance", 0.6), ("allowed", ["clear", "overcast"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[depot("br-albert", "br", "w_br", 1500, 60, 500, 20), depot("br-nw", "br", "nw_br", 600, 30, 200, 10), depot("de-bapaume", "de", "e_de", 500, 30, 150, 10), depot("de-ne", "de", "ne_de", 300, 20, 100, 10)],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "de",
        "limited",
        "北のゴムクール・セール・ボーモン=アメルでは英の攻撃はほとんど進めず、ティエプヴァルではアルスター師団がシュヴァーベン堡塁まで入ったが夜に押し戻された。"
        "ラ・ボワッセルとフリクールも落ちなかった。南の第15・第13軍団はマメッツとモントーバンを取った。英軍の損害は約5万7千人(うち戦死約1万9千人)、"
        "独第2軍の損害は約1万〜1万2千人とされる(TODO(要裏取り))。",
    ),
    extra_rules={"preRegistered": L([("br", PRE)])},
)
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 英 {count(scenario['units'], scenario['rules']['reinforcements'], 'br')}・独 {count(scenario['units'], scenario['rules']['reinforcements'], 'de')})")
