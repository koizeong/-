#!/usr/bin/env python3
"""
カセリーヌ峠の戦い 1943年2月19〜21日 のシナリオファイル(2人用 v0・概略図)を作る。

    python3 tools/scenarios/build_kasserine_1943_02_19.py

出力: data/scenarios/kasserine-1943-02-19.json

ユーザー判断(2026-12):1人用(10〜18km)と4人用の大地図(60km 前後)の中間の規模で、2人用の作戦を作る。
地図は 36×42km・400m のセル、各陣営2つの指揮区分(1対1でも、2人で1つの陣営を受け持って AI とも遊べる)。

ロンメルの DAK 突撃隊とイタリアのケンタウロ師団が、カセリーヌの町から峠(ハタブ川の谷)を押し、
米のスターク部隊(第26歩兵連隊・第19工兵連隊ほか)を破る。峠の向こうで道は北のタラと西のテベッサへ分かれ、
北には英第26機甲旅団(ニック部隊)、西には米第1機甲師団B戦闘団がいた。20日の午後から独第10装甲師団の一部が加わる。
史実では19〜20日に峠が破られ、21日にタラの南の尾根とジェベル・エル・ハムラの手前で止められ、22日にロンメルは退いた。

根拠と残りの裏取りは docs/research/kasserine-1943-02.md。地名の位置は記憶の緯度経度の概略、山・川も概略、
部隊ごとの戦力・位置・時刻の多くは TODO(要裏取り):出典候補 Howe『Northwest Africa: Seizing the Initiative in the West』(米陸軍公刊戦史)、
Blumenson『Kasserine Pass』、Atkinson『An Army at Dawn』、Calhoun『Kasserine Pass』(US Army CMH の小冊子)。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, exit_share, hold, loss_ratio, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/kasserine-1943-02-19.json"

PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "us", "de", "uk", "it"]),
        ("toe", ["ww1-korea-generic", "us", "de", "uk", "it"]),
    ]
)

# 36km × 42km(400m のセル 90 × 105)。origin は地図の真ん中
S = Sketch(origin=(35.330, 8.720), cols=90, rows=105, cell=400)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("kasserine", ("カセリーヌ", 35.167, 8.836)),
        ("pass", ("カセリーヌ峠(ハタブ川の谷)", 35.222, 8.768)),
        ("fork", ("峠の北の分かれ道", 35.262, 8.728)),
        ("hamra", ("ジェベル・エル・ハムラ(テベッサ道)", 35.262, 8.620)),
        ("bou_chebka", ("ブー・シェブカ", 35.210, 8.560)),
        ("bou_hadjar", ("タラ道の中ほど", 35.360, 8.705)),
        ("thala_ridge", ("タラの南の尾根", 35.500, 8.680)),
        ("sbiba_road", ("スビバ道の出口", 35.300, 8.900)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("T", "town")
S.terrain("H", "hill")
S.terrain("X", "impassable_high")
S.terrain("~", "river")

# 山(概略):峠の南西のジェベル・シャンビ(チュニジアの最高峰)と、北東のジェベル・セマ。峠はその間の幅1.5km ほどの谷
S.rect(at(35.150, 8.640), at(35.225, 8.755), "H")
S.rect(at(35.170, 8.670), at(35.210, 8.735), "X")
S.rect(at(35.228, 8.780), at(35.300, 8.880), "H")
S.rect(at(35.245, 8.800), at(35.285, 8.855), "X")
# タラ道の西と東の丘(概略)、ジェベル・エル・ハムラ
S.rect(at(35.300, 8.640), at(35.420, 8.680), "H")
S.rect(at(35.240, 8.590), at(35.280, 8.640), "H")
S.rect(at(35.480, 8.640), at(35.505, 8.730), "H")
# ハタブ川(峠を北西から南東へ。渡れる涸れ川。概略)
S.line([at(35.300, 8.680), at(35.262, 8.728), at(35.222, 8.768), at(35.185, 8.810), at(35.150, 8.860)], "~")

for k in ("kasserine",):
    S.mark(P[k], "T", 1)
S.fill_terrain(seed=1943021901, hill=0.10, forest=0.0, scale_m=3000, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "se_feriana": S.snap((P["kasserine"][0] - 3000, 0)),  # 南(フェリアナから。DAK 突撃隊の来た道)
    "e_sbeitla": S.snap((S.width, P["kasserine"][1] + 2000)),  # 東(スベイトラから。第10装甲師団)
    "n_thala": S.snap((P["thala_ridge"][0], S.height)),  # 北(タラ・ル・ケフ。英の増援と米第9歩兵師団の砲兵)
    "w_tebessa": S.snap((0, P["bou_chebka"][1] + 2000)),  # 西(テベッサ。連合の補給の要)
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("se_feriana", "kasserine"), ("e_sbeitla", "kasserine"), ("kasserine", "pass"), ("pass", "fork"),
    ("fork", "hamra"), ("hamra", "bou_chebka"), ("bou_chebka", "w_tebessa"), ("hamra", "w_tebessa"),
    ("fork", "bou_hadjar"), ("bou_hadjar", "thala_ridge"), ("thala_ridge", "n_thala"),
    ("e_sbeitla", "sbiba_road"), ("sbiba_road", "bou_hadjar"),
]:
    S.road(a, b)

# 時間:19日 07:00〜21日 18:00。昼は 07:00〜18:00 の11ターン、夜は13時間を1ターン
D = Days("1943-02-19", 7, 7, 18, 3)

units = [
    # ======== 枢軸 DAK 突撃隊(ビューロヴィウス・メントン。TODO(要裏取り):構成と戦力) ========
    unit("de-dak-aa33", "de", "de-aa-1942", at(35.180, 8.815), 315, training="veteran", name="第33捜索大隊"),
    unit("de-dak-pgr", "de", "de-pzgr-regt-1943", at(35.172, 8.828), 315, training="veteran", name="アフリカ装甲擲弾兵連隊", strength=0.8),
    unit("de-dak-pz", "de", "de-pz-abt-1942", at(35.165, 8.845), 315, "column", training="veteran", name="DAK 突撃隊の戦車(第8戦車連隊の一部)", strength=0.8),
    unit("de-dak-art", "de", "de-art-abt-lefh18", at(35.158, 8.835), 315, name="DAK 突撃隊の砲兵"),
    # ======== 伊 第131機甲師団ケンタウロ(TODO(要裏取り):M14/41 の両数・ベルサリエリの大隊の数) ========
    unit("it-cen-tk", "de", "it-m13-bn-1941", at(35.155, 8.860), 315, "column", training="regular", name="ケンタウロ師団の戦車大隊(M14/41)", strength=0.7),
    unit("it-cen-bers", "de", "it-ir-1940", at(35.162, 8.850), 315, training="regular", name="第5ベルサリエリ連隊(ケンタウロ師団)", strength=0.6),
    unit("it-cen-art", "de", "it-art-regt-1942", at(35.150, 8.850), 315, name="ケンタウロ師団の砲兵"),
]

AL = [
    # ======== 米 スターク部隊(峠。第26歩兵連隊長スターク大佐)。TODO(要裏取り):大隊ごとの位置 ========
    unit("us-26ir", "us", "us-ir-1942", at(35.232, 8.758), 135, training="green", name="第26歩兵連隊(第1歩兵師団)", strength=0.7, entrenchment=1),
    unit("us-19eng", "us", "us-ecb-1944", at(35.225, 8.785), 135, training="green", name="第19工兵連隊(歩兵として峠の東の斜面)", entrenchment=1),
    unit("us-3-6air", "us", "us-armd-inf-bn-1944", at(35.245, 8.745), 135, training="green", name="第6機甲歩兵連隊 第3大隊"),
    unit("us-33fab", "us", "us-fa-bn-105", at(35.255, 8.740), 135, name="第33野砲兵大隊"),
    unit("us-805td", "us", "us-td-bn-m10", at(35.250, 8.752), 135, "column", training="green", name="第805戦車駆逐大隊", strength=0.4),
]
units += AL

# 第1機甲師団B戦闘団と英第26機甲旅団群は、20日にテベッサ道・タラ道へ着いた(史実。19日は峠のスターク部隊だけ。
# 始めから盤上に置くと、枢軸は1日目から3つの部隊とぶつかり、AI 同士で枢軸の損耗6〜7割・米の決定的4戦4になった)。
# TODO(要裏取り):着いた時刻(Howe の公刊戦史)
LATE = [
    # ======== 米 第1機甲師団B戦闘団(テベッサ道、ジェベル・エル・ハムラ。TODO(要裏取り):着いた時刻・戦車の型) ========
    unit("us-ccb-13ar", "us", "us-tank-bn-1942-lee", at(35.255, 8.615), 90, "column", training="regular", name="第13機甲連隊 第2大隊(M3 中戦車)"),
    unit("us-ccb-lt", "us", "us-lt-tank-bn-1942", at(35.250, 8.595), 90, "column", training="regular", name="第13機甲連隊の軽戦車大隊", strength=0.6),
    unit("us-ccb-6air", "us", "us-armd-inf-bn-1944", at(35.262, 8.630), 90, training="regular", name="第6機甲歩兵連隊 第2大隊"),
    unit("us-ccb-27afa", "us", "us-afa-bn-m7", at(35.245, 8.585), 90, name="第27機甲野砲兵大隊"),
    unit("us-ccb-601td", "us", "us-td-bn-m10", at(35.268, 8.605), 90, "column", training="regular", name="第601戦車駆逐大隊", strength=0.6),
    # ======== 英 第26機甲旅団群(ニック部隊。タラ道)。TODO(要裏取り):連隊の戦車の型と数 ========
    unit("uk-26ab-1721", "us", "uk-valentine-bn-1942", at(35.380, 8.700), 180, "column", training="regular", name="第17/21槍騎兵連隊(ヴァレンタイン)"),
    unit("uk-26ab-lothian", "us", "uk-valentine-bn-1942", at(35.420, 8.690), 180, "column", training="regular", name="第2ロージアン・ボーダー騎兵連隊(ヴァレンタイン)"),
    unit("uk-26ab-rbde", "us", "uk-motor-bn-1942", at(35.395, 8.710), 180, training="regular", name="第10ライフル旅団大隊"),
    unit("uk-26ab-art", "us", "uk-field-regt-25pdr", at(35.430, 8.705), 180, name="第26機甲旅団群の野砲連隊"),
]
for u in LATE:
    # B戦闘団は20日の午後にジェベル・エル・ハムラへ、ニック部隊は20日の夕方にタラ道へ(史実の動き。TODO(要裏取り):時刻)
    u["turn"] = D.turn(2, 13) if u["id"].startswith("us-ccb") else D.turn(2, 16)
    u["x"], u["y"] = EDGES["w_tebessa"] if u["id"].startswith("us-ccb") else EDGES["n_thala"]

reinforcements = LATE + [
    # 独 第10装甲師団の一部(20日の朝からスベイトラから。ロンメルは19日の夜に峠へ回した。フォン・アルニムはティーガーと全部は渡さなかった。TODO(要裏取り))
    reinforcement("de-10pz-7a", "de", "de-pz-abt-1942", EDGES["e_sbeitla"], 270, D.turn(2, 8), "第7戦車連隊 第1大隊", training="veteran"),
    reinforcement("de-10pz-7b", "de", "de-pz-abt-1942", EDGES["e_sbeitla"], 270, D.turn(2, 9), "第7戦車連隊 第2大隊", training="veteran", strength=0.7),
    reinforcement("de-10pz-86", "de", "de-schuetzen-regt-1942", EDGES["e_sbeitla"], 270, D.turn(2, 8), "第86装甲擲弾兵連隊(第10装甲師団)", training="veteran"),
    reinforcement("de-10pz-k10", "de", "de-krad-bn-1940", EDGES["e_sbeitla"], 270, D.turn(2, 7), "第10オートバイ狙撃兵大隊(第10装甲師団)", training="veteran"),
    reinforcement("de-10pz-art", "de", "de-art-abt-lefh18", EDGES["e_sbeitla"], 270, D.turn(2, 10), "第90砲兵連隊の一部(第10装甲師団)"),
    # 英 第2/5レスター連隊大隊(20日にタラへ。TODO(要裏取り))
    reinforcement("uk-25leic", "us", "uk-inf-bn-1941", EDGES["n_thala"], 180, D.turn(2, 10), "第2/5レスター連隊大隊", training="green"),
    # 米 第9歩兵師団の砲兵(アーウィン准将。21日の夜明けまでにタラへ。48門。TODO(要裏取り):大隊の数と時刻)
    reinforcement("us-9div-art1", "us", "us-fa-bn-105", EDGES["n_thala"], 180, D.turn(3, 7), "第9歩兵師団砲兵の野砲兵大隊(105mm)"),
    reinforcement("us-9div-art2", "us", "us-fa-bn-105", EDGES["n_thala"], 180, D.turn(3, 7), "第9歩兵師団砲兵の野砲兵大隊(105mm・第2)"),
    reinforcement("us-9div-art3", "us", "us-fa-bn-155", EDGES["n_thala"], 180, D.turn(3, 8), "第9歩兵師団砲兵の野砲兵大隊(155mm)"),
    # 米 第1機甲師団B戦闘団の残り(21日。TODO(要裏取り))
    reinforcement("us-ccb-16ar", "us", "us-tank-bn-1942-lee", EDGES["w_tebessa"], 90, D.turn(2, 16), "第13機甲連隊の第2の中戦車大隊", training="regular", strength=0.7),
]

EXITS_N = ["thala"]
EXITS_W = ["tebessa"]
objectives = [
    objective("pass", "カセリーヌ峠", P["pass"], 3, "us", 800),
    objective("fork", "峠の北の分かれ道", P["fork"], 2, "us", 700),
    objective("hamra", "ジェベル・エル・ハムラ(テベッサ道)", P["hamra"], 2, "us", 700),
    objective("bou_hadjar", "タラ道の中ほど", P["bou_hadjar"], 1, "us"),
    objective("thala", "タラの南の尾根(タラへの出口)", P["thala_ridge"], 3, "us", 900),
    objective("tebessa", "テベッサへの出口", EDGES["w_tebessa"], 2, "us", 2000),
]
victory = L(
    [
        (
            "de",
            side_victory(
                [
                    hold("pass", 3), hold("fork", 2), hold("hamra", 2), hold("bou_hadjar", 1), hold("thala", 3), hold("tebessa", 3),
                    enemy_loss(2, 0.3),
                ],
                # 峠と分かれ道を押さえて、タラかテベッサのどちらかへ届けば決定的(点はタラ・テベッサで足りる)
                (11, ["hold:pass", "hold:fork"]),
                (5, ["hold:pass"]),
                urgency=1.0,
            ),
        ),
        (
            "us",
            side_victory(
                [hold("pass", 2), hold("fork", 1), hold("hamra", 2), hold("thala", 3), hold("tebessa", 3), loss_ratio(2)],
                # 峠を取り戻し、損耗でも勝って決定的(史実の米は峠を23日に取り戻したが、損耗は大きく限定的)
                (12, ["hold:thala", "hold:tebessa", "hold:pass", "loss-ratio"]),
                (6, ["hold:thala", "hold:tebessa"]),
            ),
        ),
    ]
)

COMMANDS = [
    ("de-dak", "de", "DAK 突撃隊とケンタウロ師団(峠)", ["de-dakf", "it-cen"]),
    ("de-10pz", "de", "第10装甲師団(20日の朝から)", ["de-10pzd"]),
    ("us-pass", "us", "スターク部隊とニック部隊(峠とタラ道)", ["us-stark", "uk-26ab", "us-9art"]),
    ("us-ccb", "us", "第1機甲師団B戦闘団(テベッサ道)", ["us-ccbf"]),
]

FORMATIONS = [
    ("de-ag", "アフリカ軍集団(ロンメルの攻撃隊)", "de", None, []),
    ("de-dakf", "DAK 突撃隊", "de", "de-ag", ["de-dak-aa33", "de-dak-pgr", "de-dak-pz", "de-dak-art"]),
    ("it-cen", "第131機甲師団ケンタウロ", "de", "de-ag", ["it-cen-tk", "it-cen-bers", "it-cen-art"]),
    ("de-10pzd", "第10装甲師団", "de", "de-ag", ["de-10pz-7a", "de-10pz-7b", "de-10pz-86", "de-10pz-k10", "de-10pz-art"]),
    ("us-2c", "米第2軍団", "us", None, []),
    ("us-stark", "スターク部隊(第1歩兵師団 第26歩兵連隊ほか)", "us", "us-2c", ["us-26ir", "us-19eng", "us-3-6air", "us-33fab", "us-805td"]),
    ("us-ccbf", "第1機甲師団B戦闘団", "us", "us-2c", ["us-ccb-13ar", "us-ccb-lt", "us-ccb-6air", "us-ccb-27afa", "us-ccb-601td", "us-ccb-16ar"]),
    ("us-9art", "第9歩兵師団砲兵", "us", "us-2c", ["us-9div-art1", "us-9div-art2", "us-9div-art3"]),
    ("uk-26ab", "英 第26機甲旅団群(ニック部隊)", "us", "us-2c", ["uk-26ab-1721", "uk-26ab-lothian", "uk-26ab-rbde", "uk-26ab-art", "uk-25leic"]),
]

# 第9歩兵師団は砲兵だけが来た(師団の工兵・騎兵偵察中隊は足さない)
__import__("divisional_troops").SKIP["kasserine-1943-02-19"] = {"第9歩兵師団"}

scenario = write_scenario(
    OUT,
    sid="kasserine-1943-02-19",
    name="カセリーヌ峠 1943年2月19〜21日(2人用 v0・概略図)",
    description=(
        "ロンメルの DAK 突撃隊とイタリアのケンタウロ師団が、カセリーヌの峠を守る米のスターク部隊を押し破る。"
        "峠の向こうで道は北のタラと西のテベッサ(連合の補給の要)へ分かれ、英第26機甲旅団群と米第1機甲師団B戦闘団が待つ。20日の朝から独第10装甲師団が加わる。"
        "36×42kmに両軍あわせて約30の連隊・大隊。各陣営2つの指揮区分で、1対1でも2人で1つの陣営を受け持っても遊べる。"
        "史実では峠は20日に破られ、21日にタラの南の尾根とテベッサ道で止められ、22日にロンメルは退いた。"
    ),
    notes=(
        "2人用 v0(ユーザー判断 2026-12)。地名の位置・山・川は概略、部隊ごとの戦力・位置・時刻の多くは TODO(要裏取り)。"
        "米の戦車駆逐大隊は M10 で代え(史実は M3 GMC・M6 が多い)、英第26機甲旅団群の連隊はヴァレンタインで代えた(仮置き)。根拠は docs/research/kasserine-1943-02.md。"
        "作り直しは tools/scenarios/build_kasserine_1943_02_19.py。"
    ),
    packs=PACKS,
    sides=[("de", "ドイツ・イタリア軍", "de"), ("us", "米英軍", "us")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("de", 14), ("us", 14)]),
    weather=L([("initial", "overcast"), ("changeChancePerHour", 0.04), ("minHoursBetweenChanges", 6), ("improveChance", 0.5), ("allowed", ["clear", "overcast", "rain"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[
        depot("de-kasserine", "de", "se_feriana", 600, 200, 150, 50),
        depot("de-sbeitla", "de", "e_sbeitla", 400, 150, 100, 40),
        depot("us-tebessa", "us", "w_tebessa", 900, 300, 250, 80),
        depot("uk-thala", "us", "n_thala", 600, 200, 150, 50),
    ],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    # 21日の夕方(この作戦の終わり)の時点では、枢軸は峠と分かれ道を、連合はタラとテベッサ道を押さえていた=両方の限定的で引き分け
    outcome=(
        None,
        "draw",
        "枢軸は20日にカセリーヌ峠を破ったが、21日にタラの南の尾根で英第26機甲旅団群と米第9歩兵師団の砲兵に、"
        "テベッサ道で第1機甲師団B戦闘団に止められ、22日に退いた。米軍は大きな損害を出したが、連合は峠を取り戻した。",
    ),
)

# 航空司令部(盤の外)。機数・出撃数は TODO(要裏取り):出典候補 Howe の公刊戦史の航空の章。冬の雨で出撃は少なかった
add_air_forces(
    scenario,
    [
        (
            "de-fliegerkorps-tunis", "de", "チュニジア航空軍団", 120000,
            [("jg", "戦闘機(Bf 109・Fw 190)", "gen_air_fighter", 60), ("stg", "急降下爆撃機(Ju 87)", "gen_air_dive_bomber", 40)],
            (0.3, 0.6),
            "機数は仮置き。TODO(要裏取り)",
        ),
        (
            "us-12asc", "us", "第12航空支援軍団", 150000,
            [("fg", "戦闘機(P-40・P-39・スピットファイア)", "gen_air_fighter", 60), ("bg", "攻撃機(A-20・DB-7)", "gen_air_attack", 30)],
            (0.2, 0.5),
            "機数は仮置き。TODO(要裏取り)",
        ),
    ],
)
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 枢軸 {count(scenario['units'], scenario['rules']['reinforcements'], 'de')}・米英 {count(scenario['units'], scenario['rules']['reinforcements'], 'us')})")
