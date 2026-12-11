#!/usr/bin/env python3
"""
マーケット・ガーデン作戦(1944年9月17〜26日)の戦役ファイル(v0・概略図)を作る。

    python3 tools/campaigns/build_market_garden_1944.py

出力: data/campaigns/market-garden-1944.json

9月17日、米第101空挺師団がアイントホーフェンの北(ゾン・フェーヘル)、米第82空挺師団がフラーフェとフルースベーク高地、
英第1空挺師団がアルンヘムの西に降りた(マーケット)。英第30軍団はネールペルトの橋頭堡から1本の道を北へ、橋をつないで進む(ガーデン)。
独軍は第2SS装甲軍団(第9・第10SS装甲師団)がアルンヘムとナイメーヘンで、第1降下猟兵軍の寄せ集めが道の両脇から「地獄の道」を切ろうとする。
20日にナイメーヘンの橋を取ったが、第30軍団はエルストの手前で止まり、英第1空挺師団は25日の夜にネーデルライン川を渡って退いた。
根拠と残りの裏取りは docs/research/market-garden-1944-campaign.md。この環境では資料を確かめられず、一般に知られた経過の概略から組み立てた。

部隊の単位:**1個の部隊をおおよそ1個旅団・連隊**(国ごとの実数の編制表)。空挺は連隊・旅団ごとに降りる場所が違うので、師団より細かくした。
1段階は1日(9月17日を1日目として10段階で26日まで)。
"""

import json
from collections import OrderedDict as L
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/campaigns/market-garden-1944.json"

START = date(1944, 9, 17)
DAYS_PER_STAGE = 1
STAGES = 10


def stage_of(d: date) -> int:
    return (d - START).days // DAYS_PER_STAGE + 1


def km(lat: float, lon: float) -> tuple[float, float]:
    """緯度経度から、戦役地図の上のおおよその km(経度1度は北緯51.5度で約69km、緯度1度は約111km)"""
    return round((lon - 5.0) * 69, 1), round((lat - 51.0) * 111, 1)


F = "western-farmland"
# 地域:名前、緯度、経度、補給の源、始めの持ち主、航空基地。座標は町の記事の概略(TODO(要裏取り))
REGIONS = [
    # 連合軍の出撃の地(ベルギー・オランダの国境)
    ("neerpelt", "ネールペルトの橋頭堡(ジョーの橋)", 51.23, 5.43, "al", "al", True),
    ("weert", "ヴェールトの南(第8軍団)", 51.20, 5.70, "al", "al", False),
    ("turnhout", "テュルンハウトの東(第12軍団)", 51.30, 5.10, "al", "al", False),
    # 「地獄の道」:アイントホーフェン〜ナイメーヘン
    ("valkenswaard", "ファルケンスヴァールト", 51.35, 5.46, None, "de", False),
    ("eindhoven", "アイントホーフェン", 51.44, 5.48, None, "de", False),
    ("son", "ゾン(ウィルヘルミナ運河の橋)", 51.51, 5.49, None, "de", False),
    ("best", "ベスト(運河の橋)", 51.51, 5.39, None, "de", False),
    ("oedenrode", "シント・ウーデンローデ", 51.57, 5.46, None, "de", False),
    ("veghel", "フェーヘル(ザイト・ウィレムスファールトの橋)", 51.62, 5.55, None, "de", False),
    ("uden", "ウーデン", 51.66, 5.62, None, "de", False),
    ("grave", "フラーフェ(マース川の橋)", 51.76, 5.74, None, "de", False),
    ("mook", "モーク・ヘウメン(マース・ワール運河の橋)", 51.75, 5.88, None, "de", False),
    ("groesbeek", "フルースベーク高地", 51.77, 5.94, None, "de", False),
    ("nijmegen", "ナイメーヘン(ワール川の橋)", 51.84, 5.86, None, "de", False),
    # ベトゥーヴェ(「島」)とアルンヘム
    ("elst", "エルスト(「島」)", 51.92, 5.85, None, "de", False),
    ("driel", "ドリール(南岸)", 51.96, 5.81, None, "de", False),
    ("arnhem", "アルンヘム(ネーデルライン川の道路橋)", 51.98, 5.91, None, "de", False),
    ("oosterbeek", "オーステルベーク・ヴォルフヘーゼの降下地帯", 51.99, 5.82, None, "de", False),
    ("ede", "エーデ・ヒンケルの荒れ地", 52.03, 5.70, None, "de", False),
    # 独軍の後方と両脇
    ("apeldoorn", "アペルドールン(第9SS の後方)", 52.21, 5.97, "de", "de", True),
    ("zevenaar", "ゼーフェナール・パンネルデン(第10SS の渡し)", 51.93, 6.07, "de", "de", False),
    ("reichswald", "ライヒスヴァルトの森", 51.76, 6.03, None, "de", False),
    ("kleve", "クレーフェ(独の国境)", 51.79, 6.14, "de", "de", False),
    ("den-bosch", "スヘルトーヘンボス", 51.69, 5.30, None, "de", False),
    ("tilburg", "ティルブルフ(第15軍の残り)", 51.56, 5.08, "de", "de", False),
    ("helmond", "ヘルモント・デュールネ", 51.48, 5.66, None, "de", False),
    ("venlo", "フェンロー(マース川)", 51.37, 6.17, "de", "de", False),
]

LINKS = [
    ("neerpelt", "valkenswaard", "road"), ("neerpelt", "weert", "road"), ("neerpelt", "turnhout", "road"),
    ("valkenswaard", "eindhoven", "road"), ("eindhoven", "son", "road"), ("eindhoven", "helmond", "road"), ("eindhoven", "best", "road"),
    ("son", "best", "track"), ("son", "oedenrode", "road"), ("best", "tilburg", "road"), ("best", "oedenrode", "track"),
    ("oedenrode", "veghel", "road"), ("oedenrode", "den-bosch", "road"), ("veghel", "uden", "road"), ("veghel", "den-bosch", "road"),
    ("veghel", "helmond", "track"), ("uden", "grave", "road"), ("grave", "nijmegen", "road"), ("grave", "mook", "road"),
    ("mook", "groesbeek", "road"), ("mook", "nijmegen", "road"), ("mook", "venlo", "road"), ("groesbeek", "nijmegen", "road"),
    ("groesbeek", "reichswald", "track"), ("reichswald", "kleve", "road"), ("nijmegen", "elst", "road"), ("elst", "arnhem", "road"),
    ("elst", "driel", "track"), ("elst", "zevenaar", "track"), ("driel", "oosterbeek", "track"),  # ヘフェアドルプの渡し
    ("oosterbeek", "arnhem", "road"), ("oosterbeek", "ede", "road"), ("arnhem", "apeldoorn", "road"), ("ede", "apeldoorn", "road"),
    ("arnhem", "zevenaar", "road"), ("zevenaar", "kleve", "road"), ("den-bosch", "tilburg", "rail"), ("turnhout", "tilburg", "road"),
    ("turnhout", "best", "track"), ("weert", "helmond", "road"), ("helmond", "venlo", "road"), ("weert", "venlo", "track"),
]

# 編制表(国ごとの実数)
PIR = "us-pir-1944"
GIR = "us-gir-1944"
PARA = "uk-para-bde-1944"
ALB = "uk-airlanding-bde-1944"
GDS = "uk-guards-group-1944"
BDE = "uk-inf-bde-1944"
ARMD = "uk-armd-regt-sherman-1944"
FJR = "de-fjr-1944"
GR = "de-gr-1944"
PG = "de-pzgr-regt-1944"
PGB = "de-pzgr-bn-1944"
PZ = "de-pz4-abt-1944"
PANTHER = "de-panther-abt-1944"
TIGER = "de-tiger-abt-1943"
STUG = "de-stug-brigade-1944"
ART_UK = "uk-field-regt-25pdr"
LT_UK = "uk-ab-lt-regt-1944"
PFAB = "us-pfab-1944"
ART_DE = "de-art-regt-1944"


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


D17, D18, D19, D21, D23 = date(1944, 9, 17), date(1944, 9, 18), date(1944, 9, 19), date(1944, 9, 21), date(1944, 9, 23)

FORMATIONS = [
    # ===== 連合軍 =====
    # 英第30軍団(ホロックス):近衛機甲師団が先頭、第43(ウェセックス)・第50(ノーサンブリアン)歩兵師団、第8機甲旅団が続く
    formation("al-gds", "al", "近衛機甲師団", "neerpelt", [unit("al-gds-1", GDS, "veteran"), unit("al-gds-2", GDS, "veteran")]),
    formation("al-8ab", "al", "第8機甲旅団", "neerpelt", [unit("al-8ab-1", ARMD, "veteran")]),
    # 第30軍団の砲兵(軍団砲兵群と師団砲兵。TODO(要裏取り):大隊の数)
    formation("al-30art", "al", "第30軍団の砲兵", "neerpelt", [unit("al-30art-1", ART_UK, "veteran"), unit("al-30art-2", ART_UK, "veteran")]),
    formation("al-50id", "al", "第50歩兵師団", "neerpelt", [unit("al-50id-1", BDE, "veteran", 0.8), unit("al-50id-2", BDE, "veteran", 0.8)]),
    formation("al-43id", "al", "第43歩兵師団", "neerpelt", [unit(f"al-43id-{i}", BDE, "regular") for i in (1, 2, 3)], D18),
    # 両脇の第8軍団(東)・第12軍団(西):出だしが遅れ、道の両脇を広げるのに時がかかった(TODO(要裏取り):師団と日付)
    formation("al-8c", "al", "第8軍団(第11機甲・第3歩兵師団)", "weert", [unit("al-8c-1", ARMD, "veteran"), unit("al-8c-2", BDE, "regular"), unit("al-8c-3", BDE, "regular"), unit("al-8c-art", ART_UK, "regular")], D19),
    formation("al-12c", "al", "第12軍団(第15・第53歩兵師団)", "turnhout", [unit("al-12c-1", BDE, "regular", 0.8), unit("al-12c-2", BDE, "regular", 0.8)], D18),
    # 米第101空挺師団(テイラー):ゾン(第502・第506)とフェーヘル(第501)。第327滑空歩兵連隊は18日
    formation("al-101-son", "al", "第101空挺師団(第502・第506空挺歩兵連隊)", "son", [unit("al-101-502", PIR, "elite"), unit("al-101-506", PIR, "elite"), unit("al-101-art", PFAB, "veteran", 0.7)], D17, landing=True),
    formation("al-101-veg", "al", "第101空挺師団(第501空挺歩兵連隊)", "veghel", [unit("al-101-501", PIR, "elite")], D17, landing=True),
    formation("al-101-327", "al", "第101空挺師団(第327滑空歩兵連隊)", "son", [unit("al-101-327", GIR, "veteran")], D18, landing=True),
    # 米第82空挺師団(ギャヴィン):フラーフェの橋(第504)とフルースベーク高地(第505・第508)。第325滑空歩兵連隊は天候で23日まで遅れた
    formation("al-82-grave", "al", "第82空挺師団(第504空挺歩兵連隊)", "grave", [unit("al-82-504", PIR, "elite")], D17, landing=True),
    formation("al-82-gb", "al", "第82空挺師団(第505・第508空挺歩兵連隊)", "groesbeek", [unit("al-82-505", PIR, "elite"), unit("al-82-508", PIR, "elite"), unit("al-82-art", PFAB, "veteran", 0.8)], D17, landing=True),
    formation("al-82-325", "al", "第82空挺師団(第325滑空歩兵連隊)", "groesbeek", [unit("al-82-325", GIR, "veteran")], D23, landing=True),
    # 英第1空挺師団(アーカート):第1空挺旅団・第1空輸旅団は17日、第4空挺旅団は18日にエーデの荒れ地、ポーランド第1独立空挺旅団は21日にドリール
    formation("al-1ab", "al", "第1空挺師団(第1空挺旅団・第1空輸旅団)", "oosterbeek", [unit("al-1ab-1pb", PARA, "veteran"), unit("al-1ab-1alb", ALB, "veteran"), unit("al-1ab-art", LT_UK, "veteran")], D17, landing=True),
    formation("al-1ab-4pb", "al", "第1空挺師団(第4空挺旅団)", "ede", [unit("al-1ab-4pb", PARA, "veteran", 0.8)], D18, landing=True),
    formation("al-pol", "al", "ポーランド第1独立空挺旅団", "driel", [unit("al-pol-1", PARA, "regular", 0.7)], D21, landing=True),
    # ===== 独軍 =====
    # 第1降下猟兵軍(シュトゥデント):道の南と両脇。戦闘団ヴァルター(降下猟兵・SS の大隊の寄せ集め)、フォン・デア・ハイテの第6降下猟兵連隊
    formation("de-walther", "de", "戦闘団ヴァルター", "valkenswaard", [unit("de-walther-1", FJR, "regular", 0.6), unit("de-walther-2", FJR, "green", 0.5), unit("de-walther-art", ART_DE, "regular", 0.5)]),
    formation("de-6fjr", "de", "第6降下猟兵連隊(フォン・デア・ハイテ)", "best", [unit("de-6fjr-1", FJR, "veteran", 0.7)]),
    formation("de-eind", "de", "アイントホーフェンの守備隊", "eindhoven", [unit("de-eind-1", GR, "green", 0.4)]),
    # 第15軍の第59・第245歩兵師団:スヘルデ川の南から逃れてきた師団。西からベスト・フェーヘルを突いた
    formation("de-59id", "de", "第59歩兵師団", "tilburg", [unit("de-59id-1", GR, "regular", 0.5), unit("de-59id-2", GR, "regular", 0.5)]),
    formation("de-245id", "de", "第245歩兵師団", "den-bosch", [unit("de-245id-1", GR, "regular", 0.5)]),
    # 第107装甲旅団:19日にゾンの橋へ、22日・24日にフェーヘルの道を切った(TODO(要裏取り))
    formation("de-107pzb", "de", "第107装甲旅団", "venlo", [unit("de-107pzb-1", PANTHER, "regular", 0.8), unit("de-107pzb-2", PGB, "regular", 0.8)], D19),
    formation("de-176id", "de", "第176歩兵師団(戦闘団フーバー)", "helmond", [unit("de-176id-1", GR, "green", 0.5)]),
    # 第2降下猟兵軍団・フェルト軍団:ライヒスヴァルトからフルースベーク高地へ(国境の守備隊・訓練部隊の寄せ集め)
    formation("de-feldt", "de", "フェルト軍団(第406師団ほか)", "reichswald", [unit("de-feldt-1", GR, "green", 0.5), unit("de-feldt-2", GR, "green", 0.5)]),
    formation("de-2fjk", "de", "第2降下猟兵軍団(第3・第5降下猟兵師団の一部)", "kleve", [unit("de-2fjk-1", FJR, "regular", 0.5), unit("de-2fjk-2", FJR, "regular", 0.5)], D19),
    # ナイメーヘン:戦闘団ヘンケと、パンネルデンの渡しで送られた第10SS(戦闘団ラインホルト・オイリング)
    formation("de-nijm", "de", "ナイメーヘンの守備隊(戦闘団ヘンケ)", "nijmegen", [unit("de-nijm-1", GR, "regular", 0.4)]),
    formation("de-10ss", "de", "第10SS装甲師団「フルンツベルク」", "zevenaar", [unit("de-10ss-pg", PG, "veteran", 0.5), unit("de-10ss-pz", PZ, "veteran", 0.4), unit("de-10ss-art", ART_DE, "veteran", 0.5)]),
    # 第2SS装甲軍団(ビットリヒ):第9SS装甲師団「ホーエンシュタウフェン」はアルンヘムの北で建て直し中
    formation("de-9ss", "de", "第9SS装甲師団「ホーエンシュタウフェン」", "apeldoorn", [unit("de-9ss-pg", PG, "veteran", 0.6), unit("de-9ss-rec", PGB, "veteran", 0.7), unit("de-9ss-art", ART_DE, "veteran", 0.5)]),
    formation("de-arnhem", "de", "アルンヘムの守備隊(高射砲・警報部隊)", "arnhem", [unit("de-arnhem-1", GR, "green", 0.3)]),
    formation("de-krafft", "de", "SS 訓練大隊クラフト", "oosterbeek", [unit("de-krafft-1", PGB, "regular", 0.6)]),
    formation("de-tettau", "de", "戦闘団フォン・テッタウ", "ede", [unit("de-tettau-1", GR, "green", 0.5), unit("de-tettau-2", GR, "green", 0.5)]),
    # 増援:第280突撃砲旅団(19日)・第506重戦車大隊(ティーガー II。24日ごろ「島」へ)(TODO(要裏取り))
    formation("de-280", "de", "第280突撃砲旅団", "apeldoorn", [unit("de-280-1", STUG, "regular", 0.7)], D19),
    formation("de-506", "de", "第506重戦車大隊", "zevenaar", [unit("de-506-1", TIGER, "veteran", 0.6)], date(1944, 9, 23)),
]


def cond(cid, region, points):
    return L([("id", cid), ("type", "region"), ("region", region), ("points", points)])


def loss(cid, mx, points):
    return L([("id", cid), ("type", "lossRatio"), ("max", mx), ("points", points)])


# 勝利の条件(ゲームの決め方)。連合:アルンヘムの橋とナイメーヘン・アイントホーフェンまでの道をつなげば決定的、アルンヘムに橋頭堡を持てば限定的。
# 独:アルンヘムとナイメーヘンを守れば決定的、アルンヘムを守れば限定的(史実:ナイメーヘンまでは取られ、アルンヘムは守った=独の限定的)
VICTORY = L([
    ("al", L([
        ("conditions", [cond("arnhem", "arnhem", 5), cond("nijmegen", "nijmegen", 3), cond("grave", "grave", 2), cond("veghel", "veghel", 1),
                        cond("eindhoven", "eindhoven", 1), cond("oosterbeek", "oosterbeek", 1), loss("loss", 1.0, 2)]),
        ("decisive", L([("minPoints", 12), ("requires", ["arnhem", "nijmegen", "eindhoven"])])),
        ("limited", L([("minPoints", 8), ("requires", ["arnhem"])])),
    ])),
    ("de", L([
        ("conditions", [cond("arnhem", "arnhem", 5), cond("nijmegen", "nijmegen", 3), cond("oosterbeek", "oosterbeek", 1), cond("grave", "grave", 1),
                        cond("veghel", "veghel", 1), loss("loss", 1.0, 2)]),
        ("decisive", L([("minPoints", 9), ("requires", ["arnhem", "nijmegen"])])),
        ("limited", L([("minPoints", 5), ("requires", ["arnhem"])])),
    ])),
])

# 天候の予定(段階=1日)。17日は晴れ、19日からイギリスの基地の霧と雨で空輸・補給の投下が遅れた(TODO(要裏取り):日ごとの天候)
WEATHER = [(1, "clear"), (3, "overcast"), (4, "rain"), (6, "overcast"), (8, "rain")]

# 航空隊(編隊1つ=実機約40機。数はすべて TODO(要裏取り))
#  - 連合:英第2戦術空軍(タイフーン)・米第9空軍の戦闘機。空挺の輸送機の護衛の分は表さない
#  - 独:第2航空軍団の戦闘機(19日から数百機を飛ばしたとされる)
AIR_WINGS = [
    L([("id", "al-2taf"), ("side", "al"), ("name", "英第2戦術空軍(タイフーンほか)"), ("base", "neerpelt"), ("rangeKm", 250), ("fighters", 4), ("strike", 4)]),
    L([("id", "de-2jk"), ("side", "de"), ("name", "第2戦闘機軍団"), ("base", "apeldoorn"), ("rangeKm", 250), ("fighters", 5), ("strike", 1)]),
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
        regions[rid] = r
        control[rid] = owner
    return L([
        ("id", "market-garden-1944"),
        ("name", "マーケット・ガーデン作戦(1944年9月)"),
        ("description",
         "3つの空挺師団がアイントホーフェン・ナイメーヘン・アルンヘムの橋に降り、英第30軍団が1本の道を北へ進んで橋をつなぐ。"
         "独軍は第2SS装甲軍団でアルンヘムとナイメーヘンを守り、道の両脇から「地獄の道」を切る。1段階は1日、10段階。v0・概略図(兵力・日付の多くは要裏取り)"),
        ("notes", "根拠は docs/research/market-garden-1944-campaign.md。作り直しは tools/campaigns/build_market_garden_1944.py。部隊1つ≒1個旅団・連隊(国ごとの実数の編制表)。"
                  "空挺の降下は上陸の増援。投下の補給の多くが独の手に落ちたこと・英の無線の不通は表していない"),
        ("era", "1944-west"),
        ("sides", [L([("id", "al"), ("name", "連合軍")]), L([("id", "de"), ("name", "ドイツ軍")])]),
        ("calendar", L([("startDate", START.isoformat()), ("daysPerStage", DAYS_PER_STAGE), ("stages", STAGES)])),
        ("weather", [L([("stage", s), ("weather", w)]) for s, w in WEATHER]),
        ("regions", regions),
        ("links", [L([("a", a), ("b", b), ("kind", k)]) for a, b, k in LINKS]),
        ("control", control),
        ("formations", FORMATIONS),
        ("airWings", AIR_WINGS),
        ("rules", L([
            # 補充は10日ではほとんどない(仮置き)
            ("replacementPerStage", 0.0),
            ("air", L([("airOps", L([("aircraftPerGroup", L([("fighter", 4), ("strike", 8)])), ("fighterToe", "gen_air_fighter"), ("strikeToe", "gen_air_bomber")]))])),
        ])),
        ("historicalOutcome", L([
            ("winner", "de"),
            ("level", "limited"),
            ("summary", "ゾン・フェーヘル・フラーフェの橋は取り、20日に第82空挺師団と近衛機甲師団がナイメーヘンの橋を取った。"
                        "第30軍団はエルストの手前で止まり、アルンヘムの橋の英兵は21日に降伏した。英第1空挺師団の残りは25日の夜にネーデルライン川を渡って退いた"),
        ])),
        ("victory", VICTORY),
    ])


if __name__ == "__main__":
    from historical_commanders import apply as apply_commanders

    # 砲兵は旅団・連隊ごとに書いた(空挺には軽い砲兵だけ。add_artillery は使わない)
    OUT.write_text(json.dumps(apply_commanders(build()), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"書き出し: {OUT.relative_to(ROOT)}")
