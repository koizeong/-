#!/usr/bin/env python3
"""
長津湖の戦い 1950年11月27〜29日 のシナリオファイル(4人用・大地図 v0・概略図)を作る。

    python3 tools/scenarios/build_chosin_1950_11_27.py

出力: data/scenarios/chosin-1950-11-27.json

ユーザー判断(2026-12):1人用・2人用・4人用の作戦を6つずつ。これは4人用(各陣営4つの指揮区分)。

27日の夜、零下20度を下回る寒さの中、志願軍第9兵団(宋時輪)の第20軍・第27軍は長津湖のまわりに散った米第10軍団の部隊を一斉に襲った。
湖の西の柳潭里では第5・第7海兵連隊が第79・第89・第59師団に囲まれ、柳潭里と下碣隅里の間の徳洞峠ではF中隊が5晩峠を守った。
湖の南の端の下碣隅里(滑走路を造っていた)は第58師団に、古土里は第60師団に襲われ、道は寸断された。
湖の東では第7歩兵師団の第31連隊戦闘団(マクリーン、27日の夜に行方不明となりフェイスが継ぐ)が第80師団(のち第81師団も)に囲まれた。
海兵隊は持ちこたえたが、第31連隊戦闘団は12月1日に湖の東で壊滅した。

部隊は海兵隊・陸軍の大隊と志願軍の連隊(国ごとの実数の編制表)。寒さは両軍の疲労・始めの戦力で表す(凍傷・武器の凍結は表さない)。
長津湖は12月には凍って歩いて渡れたが、ここでは大河(渡れない)とする。
根拠と残りの裏取りは docs/research/chosin-1950-11.md。地名の位置は概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り):
出典候補 Montross & Canzona『U.S. Marine Operations in Korea 1950-1953』3巻(長津湖。敵の戦闘序列の付録)、
Appleman『East of Chosin』、Roe『The Dragon Strikes』、Wikipedia『Battle of Chosin Reservoir order of battle』。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Hourly, count, depot, enemy_loss, hold, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/chosin-1950-11-27.json"

PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "ww2-1944-us-de", "us", "su", "korea-north", "korea-south"]),
        ("toe", ["ww1-korea-generic", "ww2-1944-us-de", "us", "su", "korea-north", "korea-south"]),
    ]
)

# 52km × 60km(400m のセル 130 × 150)。origin は地図の真ん中。地名の緯度経度は概略(TODO(要裏取り))
S = Sketch(origin=(40.360, 127.250), cols=130, rows=150, cell=400)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("yudamni", ("柳潭里(湖の西)", 40.480, 127.120)),
        ("toktong", ("徳洞峠(F中隊)", 40.420, 127.195)),
        ("hagaru", ("下碣隅里(湖の南の端。滑走路)", 40.383, 127.250)),
        ("hudong", ("後洞里(湖の東の岸)", 40.425, 127.300)),
        ("inlet", ("新興里の入り江(第31連隊戦闘団)", 40.470, 127.330)),
        ("kotori", ("古土里", 40.290, 127.300)),
        ("funchilin", ("黄草嶺(古土里の南の峠)", 40.245, 127.335)),
        ("chinhung", ("真興里", 40.205, 127.370)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}


def near(k, dx_km, dy_km):
    x, y = P[k]
    return (round(x + dx_km * 1000), round(y + dy_km * 1000))


S.terrain("H", "hill")
S.terrain("F", "forest")
S.terrain("W", "large_river")
S.terrain("X", "impassable_high")
# 長津湖(本体は下碣隅里から北へ、西の腕は柳潭里の方へ。形は概略)
S.line([at(40.395, 127.257), at(40.440, 127.285), at(40.500, 127.300), at(40.560, 127.295), at(40.620, 127.285)], "W", 2)
S.line([at(40.445, 127.278), at(40.460, 127.230), at(40.470, 127.175)], "W", 1)
# 狼林山脈の険しい峰(西の端と南西。概略)
S.rect(at(40.100, 126.940), at(40.250, 127.050), "X")
S.rect(at(40.540, 126.940), at(40.630, 127.020), "X")
S.fill_terrain(seed=1950112701, hill=0.45, forest=0.15, scale_m=2000, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "s_un": S.snap((P["chinhung"][0] + 4000, 0)),  # 南(咸興・興南への道)
    "w_cn": S.snap((0, P["yudamni"][1])),  # 西(武坪里への道。志願軍の来た方)
    "n_cn": S.snap((P["yudamni"][0], S.height)),  # 北(志願軍の第20軍)
    "ne_cn": S.snap((P["inlet"][0] + 3000, S.height)),  # 北東(湖の東。第27軍)
    "sw_cn": S.snap((0, P["kotori"][1])),  # 南西(第60師団)
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("s_un", "chinhung"), ("chinhung", "funchilin"), ("funchilin", "kotori"), ("kotori", "hagaru"), ("hagaru", "toktong"), ("toktong", "yudamni"),
    ("yudamni", "w_cn"), ("yudamni", "n_cn"), ("hagaru", "hudong"), ("hudong", "inlet"), ("inlet", "ne_cn"), ("kotori", "sw_cn"),
]:
    S.road(a, b)

# 時間:27日 15:00〜29日 21:00。1ターン1時間、夜(17:00〜翌7:00)は暗い時間
D = Hourly("1950-11-27", 15, 55)
DARK = D.dark([((1, 17), (2, 7)), ((2, 17), (3, 7)), ((3, 17), (3, 21))])

# 寒さ:両軍とも疲労から始める(TODO(要裏取り):寒さの影響の大きさ。志願軍は防寒具・食糧がさらに乏しかった)
UN_COLD = {"fatigue": 0.2}
CN_COLD = {"fatigue": 0.5, "ammo": 0.4, "strength": 0.5}


def un(uid, toe, p, facing, nm, form="deployed", **kw):
    return unit(uid, "un", toe, p, facing, form, name=nm, **{**UN_COLD, **kw})


def cn(uid, toe, p, facing, nm, form="deployed", **kw):
    return unit(uid, "cn", toe, p, facing, form, name=nm, **{**CN_COLD, **kw})


UN = [
    # ======== 柳潭里:第5海兵連隊(マレー)・第7海兵連隊(リッツェンバーグ)と第11海兵連隊の砲兵の半分 ========
    un("un-5m-1", "usmc-bn-1950", near("yudamni", -1.5, 2.0), 330, "第5海兵連隊 第1大隊", training="veteran", entrenchment=2),
    un("un-5m-2", "usmc-bn-1950", near("yudamni", -2.5, -0.5), 270, "第5海兵連隊 第2大隊(西の道へ出かかっていた)", training="veteran"),
    un("un-5m-3", "usmc-bn-1950", near("yudamni", 0.5, 2.5), 0, "第5海兵連隊 第3大隊", training="veteran", entrenchment=2),
    un("un-7m-1", "usmc-bn-1950", near("yudamni", 1.5, -2.5), 180, "第7海兵連隊 第1大隊(南の高地)", training="veteran", entrenchment=2),
    un("un-7m-2", "usmc-bn-1950", near("yudamni", -1.0, 3.5), 330, "第7海兵連隊 第2大隊(北西の1282高地)", training="veteran", entrenchment=2),
    un("un-7m-3", "usmc-bn-1950", near("yudamni", 2.5, 1.0), 60, "第7海兵連隊 第3大隊(北東の1240高地)", training="veteran", entrenchment=2),
    un("un-7m-f", "usmc-bn-1950", P["toktong"], 0, "第7海兵連隊 第2大隊 F中隊(徳洞峠。バーバー)", training="veteran", strength=0.25, entrenchment=1),
    un("un-11m-y", "usmc-art-regt-1950", near("yudamni", 0.5, 0.0), 0, "第11海兵連隊の砲兵(柳潭里の3個大隊)", strength=0.6),
    # ======== 下碣隅里・古土里・真興里:第1海兵連隊(プラー)と師団の部隊 ========
    un("un-1m-3", "usmc-bn-1950", near("hagaru", 0.0, -0.8), 180, "第1海兵連隊 第3大隊(下碣隅里。リッジ)", training="veteran", strength=0.7, entrenchment=2),
    un("un-hag-eng", "usmc-eng-bn-1944", near("hagaru", 0.8, -0.3), 90, "第1工兵大隊(滑走路を造っていた)", training="regular", strength=0.6),
    un("un-hag-army", "us-inf-bn-1950", near("hagaru", -0.8, 0.2), 270, "下碣隅里の陸軍の部隊(第10軍団の司令部の兵など)", training="green", strength=0.5),
    un("un-hag-tk0", "us-tank-bn-1950-m26", near("hagaru", -0.4, -0.5), 0, "第1戦車大隊の戦車(下碣隅里)", training="regular", strength=0.25),
    un("un-11m-h", "usmc-art-regt-1950", near("hagaru", 0.2, -0.2), 0, "第11海兵連隊の砲兵(下碣隅里)", strength=0.25),
    un("un-1m-2", "usmc-bn-1950", near("kotori", 0.0, 0.0), 0, "第1海兵連隊 第2大隊(古土里)", training="veteran", entrenchment=2),
    un("un-kot-tk", "us-tank-bn-1950-m26", near("kotori", 0.4, -0.6), 0, "第1戦車大隊の中隊(古土里)", training="regular", strength=0.3),
    un("un-11m-k", "usmc-art-regt-1950", near("kotori", -0.3, -0.4), 0, "第11海兵連隊の砲兵(古土里)", strength=0.15),
    un("un-31-2", "us-inf-bn-1950", near("kotori", 0.8, 0.6), 0, "第31歩兵連隊 第2大隊(古土里で足止め)", training="regular", strength=0.7),
    un("un-kot-hq", "us-regt-troops-1950", near("kotori", -0.6, 0.3), 270, "古土里の連隊の本部と支援の部隊", training="regular", strength=0.6),
    un("un-1m-1", "usmc-bn-1950", near("chinhung", 0.0, 0.0), 0, "第1海兵連隊 第1大隊(真興里)", training="veteran", entrenchment=2),
    # ======== 湖の東:第31連隊戦闘団(マクリーン。第7歩兵師団) ========
    un("un-31-3", "us-inf-bn-1950", near("inlet", 0.3, 0.8), 30, "第31歩兵連隊 第3大隊(入り江)", training="regular", strength=0.8),
    un("un-32-1", "us-inf-bn-1950", near("inlet", 0.2, 3.0), 0, "第32歩兵連隊 第1大隊(北の前進陣地。フェイス)", training="regular", strength=0.8),
    un("un-57fa", "us-fa-bn-105", near("inlet", -0.3, -0.2), 0, "第57野砲兵大隊", strength=0.7),
    un("un-31-tk", "us-tank-bn-1950-e8", near("hudong", 0.4, 0.0), 0, "第31戦車中隊(後洞里)", training="regular", strength=0.25),
    un("un-31-aa", "us-inf-bn-1950", near("inlet", -0.6, 0.4), 30, "第15高射自動火器大隊D中隊と連隊の本部", training="regular", strength=0.3),
]
units = list(UN)

CN = []
# ======== 第20軍・第27軍の柳潭里の3つの師団(第79・第89・第59師団) ========
for i, (d, regts, side) in enumerate([("79", ("235", "236", "237"), "north"), ("89", ("265", "266", "267"), "south"), ("59", ("175", "176", "177"), "southeast")]):
    for j, r in enumerate(regts):
        if side == "north":
            p, f = near("yudamni", -3.5 + j * 3.0, 6.0 + (j % 2)), 180
        elif side == "south":
            p, f = near("yudamni", -5.0 + j * 2.0, -4.5 - (j % 2) * 1.5), 30
        else:
            p, f = near("toktong", -3.0 + j * 3.0, 3.5 - j * 1.5), 270
        CN.append(cn(f"cn-{d}-{r}", "cn-inf-regt-1950", p, f, f"第{r}団(第{d}師)", training="veteran" if d != "89" else "regular"))
# ======== 第20軍の第58師団(下碣隅里)・第60師団(古土里) ========
for j, r in enumerate(("172", "173", "174")):
    CN.append(cn(f"cn-58-{r}", "cn-inf-regt-1950", near("hagaru", -4.0 + j * 2.5, -3.5 - (j % 2)), 30, f"第{r}団(第58師。下碣隅里の南西)", training="regular"))
for j, r in enumerate(("178", "179")):
    CN.append(cn(f"cn-60-{r}", "cn-inf-regt-1950", near("kotori", -4.0, 2.0 - j * 4.0), 90, f"第{r}団(第60師。古土里の西)", training="regular"))
CN.append(cn("cn-60-180", "cn-inf-regt-1950", near("funchilin", -3.0, 0.0), 90, "第180団(第60師。黄草嶺の西)", training="regular"))
# ======== 第27軍の第80師団(湖の東) ========
for j, r in enumerate(("238", "239", "240")):
    CN.append(cn(f"cn-80-{r}", "cn-inf-regt-1950", near("inlet", 3.5 - j * 1.0, 5.0 - j * 3.5), 240, f"第{r}団(第80師。湖の東)", training="regular"))
CN += [
    cn("cn-20a-art", "kp-art-bn-1950", near("yudamni", -3.0, 9.0), 180, "第20軍の砲兵(山砲・迫撃砲)", strength=0.6),
    cn("cn-27a-art", "kp-art-bn-1950", near("inlet", 6.0, 8.0), 240, "第27軍の砲兵(山砲・迫撃砲)", strength=0.5),
    cn("cn-58-art", "kp-art-bn-1950", near("hagaru", -6.0, -5.0), 30, "第58師の迫撃砲(下碣隅里の南西)", strength=0.4),
    cn("cn-60-art", "kp-art-bn-1950", near("kotori", -6.0, 0.0), 90, "第60師の迫撃砲(古土里の西)", strength=0.4),
    cn("cn-80-art", "kp-art-bn-1950", near("inlet", 5.5, 2.0), 240, "第80師の迫撃砲(湖の東)", strength=0.4),
]
units += CN

reinforcements = [
    # 志願軍:第27軍の第81師団が湖の東へ(TODO(要裏取り):着いた時刻)
    reinforcement("cn-81-241", "cn", "cn-inf-regt-1950", EDGES["ne_cn"], 200, D.turn(2, 17), "第241団(第81師)", training="regular", **CN_COLD),
    reinforcement("cn-81-242", "cn", "cn-inf-regt-1950", EDGES["ne_cn"], 200, D.turn(2, 18), "第242団(第81師)", training="regular", **CN_COLD),
    reinforcement("cn-81-243", "cn", "cn-inf-regt-1950", EDGES["n_cn"], 180, D.turn(2, 19), "第243団(第81師)", training="regular", **CN_COLD),
    # 国連:ドライスデール任務部隊(英第41コマンドー・第1海兵連隊G中隊・第31歩兵連隊B中隊)が29日に古土里から下碣隅里へ
    reinforcement("un-41cdo", "un", "usmc-bn-1950", EDGES["s_un"], 0, D.turn(2, 9), "ドライスデール任務部隊(英第41コマンドーと海兵・陸軍の中隊)", training="veteran", strength=0.6, **UN_COLD),
    reinforcement("un-hag-tk", "un", "us-tank-bn-1950-m26", EDGES["s_un"], 0, D.turn(2, 10), "第1戦車大隊の中隊(ドライスデール任務部隊に付く)", training="regular", strength=0.3, **UN_COLD),
]

objectives = [
    objective("hagaru", "下碣隅里", P["hagaru"], 3, "un", 900),
    objective("yudamni", "柳潭里", P["yudamni"], 2, "un", 900),
    objective("kotori", "古土里", P["kotori"], 2, "un", 800),
    objective("toktong", "徳洞峠", P["toktong"], 1, "un", 600),
    objective("inlet", "新興里の入り江", P["inlet"], 1, "un", 700),
    objective("funchilin", "黄草嶺", P["funchilin"], 1, "un", 600),
]
HOLDS = [hold(o["id"], o["weight"]) for o in objectives]
UN_INTACT = L([("id", "un-intact"), ("type", "ownLoss"), ("max", 0.35), ("points", 1)])
victory = L(
    [
        ("un", side_victory(HOLDS + [UN_INTACT, enemy_loss(2, 0.35, "cn-loss")], (9, ["hold:hagaru", "hold:kotori", "hold:toktong", "un-intact"]), (5, ["hold:hagaru", "un-intact"]))),
        ("cn", side_victory(HOLDS + [enemy_loss(3, 0.35, "un-loss")], (7, ["hold:hagaru", "un-loss"]), (4, []), urgency=1.0)),
    ]
)

COMMANDS = [
    ("un-5m", "un", "第5海兵連隊と柳潭里の砲兵", ["un-5mr", "un-11y"]),
    ("un-7m", "un", "第7海兵連隊(柳潭里と徳洞峠)", ["un-7mr"]),
    ("un-1m", "un", "第1海兵連隊と下碣隅里・古土里の部隊", ["un-1mr", "un-hag"]),
    ("un-rct31", "un", "第31連隊戦闘団(湖の東)", ["un-rct31-f"]),
    ("cn-79", "cn", "第79師(柳潭里の北)と第20軍の砲兵", ["cn-79d", "cn-20a-sup"]),
    ("cn-89", "cn", "第89師・第59師(柳潭里の南と徳洞峠)", ["cn-89d", "cn-59d"]),
    ("cn-58", "cn", "第58師・第60師(下碣隅里と古土里)", ["cn-58d", "cn-60d"]),
    ("cn-80", "cn", "第80師・第81師(湖の東)と第27軍の砲兵", ["cn-80d", "cn-81d", "cn-27a-sup"]),
]
FORMATIONS = [
    ("un-x", "米第10軍団(アーモンド)", "un", None, []),
    ("un-1md", "第1海兵師団(スミス)", "un", "un-x", []),
    ("un-5mr", "第5海兵連隊(マレー)", "un", "un-1md", ["un-5m-1", "un-5m-2", "un-5m-3"]),
    ("un-11y", "第11海兵連隊の柳潭里の砲兵", "un", "un-1md", ["un-11m-y"]),
    ("un-7mr", "第7海兵連隊(リッツェンバーグ)", "un", "un-1md", ["un-7m-1", "un-7m-2", "un-7m-3", "un-7m-f"]),
    ("un-1mr", "第1海兵連隊(プラー)", "un", "un-1md", ["un-1m-1", "un-1m-2", "un-1m-3", "un-kot-tk", "un-11m-k", "un-kot-hq"]),
    ("un-hag", "下碣隅里の師団の部隊とドライスデール任務部隊", "un", "un-1md", ["un-hag-eng", "un-hag-army", "un-hag-tk0", "un-11m-h", "un-41cdo", "un-hag-tk"]),
    ("un-rct31-f", "第31連隊戦闘団(マクリーン。27日の夜からフェイス)", "un", "un-x", ["un-31-3", "un-32-1", "un-57fa", "un-31-tk", "un-31-aa", "un-31-2"]),
    ("cn-9ag", "志願軍第9兵団(宋時輪)", "cn", None, []),
    ("cn-20a", "第20軍", "cn", "cn-9ag", []),
    ("cn-27a", "第27軍", "cn", "cn-9ag", []),
    ("cn-79d", "第79師", "cn", "cn-27a", ["cn-79-235", "cn-79-236", "cn-79-237"]),
    ("cn-89d", "第89師", "cn", "cn-20a", ["cn-89-265", "cn-89-266", "cn-89-267"]),
    ("cn-59d", "第59師", "cn", "cn-20a", ["cn-59-175", "cn-59-176", "cn-59-177"]),
    ("cn-58d", "第58師", "cn", "cn-20a", ["cn-58-172", "cn-58-173", "cn-58-174", "cn-58-art"]),
    ("cn-60d", "第60師", "cn", "cn-20a", ["cn-60-178", "cn-60-179", "cn-60-180", "cn-60-art"]),
    ("cn-80d", "第80師", "cn", "cn-27a", ["cn-80-238", "cn-80-239", "cn-80-240", "cn-80-art"]),
    ("cn-81d", "第81師", "cn", "cn-27a", ["cn-81-241", "cn-81-242", "cn-81-243"]),
    ("cn-20a-sup", "第20軍の砲兵", "cn", "cn-20a", ["cn-20a-art"]),
    ("cn-27a-sup", "第27軍の砲兵", "cn", "cn-27a", ["cn-27a-art"]),
]

# 大隊・連隊を駒にしたので、師団直轄の部隊は足さない(海兵師団の工兵・戦車は駒にした分だけ)
__import__("divisional_troops").SKIP["chosin-1950-11-27"] = {"第1海兵師団", "第7歩兵師団", "第79師", "第89師", "第59師", "第58師", "第60師", "第80師", "第81師"}

scenario = write_scenario(
    OUT,
    sid="chosin-1950-11-27",
    name="長津湖の戦い 1950年11月27〜29日(4人用・大地図 v0・概略図)",
    description=(
        "零下20度の夜、志願軍第9兵団が長津湖のまわりに散った米第10軍団を一斉に襲う。湖の西の柳潭里の2つの海兵連隊、"
        "道の要の徳洞峠と下碣隅里・古土里、湖の東の第31連隊戦闘団。国連軍は囲まれた部隊を持ちこたえさせ、滑走路のある下碣隅里を守れるか。"
        "52×60km、1時間ごとの3日(夜は暗い時間)。両軍とも4つの指揮区分で、4人(2対2)・4人で AI と・2人で始めて残りは味方の AI でも遊べる。"
    ),
    notes=(
        "4人用・大地図 v0(ユーザー判断 2026-12)。地名・湖の位置と形は概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り)。"
        "寒さは両軍の始めの疲労で、志願軍の弾薬の乏しさは始めの弾薬で表す。湖は凍っていても渡れない大河とする。国連軍の勝ちは自軍の損耗35%以下も要る。"
        "勝利条件・指揮ポイント・補給量・航空は仮置き。根拠は docs/research/chosin-1950-11.md。作り直しは tools/scenarios/build_chosin_1950_11_27.py。"
    ),
    packs=PACKS,
    sides=[("un", "国連軍", "us"), ("cn", "志願軍", "cn")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("un", 26), ("cn", 28)]),
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.05), ("minHoursBetweenChanges", 3), ("improveChance", 0.5), ("allowed", ["clear", "overcast", "snow"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[
        depot("un-south", "un", "s_un", 600, 200, 200, 60),
        depot("un-hagaru", "un", "hagaru", 300, 60, 100, 20),
        depot("cn-north", "cn", "n_cn", 300, 10, 80, 4),
        depot("cn-ne", "cn", "ne_cn", 200, 10, 60, 4),
    ],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "un",
        "limited",
        "27日の夜からの攻撃で柳潭里の2つの海兵連隊は囲まれたが陣地を守り、徳洞峠のF中隊も5晩持ちこたえた。下碣隅里は28日の夜に東の高地を一時失ったが保ち、"
        "29日にドライスデール任務部隊が大きな損害を出しながら着いた。湖の東の第31連隊戦闘団は囲まれ、12月1日に脱出を試みて壊滅した。"
        "志願軍も寒さと空襲で大きな損害を出し、12月の興南への撤退を止められなかった。",
    ),
)
del scenario["rules"]["night"]
scenario["rules"]["darkTurns"] = DARK

# 航空司令部(盤の外)。海兵隊の近接航空支援(コルセア)と海軍の空母の機(TODO(要裏取り):機数・出撃数。出典候補 Montross 3巻)
add_air_forces(
    scenario,
    [
        (
            "un-1maw", "un", "第1海兵航空団と第77任務部隊の空母の機", 120000,
            [("fb", "F4U コルセア(近接航空支援)", "gen_air_fighter_bomber", 72), ("rc", "偵察機", "gen_air_recon", 4)],
            (0.2, 0.4),
            "機数は仮置き。TODO(要裏取り)",
        ),
    ],
)
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 国連 {count(scenario['units'], scenario['rules']['reinforcements'], 'un')}・志願 {count(scenario['units'], scenario['rules']['reinforcements'], 'cn')})")
