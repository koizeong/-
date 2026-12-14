#!/usr/bin/env python3
"""
アラム・ハルファの戦い 1942年8月31日〜9月1日 のシナリオファイル(2人用 v0・概略図)を作る。

    python3 tools/scenarios/build_alam_halfa_1942_08_31.py

出力: data/scenarios/alam-halfa-1942-08-31.json

ユーザー判断(2026-12):1人用と4人用の大地図の中間の規模で、2人用の作戦を作る。各陣営2つの指揮区分。

ロンメルの最後の攻勢。アフリカ軍団(第15・第21装甲師団・第90軽師団)とイタリアの第20軍団(アリエテ・リットリオ)は
30〜31日の夜にアラメインの線の南の端(ムナシブとヒメイマトの間)の地雷原を抜け、東へ回ってから北へ折れ、
第8軍の後ろの海岸道路へ出ようとした。地雷原は思ったより深く、第7機甲師団の遮蔽と空襲で夜明けまでに進めたのはわずかで、
第21装甲師団長フォン・ビスマルクが戦死し、アフリカ軍団長ネーリングが傷ついた。13時ごろ装甲師団は北へ折れ、
夕方アラム・ハルファの尾根の西の端の102地点で、壕に入った第22機甲旅団(グラント92両・軽戦車74両)にぶつかった。
燃料の足りないアフリカ軍団は夜に引き、翌日も尾根を抜けず、引き揚げた。

根拠と残りの裏取りは docs/research/alam-halfa-1942-08.md。地名の位置は記憶の緯度経度の概略、
連隊ごとの位置・戦力・時刻の多くは TODO(要裏取り):出典候補 Playfair『The Mediterranean and Middle East』3巻、
NZ 公刊戦史『Alam Halfa and Alamein』(Walker)、Carver『El Alamein』、Bungay『Alamein』。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, hold, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/alam-halfa-1942-08-31.json"

PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "ww2-1942-de-su", "de", "uk", "it"]),
        ("toe", ["ww1-korea-generic", "ww2-1942-de-su", "de", "uk", "it"]),
    ]
)

# 48km × 40km(400m のセル 120 × 100)。origin は地図の真ん中
S = Sketch(origin=(30.680, 28.880), cols=120, rows=100, cell=400)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("p102", ("102地点(アラム・ハルファの尾根の西の端)", 30.745, 28.880)),
        ("alam_halfa", ("アラム・ハルファの尾根", 30.752, 28.970)),
        ("ragil", ("デイル・エル・ラギル", 30.735, 28.790)),
        ("alam_nayil", ("アラム・ナイル(ニュージーランド師団の箱)", 30.785, 28.780)),
        ("munassib", ("デイル・エル・ムナシブ", 30.700, 28.760)),
        ("himeimat", ("カレト・エル・ヒメイマト", 30.555, 28.830)),
        ("samaket", ("サマケト・ガバラ", 30.640, 28.880)),
        ("ruweisat", ("ルウェイサト尾根(東の端)", 30.840, 28.840)),
        ("coast", ("海岸道路(第8軍の後ろ)", 30.855, 29.080)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("H", "hill")
# アラム・ハルファの尾根(東西に長い高み)・ルウェイサト尾根・ヒメイマトの丘。位置と長さは概略
S.line([P["p102"], P["alam_halfa"], at(30.758, 29.040)], "H", 1)
S.line([at(30.842, 28.700), P["ruweisat"]], "H", 0)
S.mark(P["himeimat"], "H", 1)
S.fill_terrain(seed=1942083101, hill=0.03, forest=0.0, scale_m=4000, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "w_axis": S.snap((0, P["munassib"][1] - 6000)),  # 西(枢軸の出発点。地雷原の西)
    "sw_axis": S.snap((0, P["himeimat"][1] + 2000)),  # 南西(イタリア軍の後ろ)
    "e_br": S.snap((S.width, P["alam_halfa"][1])),  # 東(第8軍の後ろ)
    "ne_br": S.snap((S.width, S.height - 1000)),  # 北東(アレクサンドリア)
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("w_axis", "munassib"), ("sw_axis", "himeimat"), ("munassib", "ragil"), ("ragil", "p102"), ("p102", "alam_halfa"),
    ("alam_halfa", "e_br"), ("alam_halfa", "coast"), ("coast", "ne_br"), ("ragil", "alam_nayil"), ("alam_nayil", "ruweisat"),
    ("ruweisat", "coast"), ("himeimat", "samaket"), ("samaket", "p102"), ("samaket", "ragil"), ("e_br", "ne_br"),
]:
    S.road(a, b)

# 時間:31日 05:00〜9月1日 19:00。昼は 05:00〜19:00 の14ターン、夜は10時間を1ターン
D = Days("1942-08-31", 5, 5, 19, 2)

# 燃料の足りない枢軸(ロンメルの攻めは約束された燃料の到着に賭けていた)。仮置き。TODO(要裏取り):各師団の燃料の日数。出典候補 Playfair 3巻
AX_LOAD = {"fuel": 0.65}

AX = [
    # ======== アフリカ軍団(地雷原を抜けたところ。夜明けの位置は概略。TODO(要裏取り)) ========
    unit("de-21pz-pz5", "ax", "de-pz-regt-1942", at(30.640, 28.780), 90, "column", training="veteran", name="第5戦車連隊(第21装甲師団)", strength=0.95, **AX_LOAD),
    unit("de-21pz-104", "ax", "de-schuetzen-regt-1942", at(30.650, 28.770), 90, "column", training="veteran", name="第104装甲擲弾兵連隊(第21装甲師団)", strength=0.7, **AX_LOAD),
    unit("de-21pz-art", "ax", "de-pz-art-regt-1942", at(30.655, 28.750), 90, name="第155砲兵連隊(第21装甲師団)", **AX_LOAD),
    unit("de-15pz-pz8", "ax", "de-pz-regt-1942", at(30.610, 28.790), 90, "column", training="veteran", name="第8戦車連隊(第15装甲師団)", strength=0.95, **AX_LOAD),
    unit("de-15pz-115", "ax", "de-schuetzen-regt-1942", at(30.600, 28.780), 90, "column", training="veteran", name="第115装甲擲弾兵連隊(第15装甲師団)", strength=0.7, **AX_LOAD),
    unit("de-15pz-art", "ax", "de-pz-art-regt-1942", at(30.615, 28.760), 90, name="第33砲兵連隊(第15装甲師団)", **AX_LOAD),
    unit("de-90l-155", "ax", "de-schuetzen-regt-1942", at(30.690, 28.735), 70, training="veteran", name="第155狙撃兵連隊(第90軽師団)", strength=0.6, **AX_LOAD),
    unit("de-90l-200", "ax", "de-schuetzen-regt-1942", at(30.705, 28.725), 70, training="veteran", name="第200狙撃兵連隊(第90軽師団)", strength=0.6, **AX_LOAD),
    # ======== イタリア第20軍団(地雷原の中で遅れた) ========
    unit("it-litt-133a", "ax", "it-m13-bn-1941", at(30.665, 28.730), 90, "column", training="regular", name="第133戦車連隊の大隊(リットリオ)", **AX_LOAD),
    unit("it-litt-133b", "ax", "it-m13-bn-1941", at(30.670, 28.720), 90, "column", training="regular", name="第133戦車連隊の大隊(リットリオ・第2)", **AX_LOAD),
    unit("it-ari-132a", "ax", "it-m13-bn-1941", at(30.580, 28.740), 90, "column", training="regular", name="第132戦車連隊の大隊(アリエテ)", **AX_LOAD),
    unit("it-ari-132b", "ax", "it-m13-bn-1941", at(30.575, 28.730), 90, "column", training="regular", name="第132戦車連隊の大隊(アリエテ・第2)", **AX_LOAD),
    unit("it-ari-8b", "ax", "it-ir-1940", at(30.585, 28.715), 90, training="regular", name="第8ベルサリエーリ連隊(アリエテ)", **AX_LOAD),
    unit("it-xx-art", "ax", "it-art-regt-1942", at(30.620, 28.705), 90, name="第132・第133砲兵連隊(第20軍団)", **AX_LOAD),
]
units = list(AX)

BR = [
    # ======== 第7機甲師団の遮蔽(南。下がりながら側面を叩く) ========
    unit("uk-7md-7mb", "br", "uk-motor-bde-1942", at(30.610, 28.850), 270, training="veteran", name="第7自動車化旅団(第7機甲師団)"),
    unit("uk-7md-4lab", "br", "uk-stuart-regt-1941", at(30.580, 28.870), 270, training="veteran", name="第4軽機甲旅団(第7機甲師団。スチュアート・装甲車)"),
    unit("uk-7md-art", "br", "uk-field-regt-25pdr", at(30.620, 28.890), 270, name="第7機甲師団の騎馬砲兵(25ポンド砲)"),
    # ======== 第22機甲旅団(102地点に壕を掘って待つ。グラント92両・軽戦車74両) ========
    unit("uk-22ab-1rtr", "br", "uk-armd-regt-1942", at(30.742, 28.870), 225, training="regular", name="第1王立戦車連隊(第22機甲旅団)", entrenchment=1),
    unit("uk-22ab-5rtr", "br", "uk-armd-regt-1942", at(30.748, 28.890), 225, training="regular", name="第5王立戦車連隊(第22機甲旅団)", entrenchment=1),
    unit("uk-22ab-4cly", "br", "uk-armd-regt-1942", at(30.738, 28.895), 225, training="regular", name="第4ロンドン州義勇騎兵連隊(第22機甲旅団)", entrenchment=1),
    unit("uk-22ab-1rb", "br", "uk-motor-bn-1942", at(30.745, 28.880), 225, training="veteran", name="第1ライフル旅団大隊(第22機甲旅団。6ポンド砲)", entrenchment=1),
    # ======== 第44歩兵師団(アラム・ハルファの尾根) ========
    unit("uk-44d-133", "br", "uk-inf-bde-1942", at(30.752, 28.935), 225, training="green", name="第133歩兵旅団(第44歩兵師団)", entrenchment=2),
    unit("uk-44d-131", "br", "uk-inf-bde-1942", at(30.755, 28.995), 225, training="green", name="第131歩兵旅団(第44歩兵師団)", entrenchment=2),
    unit("uk-44d-art", "br", "uk-field-regt-25pdr", at(30.765, 28.960), 225, name="第44歩兵師団砲兵(25ポンド砲)"),
    # ======== 第2ニュージーランド師団(アラム・ナイルの箱) ========
    unit("nz-2d-5", "br", "uk-inf-bde-1942", at(30.785, 28.770), 200, training="veteran", name="第5ニュージーランド旅団", entrenchment=3),
    unit("nz-2d-132", "br", "uk-inf-bde-1942", at(30.775, 28.795), 200, training="green", name="第132歩兵旅団(第44師団から配属)", entrenchment=2),
    unit("nz-2d-art", "br", "uk-field-regt-25pdr", at(30.795, 28.790), 200, name="第2ニュージーランド師団砲兵"),
]
units += BR

reinforcements = [
    # 第8機甲旅団(102地点の東。31日の夕方、側面から寄った。TODO(要裏取り):時刻)
    reinforcement("uk-8ab-a", "br", "uk-armd-regt-1942", at(30.740, 29.030), 270, D.turn(1, 10), "第3王立戦車連隊(第8機甲旅団)", training="green", formation="deployed"),
    reinforcement("uk-8ab-b", "br", "uk-armd-regt-1942", at(30.735, 29.050), 270, D.turn(1, 10), "ノッツ義勇騎兵連隊(第8機甲旅団)", training="green", formation="deployed"),
    reinforcement("uk-8ab-c", "br", "uk-armd-regt-1942", at(30.745, 29.060), 270, D.turn(1, 11), "スタッフォードシャー義勇騎兵連隊(第8機甲旅団)", training="green", formation="deployed"),
    # 第23機甲旅団(ヴァレンタイン。ルウェイサトから南へ、第22機甲旅団とニュージーランド師団の間を埋めた)
    reinforcement("uk-23ab-a", "br", "uk-valentine-bn-1942", EDGES["ne_br"], 200, D.turn(1, 9), "第40王立戦車連隊(第23機甲旅団。ヴァレンタイン)", training="green"),
    reinforcement("uk-23ab-b", "br", "uk-valentine-bn-1942", EDGES["ne_br"], 200, D.turn(1, 10), "第46王立戦車連隊(第23機甲旅団。ヴァレンタイン)", training="green"),
    reinforcement("uk-10d-art", "br", "uk-field-regt-25pdr", EDGES["e_br"], 270, D.turn(1, 8), "第10機甲師団の野砲連隊"),
]

# 英の南の地雷原(ムナシブとヒメイマトの間。枢軸は知らない帯がまだ残っていた)。位置・深さは概略。TODO(要裏取り):帯の名前と位置。出典候補 Playfair 3巻・Walker
MINES = [
    L(
        [
            ("id", "mines-south"),
            ("side", "br"),
            ("kind", "minefield"),
            ("mines", "mixed"),
            ("density", "light"),
            ("from", L([("x", at(30.700, 28.805)[0]), ("y", at(30.700, 28.805)[1])])),
            ("to", L([("x", at(30.575, 28.805)[0]), ("y", at(30.575, 28.805)[1])])),
        ]
    )
]

objectives = [
    objective("p102", "102地点", P["p102"], 3, "br", 900),
    objective("alam_halfa", "アラム・ハルファの尾根", P["alam_halfa"], 2, "br", 1200),
    objective("ragil", "デイル・エル・ラギル", P["ragil"], 1, "br", 900),
    objective("alam_nayil", "アラム・ナイル", P["alam_nayil"], 1, "br", 900),
    objective("samaket", "サマケト・ガバラ", P["samaket"], 1, "br", 900),
    objective("coast", "海岸道路(第8軍の後ろ)", P["coast"], 4, "br", 1500),
]
HOLDS = [hold("p102", 3), hold("alam_halfa", 2), hold("ragil", 1), hold("alam_nayil", 1), hold("samaket", 1), hold("coast", 4)]
victory = L(
    [
        (
            "ax",
            side_victory(
                HOLDS + [enemy_loss(2, 0.3)],
                (9, ["hold:p102", "hold:alam_halfa"]),
                (4, ["hold:p102"]),
                urgency=1.0,
            ),
        ),
        (
            "br",
            side_victory(
                HOLDS + [enemy_loss(2, 0.35, "ax-loss")],
                (10, ["hold:p102", "hold:alam_halfa", "ax-loss"]),
                (6, ["hold:p102", "hold:alam_halfa"]),
            ),
        ),
    ]
)

COMMANDS = [
    ("ax-dak", "ax", "アフリカ軍団(第15・第21装甲師団・第90軽師団)", ["de-dak"]),
    ("ax-xx", "ax", "イタリア第20軍団(リットリオ・アリエテ)", ["it-xx"]),
    ("br-armd", "br", "機甲(第7機甲師団・第22・第8・第23機甲旅団)", ["uk-7ad", "uk-10ad", "uk-23ab"]),
    ("br-inf", "br", "歩兵(第44歩兵師団・第2ニュージーランド師団)", ["uk-44d", "nz-2d"]),
]

FORMATIONS = [
    ("ax-pzaa", "アフリカ装甲軍", "ax", None, []),
    ("de-dak", "ドイツ・アフリカ軍団", "ax", "ax-pzaa", []),
    ("de-21pz", "第21装甲師団", "ax", "de-dak", ["de-21pz-pz5", "de-21pz-104", "de-21pz-art"]),
    ("de-15pz", "第15装甲師団", "ax", "de-dak", ["de-15pz-pz8", "de-15pz-115", "de-15pz-art"]),
    ("de-90l", "第90軽師団", "ax", "ax-pzaa", ["de-90l-155", "de-90l-200"]),
    ("it-xx", "イタリア第20自動車化軍団", "ax", "ax-pzaa", ["it-xx-art"]),
    ("it-litt", "リットリオ機甲師団", "ax", "it-xx", ["it-litt-133a", "it-litt-133b"]),
    ("it-ari", "アリエテ機甲師団", "ax", "it-xx", ["it-ari-132a", "it-ari-132b", "it-ari-8b"]),
    ("uk-13c", "第13軍団(ホロックス)", "br", None, []),
    ("uk-7ad", "第7機甲師団", "br", "uk-13c", ["uk-7md-7mb", "uk-7md-4lab", "uk-7md-art"]),
    ("uk-10ad", "第10機甲師団", "br", "uk-13c", ["uk-10d-art"]),
    ("uk-22ab", "第22機甲旅団", "br", "uk-10ad", ["uk-22ab-1rtr", "uk-22ab-5rtr", "uk-22ab-4cly", "uk-22ab-1rb"]),
    ("uk-8ab", "第8機甲旅団", "br", "uk-10ad", ["uk-8ab-a", "uk-8ab-b", "uk-8ab-c"]),
    ("uk-23ab", "第23機甲旅団", "br", "uk-13c", ["uk-23ab-a", "uk-23ab-b"]),
    ("uk-44d", "第44歩兵師団", "br", "uk-13c", ["uk-44d-133", "uk-44d-131", "uk-44d-art"]),
    ("nz-2d", "第2ニュージーランド師団", "br", "uk-13c", ["nz-2d-5", "nz-2d-132", "nz-2d-art"]),
]
# 第90軽師団の師団直轄の工兵・捜索は表さない。第10機甲師団は旅団と砲兵だけ
__import__("divisional_troops").SKIP["alam-halfa-1942-08-31"] = {"第90軽師団", "第10機甲師団"}

scenario = write_scenario(
    OUT,
    sid="alam-halfa-1942-08-31",
    name="アラム・ハルファ 1942年8月31日〜9月1日(2人用 v0・概略図)",
    description=(
        "ロンメルの最後の攻勢。アフリカ軍団とイタリアの機甲師団は燃料の足りないまま、アラメインの線の南の地雷原を抜けて北へ折れ、"
        "第8軍の後ろの海岸道路を目指す。モントゴメリーは第22機甲旅団のグラントを102地点の壕に入れ、尾根に引きつけて叩く。"
        "48×40kmに両軍あわせて約35の連隊・旅団。各陣営2つの指揮区分で、1対1でも2人で1つの陣営を受け持っても遊べる。"
        "史実では枢軸は102地点を抜けず、燃料と空襲に苦しんで引き揚げた。"
    ),
    notes=(
        "2人用 v0(ユーザー判断 2026-12)。地名の位置は概略、連隊ごとの位置・戦力・時刻・戦車の数・地雷原の帯の多くは TODO(要裏取り)。"
        "第90軽師団は狙撃兵連隊2つ、ニュージーランド旅団は英の1942年の歩兵旅団で代えた。枢軸の燃料は始め6割5分(仮置き)。"
        "勝利条件・指揮ポイント・補給量・航空は仮置き。根拠は docs/research/alam-halfa-1942-08.md。作り直しは tools/scenarios/build_alam_halfa_1942_08_31.py。"
    ),
    packs=PACKS,
    sides=[("ax", "枢軸軍", "de"), ("br", "英連邦軍", "uk")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("ax", 12), ("br", 12)]),
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.01), ("minHoursBetweenChanges", 8), ("improveChance", 0.8), ("allowed", ["clear"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[
        depot("ax-west", "ax", "w_axis", 500, 60, 120, 20),
        depot("br-east", "br", "e_br", 900, 400, 250, 120),
        depot("br-coast", "br", "ne_br", 700, 300, 200, 100),
    ],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "br",
        "limited",
        "アフリカ軍団は地雷原と空襲で遅れ、31日の夕方に102地点の第22機甲旅団にぶつかって抜けなかった。燃料の足りない枢軸は9月1日も尾根を"
        "抜けず、2〜3日に引き揚げた。第8軍は追わず、枢軸は南の地雷原の一部を取ったまま残った。",
    ),
    extra_rules={"obstacles": MINES},
)

# 航空司令部(盤の外)。砂漠空軍の昼夜の爆撃が枢軸の縦隊を苦しめた(TODO(要裏取り):機数・出撃数。出典候補 Playfair 3巻、Shores『Fighters over the Desert』)
add_air_forces(
    scenario,
    [
        (
            "br-daf", "br", "砂漠空軍", 60000,
            [("bb", "軽爆撃機(ボストン・ボルチモア)", "gen_air_attack", 60), ("fb", "戦闘爆撃機(ハリケーン・キティホーク)", "gen_air_fighter_bomber", 60), ("ftr", "戦闘機(スピットファイア・ハリケーン)", "gen_air_fighter", 60)],
            (0.2, 0.4),
            "機数は仮置き。TODO(要裏取り)",
        ),
        (
            "ax-lf", "ax", "アフリカ航空司令部・イタリア第5航空隊", 100000,
            [("stuka", "急降下爆撃機(Ju 87)", "gen_air_attack", 30), ("jg", "戦闘機(Bf 109・MC.202)", "gen_air_fighter", 50)],
            (0.2, 0.5),
            "機数は仮置き。TODO(要裏取り)",
        ),
    ],
)
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 枢軸 {count(scenario['units'], scenario['rules']['reinforcements'], 'ax')}・英 {count(scenario['units'], scenario['rules']['reinforcements'], 'br')})")
