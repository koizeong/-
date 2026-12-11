#!/usr/bin/env python3
"""
臨津江(イムジン河)の戦い 1951年4月22〜25日 のシナリオファイル(v0・概略図)を作る。

    python3 tools/scenarios/build_imjin_1951_04_22.py

出力: data/scenarios/imjin-1951-04-22.json

中国人民志願軍の春季攻勢(第5次戦役)の西部。英第29歩兵旅団(グロスター・ノーサンバーランド・アルスターの3大隊とベルギー大隊、
第8軽騎兵連隊のセンチュリオン、第45野砲連隊の25ポンド砲)が、臨津江の南の丘で志願軍の第63軍(第187・188・189師団、約27,000人)を3日支える。
グロスター大隊は235高地(グロスター・ヒル)で囲まれ、救援の歩兵と戦車は高地の手前で止められた。
根拠と残りの裏取りは docs/research/imjin-1951-04.md。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import apply_names, Sketch, objective, unit  # noqa: E402
from common import formations  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/imjin-1951-04-22.json"

# 地図:16km × 14km、250m のセル。中心は戦場の座標(37°56′33″N 126°56′21″E。Wikipedia の記事の座標を検索の要約で確かめた)。
# 川・丘・大隊の位置は**概略**(資料の要約の「グロスターは左翼の渡り場、ノーサンバーランドはその北東約2マイル、ベルギーは右翼の川の北の194高地、
# アルスターは予備」から置いた)。TODO(要裏取り):Osprey『Imjin River 1951』・Farrar-Hockley『The British Part in the Korean War』の地図
S = Sketch(origin=(37.9425, 126.9392), cols=64, rows=56)
W, H = S.width, S.height

# 臨津江:北東から南西へ流れる(概略)。4月は浅く、志願軍は歩いて渡った → 歩いて越えられる川 river(大河にしない)
S.terrain("~", "river")
IMJIN = [(W, 11500), (12000, 10500), (8000, 9500), (5000, 8800), (2500, 8000), (0, 7400)]
S.line(IMJIN, "~", 0)
S.line([(x, y + 250) for x, y in IMJIN], "~", 0)  # 斜めのすき間をふさぐ

S.terrain("H", "hill")
# 235高地(グロスター・ヒル)・148高地(城山)・ノーサンバーランドの丘・ベルギーの194高地。位置は概略(TODO(要裏取り))
CHOKSONG = S.snap((3000, 6800))  # 積城の渡り場の南の村(グロスター大隊の陣地)
CASTLE = S.snap((3800, 7700))  # 148高地(城山)。A中隊
HILL235 = S.snap((2300, 4800))  # 235高地
RNF = S.snap((7200, 7600))  # グロスターの北東約2マイル(3.2km)
BELGIAN = S.snap((12500, 12000))  # 川の北の194高地(右翼)
RUR = S.snap((8500, 4300))  # 予備
for p, r in [(HILL235, 3), (CASTLE, 1), (RNF, 2), (BELGIAN, 2), (S.snap((5200, 5600)), 2), (S.snap((10500, 7000)), 2), (S.snap((1200, 6000)), 2)]:
    S.mark(p, "H", r)

S.terrain("T", "town")
SOUTH = S.snap((9000, 600))  # 議政府へ向かう道の分かれ(旅団の後ろ。目標)
S.mark(CHOKSONG, "T")
S.mark(SOUTH, "T")

# 道路:積城の渡り場から南へ235高地の東を抜ける道と、川の北東から南へ議政府へ向かう道(旅団の補給路)。形は概略
S.node("ford", S.snap((3000, 8400)))
S.node("n_ford", S.snap((3000, H - 125)))
S.node("choksong", CHOKSONG)
S.node("sw", S.snap((3200, 125)))
S.node("rnf", S.snap((7800, 6800)))
S.node("bridge", S.snap((11500, 10600)))  # 東の渡り(ベルギーの後ろ)
S.node("n_east", S.snap((13000, H - 125)))
S.node("e_edge", S.snap((W - 125, 9000)))
S.node("junction", S.snap((9000, 2500)))
S.node("south", SOUTH)
S.node("s_edge", S.snap((9000, 125)))
for a, b in [("n_ford", "ford"), ("ford", "choksong"), ("choksong", "sw"), ("n_east", "bridge"), ("bridge", "rnf"), ("rnf", "junction"),
             ("junction", "south"), ("south", "s_edge"), ("choksong", "junction"), ("e_edge", "bridge")]:
    S.road(a, b)

# 時間:22日18:00 から 25日17:00 まで1時間ごと。夜(19:00〜05:00)は暗い時間(志願軍の夜の渡河と夜襲)。
#   22日の夜=ターン2〜12、23日の昼=13〜25、23日の夜=26〜36、24日の昼=37〜49、24日の夜=50〜60、25日の昼=61〜72
# TODO(要裏取り):日の出・日の入り(北緯38度の4月下旬)と当時の時刻帯
MAX_TURNS = 72
DARK = [L([("from", 2), ("to", 12)]), L([("from", 26), ("to", 36)]), L([("from", 50), ("to", 60)])]

# 英第29歩兵旅団。3月から同じ線にいたので陣地レベルは戦いの途中に築ける上限の3(鉄条網・地雷はほとんどなかった=4にしない。TODO(要裏取り))。
# 前線の4つは死守の姿勢で始める(グロスターは高地で最後まで踏みとどまった。ゲームの設計)。
# 1950年の英の歩兵大隊の編制表がないので1944年の大隊で代えた(TODO(要裏取り))。
# ベルギー大隊(ルクセンブルクの小隊つき)も同じ大隊で代え、戦力0.9 は仮置き
units = [
    unit("uk-glosters", "uk", "uk-inf-bn-1944", CHOKSONG, 0, entrenchment=3, stance="defense"),
    unit("uk-glosters-a", "uk", "uk-inf-bn-1944", CASTLE, 0, entrenchment=3, stance="defense", strength=0.25),  # A中隊(城山)
    unit("uk-rnf", "uk", "uk-inf-bn-1944", RNF, 345, entrenchment=3, stance="defense"),
    unit("be-bn", "uk", "uk-inf-bn-1944", BELGIAN, 0, entrenchment=3, stance="defense", strength=0.9),
    unit("uk-rur", "uk", "uk-inf-bn-1944", RUR, 0, entrenchment=1),
    # 第8軽騎兵連隊 C中隊のセンチュリオン(連隊の3中隊のうち1つ。両数は TODO(要裏取り))
    unit("uk-8h-c", "uk", "uk-armd-regt-1950", S.snap((9500, 3500)), 0, strength=0.3),
    unit("uk-45fd", "uk", "uk-field-regt-25pdr", S.snap((7500, 2200)), 0, entrenchment=1),
    # 第55野戦工兵中隊(師団工兵の野戦中隊3つのうち1つ)
    unit("uk-55re", "uk", "uk-re-fd-coys-1944", S.snap((10500, 2500)), 0, strength=0.3),
]
# 第170迫撃砲中隊(4.2インチ)は英の迫撃砲の編制表がなく入れていない(TODO(要裏取り))

# 志願軍第63軍:第187・188・189師団、約27,000人。「師団が1つずつ梯団で」攻めた(資料の要約)。
# 師団ごとに歩兵連隊3。第187師団は積城の渡り場(グロスター)へ、第188師団はノーサンバーランド・ベルギーへ(割り当ては**仮置き**。
# 第187師団の第559連隊が川を渡った、は要約で確かめた)。第189師団は23日の夜に第2梯団として入る(時刻は仮置き)
def cn(uid, p, facing=180, **kw):
    return unit(uid, "cn", "cn-inf-regt-1950", S.snap(p), facing, "column", training="veteran", **kw)


units += [
    cn("cn-559", (2500, 12500)),
    cn("cn-560", (4500, 13200)),
    cn("cn-561", (1200, 12800)),
    cn("cn-562", (7500, 12800)),
    cn("cn-563", (11000, 13300)),
    cn("cn-564", (14500, 13000), facing=225),
]
reinforcements = []
for uid, (x, y) in [("cn-565", (2500, H - 125)), ("cn-566", (6500, H - 125)), ("cn-567", (12000, H - 125))]:
    p = S.snap((x, y))
    reinforcements.append(L([("turn", 26), ("id", uid), ("side", "cn"), ("toe", "cn-inf-regt-1950"), ("x", p[0]), ("y", p[1]), ("facing", 180)]))
# 救援隊:24日に歩兵と戦車の救援隊が235高地の手前約2,000ヤードで止められた(要約)。
# 部隊はフィリピン第10大隊戦闘団と米の戦車とされるが、検索の要約では確かめられなかった(TODO(要裏取り))。米の大隊1と戦車の中隊で置いた
SE = S.nodes["s_edge"]
reinforcements += [
    L([("turn", 40), ("id", "un-relief-inf"), ("side", "uk"), ("toe", "us-inf-bn-1950"), ("x", SE["x"] - 500), ("y", SE["y"]), ("facing", 0)]),
    L([("turn", 40), ("id", "un-relief-tk"), ("side", "uk"), ("toe", "us-tank-bn-1950-e8"), ("x", SE["x"]), ("y", SE["y"]), ("facing", 0), ("strength", 0.25)]),
]

objectives = [
    objective("choksong", "積城(渡り場)", CHOKSONG, 1, "uk", 600),
    objective("hill235", "235高地(グロスター・ヒル)", HILL235, 2, "uk", 600),
    objective("rnf", "ノーサンバーランドの丘", RNF, 1, "uk", 600),
    objective("south", "議政府への道の分かれ", SOUTH, 3, "uk", 700),
]

S.fill_terrain(19510422, hill=0.4, forest=0.08, scale_m=1500,
               keep=[(u["x"], u["y"]) for u in units] + [(o["x"], o["y"]) for o in objectives])

def cond(cid, kind, points, **kw):
    return L([("id", cid), ("type", kind), *kw.items(), ("points", points)])


scenario = L(
    [
        ("id", "imjin-1951-04-22"),
        ("name", "臨津江の戦い 1951年4月22〜25日(v0・概略図)"),
        (
            "description",
            "朝鮮戦争、志願軍の春季攻勢。英第29歩兵旅団とベルギー大隊が、臨津江の南の丘で志願軍第63軍の3個師団の夜の渡河と夜襲を3日支える。"
            "グロスター大隊は235高地で囲まれる。議政府への道を守り切れるか。",
        ),
        (
            "notes",
            "v0。川・丘・大隊の位置は概略で、高地・森は自動生成(史実の地形ではない)。英の歩兵は1944年の大隊で代えた。"
            "志願軍の連隊の割り当て・第2梯団の時刻・救援隊の顔ぶれは仮置き。夜は暗い時間として1時間ごとに解く。"
            "根拠は docs/research/imjin-1951-04.md。作り直しは tools/scenarios/build_imjin_1951_04_22.py。",
        ),
        (
            "packs",
            L(
                [
                    ("rules", "ww1-korea"),
                    ("branches", "ww1-korea"),
                    ("weapons", ["ww1-korea-generic", "uk", "us", "su", "korea-north"]),
                    ("toe", ["ww1-korea-generic", "uk", "us", "su", "korea-north"]),
                ]
            ),
        ),
        ("sides", [L([("id", "uk"), ("name", "国連軍(英第29旅団)")]), L([("id", "cn"), ("name", "中国人民志願軍")])]),
        ("time", L([("turnSeconds", 3600), ("stepSeconds", 60), ("startHour", 18), ("startDate", "1951-04-22")])),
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
                                # 遅滞戦(ゲームの設計)。志願軍:渡り場と235高地を取れば限定的(史実)、道の分かれまで抜け旅団の半ばを失わせれば決定的。急ぎ度 0.8(攻勢の一部)
                                ("cn", L([
                                    ("conditions", [cond("hold:south", "hold", 3, objective="south"), cond("hold:hill235", "hold", 2, objective="hill235"),
                                                    cond("hold:choksong", "hold", 1, objective="choksong"), cond("hold:rnf", "hold", 1, objective="rnf"),
                                                    cond("enemy-loss", "enemyLoss", 2, min=0.5)]),
                                    ("decisive", L([("minPoints", 8), ("requires", ["hold:south", "enemy-loss"])])),
                                    ("limited", L([("minPoints", 3), ("requires", ["hold:hill235", "hold:choksong"])])),
                                    ("urgency", 0.8),
                                ])),
                                # 国連軍:道の分かれを25日の朝(ターン61)まで渡さなければ限定的(史実:旅団は25日に下がるまで道を保ち、米第1軍団の後退の時を稼いだ)。
                                # 終わりまで渡さず、235高地も24日の夕方(ターン49)まで保てば決定的
                                ("uk", L([
                                    ("conditions", [cond("delay:south", "holdUntil", 3, objective="south", turn=61), cond("keep:south", "holdUntil", 2, objective="south", turn=MAX_TURNS),
                                                    cond("delay:hill235", "holdUntil", 2, objective="hill235", turn=49), cond("enemy-loss", "enemyLoss", 2, min=0.25)]),
                                    ("decisive", L([("minPoints", 7), ("requires", ["delay:south", "keep:south", "delay:hill235"])])),
                                    ("limited", L([("minPoints", 3), ("requires", ["delay:south"])])),
                                ])),
                            ]
                        ),
                    ),
                    ("commandPoints", L([("uk", 4), ("cn", 6)])),
                    ("weather", L([("initial", "clear"), ("changeChancePerHour", 0.05), ("minHoursBetweenChanges", 3), ("improveChance", 0.5), ("allowed", ["clear", "overcast", "rain"])])),
                    ("darkTurns", DARK),
                    ("reinforcements", reinforcements),
                ]
            ),
        ),
        ("units", units),
        (
            "depots",
            [
                # 量は TODO(要裏取り)
                L([("id", "uk-bde"), ("side", "uk"), ("nodeId", "junction"), ("ammoT", 200), ("fuelT", 80), ("ammoPerDayT", 60), ("fuelPerDayT", 20)]),
                L([("id", "uk-rear"), ("side", "uk"), ("nodeId", "s_edge"), ("ammoT", 200), ("fuelT", 150), ("ammoPerDayT", 60), ("fuelPerDayT", 30)]),
                L([("id", "cn-north"), ("side", "cn"), ("nodeId", "n_ford"), ("ammoT", 120), ("fuelT", 10), ("ammoPerDayT", 20)]),
                L([("id", "cn-east"), ("side", "cn"), ("nodeId", "n_east"), ("ammoT", 120), ("fuelT", 10), ("ammoPerDayT", 20)]),
            ],
        ),
    ]
)
scenario["historicalOutcome"] = L(
    [
        ("winner", None),
        ("level", "draw"),
        (
            "summary",
            "志願軍は渡り場と235高地を取り、グロスター大隊は25日に突破を図ったが戻れたのは39人で、大隊長カーン中佐も捕虜になった。"
            "旅団は25日に下がったが3日の足止めで米第1軍団の後退の時を稼ぎ、ソウルへの突進は止まった(ゲームでは両軍の限定的=引き分け)。",
        ),
    ]
)
apply_names(scenario, {
    "uk-glosters": "グロスター連隊 第1大隊",
    "uk-glosters-a": "グロスター大隊 A中隊(城山)",
    "uk-rnf": "ロイヤル・ノーサンバーランド・フュージリアーズ 第1大隊",
    "be-bn": "ベルギー大隊",
    "uk-rur": "ロイヤル・アルスター・ライフルズ 第1大隊",
    "uk-8h-c": "第8軽騎兵連隊 C中隊(センチュリオン)",
    "uk-45fd": "第45野砲連隊",
    "uk-55re": "第55野戦工兵中隊",
    "un-relief-inf": "救援隊の歩兵",
    "un-relief-tk": "救援隊の戦車",
    "cn-559": "第559連隊",
    "cn-560": "第187師団の連隊",
    "cn-561": "第187師団の連隊",
    "cn-562": "第188師団の連隊",
    "cn-563": "第188師団の連隊",
    "cn-564": "第188師団の連隊",
    "cn-565": "第189師団の連隊",
    "cn-566": "第189師団の連隊",
    "cn-567": "第189師団の連隊",
})
scenario["formations"] = formations(
    scenario,
    [
        ("uk-29bde", "第29歩兵旅団", "uk", None, ["uk-glosters", "uk-glosters-a", "uk-rnf", "be-bn", "uk-rur", "uk-8h-c", "uk-45fd", "uk-55re"]),
        ("un-relief", "救援隊", "uk", None, ["un-relief-inf", "un-relief-tk"]),
        ("cn-63a", "第63軍", "cn", None, []),
        # 連隊の師団への割り当ては、第559連隊(第187師団)のほかは仮置き(TODO(要裏取り))
        ("cn-187", "第187師", "cn", "cn-63a", ["cn-559", "cn-560", "cn-561"]),
        ("cn-188", "第188師", "cn", "cn-63a", ["cn-562", "cn-563", "cn-564"]),
        ("cn-189", "第189師", "cn", "cn-63a", ["cn-565", "cn-566", "cn-567"]),
    ],
)

# 志願軍の師団は1950年の連隊3つだけで置き、師団直轄の工兵・捜索は自動で足さない(英は旅団で、師団でない)
__import__("divisional_troops").SKIP["imjin-1951-04-22"] = {"第187師", "第188師", "第189師", "第187師団", "第188師団", "第189師団"}
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {MAX_TURNS} ターン)")
