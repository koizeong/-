#!/usr/bin/env python3
"""
サン=ミエルの戦い 1918年9月12日 のシナリオファイル(v0・概略図)を作る。

    python3 tools/scenarios/build_saint_mihiel_1918_09_12.py

出力: data/scenarios/saint-mihiel-1918-09-12.json

米第1軍が初めて軍として戦った攻勢の初日。4年続いたサン=ミエル突出部の南の面を、第4軍団の第1・第42師団が
夜明け前の砲撃の後に攻め、ルノー FT の軽戦車(第304戦車旅団)が付いた。前の日までの雨で地面はぬかるみ、
独の A 軍支隊 C は突出部から引き揚げ始めていた(ローキ作戦)。昼過ぎにパンヌ・ノンサールが落ち、
翌朝に西の面から来た第26師団とヴィニュル近くで手をつないで突出部を閉じた。
第一次大戦のルールパック ww1 を使う。部隊は国ごとの実数の編制表(data/toe/us.json・de.json・fr.json)。
根拠と残りの裏取りは docs/research/saint-mihiel-1918-09.md。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import apply_names, Sketch, objective, unit  # noqa: E402
from common import formations  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/saint-mihiel-1918-09-12.json"

S = Sketch(origin=(48.920, 5.770), cols=56, rows=64)  # 14km × 16km

# 村(緯度, 経度)。位置はおよその座標(TODO(要裏取り):IGN の地図・ABMC の地図で確かめる)。
TOWNS = L(
    [
        ("seicheprey", ("セシュプレ", 48.874, 5.790)),
        ("stbaussant", ("サン=ボーサン", 48.892, 5.792)),
        ("essey", ("エセ", 48.916, 5.817)),
        ("pannes", ("パンヌ", 48.925, 5.795)),
        ("nonsard", ("ノンサール", 48.935, 5.760)),
        ("heudicourt", ("ウディクール", 48.937, 5.712)),
        ("vigneulles", ("ヴィニュル", 48.982, 5.708)),
        ("xivray", ("グジヴレ", 48.868, 5.735)),
    ]
)
P = {k: S.at(v[1], v[2]) for k, v in TOWNS.items()}
S.terrain("T", "town")
for k in P:
    S.mark(P[k], "T", 0)

# 両軍の線:米の出発線はセシュプレの北、独の第1線(ヴィルヘルム陣地)はサン=ボーサンの南。
# 4年の陣地戦の塹壕線と、その間の砲弾穴の地帯。線の位置と長さは概略(TODO(要裏取り):ABMC の地図)
US_Y = P["seicheprey"][1] + 600
DE_Y = P["stbaussant"][1] - 900
X0, X1 = P["xivray"][0] - 1500, P["essey"][0] + 2500
S.terrain("C", "cratered")
S.rect((X0, US_Y + 250), (X1, DE_Y - 250), "C")
S.terrain("X", "trench")
S.line([(X0, DE_Y), (X1, DE_Y)], "X")

for k in P:
    S.node(k, P[k])
S.node("s_edge", S.snap((P["seicheprey"][0], 0)))  # 米軍の後方(トゥールの方)
S.node("sw_edge", S.snap((P["xivray"][0], 0)))
S.node("n_edge", S.snap((P["vigneulles"][0], S.height)))  # 独軍の後方(ヴォエヴル平野の北、ミシェル陣地の方)
S.node("ne_edge", S.snap((S.width, P["essey"][1] + 3000)))  # 独軍の北東(ティオクール・ミシェル陣地の方)
S.node("w_edge", S.snap((0, P["vigneulles"][1])))  # 西(突出部の先・サン=ミエルの方)
for a, b in [
    ("s_edge", "seicheprey"),
    ("sw_edge", "xivray"),
    ("seicheprey", "stbaussant"),
    ("stbaussant", "essey"),
    ("stbaussant", "pannes"),
    ("essey", "pannes"),
    ("essey", "ne_edge"),
    ("xivray", "nonsard"),
    ("pannes", "nonsard"),
    ("nonsard", "heudicourt"),
    ("heudicourt", "vigneulles"),
    ("vigneulles", "n_edge"),
    ("vigneulles", "w_edge"),
    ("heudicourt", "w_edge"),
]:
    S.road(a, b)

# 時間:12日 05:00(歩兵の発進。砲撃は01:00から)〜19:00 の15ターン、20:00〜翌05:00 の夜1ターン、13日 05:00〜07:00 の3ターン
# (中:Wikipedia・ABMC。突出部が閉じたのは13日の朝)
DAY1 = 15
NIGHT_HOURS = 9
MAX_TURNS = DAY1 + 1 + 3

SB, ES, PA, NO, VI = P["stbaussant"], P["essey"], P["pannes"], P["nonsard"], P["vigneulles"]
units = [
    # 米第4軍団(ディッカーマン少将)の第1師団(西)と第42師団(東)。連隊は1918年の歩兵連隊の定数。出発線の位置は概略(TODO(要裏取り))
    # 第1師団:第1旅団(第16・第18歩兵連隊)・第2旅団(第26・第28歩兵連隊)。第2旅団が第1線(中:ABMC。どの連隊が前かは TODO(要裏取り))
    unit("us-26ir", "us", "us-ir-1918", (P["xivray"][0] + 1200, US_Y), 0, entrenchment=1),
    unit("us-28ir", "us", "us-ir-1918", (P["xivray"][0] + 3000, US_Y), 0, entrenchment=1),
    unit("us-16ir", "us", "us-ir-1918", (P["xivray"][0] + 1200, US_Y - 1800), 0),
    unit("us-18ir", "us", "us-ir-1918", (P["xivray"][0] + 3000, US_Y - 1800), 0),
    # 第42師団:第83旅団(第165・第166歩兵連隊)・第84旅団(第167・第168歩兵連隊)
    unit("us-167ir", "us", "us-ir-1918", (P["seicheprey"][0] + 900, US_Y), 0, entrenchment=1),
    unit("us-168ir", "us", "us-ir-1918", (P["seicheprey"][0] + 2700, US_Y), 0, entrenchment=1),
    unit("us-165ir", "us", "us-ir-1918", (P["seicheprey"][0] + 900, US_Y - 1800), 0),
    unit("us-166ir", "us", "us-ir-1918", (P["seicheprey"][0] + 2700, US_Y - 1800), 0),
    # 第304戦車旅団(パットン中佐)の第344・第345戦車大隊(ルノー FT)。第1師団と第42師団に付いた(TODO(要裏取り):どちらにどの大隊か・稼働数)
    unit("us-344tk", "us", "fr-ft-bn-1918", (P["seicheprey"][0] + 1800, US_Y - 800), 0),
    unit("us-345tk", "us", "fr-ft-bn-1918", (P["xivray"][0] + 2100, US_Y - 800), 0),
    # 師団砲兵(第1野砲旅団・第67野砲旅団)。75mm 野砲の大隊で置いた(155mm 榴弾砲・門数は TODO(要裏取り))
    unit("us-1fab", "us", "fr-art-grp-75", (P["xivray"][0] + 2000, US_Y - 2600), 0),
    unit("us-67fab", "us", "fr-art-grp-75", (P["seicheprey"][0] + 1800, US_Y - 2600), 0),
    # 軍団・軍の砲兵(仏の砲兵を含む。連合の砲は全体で約3,000門。この正面の分は TODO(要裏取り))
    unit("us-corps-art", "us", "fr-art-grp-75", (P["seicheprey"][0] - 600, US_Y - 2800), 0),
    # 独軍:突出部の南の面の守り。第1線は弱い師団(後備師団など)が薄く守り、引き揚げを始めていた。
    # 部隊の名前・数・戦力は仮置き(TODO(要裏取り):A 軍支隊 C の戦闘序列。第10師団・第77予備師団・第5後備師団などの名が挙がる)
    unit("de-front-w", "de", "de-ir-1918", (P["xivray"][0] + 2000, DE_Y), 180, entrenchment=3, strength=0.25, morale=0.35, training="green"),
    unit("de-front-e", "de", "de-ir-1918", (P["seicheprey"][0] + 1800, DE_Y), 180, entrenchment=3, strength=0.25, morale=0.35, training="green"),
    unit("de-stbaussant", "de", "de-ir-1918", SB, 180, entrenchment=2, strength=0.3, morale=0.45, training="green"),
    unit("de-essey", "de", "de-ir-1918", ES, 180, entrenchment=2, strength=0.3, morale=0.5),
    unit("de-nonsard", "de", "de-ir-1918", NO, 180, entrenchment=1, strength=0.3, morale=0.5),
    # 独の砲兵(多くは引き揚げの途中。数は TODO(要裏取り))
    unit("de-art-a", "de", "de-art-abt-1918", S.offset(PA, -1500, 2500), 180),
    unit("de-art-b", "de", "de-art-abt-1918", S.offset(ES, 1500, 2500), 180),
]

# 有刺鉄線:独の第1線の前の深い鉄条網(米の歩兵は鋏とバンガロール爆薬筒で抜き、砲撃は少ししか切れなかった。中:Wikipedia)。
# 航空写真で位置は知られていた。長さ・帯の数は概略
def wire(wid, x0, x1):
    return L([("id", wid), ("side", "de"), ("kind", "wire"), ("density", "dense"),
              ("from", L([("x", x0), ("y", DE_Y - 400)])), ("to", L([("x", x1), ("y", DE_Y - 400)])), ("known", True)])


WIRE = [
    wire("wire-w", X0 + 200, X0 + 2000),
    wire("wire-c", X0 + 2000, X0 + 3800),
    wire("wire-e", X0 + 3800, X0 + 5600),
    wire("wire-ee", X0 + 5600, X1 - 200),
]

# 増援:米第1師団の後ろの予備(第3師団は軍団の予備。TODO(要裏取り):投入の有無)と、独の後方からの部隊(時刻・大きさは TODO(要裏取り))
N, NE = S.nodes["n_edge"], S.nodes["ne_edge"]
reinforcements = [
    L([("turn", 8), ("id", "de-res-a"), ("side", "de"), ("toe", "de-ir-1918"), ("x", NE["x"]), ("y", NE["y"]), ("facing", 225), ("strength", 0.6)]),
    L([("turn", 10), ("id", "de-res-b"), ("side", "de"), ("toe", "de-ir-1918"), ("x", N["x"]), ("y", N["y"]), ("facing", 180), ("strength", 0.5)]),
]

objectives = [
    objective("stbaussant", "サン=ボーサン", SB, 1, "de"),
    objective("essey", "エセ", ES, 2, "de"),
    objective("pannes", "パンヌ", PA, 2, "de"),
    objective("nonsard", "ノンサール", NO, 2, "de"),
    objective("vigneulles", "ヴィニュル", VI, 3, "de", 600),
]

# 概略の地形(高地・森)を自動で敷く。ヴォエヴル平野は平らで、北西の端にコート・ド・ムーズの丘がある。
# 位置を確かめた丘・森はないので、高地・森はシードから作ったおよその姿(史実の地形ではない)
S.fill_terrain(19180912, hill=0.04, forest=0.10, scale_m=2000, keep=[(u["x"], u["y"]) for u in units] + [(o["x"], o["y"]) for o in objectives])

scenario = L(
    [
        ("id", "saint-mihiel-1918-09-12"),
        ("name", "サン=ミエルの戦い 1918年9月12日(v0・概略図)"),
        (
            "description",
            "米第1軍の最初の攻勢。4時間の砲撃の後、雨でぬかるんだ野を第1・第42師団がルノー FT の軽戦車とともに突出部の南の面へ進む。"
            "鉄条網を抜き、引き揚げにかかる独軍を追ってヴィニュルまで届くか。",
        ),
        (
            "notes",
            "v0。高地・森は概略の自動生成で、史実の地形ではない。村の位置・両軍の線・鉄条網はおよその座標。"
            "部隊は国ごとの実数の編制表(定数)。独軍の部隊の名前・戦力・砲の数・増援は仮置き。"
            "根拠は docs/research/saint-mihiel-1918-09.md。作り直しは tools/scenarios/build_saint_mihiel_1918_09_12.py。",
        ),
        (
            "packs",
            L(
                [
                    ("rules", "ww1"),
                    ("branches", "ww1-korea"),
                    ("weapons", ["ww1-korea-generic", "us", "de", "fr"]),
                    ("toe", ["ww1-korea-generic", "us", "de", "fr"]),
                ]
            ),
        ),
        ("sides", [L([("id", "us"), ("name", "米軍")]), L([("id", "de"), ("name", "ドイツ軍")])]),
        ("time", L([("turnSeconds", 3600), ("stepSeconds", 60), ("startHour", 5), ("startDate", "1918-09-12")])),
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
                                # 米軍:エセ・パンヌを取れば限定的、ノンサールとヴィニュルも取れば決定的(史実は13日の朝にヴィニュルへ)
                                ("us", L([("decisive", L([("required", ["essey", "pannes", "nonsard", "vigneulles"])])), ("limited", L([("required", ["essey", "pannes"])])), ("urgency", 1.0)])),
                                # 独軍:ノンサールとヴィニュルを保てば限定的(引き揚げの道を残す)、パンヌも保てば決定的
                                ("de", L([("decisive", L([("required", ["pannes", "nonsard", "vigneulles"])])), ("limited", L([("required", ["nonsard", "vigneulles"])]))])),
                            ]
                        ),
                    ),
                    ("commandPoints", L([("us", 10), ("de", 5)])),
                    # 前の日までの雨で地面はぬかるみ、朝は雨と霧(中:Wikipedia・ABMC)。ぬかるみの度合いは仮置き
                    ("weather", L([("initial", "rain"), ("changeChancePerHour", 0.08), ("minHoursBetweenChanges", 3), ("improveChance", 0.6), ("allowed", ["rain", "overcast", "clear"]), ("ground", L([("mud", 0.6), ("snow", 0)]))])),
                    # 米の砲撃は前もって標定した独の第1線へ(4時間の準備砲撃。中:Wikipedia)
                    ("preRegistered", L([("us", [L([("x", P["xivray"][0] + 2000), ("y", DE_Y + 300)]), L([("x", P["seicheprey"][0] + 1800), ("y", DE_Y + 300)]), L([("x", SB[0]), ("y", SB[1])])])])),
                    ("night", L([("turn", DAY1 + 1), ("hours", NIGHT_HOURS)])),
                    ("reinforcements", reinforcements),
                    ("obstacles", WIRE),
                ]
            ),
        ),
        ("units", units),
        (
            "depots",
            [
                L([("id", "us-s"), ("side", "us"), ("nodeId", "s_edge"), ("ammoT", 300), ("fuelT", 40), ("ammoPerDayT", 150), ("fuelPerDayT", 20)]),
                L([("id", "de-n"), ("side", "de"), ("nodeId", "n_edge"), ("ammoT", 100), ("fuelT", 20), ("ammoPerDayT", 40), ("fuelPerDayT", 5)]),
            ],
        ),
    ]
)
scenario["historicalOutcome"] = L(
    [
        ("winner", "us"),
        ("level", "decisive"),
        ("summary", "鉄条網は歩兵が鋏とバンガロール爆薬筒で抜き、独の第1線はほとんど持ちこたえなかった。昼過ぎにパンヌ・ノンサールが落ち、FT はノンサールからウディクールへ進んだ。翌朝、第1師団と西の面から来た第26師団がヴィニュル近くで手をつなぎ、突出部は閉じた。米は約7,000名を失い、独は約15,000名の捕虜を出した。"),
    ]
)
apply_names(scenario, {
    "us-16ir": "第16歩兵連隊",
    "us-18ir": "第18歩兵連隊",
    "us-26ir": "第26歩兵連隊",
    "us-28ir": "第28歩兵連隊",
    "us-165ir": "第165歩兵連隊",
    "us-166ir": "第166歩兵連隊",
    "us-167ir": "第167歩兵連隊",
    "us-168ir": "第168歩兵連隊",
    "us-344tk": "第344戦車大隊",
    "us-345tk": "第345戦車大隊",
    "us-1fab": "第1野砲旅団",
    "us-67fab": "第67野砲旅団",
    "us-corps-art": "軍団砲兵",
    "de-front-w": "第1線の守備隊(西)",
    "de-front-e": "第1線の守備隊(東)",
    "de-stbaussant": "サン=ボーサンの守備隊",
    "de-essey": "エセの守備隊",
    "de-nonsard": "ノンサールの守備隊",
    "de-art-a": "砲兵(西)",
    "de-art-b": "砲兵(東)",
    "de-res-a": "予備(北東)",
    "de-res-b": "予備(北)",
})
scenario["formations"] = formations(
    scenario,
    [
        ("us-4c", "第4軍団", "us", None, ["us-corps-art"]),
        ("us-1id", "第1師団", "us", "us-4c", ["us-1fab"]),
        ("us-1bde", "第1旅団", "us", "us-1id", ["us-16ir", "us-18ir"]),
        ("us-2bde", "第2旅団", "us", "us-1id", ["us-26ir", "us-28ir"]),
        ("us-42id", "第42師団", "us", "us-4c", ["us-67fab"]),
        ("us-83bde", "第83旅団", "us", "us-42id", ["us-165ir", "us-166ir"]),
        ("us-84bde", "第84旅団", "us", "us-42id", ["us-167ir", "us-168ir"]),
        ("us-304tb", "第304戦車旅団", "us", "us-4c", ["us-344tk", "us-345tk"]),
        ("de-aac", "A 軍支隊 C", "de", None, ["de-front-w", "de-front-e", "de-stbaussant", "de-essey", "de-nonsard", "de-art-a", "de-art-b", "de-res-a", "de-res-b"]),
    ],
)
# 独の師団直轄は足さない(師団の割り当てが確かめられず、上級部隊は仮のまとめのため。TODO(要裏取り))
__import__("divisional_troops").SKIP["saint-mihiel-1918-09-12"] = {"A 軍支隊 C"}
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {MAX_TURNS} ターン)")
