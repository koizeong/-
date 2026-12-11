#!/usr/bin/env python3
"""
レマーゲン橋頭堡 1945年3月8〜10日 のシナリオファイル(v0・概略図)を作る。

    python3 tools/scenarios/build_remagen_1945_03_08.py

出力: data/scenarios/remagen-1945-03-08.json

3月7日の午後、米第9機甲師団 B 戦闘団(ホーグ)の先鋒(エンゲマン任務部隊)は、落ちていなかったルーデンドルフ鉄橋を渡ってライン川の東岸に立った。
シナリオはその翌朝から。夜のうちに渡った歩兵と少しの戦車が、エルペルと橋の上のエルペラー・レイの崖を押さえている。
米第3軍団は第9・第78・第99歩兵師団を橋へ急がせ、独軍は第106装甲旅団・第11装甲師団・装甲教導師団の残りを寄せ集めて橋頭堡を押しつぶそうとする。
部隊は国ごとの実数の編制表。この環境では資料を確かめていない。位置・兵力・戦力の割合・着いた時刻の多くは TODO(要裏取り)。
根拠と残りの裏取りは docs/research/remagen-1945-03.md。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import apply_names, formations, objective, Sketch, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/remagen-1945-03-08.json"

S = Sketch(origin=(50.595, 7.255), cols=60, rows=44)  # 15km × 11km

# 町(緯度, 経度)。どれも町の記事の座標の概略(TODO(要裏取り):1945年の地図で確かめる)
PLACES = L(
    [
        ("remagen", ("レマーゲン", 50.574, 7.229)),
        ("erpel", ("エルペル(橋の東の端)", 50.582, 7.240)),
        ("ley", ("エルペラー・レイ", 50.578, 7.252)),
        ("linz", ("リンツ", 50.569, 7.279)),
        ("unkel", ("ウンケル", 50.598, 7.222)),
        ("bruchhausen", ("ブルッフハウゼン", 50.593, 7.262)),
        ("ohlenberg", ("オーレンベルク", 50.578, 7.300)),
        ("honnef", ("ホネフ", 50.640, 7.227)),
    ]
)
P = {k: S.at(v[1], v[2]) for k, v in PLACES.items()}
RE, ER, LE, LI, UN, BR, OH, HO = (P[k] for k in PLACES)

# 東岸:ライン川から急に立ち上がる、森の多いヴェスターヴァルトの縁の丘(線は概略)
S.terrain("H", "hill")
S.terrain("F", "forest")
S.rect(S.offset(BR, -800, -6000), (S.width, S.height), "F")
S.line([S.at(50.640, 7.240), S.at(50.600, 7.245), S.at(50.578, 7.258), S.at(50.560, 7.292)], "H", 1)
S.line([S.at(50.630, 7.290), S.at(50.590, 7.300), S.at(50.560, 7.320)], "H", 2)
# ライン川:南東から北西へ(線は概略。TODO(要裏取り):川岸の正確な位置)
S.terrain("W", "large_river")
RHINE = [S.at(50.540, 7.300), S.at(50.566, 7.274), S.at(50.578, 7.246), S.at(50.588, 7.230), S.at(50.600, 7.214), S.at(50.620, 7.207), S.at(50.660, 7.200)]
S.line(RHINE, "W", 0)
S.line([S.offset(q, 250, 0) for q in RHINE], "W", 0)  # 斜めのすき間をふさぐ(川幅は約 300m)
S.terrain("T", "town")
for k in ("remagen", "erpel", "linz", "unkel", "bruchhausen", "honnef"):
    S.mark(P[k], "T", 1 if k in ("remagen", "linz") else 0)
S.terrain("P", "plain")
S.mark(LE, "H", 1)  # 崖の上は開けた丘
S.mark(OH, "P", 1)

for k in P:
    S.node(k, P[k])
S.node("w_edge", S.snap((0, RE[1])))  # 米:西岸(メッケンハイム・ボン方面)
S.node("sw_edge", S.snap((0, 1500)))  # 米:西岸の南(アールの谷)
S.node("e_edge", S.snap((S.width, OH[1])))  # 独:東(アウトバーンの方)
S.node("ne_edge", S.snap((S.width, S.height - 2500)))  # 独:北東(ジーク川の方)
S.node("se_edge", S.snap((S.width, 1000)))  # 独:南東(ノイヴィート方面)
S.node("n_edge", S.snap((HO[0], S.height)))  # 独:北(ケーニヒスヴィンター)
for a, b in [
    ("w_edge", "remagen"), ("sw_edge", "remagen"),
    ("remagen", "erpel"),  # ルーデンドルフ鉄橋(水を横切る区間は橋になる)
    ("erpel", "ley"), ("erpel", "unkel"), ("unkel", "honnef"), ("honnef", "n_edge"),
    ("ley", "linz"), ("linz", "se_edge"), ("ley", "bruchhausen"), ("bruchhausen", "unkel"),
    ("linz", "ohlenberg"), ("ohlenberg", "e_edge"), ("bruchhausen", "ne_edge"), ("bruchhausen", "ohlenberg"),
]:
    S.road(a, b)

# 時間:8日 07:00 から。昼は 07:00〜19:00 の12ターン、夜は 19:00〜翌07:00 の1ターン(12時間)。3日間
DAY = 12
NIGHT_HOURS = 12
MAX_TURNS = DAY + 1 + DAY + 1 + DAY

units = [
    # ===== 米:第3軍団(ミリキン)=====
    # 東岸:7日の夕方から夜に渡った第27機甲歩兵大隊・第310歩兵連隊(第78師団)の一部と、明け方に渡れた少しの戦車(TODO(要裏取り):渡った数)
    unit("us-27aib", "us", "us-armd-inf-bn-1944", S.offset(LE, 200, -300), 120, strength=0.8, training="veteran", entrenchment=1),
    unit("us-310", "us", "us-ir-1944", S.offset(ER, 300, 600), 60, strength=0.5, entrenchment=1),
    unit("us-14tk-a", "us", "us-tank-bn-1944", S.offset(ER, 700, 300), 90, strength=0.25, training="veteran"),
    # 西岸:第9機甲師団 B 戦闘団の残り・砲兵・橋を守る高射砲・工兵(橋の修理と浮橋)
    unit("us-14tk", "us", "us-tank-bn-1944", S.offset(RE, -1200, 300), 90, strength=0.55, training="veteran"),
    unit("us-52aib", "us", "us-armd-inf-bn-1944", S.offset(RE, -1500, -800), 90, strength=0.8, training="veteran"),
    unit("us-art", "us", "us-armd-divarty-1944", S.offset(RE, -3500, -500), 90, strength=0.9),
    unit("us-482aaa", "us", "us-aaa-aw-bn-1944", S.offset(RE, -400, 400), 90, strength=0.9),
    unit("us-eng", "us", "us-ecb-1944", S.offset(RE, -600, -400), 90, strength=0.9),
    # ===== 独:B 軍集団の寄せ集め =====
    # 橋の守備隊(ブラトゲ大尉の工兵中隊・国民突撃隊・高射砲)は7日に散った。東岸の丘に残ったのは小さな部隊だけ(戦力は**仮置き**)
    unit("de-linz", "de", "de-vgr-bn-1944", S.offset(LI, 300, 0), 300, strength=0.35, training="green", entrenchment=1),
    unit("de-unkel", "de", "de-vgr-bn-1944", S.offset(UN, 300, 1200), 180, strength=0.35, training="green", entrenchment=1),
    unit("de-flak", "de", "de-flak-abt-1944", S.offset(BR, 1500, 300), 240, strength=0.5),
]

objectives = [
    objective("erpel", "エルペル(橋の東の端)", ER, 3, "us", 500),
    objective("ley", "エルペラー・レイ", LE, 2, "us", 500),
    objective("linz", "リンツ", LI, 1, "de", 600),
    objective("unkel", "ウンケル", UN, 1, "de", 500),
    objective("bruchhausen", "ブルッフハウゼン", BR, 1, "de", 500),
    objective("remagen", "レマーゲン", RE, 1, "us", 600),
]

S.fill_terrain(19450308, hill=0.06, forest=0.10, scale_m=2000, keep=[(u["x"], u["y"]) for u in units] + [(o["x"], o["y"]) for o in objectives])


def rein(turn, uid, side, toe, p, facing, **extra):
    q = S.snap(p)
    return L([("turn", turn), ("id", uid), ("side", side), ("toe", toe), ("x", q[0]), ("y", q[1]), ("facing", facing)] + list(extra.items()))


W = (500, RE[1])  # 西岸の端(橋へは道で)
reinforcements = [
    # 米:第9歩兵師団の第47・第60歩兵連隊、第78師団の第311歩兵連隊、第99師団(TODO(要裏取り):渡った日時と順)
    rein(2, "us-47", "us", "us-ir-1944", W, 90, strength=0.8, training="veteran"),
    rein(8, "us-311", "us", "us-ir-1944", (500, RE[1] - 1500), 90, strength=0.8),
    rein(DAY + 3, "us-60", "us", "us-ir-1944", W, 90, strength=0.8, training="veteran"),
    rein(DAY + 1 + DAY + 2, "us-394", "us", "us-ir-1944", (500, RE[1] + 1000), 90, strength=0.7),
    rein(DAY + 6, "us-656td", "us", "us-td-bn-m36", W, 90, strength=0.8),
    # 独:第106装甲旅団「フェルトヘルンハレ」・第11装甲師団・装甲教導師団の戦闘団・第340国民擲弾兵師団。戦いに着いた順はばらばらで、少しずつ投じられた(TODO(要裏取り))
    rein(4, "de-106-pz", "de", "de-pz4-abt-1944", (S.width - 400, 1500), 300, strength=0.35, training="veteran"),
    rein(5, "de-106-pgr", "de", "de-pzgr-bn-1944", (S.width - 400, 2000), 300, strength=0.5),
    rein(DAY + 2, "de-pzlehr", "de", "de-pzgr-regt-1944", (S.width - 400, OH[1]), 270, strength=0.35, training="veteran"),
    rein(DAY + 4, "de-340", "de", "de-vgr-1944", (S.width - 400, S.height - 2500), 240, strength=0.6),
    rein(DAY + 1 + 1, "de-11pz-pz", "de", "de-panther-abt-1944", (S.width - 400, OH[1] + 1500), 270, strength=0.4, training="veteran"),
    rein(DAY + 1 + 2, "de-11pz-pgr", "de", "de-pzgr-regt-1944", (S.width - 400, OH[1] - 1500), 270, strength=0.5, training="veteran"),
    rein(DAY + 3, "de-art", "de", "de-art-regt-1944", (S.width - 400, OH[1] + 3000), 270, strength=0.6),
]

scenario = L(
    [
        ("id", "remagen-1945-03-08"),
        ("name", "レマーゲン橋頭堡 1945年3月8〜10日(v0・概略図)"),
        (
            "description",
            "前の日の午後、米第9機甲師団の先鋒は落ちていなかったルーデンドルフ鉄橋を渡り、ライン川の東岸に立った。夜のうちに渡った歩兵が橋の上の崖を押さえている。"
            "米軍は1本の橋で兵を送り込み、橋頭堡を広げる。独軍は寄せ集めの装甲部隊で橋の東の端を取り返そうとする。",
        ),
        (
            "notes",
            "v0。町・川・丘の位置は概略で、高地・森の一部は自動生成(史実の地形ではない)。橋が1本しかないことの渋滞、独の空軍の橋への攻撃・V2・砲撃による橋の傷みと、"
            "米の浮橋は表していない(工兵が架ければ浮橋は作れる)。部隊は国ごとの実数の編制表(定数)に戦力の割合を掛けた仮置き。勝利条件・指揮ポイント・補給量は仮置き。"
            "根拠は docs/research/remagen-1945-03.md。作り直しは tools/scenarios/build_remagen_1945_03_08.py。",
        ),
        ("packs", L([("rules", "ww1-korea"), ("branches", "ww1-korea"), ("weapons", ["ww1-korea-generic", "us", "de"]), ("toe", ["ww1-korea-generic", "us", "de"])])),
        ("sides", [L([("id", "us"), ("name", "米軍")]), L([("id", "de"), ("name", "ドイツ軍")])]),
        ("time", L([("turnSeconds", 3600), ("stepSeconds", 60), ("startHour", 7), ("startDate", "1945-03-08")])),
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
                                # 米:橋の東の端と崖に加えてリンツ・ウンケル・ブルッフハウゼンで決定的(橋頭堡を広げた)、端と崖に重み6以上で限定的
                                ("us", L([("decisive", L([("required", ["erpel", "ley", "linz", "unkel", "bruchhausen"])])), ("limited", L([("required", ["erpel", "ley"]), ("minWeight", 7)])), ("urgency", 0.5)])),
                                # 独:橋の東の端と崖を取り返せば決定的、橋の東の端だけで限定的
                                ("de", L([("decisive", L([("required", ["erpel", "ley"])])), ("limited", L([("required", ["erpel"])])), ("urgency", 0.8)])),
                            ]
                        ),
                    ),
                    ("commandPoints", L([("us", 5), ("de", 4)])),
                    # 天候:3月上旬の曇りがち
                    ("weather", L([("initial", "overcast"), ("changeChancePerHour", 0.05), ("minHoursBetweenChanges", 4), ("improveChance", 0.5), ("allowed", ["clear", "overcast", "rain"])])),
                    ("night", L([("turn", DAY + 1), ("hours", NIGHT_HOURS), ("everyTurns", DAY + 1)])),
                    ("reinforcements", reinforcements),
                ]
            ),
        ),
        ("units", units),
        (
            "depots",
            [
                L([("id", "us-w"), ("side", "us"), ("nodeId", "w_edge"), ("ammoT", 400), ("fuelT", 150), ("ammoPerDayT", 150), ("fuelPerDayT", 60)]),
                L([("id", "de-e"), ("side", "de"), ("nodeId", "e_edge"), ("ammoT", 120), ("fuelT", 30), ("ammoPerDayT", 40), ("fuelPerDayT", 10)]),
                L([("id", "de-ne"), ("side", "de"), ("nodeId", "ne_edge"), ("ammoT", 60), ("fuelT", 15), ("ammoPerDayT", 20), ("fuelPerDayT", 5)]),
            ],
        ),
    ]
)
scenario["historicalOutcome"] = L(
    [
        ("winner", "us"),
        ("level", "decisive"),
        ("summary", "独軍の反撃は少しずつしか投じられず、橋頭堡はリンツ・ウンケルまで広がった。鉄橋は17日に崩れたが、それまでに浮橋が架かり、25日に米第1軍は橋頭堡から東へ突破した。"),
    ]
)
apply_names(scenario, {
    "us-27aib": "第27機甲歩兵大隊",
    "us-310": "第310歩兵連隊(第78歩兵師団)",
    "us-14tk-a": "第14戦車大隊(東岸に渡った戦車)",
    "us-14tk": "第14戦車大隊",
    "us-52aib": "第52機甲歩兵大隊",
    "us-art": "第9機甲師団砲兵",
    "us-482aaa": "第482高射自動火器大隊",
    "us-eng": "第1111工兵群(第276工兵大隊)",
    "us-47": "第47歩兵連隊(第9歩兵師団)",
    "us-60": "第60歩兵連隊(第9歩兵師団)",
    "us-311": "第311歩兵連隊(第78歩兵師団)",
    "us-394": "第394歩兵連隊(第99歩兵師団)",
    "us-656td": "第656戦車駆逐大隊",
    "de-linz": "リンツの守備隊",
    "de-unkel": "ウンケルの守備隊",
    "de-flak": "高射砲大隊",
    "de-106-pz": "第106装甲旅団「フェルトヘルンハレ」の戦車",
    "de-106-pgr": "第106装甲旅団「フェルトヘルンハレ」の擲弾兵",
    "de-pzlehr": "装甲教導師団の戦闘団",
    "de-340": "第340国民擲弾兵師団",
    "de-11pz-pz": "第11装甲師団の戦車",
    "de-11pz-pgr": "第11装甲師団の装甲擲弾兵",
    "de-art": "軍団の砲兵",
})
scenario["formations"] = formations(
    scenario,
    [
        ("us-iii", "第3軍団", "us", None, ["us-482aaa", "us-eng", "us-656td"]),
        ("us-9ad", "第9機甲師団", "us", "us-iii", ["us-art"]),
        ("us-ccb", "B 戦闘団", "us", "us-9ad", ["us-27aib", "us-14tk-a", "us-14tk", "us-52aib"]),
        ("us-78id", "第78歩兵師団", "us", "us-iii", ["us-310", "us-311"]),
        ("us-9id", "第9歩兵師団", "us", "us-iii", ["us-47", "us-60"]),
        ("us-99id", "第99歩兵師団", "us", "us-iii", ["us-394"]),
        ("de-b", "B 軍集団の寄せ集め", "de", None, ["de-linz", "de-unkel", "de-flak", "de-art"]),
        ("de-106", "第106装甲旅団", "de", "de-b", ["de-106-pz", "de-106-pgr"]),
        ("de-11pz", "第11装甲師団", "de", "de-b", ["de-11pz-pz", "de-11pz-pgr"]),
        ("de-pzl", "装甲教導師団", "de", "de-b", ["de-pzlehr"]),
        ("de-340", "第340国民擲弾兵師団", "de", "de-b", ["de-340"]),
    ],
)

# どの師団も一部だけが着いた。師団直轄の部隊を自動で足すと多すぎる
__import__("divisional_troops").SKIP["remagen-1945-03-08"] = {"第9機甲師団", "第78歩兵師団", "第9歩兵師団", "第99歩兵師団", "第11装甲師団", "装甲教導師団", "第340国民擲弾兵師団", "B 戦闘団"}
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {MAX_TURNS} ターン)")
