#!/usr/bin/env python3
"""
ビルマの戦い 1945年(メイクテーラ・マンダレー〜ラングーン。1945年2月12日〜5月6日)の戦役ファイル(v0・概略図)を作る。

    python3 tools/campaigns/build_burma_1945.py

出力: data/campaigns/burma-1945.json

英第14軍(スリム)のエクステンデッド・キャピタル作戦。第33軍団は2月にマンダレーの北と西でイラワジ川を渡り(第19インド師団はすでに1月に北の
チャウミャウンで、第20インド師団はミンムで、英第2師団はンガズンで)、日本の第15軍の目をマンダレーに引きつけた。その間に第4軍団はガンゴーの谷を
ひそかに下り、第7インド師団が2月14日にニャウンウー(パガン)で川を渡り、第17インド師団と第255戦車旅団が3月3〜4日に後方の要のメイクテーラを取った。
第18・第49師団の反撃(3月)は退けられ、マンダレーは3月20日に落ちた。4月は「ラングーンへの競走」で、雨季の前にピンマナ・トングー・ペグーへ南下し、
5月2〜3日にドラキュラ作戦の上陸で(日本軍の去った)ラングーンへ入った。根拠と残りの裏取りは docs/research/burma-1945.md。

部隊の単位:英連邦は1個旅団(1944年の英の歩兵旅団)、日本は1個連隊(1944年の歩兵連隊。1945年の師団は大きく減っていたので戦力4〜6割)。
兵力・位置の多くは TODO(要裏取り)(出典候補:Kirby『The War Against Japan』第4巻(英公刊戦史)、Slim『Defeat into Victory』、
戦史叢書『イラワジ会戦』、Allen『Burma: The Longest War』)。
1段階は7日(2月12日を1日目として12段階で5月6日まで)。
"""

import json
from collections import OrderedDict as L
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/campaigns/burma-1945.json"

START = date(1945, 2, 12)
DAYS_PER_STAGE = 7
STAGES = 12


def stage_of(d: date) -> int:
    return (d - START).days // DAYS_PER_STAGE + 1


def km(lat: float, lon: float) -> tuple[float, float]:
    """緯度経度から、戦役地図の上のおおよその km(経度1度は北緯20度で約105km、緯度1度は約111km)"""
    return round((lon - 94.0) * 105, 1), round((lat - 16.5) * 111, 1)


J, M, F = "jungle", "mountains", "western-farmland"
# 地域:名前、緯度、経度、地形の傾向、補給の源、始めの持ち主、航空基地。ビルマ中部の乾いた平野は農地で代える
REGIONS = [
    # 英第14軍(イラワジ川の北と西)
    ("shwebo", "シュエボ(第33軍団の後方・飛行場)", 22.57, 95.70, F, "uk", "uk", True),
    ("kyaukmyaung", "チャウミャウン・シングーの橋頭堡(第19インド師団)", 22.60, 96.00, F, None, "uk", False),
    ("monywa", "モンユワ(チンドウィン川)", 22.11, 95.13, F, None, "uk", True),
    ("gangaw", "ガンゴーの谷(第4軍団の南下の道)", 22.17, 94.13, J, "uk", "uk", False),
    ("pakokku", "パコック(イラワジ川の西岸)", 21.33, 95.09, F, None, "uk", False),
    # 日本(ビルマ方面軍。第15軍・第28軍・第33軍)
    ("sagaing", "サガイン・ンガズン(イラワジ川)", 21.88, 95.98, F, None, "jp", False),
    ("myinmu", "ミンム・アラガッパ(イラワジ川の南岸)", 21.93, 95.58, F, None, "jp", False),
    ("mandalay", "マンダレー(マンダレー・ヒルとダファリン城)", 21.97, 96.08, F, None, "jp", False),
    ("maymyo", "メイミョウ(山の町)", 22.03, 96.47, M, None, "jp", False),
    ("kyaukse", "チャウセ", 21.61, 96.13, F, None, "jp", False),
    ("nyaungu", "ニャウンウー・パガン(イラワジ川の渡河点)", 21.20, 94.92, F, None, "jp", False),
    ("chauk", "チャウク・エナンジョン(油田)", 20.90, 94.82, F, None, "jp", False),
    ("meiktila", "メイクテーラ(第15軍の後方の要・飛行場)", 20.88, 95.86, F, None, "jp", True),
    ("thazi", "タージー(鉄道の分かれ)", 20.85, 96.06, F, None, "jp", False),
    ("pyawbwe", "ピョーブエ・ヤメティン", 20.59, 96.05, F, None, "jp", False),
    ("magwe", "マグウェ・プローム(イラワジ川の谷)", 19.50, 94.95, F, None, "jp", False),
    ("pyinmana", "ピンマナ", 19.74, 96.21, F, None, "jp", False),
    ("toungoo", "トングー(飛行場)", 18.94, 96.43, J, None, "jp", True),
    ("pegu", "ペグー", 17.33, 96.48, F, None, "jp", False),
    # ラングーン:日本の補給の源(港)。5月にドラキュラ作戦の上陸
    ("rangoon", "ラングーン(港)", 16.80, 96.16, F, "jp", "jp", True),
]

LINKS = [
    ("shwebo", "kyaukmyaung", "road"), ("shwebo", "monywa", "road"), ("shwebo", "sagaing", "rail"), ("monywa", "myinmu", "road"),
    ("monywa", "pakokku", "track"), ("gangaw", "pakokku", "track"), ("gangaw", "monywa", "track"), ("pakokku", "nyaungu", "road"),
    ("kyaukmyaung", "mandalay", "road"), ("kyaukmyaung", "maymyo", "track"), ("sagaing", "mandalay", "rail"), ("myinmu", "sagaing", "road"),
    ("myinmu", "kyaukse", "track"), ("mandalay", "maymyo", "rail"), ("mandalay", "kyaukse", "rail"), ("kyaukse", "thazi", "rail"),
    ("nyaungu", "meiktila", "road"), ("nyaungu", "chauk", "road"), ("chauk", "magwe", "road"), ("meiktila", "thazi", "rail"),
    ("meiktila", "pyawbwe", "road"), ("thazi", "pyawbwe", "rail"), ("pyawbwe", "pyinmana", "rail"), ("pyinmana", "toungoo", "rail"),
    ("toungoo", "pegu", "rail"), ("pegu", "rangoon", "rail"), ("magwe", "rangoon", "road"), ("magwe", "pyinmana", "track"),
    ("maymyo", "thazi", "track"), ("myinmu", "meiktila", "track"),
]

BDE = "uk-inf-bde-1944"
SHERMAN = "uk-armd-regt-sherman-1944"  # 第255インド戦車旅団(シャーマン)
LEE = "uk-armd-regt-1942"  # 第254インド戦車旅団(リー・グラント・スチュアート)
ART = "uk-field-regt-25pdr"
JI = "jp-inf-regt-1944"
JT = "jp-tank-regt-1944"
JA = "jp-mtn-art-bn-1941"
JH = "jp-how-bn-150"
INA = "jp-inf-regt-1941"  # インド国民軍(1941年の日本の連隊を未熟・戦力で代える)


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
        if strength:
            d["strength"] = strength
        out.append(d)
    f["units"] = out
    return f


FORMATIONS = [
    # ===== 英第14軍(スリム)=====
    # 第33軍団(ストップフォード):第19インド師団(北の橋頭堡)・第20インド師団・英第2師団・第254戦車旅団
    formation("uk-19id", "uk", "第19インド師団(第62・第64・第98旅団)", "kyaukmyaung", [("62", BDE), ("64", BDE), ("98", BDE), ("art", ART)], training="veteran"),
    formation("uk-20id", "uk", "第20インド師団(第32・第80・第100旅団)", "monywa", [("32", BDE), ("80", BDE), ("100", BDE), ("art", ART)], training="veteran"),
    formation("uk-2d", "uk", "英第2師団(第4・第5・第6旅団)", "shwebo", [("4", BDE), ("5", BDE), ("6", BDE), ("art", ART)], training="veteran"),
    formation("uk-254tk", "uk", "第254インド戦車旅団", "shwebo", [("3d", LEE), ("150", LEE)], training="regular"),
    # 第4軍団(メサーヴィ):第7インド師団(ニャウンウーで渡河)・第17インド師団と第255戦車旅団(メイクテーラへの突進)・第28東アフリカ旅団
    formation("uk-7id", "uk", "第7インド師団(第33・第89・第114旅団)", "pakokku", [("33", BDE), ("89", BDE), ("114", BDE), ("art", ART)], training="veteran"),
    formation("uk-17id", "uk", "第17インド師団(第48・第63・第99旅団)", "gangaw", [("48", BDE), ("63", BDE), ("99", BDE), ("art", ART)], training="veteran"),
    formation("uk-255tk", "uk", "第255インド戦車旅団", "gangaw", [("probyn", SHERMAN), ("deccan", SHERMAN), ("royal", SHERMAN)], training="regular"),
    formation("uk-28ea", "uk", "第28東アフリカ旅団", "pakokku", [("28", BDE)], training="regular", strength=0.8),
    # 第5インド師団(3月にメイクテーラへ空輸。第161・第123旅団。仮置きで3月18日にパコックへ)
    formation("uk-5id", "uk", "第5インド師団(空輸)", "pakokku", [("9", BDE), ("123", BDE), ("161", BDE)], arrive=date(1945, 3, 18), training="veteran"),
    # ドラキュラ作戦:第26インド師団がラングーンの川口に上陸(5月2日)
    formation("uk-26id", "uk", "第26インド師団(ドラキュラ作戦)", "rangoon", [("4", BDE), ("36", BDE), ("71", BDE)], arrive=date(1945, 5, 1),
              training="regular", landing=True),
    # ===== ビルマ方面軍(木村)=====
    # 第15軍(片村):第15・第31・第33・第53師団(どれも定数の3〜5割。TODO(要裏取り))
    formation("jp-15d", "jp", "第15師団(祭)", "mandalay", [("51", JI), ("60", JI), ("67", JI)], training="regular", strength=0.45),
    formation("jp-31d", "jp", "第31師団(烈)", "sagaing", [("58", JI), ("124", JI), ("138", JI)], training="veteran", strength=0.45),
    formation("jp-33d", "jp", "第33師団(弓)", "myinmu", [("213", JI), ("214", JI), ("215", JI)], training="veteran", strength=0.45),
    formation("jp-53d", "jp", "第53師団(安)", "kyaukse", [("119", JI), ("128", JI), ("151", JI)], training="regular", strength=0.5),
    formation("jp-15a-art", "jp", "第15軍の砲兵(重砲・山砲)", "mandalay", [("h", JH), ("m", JA)], training="regular", strength=0.7),
    # 第28軍(桜井)の一部:第72独立混成旅団・第2インド国民軍師団(ニャウンウー・パガン)・第54師団の一部(チャウク・エナンジョン)
    formation("jp-ina2", "jp", "インド国民軍第2師団・第72独立混成旅団の一部", "nyaungu", [("a", INA), ("b", JI)], training="green", strength=0.5),
    formation("jp-28a", "jp", "第28軍の部隊(第54師団の一部・第72独立混成旅団)", "chauk", [("a", JI), ("b", JI)], training="regular", strength=0.5),
    # メイクテーラの後方の部隊(兵站・飛行場の守り。わずか)
    formation("jp-mk", "jp", "メイクテーラの守備隊(後方の部隊)", "meiktila", [("a", JI)], training="green", strength=0.5),
    # 第33軍(本田)の第18・第49師団:メイクテーラの奪回に回された(3月)。戦車第14連隊の残り
    formation("jp-18d", "jp", "第18師団(菊)", "maymyo", [("55", JI), ("56", JI), ("114", JI)], training="veteran", strength=0.5),
    formation("jp-49d", "jp", "第49師団(狼)", "pyawbwe", [("106", JI), ("153", JI), ("168", JI)], arrive=date(1945, 2, 26), training="regular", strength=0.6),
    formation("jp-14tk", "jp", "戦車第14連隊", "thazi", [("tk", JT)], training="regular", strength=0.4),
    # ラングーンの守り(方面軍の直轄・海軍の部隊。4月下旬に去った)
    formation("jp-rgn", "jp", "ラングーンの守備隊", "rangoon", [("a", JI)], training="green", strength=0.5),
]


def cond(cid, region, points):
    return L([("id", cid), ("type", "region"), ("region", region), ("points", points)])


def loss(cid, mx, points):
    return L([("id", cid), ("type", "lossRatio"), ("max", mx), ("points", points)])


# 勝利の条件(ゲームの決め方)。英連邦:メイクテーラ・マンダレー・ラングーンを取れば決定的(史実)、メイクテーラとマンダレーで限定的。
# 日本:ラングーンとメイクテーラを持ちこたえれば決定的、ラングーンを保てば(雨季まで粘れば)限定的
VICTORY = L([
    ("uk", L([
        ("conditions", [cond("meiktila", "meiktila", 3), cond("mandalay", "mandalay", 3), cond("rangoon", "rangoon", 4), cond("toungoo", "toungoo", 1),
                        cond("chauk", "chauk", 1), cond("pegu", "pegu", 1), loss("loss", 0.5, 2)]),
        ("decisive", L([("minPoints", 12), ("requires", ["meiktila", "mandalay", "rangoon"])])),
        ("limited", L([("minPoints", 6), ("requires", ["meiktila", "mandalay"])])),
    ])),
    ("jp", L([
        ("conditions", [cond("rangoon", "rangoon", 4), cond("meiktila", "meiktila", 3), cond("mandalay", "mandalay", 2), cond("toungoo", "toungoo", 1),
                        loss("loss", 1.0, 2)]),
        ("decisive", L([("minPoints", 9), ("requires", ["rangoon", "meiktila"])])),
        ("limited", L([("minPoints", 4), ("requires", ["rangoon"])])),
    ])),
])

# 航空隊(編隊1つ=実機約40機。数は TODO(要裏取り))。英連邦は第221航空群(サンダーボルト・ハリケーン・スピットファイア・ボーファイター)。
# 日本の第5飛行師団は1945年には数十機しか残っていなかった
AIR_WINGS = [
    L([("id", "uk-221g"), ("side", "uk"), ("name", "第221航空群"), ("base", "monywa"), ("rangeKm", 450), ("fighters", 3), ("strike", 4)]),
    L([("id", "uk-224g"), ("side", "uk"), ("name", "第224航空群(シュエボ)"), ("base", "shwebo"), ("rangeKm", 400), ("fighters", 1), ("strike", 2)]),
    L([("id", "jp-5fd"), ("side", "jp"), ("name", "第5飛行師団の残り"), ("base", "toungoo"), ("rangeKm", 450), ("fighters", 1), ("strike", 0.5)]),
]


def build():
    regions = L()
    control = L()
    for rid, name, lat, lon, biome, supply, owner, airbase in REGIONS:
        x, y = km(lat, lon)
        r = L([("name", name), ("x", x), ("y", y), ("biome", biome)])
        if supply:
            r["supply"] = supply
        if airbase:
            r["airbase"] = True
        regions[rid] = r
        control[rid] = owner
    return L([
        ("id", "burma-1945"),
        ("name", "ビルマの戦い 1945年(メイクテーラ・マンダレー〜ラングーン)"),
        ("description",
         "英第14軍がイラワジ川を渡る。第33軍団がマンダレーへ迫って目を引きつける間に、第4軍団は南のニャウンウーで渡り、戦車で後方の要メイクテーラを突く。"
         "日本のビルマ方面軍は削れた師団でメイクテーラを取り返せるか。その後は雨季の前にラングーンへの競走。1段階は7日、12段階。v0・概略図(兵力・日付の多くは要裏取り)"),
        ("notes", "根拠は docs/research/burma-1945.md。作り直しは tools/campaigns/build_burma_1945.py。英連邦は部隊1つ≒1個旅団、日本は1個連隊(戦力4〜6割)。"
                  "ドラキュラ作戦の第26インド師団はラングーンへの上陸の増援"),
        ("era", "1944-burma"),
        ("sides", [L([("id", "jp"), ("name", "日本軍(ビルマ方面軍)")]), L([("id", "uk"), ("name", "英連邦軍(第14軍)")])]),
        ("calendar", L([("startDate", START.isoformat()), ("daysPerStage", DAYS_PER_STAGE), ("stages", STAGES)])),
        # 乾季。4月の末から雨の前ぶれ(仮置き)
        ("weather", [L([("stage", 1), ("weather", "clear")]), L([("stage", stage_of(date(1945, 4, 23))), ("weather", "overcast")])]),
        ("regions", regions),
        ("links", [L([("a", a), ("b", b), ("kind", k)]) for a, b, k in LINKS]),
        ("control", control),
        ("formations", FORMATIONS),
        ("airWings", AIR_WINGS),
        ("rules", L([
            # 補充:日本はほとんど届かない。英連邦は空輸で補給と補充を受けた(仮置き)
            ("replacementBySide", L([("jp", 0.0), ("uk", 0.02)])),
            # 日本の燃料・弾薬は乏しかった(仮置き)
            ("stockCap", L([("jp", L([("ammo", 0.6), ("fuel", 0.4)]))])),
            ("maxUnitsPerBattle", 10),
            ("air", L([("airOps", L([("aircraftPerGroup", L([("fighter", 4), ("strike", 8)])), ("fighterToe", "gen_air_fighter"), ("strikeToe", "gen_air_fighter_bomber")]))])),
        ])),
        ("historicalOutcome", L([
            ("winner", "uk"),
            ("level", "decisive"),
            ("summary", "第17インド師団は3月3〜4日にメイクテーラを取り、第18・第49師団の反撃を退けた。マンダレーは3月20日に落ちた。"
                        "第14軍は4月に鉄道沿いに南へ進み、5月2〜3日にドラキュラ作戦の上陸でラングーンに入った。日本のビルマ方面軍は東のシッタン川の向こうへ退いた"),
        ])),
        ("victory", VICTORY),
    ])


if __name__ == "__main__":
    from historical_commanders import apply as apply_commanders

    OUT.write_text(json.dumps(apply_commanders(build()), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"書き出し: {OUT.relative_to(ROOT)}")
