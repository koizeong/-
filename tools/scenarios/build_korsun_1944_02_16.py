#!/usr/bin/env python3
"""
コルスン=シェフチェンコフスキー包囲からの脱出 1944年2月16〜17日 のシナリオファイル(v0・概略図)を作る。

    python3 tools/scenarios/build_korsun_1944_02_16.py

出力: data/scenarios/korsun-1944-02-16.json

包囲されたシュテンマーマン集団(第11・第42軍団)が、16日の夜にシェンデロフカから西へ、ルイシャンカの第3装甲軍団(第1装甲師団・ベーケ重戦車連隊)を目指して
3つの縦隊で抜け出す。間には第5親衛戦車軍・第27軍と騎兵軍団がいる。独軍は総戦力のできるだけ多くをルイシャンカへ届ければ勝ち、ソ連軍は食い止めれば勝ち。
部隊は国ごとの実数の編制表。この環境では資料を確かめていない。位置・兵力・戦力の割合の多くは TODO(要裏取り)。
根拠と残りの裏取りは docs/research/korsun-1944-02.md。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import apply_names, formations, objective, Sketch, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/korsun-1944-02-16.json"

S = Sketch(origin=(49.29, 30.915), cols=128, rows=80)  # 32km × 20km

# 村(緯度, 経度)。ルイシャンカ・シェンデロフカは町の記事の座標の概略。ジュルジンツィ・ポチャピンツィ・コマロフカと239高地は概略(TODO(要裏取り))
PLACES = L(
    [
        ("lysianka", ("ルイシャンカ", 49.251, 30.825)),
        ("shenderovka", ("シェンデロフカ", 49.330, 31.170)),
        ("komarovka", ("コマロフカ", 49.300, 31.100)),
        ("zhurzhintsy", ("ジュルジンツィ", 49.290, 30.990)),
        ("pochapintsy", ("ポチャピンツィ", 49.262, 30.930)),
        ("hill239", ("239高地", 49.275, 30.960)),
    ]
)
P = {k: S.at(v[1], v[2]) for k, v in PLACES.items()}
# 座標の概略のままだとルイシャンカ〜コマロフカが約20km になり、史実より長い。ベーケのティーガーは「239高地まで1マイル余り、
# 包囲の中の味方まで5マイル(約8km)」の所で止まった(HistoryNet "The Korsun Noose")。ルイシャンカから東の村と高地の
# 間合いを 0.55 倍に縮め、239高地はルイシャンカの東 約5km、コマロフカは約11km にする(TODO(要裏取り):Zetterling『The Korsun Pocket』の地図)
_ly = P["lysianka"]
for _k in ("shenderovka", "komarovka", "zhurzhintsy", "pochapintsy", "hill239"):
    _x, _y = P[_k]
    P[_k] = S.snap((_ly[0] + (_x - _ly[0]) * 0.55, _ly[1] + (_y - _ly[1]) * 0.55))

S.terrain("T", "town")
for k in ("lysianka", "shenderovka", "komarovka", "zhurzhintsy", "pochapintsy"):
    S.mark(P[k], "T", 1 if k in ("lysianka", "shenderovka") else 0)
S.terrain("H", "hill")
S.mark(P["hill239"], "H", 2)
# グニロイ・ティキチ川:ルイシャンカの東を南北に流れ、橋のない所を兵は歩いて渡った(凍りかけで冷たい川)。流れの位置は概略(TODO(要裏取り))
S.terrain("R", "river")
river_x = P["lysianka"][0] + 1500
S.line([(river_x, 0), (river_x + 800, S.height)], "R")

for k in P:
    S.node(k, P[k])
S.node("w_edge", S.snap((0, P["lysianka"][1])))  # 第3装甲軍団の後方
S.node("e_edge", S.snap((S.width, P["shenderovka"][1])))  # 包囲の内側(コルスン方面)
S.node("n_edge", S.snap((P["zhurzhintsy"][0], S.height)))  # ソ:北の後方
S.node("s_edge", S.snap((P["pochapintsy"][0], 0)))  # ソ:南の後方(ズヴェニゴロトカ方面)
for a, b in [
    ("w_edge", "lysianka"), ("lysianka", "pochapintsy"), ("pochapintsy", "zhurzhintsy"), ("zhurzhintsy", "komarovka"),
    ("komarovka", "shenderovka"), ("shenderovka", "e_edge"), ("zhurzhintsy", "n_edge"), ("pochapintsy", "s_edge"), ("lysianka", "zhurzhintsy"),
]:
    S.road(a, b)

# 時間:16日 23:00 に縦隊が動き出した。23:00〜翌07:00 は暗い時間(1時間ごとに解く)、17日 07:00〜17:00 は昼。18ターン
# TODO(要裏取り):動き出した時刻と日の出
# 23時から翌23時まで。夜(23〜7時)と翌日の夕方から夜(17〜23時)は暗い時間
# 18 ターンでは包囲の中の師団がリシャンカまで 6〜10km 手前で止まったので、翌日の夜まで延ばした
MAX_TURNS = 24
DARK = [L([("from", 1), ("to", 8)]), L([("from", 19), ("to", 24)])]

SH, KO, ZH, PO, LY, H239 = P["shenderovka"], P["komarovka"], P["zhurzhintsy"], P["pochapintsy"], P["lysianka"], P["hill239"]
units = [
    # ===== 独:シュテンマーマン集団(包囲の中)=====
    # 3つの縦隊:北=B軍団支隊、中=第72歩兵師団、南=ヴィーキング(ワロン旅団つき)。後衛は第57・第88歩兵師団(TODO(要裏取り):Nash『Hell's Gate』)。
    # 師団は数週間の包囲で大きく減っていた。歩兵連隊1つ ≒ 師団。減った師団でも兵は連隊の定数より多いので、戦力は6〜8割(**仮置き**。
    # 4〜5割では包囲の中の部隊がソ連の第1線の前で止まったまま、どの対戦でも出口に届かなかった)
    unit("de-kab", "de", "de-gr-1944", S.offset(KO, 500, 1500), 270, strength=0.8, training="veteran"),
    unit("de-72id", "de", "de-gr-1944", S.offset(KO, 0, 0), 270, strength=0.8, training="veteran"),
    unit("de-wiking-1", "de", "de-pzgr-regt-1943", S.offset(KO, 500, -1500), 270, strength=0.8, training="veteran"),
    unit("de-wiking-2", "de", "de-pzgr-regt-1943", S.offset(SH, -500, -1500), 270, strength=0.7, training="veteran"),
    unit("de-wallonien", "de", "de-gr-bn-1944", S.offset(SH, -1000, -500), 270, strength=0.8, training="regular"),
    unit("de-57id", "de", "de-gr-1944", S.offset(SH, 1500, 1000), 90, strength=0.6, entrenchment=2),
    unit("de-88id", "de", "de-gr-1944", S.offset(SH, 1500, -1000), 90, strength=0.6, entrenchment=2),
    unit("de-pocket-art", "de", "de-art-regt-1944", S.offset(SH, 0, 0), 270, strength=0.4),
    # ===== 独:第3装甲軍団(ルイシャンカ。救援の先鋒)=====
    # 第1装甲師団とベーケ重戦車連隊(ティーガー・パンター)はルイシャンカまで来たが、燃料が尽きて止まっていた。戦力は**仮置き**
    unit("de-1pd-pzgr", "de", "de-pzgr-regt-1944", S.offset(LY, 500, 0), 90, strength=0.5, training="veteran", entrenchment=1),
    unit("de-baeke-tiger", "de", "de-tiger-abt-1943", S.offset(LY, 0, -1000), 90, strength=0.4, training="veteran"),
    unit("de-baeke-panther", "de", "de-panther-abt-1944", S.offset(LY, 0, 1000), 90, strength=0.3, training="veteran"),
    unit("de-3pk-art", "de", "de-art-regt-1944", S.offset(LY, -2500, 0), 90, strength=0.6),
    # ===== ソ:第2ウクライナ方面軍・第1ウクライナ方面軍の包囲の輪 =====
    # 第27軍の狙撃兵師団は数週間の戦いで大きく減っていた(師団で数千人。TODO(要裏取り):Glantz・Zetterling)。狙撃兵連隊の戦力 0.45 は仮置き
    # 239高地とジュルジンツィ・ポチャピンツィの間に、第5親衛戦車軍の戦車と第27軍の狙撃兵、第5親衛騎兵軍団がいた(TODO(要裏取り):Glantz の地図)
    unit("su-tk-h239", "su", "su-tank-bde-1944", S.offset(H239, 0, 0), 90, strength=0.5, entrenchment=1),
    unit("su-tk-zh", "su", "su-tank-bde-1944", S.offset(ZH, 0, 1500), 90, strength=0.4),
    unit("su-rr-zh", "su", "su-rifle-regt-1944", S.offset(ZH, 0, 0), 90, strength=0.45, entrenchment=2),
    unit("su-rr-po", "su", "su-rifle-regt-1944", S.offset(PO, 0, 0), 90, strength=0.45, entrenchment=2),
    unit("su-rr-n", "su", "su-rifle-regt-1944", S.offset(ZH, 2500, 3500), 180, strength=0.45, entrenchment=1),
    unit("su-rr-s", "su", "su-rifle-regt-1944", S.offset(PO, 3500, -3500), 0, strength=0.45, entrenchment=1),
    unit("su-cav", "su", "su-rifle-regt-1942", S.offset(PO, 1500, -5000), 0, strength=0.6, training="veteran"),
    unit("su-art", "su", "su-art-regt-1943", S.offset(ZH, -1000, 5500), 180, strength=0.7),
    unit("su-atk", "su", "su-atk-regt-1943", S.offset(H239, -1500, -500), 90, strength=0.6, entrenchment=1),
]

objectives = [
    # 出口:ルイシャンカ(救援の陣地)。救援の橋頭堡は東のオクチャブリ(239高地の手前)まで延びていたので、範囲は 4km と広く取る
    # (2km では包囲の中の部隊が 2.5〜4km 手前で止まり、どの対戦でも出口に数えられなかった)
    objective("lysianka", "ルイシャンカ", LY, 3, "de", 4000),
    objective("hill239", "239高地", H239, 2, "su", 800),
    objective("zhurzhintsy", "ジュルジンツィ", ZH, 1, "su", 700),
    objective("pochapintsy", "ポチャピンツィ", PO, 1, "su", 700),
    objective("shenderovka", "シェンデロフカ", SH, 1, "de", 800),
]

S.fill_terrain(19440216, hill=0.08, forest=0.08, scale_m=2500, keep=[(u["x"], u["y"]) for u in units] + [(o["x"], o["y"]) for o in objectives])

POCKET = ["de-kab", "de-72id", "de-wiking-1", "de-wiking-2", "de-wallonien", "de-57id", "de-88id", "de-pocket-art"]


def hold(oid, pts):
    return L([("id", f"hold:{oid}"), ("type", "hold"), ("objective", oid), ("points", pts)])


victory = L(
    [
        (
            "de",
            L(
                [
                    (
                        "conditions",
                        [
                            # 出口の割合は救援部隊(始めからルイシャンカの範囲にいる。総戦力の約24%)も数える。包囲の中の部隊は残りの約76%なので、
                            # 0.65 ≒ 包囲の中の半分あまり、0.55 ≒ 約4割が抜けた(史実は兵の約6〜7割が抜けたが重装備を捨てた=戦力では少なめ。ゲームの設計)
                            L([("id", "out30"), ("type", "exitShare"), ("objectives", ["lysianka"]), ("min", 0.65), ("points", 4)]),
                            L([("id", "out20"), ("type", "exitShare"), ("objectives", ["lysianka"]), ("min", 0.55), ("points", 3)]),
                            hold("lysianka", 2),
                            hold("hill239", 1),
                        ],
                    ),
                    ("decisive", L([("minPoints", 9), ("requires", ["out30", "hold:lysianka"])])),
                    ("limited", L([("minPoints", 5), ("requires", ["out20"])])),
                    ("urgency", 1.0),
                ]
            ),
        ),
        (
            "su",
            L(
                [
                    (
                        "conditions",
                        [
                            L([("id", "deny"), ("type", "exitShare"), ("objectives", ["lysianka"]), ("side", "de"), ("max", 0.5), ("points", 4)]),
                            hold("hill239", 2),
                            hold("zhurzhintsy", 1),
                            hold("pochapintsy", 1),
                            hold("shenderovka", 1),
                            L([("id", "loss"), ("type", "enemyLoss"), ("min", 0.4), ("points", 2)]),
                        ],
                    ),
                    ("decisive", L([("minPoints", 8), ("requires", ["deny", "hold:hill239"])])),
                    ("limited", L([("minPoints", 5), ("requires", ["deny"])])),
                ]
            ),
        ),
    ]
)

reinforcements = [
    # ソ:17日の朝から戦車が集まってきた(第5親衛戦車軍の残り。仮置き)
    L([("turn", 9), ("id", "su-tk-reserve"), ("side", "su"), ("toe", "su-tank-bde-1944"), ("x", S.snap((P["zhurzhintsy"][0], S.height - 500))[0]), ("y", S.snap((P["zhurzhintsy"][0], S.height - 500))[1]),
       ("facing", 180), ("strength", 0.5)]),
]

scenario = L(
    [
        ("id", "korsun-1944-02-16"),
        ("name", "コルスン包囲からの脱出 1944年2月16〜17日(v0・概略図)"),
        (
            "description",
            "包囲されたシュテンマーマン集団が、夜の闇にまぎれてシェンデロフカから西へ、ルイシャンカの救援部隊を目指して抜け出す。"
            "239高地とジュルジンツィの間には、ソ連の戦車と狙撃兵が待つ。独軍は包囲の中の兵をルイシャンカへ届ければ勝ち、ソ連軍は食い止めれば勝ち。",
        ),
        (
            "notes",
            "v0。村・高地・川の位置は概略で、高地・森は自動生成(史実の地形ではない)。部隊は国ごとの実数の編制表(定数)に戦力の割合を掛けた仮置きで、"
            "包囲の中の師団は歩兵連隊1つで師団を表す。夜は暗い時間(1時間ごと)。勝利条件・指揮ポイント・補給量は仮置き。"
            "根拠は docs/research/korsun-1944-02.md。作り直しは tools/scenarios/build_korsun_1944_02_16.py。",
        ),
        ("packs", L([("rules", "ww1-korea"), ("branches", "ww1-korea"), ("weapons", ["ww1-korea-generic", "de", "su"]), ("toe", ["ww1-korea-generic", "de", "su"])])),
        ("sides", [L([("id", "de"), ("name", "ドイツ軍")]), L([("id", "su"), ("name", "ソ連軍")])]),
        ("time", L([("turnSeconds", 3600), ("stepSeconds", 60), ("startHour", 23), ("startDate", "1944-02-16")])),
        ("map", S.map()),
        ("roads", S.roads()),
        (
            "rules",
            L(
                [
                    ("maxTurns", MAX_TURNS),
                    ("objectives", objectives),
                    ("victory", victory),
                    ("commandPoints", L([("de", 6), ("su", 4)])),
                    # 天候:17日は吹雪だった(TODO(要裏取り))。雪で始め、ときどき曇りへ
                    ("weather", L([("initial", "snow"), ("changeChancePerHour", 0.05), ("minHoursBetweenChanges", 4), ("improveChance", 0.4), ("allowed", ["overcast", "snow"])])),
                    ("darkTurns", DARK),
                    ("reinforcements", reinforcements),
                ]
            ),
        ),
        ("units", units),
        (
            "depots",
            [
                # 包囲の中は空輸だけで、弾薬・燃料が乏しかった(量は仮置き)
                L([("id", "de-pocket"), ("side", "de"), ("nodeId", "e_edge"), ("ammoT", 40), ("fuelT", 10)]),
                L([("id", "de-3pk"), ("side", "de"), ("nodeId", "w_edge"), ("ammoT", 150), ("fuelT", 40), ("ammoPerDayT", 40), ("fuelPerDayT", 15)]),
                L([("id", "su-n"), ("side", "su"), ("nodeId", "n_edge"), ("ammoT", 250), ("fuelT", 120), ("ammoPerDayT", 60), ("fuelPerDayT", 30)]),
                L([("id", "su-s"), ("side", "su"), ("nodeId", "s_edge"), ("ammoT", 200), ("fuelT", 100), ("ammoPerDayT", 50), ("fuelPerDayT", 25)]),
            ],
        ),
    ]
)
scenario["historicalOutcome"] = L(
    [
        ("winner", "de"),
        ("level", "limited"),
        ("summary", "包囲の中の約5〜6万人のうち約3〜4万人がルイシャンカへ抜けた(数は資料で割れる)。重装備はほとんど捨て、239高地の下とグニロイ・ティキチ川で大きな損害を出した。シュテンマーマンは戦死した。"),
    ]
)
apply_names(scenario, {
    "de-kab": "B軍団支隊",
    "de-72id": "第72歩兵師団",
    "de-wiking-1": "ヴィーキング「ゲルマニア」連隊",
    "de-wiking-2": "ヴィーキング「ヴェストラント」連隊",
    "de-wallonien": "SS突撃旅団ワロン",
    "de-57id": "第57歩兵師団(後衛)",
    "de-88id": "第88歩兵師団(後衛)",
    "de-pocket-art": "包囲の中の砲兵",
    "de-1pd-pzgr": "第1装甲師団の擲弾兵",
    "de-baeke-tiger": "ベーケ重戦車連隊(ティーガー)",
    "de-baeke-panther": "ベーケ重戦車連隊(パンター)",
    "de-3pk-art": "第3装甲軍団の砲兵",
    "su-tk-h239": "戦車旅団(239高地)",
    "su-tk-zh": "戦車旅団(ジュルジンツィの北)",
    "su-rr-zh": "狙撃兵連隊(ジュルジンツィ)",
    "su-rr-po": "狙撃兵連隊(ポチャピンツィ)",
    "su-rr-n": "狙撃兵連隊(北)",
    "su-rr-s": "狙撃兵連隊(南)",
    "su-cav": "第5親衛騎兵軍団の師団",
    "su-art": "軍の砲兵",
    "su-atk": "対戦車連隊",
    "su-tk-reserve": "戦車旅団(予備)",
})
scenario["formations"] = formations(
    scenario,
    [
        ("de-stemmermann", "シュテンマーマン集団", "de", None, ["de-pocket-art"]),
        ("de-xi", "第11軍団", "de", "de-stemmermann", ["de-72id", "de-wiking-1", "de-wiking-2", "de-wallonien", "de-57id"]),
        ("de-xlii", "第42軍団", "de", "de-stemmermann", ["de-kab", "de-88id"]),
        ("de-iiipk", "第3装甲軍団", "de", None, ["de-1pd-pzgr", "de-baeke-tiger", "de-baeke-panther", "de-3pk-art"]),
        ("su-ring", "包囲の輪", "su", None, ["su-art", "su-atk", "su-cav"]),
        ("su-5gta", "第5親衛戦車軍", "su", "su-ring", ["su-tk-h239", "su-tk-zh", "su-tk-reserve"]),
        ("su-27a", "第27軍", "su", "su-ring", ["su-rr-zh", "su-rr-po", "su-rr-n", "su-rr-s"]),
    ],
)
# 指揮区分は書かない(1人用)
# 包囲の中の師団は重い装備と直轄部隊の多くを失っていた(突破の前に砲・車両を壊した)。
# 救援の第1装甲師団も擲弾兵だけを出しているので、師団直轄の部隊と軍団の重高射砲を足さない
__import__("divisional_troops").SKIP["korsun-1944-02-16"] = {"第72歩兵師団", "第57歩兵師団", "第88歩兵師団", "第1装甲師団"}
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {MAX_TURNS} ターン)")
    print("包囲の中:", POCKET)
