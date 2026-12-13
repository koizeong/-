#!/usr/bin/env python3
"""
第三次ハリコフ攻防戦の市街戦 1943年3月11〜13日 のシナリオファイル(v0・概略図)を作る。

    python3 tools/scenarios/build_kharkov_1943_03_11.py

出力: data/scenarios/kharkov-1943-03-11.json

マンシュタインの反撃の終わり。SS装甲軍団(ハウサー)のライプシュタンダルテが北から、ダス・ライヒが西からハリコフの市街へ入り、
ソ連の第3戦車軍(ルイバルコ)の残りと市の守備隊が街区ごとに守る。独軍は12日にジェルジンスキー広場まで進み、14日に市を取った。
部隊は国ごとの実数の編制表(data/toe/de.json・su.json)。この環境では資料を確かめていない。兵力・位置の多くは TODO(要裏取り)。
根拠と残りの裏取りは docs/research/kharkov-1943-03.md。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import apply_names, formations, objective, Sketch, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/kharkov-1943-03-11.json"

S = Sketch(origin=(50.025, 36.24), cols=80, rows=64)  # 20km × 16km

# 町の中の点(緯度, 経度)。ジェルジンスキー広場(今の自由広場)と南駅は町の記事の座標の概略。トラクター工場の位置は概略(TODO(要裏取り))
PLACES = L(
    [
        ("center", ("ジェルジンスキー広場", 49.9946, 36.2329)),
        ("station", ("南駅", 49.9897, 36.2061)),
        ("tractor", ("トラクター工場", 49.963, 36.330)),
        ("north", ("北の郊外(ベルゴロドへの道)", 50.045, 36.240)),
        ("west", ("西の郊外(リュボティンへの道)", 49.985, 36.150)),
    ]
)
P = {k: S.at(v[1], v[2]) for k, v in PLACES.items()}

# 市街:中心から西へ約5km・東へ約8km・南北へ約6km を町の地形に(概略。TODO(要裏取り):1943年の市街の広がり)
S.terrain("T", "town")
c = P["center"]
S.rect(S.offset(c, -5000, -3500), S.offset(c, 8500, 4500), "T")

# 道路(概略。点どうしを直線で結んだもの)
for k in P:
    S.node(k, P[k])
S.node("n_edge", S.snap((P["north"][0], S.height)))  # 独:ベルゴロド・デルガチ方面(ライプシュタンダルテ)
S.node("w_edge", S.snap((0, P["west"][1])))  # 独:リュボティン方面(ダス・ライヒ)
S.node("e_edge", S.snap((S.width, P["tractor"][1] + 2000)))  # ソ:チュグエフ方面(東の後方)
S.node("se_edge", S.snap((S.width, 0)))
for a, b in [
    ("n_edge", "north"), ("north", "center"), ("w_edge", "west"), ("west", "station"), ("station", "center"),
    ("center", "tractor"), ("tractor", "e_edge"), ("station", "se_edge"), ("west", "north"),
]:
    S.road(a, b)

# 時間:昼は 07:00〜18:00 の11ターン、夜は 18:00〜翌07:00 の13時間を1ターン。3日(11〜13日)
# TODO(要裏取り):1943年3月のハリコフの日の出・日の入り(当時の時刻帯)
DAY_TURNS = 11
PER_DAY = DAY_TURNS + 1
NIGHT_HOURS = 13
DAYS = 3
MAX_TURNS = (DAYS - 1) * PER_DAY + DAY_TURNS

N, W, CE, ST, TR = P["north"], P["west"], P["center"], P["station"], P["tractor"]
units = [
    # ===== 独:SS装甲軍団(ハウサー)=====
    # ライプシュタンダルテ:北から市街へ(パイパーの大隊が12日にジェルジンスキー広場へ。TODO(要裏取り):Nipe『Last Victory in Russia』)。
    # 2月からの戦いで戦車は少なかった。戦車連隊の戦力4割は**仮置き**(TODO(要裏取り))
    unit("de-lah-pz", "de", "de-ss-pz-regt-1943", S.offset(N, 0, 3500), 180, training="veteran", strength=0.4),
    unit("de-lah-pgr1", "de", "de-pzgr-regt-1943", S.offset(N, -1500, 2000), 180, training="veteran", strength=0.7),
    unit("de-lah-pgr2", "de", "de-pzgr-regt-1943", S.offset(N, 1500, 2000), 180, training="veteran", strength=0.7),
    unit("de-lah-stug", "de", "de-stug-abt-1942", S.offset(N, 0, 2500), 180, training="veteran", strength=0.5),
    # ダス・ライヒ:西から(リュボティン方面)。11日に西の郊外へ入り、南駅の方へ進んだ(TODO(要裏取り))
    unit("de-dr-pz", "de", "de-ss-pz-regt-1943", S.offset(W, -3000, 0), 90, training="veteran", strength=0.4),
    unit("de-dr-pgr1", "de", "de-pzgr-regt-1943", S.offset(W, -2000, 1500), 90, training="veteran", strength=0.7),
    unit("de-dr-pgr2", "de", "de-pzgr-regt-1943", S.offset(W, -2000, -1500), 90, training="veteran", strength=0.7),
    unit("de-art", "de", "de-pz-art-regt-1942", S.offset(N, -2500, 4500), 180, strength=0.8),
    # ===== ソ:第3戦車軍(ルイバルコ)の残りと市の守備隊 =====
    # 守っていた部隊は第62親衛狙撃兵師団・NKVD の第17狙撃兵旅団・戦車旅団の残りとされる(検索の要約。数と内訳は TODO(要裏取り):
    # Glantz『From the Don to the Dnepr』の付録)。狙撃兵連隊の戦力5〜6割と陣地は**仮置き**
    unit("su-62g-1", "su", "su-rifle-regt-1942", S.offset(N, 0, -500), 0, strength=0.6, entrenchment=2),
    unit("su-62g-2", "su", "su-rifle-regt-1942", S.offset(CE, 0, 1500), 0, strength=0.6, entrenchment=2),
    unit("su-62g-3", "su", "su-rifle-regt-1942", S.offset(W, 1500, 0), 270, strength=0.5, entrenchment=2),
    unit("su-nkvd-17", "su", "su-rifle-regt-1942", S.offset(CE, 0, 0), 0, strength=0.7, entrenchment=2, training="veteran"),
    unit("su-garrison", "su", "su-rifle-regt-1942", S.offset(ST, 0, 0), 270, strength=0.5, entrenchment=2, training="green"),
    unit("su-east", "su", "su-rifle-regt-1942", S.offset(TR, 0, 0), 0, strength=0.5, entrenchment=2),
    unit("su-tank", "su", "su-tank-bde-1942", S.offset(CE, 2500, -500), 0, strength=0.3),
    unit("su-atk", "su", "su-atk-regt-1943", S.offset(CE, 500, 2500), 0, strength=0.6, entrenchment=1),
    unit("su-art", "su", "su-art-regt-1943", S.offset(TR, 1500, 1000), 315, strength=0.6),
]

objectives = [
    objective("center", "ジェルジンスキー広場", CE, 3, "su", 800),
    objective("station", "南駅", ST, 2, "su", 600),
    objective("tractor", "トラクター工場", TR, 2, "su", 700),
    objective("north", "北の郊外", N, 1, "su", 600),
    objective("west", "西の郊外", W, 1, "su", 600),
]

S.fill_terrain(19430311, hill=0.06, forest=0.04, scale_m=3000, keep=[(u["x"], u["y"]) for u in units] + [(o["x"], o["y"]) for o in objectives])

reinforcements = [
    # トーテンコップは北東で市を囲む側を受け持った。12日に1個連隊が北の郊外へ回ったとする**仮置き**(TODO(要裏取り))
    L([("turn", PER_DAY + 1), ("id", "de-tk-pgr"), ("side", "de"), ("toe", "de-pzgr-regt-1943"), ("x", S.offset(N, 4000, 3500)[0]), ("y", S.offset(N, 4000, 3500)[1]),
       ("facing", 200), ("training", "veteran"), ("strength", 0.7)]),
    # ソ:東から送られた狙撃兵の増援(仮置き)
    L([("turn", PER_DAY + 1), ("id", "su-reinf"), ("side", "su"), ("toe", "su-rifle-regt-1942"), ("x", S.snap((S.width - 500, TR[1]))[0]), ("y", S.snap((S.width - 500, TR[1]))[1]),
       ("facing", 270), ("strength", 0.6)]),
]

scenario = L(
    [
        ("id", "kharkov-1943-03-11"),
        ("name", "第三次ハリコフ 市街戦 1943年3月11〜13日(v0・概略図)"),
        (
            "description",
            "マンシュタインの反撃の終わり。SS装甲軍団のライプシュタンダルテが北から、ダス・ライヒが西からハリコフの市街へ入り、"
            "第3戦車軍の残りと市の守備隊が街区ごとに守る。独軍はジェルジンスキー広場と南駅を取れば勝ち、ソ連軍は市の中心を3日守れば勝ち。",
        ),
        (
            "notes",
            "v0。市街の広がり・道路・高地・森は概略で、史実の地形ではない(ロパン川・ハリコフ川は入れていない)。部隊は国ごとの実数の編制表(定数)に戦力の割合を掛けた仮置き。"
            "勝利条件・指揮ポイント・補給量は仮置き。根拠は docs/research/kharkov-1943-03.md。作り直しは tools/scenarios/build_kharkov_1943_03_11.py。",
        ),
        (
            "packs",
            L([("rules", "ww1-korea"), ("branches", "ww1-korea"), ("weapons", ["ww1-korea-generic", "de", "su"]), ("toe", ["ww1-korea-generic", "de", "su"])]),
        ),
        ("sides", [L([("id", "de"), ("name", "ドイツ軍")]), L([("id", "su"), ("name", "ソ連軍")])]),
        ("time", L([("turnSeconds", 3600), ("stepSeconds", 60), ("startHour", 7), ("startDate", "1943-03-11")])),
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
                                # 独:中心と南駅とトラクター工場で決定的(市を取る)、中心を取り重み5以上で限定的(史実:13日の夕方までに中心と南を取った)
                                ("de", L([("decisive", L([("required", ["center", "station", "tractor"])])), ("limited", L([("required", ["center"]), ("minWeight", 5)])), ("urgency", 0.7)])),
                                # ソ:中心と南駅を守れば決定的、中心を守れば限定的
                                ("su", L([("decisive", L([("required", ["center", "station"]), ("minWeight", 7)])), ("limited", L([("required", ["center"])]))])),
                            ]
                        ),
                    ),
                    ("commandPoints", L([("de", 5), ("su", 4)])),
                    # 天候:3月の雪解けの前。曇りと雪を混ぜた仮置き(TODO(要裏取り))
                    ("weather", L([("initial", "overcast"), ("changeChancePerHour", 0.05), ("minHoursBetweenChanges", 3), ("improveChance", 0.5), ("allowed", ["clear", "overcast", "snow"])])),
                    ("night", L([("turn", PER_DAY), ("hours", NIGHT_HOURS), ("everyTurns", PER_DAY)])),
                    ("reinforcements", reinforcements),
                ]
            ),
        ),
        ("units", units),
        (
            "depots",
            [
                L([("id", "de-n"), ("side", "de"), ("nodeId", "n_edge"), ("ammoT", 250), ("fuelT", 150), ("ammoPerDayT", 60), ("fuelPerDayT", 40)]),
                L([("id", "de-w"), ("side", "de"), ("nodeId", "w_edge"), ("ammoT", 200), ("fuelT", 120), ("ammoPerDayT", 50), ("fuelPerDayT", 30)]),
                L([("id", "su-e"), ("side", "su"), ("nodeId", "e_edge"), ("ammoT", 250), ("fuelT", 80), ("ammoPerDayT", 40), ("fuelPerDayT", 10)]),
            ],
        ),
    ]
)
scenario["historicalOutcome"] = L(
    [
        ("winner", "de"),
        ("level", "limited"),
        ("summary", "ライプシュタンダルテは12日にジェルジンスキー広場へ進み、14日に市の大半を取った。トラクター工場のまわりの戦いは15日まで続いた。"),
    ]
)
apply_names(scenario, {
    "de-lah-pz": "LSSAH 戦車連隊",
    "de-lah-pgr1": "LSSAH 第1擲弾兵連隊",
    "de-lah-pgr2": "LSSAH 第2擲弾兵連隊",
    "de-lah-stug": "LSSAH 突撃砲大隊",
    "de-dr-pz": "ダス・ライヒ 戦車連隊",
    "de-dr-pgr1": "ダス・ライヒ「ドイッチュラント」連隊",
    "de-dr-pgr2": "ダス・ライヒ「デア・フューラー」連隊",
    "de-art": "軍団の砲兵",
    "de-tk-pgr": "トーテンコップ 擲弾兵連隊",
    "su-62g-1": "第62親衛狙撃兵師団の連隊 甲",
    "su-62g-2": "第62親衛狙撃兵師団の連隊 乙",
    "su-62g-3": "第62親衛狙撃兵師団の連隊 丙",
    "su-nkvd-17": "NKVD 第17狙撃兵旅団",
    "su-garrison": "市の守備隊",
    "su-east": "東の狙撃兵連隊",
    "su-tank": "戦車旅団(残り)",
    "su-atk": "対戦車連隊",
    "su-art": "軍の砲兵",
    "su-reinf": "東からの狙撃兵連隊",
})
scenario["formations"] = formations(
    scenario,
    [
        ("de-ssk", "SS装甲軍団", "de", None, ["de-art"]),
        ("de-lah", "ライプシュタンダルテ", "de", "de-ssk", ["de-lah-pz", "de-lah-pgr1", "de-lah-pgr2", "de-lah-stug"]),
        ("de-dr", "ダス・ライヒ", "de", "de-ssk", ["de-dr-pz", "de-dr-pgr1", "de-dr-pgr2"]),
        ("de-tk", "トーテンコップ", "de", "de-ssk", ["de-tk-pgr"]),
        ("su-3ta", "第3戦車軍", "su", None, ["su-tank", "su-atk", "su-art", "su-east", "su-reinf"]),
        ("su-62g", "第62親衛狙撃兵師団", "su", "su-3ta", ["su-62g-1", "su-62g-2", "su-62g-3"]),
        ("su-city", "ハリコフの守備隊", "su", "su-3ta", ["su-nkvd-17", "su-garrison"]),
    ],
)

__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {MAX_TURNS} ターン)")
