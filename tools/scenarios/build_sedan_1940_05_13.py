#!/usr/bin/env python3
"""
セダン突破〜ストンヌ 1940年5月13〜15日 のシナリオファイル(4人用・大地図 v0・概略図)を作る。

    python3 tools/scenarios/build_sedan_1940_05_13.py

出力: data/scenarios/sedan-1940-05-13.json

ユーザー判断(2026-11):バルジの戦い 北部と同じくらいの規模の4人用の大地図を、ほかの題材でも作る。
グデーリアンの第19軍団(第1・第2・第10装甲師団とグロースドイッチュラント歩兵連隊)がセダンでマース川を渡り、
仏第2軍の第10軍団(第55・第71歩兵師団)を破る。仏は第21軍団の第3予備機甲師団(B1 bis)・第3自動車化歩兵師団をストンヌへ送る。

根拠と残りの裏取りは docs/research/sedan-1940-05.md。地名の位置は記憶の緯度経度の概略、川・森・高地も概略、
連隊ごとの戦闘序列も確かめていない(TODO(要裏取り):出典候補 Doughty『The Breaking Point: Sedan and the Fall of France, 1940』、
Frieser『The Blitzkrieg Legend』、Jackson『The Fall of France』、Wikipedia『Battle of Sedan (1940)』『Stonne』、cheminsdememoire.gouv.fr のストンヌの戦い)。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, exit_share, hold, loss_ratio, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/sedan-1940-05-13.json"

# 国ごとの実数の編制表(独 de・仏 fr。アニューと同じ)
PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "de", "fr"]),
        ("toe", ["ww1-korea-generic", "de", "fr"]),
    ]
)

# 60km × 56km(400m のセル 150 × 140)
S = Sketch(origin=(49.620, 4.900), cols=150, rows=140, cell=400)

PLACES = L(
    [
        # ---- マース川の北(独の出発点) ----
        ("bouillon", ("ブイヨン(ベルギー)", 49.795, 5.068)),
        ("givonne", ("ジヴォンヌ", 49.722, 4.990)),
        ("sedan", ("セダン", 49.702, 4.940)),
        ("floing", ("フロワン", 49.718, 4.925)),
        ("bazeilles", ("バゼイユ", 49.677, 4.977)),
        ("charleville", ("シャルルヴィル", 49.770, 4.720)),
        # ---- マース川の南(仏第55・第71歩兵師団) ----
        ("donchery", ("ドンシェリ", 49.697, 4.873)),
        ("wadelincourt", ("ワドランクール", 49.688, 4.945)),
        ("frenois", ("フレノワ(マルフェの高地)", 49.677, 4.925)),
        ("remilly", ("レミイ", 49.670, 4.995)),
        ("bulson", ("ビュルソン", 49.630, 4.930)),
        ("raucourt", ("ロークール", 49.610, 4.955)),
        ("maisoncelle", ("メゾンセル", 49.605, 4.910)),
        ("chemery", ("シェムリ", 49.600, 4.858)),
        ("omicourt", ("オミクール", 49.638, 4.832)),
        ("vendresse", ("ヴァンドレス", 49.608, 4.790)),
        ("poix_terron", ("ポワ・テロン", 49.648, 4.645)),
        ("mouzon", ("ムーゾン", 49.607, 5.077)),
        # ---- 南:ストンヌの高地とル・シェーヌ ----
        ("la_besace", ("ラ・ブザス", 49.565, 4.946)),
        ("stonne", ("ストンヌ", 49.548, 4.921)),
        ("mont_dieu", ("ル・モン・デュー", 49.553, 4.865)),
        ("tannay", ("タネ", 49.528, 4.835)),
        ("le_chesne", ("ル・シェーヌ", 49.518, 4.765)),
        ("beaumont", ("ボーモン・アン・アルゴンヌ", 49.570, 5.030)),
    ]
)
P = {k: S.at(v[1], v[2]) for k, v in PLACES.items()}


def at(lat, lon):
    return S.at(lat, lon)


S.terrain("T", "town")
S.terrain("F", "forest")
S.terrain("H", "hill")
S.terrain("~", "river")

# 森(概略):マース川の北のアルデンヌの森、ル・モン・デューの森、ストンヌの南の森
S.rect(at(49.745, 4.480), at(49.870, 5.320), "F")
S.rect(at(49.535, 4.850), at(49.575, 4.900), "F")
S.rect(at(49.490, 4.880), at(49.530, 4.990), "F")
# 高地(概略):マルフェの高地(フレノワの南)、ストンヌの高地
S.rect(at(49.650, 4.895), at(49.672, 4.965), "H")
S.rect(at(49.540, 4.905), at(49.560, 4.945), "H")
# 川(概略)。マース川は強行渡河を表さず、渡れる川として遅く渡る(TODO(要裏取り):流れ。仏は橋を落とした)
S.line(
    [at(49.400, 5.200), at(49.490, 5.190), at(49.607, 5.077), at(49.665, 4.995), at(49.690, 4.955), at(49.700, 4.935),
     at(49.716, 4.912), at(49.706, 4.886), at(49.697, 4.873), at(49.730, 4.790), at(49.770, 4.720), at(49.800, 4.600), at(49.820, 4.480)],
    "~",
)
# バール川とアルデンヌ運河:ル・シェーヌから北へ
S.line([at(49.400, 4.740), at(49.518, 4.765), at(49.560, 4.800), at(49.600, 4.840), at(49.650, 4.820), at(49.690, 4.800), at(49.715, 4.800)], "~")

for k in P:
    S.mark(P[k], "T", 1 if k in ("sedan", "charleville") else 0)

S.fill_terrain(seed=1940051301, hill=0.08, forest=0.10, scale_m=2500, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "n_bouillon": S.snap((P["bouillon"][0], S.height)),  # 第19軍団の後ろ(ブイヨンの北)
    "n_charleville": S.snap((P["charleville"][0], S.height)),  # シャルルヴィルの北
    "w_rethel": S.snap((0, P["poix_terron"][1] - 4000)),  # 西(レテル・海峡の方角。グデーリアンは16日から西へ)
    "s_vouziers": S.snap((P["le_chesne"][0] - 2000, 0)),  # 南西(ヴージエ。仏第21軍団の後ろ)
    "s_stenay": S.snap((P["beaumont"][0] + 6000, 0)),  # 南東(ステネ)
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("n_bouillon", "bouillon"), ("bouillon", "givonne"), ("givonne", "sedan"), ("givonne", "bazeilles"), ("sedan", "floing"), ("sedan", "bazeilles"),
    ("n_charleville", "charleville"), ("charleville", "floing"), ("charleville", "poix_terron"),
    # マース川を渡る道(橋は落ちていた)
    ("floing", "donchery"), ("sedan", "wadelincourt"), ("bazeilles", "remilly"),
    ("donchery", "frenois"), ("wadelincourt", "frenois"), ("frenois", "bulson"), ("wadelincourt", "remilly"), ("remilly", "raucourt"),
    ("bulson", "maisoncelle"), ("maisoncelle", "chemery"), ("bulson", "raucourt"), ("raucourt", "la_besace"), ("bulson", "la_besace"),
    ("donchery", "omicourt"), ("omicourt", "chemery"), ("omicourt", "vendresse"), ("chemery", "vendresse"), ("vendresse", "poix_terron"),
    ("poix_terron", "w_rethel"), ("vendresse", "le_chesne"),
    ("chemery", "mont_dieu"), ("mont_dieu", "tannay"), ("la_besace", "stonne"), ("stonne", "tannay"), ("tannay", "le_chesne"), ("le_chesne", "s_vouziers"),
    ("stonne", "beaumont"), ("beaumont", "mouzon"), ("mouzon", "remilly"), ("beaumont", "s_stenay"), ("la_besace", "beaumont"),
]:
    S.road(a, b)

# 時間:13日 07:00〜15日 21:00。昼は 05:00〜21:00 の16ターン、夜は8時間を1ターン。強行渡河は13日の 16:00(表していない。独の AI は始めから攻める)
D = Days("1940-05-13", 7, 5, 21, 3)

units = [
    # ======== 独 第1装甲師団(セダン・グレール):TODO(要裏取り)連隊ごとの位置・戦力 ========
    # 戦車連隊は2個大隊(de-pz-regt-1940。前は大隊1つで表していて戦車が半分だった。docs/research/oob-audit-2026-12.md の B)
    unit("de-1pz-pz1", "de", "de-pz-regt-1940", at(49.735, 4.955), 180, "column", training="regular", name="第1戦車連隊"),
    unit("de-1pz-pz2", "de", "de-pz-regt-1940", at(49.745, 4.975), 180, "column", training="regular", name="第2戦車連隊"),
    unit("de-1pz-sr1", "de", "de-sr-1940", at(49.715, 4.940), 180, training="veteran", name="第1狙撃兵連隊"),
    unit("de-1pz-k1", "de", "de-krad-bn-1940", at(49.725, 4.965), 180, training="regular", name="第1オートバイ狙撃兵大隊"),
    unit("de-gd", "de", "de-ir-gd-1940", at(49.720, 4.920), 180, training="veteran", name="グロースドイッチュラント歩兵連隊"),
    unit("de-1pz-arty", "de", "de-art-abt-lefh18", at(49.735, 4.935), 180, name="第1装甲師団砲兵"),
    # 師団直轄の捜索大隊・戦車駆逐大隊(1940年の装甲師団。B の確かさ高)。大隊の番号と位置は TODO(要裏取り:Frieser『The Blitzkrieg Legend』)。師団の後ろに暫定配置
    unit("de-1pz-aa", "de", "de-aa-1940", at(49.747, 4.935), 180, "column", training="regular", name="第1装甲師団 捜索大隊"),
    unit("de-1pz-pzjg", "de", "de-pzjg-abt-1940", at(49.741, 4.945), 180, "column", training="regular", name="第1装甲師団 戦車駆逐大隊"),
    # ======== 独 第2装甲師団(ドンシェリ。13日は遅れた) ========
    unit("de-2pz-pz3", "de", "de-pz-regt-1940", at(49.755, 4.870), 180, "column", training="regular", name="第3戦車連隊"),
    unit("de-2pz-pz4", "de", "de-pz-regt-1940", at(49.770, 4.890), 180, "column", training="regular", name="第4戦車連隊"),
    unit("de-2pz-sr2", "de", "de-sr-1940", at(49.718, 4.880), 180, training="regular", name="第2狙撃兵連隊"),
    unit("de-2pz-k2", "de", "de-krad-bn-1940", at(49.740, 4.850), 180, training="regular", name="第2オートバイ狙撃兵大隊"),
    unit("de-2pz-arty", "de", "de-art-abt-lefh18", at(49.745, 4.895), 180, name="第2装甲師団砲兵"),
    unit("de-2pz-aa", "de", "de-aa-1940", at(49.757, 4.895), 180, "column", training="regular", name="第2装甲師団 捜索大隊"),
    unit("de-2pz-pzjg", "de", "de-pzjg-abt-1940", at(49.751, 4.905), 180, "column", training="regular", name="第2装甲師団 戦車駆逐大隊"),
    # ======== 独 第10装甲師団(バゼイユ・ワドランクール) ========
    unit("de-10pz-pz7", "de", "de-pz-regt-1940", at(49.705, 5.010), 200, "column", training="regular", name="第7戦車連隊"),
    unit("de-10pz-pz8", "de", "de-pz-regt-1940", at(49.720, 5.030), 200, "column", training="regular", name="第8戦車連隊"),
    unit("de-10pz-sr69", "de", "de-sr-1940", at(49.690, 4.965), 200, training="regular", name="第69狙撃兵連隊"),
    unit("de-10pz-sr86", "de", "de-sr-1940", at(49.682, 4.985), 200, training="regular", name="第86狙撃兵連隊"),
    unit("de-10pz-arty", "de", "de-art-abt-lefh18", at(49.705, 4.985), 200, name="第10装甲師団砲兵"),
    unit("de-10pz-aa", "de", "de-aa-1940", at(49.717, 4.985), 200, "column", training="regular", name="第10装甲師団 捜索大隊"),
    unit("de-10pz-pzjg", "de", "de-pzjg-abt-1940", at(49.711, 4.995), 200, "column", training="regular", name="第10装甲師団 戦車駆逐大隊"),
    # ======== 独 第19軍団の砲兵・高射砲 ========
    unit("de-19-arty", "de", "de-art-abt-sfh18", at(49.740, 4.920), 180, name="第19軍団砲兵"),
    unit("de-19-flak", "de", "de-flak88-bty-1940", at(49.725, 4.900), 180, name="高射砲(8.8cm。対地にも使った)"),
]

FR = [
    # ======== 仏 第55歩兵師団(マース川の南岸、ドンシェリ〜ワドランクール。B 級の予備役の師団)。TODO(要裏取り):連隊と位置 ========
    unit("fr-55-147a", "fr", "fr-ir-1940", at(49.690, 4.890), 0, training="green", name="第147要塞歩兵連隊(西)"),
    unit("fr-55-147b", "fr", "fr-ir-1940", at(49.684, 4.930), 0, training="green", name="第147要塞歩兵連隊(東)"),
    unit("fr-55-331", "fr", "fr-ir-1940", at(49.665, 4.915), 0, training="green", name="第331歩兵連隊(マルフェ)"),
    unit("fr-55-295", "fr", "fr-ir-1940", at(49.632, 4.920), 0, training="green", name="第295歩兵連隊(ビュルソン)"),
    unit("fr-55-arty", "fr", "fr-art-grp-75", at(49.640, 4.900), 0, name="第55歩兵師団砲兵"),
    unit("fr-10-arty", "fr", "fr-art-grp-75", at(49.625, 4.945), 0, name="第10軍団砲兵"),
    # ======== 仏 第71歩兵師団(東、レミイ〜ムーゾンの手前)と第10軍団の予備(第213・第205歩兵連隊、第4・第7戦車大隊) ========
    unit("fr-71-a", "fr", "fr-ir-1940", at(49.672, 4.975), 0, training="green", name="第71歩兵師団の連隊(ワドランクールの東)"),
    unit("fr-71-b", "fr", "fr-ir-1940", at(49.650, 5.020), 330, training="green", name="第71歩兵師団の連隊(レミイ)"),
    unit("fr-71-c", "fr", "fr-ir-1940", at(49.615, 5.060), 330, training="green", name="第71歩兵師団の連隊(ムーゾンの西)"),
    unit("fr-71-arty", "fr", "fr-art-grp-75", at(49.620, 5.000), 330, name="第71歩兵師団砲兵"),
    unit("fr-213", "fr", "fr-ir-1940", at(49.590, 4.840), 20, training="regular", name="第213歩兵連隊"),
    unit("fr-205", "fr", "fr-ir-1940", at(49.585, 4.950), 0, training="regular", name="第205歩兵連隊"),
    # 第4戦車大隊(R35)・第7戦車大隊(FCM 36)は軽戦車。H39 の大隊で代えた(仮置き)
    # 第4・第7戦車大隊はどちらも FCM 36 の大隊(littlewars.se。前は第4を R35 としていた。第503戦車大隊群にまとめたとする資料もある)
    unit("fr-7bcc", "fr", "fr-fcm36-bn-1940", at(49.592, 4.860), 20, training="green", name="第7戦車大隊(FCM 36)"),
    unit("fr-4bcc", "fr", "fr-fcm36-bn-1940", at(49.578, 4.965), 0, training="green", name="第4戦車大隊(FCM 36)"),
]
for u in FR:
    # マース川の南岸の陣地(トーチカの線)と第2の線(TODO(要裏取り)。数は仮置き)
    if u["id"] in ("fr-55-147a", "fr-55-147b", "fr-71-a"):
        u["entrenchment"] = 3
    elif u["id"] in ("fr-55-331", "fr-55-295", "fr-71-b", "fr-71-c"):
        u["entrenchment"] = 2
units += FR

reinforcements = [
    # 仏 第3予備機甲師団(第21軍団):14日の午後にル・シェーヌの方角から、ストンヌへ(TODO(要裏取り):時刻)
    reinforcement("fr-3dcr-41", "fr", "fr-b1-bn-1940", EDGES["s_vouziers"], 30, D.turn(2, 13), "第41戦車大隊(B1 bis)", training="green"),
    reinforcement("fr-3dcr-49", "fr", "fr-b1-bn-1940", EDGES["s_vouziers"], 30, D.turn(2, 15), "第49戦車大隊(B1 bis)", training="green"),
    reinforcement("fr-3dcr-42", "fr", "fr-h39-bn-1940", EDGES["s_vouziers"], 30, D.turn(2, 13), "第42戦車大隊(H39)", training="green"),
    reinforcement("fr-3dcr-45", "fr", "fr-h39-bn-1940", EDGES["s_vouziers"], 30, D.turn(2, 15), "第45戦車大隊(H39)", training="green"),
    reinforcement("fr-3dcr-16bcp", "fr", "fr-ir-1940", EDGES["s_vouziers"], 30, D.turn(2, 14), "第16猟兵大隊", training="regular", strength=0.4),
    reinforcement("fr-3dcr-arty", "fr", "fr-art-grp-75", EDGES["s_vouziers"], 30, D.turn(2, 16), "第3予備機甲師団砲兵"),
    # 仏 第3自動車化歩兵師団:14日の夕方から15日にストンヌへ(TODO(要裏取り))
    reinforcement("fr-3dim-51", "fr", "fr-ir-1940", EDGES["s_stenay"], 330, D.turn(2, 17), "第51歩兵連隊", training="regular"),
    reinforcement("fr-3dim-67", "fr", "fr-ir-1940", EDGES["s_vouziers"], 30, D.turn(2, 18), "第67歩兵連隊", training="regular"),
    reinforcement("fr-3dim-91", "fr", "fr-ir-1940", EDGES["s_stenay"], 330, D.turn(3, 6), "第91歩兵連隊", training="regular"),
    reinforcement("fr-3dim-arty", "fr", "fr-art-grp-75", EDGES["s_vouziers"], 30, D.turn(3, 6), "第3自動車化歩兵師団砲兵"),
    # 仏 第5軽騎兵師団・第3スパヒ旅団の残り(西。TODO(要裏取り))
    reinforcement("fr-5dlc", "fr", "fr-h35-sqn-grp-1940", EDGES["w_rethel"], 90, D.turn(2, 10), "第5軽騎兵師団の機械化騎兵", training="regular", strength=0.6),
    reinforcement("fr-spahi", "fr", "fr-ir-1940", EDGES["w_rethel"], 90, D.turn(2, 12), "第3スパヒ旅団", training="regular", strength=0.6),
    # 独 第14自動車化軍団:第29自動車化歩兵師団ほか(14・15日にブイヨンから。TODO(要裏取り):師団と時刻)
    reinforcement("de-29mot-15", "de", "de-ir-1939", EDGES["n_bouillon"], 180, D.turn(2, 10), "第29自動車化歩兵師団の第15連隊", training="regular"),
    reinforcement("de-29mot-71", "de", "de-ir-1939", EDGES["n_bouillon"], 180, D.turn(2, 12), "第29自動車化歩兵師団の第71連隊", training="regular"),
    reinforcement("de-29mot-arty", "de", "de-art-abt-lefh18", EDGES["n_bouillon"], 180, D.turn(2, 14), "第29自動車化歩兵師団砲兵"),
    reinforcement("de-xiv-a", "de", "de-ir-1939", EDGES["n_bouillon"], 180, D.turn(3, 6), "第14自動車化軍団の歩兵連隊(第2の師団)", training="regular"),
    reinforcement("de-xiv-b", "de", "de-ir-1939", EDGES["n_bouillon"], 180, D.turn(3, 8), "第14自動車化軍団の歩兵連隊(第2の師団)", training="regular"),
    reinforcement("de-xiv-arty", "de", "de-art-abt-sfh18", EDGES["n_bouillon"], 180, D.turn(3, 8), "第14自動車化軍団砲兵"),
]

EXITS = ["exit_west"]
objectives = [
    objective("frenois", "マルフェの高地(フレノワ)", P["frenois"], 2, "fr", 700),
    objective("bulson", "ビュルソン", P["bulson"], 1, "fr"),
    objective("chemery", "シェムリ", P["chemery"], 2, "fr"),
    objective("vendresse", "ヴァンドレス", P["vendresse"], 1, "fr"),
    objective("stonne", "ストンヌ", P["stonne"], 3, "fr", 700),
    objective("le_chesne", "ル・シェーヌ", P["le_chesne"], 1, "fr"),
    objective("exit_west", "西への出口(レテル・海峡の方角)", EDGES["w_rethel"], 0, None, 2500),
]
victory = L(
    [
        (
            "de",
            side_victory(
                [
                    hold("frenois", 2), hold("bulson", 1), hold("chemery", 2), hold("vendresse", 1), hold("stonne", 2), hold("le_chesne", 1),
                    enemy_loss(2, 0.3),
                    # グデーリアンは西へ向きを変えて海峡へ走った
                    exit_share("exit", EXITS, 3, min_share=0.08),
                ],
                (10, ["hold:chemery", "exit"]),
                (5, ["hold:frenois"]),
                urgency=1.0,
            ),
        ),
        (
            "fr",
            side_victory(
                [
                    hold("frenois", 2), hold("bulson", 1), hold("chemery", 1), hold("vendresse", 1), hold("stonne", 3), hold("le_chesne", 1),
                    exit_share("deny-exit", EXITS, 2, max_share=0.03, side="de"),
                    loss_ratio(2),
                ],
                (10, ["hold:frenois", "hold:stonne", "deny-exit"]),
                (6, ["hold:stonne"]),
            ),
        ),
    ]
)

COMMANDS = [
    ("de-1pz", "de", "第1装甲師団とグロースドイッチュラント(セダン)", ["de-1pzd", "de-19k"]),
    ("de-2pz", "de", "第2装甲師団(ドンシェリ)", ["de-2pzd"]),
    ("de-10pz", "de", "第10装甲師団(ワドランクール〜ストンヌ)", ["de-10pzd"]),
    ("de-xiv", "de", "第14自動車化軍団(後続)", ["de-xivk"]),
    ("fr-55", "fr", "第55歩兵師団と第10軍団砲兵(セダンの正面)", ["fr-55di"]),
    ("fr-71", "fr", "第71歩兵師団と第10軍団の予備(反撃)", ["fr-71di", "fr-10res"]),
    ("fr-3dcr", "fr", "第3予備機甲師団と西の騎兵", ["fr-3dcr", "fr-west"]),
    ("fr-3dim", "fr", "第3自動車化歩兵師団(ストンヌ)", ["fr-3dim"]),
]

FORMATIONS = [
    ("de-a", "A軍集団", "de", None, []),
    ("de-19k", "第19軍団", "de", "de-a", ["de-19-arty", "de-19-flak"]),
    ("de-1pzd", "第1装甲師団", "de", "de-19k", ["de-1pz-pz1", "de-1pz-pz2", "de-1pz-sr1", "de-1pz-k1", "de-gd", "de-1pz-arty", "de-1pz-aa", "de-1pz-pzjg"]),
    ("de-2pzd", "第2装甲師団", "de", "de-19k", ["de-2pz-pz3", "de-2pz-pz4", "de-2pz-sr2", "de-2pz-k2", "de-2pz-arty", "de-2pz-aa", "de-2pz-pzjg"]),
    ("de-10pzd", "第10装甲師団", "de", "de-19k", ["de-10pz-pz7", "de-10pz-pz8", "de-10pz-sr69", "de-10pz-sr86", "de-10pz-arty", "de-10pz-aa", "de-10pz-pzjg"]),
    ("de-xivk", "第14自動車化軍団", "de", "de-a", ["de-29mot-15", "de-29mot-71", "de-29mot-arty", "de-xiv-a", "de-xiv-b", "de-xiv-arty"]),
    ("fr-2a", "第2軍", "fr", None, []),
    ("fr-10k", "第10軍団", "fr", "fr-2a", []),
    ("fr-55di", "第55歩兵師団", "fr", "fr-10k", ["fr-55-147a", "fr-55-147b", "fr-55-331", "fr-55-295", "fr-55-arty", "fr-10-arty"]),
    ("fr-71di", "第71歩兵師団", "fr", "fr-10k", ["fr-71-a", "fr-71-b", "fr-71-c", "fr-71-arty"]),
    ("fr-10res", "第10軍団の予備", "fr", "fr-10k", ["fr-213", "fr-205", "fr-7bcc", "fr-4bcc"]),
    ("fr-21k", "第21軍団", "fr", "fr-2a", []),
    ("fr-3dcr", "第3予備機甲師団", "fr", "fr-21k", ["fr-3dcr-41", "fr-3dcr-49", "fr-3dcr-42", "fr-3dcr-45", "fr-3dcr-16bcp", "fr-3dcr-arty"]),
    ("fr-3dim", "第3自動車化歩兵師団", "fr", "fr-21k", ["fr-3dim-51", "fr-3dim-67", "fr-3dim-91", "fr-3dim-arty"]),
    ("fr-west", "西の騎兵", "fr", "fr-2a", ["fr-5dlc", "fr-spahi"]),
]

scenario = write_scenario(
    OUT,
    sid="sedan-1940-05-13",
    name="セダン突破〜ストンヌ 1940年5月13〜15日(4人用・大地図 v0・概略図)",
    description=(
        "黄作戦の要。グデーリアンの第19軍団がセダンでマース川を渡り、仏第55・第71歩兵師団の線を破る。"
        "仏は第10軍団の予備で反撃し、第3予備機甲師団の B1 bis と第3自動車化歩兵師団をストンヌの高地へ送る。"
        "60×56kmに両軍あわせて約55の連隊・大隊。両軍とも4つの指揮区分に分けてあり、4人までで遊べる。"
        "史実では独軍は13日の夕方にマルフェの高地を取り、14日にシェムリで仏の反撃を退けて西へ向きを変えた。ストンヌは15〜17日に17回持ち主を替えた。"
    ),
    notes=(
        "4人用・大地図 v0(ユーザー判断)。地名の位置・川・森・高地は概略、連隊ごとの戦闘序列・位置・時刻の多くは TODO(要裏取り)。"
        "マース川は強行渡河を表さず、渡れる川として遅く渡る。勝利条件・指揮ポイント・補給量・航空は仮置き。根拠は docs/research/sedan-1940-05.md。"
        "作り直しは tools/scenarios/build_sedan_1940_05_13.py。"
    ),
    packs=PACKS,
    sides=[("de", "ドイツ軍", "de"), ("fr", "フランス軍", "fr")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("de", 24), ("fr", 24)]),
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.03), ("minHoursBetweenChanges", 6), ("improveChance", 0.7), ("allowed", ["clear", "overcast"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[
        depot("de-bouillon", "de", "givonne", 900, 300),
        depot("de-charleville", "de", "n_charleville", 500, 150),
        depot("fr-vouziers", "fr", "s_vouziers", 900, 250),
        depot("fr-stenay", "fr", "s_stenay", 600, 150),
        depot("fr-rethel", "fr", "w_rethel", 400, 100),
    ],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "de",
        "decisive",
        "独軍は13日の夕方にマース川を渡ってマルフェの高地を取り、14日にビュルソン・シェムリで仏の反撃を退けた。グデーリアンは西へ向きを変えて海峡へ走り、"
        "第10装甲師団とグロースドイッチュラントはストンヌで仏第3予備機甲師団・第3自動車化歩兵師団と戦った。",
    ),
)

# 航空司令部(盤の外。docs/air-design.md)。13日のセダンの攻撃には第2・第8航空軍団の急降下爆撃機が集められた(TODO(要裏取り):機数・出撃数)。
# 機数はアニュー(hannut-1940-05-12)の第8航空軍団と同じ仮置き。仏の航空は少ない(仮置き)
add_air_forces(
    scenario,
    [
        (
            "de-luftflotte3", "de", "第2・第8航空軍団", 100000,
            [("jg", "戦闘機(Bf 109)", "gen_air_fighter", 130), ("stg", "急降下爆撃機(Ju 87)", "gen_air_dive_bomber", 300), ("kg", "爆撃機(Do 17 ほか)", "gen_air_attack", 150)],
            (0.5, 0.8),
            "機数はアニューの第8航空軍団と同じ仮置き。13日のセダンの急降下爆撃の出撃数・機数は TODO(要裏取り)",
        ),
        (
            "fr-zoan", "fr", "仏 北東空軍・英 前進航空打撃部隊", 120000,
            [("gc", "戦闘機", "gen_air_fighter", 60), ("gb", "爆撃機(バトル・LeO 451 ほか)", "gen_air_attack", 60)],
            (0.2, 0.4),
            "14日に連合の爆撃機がセダンの橋を攻めて大きな損害を出した(機数・出撃数は TODO(要裏取り))。仮置き",
        ),
    ],
)
# 史実の指揮官(確かめた人だけ。tools/scenarios/historical_commanders.py)
__import__("historical_commanders").apply(scenario)
# 既定の編制表を国ごとの実数の編制表に(汎用は編成の選択へ。tools/scenarios/national_toes.py)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 独 {count(units, reinforcements, 'de')}・仏 {count(units, reinforcements, 'fr')})")
