#!/usr/bin/env python3
"""
フィリピンの戦い・ルソン島(1941年12月22日〜1942年5月6日)の戦役ファイル(v0・概略図)を作る。

    python3 tools/campaigns/build_philippines_1941.py

出力: data/campaigns/philippines-1941.json

12月22日、第14軍(本間雅晴)の第48師団がリンガエン湾に、24日に第16師団がラモン湾に上がった。米比軍(マッカーサー)は12月23日に
戦争計画オレンジ3(WPO-3)でバターン半島へ退くと決め、北部ルソン部隊(ウェインライト)は川ごとの遅滞の線を下がり、
南部ルソン部隊はカルンピットの橋を渡ってバターンへ入った(橋は1月1日に爆破)。マニラは12月26日に無防備都市とされ、1月2日に日本軍が入った。
第48師団は1月初めにジャワへ回され、代わりの第65旅団(奈良晃)が1月9日からアブカイの線を攻めた。米比軍は1月下旬にオリオン〜バガックの線へ下がり、
2月8日に本間は攻勢をやめた。第4師団・永野支隊・重砲兵が着いた4月3日に最後の攻勢が始まり、4月9日にバターンの米比軍は降伏した。
コレヒドールは5月5〜6日の上陸の後に降伏した。根拠と残りの裏取りは docs/research/philippines-1941.md。

部隊の単位:師団(フィリピン陸軍の師団は米の1942年の歩兵連隊の編制表2つを未熟・戦力5〜6割で代える。訓練と装備が乏しかった)。
日本軍の師団は1941年の歩兵連隊の編制表3つ。兵力・位置の多くは TODO(要裏取り)(出典候補:Morton『The Fall of the Philippines』(米陸軍公刊戦史)、
『比島攻略作戦』(戦史叢書2)、Whitman『Bataan: Our Last Ditch』、Bartsch『Doomed at the Start』)。
1段階は7日(12月22日を1日目として20段階で5月10日まで)。
"""

import json
from collections import OrderedDict as L
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/campaigns/philippines-1941.json"

START = date(1941, 12, 22)
DAYS_PER_STAGE = 7
STAGES = 20


def stage_of(d: date) -> int:
    return (d - START).days // DAYS_PER_STAGE + 1


def km(lat: float, lon: float) -> tuple[float, float]:
    """緯度経度から、戦役地図の上のおおよその km(経度1度は北緯15度で約107km、緯度1度は約111km)"""
    return round((lon - 120.0) * 107, 1), round((lat - 14.0) * 111, 1)


F, J, M = "western-farmland", "jungle", "mountains"
# 地域:名前、緯度、経度、地形の傾向、補給の源、始めの持ち主、航空基地。位置は町の座標(概略)
REGIONS = [
    # 北:12月10日に先遣の支隊が上がったルソン北部(日本の補給の源。台湾からの海の道)
    ("vigan", "ビガン・ラワグ(北部ルソン。先遣支隊)", 17.57, 120.39, F, "jp", "jp", True),
    ("baguio", "バギオ(山地)", 16.41, 120.60, M, None, "fa", False),
    # リンガエン湾の上陸の浜:日本軍が押さえれば補給の源(湾の港)
    ("lingayen", "リンガエン湾(アゴー・ダモルティス)", 16.35, 120.38, F, "jp", "fa", False),
    ("tarlac", "タルラック(中部ルソンの平野)", 15.48, 120.59, F, None, "fa", False),
    ("cabanatuan", "カバナトゥアン", 15.49, 120.97, F, None, "fa", False),
    ("clark", "クラーク飛行場・ストッツェンバーグ", 15.18, 120.55, F, None, "fa", True),
    ("sanfernando", "サン・フェルナンド(パンパンガ)", 15.03, 120.69, F, None, "fa", False),
    ("calumpit", "カルンピットの橋(パンパンガ川)", 14.92, 120.77, F, None, "fa", False),
    # マニラ:米比軍の補給の源(港と集積所)。12月26日に無防備都市とされた
    ("manila", "マニラ", 14.60, 120.98, F, "fa", "fa", True),
    # 南:ラモン湾の上陸の浜とラグナ湖の南
    ("lamon", "ラモン湾(アティモナン・マウバン)", 14.10, 121.70, J, None, "fa", False),
    ("laguna", "ラグナ湖の南(ロス・バニョス)", 14.17, 121.24, F, None, "fa", False),
    # バターン半島:WPO-3 で用意した陣地の線
    ("layac", "レイアック分岐点(バターンの入口)", 14.80, 120.48, F, None, "fa", False),
    ("abucay", "アブカイ〜マウバンの線(ナティブ山)", 14.72, 120.47, J, None, "fa", False),
    ("orion", "オリオン〜バガックの線(サマット山)", 14.62, 120.53, J, None, "fa", False),
    # マリベレス:バターンの先の港。マニラを失った後の米比軍の補給の源(乏しい。備蓄の上限で表す)
    ("mariveles", "マリベレス(バターンの先)", 14.43, 120.49, J, "fa", "fa", True),
    ("corregidor", "コレヒドール島(要塞)", 14.38, 120.58, F, None, "fa", False),
]

LINKS = [
    ("vigan", "lingayen", "road"), ("vigan", "baguio", "track"), ("lingayen", "baguio", "road"), ("lingayen", "tarlac", "rail"),
    ("lingayen", "cabanatuan", "road"), ("baguio", "cabanatuan", "track"), ("tarlac", "cabanatuan", "road"), ("tarlac", "clark", "rail"),
    ("clark", "sanfernando", "rail"), ("cabanatuan", "calumpit", "road"), ("sanfernando", "calumpit", "road"), ("calumpit", "manila", "rail"),
    ("sanfernando", "layac", "road"), ("layac", "abucay", "road"), ("abucay", "orion", "road"), ("orion", "mariveles", "road"),
    # コレヒドールはマリベレスから約4km の海峡を渡る(小舟の道。陸の線で代える)
    ("mariveles", "corregidor", "track"),
    ("lamon", "laguna", "road"), ("laguna", "manila", "road"),
]

# 築城:バターンの2つの線(WPO-3 で用意した陣地。塹壕線)とコレヒドール(マリンタ・トンネルと砲台。坑道陣地)
FORTIFIED = {"abucay": "trench", "orion": "trench", "corregidor": "cave"}
# 戦闘正面幅:バターン半島は約25km の幅を山が2つに分ける。コレヒドールは小さな島(ゲームの設計)
FRONTAGE = {"abucay": 4, "orion": 4, "corregidor": 2}

PA = "us-ir-1942"  # フィリピン陸軍の連隊(装備・訓練が乏しい。米の連隊を戦力・練度を下げて代える)
US = "us-ir-1942"
LT = "us-lt-tank-bn-1942"
ART = "artillery_battalion"  # 米比軍の砲兵(75mm 野砲・2.95インチ山砲。汎用の砲兵大隊で代える)
MAR = "usmc_infantry_battalion_1942"
RECON = "recon_squadron"
JI = "jp-inf-regt-1941"
JB = "jp-inf-bn-1941"
JT = "jp-tank-regt-1941"
JA = "jp-field-art-bn-1941"
JH = "jp-how-bn-150"


def unit(uid, toe, training=None, strength=None):
    u = L([("id", uid), ("toe", toe)])
    if training:
        u["training"] = training
    if strength:
        u["strength"] = strength
    return u


def formation(fid, side, name, region, units, arrive=None, **extra):
    f = L([("id", fid), ("side", side), ("name", name), ("region", region)])
    if arrive:
        f["arriveStage"] = stage_of(arrive)
    f.update(extra)
    f["units"] = units
    return f


def pa_div(fid, name, region, strength=0.45):
    """フィリピン陸軍の師団(定数の約3分の2で、多くの兵は数週間の訓練だけ。TODO(要裏取り):12月の師団ごとの人数)"""
    return formation(fid, "fa", name, region, [unit(f"{fid}-{r}", PA, "green", strength) for r in "ab"])


def jp_div(fid, name, region, regts, training, strength, arrive=None, extra_units=(), **extra):
    us = [unit(f"{fid}-{r}", JI, training, strength) for r in regts] + list(extra_units)
    return formation(fid, "jp", name, region, us, arrive, **extra)


D1 = date(1941, 12, 22)
# 第48師団は1月初めにジャワ攻略へ回された(予定の撤退。リンガエン湾かマニラにいれば去る。TODO(要裏取り):乗船の日)
JAVA = L([("stage", stage_of(date(1942, 1, 5))), ("from", ["lingayen", "manila"])])

FORMATIONS = [
    # ===== 米比軍(USAFFE。マッカーサー)=====
    # 北部ルソン部隊(ウェインライト):第11・第21・第71・第91師団と第26騎兵連隊(フィリピン・スカウト)
    formation("fa-26cav", "fa", "第26騎兵連隊(フィリピン・スカウト)", "lingayen", [unit("fa-26cav-1", RECON, "veteran", 0.9)]),
    pa_div("fa-11", "フィリピン陸軍第11師団", "lingayen"),
    pa_div("fa-71", "フィリピン陸軍第71師団", "baguio", 0.4),
    pa_div("fa-21", "フィリピン陸軍第21師団", "tarlac"),
    pa_div("fa-91", "フィリピン陸軍第91師団", "cabanatuan", 0.4),
    # 暫定戦車群(第192・第194戦車大隊。M3 軽戦車)
    formation("fa-tank", "fa", "暫定戦車群(第192・第194戦車大隊)", "clark", [unit("fa-tank-192", LT, "green", 0.9), unit("fa-tank-194", LT, "green", 0.8)]),
    # 南部ルソン部隊(パーカー):第41・第51師団
    pa_div("fa-41", "フィリピン陸軍第41師団", "laguna", 0.5),
    pa_div("fa-51", "フィリピン陸軍第51師団", "lamon", 0.4),
    # 予備:フィリピン師団(米第31歩兵連隊・第45・第57歩兵連隊(フィリピン・スカウト))と砲兵
    formation("fa-phil", "fa", "フィリピン師団", "manila",
              [unit("fa-phil-31", US, "regular", 0.8), unit("fa-phil-45", US, "veteran", 0.85), unit("fa-phil-57", US, "veteran", 0.85)]),
    formation("fa-art", "fa", "米比軍の砲兵(第86野砲兵ほか)", "sanfernando", [unit("fa-art-1", ART, "regular", 0.8), unit("fa-art-2", ART, "green", 0.7)]),
    # コレヒドール:第4海兵連隊(上海から)と沿岸砲兵
    formation("fa-corr", "fa", "コレヒドールの守備隊(第4海兵連隊・沿岸砲兵)", "corregidor",
              [unit("fa-corr-1", MAR, "regular", 0.85), unit("fa-corr-2", MAR, "regular", 0.85), unit("fa-corr-art", ART, "regular", 0.8)]),
    # ===== 日本軍(第14軍。本間雅晴)=====
    # 北部の先遣支隊(田中支隊・菅野支隊。12月10日にアパリ・ビガンへ上がった)
    formation("jp-north", "jp", "田中支隊・菅野支隊", "vigan", [unit("jp-north-1", JB, "regular", 0.9), unit("jp-north-2", JB, "regular", 0.9)]),
    # 第48師団(土橋勇逸):台湾歩兵第1・第2連隊と歩兵第47連隊。リンガエン湾に上がり、1月初めにジャワへ
    jp_div("jp-48", "第48師団", "lingayen", "abc", "veteran", 0.95, D1,
           [unit("jp-48-art", JA, "veteran", 0.9)], landing=True, withdraw=JAVA),
    # 戦車第4・第7連隊(第48師団と上がった。戦車第7連隊は4月のバターンまで残った。TODO(要裏取り):第4連隊がいつまで残ったか)
    formation("jp-tk", "jp", "戦車第4・第7連隊", "lingayen", [unit("jp-tk-4", JT, "regular", 0.9), unit("jp-tk-7", JT, "regular", 0.9)], D1, landing=True),
    # 第16師団(森岡皐):ラモン湾に上がった(歩兵第20・第33連隊と砲兵・工兵。第9連隊はリンガエン湾へ回された。3つ目の連隊の分は師団の直轄の部隊を数えた仮置き)
    jp_div("jp-16", "第16師団", "lamon", "abc", "regular", 0.85, D1, [unit("jp-16-art", JA, "regular", 0.9)], landing=True),
    # 第65旅団(奈良晃):1月1日にリンガエン湾に着いた警備の旅団(歩兵第122・第141・第142連隊。各2個大隊)
    jp_div("jp-65", "第65旅団", "lingayen", "abc", "green", 0.6, date(1942, 1, 1), landing=True),
    # 4月の最後の攻勢のための増援:第4師団(北野憲造)・永野支隊(第21師団の一部)・第1砲兵隊(重砲)
    jp_div("jp-4", "第4師団", "lingayen", "abc", "regular", 0.75, date(1942, 3, 15), [unit("jp-4-art", JA, "regular", 0.9)], landing=True),
    formation("jp-nagano", "jp", "永野支隊(第21師団の一部)", "lingayen", [unit("jp-nagano-1", JI, "regular", 0.7)], date(1942, 3, 15), landing=True),
    formation("jp-1art", "jp", "第1砲兵隊(重砲)", "lingayen", [unit("jp-1art-1", JH, "regular", 0.9), unit("jp-1art-2", JH, "regular", 0.9)],
              date(1942, 3, 22), landing=True),
]

# 航空隊(編隊1つ=12機。rules.air.airOps.aircraftPerGroup)。日本は陸軍の第5飛行集団と海軍の第11航空艦隊(台湾)。
# 第5飛行集団の多くは1月にタイ・ビルマへ回された(機数は TODO(要裏取り))。米の極東空軍は12月8日のクラーク飛行場の空襲でほぼ失われ、
# バターンの飛行場の P-40 数機が残った
AIR_WINGS = [
    L([("id", "jp-5fg"), ("side", "jp"), ("name", "第5飛行集団"), ("base", "vigan"), ("rangeKm", 600), ("fighters", 3), ("strike", 4)]),
    L([("id", "jp-11af"), ("side", "jp"), ("name", "第11航空艦隊(台湾の陸攻・零戦)"), ("base", "vigan"), ("rangeKm", 900), ("fighters", 2), ("strike", 4)]),
    L([("id", "fa-feaf"), ("side", "fa"), ("name", "極東空軍の残り(P-40)"), ("base", "clark"), ("rangeKm", 300), ("fighters", 1), ("strike", 0)]),
]


def cond(cid, region, points):
    return L([("id", cid), ("type", "region"), ("region", region), ("points", points)])


LOSS = L([("id", "loss"), ("type", "lossRatio"), ("max", 1), ("points", 2)])
# 勝利の条件(ゲームの決め方)。日本:マニラ・バターン(マリベレス)・コレヒドールを取れば決定的(史実)、マニラとクラークを取れば限定的。
# 米比軍:バターン(オリオンの線・マリベレス)とコレヒドールを終わりまで保てば決定的、コレヒドールを保てば限定的(援軍の来るまで粘る)
VICTORY = L([
    ("jp", L([
        ("conditions", [cond("manila", "manila", 4), cond("clark", "clark", 2), cond("abucay", "abucay", 1), cond("orion", "orion", 2),
                        cond("mariveles", "mariveles", 3), cond("corregidor", "corregidor", 3), LOSS]),
        ("decisive", L([("minPoints", 13), ("requires", ["manila", "mariveles", "corregidor"])])),
        ("limited", L([("minPoints", 6), ("requires", ["manila"])])),
    ])),
    ("fa", L([
        ("conditions", [cond("orion", "orion", 3), cond("mariveles", "mariveles", 3), cond("corregidor", "corregidor", 3), cond("manila", "manila", 2), LOSS]),
        ("decisive", L([("minPoints", 9), ("requires", ["orion", "mariveles", "corregidor"])])),
        ("limited", L([("minPoints", 3), ("requires", ["corregidor"])])),
    ])),
])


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
        if rid in FRONTAGE:
            r["frontage"] = FRONTAGE[rid]
        if rid in FORTIFIED:
            r["fortified"] = L([("works", FORTIFIED[rid]), ("side", "fa")])
        regions[rid] = r
        control[rid] = owner
    return L([
        ("id", "philippines-1941"),
        ("name", "フィリピンの戦い・ルソン島(1941年12月〜1942年5月)"),
        ("description",
         "第14軍がリンガエン湾とラモン湾に上がり、マニラを目指す。米比軍は遅滞の線を下がってバターン半島へ退き、用意した陣地とコレヒドールの要塞で粘る。"
         "日本は途中で第48師団をジャワへ回し、弱い第65旅団で攻め、4月に第4師団と重砲を待って最後の攻勢に出る。1段階は7日、20段階。v0・概略図(兵力と位置の多くは要裏取り)"),
        ("notes", "根拠は docs/research/philippines-1941.md。作り直しは tools/campaigns/build_philippines_1941.py。部隊1つ≒1個師団(フィリピン陸軍の師団は米の連隊2つを未熟・戦力5〜6割で)。"
                  "バターンの飢えとマラリアは米比軍の補給の上限と補充なしで表す。第48師団のジャワへの転用は予定の撤退"),
        ("era", "1941-philippines"),
        ("sides", [L([("id", "jp"), ("name", "日本軍")]), L([("id", "fa"), ("name", "米比軍")])]),
        ("calendar", L([("startDate", START.isoformat()), ("daysPerStage", DAYS_PER_STAGE), ("stages", STAGES)])),
        ("weather", [L([("stage", 1), ("weather", "clear")])]),
        ("regions", regions),
        ("links", [L([("a", a), ("b", b), ("kind", k)]) for a, b, k in LINKS]),
        ("control", control),
        ("formations", FORMATIONS),
        ("airWings", AIR_WINGS),
        ("rules", L([
            # 米比軍に補充はない(海の封鎖)。バターンは1月6日から半分の糧食、3月には4分の1以下になった:弾薬・燃料の戻りの上限(仮置き)
            ("replacementBySide", L([("jp", 0.02), ("fa", 0.0)])),
            ("stockCap", L([("fa", L([("ammo", 0.5), ("fuel", 0.3)]))])),
            ("maxUnitsPerBattle", 8),
            ("air", L([("airOps", L([("aircraftPerGroup", L([("fighter", 12), ("strike", 12)])), ("fighterToe", "gen_air_fighter"), ("strikeToe", "gen_air_bomber")]))])),
        ])),
        ("historicalOutcome", L([
            ("winner", "jp"),
            ("level", "decisive"),
            ("summary", "米比軍はバターン半島へ退いて1月と2月の攻勢を止めたが、飢えとマラリアで弱り、4月3日の最後の攻勢でサマット山の線を破られて4月9日に降伏した。"
                        "コレヒドールは5月6日に降伏した。日本軍は予定より約3か月遅れた"),
        ])),
        ("victory", VICTORY),
    ])


if __name__ == "__main__":
    from historical_commanders import apply as apply_commanders

    OUT.write_text(json.dumps(apply_commanders(build()), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"書き出し: {OUT.relative_to(ROOT)}")
