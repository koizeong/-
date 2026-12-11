#!/usr/bin/env python3
"""
独の春季攻勢(ミヒャエル作戦。1918年3月21日〜4月5日)の戦役ファイル(v0・概略図)を作る。

    python3 tools/campaigns/build_michael_1918.py

出力: data/campaigns/michael-1918.json

3月21日、独の第17軍(ベロー)・第2軍(マルヴィッツ)・第18軍(フーティア)が、アラスからラ・フェールまでの英第3軍(ビング)・第5軍(ゴフ)を攻めた。
霧と嵐の砲撃で英第5軍の前方地帯は1日で崩れ、独軍はソンム川を越えてペロンヌ・ハム・ノワイヨン(24〜25日)、アルベール・モンディディエ(26〜27日)を取った。
3月26日のドゥラン会議でフォッシュが英仏軍の調整を任され、仏の予備(ペレ・アンベール・ドゥブネ)が南から入った。28日のアラスへの攻撃(マルス作戦)は退けられ、
4月4〜5日のヴィレール=ブルトンヌーで豪軍がアミアンの前を守り、ルーデンドルフは作戦を止めた。独は約60km 進んだが、鉄道の要のアミアンには届かなかった。
第一次大戦のルールパック ww1 で戦う(生成器の編成「1918年の西部戦線」)。根拠と残りの裏取りは docs/research/michael-1918-campaign.md。
この環境では資料を確かめられず、一般に知られた経過の概略から組み立てた。

部隊の単位:1個の部隊をおおよそ2個師団(軍団の半分)。独の師団は1918年の歩兵連隊、英の師団は1918年の歩兵旅団、仏の師団は1918年の歩兵連隊の編制表で代える
(戦術の戦闘の手触りのため。数は師団の数の半分の目安)。師団の数・位置・着いた日の多くは TODO(要裏取り)
(出典候補:Edmonds『Military Operations France and Belgium 1918』第1巻(英公刊戦史)、Middlebrook『The Kaiser's Battle』、
Zabecki『The German 1918 Offensives』、Les Armées françaises dans la Grande Guerre 第6巻)。
1段階は2日(3月21日を1日目として8段階で4月5日まで)。
"""

import json
from collections import OrderedDict as L
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/campaigns/michael-1918.json"

START = date(1918, 3, 21)
DAYS_PER_STAGE = 2
STAGES = 8


def stage_of(d: date) -> int:
    return (d - START).days // DAYS_PER_STAGE + 1


def km(lat: float, lon: float) -> tuple[float, float]:
    """緯度経度から、戦役地図の上のおおよその km(経度1度は北緯50度で約72km、緯度1度は約111km)"""
    return round((lon - 2.3) * 72, 1), round((lat - 49.4) * 111, 1)


F = "western-farmland"
# 地域:名前、緯度、経度、補給の源、始めの持ち主。座標は町の中心(Wikipedia の各町の記事。前線の地域は前線の近くの村の概略)
REGIONS = [
    # 独の出撃の地(1917年からのヒンデンブルク線の後ろ)
    ("cambrai", "カンブレー(第17軍・第2軍)", 50.176, 3.235, "de", "de"),
    ("stquentin", "サン=カンタン(第18軍)", 49.847, 3.287, "de", "de"),
    ("lafere", "ラ・フェール", 49.663, 3.366, "de", "de"),
    # 英第3軍の前線(アラス〜フレスキエールの突出部)
    ("croisilles", "クロワジーユ〜ビュルクール(英第3軍の左)", 50.20, 2.88, None, "al"),
    ("flesquieres", "フレスキエールの突出部", 50.12, 3.12, None, "al"),
    # 英第5軍の前線(エペイ〜マンチェスター・ヒル〜ラ・フェールの前)
    ("epehy", "エペイ(英第5軍の左)", 50.00, 3.13, None, "al"),
    ("savy", "サヴィ・マンチェスター・ヒル(英第5軍の中央)", 49.83, 3.19, None, "al"),
    ("tergnier", "テルニエ・クロザ運河(英第5軍の右)", 49.66, 3.30, None, "al"),
    # 後方(1916年のソンムの戦場とソンム川の線)
    ("arras", "アラス", 50.291, 2.778, None, "al"),
    ("bapaume", "バポーム", 50.104, 2.850, None, "al"),
    ("peronne", "ペロンヌ(ソンム川)", 49.932, 2.934, None, "al"),
    ("ham", "ハム(ソンム川・クロザ運河)", 49.748, 3.073, None, "al"),
    ("noyon", "ノワイヨン", 49.581, 2.999, None, "al"),
    ("albert", "アルベール(アンクル川)", 50.002, 2.652, None, "al"),
    ("roye", "ロワ", 49.700, 2.791, None, "al"),
    ("montdidier", "モンディディエ", 49.648, 2.570, None, "al"),
    ("villers", "ヴィレール=ブルトンヌー", 49.867, 2.520, None, "al"),
    ("moreuil", "モルイユ(アヴル川)", 49.774, 2.483, None, "al"),
    # 連合の後方:アミアンは鉄道の要(独の目標)、ドゥランは英の後方、コンピエーニュは仏の予備の集まる所
    ("amiens", "アミアン(鉄道の要)", 49.894, 2.296, "al", "al"),
    ("doullens", "ドゥラン(英の後方)", 50.157, 2.341, "al", "al"),
    ("compiegne", "コンピエーニュ(仏の予備)", 49.418, 2.826, "al", "al"),
]
ROAD, RAIL = "road", "rail"
LINKS = [
    # 独の後方
    ("cambrai", "stquentin", RAIL), ("stquentin", "lafere", RAIL),
    # 前線へ
    ("cambrai", "croisilles", ROAD), ("cambrai", "flesquieres", ROAD), ("cambrai", "epehy", ROAD),
    ("stquentin", "epehy", ROAD), ("stquentin", "savy", ROAD), ("lafere", "tergnier", ROAD), ("stquentin", "tergnier", ROAD),
    # 前線の横
    ("croisilles", "flesquieres", ROAD), ("flesquieres", "epehy", ROAD), ("epehy", "savy", ROAD), ("savy", "tergnier", ROAD),
    # 前線から後ろへ
    ("croisilles", "arras", ROAD), ("croisilles", "bapaume", ROAD), ("flesquieres", "bapaume", ROAD), ("epehy", "peronne", ROAD),
    ("savy", "ham", ROAD), ("tergnier", "ham", ROAD), ("tergnier", "noyon", ROAD),
    # 後方の道と鉄道
    ("arras", "bapaume", ROAD), ("arras", "doullens", RAIL), ("bapaume", "albert", RAIL), ("bapaume", "peronne", ROAD),
    ("peronne", "ham", ROAD), ("peronne", "albert", ROAD), ("peronne", "villers", RAIL), ("ham", "roye", ROAD), ("ham", "noyon", ROAD),
    ("noyon", "roye", ROAD), ("noyon", "compiegne", RAIL), ("roye", "montdidier", ROAD), ("roye", "villers", ROAD),
    ("albert", "amiens", RAIL), ("albert", "doullens", ROAD), ("albert", "villers", ROAD), ("villers", "amiens", RAIL), ("villers", "moreuil", ROAD),
    ("montdidier", "moreuil", ROAD), ("moreuil", "amiens", ROAD), ("montdidier", "compiegne", RAIL), ("doullens", "amiens", RAIL),
]
# 築城した地域:独の出撃の線(ヒンデンブルク線)。英の前方地帯は築きかけ(塹壕線にしない。ミヒャエル作戦の初日の作戦と同じ判断)。
# アラスは1917年からの英の陣地(マルス作戦を退けた)
FORTIFIED = {"cambrai": "de", "stquentin": "de", "arras": "al"}

INF_DE = "de-ir-1918"
INF_UK = "uk-inf-bde-1918"
MG_UK = "uk-mg-bn-1918"
INF_FR = "fr-ir-1918"
WHIPPET = "uk-tank-bn-whippet-1918"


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


def divs(fid, n, toe, training="regular", strength=None):
    """部隊1つ ≒ 2個師団。n は部隊の数"""
    return [unit(f"{fid}-{i + 1}", toe, training, strength) for i in range(n)]


def army(fid, name, region, groups):
    """独の軍を、軍団(集団 Gruppe)ほどの上級部隊に分ける(作戦の AI が一部で地域を守り、残りで攻められるように)。
    groups は (突撃の師団の部隊の数, 陣地師団の部隊の数)。集団の名前と師団の割り振りは見立て TODO(要裏取り)"""
    return [formation(f"{fid}-g{i + 1}", "de", f"{name} 第{i + 1}集団", region,
                      divs(f"{fid}-g{i + 1}", v, INF_DE, "veteran") + divs(f"{fid}-g{i + 1}-s", r, INF_DE))
            for i, (v, r) in enumerate(groups)]


# 独の突撃の師団(Angriffsdivision)は冬の間に突撃隊の戦い方を訓練した(古参)。陣地師団(Stellungsdivision)は標準
FORMATIONS = [
    # ===== 独軍(ルプレヒト軍集団・ドイツ皇太子軍集団)=====
    # 3つの軍の師団の数は 第17軍 約17・第2軍 約18・第18軍 約24(第1線と第2線。部隊は2個師団で1つ、端数は切り捨て)。
    # 突撃の師団と陣地師団の割合は見立て。TODO(要裏取り):出典候補は Middlebrook『The Kaiser's Battle』の付録の戦闘序列、
    # Wikipedia「Operation Michael」、英公刊戦史『Military Operations France and Belgium 1918』第1巻
    # 第17軍(ベロー):アラス〜フレスキエールの北を攻めた
    *army("de-17a", "第17軍(ベロー)", "cambrai", [(2, 1), (2, 1), (1, 1)]),
    # 第2軍(マルヴィッツ):フレスキエールの南〜エペイを攻め、ペロンヌ・アルベール・ヴィレール=ブルトンヌーへ
    *army("de-2a", "第2軍(マルヴィッツ)", "stquentin", [(2, 1), (2, 1), (1, 2)]),
    # 第18軍(フーティア):サン=カンタン〜ラ・フェールの英第5軍の南半分を攻め、ハム・ノワイヨン・モンディディエへ
    *army("de-18a", "第18軍(フーティア)", "lafere", [(3, 1), (2, 2), (2, 2)]),
    # 第2波の師団(OHL の予備。着いた日・数は TODO(要裏取り))
    formation("de-ohl-1", "de", "最高統帥部の予備(第2波)", "stquentin", divs("de-ohl-1", 3, INF_DE), date(1918, 3, 23)),
    formation("de-ohl-2", "de", "最高統帥部の予備(第3波)", "cambrai", divs("de-ohl-2", 3, INF_DE), date(1918, 3, 27)),
    # ===== 英第3軍(ビング)=====
    formation("uk-3a-6c", "al", "英第6軍団(クロワジーユ)", "croisilles", divs("uk-3a-6c", 2, INF_UK) + [unit("uk-3a-6c-mg", MG_UK)]),
    formation("uk-3a-5c", "al", "英第5軍団(フレスキエールの突出部)", "flesquieres", divs("uk-3a-5c", 2, INF_UK)),
    formation("uk-3a-17c", "al", "英第17軍団(アラス)", "arras", divs("uk-3a-17c", 1, INF_UK)),
    formation("uk-3a-res", "al", "英第3軍の予備", "bapaume", divs("uk-3a-res", 1, INF_UK)),
    # ===== 英第5軍(ゴフ)。42km の前線を師団12で守り、縦深の陣地を築く暇がなかった(戦力は前線の師団の薄さの見立て。仮置き)=====
    formation("uk-5a-7c", "al", "英第7軍団(エペイ)", "epehy", divs("uk-5a-7c", 2, INF_UK, strength=0.8)),
    formation("uk-5a-19c", "al", "英第19軍団・第18軍団(サヴィ)", "savy", divs("uk-5a-19c", 2, INF_UK, strength=0.8) + [unit("uk-5a-19c-mg", MG_UK)]),
    formation("uk-5a-3c", "al", "英第3軍団(テルニエ・クロザ運河)", "tergnier", divs("uk-5a-3c", 1, INF_UK, strength=0.7)),
    formation("uk-5a-res", "al", "英第5軍の予備(騎兵師団・第39師団・第50師団)", "peronne", divs("uk-5a-res", 1, INF_UK)),
    # ===== 英の増援 =====
    # 3月26日、コランカンでホイペットが初めて戦った(中:Wikipedia『Medium Mark A Whippet』)。大隊1つの半分の仮置き
    formation("uk-tank", "al", "戦車軍団(ホイペット)", "albert", [unit("uk-tank-1", WHIPPET, strength=0.5)], date(1918, 3, 25)),
    # 豪第3・第4師団とニュージーランド師団(北から南へ送られ、アンクル川・ヴィレール=ブルトンヌーの前に入った。古参)
    formation("anz-1", "al", "豪第3・第4師団", "doullens", divs("anz-1", 1, INF_UK, "veteran"), date(1918, 3, 25)),
    formation("anz-2", "al", "ニュージーランド師団・豪第9旅団", "amiens", divs("anz-2", 1, INF_UK, "veteran"), date(1918, 3, 27)),
    # 英第1軍・第2軍からの師団(北から)
    formation("uk-north", "al", "北の軍からの師団", "doullens", divs("uk-north", 2, INF_UK), date(1918, 3, 25)),
    # ===== 仏軍(ファヨールの予備軍集団)=====
    # ペレの第5軍団(3月23日から英第5軍の右へ)、アンベールの第3軍(ノワイヨン・ロワ)、ドゥブネの第1軍(モンディディエ・モルイユ。3月末から)
    formation("fr-5c", "al", "仏第5軍団(ペレ)", "compiegne", divs("fr-5c", 1, INF_FR), date(1918, 3, 23)),
    formation("fr-3a", "al", "仏第3軍(アンベール)", "compiegne", divs("fr-3a", 3, INF_FR), date(1918, 3, 25)),
    formation("fr-1a", "al", "仏第1軍(ドゥブネ)", "compiegne", divs("fr-1a", 3, INF_FR), date(1918, 3, 29)),
]


def cond(cid, region, points):
    return L([("id", cid), ("type", "region"), ("region", region), ("points", points)])


def loss(cid, max_ratio, points):
    return L([("id", cid), ("type", "lossRatio"), ("max", max_ratio), ("points", points)])


# 勝利の条件(ゲームの決め方)。独:アミアンを取れば決定的(英仏軍を分ける作戦の目標)、ソンム川の線(ペロンヌ・ハム)とアルベール・モンディディエまで進めば限定的。
# 連合:アミアンとヴィレール=ブルトンヌーを守れば限定的(史実)、さらにソンム川の線を保てば決定的
VICTORY = L([
    ("de", L([
        ("conditions", [cond("amiens", "amiens", 8), cond("villers", "villers", 3), cond("peronne", "peronne", 2), cond("ham", "ham", 1), cond("bapaume", "bapaume", 1),
                        cond("albert", "albert", 2), cond("montdidier", "montdidier", 2), cond("noyon", "noyon", 1), cond("arras", "arras", 2), loss("loss", 1.0, 2)]),
        ("decisive", L([("minPoints", 16), ("requires", ["amiens"])])),
        ("limited", L([("minPoints", 9), ("requires", ["peronne", "albert"])])),
    ])),
    ("al", L([
        ("conditions", [cond("amiens", "amiens", 8), cond("villers", "villers", 3), cond("arras", "arras", 2), cond("peronne", "peronne", 2), cond("ham", "ham", 1),
                        cond("albert", "albert", 2), cond("compiegne", "compiegne", 1), loss("loss", 1.5, 2)]),
        ("decisive", L([("minPoints", 18), ("requires", ["amiens", "villers", "peronne", "albert"])])),
        ("limited", L([("minPoints", 11), ("requires", ["amiens", "villers"])])),
    ])),
])


def build():
    regions = L()
    control = L()
    for rid, name, lat, lon, supply, owner in REGIONS:
        x, y = km(lat, lon)
        r = L([("name", name), ("x", x), ("y", y), ("biome", F)])
        if supply:
            r["supply"] = supply
        if rid in FORTIFIED:
            r["fortified"] = L([("works", "trench"), ("side", FORTIFIED[rid])])
        regions[rid] = r
        control[rid] = owner
    return L([
        ("id", "michael-1918"),
        ("name", "独の春季攻勢 ミヒャエル作戦(1918年3〜4月)"),
        ("description",
         "独の3つの軍が霧と嵐の砲撃で英第3軍・第5軍を攻め、1916年のソンムの戦場を越えて鉄道の要アミアンを目指す。"
         "英第5軍の薄い前線は持ちこたえられるか。仏の予備と豪・ニュージーランドの師団が着くまで、ソンム川とアンクル川の線で時を稼げ。"
         "第一次大戦のルール(深い掩蔽壕・遅く故障する戦車)。1段階は2日、8段階。v0・概略図(師団の数・日付の多くは要裏取り)"),
        ("notes", "根拠は docs/research/michael-1918-campaign.md。作り直しは tools/campaigns/build_michael_1918.py。部隊1つ≒2個師団。"
                  "戦術の戦闘は生成器の編成「1918年の西部戦線」(ルールパック ww1)。独の出撃の線とアラスは塹壕線"),
        ("era", "1918-west"),
        ("sides", [L([("id", "de"), ("name", "ドイツ軍")]), L([("id", "al"), ("name", "英仏軍")])]),
        ("calendar", L([("startDate", START.isoformat()), ("daysPerStage", DAYS_PER_STAGE), ("stages", STAGES)])),
        # 3月21日の濃い朝霧(中)。その後は乾いた晴れが続き、3月末から雨(TODO(要裏取り))
        ("weather", [L([("stage", 1), ("weather", "fog")]), L([("stage", 2), ("weather", "clear")]), L([("stage", 6), ("weather", "rain")])]),
        ("regions", regions),
        ("links", [L([("a", a), ("b", b), ("kind", k)]) for a, b, k in LINKS]),
        ("control", control),
        ("formations", FORMATIONS),
        ("rules", L([
            # 独の補給:突破の後、砲と弾薬は1916年のソンムの戦場の砲弾穴を越えて運べず、兵は英の補給所の食べ物で足を止めた(中)。
            # 備蓄の戻りを弾薬7割まで(仮置き)
            ("stockCap", L([("de", L([("ammo", 0.7), ("fuel", 1)]))])),
            # 補充:独は師団を入れ替えて使い潰した。英は本国の兵を送り始めた(仮置き)
            ("replacementBySide", L([("de", 0.02), ("al", 0.03)])),
        ])),
        ("historicalOutcome", L([
            ("winner", "al"),
            ("level", "limited"),
            ("summary", "独軍は英第5軍を破り、ペロンヌ・ハム・ノワイヨン・アルベール・モンディディエを取って約60km 進んだが、アミアンには届かず、4月5日に作戦を止めた。"
                        "英は約17万8千名(うち捕虜約7万5千)、仏は約7万7千名、独は約23万9千名を失った。独が失ったのは取り返せない突撃隊の精鋭だった"),
        ])),
        ("victory", VICTORY),
    ])


if __name__ == "__main__":
    from artillery import add_artillery
    from historical_commanders import apply as apply_commanders

    # 砲兵:3月21日の砲は独 約6,600門・英 約2,700門(Wikipedia「Operation Michael」。師団あたりではほぼ同じで、独の優位は師団の数)。
    # 独の野砲兵大隊は12門・英の野砲旅団は24門なので、独は部隊1つにつき1つ、英仏は3つにつき1つで砲の数の比が約2.5倍になる
    # (英は北の軍・仏の増援の分も数える。目安 TODO(要裏取り):出典候補は Zabecki『The German 1918 Offensives』の砲兵の表)
    data = add_artillery(build(), {"de": "de-art-abt-1918"}, per=1)
    data = add_artillery(data, {"al": "uk-rfa-bde-1918"}, per=3)
    for f in data["formations"]:  # 仏の軍団・軍の砲兵は 75mm 野砲の砲兵大隊
        if f["id"].startswith("fr-"):
            for u in f["units"]:
                if u["toe"] == "uk-rfa-bde-1918":
                    u["toe"] = "fr-art-grp-75"
    OUT.write_text(json.dumps(apply_commanders(data), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"書き出し: {OUT.relative_to(ROOT)}")
