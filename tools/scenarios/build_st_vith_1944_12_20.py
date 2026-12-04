#!/usr/bin/env python3
"""
ザンクト・フィート(サン=ヴィット)1944年12月20〜21日 のシナリオファイル(4人用 v0・概略図)を作る。

    python3 tools/scenarios/build_st_vith_1944_12_20.py

出力: data/scenarios/st-vith-1944-12-20.json

4人で遊ぶためのシナリオ(ユーザー判断:2対2のチーム戦と、4人で AI と戦う)。陣営を指揮区分 commands に分ける:
米軍は4つ(第7機甲師団B戦闘団・第9機甲師団B戦闘団・歩兵の残り・第7機甲師団A/R戦闘団)、独軍は3つ
(第18国民擲弾兵師団・第62国民擲弾兵師団・総統護衛旅団)。4人で米軍を受け持てば独軍は AI、2対2なら各陣営2人。

根拠と残りの裏取りは docs/research/st-vith-1944-12.md。地図の村の位置・道路・森の広がり、部隊の位置と戦力の多くは
TODO(要裏取り)(出典候補:Cole『The Ardennes: Battle of the Bulge』第12・17章、DTIC の Battlebook 4-A「The Battle of St. Vith」、
第7機甲師団協会の Clarke・Andrews の文書、Zaloga『Battle of the Bulge 1944 (1)』Osprey)。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import PACKS, Sketch, formations, historical_presets, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/st-vith-1944-12-20.json"

# 16km × 16km。origin は地図の真ん中(ザンクト・フィートの少し南)。y は北が大きい
S = Sketch(origin=(50.276, 6.125), cols=64, rows=64)

# 村の位置は地図の座標からの概略(TODO(要裏取り):1:25000 の地図で確かめる)
PLACES = L(
    [
        ("st_vith", ("ザンクト・フィート", 50.2814, 6.1242)),
        ("prumerberg", ("プリューマーベルク(町の東の高み)", 50.2800, 6.1420)),
        ("hunningen", ("ヒュニンゲン", 50.3010, 6.1170)),
        ("wallerode", ("ヴァレローデ", 50.2970, 6.1440)),
        ("rodt", ("ロート", 50.2880, 6.0740)),
        ("poteau", ("ポトー", 50.3070, 6.0330)),
        ("schonberg", ("シェーンベルク", 50.2870, 6.2370)),
        ("galhausen", ("ガルハウゼン", 50.2690, 6.1060)),
        ("neubruck", ("ノイブリュック", 50.2550, 6.1210)),
        ("steinebruck", ("シュタイネブリュック", 50.2560, 6.1700)),
        ("maldingen", ("マルディンゲン", 50.2300, 6.1250)),
    ]
)
P = {k: S.at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("T", "town")
S.terrain("F", "forest")
S.terrain("H", "hill")
# アルデンヌの森(概略。TODO(要裏取り):広がり)。町の北東・東の森と、南西の森
S.rect(S.xy(50.300, 6.160), S.xy(50.340, 6.230), "F")
S.rect(S.xy(50.230, 6.040), S.xy(50.262, 6.090), "F")
S.rect(S.xy(50.312, 6.060), S.xy(50.345, 6.100), "F")
# 町の東の高み(プリューマーベルク)。米軍の東の守りの線(TODO(要裏取り):高さと広がり)
S.rect(S.xy(50.272, 6.134), S.xy(50.290, 6.156), "H")
S.mark(P["st_vith"], "T", 1)
for k in ["hunningen", "wallerode", "rodt", "poteau", "schonberg", "galhausen", "neubruck", "steinebruck", "maldingen"]:
    S.mark(P[k], "T")

for k in P:
    S.node(k, P[k])
S.node("west_edge", S.snap((0, P["poteau"][1] + 1000)))  # ヴィールザルム方面(米軍の後方・サルム川)
S.node("east_edge", S.snap((S.width, P["schonberg"][1])))  # アンドラー・ブライアルフ方面(独軍)
S.node("north_edge", S.snap((P["wallerode"][0] + 1500, S.height)))  # ボルン・レヒト方面(独軍の北の道)
S.node("se_edge", S.snap((S.width, P["steinebruck"][1] - 2000)))  # プリュム方面(独軍)
S.node("south_edge", S.snap((P["maldingen"][0], 0)))  # ブルク・ロイラント方面
S.node("sw_edge", S.snap((0, P["galhausen"][1] - 3000)))  # ゴヴィ・ベオ方面(米軍)
# 道路(概略。TODO(要裏取り):道の通り方)
for a, b in [
    ("st_vith", "prumerberg"),
    ("prumerberg", "schonberg"),
    ("schonberg", "east_edge"),
    ("st_vith", "hunningen"),
    ("hunningen", "wallerode"),
    ("wallerode", "north_edge"),
    ("st_vith", "rodt"),
    ("rodt", "poteau"),
    ("poteau", "west_edge"),
    ("st_vith", "galhausen"),
    ("galhausen", "sw_edge"),
    ("st_vith", "neubruck"),
    ("neubruck", "maldingen"),
    ("maldingen", "south_edge"),
    ("neubruck", "steinebruck"),
    ("steinebruck", "se_edge"),
    ("prumerberg", "wallerode"),
]:
    S.road(a, b)

# 時間:20日 08:30 から。昼は 16:30 まで(1時間)、夜は 16:30〜翌08:30 の16時間を1ターン。21日 16:30 で終わる
# (史実では21日の夜、23時ごろに米軍が町を出た)。日の出・日の入りは北緯50.28度の計算値。当時の時刻帯は TODO(要裏取り)
DAY_TURNS = 8
NIGHT1 = DAY_TURNS + 1
MAX_TURNS = DAY_TURNS + 1 + DAY_TURNS

SV, PB = P["st_vith"], P["prumerberg"]
units = [
    # ---- 米第7機甲師団B戦闘団(クラーク):17日から町の東と北東。東の高みの線は第38機甲歩兵大隊・第31戦車大隊・第87騎兵偵察大隊の一部・
    # 第81・第168工兵大隊(第106歩兵師団から)。練度:ノルマンディーの後から戦ってきた → 古参(TODO(要裏取り))
    unit("us-ccb7-38", "us", "armored_task_force", S.offset(PB, 300, 0), 90, training="veteran", name="第38機甲歩兵大隊・第31戦車大隊"),
    unit("us-ccb7-87", "us", "recon_squadron", S.offset(P["wallerode"], -700, -300), 60, training="veteran", name="第87騎兵偵察大隊"),
    # 工兵は歩兵として戦った。戦力は TODO(要裏取り)(0.6 は仮置き)
    unit("us-ccb7-eng", "us", "engineer_battalion", S.offset(PB, 200, -900), 110, strength=0.6, name="第81・第168工兵大隊"),
    unit("us-7ad-arty", "us", "artillery_group", S.offset(P["rodt"], -1500, 0), 90, name="第7機甲師団砲兵"),
    # ---- 米第9機甲師団B戦闘団(ホッジ):町の南東から南。第14戦車大隊・第27機甲歩兵大隊(TODO(要裏取り):顔ぶれ)
    unit("us-ccb9", "us", "armor_combat_command", S.offset(P["neubruck"], 900, 0), 110, training="regular", name="第9機甲師団B戦闘団"),
    # ---- 第106歩兵師団の第424歩兵連隊と、第28歩兵師団の第112歩兵連隊:馬蹄形の南。16日からの戦いで消耗
    # 練度:どちらも初めての大きな戦い(第424)・ヒュルトゲンの後(第112)。戦力は TODO(要裏取り)(0.55・0.6 は仮置き)
    unit("us-424", "us", "infantry_regiment", S.offset(P["maldingen"], 800, 0), 110, strength=0.55, training="green", name="第424歩兵連隊"),
    unit("us-112", "us", "infantry_regiment", S.offset(P["maldingen"], -2000, 600), 150, strength=0.6, training="regular", name="第112歩兵連隊"),
    # ---- 米第7機甲師団A・R戦闘団:馬蹄形の北と西(ポトー・ロート)。第14騎兵群の残りも
    unit("us-cca7", "us", "armored_task_force", S.offset(P["poteau"], 400, 300), 30, training="veteran", name="第7機甲師団A戦闘団"),
    unit("us-ccr7", "us", "armored_task_force", S.offset(P["hunningen"], -600, 300), 30, strength=0.8, training="veteran", name="第7機甲師団R戦闘団"),
    unit("us-14cav", "us", "recon_squadron", S.offset(P["poteau"], 1500, 1500), 0, strength=0.5, training="regular", name="第14騎兵群の残り"),
    # ---- 独第18国民擲弾兵師団:町の北東・東から(第293・第294・第295連隊)。21日夜に町に入った
    unit("de-18-293", "de", "volksgrenadier_regiment", S.offset(P["wallerode"], 1500, 1500), 230, name="第293擲弾兵連隊"),
    unit("de-18-294", "de", "volksgrenadier_regiment", S.offset(PB, 3200, -300), 270, name="第294擲弾兵連隊"),
    unit("de-18-295", "de", "volksgrenadier_regiment", S.offset(P["schonberg"], 1500, 0), 270, "column", name="第295擲弾兵連隊"),
    unit("de-18-arty", "de", "artillery_group", S.offset(P["schonberg"], 2500, -1500), 270, name="第66軍団・第18国民擲弾兵師団の砲兵"),
    # ---- 独第62国民擲弾兵師団:南東から(第164・第183・第190連隊)。プリュム・シュタイネブリュックの方角(TODO(要裏取り):軸)
    unit("de-62-164", "de", "volksgrenadier_regiment", S.offset(P["steinebruck"], 1500, 0), 270, name="第164擲弾兵連隊"),
    unit("de-62-183", "de", "volksgrenadier_regiment", S.offset(P["steinebruck"], 2500, -2000), 300, name="第183擲弾兵連隊"),
    unit("de-62-190", "de", "volksgrenadier_regiment", S.offset(P["maldingen"], 3500, 500), 290, name="第190擲弾兵連隊"),
    # ---- 総統護衛旅団(レーマー):北から。20日に北の翼で小さく攻めて戦車4両を失い、戦車は21日の夕方にようやく着いた
    # (渋滞と泥の道)。擲弾兵を始めから、戦車は21日の増援(TODO(要裏取り):戦車の数)
    unit("de-fbb-pg", "de", "panzergrenadier_regiment", S.offset(P["wallerode"], 500, 3000), 200, "column", strength=0.8, name="総統護衛旅団の擲弾兵"),
]

# 米軍は18日から馬蹄形の線にいた(2日目)→ 砲兵のほかは陣地2から(野戦の陣地。数は仮置き)
for u in units:
    if u["side"] == "us" and u["toe"] != "artillery_group":
        u["entrenchment"] = 2
# 独の国民擲弾兵連隊は16日から戦い続けて消耗していた → 戦力8割(仮置き。TODO(要裏取り):20日の実際の戦力)
for u in units:
    if u["toe"] == "volksgrenadier_regiment":
        u["strength"] = 0.8

reinforcements = [
    # 総統護衛旅団の戦車:21日の昼過ぎ(ターン 9+5 = 21日 13:30)に北の端から。時刻は TODO(要裏取り)
    L(list(unit("de-fbb-pz", "de", "panzer_regiment", S.snap((P["wallerode"][0] + 1500, S.height)), 200, "column").items()) + [("turn", NIGHT1 + 5), ("strength", 0.6), ("name", "総統護衛旅団の戦車")]),
]

objectives = [
    objective("st_vith", "ザンクト・フィート", SV, 3, "us", 700),
    objective("prumerberg", "プリューマーベルク", PB, 1, "us"),
    objective("rodt", "ロート(西への道)", P["rodt"], 1, "us"),
    objective("poteau", "ポトー(サルム川への道)", P["poteau"], 1, "us"),
    objective("neubruck", "ノイブリュック", P["neubruck"], 1, "us"),
]

COMMANDS = [
    # 米軍:4人で AI と戦うときは1人1つ。2対2なら2つずつ
    ("us-ccb7", "us", "第7機甲師団B戦闘団(町の東)", ["us-7ad-ccb"]),
    ("us-ccb9", "us", "第9機甲師団B戦闘団(南東)", ["us-9ad-ccb"]),
    ("us-inf", "us", "第424・第112歩兵連隊(南)", ["us-106id", "us-28id"]),
    ("us-north", "us", "第7機甲師団A・R戦闘団(北と西)", ["us-7ad-cca", "us-7ad-ccr", "us-14cav-grp"]),
    ("de-18vgd", "de", "第18国民擲弾兵師団(北東・東)", ["de-18vgd"]),
    ("de-62vgd", "de", "第62国民擲弾兵師団(南東)", ["de-62vgd"]),
    ("de-fbb", "de", "総統護衛旅団(北)", ["de-fbb"]),
]

scenario = L(
    [
        ("id", "st-vith-1944-12-20"),
        ("name", "ザンクト・フィート 1944年12月20〜21日(4人用 v0・概略図)"),
        (
            "description",
            "アルデンヌ。米第7機甲師団と第9機甲師団B戦闘団、第106・第28歩兵師団の残りが、町を馬蹄形に囲んで守る。"
            "独第18・第62国民擲弾兵師団と総統護衛旅団が北・東・南東から締めつける。"
            "陣営を指揮区分に分けてあり、2対2のチーム戦や、4人で米軍を受け持って AI の独軍と戦える。"
            "史実では米軍が21日の夜まで町を保ち、23時ごろに西へ下がった。",
        ),
        (
            "notes",
            "4人用 v0。村の位置・道路・森と高みの広がり、部隊の位置と戦力の多くは TODO(要裏取り)。"
            "汎用編成・勝利条件・指揮ポイント・補給量は史実ではない仮置き。根拠は docs/research/st-vith-1944-12.md。"
            "作り直しは tools/scenarios/build_st_vith_1944_12_20.py。",
        ),
        ("packs", PACKS),
        ("sides", [L([("id", "us"), ("name", "米軍")]), L([("id", "de"), ("name", "ドイツ軍")])]),
        ("time", L([("turnSeconds", 3600), ("stepSeconds", 60), ("startHour", 8.5), ("startDate", "1944-12-20")])),
        ("map", S.map()),
        ("roads", S.roads()),
        (
            "rules",
            L(
                [
                    ("maxTurns", MAX_TURNS),
                    ("objectives", objectives),
                    (
                        "victory",
                        L(
                            [
                                # 史実の結末:米軍は21日の日暮れまで町を保ち、独軍の時刻表を遅らせた(勝ち方の段階は仮置き)
                                ("us", L([("decisive", L([("required", ["st_vith", "rodt", "poteau"]), ("minEnemyLoss", 0.2)])), ("limited", L([("required", ["st_vith"])]))])),
                                # 急ぎ度:第5装甲軍はザンクト・フィートの道の結び目を早く取る必要があった → 1.0。米軍は守る側(0)
                                ("de", L([("decisive", L([("required", ["st_vith", "rodt"])])), ("limited", L([("required", ["st_vith"])])), ("urgency", 1.0)])),
                            ]
                        ),
                    ),
                    # 指揮ポイントは陣営で共有(何人かで受け持つときも)。数は仮置き
                    ("commandPoints", L([("us", 8), ("de", 8)])),
                    # 20〜21日は曇りと霧、22日から冷え込んで地面が凍った(TODO(要裏取り):細かい天候)
                    ("weather", L([("initial", "overcast"), ("changeChancePerHour", 0.08), ("minHoursBetweenChanges", 3), ("improveChance", 0.4), ("allowed", ["fog", "overcast"])])),
                    ("air", L()),
                    ("night", L([("turn", NIGHT1), ("hours", 16), ("everyTurns", DAY_TURNS + 1)])),
                    ("reinforcements", reinforcements),
                ]
            ),
        ),
        ("units", units),
        (
            "depots",
            [
                L([("id", "us-vielsalm"), ("side", "us"), ("nodeId", "west_edge"), ("ammoT", 500), ("fuelT", 250)]),
                L([("id", "us-gouvy"), ("side", "us"), ("nodeId", "sw_edge"), ("ammoT", 250), ("fuelT", 120)]),
                L([("id", "de-east"), ("side", "de"), ("nodeId", "east_edge"), ("ammoT", 400), ("fuelT", 120)]),
                L([("id", "de-se"), ("side", "de"), ("nodeId", "se_edge"), ("ammoT", 300), ("fuelT", 80)]),
                L([("id", "de-north"), ("side", "de"), ("nodeId", "north_edge"), ("ammoT", 200), ("fuelT", 80)]),
            ],
        ),
    ]
)

scenario["formations"] = formations(
    scenario,
    [
        ("us-7ad", "第7機甲師団", "us", None, ["us-7ad-arty"]),
        ("us-7ad-ccb", "第7機甲師団B戦闘団", "us", "us-7ad", ["us-ccb7-38", "us-ccb7-87", "us-ccb7-eng", "us-7ad-arty"]),
        ("us-7ad-cca", "第7機甲師団A戦闘団", "us", "us-7ad", ["us-cca7"]),
        ("us-7ad-ccr", "第7機甲師団R戦闘団", "us", "us-7ad", ["us-ccr7"]),
        ("us-14cav-grp", "第14騎兵群", "us", None, ["us-14cav"]),
        ("us-9ad-ccb", "第9機甲師団B戦闘団", "us", None, ["us-ccb9"]),
        ("us-106id", "第106歩兵師団", "us", None, ["us-424"]),
        ("us-28id", "第28歩兵師団", "us", None, ["us-112"]),
        ("de-lxvi", "第66軍団", "de", None, []),
        ("de-18vgd", "第18国民擲弾兵師団", "de", "de-lxvi", ["de-18-293", "de-18-294", "de-18-295", "de-18-arty"]),
        ("de-62vgd", "第62国民擲弾兵師団", "de", "de-lxvi", ["de-62-164", "de-62-183", "de-62-190"]),
        ("de-fbb", "総統護衛旅団", "de", None, ["de-fbb-pg", "de-fbb-pz"]),
    ],
)
# 第7機甲師団の砲兵は B 戦闘団の指揮区分(上級部隊の木で B 戦闘団の隷下にも置いた)
scenario["formations"]["us-7ad"]["units"] = []
scenario["commands"] = [L([("id", cid), ("side", side), ("name", name), ("formations", fs)]) for cid, side, name, fs in COMMANDS]
scenario["presets"] = historical_presets(scenario)
scenario["historicalOutcome"] = L(
    [("winner", "us"), ("level", "limited"), ("summary", "米軍は21日の日暮れまで町を保った。21日の23時ごろ、押し寄せる独軍を前に西の高みへ下がり、23日にサルム川を渡って退いた。")]
)
# 史実の指揮官(確かめた人だけ。tools/scenarios/historical_commanders.py)
__import__("historical_commanders").apply(scenario)
# 既定の編制表を国ごとの実数の編制表に(汎用は編成の選択へ。tools/scenarios/national_toes.py)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {MAX_TURNS} ターン)")
