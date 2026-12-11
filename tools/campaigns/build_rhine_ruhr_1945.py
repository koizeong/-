#!/usr/bin/env python3
"""
ライン川の渡河とルール包囲(1945年3月23日〜4月18日)の戦役ファイル(v0・概略図)を作る。

    python3 tools/campaigns/build_rhine_ruhr_1945.py

出力: data/campaigns/rhine-ruhr-1945.json

3月23日の夜、英第21軍集団(モントゴメリー)がヴェーゼルの両側でライン川を渡り(プランダー作戦)、翌朝に英第6・米第17空挺師団が東岸に降りた(ヴァーシティ作戦)。
南ではレマーゲンの橋頭堡(米第1軍)とオッペンハイムの渡河(米第3軍、22日)から、米第1軍が東へ突き、北の米第9軍と4月1日にリップシュタットで手をつないだ。
ルール地方の独B軍集団(モーデル)は包まれ、18日に降伏した(約32万人)。
根拠と残りの裏取りは docs/research/rhine-ruhr-1945.md。この環境では資料を確かめられず、一般に知られた経過の概略から組み立てた。

部隊の単位:**1個の部隊をおおよそ1個師団**(国ごとの実数の編制表)。歩兵師団=歩兵連隊・旅団1つ、機甲師団=戦車大隊と機甲歩兵大隊の組、
空挺師団=空挺歩兵連隊・空挺旅団。独の師団は弱った師団が多く、国民擲弾兵連隊を戦力5割で代える。
1段階は3日(3月23日を1日目として9段階で4月19日まで)。
"""

import json
from collections import OrderedDict as L
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/campaigns/rhine-ruhr-1945.json"

START = date(1945, 3, 23)
DAYS_PER_STAGE = 3
STAGES = 9


def stage_of(d: date) -> int:
    return (d - START).days // DAYS_PER_STAGE + 1


def km(lat: float, lon: float) -> tuple[float, float]:
    """緯度経度から、戦役地図の上のおおよその km(経度1度は北緯51度で約70km、緯度1度は約111km)"""
    return round((lon - 6.0) * 70, 1), round((lat - 50.3) * 111, 1)


F = "western-farmland"
# 地域:名前、緯度、経度、補給の源、始めの持ち主、航空基地。座標は町の記事の概略(TODO(要裏取り))
REGIONS = [
    # ライン川の西岸(連合軍)
    ("xanten", "クサンテン・ライン川の西岸(第21軍集団)", 51.66, 6.45, "al", "al", True),
    ("rheinberg", "ラインベルク(米第9軍の渡河点)", 51.55, 6.60, "al", "al", False),
    ("koeln-w", "ケルンの西岸(米第1軍)", 50.94, 6.85, "al", "al", True),
    ("remagen", "レマーゲンの橋頭堡", 50.58, 7.25, "al", "al", False),
    # ライン川の東岸(北)
    ("wesel", "ヴェーゼル", 51.66, 6.62, None, "de", False),
    ("diersfordt", "ディールスフォルトの森(ヴァーシティの降下地帯)", 51.69, 6.55, None, "de", False),
    ("bocholt", "ボーホルト", 51.84, 6.61, None, "de", False),
    ("dorsten", "ドルステン(リッペ川)", 51.66, 6.96, None, "de", False),
    ("haltern", "ハルテルン", 51.74, 7.18, None, "de", False),
    ("muenster", "ミュンスター", 51.96, 7.63, "de", "de", False),
    ("hamm", "ハム(鉄道の要)", 51.68, 7.82, None, "de", False),
    ("lippstadt", "リップシュタット(包囲の輪が閉じた所)", 51.67, 8.35, None, "de", False),
    ("paderborn", "パーダーボルン(ゼンネの練兵場)", 51.72, 8.75, "de", "de", True),
    # ルール地方
    ("duisburg", "デュイスブルク", 51.43, 6.76, None, "de", False),
    ("essen", "エッセン", 51.46, 7.01, None, "de", False),
    ("dortmund", "ドルトムント", 51.51, 7.47, None, "de", False),
    ("wuppertal", "ヴッパータール", 51.26, 7.15, None, "de", False),
    ("hagen", "ハーゲン", 51.36, 7.47, None, "de", False),
    ("koeln-e", "ケルンの東岸(ジーク川の北)", 50.93, 7.05, None, "de", False),
    # ザウアーラントとジーゲン(南の包囲の腕)
    ("siegburg", "ジーク川(ジークブルク)", 50.80, 7.21, None, "de", False),
    ("altenkirchen", "アルテンキルヒェン(ヴェスターヴァルト)", 50.69, 7.65, None, "de", False),
    ("siegen", "ジーゲン", 50.87, 8.02, None, "de", False),
    ("winterberg", "ヴィンターベルク(ザウアーラント)", 51.19, 8.53, None, "de", False),
    ("marburg", "マールブルク", 50.81, 8.77, None, "de", False),
    ("brilon", "ブリロン", 51.40, 8.57, None, "de", False),
    ("kassel", "カッセル(東の後方)", 51.31, 9.49, "de", "de", False),
]

LINKS = [
    ("xanten", "wesel", "road"), ("xanten", "diersfordt", "road"), ("xanten", "rheinberg", "road"), ("rheinberg", "wesel", "road"),
    ("rheinberg", "duisburg", "track"), ("koeln-w", "rheinberg", "road"), ("koeln-w", "remagen", "road"), ("koeln-w", "koeln-e", "track"),
    ("remagen", "siegburg", "road"), ("remagen", "altenkirchen", "road"),
    ("diersfordt", "wesel", "road"), ("diersfordt", "bocholt", "road"), ("wesel", "bocholt", "road"), ("wesel", "dorsten", "road"),
    ("wesel", "duisburg", "road"), ("bocholt", "haltern", "road"), ("bocholt", "muenster", "road"), ("dorsten", "haltern", "road"),
    ("dorsten", "essen", "road"), ("haltern", "muenster", "road"), ("haltern", "dortmund", "road"), ("haltern", "hamm", "road"),
    ("muenster", "hamm", "rail"), ("hamm", "dortmund", "rail"), ("hamm", "lippstadt", "rail"), ("lippstadt", "paderborn", "rail"),
    ("lippstadt", "brilon", "road"), ("paderborn", "brilon", "road"), ("paderborn", "kassel", "rail"),
    ("duisburg", "essen", "rail"), ("essen", "dortmund", "rail"), ("essen", "wuppertal", "rail"), ("dortmund", "hagen", "rail"),
    ("wuppertal", "hagen", "rail"), ("wuppertal", "koeln-e", "rail"), ("hagen", "siegen", "road"), ("hagen", "winterberg", "track"),
    ("koeln-e", "siegburg", "road"), ("siegburg", "siegen", "road"), ("siegburg", "altenkirchen", "road"), ("altenkirchen", "siegen", "road"),
    ("altenkirchen", "marburg", "road"), ("siegen", "winterberg", "track"), ("siegen", "marburg", "road"), ("marburg", "brilon", "road"),
    ("marburg", "kassel", "rail"), ("winterberg", "brilon", "road"), ("brilon", "kassel", "road"), ("dortmund", "lippstadt", "road"),
]
# 築城した地域:ライン川の東岸の陣地は薄かった。ルールの市街は瓦礫の町(塹壕線で表す。TODO(要裏取り))
FORTIFIED = ["essen", "dortmund", "duisburg"]

US_INF = "us-ir-1944"
US_TK = "us-tank-bn-1944"
US_AIB = "us-armd-inf-bn-1944"
US_ABN = "us-pir-1944"
UK_BDE = "uk-inf-bde-1944"
UK_ARMD = "uk-armd-regt-sherman-1944"
UK_PARA = "uk-para-bde-1944"
VGR = "de-vgr-1944"
FJR = "de-fjr-1944"
PG = "de-pzgr-regt-1944"
PZ = "de-pz4-abt-1944"
STUG = "de-stug-brigade-1944"
DE_STR = 0.5


def formation(fid, side, name, region, units, arrive=None, training=None, strength=None, **extra):
    f = L([("id", fid), ("side", side), ("name", name), ("region", region)])
    if arrive:
        f["arriveStage"] = stage_of(arrive)
    f.update(extra)
    out = []
    for u, toe in units:
        d = L([("id", f"{fid}-{u}"), ("toe", toe)])
        if training:
            d["training"] = training
        st = strength if strength is not None else (DE_STR if side == "de" else None)
        if st:
            d["strength"] = st
        out.append(d)
    f["units"] = out
    return f


def inf(n, toe=US_INF):
    return [(f"i{i + 1}", toe) for i in range(n)]


def armored(n):
    return [u for i in range(n) for u in ((f"tk{i + 1}", US_TK), (f"ai{i + 1}", US_AIB))]


def uk_armd(n):
    return [u for i in range(n) for u in ((f"ar{i + 1}", UK_ARMD), (f"ib{i + 1}", UK_BDE))]


def panzer(n):
    return [u for i in range(n) for u in ((f"pz{i + 1}", PZ), (f"pg{i + 1}", PG))]


D24 = date(1945, 3, 24)
FORMATIONS = [
    # ===== 連合軍 =====
    # 英第21軍集団:英第2軍(第12・第30軍団、ヴェーゼルの北と南)、カナダ第1軍(北の翼)、米第9軍(シンプソン。ヴェーゼルの南のラインベルク)
    formation("al-30c", "al", "英第30軍団(第51・第43・第3カナダ歩兵師団)", "xanten", inf(3, UK_BDE), training="veteran"),
    formation("al-12c", "al", "英第12軍団(第15歩兵・第7機甲師団)", "xanten", inf(1, UK_BDE) + uk_armd(1), training="veteran"),
    formation("al-gds", "al", "近衛機甲師団・第11機甲師団", "xanten", uk_armd(2), arrive=date(1945, 3, 26), training="veteran"),
    # ヴァーシティ作戦:英第6・米第17空挺師団が24日の朝にディールスフォルトの森へ降りた
    formation("al-6ab", "al", "英第6空挺師団", "diersfordt", [("p1", UK_PARA), ("p2", UK_PARA)], arrive=D24, training="veteran", landing=True),
    formation("al-17ab", "al", "米第17空挺師団", "diersfordt", [("p1", US_ABN), ("p2", US_ABN)], arrive=D24, training="regular", landing=True),
    formation("al-9a-16c", "al", "米第16軍団(第30・第79歩兵師団)", "rheinberg", inf(2), training="veteran"),
    formation("al-9a-19c", "al", "米第19軍団(第2機甲・第8機甲・第83歩兵師団)", "rheinberg", armored(2) + inf(1), arrive=date(1945, 3, 27), training="veteran"),
    formation("al-9a-13c", "al", "米第13軍団(第5機甲・第84・第102歩兵師団)", "rheinberg", armored(1) + inf(2), arrive=date(1945, 3, 29), training="regular"),
    # 米第12軍集団の米第1軍(ホッジス):レマーゲンの橋頭堡から(第3軍団・第5軍団・第7軍団。第3機甲師団がパーダーボルンへ)
    formation("al-1a-7c", "al", "米第7軍団(第3機甲・第1・第104歩兵師団)", "remagen", armored(1) + inf(2), training="veteran"),
    formation("al-1a-3c", "al", "米第3軍団(第7機甲・第9・第99歩兵師団)", "remagen", armored(1) + inf(2), training="veteran"),
    formation("al-1a-5c", "al", "米第5軍団(第9機甲・第2歩兵師団)", "remagen", armored(1) + inf(1), training="veteran"),
    # ケルンの西岸の米第15軍の一部(包囲の西を押さえた)
    formation("al-15a", "al", "米第15軍の一部(第18空挺軍団の歩兵師団)", "koeln-w", inf(2), training="regular"),
    # ===== 独軍 =====
    # H軍集団(ブラスコヴィッツ)の第1降下猟兵軍:ヴェーゼルの対岸。第47装甲軍団(第116装甲・第15装甲擲弾兵師団)が予備
    formation("de-1fja", "de", "第1降下猟兵軍(第2降下猟兵軍団)", "wesel", [("f1", FJR), ("f2", FJR), ("f3", FJR)], training="regular"),
    formation("de-diers", "de", "ディールスフォルトの守備隊(第84歩兵師団)", "diersfordt", inf(1, VGR), training="green"),
    formation("de-47pzk", "de", "第47装甲軍団(第116装甲・第15装甲擲弾兵師団)", "bocholt", panzer(2), training="veteran"),
    formation("de-86k", "de", "第86軍団", "dorsten", inf(2, VGR), training="regular"),
    # B軍集団(モーデル):第5装甲軍(ルール)・第15軍(ジーク川・レマーゲンの前)
    formation("de-5pza", "de", "第5装甲軍(ルールの北)", "duisburg", inf(3, VGR), training="regular"),
    formation("de-5pza-e", "de", "第5装甲軍(エッセン)", "essen", inf(2, VGR), training="regular"),
    formation("de-63k", "de", "第63軍団(ドルトムント)", "dortmund", inf(2, VGR), training="green"),
    formation("de-15a", "de", "第15軍(ジーク川)", "siegburg", inf(3, VGR) + panzer(1), training="regular"),
    formation("de-15a-s", "de", "第15軍の南(ヴェスターヴァルト)", "altenkirchen", inf(2, VGR) + [("pz1", PZ)], training="regular"),
    formation("de-53k", "de", "第53軍団(ケルンの東岸)", "koeln-e", inf(2, VGR), training="green"),
    formation("de-pzlehr", "de", "装甲教導師団・第9装甲師団の残り", "siegen", panzer(1) + [("sg1", STUG)], training="veteran"),
    formation("de-hagen", "de", "ハーゲン・ヴッパータールの守備隊(国民突撃隊)", "hagen", inf(2, VGR), training="green"),
    formation("de-wupper", "de", "ヴッパータールの守備隊", "wuppertal", inf(1, VGR), training="green"),
    # 包囲を破ろうとした戦闘団・パーダーボルンの SS 装甲補充旅団「ヴェストファーレン」(ゼンネの練兵場の戦車学校)
    formation("de-sennelager", "de", "SS 装甲補充旅団「ヴェストファーレン」", "paderborn", panzer(1), training="green"),
    # 第11軍(ハルツ):4月に東で作られた(TODO(要裏取り))
    formation("de-11a", "de", "第11軍", "kassel", inf(2, VGR), arrive=date(1945, 4, 4), training="green"),
]


def cond(cid, region, points):
    return L([("id", cid), ("type", "region"), ("region", region), ("points", points)])


def loss(cid, mx, points):
    return L([("id", cid), ("type", "lossRatio"), ("max", mx), ("points", points)])


# 勝利の条件(ゲームの決め方)。連合:リップシュタットで輪を閉じてルールの3つの町を取れば決定的、輪を閉じれば限定的。
# 独:ヴェーゼルとジーク川の線を守れば決定的、ルールの町を守れば限定的
VICTORY = L([
    ("al", L([
        ("conditions", [cond("lippstadt", "lippstadt", 4), cond("wesel", "wesel", 2), cond("essen", "essen", 2), cond("dortmund", "dortmund", 2),
                        cond("duisburg", "duisburg", 1), cond("paderborn", "paderborn", 2), cond("muenster", "muenster", 1), cond("siegen", "siegen", 1),
                        loss("loss", 1.0, 2)]),
        ("decisive", L([("minPoints", 14), ("requires", ["lippstadt", "essen", "dortmund"])])),
        ("limited", L([("minPoints", 8), ("requires", ["lippstadt"])])),
    ])),
    ("de", L([
        ("conditions", [cond("wesel", "wesel", 3), cond("siegburg", "siegburg", 2), cond("essen", "essen", 2), cond("dortmund", "dortmund", 2),
                        cond("lippstadt", "lippstadt", 2), loss("loss", 1.0, 2)]),
        ("decisive", L([("minPoints", 9), ("requires", ["wesel", "siegburg"])])),
        ("limited", L([("minPoints", 5), ("requires", ["essen"])])),
    ])),
])

# 航空隊(編隊1つ=実機約40機。数は TODO(要裏取り))
#  - 連合:英第2戦術空軍・米第9空軍(第9・第29戦術航空軍団)。空はほぼ連合のもの
#  - 独:西方航空軍の残り(燃料がなかった)
AIR_WINGS = [
    L([("id", "al-2taf"), ("side", "al"), ("name", "英第2戦術空軍"), ("base", "xanten"), ("rangeKm", 300), ("fighters", 6), ("strike", 8)]),
    L([("id", "al-9af"), ("side", "al"), ("name", "米第9空軍(第9・第29戦術航空軍団)"), ("base", "koeln-w"), ("rangeKm", 300), ("fighters", 8), ("strike", 10)]),
    L([("id", "de-lwkw"), ("side", "de"), ("name", "西方航空軍の残り"), ("base", "paderborn"), ("rangeKm", 250), ("fighters", 2), ("strike", 1)]),
]


def build():
    regions = L()
    control = L()
    for rid, name, lat, lon, supply, owner, airbase in REGIONS:
        x, y = km(lat, lon)
        r = L([("name", name), ("x", x), ("y", y), ("biome", F)])
        if supply:
            r["supply"] = supply
        if airbase:
            r["airbase"] = True
        if rid in FORTIFIED:
            r["fortified"] = L([("works", "trench"), ("side", "de")])
        regions[rid] = r
        control[rid] = owner
    return L([
        ("id", "rhine-ruhr-1945"),
        ("name", "ライン川の渡河とルール包囲(1945年3〜4月)"),
        ("description",
         "英第21軍集団がヴェーゼルでライン川を渡り、空挺の2個師団が東岸に降りる。南ではレマーゲンの橋頭堡から米第1軍が東へ突く。"
         "北と南の腕がリップシュタットで手をつなげば、ルール地方の独B軍集団は袋の中。独軍は燃料も補充もなく、ルールの町で粘る。1段階は3日、9段階。v0・概略図(師団の数・日付の多くは要裏取り)"),
        ("notes", "根拠は docs/research/rhine-ruhr-1945.md。作り直しは tools/campaigns/build_rhine_ruhr_1945.py。部隊1つ≒1個師団(国ごとの実数の編制表)。"
                  "ヴァーシティ作戦の降下は上陸の増援。米第3軍(オッペンハイム)・カナダ第1軍は表していない"),
        ("era", "1944-west"),
        ("sides", [L([("id", "al"), ("name", "連合軍")]), L([("id", "de"), ("name", "ドイツ軍")])]),
        ("calendar", L([("startDate", START.isoformat()), ("daysPerStage", DAYS_PER_STAGE), ("stages", STAGES)])),
        # 3月下旬〜4月の晴れと曇り(仮置き)
        ("weather", [L([("stage", 1), ("weather", "clear")]), L([("stage", 3), ("weather", "overcast")]), L([("stage", 5), ("weather", "rain")]),
                     L([("stage", 6), ("weather", "clear")])]),
        ("regions", regions),
        ("links", [L([("a", a), ("b", b), ("kind", k)]) for a, b, k in LINKS]),
        ("control", control),
        ("formations", FORMATIONS),
        ("airWings", AIR_WINGS),
        ("rules", L([
            # 補充:独はもうなく、連合は補充兵から(仮置き)
            ("replacementBySide", L([("de", 0.0), ("al", 0.03)])),
            # 独の燃料と弾薬:ルールの工場と鉄道は爆撃で止まっていた(仮置き)
            ("stockCap", L([("de", L([("ammo", 0.6), ("fuel", 0.3)]))])),
            ("air", L([("airOps", L([("aircraftPerGroup", L([("fighter", 4), ("strike", 8)])), ("fighterToe", "gen_air_fighter"), ("strikeToe", "gen_air_bomber")]))])),
        ])),
        ("historicalOutcome", L([
            ("winner", "al"),
            ("level", "decisive"),
            ("summary", "プランダー作戦とヴァーシティ作戦でヴェーゼルの橋頭堡を築き、米第9軍と米第1軍が4月1日にリップシュタットで手をつないだ。"
                        "ルールの包囲の中の B 軍集団は18日に降伏し、約32万人が捕虜になった。モーデルは21日に自決した"),
        ])),
        ("victory", VICTORY),
    ])


if __name__ == "__main__":
    from artillery import add_artillery
    from historical_commanders import apply as apply_commanders

    OUT.write_text(json.dumps(apply_commanders(add_artillery(build(), {"al": "us-divarty-1944", "de": "de-art-regt-1944"})), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"書き出し: {OUT.relative_to(ROOT)}")
