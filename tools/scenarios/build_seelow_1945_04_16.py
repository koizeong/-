#!/usr/bin/env python3
"""
ゼーロウ高地の戦い 1945年4月16〜17日 のシナリオファイル(v0・概略図)を作る。

    python3 tools/scenarios/build_seelow_1945_04_16.py

出力: data/scenarios/seelow-1945-04-16.json

ベルリン作戦の初日。第1白ロシア方面軍(ジューコフ)がキュストリンの橋頭堡から、オーデルブルフの低地を越えてゼーロウ高地へ攻める。
探照灯で照らした夜明け前の砲撃のあと、第8親衛軍が国道1号線に沿ってゼーロウへ、午後には第1親衛戦車軍も投じられた。
守る第9軍(第56装甲軍団)は、砲撃の前に主力を高地の第2線へ下げていた(ハインリツィ)。
部隊は国ごとの実数の編制表。この環境では資料を確かめていない。位置・兵力・戦力の割合の多くは TODO(要裏取り)。
根拠と残りの裏取りは docs/research/seelow-1945-04.md。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import apply_names, formations, objective, Sketch, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/seelow-1945-04-16.json"

S = Sketch(origin=(52.535, 14.47), cols=120, rows=80)  # 30km × 20km

# 村(緯度, 経度)。どれも町の記事の座標の概略(TODO(要裏取り):1945年の地図で確かめる)
PLACES = L(
    [
        ("seelow", ("ゼーロウ", 52.533, 14.383)),
        ("gusow", ("グゾー", 52.565, 14.345)),
        ("dolgelin", ("ドルゲリン", 52.497, 14.444)),
        ("diedersdorf", ("ディーダースドルフ", 52.516, 14.322)),
        ("sachsendorf", ("ザクセンドルフ", 52.522, 14.470)),
        ("golzow", ("ゴルツォー", 52.570, 14.500)),
        ("kuestrin", ("キュストリン(橋頭堡)", 52.585, 14.640)),
    ]
)
P = {k: S.at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("T", "town")
for k in ("seelow", "gusow", "dolgelin", "diedersdorf", "sachsendorf", "golzow"):
    S.mark(P[k], "T", 1 if k == "seelow" else 0)

# ゼーロウ高地:オーデルブルフの西の縁の急な斜面(高さ 40〜50m)。北北西から南南東へ、グゾー・ゼーロウ・ドルゲリンの西を通る(線は概略。TODO(要裏取り))
S.terrain("H", "hill")
ESCARP = [S.at(52.62, 14.300), S.at(52.565, 14.335), S.at(52.533, 14.372), S.at(52.497, 14.432), S.at(52.44, 14.462)]
S.line(ESCARP, "H", 2)
# 低地の排水路:高地の麓のハウプトグラーベンと、低地の中ほどのアルテ・オーダー。兵はぬかるんだ水路で止められた(線は概略。TODO(要裏取り))
S.terrain("R", "river")
S.line([S.offset(p, 1200, 0) for p in ESCARP], "R")
S.line([S.at(52.62, 14.47), S.at(52.57, 14.55), S.at(52.52, 14.57), S.at(52.44, 14.60)], "R")

for k in P:
    S.node(k, P[k])
S.node("w_edge", S.snap((0, P["diedersdorf"][1])))  # 独:ミュンヒェベルク・ベルリン方面(国道1号線)
S.node("nw_edge", S.snap((0, S.height - 2000)))  # 独:北西(ヴリーツェン方面の後方)
S.node("e_edge", S.snap((S.width, P["kuestrin"][1])))  # ソ:オーデル川の橋(キュストリン)
S.node("se_edge", S.snap((S.width, 4000)))  # ソ:南の橋頭堡(レーブス方面)
for a, b in [
    ("w_edge", "diedersdorf"), ("diedersdorf", "seelow"), ("seelow", "sachsendorf"), ("sachsendorf", "golzow"), ("golzow", "kuestrin"),
    ("kuestrin", "e_edge"), ("seelow", "gusow"), ("gusow", "golzow"), ("seelow", "dolgelin"), ("dolgelin", "sachsendorf"),
    ("dolgelin", "se_edge"), ("nw_edge", "gusow"), ("diedersdorf", "dolgelin"),
]:
    S.road(a, b)

# 時間:16日 03:00(ベルリンの時刻)に砲撃と探照灯。03:00〜06:00 は暗い時間、06:00〜21:00 は昼、21:00〜翌05:00 は夜1ターン、17日 05:00〜21:00 は昼
# TODO(要裏取り):砲撃の開始(モスクワの時刻で 05:00 とする資料が多い)・日の出の時刻
DAY1 = 18  # 03:00〜21:00
NIGHT_HOURS = 8
DAY2 = 16  # 05:00〜21:00
MAX_TURNS = DAY1 + 1 + DAY2

SE, GU, DO, DI, SA, GO, KU = (P[k] for k in ("seelow", "gusow", "dolgelin", "diedersdorf", "sachsendorf", "golzow", "kuestrin"))
units = [
    # ===== 独:第9軍(ブッセ)・第56装甲軍団(ヴァイトリング)=====
    # 低地の第1線には前哨だけを残し、主力は高地の第2線(ハルデンベルク陣地)へ下げていた。部隊1つ ≒ 連隊。戦力・陣地は**仮置き**
    unit("de-outpost-n", "de", "de-gr-bn-1944", S.offset(GO, -1500, 0), 90, strength=0.6, entrenchment=2),
    unit("de-outpost-s", "de", "de-gr-bn-1944", S.offset(SA, 500, -1500), 90, strength=0.6, entrenchment=2),
    # 第9降下猟兵師団:北(グゾーの前)。空軍の地上要員から作った急ごしらえの師団で、経験が浅い(TODO(要裏取り))
    unit("de-9fj-1", "de", "de-fjr-1944", S.offset(GU, -500, 1500), 90, strength=0.7, training="green", entrenchment=3),
    unit("de-9fj-2", "de", "de-fjr-1944", S.offset(GU, -300, -1200), 90, strength=0.7, training="green", entrenchment=3),
    # 第20装甲擲弾兵師団:ゼーロウ(国道1号線)
    unit("de-20pgd-1", "de", "de-pzgr-regt-1944", S.offset(SE, -400, 1000), 90, strength=0.6, entrenchment=3),
    unit("de-20pgd-2", "de", "de-pzgr-regt-1944", S.offset(SE, -300, -1000), 90, strength=0.6, entrenchment=3),
    # 第303歩兵師団「デーベリッツ」:南(ドルゲリンの西)
    unit("de-303-1", "de", "de-gr-1944", S.offset(DO, -700, 800), 90, strength=0.7, training="green", entrenchment=3),
    unit("de-303-2", "de", "de-gr-1944", S.offset(DO, -500, -1500), 90, strength=0.7, training="green", entrenchment=3),
    # 高地の上の対戦車の砲:8.8cm 高射砲を地上へ向けた(第23高射砲師団の一部)・突撃砲・対戦車
    unit("de-flak", "de", "de-flak-abt-1944", S.offset(SE, -1500, 0), 90, strength=0.8, entrenchment=2),
    unit("de-stug", "de", "de-stug-brigade-1944", S.offset(SE, -2500, -2000), 90, strength=0.6),
    unit("de-pak", "de", "de-pak-abt-1944", S.offset(GU, -1500, -500), 90, strength=0.7, entrenchment=2),
    unit("de-art", "de", "de-art-regt-1944", S.offset(DI, -1500, 0), 90, strength=0.6),
    # 予備:ミュンヒェベルク装甲師団(ディーダースドルフの後ろ)
    unit("de-mbg-pz", "de", "de-pz-regt-1944", S.offset(DI, -2500, 1500), 90, strength=0.3),
    unit("de-mbg-pgr", "de", "de-pzgr-regt-1944", S.offset(DI, -500, 0), 90, strength=0.5, entrenchment=2),
    # ===== ソ:第1白ロシア方面軍(ジューコフ)=====
    # 第8親衛軍(チュイコフ)が国道1号線に沿ってゼーロウへ、北に第5打撃軍、南に第69軍の一部。部隊1つ ≒ 師団を狙撃兵連隊で表す。戦力は**仮置き**
    unit("su-8g-1", "su", "su-rifle-regt-1944", S.offset(GO, 1500, -1500), 270, strength=0.7, training="veteran"),
    unit("su-8g-2", "su", "su-rifle-regt-1944", S.offset(SA, 3000, 0), 270, strength=0.7, training="veteran"),
    unit("su-8g-3", "su", "su-rifle-regt-1944", S.offset(SA, 3500, -2500), 270, strength=0.7, training="veteran"),
    unit("su-8g-4", "su", "su-rifle-regt-1944", S.offset(GO, 3500, -3000), 270, strength=0.7, training="veteran"),
    unit("su-5s-1", "su", "su-rifle-regt-1944", S.offset(GO, 2000, 3000), 270, strength=0.7),
    unit("su-5s-2", "su", "su-rifle-regt-1944", S.offset(GO, 4500, 2000), 270, strength=0.7),
    unit("su-69-1", "su", "su-rifle-regt-1944", S.offset(DO, 4500, -2500), 270, strength=0.7),
    # 歩兵を支える重戦車・自走砲
    unit("su-is2", "su", "su-heavy-tank-regt-1944", S.offset(SA, 5000, -500), 270, strength=0.9, training="veteran"),
    unit("su-su76", "su", "su-sp-regt-su76", S.offset(GO, 4000, -1000), 270, strength=0.9),
    # 砲兵:1km あたり200門を超える砲を並べた。軍の砲兵3つで表す(**仮置き**)
    unit("su-art-1", "su", "su-art-regt-1943", S.offset(KU, -2000, -1500), 270, strength=0.9),
    unit("su-art-2", "su", "su-art-regt-1943", S.offset(KU, -2000, -4500), 270, strength=0.9),
    unit("su-art-3", "su", "su-art-bn-m30", S.offset(KU, -1000, -7000), 270, strength=0.9),
]

objectives = [
    objective("seelow", "ゼーロウ", SE, 3, "de", 800),
    objective("diedersdorf", "ディーダースドルフ(第3線)", DI, 2, "de", 700),
    objective("gusow", "グゾー", GU, 1, "de", 600),
    objective("dolgelin", "ドルゲリン", DO, 1, "de", 600),
    objective("golzow", "ゴルツォー", GO, 1, "de", 600),
]

S.fill_terrain(19450416, hill=0.05, forest=0.10, scale_m=3000, keep=[(u["x"], u["y"]) for u in units] + [(o["x"], o["y"]) for o in objectives])

reinforcements = [
    # 第1親衛戦車軍(カトゥコフ)は、歩兵の突破が遅いのを見たジューコフが16日の午後に投じた(TODO(要裏取り):投じた時刻)。戦車旅団3つで表す
    L([("turn", 11), ("id", "su-1gta-1"), ("side", "su"), ("toe", "su-tank-bde-1944"), ("x", S.snap((S.width - 500, KU[1]))[0]), ("y", S.snap((S.width - 500, KU[1]))[1]),
       ("facing", 270), ("strength", 0.8), ("training", "veteran")]),
    L([("turn", 11), ("id", "su-1gta-2"), ("side", "su"), ("toe", "su-tank-bde-1944"), ("x", S.snap((S.width - 500, KU[1] - 3000))[0]), ("y", S.snap((S.width - 500, KU[1] - 3000))[1]),
       ("facing", 270), ("strength", 0.8), ("training", "veteran")]),
    L([("turn", 12), ("id", "su-1gta-3"), ("side", "su"), ("toe", "su-tank-bde-1944"), ("x", S.snap((S.width - 500, KU[1] + 2000))[0]), ("y", S.snap((S.width - 500, KU[1] + 2000))[1]),
       ("facing", 270), ("strength", 0.8), ("training", "veteran")]),
    # 独:SS第502重戦車大隊(ティーガー II)が17日にゼーロウの後ろへ(TODO(要裏取り))
    L([("turn", DAY1 + 2), ("id", "de-s502"), ("side", "de"), ("toe", "de-tiger-abt-1943"), ("x", S.snap((500, P["diedersdorf"][1]))[0]), ("y", S.snap((500, P["diedersdorf"][1]))[1]),
       ("facing", 90), ("strength", 0.6), ("training", "veteran")]),
]

scenario = L(
    [
        ("id", "seelow-1945-04-16"),
        ("name", "ゼーロウ高地 1945年4月16〜17日(v0・概略図)"),
        (
            "description",
            "ベルリン作戦の初日。探照灯と砲撃のあと、ジューコフの第1白ロシア方面軍がキュストリンの橋頭堡から、水路の走るオーデルブルフの低地を越えてゼーロウ高地へ攻める。"
            "守る第9軍は主力を高地の第2線へ下げて待つ。ソ連軍はゼーロウとその後ろのディーダースドルフを取れば勝ち、独軍は高地を2日守れば勝ち。",
        ),
        (
            "notes",
            "v0。村・高地の斜面・水路の位置は概略で、高地・森の一部は自動生成(史実の地形ではない)。オーデル川は地図の東の外。部隊は国ごとの実数の編制表(定数)に戦力の割合を掛けた仮置きで、"
            "ソ連の部隊1つは師団を狙撃兵連隊で表す。地雷原・航空は入れていない。勝利条件・指揮ポイント・補給量は仮置き。"
            "根拠は docs/research/seelow-1945-04.md。作り直しは tools/scenarios/build_seelow_1945_04_16.py。",
        ),
        ("packs", L([("rules", "ww1-korea"), ("branches", "ww1-korea"), ("weapons", ["ww1-korea-generic", "de", "su"]), ("toe", ["ww1-korea-generic", "de", "su"])])),
        ("sides", [L([("id", "su"), ("name", "ソ連軍")]), L([("id", "de"), ("name", "ドイツ軍")])]),
        ("time", L([("turnSeconds", 3600), ("stepSeconds", 60), ("startHour", 3), ("startDate", "1945-04-16")])),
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
                                # ソ:ゼーロウとディーダースドルフで決定的(高地を抜けた)、ゼーロウを取り重み4以上で限定的(史実:ゼーロウは17日に落ち、高地は18〜19日に抜けた)
                                ("su", L([("decisive", L([("required", ["seelow", "diedersdorf"])])), ("limited", L([("required", ["seelow"]), ("minWeight", 4)])), ("urgency", 0.8)])),
                                # 独:ゼーロウとディーダースドルフを守り重み6以上で決定的、ディーダースドルフを守れば限定的
                                ("de", L([("decisive", L([("required", ["seelow", "diedersdorf"]), ("minWeight", 6)])), ("limited", L([("required", ["diedersdorf"])]))])),
                            ]
                        ),
                    ),
                    ("commandPoints", L([("su", 6), ("de", 4)])),
                    # 天候:晴れ。砲撃の煙と土ぼこりで見通しが悪かった(表していない)
                    ("weather", L([("initial", "clear"), ("changeChancePerHour", 0.03), ("minHoursBetweenChanges", 4), ("improveChance", 0.6), ("allowed", ["clear", "overcast"])])),
                    ("darkTurns", [L([("from", 1), ("to", 3)])]),
                    ("night", L([("turn", DAY1 + 1), ("hours", NIGHT_HOURS), ("everyTurns", MAX_TURNS + 1)])),
                    ("reinforcements", reinforcements),
                ]
            ),
        ),
        ("units", units),
        (
            "depots",
            [
                L([("id", "su-e"), ("side", "su"), ("nodeId", "e_edge"), ("ammoT", 600), ("fuelT", 200), ("ammoPerDayT", 200), ("fuelPerDayT", 80)]),
                L([("id", "su-se"), ("side", "su"), ("nodeId", "se_edge"), ("ammoT", 200), ("fuelT", 60), ("ammoPerDayT", 60), ("fuelPerDayT", 20)]),
                L([("id", "de-w"), ("side", "de"), ("nodeId", "w_edge"), ("ammoT", 200), ("fuelT", 60), ("ammoPerDayT", 40), ("fuelPerDayT", 10)]),
            ],
        ),
    ]
)
scenario["historicalOutcome"] = L(
    [
        ("winner", "su"),
        ("level", "limited"),
        ("summary", "16日は高地の前で止められ、ジューコフは第1親衛戦車軍を投じて道をふさいだ。ゼーロウは17日に落ち、高地の第3線は18〜19日に抜けた。ソ連の損害は大きかった。"),
    ]
)
apply_names(scenario, {
    "de-outpost-n": "前哨(ゴルツォーの西)",
    "de-outpost-s": "前哨(ザクセンドルフの南)",
    "de-9fj-1": "第9降下猟兵師団の連隊 甲",
    "de-9fj-2": "第9降下猟兵師団の連隊 乙",
    "de-20pgd-1": "第20装甲擲弾兵師団の連隊 甲",
    "de-20pgd-2": "第20装甲擲弾兵師団の連隊 乙",
    "de-303-1": "第303歩兵師団「デーベリッツ」の連隊 甲",
    "de-303-2": "第303歩兵師団「デーベリッツ」の連隊 乙",
    "de-flak": "高射砲大隊(8.8cm)",
    "de-stug": "突撃砲旅団",
    "de-pak": "対戦車大隊",
    "de-art": "軍団の砲兵",
    "de-mbg-pz": "ミュンヒェベルク装甲師団の戦車",
    "de-mbg-pgr": "ミュンヒェベルク装甲師団の擲弾兵",
    "de-s502": "SS第502重戦車大隊",
    "su-8g-1": "第8親衛軍の師団 甲",
    "su-8g-2": "第8親衛軍の師団 乙",
    "su-8g-3": "第8親衛軍の師団 丙",
    "su-8g-4": "第8親衛軍の師団 丁",
    "su-5s-1": "第5打撃軍の師団 甲",
    "su-5s-2": "第5打撃軍の師団 乙",
    "su-69-1": "第69軍の師団",
    "su-is2": "親衛重戦車連隊(IS-2)",
    "su-su76": "自走砲連隊(SU-76)",
    "su-art-1": "砲兵(北)",
    "su-art-2": "砲兵(中)",
    "su-art-3": "砲兵(南)",
    "su-1gta-1": "第1親衛戦車軍の旅団 甲",
    "su-1gta-2": "第1親衛戦車軍の旅団 乙",
    "su-1gta-3": "第1親衛戦車軍の旅団 丙",
})
scenario["formations"] = formations(
    scenario,
    [
        ("su-1bf", "第1白ロシア方面軍", "su", None, ["su-art-1", "su-art-2", "su-art-3"]),
        ("su-8ga", "第8親衛軍", "su", "su-1bf", ["su-8g-1", "su-8g-2", "su-8g-3", "su-8g-4", "su-is2", "su-su76"]),
        ("su-5sa", "第5打撃軍", "su", "su-1bf", ["su-5s-1", "su-5s-2"]),
        ("su-69a", "第69軍", "su", "su-1bf", ["su-69-1"]),
        ("su-1gta", "第1親衛戦車軍", "su", "su-1bf", ["su-1gta-1", "su-1gta-2", "su-1gta-3"]),
        ("de-9a", "第9軍", "de", None, ["de-flak", "de-art", "de-s502"]),
        ("de-lvi", "第56装甲軍団", "de", "de-9a", ["de-outpost-n", "de-outpost-s", "de-stug", "de-pak"]),
        ("de-9fj", "第9降下猟兵師団", "de", "de-lvi", ["de-9fj-1", "de-9fj-2"]),
        ("de-20pgd", "第20装甲擲弾兵師団", "de", "de-lvi", ["de-20pgd-1", "de-20pgd-2"]),
        ("de-303", "第303歩兵師団", "de", "de-lvi", ["de-303-1", "de-303-2"]),
        ("de-mbg", "ミュンヒェベルク装甲師団", "de", "de-lvi", ["de-mbg-pz", "de-mbg-pgr"]),
    ],
)

# ソ連の部隊1つは師団を表すので、師団直轄の部隊を自動で足すと重なる。独の師団は2月に急いで作った・作り直した師団が多く、直轄の部隊は少なかった
__import__("divisional_troops").SKIP["seelow-1945-04-16"] = {"第9降下猟兵師団", "第20装甲擲弾兵師団", "第303歩兵師団", "ミュンヒェベルク装甲師団"}
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {MAX_TURNS} ターン)")
