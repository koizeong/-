#!/usr/bin/env python3
"""
バトル・オブ・ブリテン 1940年8月16〜18日(2人用 v0・概略図)のシナリオファイルを作る(BOB3。docs/research/battle-of-britain-1940.md の4・5)。

    python3 tools/scenarios/build_battle_of_britain_1940_08_16.py

出力: data/scenarios/battle-of-britain-1940-08-16.json

ユーザー判断(2026-12):BVR の仕組み(広い航空の地図・地上の電探の網・飛行場)を、ほかの時代へ広げる最初の題材。数日にまたがる作戦。
英南東部とイギリス海峡(約 264km × 240km、セル 4km)。英の区の飛行場・前の飛行場・電探の局・監視隊は地図の上の動かない施設、
独の飛行場は地図の外(北フランス)。20分のターンで昼は 06:00〜20:00(1日42ターン)、夜は1ターン(夜の爆撃は表さない。夜のうちに飛行場・電探の局は少し直る)。

位置は緯度経度からの概略(1度 = 東西 70km・南北 111km)。海岸線は概略。飛行場・電探の局の位置は一般に知られたもの、
飛行隊の割り当て・機数は仮置き(1隊12機。実際の飛行隊の番号は付けない)。独の飛行場は場所の目安。
TODO(要裏取り):8月16〜18日の第11群・第10群の飛行隊の一覧と可動機数、独の各航空団の可動機数と飛行場
(Price『The Hardest Day』・Wood & Dempster『The Narrow Margin』・Mason『The Battle of Britain』)。
"""

import json
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from historical_commanders import apply as apply_historical_commanders  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/battle-of-britain-1940-08-16.json"
CELL = 4000
KM = 1000
LON0, LAT0 = -1.8, 50.0
KX, KY = 70.0, 111.0  # 1度あたり km
COLS, ROWS = 66, 60
W, H = COLS * CELL, ROWS * CELL


def ll(lon, lat):
    """経度・緯度 → 地図の km"""
    return ((lon - LON0) * KX, (lat - LAT0) * KY)


def to_ll(x_km, y_km):
    return (x_km / KX + LON0, y_km / KY + LAT0)


def interp(pts, v):
    if v <= pts[0][0]:
        return pts[0][1]
    for (a, fa), (b, fb) in zip(pts, pts[1:]):
        if v <= b:
            return fa + (fb - fa) * (v - a) / (b - a)
    return pts[-1][1]


SOUTH = [(-1.8, 50.72), (-0.8, 50.73), (-0.14, 50.82), (0.25, 50.73), (0.58, 50.85), (0.97, 50.91), (1.18, 51.08), (1.37, 51.15), (1.42, 51.16)]
ESSEX = [(51.52, 0.85), (51.6, 1.0), (51.8, 1.2), (51.95, 1.3), (52.2, 1.6)]
FRANCE = [(1.58, 50.88), (1.86, 50.96), (2.38, 51.05), (2.7, 51.12)]


def england(lon, lat):
    # ワイト島
    if ((lon + 1.3) / 0.23) ** 2 + ((lat - 50.67) / 0.07) ** 2 <= 1:
        return True
    if lon > 1.42 or lat <= interp(SOUTH, lon):
        return False
    if lat <= 51.40:
        return True
    if lat <= 51.52:
        return lon <= 0.55  # テムズ川の河口
    return lon <= interp(ESSEX, lat)


def france(lon, lat):
    return lon >= 1.58 and lat <= interp(FRANCE, lon)


LONDON = ll(-0.12, 51.5)


def cell(x, y):
    lon, lat = to_ll(x / KM, y / KM)
    if not (england(lon, lat) or france(lon, lat)):
        return "~"
    if math.hypot(x / KM - LONDON[0], y / KM - LONDON[1]) <= 14:
        return "t"
    # ウィールドの森(見た目だけ。航空戦には効かない)
    if 51.0 <= lat <= 51.2 and -0.6 <= lon <= 0.6 and math.sin(x / 7000) * math.cos(y / 9000) > 0.3:
        return "f"
    return "."


rows = []
for r in range(ROWS):
    y = (ROWS - 1 - r) * CELL + CELL / 2
    rows.append("".join(cell(c * CELL + CELL / 2, y) for c in range(COLS)))

units = []


def put(uid, toe, lonlat, name, facing=180, entrench=0):
    x, y = ll(*lonlat)
    units.append({
        "id": uid, "side": "uk", "toe": toe, "x": int(x * KM), "y": int(y * KM), "facing": facing,
        "formation": "deployed", "stance": "standard", "entrenchment": entrench, "name": name,
    })
    return uid


def sq(uid, toe, name, base, training=None):
    b = next(u for u in units if u["id"] == base)
    d = {"id": uid, "side": "uk", "toe": toe, "facing": 135, "name": name, "air": {"baseId": base}, "x": b["x"], "y": b["y"]}
    if training:
        d["training"] = training
    units.append(d)
    return uid


CX, CY = W / 2 / KM, H / 2 / KM


def field(lonlat, name):
    """地図の外の独の飛行場:地図の真ん中からの方位と距離"""
    x, y = ll(*lonlat)
    dx, dy = x - CX, y - CY
    return {"name": name, "bearingDeg": round(math.degrees(math.atan2(dx, dy)) % 360, 1), "distanceM": round(math.hypot(dx, dy) * KM)}


def staffel(uid, toe, name, airfield, training=None):
    d = {"id": uid, "side": "de", "toe": toe, "facing": 315, "name": name, "air": {"airfield": airfield}}
    if training:
        d["training"] = training
    units.append(d)
    return uid


# ---- 英:第11群の区の飛行場と前の飛行場 ----
sectors = {
    "biggin": put("uk-biggin", "bob-uk-sector", (0.03, 51.33), "ビギン・ヒル(区の飛行場)"),
    "kenley": put("uk-kenley", "bob-uk-sector", (-0.09, 51.30), "ケンリー(区の飛行場)"),
    "hornchurch": put("uk-hornchurch", "bob-uk-sector", (0.20, 51.54), "ホーンチャーチ(区の飛行場)"),
    "nweald": put("uk-nweald", "bob-uk-sector", (0.15, 51.72), "ノース・ウィールド(区の飛行場)"),
    "debden": put("uk-debden", "bob-uk-sector", (0.27, 51.99), "デブデン(区の飛行場)"),
    "northolt": put("uk-northolt", "bob-uk-sector", (-0.42, 51.55), "ノーソルト(区の飛行場)"),
    "tangmere": put("uk-tangmere", "bob-uk-sector", (-0.71, 50.85), "タングミア(区の飛行場)"),
}
forwards = {
    "manston": put("uk-manston", "bob-uk-forward", (1.35, 51.34), "マンストン(前の飛行場)"),
    "hawkinge": put("uk-hawkinge", "bob-uk-forward", (1.15, 51.11), "ホーキンジ(前の飛行場)"),
    "lympne": put("uk-lympne", "bob-uk-forward", (1.02, 51.08), "リム(前の飛行場)"),
    "croydon": put("uk-croydon", "bob-uk-forward", (-0.12, 51.36), "クロイドン(衛星の飛行場)"),
    "rochford": put("uk-rochford", "bob-uk-forward", (0.69, 51.57), "ロッチフォード(衛星の飛行場)"),
    "westhampnett": put("uk-westhampnett", "bob-uk-forward", (-0.76, 50.86), "ウェストハンプネット(衛星の飛行場)"),
}
# ---- 電探の局(海の側を向く)----
ch = [
    put("uk-ch-ventnor", "bob-uk-ch", (-1.22, 50.63), "ヴェントナー(CH)", facing=180),
    put("uk-ch-poling", "bob-uk-ch", (-0.52, 50.83), "ポーリング(CH)", facing=180),
    put("uk-ch-pevensey", "bob-uk-ch", (0.33, 50.82), "ペヴェンジー(CH)", facing=165),
    put("uk-ch-rye", "bob-uk-ch", (0.75, 50.96), "ライ(CH)", facing=145),
    put("uk-ch-dover", "bob-uk-ch", (1.30, 51.13), "ドーヴァー(CH)", facing=130),
    put("uk-ch-dunkirk", "bob-uk-ch", (0.98, 51.29), "ダンカーク(ケント。CH)", facing=100),
    put("uk-ch-canewdon", "bob-uk-ch", (0.73, 51.62), "カニュードン(CH)", facing=95),
    put("uk-ch-bromley", "bob-uk-ch", (1.04, 51.88), "グレート・ブロムリー(CH)", facing=95),
]
chl = [
    put("uk-chl-foreness", "bob-uk-chl", (1.38, 51.37), "フォアネス(CHL)", facing=90),
    put("uk-chl-fairlight", "bob-uk-chl", (0.65, 50.88), "フェアライト(CHL)", facing=150),
    put("uk-chl-truleigh", "bob-uk-chl", (-0.27, 50.88), "トゥルーリー・ヒル(CHL)", facing=180),
]
# ---- 監視隊の見張りの網(陸の上。概略の格子)----
roc_pts = [(-0.9, 51.0), (-0.4, 51.0), (0.1, 51.0), (0.6, 51.05), (1.1, 51.2), (-0.7, 51.3), (-0.2, 51.25), (0.3, 51.25), (0.8, 51.3),
           (-0.5, 51.6), (0.0, 51.5), (0.5, 51.75), (1.0, 51.95), (0.0, 51.95)]
roc = [put(f"uk-roc{i + 1}", "bob-uk-roc", p, f"監視隊の見張りの網({i + 1})", facing=135) for i, p in enumerate(roc_pts)]

# ---- 英の飛行隊(仮置き。1隊12機。区ごとに2〜3隊、ハリケーンとスピットファイア)----
H_, S_ = "bob-uk-hurricane-12", "bob-uk-spitfire-12"
plan = [
    ("biggin", [H_, S_]), ("kenley", [H_, S_]), ("hornchurch", [S_, S_]), ("nweald", [H_, H_]), ("debden", [H_]),
    ("northolt", [H_, H_]), ("tangmere", [H_, H_]), ("westhampnett", [S_]), ("croydon", [H_]), ("manston", [S_]),
]
uk_sq = {}
for key, toes in plan:
    base = sectors.get(key) or forwards[key]
    bname = next(u for u in units if u["id"] == base)["name"].split("(")[0]
    for i, t in enumerate(toes):
        kind = "ハリケーン" if t == H_ else "スピットファイア"
        uid = sq(f"uk-sq-{key}-{i + 1}", t, f"{kind}の飛行隊({bname} {i + 1})", base)
        uk_sq.setdefault(key, []).append(uid)

# ---- 独の飛行場(地図の外)と中隊(仮置き。1隊12機)----
f_pdc = field((2.1, 50.8), "パ=ド=カレーの戦闘機の飛行場")
f_crecy = field((1.9, 50.25), "クレシーの駆逐機の飛行場")
f_picardy = field((2.3, 49.9), "ピカルディーの爆撃機の飛行場")
f_arras = field((2.9, 50.45), "アラス・リールの爆撃機の飛行場")
f_havre = field((0.2, 49.5), "ル・アーヴルの戦闘機の飛行場")
f_norm = field((-0.5, 49.25), "ノルマンディーの急降下爆撃機の飛行場")

de2_fighters = [staffel(f"de-lf2-bf109-{i + 1}", "bob-de-bf109e-12", f"Bf 109E 戦闘機中隊(第2航空艦隊 {i + 1})", f_pdc) for i in range(10)]
de2_zerst = [staffel(f"de-lf2-bf110-{i + 1}", "bob-de-bf110c-12", f"Bf 110C 駆逐機中隊(第2航空艦隊 {i + 1})", f_crecy) for i in range(4)]
de2_bombers = (
    [staffel(f"de-lf2-do17-{i + 1}", "bob-de-do17z-12", f"Do 17Z 爆撃機中隊(第2航空艦隊 {i + 1})", f_picardy) for i in range(3)]
    + [staffel("de-lf2-do17l", "bob-de-do17z-12l", "Do 17Z 爆撃機中隊(低空の奇襲)", f_picardy)]
    + [staffel(f"de-lf2-he111-{i + 1}", "bob-de-he111h-12", f"He 111H 爆撃機中隊(第2航空艦隊 {i + 1})", f_arras) for i in range(3)]
    + [staffel("de-lf2-erpro", "bob-de-bf110f-12", "Bf 110C 戦闘爆撃機中隊(第210試験飛行隊)", f_crecy)]
)
de3_fighters = [staffel(f"de-lf3-bf109-{i + 1}", "bob-de-bf109e-12", f"Bf 109E 戦闘機中隊(第3航空艦隊 {i + 1})", f_havre) for i in range(5)]
de3_bombers = (
    [staffel(f"de-lf3-ju87-{i + 1}", "bob-de-ju87b-12", f"Ju 87B 急降下爆撃機中隊(第3航空艦隊 {i + 1})", f_norm) for i in range(4)]
    + [staffel(f"de-lf3-ju88-{i + 1}", "bob-de-ju88a-12", f"Ju 88A 爆撃機中隊(第3航空艦隊 {i + 1})", f_norm) for i in range(2)]
)

uk_sites = list(sectors.values()) + list(forwards.values()) + ch + chl
DAY = 42  # 06:00〜20:00(20分のターン)
DAYS = 3
east_keys = ["biggin", "hornchurch", "nweald", "debden", "manston", "rochford", "hawkinge", "lympne"]
west_keys = ["kenley", "northolt", "tangmere", "westhampnett", "croydon"]
east_sites = [(sectors.get(k) or forwards[k]) for k in east_keys]
west_sites = [(sectors.get(k) or forwards[k]) for k in west_keys]
east_radar = ["uk-ch-dover", "uk-ch-dunkirk", "uk-ch-canewdon", "uk-ch-bromley", "uk-chl-foreness", "uk-ch-rye", "uk-chl-fairlight"]
west_radar = ["uk-ch-ventnor", "uk-ch-poling", "uk-ch-pevensey", "uk-chl-truleigh"]
uk_east_sq = [x for k in east_keys for x in uk_sq.get(k, [])]
uk_west_sq = [x for k in west_keys for x in uk_sq.get(k, [])]

# 勝利条件の呼び名(攻める側にも知られている施設の名前)
NAME_OF = {u["id"]: u.get("name", u["id"]) for u in units}
scenario = {
    "id": "battle-of-britain-1940-08-16",
    "name": "バトル・オブ・ブリテン 1940年8月16〜18日(2人用 v0)",
    "description": (
        "ドイツ空軍は英の戦闘機軍団を地上と空で叩き、上陸の前に空を取ろうとする。第2・第3航空艦隊の爆撃機と Ju 87 が、Bf 109E に守られて"
        "第11群の区の飛行場と海岸の電探の局を狙う。英はチェーン・ホームの電探と監視隊の網で編隊を見つけ、ハリケーンとスピットファイアで迎え撃つ。"
        "電探は海の側しか見ず、低く来る編隊は近くまで見えない。Bf 109E はロンドンの上に長くはいられない。飛行場は戦力6割を割ると発着できず、"
        "電探の局は半分より壊れると見えなくなる。夜のうちに少し直る。3日間(16日・17日・18日=いちばん厳しい日)。"
        "各陣営2つの指揮区分(英:第11群の東と西、独:第2航空艦隊と第3航空艦隊)で、1対1でも2人で1つの陣営を受け持っても遊べる。"
    ),
    "notes": (
        "2人用 v0・概略図(ユーザー判断 2026-12。BOB3)。地図は概略(4km のセルで 264km × 240km)。飛行隊の割り当て・機数・独の飛行場の場所は仮置き。"
        "根拠と AI 同士の結果は docs/research/battle-of-britain-1940.md。作り直しは tools/scenarios/build_battle_of_britain_1940_08_16.py。"
    ),
    "packs": {"rules": "ww1-korea", "branches": "ww1-korea", "weapons": ["ww1-korea-generic", "naval-generic", "bob-1940"], "toe": ["ww1-korea-generic", "naval-generic", "bob-1940"]},
    "sides": [{"id": "uk", "name": "英空軍 戦闘機軍団", "nation": "uk"}, {"id": "de", "name": "ドイツ空軍", "nation": "de"}],
    "time": {"turnSeconds": 1200, "stepSeconds": 60, "startHour": 6, "startDate": "1940-08-16"},
    "visibilityMultiplier": 1,
    "map": {
        "cellSizeM": CELL,
        "legend": {"~": "sea", ".": "plain", "f": "forest", "t": "town"},
        "rows": rows,
        "places": [
            {"name": "ロンドン", "x": int(LONDON[0] * KM), "y": int(LONDON[1] * KM)},
            {"name": "ドーヴァー", "x": int(ll(1.31, 51.18)[0] * KM), "y": int(ll(1.31, 51.18)[1] * KM)},
            {"name": "カレー", "x": int(ll(1.86, 50.9)[0] * KM), "y": int(ll(1.86, 50.9)[1] * KM)},
            {"name": "イギリス海峡", "x": int(ll(0.3, 50.35)[0] * KM), "y": int(ll(0.3, 50.35)[1] * KM)},
            {"name": "ワイト島", "x": int(ll(-1.3, 50.55)[0] * KM), "y": int(ll(-1.3, 50.55)[1] * KM)},
        ],
    },
    "roads": {"nodes": {}, "edges": []},
    "rules": {
        "maxTurns": (DAY + 1) * DAYS - 1,
        "night": {"turn": DAY + 1, "hours": 10, "everyTurns": DAY + 1},
        "objectives": [],
        "victory": {
            "de": {
                "urgency": 1,
                "conditions": (
                    [{"id": k, "type": "unitLoss", "unit": u, "label": NAME_OF[u], "minLoss": 0.4, "points": 1} for k, u in sectors.items()]
                    + [{"id": "radar", "type": "unitLoss", "unit": "uk-ch-ventnor", "label": NAME_OF["uk-ch-ventnor"], "minLoss": 0.5, "points": 1}]
                    + [{"id": "uk-loss", "type": "enemyLoss", "min": 0.35, "points": 2}, {"id": "own", "type": "ownLoss", "max": 0.3, "points": 1}]
                ),
                # 区の飛行場を4つ閉じたまま(4)、英に25%の損害(2)、自軍の損害を3割までに抑えれば決定的。区の飛行場を2つ閉じて損害を与えれば限定的
                "decisive": {"minPoints": 7, "requires": ["own"]},
                "limited": {"minPoints": 4},
            },
            "uk": {
                "conditions": [
                    {"id": "de-loss", "type": "enemyLoss", "min": 0.2, "points": 3},
                    {"id": "own", "type": "ownLoss", "max": 0.25, "points": 2},
                ],
                "decisive": {"minPoints": 5, "requires": ["own", "de-loss"]},
                "limited": {"minPoints": 3, "requires": ["de-loss"]},
            },
        },
        "commandPoints": {},
        # 天候は3日とも晴れのまま(このルールパックの「曇り」は航空機が飛べない低い雲。3日とも両軍が大きく飛んだので入れない。
        # 曇り・もやの時間帯は表さない。TODO(要裏取り):日ごとの雲量。出典候補 Mason『Battle over Britain』・空軍省の作戦日誌)
        "weather": {"initial": "clear", "changeChancePerHour": 0, "minHoursBetweenChanges": 4, "improveChance": 0.6, "allowed": ["clear"]},
        "air": {},
        "reinforcements": [],
        # 上空直衛は守る飛行場から 40km まで迎え撃ちに出て、持ち場は敵の来る向きへ 15km 前に出す(戦闘機の行動半径が短いので浅く)
        "airCap": {"pursuitM": 40000, "stationM": 15000},
        # Bf 109E は爆撃機について行く(近接の護衛。8月の独の戦い方)。爆撃機の速さと高さに縛られて空戦の力が落ちる(倍率は仮置き。
        # 近接の護衛を命じられた独の戦闘機乗りの不満はよく知られる。TODO(要裏取り):Price『The Hardest Day』・Bungay『The Most Dangerous Enemy』)
        "airEscort": {"combatMultiplier": 0.6},
        # 夜のうちに傷んだ機を直し、補充の機を受け取る(仮置き。8月の英の戦闘機の生産は1日に十数機、独の可動率は傷んだ機の修理で戻った。TODO(要裏取り):
        # 英の公式戦史『The Defence of the United Kingdom』の生産と損失の表、Wood & Dempster『The Narrow Margin』)
        "airNightRepair": {"uk": 0.1, "de": 0.06},
        # 独は英の飛行場と電探の局の場所を知っていた(監視隊の見張りの網は知らない)
        "knownAtStart": [{"side": "de", "unitId": x} for x in uk_sites],
    },
    "historicalOutcome": {
        "winner": "uk",
        "level": "limited",
        "summary": (
            "16日に Ju 87 がタングミアとヴェントナーの電探を叩き、18日(いちばん厳しい日)にはケンリー・ビギン・ヒル・ソーニー島・フォードが叩かれたが、"
            "戦闘機軍団は崩れなかった。18日の Ju 87 は大きな損害を出し、以後英の上から引いた。損害は資料で大きく割れる(調査メモの3)。"
        ),
    },
    "units": units,
    "depots": [],
    "formations": {
        "uk-fc": {"name": "戦闘機軍団", "side": "uk", "units": []},
        "uk-11e": {"name": "第11群(東:ケント・エセックス)", "side": "uk", "parent": "uk-fc", "units": uk_east_sq + east_sites + east_radar + roc[7:]},
        "uk-11w": {"name": "第11群(西:サセックス・サリー)と第10群の手当て", "side": "uk", "parent": "uk-fc", "units": uk_west_sq + west_sites + west_radar + roc[:7]},
        "de-lw": {"name": "ドイツ空軍(西部)", "side": "de", "units": []},
        "de-lf2": {"name": "第2航空艦隊", "side": "de", "parent": "de-lw", "units": de2_fighters + de2_zerst + de2_bombers},
        "de-lf3": {"name": "第3航空艦隊", "side": "de", "parent": "de-lw", "units": de3_fighters + de3_bombers},
    },
    "commands": [
        {"id": "uk-11e", "side": "uk", "name": "第11群(東)", "formations": ["uk-11e"]},
        {"id": "uk-11w", "side": "uk", "name": "第11群(西)", "formations": ["uk-11w"]},
        {"id": "de-lf2", "side": "de", "name": "第2航空艦隊", "formations": ["de-lf2"]},
        {"id": "de-lf3", "side": "de", "name": "第3航空艦隊", "formations": ["de-lf3"]},
    ],
}
apply_historical_commanders(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"wrote {OUT.relative_to(ROOT)}({len(units)} 部隊)")
print("\n".join(rows))
