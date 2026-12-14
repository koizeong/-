#!/usr/bin/env python3
"""
モルタンの反撃(リュティヒ作戦)1944年8月7〜8日 のシナリオファイル(2人用 v0・概略図)を作る。

    python3 tools/scenarios/build_mortain_1944_08_07.py

出力: data/scenarios/mortain-1944-08-07.json

ユーザー判断(2026-12):1人用と4人用の大地図の中間の規模で、2人用の作戦を作る。各陣営2つの指揮区分。

コブラ作戦の突破の後、ヒトラーはモルタンからアヴランシュへ打って出て、ブルターニュへ流れ込む米第3軍の補給路を断とうとした。
6〜7日の夜、第2SS装甲師団はモルタンの北と南から町を取り、第2装甲師団は北のセ川の谷を西へ、ル・メニル=トーヴ・ル・メニル=アドレまで
進んだ。米第30歩兵師団の第117連隊はサン=バルテルミーで第1SS装甲師団と第2装甲師団の一部を止め、第120連隊の第2大隊は
314高地の上で囲まれたまま12日まで砲兵の観測を続けた。7日の昼に霧が晴れると、英第2戦術航空軍のタイフーンがロケット弾で
道の上の装甲縦隊を叩いた(「タイフーンの日」)。第3機甲師団の B 戦闘団・第4歩兵師団・第35歩兵師団が三方から寄せ、独軍の攻めは
7日のうちに止まった。

根拠と残りの裏取りは docs/research/mortain-1944-08.md。村の位置は記憶の緯度経度の概略、
連隊ごとの位置・戦力・時刻の多くは TODO(要裏取り):出典候補 Blumenson『Breakout and Pursuit』(米陸軍公刊戦史)24章、
Reardon『Victory at Mortain』、Hewitt『Workhorse of the Western Front: The Story of the 30th Infantry Division』、
Reynolds『Steel Inferno』、英作戦研究班の報告(タイフーンの戦果の調査)。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, hold, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/mortain-1944-08-07.json"

PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "ww2-1944-us-de", "de", "us"]),
        ("toe", ["ww1-korea-generic", "ww2-1944-us-de", "de", "us"]),
    ]
)

# 36km × 32km(400m のセル 90 × 80)。origin は地図の真ん中
S = Sketch(origin=(48.655, -1.000), cols=90, rows=80, cell=400)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("mortain", ("モルタン", 48.648, -0.941)),
        ("hill314", ("314高地", 48.642, -0.927)),
        ("st_barth", ("サン=バルテルミー", 48.667, -0.960)),
        ("juvigny", ("ジュヴィニー=ル=テルトル", 48.682, -1.005)),
        ("mesnil_tove", ("ル・メニル=トーヴ", 48.700, -1.020)),
        ("mesnil_adelee", ("ル・メニル=アドレ", 48.700, -1.075)),
        ("cherence", ("シェランス=ル=ルーセル", 48.718, -0.990)),
        ("romagny", ("ロマニー", 48.626, -0.962)),
        ("st_hilaire", ("サン=ティレール=デュ=アルクエ", 48.577, -1.093)),
        ("sourdeval", ("スールドヴァル", 48.723, -0.923)),
        ("barenton", ("バラントン", 48.600, -0.833)),
        ("brecey", ("ブレセ(アヴランシュへの道)", 48.722, -1.165)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

# ボカージュ(生け垣で区切られた畑)は森で表す(見通しと速さ)。割合・置き方は自動の概略で、史実の地形ではない
S.terrain("F", "forest")
S.terrain("H", "hill")
S.terrain("R", "river")
S.terrain("T", "town")
# セ川(北。シェランスからブレセへ西へ流れる)とセリューヌ川(南。サン=ティレールを通る)。位置は概略
S.line([at(48.740, -0.905), at(48.722, -0.990), at(48.712, -1.040), at(48.718, -1.120), at(48.722, -1.245)], "R")
S.line([at(48.560, -0.900), at(48.575, -1.000), at(48.577, -1.093), at(48.590, -1.245)], "R")
# 314高地(町の東の高み。米の観測所)とモルタンの東の森の尾根
S.mark(P["hill314"], "H", 2)
S.mark(at(48.660, -0.915), "H", 2)
for k in ("mortain", "st_barth", "juvigny", "mesnil_tove", "mesnil_adelee", "cherence", "romagny", "st_hilaire", "sourdeval", "barenton", "brecey"):
    S.mark(P[k], "T", 0)
S.fill_terrain(seed=1944080701, hill=0.08, forest=0.25, scale_m=1500, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "w_avranches": S.snap((0, P["brecey"][1])),  # 西(アヴランシュ。米の後ろ)
    "sw_edge": S.snap((0, P["st_hilaire"][1])),  # 南西(ブルターニュへの道)
    "nw_edge": S.snap((0, S.height - 1500)),  # 北西(ヴィルデュー。第4歩兵師団・B 戦闘団)
    "ne_vire": S.snap((S.width, S.height - 1500)),  # 北東(ヴィール。第116装甲師団)
    "e_domfront": S.snap((S.width, P["mortain"][1])),  # 東(ドンフロン。第2SS 装甲師団の後ろ)
    "se_edge": S.snap((S.width, P["barenton"][1] - 5000)),  # 南東(第17SS 装甲擲弾兵師団の戦闘団)
    "s_edge": S.snap((P["st_hilaire"][0], 0)),  # 南(第35歩兵師団)
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("w_avranches", "brecey"), ("brecey", "mesnil_adelee"), ("mesnil_adelee", "mesnil_tove"), ("mesnil_tove", "cherence"),
    ("cherence", "sourdeval"), ("sourdeval", "ne_vire"), ("nw_edge", "brecey"), ("mesnil_tove", "juvigny"),
    ("juvigny", "st_barth"), ("st_barth", "mortain"), ("mortain", "e_domfront"), ("mortain", "romagny"),
    ("romagny", "st_hilaire"), ("st_hilaire", "sw_edge"), ("st_hilaire", "s_edge"), ("mortain", "barenton"),
    ("barenton", "se_edge"), ("barenton", "e_domfront"), ("juvigny", "mesnil_adelee"), ("st_hilaire", "juvigny"),
    ("sourdeval", "mortain"), ("hill314", "mortain"),
]:
    S.road(a, b)

# 時間:7日 05:00〜8日 21:00。昼は 05:00〜21:00 の16ターン、夜は8時間を1ターン。朝は霧(昼前に晴れる。天候の予定)
D = Days("1944-08-07", 5, 5, 21, 2)

DE = [
    # ======== 北の攻め(第47装甲軍団:第2装甲師団・第1SS 装甲師団の一部・第116装甲師団) ========
    # 第2装甲師団は夜のうちにセ川の谷を西へ進み、夜明けにル・メニル=トーヴへ(TODO(要裏取り):戦闘団ごとの位置と戦車の数)
    unit("de-2pz-3pz", "de", "de-pz4-abt-1944", at(48.702, -1.005), 270, "column", training="veteran", name="第3戦車連隊(第2装甲師団。IV号)", strength=0.8),
    unit("de-2pz-304", "de", "de-pzgr-regt-1944", at(48.706, -0.995), 270, training="veteran", name="第304装甲擲弾兵連隊(第2装甲師団)", strength=0.8),
    unit("de-2pz-2", "de", "de-pzgr-regt-1944", at(48.690, -0.975), 230, training="veteran", name="第2装甲擲弾兵連隊(第2装甲師団)", strength=0.8),
    unit("de-2pz-art", "de", "de-art-regt-1944", at(48.715, -0.950), 250, name="第74装甲砲兵連隊(第2装甲師団)"),
    # 第1SS 装甲師団の先陣(サン=バルテルミーへ。主力は道の詰まりで遅れた)
    unit("de-1ss-pz", "de", "de-panther-abt-1944", at(48.675, -0.935), 250, "column", training="elite", name="第1SS 戦車連隊の一部(パンター)", strength=0.6),
    # ======== 南の攻め(第2SS 装甲師団「ダス・ライヒ」と第17SS 装甲擲弾兵師団の戦闘団) ========
    unit("de-2ss-df", "de", "de-pzgr-regt-1944", at(48.660, -0.905), 250, training="veteran", name="SS 装甲擲弾兵連隊「デア・フューラー」(第2SS 装甲師団)", strength=0.7),
    unit("de-2ss-d", "de", "de-pzgr-regt-1944", at(48.625, -0.912), 290, training="veteran", name="SS 装甲擲弾兵連隊「ドイッチュラント」(第2SS 装甲師団)", strength=0.7),
    unit("de-2ss-pz", "de", "de-pz4-abt-1944", at(48.642, -0.885), 270, "column", training="veteran", name="第2SS 戦車連隊の一部(IV号)", strength=0.7),
    unit("de-2ss-art", "de", "de-art-regt-1944", at(48.645, -0.862), 260, name="第2SS 装甲砲兵連隊(第2SS 装甲師団)"),
]
units = list(DE)

US = [
    # ======== 第30歩兵師団(ホッブズ)。6日に第1歩兵師団と入れ替わったばかり ========
    # 第120連隊の第2大隊(と K 中隊)は314高地の上(約700人。TODO(要裏取り):高地の上の人数)
    unit("us-30d-120-2", "us", "us-ir-1944", P["hill314"], 90, training="regular", name="第120歩兵連隊 第2大隊(314高地)", strength=0.35, entrenchment=3),
    unit("us-30d-120", "us", "us-ir-1944", at(48.630, -0.985), 90, training="regular", name="第120歩兵連隊(第2大隊を除く)", strength=0.65, entrenchment=1),
    unit("us-30d-117", "us", "us-ir-1944", at(48.668, -0.968), 60, training="regular", name="第117歩兵連隊(サン=バルテルミー)", entrenchment=1),
    unit("us-30d-119", "us", "us-ir-1944", at(48.700, -1.050), 60, training="regular", name="第119歩兵連隊(師団の予備)", strength=0.9),
    unit("us-823td", "us", "us-td-bn-m10", at(48.660, -0.980), 60, training="regular", name="第823戦車駆逐大隊(牽引の3インチ砲。M10 で代えた)", strength=0.8),
    unit("us-30d-art1", "us", "us-fa-bn-105", at(48.665, -1.030), 60, name="第30歩兵師団砲兵の野砲兵大隊(105mm)"),
    unit("us-30d-art2", "us", "us-fa-bn-105", at(48.645, -1.035), 60, name="第30歩兵師団砲兵の野砲兵大隊(105mm・第2)"),
    unit("us-30d-art3", "us", "us-fa-bn-155", at(48.675, -1.060), 60, name="第30歩兵師団砲兵の野砲兵大隊(155mm)"),
]
units += US

reinforcements = [
    # 第1SS 装甲師団の主力(道の詰まりと墜ちた機に塞がれて遅れた。TODO(要裏取り):着いた時刻)
    reinforcement("de-1ss-2", "de", "de-pzgr-regt-1944", EDGES["ne_vire"], 250, D.turn(1, 9), "第2SS 装甲擲弾兵連隊(第1SS 装甲師団)", training="elite", strength=0.7),
    reinforcement("de-1ss-pz2", "de", "de-pz4-abt-1944", EDGES["e_domfront"], 260, D.turn(1, 10), "第1SS 戦車連隊の一部(IV号)", training="elite", strength=0.6),
    # 第116装甲師団(北の側面。攻めにほとんど加わらなかった)
    reinforcement("de-116pz-60", "de", "de-pzgr-regt-1944", EDGES["ne_vire"], 230, D.turn(1, 14), "第60装甲擲弾兵連隊(第116装甲師団)", training="regular", strength=0.6),
    # 第17SS 装甲擲弾兵師団の戦闘団(南。TODO(要裏取り))
    reinforcement("de-17ss-kg", "de", "de-pzgr-regt-1944", EDGES["se_edge"], 290, D.turn(1, 8), "第17SS 装甲擲弾兵師団の戦闘団", training="regular", strength=0.5),
    # 米:第7軍団の手当て(コリンズ)。第3機甲師団の B 戦闘団は北西から、第4歩兵師団は北から、第35歩兵師団は南から(TODO(要裏取り):時刻)
    reinforcement("us-3ad-ccb", "us", "us-cc-1944", EDGES["nw_edge"], 120, D.turn(1, 10), "第3機甲師団 B 戦闘団", training="regular"),
    reinforcement("us-4d-12", "us", "us-ir-1944", EDGES["nw_edge"], 120, D.turn(1, 12), "第12歩兵連隊(第4歩兵師団)", training="regular", strength=0.8),
    reinforcement("us-4d-art", "us", "us-fa-bn-105", EDGES["nw_edge"], 120, D.turn(1, 9), "第4歩兵師団砲兵の野砲兵大隊(105mm)"),
    reinforcement("us-35d-320", "us", "us-ir-1944", EDGES["s_edge"], 20, D.turn(1, 14), "第320歩兵連隊(第35歩兵師団)", training="regular"),
    reinforcement("us-35d-137", "us", "us-ir-1944", EDGES["s_edge"], 20, D.turn(2, 6), "第137歩兵連隊(第35歩兵師団)", training="regular"),
    reinforcement("us-35d-art", "us", "us-fa-bn-105", EDGES["sw_edge"], 60, D.turn(1, 15), "第35歩兵師団砲兵の野砲兵大隊(105mm)"),
    reinforcement("us-2ad-cca", "us", "us-cc-1944", EDGES["sw_edge"], 60, D.turn(2, 7), "第2機甲師団 A 戦闘団(バラントンの方へ)", training="veteran", strength=0.8),
]

objectives = [
    objective("hill314", "314高地", P["hill314"], 3, "us", 600),
    objective("mortain", "モルタン", P["mortain"], 1, "de", 700),
    objective("st_barth", "サン=バルテルミー", P["st_barth"], 2, "us", 700),
    objective("juvigny", "ジュヴィニー=ル=テルトル", P["juvigny"], 2, "us", 700),
    objective("mesnil_adelee", "ル・メニル=アドレ(アヴランシュへの道)", P["mesnil_adelee"], 3, "us", 800),
    objective("st_hilaire", "サン=ティレール=デュ=アルクエ(ブルターニュへの道)", P["st_hilaire"], 2, "us", 900),
]
HOLDS = [hold("hill314", 3), hold("mortain", 1), hold("st_barth", 2), hold("juvigny", 2), hold("mesnil_adelee", 3), hold("st_hilaire", 2)]
victory = L(
    [
        (
            "de",
            side_victory(
                HOLDS + [enemy_loss(2, 0.3)],
                (10, ["hold:mesnil_adelee", "hold:hill314"]),
                (7, ["hold:juvigny", "hold:st_barth"]),
                urgency=1.0,
            ),
        ),
        (
            "us",
            side_victory(
                HOLDS + [enemy_loss(2, 0.25, "de-loss")],
                (10, ["hold:hill314", "hold:mesnil_adelee", "hold:st_barth"]),
                (6, ["hold:hill314", "hold:mesnil_adelee"]),
            ),
        ),
    ]
)

COMMANDS = [
    ("de-north", "de", "北の攻め(第47装甲軍団:第2装甲師団・第1SS 装甲師団・第116装甲師団)", ["de-47pzk"]),
    ("de-south", "de", "南の攻め(第2SS 装甲師団・第17SS 装甲擲弾兵師団)", ["de-2ss", "de-17ss"]),
    ("us-30d", "us", "第30歩兵師団(314高地・サン=バルテルミー・師団の予備)", ["us-30d"]),
    ("us-7c", "us", "第7軍団の手当て(第3機甲師団 B 戦闘団・第4歩兵師団・第35歩兵師団・第2機甲師団 A 戦闘団)", ["us-3ad", "us-4d", "us-35d", "us-2ad"]),
]

FORMATIONS = [
    ("de-5pza", "第5装甲軍(エーベルバッハ集団)", "de", None, []),
    ("de-47pzk", "第47装甲軍団", "de", "de-5pza", []),
    ("de-2pz", "第2装甲師団", "de", "de-47pzk", ["de-2pz-3pz", "de-2pz-304", "de-2pz-2", "de-2pz-art"]),
    ("de-1ss", "第1SS 装甲師団「ライプシュタンダルテ」", "de", "de-47pzk", ["de-1ss-pz", "de-1ss-2", "de-1ss-pz2"]),
    ("de-116pz", "第116装甲師団", "de", "de-47pzk", ["de-116pz-60"]),
    ("de-2ss", "第2SS 装甲師団「ダス・ライヒ」", "de", "de-5pza", ["de-2ss-df", "de-2ss-d", "de-2ss-pz", "de-2ss-art"]),
    ("de-17ss", "第17SS 装甲擲弾兵師団", "de", "de-5pza", ["de-17ss-kg"]),
    ("us-7c", "第7軍団", "us", None, []),
    ("us-30d", "第30歩兵師団", "us", "us-7c", ["us-30d-120-2", "us-30d-120", "us-30d-117", "us-30d-119", "us-823td", "us-30d-art1", "us-30d-art2", "us-30d-art3"]),
    ("us-3ad", "第3機甲師団", "us", "us-7c", ["us-3ad-ccb"]),
    ("us-4d", "第4歩兵師団", "us", "us-7c", ["us-4d-12", "us-4d-art"]),
    ("us-35d", "第35歩兵師団", "us", "us-7c", ["us-35d-320", "us-35d-137", "us-35d-art"]),
    ("us-2ad", "第2機甲師団", "us", "us-7c", ["us-2ad-cca"]),
]

# 師団の一部だけが出る師団は、師団直轄の工兵・捜索を足さない
__import__("divisional_troops").SKIP["mortain-1944-08-07"] = {
    "第1SS 装甲師団「ライプシュタンダルテ」", "第116装甲師団", "第17SS 装甲擲弾兵師団", "第3機甲師団", "第4歩兵師団", "第2機甲師団", "第35歩兵師団",
}

scenario = write_scenario(
    OUT,
    sid="mortain-1944-08-07",
    name="モルタンの反撃 1944年8月7〜8日(2人用 v0・概略図)",
    description=(
        "リュティヒ作戦。独の装甲師団4つが夜のうちにモルタンから西へ打って出て、アヴランシュへの道を断とうとする。米第30歩兵師団は"
        "サン=バルテルミーで踏みとどまり、314高地の大隊は囲まれたまま砲兵を呼び続ける。霧が晴れればタイフーンが来る。"
        "36×32kmに両軍あわせて約30の連隊・大隊。各陣営2つの指揮区分で、1対1でも2人で1つの陣営を受け持っても遊べる。"
        "史実では独軍は7日のうちに止まり、314高地は12日に救われた。"
    ),
    notes=(
        "2人用 v0(ユーザー判断 2026-12)。村の位置は概略、ボカージュは森で表した自動の概略。連隊ごとの位置・戦力・時刻・戦車の数の多くは TODO(要裏取り)。"
        "第823戦車駆逐大隊(牽引の3インチ砲)は M10 の大隊で代えた。勝利条件・指揮ポイント・補給量・航空は仮置き。"
        "根拠は docs/research/mortain-1944-08.md。作り直しは tools/scenarios/build_mortain_1944_08_07.py。"
    ),
    packs=PACKS,
    sides=[("de", "ドイツ軍", "de"), ("us", "米軍", "us")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("de", 12), ("us", 12)]),
    # 7日の朝は霧(昼前に晴れた)。天候の予定は霧 → 晴れ
    weather=L(
        [
            ("initial", "fog"),
            ("changeChancePerHour", 0.02),
            ("minHoursBetweenChanges", 6),
            ("improveChance", 0.7),
            ("allowed", ["fog"]),
            ("schedule", [L([("turn", D.turn(1, 11)), ("weather", "clear"), ("allowed", ["clear", "overcast"])])]),
        ]
    ),
    units=units,
    reinforcements=reinforcements,
    depots=[
        depot("de-domfront", "de", "e_domfront", 500, 200, 120, 50),
        depot("de-vire", "de", "ne_vire", 300, 120, 80, 30),
        depot("us-avranches", "us", "w_avranches", 900, 400, 250, 100),
        depot("us-st-hilaire", "us", "sw_edge", 500, 200, 150, 60),
    ],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "us",
        "decisive",
        "独軍はモルタンの町を取り、第2装甲師団はル・メニル=アドレの近くまで進んだが、サン=バルテルミーの第117連隊と、霧の晴れた昼からの"
        "タイフーンの攻撃、第3機甲師団 B 戦闘団・第4歩兵師団の寄せで7日のうちに止まった。314高地の大隊は囲まれたまま砲兵を呼び続け、"
        "12日に第35歩兵師団に救われた。攻めの失敗で独軍はファレーズの包囲へ深く入り込んだ。",
    ),
)

# 航空司令部(盤の外)。英第2戦術航空軍のタイフーン・米第9空軍の戦闘爆撃機(TODO(要裏取り):機数・出撃数。出典候補 英作戦研究班の報告、Shores『2nd Tactical Air Force』)
add_air_forces(
    scenario,
    [
        (
            "al-2taf", "us", "英第2戦術航空軍・米第9空軍", 80000,
            [("fb", "戦闘爆撃機(タイフーン)", "gen_air_fighter_bomber", 120), ("fb2", "戦闘爆撃機(P-47)", "gen_air_fighter_bomber", 60), ("ftr", "戦闘機(P-51・スピットファイア)", "gen_air_fighter", 60)],
            (0.3, 0.6),
            "機数は仮置き。TODO(要裏取り)",
        ),
        (
            "de-lf3", "de", "第3航空艦隊", 150000,
            [("jg", "戦闘機(Bf 109・Fw 190)", "gen_air_fighter", 40)],
            (0.1, 0.3),
            "機数は仮置き。独の戦闘機は飛行場を出たところで連合の戦闘機に阻まれた。TODO(要裏取り)",
        ),
    ],
)
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 独 {count(scenario['units'], scenario['rules']['reinforcements'], 'de')}・米 {count(scenario['units'], scenario['rules']['reinforcements'], 'us')})")
