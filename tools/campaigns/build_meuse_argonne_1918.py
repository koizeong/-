#!/usr/bin/env python3
"""
ムーズ=アルゴンヌ攻勢(1918年9月26日〜11月11日)の戦役ファイル(v0・概略図)を作る。

    python3 tools/campaigns/build_meuse_argonne_1918.py

出力: data/campaigns/meuse-argonne-1918.json

米第1軍(パーシング)が、アルゴンヌの森とムーズ川の間を北へ、独の3つの陣地(エッツェル=ギーゼルヘア陣地・クリームヒルト陣地・フライア陣地)を破って
セダンの鉄道を目指した。初日は第1軍団(アルゴンヌ)・第5軍団(モンフォコン)・第3軍団(ムーズ川)の9個師団が第1線、5個師団が予備。
独は第1線に5個師団・予備に12個師団で、数日のうちに6個師団ほどを投じた。モンフォコンは2日目に落ちたが、攻撃はクリームヒルト陣地の前で止まり、
10月14日に第32・第5師団がロマーニュとキュネルの高地を取って陣地を破った。11月1日の最後の攻撃でバリクール・ビュザンシーを取り、
11月7日にセダンの向かいの高地に届き、ムーズ川を東へ渡ったところで休戦となった。
第一次大戦のルールパック ww1 で戦う(生成器の編成「1918年の西部戦線」に米のパックを足した)。根拠と残りの裏取りは docs/research/meuse-argonne-1918.md。

部隊の単位:米の師団(4個歩兵連隊、約2万8千名)は1918年の歩兵連隊2つ(旅団ほど)で代える。独の師団は弱っていたので1918年の歩兵連隊1つ(戦力7〜8割)。
仏は1918年の歩兵連隊。師団の数・位置・着いた日の多くは TODO(要裏取り)
(出典候補:米陸軍軍史センター『The Meuse-Argonne Offensive』、ABMC『American Armies and Battlefields in Europe』、
Ferrell『America's Deadliest Battle』、Lengel『To Conquer Hell』)。
1段階は4日(9月26日を1日目として12段階で11月11日まで)。
"""

import json
from collections import OrderedDict as L
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/campaigns/meuse-argonne-1918.json"

START = date(1918, 9, 26)
DAYS_PER_STAGE = 4
STAGES = 12


def stage_of(d: date) -> int:
    return (d - START).days // DAYS_PER_STAGE + 1


def km(lat: float, lon: float) -> tuple[float, float]:
    """緯度経度から、戦役地図の上のおおよその km(経度1度は北緯49度で約73km、緯度1度は約111km)"""
    return round((lon - 4.8) * 73, 1), round((lat - 49.1) * 111, 1)


F = "western-farmland"
FOREST = "ardennes-winter"  # アルゴンヌの森は深い森の地形の傾向で代える(冬の雪は季節で置き換えないので、9〜10月の地面は戦役の天候による)
# 地域:名前、緯度、経度、補給の源、始めの持ち主、地形の傾向。座標は町の中心のおおよその値(TODO(要裏取り):IGN の地図)
REGIONS = [
    # 連合の後方
    ("stemenehould", "サント=ムヌー(仏第4軍の後方)", 49.09, 4.90, "al", "al", F),
    ("clermont", "クレルモン=アン=アルゴンヌ(米第1軍の後方)", 49.11, 5.07, "al", "al", F),
    ("verdun", "ヴェルダン", 49.16, 5.38, "al", "al", F),
    # 米の出発の線(1916年のヴェルダンの戦場の西)
    ("lachalade", "ラ・シャラード(第1軍団)", 49.17, 4.96, None, "al", FOREST),
    ("avocourt", "アヴォクール(第5軍団)", 49.20, 5.14, None, "al", F),
    ("mortomme", "モール=トム(第3軍団)", 49.22, 5.24, None, "al", F),
    # 独の第1の陣地(エッツェル=ギーゼルヘア陣地)
    ("argonne", "アルゴンヌの森", 49.25, 4.94, None, "de", FOREST),
    ("varennes", "ヴァレンヌ(エール川)", 49.225, 5.03, None, "de", F),
    ("montfaucon", "モンフォコン", 49.274, 5.135, None, "de", F),
    ("brieulles", "ブリュール=シュル=ムーズ", 49.33, 5.19, None, "de", F),
    ("meuseheights", "ムーズ高地(東岸)", 49.30, 5.30, None, "de", F),
    # 独の第2の陣地(クリームヒルト陣地。ロマーニュとキュネルの高地)
    ("exermont", "エグゼルモン", 49.29, 5.02, None, "de", F),
    ("grandpre", "グランプレ(エール川)", 49.34, 4.87, None, "de", FOREST),
    ("romagne", "ロマーニュ(コート・ダム・マリー)", 49.33, 5.08, None, "de", F),
    ("cunel", "キュネル", 49.335, 5.12, None, "de", F),
    ("landres", "ランドル=エ=サン=ジョルジュ", 49.36, 5.00, None, "de", F),
    # 独の第3の陣地(フライア陣地)と後方
    ("barricourt", "バリクールの高地", 49.42, 5.05, None, "de", F),
    ("buzancy", "ビュザンシー", 49.43, 4.95, None, "de", F),
    ("dun", "デュン=シュル=ムーズ", 49.385, 5.18, None, "de", F),
    ("beaumont", "ボーモン=アン=アルゴンヌ", 49.52, 5.05, None, "de", F),
    ("stenay", "ステネ(ムーズ川)", 49.49, 5.19, None, "de", F),
    # 独の補給の源:セダン(メス〜リールの鉄道)とモンメディ
    ("sedan", "セダン(鉄道の要)", 49.70, 4.94, "de", "de", F),
    ("montmedy", "モンメディ", 49.52, 5.37, "de", "de", F),
]
ROAD, RAIL = "road", "rail"
LINKS = [
    # 連合の後方
    ("stemenehould", "clermont", RAIL), ("clermont", "verdun", RAIL),
    ("stemenehould", "lachalade", ROAD), ("clermont", "lachalade", ROAD), ("clermont", "avocourt", ROAD), ("verdun", "mortomme", ROAD), ("verdun", "meuseheights", ROAD),
    # 出発の線の横
    ("lachalade", "avocourt", ROAD), ("avocourt", "mortomme", ROAD),
    # 第1の陣地へ
    ("lachalade", "argonne", ROAD), ("lachalade", "varennes", ROAD), ("avocourt", "varennes", ROAD), ("avocourt", "montfaucon", ROAD),
    ("mortomme", "montfaucon", ROAD), ("mortomme", "brieulles", ROAD),
    # 第1の陣地の横
    ("argonne", "varennes", ROAD), ("varennes", "montfaucon", ROAD), ("montfaucon", "brieulles", ROAD), ("brieulles", "meuseheights", ROAD),
    # 第2の陣地へ
    ("argonne", "grandpre", ROAD), ("varennes", "exermont", ROAD), ("exermont", "romagne", ROAD), ("exermont", "landres", ROAD),
    ("montfaucon", "romagne", ROAD), ("montfaucon", "cunel", ROAD), ("brieulles", "cunel", ROAD), ("brieulles", "dun", ROAD), ("meuseheights", "dun", ROAD),
    # 第2の陣地の横
    ("grandpre", "landres", ROAD), ("landres", "romagne", ROAD), ("romagne", "cunel", ROAD),
    # 第3の陣地と後方
    ("grandpre", "buzancy", ROAD), ("landres", "buzancy", ROAD), ("landres", "barricourt", ROAD), ("romagne", "barricourt", ROAD), ("cunel", "dun", ROAD),
    ("barricourt", "buzancy", ROAD), ("barricourt", "dun", ROAD), ("barricourt", "beaumont", ROAD), ("buzancy", "beaumont", ROAD),
    ("dun", "stenay", ROAD), ("beaumont", "stenay", ROAD), ("beaumont", "sedan", RAIL), ("stenay", "montmedy", RAIL), ("stenay", "sedan", RAIL),
    ("meuseheights", "montmedy", ROAD), ("sedan", "montmedy", RAIL), ("buzancy", "sedan", ROAD),
]
# 築城した地域:独の4年の陣地(第1の陣地のモンフォコン・アルゴンヌの森と、クリームヒルト陣地)。ムーズ高地は1916年からの独の陣地。ヴェルダンは仏の要塞の町
FORTIFIED = {"argonne": "de", "montfaucon": "de", "romagne": "de", "cunel": "de", "landres": "de", "grandpre": "de", "meuseheights": "de", "verdun": "al"}

INF_US = "us-ir-1918"
INF_DE = "de-ir-1918"
INF_FR = "fr-ir-1918"
FT = "fr-ft-bn-1918"


def unit(uid, toe, training=None, strength=None):
    u = L([("id", uid), ("toe", toe)])
    if training:
        u["training"] = training
    if strength:
        u["strength"] = strength
    return u


def formation(fid, side, name, region, units, arrive=None):
    f = L([("id", fid), ("side", side), ("name", name), ("region", region)])
    if arrive:
        f["arriveStage"] = stage_of(arrive)
    f["units"] = units
    return f


def us_div(fid, name, region, training="green", arrive=None):
    """米の師団:歩兵旅団2つを1918年の歩兵連隊2つで代える。初日の9個師団の多くは戦いの経験がなかった(未熟)"""
    return formation(fid, "al", name, region, [unit(f"{fid}-1", INF_US, training), unit(f"{fid}-2", INF_US, training)], arrive)


def de_div(fid, name, region, strength=0.85, training="regular", arrive=None):
    """独の師団:1918年秋の師団は大隊の兵が少なかった(戦力の割合は仮置き)"""
    return formation(fid, "de", name, region, [unit(fid, INF_DE, training, strength)], arrive)


FORMATIONS = [
    # ===== 米第1軍(パーシング)。9月26日の第1線(左から右へ。中:ABMC・army.mil)=====
    # 第1軍団(リゲット):第77・第28・第35師団
    us_div("us-77d", "第77師団", "lachalade"),
    us_div("us-28d", "第28師団", "lachalade", "regular"),
    us_div("us-35d", "第35師団", "avocourt"),
    # 第5軍団(キャメロン):第91・第37・第79師団(モンフォコンへ)
    us_div("us-91d", "第91師団", "avocourt"),
    us_div("us-37d", "第37師団", "avocourt"),
    us_div("us-79d", "第79師団", "mortomme"),
    # 第3軍団(ブラード):第4・第80・第33師団
    us_div("us-4d", "第4師団", "mortomme"),
    us_div("us-80d", "第80師団", "mortomme"),
    us_div("us-33d", "第33師団", "mortomme"),
    # 予備の5個師団(師団の名は TODO(要裏取り))
    formation("us-res", "al", "第1軍の予備", "clermont", [unit(f"us-res-{i + 1}", INF_US, "green") for i in range(4)]),
    # 戦車:第304戦車旅団(ルノー FT)。初日に参加、稼働数は TODO(要裏取り)
    formation("us-304tb", "al", "第304戦車旅団", "avocourt", [unit("us-304tb-1", FT, strength=0.7)]),
    # ===== 増援(10月) =====
    # 経験のある師団が初日の師団と替わった。10月14日、第32・第5師団がロマーニュとキュネルを取った(中:ABMC)。
    # ほかの師団の名・着いた日は TODO(要裏取り)
    us_div("us-32d", "第32師団", "clermont", "veteran", date(1918, 9, 30)),
    us_div("us-5d", "第5師団", "clermont", "regular", date(1918, 10, 8)),
    formation("us-oct", "al", "10月の増援の師団", "clermont", [unit(f"us-oct-{i + 1}", INF_US, "veteran") for i in range(4)], date(1918, 10, 2)),
    formation("us-nov", "al", "11月1日の攻撃の師団", "clermont", [unit(f"us-nov-{i + 1}", INF_US, "regular") for i in range(3)], date(1918, 10, 24)),
    # ===== 仏軍 =====
    # 仏第4軍(グーロー)はアルゴンヌの西を並んで攻めた。地図の西の端の一部だけ(大きさは仮置き)
    formation("fr-4a", "al", "仏第4軍(アルゴンヌの西)", "stemenehould", [unit("fr-4a-1", INF_FR), unit("fr-4a-2", INF_FR)]),
    # 仏第17軍団:ムーズ川の東(10月8日からムーズ高地を攻めた。日付・大きさは TODO(要裏取り))
    formation("fr-17c", "al", "仏第17軍団(ムーズ川の東)", "verdun", [unit("fr-17c-1", INF_FR), unit("fr-17c-2", INF_FR)]),
    # ===== 独軍(ガルヴィッツ軍集団の第5軍・第3軍の一部)=====
    # 第1線の5個師団(中:warfarehistorynetwork)。名は TODO(要裏取り)
    de_div("de-l1", "第1線の師団(アルゴンヌ)", "argonne", 0.85),
    de_div("de-l2", "第1線の師団(ヴァレンヌ)", "varennes", 0.75, "green"),
    de_div("de-l3", "第1線の師団(モンフォコン)", "montfaucon", 0.85),
    de_div("de-l4", "第1線の師団(ブリュール)", "brieulles", 0.75, "green"),
    de_div("de-l5", "第1線の師団(ムーズ高地)", "meuseheights", 0.85),
    # 予備の12個師団のうちクリームヒルト陣地の後ろにいたもの(位置は見立て)
    de_div("de-r1", "予備の師団", "romagne"),
    de_div("de-r2", "予備の師団", "cunel"),
    de_div("de-r3", "予備の師団", "landres"),
    de_div("de-r4", "予備の師団", "grandpre"),
    de_div("de-r5", "予備の師団", "dun"),
    de_div("de-r6", "予備の師団", "buzancy"),
    # 数日のうちに投じた6個師団ほど(中:warfarehistorynetwork)と、10月の後の師団(数は TODO(要裏取り))
    formation("de-w1", "de", "投じられた予備(第1波)", "sedan", [unit(f"de-w1-{i + 1}", INF_DE, "regular", 0.9) for i in range(6)], date(1918, 9, 28)),
    formation("de-w2", "de", "投じられた予備(第2波)", "montmedy", [unit(f"de-w2-{i + 1}", INF_DE, "regular", 0.8) for i in range(4)], date(1918, 10, 12)),
]


def cond(cid, region, points):
    return L([("id", cid), ("type", "region"), ("region", region), ("points", points)])


def loss(cid, max_ratio, points):
    return L([("id", cid), ("type", "lossRatio"), ("max", max_ratio), ("points", points)])


# 勝利の条件(ゲームの決め方)。米仏:クリームヒルト陣地(ロマーニュ・キュネル)を破れば限定的、ビュザンシー・ボーモンまで進み
# セダンの鉄道を脅かせば決定的(史実)。独:クリームヒルト陣地を保てば限定的、モンフォコンも保てば決定的
VICTORY = L([
    ("al", L([
        ("conditions", [cond("montfaucon", "montfaucon", 2), cond("romagne", "romagne", 3), cond("cunel", "cunel", 2), cond("landres", "landres", 2),
                        cond("grandpre", "grandpre", 1), cond("barricourt", "barricourt", 2), cond("buzancy", "buzancy", 2), cond("beaumont", "beaumont", 3),
                        cond("sedan", "sedan", 4), cond("verdun", "verdun", 1), loss("loss", 1.5, 2)]),
        ("decisive", L([("minPoints", 16), ("requires", ["romagne", "cunel", "buzancy", "beaumont"])])),
        ("limited", L([("minPoints", 9), ("requires", ["romagne", "cunel"])])),
    ])),
    ("de", L([
        ("conditions", [cond("montfaucon", "montfaucon", 3), cond("romagne", "romagne", 3), cond("cunel", "cunel", 2), cond("landres", "landres", 2),
                        cond("barricourt", "barricourt", 2), cond("buzancy", "buzancy", 1), cond("sedan", "sedan", 3), loss("loss", 1.0, 2)]),
        ("decisive", L([("minPoints", 14), ("requires", ["montfaucon", "romagne", "cunel"])])),
        ("limited", L([("minPoints", 8), ("requires", ["romagne"])])),
    ])),
])


def build():
    regions = L()
    control = L()
    for rid, name, lat, lon, supply, owner, biome in REGIONS:
        x, y = km(lat, lon)
        r = L([("name", name), ("x", x), ("y", y), ("biome", biome)])
        if supply:
            r["supply"] = supply
        if rid in FORTIFIED:
            r["fortified"] = L([("works", "trench"), ("side", FORTIFIED[rid])])
        regions[rid] = r
        control[rid] = owner
    return L([
        ("id", "meuse-argonne-1918"),
        ("name", "ムーズ=アルゴンヌ攻勢(1918年9〜11月)"),
        ("description",
         "米第1軍がアルゴンヌの森とムーズ川の間を北へ攻める。モンフォコンの丘、ロマーニュとキュネルのクリームヒルト陣地、そしてセダンの鉄道へ。"
         "経験のない大きな師団で、4年かけて築いた独の陣地を破れるか。第一次大戦のルール(深い掩蔽壕・遅く故障する戦車)。"
         "1段階は4日、12段階。v0・概略図(師団の名・日付の多くは要裏取り)"),
        ("notes", "根拠は docs/research/meuse-argonne-1918.md。作り直しは tools/campaigns/build_meuse_argonne_1918.py。米の師団は歩兵連隊2つ、独の師団は1つ。"
                  "戦術の戦闘は生成器の編成「1918年の西部戦線」(ルールパック ww1)。独の第1の陣地・クリームヒルト陣地・ムーズ高地は塹壕線"),
        ("era", "1918-west"),
        ("sides", [L([("id", "de"), ("name", "ドイツ軍")]), L([("id", "al"), ("name", "米仏軍")])]),
        ("calendar", L([("startDate", START.isoformat()), ("daysPerStage", DAYS_PER_STAGE), ("stages", STAGES)])),
        # 26日の朝は霧、10月は冷たい雨の日が多かった(TODO(要裏取り):段階ごとの天候)
        ("weather", [L([("stage", 1), ("weather", "fog")]), L([("stage", 2), ("weather", "overcast")]), L([("stage", 3), ("weather", "rain")]),
                     L([("stage", 6), ("weather", "overcast")]), L([("stage", 7), ("weather", "rain")]), L([("stage", 10), ("weather", "overcast")])]),
        ("regions", regions),
        ("links", [L([("a", a), ("b", b), ("kind", k)]) for a, b, k in LINKS]),
        ("control", control),
        ("formations", FORMATIONS),
        ("rules", L([
            # 米の補給:前線の後ろの数本の道に車と砲が詰まり、弾と食べ物が届かなかった(仮置き:弾薬・燃料の戻りの上限)
            ("stockCap", L([("al", L([("ammo", 0.8), ("fuel", 0.8)])), ("de", L([("ammo", 0.8), ("fuel", 0.6)]))])),
            # 補充:米は本国から兵が来続けた。独は補充が尽きかけていた(仮置き)
            ("replacementBySide", L([("de", 0.02), ("al", 0.03)])),
        ])),
        ("historicalOutcome", L([
            ("winner", "al"),
            ("level", "decisive"),
            ("summary", "モンフォコンは2日目に落ちたが攻撃はクリームヒルト陣地の前で止まり、10月14日にロマーニュとキュネルの高地を取って陣地を破った。"
                        "11月1日の攻撃でバリクールの高地とビュザンシーを取り、11月7日にはセダンの向かいに届いて、ムーズ川を東へ渡ったところで休戦となった。"
                        "米は約12万名(うち戦死約2万6千)を失い、米の歴史で最も多くの戦死者を出した戦いとなった"),
        ])),
        ("victory", VICTORY),
    ])


if __name__ == "__main__":
    from artillery import add_artillery
    from historical_commanders import apply as apply_commanders

    # 砲兵:米の師団砲兵(75mm 野砲2個連隊・155mm 榴弾砲1個連隊)は多くが仏の砲。師団2つにつき1つ(部隊4つにつき1つ)の目安、
    # 独は部隊3つにつき1つ(TODO(要裏取り):砲の数)
    data = add_artillery(build(), {"al": "fr-art-grp-75"}, per=4)
    data = add_artillery(data, {"de": "de-art-abt-1918"}, per=3)
    OUT.write_text(json.dumps(apply_commanders(data), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"書き出し: {OUT.relative_to(ROOT)}")
