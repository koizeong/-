#!/usr/bin/env python3
"""
ミヒャエル作戦の初日 1918年3月21日(マンチェスター・ヒル)のシナリオファイル(v0・概略図)を作る。

    python3 tools/scenarios/build_michael_1918_03_21.py

出力: data/scenarios/michael-1918-03-21.json

独の春季攻勢の初日。04:40 から5時間の嵐の準備砲撃の後、濃い朝霧の中を突撃隊が英第5軍の前方地帯へ入った。
サン=カンタンの西、フランシリー=セランシーとサヴィの間のマンチェスター・ヒルの堡塁は第16マンチェスター大隊が守り、
11:30 には囲まれ、16:00 に残りが降った。英の前方地帯は霧の中で堡塁の間を抜かれ、多くの大隊が囲まれた。
第一次大戦のルールパック ww1 を使う。部隊は国ごとの実数の編制表(data/toe/uk.json・de.json)。
根拠と残りの裏取りは docs/research/michael-1918-03.md。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import apply_names, Sketch, objective, unit  # noqa: E402
from common import formations  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/michael-1918-03-21.json"

S = Sketch(origin=(49.845, 3.235), cols=48, rows=40)  # 12km × 10km

# 町と村(緯度, 経度)。出典は docs/research/michael-1918-03.md(Wikipedia の各村の記事)
TOWNS = L(
    [
        ("stquentin", ("サン=カンタン", 49.8486, 3.2864)),
        ("francilly", ("フランシリー=セランシー", 49.8533, 3.2244)),
        ("holnon", ("オルノン", 49.8594, 3.2133)),
        ("savy", ("サヴィ", 49.8308, 3.1936)),
    ]
)
P = {k: S.at(v[1], v[2]) for k, v in TOWNS.items()}
S.terrain("T", "town")
for k in P:
    S.mark(P[k], "T", 2 if k == "stquentin" else 0)

# マンチェスター・ヒル:フランシリー=セランシーとサヴィの間の高み、サン=カンタン〜サヴィの道を押さえた(中:Tameside の博物館)。
# 位置は2つの村の間の概略(TODO(要裏取り):塹壕の地図の座標)
MH = S.at((49.8533 + 49.8308) / 2, (3.2244 + 3.1936) / 2 + 0.006)
S.terrain("H", "hill")
S.mark(MH, "H", 1)

for k in P:
    S.node(k, P[k])
S.node("mh", MH)
S.node("w_edge", S.snap((0, P["savy"][1])))  # 英の後方(ハム・ペロンヌの方)
S.node("nw_edge", S.snap((0, P["holnon"][1] + 1500)))
S.node("e_edge", S.snap((S.width, P["stquentin"][1])))  # 独の後方
for a, b in [
    ("w_edge", "savy"),
    ("savy", "mh"),
    ("mh", "stquentin"),
    ("nw_edge", "holnon"),
    ("holnon", "francilly"),
    ("francilly", "stquentin"),
    ("savy", "holnon"),
    ("stquentin", "e_edge"),
]:
    S.road(a, b)

# 時間:05:00 から 19:00 の14ターン(砲撃は 04:40 から5時間。中:Wikipedia・National Records of Scotland)
MAX_TURNS = 14

# 英の線:前方地帯(堡塁)はマンチェスター・ヒルの東の縁、戦闘地帯はオルノン〜サヴィの線(深さ 2〜3km は概略。TODO(要裏取り):公刊戦史の地図)
FWD_X = MH[0] + 500
BZ_X = P["savy"][0] + 500
units = [
    # 第16マンチェスター大隊(第30師団の第90旅団。所属は TODO(要裏取り))。
    # 第5軍は1月から2月にこの線を仏軍から引き継いだばかりで、縦深の陣地を築く暇がなかった(中:National Records of Scotland)。陣地は野戦築城の上限の3
    unit("uk-16-man", "uk", "uk-inf-bn-1918", MH, 90, entrenchment=3),
    # 北の前方地帯の大隊(名前は TODO(要裏取り))
    unit("uk-fwd-n", "uk", "uk-inf-bn-1918", S.offset(P["francilly"], 300, 300), 90, entrenchment=3),
    # 戦闘地帯:旅団の残り(大隊2に当たる戦力0.67)と師団の機関銃大隊
    unit("uk-bz-bde", "uk", "uk-inf-bde-1918", (BZ_X, P["holnon"][1] - 1500), 90, entrenchment=3, strength=0.67),
    unit("uk-30-mg", "uk", "uk-mg-bn-1918", (BZ_X, P["savy"][1] + 300), 90, entrenchment=3),
    # 師団砲兵(王立野砲兵の野砲旅団2。第30師団の第148・第149旅団とする資料は TODO(要裏取り))
    unit("uk-rfa-a", "uk", "uk-rfa-bde-1918", S.offset(P["savy"], -2500, 1500), 90),
    unit("uk-rfa-b", "uk", "uk-rfa-bde-1918", S.offset(P["savy"], -2500, -1500), 90),
    # 独第18軍の突撃の師団の歩兵連隊3(師団の名前は TODO(要裏取り))。サン=カンタンの西の縁の出発線から
    unit("de-ir-a", "de", "de-ir-1918", S.offset(MH, 2300, 1800), 270, entrenchment=2),
    unit("de-ir-b", "de", "de-ir-1918", S.offset(MH, 2300, -600), 270, entrenchment=2),
    unit("de-ir-c", "de", "de-ir-1918", S.offset(MH, 2300, -2800), 270, entrenchment=2),
    # 砲兵:ミヒャエル作戦の独の砲は約6,500門・迫撃砲約3,500門(中:Wikipedia)で、英の第3・第5軍の砲の2倍を超えた(比は TODO(要裏取り):公刊戦史)。
    # 英の野砲旅団2(36門)に対して、独の野砲兵大隊6(72門)で置いた。迫撃砲は入れていない
    unit("de-art-a", "de", "de-art-abt-1918", S.offset(P["stquentin"], 1500, 2500), 270),
    unit("de-art-b", "de", "de-art-abt-1918", S.offset(P["stquentin"], 1500, 800), 270),
    unit("de-art-c", "de", "de-art-abt-1918", S.offset(P["stquentin"], 1500, -800), 270),
    unit("de-art-d", "de", "de-art-abt-1918", S.offset(P["stquentin"], 1500, -2500), 270),
    unit("de-art-e", "de", "de-art-abt-1918", S.offset(P["stquentin"], 2500, 1600), 270),
    unit("de-art-f", "de", "de-art-abt-1918", S.offset(P["stquentin"], 2500, -1600), 270),
]
# 突撃の師団(Angriffsdivision)は冬の間に選んだ兵で突撃隊の戦い方を訓練した(中:Wikipedia『Stormtrooper』)。古参とする
for u in units:
    if u["id"] in ("de-ir-a", "de-ir-b", "de-ir-c"):
        u["training"] = "veteran"
# 塹壕線(trench。築城の地形):独の出発線(1917年からのヒンデンブルク線の前)。英の前方地帯・戦闘地帯は築きかけなので塹壕線にしない。
# 南北の長さと位置は概略(TODO(要裏取り))
S.terrain("X", "trench")
S.line([(MH[0] + 2300, MH[1] - 3500), (MH[0] + 2300, P["francilly"][1] + 2300)], "X")
# 両軍の線の間は砲弾穴の地帯(1917年からの戦場。幅は線の間のまま=概略)
S.terrain("C", "cratered")
S.rect((FWD_X + 250, MH[1] - 3500), (MH[0] + 2050, P["francilly"][1] + 1500), "C")
S.mark(P["francilly"], "T", 0)  # 前方地帯の線の上の村

# 増援:独の第2線の師団の連隊(昼過ぎ)と英の軍団の予備の旅団(夕方)。時刻・大きさは TODO(要裏取り)
E, W = S.nodes["e_edge"], S.nodes["w_edge"]
reinforcements = [
    L([("turn", 7), ("id", "de-ir-d"), ("side", "de"), ("toe", "de-ir-1918"), ("x", E["x"]), ("y", E["y"]), ("facing", 270)]),
    L([("turn", 10), ("id", "uk-res-bde"), ("side", "uk"), ("toe", "uk-inf-bde-1918"), ("x", W["x"]), ("y", W["y"]), ("facing", 90), ("strength", 0.8)]),
]

objectives = [
    objective("mh", "マンチェスター・ヒル", MH, 2, "uk", 400),
    objective("francilly", "フランシリー=セランシー", P["francilly"], 1, "uk"),
    objective("holnon", "オルノン", P["holnon"], 2, "uk"),
    objective("savy", "サヴィ", P["savy"], 2, "uk"),
    objective("stquentin", "サン=カンタン", P["stquentin"], 1, "de", 800),
]

S.fill_terrain(19180321, hill=0.06, forest=0.06, scale_m=2000, keep=[(u["x"], u["y"]) for u in units] + [(o["x"], o["y"]) for o in objectives])

scenario = L(
    [
        ("id", "michael-1918-03-21"),
        ("name", "ミヒャエル作戦の初日 1918年3月21日(v0・概略図)"),
        (
            "description",
            "独の春季攻勢の初日。5時間の嵐の砲撃の後、突撃隊が朝霧の中を英第5軍の前方地帯へ入る。"
            "マンチェスター・ヒルの堡塁を囲んで抜き、日のあるうちに戦闘地帯(オルノン・サヴィ)まで届くか。",
        ),
        (
            "notes",
            "v0。高地・森は概略の自動生成で、史実の地形ではない。地図は座標が確かめられた4つの町と村、概略の位置のマンチェスター・ヒルと両軍の塹壕線。"
            "独の砲撃は前もって標定した地点で表す(ブルフミュラーの砲撃は試射をせずに撃った)。朝の霧は11時に晴れる予定(時刻は仮置き)。"
            "部隊は国ごとの実数の編制表(定数)。師団・部隊の名前・砲の数・増援は仮置き。根拠は docs/research/michael-1918-03.md。"
            "作り直しは tools/scenarios/build_michael_1918_03_21.py。",
        ),
        (
            "packs",
            L(
                [
                    ("rules", "ww1"),
                    ("branches", "ww1-korea"),
                    ("weapons", ["ww1-korea-generic", "uk", "de"]),
                    ("toe", ["ww1-korea-generic", "uk", "de"]),
                ]
            ),
        ),
        ("sides", [L([("id", "de"), ("name", "ドイツ軍")]), L([("id", "uk"), ("name", "英軍")])]),
        ("time", L([("turnSeconds", 3600), ("stepSeconds", 60), ("startHour", 5), ("startDate", "1918-03-21")])),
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
                                # 独軍:堡塁と前方地帯を取れば限定的(史実はここまで)、戦闘地帯の2つの村も取れば決定的(ゲームの設計)
                                ("de", L([("decisive", L([("required", ["mh", "francilly", "holnon", "savy"])])), ("limited", L([("required", ["mh", "francilly"])])), ("urgency", 1.0)])),
                                # 英軍:堡塁を保てば限定的、前方地帯をみな保てば決定的
                                ("uk", L([("decisive", L([("required", ["mh", "francilly", "holnon", "savy"])])), ("limited", L([("required", ["mh"])]))])),
                            ]
                        ),
                    ),
                    ("commandPoints", L([("de", 4), ("uk", 3)])),
                    # 濃い朝霧(中:Wikipedia ほか)。晴れた時刻は TODO(要裏取り)
                    ("weather", L([("initial", "fog"), ("changeChancePerHour", 0.0), ("minHoursBetweenChanges", 3), ("improveChance", 0.5), ("allowed", ["fog", "overcast"]), ("schedule", [L([("turn", 7), ("weather", "overcast"), ("allowed", ["overcast", "clear"])])])])),
                    # 独の砲撃は試射なしで英の線と堡塁へ(ブルフミュラー・プルコフスキーの方式。中:Wikipedia)
                    ("preRegistered", L([("de", [L([("x", MH[0]), ("y", MH[1])]), L([("x", FWD_X), ("y", P["francilly"][1])]), L([("x", BZ_X), ("y", P["holnon"][1] - 1500)]), L([("x", BZ_X), ("y", P["savy"][1])])])])),
                    ("reinforcements", reinforcements),
                ]
            ),
        ),
        ("units", units),
        (
            "depots",
            [
                L([("id", "uk-w"), ("side", "uk"), ("nodeId", "w_edge"), ("ammoT", 200), ("fuelT", 20)]),
                L([("id", "de-e"), ("side", "de"), ("nodeId", "e_edge"), ("ammoT", 300), ("fuelT", 20)]),
            ],
        ),
    ]
)
scenario["historicalOutcome"] = L(
    [
        ("winner", "de"),
        ("level", "limited"),
        ("summary", "霧の中で前方地帯の堡塁は間を抜かれて囲まれ、マンチェスター・ヒルは11:30に囲まれて16:00に降った(エルストブ中佐は戦死し、ヴィクトリア十字章)。英は初日に約38,500名(うち捕虜約21,000)を失ったが、戦闘地帯の多くはこの日は保った。"),
    ]
)
apply_names(scenario, {
    "uk-16-man": "第16マンチェスター大隊",
    "uk-fwd-n": "前方地帯の大隊(北)",
    "uk-bz-bde": "戦闘地帯の旅団",
    "uk-30-mg": "第30機関銃大隊",
    "uk-rfa-a": "野砲旅団 甲",
    "uk-rfa-b": "野砲旅団 乙",
    "uk-res-bde": "軍団の予備の旅団",
    "de-ir-a": "突撃の連隊(北)",
    "de-ir-b": "突撃の連隊(中)",
    "de-ir-c": "突撃の連隊(南)",
    "de-ir-d": "第2線の連隊",
    "de-art-a": "砲兵 甲",
    "de-art-b": "砲兵 乙",
    "de-art-c": "砲兵 丙",
    "de-art-d": "砲兵 丁",
    "de-art-e": "砲兵 戊",
    "de-art-f": "砲兵 己",
})
# 上級部隊。独の師団の割り当ては確かめられないので仮のまとめ(師団直轄は足さない)
scenario["formations"] = formations(
    scenario,
    [
        ("uk-30d", "第30師団", "uk", None, ["uk-30-mg", "uk-rfa-a", "uk-rfa-b"]),
        ("uk-90b", "第90旅団", "uk", "uk-30d", ["uk-16-man", "uk-fwd-n", "uk-bz-bde"]),
        ("uk-res", "軍団の予備", "uk", None, ["uk-res-bde"]),
        ("de-18a", "独第18軍の突撃部隊", "de", None, ["de-ir-a", "de-ir-b", "de-ir-c", "de-ir-d", "de-art-a", "de-art-b", "de-art-c", "de-art-d", "de-art-e", "de-art-f"]),
    ],
)
# 英の師団直轄の工兵・捜索は足さない(英の1918年の野戦工兵中隊・騎兵の編制表がまだなく、1941年のものになるため。TODO(要裏取り))
__import__("divisional_troops").SKIP["michael-1918-03-21"] = {"第30師団"}
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {MAX_TURNS} ターン)")
