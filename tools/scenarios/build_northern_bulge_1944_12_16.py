#!/usr/bin/env python3
"""
バルジの戦い 北部 1944年12月16〜19日 のシナリオファイル(4人用・大地図 v0・概略図)を作る。

    python3 tools/scenarios/build_northern_bulge_1944_12_16.py

出力: data/scenarios/northern-bulge-1944-12-16.json

ユーザー判断(2026-11):今までの最大の地図(バストーニュ 30×25km)の4倍の広さ(60×50km)に多数の部隊を置く4人用のシナリオ。
両軍とも4つの指揮区分に分ける。人の座らない指揮区分は味方の AI が動かす(部屋の仕組み。packages/server/src/room.ts)。
モンシャウからザンクト・フィート、西はストゥモン・ヴィールザルムまで。独第6装甲軍と第5装甲軍の北の翼(第66軍団)が、
米第5軍団・第8軍団の北部と、駆けつける第1・第30歩兵師団、第7機甲師団、第82空挺師団に当たる。

根拠と残りの裏取りは docs/research/northern-bulge-1944-12.md。村の位置は記憶の緯度経度の概略、川・森・高地の広がりも概略
(TODO(要裏取り):1:25000 の地図で確かめる。出典候補:Cole『The Ardennes: Battle of the Bulge』第5〜13章、
MacDonald『A Time for Trumpets』、Zaloga『Battle of the Bulge 1944 (1)』Osprey、米陸軍戦史センター『Ardennes-Alsace』)。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import PACKS, Sketch, formations, historical_presets, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/northern-bulge-1944-12-16.json"

# 60km × 50km(250m のセル 240 × 200)。origin は地図の真ん中(ビュリンゲンの南西あたり)。y は北が大きい
S = Sketch(origin=(50.380, 6.150), cols=240, rows=200)

# 村の位置(緯度, 経度)。クリンケルト・ロッヒェラート・ヴィルツフェルト・ミュリンゲン・ヒュニンゲン・エルゼンボルンは
# クリンケルトのシナリオで確かめたもの、ザンクト・フィートの周りはザンクト・フィートのシナリオのもの。ほかは記憶の概略(TODO(要裏取り))
PLACES = L(
    [
        ("monschau", ("モンシャウ", 50.555, 6.240)),
        ("hofen", ("ヘーフェン", 50.540, 6.243)),
        ("kalterherberg", ("カルターヘルベルク", 50.523, 6.217)),
        ("wahlerscheid", ("ヴァーラーシャイトの十字路", 50.497, 6.315)),
        ("rocherath", ("ロッヒェラート", 50.4361, 6.3011)),
        ("krinkelt", ("クリンケルト", 50.43184, 6.29497)),
        ("wirtzfeld", ("ヴィルツフェルト", 50.4284, 6.2619)),
        ("elsenborn_camp", ("エルゼンボルンの高地", 50.4452, 6.2785)),
        ("elsenborn", ("エルゼンボルン", 50.45731, 6.22138)),
        ("butgenbach", ("ビュトゲンバッハ", 50.425, 6.205)),
        ("dom_butgenbach", ("ビュトゲンバッハの館", 50.413, 6.224)),
        ("bullingen", ("ビュリンゲン", 50.409, 6.256)),
        ("murringen", ("ミュリンゲン", 50.40678, 6.30925)),
        ("hunningen", ("ヒュニンゲン", 50.39461, 6.29153)),
        ("honsfeld", ("ホンスフェルト", 50.385, 6.270)),
        ("losheimergraben", ("ロースハイマーグラーベン", 50.392, 6.343)),
        ("losheim", ("ロースハイム", 50.380, 6.368)),
        ("lanzerath", ("ランツェラート", 50.367, 6.325)),
        ("manderfeld", ("マンダーフェルト", 50.333, 6.335)),
        ("hollerath", ("ホラート", 50.455, 6.395)),
        ("hallschlag", ("ハルシュラーク", 50.355, 6.440)),
        ("waimes", ("ワイメ", 50.415, 6.112)),
        ("faymonville", ("フェモンヴィル", 50.405, 6.135)),
        ("schoppen", ("ショッペン", 50.393, 6.180)),
        ("malmedy", ("マルメディ", 50.425, 6.028)),
        ("baugnez", ("ボーニェ(五叉路)", 50.405, 6.054)),
        ("ligneuville", ("リニュヴィル", 50.383, 6.065)),
        ("stavelot", ("スタヴロ", 50.394, 5.931)),
        ("trois_ponts", ("トロワ・ポン", 50.371, 5.870)),
        ("la_gleize", ("ラ・グレーズ", 50.411, 5.844)),
        ("stoumont", ("ストゥモン", 50.409, 5.808)),
        ("vielsalm", ("ヴィールザルム", 50.285, 5.915)),
        ("poteau", ("ポトー", 50.307, 6.033)),
        ("recht", ("レヒト", 50.334, 6.044)),
        ("born", ("ボルン", 50.343, 6.111)),
        ("amel", ("アメル", 50.352, 6.172)),
        ("st_vith", ("ザンクト・フィート", 50.2814, 6.1242)),
        ("schonberg", ("シェーンベルク", 50.2870, 6.2370)),
        ("auw", ("アウ", 50.317, 6.286)),
        ("bleialf", ("ブライアルフ", 50.234, 6.288)),
        ("winterspelt", ("ヴィンタースペルト", 50.215, 6.205)),
        ("schnee_eifel", ("シュネー・アイフェル(稜線)", 50.285, 6.360)),
        ("prum", ("プリュム", 50.207, 6.420)),
    ]
)
P = {k: S.at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("T", "town")
S.terrain("F", "forest")
S.terrain("H", "hill")
S.terrain("~", "river")

# 森(概略。TODO(要裏取り):広がり)
# 国境の森(クリンケルトの森・モンシャウの森):国際道路の東。第99歩兵師団の前線は森の中にあった
S.rect(S.xy(50.400, 6.322), S.xy(50.530, 6.420), "F")
# シュネー・アイフェル:国境の東の森に覆われた稜線(第422・第423歩兵連隊)
S.rect(S.xy(50.235, 6.320), S.xy(50.330, 6.420), "F")
# アンブレーヴ川の谷の森(スタヴロからストゥモン。谷は深く、道は川沿い)
S.rect(S.xy(50.360, 5.760), S.xy(50.440, 5.900), "F")
# ザンクト・フィートの北東・南西の森(ザンクト・フィートのシナリオと同じ)
S.rect(S.xy(50.300, 6.160), S.xy(50.340, 6.230), "F")
S.rect(S.xy(50.230, 6.040), S.xy(50.262, 6.090), "F")
# 高地(概略)
# エルゼンボルンの高地(エルゼンボルン村の東のブーメラン形の高み。北の肩の守りの要)
S.rect(S.xy(50.440, 6.235), S.xy(50.458, 6.285), "H")
# 高フェン(マルメディの北の湿原の高み。部隊は通りにくい。高地で表す)
S.rect(S.xy(50.470, 6.000), S.xy(50.560, 6.170), "H")
# 町の東の高み(プリューマーベルク)
S.rect(S.xy(50.272, 6.134), S.xy(50.290, 6.156), "H")

# 川(概略。渡れる川で表す。橋は道路が渡る所にできる。TODO(要裏取り):流れの通り方)
# アンブレーヴ川:アメル → リニュヴィル → スタヴロ → トロワ・ポン → シュヌー → ストゥモンの南 → 西の端
S.line([S.xy(50.352, 6.172), S.xy(50.372, 6.110), S.xy(50.383, 6.065), S.xy(50.392, 5.990), S.xy(50.394, 5.931),
        S.xy(50.371, 5.870), S.xy(50.398, 5.835), S.xy(50.405, 5.800), S.xy(50.420, 5.730)], "~")
# ヴァルシュ川:ビュトゲンバッハ → マルメディ → スタヴロの東でアンブレーヴへ
S.line([S.xy(50.425, 6.205), S.xy(50.440, 6.120), S.xy(50.425, 6.028), S.xy(50.400, 5.960)], "~")
# サルム川:ヴィールザルム → トロワ・ポン
S.line([S.xy(50.230, 5.930), S.xy(50.285, 5.915), S.xy(50.330, 5.890), S.xy(50.371, 5.870)], "~")
# ウル川:マンダーフェルトの辺りから南へ、シェーンベルクを通って南の端(独との国境の川)
S.line([S.xy(50.370, 6.345), S.xy(50.330, 6.290), S.xy(50.287, 6.237), S.xy(50.220, 6.200), S.xy(50.155, 6.180)], "~")

big = ["st_vith", "malmedy", "monschau"]
for k in P:
    if k in ("elsenborn_camp", "wahlerscheid", "baugnez", "schnee_eifel"):
        continue
    S.mark(P[k], "T", 1 if k in big else 0)

# 自動の起伏と森(史実の地形ではない。アルデンヌの丘と森の手触り)。部隊と村のまわりは残す
S.fill_terrain(seed=1944121601, hill=0.06, forest=0.18, scale_m=3000, keep=list(P.values()))

# 道路(概略。TODO(要裏取り):道の通り方)
for k in P:
    S.node(k, P[k])
EDGES = {
    "north_monschau": S.snap((P["monschau"][0] + 2000, S.height)),  # モンシャウの北(独第272国民擲弾兵師団・米第2歩兵師団の来た道)
    "ne_simmerath": S.snap((P["monschau"][0] + 9000, S.height)),  # ジンマーラートの方角(独第272国民擲弾兵師団)
    "north_eupen": S.snap((P["elsenborn"][0] - 9000, S.height)),  # オイペン方面(米の増援)
    "nw_spa": S.snap((0, P["la_gleize"][1] + 6000)),  # スパ方面(米の第30歩兵師団・第3機甲師団B戦闘団)
    "west_werbomont": S.snap((0, P["stoumont"][1] - 2500)),  # ウェルボモン方面(第82空挺師団・独の目指したマース川)
    "west_vielsalm": S.snap((0, P["vielsalm"][1])),  # ヴィールザルムの西(第7機甲師団の来た道)
    "south_gouvy": S.snap((P["st_vith"][0] - 6000, 0)),  # ゴヴィ方面
    "south_winterspelt": S.snap((P["winterspelt"][0], 0)),  # 南(第62国民擲弾兵師団)
    "east_prum": S.snap((S.width, P["prum"][1])),  # プリュム方面(独第66軍団)
    "east_hallschlag": S.snap((S.width, P["hallschlag"][1])),  # ハルシュラーク方面(独第1SS・第12SS装甲師団)
    "east_hollerath": S.snap((S.width, P["hollerath"][1])),  # 国境の東(独第277国民擲弾兵師団)
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    # 北:モンシャウ〜エルゼンボルン〜ビュトゲンバッハ、ヴァーラーシャイト〜双子村
    ("north_monschau", "monschau"), ("ne_simmerath", "monschau"), ("ne_simmerath", "wahlerscheid"), ("monschau", "hofen"), ("hofen", "kalterherberg"), ("kalterherberg", "elsenborn"),
    ("north_eupen", "elsenborn"), ("elsenborn", "butgenbach"), ("elsenborn", "elsenborn_camp"), ("elsenborn_camp", "wirtzfeld"),
    ("wirtzfeld", "krinkelt"), ("krinkelt", "rocherath"), ("rocherath", "wahlerscheid"), ("wahlerscheid", "hofen"),
    ("rocherath", "east_hollerath"), ("hollerath", "east_hollerath"), ("hollerath", "losheimergraben"),
    # 中:国際道路(ロースハイマーグラーベン〜ビュリンゲン)、ビュリンゲン〜ビュトゲンバッハ〜ワイメ〜マルメディ
    ("krinkelt", "murringen"), ("murringen", "hunningen"), ("hunningen", "losheimergraben"), ("losheimergraben", "losheim"),
    ("losheim", "east_hallschlag"), ("hallschlag", "east_hallschlag"), ("krinkelt", "bullingen"), ("wirtzfeld", "bullingen"),
    ("bullingen", "dom_butgenbach"), ("dom_butgenbach", "butgenbach"), ("butgenbach", "waimes"), ("waimes", "malmedy"),
    # パイパーの道:ロースハイム〜ランツェラート〜ホンスフェルト〜ビュリンゲン〜ショッペン〜ボーニェ〜リニュヴィル〜スタヴロ〜トロワ・ポン〜ラ・グレーズ〜ストゥモン
    ("losheim", "lanzerath"), ("lanzerath", "honsfeld"), ("honsfeld", "bullingen"), ("bullingen", "schoppen"),
    ("schoppen", "faymonville"), ("faymonville", "waimes"), ("schoppen", "baugnez"), ("malmedy", "baugnez"),
    ("baugnez", "ligneuville"), ("ligneuville", "stavelot"), ("malmedy", "stavelot"), ("stavelot", "trois_ponts"),
    ("trois_ponts", "la_gleize"), ("stavelot", "la_gleize"), ("la_gleize", "stoumont"), ("stoumont", "west_werbomont"),
    ("trois_ponts", "west_werbomont"), ("la_gleize", "nw_spa"), ("malmedy", "north_eupen"),
    # 南:ザンクト・フィートの道の結び目
    ("ligneuville", "recht"), ("recht", "poteau"), ("poteau", "vielsalm"), ("vielsalm", "west_vielsalm"), ("vielsalm", "trois_ponts"),
    ("poteau", "st_vith"), ("st_vith", "born"), ("born", "recht"), ("born", "amel"), ("amel", "schoppen"), ("amel", "honsfeld"),
    ("st_vith", "schonberg"), ("schonberg", "auw"), ("auw", "manderfeld"), ("manderfeld", "losheim"), ("manderfeld", "lanzerath"),
    ("schonberg", "bleialf"), ("bleialf", "prum"), ("prum", "east_prum"), ("st_vith", "winterspelt"),
    ("winterspelt", "south_winterspelt"), ("st_vith", "south_gouvy"), ("vielsalm", "south_gouvy"), ("schonberg", "schnee_eifel"),
    ("schnee_eifel", "prum"),
]:
    S.road(a, b)

# 時間:16日 07:30 から。1日目の昼は 16:30 まで(9ターン)、夜は 16:30〜翌08:30 の16時間を1ターン、2日目からの昼は 08:30〜16:30(8ターン)。
# 19日 16:30 で終わる。独軍の砲撃は16日 05:30 に始まった(TODO(要裏取り):当時の時刻帯)
FIRST_DAY_TURNS = 9
DAY_TURNS = 8
NIGHT1 = FIRST_DAY_TURNS + 1
PER_DAY = DAY_TURNS + 1
MAX_TURNS = FIRST_DAY_TURNS + (1 + DAY_TURNS) * 3


def turn_at(day, hour):
    """12月 day 日の hour 時(昼)のターン番号"""
    if day == 16:
        return 1 + round(hour - 7.5)
    return NIGHT1 + 1 + (day - 17) * PER_DAY + round(hour - 8.5)


def near(k, dx=0, dy=0):
    return S.offset(P[k], dx, dy)


def edge(k):
    return EDGES[k]


units = [
    # ======== 米軍 ========
    # ---- 北:第2歩兵師団・第99歩兵師団の北半分・第38騎兵偵察大隊(モンシャウ〜双子村) ----
    # 第102騎兵群の第38騎兵偵察大隊:モンシャウ・ヘーフェン(TODO(要裏取り):位置と戦力)
    unit("us-38cav", "us", "recon_squadron", near("hofen", 300, 300), 90, training="regular", name="第38騎兵偵察大隊"),
    # 第99歩兵師団:11月に着いたばかりで大きな戦いは初めて → 未熟。第395連隊は北(ヘーフェンの南〜ヴァーラーシャイト)、
    # 第393連隊は双子村の東の森(国際道路)、第394連隊は南(ロースハイマーグラーベン・ビュリンゲン駅)
    unit("us-99-395", "us", "infantry_regiment", near("wahlerscheid", -1500, 1500), 90, training="green", name="第395歩兵連隊"),
    unit("us-99-393", "us", "infantry_regiment", near("rocherath", 3200, 500), 90, training="green", name="第393歩兵連隊"),
    # 第2歩兵師団:13日からヴァーラーシャイトのロール川のダムへ攻めていた(第9・第38連隊)。第23連隊はエルゼンボルンで予備
    # 練度:ノルマンディーから戦ってきた → 古参(TODO(要裏取り))
    unit("us-2-9", "us", "infantry_regiment", near("wahlerscheid", 400, 1200), 60, training="veteran", name="第9歩兵連隊"),
    unit("us-2-38", "us", "infantry_regiment", near("wahlerscheid", -300, 300), 60, training="veteran", name="第38歩兵連隊"),
    unit("us-2-23", "us", "infantry_regiment", near("elsenborn_camp", -500, 500), 90, training="veteran", name="第23歩兵連隊"),
    # 第741戦車大隊・第644駆逐戦車大隊(第2歩兵師団に付いた。クリンケルトのシナリオと同じ)
    unit("us-741-tk", "us", "armored_task_force", near("wirtzfeld", 0, 600), 90, training="veteran", name="第741戦車大隊"),
    unit("us-644-td", "us", "tank_destroyer_battalion", near("elsenborn_camp", 600, -300), 90, name="第644駆逐戦車大隊"),
    # 砲兵:第2・第99歩兵師団の砲兵と第5軍団の砲兵。のちにエルゼンボルンの高地に集まった(数は TODO(要裏取り))
    unit("us-2id-arty", "us", "artillery_group", near("elsenborn", 0, 1500), 90, name="第2歩兵師団砲兵"),
    unit("us-99id-arty", "us", "artillery_group", near("elsenborn", 1500, -500), 90, name="第99歩兵師団砲兵"),
    # ---- 中:第99歩兵師団の第394連隊と、駆けつける第1歩兵師団(ビュトゲンバッハ〜ワイメ) ----
    unit("us-99-394", "us", "infantry_regiment", near("losheimergraben", -1200, 300), 90, training="green", name="第394歩兵連隊"),
    # 第5軍団の砲兵(位置と規模は TODO(要裏取り))
    unit("us-v-arty", "us", "artillery_group", near("butgenbach", -2500, 1500), 90, name="第5軍団砲兵"),
    # 第9機甲師団B戦闘団:16日はフェモンヴィルの辺りで第5軍団の予備。16日のうちに第8軍団(第106歩兵師団)へ付けられ、17日の朝にザンクト・フィートへ
    # (TODO(要裏取り):位置と時刻)。南の指揮区分で動かす
    unit("us-ccb9", "us", "armor_combat_command", near("faymonville", 0, 0), 180, "column", training="regular", name="第9機甲師団B戦闘団"),
    # ---- 西:マルメディ・スタヴロの後方部隊(第30歩兵師団・第82空挺師団は増援) ----
    # 第291工兵戦闘大隊:マルメディ。橋を落とし、道をふさいだ。戦力は TODO(要裏取り)(0.5 は仮置き)
    unit("us-291eng", "us", "engineer_battalion", near("malmedy", 300, 0), 90, strength=0.5, training="regular", name="第291工兵戦闘大隊"),
    # ---- 南:第106歩兵師団・第14騎兵群(ロースハイム・ギャップ〜シュネー・アイフェル〜ザンクト・フィート) ----
    # 第14騎兵群:ロースハイム・ギャップ(マンダーフェルトの辺り)。第18騎兵偵察大隊は前に、第32は後ろで予備
    unit("us-14cav-18", "us", "recon_squadron", near("manderfeld", 600, 0), 90, training="regular", name="第18騎兵偵察大隊"),
    unit("us-14cav-32", "us", "recon_squadron", near("born", 1500, 0), 90, training="regular", name="第32騎兵偵察大隊"),
    # 第106歩兵師団:11日に第2歩兵師団と代わったばかり → 未熟。第422・第423連隊はシュネー・アイフェル、第424連隊は南(ヴィンタースペルトの辺り)
    unit("us-106-422", "us", "infantry_regiment", near("schnee_eifel", 0, 2500), 90, training="green", name="第422歩兵連隊"),
    unit("us-106-423", "us", "infantry_regiment", near("schnee_eifel", -500, -2500), 90, training="green", name="第423歩兵連隊"),
    unit("us-106-424", "us", "infantry_regiment", near("winterspelt", 1000, 1000), 90, training="green", name="第424歩兵連隊"),
    unit("us-106-arty", "us", "artillery_group", near("schonberg", -2500, 0), 90, name="第106歩兵師団砲兵"),
    # 第168工兵大隊(ザンクト・フィート)
    unit("us-168eng", "us", "engineer_battalion", near("st_vith", 800, 0), 90, strength=0.6, training="regular", name="第168工兵戦闘大隊"),
    # ======== 独軍 ========
    # ---- 第67軍団(北):第326国民擲弾兵師団がモンシャウ・ヘーフェン、第272は北でケスタニッヒの米軍の攻めに止められていた ----
    unit("de-326-751", "de", "volksgrenadier_regiment", near("monschau", 3500, 500), 270, name="第751擲弾兵連隊"),
    unit("de-326-752", "de", "volksgrenadier_regiment", near("hofen", 3500, -500), 270, name="第752擲弾兵連隊"),
    unit("de-326-753", "de", "volksgrenadier_regiment", near("kalterherberg", 6000, -2000), 270, name="第753擲弾兵連隊"),
    unit("de-272-980", "de", "volksgrenadier_regiment", near("monschau", 2500, 4500), 200, name="第980擲弾兵連隊"),
    unit("de-67-arty", "de", "artillery_group", near("monschau", 8000, 2000), 270, name="第67軍団砲兵"),
    # ---- 第1SS装甲軍団の歩兵:第277国民擲弾兵師団(双子村の東)・第12国民擲弾兵師団(ロースハイマーグラーベン)・第3降下猟兵師団(ランツェラート) ----
    unit("de-277-989", "de", "volksgrenadier_regiment", near("rocherath", 6500, 2500), 250, name="第989擲弾兵連隊"),
    unit("de-277-990", "de", "volksgrenadier_regiment", near("krinkelt", 6500, 0), 270, name="第990擲弾兵連隊"),
    unit("de-277-991", "de", "volksgrenadier_regiment", near("murringen", 6000, 1500), 280, name="第991擲弾兵連隊"),
    unit("de-12vg-27", "de", "volksgrenadier_regiment", near("losheimergraben", 2500, 500), 270, name="第27フュージリア連隊"),
    unit("de-12vg-48", "de", "volksgrenadier_regiment", near("losheimergraben", 3000, -1500), 270, name="第48擲弾兵連隊"),
    unit("de-12vg-89", "de", "volksgrenadier_regiment", near("losheim", 3500, 1500), 270, name="第89擲弾兵連隊"),
    # 第3降下猟兵師団:降下猟兵と名は付くが、補充の多い歩兵(未熟。TODO(要裏取り))
    unit("de-3fj-5", "de", "infantry_regiment", near("lanzerath", 3000, -500), 270, training="green", name="第5降下猟兵連隊"),
    unit("de-3fj-9", "de", "infantry_regiment", near("lanzerath", 3500, 1000), 270, training="green", name="第9降下猟兵連隊"),
    unit("de-3fj-8", "de", "infantry_regiment", near("manderfeld", 4000, 0), 270, training="green", name="第8降下猟兵連隊"),
    unit("de-1ss-arty", "de", "artillery_group", near("losheim", 7000, 0), 270, name="第1SS装甲軍団砲兵"),
    # ---- 第1SS・第12SS装甲師団:歩兵が穴を開けた後に通る。パイパー戦闘団はロースハイムの東で待った(16日は渋滞と落ちた跨線橋で遅れた) ----
    # 練度:第1SS は精鋭、第12SS は古参(TODO(要裏取り))
    unit("de-1ss-peiper", "de", "panzer_regiment", near("losheim", 6500, -500), 270, "column", training="elite", name="パイパー戦闘団"),
    unit("de-1ss-hansen", "de", "panzergrenadier_regiment", near("losheim", 7500, -2500), 270, "column", training="elite", name="ハンゼン戦闘団(第1SS装甲擲弾兵連隊)"),
    unit("de-1ss-sandig", "de", "panzergrenadier_regiment", near("hallschlag", 6000, -1500), 270, "column", training="elite", name="ザンディヒ戦闘団(第2SS装甲擲弾兵連隊)"),
    unit("de-1ss-knittel", "de", "recon_squadron", near("hallschlag", 5000, 0), 270, "column", training="elite", name="クニッテル戦闘団(第1SS偵察大隊)"),
    unit("de-12ss-pzr", "de", "panzer_regiment", near("hollerath", 6000, -2000), 270, "column", training="veteran", name="第12SS戦車連隊"),
    unit("de-12ss-25", "de", "panzergrenadier_regiment", near("hollerath", 6500, 0), 270, "column", training="veteran", name="第25SS装甲擲弾兵連隊"),
    unit("de-12ss-26", "de", "panzergrenadier_regiment", near("hollerath", 7000, -3500), 270, "column", training="veteran", name="第26SS装甲擲弾兵連隊"),
    unit("de-12ss-jg", "de", "tank_destroyer_battalion", near("hollerath", 7500, 1500), 270, "column", training="veteran", name="第12SS戦車駆逐大隊"),
    # ---- 第66軍団(第5装甲軍の北の翼):第18国民擲弾兵師団がシュネー・アイフェルの北と南から挟み、第62は南のヴィンタースペルトへ ----
    unit("de-18-294", "de", "volksgrenadier_regiment", near("auw", 3500, 1500), 250, name="第294擲弾兵連隊"),
    unit("de-18-295", "de", "volksgrenadier_regiment", near("manderfeld", 5500, -3500), 250, name="第295擲弾兵連隊"),
    unit("de-18-293", "de", "volksgrenadier_regiment", near("bleialf", 3500, -1000), 290, name="第293擲弾兵連隊"),
    unit("de-62-164", "de", "volksgrenadier_regiment", near("winterspelt", 3500, -1000), 300, name="第164擲弾兵連隊"),
    unit("de-62-183", "de", "volksgrenadier_regiment", near("winterspelt", 4000, -3500), 300, name="第183擲弾兵連隊"),
    unit("de-62-190", "de", "volksgrenadier_regiment", near("winterspelt", 2000, -5000), 320, name="第190擲弾兵連隊"),
    unit("de-66-arty", "de", "artillery_group", near("prum", 2000, 1500), 270, name="第66軍団砲兵"),
]

# 米軍の前線の部隊は11月からその線にいた → 陣地2から(野戦の陣地。数は仮置き。築城の地形ではないので2まで)。
# 第2歩兵師団の攻めの連隊(第9・第38)と、動いている部隊・砲兵は除く
for u in units:
    if u["side"] == "us" and u["toe"] != "artillery_group" and u["id"] not in ("us-2-9", "us-2-38", "us-ccb9") and u["formation"] == "deployed":
        u["entrenchment"] = 2


def reinforcement(uid, side, toe, p, facing, turn, name, **extra):
    u = unit(uid, side, toe, p, facing, "column", **extra)
    return L(list(u.items()) + [("turn", turn), ("name", name)])


reinforcements = [
    # 第1歩兵師団第26歩兵連隊:17日からビュトゲンバッハ〜ワイメ(着いた時刻は TODO(要裏取り)。17日の朝に置いた)
    reinforcement("us-1-26", "us", "infantry_regiment", edge("north_eupen"), 180, turn_at(17, 8.5), "第26歩兵連隊", training="veteran"),
    # 第1歩兵師団の第16・第18連隊:着いた日は TODO(要裏取り)(18日・19日に置いた)
    reinforcement("us-1-18", "us", "infantry_regiment", edge("north_eupen"), 180, turn_at(18, 10.5), "第18歩兵連隊", training="veteran"),
    # 第1歩兵師団の師団砲兵(docs/research/oob-audit-2026-12.md の B。確かさ中)。着いた時刻は TODO(要裏取り):第18歩兵連隊の後とした
    reinforcement("us-1-arty", "us", "artillery_group", edge("north_eupen"), 180, turn_at(18, 12.5), "第1歩兵師団砲兵"),
    reinforcement("us-1-16", "us", "infantry_regiment", edge("north_eupen"), 180, turn_at(19, 8.5), "第16歩兵連隊", training="veteran"),
    # 第7機甲師団:B戦闘団(クラーク)は17日の午後にザンクト・フィートへ(クラークは10:30に着き、隊は午後から夕方に着いた)。
    # A・R戦闘団は17日の夜〜18日。ヴィールザルムの側から来たとして西の端から(TODO(要裏取り):道筋)
    reinforcement("us-7-ccb", "us", "armored_task_force", edge("west_vielsalm"), 90, turn_at(17, 11.5), "第7機甲師団B戦闘団", training="veteran"),
    reinforcement("us-7-arty", "us", "artillery_group", edge("west_vielsalm"), 90, turn_at(17, 13.5), "第7機甲師団砲兵"),
    reinforcement("us-7-ccr", "us", "armored_task_force", edge("west_vielsalm"), 90, turn_at(18, 8.5), "第7機甲師団R戦闘団", training="veteran"),
    reinforcement("us-7-cca", "us", "armored_task_force", edge("west_vielsalm"), 90, turn_at(18, 9.5), "第7機甲師団A戦闘団", training="veteran"),
    # 第30歩兵師団:18日にアーヘンの辺りからマルメディ〜ストゥモンへ。第117連隊はスタヴロ、第120連隊はマルメディ、第119連隊はストゥモン
    reinforcement("us-30-120", "us", "infantry_regiment", edge("north_eupen"), 180, turn_at(18, 8.5), "第120歩兵連隊", training="veteran"),
    reinforcement("us-30-117", "us", "infantry_regiment", edge("nw_spa"), 120, turn_at(18, 9.5), "第117歩兵連隊", training="veteran"),
    reinforcement("us-30-119", "us", "infantry_regiment", edge("nw_spa"), 120, turn_at(18, 12.5), "第119歩兵連隊", training="veteran"),
    reinforcement("us-30-arty", "us", "artillery_group", edge("nw_spa"), 120, turn_at(18, 13.5), "第30歩兵師団砲兵"),
    # 第3機甲師団B戦闘団(ラヴレディ任務部隊ほか):19日にラ・グレーズ・ストゥモンへ(TODO(要裏取り):時刻)
    reinforcement("us-3-ccb", "us", "armored_task_force", edge("nw_spa"), 150, turn_at(19, 9.5), "第3機甲師団B戦闘団", training="veteran"),
    # 第82空挺師団:18日にウェルボモンへ集まり始めた(資料で18日・19日に割れる)。19日の朝に西の端から
    reinforcement("us-82-504", "us", "airborne_regiment", edge("west_werbomont"), 90, turn_at(19, 8.5), "第504落下傘歩兵連隊", training="elite"),
    reinforcement("us-82-505", "us", "airborne_regiment", edge("west_werbomont"), 90, turn_at(19, 9.5), "第505落下傘歩兵連隊", training="elite"),
    reinforcement("us-82-508", "us", "airborne_regiment", edge("west_vielsalm"), 90, turn_at(19, 10.5), "第508落下傘歩兵連隊", training="elite"),
    reinforcement("us-82-325", "us", "glider_infantry_regiment", edge("west_werbomont"), 90, turn_at(19, 11.5), "第325グライダー歩兵連隊", training="veteran"),
    # 第82空挺師団の師団砲兵(B。確かさ中)。着いた時刻は TODO(要裏取り):第325の後とした
    reinforcement("us-82-arty", "us", "artillery_group", edge("west_werbomont"), 90, turn_at(19, 12.5), "第82空挺師団砲兵", training="veteran"),
    # 独第12SS装甲師団の残り・第150装甲旅団などは入れていない(19日までの北部での働きが小さいか、着いた時刻が分からない)
]

objectives = [
    objective("elsenborn_camp", "エルゼンボルンの高地", P["elsenborn_camp"], 3, "us", 800),
    objective("twin_villages", "双子村(クリンケルト=ロッヒェラート)", S.snap(((P["krinkelt"][0] + P["rocherath"][0]) // 2, (P["krinkelt"][1] + P["rocherath"][1]) // 2)), 1, "us", 700),
    objective("butgenbach", "ビュトゲンバッハ", P["butgenbach"], 2, "us"),
    objective("bullingen", "ビュリンゲン", P["bullingen"], 1, "us"),
    objective("monschau", "モンシャウ", P["monschau"], 1, "us"),
    objective("malmedy", "マルメディ", P["malmedy"], 2, "us"),
    objective("stavelot", "スタヴロ(アンブレーヴ川の橋)", P["stavelot"], 2, "us"),
    objective("trois_ponts", "トロワ・ポン(サルム川の橋)", P["trois_ponts"], 1, "us"),
    objective("st_vith", "ザンクト・フィート", P["st_vith"], 3, "us", 700),
    objective("schonberg", "シェーンベルク", P["schonberg"], 1, "us"),
    # 西の出口(マース川への道。独軍は機甲の先鋒をここから抜けさせたい)
    objective("exit_werbomont", "ウェルボモンへの出口", edge("west_werbomont"), 0, None, 1500),
    objective("exit_vielsalm", "ヴィールザルムの西への出口", edge("west_vielsalm"), 0, None, 1500),
]
EXITS = ["exit_werbomont", "exit_vielsalm"]


def hold(oid, pts, per_turn=False):
    return L([("id", f"hold:{oid}"), ("type", "hold"), ("objective", oid), ("points", pts)] + ([("perTurn", True)] if per_turn else []))


victory = L(
    [
        (
            "us",
            L(
                [
                    (
                        "conditions",
                        [
                            hold("elsenborn_camp", 3),
                            hold("butgenbach", 2),
                            hold("malmedy", 2),
                            hold("stavelot", 1),
                            hold("st_vith", 3),
                            hold("monschau", 1),
                            hold("twin_villages", 1),
                            # 独の機甲を西の出口へ抜けさせない(総戦力の5%まで)
                            L([("id", "deny-exit"), ("type", "exitShare"), ("objectives", EXITS), ("side", "de"), ("max", 0.05), ("points", 2)]),
                            L([("id", "loss-ratio"), ("type", "lossRatio"), ("max", 1), ("points", 2)]),
                        ],
                    ),
                    # 史実(19日の夕方):エルゼンボルン・ビュトゲンバッハ・マルメディ・ザンクト・フィート・モンシャウを保ち、スタヴロも取り返した。
                    # 双子村は19日の夜に下がった。シュネー・アイフェルの2個連隊が投降し、損耗は米軍が大きい → 限定的になる段階に置いた(仮置き)
                    ("decisive", L([("minPoints", 15), ("requires", ["hold:elsenborn_camp", "hold:st_vith", "deny-exit"])])),
                    ("limited", L([("minPoints", 7), ("requires", ["hold:elsenborn_camp"])])),
                ]
            ),
        ),
        (
            "de",
            L(
                [
                    (
                        "conditions",
                        [
                            # 総戦力の8%を西の出口へ(マース川への突破)
                            L([("id", "exit", ), ("type", "exitShare"), ("objectives", EXITS), ("min", 0.08), ("points", 4)]),
                            hold("st_vith", 3),
                            hold("elsenborn_camp", 3),
                            hold("stavelot", 2),
                            hold("malmedy", 1),
                            hold("bullingen", 1),
                            hold("schonberg", 1),
                            hold("trois_ponts", 1),
                        ],
                    ),
                    ("decisive", L([("minPoints", 9), ("requires", ["exit"])])),
                    ("limited", L([("minPoints", 7), ("requires", ["hold:st_vith"])])),
                    # 急ぎ度:第6装甲軍は数日でマース川に着く時刻表だった → 1.0
                    ("urgency", 1.0),
                ]
            ),
        ),
    ]
)

COMMANDS = [
    ("us-north", "us", "北:第2・第99歩兵師団(モンシャウ〜双子村)", ["us-2id", "us-99id-n", "us-102cav"]),
    ("us-center", "us", "中:第394歩兵連隊・第1歩兵師団(ビュトゲンバッハ〜ワイメ)", ["us-99id-s", "us-1id", "us-v-corps"]),
    ("us-west", "us", "西:第30歩兵師団・第82空挺師団・第3機甲師団B戦闘団(マルメディ〜ストゥモン)", ["us-30id", "us-82ab", "us-3ad-ccb", "us-291eng"]),
    ("us-south", "us", "南:第106歩兵師団・第14騎兵群・第7機甲師団・第9機甲師団B戦闘団(ロースハイム・ギャップ〜ザンクト・フィート)", ["us-106id", "us-14cav", "us-7ad", "us-9ad-ccb"]),
    ("de-67", "de", "第67軍団(モンシャウ)", ["de-lxvii"]),
    ("de-1ss-inf", "de", "第1SS装甲軍団の歩兵(双子村〜ランツェラート)", ["de-277vgd", "de-12vgd", "de-3fjd", "de-1sspk-arty"]),
    ("de-1ss-pz", "de", "第1SS・第12SS装甲師団(突破)", ["de-1sspd", "de-12sspd"]),
    ("de-66", "de", "第66軍団(シュネー・アイフェル〜ザンクト・フィート)", ["de-lxvi"]),
]

scenario = L(
    [
        ("id", "northern-bulge-1944-12-16"),
        ("name", "バルジの戦い 北部 1944年12月16〜19日(4人用・大地図 v0・概略図)"),
        (
            "description",
            "アルデンヌ攻勢の北半分。60×50kmの地図に両軍あわせて約80の連隊・戦闘団。"
            "独第6装甲軍はモンシャウからロースハイム・ギャップで穴を開け、第1SS装甲師団のパイパー戦闘団をマース川へ走らせる。"
            "第5装甲軍の第66軍団はシュネー・アイフェルの米第106歩兵師団を挟み、ザンクト・フィートの道の結び目を狙う。"
            "米軍はエルゼンボルンの高地を守り、第1・第30歩兵師団、第7機甲師団、第82空挺師団が駆けつける。"
            "両軍とも4つの指揮区分に分けてあり、4人までで遊べる。人の座らない指揮区分は味方の AI が動かす。"
            "史実では米軍が北の肩を守りきり、パイパー戦闘団はストゥモンで止まり、ザンクト・フィートは21日まで持ちこたえた。",
        ),
        (
            "notes",
            "4人用・大地図 v0(ユーザー判断)。村の位置は概略、川・森・高地の広がりと部隊の位置・戦力・着いた時刻の多くは TODO(要裏取り)。"
            "地図の起伏と森の一部は自動で敷いた(史実の地形ではない)。汎用編成・勝利条件・指揮ポイント・補給量は史実ではない仮置き。"
            "根拠は docs/research/northern-bulge-1944-12.md。作り直しは tools/scenarios/build_northern_bulge_1944_12_16.py。",
        ),
        ("packs", PACKS),
        ("sides", [L([("id", "us"), ("name", "米軍")]), L([("id", "de"), ("name", "ドイツ軍")])]),
        ("time", L([("turnSeconds", 3600), ("stepSeconds", 60), ("startHour", 7.5), ("startDate", "1944-12-16")])),
        ("map", S.map()),
        ("roads", S.roads()),
        (
            "rules",
            L(
                [
                    ("maxTurns", MAX_TURNS),
                    ("objectives", objectives),
                    ("victory", victory),
                    # 指揮ポイントは陣営で共有(何人かで受け持つときも)。部隊の数に合わせて多め(数は仮置き)
                    ("commandPoints", L([("us", 24), ("de", 24)])),
                    # 16〜18日は霧と低い雲で、空軍はほとんど飛べなかった(第8空軍は16〜18日ほぼ地上に。18日に第9空軍が600機以上を飛ばした
                    # とする資料もある)。TODO(要裏取り):日ごとの天候(出典候補 DTIC ADA121480)。航空は入れていない
                    ("weather", L([("initial", "fog"), ("changeChancePerHour", 0.08), ("minHoursBetweenChanges", 3), ("improveChance", 0.4), ("allowed", ["fog", "overcast"])])),
                    ("air", L()),
                    ("night", L([("turn", NIGHT1), ("hours", 16), ("everyTurns", PER_DAY)])),
                    ("reinforcements", reinforcements),
                ]
            ),
        ),
        ("units", units),
        (
            "depots",
            [
                L([("id", "us-eupen"), ("side", "us"), ("nodeId", "north_eupen"), ("ammoT", 1200), ("fuelT", 500)]),
                L([("id", "us-spa"), ("side", "us"), ("nodeId", "nw_spa"), ("ammoT", 800), ("fuelT", 400)]),
                L([("id", "us-vielsalm"), ("side", "us"), ("nodeId", "west_vielsalm"), ("ammoT", 600), ("fuelT", 300)]),
                L([("id", "us-monschau"), ("side", "us"), ("nodeId", "north_monschau"), ("ammoT", 400), ("fuelT", 150)]),
                L([("id", "us-gouvy"), ("side", "us"), ("nodeId", "south_gouvy"), ("ammoT", 300), ("fuelT", 150)]),
                # 独軍の燃料は足りなかった(パイパー戦闘団はビュリンゲンの米軍の燃料を奪った)。少なめ(仮置き)
                L([("id", "de-hollerath"), ("side", "de"), ("nodeId", "east_hollerath"), ("ammoT", 700), ("fuelT", 150)]),
                L([("id", "de-hallschlag"), ("side", "de"), ("nodeId", "east_hallschlag"), ("ammoT", 700), ("fuelT", 200)]),
                L([("id", "de-prum"), ("side", "de"), ("nodeId", "east_prum"), ("ammoT", 600), ("fuelT", 120)]),
                L([("id", "de-simmerath"), ("side", "de"), ("nodeId", "ne_simmerath"), ("ammoT", 300), ("fuelT", 60)]),
            ],
        ),
    ]
)

scenario["formations"] = formations(
    scenario,
    [
        ("us-v-corps", "第5軍団", "us", None, ["us-v-arty"]),
        ("us-2id", "第2歩兵師団", "us", "us-v-corps", ["us-2-9", "us-2-38", "us-2-23", "us-741-tk", "us-644-td", "us-2id-arty"]),
        ("us-99id-n", "第99歩兵師団(北)", "us", "us-v-corps", ["us-99-395", "us-99-393", "us-99id-arty"]),
        ("us-99id-s", "第99歩兵師団(南)", "us", "us-v-corps", ["us-99-394"]),
        ("us-1id", "第1歩兵師団", "us", "us-v-corps", ["us-1-26", "us-1-18", "us-1-16", "us-1-arty"]),
        ("us-102cav", "第102騎兵群", "us", "us-v-corps", ["us-38cav"]),
        ("us-9ad-ccb", "第9機甲師団B戦闘団", "us", "us-viii-corps", ["us-ccb9"]),
        ("us-30id", "第30歩兵師団", "us", None, ["us-30-117", "us-30-119", "us-30-120", "us-30-arty"]),
        ("us-82ab", "第82空挺師団", "us", None, ["us-82-504", "us-82-505", "us-82-508", "us-82-325", "us-82-arty"]),
        ("us-3ad-ccb", "第3機甲師団B戦闘団", "us", None, ["us-3-ccb"]),
        ("us-291eng", "第291工兵戦闘大隊", "us", None, ["us-291eng"]),
        ("us-viii-corps", "第8軍団", "us", None, []),
        ("us-106id", "第106歩兵師団", "us", "us-viii-corps", ["us-106-422", "us-106-423", "us-106-424", "us-106-arty", "us-168eng"]),
        ("us-14cav", "第14騎兵群", "us", "us-viii-corps", ["us-14cav-18", "us-14cav-32"]),
        ("us-7ad", "第7機甲師団", "us", None, ["us-7-ccb", "us-7-cca", "us-7-ccr", "us-7-arty"]),
        ("de-6pzarmee", "第6装甲軍", "de", None, []),
        ("de-lxvii", "第67軍団", "de", "de-6pzarmee", ["de-326-751", "de-326-752", "de-326-753", "de-272-980", "de-67-arty"]),
        ("de-isspk", "第1SS装甲軍団", "de", "de-6pzarmee", []),
        ("de-277vgd", "第277国民擲弾兵師団", "de", "de-isspk", ["de-277-989", "de-277-990", "de-277-991"]),
        ("de-12vgd", "第12国民擲弾兵師団", "de", "de-isspk", ["de-12vg-27", "de-12vg-48", "de-12vg-89"]),
        ("de-3fjd", "第3降下猟兵師団", "de", "de-isspk", ["de-3fj-5", "de-3fj-8", "de-3fj-9"]),
        ("de-1sspk-arty", "第1SS装甲軍団砲兵", "de", "de-isspk", ["de-1ss-arty"]),
        ("de-1sspd", "第1SS装甲師団", "de", "de-isspk", ["de-1ss-peiper", "de-1ss-hansen", "de-1ss-sandig", "de-1ss-knittel"]),
        ("de-12sspd", "第12SS装甲師団", "de", "de-isspk", ["de-12ss-pzr", "de-12ss-25", "de-12ss-26", "de-12ss-jg"]),
        ("de-5pzarmee", "第5装甲軍", "de", None, []),
        ("de-lxvi", "第66軍団", "de", "de-5pzarmee", ["de-18-293", "de-18-294", "de-18-295", "de-62-164", "de-62-183", "de-62-190", "de-66-arty"]),
    ],
)
scenario["commands"] = [L([("id", cid), ("side", side), ("name", name), ("formations", fs)]) for cid, side, name, fs in COMMANDS]
scenario["presets"] = historical_presets(scenario)
scenario["historicalOutcome"] = L(
    [
        ("winner", "us"),
        ("level", "limited"),
        (
            "summary",
            "北の肩(エルゼンボルンの高地・ビュトゲンバッハ)は持ちこたえ、モンシャウも落ちなかった。双子村は19日の夜に命令で下がった。"
            "パイパー戦闘団はスタヴロ・トロワ・ポンで橋を落とされ、ストゥモンで第30歩兵師団と第82空挺師団に止められた。"
            "シュネー・アイフェルの第422・第423歩兵連隊は19日に投降した(約7,000人)。ザンクト・フィートは21日まで持ちこたえた。",
        ),
    ]
)

# 史実の指揮官(確かめた人だけ。tools/scenarios/historical_commanders.py)
__import__("historical_commanders").apply(scenario)
# 既定の編制表を国ごとの実数の編制表に(汎用は編成の選択へ。tools/scenarios/national_toes.py)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    n = {s: sum(1 for u in units if u["side"] == s) + sum(1 for u in reinforcements if u["side"] == s) for s in ("us", "de")}
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {MAX_TURNS} ターン、部隊 米 {n['us']}・独 {n['de']})")
