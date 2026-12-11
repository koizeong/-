#!/usr/bin/env python3
"""
朝鮮戦争・中国人民志願軍の春季攻勢(第5次戦役。1951年4月22日〜6月10日)の戦役ファイル(v0・概略図)を作る。

    python3 tools/campaigns/build_korea_spring_1951.py

出力: data/campaigns/korea-spring-1951.json

4月22日、志願軍の約11個軍(33個師団・約548,000人とする資料がある)が、カンザス線の国連軍に攻めかかった。
西では第19兵団が臨津江の英第29旅団と韓国第1師団を、中では華川の韓国第6師団を崩し、加平で英連邦第27旅団が第118・第60師団を止めた。
国連軍は4月25日にデルタ線、26〜28日にノー・ネーム線へ下がり、ソウルを守った。5月中旬の第2段階は東の韓国軍を突いた。
5月21日に彭徳懐は攻勢をやめ、23日から6月10日まで志願軍は退き(第3段階)、国連軍は反撃した。
根拠と残りの裏取りは docs/research/korea-spring-1951.md。

部隊の単位:清川江と長津湖(build_korea_winter_1950.py)と同じく、1個の部隊をおおよそ1個師団(英連邦・トルコの旅団も1つ)。
米の師団は米の1950年の歩兵連隊、韓国軍は韓国の連隊、英連邦は英の1944年の旅団、志願軍の軍は中国の歩兵連隊の編制表で代える。軍団の顔ぶれと位置の多くは TODO(要裏取り)
(出典候補:Mossman『Ebb and Flow』(米陸軍公刊戦史)第21〜25章、Xiaobing Li『China's Battle for Korea: The 1951 Spring Offensive』、
Farrar-Hockley『The British Part in the Korean War』第2巻)。
1段階は4日(4月22日を1日目として13段階で6月12日まで)。
"""

import json
from collections import OrderedDict as L
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/campaigns/korea-spring-1951.json"

START = date(1951, 4, 22)
DAYS_PER_STAGE = 4
STAGES = 13


def stage_of(d: date) -> int:
    return (d - START).days // DAYS_PER_STAGE + 1


def km(lat: float, lon: float) -> tuple[float, float]:
    """緯度経度から、戦役地図の上のおおよその km(経度1度は北緯37.8度で約88km、緯度1度は約111km)"""
    return round((lon - 126.3) * 88, 1), round((lat - 37.0) * 111, 1)


F, M = "western-farmland", "mountains"
# 地域:名前、緯度、経度、地形の傾向、補給の源、始めの持ち主、航空基地。位置は町の座標(概略)、持ち主は4月22日のカンザス線のおおよそ(TODO(要裏取り))
REGIONS = [
    # 西:第1軍団の正面(臨津江〜ソウル)
    ("munsan", "汶山(臨津江の西)", 37.86, 126.78, F, None, "un", False),
    ("choksong", "積城(臨津江。英第29旅団)", 37.95, 126.93, M, None, "un", False),
    ("yonchon", "漣川(カンザス線)", 38.10, 127.07, M, None, "un", False),
    ("uijongbu", "議政府", 37.74, 127.05, F, None, "un", False),
    ("seoul", "ソウル(金浦の飛行場)", 37.57, 126.98, F, None, "un", True),
    ("suwon", "水原(後方の補給)", 37.27, 127.01, F, "un", "un", True),
    # 中:第9軍団・第10軍団の正面(加平・華川・春川)
    ("kapyong", "加平(英連邦第27旅団)", 37.83, 127.51, M, None, "un", False),
    ("hwacheon", "華川(貯水池・韓国第6師団)", 38.11, 127.71, M, None, "un", False),
    ("chunchon", "春川", 37.88, 127.73, M, None, "un", False),
    ("hongchon", "洪川", 37.69, 127.89, M, None, "un", False),
    ("wonju", "原州(後方の補給)", 37.34, 127.92, M, "un", "un", False),
    ("yanggu", "楊口", 38.11, 127.99, M, None, "un", False),
    # 東:韓国軍の正面(麟蹄・県里・東海岸)
    ("inje", "麟蹄", 38.07, 128.17, M, None, "un", False),
    ("hyonni", "県里(昭陽江。韓国第3軍団)", 37.94, 128.32, M, None, "un", False),
    ("pyongchang", "平昌・下珍富里", 37.37, 128.39, M, None, "un", False),
    ("yangyang", "襄陽(東海岸)", 38.07, 128.62, M, None, "un", False),
    ("kangnung", "江陵(港)", 37.75, 128.90, F, "un", "un", False),
    # 志願軍と朝鮮人民軍の地域(鉄の三角地帯ほか)
    ("kaesong", "開城", 37.97, 126.55, F, None, "kp", False),
    ("chorwon", "鉄原(鉄の三角地帯)", 38.25, 127.21, F, "kp", "kp", False),
    ("pyonggang", "平康(鉄の三角地帯)", 38.40, 127.30, M, "kp", "kp", False),
    ("kumhwa", "金化(鉄の三角地帯)", 38.28, 127.47, M, None, "kp", False),
    ("kumsong", "金城", 38.43, 127.60, M, None, "kp", False),
    ("kosong", "高城(東海岸)", 38.38, 128.47, M, "kp", "kp", False),
]

LINKS = [
    ("kaesong", "munsan", "road"), ("munsan", "choksong", "road"), ("munsan", "seoul", "rail"), ("choksong", "uijongbu", "road"),
    ("choksong", "yonchon", "road"), ("yonchon", "uijongbu", "rail"), ("yonchon", "chorwon", "rail"), ("uijongbu", "seoul", "rail"),
    ("seoul", "suwon", "rail"), ("uijongbu", "kapyong", "road"), ("seoul", "kapyong", "road"), ("kaesong", "chorwon", "track"),
    ("chorwon", "pyonggang", "rail"), ("chorwon", "kumhwa", "road"), ("pyonggang", "kumhwa", "road"), ("kumhwa", "kumsong", "road"),
    ("kumhwa", "hwacheon", "road"), ("kumhwa", "kapyong", "track"), ("kumsong", "hwacheon", "track"), ("kumsong", "yanggu", "track"),
    ("hwacheon", "chunchon", "road"), ("kapyong", "chunchon", "rail"), ("chunchon", "hongchon", "road"), ("hongchon", "wonju", "road"),
    ("suwon", "wonju", "rail"), ("hwacheon", "yanggu", "road"), ("yanggu", "inje", "road"), ("chunchon", "yanggu", "track"),
    ("inje", "hyonni", "road"), ("hongchon", "hyonni", "track"), ("hyonni", "pyongchang", "road"), ("pyongchang", "wonju", "road"),
    ("hyonni", "kangnung", "road"), ("inje", "yangyang", "road"), ("yangyang", "kangnung", "road"), ("kosong", "yangyang", "road"),
    ("kosong", "inje", "track"), ("pyongchang", "kangnung", "road"), ("hongchon", "kapyong", "track"),
]

US = "us-ir-1950"
US_TK = "us-tank-bn-1950-e8"
ART = "us-fa-bn-105"
CN = "cn-inf-regt-1950"
ROK = "rok-inf-regt-1950"  # 韓国軍の連隊(重火器・砲兵が米の連隊より少ない。korea-south のパック)
UKB = "uk-inf-bde-1944"  # 英連邦の旅団(1950年の旅団の編制表はまだないので1944年で代える。TODO(要裏取り))
TR = "tr-bde-1950"
KP = "kp-inf-regt-1950"


def formation(fid, side, name, region, units, arrive=None, training=None, strength=None):
    f = L([("id", fid), ("side", side), ("name", name), ("region", region)])
    if arrive:
        f["arriveStage"] = stage_of(arrive)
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


def army(prefix="d"):
    """志願軍の軍(3個師団)。師団1つを中国の歩兵連隊の編制表3つ(清川江と長津湖と同じ置き方)"""
    return [(f"{prefix}{i + 1}{r}", CN) for i in range(3) for r in "abc"]


FORMATIONS = [
    # ===== 国連軍(第8軍・ヴァン・フリート) =====
    # 軍団の顔ぶれは一般に知られた4月下旬の配置の概略(TODO(要裏取り):Mossman 第21章の地図)。冬からの補充で戦力は9割(仮置き)
    # 第1軍団(西):韓国第1師団・英第29旅団・米第3・第25歩兵師団とトルコ旅団。英第29旅団は臨津江で韓国第1師団の東、米第3師団と隣り合った(臨津江の調査メモ)
    formation("un-rok1", "un", "韓国第1師団", "munsan", [("11", ROK), ("12", ROK), ("15", ROK)], training="regular", strength=0.8),
    formation("un-29bde", "un", "英第29旅団", "choksong", [("29bde", UKB)], training="regular", strength=0.9),
    formation("un-3id", "un", "米第3歩兵師団", "yonchon", [("7", US), ("15", US), ("65", US), ("tk", US_TK), ("art", ART)], training="regular", strength=0.9),
    formation("un-25id", "un", "米第25歩兵師団とトルコ旅団", "uijongbu", [("24", US), ("27", US), ("35", US), ("turk", TR), ("art", ART)], training="regular", strength=0.9),
    formation("un-1cav", "un", "米第1騎兵師団(第8軍の予備)", "seoul", [("5cav", US), ("7cav", US), ("8cav", US), ("tk", US_TK)], training="regular", strength=0.9),
    # 第9軍団(中):英連邦第27旅団(加平の予備)・韓国第6師団(華川。崩れた)・米第24歩兵師団・第1海兵師団
    formation("un-27bde", "un", "英連邦第27旅団", "kapyong", [("27bde", UKB)], training="veteran", strength=0.9),
    formation("un-rok6", "un", "韓国第6師団", "hwacheon", [("2", ROK), ("7", ROK), ("19", ROK)], training="green", strength=0.7),
    formation("un-24id", "un", "米第24歩兵師団", "chunchon", [("5", US), ("19", US), ("21", US), ("art", ART)], training="regular", strength=0.9),
    formation("un-1mar", "un", "第1海兵師団", "yanggu", [("1mar", US), ("5mar", US), ("7mar", US), ("art", ART)], training="veteran", strength=0.9),
    # 第10軍団(中東):米第2歩兵師団・第7歩兵師団・韓国第5・第7師団
    formation("un-2id", "un", "米第2歩兵師団(フランス大隊つき)", "hongchon", [("9", US), ("23", US), ("38", US), ("art", ART)], training="veteran", strength=0.9),
    formation("un-7id", "un", "米第7歩兵師団", "inje", [("17", US), ("31", US), ("32", US)], training="regular", strength=0.9),
    formation("un-rok5", "un", "韓国第5・第7師団", "inje", [("5", ROK), ("7", ROK)], training="green", strength=0.7),
    # 韓国第3軍団(県里。5月の第2段階で崩れた)と韓国第1軍団(東海岸)
    formation("un-rok3c", "un", "韓国第3軍団(第3・第9師団)", "hyonni", [("3", ROK), ("9", ROK)], training="green", strength=0.7),
    formation("un-rok1c", "un", "韓国第1軍団(首都・第11師団)", "yangyang", [("cap", ROK), ("11", ROK)], training="green", strength=0.7),
    # ===== 中国人民志願軍(彭徳懐)と朝鮮人民軍 =====
    # 第19兵団(楊得志。西):第63・第64・第65軍。第63軍は臨津江の英第29旅団を攻めた(臨津江の調査メモ)
    formation("cn-63", "kp", "第63軍(第19兵団)", "kaesong", army(), training="veteran", strength=0.9),
    formation("cn-64", "kp", "第64軍(第19兵団)", "kaesong", army(), training="veteran", strength=0.9),
    formation("cn-65", "kp", "第65軍(第19兵団)", "chorwon", army(), training="veteran", strength=0.9),
    # 第3兵団(中):第12・第15・第60軍。第60師団は加平を攻めた(仮置きの割り当て)
    formation("cn-12", "kp", "第12軍(第3兵団)", "chorwon", army(), training="regular", strength=0.9),
    formation("cn-15", "kp", "第15軍(第3兵団)", "pyonggang", army(), training="regular", strength=0.9),
    formation("cn-60", "kp", "第60軍(第3兵団)", "kumhwa", army(), training="regular", strength=0.9),
    # 第13兵団の残り(中):第39・第40軍。第118師団(第40軍)は加平を攻めた
    formation("cn-39", "kp", "第39軍", "kumhwa", army(), training="veteran", strength=0.8),
    formation("cn-40", "kp", "第40軍", "kumsong", army(), training="veteran", strength=0.8),
    # 第9兵団(東中):第20・第27軍(長津湖から立ち直った。仮置き)
    formation("cn-20", "kp", "第20軍(第9兵団)", "kumsong", army(), training="regular", strength=0.8),
    formation("cn-27", "kp", "第27軍(第9兵団)", "kumsong", army(), training="regular", strength=0.8),
    # 朝鮮人民軍の軍団(東。5月の第2段階で韓国軍を攻めた。数と番号は TODO(要裏取り))
    formation("kp-east", "kp", "朝鮮人民軍の軍団(東)", "kosong", [("a", KP), ("b", KP), ("c", KP), ("d", KP)], training="regular", strength=0.7),
]


# 戦闘正面幅:山地の既定は3だが、志願軍は線の弱い所へ数個師団を夜に重ねて押し込んだ(華川の韓国第6師団・臨津江)。
# 3では数が効かず、AI 同士で3戦とも国連軍の決定的・志願軍の攻めはほぼすべて負けた。カンザス線の地域を6に(ゲームの設計)
WIDE = {rid: 6 for rid in ["munsan", "choksong", "yonchon", "hwacheon", "yanggu", "inje", "hyonni", "kapyong"]}


def cond(cid, region, points):
    return L([("id", cid), ("type", "region"), ("region", region), ("points", points)])


def loss(cid, mx, points):
    return L([("id", cid), ("type", "lossRatio"), ("max", mx), ("points", points)])


# 勝利の条件(ゲームの決め方)。志願軍:ソウルを取れば決定的(攻勢の目当て)、加平・春川・洪川・原州のどれかへ深く入れば限定的。
# 国連軍:ソウルを守り、カンザス線(臨津江・華川・麟蹄)を取り戻せば決定的(史実:6月のうちにカンザス線へ戻った)、ソウルを守れば限定的
VICTORY = L([
    ("kp", L([
        ("conditions", [cond("seoul", "seoul", 6), cond("uijongbu", "uijongbu", 2), cond("kapyong", "kapyong", 2), cond("chunchon", "chunchon", 2),
                        cond("hongchon", "hongchon", 2), cond("wonju", "wonju", 2), cond("kangnung", "kangnung", 1), loss("loss", 1.0, 2)]),
        ("decisive", L([("minPoints", 10), ("requires", ["seoul"])])),
        ("limited", L([("minPoints", 5), ("requires", [])])),
    ])),
    ("un", L([
        ("conditions", [cond("seoul", "seoul", 5), cond("choksong", "choksong", 2), cond("hwacheon", "hwacheon", 2), cond("inje", "inje", 2),
                        cond("yonchon", "yonchon", 1), cond("yangyang", "yangyang", 1), loss("loss", 0.5, 3)]),
        ("decisive", L([("minPoints", 12), ("requires", ["seoul", "choksong", "hwacheon", "inje"])])),
        ("limited", L([("minPoints", 5), ("requires", ["seoul"])])),
    ])),
])

# 航空隊(編隊1つ=実機約40機。数は TODO(要裏取り))。志願軍の航空は入れない(MiG-15 は鴨緑江の近くだけ)
AIR_WINGS = [
    L([("id", "un-5af"), ("side", "un"), ("name", "第5空軍(戦闘爆撃機)"), ("base", "suwon"), ("rangeKm", 500), ("fighters", 0.5), ("strike", 3)]),
    L([("id", "un-5af-s"), ("side", "un"), ("name", "第5空軍(金浦)"), ("base", "seoul"), ("rangeKm", 400), ("fighters", 0.5), ("strike", 2)]),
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
        if rid in WIDE:
            r["frontage"] = WIDE[rid]
        regions[rid] = r
        control[rid] = owner
    return L([
        ("id", "korea-spring-1951"),
        ("name", "志願軍の春季攻勢(1951年4〜6月)"),
        ("description",
         "中国人民志願軍の第5次戦役。約11個軍がカンザス線に攻めかかり、臨津江・華川・加平で国連軍の線を破ってソウルを目指す。"
         "国連軍はノー・ネーム線でソウルを守り、攻勢が尽きたところで反撃してカンザス線を取り戻せるか。1段階は4日、13段階。v0・概略図(軍団の顔ぶれと位置の多くは要裏取り)"),
        ("notes", "根拠は docs/research/korea-spring-1951.md。作り直しは tools/campaigns/build_korea_spring_1951.py。部隊1つ≒1個師団(志願軍の軍は3つ)。"
                  "地形の傾向は山地と西欧の農村、季節は春。志願軍の補給の苦しさは備蓄の上限で表す"),
        ("era", "1950-korea"),
        ("sides", [L([("id", "un"), ("name", "国連軍")]), L([("id", "kp"), ("name", "中国人民志願軍と朝鮮人民軍")])]),
        ("calendar", L([("startDate", START.isoformat()), ("daysPerStage", DAYS_PER_STAGE), ("stages", STAGES)])),
        ("weather", [L([("stage", 1), ("weather", "clear")]), L([("stage", 5), ("weather", "overcast")]), L([("stage", 7), ("weather", "rain")]),
                     L([("stage", 9), ("weather", "clear")])]),
        ("regions", regions),
        ("links", [L([("a", a), ("b", b), ("kind", k)]) for a, b, k in LINKS]),
        ("control", control),
        ("formations", FORMATIONS),
        ("airWings", AIR_WINGS),
        ("rules", L([
            # 補充:志願軍は後続の軍と新兵(仮置き)。国連軍は2%だと損耗より補充が多く損耗が負になったので1%
            ("replacementBySide", L([("un", 0.01), ("kp", 0.02)])),
            # 志願軍は1回の攻勢で約1週間分の糧食・弾薬しか運べなかったとされる(TODO(要裏取り))。備蓄の戻りを弾薬5割まで(仮置き)
            ("stockCap", L([("kp", L([("ammo", 0.5), ("fuel", 1)]))])),
            ("maxUnitsPerBattle", 10),
            # 志願軍は昼の航空と砲兵を避けて夜に攻めた(臨津江・加平とも夜の渡河と浸透)。攻め手の戦闘は始めの4時間を暗い時間に(時間数は仮置き)
            ("nightAttack", L([("kp", 4)])),
            ("air", L([("airOps", L([("aircraftPerGroup", L([("fighter", 4), ("strike", 8)])), ("fighterToe", "gen_air_fighter"), ("strikeToe", "gen_air_fighter_bomber")]))])),
        ])),
        ("historicalOutcome", L([
            ("winner", "un"),
            ("level", "decisive"),
            ("summary", "志願軍は臨津江・華川で国連軍の線を破ったが、国連軍はノー・ネーム線でソウルを守った。5月の第2段階は東の韓国軍を崩したが続かず、"
                        "5月21日に攻勢をやめた。国連軍は反撃し、6月のうちにカンザス線へ戻った。志願軍の損害は大きく、この後戦線は38度線の近くで固まった"),
        ])),
        ("victory", VICTORY),
    ])


if __name__ == "__main__":
    from historical_commanders import apply as apply_commanders

    OUT.write_text(json.dumps(apply_commanders(build()), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"書き出し: {OUT.relative_to(ROOT)}")
