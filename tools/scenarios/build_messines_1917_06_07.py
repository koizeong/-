#!/usr/bin/env python3
"""
メシーヌの戦い 1917年6月7〜8日 のシナリオファイル(2人用 v0・概略図)を作る。

    python3 tools/scenarios/build_messines_1917_06_07.py

出力: data/scenarios/messines-1917-06-07.json

ユーザー判断(2026-12):1人用・2人用・4人用の作戦を6つずつ。これは2人用(各陣営2つの指揮区分)。ルールパックは第一次大戦の ww1。

英第2軍(プルーマー)のメシーヌ尾根の攻撃。6月7日 03:10、尾根の下に掘った19の坑道の爆薬を一度に爆ぜさせ、
北から第10軍団・第9軍団・第2アンザック軍団が移動弾幕の後ろについて尾根へ登った。尾根を守ったのは独第4軍のヴィトシャーテ集団の師団。
第36(アルスター)師団と第16(アイルランド)師団がヴィトシャーテを、ニュージーランド師団がメシーヌを取り、
午後には第4オーストラリア師団などが尾根の東のオーストタヴェルネ線へ出た。

部隊は英の1918年の歩兵旅団(1師団の先頭の旅団を1つの駒)と独の1918年の歩兵連隊。坑道の爆破と17日の砲撃は、
独の第1線の連隊の始めの戦力・士気で表す(坑道そのものは表さない)。根拠と残りの裏取りは docs/research/messines-1917-06.md。
尾根・線の位置は概略、独の師団の顔ぶれ・位置・戦力・時刻の多くは TODO(要裏取り):
出典候補 Edmonds『Military Operations France and Belgium 1917』2巻、Bean『The AIF in France 1917』、Passingham『Pillars of Fire』。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, hold, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/messines-1917-06-07.json"

PACKS = L(
    [
        ("rules", "ww1"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "uk", "de"]),
        ("toe", ["ww1-korea-generic", "uk", "de"]),
    ]
)

# 32km × 24km(400m のセル 80 × 60)
S = Sketch(origin=(50.780, 2.890), cols=80, rows=60, cell=400)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("messines", ("メシーヌ(尾根の南の村)", 50.7655, 2.8953)),
        ("wytschaete", ("ヴィトシャーテ(尾根の北の村)", 50.7863, 2.8806)),
        ("crest", ("尾根の頂(ヴィトシャーテとメシーヌの間)", 50.777, 2.892)),
        ("oosttaverne", ("オーストタヴェルネ(尾根の東の線)", 50.792, 2.920)),
        ("steloi", ("サン=テロワ(北の端)", 50.810, 2.885)),
        ("ploeg", ("プルーフステールの森の北(南の端)", 50.750, 2.880)),
        ("kemmel", ("ケンメル(英の後ろ)", 50.783, 2.828)),
        ("warneton", ("ワーストン(独の後ろ)", 50.752, 2.950)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

# 出発線(北から南へ)。英は西、独は東
FRONT_PTS = [at(50.825, 2.873), at(50.800, 2.870), at(50.786, 2.866), at(50.770, 2.876), at(50.745, 2.885)]


def along(t, m):
    """出発線の t(0=北・1=南)の所から東へ m(負なら西)"""
    n = len(FRONT_PTS) - 1
    i = min(int(t * n), n - 1)
    f = t * n - i
    (x0, y0), (x1, y1) = FRONT_PTS[i], FRONT_PTS[i + 1]
    return (round(x0 + (x1 - x0) * f + m), round(y0 + (y1 - y0) * f))


def line_at(m):
    return [(x + m, y) for (x, y) in FRONT_PTS]


S.terrain("T", "town")
S.terrain("F", "forest")
S.terrain("H", "hill")
S.terrain("C", "cratered")
S.terrain("X", "trench")
for m in (-200, 200, 600):
    S.line(line_at(m), "C", 0)
S.line(line_at(300), "X")  # 独の第1線
S.line(line_at(1600), "X")  # 尾根の線
S.line([(x + 1000, y) for (x, y) in [P["steloi"], P["oosttaverne"], P["warneton"]]], "X")  # オーストタヴェルネ線(概略)
S.line([at(50.815, 2.885), at(50.790, 2.887), at(50.775, 2.893), at(50.755, 2.895)], "H", 1)
S.mark(P["crest"], "H", 1)
S.mark(at(50.750, 2.870), "F", 3)  # プルーフステールの森
S.mark(at(50.785, 2.835), "H", 3)  # ケンメル山
for k in ("messines", "wytschaete", "oosttaverne", "steloi", "kemmel", "warneton"):
    S.mark(P[k], "T", 0)
S.fill_terrain(seed=1917060701, hill=0.02, forest=0.04, scale_m=2000, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "w_edge": S.snap((0, P["kemmel"][1])),
    "nw_edge": S.snap((0, S.height - 2000)),
    "sw_edge": S.snap((0, 2000)),
    "e_edge": S.snap((S.width, P["oosttaverne"][1])),
    "se_edge": S.snap((S.width, P["warneton"][1])),
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("w_edge", "kemmel"), ("kemmel", "wytschaete"), ("nw_edge", "steloi"), ("steloi", "wytschaete"), ("wytschaete", "crest"), ("crest", "messines"),
    ("sw_edge", "ploeg"), ("ploeg", "messines"), ("messines", "warneton"), ("warneton", "se_edge"), ("wytschaete", "oosttaverne"), ("oosttaverne", "e_edge"),
    ("steloi", "oosttaverne"), ("crest", "oosttaverne"),
]:
    S.road(a, b)

# 時間:7日 03:00〜8日 21:00。昼は 04:00〜21:00、夜は7時間を1ターン
D = Days("1917-06-07", 3, 4, 21, 2)
FACE, BACK = 90, 270

BR = []
# ======== 北から:第10軍団(第47・第41・第23師団)、第9軍団(第19・第16・第36師団)、第2アンザック軍団(第25・ニュージーランド・第3オーストラリア師団) ========
LEAD = [
    ("x-47", "第140旅団(第47(ロンドン)師団)", 0.04), ("x-41", "第122旅団(第41師団)", 0.14), ("x-23", "第69旅団(第23師団)", 0.24),
    ("ix-19", "第58旅団(第19(ウェスタン)師団)", 0.34), ("ix-16", "第47旅団(第16(アイルランド)師団)", 0.44), ("ix-36", "第107旅団(第36(アルスター)師団)", 0.54),
    ("az-25", "第74旅団(第25師団)", 0.66), ("az-nz", "ニュージーランド第2旅団(ニュージーランド師団)", 0.78), ("az-3a", "第9オーストラリア旅団(第3オーストラリア師団)", 0.92),
]
for uid, nm, t in LEAD:
    BR.append(unit(f"br-{uid}", "br", "uk-inf-bde-1918", along(t, -500), FACE, name=nm, training="veteran" if uid in ("az-nz", "ix-36", "ix-16") else "regular"))
SECOND = [
    ("x-41b", "第124旅団(第41師団)", 0.14), ("ix-16b", "第49旅団(第16(アイルランド)師団)", 0.44), ("ix-36b", "第109旅団(第36(アルスター)師団)", 0.54),
    ("az-nzb", "ニュージーランド第3旅団(ニュージーランド師団)", 0.78),
]
for uid, nm, t in SECOND:
    BR.append(unit(f"br-{uid}", "br", "uk-inf-bde-1918", along(t, -1800), FACE, "column", name=nm, training="regular"))
BR += [
    unit("br-tk-a", "br", "uk-tank-bn-mk5-1918", along(0.4, -1500), FACE, "column", name="戦車軍団の大隊(Mark IV。北)", training="green", strength=0.6),
    unit("br-tk-b", "br", "uk-tank-bn-mk5-1918", along(0.75, -1500), FACE, "column", name="戦車軍団の大隊(Mark IV。南)", training="green", strength=0.6),
    unit("br-mg-x", "br", "uk-mg-bn-1918", along(0.2, -1200), FACE, name="第10軍団の機関銃中隊の集団", training="regular"),
    unit("br-mg-az", "br", "uk-mg-bn-1918", along(0.8, -1200), FACE, name="第2アンザック軍団の機関銃中隊の集団", training="regular"),
]
for k, t in enumerate((0.08, 0.28, 0.48, 0.68, 0.88)):
    BR.append(unit(f"br-art-{k + 1}", "br", "uk-rfa-bde-1918", along(t, -2600), FACE, name=f"第2軍の野砲旅団({k + 1})"))
BR.append(unit("br-heavy", "br", "uk-rfa-bde-1918", along(0.5, -3500), FACE, name="第2軍の重砲群(4.5インチ榴弾砲で代える)"))
units = list(BR)

DE = []
# ======== ヴィトシャーテ集団(第9予備軍団)。北から第204・第35・第2・第40師団と第3バイエルン師団(TODO(要裏取り):顔ぶれと受け持ち) ========
for i, (div, t0, t1) in enumerate(
    [("第204歩兵師団", 0.0, 0.2), ("第35歩兵師団", 0.2, 0.4), ("第2歩兵師団", 0.4, 0.6), ("第40歩兵師団", 0.6, 0.8), ("第3バイエルン歩兵師団", 0.8, 1.0)]
):
    t = (t0 + t1) / 2
    # 第1線の連隊は坑道の爆破と17日の砲撃で戦力0.4・士気0.3、尾根の連隊は戦力0.6・士気0.5、どちらも掩蔽壕が壊れて陣地3
    # (戦力0.5/0.7・士気0.4/0.6・陣地4では AI 同士4戦で独の勝ち4・英の損耗3〜7%と、史実の英の決定的と逆だったため)
    DE.append(unit(f"de-{i + 1}-a", "de", "de-ir-1918", along(t, 500), BACK, name=f"{div}の第1線の連隊", training="regular", strength=0.4, morale=0.3, entrenchment=3))
    DE.append(unit(f"de-{i + 1}-b", "de", "de-ir-1918", along(t, 1700), BACK, name=f"{div}の尾根の連隊", training="regular", strength=0.6, morale=0.5, entrenchment=3))
for k, t in enumerate((0.2, 0.5, 0.8)):
    DE.append(unit(f"de-art-{k + 1}", "de", "de-art-abt-1918", along(t, 4500), BACK, name=f"ヴィトシャーテ集団の砲兵({k + 1})", strength=0.5))
DE.append(unit("de-pi", "de", "de-pi-bn-1918", along(0.5, 3000), BACK, name="工兵大隊", training="regular", strength=0.6))
units += DE

reinforcements = [
    # 反撃師団(アイングライフ師団)。午後に尾根の東へ(TODO(要裏取り):第1近衛予備師団・第24師団が来た時刻)
    reinforcement("de-1gr-a", "de", "de-ir-1918", EDGES["e_edge"], 270, D.turn(1, 13), "第1近衛予備師団の連隊(反撃)", training="veteran"),
    reinforcement("de-1gr-b", "de", "de-ir-1918", EDGES["se_edge"], 270, D.turn(1, 14), "第1近衛予備師団の連隊(反撃・第2)", training="veteran"),
    reinforcement("de-24-a", "de", "de-ir-1918", EDGES["e_edge"], 270, D.turn(2, 6), "第24師団の連隊(8日)", training="regular"),
    reinforcement("de-art-r", "de", "de-art-abt-1918", EDGES["e_edge"], 270, D.turn(1, 15), "反撃師団の砲兵", strength=0.8),
    # 午後のオーストタヴェルネ線への攻撃(第4オーストラリア師団・第11師団・第24師団)
    reinforcement("br-az-4a", "br", "uk-inf-bde-1918", EDGES["w_edge"], 90, D.turn(1, 9), "第12オーストラリア旅団(第4オーストラリア師団)", training="veteran"),
    reinforcement("br-az-4b", "br", "uk-inf-bde-1918", EDGES["sw_edge"], 90, D.turn(1, 9), "第13オーストラリア旅団(第4オーストラリア師団)", training="veteran"),
    reinforcement("br-ix-11", "br", "uk-inf-bde-1918", EDGES["w_edge"], 90, D.turn(1, 10), "第33旅団(第11師団)", training="regular"),
    reinforcement("br-x-24", "br", "uk-inf-bde-1918", EDGES["nw_edge"], 90, D.turn(1, 10), "第17旅団(第24師団)", training="regular"),
]

objectives = [
    objective("wytschaete", "ヴィトシャーテ", P["wytschaete"], 2, "de", 600),
    objective("messines", "メシーヌ", P["messines"], 2, "de", 600),
    objective("crest", "尾根の頂", P["crest"], 2, "de", 600),
    # 奥のオーストタヴェルネ線は目標にしない(AI が始めから奥の目標の攻囲に入り、尾根を攻めずにターンを使ったため。ヴィミーと同じ)
    objective("steloi", "サン=テロワ", P["steloi"], 1, "de", 500),
]
HOLDS = [hold(o["id"], o["weight"]) for o in objectives]
victory = L(
    [
        ("br", side_victory(HOLDS + [enemy_loss(2, 0.4, "de-loss")], (7, ["hold:wytschaete", "hold:messines", "hold:crest", "hold:steloi"]), (4, ["hold:wytschaete", "hold:messines"]), urgency=1.0)),
        ("de", side_victory(HOLDS + [enemy_loss(2, 0.3, "br-loss")], (7, ["hold:wytschaete", "hold:messines", "hold:crest"]), (4, ["hold:crest"]))),
    ]
)

COMMANDS = [
    ("br-north", "br", "第10軍団と第9軍団(北と真ん中。ヴィトシャーテ)", ["br-x", "br-ix"]),
    ("br-anzac", "br", "第2アンザック軍団と軍の砲兵(南。メシーヌ)", ["br-az", "br-arty"]),
    ("de-north", "de", "ヴィトシャーテ集団の北(第204・第35・第2師団)", ["de-204", "de-35", "de-2"]),
    ("de-south", "de", "ヴィトシャーテ集団の南と反撃師団(第40・第3バイエルン・第1近衛予備・第24師団)", ["de-40", "de-3b", "de-res"]),
]
FORMATIONS = [
    ("br-2a", "英第2軍(プルーマー)", "br", None, []),
    ("br-x", "第10軍団(モーランド)", "br", "br-2a", ["br-x-47", "br-x-41", "br-x-41b", "br-x-23", "br-x-24", "br-mg-x"]),
    ("br-ix", "第9軍団(ハミルトン=ゴードン)", "br", "br-2a", ["br-ix-19", "br-ix-16", "br-ix-16b", "br-ix-36", "br-ix-36b", "br-ix-11", "br-tk-a"]),
    ("br-az", "第2アンザック軍団(ゴドリー)", "br", "br-2a", ["br-az-25", "br-az-nz", "br-az-nzb", "br-az-3a", "br-az-4a", "br-az-4b", "br-tk-b", "br-mg-az"]),
    ("br-arty", "第2軍の砲兵", "br", "br-2a", ["br-art-1", "br-art-2", "br-art-3", "br-art-4", "br-art-5", "br-heavy"]),
    ("de-gw", "ヴィトシャーテ集団(第9予備軍団)", "de", None, ["de-art-1", "de-art-2", "de-art-3", "de-pi"]),
    ("de-204", "第204歩兵師団", "de", "de-gw", ["de-1-a", "de-1-b"]),
    ("de-35", "第35歩兵師団", "de", "de-gw", ["de-2-a", "de-2-b"]),
    ("de-2", "第2歩兵師団", "de", "de-gw", ["de-3-a", "de-3-b"]),
    ("de-40", "第40歩兵師団", "de", "de-gw", ["de-4-a", "de-4-b"]),
    ("de-3b", "第3バイエルン歩兵師団", "de", "de-gw", ["de-5-a", "de-5-b"]),
    ("de-res", "反撃師団(第1近衛予備・第24師団)", "de", "de-gw", ["de-1gr-a", "de-1gr-b", "de-24-a", "de-art-r"]),
]
__import__("divisional_troops").SKIP["messines-1917-06-07"] = {
    "第47(ロンドン)師団", "第41師団", "第23師団", "第19(ウェスタン)師団", "第16(アイルランド)師団", "第36(アルスター)師団", "第25師団", "第11師団", "第24師団",
    "第3オーストラリア師団", "第4オーストラリア師団", "ニュージーランド師団", "第204歩兵師団", "第35歩兵師団", "第2歩兵師団", "第40歩兵師団", "第3バイエルン歩兵師団",
    "第1近衛予備師団", "第47師団", "第19師団", "第16師団", "第36師団", "第3師団", "第4師団", "第204師団", "第35師団", "第2師団", "第40師団", "第1師団",
}

scenario = write_scenario(
    OUT,
    sid="messines-1917-06-07",
    name="メシーヌの戦い 1917年6月7〜8日(2人用 v0・概略図)",
    description=(
        "6月7日 03:10、メシーヌ尾根の下に掘った19の坑道の爆薬が一度に爆ぜる。英第2軍の3つの軍団は移動弾幕の後ろについて、"
        "ヴィトシャーテとメシーヌの村が乗る尾根へ登り、午後には尾根の東のオーストタヴェルネ線を目指す。独の反撃師団は間に合うか。"
        "第一次大戦のルールパック。32×24km、2日。各陣営2つの指揮区分で、1対1でも2人で1つの陣営を受け持っても遊べる。"
    ),
    notes=(
        "2人用 v0(ユーザー判断 2026-12)。尾根・線の位置は概略、独の師団の顔ぶれ・位置・戦力・時刻の多くは TODO(要裏取り)。"
        "英の旅団は英の1918年の歩兵旅団で代える(1師団の先頭の旅団を1つの駒)。坑道の爆破と砲撃は独の第1線の連隊の始めの戦力・士気で表す。"
        "勝利条件・指揮ポイント・補給量は仮置き。根拠は docs/research/messines-1917-06.md。作り直しは tools/scenarios/build_messines_1917_06_07.py。"
    ),
    packs=PACKS,
    sides=[("br", "英第2軍", "uk"), ("de", "ドイツ軍", "de")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("br", 28), ("de", 18)]),  # 部隊数に合わせる(16/10 では英の命令が半分ほどしか出ず攻撃が止まった)
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.03), ("minHoursBetweenChanges", 6), ("improveChance", 0.6), ("allowed", ["clear", "overcast"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[depot("br-kemmel", "br", "w_edge", 1500, 60, 500, 20), depot("de-warneton", "de", "se_edge", 400, 30, 120, 10), depot("de-east", "de", "e_edge", 300, 20, 100, 10)],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "br",
        "decisive",
        "19の坑道の爆破の後、英第2軍は朝のうちに尾根の頂とヴィトシャーテ・メシーヌを取り、午後にはオーストタヴェルネ線へ出た。"
        "独の反撃は尾根を取り戻せなかった。英の損害は攻撃の数日で約2万5千人、独は約2万5千人(うち捕虜約7千人)とされる(TODO(要裏取り))。",
    ),
    extra_rules={
        "preRegistered": L([("br", [L([("x", x), ("y", y)]) for t in (0.1, 0.3, 0.5, 0.7, 0.9) for (x, y) in [along(t, 500), along(t, 1700), along(t, 3200)]])]),
    },
)
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 英 {count(scenario['units'], scenario['rules']['reinforcements'], 'br')}・独 {count(scenario['units'], scenario['rules']['reinforcements'], 'de')})")
