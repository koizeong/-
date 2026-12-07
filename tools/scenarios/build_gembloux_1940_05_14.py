#!/usr/bin/env python3
"""
ジャンブルーの戦い 1940年5月14〜15日 のシナリオファイル(2人用 v0・概略図)を作る。

    python3 tools/scenarios/build_gembloux_1940_05_14.py

出力: data/scenarios/gembloux-1940-05-14.json

ユーザー判断(2026-12):1人用と4人用の大地図の中間の規模で、2人用の作戦を作る。各陣営2つの指揮区分。

アニュー(hannut-1940-05-12)の続き。ヘープナーの第16自動車化軍団(第3・第4装甲師団)が、仏第1軍の
ジャンブルーの隙間(ディール川の線とムーズ川の間の平地)の陣地を突こうとする。守るのは第1モロッコ歩兵師団と
第15自動車化歩兵師団で、アニューから下がってきた騎兵軍団(第2・第3軽機械化師団)の後衛が前にいる。
史実では15日の攻撃は仏の砲兵と歩兵に止められ(仏の防御の成功)、仏軍は16日にセダンの突破のために退いた。

根拠と残りの裏取りは docs/research/gembloux-1940-05.md。地名の位置は記憶の緯度経度の概略、
連隊ごとの位置・戦力の多くは TODO(要裏取り):出典候補 Gunsburg『The Battle of the Belgian Plain, 12-14 May 1940』・
『The Battle of Gembloux, 14-15 May 1940』(The Journal of Military History)、Frieser『The Blitzkrieg Legend』、Sumner『The French Army 1939-45』。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, exit_share, hold, loss_ratio, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/gembloux-1940-05-14.json"

PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "de", "fr"]),
        ("toe", ["ww1-korea-generic", "de", "fr"]),
    ]
)

# 32km × 28km(400m のセル 80 × 70)。origin は地図の真ん中
S = Sketch(origin=(50.580, 4.740), cols=80, rows=70, cell=400)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        # ---- 仏の線(ディール線の南の延長。ブリュッセル〜ナミュールの鉄道が戦車の障害) ----
        ("perbais", ("ペルベ", 50.610, 4.620)),
        ("ernage", ("エルナージュ", 50.585, 4.660)),
        ("gembloux", ("ジャンブルー", 50.561, 4.698)),
        ("beuzet", ("ブーゼ", 50.535, 4.745)),
        ("walhain", ("ワラン", 50.620, 4.690)),
        # ---- 仏の後ろ ----
        ("chastre", ("シャストル", 50.605, 4.640)),
        ("sombreffe", ("ソンブレフ", 50.530, 4.600)),
        ("mont_st_guibert", ("モン・サン・ギベール", 50.635, 4.610)),
        # ---- 前(独の来る方角) ----
        ("baudeset", ("ボードセ", 50.575, 4.730)),
        ("grand_leez", ("グラン・レーズ", 50.585, 4.790)),
        ("thorembais", ("トランベ・サン・トロン", 50.620, 4.770)),
        ("perwez", ("ペルウェ", 50.625, 4.810)),
        ("eghezee", ("エゲゼ", 50.590, 4.910)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("T", "town")
S.terrain("F", "forest")
S.terrain("H", "hill")
S.terrain("~", "river")

# 地形(概略):平らな畑地。森は少ない。ディール川の上流は北西の隅、オルヌ川は南西
S.line([at(50.700, 4.560), at(50.640, 4.590), at(50.600, 4.570), at(50.560, 4.540)], "~")
for k in P:
    S.mark(P[k], "T", 1 if k in ("gembloux", "perwez") else 0)
S.fill_terrain(seed=1940051401, hill=0.03, forest=0.06, scale_m=2000, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "e_hannut": S.snap((S.width, P["grand_leez"][1] + 3000)),  # 東(アニュー・ティーネンから。独の来た道)
    "ne_jodoigne": S.snap((P["perwez"][0] + 6000, S.height)),  # 北東(ジョドワーニュ)
    "w_nivelles": S.snap((0, P["mont_st_guibert"][1])),  # 西(ニヴェル・シャルルロワ。仏の後ろ)
    "s_namur": S.snap((P["beuzet"][0] + 6000, 0)),  # 南(ナミュール)
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("e_hannut", "eghezee"), ("eghezee", "grand_leez"), ("grand_leez", "baudeset"), ("baudeset", "gembloux"),
    ("ne_jodoigne", "perwez"), ("perwez", "thorembais"), ("thorembais", "walhain"), ("walhain", "perbais"), ("thorembais", "ernage"),
    ("perwez", "grand_leez"), ("ernage", "gembloux"), ("ernage", "chastre"), ("perbais", "chastre"), ("chastre", "mont_st_guibert"),
    ("mont_st_guibert", "w_nivelles"), ("gembloux", "sombreffe"), ("sombreffe", "w_nivelles"), ("gembloux", "beuzet"), ("beuzet", "s_namur"),
    ("eghezee", "s_namur"), ("perbais", "mont_st_guibert"),
]:
    S.road(a, b)

# 時間:14日 08:00〜15日 21:00。昼は 05:00〜21:00 の16ターン、夜は8時間を1ターン
D = Days("1940-05-14", 8, 5, 21, 2)

FR = [
    # ======== 仏 第1モロッコ歩兵師団(北:ペルベ〜エルナージュ〜ジャンブルーの北)。TODO(要裏取り):連隊ごとの位置 ========
    unit("fr-1dim-7rtm", "fr", "fr-ir-1940", at(50.605, 4.635), 90, training="regular", name="第7モロッコ狙撃兵連隊(第1モロッコ歩兵師団)", entrenchment=2),
    unit("fr-1dim-2rtm", "fr", "fr-ir-1940", at(50.583, 4.668), 90, training="regular", name="第2モロッコ狙撃兵連隊(第1モロッコ歩兵師団)", entrenchment=2),
    unit("fr-1dim-1rtm", "fr", "fr-ir-1940", at(50.600, 4.605), 90, training="regular", name="第1モロッコ狙撃兵連隊(第1モロッコ歩兵師団・予備)", entrenchment=1),
    unit("fr-1dim-art", "fr", "fr-art-grp-75", at(50.595, 4.615), 90, name="第1モロッコ歩兵師団砲兵(第64アフリカ砲兵連隊)"),
    unit("fr-1dim-art2", "fr", "fr-art-grp-75", at(50.580, 4.630), 90, name="第1モロッコ歩兵師団砲兵(重砲)"),
    unit("fr-35bcc", "fr", "fr-h35-sqn-grp-1940", at(50.590, 4.610), 90, "column", training="regular", name="第35戦車大隊(R35。H35 の群で代え)"),
    # ======== 仏 第15自動車化歩兵師団(南:ジャンブルー〜ブーゼ) ========
    unit("fr-15dim-4ri", "fr", "fr-ir-1940", at(50.563, 4.705), 90, training="regular", name="第4歩兵連隊(第15自動車化歩兵師団)", entrenchment=2),
    unit("fr-15dim-27ri", "fr", "fr-ir-1940", at(50.538, 4.735), 90, training="regular", name="第27歩兵連隊(第15自動車化歩兵師団)", entrenchment=2),
    unit("fr-15dim-134ri", "fr", "fr-ir-1940", at(50.545, 4.680), 90, training="regular", name="第134歩兵連隊(第15自動車化歩兵師団・予備)", entrenchment=1),
    unit("fr-15dim-art", "fr", "fr-art-grp-75", at(50.545, 4.660), 90, name="第15自動車化歩兵師団砲兵"),
    unit("fr-4c-art", "fr", "fr-art-grp-75", at(50.560, 4.630), 90, name="第4軍団砲兵(155mm)"),
    # ======== 仏 騎兵軍団の後衛(第3軽機械化師団。アニューから下がってくる。TODO(要裏取り)) ========
    unit("fr-3dlm-s35", "fr", "fr-s35-sqn-grp-1940", at(50.590, 4.780), 90, training="regular", name="第3軽機械化師団の S35 の後衛", strength=0.5),
    unit("fr-3dlm-h39", "fr", "fr-h39-bn-1940", at(50.570, 4.770), 90, training="regular", name="第3軽機械化師団の H39 の後衛", strength=0.5),
]
units = list(FR)

DE = [
    # ======== 独 第3装甲師団(北の道:ペルウェ〜トランベ〜エルナージュ)。アニューの損害の後(戦力は TODO(要裏取り)) ========
    unit("de-3pz-pz5", "de", "de-pz-regt-1940", at(50.630, 4.860), 250, "column", training="regular", name="第5戦車連隊(第3装甲師団)", strength=0.8),
    unit("de-3pz-pz6", "de", "de-pz-regt-1940", at(50.640, 4.880), 250, "column", training="regular", name="第6戦車連隊(第3装甲師団)", strength=0.8),
    unit("de-3pz-sr3", "de", "de-sr-1940", at(50.620, 4.850), 250, "column", training="regular", name="第3狙撃兵連隊(第3装甲師団)"),
    unit("de-3pz-art", "de", "de-art-abt-lefh18", at(50.635, 4.900), 250, name="第3装甲師団砲兵(第75砲兵連隊)"),
    # ======== 独 第4装甲師団(南の道:グラン・レーズ〜ボードセ〜ジャンブルー) ========
    unit("de-4pz-pz35", "de", "de-pz-regt-1940", at(50.590, 4.860), 260, "column", training="veteran", name="第35戦車連隊(第4装甲師団)", strength=0.8),
    unit("de-4pz-pz36", "de", "de-pz-regt-1940", at(50.580, 4.880), 260, "column", training="veteran", name="第36戦車連隊(第4装甲師団)", strength=0.8),
    unit("de-4pz-sr12", "de", "de-sr-1940", at(50.595, 4.840), 260, "column", training="veteran", name="第12狙撃兵連隊(第4装甲師団)"),
    unit("de-4pz-sr33", "de", "de-sr-1940", at(50.575, 4.850), 260, "column", training="veteran", name="第33狙撃兵連隊(第4装甲師団)"),
    unit("de-4pz-art", "de", "de-art-abt-lefh18", at(50.585, 4.900), 260, name="第4装甲師団砲兵(第103砲兵連隊)"),
    unit("de-16k-art", "de", "de-art-abt-sfh18", at(50.605, 4.910), 260, name="第16自動車化軍団砲兵"),
]
units += DE

reinforcements = [
    # 独 第20自動車化歩兵師団?・第35歩兵師団の先頭(15日。TODO(要裏取り):どの師団の部隊がジャンブルーに着いたか)
    reinforcement("de-35id-a", "de", "de-ir-1939", EDGES["e_hannut"], 270, D.turn(2, 10), "第35歩兵師団の歩兵連隊(先頭)", training="regular"),
    reinforcement("de-35id-b", "de", "de-ir-1939", EDGES["ne_jodoigne"], 220, D.turn(2, 13), "第35歩兵師団の歩兵連隊(第2)", training="regular"),
    reinforcement("de-35id-art", "de", "de-art-abt-lefh18", EDGES["e_hannut"], 270, D.turn(2, 12), "第35歩兵師団砲兵"),
    # 仏 第1軍の予備:第1軍団の砲兵・戦車(15日。TODO(要裏取り))
    reinforcement("fr-1a-art", "fr", "fr-art-grp-75", EDGES["w_nivelles"], 90, D.turn(2, 6), "第1軍の重砲兵", training="regular"),
    reinforcement("fr-1a-tk", "fr", "fr-h39-bn-1940", EDGES["w_nivelles"], 90, D.turn(2, 8), "第1軍の戦車大隊(H39)", training="regular"),
]

objectives = [
    objective("gembloux", "ジャンブルー", P["gembloux"], 3, "fr", 800),
    objective("ernage", "エルナージュ", P["ernage"], 2, "fr", 600),
    objective("perbais", "ペルベ", P["perbais"], 1, "fr", 600),
    objective("beuzet", "ブーゼ", P["beuzet"], 1, "fr", 600),
    objective("chastre", "シャストル(第1モロッコ歩兵師団の後ろ)", P["chastre"], 1, "fr", 600),
    objective("sombreffe", "ソンブレフ(第15自動車化歩兵師団の後ろ)", P["sombreffe"], 1, "fr", 600),
    objective("exit_west", "西への出口(ニヴェル・シャルルロワの方角)", EDGES["w_nivelles"], 0, None, 2500),
]
EXITS = ["exit_west"]
victory = L(
    [
        (
            "de",
            side_victory(
                [
                    hold("gembloux", 3), hold("ernage", 2), hold("perbais", 1), hold("beuzet", 1), hold("chastre", 1), hold("sombreffe", 1),
                    enemy_loss(2, 0.3), exit_share("exit", EXITS, 2, min_share=0.08),
                ],
                (9, ["hold:gembloux", "hold:ernage"]),
                (4, ["hold:gembloux"]),
                urgency=1.0,
            ),
        ),
        (
            "fr",
            side_victory(
                [
                    hold("gembloux", 3), hold("ernage", 2), hold("perbais", 1), hold("beuzet", 1), hold("chastre", 1), hold("sombreffe", 1),
                    exit_share("deny-exit", EXITS, 1, max_share=0.03, side="de"), loss_ratio(2),
                ],
                (10, ["hold:gembloux", "hold:ernage", "loss-ratio"]),
                (6, ["hold:gembloux"]),
            ),
        ),
    ]
)

COMMANDS = [
    ("de-3pz", "de", "第3装甲師団と軍団砲兵(北の道)", ["de-3pzd", "de-16k"]),
    ("de-4pz", "de", "第4装甲師団と第35歩兵師団(南の道)", ["de-4pzd", "de-35id"]),
    ("fr-1dim", "fr", "第1モロッコ歩兵師団(北)と第1軍の予備", ["fr-1dimd", "fr-1a"]),
    ("fr-15dim", "fr", "第15自動車化歩兵師団・第4軍団砲兵・騎兵軍団の後衛(南)", ["fr-15dimd", "fr-cc"]),
]

FORMATIONS = [
    ("de-6a", "第6軍", "de", None, []),
    ("de-16k", "第16自動車化軍団", "de", "de-6a", ["de-16k-art"]),
    ("de-3pzd", "第3装甲師団", "de", "de-16k", ["de-3pz-pz5", "de-3pz-pz6", "de-3pz-sr3", "de-3pz-art"]),
    ("de-4pzd", "第4装甲師団", "de", "de-16k", ["de-4pz-pz35", "de-4pz-pz36", "de-4pz-sr12", "de-4pz-sr33", "de-4pz-art"]),
    ("de-35id", "第35歩兵師団", "de", "de-6a", ["de-35id-a", "de-35id-b", "de-35id-art"]),
    ("fr-1a", "仏第1軍", "fr", None, ["fr-1a-art", "fr-1a-tk"]),
    ("fr-4c", "第4軍団", "fr", "fr-1a", ["fr-4c-art"]),
    ("fr-1dimd", "第1モロッコ歩兵師団", "fr", "fr-4c", ["fr-1dim-7rtm", "fr-1dim-2rtm", "fr-1dim-1rtm", "fr-1dim-art", "fr-1dim-art2", "fr-35bcc"]),
    ("fr-15dimd", "第15自動車化歩兵師団", "fr", "fr-4c", ["fr-15dim-4ri", "fr-15dim-27ri", "fr-15dim-134ri", "fr-15dim-art"]),
    ("fr-cc", "騎兵軍団(プリウー)の後衛", "fr", "fr-1a", ["fr-3dlm-s35", "fr-3dlm-h39"]),
]

# 第35歩兵師団は先頭の連隊だけ(師団の工兵・捜索は足さない)。第3軽機械化師団は後衛だけ
__import__("divisional_troops").SKIP["gembloux-1940-05-14"] = {"第35歩兵師団", "第3軽機械化師団"}

scenario = write_scenario(
    OUT,
    sid="gembloux-1940-05-14",
    name="ジャンブルー 1940年5月14〜15日(2人用 v0・概略図)",
    description=(
        "アニューの戦車戦の続き。ヘープナーの第16自動車化軍団(第3・第4装甲師団)が、仏第1軍のジャンブルーの隙間の陣地を突く。"
        "守るのは第1モロッコ歩兵師団と第15自動車化歩兵師団で、仏の砲兵は多い。ブリュッセル〜ナミュールの鉄道の土手が戦車の障害になる。"
        "32×28kmに両軍あわせて約30の連隊・大隊。各陣営2つの指揮区分で、1対1でも2人で1つの陣営を受け持っても遊べる。"
        "史実では15日の攻撃は止められ(仏の防御の成功)、仏軍は16日にセダンの突破のために退いた。"
    ),
    notes=(
        "2人用 v0(ユーザー判断 2026-12)。地名の位置は概略、連隊ごとの位置・戦力・時刻の多くは TODO(要裏取り)。"
        "鉄道の土手と未完成の対戦車障害(コワンテ)は表していない。第35戦車大隊の R35 は H35 の群で代えた。"
        "勝利条件・指揮ポイント・補給量・航空は仮置き。根拠は docs/research/gembloux-1940-05.md。作り直しは tools/scenarios/build_gembloux_1940_05_14.py。"
    ),
    packs=PACKS,
    sides=[("de", "ドイツ軍", "de"), ("fr", "フランス軍", "fr")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("de", 14), ("fr", 14)]),
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.03), ("minHoursBetweenChanges", 6), ("improveChance", 0.7), ("allowed", ["clear", "overcast"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[
        depot("de-hannut", "de", "e_hannut", 700, 250, 150, 60),
        depot("fr-nivelles", "fr", "w_nivelles", 900, 200, 250, 50),
        depot("fr-namur", "fr", "s_namur", 400, 100, 100, 30),
    ],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "fr",
        "limited",
        "15日、第3・第4装甲師団はジャンブルーとエルナージュの線を攻めたが、仏の砲兵と第1モロッコ歩兵師団・第15自動車化歩兵師団に止められた。"
        "仏の防御の成功だったが、セダンの突破のため仏第1軍は16日に退いた。",
    ),
)

# 航空司令部(盤の外)。15日の攻撃には第8航空軍団の急降下爆撃機がついた(TODO(要裏取り):機数・出撃数)。アニューと同じ仮置き
add_air_forces(
    scenario,
    [
        (
            "de-viii-fk", "de", "第8航空軍団", 100000,
            [("jg", "戦闘機(Bf 109)", "gen_air_fighter", 80), ("stg", "急降下爆撃機(Ju 87)", "gen_air_dive_bomber", 150)],
            (0.4, 0.7),
            "機数はアニューと同じ仮置き。TODO(要裏取り)",
        ),
        (
            "fr-zoan", "fr", "仏 北部空軍", 120000,
            [("gc", "戦闘機", "gen_air_fighter", 40), ("gb", "爆撃機", "gen_air_attack", 20)],
            (0.2, 0.4),
            "仮置き",
        ),
    ],
)
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 独 {count(scenario['units'], scenario['rules']['reinforcements'], 'de')}・仏 {count(scenario['units'], scenario['rules']['reinforcements'], 'fr')})")
