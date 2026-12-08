#!/usr/bin/env python3
"""
珊瑚海海戦 1942年5月7〜8日 の2人用シナリオファイル(v0・概略図)を作る。

    python3 tools/scenarios/build_coral_sea_2p_1942_05_07.py

出力: data/scenarios/coral-sea-2p-1942-05-07.json

ユーザー判断(2026-12):1人用と4人用の中間の規模で、2人用の作戦を作る。各陣営2つの指揮区分。
1人用の coral-sea-1942-05-08(8日の空母どうしの撃ち合いだけ)を、7日の朝からの2日間に広げた。

- 日本:MO 機動部隊(高木・原:翔鶴・瑞鶴)/MO 主隊(五藤:祥鳳・第六戦隊)・攻略部隊の船団(梶岡)・ラバウルの第25航空戦隊の陸攻
- 米:第17任務部隊の空母群(フレッチャー:レキシントン・ヨークタウン)/支援群(クレース:第44任務部隊)・給油群(ネオショー)・陸の航空(B-17・ハドソン)
攻略部隊の船団がジョマード水道を抜けてポートモレスビーへ向かえるか(日本の狙い)、空母どうしで先に見つけて叩けるか。

島はニューギニアの東端とルイジアード諸島だけを概略で(10km のセル)。位置・機数・艦の割り振りの多くは TODO(要裏取り):
出典候補 Lundstrom『The First Team』、Bates『The Battle of the Coral Sea: Strategical and Tactical Analysis』(海軍大学校 1947)、
『戦史叢書 南東方面海軍作戦(1)』、Wikipedia「Battle of the Coral Sea order of battle」。根拠は docs/research/coral-sea-2p-1942-05.md。
"""

import json
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from historical_commanders import apply as apply_historical_commanders  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/coral-sea-2p-1942-05-07.json"
CELL = 10000
LON0, LAT0 = 146.5, -17.0  # 地図の南西の隅
COLS, ROWS = 131, 95  # 東経 146.5〜158.5・南緯 17〜8.5(約 1310 × 950km)
KM_LON, KM_LAT = 108.5, 111.0  # 南緯 11度あたりの経度1度・緯度1度の km
W, H = COLS * CELL, ROWS * CELL


def xy(lon, lat):
    return ((lon - LON0) * KM_LON * 1000, (lat - LAT0) * KM_LAT * 1000)


def snap(p):
    x, y = p
    return (math.floor(x / CELL) * CELL + CELL // 2, math.floor(y / CELL) * CELL + CELL // 2)


def at(lon, lat):
    return snap(xy(lon, lat))


def polar(base, bearing_deg, dist_m):
    r = math.radians(bearing_deg)
    return snap((base[0] + math.sin(r) * dist_m, base[1] + math.cos(r) * dist_m))


def airfield(name, lon, lat):
    """地図の外の飛行場:地図の真ん中から見た方位と距離"""
    x, y = xy(lon, lat)
    dx, dy = x - W / 2, y - H / 2
    return {"name": name, "bearingDeg": round((math.degrees(math.atan2(dx, dy)) + 360) % 360), "distanceM": round(math.hypot(dx, dy), -3)}


# ---- 陸(概略。地図帳の値を丸めたもの) ----
# ニューギニアの東端:南の海岸(経度 → 緯度)と北の海岸。北の海岸が地図の上より北なら、南の海岸から上はみな陸
SOUTH_COAST = [(146.5, -8.9), (147.15, -9.5), (148.5, -10.2), (149.5, -10.4), (150.6, -10.65)]
NORTH_COAST = [(146.5, -7.0), (149.0, -8.6), (150.0, -9.6), (150.6, -10.25)]


def interp(pts, lon):
    if lon < pts[0][0] or lon > pts[-1][0]:
        return None
    for (a, la), (b, lb) in zip(pts, pts[1:]):
        if a <= lon <= b:
            return la + (lb - la) * (lon - a) / (b - a)
    return None


# ルイジアード諸島(島ごとに1〜2セル)。ジョマード水道は東経 152.2〜152.4 の隙間(TODO(要裏取り):海図)
ISLANDS = [
    (150.95, -10.75), (151.25, -10.85), (151.55, -10.95), (151.85, -11.1), (152.1, -11.25),  # 西の小島の群れとジョマード諸島
    (152.55, -10.75), (152.8, -10.65), (152.9, -10.65),  # デボイン諸島・ミシマ島
    (153.2, -11.35), (153.45, -11.45), (153.7, -11.5),  # タグラ島(スデスト島)
    (154.15, -11.35),  # ロッセル島
    (150.8, -9.5), (151.0, -9.7),  # ダントルカストー諸島(概略)
]
rows = []
for r in range(ROWS):
    lat = LAT0 + (ROWS - 1 - r + 0.5) * CELL / 1000 / KM_LAT
    line = []
    for c in range(COLS):
        lon = LON0 + (c + 0.5) * CELL / 1000 / KM_LON
        s, n = interp(SOUTH_COAST, lon), interp(NORTH_COAST, lon)
        land = s is not None and lat >= s and (n is None or lat <= n or lon < 149.0)
        line.append("." if land else "~")
    rows.append(line)
for lon, lat in ISLANDS:
    x, y = at(lon, lat)
    rows[ROWS - 1 - y // CELL][x // CELL] = "."
rows = ["".join(x) for x in rows]

PORT_MORESBY = at(147.15, -9.45)
JOMARD = at(152.3, -11.15)
# 船団の狙い:ジョマード水道を抜けた南の出口(ここからポートモレスビーへは1日余り)
JOMARD_SOUTH = at(152.3, -11.6)

# ---- 7日 07:00 の位置(記憶の概略。TODO(要裏取り):Bates の航跡図) ----
KB = at(157.6, -13.0)  # MO 機動部隊。7日の朝はソロモンの南端を回って珊瑚海の東にいた
TF17 = at(154.2, -13.4)  # 第17任務部隊。ロッセル島の南 200km ほど
TF44 = polar(TF17, 300, 20000)  # クレースの支援群。06:45 にジョマード水道へ向けて分かれた
FUEL = at(157.2, -16.0)  # 給油群(ネオショー・シムス)。日本の索敵機が空母と見誤った
SHOHO = at(152.9, -10.3)  # MO 主隊(祥鳳・第六戦隊)。ミシマ島の北東
CONVOY = at(151.9, -9.2)  # 攻略部隊の船団。ジョマード水道の北 200km ほど


def u(uid, side, toe, p, facing, **extra):
    d = {"id": uid, "side": side, "toe": toe, "x": p[0], "y": p[1], "facing": facing}
    d.update(extra)
    return d


def fleet(prefix, side, base, facing, ships, formation=None, training=None, spacing=600):
    out = []
    back = facing + 180
    for k, (sid, toe, name) in enumerate(ships):
        p = polar(base, back, spacing * k) if k else base
        extra = {"name": name}
        if formation:
            extra["navalFormation"] = formation
        if training:
            extra["training"] = training
        out.append(u(f"{prefix}-{sid}", side, toe, p, facing, **extra))
    return out


# 艦の割り振り・艦級の代え(1人用と同じ)は仮置き TODO(要裏取り)
JP_SHO = [("shokaku", "jp-cv-shokaku", "翔鶴"), ("myoko", "jp-ca-myoko", "妙高")] + [(f"dd{i}", "jp-dd-fubuki", n) for i, n in ((1, "潮"), (2, "曙"), (3, "有明"))]
JP_ZUI = [("zuikaku", "jp-cv-shokaku", "瑞鶴"), ("haguro", "jp-ca-myoko", "羽黒")] + [(f"dd{i}", "jp-dd-fubuki", n) for i, n in ((4, "夕暮"), (5, "白露"), (6, "時雨"))]
JP_SHOHO = [("shoho", "jp-cvl-zuiho", "祥鳳(瑞鳳の艦級で代えた)"), ("sazanami", "jp-dd-fubuki", "漣")]
JP_CRUDIV6 = [("aoba", "jp-ca-furutaka", "青葉"), ("kinugasa", "jp-ca-furutaka", "衣笠"), ("kako", "jp-ca-furutaka", "加古"), ("furutaka", "jp-ca-furutaka", "古鷹")]
# 攻略部隊:第六水雷戦隊(夕張と駆逐艦)と輸送船。輸送船は11隻ほどを6隻に、駆逐艦は神風型・睦月型を神風型で代えた(TODO(要裏取り))
JP_CONVOY = [("yubari", "jp-cl-yubari", "夕張(第六水雷戦隊旗艦)")] + [(f"dd{i}", "jp-dd-kamikaze", n) for i, n in ((7, "追風"), (8, "朝凪"), (9, "睦月"), (10, "弥生"))] + [
    (f"ap{i}", "jp-ap-transport", f"輸送船 第{i}") for i in range(1, 7)
]
US_LEX = [("lexington", "us-cv-lexington", "レキシントン"), ("minneapolis", "us-ca-new-orleans", "ミネアポリス"), ("new-orleans", "us-ca-new-orleans", "ニューオーリンズ")] + [
    (f"dd{i}", "us-dd-mahan", n) for i, n in ((1, "フェルプス"), (2, "デューイ"), (3, "ファラガット"), (4, "エイルウィン"), (5, "モナハン"))
]
US_YKT = [("yorktown", "us-cv-yorktown", "ヨークタウン"), ("astoria", "us-ca-new-orleans", "アストリア"), ("chester", "us-ca-northampton", "チェスター"), ("portland", "us-ca-portland", "ポートランド")] + [
    (f"dd{i}", "us-dd-benham", n) for i, n in ((6, "モリス"), (7, "アンダーソン"), (8, "ハムマン"), (9, "ラッセル"))
]
# 支援群:豪重巡オーストラリア(ケント級で代え)・米重巡シカゴ(ノーザンプトン級で代え)・豪軽巡ホバート(改リアンダー級)・駆逐艦2
US_TF44 = [("australia", "au-ca-kent", "オーストラリア(豪)"), ("chicago", "us-ca-northampton", "シカゴ"), ("hobart", "au-cl-perth", "ホバート(豪)"), ("perkins", "us-dd-mahan", "パーキンス"), ("walke", "us-dd-benham", "ウォーク")]
US_FUEL = [("neosho", "us-ao-cimarron", "ネオショー"), ("sims", "us-dd-benham", "シムス(シムス級をベンハム級で代え)")]

SQUADRONS = {
    "jp-cd5-sho": ("第五航空戦隊 翔鶴の輪", "jp", JP_SHO, KB, 225, "ring", "veteran"),
    "jp-cd5-zui": ("第五航空戦隊 瑞鶴の輪", "jp", JP_ZUI, polar(KB, 90, 12000), 225, "ring", "veteran"),
    "jp-shoho": ("MO 主隊 祥鳳", "jp", JP_SHOHO, SHOHO, 180, None, "regular"),
    "jp-crudiv6": ("第六戦隊(五藤)", "jp", JP_CRUDIV6, polar(SHOHO, 270, 15000), 180, None, "veteran"),
    "jp-conv": ("攻略部隊 第六水雷戦隊と船団(梶岡)", "jp", JP_CONVOY, CONVOY, 150, None, "regular"),
    "us-tg-lex": ("第17任務部隊 レキシントンの輪", "us", US_LEX, TF17, 330, "ring", None),
    "us-tg-ykt": ("第17任務部隊 ヨークタウンの輪", "us", US_YKT, polar(TF17, 120, 8000), 330, "ring", None),
    "us-tf44": ("支援群(クレース。第44任務部隊)", "us", US_TF44, TF44, 300, None, "veteran"),
    "us-fuel": ("給油群(ネオショー・シムス)", "us", US_FUEL, FUEL, 180, None, None),
}
ships = []
squadron_units = {}
for sq, (name, side, lst, pos, facing, form, tr) in SQUADRONS.items():
    prefix = sq
    lst_units = fleet(prefix, side, pos, facing, lst, formation=form, training=tr)
    ships += lst_units
    squadron_units[sq] = [x["id"] for x in lst_units]

# 空母の航空隊(1人用と同じ機数。7日の祥鳳攻撃・ネオショー攻撃の後の分ではない)。祥鳳は零戦・九六艦戦12・艦攻6(TODO(要裏取り))
CARRIER_AIR = [
    # 第五航空戦隊の飛行機隊は機動部隊の中でいちばん新しく(真珠湾が初陣)、練度は標準とした(艦は古参のまま)
    ("jp-cd5-sho-shokaku", KB, "regular", [("vf", "mw-a6m-9", "翔鶴 戦闘機隊(護衛)"), ("vf2", "mw-a6m-9", "翔鶴 戦闘機隊(直衛)"), ("vb", "mw-d3a-19", "翔鶴 艦爆隊"), ("vt", "mw-b5n-10", "翔鶴 艦攻隊")]),
    ("jp-cd5-zui-zuikaku", polar(KB, 90, 12000), "regular", [("vf", "mw-a6m-9", "瑞鶴 戦闘機隊(護衛)"), ("vf2", "mw-a6m-9", "瑞鶴 戦闘機隊(直衛)"), ("vb", "mw-d3a-14", "瑞鶴 艦爆隊"), ("vt", "mw-b5n-8", "瑞鶴 艦攻隊")]),
    ("jp-shoho-shoho", SHOHO, "regular", [("vf", "mw-a6m-9", "祥鳳 戦闘機隊"), ("vt", "mw-b5n-8", "祥鳳 艦攻隊")]),
    ("us-tg-lex-lexington", TF17, None, [("vf2", "mw-f4f-9", "VF-2(護衛)"), ("vf2c", "mw-f4f-8", "VF-2(直衛)"), ("vb2", "mw-sbd-22", "VB-2・VS-2"), ("vt2", "mw-tbd-12", "VT-2")]),
    ("us-tg-ykt-yorktown", polar(TF17, 120, 8000), None, [("vf42", "mw-f4f-6", "VF-42(護衛)"), ("vf42c", "mw-f4f-8", "VF-42(直衛)"), ("vb5", "mw-sbd-24", "VB-5・VS-5"), ("vt5", "mw-tbd-9", "VT-5")]),
]
air_units = []
for base, pos, tr, squads in CARRIER_AIR:
    for sid, toe, name in squads:
        extra = {"air": {"baseId": base}, "name": name}
        if tr:
            extra["training"] = tr
        if base == "jp-shoho-shoho":
            extra["strength"] = 0.75
        air_units.append(u(f"{base}-{sid}", base.split("-")[0], toe, pos, 0, **extra))

# 陸の航空隊(地図の外・内の飛行場)。機数は仮置き TODO(要裏取り):第25航空戦隊(第4航空隊・元山空の分遣隊)、第19爆撃群の B-17、豪のハドソン
RABAUL = airfield("ラバウル", 152.2, -4.2)
TULAGI = airfield("ツラギ(飛行艇)", 160.15, -9.1)
TOWNSVILLE = airfield("タウンズビル", 146.8, -19.25)
land_air = [
    ("jp-25af-t", "jp", "lb-g4m-torp-12", RABAUL, "第4航空隊 雷撃隊(一式陸攻)", "veteran"),
    ("jp-25af-b", "jp", "lb-g3m-bomb-16", RABAUL, "元山空 分遣隊 爆撃隊(九六式陸攻)", "veteran"),
    ("jp-25af-s1", "jp", "lb-g3m-scout-3", TULAGI, "横浜空 飛行艇 索敵 第1線(九七式飛行艇を九六式陸攻の索敵機で代え)", "veteran"),
    ("jp-25af-s2", "jp", "lb-g3m-scout-3", TULAGI, "横浜空 飛行艇 索敵 第2線", "veteran"),
    ("us-19bg", "us", "lb-b17-12", TOWNSVILLE, "第19爆撃群 B-17", None),
    ("us-raaf-s1", "us", "lb-hudson-scout-2", None, "豪空軍 ハドソン 哨戒 第1線(ポートモレスビー)", None),
    ("us-raaf-s2", "us", "lb-hudson-scout-2", None, "豪空軍 ハドソン 哨戒 第2線(ポートモレスビー)", None),
]
for uid, side, toe, field, name, tr in land_air:
    extra = {"name": name, "air": {"airfield": field} if field else {"basePos": {"x": PORT_MORESBY[0], "y": PORT_MORESBY[1]}}}
    if tr:
        extra["training"] = tr
    if field:
        air_units.append({"id": uid, "side": side, "toe": toe, "facing": 0, **extra})
    else:
        air_units.append(u(uid, side, toe, PORT_MORESBY, 0, **extra))
units = ships + air_units

ap = [x for x in squadron_units["jp-conv"] if "-ap" in x]
carriers = {"jp": ["jp-cd5-sho-shokaku", "jp-cd5-zui-zuikaku"], "us": ["us-tg-lex-lexington", "us-tg-ykt-yorktown"]}

scenario = {
    "id": "coral-sea-2p-1942-05-07",
    "name": "珊瑚海海戦 1942年5月7〜8日(2人用 v0・概略図)",
    "description": (
        "ポートモレスビー攻略の船団がジョマード水道へ向かう。日本は翔鶴・瑞鶴の MO 機動部隊と、祥鳳・第六戦隊・船団・ラバウルの陸攻。"
        "米はレキシントン・ヨークタウンの第17任務部隊と、クレースの支援群・給油艦・陸の B-17。互いの空母はまだ見つかっていない。"
        "各陣営2つの指揮区分で、1対1でも2人で1つの陣営を受け持っても遊べる。史実では7日に祥鳳とネオショーが沈み、8日の空母どうしの撃ち合いで"
        "レキシントンが失われ翔鶴が傷ついた。船団は引き返した(戦術では日本、戦略では米の勝ち)。"
    ),
    "notes": (
        "2人用 v0(ユーザー判断 2026-12)。10km のセル(約 1310 × 950km)。島はニューギニアの東端とルイジアード諸島の概略。"
        "7日 07:00 の位置・艦の割り振り・艦級の代え・機数・陸の航空隊の機数は仮置き(TODO(要裏取り))。輸送船・給油艦の艦級は太平洋 1942年のパックに足した仮置き。"
        "根拠は docs/research/coral-sea-2p-1942-05.md。作り直しは tools/scenarios/build_coral_sea_2p_1942_05_07.py。"
    ),
    "packs": {
        "rules": "ww1-korea",
        "branches": "ww1-korea",
        "weapons": ["ww1-korea-generic", "naval-generic", "pacific-ships-1942", "midway-1942", "pacific-landair-1941"],
        "toe": ["ww1-korea-generic", "naval-generic", "pacific-ships-1942", "midway-1942", "pacific-landair-1941"],
    },
    "sides": [{"id": "jp", "name": "日本軍", "nation": "jp"}, {"id": "us", "name": "連合軍", "nation": "us"}],
    "time": {"turnSeconds": 1200, "stepSeconds": 60, "startHour": 7, "startDate": "1942-05-07"},
    "visibilityMultiplier": 1,
    "map": {"cellSizeM": CELL, "legend": {"~": "sea", ".": "plain"}, "rows": rows},
    "roads": {"nodes": {}, "edges": []},
    "rules": {
        # 7日 07:00 から 8日 15:00 まで(32時間)
        "maxTurns": 96,
        "objectives": [
            {"id": "jomard", "name": "ジョマード水道の南の出口(ポートモレスビーへの道)", "x": JOMARD_SOUTH[0], "y": JOMARD_SOUTH[1], "radiusM": 30000, "weight": 1, "initialHolder": "us"},
        ],
        "victory": {
            # 日本:船団の輸送船が水道を抜ければ攻略へ進める。米の空母を沈めても点
            "jp": {
                # 急ぎ度:攻略部隊は井上の時刻表に追われる(AI の水上の戦隊は退かずに水道へ進む)
                "urgency": 1,
                "conditions": [
                    {"id": "convoy1", "type": "unitReach", "unit": ap[0], "objective": "jomard", "minStrength": 0.5, "points": 3},
                    {"id": "convoy2", "type": "unitReach", "unit": ap[1], "objective": "jomard", "minStrength": 0.5, "points": 1},
                    {"id": "lexington", "type": "unitLoss", "unit": "us-tg-lex-lexington", "minLoss": 0.6, "points": 2},
                    {"id": "yorktown", "type": "unitLoss", "unit": "us-tg-ykt-yorktown", "minLoss": 0.6, "points": 2},
                    {"id": "us-loss", "type": "enemyLoss", "min": 0.25, "points": 2},
                ],
                # 船団が抜けただけでは決定的にしない(米の空母も沈め、損害を与えて10点)
                "decisive": {"minPoints": 10, "requires": ["convoy1"]},
                "limited": {"minPoints": 6},
            },
            # 米:船団を水道の南へ出さず、日本の空母を沈める
            "us": {
                "conditions": [
                    {"id": "deny", "type": "exitShare", "objectives": ["jomard"], "side": "jp", "max": 0.005, "points": 3},
                    {"id": "shokaku", "type": "unitLoss", "unit": "jp-cd5-sho-shokaku", "minLoss": 0.6, "points": 2},
                    {"id": "zuikaku", "type": "unitLoss", "unit": "jp-cd5-zui-zuikaku", "minLoss": 0.6, "points": 2},
                    {"id": "shoho", "type": "unitLoss", "unit": "jp-shoho-shoho", "minLoss": 0.5, "points": 2},
                    # 先頭の輸送船を沈めれば、攻略は延期になる(史実は祥鳳を失って船団が引き返した)
                    {"id": "transport", "type": "unitLoss", "unit": ap[0], "minLoss": 0.5, "points": 2},
                    {"id": "jp-loss", "type": "enemyLoss", "min": 0.25, "points": 2},
                ],
                "decisive": {"minPoints": 7, "requires": ["deny"]},
                # 船団を止めて祥鳳を沈める(史実)か、日本の空母2隻を沈めれば限定的
                "limited": {"minPoints": 4},
            },
        },
        "commandPoints": {},
        "weather": {"initial": "clear", "changeChancePerHour": 0, "minHoursBetweenChanges": 0, "improveChance": 0.5, "allowed": ["clear"]},
        "air": {},
        "reinforcements": [],
        # 前の日までに互いの船団・主隊は見つかっていた(米の B-17・日本の飛行艇)。空母はまだ見つかっていない
        "knownAtStart": [{"side": "us", "unitId": squadron_units["jp-conv"][0]}, {"side": "us", "unitId": "jp-shoho-shoho"}, {"side": "jp", "unitId": "us-tf44-australia"}],
        # 前線の雲(8日の朝、日本の空母は雲の下にいた)。位置・大きさは仮置き
        "squalls": [{"x": KB[0], "y": KB[1] + 150000, "radiusM": 60000}],
    },
    "units": units,
    "depots": [],
    "formations": {
        "jp-4f": {"name": "第四艦隊(井上。MO 攻略作戦)", "side": "jp", "units": []},
        "jp-kb": {"name": "MO 機動部隊(高木)", "side": "jp", "parent": "jp-4f", "units": [x["id"] for x in air_units if x["id"].startswith("jp-cd5")]},
        **{sq: {"name": SQUADRONS[sq][0], "side": "jp", "parent": "jp-kb", "units": squadron_units[sq]} for sq in ["jp-cd5-sho", "jp-cd5-zui"]},
        "jp-main": {"name": "MO 主隊(五藤)", "side": "jp", "parent": "jp-4f", "units": [x["id"] for x in air_units if x["id"].startswith("jp-shoho")]},
        **{sq: {"name": SQUADRONS[sq][0], "side": "jp", "parent": "jp-main", "units": squadron_units[sq]} for sq in ["jp-shoho", "jp-crudiv6"]},
        "jp-attack": {"name": "MO 攻略部隊(梶岡)", "side": "jp", "parent": "jp-4f", "units": []},
        "jp-conv": {"name": SQUADRONS["jp-conv"][0], "side": "jp", "parent": "jp-attack", "units": squadron_units["jp-conv"]},
        "jp-25af": {"name": "第25航空戦隊(山田)", "side": "jp", "units": [x[0] for x in land_air if x[1] == "jp"]},
        "us-tf17": {"name": "第17任務部隊(フレッチャー)", "side": "us", "units": [x["id"] for x in air_units if x["id"].startswith("us-tg")]},
        **{sq: {"name": SQUADRONS[sq][0], "side": "us", "parent": "us-tf17", "units": squadron_units[sq]} for sq in ["us-tg-lex", "us-tg-ykt"]},
        "us-sup": {"name": "支援群と給油群", "side": "us", "units": []},
        **{sq: {"name": SQUADRONS[sq][0], "side": "us", "parent": "us-sup", "units": squadron_units[sq]} for sq in ["us-tf44", "us-fuel"]},
        "us-land": {"name": "南西太平洋の陸の航空(マッカーサー)", "side": "us", "units": [x[0] for x in land_air if x[1] == "us"]},
    },
    "commands": [
        {"id": "jp-kb", "side": "jp", "name": "MO 機動部隊(翔鶴・瑞鶴)", "formations": ["jp-kb"]},
        {"id": "jp-mo", "side": "jp", "name": "MO 主隊・攻略部隊の船団・ラバウルの陸攻", "formations": ["jp-main", "jp-attack", "jp-25af"]},
        {"id": "us-tf17", "side": "us", "name": "第17任務部隊の空母群(レキシントン・ヨークタウン)", "formations": ["us-tf17"]},
        {"id": "us-sup", "side": "us", "name": "支援群(クレース)・給油群・陸の航空", "formations": ["us-sup", "us-land"]},
    ],
    "historicalOutcome": {
        "winner": "us",
        "level": "limited",
        "summary": (
            "7日、日本の索敵機は給油艦ネオショーを空母と見誤り、MO 機動部隊の攻撃隊はネオショーとシムスを沈めた。米の攻撃隊は祥鳳を見つけて沈めた。"
            "クレースの支援群は陸攻の雷撃・爆撃(と味方の B-17)をかわした。8日、空母どうしが撃ち合い、レキシントンが失われ、翔鶴は発着艦できなくなった。"
            "井上は船団を引き返させ、ポートモレスビーの攻略は延びた。戦術では日本、戦略では米の勝ち(このシナリオの勝利条件では、船団を止めて祥鳳を沈めた米の限定的勝利)。"
        ),
    },
}
apply_historical_commanders(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"wrote {OUT.relative_to(ROOT)}({len(units)} 部隊)")
