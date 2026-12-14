#!/usr/bin/env python3
"""
エル・ゲッタールの戦い 1943年3月23〜24日 のシナリオファイル(2人用 v0・概略図)を作る。

    python3 tools/scenarios/build_el_guettar_1943_03_23.py

出力: data/scenarios/el-guettar-1943-03-23.json

ユーザー判断(2026-12):1人用・2人用・4人用の作戦を6つずつ。これは2人用(各陣営2つの指揮区分)。

カセリーヌの後、パットンの米第2軍団はガフサを取り、ガベスへの国道15号を東へ進もうとしていた。
23日の夜明け前、独第10装甲師団(戦車約50両)とイタリアのチェンタウロ師団の第7ベルサリエリ連隊が、東の峠からエル・ゲッタールの谷へ出た。
戦車は道に沿って谷を下り、装甲擲弾兵は第18歩兵連隊の指揮所のある336高地へ攻めのぼった。
道の北に置かれた第601戦車駆逐大隊(M3 75mm 対戦車自走砲)は砲兵大隊を守って31両のうち21両を失ったが、第899戦車駆逐大隊(M10)・
砲兵・地雷原とともに戦車を止めた。夕方の2度目の攻撃も砲兵に崩れた。

部隊は国ごとの実数の編制表。米は連隊・大隊、枢軸は連隊・大隊。第601戦車駆逐大隊の M3 は M10 の大隊の7割で代える。
根拠と残りの裏取りは docs/research/el-guettar-1943-03.md。地名の位置は記憶の緯度経度の概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り):
出典候補 Howe『Northwest Africa: Seizing the Initiative in the West』(米陸軍公刊戦史)29章、Atkinson『An Army at Dawn』、Wikipedia『Battle of El Guettar』。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, hold, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/el-guettar-1943-03-23.json"

PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "ww2-1942-de-su", "ww2-1944-us-de", "us", "de", "it"]),
        ("toe", ["ww1-korea-generic", "ww2-1942-de-su", "ww2-1944-us-de", "us", "de", "it"]),
    ]
)

# 32km × 28km(400m のセル 80 × 70)
S = Sketch(origin=(34.330, 9.000), cols=80, rows=70, cell=400)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("el_guettar", ("エル・ゲッタール", 34.337, 8.950)),
        ("hill336", ("336高地(第18歩兵連隊の指揮所)", 34.318, 9.040)),
        ("guns", ("道の北の砲兵陣地", 34.345, 9.010)),
        ("berda", ("ジェベル・ベルダの北東の斜面", 34.285, 9.060)),
        ("orbata", ("ジェベル・オルバタの南の麓", 34.380, 9.020)),
        ("pass_e", ("東の峠(ガベスへの国道15号)", 34.300, 9.150)),
        ("keddab", ("ケダブの涸れ川", 34.330, 9.090)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("H", "hill")
S.terrain("X", "impassable_high")
S.terrain("T", "town")
S.terrain("R", "river")
# 谷の北のジェベル・オルバタと南のジェベル・ベルダ(どちらも峻険な山塊。概略)。谷は北西〜南東に開け、東の峠で狭まる
S.line([at(34.420, 8.850), at(34.405, 8.960), at(34.395, 9.050), at(34.380, 9.170)], "X", 3)
S.line([at(34.420, 8.850), at(34.400, 8.960), at(34.388, 9.050), at(34.372, 9.170)], "H", 5)
S.line([at(34.240, 8.900), at(34.262, 9.000), at(34.268, 9.080), at(34.275, 9.170)], "X", 3)
S.line([at(34.250, 8.900), at(34.272, 9.000), at(34.280, 9.080), at(34.287, 9.170)], "H", 2)
S.mark(P["hill336"], "H", 1)
S.line([at(34.360, 9.100), at(34.330, 9.090), at(34.300, 9.085)], "R", 0)
S.mark(P["el_guettar"], "T", 1)
S.fill_terrain(seed=1943032301, hill=0.03, forest=0.0, scale_m=2500, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {"w_edge": S.snap((0, P["el_guettar"][1] + 3000)), "e_edge": S.snap((S.width, P["pass_e"][1])), "se_edge": S.snap((S.width, P["pass_e"][1] - 3000))}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("w_edge", "el_guettar"), ("el_guettar", "guns"), ("guns", "keddab"), ("keddab", "pass_e"), ("pass_e", "e_edge"), ("el_guettar", "hill336"),
    ("hill336", "keddab"), ("hill336", "berda"), ("berda", "pass_e"), ("pass_e", "se_edge"), ("guns", "orbata"),
]:
    S.road(a, b)

# 時間:23日 04:00〜24日 19:00。昼は 06:00〜19:00、夜は11時間を1ターン
D = Days("1943-03-23", 4, 6, 19, 2)

US = [
    # ======== 米第1歩兵師団(アレン)。第18歩兵連隊は336高地とジェベル・ベルダの麓、第16は道の北、第26は後ろ ========
    unit("us-18", "us", "us-ir-1942", P["hill336"], 90, name="第18歩兵連隊(336高地)", training="veteran", entrenchment=1),
    unit("us-18-3", "us", "us-ir-1942", P["berda"], 60, name="第18歩兵連隊の第3大隊(ヨーク。ジェベル・ベルダの斜面)", training="veteran", strength=0.35, entrenchment=1),
    unit("us-16", "us", "us-ir-1942", at(34.365, 9.040), 90, name="第16歩兵連隊(道の北)", training="veteran", entrenchment=1),
    unit("us-26", "us", "us-ir-1942", at(34.350, 8.970), 90, "column", name="第26歩兵連隊(後ろ)", training="veteran"),
    unit("us-rangers", "us", "us-ir-1942", at(34.385, 8.990), 90, name="第1レンジャー大隊(ジェベル・オルバタ)", training="elite", strength=0.3),
    unit("us-601td", "us", "us-td-bn-m10", at(34.340, 9.030), 90, name="第601戦車駆逐大隊(M3 75mm。M10 で代える)", training="regular", strength=0.7),
    unit("us-899td", "us", "us-td-bn-m10", at(34.345, 8.985), 90, "column", name="第899戦車駆逐大隊(M10)", training="green"),
    unit("us-32fa", "us", "us-fa-bn-105", P["guns"], 90, name="第32野砲大隊", training="regular", entrenchment=1),
    unit("us-5fa", "us", "us-fa-bn-155", at(34.352, 9.000), 90, name="第5野砲大隊(155mm)", training="regular"),
    unit("us-7fa", "us", "us-fa-bn-105", at(34.330, 8.990), 90, name="第7野砲大隊", training="regular"),
    unit("us-33fa", "us", "us-fa-bn-105", at(34.358, 8.965), 90, name="第33野砲大隊", training="regular"),
    unit("us-17fa", "us", "us-fa-bn-155", at(34.345, 8.940), 90, name="第17野砲連隊の大隊(155mm。第2軍団)", training="regular"),
]
units = list(US)

AX = [
    # ======== 第10装甲師団(フォン・ブロイヒ)と第7ベルサリエリ連隊。東の峠から谷へ ========
    unit("de-10-pz7", "ax", "de-pz-regt-1942", at(34.302, 9.150), 270, "column", name="第7戦車連隊(第10装甲師団。約50両)", training="veteran", strength=0.5),
    unit("de-10-86", "ax", "de-schuetzen-regt-1942", at(34.295, 9.140), 270, "column", name="第86装甲擲弾兵連隊(336高地へ)", training="veteran", strength=0.7),
    unit("de-10-69", "ax", "de-schuetzen-regt-1942", at(34.310, 9.160), 270, "column", name="第69装甲擲弾兵連隊", training="veteran", strength=0.7),
    unit("de-10-pzjg", "ax", "de-pzjg-abt-1942", at(34.305, 9.165), 270, "column", name="第90戦車駆逐大隊(マルダー)", training="veteran", strength=0.7),
    unit("de-10-art", "ax", "de-pz-art-regt-1942", at(34.300, 9.170), 270, name="第90砲兵連隊(第10装甲師団)", strength=0.7),
    unit("it-7bers", "ax", "it-ir-1940", at(34.300, 9.140), 300, name="第7ベルサリエリ連隊(チェンタウロ師団。ジェベル・ベルダへ)", training="regular", strength=0.7),
    unit("it-cent-art", "ax", "it-art-regt-1942", at(34.285, 9.165), 270, name="第131砲兵連隊(チェンタウロ師団)", strength=0.6),
    unit("it-cent-tk", "ax", "it-m13-bn-1941", at(34.290, 9.155), 270, "column", name="第31戦車連隊の大隊(チェンタウロ師団)", training="regular", strength=0.5),
]
units += AX

reinforcements = [
    # 枢軸:夕方の2度目の攻撃に、第10装甲師団の残りと独の部隊(TODO(要裏取り))
    reinforcement("de-10-pz7b", "ax", "de-pz-regt-1942", EDGES["e_edge"], 270, D.turn(1, 14), "第7戦車連隊の残り(夕方の攻撃)", training="veteran", strength=0.25),
    reinforcement("de-kg", "ax", "de-schuetzen-regt-1942", EDGES["se_edge"], 290, D.turn(2, 8), "独の戦闘団(24日)", training="regular", strength=0.6),
    # 米:第1機甲師団の戦車の中隊(TODO(要裏取り):史実で来たか)
    reinforcement("us-1ad", "us", "us-tank-bn-1942-lee", EDGES["w_edge"], 90, D.turn(2, 8), "第1機甲師団の戦車大隊の一部(ガフサから)", training="regular", strength=0.4),
]

objectives = [
    objective("el_guettar", "エル・ゲッタール", P["el_guettar"], 2, "us", 700),
    objective("hill336", "336高地", P["hill336"], 3, "us", 600),
    objective("guns", "道の北の砲兵陣地", P["guns"], 2, "us", 600),
    objective("berda", "ジェベル・ベルダの斜面", P["berda"], 1, "us", 600),
    objective("keddab", "ケダブの涸れ川", P["keddab"], 1, "ax", 600),
]
HOLDS = [hold(o["id"], o["weight"]) for o in objectives]
victory = L(
    [
        # 枢軸の限定的は「米の損耗12%」:史実どおり高地を取れなくても、米に血を流させれば引き分け以上(AI 同士で米が一方的だったため)
        ("ax", side_victory(HOLDS + [enemy_loss(2, 0.12, "us-loss")], (8, ["hold:hill336", "hold:guns", "hold:el_guettar"]), (3, ["us-loss"]), urgency=1.0)),
        ("us", side_victory(HOLDS + [enemy_loss(2, 0.3, "ax-loss")], (9, ["hold:hill336", "hold:guns", "hold:keddab", "ax-loss"]), (5, ["hold:hill336", "hold:guns"]))),
    ]
)

COMMANDS = [
    ("us-north", "us", "第16・第26歩兵連隊と師団砲兵・戦車駆逐大隊(道とその北)", ["us-1id-n", "us-art", "us-td"]),
    ("us-south", "us", "第18歩兵連隊とレンジャー(336高地とジェベル・ベルダ)", ["us-1id-s", "us-1ad-f"]),
    ("de-10pz", "ax", "第10装甲師団", ["de-10pz-f"]),
    ("it-cent", "ax", "チェンタウロ師団と独の戦闘団", ["it-cent-f", "de-kg-f"]),
]

FORMATIONS = [
    ("us-2c", "米第2軍団(パットン)", "us", None, ["us-17fa"]),
    ("us-1id", "第1歩兵師団(アレン)", "us", "us-2c", []),
    ("us-1id-n", "第1歩兵師団の北の連隊", "us", "us-1id", ["us-16", "us-26"]),
    ("us-1id-s", "第1歩兵師団の南の連隊", "us", "us-1id", ["us-18", "us-18-3", "us-rangers"]),
    ("us-art", "第1歩兵師団の砲兵", "us", "us-1id", ["us-32fa", "us-5fa", "us-7fa", "us-33fa"]),
    ("us-td", "戦車駆逐大隊", "us", "us-2c", ["us-601td", "us-899td"]),
    ("us-1ad-f", "第1機甲師団", "us", "us-2c", ["us-1ad"]),
    ("de-10pz-f", "第10装甲師団(フォン・ブロイヒ)", "ax", None, ["de-10-pz7", "de-10-86", "de-10-69", "de-10-pzjg", "de-10-art", "de-10-pz7b"]),
    ("it-cent-f", "チェンタウロ師団", "ax", None, ["it-7bers", "it-cent-art", "it-cent-tk"]),
    ("de-kg-f", "独の戦闘団", "ax", None, ["de-kg"]),
]
__import__("divisional_troops").SKIP["el-guettar-1943-03-23"] = {"第1機甲師団", "チェンタウロ師団"}

scenario = write_scenario(
    OUT,
    sid="el-guettar-1943-03-23",
    name="エル・ゲッタールの戦い 1943年3月23〜24日(2人用 v0・概略図)",
    description=(
        "チュニジア。ガベスへの道を東へ進もうとするパットンの第2軍団に、夜明け前、独第10装甲師団とイタリアのチェンタウロ師団が東の峠から反撃する。"
        "戦車は谷の道を下り、装甲擲弾兵は第18歩兵連隊の336高地へ。米の第1歩兵師団は、戦車駆逐大隊と砲兵で谷を守り抜けるか。"
        "32×28kmに両軍あわせて約25の連隊・大隊。各陣営2つの指揮区分で、1対1でも2人で1つの陣営を受け持っても遊べる。"
    ),
    notes=(
        "2人用 v0(ユーザー判断 2026-12)。地名の位置・山塊は概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り)。"
        "第601戦車駆逐大隊の M3 は M10 の大隊の7割で代える。勝利条件・指揮ポイント・補給量・航空は仮置き。"
        "根拠は docs/research/el-guettar-1943-03.md。作り直しは tools/scenarios/build_el_guettar_1943_03_23.py。"
    ),
    packs=PACKS,
    sides=[("us", "アメリカ軍", "us"), ("ax", "枢軸軍(独・伊)", "de")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("us", 12), ("ax", 12)]),
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.02), ("minHoursBetweenChanges", 6), ("improveChance", 0.7), ("allowed", ["clear", "overcast"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[depot("us-gafsa", "us", "w_edge", 600, 200, 250, 80), depot("ax-gabes", "ax", "e_edge", 400, 120, 120, 40)],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "us",
        "limited",
        "第10装甲師団の戦車は谷を下って砲兵陣地に迫り、装甲擲弾兵は336高地の一部を取ったが、戦車駆逐大隊・砲兵・地雷原に止められ、"
        "約30両を失って退いた。夕方の2度目の攻撃も砲兵に崩れた。第601戦車駆逐大隊は31両のうち21両を失った。",
    ),
)
add_air_forces(
    scenario,
    [
        ("us-xii", "us", "第12航空支援軍団", 100000, [("fb", "戦闘爆撃機(P-39・P-40・A-20)", "gen_air_fighter_bomber", 48)], (0.2, 0.4), "仮置き"),
        ("ax-fl", "ax", "チュニジアの独空軍", 100000, [("stg", "Ju 87", "gen_air_dive_bomber", 24), ("jg", "Bf 109・Fw 190", "gen_air_fighter", 30)], (0.2, 0.4), "仮置き"),
    ],
)
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 米 {count(scenario['units'], scenario['rules']['reinforcements'], 'us')}・枢軸 {count(scenario['units'], scenario['rules']['reinforcements'], 'ax')})")
