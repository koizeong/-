#!/usr/bin/env python3
"""
第二次エル・アラメインの戦い・スーパーチャージ作戦 1942年11月2〜3日 のシナリオファイル(2人用 v0・概略図)を作る。

    python3 tools/scenarios/build_supercharge_1942_11_02.py

出力: data/scenarios/supercharge-1942-11-02.json

ユーザー判断(2026-12):1人用と4人用の大地図の中間の規模で、2人用の作戦を作る。各陣営2つの指揮区分。

第二次エル・アラメインの戦いの10日目。モントゴメリーは北の突出部から最後の突破を命じた(スーパーチャージ作戦)。
2日の 01:05、フライバーグの指揮で第151・第152旅団が弾幕の後ろを進んで突出部を広げ、第9機甲旅団(カリー)は夜明け前に
シディ・アブド・エル・ラフマンの道の向こうの対戦車砲の幕へ突っ込んだ。明るくなる空を背に 8.8cm 砲と対戦車砲に撃たれ、
旅団は約130両の戦車の大半を失ったが、幕に穴を開けた。続く第1機甲師団はテル・エル・アッカキルのまわりで
第15・第21装甲師団とリットリオ・トリエステの戦車と撃ち合い、枢軸の戦車は大きく減った。テルは3日まで枢軸が保ち、
3〜4日の夜にアフリカ軍団は尾根から退き、4日の夜明けに第7アーガイル大隊が損害なしにテルに入った。

根拠と残りの裏取りは docs/research/supercharge-1942-11.md。地名の位置は記憶の緯度経度の概略、道・尾根・テルの位置、
部隊の位置・戦力・時刻の多くは TODO(要裏取り):出典候補 Playfair『The Mediterranean and Middle East』4巻、
Walker『Alamein: The Narrow Margin』、Barr『Pendulum of War』、NZ の公刊戦史『Alamein』(Walker 1967)。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, hold, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/supercharge-1942-11-02.json"

PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "ww2-1942-de-su", "de", "uk", "it"]),
        ("toe", ["ww1-korea-generic", "ww2-1942-de-su", "de", "uk", "it"]),
    ]
)

# 32km × 28km(400m のセル 80 × 70)。origin は地図の真ん中。北の端は地中海
S = Sketch(origin=(30.880, 28.810), cols=80, rows=70, cell=400)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("tel", ("テル・エル・アッカキル", 30.868, 28.795)),
        ("rahman_n", ("ラフマンの道(北。第151旅団の前)", 30.895, 28.805)),
        ("rahman_s", ("ラフマンの道(南。テルの南)", 30.845, 28.802)),
        ("salient", ("スーパーチャージの突出部の先", 30.878, 28.832)),
        ("kidney", ("キドニー尾根", 30.868, 28.858)),
        ("ghazal", ("ガザル駅", 30.925, 28.720)),
        ("abd_rahman", ("シディ・アブド・エル・ラフマン", 30.958, 28.770)),
        ("thompson", ("トンプソンの陣地(北の突出部。豪第9師団)", 30.935, 28.875)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("H", "hill")
S.terrain("S", "sea")
# 地中海(北の端。海岸線は概略)
S.rect(at(30.975, 28.60), at(31.010, 29.02), "S")
S.line([at(30.968, 28.60), at(30.962, 28.75), at(30.955, 28.90), at(30.950, 29.02)], "S", 0)
# テルの小さな高み・キドニー尾根(ほとんど平らな砂漠の中の数メートルの高み。位置は概略)
S.mark(P["tel"], "H", 1)
S.line([at(30.868, 28.850), at(30.870, 28.866)], "H", 0)
S.fill_terrain(seed=1942110201, hill=0.03, forest=0.0, scale_m=4000, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "w_axis": S.snap((0, P["ghazal"][1] - 2000)),  # 西(枢軸の後ろ。フカの方)
    "sw_axis": S.snap((0, 4000)),  # 南西(アリエテの来る方)
    "e_br": S.snap((S.width, P["kidney"][1])),  # 東(第8軍の後ろ)
    "ne_br": S.snap((S.width, P["thompson"][1] - 1500)),  # 北東(海岸道路)
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("w_axis", "ghazal"), ("ghazal", "abd_rahman"), ("abd_rahman", "rahman_n"), ("rahman_n", "tel"), ("tel", "rahman_s"),
    ("ghazal", "tel"), ("sw_axis", "rahman_s"), ("rahman_n", "salient"), ("tel", "salient"), ("salient", "kidney"),
    ("kidney", "e_br"), ("thompson", "ne_br"), ("thompson", "kidney"), ("abd_rahman", "thompson"),
]:
    S.road(a, b)

# 時間:2日 05:00(第9機甲旅団の突進の前)〜3日 18:00。昼は 06:00〜18:00、夜は12時間を1ターン
D = Days("1942-11-02", 5, 6, 18, 2)

# 枢軸は燃料と弾が乏しかった(TODO(要裏取り):各師団の燃料・弾。出典候補 Playfair 4巻)
AX_LOAD = {"fuel": 0.5, "ammo": 0.7}

AX = [
    # ======== 対戦車砲の幕(ラフマンの道の西。8.8cm 砲と 5cm・7.62cm 対戦車砲) ========
    unit("ax-88a", "ax", "de-flak88-bty-1940", at(30.872, 28.800), 90, name="8.8cm 高射砲の中隊(テルの北)", entrenchment=2),
    unit("ax-88b", "ax", "de-flak88-bty-1940", at(30.858, 28.798), 90, name="8.8cm 高射砲の中隊(テルの南)", entrenchment=2),
    unit("ax-pak1", "ax", "de-pzjg-abt-1942", at(30.885, 28.802), 90, training="veteran", name="第33戦車駆逐大隊(第15装甲師団)", entrenchment=2, strength=0.6),
    unit("ax-pak2", "ax", "de-pzjg-abt-1942", at(30.850, 28.800), 90, training="veteran", name="第39戦車駆逐大隊(第21装甲師団)", entrenchment=2, strength=0.6),
    # ======== アフリカ軍団(フォン・トーマ) ========
    unit("de-15pz-pz8", "ax", "de-pz-regt-1942", at(30.875, 28.780), 90, training="veteran", name="第8戦車連隊(第15装甲師団)", strength=0.35, **AX_LOAD),
    unit("de-15pz-115", "ax", "de-schuetzen-regt-1942", at(30.890, 28.795), 90, training="veteran", name="第115装甲擲弾兵連隊(第15装甲師団)", strength=0.4, entrenchment=1, **AX_LOAD),
    unit("de-21pz-pz5", "ax", "de-pz-regt-1942", at(30.860, 28.775), 90, training="veteran", name="第5戦車連隊(第21装甲師団)", strength=0.45, **AX_LOAD),
    unit("de-21pz-104", "ax", "de-schuetzen-regt-1942", at(30.848, 28.790), 90, training="veteran", name="第104装甲擲弾兵連隊(第21装甲師団)", strength=0.4, entrenchment=1, **AX_LOAD),
    unit("de-90l", "ax", "de-schuetzen-regt-1942", at(30.920, 28.790), 90, training="veteran", name="第90軽師団の連隊(北)", strength=0.5, entrenchment=1, **AX_LOAD),
    unit("de-164", "ax", "de-ir-1942", at(30.935, 28.830), 90, training="regular", name="第164軽師団の残り(北の突出部の前)", strength=0.35, entrenchment=2, **AX_LOAD),
    # ======== イタリア第20軍団(リットリオ・トリエステ) ========
    unit("it-litt", "ax", "it-m13-bn-1941", at(30.895, 28.780), 90, training="regular", name="第133戦車連隊の残り(リットリオ)", strength=0.5, **AX_LOAD),
    unit("it-trieste", "ax", "it-ir-1940", at(30.905, 28.800), 90, training="regular", name="トリエステ自動車化師団の連隊", strength=0.6, entrenchment=1, **AX_LOAD),
    unit("it-trieste-tk", "ax", "it-m13-bn-1941", at(30.900, 28.770), 90, training="regular", name="トリエステの戦車大隊", strength=0.5, **AX_LOAD),
    # ======== 砲兵 ========
    unit("de-art", "ax", "de-pz-art-regt-1942", at(30.880, 28.750), 90, name="アフリカ軍団の砲兵", **AX_LOAD),
    unit("it-art", "ax", "it-art-regt-1942", at(30.905, 28.750), 90, name="イタリア第20軍団の砲兵", **AX_LOAD),
]
units = list(AX)

BR = [
    # ======== フライバーグの指揮(第2ニュージーランド師団の司令部):第151・第152旅団と第9機甲旅団 ========
    unit("br-151", "br", "uk-inf-bde-1942", at(30.892, 28.832), 270, training="veteran", name="第151旅団(ダラム軽歩兵。第50師団から)", strength=0.7, entrenchment=1),
    unit("br-152", "br", "uk-inf-bde-1942", at(30.864, 28.832), 270, training="veteran", name="第152旅団(シーフォース・キャメロン。第51ハイランド師団から)", strength=0.7, entrenchment=1),
    unit("br-9ab-3h", "br", "uk-armd-regt-1942", at(30.882, 28.845), 270, "column", training="veteran", name="第3軽騎兵連隊(第9機甲旅団)"),
    unit("br-9ab-rwy", "br", "uk-armd-regt-1942", at(30.875, 28.848), 270, "column", training="veteran", name="ロイヤル・ウィルトシャー・ヨーマンリー(第9機甲旅団)"),
    unit("br-9ab-wy", "br", "uk-armd-regt-1942", at(30.868, 28.851), 270, "column", training="veteran", name="ウォリックシャー・ヨーマンリー(第9機甲旅団)"),
    unit("br-23ab", "br", "uk-valentine-bn-1942", at(30.885, 28.858), 270, training="regular", name="第8王立戦車連隊(第23機甲旅団。ヴァレンタイン)", strength=0.8),
    unit("br-nz-art", "br", "uk-divarty-25pdr", at(30.878, 28.880), 270, name="第2ニュージーランド師団砲兵と配属の野砲連隊"),
    # ======== 第10軍団(ラムズデン):第1機甲師団(ブリッグス) ========
    unit("br-1ad-2ab", "br", "uk-armd-bde-1942", at(30.872, 28.870), 270, "column", training="veteran", name="第2機甲旅団(第1機甲師団)"),
    unit("br-1ad-7mb", "br", "uk-motor-bde-1942", at(30.862, 28.868), 270, training="veteran", name="第7自動車化旅団(第1機甲師団)"),
    unit("br-1ad-art", "br", "uk-field-regt-25pdr", at(30.868, 28.890), 270, name="第1機甲師団砲兵の野砲連隊"),
    unit("br-10c-art", "br", "uk-field-regt-25pdr", at(30.890, 28.895), 270, name="第10軍団の野砲連隊"),
    # ======== 北:豪第9師団(トンプソンの陣地) ========
    unit("br-9au-20", "br", "uk-inf-bde-1942", at(30.932, 28.868), 270, training="veteran", name="豪第20旅団(第9師団)", strength=0.6, entrenchment=2),
    unit("br-9au-26", "br", "uk-inf-bde-1942", at(30.920, 28.880), 270, training="veteran", name="豪第26旅団(第9師団)", strength=0.5, entrenchment=2),
]
units += BR

reinforcements = [
    # 英:第8機甲旅団(第10機甲師団)と、第7機甲師団の第22機甲旅団(3日)、第5インド旅団(3〜4日の夜の攻撃)
    reinforcement("br-8ab", "br", "uk-armd-bde-1942", EDGES["e_br"], 270, D.turn(1, 9), "第8機甲旅団(第10機甲師団)", training="regular", strength=0.8),
    reinforcement("br-7ad-22ab", "br", "uk-armd-bde-1942", EDGES["e_br"], 270, D.turn(2, 6), "第22機甲旅団(第7機甲師団)", training="veteran", strength=0.9),
    reinforcement("br-5ind", "br", "uk-inf-bde-1942", EDGES["e_br"], 270, D.turn(2, 12), "第5インド旅団(第4インド師団)", training="veteran"),
    # 枢軸:南からアリエテ(2日の夕方に呼ばれた)と第90軽師団の残り
    reinforcement("it-ariete", "ax", "it-m13-bn-1941", EDGES["sw_axis"], 30, D.turn(1, 16), "第132戦車連隊(アリエテ)", training="regular", strength=0.8, **AX_LOAD),
    reinforcement("it-ariete2", "ax", "it-m13-bn-1941", EDGES["sw_axis"], 30, D.turn(2, 7), "第132戦車連隊の第2の大隊(アリエテ)", training="regular", strength=0.7, **AX_LOAD),
    reinforcement("de-90l-b", "ax", "de-schuetzen-regt-1942", EDGES["w_axis"], 90, D.turn(1, 12), "第90軽師団の第2の連隊", training="veteran", strength=0.5, **AX_LOAD),
]

# 枢軸の地雷原(ラフマンの道の西。悪魔の園の残り。位置・密度は概略。TODO(要裏取り))
MINES = [
    L([("id", "ax-mines-track"), ("side", "ax"), ("kind", "minefield"), ("mines", "mixed"), ("density", "light"),
       ("from", L([("x", at(30.840, 28.808)[0]), ("y", at(30.840, 28.808)[1])])),
       ("to", L([("x", at(30.900, 28.810)[0]), ("y", at(30.900, 28.810)[1])])), ("known", False)]),
]

objectives = [
    objective("tel", "テル・エル・アッカキル", P["tel"], 3, "ax", 700),
    objective("rahman_n", "ラフマンの道(北)", P["rahman_n"], 2, "ax", 600),
    objective("rahman_s", "ラフマンの道(南)", P["rahman_s"], 2, "ax", 600),
    objective("salient", "スーパーチャージの突出部の先", P["salient"], 2, "br", 600),
    objective("kidney", "キドニー尾根", P["kidney"], 2, "br", 600),
    objective("ghazal", "ガザル駅", P["ghazal"], 1, "ax", 600),
]
HOLDS = [hold(o["id"], o["weight"]) for o in objectives]
victory = L(
    [
        (
            "br",
            side_victory(
                HOLDS + [enemy_loss(3, 0.3, "ax-loss")],
                (12, ["hold:tel", "hold:rahman_s", "ax-loss"]),
                (7, ["hold:salient", "ax-loss"]),
                urgency=1.0,
            ),
        ),
        (
            "ax",
            side_victory(
                HOLDS + [enemy_loss(2, 0.25, "br-loss")],
                (10, ["hold:salient"]),
                (6, ["hold:tel", "hold:rahman_n", "hold:rahman_s"]),
            ),
        ),
    ]
)

COMMANDS = [
    ("br-nz", "br", "フライバーグの指揮(第151・第152旅団・第9機甲旅団)と豪第9師団", ["br-nz-f", "br-9au"]),
    ("br-x", "br", "第10軍団(第1機甲師団と後続の機甲旅団)", ["br-x-f"]),
    ("ax-dak", "ax", "アフリカ軍団と対戦車砲の幕(テル・ラフマンの道の南)", ["ax-dak-f", "ax-screen"]),
    ("ax-it", "ax", "イタリア第20軍団と第90・第164軽師団(ラフマンの道の北)", ["ax-xx", "ax-north"]),
]

FORMATIONS = [
    ("br-8a", "第8軍(モントゴメリー)", "br", None, []),
    ("br-nz-f", "第2ニュージーランド師団(フライバーグ)と配属の旅団", "br", "br-8a", ["br-151", "br-152", "br-9ab-3h", "br-9ab-rwy", "br-9ab-wy", "br-23ab", "br-nz-art", "br-5ind"]),
    ("br-9au", "豪第9師団(モースヘッド)", "br", "br-8a", ["br-9au-20", "br-9au-26"]),
    ("br-x-f", "第10軍団(ラムズデン)", "br", "br-8a", ["br-1ad-2ab", "br-1ad-7mb", "br-1ad-art", "br-10c-art", "br-8ab", "br-7ad-22ab"]),
    ("ax-pzaa", "アフリカ装甲軍(ロンメル)", "ax", None, []),
    ("ax-dak-f", "ドイツ・アフリカ軍団(フォン・トーマ)", "ax", "ax-pzaa", ["de-15pz-pz8", "de-15pz-115", "de-21pz-pz5", "de-21pz-104", "de-art"]),
    ("ax-screen", "ラフマンの道の対戦車砲の幕", "ax", "ax-pzaa", ["ax-88a", "ax-88b", "ax-pak1", "ax-pak2"]),
    ("ax-xx", "イタリア第20軍団(リットリオ・トリエステ・アリエテ)", "ax", "ax-pzaa", ["it-litt", "it-trieste", "it-trieste-tk", "it-art", "it-ariete", "it-ariete2"]),
    ("ax-north", "第90軽師団・第164軽師団", "ax", "ax-pzaa", ["de-90l", "de-90l-b", "de-164"]),
]

# 旅団を1つの駒にした英連邦の師団と、すり減った枢軸の師団には、師団直轄の工兵・捜索・対空を足さない(戦いの10日目で、駒に含める)
__import__("divisional_troops").SKIP["supercharge-1942-11-02"] = {
    "第1機甲師団", "第10機甲師団", "第7機甲師団", "第50師団", "第51ハイランド師団", "第2ニュージーランド師団", "第9師団", "第4インド師団",
    "第15装甲師団", "第21装甲師団", "第90軽師団", "第164軽師団",
}

scenario = write_scenario(
    OUT,
    sid="supercharge-1942-11-02",
    name="スーパーチャージ作戦・テル・エル・アッカキル 1942年11月2〜3日(2人用 v0・概略図)",
    description=(
        "第二次エル・アラメインの戦いの10日目。第8軍は北の突出部から最後の突破に出る。夜の歩兵の前進の後、第9機甲旅団は夜明け前に"
        "ラフマンの道の向こうの 8.8cm 砲と対戦車砲の幕へ突っ込む。続く第1機甲師団と、燃料も弾も乏しいアフリカ軍団・イタリア軍の戦車が、"
        "テル・エル・アッカキルのまわりで撃ち合う。英は幕を破れるか、枢軸は道の線を保てるか。"
        "32×28kmに両軍あわせて約35の旅団・連隊・大隊。各陣営2つの指揮区分で、1対1でも2人で1つの陣営を受け持っても遊べる。"
    ),
    notes=(
        "2人用 v0(ユーザー判断 2026-12)。地名の位置・地雷原は概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り)。"
        "勝利条件・指揮ポイント・補給量・航空は仮置き。根拠は docs/research/supercharge-1942-11.md。作り直しは tools/scenarios/build_supercharge_1942_11_02.py。"
    ),
    packs=PACKS,
    sides=[("br", "英連邦軍", "uk"), ("ax", "枢軸軍", "de")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("br", 14), ("ax", 14)]),
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.02), ("minHoursBetweenChanges", 8), ("improveChance", 0.7), ("allowed", ["clear", "overcast"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[
        depot("br-east", "br", "e_br", 900, 500, 300, 200),
        depot("ax-west", "ax", "w_axis", 300, 40, 80, 10),
    ],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "br",
        "limited",
        "2日の夜明け前、第9機甲旅団はラフマンの道の向こうの対戦車砲の幕へ突っ込み、戦車の大半を失ったが幕に穴を開けた。"
        "第1機甲師団はテル・エル・アッカキルのまわりでアフリカ軍団と撃ち合い、枢軸の戦車は大きく減った。テルは3日まで枢軸が保ったが、"
        "ロンメルは退くほかなくなり、3〜4日の夜にアフリカ軍団は尾根から退いた。",
    ),
    extra_rules={"obstacles": MINES},
)

# 航空司令部(盤の外)。砂漠空軍は昼夜の爆撃で枢軸を叩いた(TODO(要裏取り):機数・出撃数。出典候補 Playfair 4巻、Shores『Fighters over the Desert』)
add_air_forces(
    scenario,
    [
        (
            "br-daf", "br", "砂漠空軍", 60000,
            [("bb", "軽爆撃機(ボストン・ボルチモア)", "gen_air_attack", 60), ("fb", "戦闘爆撃機(ハリケーン・キティホーク)", "gen_air_fighter_bomber", 60), ("ftr", "戦闘機(スピットファイア・ハリケーン)", "gen_air_fighter", 60)],
            (0.15, 0.3),
            "機数は仮置き。TODO(要裏取り)",
        ),
        (
            "ax-lf", "ax", "アフリカ航空司令部・イタリア第5航空隊", 100000,
            [("stuka", "急降下爆撃機(Ju 87)", "gen_air_attack", 20), ("jg", "戦闘機(Bf 109・MC.202)", "gen_air_fighter", 40)],
            (0.1, 0.3),
            "機数は仮置き。TODO(要裏取り)",
        ),
    ],
)
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 英 {count(scenario['units'], scenario['rules']['reinforcements'], 'br')}・枢軸 {count(scenario['units'], scenario['rules']['reinforcements'], 'ax')})")
