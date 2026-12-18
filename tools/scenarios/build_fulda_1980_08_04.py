#!/usr/bin/env python3
"""
架空の米ソ大戦 1980年:フルダ峡谷 8月4〜5日 のシナリオファイル(2人用 v0・概略図。架空の戦い)を作る。

    python3 tools/scenarios/build_fulda_1980_08_04.py

出力: data/scenarios/fulda-1980-08-04.json

ユーザー判断(2026-12):架空の米ソ大戦(docs/research/cold-war.md。核なし・指揮官はすべて架空)。CW5 の最初の作戦で、2人用(各陣営2つの指揮区分)。

想定:1980年の夏、ワルシャワ条約軍が西ドイツへ攻め込む。在独ソ連軍の第8親衛軍の先頭の自動車化狙撃兵師団が、ガイザから国道84号でラスドルフ・ヒュンフェルトを抜け、
フルダの道の分かれ(国道27号・アウトバーン7号・66号)へ向かう。フルダ峡谷を見張る米第11機甲騎兵連隊(騎兵大隊3つ)は、第5軍団の第3機甲師団・第8歩兵師団が
陣地へ着くまでソ連軍を遅らせる(援護部隊)。ソ連軍は空中強襲大隊をヘリコプターで米軍の後ろへ降ろし、Mi-24 と Su-17・MiG-27 で道を開く。
米軍は TOW を積んだ M113・M150・AH-1S と A-10 で戦車を止める。

史実の戦いではない。部隊の駐屯地と所属は資料で確かめた分だけ(docs/research/cold-war.md の2.7・10)、位置・戦力・到着の時刻・機数はみな仮置き。
地名の位置は記憶の緯度経度の概略、地形は概略(史実の地形ではない)。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Hourly, count, depot, enemy_loss, hold, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/fulda-1980-08-04.json"
SID = "fulda-1980-08-04"

PACKS = L(
    [
        ("rules", "cold-war"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "cw-us", "cw-su"]),
        ("toe", ["ww1-korea-generic", "cw-us", "cw-su"]),
    ]
)

# 34km × 30km(400m のセル 85 × 75)。真ん中はヒュンフェルトの南東
S = Sketch(origin=(50.655, 9.830), cols=85, rows=75, cell=400)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("fulda", ("フルダ(道の分かれ)", 50.553, 9.675)),
        ("petersberg", ("ペータースベルク(フルダの東の丘)", 50.562, 9.722)),
        ("huenfeld", ("ヒュンフェルト", 50.672, 9.766)),
        ("burghaun", ("ブルクハウン", 50.698, 9.727)),
        ("rasdorf", ("ラスドルフ", 50.718, 9.902)),
        ("alpha", ("監視所アルファ(国境)", 50.717, 9.948)),
        ("eiterfeld", ("アイターフェルト", 50.767, 9.800)),
        ("hilders", ("ヒルダース", 50.571, 9.999)),
        ("tann", ("タン", 50.643, 10.022)),
        ("milseburg", ("ミルゼブルク(レーンの山)", 50.545, 9.902)),
        ("hofbieber", ("ホーフビーバー", 50.587, 9.836)),
        ("geisa", ("ガイザ(東独)", 50.716, 9.985)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("H", "hill")
S.terrain("F", "forest")
S.terrain("T", "town")
S.terrain("R", "river")
# 南東はレーンの山地(森と高地。概略)、北東はラスドルフの北の丘、西はフルダ川の谷。フルダの盆地とヒュンフェルトの谷は開けている
S.rect(at(50.520, 9.860), at(50.600, 10.070), "H")
S.rect(at(50.535, 9.930), at(50.585, 10.010), "F")
S.mark(P["milseburg"], "F", 2)
S.rect(at(50.740, 9.840), at(50.790, 9.960), "H")
S.rect(at(50.755, 9.870), at(50.790, 9.930), "F")
S.rect(at(50.620, 9.600), at(50.700, 9.640), "F")
S.line([at(50.630, 9.850), at(50.660, 9.880), at(50.690, 9.860)], "F", 2)
# フルダ川(フルダから北へ)とハウネ川(ヒュンフェルトを北へ)。どちらも小さな川
S.line([at(50.520, 9.690), at(50.553, 9.668), at(50.620, 9.655), at(50.700, 9.665), at(50.790, 9.685)], "R", 0)
S.line([at(50.560, 9.790), at(50.620, 9.780), at(50.672, 9.758), at(50.720, 9.745), at(50.790, 9.760)], "R", 0)
S.mark(P["fulda"], "T", 3)
for k in ("petersberg", "huenfeld", "burghaun", "rasdorf", "eiterfeld", "hilders", "tann", "hofbieber", "geisa"):
    S.mark(P[k], "T", 1 if k in ("huenfeld",) else 0)
S.fill_terrain(seed=1980080401, hill=0.06, forest=0.10, scale_m=2500, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "e_edge": S.snap((S.width, P["geisa"][1])),
    "ne_edge": S.snap((S.width, S.height - 2000)),
    "se_edge": S.snap((S.width, P["tann"][1])),
    "s_edge": S.snap((P["milseburg"][0] - 4000, 0)),
    "sw_edge": S.snap((0, P["fulda"][1] - 3000)),
    "w_edge": S.snap((0, P["burghaun"][1])),
    "n_edge": S.snap((P["eiterfeld"][0] - 6000, S.height)),
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    # 国道84号(ガイザ〜ラスドルフ〜ヒュンフェルト)と国道27号(フルダ〜ヒュンフェルト〜北)
    ("e_edge", "geisa"), ("geisa", "alpha"), ("alpha", "rasdorf"), ("rasdorf", "huenfeld"), ("huenfeld", "burghaun"), ("burghaun", "n_edge"),
    ("huenfeld", "petersberg"), ("petersberg", "fulda"), ("fulda", "sw_edge"), ("burghaun", "w_edge"), ("fulda", "s_edge"),
    ("rasdorf", "eiterfeld"), ("eiterfeld", "ne_edge"), ("eiterfeld", "burghaun"),
    ("se_edge", "tann"), ("tann", "hilders"), ("hilders", "hofbieber"), ("hofbieber", "petersberg"), ("tann", "rasdorf"), ("hofbieber", "huenfeld"),
    ("milseburg", "hofbieber"), ("milseburg", "hilders"),
]:
    S.road(a, b)

# 時間:4日 04:00〜5日 19:00 を1時間ごと(40ターン)。夜(21時〜4時)は暗い時間
D = Hourly("1980-08-04", 4, 40)
DARK = D.dark([((1, 21), (2, 4))])

US = [
    # ======== 第11機甲騎兵連隊(援護部隊)。第1騎兵大隊=フルダ、第2=バート・ヘルスフェルト、第3=バート・キッシンゲン(駐屯地は調査メモの10)。国境の前に並ぶ ========
    unit("us-11-1", "us", "us80-acr-sqn", at(50.705, 9.885), 90, name="第11機甲騎兵連隊 第1騎兵大隊(ラスドルフの前)", training="veteran", entrenchment=1, strength=0.85),
    unit("us-11-2", "us", "us80-acr-sqn", at(50.760, 9.850), 100, name="第11機甲騎兵連隊 第2騎兵大隊(アイターフェルトの丘)", training="regular", entrenchment=1, strength=0.85),
    unit("us-11-3", "us", "us80-acr-sqn", at(50.630, 9.975), 80, name="第11機甲騎兵連隊 第3騎兵大隊(タンとレーン)", training="regular", entrenchment=1, strength=0.85),
    unit("us-11-fa", "us", "us80-fa-bn-m109", at(50.660, 9.800), 90, name="第5軍団砲兵の野砲兵大隊(援護部隊を支える。TODO(要裏取り))", training="regular"),
    unit("us-ada", "us", "us80-ada-bn", at(50.640, 9.740), 90, name="防空砲兵大隊(チャパラル・バルカン。TODO(要裏取り))", training="regular"),
    unit("us-hawk", "us", "uscw-hawk-bn", at(50.580, 9.640), 90, name="ホーク大隊(TODO(要裏取り))", training="regular"),
]
units = list(US)

SU = [
    # ======== 第39親衛自動車化狙撃兵師団(オールドルフ)の第1梯団。BMP の連隊と BTR の連隊が国道84号の両側から(連隊の番号・装備の割り当ては TODO(要裏取り)) ========
    # ソ連軍の連隊は自動車化狙撃兵大隊3・戦車大隊1・砲兵大隊1(2S1)・防空中隊(調査メモの2.6。数は TODO(要裏取り):FM 100-2-3 の4章)
]


def regiment(prefix, name, mr_toe, tank_toe, lat, lon, formation="column"):
    out = []
    for i, dl in enumerate([0.0, -0.012, 0.012]):
        out.append(unit(f"{prefix}-{i + 1}", "su", mr_toe, at(lat + dl, lon), 270, formation, name=f"{name} 第{i + 1}大隊", training="regular"))
    out.append(unit(f"{prefix}-tk", "su", tank_toe, at(lat - 0.006, lon + 0.008), 270, formation, name=f"{name}の戦車大隊", training="regular"))
    out.append(unit(f"{prefix}-art", "su", "su80-art-bn-2s1", at(lat + 0.006, lon + 0.012), 270, name=f"{name}の砲兵大隊(2S1)", training="regular"))
    out.append(unit(f"{prefix}-aa", "su", "su80-aa-bty", at(lat, lon + 0.010), 270, formation, name=f"{name}の防空中隊", training="regular"))
    return out


SU += regiment("su-a", "BMP の自動車化狙撃兵連隊", "su80-mr-bn-bmp", "su80-tank-bn-t64", 50.725, 10.045)
SU += regiment("su-b", "BTR の自動車化狙撃兵連隊(タンへ)", "su80-mr-bn-btr", "su80-tank-bn-t62", 50.655, 10.050)
SU += [
    unit("su-art-1", "su", "su80-art-bn-2s1", at(50.700, 10.065), 270, name="師団砲兵連隊の大隊(2S1)", training="regular"),
    unit("su-art-2", "su", "su80-art-bn-2s3", at(50.690, 10.066), 270, name="師団砲兵連隊の大隊(2S3)", training="regular"),
    unit("su-art-3", "su", "su80-art-bn-2s3", at(50.680, 10.066), 270, name="軍の砲兵旅団の大隊(2S3。TODO(要裏取り))", training="regular"),
    unit("su-art-4", "su", "su80-art-bn-2s3", at(50.740, 10.066), 270, name="軍の砲兵旅団の大隊(2S3。TODO(要裏取り))", training="regular"),
    unit("su-atgm", "su", "su80-atgm-bty", at(50.705, 10.062), 270, "column", name="師団の対戦車大隊の誘導弾中隊(9P148)", training="regular"),
    unit("su-sam", "su", "su80-sam-regt-sa6", at(50.690, 10.060), 270, name="師団の高射誘導弾連隊(SA-6)", training="regular"),
    # 空中強襲大隊(在独ソ連軍の独立空中強襲旅団から。TODO(要裏取り):1980年の在独の空中強襲の部隊)。始めは国境の後ろで、空中機動で米軍の後ろへ
    unit("su-dshb", "su", "su80-dshb-bn", at(50.760, 10.060), 270, name="空中強襲大隊", training="veteran"),
]
units += SU

reinforcements = [
    # 米:ヴィルトフレッケンの第8歩兵師団の第68機甲連隊第1大隊(1979年から最初の増援。調査メモの2.7)は南から。第3機甲師団の旅団は南西(ゲルンハウゼン方面)から、第8歩兵師団の旅団は2日目に西から(時刻は仮置き)
    reinforcement("us-1-68", "us", "us80-tank-bn-m60a1", EDGES["s_edge"], 0, D.turn(1, 7), "第8歩兵師団 第68機甲連隊第1大隊(ヴィルトフレッケンから)", training="regular", strength=0.9),
    reinforcement("us-3ad-t1", "us", "us80-tank-bn-m60a3", EDGES["sw_edge"], 60, D.turn(1, 14), "第3機甲師団の旅団の戦車大隊(M60A3)", training="regular", strength=0.9),
    reinforcement("us-3ad-t2", "us", "us80-tank-bn-m60a3", EDGES["sw_edge"], 60, D.turn(1, 15), "第3機甲師団の旅団の戦車大隊(M60A3)", training="regular", strength=0.9),
    reinforcement("us-3ad-m", "us", "us80-mech-bn", EDGES["sw_edge"], 60, D.turn(1, 15), "第3機甲師団の旅団の機械化歩兵大隊", training="regular", strength=0.9),
    reinforcement("us-3ad-fa", "us", "us80-fa-bn-m109", EDGES["sw_edge"], 60, D.turn(1, 16), "第3機甲師団の砲兵の大隊(M109A1)", training="regular"),
    reinforcement("us-8id-t", "us", "us80-tank-bn-m60a1", EDGES["w_edge"], 90, D.turn(2, 6), "第8歩兵師団の旅団の戦車大隊(M60A1)", training="regular", strength=0.9),
    reinforcement("us-8id-m1", "us", "us80-mech-bn", EDGES["w_edge"], 90, D.turn(2, 6), "第8歩兵師団の旅団の機械化歩兵大隊", training="regular", strength=0.9),
    reinforcement("us-8id-fa", "us", "us80-fa-bn-m109", EDGES["w_edge"], 90, D.turn(2, 7), "第8歩兵師団の砲兵の大隊(M109A1)", training="regular"),
    # ソ:師団の戦車連隊(T-64A)は朝のうちに、第3の自動車化狙撃兵連隊は昼に、第57親衛自動車化狙撃兵師団の先頭の連隊は夕方に、第79親衛戦車師団の先頭の戦車連隊は2日目に(仮置き)
    reinforcement("su-tr-1", "su", "su80-tank-bn-t64", EDGES["e_edge"], 270, D.turn(1, 8), "師団の戦車連隊 第1大隊(T-64A)", training="regular"),
    reinforcement("su-tr-2", "su", "su80-tank-bn-t64", EDGES["e_edge"], 270, D.turn(1, 8), "師団の戦車連隊 第2大隊(T-64A)", training="regular"),
    reinforcement("su-tr-3", "su", "su80-tank-bn-t64", EDGES["ne_edge"], 270, D.turn(1, 9), "師団の戦車連隊 第3大隊(T-64A)", training="regular"),
    reinforcement("su-c-1", "su", "su80-mr-bn-btr", EDGES["se_edge"], 270, D.turn(1, 12), "第3の自動車化狙撃兵連隊 第1大隊", training="regular"),
    reinforcement("su-c-2", "su", "su80-mr-bn-btr", EDGES["se_edge"], 270, D.turn(1, 12), "第3の自動車化狙撃兵連隊 第2大隊", training="regular"),
    reinforcement("su-c-3", "su", "su80-mr-bn-btr", EDGES["se_edge"], 270, D.turn(1, 13), "第3の自動車化狙撃兵連隊 第3大隊", training="regular"),
    reinforcement("su-c-tk", "su", "su80-tank-bn-t62", EDGES["se_edge"], 270, D.turn(1, 13), "第3の自動車化狙撃兵連隊の戦車大隊(T-62)", training="regular"),
    reinforcement("su-c-art", "su", "su80-art-bn-2s1", EDGES["se_edge"], 270, D.turn(1, 13), "第3の自動車化狙撃兵連隊の砲兵大隊(2S1)", training="regular"),
    reinforcement("su-57-1", "su", "su80-mr-bn-bmp", EDGES["e_edge"], 270, D.turn(1, 17), "第57親衛自動車化狙撃兵師団の連隊 第1大隊(BMP)", training="regular"),
    reinforcement("su-57-2", "su", "su80-mr-bn-bmp", EDGES["e_edge"], 270, D.turn(1, 17), "第57親衛自動車化狙撃兵師団の連隊 第2大隊(BMP)", training="regular"),
    reinforcement("su-57-3", "su", "su80-mr-bn-bmp", EDGES["ne_edge"], 270, D.turn(1, 18), "第57親衛自動車化狙撃兵師団の連隊 第3大隊(BMP)", training="regular"),
    reinforcement("su-57-tk", "su", "su80-tank-bn-t64", EDGES["ne_edge"], 270, D.turn(1, 18), "第57親衛自動車化狙撃兵師団の連隊の戦車大隊(T-64A)", training="regular"),
    reinforcement("su-57b-1", "su", "su80-mr-bn-btr", EDGES["se_edge"], 270, D.turn(1, 20), "第57親衛自動車化狙撃兵師団の第2の連隊 第1大隊", training="regular"),
    reinforcement("su-57b-2", "su", "su80-mr-bn-btr", EDGES["se_edge"], 270, D.turn(1, 20), "第57親衛自動車化狙撃兵師団の第2の連隊 第2大隊", training="regular"),
    reinforcement("su-57b-3", "su", "su80-mr-bn-btr", EDGES["e_edge"], 270, D.turn(1, 21), "第57親衛自動車化狙撃兵師団の第2の連隊 第3大隊", training="regular"),
    reinforcement("su-57b-tk", "su", "su80-tank-bn-t62", EDGES["e_edge"], 270, D.turn(1, 21), "第57親衛自動車化狙撃兵師団の第2の連隊の戦車大隊(T-62)", training="regular"),
    reinforcement("su-79-1", "su", "su80-tank-bn-t64", EDGES["e_edge"], 270, D.turn(2, 4), "第79親衛戦車師団の戦車連隊 第1大隊(T-64A)", training="regular"),
    reinforcement("su-79-2", "su", "su80-tank-bn-t64", EDGES["e_edge"], 270, D.turn(2, 4), "第79親衛戦車師団の戦車連隊 第2大隊(T-64A)", training="regular"),
    reinforcement("su-79-3", "su", "su80-tank-bn-t64", EDGES["ne_edge"], 270, D.turn(2, 6), "第79親衛戦車師団の戦車連隊 第3大隊(T-64A)", training="regular"),
    reinforcement("su-79-4", "su", "su80-mr-bn-bmp", EDGES["ne_edge"], 270, D.turn(2, 6), "第79親衛戦車師団の自動車化狙撃兵大隊(BMP)", training="regular"),
]

objectives = [
    objective("fulda", "フルダ(道の分かれ)", P["fulda"], 4, "us", 900),
    objective("huenfeld", "ヒュンフェルト", P["huenfeld"], 3, "us", 700),
    objective("petersberg", "ペータースベルク", P["petersberg"], 1, "us", 600),
    objective("burghaun", "ブルクハウン", P["burghaun"], 1, "us", 600),
    objective("rasdorf", "ラスドルフ", P["rasdorf"], 1, "us", 600),
]
HOLDS = [hold(o["id"], o["weight"]) for o in objectives]
victory = L(
    [
        # ソ:フルダの道の分かれまで抜ければ決定的。援護部隊に2割の損害を与えれば限定的(援護部隊の役目は削られずに時間を稼ぐこと)
        ("su", side_victory(HOLDS + [enemy_loss(3, 0.2, "us-loss")], (9, ["hold:fulda", "hold:huenfeld"]), (3, ["us-loss"]), urgency=1.0)),
        # 米:フルダとヒュンフェルトを守れば限定的、守ってソ連軍の半分を削れば決定的(両方が限定的なら引き分け)
        ("us", side_victory(HOLDS + [enemy_loss(2, 0.5, "su-loss")], (10, ["hold:fulda", "hold:huenfeld", "su-loss"]), (7, ["hold:fulda", "hold:huenfeld"]))),
    ]
)

COMMANDS = [
    ("us-acr", "us", "第11機甲騎兵連隊(援護部隊)と軍団の砲兵・防空", ["us-11acr", "us-vc-art"]),
    ("us-div", "us", "増援の第3機甲師団・第8歩兵師団", ["us-3ad", "us-8id"]),
    ("su-1st", "su", "第39親衛自動車化狙撃兵師団の第1梯団(2つの連隊)と空中強襲大隊", ["su-reg-a", "su-reg-b", "su-dshb-f"]),
    ("su-2nd", "su", "師団の戦車連隊・第3の連隊・砲兵と第57・第79親衛師団の先頭", ["su-tank-regt", "su-reg-c", "su-div-art", "su-57", "su-79gtd"]),
]

FORMATIONS = [
    ("us-vc", "米第5軍団", "us", None, []),
    ("us-11acr", "第11機甲騎兵連隊", "us", "us-vc", ["us-11-1", "us-11-2", "us-11-3"]),
    ("us-vc-art", "第5軍団の砲兵・防空", "us", "us-vc", ["us-11-fa", "us-ada", "us-hawk"]),
    ("us-3ad", "第3機甲師団の旅団", "us", "us-vc", ["us-3ad-t1", "us-3ad-t2", "us-3ad-m", "us-3ad-fa"]),
    ("us-8id", "第8歩兵師団(機械化)", "us", "us-vc", ["us-1-68", "us-8id-t", "us-8id-m1", "us-8id-fa"]),
    ("su-8ga", "第8親衛軍", "su", None, []),
    ("su-39", "第39親衛自動車化狙撃兵師団", "su", "su-8ga", ["su-atgm", "su-sam"]),
    ("su-reg-a", "BMP の自動車化狙撃兵連隊", "su", "su-39", ["su-a-1", "su-a-2", "su-a-3", "su-a-tk", "su-a-art", "su-a-aa"]),
    ("su-reg-b", "BTR の自動車化狙撃兵連隊", "su", "su-39", ["su-b-1", "su-b-2", "su-b-3", "su-b-tk", "su-b-art", "su-b-aa"]),
    ("su-reg-c", "第3の自動車化狙撃兵連隊", "su", "su-39", ["su-c-1", "su-c-2", "su-c-3", "su-c-tk", "su-c-art"]),
    ("su-tank-regt", "師団の戦車連隊", "su", "su-39", ["su-tr-1", "su-tr-2", "su-tr-3"]),
    ("su-div-art", "師団砲兵連隊と軍の砲兵旅団", "su", "su-8ga", ["su-art-1", "su-art-2", "su-art-3", "su-art-4"]),
    ("su-dshb-f", "空中強襲大隊", "su", "su-8ga", ["su-dshb"]),
    ("su-57", "第57親衛自動車化狙撃兵師団の先頭の2つの連隊", "su", "su-8ga", ["su-57-1", "su-57-2", "su-57-3", "su-57-tk", "su-57b-1", "su-57b-2", "su-57b-3", "su-57b-tk"]),
    ("su-79gtd", "第79親衛戦車師団の先頭", "su", "su-8ga", ["su-79-1", "su-79-2", "su-79-3", "su-79-4"]),
]

scenario = write_scenario(
    OUT,
    sid=SID,
    name="架空の米ソ大戦 1980年:フルダ峡谷 8月4〜5日(2人用 v0・架空の戦い)",
    description=(
        "1980年の夏、もしワルシャワ条約軍が西ドイツへ攻め込んでいたら。第8親衛軍の先頭の自動車化狙撃兵師団が、国境のガイザからラスドルフ・ヒュンフェルトを抜け、"
        "フルダの道の分かれへ向かう。米第11機甲騎兵連隊は、第5軍団の師団が着くまでフルダ峡谷で時間を稼ぐ。"
        "TOW と対戦車誘導弾、AH-1S と Mi-24、A-10 と Su-17、ヘリコプターで降りる空中強襲大隊。核は使われない想定。"
        "34×30kmに両軍あわせて約50の大隊。各陣営2つの指揮区分で、1対1でも2人で1つの陣営を受け持っても遊べる。"
    ),
    notes=(
        "架空の戦い(ユーザー判断 2026-12、CW5)。指揮官はすべて架空。部隊の駐屯地・所属は資料で確かめた分だけ、位置・戦力・到着の時刻・機数・勝利条件・支援ポイントは仮置き。"
        "地名の位置・地形は概略で史実の地形ではない。根拠は docs/research/cold-war.md の10。作り直しは tools/scenarios/build_fulda_1980_08_04.py。"
    ),
    packs=PACKS,
    sides=[("us", "アメリカ軍", "us"), ("su", "ソ連軍", "su")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("us", 8), ("su", 12)]),
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.03), ("minHoursBetweenChanges", 6), ("improveChance", 0.6), ("allowed", ["clear", "overcast", "rain"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[depot("us-fulda", "us", "sw_edge", 800, 600, 400, 300), depot("su-geisa", "su", "e_edge", 900, 700, 450, 350)],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=("us", "limited", "架空の戦い"),
    extra_rules={"darkTurns": DARK, "supportPointsStart": L([("us", 4), ("su", 16)])},
)
# 架空の戦いなので史実の結末は書かない
scenario.pop("historicalOutcome", None)

# 航空司令部(盤の外。docs/air-design.md)。機種は冷戦のパック(build_cold_war.py)。基地までの距離・機数・回ってくる割合はみな仮置き TODO(要裏取り)
def sq(sid, name, toe, n, base):
    return L([("id", sid), ("name", name), ("toe", toe), ("base", base), ("aircraft", n)])


scenario["rules"]["airForces"] = [
    L(
        [
            ("id", "us-air"),
            ("side", "us"),
            ("name", "在欧米空軍と第11機甲騎兵連隊の航空騎兵"),
            ("bases", [L([("id", "air"), ("name", "西ドイツの飛行場"), ("distanceM", 180000)]), L([("id", "heli"), ("name", "前進の着陸場"), ("distanceM", 35000)])]),
            (
                "squadrons",
                [
                    sq("a10", "A-10A(前進作戦地から)", "us80-a10a", 18, "air"),
                    sq("f4", "F-4E", "us80-f4e", 18, "air"),
                    sq("f15", "F-15A", "us80-f15a", 12, "air"),
                    sq("rf4", "RF-4C", "us80-rf4c", 4, "air"),
                    sq("ah1", "航空騎兵の AH-1S", "us80-ah1s", 12, "heli"),
                ],
            ),
            ("allotment", L([("min", 0.3), ("max", 0.5)])),
            ("notes", "機数・基地・回ってくる割合は仮置き TODO(要裏取り)"),
        ]
    ),
    L(
        [
            ("id", "su-air"),
            ("side", "su"),
            ("name", "第16航空軍と第8親衛軍のヘリコプター連隊"),
            ("bases", [L([("id", "air"), ("name", "東ドイツの飛行場"), ("distanceM", 170000)]), L([("id", "heli"), ("name", "ヘリコプター連隊の基地"), ("distanceM", 90000)])]),
            (
                "squadrons",
                [
                    sq("su17", "Su-17M3", "su80-su17m3", 18, "air"),
                    sq("mig27", "MiG-27", "su80-mig27", 18, "air"),
                    sq("mig23", "MiG-23M", "su80-mig23m", 18, "air"),
                    sq("mig21r", "MiG-21R", "su80-mig21r", 4, "air"),
                    sq("mi24", "Mi-24D", "su80-mi24d", 16, "heli"),
                ],
            ),
            ("allotment", L([("min", 0.3), ("max", 0.5)])),
            ("notes", "機数・基地・回ってくる割合は仮置き TODO(要裏取り)"),
        ]
    ),
]
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 米 {count(scenario['units'], scenario['rules']['reinforcements'], 'us')}・ソ {count(scenario['units'], scenario['rules']['reinforcements'], 'su')})")
