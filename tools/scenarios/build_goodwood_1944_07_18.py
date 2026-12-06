#!/usr/bin/env python3
"""
グッドウッド作戦〜カーン 1944年7月18〜20日 のシナリオファイル(4人用・大地図 v0・概略図)を作る。

    python3 tools/scenarios/build_goodwood_1944_07_18.py

出力: data/scenarios/goodwood-1944-07-18.json

ユーザー判断(2026-11):バルジの戦い 北部と同じくらいの規模の4人用の大地図を、ほかの題材でも作る。
英第2軍の第8軍団(第11・近衛・第7機甲師団)がオルヌ川の東の橋頭堡から、重爆撃機の爆撃の後でブルゲビュの尾根へ突進する。
東は英第3歩兵師団(トロアルン)、西はカナダ第2軍団のアトランティック作戦(カーンの南のヴォーセル)。
独は第21装甲師団・第16空軍野戦師団・第503重戦車大隊、尾根の後ろのライプシュタンダルテ、カーンの南の第272歩兵師団で迎える。

根拠と残りの裏取りは docs/research/goodwood-1944-07.md。地名の位置は記憶の緯度経度の概略、川・海岸線・森も概略、
部隊の位置と時刻も確かめていない(TODO(要裏取り):出典候補 Ellis『Victory in the West』第1巻、Trew & Badsey『Battle for Caen』、
Daglish『Operation Goodwood』、Wikipedia『Operation Goodwood』『Operation Goodwood order of battle』、Stacey『The Victory Campaign』(アトランティック作戦))。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, hold, loss_ratio, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/goodwood-1944-07-18.json"

# 国ごとの実数の編制表(英 uk・独 de の1944年)
PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "de", "uk"]),
        ("toe", ["ww1-korea-generic", "de", "uk"]),
    ]
)

# 60km × 50km(400m のセル 150 × 125)。北は海岸
S = Sketch(origin=(49.150, -0.300), cols=150, rows=125, cell=400)

PLACES = L(
    [
        # ---- オルヌ川の東の橋頭堡(英の出発点) ----
        ("ranville", ("ランヴィル", 49.230, -0.257)),
        ("escoville", ("エスコヴィル", 49.210, -0.245)),
        ("benouville", ("ベヌーヴィル(ペガサス橋)", 49.242, -0.275)),
        # ---- 独の前の線(第16空軍野戦師団・第21装甲師団) ----
        ("colombelles", ("コロンベル", 49.200, -0.300)),
        ("cuverville", ("キュヴェルヴィル", 49.190, -0.265)),
        ("demouville", ("デムーヴィル", 49.180, -0.270)),
        ("giberville", ("ジベルヴィル", 49.180, -0.290)),
        ("sannerville", ("サンヌヴィル", 49.180, -0.230)),
        ("touffreville", ("トゥフルヴィル", 49.195, -0.215)),
        ("troarn", ("トロアルン", 49.183, -0.180)),
        ("emieville", ("エミエヴィル", 49.165, -0.200)),
        # ---- 平地と鉄道の土手 ----
        ("le_mesnil", ("ル・メニル・フレマンテル", 49.155, -0.280)),
        ("cagny", ("カニー", 49.150, -0.255)),
        ("grentheville", ("グランテヴィル", 49.145, -0.300)),
        ("frenouville", ("フレヌーヴィル", 49.140, -0.220)),
        ("vimont", ("ヴィモン", 49.140, -0.200)),
        # ---- ブルゲビュの尾根 ----
        ("soliers", ("ソリエ", 49.135, -0.290)),
        ("hubert_folie", ("ユベール・フォリ", 49.130, -0.320)),
        ("bras", ("ブラ", 49.135, -0.330)),
        ("bourguebus", ("ブルゲビュ", 49.122, -0.297)),
        ("four", ("フール", 49.125, -0.255)),
        ("la_hogue", ("ラ・オーグ", 49.115, -0.255)),
        ("tilly", ("ティイ・ラ・カンパーニュ", 49.110, -0.300)),
        ("verrieres", ("ヴェリエール", 49.100, -0.330)),
        # ---- カーンとオルヌ川の西 ----
        ("caen", ("カーン", 49.183, -0.370)),
        ("vaucelles", ("ヴォーセル(カーンの南)", 49.170, -0.355)),
        ("cormelles", ("コルメル", 49.155, -0.340)),
        ("ifs", ("イフ", 49.140, -0.355)),
        ("fleury", ("フルーリ・シュル・オルヌ", 49.150, -0.375)),
        ("st_andre", ("サン・タンドレ・シュル・オルヌ", 49.120, -0.385)),
    ]
)
P = {k: S.at(v[1], v[2]) for k, v in PLACES.items()}


def at(lat, lon):
    return S.at(lat, lon)


S.terrain("S", "sea")
S.terrain("T", "town")
S.terrain("F", "forest")
S.terrain("H", "hill")
S.terrain("R", "large_river")
S.terrain("~", "river")

# 海(海岸線の概略:ウイストルアムの辺り 49.285 より北)
coast = [(-0.71, 49.335), (-0.45, 49.330), (-0.25, 49.288), (-0.15, 49.290), (0.11, 49.310)]
for c in range(S.cols):
    x = c * S.cell + S.cell // 2
    lon = S.origin[1] + (x - S.width / 2) / S.m_per_deg_lon
    for (l0, a0), (l1, a1) in zip(coast, coast[1:]):
        if l0 <= lon <= l1:
            lat_c = a0 + (a1 - a0) * (lon - l0) / (l1 - l0)
            break
    S.rect(at(lat_c, lon - 0.003), at(49.400, lon + 0.003), "S")
# 森(概略):バヴァンの森(トロアルンの北)
S.rect(at(49.200, -0.200), at(49.250, -0.140), "F")
# 尾根(概略):ブルゲビュの尾根(ソリエ〜ブルゲビュ〜ラ・オーグ)、ヴェリエールの尾根
S.rect(at(49.112, -0.335), at(49.130, -0.245), "H")
S.rect(at(49.090, -0.345), at(49.105, -0.310), "H")
# 川:オルヌ川(とカーン運河)は大河、橋はカーン・ベヌーヴィル。ディーヴ川(東)・レーズ川(南西)は渡れる川
S.line([at(48.930, -0.420), at(49.050, -0.400), at(49.120, -0.392), at(49.165, -0.375), at(49.180, -0.355), at(49.200, -0.320), at(49.240, -0.270), at(49.285, -0.250)], "R")
S.line([at(48.930, -0.100), at(49.100, -0.110), at(49.200, -0.100), at(49.290, -0.090)], "~")
S.line([at(48.930, -0.330), at(49.000, -0.360), at(49.060, -0.390)], "~")

for k in P:
    S.mark(P[k], "T", 2 if k == "caen" else 0)

S.fill_terrain(seed=1944071801, hill=0.04, forest=0.06, scale_m=2000, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "n_ouistreham": S.snap((at(49.280, -0.300)[0], at(49.280, -0.300)[1])),  # 上陸海岸の後ろ(英の補給)
    "w_carpiquet": S.snap((0, P["caen"][1])),  # 西:カルピケ(カナダの後ろ)
    "s_falaise": S.snap((P["verrieres"][0] + 2000, 0)),  # 南:ファレーズへの道(独の後ろ)
    "e_lisieux": S.snap((S.width, P["vimont"][1])),  # 東:リジューへの道(独の増援)
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("n_ouistreham", "benouville"), ("benouville", "ranville"), ("ranville", "escoville"), ("escoville", "cuverville"), ("escoville", "touffreville"),
    ("touffreville", "troarn"), ("touffreville", "sannerville"), ("sannerville", "troarn"), ("sannerville", "emieville"), ("emieville", "cagny"),
    ("cuverville", "demouville"), ("demouville", "giberville"), ("giberville", "colombelles"), ("colombelles", "caen"), ("demouville", "le_mesnil"),
    ("le_mesnil", "cagny"), ("le_mesnil", "grentheville"), ("grentheville", "soliers"), ("cagny", "frenouville"), ("frenouville", "vimont"),
    ("vimont", "e_lisieux"), ("troarn", "e_lisieux"), ("cagny", "four"), ("four", "la_hogue"), ("soliers", "bourguebus"), ("soliers", "four"),
    ("bourguebus", "tilly"), ("bourguebus", "hubert_folie"), ("hubert_folie", "bras"), ("bras", "ifs"), ("tilly", "verrieres"), ("la_hogue", "s_falaise"),
    ("verrieres", "s_falaise"), ("caen", "vaucelles"), ("vaucelles", "cormelles"), ("cormelles", "grentheville"), ("cormelles", "ifs"),
    ("vaucelles", "fleury"), ("fleury", "st_andre"), ("ifs", "verrieres"), ("caen", "w_carpiquet"), ("giberville", "cormelles"),
]:
    S.road(a, b)

# 時間:18日 05:00(爆撃の始め)〜20日 21:00。昼は 05:00〜21:00 の16ターン、夜は8時間を1ターン。20日の午後の雷雨で作戦は止まった
D = Days("1944-07-18", 5, 5, 21, 3)

# 英・カナダの歩兵旅団は6週間の戦いで消耗していた(戦力0.75。仮置き。満員では AI 同士で英加の決定的が続き、耐久の合計が独の2倍だった)
units = [
    # ======== 英 第11機甲師団(先頭。橋頭堡のエスコヴィルの辺り) ========
    # 第11機甲師団・近衛機甲師団・カナダ第2機甲旅団はシャーマン(V とファイアフライ)。クロムウェルは第7機甲師団だけ
    unit("br-11ad-3rtr", "br", "uk-armd-regt-sherman-1944", at(49.215, -0.255), 180, training="regular", name="第3王立戦車連隊"),
    unit("br-11ad-2ff", "br", "uk-armd-regt-sherman-1944", at(49.218, -0.265), 180, training="regular", name="ファイフ・アンド・フォーファー・ヨーマンリー"),
    unit("br-11ad-23h", "br", "uk-armd-regt-sherman-1944", at(49.225, -0.250), 180, training="regular", name="第23軽騎兵連隊"),
    unit("br-11ad-8rb", "br", "uk-inf-bn-1944", at(49.222, -0.258), 180, training="regular", name="第8ライフル旅団大隊(自動車化)"),
    unit("br-11ad-159", "br", "uk-inf-bde-1944", at(49.228, -0.265), 180, training="regular", strength=0.75, name="第159歩兵旅団"),
    unit("br-11ad-arty", "br", "uk-field-regt-sexton", at(49.235, -0.262), 180, name="第11機甲師団砲兵"),
    # 師団直轄の機甲捜索連隊(クロムウェル)と対戦車連隊(docs/research/oob-audit-2026-12.md の B。確かさ高)。位置は未確認で、師団の後ろに暫定配置(TODO(要裏取り))
    unit("br-11ad-2ny", "br", "uk-armd-regt-1944", at(49.230, -0.248), 180, training="regular", name="第2ノーサンプトンシャー・ヨーマンリー(機甲捜索)"),
    unit("br-11ad-at", "br", "uk-atk-regt-1944", at(49.238, -0.255), 180, training="regular", name="第11機甲師団 対戦車連隊"),
    # ======== 英 近衛機甲師団(第11機甲師団の後ろ。ベヌーヴィルの橋を渡る) ========
    unit("br-gds-gren", "br", "uk-armd-regt-sherman-1944", at(49.245, -0.262), 180, "column", training="green", name="第2(機甲)擲弾兵近衛大隊"),
    unit("br-gds-cold", "br", "uk-armd-regt-sherman-1944", at(49.250, -0.270), 180, "column", training="green", name="第1(機甲)コールドストリーム近衛大隊"),
    unit("br-gds-irish", "br", "uk-armd-regt-sherman-1944", at(49.252, -0.280), 180, "column", training="green", name="第2(機甲)アイリッシュ近衛大隊"),
    unit("br-gds-32", "br", "uk-inf-bde-1944", at(49.258, -0.290), 180, "column", training="regular", strength=0.75, name="第32近衛旅団"),
    unit("br-gds-arty", "br", "uk-field-regt-25pdr", at(49.255, -0.300), 180, name="近衛機甲師団砲兵"),
    unit("br-gds-2wg", "br", "uk-armd-regt-1944", at(49.262, -0.285), 180, "column", training="green", name="第2(機甲捜索)ウェルシュ近衛大隊"),
    unit("br-gds-at", "br", "uk-atk-regt-1944", at(49.262, -0.298), 180, "column", training="regular", name="近衛機甲師団 対戦車連隊"),
    # ======== 英 第3歩兵師団(東の側面、トロアルンへ)と第51ハイランド師団 ========
    unit("br-3id-8", "br", "uk-inf-bde-1944", at(49.205, -0.230), 150, training="veteran", strength=0.75, name="第8歩兵旅団"),
    unit("br-3id-9", "br", "uk-inf-bde-1944", at(49.215, -0.215), 150, training="veteran", strength=0.75, name="第9歩兵旅団"),
    unit("br-3id-185", "br", "uk-inf-bde-1944", at(49.225, -0.230), 150, training="veteran", strength=0.75, name="第185歩兵旅団"),
    unit("br-51-153", "br", "uk-inf-bde-1944", at(49.220, -0.200), 120, training="veteran", strength=0.75, name="第51ハイランド師団 第153旅団"),
    unit("br-3id-arty", "br", "uk-field-regt-25pdr", at(49.232, -0.240), 150, name="第3歩兵師団砲兵"),
    unit("br-viii-arty", "br", "uk-field-regt-25pdr", at(49.245, -0.290), 180, name="第8軍団砲兵(中砲兵の代わり)"),
    # ======== カナダ第2軍団(アトランティック作戦:コロンベル・ヴォーセル) ========
    unit("br-3cdn-8", "br", "uk-inf-bde-1944", at(49.215, -0.315), 170, training="veteran", strength=0.75, name="カナダ第3歩兵師団 第8旅団"),
    unit("br-3cdn-9", "br", "uk-inf-bde-1944", at(49.205, -0.335), 170, training="veteran", strength=0.75, name="カナダ第3歩兵師団 第9旅団"),
    unit("br-2cdn-4", "br", "uk-inf-bde-1944", at(49.192, -0.385), 160, training="green", strength=0.75, name="カナダ第2歩兵師団 第4旅団"),
    unit("br-2cdn-5", "br", "uk-inf-bde-1944", at(49.190, -0.370), 160, training="green", strength=0.75, name="カナダ第2歩兵師団 第5旅団"),
    unit("br-2cdn-6", "br", "uk-inf-bde-1944", at(49.195, -0.395), 160, training="green", strength=0.75, name="カナダ第2歩兵師団 第6旅団"),
    unit("br-2cab", "br", "uk-armd-regt-sherman-1944", at(49.200, -0.380), 160, training="regular", name="カナダ第2機甲旅団(連隊)"),
    unit("br-cdn-arty", "br", "uk-field-regt-25pdr", at(49.205, -0.400), 160, name="カナダ第2軍団砲兵"),
]

DE = [
    # ======== 独 第21装甲師団と第503重戦車大隊(爆撃の帯の中。戦力と士気を下げた。仮置き。最初は第21装甲師団の連隊も0.6〜0.7・士気0.6にしたが、AI 同士で英の決定的3・引き分け3と一方的だった) ========
    unit("de-21-125", "de", "de-pzgr-regt-1944", at(49.172, -0.240), 0, training="veteran", strength=0.85, morale=0.8, name="第125装甲擲弾兵連隊(ルック)"),
    unit("de-21-192", "de", "de-pzgr-regt-1944", at(49.185, -0.285), 20, training="regular", strength=0.85, morale=0.8, name="第192装甲擲弾兵連隊"),
    unit("de-21-pz22", "de", "de-pz4-abt-1944", at(49.160, -0.225), 330, training="regular", strength=0.85, morale=0.8, name="第22戦車連隊(IV号)"),
    unit("de-503", "de", "de-tiger-abt-1943", at(49.168, -0.210), 330, training="veteran", strength=0.6, morale=0.4, name="第503重戦車大隊(ティーガー。マヌヴィルで爆撃を受けた)"),
    unit("de-21-stug200", "de", "de-stug-brigade-1944", at(49.165, -0.275), 0, training="veteran", name="第200突撃砲大隊(ベッカー)"),
    unit("de-21-arty", "de", "de-art-abt-lefh18", at(49.150, -0.240), 0, name="第21装甲師団砲兵"),
    # ======== 独 第86軍団:第16空軍野戦師団(爆撃でほぼ崩れた)・第346歩兵師団(トロアルンの東)・カニーの高射砲 ========
    unit("de-16lfd-a", "de", "de-gr-1944", at(49.198, -0.285), 20, training="green", strength=0.5, morale=0.3, name="第16空軍野戦師団(コロンベル〜キュヴェルヴィル)"),
    unit("de-16lfd-b", "de", "de-gr-1944", at(49.190, -0.255), 20, training="green", strength=0.5, morale=0.3, name="第16空軍野戦師団(デムーヴィル〜サンヌヴィル)"),
    unit("de-346-a", "de", "de-gr-1944", at(49.195, -0.190), 300, training="regular", name="第346歩兵師団(トロアルン)"),
    unit("de-346-b", "de", "de-gr-1944", at(49.215, -0.170), 270, training="regular", name="第346歩兵師団(バヴァンの森)"),
    unit("de-cagny-flak", "de", "de-flak88-bty-1940", at(49.152, -0.258), 0, training="regular", name="カニーの 8.8cm 高射砲"),
    unit("de-86-arty", "de", "de-art-abt-sfh18", at(49.140, -0.180), 300, name="第86軍団砲兵"),
    # ======== 独 第1SS装甲師団ライプシュタンダルテ(ブルゲビュの尾根の後ろ) ========
    unit("de-lah-pz", "de", "de-pz-regt-1944", at(49.105, -0.280), 0, training="veteran", name="第1SS戦車連隊"),
    unit("de-lah-pzg1", "de", "de-pzgr-regt-1944", at(49.115, -0.300), 0, training="veteran", name="第1SS装甲擲弾兵連隊"),
    unit("de-lah-pzg2", "de", "de-pzgr-regt-1944", at(49.105, -0.320), 0, training="veteran", name="第2SS装甲擲弾兵連隊"),
    unit("de-lah-arty", "de", "de-art-abt-lefh18", at(49.090, -0.300), 0, name="第1SS砲兵連隊"),
    unit("de-lah-stug", "de", "de-stug-brigade-1944", at(49.112, -0.270), 0, training="veteran", name="第1SS突撃砲大隊"),
    unit("de-ridge-flak", "de", "de-flak88-bty-1940", at(49.125, -0.300), 0, training="regular", name="ブルゲビュの尾根の高射砲(第3高射砲軍団)"),
    # ======== 独 第272歩兵師団(カーンの南、ヴォーセル〜イフ)と第1SS装甲軍団の砲兵 ========
    unit("de-272-a", "de", "de-gr-1944", at(49.168, -0.345), 0, training="regular", name="第272歩兵師団(ヴォーセル)"),
    unit("de-272-b", "de", "de-gr-1944", at(49.150, -0.360), 0, training="regular", name="第272歩兵師団(フルーリ)"),
    unit("de-272-c", "de", "de-gr-1944", at(49.138, -0.340), 0, training="regular", name="第272歩兵師団(イフ)"),
    unit("de-1ssk-arty", "de", "de-art-abt-sfh18", at(49.110, -0.360), 0, name="第1SS装甲軍団砲兵"),
]
for u in DE:
    # 前もって築いた陣地(爆撃の帯の外。数は仮置き)
    if u["id"] in ("de-272-a", "de-272-b", "de-272-c", "de-346-a", "de-346-b", "de-cagny-flak", "de-ridge-flak", "de-lah-pzg1", "de-lah-pzg2"):
        u["entrenchment"] = 3
    elif u["id"] in ("de-21-125", "de-21-192", "de-21-stug200", "de-lah-pz", "de-21-pz22"):
        u["entrenchment"] = 2
units += DE

reinforcements = [
    # 英 第7機甲師団:橋の渋滞で18日の午後から(TODO(要裏取り):時刻)
    reinforcement("br-7ad-5rtr", "br", "uk-armd-regt-1944", EDGES["n_ouistreham"], 180, D.turn(1, 12), "第5王立戦車連隊", training="veteran"),
    reinforcement("br-7ad-4cly", "br", "uk-armd-regt-1944", EDGES["n_ouistreham"], 180, D.turn(1, 14), "第4ロンドン・ヨーマンリー", training="veteran"),
    reinforcement("br-7ad-1rtr", "br", "uk-armd-regt-1944", EDGES["n_ouistreham"], 180, D.turn(1, 16), "第1王立戦車連隊", training="veteran"),
    reinforcement("br-7ad-131", "br", "uk-inf-bde-1944", EDGES["n_ouistreham"], 180, D.turn(2, 6), "第131歩兵旅団", training="veteran"),
    reinforcement("br-7ad-arty", "br", "uk-field-regt-25pdr", EDGES["n_ouistreham"], 180, D.turn(2, 7), "第7機甲師団砲兵"),
    reinforcement("br-7ad-8h", "br", "uk-armd-regt-1944", EDGES["n_ouistreham"], 180, D.turn(1, 17), "第8軽騎兵連隊(機甲捜索)", training="veteran"),
    reinforcement("br-7ad-at", "br", "uk-atk-regt-1944", EDGES["n_ouistreham"], 180, D.turn(2, 7), "第7機甲師団 対戦車連隊", training="veteran"),
    # 独 第12SS装甲師団の戦闘団(ヴァルトミュラー)・第2SS装甲軍団の戦車:18日の夜から東・南から(TODO(要裏取り))
    # (最初は19日の朝から・戦力0.5〜0.6にしたが、AI 同士で英加に寄りすぎたので早く・強くした。仮置き)
    reinforcement("de-12ss-kg", "de", "de-pzgr-regt-1944", EDGES["e_lisieux"], 270, D.turn(1, 17), "第12SS装甲師団の戦闘団", training="veteran", strength=0.8),
    reinforcement("de-12ss-pz", "de", "de-panther-abt-1944", EDGES["e_lisieux"], 270, D.turn(1, 18), "第12SS戦車連隊の一部", training="veteran", strength=0.7),
    reinforcement("de-2ss-pz", "de", "de-pz-regt-1944", EDGES["s_falaise"], 0, D.turn(2, 6), "第2SS装甲軍団の戦車(第9・第10SS の一部)", training="veteran", strength=0.7),
]

objectives = [
    objective("cagny", "カニー", P["cagny"], 2, "de", 700),
    objective("bourguebus", "ブルゲビュの尾根", P["bourguebus"], 3, "de", 900),
    objective("la_hogue", "ラ・オーグ", P["la_hogue"], 1, "de"),
    objective("verrieres", "ヴェリエールの尾根", P["verrieres"], 2, "de", 800),
    objective("troarn", "トロアルン", P["troarn"], 1, "de"),
    objective("vaucelles", "ヴォーセル(カーンの南半分)", P["vaucelles"], 2, "de", 900),
    objective("colombelles", "コロンベル", P["colombelles"], 1, "de"),
]
victory = L(
    [
        (
            "br",
            side_victory(
                [hold("cagny", 2), hold("bourguebus", 3), hold("la_hogue", 1), hold("verrieres", 2), hold("troarn", 1), hold("vaucelles", 2), hold("colombelles", 1), enemy_loss(2, 0.3)],
                # 段階は4人で遊ぶ釣り合いのため(AI 同士の結果は docs/research/goodwood-1944-07.md)。
                # 史実の形(英がカニー・ヴォーセル・トロアルンの手前まで、独が尾根を守る)は英の8点で、独の限定的になる
                (13, ["hold:bourguebus", "hold:vaucelles", "hold:verrieres"]),
                (9, ["hold:vaucelles", "hold:cagny"]),
                urgency=1.0,
            ),
        ),
        (
            "de",
            side_victory(
                [hold("cagny", 1), hold("bourguebus", 3), hold("la_hogue", 1), hold("verrieres", 2), hold("troarn", 1), hold("vaucelles", 2), loss_ratio(3)],
                (10, ["hold:bourguebus", "hold:verrieres", "hold:vaucelles"]),
                (6, ["hold:bourguebus"]),
            ),
        ),
    ]
)

COMMANDS = [
    ("br-11ad", "br", "第11機甲師団と第8軍団砲兵(先頭)", ["br-11ad", "br-viii"]),
    ("br-gds", "br", "近衛機甲師団と第7機甲師団", ["br-gds", "br-7ad"]),
    ("br-3id", "br", "第3歩兵師団と第51ハイランド師団の旅団(東の側面)", ["br-3id"]),
    ("br-cdn", "br", "カナダ第2軍団(アトランティック作戦)", ["br-cdn"]),
    ("de-21pz", "de", "第21装甲師団と第503重戦車大隊", ["de-21pzd"]),
    ("de-86k", "de", "第86軍団(第16空軍野戦・第346歩兵師団・高射砲)", ["de-86k"]),
    ("de-lah", "de", "ライプシュタンダルテと増援の SS", ["de-lah", "de-ss-res"]),
    ("de-272", "de", "第272歩兵師団と第1SS装甲軍団砲兵(カーンの南)", ["de-272id"]),
]

FORMATIONS = [
    ("br-2a", "英第2軍", "br", None, []),
    ("br-viii", "第8軍団", "br", "br-2a", ["br-viii-arty"]),
    ("br-11ad", "第11機甲師団", "br", "br-viii", ["br-11ad-3rtr", "br-11ad-2ff", "br-11ad-23h", "br-11ad-8rb", "br-11ad-159", "br-11ad-arty", "br-11ad-2ny", "br-11ad-at"]),
    ("br-gds", "近衛機甲師団", "br", "br-viii", ["br-gds-gren", "br-gds-cold", "br-gds-irish", "br-gds-32", "br-gds-arty", "br-gds-2wg", "br-gds-at"]),
    ("br-7ad", "第7機甲師団", "br", "br-viii", ["br-7ad-5rtr", "br-7ad-4cly", "br-7ad-1rtr", "br-7ad-131", "br-7ad-arty", "br-7ad-8h", "br-7ad-at"]),
    ("br-3id", "第1軍団(第3歩兵師団・第51ハイランド師団)", "br", "br-2a", ["br-3id-8", "br-3id-9", "br-3id-185", "br-51-153", "br-3id-arty"]),
    ("br-cdn", "カナダ第2軍団", "br", "br-2a", ["br-3cdn-8", "br-3cdn-9", "br-2cdn-4", "br-2cdn-5", "br-2cdn-6", "br-2cab", "br-cdn-arty"]),
    ("de-pgw", "西方装甲集団", "de", None, []),
    ("de-1ssk", "第1SS装甲軍団", "de", "de-pgw", []),
    ("de-21pzd", "第21装甲師団", "de", "de-1ssk", ["de-21-125", "de-21-192", "de-21-pz22", "de-503", "de-21-stug200", "de-21-arty"]),
    ("de-lah", "第1SS装甲師団", "de", "de-1ssk", ["de-lah-pz", "de-lah-pzg1", "de-lah-pzg2", "de-lah-arty", "de-lah-stug", "de-ridge-flak"]),
    ("de-272id", "第272歩兵師団", "de", "de-1ssk", ["de-272-a", "de-272-b", "de-272-c", "de-1ssk-arty"]),
    ("de-86k", "第86軍団", "de", "de-pgw", ["de-16lfd-a", "de-16lfd-b", "de-346-a", "de-346-b", "de-cagny-flak", "de-86-arty"]),
    ("de-ss-res", "増援の SS", "de", "de-pgw", ["de-12ss-kg", "de-12ss-pz", "de-2ss-pz"]),
]

scenario = write_scenario(
    OUT,
    sid="goodwood-1944-07-18",
    name="グッドウッド作戦〜カーン 1944年7月18〜20日(4人用・大地図 v0・概略図)",
    description=(
        "ノルマンディー。重爆撃機の爆撃の後、英第8軍団の3個機甲師団がオルヌ川の東の橋頭堡からブルゲビュの尾根へ突進し、"
        "カナダ第2軍団はカーンの南半分(ヴォーセル)を取りにかかる。独は爆撃で崩れた前の線の後ろに、カニーの高射砲・第503重戦車大隊・"
        "尾根の後ろのライプシュタンダルテで縦深の守りを敷く。60×50kmに両軍あわせて約60の連隊・旅団。両軍とも4つの指揮区分に分けてあり、4人までで遊べる。"
        "史実では英はカニーまで出たが尾根の前で止められ、多くの戦車を失った。カナダ軍はヴォーセルを取った。20日の雷雨で作戦は止まった。"
    ),
    notes=(
        "4人用・大地図 v0(ユーザー判断)。地名の位置・川・海岸線・尾根は概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り)。"
        "爆撃は独の爆撃の帯の中の部隊の始めの戦力と士気で表した。勝利条件・指揮ポイント・補給量・航空は仮置き。"
        "根拠は docs/research/goodwood-1944-07.md。作り直しは tools/scenarios/build_goodwood_1944_07_18.py。"
    ),
    packs=PACKS,
    sides=[("br", "英・カナダ軍", "uk"), ("de", "ドイツ軍", "de")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("br", 24), ("de", 24)]),
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.04), ("minHoursBetweenChanges", 4), ("improveChance", 0.5), ("allowed", ["clear", "overcast", "rain"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[
        depot("br-ouistreham", "br", "n_ouistreham", 1500, 500),
        depot("br-ranville", "br", "ranville", 700, 250),
        depot("br-caen", "br", "caen", 700, 200),
        depot("de-falaise", "de", "s_falaise", 800, 200),
        depot("de-lisieux", "de", "e_lisieux", 500, 150),
    ],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "de",
        "limited",
        "英の機甲師団はカニー・グランテヴィルまで出たが、ブルゲビュの尾根の前で高射砲・ティーガー・ライプシュタンダルテに止められ、多くの戦車を失った。"
        "カナダ軍はヴォーセルを取り、カーンの全体が連合軍のものになった。20日の雷雨で作戦は止まった。",
    ),
)

# 航空司令部(盤の外。docs/air-design.md)。英第2戦術航空軍(タイフーンほか)。重爆撃機の爆撃は始めの戦力・士気で表したので入れない。
# 独の航空は少ない。機数はみな仮置き(TODO(要裏取り))
add_air_forces(
    scenario,
    [
        (
            "br-2taf", "br", "第2戦術航空軍", 60000,
            [("fb", "戦闘爆撃機(タイフーン ほか)", "gen_air_fighter_bomber", 120), ("ftr", "戦闘機(スピットファイア)", "gen_air_fighter", 80)],
            (0.2, 0.4),
            "機数は仮置き。TODO(要裏取り)",
        ),
        (
            "de-lf3", "de", "第3航空艦隊", 150000,
            [("jg", "戦闘機(Bf 109・Fw 190)", "gen_air_fighter", 40)],
            (0.1, 0.3),
            "機数は仮置き。TODO(要裏取り)",
        ),
    ],
)
# 史実の指揮官(確かめた人だけ。tools/scenarios/historical_commanders.py)
__import__("historical_commanders").apply(scenario)
# 既定の編制表を国ごとの実数の編制表に(汎用は編成の選択へ。tools/scenarios/national_toes.py)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 英加 {count(units, reinforcements, 'br')}・独 {count(units, reinforcements, 'de')})")
