#!/usr/bin/env python3
"""
イスラヴァの戦い 1942年8月26〜29日 のシナリオファイル(1人用 v0・概略図)を作る。

    python3 tools/scenarios/build_isurava_1942_08_26.py

出力: data/scenarios/isurava-1942-08-26.json

ユーザー判断(2026-12):1人用・2人用・4人用の作戦を6つずつ。これは1人用(指揮区分なし)。

ニューギニアのココダ道。ココダを取った南海支隊(堀井少将)は、オーエン・スタンレー山脈を越えてポートモレスビーへ向かう道を南へ進んだ。
イスラヴァでは疲れきった第39大隊が守り、エオラ川の東の脇道(アブアリ)には第53大隊がいた。
8月26日から歩兵第144連隊が攻め、第21旅団(ポッツ)の第2/14・第2/16大隊が少しずつ着いて第39大隊と入れ替わった。
第53大隊はアブアリで崩れかけ、29日には第2/14大隊の陣地が破られかけた。30日、ポッツはアロラへ、さらに南へ下がった。
南海支隊は道を進んだが、時間と兵を失い、補給は細った。

部隊は国ごとの実数の編制表。豪は大隊(英の1941年の歩兵大隊で代える)、日本は大隊。
根拠と残りの裏取りは docs/research/isurava-1942-08.md。地名の位置は記憶の緯度経度の概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り):
出典候補 McCarthy『South-West Pacific Area – First Year』(豪公刊戦史)、戦史叢書『南太平洋陸軍作戦』1巻、
Wikipedia『Battle of Isurava』、AWM・Anzac Portal「The stand at Isurava」。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, hold, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/isurava-1942-08-26.json"

PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "ww2-1944-us-de", "ww2-pacific", "uk", "jp"]),
        ("toe", ["ww1-korea-generic", "ww2-1944-us-de", "ww2-pacific", "uk", "jp"]),
    ]
)

# 12km × 13km(250m のセル 48 × 52)。山地の密林
S = Sketch(origin=(-8.975, 147.740), cols=48, rows=52, cell=250)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("isurava", ("イスラヴァ(第39大隊の陣地)", -8.965, 147.733)),
        ("rest_house", ("イスラヴァの休憩所", -8.980, 147.737)),
        ("alola", ("アロラ", -9.010, 147.745)),
        ("abuari", ("アブアリ(エオラ川の東の脇道)", -8.965, 147.760)),
        ("deniki", ("デニキ(北。日本軍の来る方)", -8.930, 147.728)),
        ("missiri", ("ミシリ(東の脇道の北)", -8.935, 147.765)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("J", "jungle")
S.terrain("H", "hill")
S.terrain("R", "river")
S.terrain("T", "town")
# 地図じゅう密林。エオラ川は真ん中の谷を南北に(概略)。谷の両側の尾根は高地
S.rect((0, 0), (S.width, S.height), "J")
S.line([at(-8.920, 147.738), at(-8.960, 147.745), at(-8.990, 147.748), at(-9.030, 147.745)], "R", 0)
S.line([at(-8.925, 147.722), at(-8.975, 147.728), at(-9.030, 147.735)], "H", 1)
S.line([at(-8.925, 147.762), at(-8.975, 147.765), at(-9.030, 147.758)], "H", 1)
for k in ("isurava", "alola", "abuari"):
    S.mark(P[k], "T", 0)

for k in P:
    S.node(k, P[k])
EDGES = {"n_edge": S.snap((P["deniki"][0], S.height)), "ne_edge": S.snap((P["missiri"][0], S.height)), "s_edge": S.snap((P["alola"][0], 0))}
for k, p in EDGES.items():
    S.node(k, p)
# 道は人の歩く山道(運べる量はごく小さい。仮置き)
for a, b in [("n_edge", "deniki"), ("deniki", "isurava"), ("isurava", "rest_house"), ("rest_house", "alola"), ("alola", "s_edge"), ("ne_edge", "missiri"), ("missiri", "abuari"), ("abuari", "alola")]:
    S.road(a, b, cap=10)

# 時間:26日 06:00〜29日 18:00。昼は 06:00〜18:00、夜は12時間を1ターン
D = Days("1942-08-26", 6, 6, 18, 4)

AU = [
    # ======== マルーブラ部隊。第30旅団の第39・第53大隊と、着いてくる第21旅団(ポッツ) ========
    unit("au-39", "au", "uk-inf-bn-1941", P["isurava"], 0, name="第39大隊(民兵。疲れきっている)", training="regular", strength=0.55, morale=0.6, entrenchment=2),
    unit("au-53", "au", "uk-inf-bn-1941", P["abuari"], 0, name="第53大隊(民兵。アブアリ)", training="green", strength=0.6, entrenchment=2),
    unit("au-2-16", "au", "uk-inf-bn-1941", P["rest_house"], 0, name="第2/16大隊(第21旅団。休憩所で予備)", training="veteran", strength=0.8, entrenchment=1),
    unit("au-pib", "au", "uk-inf-bn-1941", at(-8.990, 147.755), 0, name="パプア歩兵大隊の残り(斥候)", training="regular", strength=0.15),
]
units = list(AU)

JP = [
    # ======== 南海支隊(堀井少将)。歩兵第144連隊(楠瀬大佐) ========
    unit("jp-144-1", "jp", "jp_infantry_battalion_1941", at(-8.940, 147.730), 180, name="歩兵第144連隊 第1大隊", training="veteran", strength=0.7, ammo=0.6),
    unit("jp-144-2", "jp", "jp_infantry_battalion_1941", at(-8.938, 147.762), 180, name="歩兵第144連隊 第2大隊(東の脇道)", training="veteran", strength=0.7, ammo=0.6),
    unit("jp-144-3", "jp", "jp_infantry_battalion_1941", at(-8.932, 147.722), 180, "column", name="歩兵第144連隊 第3大隊", training="veteran", strength=0.7, ammo=0.6),
    unit("jp-55art", "jp", "jp-mtn-art-bn-1941", at(-8.928, 147.730), 180, name="山砲兵第55連隊の大隊(一部)", strength=0.4),
    unit("jp-15eng", "jp", "jp-eng-regt-1941", at(-8.925, 147.735), 180, "column", name="独立工兵第15連隊(一部)", training="regular", strength=0.3),
]
units += JP

reinforcements = [
    reinforcement("au-2-14", "au", "uk-inf-bn-1941", EDGES["s_edge"], 0, D.turn(1, 14), "第2/14大隊(第21旅団。先に着いた中隊から)", training="veteran", strength=0.8),
    reinforcement("au-2-14b", "au", "uk-inf-bn-1941", EDGES["s_edge"], 0, D.turn(3, 8), "第2/14大隊の残り", training="veteran", strength=0.3),
    reinforcement("jp-41-2", "jp", "jp_infantry_battalion_1941", EDGES["ne_edge"], 180, D.turn(3, 7), "歩兵第41連隊 第2大隊(東の脇道へ)", training="veteran", strength=0.7, ammo=0.6),
    reinforcement("jp-41-3", "jp", "jp_infantry_battalion_1941", EDGES["n_edge"], 180, D.turn(4, 7), "歩兵第41連隊 第3大隊", training="veteran", strength=0.7, ammo=0.6),
]

objectives = [
    objective("isurava", "イスラヴァ", P["isurava"], 2, "au", 400),
    objective("rest_house", "イスラヴァの休憩所", P["rest_house"], 2, "au", 400),
    objective("abuari", "アブアリ", P["abuari"], 1, "au", 400),
    objective("alola", "アロラ", P["alola"], 3, "au", 400),
]
HOLDS = [hold(o["id"], o["weight"]) for o in objectives]
victory = L(
    [
        ("jp", side_victory(HOLDS + [enemy_loss(2, 0.4, "au-loss")], (8, ["hold:isurava", "hold:rest_house", "hold:alola"]), (4, ["hold:isurava", "hold:rest_house"]), urgency=1.0)),
        ("au", side_victory(HOLDS + [enemy_loss(2, 0.3, "jp-loss")], (9, ["hold:isurava", "hold:alola", "jp-loss"]), (5, ["hold:rest_house", "hold:alola"]))),
    ]
)

FORMATIONS = [
    ("au-maroubra", "マルーブラ部隊(ポッツ)", "au", None, []),
    ("au-30", "第30旅団", "au", "au-maroubra", ["au-39", "au-53", "au-pib"]),
    ("au-21", "第21旅団", "au", "au-maroubra", ["au-2-16", "au-2-14", "au-2-14b"]),
    ("jp-nankai", "南海支隊(堀井少将)", "jp", None, ["jp-55art", "jp-15eng"]),
    ("jp-144", "歩兵第144連隊(楠瀬大佐)", "jp", "jp-nankai", ["jp-144-1", "jp-144-2", "jp-144-3"]),
    ("jp-41", "歩兵第41連隊(矢沢大佐)", "jp", "jp-nankai", ["jp-41-2", "jp-41-3"]),
]
__import__("divisional_troops").SKIP["isurava-1942-08-26"] = {"マルーブラ部隊(ポッツ)", "南海支隊(堀井少将)", "南海支隊"}

scenario = write_scenario(
    OUT,
    sid="isurava-1942-08-26",
    name="イスラヴァの戦い 1942年8月26〜29日(1人用 v0・概略図)",
    description=(
        "ニューギニアのココダ道。オーエン・スタンレー山脈を越えてポートモレスビーへ向かう南海支隊を、疲れきった民兵の第39大隊と"
        "着いたばかりの第21旅団がイスラヴァの山道で止める。東の脇道のアブアリが崩れれば後ろのアロラへの道が開く。"
        "12×13kmの山地の密林、4日間。道は人の歩く山道だけで、運べる量は少ない。"
    ),
    notes=(
        "1人用 v0(ユーザー判断 2026-12)。地名の位置・川・尾根は概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り)。"
        "豪の大隊は英の1941年の歩兵大隊で代える。雨と病気は戦力・士気で表す。勝利条件・指揮ポイント・補給量は仮置き。航空は置かない。"
        "根拠は docs/research/isurava-1942-08.md。作り直しは tools/scenarios/build_isurava_1942_08_26.py。"
    ),
    packs=PACKS,
    sides=[("au", "オーストラリア軍", "uk"), ("jp", "日本軍(南海支隊)", "jp")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("au", 6), ("jp", 6)]),
    weather=L([("initial", "overcast"), ("changeChancePerHour", 0.06), ("minHoursBetweenChanges", 3), ("improveChance", 0.4), ("allowed", ["overcast", "rain"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[depot("au-alola", "au", "s_edge", 60, 0, 20, 0), depot("jp-kokoda", "jp", "n_edge", 50, 0, 15, 0)],
    formation_spec=FORMATIONS,
    commands=[],
    outcome=(
        "jp",
        "limited",
        "26日から歩兵第144連隊が攻め、第2/14・第2/16大隊が少しずつ着いて第39大隊と入れ替わった。第53大隊はアブアリで崩れかけ、"
        "29日には第2/14大隊の陣地が破られかけた。30日、ポッツはアロラへ、さらに南へ下がった。南海支隊は道を進んだが、時間と兵を失った。",
    ),
)
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 豪 {count(scenario['units'], scenario['rules']['reinforcements'], 'au')}・日 {count(scenario['units'], scenario['rules']['reinforcements'], 'jp')})")
