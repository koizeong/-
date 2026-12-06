#!/usr/bin/env python3
"""
クルスクの戦い 南部(城塞作戦)1943年7月5〜7日 のシナリオファイル(4人用・大地図 v0・概略図)を作る。

    python3 tools/scenarios/build_kursk_south_1943_07_05.py

出力: data/scenarios/kursk-south-1943-07-05.json

ユーザー判断(2026-11):バルジの戦い 北部と同じくらいの規模の4人用の大地図を、ほかの題材でも作る。
独第4装甲軍(第48装甲軍団・第2SS装甲軍団)とケンプフ軍支隊(第3装甲軍団)が、ソ連ヴォロネジ方面軍(第6・第7親衛軍・第1戦車軍)の
陣地帯を破ってオボヤン・プロホロフカへ向かう。7月5日の朝から7日の夜まで(3日・50ターン)。

根拠と残りの裏取りは docs/research/kursk-south-1943-07.md。プロホロフカ・ヤムキ・ペトロフカ・ベレニヒノの座標は docs/research/prokhorovka-1943-07.md で
確かめたもの。ほかの村・川・前線は記憶の緯度経度の概略(TODO(要裏取り):出典候補 Glantz & House『The Battle of Kursk』の地図、
Nipe『Blood, Steel, and Myth』、Zamulin『Demolishing the Myth』、Zetterling & Frankson『Kursk 1943: A Statistical Analysis』、OpenStreetMap)。
"""

import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, exit_share, hold, loss_ratio, reinforcement, side_victory, write_scenario  # noqa: E402
import json  # noqa: E402

from common import Sketch, add_air_forces, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/kursk-south-1943-07-05.json"

# 国ごとの実数の編制表(独 de・ソ su。プロホロフカと同じ)。対戦車連隊・重戦車(KV)は1942年の独ソのパック(汎用の後ろに重ねる)
# 最初は1942年の独ソのパックだけ(III号・IV号 F2 対 T-34)で作ったが、AI 同士でソ連の決定的勝利6と一方的だった(docs/research/kursk-south-1943-07.md)
PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "ww2-1942-de-su", "de", "su"]),
        ("toe", ["ww1-korea-generic", "ww2-1942-de-su", "de", "su"]),
    ]
)

# 64km × 58km(400m のセル 160 × 145)。ステップは見通しがよく地形が単純なので、セルは粗くした
S = Sketch(origin=(50.840, 36.430), cols=160, rows=145, cell=400)

PLACES = L(
    [
        # ---- 独の出発線の後ろ ----
        ("tomarovka", ("トマロフカ(第48装甲軍団の集結地)", 50.685, 36.000)),
        ("butovo", ("ブトヴォ", 50.765, 36.110)),
        ("strelets", ("ストレレツコエ(第2SS装甲軍団の集結地)", 50.680, 36.500)),
        ("belgorod", ("ベルゴロド", 50.595, 36.588)),
        # ---- 第1陣地帯 ----
        ("gertsovka", ("ゲルツォフカ", 50.800, 36.040)),
        ("cherkasskoye", ("チェルカスコエ", 50.830, 36.075)),
        ("korovino", ("コロヴィノ", 50.825, 36.150)),
        ("berezov", ("ベレゾフ", 50.765, 36.470)),
        ("bykovka", ("ブイコフカ", 50.790, 36.455)),
        # ---- 第2陣地帯 ----
        ("dubrova", ("ドゥブロヴァ", 50.875, 36.230)),
        ("yakovlevo", ("ヤコヴレヴォ", 50.860, 36.465)),
        ("pokrovka", ("ポクロフカ", 50.925, 36.430)),
        ("luchki", ("ルチキ", 50.900, 36.530)),
        ("gostishchevo", ("ゴスティシチェヴォ", 50.790, 36.640)),
        # ---- 第3陣地帯とプショール川 ----
        ("syrtsevo", ("スィルツェヴォ", 50.960, 36.340)),
        ("verkhopenye", ("ヴェルホペニエ", 51.010, 36.290)),
        ("teterevino", ("テテレヴィノ", 50.945, 36.600)),
        ("belenikhino", ("ベレニヒノ", 50.9408, 36.6219)),
        ("yamki", ("ヤムキ", 51.0103, 36.6894)),
        ("prokhorovka", ("プロホロフカ", 51.0364, 36.7364)),
        # ---- ケンプフ軍支隊:ベルゴロドの南東でドネツ川を渡る ----
        ("razumnoye", ("ラズムノエ", 50.610, 36.680)),
        ("krutoy_log", ("クルトイ・ログ", 50.640, 36.780)),
        ("melikhovo", ("メリホヴォ", 50.750, 36.830)),
    ]
)
P = {k: S.at(v[1], v[2]) for k, v in PLACES.items()}


def at(lat, lon):
    return S.at(lat, lon)


S.terrain("T", "town")
S.terrain("F", "forest")
S.terrain("H", "hill")
S.terrain("~", "river")

# 川(概略)。どれも渡れる川(浅瀬・橋が多い。北ドネツ川のベルゴロドの辺りは渡河に手間取った。TODO(要裏取り):流れと渡れる所)
# プショール川:プロホロフカの北を西へ
S.line([at(51.100, 36.880), at(51.065, 36.740), at(51.045, 36.640), at(51.060, 36.480), at(51.080, 36.380), at(51.100, 36.300)], "~")
# ペナ川:チェルカスコエの北からヴェルホペニエへ
S.line([at(50.840, 36.020), at(50.880, 36.160), at(50.930, 36.250), at(51.010, 36.300), at(51.100, 36.320)], "~")
# リポヴィ・ドネツ川:テテレヴィノの東を南へ
S.line([at(51.000, 36.700), at(50.940, 36.640), at(50.860, 36.620), at(50.780, 36.630), at(50.700, 36.620)], "~")
# 北ドネツ川:ベルゴロドの東を南へ
S.line([at(50.850, 36.700), at(50.750, 36.660), at(50.650, 36.610), at(50.595, 36.610), at(50.580, 36.640)], "~")

for k in P:
    S.mark(P[k], "T", 1 if k in ("belgorod", "prokhorovka") else 0)

S.fill_terrain(seed=1943070501, hill=0.08, forest=0.05, scale_m=3000, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "s_tomarovka": S.snap((P["tomarovka"][0], 0)),  # 第48装甲軍団の後ろ
    "s_belgorod": S.snap((P["belgorod"][0] - 1500, 0)),  # 第2SS装甲軍団の後ろ
    "s_kempf": S.snap((P["razumnoye"][0] + 3000, 0)),  # ケンプフ軍支隊の後ろ
    "w_lii": S.snap((0, P["gertsovka"][1])),  # 西の側面(第52軍団)
    "n_oboyan": S.snap((at(51.100, 36.330)[0], S.height)),  # オボヤンへの街道(北)
    "n_psel": S.snap((at(51.100, 36.560)[0], S.height)),  # プショール川の北
    "e_prokhorovka": S.snap((S.width, P["prokhorovka"][1])),  # プロホロフカの東(第5親衛戦車軍の方角)
    "e_korocha": S.snap((S.width, P["melikhovo"][1])),  # コロチャの方角
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    # トマロフカ〜チェルカスコエ〜ドゥブロヴァ〜スィルツェヴォ〜ヴェルホペニエ〜オボヤン
    ("s_tomarovka", "tomarovka"), ("tomarovka", "butovo"), ("butovo", "cherkasskoye"), ("tomarovka", "gertsovka"), ("gertsovka", "cherkasskoye"),
    ("w_lii", "gertsovka"), ("cherkasskoye", "korovino"), ("korovino", "dubrova"), ("dubrova", "syrtsevo"), ("syrtsevo", "verkhopenye"),
    ("verkhopenye", "n_oboyan"),
    # ベルゴロド〜オボヤンの街道
    ("s_belgorod", "belgorod"), ("belgorod", "strelets"), ("strelets", "berezov"), ("berezov", "bykovka"), ("bykovka", "yakovlevo"),
    ("yakovlevo", "pokrovka"), ("pokrovka", "n_oboyan"), ("pokrovka", "syrtsevo"), ("butovo", "berezov"), ("korovino", "bykovka"),
    # ヤコヴレヴォ〜テテレヴィノ〜プロホロフカ
    ("yakovlevo", "luchki"), ("luchki", "teterevino"), ("teterevino", "belenikhino"), ("teterevino", "yamki"), ("yamki", "prokhorovka"),
    ("prokhorovka", "e_prokhorovka"), ("prokhorovka", "n_psel"), ("pokrovka", "n_psel"),
    # リポヴィ・ドネツ川の谷
    ("belgorod", "gostishchevo"), ("gostishchevo", "belenikhino"), ("strelets", "gostishchevo"),
    # ケンプフ
    ("s_kempf", "razumnoye"), ("belgorod", "razumnoye"), ("razumnoye", "krutoy_log"), ("krutoy_log", "melikhovo"), ("melikhovo", "e_korocha"),
    ("melikhovo", "prokhorovka"), ("melikhovo", "gostishchevo"),
]:
    S.road(a, b)

# 時間:5日 05:00〜7日 21:00。夏の昼は 05:00〜21:00 の16ターン、夜は8時間を1ターン(TODO(要裏取り):攻撃の始めの時刻。4日の午後の前哨の戦いは入れていない)
D = Days("1943-07-05", 5, 5, 21, 3)

# 独の出発線(概略):西はトマロフカの北、東はベルゴロド。そこから北へが第1陣地帯
units = [
    # ======== 独 第48装甲軍団(西):グロースドイッチュラント・第3・第11装甲師団。装甲師団の戦車・擲弾兵は古参(仮置き) ========
    # 戦車連隊は7月5日の形の編制表(tools/packs/build_de.py の de-pz-regt-*-1943-07。前は 11日の LAH の減った形を全部に使っていた)。
    # 陸軍の装甲師団の戦力は始めの両数(修理中を含む 89〜112両)÷ 表の90両の仮置き。パンターは着いて動ける約30両(200両の 0.15)。
    unit("de-gd-pz", "de", "de-pz-regt-gd-1943-07", at(50.735, 36.120), 15, training="veteran", name="GD 戦車連隊"),
    unit("de-gd-pz10", "de", "de-panther-abt-1944", at(50.715, 36.100), 15, training="green", strength=0.8, name="第10戦車旅団(パンター)"),
    unit("de-gd-gren", "de", "de-pzgr-regt-1943", at(50.750, 36.090), 15, training="veteran", name="GD 擲弾兵連隊"),
    unit("de-gd-fus", "de", "de-pzgr-regt-1943", at(50.752, 36.140), 15, training="veteran", name="GD フュージリア連隊"),
    unit("de-gd-arty", "de", "de-art-abt-sfh18", at(50.725, 36.130), 15, name="GD 砲兵連隊"),
    unit("de-3pz-pz", "de", "de-pz-regt-army-1943-07", at(50.745, 36.020), 15, training="veteran", strength=0.9, name="第3装甲師団 第6戦車連隊"),
    unit("de-3pz-pzg", "de", "de-pzgr-regt-1943", at(50.770, 36.000), 15, training="veteran", name="第3装甲師団の擲弾兵"),
    unit("de-11pz-pz", "de", "de-pz-regt-army-1943-07", at(50.725, 36.200), 15, training="veteran", strength=1.0, name="第11装甲師団 第15戦車連隊"),
    unit("de-11pz-pzg", "de", "de-pzgr-regt-1943", at(50.740, 36.230), 15, training="veteran", name="第11装甲師団の擲弾兵"),
    unit("de-48-arty", "de", "de-art-abt-sfh18", at(50.705, 36.150), 15, name="第48装甲軍団砲兵"),
    # ======== 独 第2SS装甲軍団(中):ライプシュタンダルテ・ダス・ライヒ・トーテンコップ ========
    unit("de-lah-pz", "de", "de-pz-regt-lah-1943-07", at(50.700, 36.440), 0, training="veteran", name="LAH 戦車連隊"),
    unit("de-lah-pzg", "de", "de-pzgr-regt-1943", at(50.725, 36.430), 0, training="veteran", name="LAH 装甲擲弾兵"),
    unit("de-lah-stug", "de", "de-stug-abt-1942", at(50.712, 36.460), 0, training="veteran", name="LAH 突撃砲大隊"),
    unit("de-dr-pz", "de", "de-pz-regt-dr-1943-07", at(50.690, 36.500), 0, training="veteran", name="ダス・ライヒ 戦車連隊"),
    unit("de-dr-pzg", "de", "de-pzgr-regt-1943", at(50.718, 36.505), 0, training="veteran", name="ダス・ライヒ 装甲擲弾兵"),
    unit("de-tk-pz", "de", "de-pz-regt-tk-1943-07", at(50.670, 36.545), 0, training="veteran", name="トーテンコップ 戦車連隊"),
    unit("de-tk-pzg", "de", "de-pzgr-regt-1943", at(50.690, 36.555), 0, training="veteran", name="トーテンコップ 装甲擲弾兵"),
    unit("de-167-a", "de", "de-ir-1942", at(50.735, 36.340), 0, training="regular", name="第167歩兵師団の連隊(西)"),
    unit("de-167-b", "de", "de-ir-1942", at(50.730, 36.390), 0, training="regular", name="第167歩兵師団の連隊(東)"),
    unit("de-ss-arty", "de", "de-art-abt-sfh18", at(50.680, 36.470), 0, name="第2SS装甲軍団砲兵"),
    # ======== 独 ケンプフ軍支隊(東):第3装甲軍団・ラウス軍団 ========
    unit("de-6pz-pz", "de", "de-pz-regt-army-1943-07", at(50.595, 36.560), 45, training="veteran", strength=1.0, name="第6装甲師団 第11戦車連隊"),
    unit("de-6pz-pzg", "de", "de-pzgr-regt-1943", at(50.605, 36.575), 45, training="veteran", name="第6装甲師団の擲弾兵"),
    unit("de-19pz-pz", "de", "de-pz-regt-army-1943-07", at(50.588, 36.630), 45, training="veteran", strength=0.8, name="第19装甲師団 第27戦車連隊"),
    unit("de-19pz-pzg", "de", "de-pzgr-regt-1943", at(50.598, 36.625), 45, training="veteran", name="第19装甲師団の擲弾兵"),
    unit("de-7pz-pz", "de", "de-pz-regt-army-1943-07", at(50.585, 36.700), 45, training="veteran", strength=1.0, name="第7装甲師団 第25戦車連隊"),
    unit("de-7pz-pzg", "de", "de-pzgr-regt-1943", at(50.595, 36.715), 45, training="veteran", name="第7装甲師団の擲弾兵"),
    unit("de-503", "de", "de-tiger-abt-1943", at(50.590, 36.665), 45, training="veteran", name="第503重戦車大隊(ティーガー)"),
    unit("de-168", "de", "de-ir-1942", at(50.612, 36.592), 45, training="regular", name="第168歩兵師団"),
    unit("de-raus-106", "de", "de-ir-1942", at(50.590, 36.770), 60, training="regular", name="第106歩兵師団(ラウス軍団)"),
    unit("de-raus-320", "de", "de-ir-1942", at(50.592, 36.830), 60, training="regular", name="第320歩兵師団(ラウス軍団)"),
    unit("de-kempf-arty", "de", "de-art-abt-sfh18", at(50.582, 36.650), 45, name="第3装甲軍団砲兵"),
    # ======== 独 第52軍団(西の側面) ========
    unit("de-332-a", "de", "de-ir-1942", at(50.775, 35.990), 30, training="regular", name="第332歩兵師団の連隊(北)"),
    unit("de-332-b", "de", "de-ir-1942", at(50.745, 35.990), 30, training="regular", name="第332歩兵師団の連隊(南)"),
    unit("de-255", "de", "de-ir-1942", at(50.705, 35.990), 30, training="regular", name="第255歩兵師団"),
    unit("de-52-arty", "de", "de-art-abt-sfh18", at(50.715, 36.030), 30, name="第52軍団砲兵"),
    # ======== ソ連 第6親衛軍(西):第71・第67・第90親衛狙撃兵師団 ========
    unit("su-71g-a", "su", "su-rifle-regt-1942", at(50.800, 36.010), 210, training="regular", name="第71親衛狙撃兵師団(西)"),
    unit("su-71g-b", "su", "su-rifle-regt-1942", at(50.810, 36.050), 210, training="regular", name="第71親衛狙撃兵師団(東)"),
    unit("su-67g-a", "su", "su-rifle-regt-1942", at(50.790, 36.095), 200, training="regular", name="第67親衛狙撃兵師団(チェルカスコエ)"),
    unit("su-67g-b", "su", "su-rifle-regt-1942", at(50.782, 36.150), 200, training="regular", name="第67親衛狙撃兵師団(コロヴィノ)"),
    unit("su-67g-c", "su", "su-rifle-regt-1942", at(50.772, 36.220), 200, training="regular", name="第67親衛狙撃兵師団(東)"),
    unit("su-6g-at", "su", "su_antitank_regiment_1942", at(50.825, 36.110), 200, training="regular", name="第6親衛軍の対戦車連隊"),
    unit("su-90g-a", "su", "su-rifle-regt-1942", at(50.880, 36.180), 200, training="regular", name="第90親衛狙撃兵師団(ペナ川)"),
    unit("su-90g-b", "su", "su-rifle-regt-1942", at(50.890, 36.270), 200, training="regular", name="第90親衛狙撃兵師団(東)"),
    unit("su-6g-arty-w", "su", "su-art-bn-m30", at(50.850, 36.120), 200, name="第6親衛軍砲兵(西)"),
    # ======== ソ連 第6親衛軍(中):第52・第51親衛狙撃兵師団・第375狙撃兵師団 ========
    unit("su-52g-a", "su", "su-rifle-regt-1942", at(50.760, 36.390), 180, training="regular", name="第52親衛狙撃兵師団(西)"),
    unit("su-52g-b", "su", "su-rifle-regt-1942", at(50.760, 36.450), 180, training="regular", name="第52親衛狙撃兵師団(ベレゾフ)"),
    unit("su-52g-c", "su", "su-rifle-regt-1942", at(50.750, 36.510), 180, training="regular", name="第52親衛狙撃兵師団(東)"),
    unit("su-375-a", "su", "su-rifle-regt-1942", at(50.715, 36.565), 180, training="regular", name="第375狙撃兵師団(西)"),
    unit("su-375-b", "su", "su-rifle-regt-1942", at(50.680, 36.590), 180, training="regular", name="第375狙撃兵師団(東)"),
    unit("su-6g-at-c", "su", "su_antitank_regiment_1942", at(50.790, 36.470), 180, training="regular", name="第28対戦車旅団"),
    unit("su-51g-a", "su", "su-rifle-regt-1942", at(50.855, 36.440), 180, training="regular", name="第51親衛狙撃兵師団(ヤコヴレヴォ)"),
    unit("su-51g-b", "su", "su-rifle-regt-1942", at(50.880, 36.520), 180, training="regular", name="第51親衛狙撃兵師団(ルチキ)"),
    unit("su-6g-arty-c", "su", "su-art-bn-m30", at(50.820, 36.470), 180, name="第6親衛軍砲兵(中)"),
    # ======== ソ連 第1戦車軍:第6戦車軍団・第3機械化軍団(第2陣地帯)。反撃の連携が悪かったので未熟(釣り合いのための仮置き) ========
    unit("su-6tc-a", "su", "su-tank-bde-1942", at(50.920, 36.150), 190, training="green", name="第6戦車軍団の旅団(1)"),
    unit("su-6tc-b", "su", "su-tank-bde-1942", at(50.930, 36.200), 190, training="green", name="第6戦車軍団の旅団(2)"),
    unit("su-6tc-c", "su", "su-tank-bde-1942", at(50.945, 36.250), 190, training="green", name="第6戦車軍団の旅団(3)"),
    unit("su-3mc-a", "su", "su-tank-bde-1942", at(50.895, 36.360), 180, training="green", strength=0.8, name="第3機械化軍団の旅団(1)"),
    unit("su-3mc-b", "su", "su-tank-bde-1942", at(50.910, 36.400), 180, training="green", strength=0.8, name="第3機械化軍団の旅団(2)"),
    unit("su-3mc-c", "su", "su-tank-bde-1942", at(50.930, 36.460), 180, training="green", strength=0.8, name="第3機械化軍団の旅団(3)"),
    unit("su-1ta-arty", "su", "su-art-bn-m30", at(50.960, 36.320), 180, name="第1戦車軍砲兵"),
    # ======== ソ連 第7親衛軍と方面軍の予備:第81・第78・第73親衛狙撃兵師団・第2親衛戦車軍団 ========
    unit("su-81g-a", "su", "su-rifle-regt-1942", at(50.600, 36.615), 270, training="regular", name="第81親衛狙撃兵師団(ベルゴロドの東岸)"),
    unit("su-81g-b", "su", "su-rifle-regt-1942", at(50.625, 36.640), 250, training="regular", name="第81親衛狙撃兵師団(北)"),
    unit("su-78g", "su", "su-rifle-regt-1942", at(50.605, 36.700), 220, training="regular", name="第78親衛狙撃兵師団"),
    unit("su-73g", "su", "su-rifle-regt-1942", at(50.605, 36.790), 200, training="regular", name="第73親衛狙撃兵師団"),
    unit("su-7g-kv", "su", "su_kv_battalion_1942", at(50.650, 36.700), 200, training="regular", name="第7親衛軍の重戦車連隊"),
    unit("su-7g-at", "su", "su_antitank_regiment_1942", at(50.640, 36.760), 200, training="regular", name="第7親衛軍の対戦車連隊"),
    unit("su-7g-arty", "su", "su-art-bn-m30", at(50.670, 36.730), 200, name="第7親衛軍砲兵"),
    unit("su-2gtc-a", "su", "su-tank-bde-1942", at(50.820, 36.700), 210, training="regular", name="第2親衛戦車軍団の旅団(1)"),
    unit("su-2gtc-b", "su", "su-tank-bde-1942", at(50.840, 36.740), 210, training="regular", name="第2親衛戦車軍団の旅団(2)"),
    unit("su-2gtc-c", "su", "su-tank-bde-1942", at(50.860, 36.780), 210, training="regular", name="第2親衛戦車軍団の旅団(3)"),
]

# ソ連の陣地帯は4月から築いてきた(第1陣地帯は陣地2、第2陣地帯は1。前もって築いた陣地。数は仮置き)
FIRST_BELT = {"su-71g-a", "su-71g-b", "su-67g-a", "su-67g-b", "su-67g-c", "su-6g-at", "su-52g-a", "su-52g-b", "su-52g-c", "su-375-a", "su-375-b", "su-6g-at-c", "su-81g-a", "su-78g", "su-73g", "su-7g-at"}
for u in units:
    if u["id"] in FIRST_BELT:
        u["entrenchment"] = 2
    elif u["side"] == "su" and "rifle" in u["toe"]:
        u["entrenchment"] = 1

# 第1陣地帯の前の地雷原(docs/research/engineers.md の2):ヴォロネジ方面軍の第1線は 175.1km で正面1km あたり対戦車 1,267・対人 1,251(中〜高:
# Dupuy Institute『Mines at Kursk I』)。ルールパックの密度「標準」はこの対戦車地雷の密度に合わせてあるので、混ぜた地雷原の標準とした。
# 置き場所は史実の地雷原の図ではなく、この概略図の第1陣地帯の部隊の前 700m に、向きと直角の長さ 1.6km(部隊の正面ほど)の線(ゲームの見立て)。
# 独は地雷原の位置を知らない(偵察で一部は知っていたはず。TODO(要裏取り):独の事前の偵察で分かっていた範囲。出典候補 Glantz・Zetterling『Kursk 1943』)
MINE_AHEAD_M = 700
MINE_LENGTH_M = 1600


def mine_line(u):
    import math

    f = math.radians(u["facing"])
    fx, fy = math.sin(f), math.cos(f)
    mx, my = u["x"] + fx * MINE_AHEAD_M, u["y"] + fy * MINE_AHEAD_M
    h = MINE_LENGTH_M / 2
    clamp = lambda v, hi: max(0, min(hi, round(v)))  # noqa: E731
    return L(
        [
            ("id", f"mines-{u['id']}"),
            ("side", "su"),
            ("kind", "minefield"),
            ("mines", "mixed"),
            ("density", "standard"),
            ("from", L([("x", clamp(mx - fy * h, S.width)), ("y", clamp(my + fx * h, S.height))])),
            ("to", L([("x", clamp(mx + fy * h, S.width)), ("y", clamp(my - fx * h, S.height))])),
        ]
    )


MINES = [mine_line(u) for u in units if u["id"] in FIRST_BELT]

reinforcements = [
    # ソ連:第31戦車軍団・第5親衛戦車軍団は6日に第2陣地帯へ(TODO(要裏取り):時刻)。第10戦車軍団は8〜9日に着いたので入れない
    reinforcement("su-31tc-a", "su", "su-tank-bde-1942", EDGES["n_oboyan"], 180, D.turn(2, 6), "第31戦車軍団の旅団(1)", training="green"),
    reinforcement("su-31tc-b", "su", "su-tank-bde-1942", EDGES["n_oboyan"], 180, D.turn(2, 8), "第31戦車軍団の旅団(2)", training="green"),
    reinforcement("su-31tc-c", "su", "su-tank-bde-1942", EDGES["n_oboyan"], 180, D.turn(2, 10), "第31戦車軍団の旅団(3)", training="green"),
    reinforcement("su-5gtc-a", "su", "su-tank-bde-1942", EDGES["n_psel"], 180, D.turn(2, 6), "第5親衛戦車軍団の旅団(1)", training="regular"),
    reinforcement("su-5gtc-b", "su", "su-tank-bde-1942", EDGES["n_psel"], 180, D.turn(2, 8), "第5親衛戦車軍団の旅団(2)", training="regular"),
    reinforcement("su-5gtc-c", "su", "su-tank-bde-1942", EDGES["n_psel"], 180, D.turn(2, 10), "第5親衛戦車軍団の旅団(3)", training="regular"),
    reinforcement("su-15g", "su", "su-rifle-regt-1942", EDGES["e_korocha"], 270, D.turn(2, 10), "第15親衛狙撃兵師団", training="regular"),
    # 独:ケンプフの第3装甲軍団の後続・第2SS の残り(TODO(要裏取り))
    reinforcement("de-ss-nebelwerfer", "de", "de-werfer-regt-1943", EDGES["s_belgorod"], 0, D.turn(2, 6), "第55ロケット砲連隊"),
    reinforcement("de-48-pz39", "de", "de-pz-regt-39-1943-07", EDGES["s_tomarovka"], 0, D.turn(2, 6), "第39戦車連隊(パンターの残り)", training="green", strength=0.15),
]

EXITS = ["exit_oboyan"]
objectives = [
    objective("cherkasskoye", "チェルカスコエ", P["cherkasskoye"], 1, "su"),
    objective("bykovka", "ブイコフカ(オボヤン街道の第1陣地帯)", P["bykovka"], 1, "su", 700),
    objective("yakovlevo", "ヤコヴレヴォ(オボヤン街道)", P["yakovlevo"], 2, "su", 700),
    objective("pokrovka", "ポクロフカ", P["pokrovka"], 1, "su"),
    objective("verkhopenye", "ヴェルホペニエ(ペナ川)", P["verkhopenye"], 2, "su", 700),
    objective("teterevino", "テテレヴィノ", P["teterevino"], 1, "su"),
    objective("prokhorovka", "プロホロフカ", P["prokhorovka"], 3, "su", 800),
    objective("belgorod", "ベルゴロド", P["belgorod"], 1, "de", 800),
    objective("melikhovo", "メリホヴォ", P["melikhovo"], 1, "su"),
    objective("exit_oboyan", "オボヤンへの出口", EDGES["n_oboyan"], 0, None, 2500),
]
victory = L(
    [
        (
            "de",
            side_victory(
                [
                    hold("prokhorovka", 3), hold("yakovlevo", 2), hold("verkhopenye", 2), hold("cherkasskoye", 1), hold("pokrovka", 1),
                    hold("teterevino", 1), hold("melikhovo", 1), hold("belgorod", 1), hold("bykovka", 1),
                    # ソ連の兵力を削る(史実の独の戦果)
                    enemy_loss(2, 0.3),
                    exit_share("exit", EXITS, 3, min_share=0.08),
                ],
                # 段階は4人で遊ぶ釣り合いのため(AI 同士の結果は docs/research/kursk-south-1943-07.md)
                (11, ["hold:prokhorovka", "exit"]),
                # 限定的はオボヤン街道の第1陣地帯(ブイコフカ)を破って4点
                (4, ["hold:bykovka"]),
                urgency=1.0,
            ),
        ),
        (
            "su",
            side_victory(
                [
                    hold("prokhorovka", 3), hold("verkhopenye", 2), hold("yakovlevo", 2), hold("pokrovka", 1), hold("teterevino", 1), hold("melikhovo", 1),
                    hold("bykovka", 1),
                    exit_share("deny-exit", EXITS, 2, max_share=0.03, side="de"),
                    loss_ratio(2),
                ],
                # ソ連は第2陣地帯までほぼ守りきって限定的(史実は第2陣地帯まで食い込まれた)
                (13, ["hold:prokhorovka", "hold:yakovlevo", "hold:bykovka", "deny-exit"]),
                (11, ["hold:prokhorovka", "hold:bykovka"]),
            ),
        ),
    ]
)

COMMANDS = [
    ("de-48", "de", "第48装甲軍団(グロースドイッチュラント・第3・第11装甲師団)", ["de-48pzk"]),
    ("de-ss", "de", "第2SS装甲軍団と第167歩兵師団", ["de-iissk"]),
    ("de-kempf", "de", "ケンプフ軍支隊(第3装甲軍団・ラウス軍団)", ["de-kempf"]),
    ("de-52", "de", "第52軍団(西の側面)", ["de-52k"]),
    ("su-6g-w", "su", "第6親衛軍(西):第71・第67・第90親衛狙撃兵師団", ["su-6g-w"]),
    ("su-6g-c", "su", "第6親衛軍(中):第52・第51親衛・第375狙撃兵師団", ["su-6g-c"]),
    ("su-1ta", "su", "第1戦車軍と第5親衛戦車軍団", ["su-1ta", "su-5gtc"]),
    ("su-7g", "su", "第7親衛軍と方面軍の予備(第2親衛戦車軍団)", ["su-7g", "su-reserve"]),
]

FORMATIONS = [
    ("de-sud", "南方軍集団", "de", None, []),
    ("de-4pza", "第4装甲軍", "de", "de-sud", []),
    ("de-48pzk", "第48装甲軍団", "de", "de-4pza", ["de-gd-pz", "de-gd-pz10", "de-gd-gren", "de-gd-fus", "de-gd-arty", "de-3pz-pz", "de-3pz-pzg", "de-11pz-pz", "de-11pz-pzg", "de-48-arty", "de-48-pz39"]),
    ("de-iissk", "第2SS装甲軍団", "de", "de-4pza", ["de-lah-pz", "de-lah-pzg", "de-lah-stug", "de-dr-pz", "de-dr-pzg", "de-tk-pz", "de-tk-pzg", "de-167-a", "de-167-b", "de-ss-arty", "de-ss-nebelwerfer"]),
    ("de-52k", "第52軍団", "de", "de-4pza", ["de-332-a", "de-332-b", "de-255", "de-52-arty"]),
    ("de-kempf", "ケンプフ軍支隊", "de", "de-sud", ["de-6pz-pz", "de-6pz-pzg", "de-19pz-pz", "de-19pz-pzg", "de-7pz-pz", "de-7pz-pzg", "de-503", "de-168", "de-raus-106", "de-raus-320", "de-kempf-arty"]),
    ("su-vf", "ヴォロネジ方面軍", "su", None, []),
    ("su-6ga", "第6親衛軍", "su", "su-vf", []),
    ("su-6g-w", "第6親衛軍(西)", "su", "su-6ga", ["su-71g-a", "su-71g-b", "su-67g-a", "su-67g-b", "su-67g-c", "su-6g-at", "su-90g-a", "su-90g-b", "su-6g-arty-w"]),
    ("su-6g-c", "第6親衛軍(中)", "su", "su-6ga", ["su-52g-a", "su-52g-b", "su-52g-c", "su-375-a", "su-375-b", "su-6g-at-c", "su-51g-a", "su-51g-b", "su-6g-arty-c"]),
    ("su-1ta", "第1戦車軍", "su", "su-vf", ["su-6tc-a", "su-6tc-b", "su-6tc-c", "su-3mc-a", "su-3mc-b", "su-3mc-c", "su-1ta-arty", "su-31tc-a", "su-31tc-b", "su-31tc-c"]),
    ("su-5gtc", "第5親衛戦車軍団", "su", "su-vf", ["su-5gtc-a", "su-5gtc-b", "su-5gtc-c"]),
    ("su-7g", "第7親衛軍", "su", "su-vf", ["su-81g-a", "su-81g-b", "su-78g", "su-73g", "su-7g-kv", "su-7g-at", "su-7g-arty", "su-15g"]),
    ("su-reserve", "方面軍の予備", "su", "su-vf", ["su-2gtc-a", "su-2gtc-b", "su-2gtc-c"]),
]

scenario = write_scenario(
    OUT,
    sid="kursk-south-1943-07-05",
    name="クルスクの戦い 南部 1943年7月5〜7日(4人用・大地図 v0・概略図)",
    description=(
        "城塞作戦の南の攻め。独第4装甲軍の第48装甲軍団・第2SS装甲軍団とケンプフ軍支隊が、ソ連第6・第7親衛軍の深い陣地帯を破り、"
        "オボヤンとプロホロフカへ向かう。ソ連は第1戦車軍と戦車軍団で第2陣地帯を支える。"
        "64×58kmのステップに両軍あわせて約80の連隊・旅団。両軍とも4つの指揮区分に分けてあり、4人までで遊べる。"
        "史実では独軍は3日で第2陣地帯まで食い込んだが、オボヤンには届かず、12日のプロホロフカの戦いに至った。"
    ),
    notes=(
        "4人用・大地図 v0(ユーザー判断)。プロホロフカの周りの4つの村のほかは、村・川・前線の位置が記憶の概略。部隊の位置・戦力・着いた時刻の多くは TODO(要裏取り)。"
        "国ごとの実数の編制表で代えた(陸軍の装甲師団の戦車連隊も SS の1943年の形、パンターは1944年の大隊の形で仮置き)。勝利条件・指揮ポイント・補給量は仮置き。根拠は docs/research/kursk-south-1943-07.md。"
        "作り直しは tools/scenarios/build_kursk_south_1943_07_05.py。"
    ),
    packs=PACKS,
    sides=[("de", "ドイツ軍", "de"), ("su", "ソ連軍", "su")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("de", 24), ("su", 24)]),
    # 夏の晴れと、午後の雷雨(TODO(要裏取り):日ごとの天候)
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.05), ("minHoursBetweenChanges", 4), ("improveChance", 0.6), ("allowed", ["clear", "overcast", "rain"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[
        # 独の集積所は出発線の後ろの町(地図の南の端に置いた最初の版は、戦車連隊が弾を撃ち尽くして端まで戻り、AI 同士でソ連の決定的勝利6)
        depot("de-tomarovka", "de", "tomarovka", 900, 300),
        depot("de-strelets", "de", "strelets", 900, 300),
        depot("de-belgorod", "de", "belgorod", 500, 150),
        depot("de-kempf", "de", "s_kempf", 700, 220),
        depot("de-52", "de", "w_lii", 300, 40),
        depot("su-oboyan", "su", "n_oboyan", 1200, 300),
        depot("su-psel", "su", "n_psel", 800, 200),
        depot("su-prokhorovka", "su", "e_prokhorovka", 900, 250),
        depot("su-korocha", "su", "e_korocha", 500, 120),
    ],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    extra_rules={"obstacles": MINES},
    outcome=(
        "de",
        "limited",
        "独軍は3日で第1陣地帯を破り、第2SS装甲軍団はヤコヴレヴォ・ポクロフカ・テテレヴィノの辺りまで、第48装甲軍団はペナ川まで食い込んだ。"
        "ケンプフ軍支隊はドネツ川の東で手間取り、オボヤンにもプロホロフカにも届かなかった。",
    ),
)
# 航空司令部(盤の外。docs/air-design.md)。機数はプロホロフカ(docs/research/prokhorovka-1943-07.md の航空司令部)と同じ仮置き。
# この地図は南部の攻勢正面のほぼ全体なので、回ってくる割合はプロホロフカ(1日の局地戦)より大きくした(仮置き)。
# 入れる前は AI 同士でソ連の決定的4・限定的2(docs/research/kursk-south-1943-07.md)
add_air_forces(
    scenario,
    [
        (
            "de-viii-fk", "de", "第8航空軍団", 80000,
            [("jg", "戦闘機(Bf 109)", "gen_air_fighter", 73), ("stg", "急降下爆撃機(Ju 87)", "gen_air_dive_bomber", 73), ("sg", "攻撃機(Hs 129 ほか)", "gen_air_attack", 72)],
            (0.5, 0.8),
            "機数はプロホロフカと同じ仮置き(12日・南部の654出撃から)。5日の第8航空軍団の出撃数・内訳・基地は TODO(要裏取り)。出典候補 Bergström『Kursk: The Air Battle July 1943』",
        ),
        (
            "su-2va", "su", "第2航空軍", 60000,
            [("iap", "戦闘機", "gen_air_fighter", 236), ("shap", "襲撃機(Il-2)", "gen_air_attack", 236)],
            (0.2, 0.4),
            "機数はプロホロフカと同じ仮置き(12日に使えた472機)。第17航空軍は入れていない。TODO(要裏取り)",
        ),
    ],
)
# 史実の指揮官(確かめた人だけ。tools/scenarios/historical_commanders.py)
__import__("historical_commanders").apply(scenario)
# 既定の編制表を国ごとの実数の編制表に(汎用は編成の選択へ。tools/scenarios/national_toes.py)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 独 {count(units, reinforcements, 'de')}・ソ {count(units, reinforcements, 'su')})")
