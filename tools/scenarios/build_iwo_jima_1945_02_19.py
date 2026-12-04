#!/usr/bin/env python3
"""
硫黄島の戦い 全島 1945年2月19〜23日 のシナリオファイル(4人用 v0・概略図)を作る。

    python3 tools/scenarios/build_iwo_jima_1945_02_19.py

出力: data/scenarios/iwo-jima-1945-02-19.json

ユーザー判断(2026-12):硫黄島の全域を4人用に。期間は上陸〜D+4(5日)、部隊は大隊、地図は 100m のセル。
米第5水陸両用軍団(第4・第5海兵師団、D+2 から第3海兵師団)が南東の海岸に上陸し、摺鉢山を孤立させて登り、第1飛行場を取って、
栗林中将の第109師団が坑道でつないだ元山の台地(第2飛行場・元山村・382高地)へ向かう。

根拠と残りの裏取りは docs/research/iwo-jima-1945-02.md(摺鉢山の周りは docs/research/iwo-suribachi-1945-02.md で確かめたもの)。
島の形・海岸・飛行場・陣地の帯の位置は記憶の緯度経度の概略、日本軍の大隊の受け持ちの地区と人数、海兵の連隊ごとの上陸時刻の多くは
TODO(要裏取り)(出典候補 Bartley『Iwo Jima: Amphibious Epic』、Garand & Strobridge『Western Pacific Operations』第VI部、
Alexander『Closing In』、Hyperwar の日本軍の戦闘序列 https://ibiblio.org/hyperwar/PTO/Iwo/IJcmd.html、『戦史叢書 中部太平洋陸軍作戦(2)』)。
上陸の流れは表さず、第1波の8個大隊が海岸に着いた 09:00 から始める(摺鉢山のシナリオと同じ)。
"""

import json
import math
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, hold, loss_ratio, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402
from build_slim_river_1942_01_07 import PACKS_PACIFIC  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/iwo-jima-1945-02-19.json"

# 8.8km × 8.6km(100m のセル 88 × 86)。島(約21km²)と周りの海
S = Sketch(origin=(24.7765, 141.3165), cols=88, rows=86, cell=100)

# 島の形(概略。摺鉢山の南から時計回り:南東の上陸海岸 → 東の岸 → 北の端 → 西の岸 → 島の首の西)
ISLAND = [
    (24.7445, 141.2880), (24.7475, 141.2935), (24.7535, 141.2962), (24.7560, 141.2985), (24.7590, 141.3010), (24.7615, 141.3035),
    (24.7645, 141.3080), (24.7670, 141.3120), (24.7700, 141.3165), (24.7730, 141.3215), (24.7760, 141.3265), (24.7790, 141.3320),
    (24.7830, 141.3390), (24.7900, 141.3460), (24.7970, 141.3500), (24.8030, 141.3470), (24.8070, 141.3380), (24.8090, 141.3280),
    (24.8080, 141.3170), (24.8040, 141.3080), (24.7970, 141.3010), (24.7880, 141.2960), (24.7790, 141.2935), (24.7700, 141.2915),
    (24.7620, 141.2910), (24.7570, 141.2905), (24.7520, 141.2830), (24.7475, 141.2835),
]


def inside(lat, lon, poly=ISLAND):
    n, c = len(poly), False
    for i in range(n):
        (y1, x1), (y2, x2) = poly[i], poly[(i + 1) % n]
        if (y1 > lat) != (y2 > lat) and lon < x1 + (lat - y1) * (x2 - x1) / (y2 - y1):
            c = not c
    return c


def latlon(c, r):
    x, y = c * S.cell + S.cell / 2, r * S.cell + S.cell / 2
    return S.origin[0] + (y - S.height / 2) / 110574.0, S.origin[1] + (x - S.width / 2) / S.m_per_deg_lon


def setc(c, r, ch):
    S.grid[S.rows - 1 - r][c] = ch


def getc(c, r):
    return S.grid[S.rows - 1 - r][c]


S.terrain("S", "sea")
S.terrain("V", "volcanic_sand")  # 海岸の段丘の火山砂(戦車が埋まる)
S.terrain("H", "hill")
S.terrain("Z", "fortified_slope")  # 元山の台地の陣地の斜面
S.terrain("W", "trench")  # 第2飛行場の前の陣地の帯(塹壕線。陣地4)
S.terrain("F", "cave")  # 坑道陣地(陣地5):摺鉢山と北部の洞窟の帯

for r in range(S.rows):
    for c in range(S.cols):
        lat, lon = latlon(c, r)
        setc(c, r, "." if inside(lat, lon) else "S")


def land(lat, lon):
    """島の中のいちばん近いセル(概略の位置が海に落ちたときに寄せる)"""
    p = S.at(lat, lon)
    best = None
    for r in range(S.rows):
        for c in range(S.cols):
            if getc(c, r) == "S":
                continue
            q = (c * S.cell + S.cell // 2, r * S.cell + S.cell // 2)
            d = math.hypot(q[0] - p[0], q[1] - p[1])
            if best is None or d < best[0]:
                best = (d, q)
    return best[1]


# 地名(概略。摺鉢山・島の首・海岸・第1飛行場は摺鉢山のシナリオと同じ値。ほかは記憶の概略 TODO(要裏取り))
PLACES = L(
    [
        ("summit", ("摺鉢山の山頂", 24.7503, 141.2889)),
        ("base_n", ("摺鉢山の北のふもと", 24.7540, 141.2905)),
        ("neck_w", ("島の首(西海岸)", 24.7570, 141.2930)),
        ("green", ("グリーン・ビーチ", 24.7555, 141.2965)),
        ("red1", ("レッド1", 24.7590, 141.2995)),
        ("red2", ("レッド2", 24.7615, 141.3020)),
        ("yellow1", ("イエロー1", 24.7640, 141.3065)),
        ("yellow2", ("イエロー2", 24.7665, 141.3105)),
        ("blue1", ("ブルー1", 24.7695, 141.3150)),
        ("boat_basin", ("東波止場(イースト・ボート・ベイスン)", 24.7740, 141.3230)),
        ("quarry", ("石切り場(ブルー1の北の崖)", 24.7765, 141.3225)),
        ("airfield1", ("第1飛行場(千鳥飛行場)", 24.7628, 141.3036)),
        ("airfield2", ("第2飛行場(元山飛行場)", 24.7810, 141.3180)),
        ("motoyama", ("元山村", 24.7890, 141.3230)),
        ("hill382", ("382高地", 24.7880, 141.3340)),
        ("minami", ("南村", 24.7830, 141.3410)),
        ("hill362a", ("362A高地", 24.7950, 141.3080)),
        ("airfield3", ("第3飛行場(建設中)", 24.7980, 141.3260)),
        ("higashi", ("東村", 24.7960, 141.3420)),
        ("kitano", ("北ノ鼻(北の端)", 24.8060, 141.3240)),
    ]
)
P = {k: land(v[1], v[2]) for k, v in PLACES.items()}


def dist(p, q):
    return math.hypot(p[0] - q[0], p[1] - q[1])


# 地形(概略):海岸の火山砂の段丘、摺鉢山の坑道陣地、元山の台地(高地)と陣地の帯
BEACHES = ["green", "red1", "red2", "yellow1", "yellow2", "blue1"]
for r in range(S.rows):
    for c in range(S.cols):
        if getc(c, r) == "S":
            continue
        q = (c * S.cell + S.cell // 2, r * S.cell + S.cell // 2)
        lat, lon = latlon(c, r)
        near_sea = any(0 <= c + dc < S.cols and 0 <= r + dr < S.rows and getc(c + dc, r + dr) == "S" for dc in (-3, 0, 3) for dr in (-3, 0, 3))
        if min(dist(q, P[b]) for b in BEACHES) <= 600 and near_sea:
            setc(c, r, "V")
        if dist(q, P["summit"]) <= 650:
            setc(c, r, "F")
        # 元山の台地:第2飛行場の北(北緯 24.783 より北)は高地、陣地の帯は坑道陣地と陣地の斜面
        if lat >= 24.7830 and getc(c, r) == ".":
            setc(c, r, "H")
        if any(dist(q, P[k]) <= rad for k, rad in (("hill382", 450), ("hill362a", 400), ("motoyama", 300), ("minami", 300))):
            setc(c, r, "F")
        elif lat >= 24.7830 and lat <= 24.7920 and getc(c, r) == "H":
            setc(c, r, "Z")
        # 第2飛行場の南の陣地の帯(塹壕線)
        if 24.7735 <= lat <= 24.7765 and lon < 141.3200 and getc(c, r) == ".":
            setc(c, r, "W")
        # 石切り場の崖
        if dist(q, P["quarry"]) <= 250 and getc(c, r) not in ("S",):
            setc(c, r, "F")
# 飛行場は平地のまま(滑走路)
for k, rad in (("airfield1", 400), ("airfield2", 450), ("airfield3", 350)):
    for r in range(S.rows):
        for c in range(S.cols):
            q = (c * S.cell + S.cell // 2, r * S.cell + S.cell // 2)
            if dist(q, P[k]) <= rad and getc(c, r) not in ("S", "F"):
                setc(c, r, ".")

for k in P:
    S.node(k, P[k])
for a, b in [
    ("summit", "base_n"), ("base_n", "neck_w"), ("base_n", "green"), ("green", "red1"), ("red1", "red2"), ("red2", "yellow1"),
    ("yellow1", "yellow2"), ("yellow2", "blue1"), ("blue1", "boat_basin"), ("boat_basin", "quarry"), ("neck_w", "airfield1"),
    ("red2", "airfield1"), ("yellow1", "airfield1"), ("airfield1", "airfield2"), ("yellow2", "airfield2"), ("quarry", "airfield2"),
    ("quarry", "minami"), ("airfield2", "motoyama"), ("motoyama", "hill382"), ("hill382", "minami"), ("minami", "higashi"),
    ("motoyama", "airfield3"), ("airfield3", "higashi"), ("airfield3", "kitano"), ("airfield2", "hill362a"), ("hill362a", "kitano"),
    ("hill382", "airfield3"),
]:
    S.road(a, b, 50)

# 時間:19日 09:00(H時)〜23日 19:00。昼は 07:00〜19:00 の12ターン、夜は12時間を1ターン(日の出・日の入りは TODO(要裏取り))
D = Days("1945-02-19", 9, 7, 19, 5)



# 海兵は古参を既定に(第4海兵師団はサイパン・テニアン、第5海兵師団は元パラマリン・レイダーが多い。仮置き。
# 標準では AI 同士で日本の限定的2・引き分け1、米は摺鉢山を一度も取れなかった)
def usmc(uid, p, facing, name, training="veteran", **extra):
    return unit(uid, "us", "usmc_infantry_battalion_1944", p, facing, training=training, name=name, **extra)


def usmc_r(uid, p, facing, turn, name, training="veteran", **extra):
    return reinforcement(uid, "us", "usmc_infantry_battalion_1944", p, facing, turn, name, formation="deployed", training=training, **extra)


units = [
    # ======== 米 第5海兵師団:第1波(グリーン=第28海兵連隊、レッド=第27海兵連隊) ========
    usmc("us-1-28", S.offset(P["green"], -200, 100), 270, "第28海兵連隊 第1大隊", "veteran"),
    usmc("us-2-28", S.offset(P["green"], 0, -200), 225, "第28海兵連隊 第2大隊", "veteran"),
    usmc("us-2-27", P["red1"], 300, "第27海兵連隊 第2大隊"),
    usmc("us-1-27", P["red2"], 330, "第27海兵連隊 第1大隊"),
    # ======== 米 第4海兵師団:第1波(イエロー=第23海兵連隊、ブルー1=第25海兵連隊)。TODO(要裏取り):大隊ごとの海岸 ========
    usmc("us-1-23", P["yellow1"], 330, "第23海兵連隊 第1大隊"),
    usmc("us-2-23", P["yellow2"], 330, "第23海兵連隊 第2大隊"),
    usmc("us-1-25", P["blue1"], 330, "第25海兵連隊 第1大隊"),
    usmc("us-3-25", S.offset(P["blue1"], 150, 150), 0, "第25海兵連隊 第3大隊(石切り場へ)"),
]

JP = [
    # ======== 日本 摺鉢山地区隊(厚地大佐):独立歩兵第312大隊・海軍部隊・独立速射砲第10大隊・砲台(摺鉢山のシナリオと同じ) ========
    unit("jp-312", "jp", "jp_infantry_battalion_1944", P["base_n"], 0, stance="defense", name="独立歩兵第312大隊"),
    unit("jp-suri-navy", "jp", "jp_infantry_battalion_1944", S.offset(P["summit"], 0, 200), 0, strength=0.6, stance="defense", training="green", name="摺鉢山の海軍部隊"),
    unit("jp-10at", "jp", "jp_antitank_battalion_1944", S.offset(P["base_n"], 200, -150), 45, name="独立速射砲第10大隊"),
    unit("jp-suri-guns", "jp", "artillery_battalion", P["summit"], 45, strength=0.4, name="摺鉢山の砲台(艦砲射撃の後の残り)"),
    # ======== 日本 混成第2旅団(千田少将):独立歩兵第309〜311大隊ほか。南の飛行場の周り〜東の岸(第4海兵師団の正面)。受け持ちは TODO(要裏取り) ========
    unit("jp-309", "jp", "jp_infantry_battalion_1944", S.offset(P["airfield1"], 300, 300), 135, stance="defense", name="独立歩兵第309大隊"),
    unit("jp-310", "jp", "jp_infantry_battalion_1944", S.offset(P["quarry"], -100, 200), 150, stance="defense", name="独立歩兵第310大隊"),
    unit("jp-311", "jp", "jp_infantry_battalion_1944", S.offset(P["minami"], -100, -100), 180, stance="defense", name="独立歩兵第311大隊"),
    unit("jp-2mb-arty", "jp", "artillery_battalion", S.offset(P["hill382"], 0, 300), 200, name="混成第2旅団砲兵"),
    unit("jp-2mb-at", "jp", "jp_antitank_battalion_1944", S.offset(P["airfield2"], 400, -300), 150, name="独立速射砲大隊(東)"),
    unit("jp-2mb-mortar", "jp", "artillery_battalion", S.offset(P["minami"], 300, 300), 200, strength=0.6, name="迫撃砲大隊(東)"),
    # ======== 日本 歩兵第145連隊(池田大佐、約2,700名):第2飛行場の西〜元山の台地の西。受け持ちは TODO(要裏取り) ========
    unit("jp-1-145", "jp", "jp_infantry_battalion_1944", S.offset(P["airfield2"], -400, -500), 180, stance="defense", name="歩兵第145連隊 第1大隊"),
    unit("jp-2-145", "jp", "jp_infantry_battalion_1944", S.offset(P["airfield2"], 200, -400), 180, stance="defense", name="歩兵第145連隊 第2大隊"),
    unit("jp-3-145", "jp", "jp_infantry_battalion_1944", S.offset(P["hill362a"], 0, -200), 180, stance="defense", name="歩兵第145連隊 第3大隊"),
    unit("jp-145-guns", "jp", "jp_antitank_battalion_1944", S.offset(P["airfield2"], -200, 200), 180, name="歩兵第145連隊の連隊砲・速射砲"),
    unit("jp-26tk", "jp", "jp_tank_regiment_chiha", S.offset(P["motoyama"], -300, 300), 180, strength=0.5, name="戦車第26連隊(西中佐)"),
    # ======== 日本 師団の直轄と海軍(栗林中将・市丸少将):砲兵・迫撃砲・噴進砲・海軍の陸戦隊。北部の洞窟 ========
    unit("jp-109-arty", "jp", "artillery_battalion", S.offset(P["motoyama"], 0, 300), 180, name="第109師団砲兵"),
    unit("jp-109-mortar", "jp", "artillery_battalion", S.offset(P["hill382"], -300, 400), 200, strength=0.7, name="迫撃砲大隊(師団直轄)"),
    unit("jp-navy-a", "jp", "jp_infantry_battalion_1944", S.offset(P["airfield3"], 200, 300), 180, training="green", strength=0.8, name="海軍 南方空・警備隊(元山)"),
    unit("jp-navy-b", "jp", "jp_infantry_battalion_1944", S.offset(P["kitano"], 0, -300), 180, training="green", strength=0.8, name="海軍 陸戦隊(北部)"),
    unit("jp-109-at", "jp", "jp_antitank_battalion_1944", S.offset(P["airfield3"], 300, -200), 180, name="独立速射砲大隊(師団直轄)"),
    unit("jp-109-rocket", "jp", "artillery_battalion", S.offset(P["airfield3"], -200, 0), 180, strength=0.5, name="噴進砲中隊"),
    unit("jp-navy-guns", "jp", "artillery_battalion", S.offset(P["higashi"], 0, -200), 200, strength=0.5, name="海軍の砲台(東)"),
]
# 日本の砲兵・迫撃砲は最初の値(師団・旅団砲兵1・迫撃砲0.6〜0.7・噴進砲0.5・海軍砲台0.5・摺鉢山の砲台0.4。数は TODO(要裏取り))。
# 前は砲撃の弾が撃ち放題だった(1回の砲撃が1時間の連続射撃で、補給がターンごとに満タンに戻した)ため、米の損耗が64〜84%になり、
# 砲兵の戦力を0.25〜0.7に下げて隠していた。砲弾を弾薬と分け、段列の速さと集積所の1日の量で縛った(ユーザー判断 2026-12)ので戻した。
# 日本の集積所は始めの在庫だけ(孤立した島。後方から入る量は0)
# 弾の少なさ(ユーザー判断 2026-12):守備隊に届いた弾薬は「1個師団の1回の会戦に足りる量」の6割で、栗林中将は砲・迫撃砲・噴進砲の弾を
# ため込めず撃つ量を絞った(NPS『Closing In』sec5、DTIC『Analysis of the Battle of Iwo Jima』。docs/research/artillery-supply-history.md)。
# 砲兵・迫撃砲の始めの砲弾を6割に、集積所の在庫を前の1割に。会戦分のトン数は TODO(要裏取り):出典候補『戦史叢書 中部太平洋陸軍作戦(2)』。
# 撃ち始めの効き(combat.openingFire)を入れた後、前の在庫(300・800・600t)と満タンの砲弾では米の損耗が60〜100%に戻った
for u in JP:
    if u["toe"] == "artillery_battalion":
        u["indirectAmmo"] = 0.6
for u in JP:
    # 坑道と陣地:築城の地形の上は5(坑道陣地)・4(塹壕線)まで、ほかは3(前もって築いた陣地。地形の上限で切られる)
    u["entrenchment"] = 5
units += JP

reinforcements = [
    # ---- 米 第5海兵師団の後続(TODO(要裏取り):時刻) ----
    usmc_r("us-3-28", P["green"], 270, D.turn(1, 11), "第28海兵連隊 第3大隊", "veteran"),
    usmc_r("us-3-27", P["red2"], 300, D.turn(1, 12), "第27海兵連隊 第3大隊"),
    reinforcement("us-5tk-a", "us", "usmc_tank_company_1944", P["red2"], 300, D.turn(1, 13), "第5戦車大隊(A・B中隊)", formation="deployed"),
    reinforcement("us-5tk-c", "us", "usmc_tank_company_1944", P["red1"], 270, D.turn(1, 13), "第5戦車大隊 C中隊", formation="deployed"),
    reinforcement("us-3-13", "us", "artillery_battalion", S.offset(P["red1"], -100, 150), 225, D.turn(1, 15), "第13海兵連隊 第3大隊(105mm)", formation="deployed"),
    reinforcement("us-2-13", "us", "usmc_pack_howitzer_battalion", S.offset(P["red2"], 0, 150), 300, D.turn(1, 16), "第13海兵連隊 第2大隊", formation="deployed"),
    usmc_r("us-1-26", P["red2"], 300, D.turn(1, 16), "第26海兵連隊 第1大隊"),
    usmc_r("us-2-26", P["red1"], 300, D.turn(1, 17), "第26海兵連隊 第2大隊"),
    usmc_r("us-3-26", P["red2"], 300, D.turn(2, 8), "第26海兵連隊 第3大隊"),
    # ---- 米 第4海兵師団の後続 ----
    usmc_r("us-3-23", P["yellow1"], 330, D.turn(1, 12), "第23海兵連隊 第3大隊"),
    usmc_r("us-2-25", P["blue1"], 330, D.turn(1, 12), "第25海兵連隊 第2大隊"),
    reinforcement("us-4tk-a", "us", "usmc_tank_company_1944", P["yellow1"], 330, D.turn(1, 13), "第4戦車大隊(A・B中隊)", formation="deployed"),
    reinforcement("us-4tk-c", "us", "usmc_tank_company_1944", P["yellow2"], 330, D.turn(1, 14), "第4戦車大隊 C中隊", formation="deployed"),
    usmc_r("us-1-24", P["yellow2"], 330, D.turn(1, 15), "第24海兵連隊 第1大隊"),
    usmc_r("us-2-24", P["yellow1"], 330, D.turn(1, 16), "第24海兵連隊 第2大隊"),
    usmc_r("us-3-24", P["blue1"], 330, D.turn(2, 8), "第24海兵連隊 第3大隊"),
    reinforcement("us-1-14", "us", "usmc_pack_howitzer_battalion", S.offset(P["yellow1"], -150, 100), 330, D.turn(1, 16), "第14海兵連隊 第1大隊", formation="deployed"),
    reinforcement("us-3-14", "us", "artillery_battalion", S.offset(P["yellow2"], -150, 100), 330, D.turn(2, 8), "第14海兵連隊 第3大隊(105mm)", formation="deployed"),
    # ---- 米 第3海兵師団(軍団の予備):第21海兵連隊は21日に上陸、22日に第4・第5海兵師団の間へ。第9海兵連隊は TODO(要裏取り) ----
    usmc_r("us-1-21", P["yellow1"], 330, D.turn(3, 14), "第21海兵連隊 第1大隊", "veteran"),
    usmc_r("us-2-21", P["yellow2"], 330, D.turn(3, 15), "第21海兵連隊 第2大隊", "veteran"),
    usmc_r("us-3-21", P["yellow1"], 330, D.turn(3, 16), "第21海兵連隊 第3大隊", "veteran"),
    reinforcement("us-3tk", "us", "usmc_tank_company_1944", P["red2"], 330, D.turn(4, 9), "第3戦車大隊の一部", formation="deployed"),
    usmc_r("us-1-9", P["yellow2"], 330, D.turn(5, 8), "第9海兵連隊 第1大隊", "veteran"),
    usmc_r("us-2-9", P["yellow1"], 330, D.turn(5, 9), "第9海兵連隊 第2大隊", "veteran"),
    reinforcement("us-corps-arty", "us", "artillery_battalion", S.offset(P["red2"], 100, 200), 330, D.turn(3, 10), "第5水陸両用軍団砲兵(155mm)", formation="deployed"),
]



def onto_land(u):
    """概略の位置が海に落ちた部隊を、いちばん近い陸のセルへ寄せる"""
    c, r = u["x"] // S.cell, u["y"] // S.cell
    if getc(c, r) == "S":
        best = min(
            ((math.hypot(cc - c, rr - r), cc, rr) for rr in range(S.rows) for cc in range(S.cols) if getc(cc, rr) != "S"),
        )
        u["x"], u["y"] = best[1] * S.cell + S.cell // 2, best[2] * S.cell + S.cell // 2


for u in units + reinforcements:
    onto_land(u)

objectives = [
    objective("summit", "摺鉢山の山頂", P["summit"], 3, "jp", 250),
    objective("neck", "島の首(西海岸)", P["neck_w"], 1, "jp", 300),
    objective("airfield1", "第1飛行場", P["airfield1"], 2, "jp", 500),
    objective("quarry", "石切り場", P["quarry"], 1, "jp", 300),
    objective("airfield2", "第2飛行場", P["airfield2"], 2, "jp", 500),
    objective("motoyama", "元山村", P["motoyama"], 2, "jp", 350),
    objective("hill382", "382高地", P["hill382"], 1, "jp", 350),
]
victory = L(
    [
        (
            "us",
            side_victory(
                [hold("summit", 3), hold("neck", 1), hold("airfield1", 3), hold("quarry", 1), hold("airfield2", 2), hold("motoyama", 2), hold("hill382", 1), enemy_loss(1, 0.4)],
                (10, ["hold:summit", "hold:airfield1", "hold:airfield2"]),
                # 限定的は D+1 までの上陸の目標(第1飛行場を取り、島の首を横断して摺鉢山を孤立させる)
                (5, ["hold:airfield1", "hold:neck"]),
                urgency=1.0,
            ),
        ),
        (
            "jp",
            side_victory(
                # 栗林中将の方針は水際で退けることでなく、台地で米軍を消耗させること
                [hold("summit", 2), hold("airfield1", 1), hold("quarry", 1), hold("airfield2", 2), hold("motoyama", 2), hold("hill382", 2), loss_ratio(3)],
                (9, ["hold:summit", "hold:airfield1"]),
                # 限定的は摺鉢山を守り、米により大きな出血を強いる(損耗比)。最初は「摺鉢山と第2飛行場」だったが、
                # AI 同士でいつも満たし(坑道陣地の山はこの仕組みでは落ちにくい。摺鉢山のシナリオと同じ傾向)、日本寄り・引き分けばかりになった
                (5, ["hold:summit", "loss-ratio"]),
            ),
        ),
    ]
)

COMMANDS = [
    ("us-28", "us", "第28海兵連隊と第13海兵連隊(摺鉢山)", ["us-28mar", "us-13mar"]),
    ("us-5md", "us", "第5海兵師団(第27・第26海兵連隊・第5戦車大隊。西の岸)", ["us-27mar", "us-26mar", "us-5tk"]),
    ("us-4md", "us", "第4海兵師団(第23・第25・第24海兵連隊。飛行場と東の岸)", ["us-4mardiv"]),
    ("us-3md", "us", "第3海兵師団と軍団砲兵(予備)", ["us-3mardiv", "us-corps"]),
    ("jp-suri", "jp", "摺鉢山地区隊(厚地大佐)", ["jp-suri"]),
    ("jp-2mb", "jp", "混成第2旅団(千田少将。南と東)", ["jp-2mb"]),
    ("jp-145", "jp", "歩兵第145連隊と戦車第26連隊(第2飛行場の西)", ["jp-145", "jp-26tk"]),
    ("jp-109", "jp", "師団の直轄と海軍(北部の洞窟)", ["jp-109hq", "jp-navy"]),
]

FORMATIONS = [
    ("us-vac", "第5水陸両用軍団", "us", None, []),
    ("us-5mardiv", "第5海兵師団", "us", "us-vac", []),
    ("us-28mar", "第28海兵連隊", "us", "us-5mardiv", ["us-1-28", "us-2-28", "us-3-28"]),
    ("us-13mar", "第13海兵連隊", "us", "us-5mardiv", ["us-3-13", "us-2-13"]),
    ("us-27mar", "第27海兵連隊", "us", "us-5mardiv", ["us-1-27", "us-2-27", "us-3-27"]),
    ("us-26mar", "第26海兵連隊", "us", "us-5mardiv", ["us-1-26", "us-2-26", "us-3-26"]),
    ("us-5tk", "第5戦車大隊", "us", "us-5mardiv", ["us-5tk-a", "us-5tk-c"]),
    ("us-4mardiv", "第4海兵師団", "us", "us-vac", []),
    ("us-23mar", "第23海兵連隊", "us", "us-4mardiv", ["us-1-23", "us-2-23", "us-3-23"]),
    ("us-25mar", "第25海兵連隊", "us", "us-4mardiv", ["us-1-25", "us-2-25", "us-3-25"]),
    ("us-24mar", "第24海兵連隊", "us", "us-4mardiv", ["us-1-24", "us-2-24", "us-3-24"]),
    ("us-4div-sup", "第4戦車大隊・第14海兵連隊", "us", "us-4mardiv", ["us-4tk-a", "us-4tk-c", "us-1-14", "us-3-14"]),
    ("us-3mardiv", "第3海兵師団", "us", "us-vac", ["us-1-21", "us-2-21", "us-3-21", "us-3tk", "us-1-9", "us-2-9"]),
    ("us-corps", "軍団砲兵", "us", "us-vac", ["us-corps-arty"]),
    ("jp-109div", "第109師団(小笠原兵団)", "jp", None, []),
    ("jp-suri", "摺鉢山地区隊", "jp", "jp-109div", ["jp-312", "jp-suri-navy", "jp-10at", "jp-suri-guns"]),
    ("jp-2mb", "混成第2旅団", "jp", "jp-109div", ["jp-309", "jp-310", "jp-311", "jp-2mb-arty", "jp-2mb-at", "jp-2mb-mortar"]),
    ("jp-145", "歩兵第145連隊", "jp", "jp-109div", ["jp-1-145", "jp-2-145", "jp-3-145", "jp-145-guns"]),
    ("jp-26tk", "戦車第26連隊", "jp", "jp-109div", ["jp-26tk"]),
    ("jp-109hq", "師団の直轄", "jp", "jp-109div", ["jp-109-arty", "jp-109-mortar", "jp-109-at", "jp-109-rocket"]),
    ("jp-navy", "海軍部隊(市丸少将)", "jp", "jp-109div", ["jp-navy-a", "jp-navy-b", "jp-navy-guns"]),
]

scenario = write_scenario(
    OUT,
    sid="iwo-jima-1945-02-19",
    name="硫黄島の戦い 全島 1945年2月19〜23日(4人用 v0・概略図)",
    description=(
        "第4・第5海兵師団が南東の海岸に上陸し、摺鉢山を孤立させて登り、第1飛行場を取って、元山の台地へ向かう。"
        "栗林中将の第109師団は水際で戦わず、坑道でつないだ摺鉢山と北部の台地の陣地で待つ。海岸の火山砂で戦車は埋まる。"
        "8.8×8.6kmの島に両軍あわせて約55の大隊。両軍とも4つの指揮区分に分けてあり、4人までで遊べる。"
        "史実では19日の夜までに島の首を横断し、20日に第1飛行場を取り、23日10:20に摺鉢山の山頂に星条旗が立った。第2飛行場の前の陣地の帯は24日以降まで持ちこたえた。"
    ),
    notes=(
        "4人用 v0(ユーザー判断)。島の形・海岸・飛行場・陣地の帯は概略、日本軍の大隊の受け持ちの地区と人数・海兵の連隊ごとの上陸時刻の多くは TODO(要裏取り)。"
        "上陸の流れは表さず、第1波が海岸に着いた 09:00 から始める。日本軍は投降しない。勝利条件・指揮ポイント・補給量・航空・艦砲は仮置き。"
        "根拠は docs/research/iwo-jima-1945-02.md。作り直しは tools/scenarios/build_iwo_jima_1945_02_19.py。"
    ),
    packs=PACKS_PACIFIC,
    sides=[("us", "米軍(第5水陸両用軍団)", "us"), ("jp", "日本軍(第109師団)", "jp")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("us", 20), ("jp", 14)]),
    # 19日:晴れ。20日:冷たい雨。21日:強い風(曇り)。22日:強い雨(摺鉢山のシナリオの根拠)。23日は TODO(要裏取り)
    weather=L(
        [
            ("initial", "clear"), ("changeChancePerHour", 0.0), ("minHoursBetweenChanges", 3), ("improveChance", 0.5),
            ("schedule", [L([("turn", D.turn(2, 7)), ("weather", "rain")]), L([("turn", D.turn(3, 7)), ("weather", "overcast")]), L([("turn", D.turn(4, 7)), ("weather", "rain")])]),
        ]
    ),
    units=units,
    reinforcements=reinforcements,
    depots=[
        # 米の海岸の集積所:船から毎日揚がる(1日の量は仮置き。TODO(要裏取り):出典候補 Bartley『Iwo Jima: Amphibious Epic』の揚陸の記録、
        # 米海軍『Amphibious Operations: Capture of Iwo Jima』)
        # 1日の量の目安(docs/research/supply-redesign.md の 2.3):盤上の米の砲兵の砲弾を1門1日65発(米の105mm の推奨の割り当て)
        # = 砲弾の携行の量の0.65倍 ≈ 60t と、歩兵・戦車の激しい日の弾薬(携行の量の約1/3)≈ 190t。2つの海岸で約250t → 1つ150t。
        # 前の600t ずつは、この盤の部隊の数に比べて4倍ほど多かった
        depot("us-beach-red", "us", "red2", 1500, 300, 150, 60),
        depot("us-beach-yellow", "us", "yellow1", 1500, 300, 150, 60),
        # 洞窟の備蓄(量は仮置き。弾の少なさで前の1割に=上の JP の説明)
        depot("jp-suribachi", "jp", "summit", 30, 20),
        depot("jp-motoyama", "jp", "motoyama", 80, 60),
        depot("jp-kitano", "jp", "kitano", 60, 40),
    ],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "us",
        "limited",
        "19日の夜までに島の首を横断して摺鉢山を孤立させ、20日に第1飛行場を取り、23日10:20に摺鉢山の山頂に星条旗が立った。"
        "第2飛行場の前の陣地の帯は持ちこたえ、元山の台地の戦いは3月まで続いた。",
    ),
    extra_rules={
        # 艦砲射撃:毎朝の攻撃の前に艦砲と軍団砲兵の準備射撃(摺鉢山のシナリオと同じ。回数は全島に広げた仮置き。16回も試したが、勝利の段階を直した後は米に寄りすぎた)
        "naval": L([("us", L([("gunfire", L([("missionsPerDay", 10), ("weapon", "naval_gun"), ("count", 12), ("rangeFromSeaM", 8000)]))]))]),
        # 日本軍は投降しない(摺鉢山のシナリオと同じ)
        "noSurrender": ["jp"],
    },
)

# 航空司令部(盤の外)。摺鉢山のシナリオと同じ機数で、地図が島の全体なので回ってくる割合を 0.6〜0.9 に(仮置き。20日は島の全体で545回出撃)
add_air_forces(
    scenario,
    [
        (
            "us-tg522", "us", "護衛空母群と第58任務部隊(近接航空支援)", 80000,
            [("fb", "戦闘爆撃機(F6F・FM-2・F4U)", "gen_air_fighter_bomber", 240), ("vt", "雷撃機(TBM。爆弾・ロケット)", "gen_air_attack", 120)],
            (0.6, 0.9),
            "20日の545回出撃からの仮置き。内訳・距離は TODO(要裏取り)。docs/research/iwo-suribachi-1945-02.md",
        ),
    ],
)
# 史実の指揮官(確かめた人だけ。tools/scenarios/historical_commanders.py)
__import__("historical_commanders").apply(scenario)
# 既定の編制表を国ごとの実数の編制表に(汎用は編成の選択へ。tools/scenarios/national_toes.py)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 米 {count(units, reinforcements, 'us')}・日 {count(units, reinforcements, 'jp')})")
    if "--map" in sys.argv:
        for row in S.grid:
            print("".join(row))
