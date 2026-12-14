#!/usr/bin/env python3
"""
メイクテーラの飛行場の争奪 1945年3月18〜19日 のシナリオファイル(2人用 v0・概略図)を作る。

    python3 tools/scenarios/build_meiktila_1945_03_18.py

出力: data/scenarios/meiktila-1945-03-18.json

ユーザー判断(2026-12):1人用・2人用・4人用の作戦を6つずつ。これは2人用(各陣営2つの指揮区分)。

英第14軍の「延びた拳」。第17インド師団と第255インド戦車旅団は3月初めにメイクテーラを奪い、ビルマの日本軍の補給の要を断った。
木村の第15軍・第33軍は第18師団・第49師団などを差し向けて町を囲み、町の東の飛行場を攻めた。
空輸で着いたばかりの第99インド旅団が町の守りに加わったが、3月18日に飛行場は日本軍の砲と歩兵に脅かされて使えなくなった。
英の装甲の部隊と歩兵は町の外へ出て日本軍を叩き続け、3月28日ごろ日本軍は囲みを解いて退いた。

英連邦は大隊・連隊、日本軍は連隊(戦力4〜6割)。根拠と残りの裏取りは docs/research/meiktila-1945-03.md。
町・湖・飛行場の位置は概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り):
出典候補 Kirby『The War Against Japan』4巻、Slim『Defeat into Victory』、『戦史叢書 イラワジ会戦』、
Latimer『Burma: The Forgotten War』。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, hold, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/meiktila-1945-03-18.json"

PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "us", "uk", "jp"]),
        ("toe", ["ww1-korea-generic", "us", "uk", "jp"]),
    ]
)

# 32km × 28km(400m のセル 80 × 70)。メイクテーラの町を真ん中に
S = Sketch(origin=(20.880, 95.860), cols=80, rows=70, cell=400)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("town", ("メイクテーラの町", 20.878, 95.858)),
        ("airfield", ("メイクテーラの飛行場(町の東)", 20.885, 95.895)),
        ("north", ("町の北の湖のほとり", 20.905, 95.872)),
        ("south", ("町の南の道の分かれ", 20.850, 95.860)),
        ("west", ("町の西の村", 20.880, 95.820)),
        ("thazi", ("タージーへの道(東)", 20.870, 95.960)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("T", "town")
S.terrain("F", "forest")
S.terrain("R", "river")
S.terrain("H", "hill")
# 町の北と南の湖(北の湖と南の湖。概略。通れない水として大河の地形で)
S.terrain("W", "large_river")
S.line([at(20.920, 95.835), at(20.900, 95.845), at(20.888, 95.850)], "W", 2)
S.line([at(20.868, 95.850), at(20.855, 95.840), at(20.840, 95.830)], "W", 2)
S.mark(P["town"], "T", 2)
for k in ("west", "south"):
    S.mark(P[k], "T", 0)
S.fill_terrain(seed=1945031801, hill=0.05, forest=0.14, scale_m=2000, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "w_edge": S.snap((0, P["town"][1])),
    "e_edge": S.snap((S.width, P["thazi"][1])),
    "n_edge": S.snap((P["town"][0] - 2000, S.height)),
    "s_edge": S.snap((P["town"][0], 0)),
    "ne_edge": S.snap((S.width, S.height - 2000)),
    "se_edge": S.snap((S.width - 3000, 0)),
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("w_edge", "west"), ("west", "town"), ("town", "airfield"), ("airfield", "thazi"), ("thazi", "e_edge"), ("town", "north"), ("north", "n_edge"),
    ("town", "south"), ("south", "s_edge"), ("airfield", "ne_edge"), ("south", "se_edge"),
]:
    S.road(a, b)

# 時間:18日 06:00〜19日 18:00。昼は 06:00〜18:00、夜は12時間を1ターン
D = Days("1945-03-18", 6, 6, 18, 2)

BR = []
# ======== 第17インド師団(カウアン)。第48・第63旅団は町、第99旅団は飛行場 ========
for uid, nm, p, f in [
    ("br-48-a", "第48インド旅団の大隊(町の北)", P["north"], 0), ("br-48-b", "第48インド旅団の大隊(町の東)", at(20.880, 95.872), 90), ("br-48-c", "第48インド旅団の大隊(予備)", P["town"], 0),
    ("br-63-a", "第63インド旅団の大隊(町の南)", P["south"], 180), ("br-63-b", "第63インド旅団の大隊(町の西)", P["west"], 270), ("br-63-c", "第63インド旅団の大隊(予備)", at(20.872, 95.858), 180),
    ("br-99-a", "第99インド旅団の大隊(飛行場の北)", at(20.892, 95.895), 45), ("br-99-b", "第99インド旅団の大隊(飛行場の南)", at(20.878, 95.898), 135), ("br-99-c", "第99インド旅団の大隊(飛行場の東)", at(20.885, 95.910), 90),
]:
    # 飛行場の第99旅団は箱の陣地(陣地2。AI 同士で日本軍が4戦に3回飛行場を取ったため)
    BR.append(unit(uid, "br", "uk-inf-bn-1944", p, f, name=nm, training="veteran", strength=0.8, entrenchment=2 if uid.startswith("br-99") else 1))
BR += [
    unit("br-probyn", "br", "uk-armd-regt-sherman-1944", at(20.876, 95.868), 90, name="プロビンズ・ホース(第255インド戦車旅団。シャーマン)", training="veteran", strength=0.6),
    unit("br-deccan", "br", "uk-armd-regt-sherman-1944", at(20.884, 95.865), 90, name="ロイヤル・デカン・ホース(第255インド戦車旅団。シャーマン)", training="veteran", strength=0.6),
    unit("br-16cav", "br", "uk-ac-regt-1944", at(20.870, 95.875), 90, name="第16軽騎兵(装甲車)", training="regular", strength=0.6),
    unit("br-art-a", "br", "uk-field-regt-25pdr", at(20.878, 95.850), 90, name="師団砲兵の野砲連隊(25ポンド砲)", training="veteran", strength=0.8),
    unit("br-art-b", "br", "uk-field-regt-25pdr", at(20.874, 95.862), 90, name="師団砲兵の野砲連隊(25ポンド砲)", training="veteran", strength=0.8),
]
units = list(BR)

JP = []
# ======== 第18師団(北と東)と第49師団(南と東)。どちらも戦力の落ちた連隊(TODO(要裏取り):受け持ちと戦力) ========
for uid, nm, p, f, st in [
    ("jp-55", "歩兵第55連隊(第18師団)", at(20.940, 95.900), 200, 0.5), ("jp-56", "歩兵第56連隊(第18師団)", at(20.920, 95.950), 230, 0.5),
    ("jp-114", "歩兵第114連隊(第18師団)", at(20.950, 95.850), 180, 0.4),
    ("jp-106", "歩兵第106連隊(第49師団)", at(20.820, 95.930), 330, 0.5), ("jp-168", "歩兵第168連隊(第49師団)", at(20.810, 95.880), 0, 0.5),
    ("jp-153", "歩兵第153連隊(第49師団)", at(20.840, 95.960), 300, 0.4),
]:
    JP.append(unit(uid, "jp", "jp-inf-regt-1944", p, f, "column", name=nm, training="veteran", strength=st))
JP += [
    unit("jp-18art", "jp", "jp-mtn-art-bn-1941", at(20.935, 95.925), 210, name="山砲兵第18連隊の大隊", training="veteran", strength=0.7),
    unit("jp-49art", "jp", "jp-field-art-bn-1941", at(20.820, 95.945), 320, name="野砲兵第49連隊の大隊", training="regular", strength=0.7),
    unit("jp-heavy", "jp", "jp-how-bn-150", at(20.905, 95.970), 240, name="軍の重砲(15cm 榴弾砲。飛行場を撃つ)", training="regular", strength=0.6),
    unit("jp-at", "jp", "jp-at-bn-1944", at(20.900, 95.945), 240, name="独立速射砲大隊", training="regular", strength=0.6),
    unit("jp-eng", "jp", "jp-eng-bn-1944", at(20.925, 95.940), 220, "column", name="工兵第12連隊の一部(第18師団)", training="regular", strength=0.6),
]
units += JP

reinforcements = [
    reinforcement("jp-214", "jp", "jp-inf-regt-1944", EDGES["ne_edge"], 225, D.turn(1, 14), "歩兵第214連隊(第33師団。北東から)", training="veteran", strength=0.4),
    reinforcement("jp-14tk", "jp", "jp-tank-regt-1944", EDGES["se_edge"], 315, D.turn(2, 7), "戦車第14連隊の残り", training="regular", strength=0.25),
    reinforcement("br-9bde", "br", "uk-inf-bn-1944", EDGES["w_edge"], 90, D.turn(2, 8), "第9インド旅団の大隊(第5インド師団。空輸で着いた)", training="veteran", strength=0.8),
    reinforcement("br-art-c", "br", "uk-field-regt-25pdr", EDGES["w_edge"], 90, D.turn(2, 8), "空輸の砲兵(TODO(要裏取り))", training="regular", strength=0.5),
]

objectives = [
    objective("town", "メイクテーラの町", P["town"], 3, "br", 800),
    objective("airfield", "飛行場", P["airfield"], 3, "br", 900),
    objective("north", "北の湖のほとり", P["north"], 1, "br", 500),
    objective("south", "南の道の分かれ", P["south"], 1, "br", 500),
    objective("thazi", "タージーへの道", P["thazi"], 1, "jp", 600),
]
HOLDS = [hold(o["id"], o["weight"]) for o in objectives]
victory = L(
    [
        # 日本軍は飛行場を取り勝利点5で限定的(飛行場を閉ざして空輸の補給を断つのが反攻のねらい。4点ではAI 同士6戦で日本の限定的5と一方的だった)
        ("jp", side_victory(HOLDS + [enemy_loss(2, 0.3, "br-loss")], (8, ["hold:airfield", "hold:town"]), (5, ["hold:airfield"]), urgency=1.0)),
        ("br", side_victory(HOLDS + [enemy_loss(2, 0.35, "jp-loss")], (9, ["hold:town", "hold:airfield", "jp-loss"]), (6, ["hold:town", "hold:airfield"]))),
    ]
)

COMMANDS = [
    ("br-town", "br", "町の守り(第48・第63インド旅団と師団砲兵)", ["br-48-f", "br-63-f", "br-art-f"]),
    ("br-strike", "br", "飛行場と打撃部隊(第99インド旅団・第255インド戦車旅団)", ["br-99-f", "br-255-f", "br-9-f"]),
    ("jp-18d", "jp", "第18師団と軍の砲兵", ["jp-18-f", "jp-army-f"]),
    ("jp-49d", "jp", "第49師団と第33師団の連隊", ["jp-49-f", "jp-33-f"]),
]
FORMATIONS = [
    ("br-4c", "第4軍団(メサーヴィ)", "br", None, []),
    ("br-17", "第17インド師団(カウアン)", "br", "br-4c", []),
    ("br-48-f", "第48インド旅団", "br", "br-17", ["br-48-a", "br-48-b", "br-48-c"]),
    ("br-63-f", "第63インド旅団", "br", "br-17", ["br-63-a", "br-63-b", "br-63-c"]),
    ("br-99-f", "第99インド旅団", "br", "br-17", ["br-99-a", "br-99-b", "br-99-c"]),
    ("br-art-f", "第17インド師団の砲兵", "br", "br-17", ["br-art-a", "br-art-b", "br-art-c"]),
    ("br-255-f", "第255インド戦車旅団", "br", "br-4c", ["br-probyn", "br-deccan", "br-16cav"]),
    ("br-9-f", "第9インド旅団(空輸)", "br", "br-4c", ["br-9bde"]),
    ("jp-33a", "第33軍(本多)", "jp", None, []),
    ("jp-18-f", "第18師団", "jp", "jp-33a", ["jp-55", "jp-56", "jp-114", "jp-18art", "jp-eng"]),
    ("jp-49-f", "第49師団", "jp", "jp-33a", ["jp-106", "jp-168", "jp-153", "jp-49art", "jp-14tk"]),
    ("jp-army-f", "軍の直轄", "jp", "jp-33a", ["jp-heavy", "jp-at"]),
    ("jp-33-f", "第33師団の連隊", "jp", "jp-33a", ["jp-214"]),
]
__import__("divisional_troops").SKIP["meiktila-1945-03-18"] = {"第17インド師団", "第18師団", "第49師団", "第33師団", "第5インド師団"}

scenario = write_scenario(
    OUT,
    sid="meiktila-1945-03-18",
    name="メイクテーラの飛行場の争奪 1945年3月18〜19日(2人用 v0・概略図)",
    description=(
        "英第14軍がビルマの日本軍の補給の要メイクテーラを奪った後の反攻。日本軍の第18師団と第49師団が町を囲み、空輸の命綱の飛行場を狙う。"
        "第17インド師団は町と飛行場を守り、シャーマンの戦車旅団で囲みを叩けるか。"
        "32×28kmの乾いた平野。各陣営2つの指揮区分で、1対1でも2人で1つの陣営を受け持っても遊べる。"
    ),
    notes=(
        "2人用 v0(ユーザー判断 2026-12)。町・湖・飛行場の位置は概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り)。"
        "勝利条件・指揮ポイント・補給量・航空は仮置き。根拠は docs/research/meiktila-1945-03.md。作り直しは tools/scenarios/build_meiktila_1945_03_18.py。"
    ),
    packs=PACKS,
    sides=[("br", "英連邦軍", "uk"), ("jp", "日本軍", "jp")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("br", 10), ("jp", 10)]),
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.02), ("minHoursBetweenChanges", 8), ("improveChance", 0.7), ("allowed", ["clear", "overcast"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[depot("br-town", "br", "town", 400, 100, 120, 30), depot("jp-east", "jp", "e_edge", 150, 20, 50, 5), depot("jp-north", "jp", "ne_edge", 100, 10, 30, 5)],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "br",
        "decisive",
        "18日、飛行場は日本軍の砲と歩兵に脅かされて使えなくなったが、第17インド師団は町を守り抜き、戦車と歩兵を町の外へ出して日本軍を叩き続けた。"
        "3月28日ごろ日本軍は囲みを解いて退き、イラワジ会戦の負けが決まった。",
    ),
)
add_air_forces(
    scenario,
    [("br-221g", "br", "第221航空群(近接航空支援)", 150000, [("fb", "ハリケーン・サンダーボルトの戦闘爆撃機", "gen_air_fighter_bomber", 36)], (0.2, 0.4), "機数・出撃数は TODO(要裏取り)。仮置き")],
)
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 英 {count(scenario['units'], scenario['rules']['reinforcements'], 'br')}・日 {count(scenario['units'], scenario['rules']['reinforcements'], 'jp')})")
