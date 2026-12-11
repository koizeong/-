#!/usr/bin/env python3
"""
マンシュタインの反撃(ドネツの戦い〜第三次ハリコフ。1943年2月19日〜3月23日)の戦役ファイル(v0・概略図)を作る。

    python3 tools/campaigns/build_manstein_1943.py

出力: data/campaigns/manstein-1943.json

スターリングラードの後、ソ連の南西戦線(星作戦・跳躍作戦)とヴォロネジ戦線は、ハリコフを取りドニエプル川へ向けて伸びきっていた。
2月19日、マンシュタイン(南方軍集団)は SS装甲軍団をクラスノグラードから南へ、第48・第40装甲軍団を南から北へ向け、
パヴログラード・ロゾヴァヤの第6軍とクラスノアルメイスコエのポポフ機動集団を挟んで破った。
3月に入ると北へ向きを変え、3月14〜15日にハリコフを、18日にベルゴロドを取り返した。雪解けのぬかるみで攻勢は止まり、クルスクの突出部が残った。
根拠と残りの裏取りは docs/research/manstein-1943.md。この環境では資料を確かめられず、一般に知られた経過の概略から組み立てた。

部隊の単位:スターリングラードの包囲と同じく、1個の部隊をおおよそ1個師団。装甲師団は戦車連隊と自動車化歩兵連隊の2つ、ソ連の戦車軍団は戦車旅団。
師団の数・軍の位置・着いた日の多くは TODO(要裏取り)
(出典候補:Glantz『From the Don to the Dnepr』、Nipe『Last Victory in Russia』、Manstein『Lost Victories』、Margry『Kharkov 1942–1943』(写真と地図))。
1段階は3日(2月19日を1日目として11段階で3月23日まで)。
"""

import json
from collections import OrderedDict as L
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/campaigns/manstein-1943.json"

START = date(1943, 2, 19)
DAYS_PER_STAGE = 3
STAGES = 11


def stage_of(d: date) -> int:
    return (d - START).days // DAYS_PER_STAGE + 1


def km(lat: float, lon: float) -> tuple[float, float]:
    """緯度経度から、戦役地図の上のおおよその km(経度1度は北緯49度で約73km、緯度1度は約111km)"""
    return round((lon - 34.0) * 73, 1), round((lat - 47.5) * 111, 1)


S, F = "steppe", "western-farmland"
# 地域:名前、緯度、経度、地形の傾向、補給の源、始めの持ち主、航空基地。座標は町の記事の概略
REGIONS = [
    # 独の後方:ドニエプル川の渡河点と SS装甲軍団の集結地
    ("zaporozhye", "ザポロージエ(南方軍集団の司令部・ドニエプルの橋)", 47.84, 35.14, F, "de", "de", True),
    ("dnepropetrovsk", "ドニエプロペトロフスク(ドニエプルの橋)", 48.46, 35.04, F, "de", "de", True),
    ("poltava", "ポルタヴァ(ケンプ支隊の後方)", 49.59, 34.55, F, "de", "de", True),
    ("krasnograd", "クラスノグラード(SS装甲軍団の集結地)", 49.37, 35.45, S, None, "de", False),
    ("stalino", "スターリノ(第1装甲軍の後方)", 48.00, 37.80, F, "de", "de", True),
    ("sinelnikovo", "シネリニコヴォ(鉄道の分岐)", 48.32, 35.52, S, None, "de", False),
    # ソ連が伸びてきた地域:第6軍とポポフ機動集団
    ("pavlograd", "パヴログラード(第6軍の先鋒)", 48.53, 35.87, S, None, "su", False),
    ("lozovaya", "ロゾヴァヤ(鉄道の分岐)", 48.89, 36.32, S, None, "su", False),
    ("krasnoarmeyskoye", "クラスノアルメイスコエ(ポポフ機動集団)", 48.28, 37.17, S, None, "su", False),
    ("barvenkovo", "バルヴェンコヴォ", 48.90, 37.02, S, None, "su", False),
    ("slavyansk", "スラヴャンスク・クラマトルスク", 48.85, 37.61, F, None, "su", False),
    ("izyum", "イジュム(ドネツの渡河)", 49.21, 37.27, S, "su", "su", True),
    # ハリコフのまわり:第3戦車軍・第69軍・第40軍
    ("merefa", "メレファ(ハリコフの南西)", 49.82, 36.05, S, None, "su", False),
    ("kharkov", "ハリコフ", 49.99, 36.23, F, None, "su", True),
    ("chuguev", "チュグエフ(北ドネツ)", 49.84, 36.69, S, None, "su", False),
    ("valki", "ヴァルキ・リュボティン", 49.83, 35.62, S, None, "su", False),
    ("bogodukhov", "ボゴドゥホフ", 50.16, 35.53, S, None, "su", False),
    ("akhtyrka", "アフティルカ(第40軍の先鋒)", 50.30, 34.90, S, None, "su", False),
    ("belgorod", "ベルゴロド(北ドネツの上流)", 50.60, 36.59, F, None, "su", False),
    # ソ連の後方
    ("kupyansk", "クピャンスク(南西戦線の後方)", 49.71, 37.62, S, "su", "su", True),
    ("oboyan", "オボヤン・クルスク方面(ヴォロネジ戦線の後方)", 51.21, 36.27, S, "su", "su", True),
]

LINKS = [
    ("zaporozhye", "dnepropetrovsk", "rail"), ("zaporozhye", "sinelnikovo", "rail"), ("zaporozhye", "stalino", "rail"),
    ("dnepropetrovsk", "sinelnikovo", "rail"), ("dnepropetrovsk", "krasnograd", "road"), ("dnepropetrovsk", "poltava", "rail"),
    ("poltava", "krasnograd", "rail"), ("poltava", "valki", "rail"), ("poltava", "akhtyrka", "road"),
    ("krasnograd", "valki", "road"), ("krasnograd", "merefa", "rail"), ("krasnograd", "pavlograd", "road"), ("krasnograd", "lozovaya", "track"),
    ("sinelnikovo", "pavlograd", "rail"), ("pavlograd", "lozovaya", "rail"), ("pavlograd", "krasnoarmeyskoye", "road"),
    ("stalino", "krasnoarmeyskoye", "rail"), ("stalino", "slavyansk", "rail"),
    ("krasnoarmeyskoye", "barvenkovo", "road"), ("krasnoarmeyskoye", "slavyansk", "road"),
    ("lozovaya", "barvenkovo", "rail"), ("lozovaya", "merefa", "rail"), ("barvenkovo", "izyum", "road"), ("barvenkovo", "slavyansk", "rail"),
    ("slavyansk", "izyum", "rail"), ("izyum", "kupyansk", "rail"), ("izyum", "chuguev", "road"),
    ("merefa", "kharkov", "rail"), ("merefa", "valki", "road"), ("kharkov", "valki", "rail"), ("kharkov", "chuguev", "rail"),
    ("kharkov", "bogodukhov", "road"), ("kharkov", "belgorod", "rail"), ("chuguev", "kupyansk", "rail"), ("chuguev", "belgorod", "track"),
    ("valki", "bogodukhov", "road"), ("bogodukhov", "akhtyrka", "road"), ("bogodukhov", "belgorod", "road"),
    ("akhtyrka", "oboyan", "track"), ("belgorod", "oboyan", "rail"), ("belgorod", "kupyansk", "track"),
]
# 築城した地域はない(冬の機動戦)

INF_DE = "de_infantry_regiment_1942"
PZ = "de_panzer_regiment_1942"
MOT = "de_motorized_infantry_regiment_1942"
RIFLE = "su_rifle_regiment_1942"
TBDE = "su_tank_brigade_1942"
RIFLE_STRENGTH = 0.5
# 伸びきった先鋒の軍は、狙撃兵師団が数千人、戦車軍団が戦車数十両まで減っていた(Glantz『From the Don to the Dnepr』の要約。TODO(要裏取り))。
# 戦車旅団も同じ割合にするため、先鋒の軍は戦力を軍ごとに書く(初めは狙撃兵だけ 0.5 で戦車旅団が満の戦力のままになり、
# AI 同士の3戦がソの限定的2・決定的1=史実と逆だった)


def formation(fid, side, name, region, units, arrive=None, training=None, strength=None, ammo=None, fuel=None):
    f = L([("id", fid), ("side", side), ("name", name), ("region", region)])
    if arrive:
        f["arriveStage"] = stage_of(arrive)
    out = []
    for u, toe in units:
        d = L([("id", f"{fid}-{u}"), ("toe", toe)])
        if training:
            d["training"] = training
        st = strength if strength is not None else (RIFLE_STRENGTH if toe == RIFLE else None)
        if st:
            d["strength"] = st
        if ammo is not None:
            d["ammo"] = ammo
        if fuel is not None:
            d["fuel"] = fuel
        out.append(d)
    f["units"] = out
    return f


def panzer(n):
    return [u for i in range(n) for u in ((f"pz{i + 1}", PZ), (f"mot{i + 1}", MOT))]


def infantry(n, prefix="i"):
    return [(f"{prefix}{i + 1}", INF_DE) for i in range(n)]


def rifle(n, tanks=0):
    return [(f"r{i + 1}", RIFLE) for i in range(n)] + [(f"tb{i + 1}", TBDE) for i in range(tanks)]


# ソ連の伸びきった先鋒:数百km 進み、燃料・弾薬が届いていなかった(仮置き。TODO(要裏取り))
SPENT = dict(ammo=0.5, fuel=0.3)

FORMATIONS = [
    # ===== 独軍(南方軍集団。マンシュタイン)=====
    # SS装甲軍団(ハウサー):ライプシュタンダルテ・ダス・ライヒ・トーテンコップ。フランスで立て直した、ほぼ満の戦力
    # (初めは軍団を1つの上級部隊にしたが、作戦の AI は地域を守るのに残して攻めに出なかった。師団ごとに分けた)
    formation("de-lah", "de", "ライプシュタンダルテ", "krasnograd", panzer(1), training="veteran", strength=0.85),
    formation("de-dr", "de", "ダス・ライヒ", "krasnograd", panzer(1), training="veteran", strength=0.85),
    formation("de-tk", "de", "トーテンコップ", "krasnograd", panzer(1), training="veteran", strength=0.85),
    # 第4装甲軍(ホト)の第48装甲軍団:第6・第11・第17装甲師団(スターリングラードの救援から下がってきた。戦力は仮置き)
    formation("de-xlviii-pz", "de", "第48装甲軍団(第6・第11装甲師団)", "zaporozhye", panzer(2), training="veteran", strength=0.55),
    formation("de-17pz", "de", "第17装甲師団", "zaporozhye", panzer(1), training="veteran", strength=0.55),
    # 第1装甲軍(マッケンゼン)の第40装甲軍団:第7装甲師団・SSヴィーキング・第11装甲師団の一部
    formation("de-xl-pz", "de", "第40装甲軍団(第7装甲師団・SSヴィーキング)", "stalino", panzer(2), training="veteran", strength=0.5),
    # 第1装甲軍の歩兵(スラヴャンスクの西で第1親衛軍を止めていた)
    formation("de-1pza-inf", "de", "第1装甲軍の歩兵の師団", "stalino", infantry(3), training="regular", strength=0.6),
    # ケンプ支隊(ランツ支隊):グロースドイッチュラントと歩兵(第167・第320歩兵師団)。ハリコフから西へ下がっていた
    formation("de-kempf-gd", "de", "ケンプ支隊のグロースドイッチュラント", "poltava", panzer(1), training="veteran", strength=0.75),
    formation("de-kempf-inf", "de", "ケンプ支隊の歩兵(第167・第320歩兵師団ほか)", "poltava", infantry(3), training="regular", strength=0.6),
    # ドニエプルの渡河点の守り
    formation("de-dnepr", "de", "ドニエプルの渡河点の守備", "dnepropetrovsk", infantry(1), training="green", strength=0.6),
    # 3月:第2軍の後ろから来た歩兵(TODO(要裏取り))
    formation("de-reinf", "de", "東へ送られた歩兵の師団", "poltava", infantry(2), arrive=date(1943, 3, 4), training="regular", strength=0.8),
    # ===== ソ連軍 =====
    # 南西戦線(ヴァトゥーチン):第6軍(ハリトーノフ)はパヴログラードからドニエプルへ向かっていた
    formation("su-6a", "su", "第6軍(ハリトーノフ)", "pavlograd", rifle(4, tanks=2), training="regular", strength=0.4, **SPENT),
    formation("su-6a-lozovaya", "su", "第6軍の後続(ロゾヴァヤ)", "lozovaya", rifle(2, tanks=1), training="regular", strength=0.4, **SPENT),
    # ポポフ機動集団:4つの戦車軍団を合わせても戦車は数十両まで減っていた(戦力3割5分。仮置き)
    formation("su-popov", "su", "ポポフ機動集団", "krasnoarmeyskoye", rifle(1, tanks=4), training="regular", strength=0.25, **SPENT),
    # 第1親衛軍(クズネツォフ):スラヴャンスク・バルヴェンコヴォ
    formation("su-1ga", "su", "第1親衛軍", "slavyansk", rifle(4, tanks=1), training="regular", strength=0.5),
    formation("su-1ga-barv", "su", "第1親衛軍の左翼(バルヴェンコヴォ)", "barvenkovo", rifle(2), training="regular"),
    # ヴォロネジ戦線(ゴリコフ):第3戦車軍(ルイバルコ)・第69軍・第40軍。ハリコフから西へ進んでいた
    formation("su-3ta", "su", "第3戦車軍(ルイバルコ)", "merefa", rifle(3, tanks=3), training="regular", strength=0.4, **SPENT),
    formation("su-kharkov", "su", "ハリコフの守備(第3戦車軍の後方)", "kharkov", rifle(2), training="regular"),
    formation("su-69a", "su", "第69軍", "valki", rifle(4), training="regular", strength=0.4, **SPENT),
    formation("su-40a", "su", "第40軍", "akhtyrka", rifle(4, tanks=1), training="regular", strength=0.4, **SPENT),
    formation("su-belgorod", "su", "ベルゴロドの守備", "belgorod", rifle(1), training="green"),
    # 予備:3月にヴォロネジ戦線へ送られた第21軍・第64軍と第1戦車軍(TODO(要裏取り):着いた日と場所)
    formation("su-21a", "su", "第21軍・第64軍(最高司令部の予備)", "oboyan", rifle(6, tanks=1), arrive=date(1943, 3, 10), training="regular", strength=0.8),
    formation("su-reserve-sw", "su", "南西戦線の予備(第1親衛戦車軍団ほか)", "kupyansk", rifle(2, tanks=2), arrive=date(1943, 2, 25), training="regular", strength=0.6),
]


def cond(cid, region, points):
    return L([("id", cid), ("type", "region"), ("region", region), ("points", points)])


def loss(cid, mx, points):
    return L([("id", cid), ("type", "lossRatio"), ("max", mx), ("points", points)])


# 勝利の条件(ゲームの決め方)。独:ハリコフとベルゴロドを取り返せば決定的(史実)、ハリコフか、ドネツの手前の地域を取り返せば限定的。
# ソ:ハリコフを保ち、ドニエプルへの道(パヴログラード・シネリニコヴォ)を押さえれば決定的、ハリコフを保てば限定的
VICTORY = L([
    ("de", L([
        ("conditions", [cond("kharkov", "kharkov", 5), cond("belgorod", "belgorod", 3), cond("pavlograd", "pavlograd", 2), cond("lozovaya", "lozovaya", 1),
                        cond("krasnoarmeyskoye", "krasnoarmeyskoye", 2), cond("izyum", "izyum", 1), loss("loss", 1.0, 2)]),
        ("decisive", L([("minPoints", 13), ("requires", ["kharkov", "belgorod"])])),
        ("limited", L([("minPoints", 7), ("requires", ["pavlograd"])])),
    ])),
    ("su", L([
        ("conditions", [cond("kharkov", "kharkov", 5), cond("pavlograd", "pavlograd", 3), cond("sinelnikovo", "sinelnikovo", 2), cond("belgorod", "belgorod", 2),
                        cond("krasnograd", "krasnograd", 1), loss("loss", 1.5, 2)]),
        ("decisive", L([("minPoints", 11), ("requires", ["kharkov", "pavlograd"])])),
        ("limited", L([("minPoints", 7), ("requires", ["kharkov"])])),
    ])),
])

# 航空隊(編隊1つ=実機約40機。数はすべて TODO(要裏取り))
#  - 独:第4航空艦隊(リヒトホーフェン)。空輸が終わり、攻撃に戻った
#  - ソ:第17航空軍(南西戦線)・第2航空軍(ヴォロネジ戦線)。前の飛行場が遠く、先鋒の上は手薄だった
AIR_WINGS = [
    L([("id", "de-lf4"), ("side", "de"), ("name", "第4航空艦隊"), ("base", "zaporozhye"), ("rangeKm", 350), ("fighters", 3), ("strike", 5)]),
    L([("id", "de-lf4-n"), ("side", "de"), ("name", "第4航空艦隊(ポルタヴァ)"), ("base", "poltava"), ("rangeKm", 300), ("fighters", 2), ("strike", 2)]),
    L([("id", "su-17va"), ("side", "su"), ("name", "第17航空軍"), ("base", "izyum"), ("rangeKm", 300), ("fighters", 2), ("strike", 2)]),
    L([("id", "su-2va"), ("side", "su"), ("name", "第2航空軍"), ("base", "oboyan"), ("rangeKm", 300), ("fighters", 2), ("strike", 2)]),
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
        ("id", "manstein-1943"),
        ("name", "マンシュタインの反撃(1943年2〜3月)"),
        ("description",
         "スターリングラードの後、ドニエプルへ伸びきったソ連の先鋒を、マンシュタインが南北から挟む。"
         "SS装甲軍団と第48装甲軍団はパヴログラードの第6軍とポポフ機動集団を破り、ハリコフ・ベルゴロドを取り返せるか。雪解けの前に。"
         "1段階は3日、11段階。v0・概略図(師団の数・日付の多くは要裏取り)"),
        ("notes", "根拠は docs/research/manstein-1943.md。作り直しは tools/campaigns/build_manstein_1943.py。部隊1つ≒1個師団。編成は1942年の東部戦線で代えた。"
                  "ソ連の先鋒の燃料・弾薬の乏しさは始めの携行備蓄で表す"),
        ("era", "1942-ostfront"),
        ("sides", [L([("id", "de"), ("name", "ドイツ軍")]), L([("id", "su"), ("name", "ソ連軍")])]),
        ("calendar", L([("startDate", START.isoformat()), ("daysPerStage", DAYS_PER_STAGE), ("stages", STAGES)])),
        # 2月の雪と霜、3月半ばから雪解け(仮置き)
        ("weather", [L([("stage", 1), ("weather", "snow")]), L([("stage", 3), ("weather", "overcast")]), L([("stage", 5), ("weather", "clear")]),
                     L([("stage", 8), ("weather", "rain")]), L([("stage", 10), ("weather", "overcast")])]),
        ("seasons", [
            L([("stage", 1), ("name", "晩冬"), ("ground", L([("snow", 0.5)]))]),
            # 3月半ばからの雪解けのぬかるみ(ラスプーチツァ)が攻勢を止めた
            L([("stage", 9), ("name", "雪解け"), ("ground", L([("mud", 0.7)]))]),
        ]),
        ("regions", regions),
        ("links", [L([("a", a), ("b", b), ("kind", k)]) for a, b, k in LINKS]),
        ("control", control),
        ("formations", FORMATIONS),
        ("airWings", AIR_WINGS),
        ("rules", L([
            # 補充:独は SS装甲軍団のほかは乏しく、ソは伸びきった先鋒に補充が届かなかった(仮置き。
            # ソを 0.02 にしたら損耗が補充で負の値になったので 0.01 に)
            ("replacementBySide", L([("de", 0.02), ("su", 0.01)])),
            # ソの補給:鉄道の終点から数百km 離れていた(仮置き)
            ("stockCap", L([("su", L([("ammo", 0.7), ("fuel", 0.5)]))])),
            ("maxUnitsPerBattle", 10),
            ("air", L([("airOps", L([("aircraftPerGroup", L([("fighter", 4), ("strike", 8)])), ("fighterToe", "gen_air_fighter"), ("strikeToe", "gen_air_dive_bomber")]))])),
        ])),
        ("historicalOutcome", L([
            ("winner", "de"),
            ("level", "decisive"),
            ("summary", "2月19日からの反撃で、第6軍とポポフ機動集団は北ドネツの向こうへ押し戻された。3月7日から北へ向きを変え、"
                        "SS装甲軍団は3月14〜15日にハリコフを、18日にベルゴロドを取り返した。雪解けで攻勢は止まり、クルスクの突出部が残った"),
        ])),
        ("victory", VICTORY),
    ])


if __name__ == "__main__":
    from artillery import add_artillery
    from historical_commanders import apply as apply_commanders

    OUT.write_text(json.dumps(apply_commanders(add_artillery(build(), {"de": "de_artillery_battalion_1942", "su": "su_artillery_battalion_1942"})), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"書き出し: {OUT.relative_to(ROOT)}")
