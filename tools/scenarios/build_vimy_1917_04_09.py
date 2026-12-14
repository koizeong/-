#!/usr/bin/env python3
"""
ヴィミー・リッジの戦い 1917年4月9〜10日 のシナリオファイル(1人用 v0・概略図)を作る。

    python3 tools/scenarios/build_vimy_1917_04_09.py

出力: data/scenarios/vimy-1917-04-09.json

ユーザー判断(2026-12):1人用・2人用・4人用の作戦を6つずつ。これは1人用(指揮区分なし)。ルールパックは第一次大戦の ww1。

アラスの戦いの北の翼。英第1軍のカナダ軍団(ビング)の4つの師団が、復活祭の月曜日の朝、雪とみぞれの中を移動弾幕の後ろについて、
独第6軍の3つの師団が守るヴィミーの尾根を攻めた。初日に尾根の大半を取り、尾根でいちばん高い145高地は10日の朝に、
北の端の「ピンプル」は12日に落ちた。カナダ軍団は4つの色の目標の線に分けて進んだ。

部隊は国ごとの実数の編制表。カナダ・英は旅団(英の1918年の歩兵旅団で代える)、独は連隊。
根拠と残りの裏取りは docs/research/vimy-1917-04.md。地名・尾根・線の位置は記憶の緯度経度の概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り):
出典候補 Nicholson『Canadian Expeditionary Force 1914–1919』(加公刊戦史)、Hayes ほか『Vimy Ridge: A Canadian Reassessment』、
Canadian War Museum「The Battle of Vimy Ridge」、Wikipedia『Battle of Vimy Ridge』。
"""

import json
import math
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, hold, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/vimy-1917-04-09.json"

PACKS = L(
    [
        ("rules", "ww1"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "uk", "de"]),
        ("toe", ["ww1-korea-generic", "uk", "de"]),
    ]
)

# 14km × 10km(250m のセル 56 × 40)
S = Sketch(origin=(50.365, 2.790), cols=56, rows=40, cell=250)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("hill145", ("145高地(尾根の頂)", 50.379, 2.774)),
        ("pimple", ("ピンプル(尾根の北の端)", 50.395, 2.770)),
        ("thelus", ("テリュス", 50.354, 2.800)),
        ("farbus", ("ファルビュ(尾根の東の麓)", 50.358, 2.825)),
        ("vimy", ("ヴィミー(東の麓の村)", 50.372, 2.810)),
        ("neuville", ("ヌーヴィル=サン=ヴァースト(カナダの後ろ)", 50.357, 2.758)),
        ("souchez", ("スーシェ(北西)", 50.392, 2.745)),
        ("givenchy", ("ジヴァンシー=アン=ゴエル", 50.394, 2.785)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("T", "town")
S.terrain("F", "forest")
S.terrain("H", "hill")
S.terrain("C", "cratered")
S.terrain("X", "trench")

# カナダの出発線(北北西〜南南東)と、東北東へ向いた法線。独の第1線は出発線の 300m 先、尾根の頂の線は 1.6km 先、
# 東の麓の第3線(ファルビュの森・ヴィミーの村の前)は 3.2km 先。どれも直線の概略(TODO(要裏取り):加公刊戦史の地図)
A, B = at(50.398, 2.752), at(50.338, 2.782)
dx, dy = B[0] - A[0], B[1] - A[1]
ln = math.hypot(dx, dy)
NX, NY = dy / ln, -dx / ln  # 東向き(右手)
if NX < 0:
    NX, NY = -NX, -NY


def shifted(m):
    return [(round(A[0] + NX * m), round(A[1] + NY * m)), (round(B[0] + NX * m), round(B[1] + NY * m))]


FRONT = shifted(0)
FIRST = shifted(300)
CREST = shifted(1600)
THIRD = shifted(3200)
# 無人地帯と独の第1線〜頂の間は、2年の戦いと3週間の砲撃で砲弾穴の地帯。線は塹壕線
for m in (-150, 150, 600, 900, 1200):
    S.line(shifted(m), "C", 0)
S.line(FIRST, "X")
S.line(CREST, "X")
S.line(THIRD, "X")
# 尾根(頂の線の幅で高地)と、145高地・ピンプルの盛り上がり
S.line(shifted(1300), "H", 1)
S.line(shifted(1900), "H", 1)
S.mark(P["hill145"], "H", 2)
S.mark(P["pimple"], "H", 1)
# 東の斜面の森(ファルビュの森ほか。概略)
S.mark(at(50.362, 2.818), "F", 2)
S.mark(at(50.380, 2.800), "F", 1)
for k in ("thelus", "farbus", "vimy", "neuville", "souchez", "givenchy"):
    S.mark(P[k], "T", 0)
S.fill_terrain(seed=1917040901, hill=0.02, forest=0.03, scale_m=2000, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {"w_edge": S.snap((0, P["neuville"][1])), "nw_edge": S.snap((0, S.height - 1000)), "e_edge": S.snap((S.width, P["vimy"][1])), "se_edge": S.snap((S.width, 1000))}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("w_edge", "neuville"), ("nw_edge", "souchez"), ("neuville", "thelus"), ("thelus", "farbus"), ("souchez", "givenchy"), ("givenchy", "vimy"),
    ("vimy", "e_edge"), ("farbus", "se_edge"), ("neuville", "hill145"), ("hill145", "vimy"), ("thelus", "vimy"), ("souchez", "pimple"), ("pimple", "givenchy"),
]:
    S.road(a, b)

# 時間:9日 05:00〜10日 18:00。昼は 06:00〜18:00、夜は12時間を1ターン
D = Days("1917-04-09", 5, 6, 18, 2)


def along(t, m):
    """出発線の t(0=北・1=南)の所から東へ m"""
    (x0, y0), (x1, y1) = FRONT
    return (round(x0 + (x1 - x0) * t + NX * m), round(y0 + (y1 - y0) * t + NY * m))


FACE = round(math.degrees(math.atan2(NX, NY))) % 360
BACK = (FACE + 180) % 360

CA = []
# ======== カナダ軍団(ビング)。北から第4・第3・第2・第1師団、各3旅団(1918年の英の歩兵旅団で代える) ========
for i, (div, bdes) in enumerate(
    [("第4師団", ["第12", "第11", "第10"]), ("第3師団", ["第7", "第8", "第9"]), ("第2師団", ["第4", "第5", "第6"]), ("第1師団", ["第1", "第2", "第3"])]
):
    for j, b in enumerate(bdes):
        # 師団の正面は約1.7km(旅団1つの幅)。先頭の旅団だけ展開し、残りは縦隊で後ろに重ねる(横に並べると密集する)
        t = (i + 0.5) / 4
        CA.append(
            unit(
                f"ca-{i + 1}-{j + 1}", "ca", "uk-inf-bde-1918", along(t, [-400, -1200, -2000][j]), FACE, "deployed" if j == 0 else "column",
                name=f"カナダ{b}旅団({div})", training="regular",
            )
        )
CA += [
    unit("ca-13bde", "ca", "uk-inf-bde-1918", along(0.62, -2300), FACE, "column", name="英第13旅団(第5師団。カナダ第2師団に付く)", training="veteran"),
    unit("ca-mg-1", "ca", "uk-mg-bn-1918", along(0.3, -1200), FACE, name="カナダ機関銃中隊の集団(北)", training="regular"),
    unit("ca-mg-2", "ca", "uk-mg-bn-1918", along(0.7, -1200), FACE, name="カナダ機関銃中隊の集団(南)", training="regular"),
]
for k, t in enumerate((0.15, 0.4, 0.6, 0.85)):
    CA.append(unit(f"ca-art-{k + 1}", "ca", "uk-rfa-bde-1918", along(t, -2000), FACE, name=f"カナダ軍団の野砲旅団({k + 1})"))
CA.append(unit("ca-heavy", "ca", "uk-rfa-bde-1918", along(0.5, -2600), FACE, name="カナダ軍団の重砲群(4.5インチ榴弾砲で代える)"))
units = list(CA)

DE = []
# ======== 独第6軍のヴィミー集団(第1バイエルン予備軍団)。北から第16バイエルン師団・第79予備師団・第1バイエルン予備師団 ========
for i, (div, regts) in enumerate(
    [("第16バイエルン歩兵師団", ["第11バイエルン歩兵連隊", "第14バイエルン歩兵連隊"]), ("第79予備師団", ["第261予備歩兵連隊", "第262予備歩兵連隊", "第263予備歩兵連隊"]), ("第1バイエルン予備師団", ["第1バイエルン予備歩兵連隊", "第3バイエルン予備歩兵連隊"])]
):
    span = [(0.0, 0.2), (0.2, 0.65), (0.65, 1.0)][i]
    for j, r in enumerate(regts):
        t = span[0] + (span[1] - span[0]) * (j + 0.5) / len(regts)
        DE.append(unit(f"de-{i + 1}-{j + 1}", "de", "de-ir-1918", along(t, 900 if j % 2 == 0 else 1700), BACK, name=f"{r}({div})", training="regular", strength=0.7, morale=0.6, entrenchment=4))
DE += [
    unit("de-res-1", "de", "de-ir-1918", along(0.4, 3000), BACK, name="第79予備師団の予備の大隊(東の麓)", training="regular", strength=0.5, entrenchment=3),
    unit("de-pi", "de", "de-pi-bn-1918", along(0.55, 2400), BACK, name="工兵大隊(坑道の工兵)", training="regular", strength=0.6),
    unit("de-art-1", "de", "de-art-abt-1918", along(0.2, 4500), BACK, name="野砲大隊(第16バイエルン師団)", strength=0.6),
    unit("de-art-2", "de", "de-art-abt-1918", along(0.5, 4500), BACK, name="野砲大隊(第79予備師団)", strength=0.6),
    unit("de-art-3", "de", "de-art-abt-1918", along(0.8, 4500), BACK, name="野砲大隊(第1バイエルン予備師団)", strength=0.6),
]
units += DE

reinforcements = [
    # 独の反撃の師団(第111歩兵師団)は遠く、着いたのは夕方以降(TODO(要裏取り))
    reinforcement("de-111-a", "de", "de-ir-1918", EDGES["e_edge"], 270, D.turn(1, 16), "第111歩兵師団の連隊(反撃に来た)", training="regular"),
    reinforcement("de-111-b", "de", "de-ir-1918", EDGES["se_edge"], 300, D.turn(2, 8), "第111歩兵師団の連隊(第2)", training="regular"),
]

# 鉄条網は置かない:3週間の砲撃でほとんど切られた(TODO(要裏取り))。地図の端から端まで張ると、知っている障害物を避ける経路が地図の端を大回りする

objectives = [
    objective("hill145", "145高地", P["hill145"], 3, "de", 500),
    objective("pimple", "ピンプル", P["pimple"], 1, "de", 400),
    objective("thelus", "テリュス", P["thelus"], 2, "de", 500),
    objective("crest_s", "尾根の南の頂(テリュスの北)", at(50.365, 2.792), 2, "de", 500),
]
HOLDS = [hold(o["id"], o["weight"]) for o in objectives]
victory = L(
    [
        ("ca", side_victory(HOLDS + [enemy_loss(2, 0.4, "de-loss")], (9, ["hold:hill145", "hold:thelus", "hold:crest_s", "hold:pimple"]), (4, ["hold:hill145"]), urgency=1.0)),
        ("de", side_victory(HOLDS + [enemy_loss(2, 0.3, "ca-loss")], (7, ["hold:hill145", "hold:crest_s", "hold:thelus"]), (4, ["hold:hill145"]))),
    ]
)

FORMATIONS = [
    ("ca-corps", "カナダ軍団(ビング)", "ca", None, ["ca-mg-1", "ca-mg-2", "ca-heavy", "ca-art-1", "ca-art-2", "ca-art-3", "ca-art-4"]),
    ("ca-4d", "カナダ第4師団", "ca", "ca-corps", ["ca-1-1", "ca-1-2", "ca-1-3"]),
    ("ca-3d", "カナダ第3師団", "ca", "ca-corps", ["ca-2-1", "ca-2-2", "ca-2-3"]),
    ("ca-2d", "カナダ第2師団", "ca", "ca-corps", ["ca-3-1", "ca-3-2", "ca-3-3", "ca-13bde"]),
    ("ca-1d", "カナダ第1師団(カリー)", "ca", "ca-corps", ["ca-4-1", "ca-4-2", "ca-4-3"]),
    ("de-vimy", "ヴィミー集団(第1バイエルン予備軍団)", "de", None, ["de-pi"]),
    ("de-16b", "第16バイエルン歩兵師団", "de", "de-vimy", ["de-1-1", "de-1-2", "de-art-1"]),
    ("de-79r", "第79予備師団", "de", "de-vimy", ["de-2-1", "de-2-2", "de-2-3", "de-res-1", "de-art-2"]),
    ("de-1br", "第1バイエルン予備師団", "de", "de-vimy", ["de-3-1", "de-3-2", "de-art-3"]),
    ("de-111", "第111歩兵師団", "de", "de-vimy", ["de-111-a", "de-111-b"]),
]
__import__("divisional_troops").SKIP["vimy-1917-04-09"] = {
    "第1師団", "第2師団", "第3師団", "第4師団", "第5師団", "第16バイエルン歩兵師団", "第79予備師団", "第1バイエルン予備師団", "第111歩兵師団",
}

scenario = write_scenario(
    OUT,
    sid="vimy-1917-04-09",
    name="ヴィミー・リッジの戦い 1917年4月9〜10日(1人用 v0・概略図)",
    description=(
        "復活祭の月曜日の朝、雪とみぞれの中。カナダ軍団の4つの師団は、3週間の砲撃で砲弾穴だらけになった斜面を移動弾幕の後ろについて登り、"
        "独第6軍の3つの師団が守るヴィミーの尾根を取りにかかる。尾根の頂の145高地とテリュス、東の麓の第3線まで届くか。"
        "第一次大戦のルールパック。14×10km、2日。"
    ),
    notes=(
        "1人用 v0(ユーザー判断 2026-12)。地名・尾根・線の位置は直線の概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り)。"
        "カナダの旅団は英の1918年の歩兵旅団で代える。坑道(地下道)と坑道の爆破は表さない。鉄条網は砲撃でほとんど切られたので置かない。"
        "勝利条件・指揮ポイント・補給量は仮置き。根拠は docs/research/vimy-1917-04.md。作り直しは tools/scenarios/build_vimy_1917_04_09.py。"
    ),
    packs=PACKS,
    sides=[("ca", "カナダ軍団", "ca"), ("de", "ドイツ軍", "de")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("ca", 16), ("de", 10)]),
    weather=L(
        [
            ("initial", "snow"),
            ("changeChancePerHour", 0.05),
            ("minHoursBetweenChanges", 4),
            ("improveChance", 0.4),
            ("allowed", ["snow", "overcast", "rain"]),
        ]
    ),
    units=units,
    reinforcements=reinforcements,
    depots=[depot("ca-neuville", "ca", "w_edge", 1200, 50, 400, 20), depot("de-douai", "de", "e_edge", 500, 30, 150, 10)],
    formation_spec=FORMATIONS,
    commands=[],
    outcome=(
        "ca",
        "decisive",
        "移動弾幕の後ろについたカナダ軍団は初日に尾根の大半とテリュスを取り、東の麓の線まで出た。尾根でいちばん高い145高地は10日の朝、"
        "北の端のピンプルは12日に落ちた。カナダ軍団の死傷は約10,600人(戦死約3,600人)。",
    ),
    extra_rules={
        # 3週間の砲撃で標定した独の線(試射なし)
        "preRegistered": L([("ca", [L([("x", x), ("y", y)]) for t in (0.15, 0.4, 0.65, 0.9) for (x, y) in [along(t, 300), along(t, 1600), along(t, 3200)]])]),
    },
)
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 加 {count(scenario['units'], scenario['rules']['reinforcements'], 'ca')}・独 {count(scenario['units'], scenario['rules']['reinforcements'], 'de')})")
