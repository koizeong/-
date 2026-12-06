#!/usr/bin/env python3
"""
オリンピック作戦(1945年11月の南九州上陸。計画だけで実行されなかった架空の戦い)の戦役ファイル(v0・概略図)を作る。

    python3 tools/campaigns/build_olympic_1945.py

出力: data/campaigns/olympic-1945.json

米第6軍が南九州の3か所(西の串木野、南の有明湾=志布志、東の宮崎)に3個師団ずつ上がり、鹿児島湾と飛行場のある南九州を押さえようとする。
日本の第16方面軍は「決号作戦」で、上陸の地点に兵力を集めて海岸で戦う。
根拠と残りの裏取りは docs/research/olympic-1945.md。この環境では資料のページを直接読めず、検索結果の要約だけで組み立てた。

部隊の単位:1個の部隊をおおよそ1個師団(連隊の編制表で代える)。上陸は戦役の上陸の増援(landing)で表す(敵がいれば次の段階に攻め手として戦う)。
1段階は3日(10月29日を1日目として10段階で11月27日まで)。上陸の日(X 日)は11月1日=2段階目。
"""

import json
from collections import OrderedDict as L
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/campaigns/olympic-1945.json"

START = date(1945, 10, 29)
DAYS_PER_STAGE = 3
STAGES = 10
X_DAY = date(1945, 11, 1)


def stage_of(d: date) -> int:
    return (d - START).days // DAYS_PER_STAGE + 1


def km(lat: float, lon: float) -> tuple[float, float]:
    """緯度経度から、戦役地図の上のおおよその km(経度1度は北緯32度で約94km、緯度1度は約111km)"""
    return round((lon - 130.0) * 94, 1), round((lat - 31.2) * 111, 1)


# 地域:名前、緯度、経度、地形の傾向、補給の源、始めの持ち主。上陸の3地点は米の補給の源(上がって押さえると、そこから補給が届く)
REGIONS = [
    ("kushikino", "串木野・川内(西の上陸)", 31.72, 130.27, "western-farmland", "us", "jp"),
    ("ariake", "有明湾・志布志(南の上陸)", 31.48, 131.10, "western-farmland", "us", "jp"),
    ("miyazaki", "宮崎(東の上陸)", 31.91, 131.42, "western-farmland", "us", "jp"),
    ("kagoshima", "鹿児島", 31.60, 130.56, "western-farmland", None, "jp"),
    ("kokubu", "国分(鹿児島湾の奥)", 31.74, 130.76, "western-farmland", None, "jp"),
    ("kanoya", "鹿屋(飛行場)", 31.38, 130.85, "western-farmland", None, "jp"),
    ("miyakonojo", "都城", 31.72, 131.06, "western-farmland", None, "jp"),
    ("izumi", "出水", 32.09, 130.35, "western-farmland", None, "jp"),
    ("hitoyoshi", "人吉", 32.21, 130.76, "western-farmland", None, "jp"),
    ("tsuno", "都農", 32.25, 131.56, "western-farmland", None, "jp"),
    # 第9軍団が X+4 に上がる薩摩半島の南端(中。historyofwar.org の要約。2026-12 の点検で足した)。上陸の地点なので米の補給の源
    ("satsuma-s", "指宿・開聞岳(薩摩半島の南)", 31.25, 130.60, "western-farmland", "us", "jp"),
    # 日本の補給の源(北)
    ("kumamoto", "熊本(北の補給)", 32.80, 130.71, "western-farmland", "jp", "jp"),
    ("nobeoka", "延岡(北の補給)", 32.58, 131.66, "western-farmland", "jp", "jp"),
]

LINKS = [
    ("kushikino", "kagoshima", "road"),
    ("kushikino", "izumi", "road"),
    ("kushikino", "satsuma-s", "road"),
    ("satsuma-s", "kagoshima", "road"),
    ("kagoshima", "kokubu", "road"),
    ("kokubu", "kanoya", "road"),
    ("kokubu", "miyakonojo", "road"),
    ("kokubu", "hitoyoshi", "road"),
    ("kanoya", "ariake", "road"),
    ("ariake", "miyakonojo", "road"),
    ("miyakonojo", "miyazaki", "road"),
    ("miyazaki", "tsuno", "road"),
    ("tsuno", "nobeoka", "road"),
    ("tsuno", "hitoyoshi", "track"),
    ("izumi", "hitoyoshi", "road"),
    ("izumi", "kumamoto", "rail"),
    ("hitoyoshi", "kumamoto", "rail"),
    ("nobeoka", "kumamoto", "track"),
]

US = "us-ir-1944"
US_TK = "us-tank-bn-1945"
JP = "jp-inf-regt-1944"
JP_TK = "jp-tank-regt-1945"
# 砲兵(2026-12 の点検で足した。前は砲兵がなく、連隊の中の砲だけだった)。部隊1つ≒1個師団(連隊の編制表で代える)の縮め方に合わせ、
# 米は1個軍団(3個師団)ごとに師団砲兵1つ(105mm の大隊3つ・155mm の大隊1つ)と、軍団の重砲に 155mm の大隊1つ。
# 海兵の師団砲兵も米陸軍の師団砲兵で代える。日本は軍ごとに野砲兵の大隊1つ(1945年の沿岸の師団の砲兵は薄かった)。
# TODO(要裏取り):第6軍の軍団砲兵の数と、第16方面軍の独立の砲兵(出典候補:Skates『The Invasion of Japan』、『戦史叢書 本土決戦準備〈2〉九州の防衛』)
US_ART = "us-divarty-1944"
US_HVY = "us-fa-bn-155"
JP_ART = "jp-field-art-bn-1941"
JP_HVY = "jp-how-bn-150"


def formation(fid: str, side: str, name: str, region: str, units: list[tuple], arrive: date | None = None, training: str | None = None, landing: bool = False):
    t = [("training", training)] if training else []
    f = L([("id", fid), ("side", side), ("name", name), ("region", region)])
    if arrive:
        f["arriveStage"] = stage_of(arrive)
    if landing:
        f["landing"] = True
    # units の要素は (名前, 編制表) か (名前, 編制表, 戦力)。独立混成旅団は師団の半分ほどの戦力で表す
    f["units"] = [L([("id", f"{fid}-{u[0]}"), ("toe", u[1])] + t + ([("strength", u[2])] if len(u) > 2 else [])) for u in units]
    return f


FORMATIONS = [
    # ---- 米軍(第6軍)----
    # 2026-12 の点検で軍団と師団の名前・第9軍団の上がる所を直した(中。Wikipedia『Operation Downfall order of battle』・
    # historyofwar.org『Allied plans for Olympic and Coronet』・Arens『Olympic vs Ketsu-Go』の要約)
    # 西の串木野:第5水陸両用軍団(第2・第3・第5海兵師団)、X 日
    formation("us-vac", "us", "第5水陸両用軍団(第2・第3・第5海兵)", "kushikino", [("2mar", US), ("3mar", US), ("5mar", US), ("art", US_ART), ("hvy", US_HVY)], arrive=X_DAY, training="veteran", landing=True),
    # 南の有明湾:第11軍団(アメリカル・第43歩兵・第1騎兵)、X 日
    formation("us-south", "us", "第11軍団(アメリカル・第43歩兵・第1騎兵)", "ariake", [("amer", US), ("43", US), ("1cav", US), ("tk", US_TK), ("art", US_ART), ("hvy", US_HVY)], arrive=X_DAY, training="veteran", landing=True),
    # 東の宮崎:第1軍団(第25・第33・第41歩兵)、X 日
    formation("us-east", "us", "第1軍団(第25・第33・第41歩兵)", "miyazaki", [("25", US), ("33", US), ("41", US), ("tk", US_TK), ("art", US_ART), ("hvy", US_HVY)], arrive=X_DAY, training="veteran", landing=True),
    # 洋上の予備の第9軍団(第81・第98歩兵ほか)は X+4 に薩摩半島の南端に上がる(使われなければ。中)。3つめの師団は資料で割れる(第77師団か。TODO)
    formation("us-follow", "us", "第9軍団(第81・第98歩兵ほか。洋上の予備)", "satsuma-s", [("81", US), ("98", US), ("d3", US), ("art", US_ART)], arrive=date(1945, 11, 5), training="regular", landing=True),
    # 予備:第11空挺師団・第77歩兵師団ほか(資料で割れる)。上がる日・場所は TODO(要裏取り)。ここでは11月7日に有明湾。
    # 第40歩兵師団・第158連隊戦闘団は X−5 に沖の島々(甑島・種子島・屋久島)を取る(中)が、島は地図にないので入れていない
    formation("us-reserve", "us", "第6軍の予備(第11空挺・第77歩兵ほか)", "ariake", [("11ab", US), ("77", US)], arrive=date(1945, 11, 7), training="regular", landing=True),
    # ---- 日本軍(第16方面軍)----
    # 2026-12 の点検で師団の番号と置き場所を資料に合わせた(中。Wikipedia『Operation Downfall order of battle』と各師団・軍の記事、
    # Arens の要約)。南九州は10個師団・独立混成旅団2つ・戦車旅団2つと戦車連隊1つ。第40軍(約8万5千人)・第57軍の沿岸の師団は
    # 1945年に作った予備役・学徒の多い師団(未熟)。独立混成旅団は師団の半分の戦力で表す
    # 第40軍(南西):第303師団(川内)・第206師団(吹上)が西の海岸、第146師団と第125独立混成旅団が薩摩半島の南、第77師団と戦車連隊1つが後ろ
    formation("jp-40army-coast", "jp", "第40軍 第303・第206師団(川内・吹上)", "kushikino", [("303", JP), ("206", JP)], training="green"),
    formation("jp-40army-south", "jp", "第40軍 第146師団・第125独立混成旅団(薩摩半島の南)", "satsuma-s", [("146", JP), ("125imb", JP, 0.5)], training="green"),
    formation("jp-40army", "jp", "第40軍 第77師団(鹿児島)", "kagoshima", [("77", JP), ("tk", JP_TK), ("art", JP_ART)], training="regular"),
    # 第57軍:有明湾(志布志)に第86師団と第98独立混成旅団、宮崎に第154・第156・第212師団(約5万5千人)、後ろに第25師団と第5・第6戦車旅団
    formation("jp-ariake", "jp", "第57軍 第86師団・第98独立混成旅団(有明湾)", "ariake", [("86", JP), ("98imb", JP, 0.5)], training="green"),
    formation("jp-miyazaki", "jp", "第57軍 第154・第156・第212師団(宮崎)", "miyazaki", [("154", JP), ("156", JP), ("212", JP)], training="green"),
    formation("jp-reserve", "jp", "第57軍 第25師団・第5・第6戦車旅団(都城)", "miyakonojo", [("25", JP), ("5tkb", JP_TK), ("6tkb", JP_TK), ("art", JP_ART)], training="regular"),
    # 第216師団:置き場所は資料で読み取れなかった(第16方面軍の予備か)。ここでは熊本。TODO(要裏取り)。方面軍の重砲もここに置く(数は TODO)
    formation("jp-216", "jp", "第216師団(方面軍の予備か)", "kumamoto", [("216", JP), ("hvy", JP_HVY)], training="regular"),
]


def cond(cid: str, region: str, points: int):
    return L([("id", cid), ("type", "region"), ("region", region), ("points", points)])


def loss(cid: str, mx: float, points: int):
    return L([("id", cid), ("type", "lossRatio"), ("max", mx), ("points", points)])


# 勝利の条件(ゲームの決め方。計画の目的=鹿児島湾と南九州の飛行場を押さえる、から)
VICTORY = L(
    [
        (
            "us",
            L(
                [
                    ("conditions", [cond("kagoshima", "kagoshima", 3), cond("kanoya", "kanoya", 3), cond("miyakonojo", "miyakonojo", 2), cond("miyazaki", "miyazaki", 2), cond("kokubu", "kokubu", 2), cond("kushikino", "kushikino", 1), loss("loss", 1, 2)]),
                    ("decisive", L([("minPoints", 11), ("requires", ["kagoshima", "kanoya", "miyazaki"])])),
                    ("limited", L([("minPoints", 6), ("requires", [])])),
                ]
            ),
        ),
        (
            "jp",
            L(
                [
                    ("conditions", [cond("kagoshima", "kagoshima", 3), cond("kanoya", "kanoya", 2), cond("miyakonojo", "miyakonojo", 2), cond("ariake", "ariake", 1), cond("miyazaki", "miyazaki", 1), loss("loss", 1.5, 2)]),
                    ("decisive", L([("minPoints", 8), ("requires", ["kagoshima", "kanoya"])])),
                    ("limited", L([("minPoints", 4), ("requires", [])])),
                ]
            ),
        ),
    ]
)

# 築城した地域(日本軍が守るときだけ)。決号作戦は上陸の海岸での決戦を方針とし、宮崎(主な上陸と見込んだ所)・有明湾・
# 薩摩半島の西の海岸に陣地を築いた(英語版 Wikipedia『Operation Downfall』・Arens『Ketsu-Go』の章の要約。
# 準備は遅れていた、という話もある)ので、3か所の上陸の海岸を塹壕線にした。
# 坑道陣地(洞窟・地下壕)を内陸のどこに掘ったかは確かめられず入れていない
# TODO(要裏取り):第16方面軍の陣地の位置と出来上がり具合(出典候補:『戦史叢書 本土決戦準備〈2〉九州の防衛』、
# Skates『The Invasion of Japan』、Drea『Japan's Imperial Army』)
FORTIFIED = {"kushikino": "trench", "ariake": "trench", "miyazaki": "trench", "satsuma-s": "trench"}


# 特攻の航空隊(ユーザー判断で入れた):決号作戦では数千機を上陸の船団に向ける計画だった(機数・基地は TODO(要裏取り):
# 『戦史叢書 本土決戦準備〈2〉九州の防衛』、Giangreco『Hell to Pay』)。上陸の増援を狙い、届いた編隊は帰らない(作戦の層)。
# 米の航空は数が確かめられず入れていない(前のまま)
AIRBASES = {"kumamoto"}
AIR_WINGS = [
    L([("id", "jp-kamikaze"), ("side", "jp"), ("name", "特攻の航空隊(決号作戦。九州)"), ("base", "kumamoto"), ("rangeKm", 400), ("fighters", 0), ("strike", 8), ("kamikaze", True)]),
]


def build():
    regions = L()
    control = L()
    for rid, name, lat, lon, biome, supply, owner in REGIONS:
        x, y = km(lat, lon)
        r = L([("name", name), ("x", x), ("y", y), ("biome", biome)])
        if supply:
            r["supply"] = supply
        if rid in AIRBASES:
            r["airbase"] = True
        if rid in FORTIFIED:
            r["fortified"] = L([("works", FORTIFIED[rid]), ("side", "jp")])
        regions[rid] = r
        control[rid] = owner
    return L(
        [
            ("id", "olympic-1945"),
            ("name", "オリンピック作戦(1945年11月・架空)"),
            (
                "description",
                "実行されなかった南九州上陸の計画。米第6軍が串木野・有明湾・宮崎の3か所に上がり、洋上の予備の第9軍団が薩摩半島の南に続いて、鹿児島湾と飛行場を押さえようとする。"
                "日本の第16方面軍は上陸の地点に兵力を集めて海岸で戦う。1段階は3日、10段階。架空の戦い・v0・概略図(兵力の割り振りの多くは要裏取り)",
            ),
            ("notes", "根拠は docs/research/olympic-1945.md。作り直しは tools/campaigns/build_olympic_1945.py。部隊1つ≒1個師団。米の航空は入れていない(TODO)。特攻は上陸の増援を狙う航空隊"),
            ("era", "1945-kyushu"),
            ("sides", [L([("id", "us"), ("name", "米軍")]), L([("id", "jp"), ("name", "日本軍")])]),
            ("calendar", L([("startDate", START.isoformat()), ("daysPerStage", DAYS_PER_STAGE), ("stages", STAGES)])),
            ("regions", regions),
            ("links", [L([("a", a), ("b", b), ("kind", k)]) for a, b, k in LINKS]),
            ("control", control),
            ("formations", FORMATIONS),
            ("airWings", AIR_WINGS),
            ("victory", VICTORY),
        ]
    )


if __name__ == "__main__":
    from historical_commanders import apply as apply_commanders

    OUT.write_text(json.dumps(apply_commanders(build()), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"書き出し: {OUT.relative_to(ROOT)}")
