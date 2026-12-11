#!/usr/bin/env python3
"""
ベルリンの戦い(ベルリン作戦。1945年4月16日〜5月2日)の戦役ファイル(v0・概略図)を作る。

    python3 tools/campaigns/build_berlin_1945.py

出力: data/campaigns/berlin-1945.json

4月16日、第1白ロシア方面軍(ジューコフ)がキュストリンの橋頭堡からゼーロウ高地へ、第1ウクライナ方面軍(コーネフ)がナイセ川を渡ってコットブス・シュプレムベルクへ攻めた。
ゼーロウ高地は19日に抜け、コーネフの戦車軍は南からベルリンへ向きを変えた。20日には第2白ロシア方面軍(ロコソフスキー)がシュテッティンの南でオーダー川を渡った。
25日に両方面軍はケッツィンで手をつなぎ、ベルリンを囲んだ。第9軍はハルベの森で包まれ、西から来たヴェンクの第12軍のほうへ抜けようとした。
同じ25日、トルガウのエルベ川で米軍とソ連軍が出会った。ベルリンの守備隊(ヴァイトリング)は5月2日に降伏した。
根拠と残りの裏取りは docs/research/berlin-1945.md。この環境では資料を確かめられず、一般に知られた経過の概略から組み立てた。

部隊の単位:バグラチオン作戦と同じく、1個の部隊をおおよそ1個師団(1944年の国ごとの実数の編制表)。ソ連の戦車軍は戦車旅団。
両軍の師団の数はとても多いので、軍ごとにまとめて減らした。師団の数・軍の位置の多くは TODO(要裏取り)
(出典候補:Le Tissier『Zhukov at the Oder』『Race for the Reichstag』『Slaughter at Halbe』、Beevor『Berlin: The Downfall 1945』、
Glantz『The Soviet Strategic Offensive in Europe: Berlin 1945』、Ziemke『Stalingrad to Berlin』)。
1段階は2日(4月16日を1日目として9段階で5月3日まで)。
"""

import json
from collections import OrderedDict as L
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/campaigns/berlin-1945.json"

START = date(1945, 4, 16)
DAYS_PER_STAGE = 2
STAGES = 9


def stage_of(d: date) -> int:
    return (d - START).days // DAYS_PER_STAGE + 1


def km(lat: float, lon: float) -> tuple[float, float]:
    """緯度経度から、戦役地図の上のおおよその km(経度1度は北緯52.5度で約68km、緯度1度は約111km)"""
    return round((lon - 12.4) * 68, 1), round((lat - 51.4) * 111, 1)


F = "western-farmland"
# 地域:名前、緯度、経度、補給の源、始めの持ち主、航空基地。座標は町の記事の概略
REGIONS = [
    # ベルリンと近郊
    ("berlin", "ベルリン(市街・官庁街)", 52.52, 13.40, "de", "de", True),
    ("berlin-east", "ベルリンの東の郊外(ケーペニック・マールツァーン)", 52.48, 13.62, None, "de", False),
    ("bernau", "ベルナウ(北東の郊外)", 52.68, 13.59, None, "de", False),
    ("oranienburg", "オラーニエンブルク(北の郊外)", 52.75, 13.24, None, "de", False),
    ("potsdam", "ポツダム(南西の郊外)", 52.40, 13.06, None, "de", False),
    ("ketzin", "ケッツィン・ナウエン(西の包囲の輪)", 52.48, 12.85, None, "de", False),
    ("zossen", "ツォッセン(陸軍総司令部)", 52.22, 13.45, None, "de", False),
    # オーダー川の線:第9軍
    ("seelow", "ゼーロウ高地", 52.53, 14.38, None, "de", False),
    ("wriezen", "ヴリーツェン(オーダーブルフの北)", 52.72, 14.13, None, "de", False),
    ("muencheberg", "ミュンヒェベルク・シュトラウスベルク", 52.50, 14.14, None, "de", False),
    ("frankfurt", "フランクフルト・アン・デア・オーダー(要塞)", 52.35, 14.55, None, "de", False),
    ("fuerstenwalde", "フュルステンヴァルデ(シュプレー川)", 52.36, 14.06, None, "de", False),
    ("halbe", "ハルベの森", 52.11, 13.70, None, "de", False),
    # ナイセ川の線:第4装甲軍
    ("cottbus", "コットブス", 51.76, 14.33, None, "de", False),
    ("spremberg", "シュプレムベルク", 51.57, 14.37, None, "de", False),
    ("luebben", "リュベン(シュプレーヴァルト)", 51.94, 13.89, None, "de", False),
    ("jueterbog", "ユーターボーク", 51.99, 13.07, None, "de", True),
    # 北:第3装甲軍
    ("eberswalde", "エーベルスヴァルデ(シュタイナー集団)", 52.83, 13.82, None, "de", False),
    ("schwedt", "シュヴェート(オーダー川の西岸)", 53.06, 14.28, None, "de", False),
    ("prenzlau", "プレンツラウ", 53.32, 13.86, None, "de", False),
    # 西:エルベ川へ
    ("belzig", "ベルツィヒ(第12軍)", 52.14, 12.59, "de", "de", False),
    ("torgau", "トルガウ(エルベ川)", 51.56, 13.00, None, "de", False),
    # ソ連の橋頭堡と後方
    ("kuestrin", "キュストリンの橋頭堡", 52.58, 14.64, "su", "su", True),
    ("lebus", "レーブスの橋頭堡(フランクフルトの北)", 52.43, 14.53, "su", "su", False),
    ("neisse-east", "ナイセ川の東岸(フォルスト・ムスカウ)", 51.70, 14.70, "su", "su", True),
    ("oder-east-n", "シュテッティンの南のオーダー川の東岸", 53.20, 14.50, "su", "su", True),
]

LINKS = [
    ("berlin", "berlin-east", "road"), ("berlin", "bernau", "rail"), ("berlin", "oranienburg", "rail"), ("berlin", "potsdam", "rail"),
    ("berlin", "zossen", "rail"), ("berlin-east", "muencheberg", "rail"), ("berlin-east", "fuerstenwalde", "rail"), ("berlin-east", "bernau", "road"),
    ("berlin-east", "zossen", "road"), ("bernau", "wriezen", "road"), ("bernau", "eberswalde", "rail"), ("bernau", "oranienburg", "road"),
    ("oranienburg", "ketzin", "road"), ("oranienburg", "eberswalde", "road"), ("potsdam", "ketzin", "road"), ("potsdam", "belzig", "rail"),
    ("potsdam", "jueterbog", "road"), ("potsdam", "zossen", "road"), ("ketzin", "belzig", "road"),
    ("zossen", "halbe", "road"), ("zossen", "jueterbog", "rail"), ("zossen", "luebben", "road"),
    ("seelow", "kuestrin", "rail"), ("seelow", "muencheberg", "rail"), ("seelow", "wriezen", "road"), ("seelow", "lebus", "road"),
    ("wriezen", "kuestrin", "road"), ("wriezen", "eberswalde", "road"), ("muencheberg", "fuerstenwalde", "road"),
    ("frankfurt", "lebus", "rail"), ("frankfurt", "fuerstenwalde", "rail"), ("frankfurt", "seelow", "road"),
    ("fuerstenwalde", "halbe", "road"), ("halbe", "luebben", "road"), ("halbe", "jueterbog", "track"),
    ("cottbus", "neisse-east", "rail"), ("cottbus", "spremberg", "rail"), ("cottbus", "luebben", "rail"), ("cottbus", "frankfurt", "road"),
    ("spremberg", "neisse-east", "road"), ("spremberg", "torgau", "road"), ("spremberg", "luebben", "road"),
    ("luebben", "jueterbog", "road"), ("jueterbog", "torgau", "road"), ("jueterbog", "belzig", "road"), ("torgau", "belzig", "track"),
    ("eberswalde", "schwedt", "road"), ("schwedt", "prenzlau", "road"), ("schwedt", "oder-east-n", "road"), ("prenzlau", "oder-east-n", "road"),
    ("prenzlau", "oranienburg", "road"),
]
# 築城した地域(独が守るときの塹壕線):ゼーロウ高地の陣地とベルリンの市街の防衛環、フランクフルトの要塞(TODO(要裏取り):陣地の線の位置)
FORTIFIED = ["seelow", "berlin", "frankfurt"]

GR = "de-gr-1944"
VGR = "de-vgr-1944"
PZ = "de-pz4-abt-1944"
PG = "de-pzgr-regt-1944"
RIFLE = "su-rifle-regt-1944"
TBDE = "su-tank-bde-1944"
IS2 = "su-heavy-tank-regt-1944"
RIFLE_STRENGTH = 0.6
GR_STRENGTH = 0.6


def formation(fid, side, name, region, units, arrive=None, training=None, strength=None, ammo=None, fuel=None):
    f = L([("id", fid), ("side", side), ("name", name), ("region", region)])
    if arrive:
        f["arriveStage"] = stage_of(arrive)
    out = []
    for u, toe in units:
        d = L([("id", f"{fid}-{u}"), ("toe", toe)])
        if training:
            d["training"] = training
        st = strength if strength is not None else (RIFLE_STRENGTH if toe == RIFLE else GR_STRENGTH if toe in (GR, VGR) else None)
        if st:
            d["strength"] = st
        if ammo is not None:
            d["ammo"] = ammo
        if fuel is not None:
            d["fuel"] = fuel
        out.append(d)
    f["units"] = out
    return f


def inf(n, toe=GR, prefix="i"):
    return [(f"{prefix}{i + 1}", toe) for i in range(n)]


def panzer(n):
    return [u for i in range(n) for u in ((f"pz{i + 1}", PZ), (f"pg{i + 1}", PG))]


def rifle(n, tanks=0, heavy=0):
    return [(f"r{i + 1}", RIFLE) for i in range(n)] + [(f"tb{i + 1}", TBDE) for i in range(tanks)] + [(f"hv{i + 1}", IS2) for i in range(heavy)]


# 独の燃料と弾薬:1945年4月の独軍は燃料がほとんどなく、弾薬も乏しかった(仮置き。TODO(要裏取り))
SHORT = dict(ammo=0.6, fuel=0.3)

FORMATIONS = [
    # ===== 独軍(ヴァイクセル軍集団・ハインリツィ、中央軍集団の一部)=====
    # 第9軍(ブッセ):第56装甲軍団がゼーロウ高地、第101軍団が北、第11SS装甲軍団・第5SS山岳軍団が南、フランクフルトの要塞
    formation("de-lvi", "de", "第56装甲軍団(ゼーロウ高地。第9降下猟兵・第20装甲擲弾兵・第303歩兵師団)", "seelow", inf(3) + panzer(1), training="regular", **SHORT),
    formation("de-ci", "de", "第101軍団(ヴリーツェン)", "wriezen", inf(3), training="regular", **SHORT),
    formation("de-xi-ss", "de", "第11SS装甲軍団(フュルステンヴァルデ)", "fuerstenwalde", inf(2) + panzer(1), training="regular", **SHORT),
    formation("de-frankfurt", "de", "フランクフルトの要塞の守備隊", "frankfurt", inf(2), training="green", **SHORT),
    # 予備:SSノルトラント・第18装甲擲弾兵師団・ミュンヒェベルク装甲師団(シュトラウスベルク)
    formation("de-reserve", "de", "軍集団の予備(ノルトラント・第18装甲擲弾兵・ミュンヒェベルク)", "muencheberg", panzer(2), training="veteran", strength=0.5, **SHORT),
    # 第4装甲軍(グレーザー):ナイセ川の線。第21装甲師団・総統護衛師団はコットブス・シュプレムベルクの後ろ
    formation("de-4pza-n", "de", "第4装甲軍の北(コットブス)", "cottbus", inf(3) + panzer(1), training="regular", **SHORT),
    formation("de-4pza-s", "de", "第4装甲軍の南(シュプレムベルク)", "spremberg", inf(2) + panzer(1), training="regular", **SHORT),
    # 第3装甲軍(マントイフェル):シュテッティンの南のオーダー川の線
    formation("de-3pza", "de", "第3装甲軍(シュヴェート)", "schwedt", inf(4), training="regular", **SHORT),
    formation("de-3pza-rear", "de", "第3装甲軍の後方(プレンツラウ)", "prenzlau", inf(1), training="green", **SHORT),
    # シュタイナー集団(北からベルリンを救うはずの、名ばかりの軍)
    formation("de-steiner", "de", "シュタイナー集団", "eberswalde", inf(2), training="green", strength=0.5, **SHORT),
    # ベルリンの守備隊(ヴァイトリング):国民突撃隊・ヒトラー・ユーゲント・警察と、下がってきた部隊
    formation("de-berlin", "de", "ベルリンの守備隊(国民突撃隊・警察ほか)", "berlin", inf(4, VGR), training="green", strength=0.5, **SHORT),
    formation("de-berlin-e", "de", "ベルリンの東の防衛環", "berlin-east", inf(2, VGR), training="green", strength=0.5, **SHORT),
    # 第12軍(ヴェンク):エルベ川の西を向いていた新しい師団(シャルンホルスト・ウルリヒ・フォン・フッテン・テオドール・ケルナー)。燃料は少しあった
    formation("de-12a", "de", "第12軍(ヴェンク)", "belzig", inf(3), training="green", strength=0.8),
    # ===== ソ連軍 =====
    # 第1白ロシア方面軍(ジューコフ):キュストリンの橋頭堡から第8親衛軍・第5打撃軍・第3打撃軍・第47軍、北に第61軍・第1ポーランド軍、
    # 南に第69軍・第33軍。第1・第2親衛戦車軍
    formation("su-8ga", "su", "第8親衛軍(チュイコフ)", "kuestrin", rifle(5, heavy=1), training="veteran"),
    formation("su-5sa", "su", "第5打撃軍・第3打撃軍", "kuestrin", rifle(6, heavy=1), training="veteran"),
    formation("su-47a", "su", "第47軍・第61軍・第1ポーランド軍", "kuestrin", rifle(5), training="regular"),
    formation("su-1gta", "su", "第1親衛戦車軍(カトゥコフ)", "kuestrin", rifle(1, tanks=4), training="veteran"),
    formation("su-2gta", "su", "第2親衛戦車軍(ボグダノフ)", "kuestrin", rifle(1, tanks=4), training="veteran"),
    formation("su-69a", "su", "第69軍・第33軍", "lebus", rifle(6), training="regular"),
    # 第1ウクライナ方面軍(コーネフ):第3親衛軍・第13軍・第5親衛軍がナイセ川を渡り、第3・第4親衛戦車軍がベルリンの南と西へ
    formation("su-1uf", "su", "第13軍・第3親衛軍・第5親衛軍", "neisse-east", rifle(8, heavy=1), training="veteran"),
    formation("su-3gta", "su", "第3親衛戦車軍(ルイバルコ)", "neisse-east", rifle(1, tanks=4), training="veteran"),
    formation("su-4gta", "su", "第4親衛戦車軍(レリュシェンコ)", "neisse-east", rifle(1, tanks=4), training="veteran"),
    # 第2白ロシア方面軍(ロコソフスキー):4月20日からシュテッティンの南でオーダー川を渡った(第65・第70・第49軍)
    formation("su-2bf", "su", "第2白ロシア方面軍(第65・第70・第49軍)", "oder-east-n", rifle(7, tanks=1), training="regular"),
]


def cond(cid, region, points):
    return L([("id", cid), ("type", "region"), ("region", region), ("points", points)])


def loss(cid, mx, points):
    return L([("id", cid), ("type", "lossRatio"), ("max", mx), ("points", points)])


# 勝利の条件(ゲームの決め方)。ソ:ベルリンを取り、西のケッツィンで包囲を閉じれば決定的(史実)、ベルリンを取れば限定的。
# 独:ベルリンを保ち、ゼーロウ高地かフランクフルトを持ちこたえれば決定的、ベルリンを保てば限定的
VICTORY = L([
    ("su", L([
        ("conditions", [cond("berlin", "berlin", 8), cond("ketzin", "ketzin", 3), cond("potsdam", "potsdam", 2), cond("seelow", "seelow", 2),
                        cond("torgau", "torgau", 2), cond("halbe", "halbe", 1), cond("zossen", "zossen", 1), loss("loss", 2.0, 2)]),
        ("decisive", L([("minPoints", 16), ("requires", ["berlin", "ketzin"])])),
        ("limited", L([("minPoints", 10), ("requires", ["berlin"])])),
    ])),
    ("de", L([
        ("conditions", [cond("berlin", "berlin", 8), cond("seelow", "seelow", 3), cond("frankfurt", "frankfurt", 1), cond("cottbus", "cottbus", 1),
                        cond("potsdam", "potsdam", 1), loss("loss", 1.0, 2)]),
        ("decisive", L([("minPoints", 12), ("requires", ["berlin", "seelow"])])),
        ("limited", L([("minPoints", 8), ("requires", ["berlin"])])),
    ])),
])

# 航空隊(編隊1つ=実機約40機。数はすべて TODO(要裏取り))
#  - 独:第6航空艦隊の残り。燃料がなく、出られる機は少なかった
#  - ソ:第16航空軍(第1白ロシア方面軍)・第2航空軍(第1ウクライナ方面軍)・第4航空軍(第2白ロシア方面軍)。7,500機ほどとされる
AIR_WINGS = [
    L([("id", "de-lf6"), ("side", "de"), ("name", "第6航空艦隊の残り"), ("base", "berlin"), ("rangeKm", 250), ("fighters", 2), ("strike", 1)]),
    L([("id", "de-lf6-s"), ("side", "de"), ("name", "第6航空艦隊(ユーターボーク)"), ("base", "jueterbog"), ("rangeKm", 250), ("fighters", 1), ("strike", 1)]),
    L([("id", "su-16va"), ("side", "su"), ("name", "第16航空軍"), ("base", "kuestrin"), ("rangeKm", 300), ("fighters", 5), ("strike", 6)]),
    L([("id", "su-2va"), ("side", "su"), ("name", "第2航空軍"), ("base", "neisse-east"), ("rangeKm", 300), ("fighters", 4), ("strike", 5)]),
    L([("id", "su-4va"), ("side", "su"), ("name", "第4航空軍"), ("base", "oder-east-n"), ("rangeKm", 300), ("fighters", 2), ("strike", 2)]),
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
        ("id", "berlin-1945"),
        ("name", "ベルリンの戦い(1945年4〜5月)"),
        ("description",
         "ベルリン作戦。ジューコフはゼーロウ高地を正面から、コーネフはナイセ川を渡って南から、ロコソフスキーは北からベルリンへ。"
         "独軍はオーダー川の線と首都の防衛環を守り、ヴェンクの第12軍は西から来られるか。1段階は2日、9段階。v0・概略図(師団の数・日付の多くは要裏取り)"),
        ("notes", "根拠は docs/research/berlin-1945.md。作り直しは tools/campaigns/build_berlin_1945.py。部隊1つ≒1個師団(1944年の国ごとの実数の編制表)。"
                  "両軍の師団は軍ごとにまとめて減らした。米軍(エルベ川)は表していない"),
        ("era", "1944-ostfront"),
        ("sides", [L([("id", "de"), ("name", "ドイツ軍")]), L([("id", "su"), ("name", "ソ連軍")])]),
        ("calendar", L([("startDate", START.isoformat()), ("daysPerStage", DAYS_PER_STAGE), ("stages", STAGES)])),
        # 4月の晴れと曇り(仮置き)
        ("weather", [L([("stage", 1), ("weather", "clear")]), L([("stage", 4), ("weather", "overcast")]), L([("stage", 6), ("weather", "rain")]),
                     L([("stage", 7), ("weather", "overcast")])]),
        ("regions", regions),
        ("links", [L([("a", a), ("b", b), ("kind", k)]) for a, b, k in LINKS]),
        ("control", control),
        ("formations", FORMATIONS),
        ("airWings", AIR_WINGS),
        ("rules", L([
            # 補充:独はもうなく、ソは予備から(仮置き)
            ("replacementBySide", L([("de", 0.0), ("su", 0.03)])),
            # 独の燃料と弾薬:燃料の工場は爆撃で止まっていた(仮置き)
            ("stockCap", L([("de", L([("ammo", 0.6), ("fuel", 0.3)]))])),
            ("maxUnitsPerBattle", 10),
            ("air", L([("airOps", L([("aircraftPerGroup", L([("fighter", 4), ("strike", 8)])), ("fighterToe", "gen_air_fighter"), ("strikeToe", "gen_air_dive_bomber")]))])),
        ])),
        ("historicalOutcome", L([
            ("winner", "su"),
            ("level", "decisive"),
            ("summary", "ゼーロウ高地は19日に抜けた。25日にケッツィンでベルリンの包囲が閉じ、同じ日にトルガウで米軍と出会った。"
                        "第9軍はハルベで包まれ、一部が第12軍のほうへ抜けた。30日にヒトラーが自殺し、5月2日にベルリンの守備隊が降伏した"),
        ])),
        ("victory", VICTORY),
    ])


if __name__ == "__main__":
    from artillery import add_artillery
    from historical_commanders import apply as apply_commanders

    OUT.write_text(json.dumps(apply_commanders(add_artillery(build(), {"de": "de-art-abt-lefh18", "su": "su-art-bn-m30"})), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"書き出し: {OUT.relative_to(ROOT)}")
