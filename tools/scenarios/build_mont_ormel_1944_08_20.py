#!/usr/bin/env python3
"""
モン・トルメル(262高地)とファレーズ包囲の口 1944年8月20〜21日 のシナリオファイル(2人用 v0・概略図)を作る。

    python3 tools/scenarios/build_mont_ormel_1944_08_20.py

出力: data/scenarios/mont-ormel-1944-08-20.json

ユーザー判断(2026-12):1人用・2人用・4人用の作戦を6つずつ。これは2人用(各陣営2つの指揮区分)。

ファレーズ包囲の終わり。8月19日、ポーランド第1機甲師団は3つの戦闘団に分かれ、1つはシャンボワへ米第90歩兵師団と手をつなぎに、
2つはクードアールとモン・トルメルの尾根(262高地、ポーランド軍の呼び名は「マチュガ(棍棒)」)をふさぎに走った。
20日、モーデルは包囲の内と外の両方から攻めさせ、外からは第2SS装甲軍団が262高地の南の頂を取った。ポーランド軍の脇を抜ける回廊が開き、
包囲の中の多くの兵が東へ逃れた。21日の夕方、カナダ第4機甲師団の戦車がポーランド軍と手をつなぎ、包囲は閉じた。

部隊は大隊・連隊。ポーランドとカナダの部隊は英の1944年の編制表で、ポーランドの機甲連隊はシャーマン。包囲の中の独軍は戦力2〜4割。
勝敗は包囲の中の独軍が東の出口へ抜けた割合で決める。根拠と残りの裏取りは docs/research/mont-ormel-1944-08.md。
村・尾根の位置は概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り):
出典候補 Stacey『The Victory Campaign』(カナダ公刊戦史)、Jarymowycz「Der Gegenangriff vor Verrières」ほか、
McGilvray『The Black Devils' March』(ポーランド第1機甲師団)、Meyer『Hitlerjugend』。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, exit_share, hold, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/mont-ormel-1944-08-20.json"

PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "ww2-1944-us-de", "us", "uk", "de"]),
        ("toe", ["ww1-korea-generic", "ww2-1944-us-de", "us", "uk", "de"]),
    ]
)

# 32km × 28km(400m のセル 80 × 70)。モン・トルメルを真ん中のやや東に
S = Sketch(origin=(48.858, 0.165), cols=80, rows=70, cell=400)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("hill262", ("262高地(マチュガ。モン・トルメルの尾根の北)", 48.865, 0.165)),
        ("hill262s", ("262高地の南の頂", 48.852, 0.160)),
        ("coudehard", ("クードアール", 48.845, 0.140)),
        ("chambois", ("シャンボワ", 48.806, 0.105)),
        ("stlambert", ("サン=ランベール=シュル=ディーヴ", 48.822, 0.070)),
        ("trun", ("トラン", 48.845, 0.035)),
        ("vimoutiers", ("ヴィムティエ(北東)", 48.927, 0.197)),
        ("exit", ("東の出口(オルベックへの道)", 48.870, 0.360)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("T", "town")
S.terrain("F", "forest")
S.terrain("H", "hill")
S.terrain("R", "river")
# ディーヴ川(トラン〜サン=ランベール〜シャンボワ。概略)
S.line([at(48.880, 0.010), at(48.845, 0.040), at(48.822, 0.072), at(48.806, 0.105), at(48.790, 0.140)], "R", 0)
S.line([P["hill262"], P["hill262s"]], "H", 2)
for k in ("coudehard", "chambois", "stlambert", "trun", "vimoutiers"):
    S.mark(P[k], "T", 1 if k in ("chambois", "trun", "vimoutiers") else 0)
S.mark(at(48.835, 0.200), "F", 3)  # グフェルンの森の北(概略)
S.fill_terrain(seed=1944082001, hill=0.07, forest=0.12, scale_m=1800, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "w_edge": S.snap((0, P["trun"][1])),
    "sw_edge": S.snap((0, P["chambois"][1] - 2000)),
    "n_edge": S.snap((P["vimoutiers"][0] + 3000, S.height)),
    "nw_edge": S.snap((P["trun"][0] + 2000, S.height)),
    "s_edge": S.snap((P["chambois"][0], 0)),
    "e_edge": S.snap((S.width, P["exit"][1])),
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("w_edge", "trun"), ("trun", "stlambert"), ("stlambert", "chambois"), ("sw_edge", "chambois"), ("chambois", "coudehard"), ("stlambert", "coudehard"),
    ("coudehard", "hill262s"), ("hill262s", "hill262"), ("hill262", "vimoutiers"), ("vimoutiers", "n_edge"), ("coudehard", "exit"), ("hill262", "exit"),
    ("exit", "e_edge"), ("chambois", "s_edge"), ("trun", "nw_edge"), ("vimoutiers", "exit"),
]:
    S.road(a, b)

# 時間:20日 06:00〜21日 21:00。昼は 06:00〜21:00、夜は9時間を1ターン
D = Days("1944-08-20", 6, 6, 21, 2)

AL = [
    # ======== ポーランド第1機甲師団(マチェク)。マチュガの2つの戦闘団 ========
    unit("pl-2ar", "al", "uk-armd-regt-sherman-1944", P["hill262"], 225, name="ポーランド第2機甲連隊(マチュガ)", training="regular", strength=0.6, entrenchment=1),
    unit("pl-24l", "al", "uk-armd-regt-sherman-1944", P["hill262s"], 225, name="ポーランド第24槍騎兵連隊(マチュガの南)", training="regular", strength=0.6, entrenchment=1),
    unit("pl-8bn", "al", "uk-inf-bn-1944", at(48.862, 0.158), 240, name="ポーランド第8歩兵大隊(マチュガ)", training="regular", strength=0.7, entrenchment=1),
    unit("pl-9bn", "al", "uk-inf-bn-1944", at(48.870, 0.172), 0, name="ポーランド第9歩兵大隊(マチュガの北)", training="regular", strength=0.7, entrenchment=1),
    unit("pl-art", "al", "uk-field-regt-25pdr", at(48.866, 0.175), 225, name="ポーランド第1自動車化砲兵連隊の一部(弾が細い)", training="regular", strength=0.5, ammo=0.5),
    unit("pl-atk", "al", "uk-atk-regt-1944", at(48.858, 0.168), 225, name="ポーランド第1対戦車連隊の中隊", training="regular", strength=0.4),
    # ======== シャンボワ:ポーランド第10騎馬狙撃兵連隊・第10竜騎兵と米第90歩兵師団 ========
    unit("pl-10ms", "al", "uk-recce-regt-1944", at(48.812, 0.110), 270, name="ポーランド第10騎馬狙撃兵連隊(シャンボワ)", training="regular", strength=0.6),
    unit("pl-10dr", "al", "uk-inf-bn-1944", P["chambois"], 270, name="ポーランド第10竜騎兵大隊(シャンボワ)", training="regular", strength=0.6, entrenchment=1),
    unit("us-359", "al", "us-ir-1944", at(48.798, 0.098), 300, name="米第359歩兵連隊(第90歩兵師団。シャンボワの南)", training="regular", strength=0.7, entrenchment=1),
    unit("us-90art", "al", "us-fa-bn-105", at(48.775, 0.110), 0, name="第90歩兵師団の砲兵大隊", training="regular"),
    # ======== カナダ第4機甲師団:サン=ランベールのサウス・アルバータ連隊(カリー) ========
    unit("ca-sar", "al", "uk-armd-regt-sherman-1944", P["stlambert"], 225, name="サウス・アルバータ連隊とアーガイル・サザランドの中隊(サン=ランベール)", training="regular", strength=0.5),
]
units = list(AL)

DE = []
# ======== 包囲の中(第7軍・第5装甲軍の残り)。西の端からディーヴ川を渡って東へ ========
for uid, toe, nm, lat, lon, st in [
    ("de-3fj", "de-fjr-1944", "第3降下猟兵師団の残り(マインドル)", 48.830, 0.000, 0.4),
    ("de-353", "de-gr-1944", "第353歩兵師団の残り", 48.815, -0.010, 0.3),
    ("de-84", "de-gr-1944", "第84歩兵師団の残り", 48.850, -0.020, 0.25),
    ("de-12ss", "de-pzgr-bn-1944", "第12SS装甲師団の残り(ヒトラーユーゲント)", 48.860, 0.000, 0.4),
    ("de-1ss", "de-pzgr-bn-1944", "第1SS装甲師団の残り", 48.840, -0.035, 0.35),
    ("de-10ss", "de-pzgr-bn-1944", "第10SS装甲師団の残り", 48.805, -0.030, 0.35),
    ("de-116", "de-pz4-abt-1944", "第116装甲師団の戦車の残り", 48.825, -0.040, 0.3),
    ("de-2pz", "de-pz4-abt-1944", "第2装甲師団の戦車の残り", 48.845, -0.045, 0.3),
    ("de-277", "de-gr-1944", "第277歩兵師団の残り", 48.870, -0.035, 0.25),
    ("de-7art", "de-art-regt-1944", "第7軍の砲兵の残り", 48.835, -0.040, 0.3),
]:
    DE.append(unit(uid, "de", toe, at(lat, lon), 90, "column", name=nm, training="veteran", strength=st, morale=0.6))
# ======== 包囲の外:第2SS装甲軍団(ビットリヒ)。北東のヴィムティエから ========
DE += [
    unit("de-2ss-pz", "de", "de-pz4-abt-1944", at(48.950, 0.210), 200, "column", name="第2SS装甲師団(ダス・ライヒ)の戦車", training="veteran", strength=0.35),
    unit("de-2ss-df", "de", "de-pzgr-bn-1944", at(48.955, 0.190), 200, "column", name="第2SS装甲師団 デア・フューラー連隊", training="veteran", strength=0.5),
    unit("de-9ss-pz", "de", "de-pz4-abt-1944", at(48.945, 0.240), 210, "column", name="第9SS装甲師団(ホーエンシュタウフェン)の戦車", training="veteran", strength=0.3),
    unit("de-9ss-gr", "de", "de-pzgr-bn-1944", at(48.950, 0.255), 210, "column", name="第9SS装甲師団の装甲擲弾兵", training="veteran", strength=0.45),
]
units += DE

reinforcements = [
    reinforcement("ca-gg", "al", "uk-armd-regt-sherman-1944", EDGES["nw_edge"], 150, D.turn(2, 10), "カナダ・グレナディア近衛連隊(第4機甲師団。21日)", training="regular", strength=0.7),
    reinforcement("ca-lw", "al", "uk-inf-bn-1944", EDGES["nw_edge"], 150, D.turn(2, 10), "リンカーン・アンド・ウェランド連隊(第4機甲師団)", training="regular", strength=0.7),
    reinforcement("us-358", "al", "us-ir-1944", EDGES["s_edge"], 0, D.turn(1, 12), "米第358歩兵連隊(第90歩兵師団)", training="regular", strength=0.7),
    reinforcement("de-9ss-b", "de", "de-pzgr-bn-1944", EDGES["n_edge"], 200, D.turn(1, 12), "第9SS装甲師団の残りの大隊", training="veteran", strength=0.4),
]

objectives = [
    objective("hill262", "262高地(マチュガ)", P["hill262"], 2, "al", 700),
    objective("hill262s", "262高地の南の頂", P["hill262s"], 1, "al", 600),
    objective("chambois", "シャンボワ", P["chambois"], 2, "al", 700),
    objective("coudehard", "クードアール", P["coudehard"], 1, "de", 600),
    objective("exit", "東の出口", P["exit"], 0, "de", 1500),
]
HOLDS = [hold(o["id"], o["weight"]) for o in objectives if o["weight"] > 0]
RELIEF = [
    L([("id", f"reach:{u}"), ("type", "unitReach"), ("unit", u), ("objective", o), ("points", 0)])
    for u, o in [("de-2ss-pz", "hill262s"), ("de-2ss-df", "coudehard"), ("de-9ss-pz", "hill262"), ("de-9ss-gr", "hill262"), ("de-9ss-b", "hill262s")]
]
victory = L(
    [
        # 独は東の出口へ抜けた割合(陣営の総戦力のうち)で勝つ。包囲の中は陣営の総戦力の約6割
        # 限定的に要る割合は4割(AI の脱出は4割以上の出口の条件で働く。2割ではだれも出口へ向かわなかった)。
        # 外の第2SS装甲軍団は出口へ向かわず、回廊の両側(262高地の南の頂・クードアール・マチュガ)へたどり着く条件(unitReach)を持つ
        ("de", side_victory(HOLDS + [exit_share("out55", ["exit"], 4, min_share=0.55), exit_share("out40", ["exit"], 3, min_share=0.4)] + RELIEF, (7, ["out55"]), (3, ["out40"]), urgency=1.0)),
        ("al", side_victory(HOLDS + [exit_share("deny", ["exit"], 4, max_share=0.4, side="de")], (8, ["deny", "hold:hill262", "hold:chambois"]), (5, ["deny"]))),
    ]
)

COMMANDS = [
    ("al-maczuga", "al", "マチュガの戦闘団(ポーランド第1機甲師団の主力)", ["pl-mac"]),
    ("al-chambois", "al", "シャンボワとサン=ランベール(ポーランドの戦闘団・米第90歩兵師団・カナダ第4機甲師団)", ["pl-cha", "us-90", "ca-4ad"]),
    ("de-pocket", "de", "包囲の中(第7軍の残り)", ["de-7a"]),
    ("de-relief", "de", "第2SS装甲軍団(外からの救援)", ["de-2ssk"]),
]
FORMATIONS = [
    ("al-21ag", "連合軍(第21軍集団と米第12軍集団)", "al", None, []),
    ("pl-1ad", "ポーランド第1機甲師団(マチェク)", "al", "al-21ag", []),
    ("pl-mac", "マチュガの戦闘団", "al", "pl-1ad", ["pl-2ar", "pl-24l", "pl-8bn", "pl-9bn", "pl-art", "pl-atk"]),
    ("pl-cha", "シャンボワの戦闘団", "al", "pl-1ad", ["pl-10ms", "pl-10dr"]),
    ("us-90", "米第90歩兵師団", "al", "al-21ag", ["us-359", "us-358", "us-90art"]),
    ("ca-4ad", "カナダ第4機甲師団", "al", "al-21ag", ["ca-sar", "ca-gg", "ca-lw"]),
    ("de-7a", "第7軍(ハウサー)の残り", "de", None, ["de-3fj", "de-353", "de-84", "de-12ss", "de-1ss", "de-10ss", "de-116", "de-2pz", "de-277", "de-7art"]),
    ("de-2ssk", "第2SS装甲軍団(ビットリヒ)", "de", None, ["de-2ss-pz", "de-2ss-df", "de-9ss-pz", "de-9ss-gr", "de-9ss-b"]),
]
__import__("divisional_troops").SKIP["mont-ormel-1944-08-20"] = {
    "ポーランド第1機甲師団", "第1機甲師団", "第90歩兵師団", "カナダ第4機甲師団", "第4機甲師団", "第3降下猟兵師団", "第353歩兵師団", "第84歩兵師団", "第12SS装甲師団",
    "第1SS装甲師団", "第10SS装甲師団", "第116装甲師団", "第2装甲師団", "第277歩兵師団", "第2SS装甲師団", "第9SS装甲師団",
}

scenario = write_scenario(
    OUT,
    sid="mont-ormel-1944-08-20",
    name="モン・トルメルとファレーズ包囲の口 1944年8月20〜21日(2人用 v0・概略図)",
    description=(
        "ファレーズ包囲の最後の口。ポーランド第1機甲師団が262高地(マチュガ)とシャンボワで口をふさぎ、包囲の中の独第7軍の残りは東へ抜けようとする。"
        "外からは第2SS装甲軍団が262高地を攻めて口をこじ開ける。どれだけの独兵が逃れ、ポーランド軍はカナダ軍が来るまで尾根を守り抜けるか。"
        "32×28kmのノルマンディーの生垣の丘。各陣営2つの指揮区分で、1対1でも2人で1つの陣営を受け持っても遊べる。"
    ),
    notes=(
        "2人用 v0(ユーザー判断 2026-12)。村・尾根・川の位置は概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り)。"
        "ポーランド・カナダの部隊は英の1944年の編制表で代える。勝敗は独が東の出口へ抜けた割合(exitShare)。勝利条件・指揮ポイント・補給量・航空は仮置き。"
        "根拠は docs/research/mont-ormel-1944-08.md。作り直しは tools/scenarios/build_mont_ormel_1944_08_20.py。"
    ),
    packs=PACKS,
    sides=[("al", "連合軍", "uk"), ("de", "ドイツ軍", "de")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("al", 14), ("de", 16)]),
    weather=L([("initial", "overcast"), ("changeChancePerHour", 0.04), ("minHoursBetweenChanges", 5), ("improveChance", 0.5), ("allowed", ["clear", "overcast", "rain"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[depot("al-south", "al", "s_edge", 300, 150, 100, 50), depot("al-nw", "al", "nw_edge", 300, 150, 100, 50), depot("de-north", "de", "n_edge", 150, 60, 40, 15)],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "de",
        "limited",
        "20日、内と外からの攻撃でポーランド軍の脇に回廊が開き、包囲の中の多くの兵が東へ逃れた。ポーランド軍はマチュガで囲まれながら尾根を守り抜き、"
        "21日の夕方にカナダ第4機甲師団と手をつないで包囲を閉じた。逃れた兵の数・包囲に残った兵の数は資料で大きく割れる(TODO(要裏取り))。",
    ),
)
add_air_forces(
    scenario,
    [("al-2taf", "al", "英第2戦術航空軍(タイフーン)", 120000, [("fb", "タイフーン・スピットファイアの戦闘爆撃機", "gen_air_fighter_bomber", 48)], (0.3, 0.5), "機数・出撃数は TODO(要裏取り)。仮置き")],
)
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 連合 {count(scenario['units'], scenario['rules']['reinforcements'], 'al')}・独 {count(scenario['units'], scenario['rules']['reinforcements'], 'de')})")
