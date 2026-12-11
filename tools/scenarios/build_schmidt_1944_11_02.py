#!/usr/bin/env python3
"""
ヒュルトゲンの森・シュミット 1944年11月2〜4日 のシナリオファイル(v0・概略図)を作る。

    python3 tools/scenarios/build_schmidt_1944_11_02.py

出力: data/scenarios/schmidt-1944-11-02.json

米第28歩兵師団(コータ)がヒュルトゲンの森を抜けてシュミットを攻めた戦い。
第112歩兵連隊がフォッセナックを取り、カル川の谷の細いけもの道(カル・トレイル)を下ってコマーシャイトとシュミットへ出た。
戦車はけもの道をほとんど通れず、4日に独の第116装甲師団・第89歩兵師団の反撃でシュミットを失い、コマーシャイトも保てなかった。
北の第109・南の第110歩兵連隊は森の中の陣地の前で止まった。
部隊は国ごとの実数の編制表。この環境では資料を確かめていない。位置・兵力・戦力の割合の多くは TODO(要裏取り)。
根拠と残りの裏取りは docs/research/schmidt-1944-11.md。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import apply_names, formations, objective, Sketch, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/schmidt-1944-11-02.json"

S = Sketch(origin=(50.668, 6.375), cols=64, rows=48)  # 16km × 12km

# 村(緯度, 経度)。どれも町の記事の座標の概略(TODO(要裏取り):1944年の地図で確かめる)
PLACES = L(
    [
        ("germeter", ("ゲルメーター", 50.672, 6.343)),
        ("vossenack", ("フォッセナック", 50.666, 6.360)),
        ("kommerscheidt", ("コマーシャイト", 50.655, 6.383)),
        ("schmidt", ("シュミット", 50.648, 6.402)),
        ("huertgen", ("ヒュルトゲン", 50.703, 6.370)),
        ("harscheidt", ("ハーシャイト", 50.643, 6.420)),
        ("simonskall", ("ジモンスカル", 50.648, 6.360)),
        ("raffelsbrand", ("ラッフェルスブラント", 50.650, 6.330)),
    ]
)
P = {k: S.at(v[1], v[2]) for k, v in PLACES.items()}
GE, VO, KO, SC, HU, HA, SI, RA = (P[k] for k in PLACES)

# ヒュルトゲンの森:針葉樹の密な森が地図のほとんどを覆う。村のまわりと、フォッセナック〜シュミットの尾根の上は開けた畑(森の縁は概略。TODO(要裏取り))
S.terrain("F", "forest")
S.rect((0, 0), (S.width, S.height), "F")
S.terrain("P", "plain")
for p, r in ((GE, 3), (VO, 3), (KO, 3), (SC, 4), (HU, 3), (HA, 3), (RA, 2)):
    S.mark(p, "P", r)
# フォッセナックの尾根の上の畑(独の砲兵から見下ろされた)・シュミットの台地(東のルール川のダムの方へ開ける)
S.line([GE, VO], "P", 3)
S.line([KO, SC, HA], "P", 4)
# カル川:フォッセナックとコマーシャイトの間の深い谷。谷の斜面は急で、渡れるのはけもの道の橋だけ(川の線は概略)
S.terrain("R", "river")
S.line([S.at(50.700, 6.345), S.at(50.672, 6.365), S.at(50.660, 6.372), S.at(50.648, 6.362), S.at(50.630, 6.355)], "R")
S.terrain("H", "hill")
S.line([S.at(50.690, 6.352), S.at(50.668, 6.370), S.at(50.652, 6.366)], "H", 1)  # 谷の急な斜面(峻険ではないが車両は遅い)
S.terrain("T", "town")
for p in (GE, VO, KO, SC, HU, HA):
    S.mark(p, "T", 0)

for k in P:
    S.node(k, P[k])
S.node("w_edge", S.snap((0, GE[1])))  # 米:ツヴァイフォール・ローテ・エルデ方面
S.node("sw_edge", S.snap((0, RA[1] - 2000)))  # 米:南(第110連隊の後ろ)
S.node("n_edge", S.snap((HU[0], S.height)))  # 独:北(ヒュルトゲン・クラインハウ)
S.node("e_edge", S.snap((S.width, HA[1])))  # 独:東(ニデッゲン・ルール川)
S.node("se_edge", S.snap((S.width, 2000)))  # 独:南東(シュテッケンボルン方面)
for a, b in [
    ("w_edge", "germeter"), ("germeter", "vossenack"), ("germeter", "huertgen"), ("huertgen", "n_edge"),
    ("vossenack", "kommerscheidt"),  # カル・トレイル(けもの道。表していない:細さ)
    ("kommerscheidt", "schmidt"), ("schmidt", "harscheidt"), ("harscheidt", "e_edge"), ("schmidt", "se_edge"),
    ("sw_edge", "raffelsbrand"), ("raffelsbrand", "simonskall"), ("simonskall", "kommerscheidt"),
]:
    S.road(a, b)

# 時間:2日 09:00 に攻撃(砲撃は08:00から)。昼は 08:00〜17:00 の9ターン、夜は 17:00〜翌08:00 の1ターン(15時間)。3日間
# TODO(要裏取り):攻撃の開始(09:00 とする資料が多い)・日の出と日の入り
DAY1 = 8  # 2日 09:00〜17:00
DAY = 9
NIGHT_HOURS = 15
MAX_TURNS = DAY1 + 1 + DAY + 1 + DAY

units = [
    # ===== 米:第28歩兵師団(コータ)=====
    # 部隊1つ ≒ 連隊。第112連隊は大隊ごとに分けて、連隊の編制表に戦力の割合を掛けて表す(仮置き)
    unit("us-112-2", "us", "us-ir-1944", S.offset(GE, -800, 300), 90, strength=0.35, training="green"),  # フォッセナックへ
    unit("us-112-13", "us", "us-ir-1944", S.offset(GE, -1500, -800), 90, strength=0.65, training="green"),  # 1・3大隊:カル・トレイルからシュミットへ
    unit("us-109", "us", "us-ir-1944", S.offset(GE, -400, 2200), 45, strength=0.8, training="green"),  # 北:ヒュルトゲンへ向かう森
    unit("us-110", "us", "us-ir-1944", S.offset(RA, -2000, -500), 90, strength=0.8, training="green"),  # 南:ジモンスカル・ラッフェルスブラントの森
    unit("us-707tk", "us", "us-tank-bn-1944", S.offset(GE, -2500, 0), 90, strength=0.8),
    unit("us-893td", "us", "us-td-bn-m10", S.offset(GE, -3000, -1000), 90, strength=0.8),
    unit("us-art", "us", "us-divarty-1944", S.offset(GE, -4500, -500), 90, strength=0.9),
    unit("us-eng", "us", "us-ecb-1944", S.offset(GE, -3500, 500), 90, strength=0.8),
    # ===== 独:第74軍団(シュトラウベ)=====
    # 第275歩兵師団(シュミット)は弱った師団で、守りは薄かった。森の中の陣地・地雷(地雷は表していない)。戦力は**仮置き**
    unit("de-275-n", "de", "de-gr-1944", S.offset(GE, 900, 1800), 225, strength=0.65, entrenchment=3),
    unit("de-275-v", "de", "de-gr-bn-1944", S.offset(VO, 700, 900), 250, strength=0.6, entrenchment=3),
    unit("de-275-c", "de", "de-gr-bn-1944", S.offset(VO, 1600, -300), 270, strength=0.6, entrenchment=3),
    unit("de-275-s", "de", "de-gr-1944", S.offset(RA, 900, 300), 270, strength=0.65, entrenchment=3),
    unit("de-275-sc", "de", "de-gr-bn-1944", S.offset(SC, 300, 0), 270, strength=0.5, training="green", entrenchment=1),
    # 砲兵:ブランデンベルク・ベルクシュタインの尾根とルール川の東から、開けたフォッセナックの尾根を見下ろして撃った
    unit("de-art", "de", "de-art-regt-1944", S.offset(HA, 2500, 500), 270, strength=0.9),
    unit("de-art-n", "de", "de-art-regt-1944", S.offset(HU, 2500, 1000), 225, strength=0.6),
]

objectives = [
    objective("schmidt", "シュミット", SC, 3, "de", 700),
    objective("kommerscheidt", "コマーシャイト", KO, 2, "de", 600),
    objective("vossenack", "フォッセナック", VO, 2, "de", 600),
    objective("germeter", "ゲルメーター", GE, 1, "us", 500),
]

S.fill_terrain(19441102, hill=0.05, forest=0.0, scale_m=2000, keep=[(u["x"], u["y"]) for u in units] + [(o["x"], o["y"]) for o in objectives])

# 地雷:森の中の陣地の前と、カル川の谷のけもの道。ヒュルトゲンの森は対人地雷(S 地雷)で知られる(位置と密度は概略。TODO(要裏取り):Miller『A Dark and Bloody Ground』・MacDonald『The Siegfried Line Campaign』)
def mines(mid, a, b, kind="mixed", density="standard"):
    clamp = lambda v, hi: max(0, min(hi, round(v)))  # noqa: E731
    return L([("id", mid), ("side", "de"), ("kind", "minefield"), ("mines", kind), ("density", density),
              ("from", L([("x", clamp(a[0], S.width)), ("y", clamp(a[1], S.height))])), ("to", L([("x", clamp(b[0], S.width)), ("y", clamp(b[1], S.height))]))])


MINES = [
    mines("mines-n", S.offset(GE, 0, 1500), S.offset(GE, 1500, 2600), "ap"),
    mines("mines-v", S.offset(VO, 300, 400), S.offset(VO, 300, 1500), "ap"),
    mines("mines-s", S.offset(RA, 400, -800), S.offset(RA, 400, 1200), "ap"),
    mines("mines-kall", S.offset(KO, -900, 600), S.offset(KO, -600, -600), "at", "light"),
]


def rein(turn, uid, side, toe, p, facing, **extra):
    q = S.snap(p)
    return L([("turn", turn), ("id", uid), ("side", side), ("toe", toe), ("x", q[0]), ("y", q[1]), ("facing", facing)] + list(extra.items()))


reinforcements = [
    # 第116装甲師団(ヴァルデンブルク):11月2日はモーデル・ブランデンベルガーらが図上演習をしていたシュレンダーハン城からすぐに向かわせた。
    # 3日の午後から東・南東から着き、4日の朝にシュミットへ反撃した(TODO(要裏取り):着いた時刻と順)
    rein(DAY1 + 1 + 2, "de-116-pz", "de", "de-pz4-abt-1944", (S.width - 400, HA[1] + 1000), 270, strength=0.8, training="veteran"),
    rein(DAY1 + 1 + 4, "de-116-pgr", "de", "de-pzgr-regt-1944", (S.width - 400, 2500), 300, strength=0.7, training="veteran"),
    # 第89歩兵師団の連隊:南東からシュミットへ
    rein(DAY1 + 1 + 6, "de-89-1056", "de", "de-gr-1944", (S.width - 400, 1500), 300, strength=0.7),
    # 米:第1031工兵の一部・第20工兵大隊がカル・トレイルを守り、直した(TODO(要裏取り))
]

scenario = L(
    [
        ("id", "schmidt-1944-11-02"),
        ("name", "ヒュルトゲンの森・シュミット 1944年11月2〜4日(v0・概略図)"),
        (
            "description",
            "米第28歩兵師団がヒュルトゲンの森を抜けてシュミットを攻める。第112連隊はフォッセナックを取り、カル川の深い谷のけもの道を下ってコマーシャイトとシュミットへ出るが、"
            "戦車は谷を下りられず、独の第116装甲師団が駆けつける。米軍はシュミットとコマーシャイトを守り抜けば勝ち、独軍は谷の向こうから米軍を追い出せば勝ち。",
        ),
        (
            "notes",
            "v0。村・川・谷の位置は概略で、高地の一部は自動生成(史実の地形ではない)。カル・トレイルの細さ(車両が1両ずつしか通れない)・地雷・木の上で炸裂する砲弾は表していない。"
            "部隊は国ごとの実数の編制表(定数)に戦力の割合を掛けた仮置きで、第112連隊は大隊ごとに分けた。勝利条件・指揮ポイント・補給量は仮置き。"
            "根拠は docs/research/schmidt-1944-11.md。作り直しは tools/scenarios/build_schmidt_1944_11_02.py。",
        ),
        ("packs", L([("rules", "ww1-korea"), ("branches", "ww1-korea"), ("weapons", ["ww1-korea-generic", "us", "de"]), ("toe", ["ww1-korea-generic", "us", "de"])])),
        ("sides", [L([("id", "us"), ("name", "米軍")]), L([("id", "de"), ("name", "ドイツ軍")])]),
        ("time", L([("turnSeconds", 3600), ("stepSeconds", 60), ("startHour", 9), ("startDate", "1944-11-02")])),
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
                                # 米:シュミットとコマーシャイトを最後に持てば決定的、コマーシャイトとフォッセナックで限定的
                                ("us", L([("decisive", L([("required", ["schmidt", "kommerscheidt"])])), ("limited", L([("required", ["kommerscheidt", "vossenack"])])), ("urgency", 0.7)])),
                                # 独:シュミット・コマーシャイト・フォッセナックで決定的、シュミットとコマーシャイトで限定的(史実:シュミット・コマーシャイトを取り戻し、フォッセナックは米が保った)
                                ("de", L([("decisive", L([("required", ["schmidt", "kommerscheidt", "vossenack"])])), ("limited", L([("required", ["schmidt", "kommerscheidt"])]))])),
                            ]
                        ),
                    ),
                    ("commandPoints", L([("us", 5), ("de", 4)])),
                    # 天候:11月初めの冷たい雨と低い雲。米の戦闘爆撃機はほとんど飛べなかった
                    ("weather", L([("initial", "overcast"), ("changeChancePerHour", 0.08), ("minHoursBetweenChanges", 3), ("improveChance", 0.4), ("allowed", ["overcast", "rain", "fog"])])),
                    ("night", L([("turn", DAY1 + 1), ("hours", NIGHT_HOURS), ("everyTurns", DAY + 1)])),
                    ("reinforcements", reinforcements),
                    ("obstacles", MINES),
                ]
            ),
        ),
        ("units", units),
        (
            "depots",
            [
                L([("id", "us-w"), ("side", "us"), ("nodeId", "w_edge"), ("ammoT", 300), ("fuelT", 80), ("ammoPerDayT", 120), ("fuelPerDayT", 30)]),
                L([("id", "de-e"), ("side", "de"), ("nodeId", "e_edge"), ("ammoT", 150), ("fuelT", 40), ("ammoPerDayT", 50), ("fuelPerDayT", 15)]),
                L([("id", "de-n"), ("side", "de"), ("nodeId", "n_edge"), ("ammoT", 80), ("fuelT", 20), ("ammoPerDayT", 30), ("fuelPerDayT", 5)]),
            ],
        ),
    ]
)
scenario["historicalOutcome"] = L(
    [
        ("winner", "de"),
        ("level", "limited"),
        ("summary", "第112連隊は3日にシュミットを取ったが、4日の第116装甲師団の反撃で失い、8日までにコマーシャイトからもカル川の向こうへ退いた。フォッセナックは保った。第28師団の損害は約6,000人。"),
    ]
)
apply_names(scenario, {
    "us-112-2": "第112歩兵連隊 第2大隊",
    "us-112-13": "第112歩兵連隊 第1・第3大隊",
    "us-109": "第109歩兵連隊",
    "us-110": "第110歩兵連隊",
    "us-707tk": "第707戦車大隊",
    "us-893td": "第893戦車駆逐大隊",
    "us-art": "第28歩兵師団砲兵",
    "us-eng": "第1171工兵群(第20工兵大隊)",
    "de-275-n": "第275歩兵師団の連隊(北)",
    "de-275-v": "第275歩兵師団の大隊(フォッセナックの北)",
    "de-275-c": "第275歩兵師団の大隊(カル川)",
    "de-275-s": "第275歩兵師団の連隊(南)",
    "de-275-sc": "シュミットの守備隊",
    "de-art": "第74軍団の砲兵(東)",
    "de-art-n": "第74軍団の砲兵(北)",
    "de-116-pz": "第116装甲師団 第16戦車連隊",
    "de-116-pgr": "第116装甲師団の装甲擲弾兵連隊",
    "de-89-1056": "第89歩兵師団 第1056擲弾兵連隊",
})
scenario["formations"] = formations(
    scenario,
    [
        ("us-28id", "第28歩兵師団", "us", None, ["us-109", "us-110", "us-707tk", "us-893td", "us-art", "us-eng"]),
        ("us-112", "第112歩兵連隊", "us", "us-28id", ["us-112-2", "us-112-13"]),
        ("de-lxxiv", "第74軍団", "de", None, ["de-art", "de-art-n"]),
        ("de-275", "第275歩兵師団", "de", "de-lxxiv", ["de-275-n", "de-275-v", "de-275-c", "de-275-s", "de-275-sc"]),
        ("de-116", "第116装甲師団", "de", "de-lxxiv", ["de-116-pz", "de-116-pgr"]),
        ("de-89", "第89歩兵師団", "de", "de-lxxiv", ["de-89-1056"]),
    ],
)

# 第28師団は工兵・砲兵を書いた。独の師団はどれも弱った師団で、直轄の部隊を自動で足すと多すぎる
__import__("divisional_troops").SKIP["schmidt-1944-11-02"] = {"第28歩兵師団", "第275歩兵師団", "第116装甲師団", "第89歩兵師団"}
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {MAX_TURNS} ターン)")
