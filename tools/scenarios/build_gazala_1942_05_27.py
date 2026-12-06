#!/usr/bin/env python3
"""
ガザラの戦い 1942年5月27〜29日 のシナリオファイル(4人用・大地図 v0・概略図)を作る。

    python3 tools/scenarios/build_gazala_1942_05_27.py

出力: data/scenarios/gazala-1942-05-27.json

ユーザー判断(2026-11):バルジの戦い 北部と同じくらいの規模の4人用の大地図を、ほかの題材でも作る。
ロンメルの装甲軍が26日の夜にビル・アケイムの南を回り込み(ヴェネツィア作戦)、27日の夜明けに英第8軍のガザラ線の後ろへ出た所から始める。
英軍は線の陣地の箱(ボックス)と、散らばった機甲旅団で迎える。

根拠と残りの裏取りは docs/research/gazala-1942-05.md。地名の位置は記憶の緯度経度の概略、海岸線・断崖・陣地の箱の広がりも概略
(TODO(要裏取り):出典候補 Playfair『The Mediterranean and Middle East』第3巻、Carver『Tobruk』、Toppe『Desert Warfare』(米軍の要約)、
Wikipedia『Battle of Gazala』『Battle of Bir Hakeim』)。地雷原は表していない(地形に地雷原がない)。
"""

import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, exit_share, hold, loss_ratio, reinforcement, side_victory, write_scenario  # noqa: E402
from common import PACKS, Sketch, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/gazala-1942-05-27.json"

# 68km × 70km(500m のセル 136 × 140)。砂漠は見通しがよく地形が単純なので、セルは粗くした
S = Sketch(origin=(31.815, 23.600), cols=136, rows=140, cell=500)

PLACES = L(
    [
        ("gazala_n", ("ガザラ線の北の端(第1南ア師団)", 32.080, 23.340)),
        ("alam_hamza", ("アラム・ハムザ", 31.990, 23.370)),
        ("box69", ("第69旅団の陣地", 31.945, 23.395)),
        ("box151", ("第151旅団の陣地", 31.905, 23.405)),
        ("sidi_muftah", ("シディ・ムフタ(第150旅団の箱)", 31.830, 23.430)),
        ("bir_hakeim", ("ビル・アケイム", 31.590, 23.480)),
        ("rugbet", ("ルグベト・エル・アタシュ", 31.560, 23.540)),
        ("retma", ("レトマ", 31.620, 23.640)),
        ("bir_el_gubi", ("ビル・エル・グビ", 31.660, 23.840)),
        ("bir_el_harmat", ("ビル・エル・ハルマト", 31.880, 23.580)),
        ("knightsbridge", ("ナイツブリッジ", 31.975, 23.660)),
        ("rigel", ("リゲル尾根", 31.955, 23.620)),
        ("acroma", ("アクロマ", 32.060, 23.750)),
        ("el_adem", ("エル・アデム", 31.860, 23.920)),
        ("tmimi_road", ("ヴィア・バルビアの西", 32.090, 23.260)),
        ("segnali", ("ロトンダ・セニャーリの方角", 31.760, 23.260)),
    ]
)
P = {k: S.at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("S", "sea")
S.terrain("H", "hill")
S.terrain("W", "trench")
S.terrain("T", "town")
# 海:海岸線(概略)より北
coast = [(32.125, 23.20), (32.110, 23.45), (32.095, 23.70), (32.090, 24.00)]
for c in range(S.cols):
    x = c * S.cell + S.cell / 2
    lon = S.origin[1] + (x - S.width / 2) / S.m_per_deg_lon
    # 海岸線の緯度を線形に補う
    for (a_lat, a_lon), (b_lat, b_lon) in zip(coast, coast[1:]):
        if a_lon <= lon <= b_lon:
            lat = a_lat + (b_lat - a_lat) * (lon - a_lon) / (b_lon - a_lon)
            break
    else:
        lat = coast[-1][0]
    y_coast = S.xy(lat, lon)[1]
    for r in range(S.rows):
        if r * S.cell + S.cell / 2 > y_coast:
            S.grid[S.rows - 1 - r][c] = "S"
# 海岸の断崖(ジェベルの崖。車両が登れる所は限られた。高地で表す。概略)
S.line([S.xy(32.060, 23.25), S.xy(32.050, 23.50), S.xy(32.040, 23.70), S.xy(32.030, 23.96)], "H")
# リゲル尾根(ナイツブリッジの南西の低い尾根)
S.line([S.xy(31.950, 23.590), S.xy(31.960, 23.650)], "H")
# 陣地の箱:地雷原と掘った陣地で囲んだ旅団の陣地。塹壕線で表す(陣地4まで。概略)
for k in ["gazala_n", "alam_hamza", "box69", "box151", "sidi_muftah", "bir_hakeim", "knightsbridge", "el_adem"]:
    S.mark(P[k], "W", 1 if k in ("bir_hakeim", "sidi_muftah") else 0)
S.mark(P["acroma"], "T")

# 自動の起伏(砂漠の低い丘。史実の地形ではない)。森は敷かない
S.fill_terrain(seed=1942052701, hill=0.05, forest=0.0, scale_m=4000, keep=list(P.values()))

# 道(トリグ=砂漠の踏み分け道と、海岸のヴィア・バルビア。概略)
for k in P:
    S.node(k, P[k])
EDGES = {
    "w_balbia": S.snap((0, P["tmimi_road"][1])),  # ヴィア・バルビアの西(枢軸の補給)
    "w_segnali": S.snap((0, P["segnali"][1])),  # 西の砂漠の道(枢軸の補給)
    "s_hakeim": S.snap((P["bir_hakeim"][0] + 3000, 0)),  # ビル・アケイムの南(回り込んだ枢軸の機甲の補給の道)
    "e_tobruk": S.snap((S.width, P["acroma"][1] - 1500)),  # トブルクへ(英の補給・枢軸の目指す所)
    "e_adem": S.snap((S.width, P["el_adem"][1])),  # エル・アデムの東(英の補給)
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("w_balbia", "tmimi_road"), ("tmimi_road", "gazala_n"), ("gazala_n", "acroma"), ("acroma", "e_tobruk"),
    ("w_segnali", "segnali"), ("segnali", "sidi_muftah"), ("sidi_muftah", "bir_el_harmat"), ("bir_el_harmat", "knightsbridge"),
    ("knightsbridge", "acroma"), ("knightsbridge", "el_adem"), ("el_adem", "e_adem"), ("knightsbridge", "rigel"),
    ("bir_hakeim", "bir_el_harmat"), ("bir_hakeim", "rugbet"), ("rugbet", "s_hakeim"), ("bir_hakeim", "retma"),
    ("retma", "bir_el_gubi"), ("bir_el_gubi", "el_adem"), ("retma", "bir_el_harmat"), ("alam_hamza", "knightsbridge"),
    ("box69", "box151"), ("box151", "sidi_muftah"), ("alam_hamza", "box69"), ("gazala_n", "alam_hamza"),
]:
    S.road(a, b)

# 時間:27日 07:00〜29日 19:00。昼は 07:00〜19:00(12ターン)、夜は12時間を1ターン(現地の時刻帯は TODO(要裏取り))
D = Days("1942-05-27", 7, 7, 19, 3)


def near(k, dx=0, dy=0):
    return S.offset(P[k], dx, dy)


units = [
    # ======== 枢軸軍 ========
    # ---- ドイツアフリカ軍団(第15・第21装甲師団):夜のうちにビル・アケイムの南を回り、夜明けに北東へ向かっていた ----
    unit("ax-15pz-pz8", "ax", "panzer_regiment", near("rugbet", 7000, -1000), 30, "column", training="veteran", name="第8戦車連隊"),
    unit("ax-15pz-sr115", "ax", "panzergrenadier_regiment", near("rugbet", 6000, -3000), 30, "column", training="veteran", name="第115狙撃兵連隊"),
    unit("ax-15pz-arty", "ax", "artillery_battalion", near("rugbet", 5000, -4000), 30, "column", name="第33砲兵連隊"),
    unit("ax-15pz-recon", "ax", "recon_squadron", near("rugbet", 9500, 500), 30, "column", training="veteran", name="第33偵察大隊"),
    unit("ax-21pz-pz5", "ax", "panzer_regiment", near("rugbet", 3500, -1500), 20, "column", training="veteran", name="第5戦車連隊"),
    unit("ax-21pz-sr104", "ax", "panzergrenadier_regiment", near("rugbet", 2500, -3500), 20, "column", training="veteran", name="第104狙撃兵連隊"),
    unit("ax-21pz-arty", "ax", "artillery_battalion", near("rugbet", 1500, -4500), 20, "column", name="第155砲兵連隊"),
    unit("ax-21pz-recon", "ax", "recon_squadron", near("rugbet", 5000, 1500), 20, "column", training="veteran", name="第3偵察大隊"),
    # 師団直轄の戦車駆逐大隊(第15装甲師団=第33、第21装甲師団=第39)と、アフリカ軍団の第135高射砲大隊(8.8cm)。
    # ガザラの 8.8cm と 5cm Pak の待ち伏せ(docs/research/oob-audit-2026-12.md の B。確かさ高)。位置は未確認で、戦車連隊の後ろに暫定配置(TODO(要裏取り))
    unit("ax-15pz-pzjg33", "ax", "antitank_battalion", near("rugbet", 6500, -2000), 30, "column", training="veteran", name="第33戦車駆逐大隊"),
    unit("ax-21pz-pzjg39", "ax", "antitank_battalion", near("rugbet", 3000, -2500), 20, "column", training="veteran", name="第39戦車駆逐大隊"),
    unit("ax-dak-flak135", "ax", "aa_battalion", near("rugbet", 4500, -3000), 25, "column", training="veteran", name="第135高射砲大隊"),
    # ---- イタリア第20自動車化軍団:アリエテ装甲師団はビル・アケイムの南東、トリエステ自動車化師団は地雷原で道に迷った(シディ・ムフタの西) ----
    unit("ax-ariete-132a", "ax", "tank_battalion", near("rugbet", -1500, 1500), 330, training="regular", name="第132戦車連隊(第8・第9大隊)"),
    unit("ax-ariete-132b", "ax", "tank_battalion", near("rugbet", 0, -1000), 330, training="regular", name="第132戦車連隊(第10大隊)"),
    unit("ax-ariete-8b", "ax", "infantry_regiment", near("rugbet", -500, -2500), 330, training="regular", name="第8ベルサリエーリ連隊"),
    unit("ax-ariete-arty", "ax", "artillery_battalion", near("rugbet", 500, -4000), 330, name="第132砲兵連隊"),
    unit("ax-trieste-65", "ax", "infantry_regiment", near("sidi_muftah", -3500, 1000), 90, training="green", name="第65歩兵連隊"),
    unit("ax-trieste-66", "ax", "infantry_regiment", near("sidi_muftah", -3500, -2000), 90, training="green", name="第66歩兵連隊"),
    unit("ax-trieste-tk", "ax", "tank_battalion", near("sidi_muftah", -5000, -500), 90, training="green", name="第11戦車大隊"),
    unit("ax-trieste-arty", "ax", "artillery_battalion", near("sidi_muftah", -6000, 0), 90, name="第21砲兵連隊"),
    # ---- 第90軽師団:東へ大きく回り、レトマ・エル・アデムを目指した(TODO(要裏取り):連隊ごとの位置。戦力は消耗で7割の仮置き) ----
    unit("ax-90-155", "ax", "panzergrenadier_regiment", near("retma", 2500, -5000), 30, "column", strength=0.7, training="veteran", name="第155狙撃兵連隊"),
    unit("ax-90-200", "ax", "panzergrenadier_regiment", near("retma", 5000, -5500), 30, "column", strength=0.7, training="veteran", name="第200狙撃兵連隊"),
    unit("ax-90-361", "ax", "panzergrenadier_regiment", near("retma", 0, -6000), 30, "column", strength=0.7, training="regular", name="第361連隊(外人部隊の古参)"),
    unit("ax-90-580", "ax", "recon_squadron", near("retma", 8000, -3000), 30, "column", training="veteran", name="第580偵察大隊"),
    unit("ax-90-arty", "ax", "artillery_battalion", near("retma", 2000, -7500), 30, "column", name="第190砲兵連隊"),
    # ---- クリューウェル集団(イタリア第10・第21軍団と第15狙撃兵旅団):ガザラ線の正面を押さえた(26日の昼から正面に陽動) ----
    unit("ax-sabratha-85", "ax", "infantry_regiment", near("gazala_n", -5000, 500), 90, training="green", strength=0.8, name="第85歩兵連隊(サブラタ)"),
    unit("ax-sabratha-86", "ax", "infantry_regiment", near("gazala_n", -5500, -3500), 90, training="green", strength=0.8, name="第86歩兵連隊(サブラタ)"),
    unit("ax-trento-61", "ax", "infantry_regiment", near("alam_hamza", -5000, 2500), 90, training="green", strength=0.8, name="第61歩兵連隊(トレント)"),
    unit("ax-trento-62", "ax", "infantry_regiment", near("alam_hamza", -5000, -1500), 90, training="green", strength=0.8, name="第62歩兵連隊(トレント)"),
    unit("ax-15rb", "ax", "infantry_regiment", near("box69", -5000, 500), 90, training="veteran", name="第15狙撃兵旅団"),
    unit("ax-brescia-19", "ax", "infantry_regiment", near("box151", -5000, -1000), 90, training="green", strength=0.8, name="第19歩兵連隊(ブレシア)"),
    unit("ax-brescia-20", "ax", "infantry_regiment", near("sidi_muftah", -6500, 4000), 90, training="green", strength=0.8, name="第20歩兵連隊(ブレシア)"),
    unit("ax-pavia-27", "ax", "infantry_regiment", near("sidi_muftah", -6500, -6000), 80, training="green", strength=0.8, name="第27歩兵連隊(パヴィア)"),
    unit("ax-x-arty", "ax", "artillery_group", near("box69", -9000, 0), 90, name="第10・第21軍団砲兵"),
    unit("ax-cruwell-arty", "ax", "artillery_group", near("gazala_n", -9000, -1000), 90, name="クリューウェル集団の砲兵"),
    # ======== 英連邦軍(第8軍) ========
    # ---- 第13軍団の北:第1南アフリカ師団・第50師団の第69・第151旅団(ガザラ線の箱) ----
    unit("br-1sa-3", "br", "infantry_regiment", P["gazala_n"], 270, training="regular", name="第3南アフリカ旅団"),
    unit("br-1sa-2", "br", "infantry_regiment", near("gazala_n", 500, -3500), 270, training="regular", name="第2南アフリカ旅団"),
    unit("br-1sa-1", "br", "infantry_regiment", P["alam_hamza"], 270, training="regular", name="第1南アフリカ旅団"),
    unit("br-50-69", "br", "infantry_regiment", P["box69"], 270, training="veteran", name="第69旅団"),
    unit("br-50-151", "br", "infantry_regiment", P["box151"], 270, training="veteran", name="第151旅団"),
    unit("br-1sa-arty", "br", "artillery_group", near("gazala_n", 5000, -2000), 270, name="第1南アフリカ師団砲兵"),
    unit("br-50-arty", "br", "artillery_group", near("box69", 5000, 0), 270, name="第50師団砲兵"),
    # ---- 第13軍団の中:第150旅団の箱と、歩兵戦車の第1・第32陸軍戦車旅団(マチルダ・ヴァレンタイン) ----
    unit("br-50-150", "br", "infantry_regiment", P["sidi_muftah"], 270, training="veteran", name="第150旅団"),
    unit("br-1atb", "br", "armored_task_force", near("box151", 6000, 0), 270, training="regular", name="第1陸軍戦車旅団"),
    unit("br-32atb", "br", "armored_task_force", near("acroma", -2000, -2500), 240, training="regular", name="第32陸軍戦車旅団"),
    unit("br-xiii-arty", "br", "artillery_group", near("bir_el_harmat", 3000, 4000), 240, name="第13軍団砲兵"),
    # ---- 第1機甲師団(第30軍団):第2・第22機甲旅団と、ナイツブリッジの第201近衛旅団 ----
    unit("br-1ad-2ab", "br", "armor_combat_command", near("knightsbridge", 3000, 2000), 200, training="regular", name="第2機甲旅団"),
    unit("br-1ad-22ab", "br", "armor_combat_command", near("bir_el_harmat", 2000, -1500), 200, training="regular", name="第22機甲旅団"),
    unit("br-1ad-201", "br", "infantry_regiment", P["knightsbridge"], 210, training="veteran", name="第201近衛旅団"),
    unit("br-1ad-arty", "br", "artillery_group", near("knightsbridge", 4000, -1000), 210, name="第1機甲師団砲兵"),
    # ---- 第7機甲師団と南の箱:第4機甲旅団・第7自動車化旅団(レトマ)・第3インド自動車化旅団(ルグベト)・自由フランス第1旅団(ビル・アケイム)・
    # 第29インド旅団(ビル・エル・グビ)・エル・アデムの箱 ----
    unit("br-7ad-4ab", "br", "armor_combat_command", near("bir_el_gubi", -4000, 3000), 210, training="veteran", name="第4機甲旅団"),
    unit("br-7ad-7mb", "br", "infantry_regiment", P["retma"], 210, training="veteran", name="第7自動車化旅団"),
    unit("br-3imb", "br", "infantry_regiment", near("rugbet", 1500, 1000), 210, training="green", name="第3インド自動車化旅団"),
    unit("br-1ff", "br", "infantry_regiment", P["bir_hakeim"], 180, training="veteran", name="自由フランス第1旅団"),
    unit("br-29ib", "br", "infantry_regiment", P["bir_el_gubi"], 240, training="regular", name="第29インド旅団"),
    unit("br-adem", "br", "infantry_battalion", P["el_adem"], 240, training="regular", name="エル・アデムの守備隊"),
    unit("br-7ad-arty", "br", "artillery_group", near("bir_el_gubi", 1000, 5000), 210, name="第7機甲師団砲兵"),
]

# 英の箱の守り手は前から陣地にいた → 陣地3から(塹壕線の地形の上。前もって築いた陣地。数は仮置き)
for u in units:
    if u["side"] == "br" and u["id"] in ("br-1sa-3", "br-1sa-2", "br-1sa-1", "br-50-69", "br-50-151", "br-50-150", "br-1ad-201", "br-1ff", "br-adem"):
        u["entrenchment"] = 3
    elif u["side"] == "br" and u["formation"] == "deployed" and u["toe"] not in ("artillery_group",):
        u["entrenchment"] = 1

reinforcements = [
    # 英:第10インド旅団・第2南アフリカ師団の一部がトブルクから(着いた日は TODO(要裏取り)。28日の朝に置いた)
    reinforcement("br-10ib", "br", "infantry_regiment", EDGES["e_tobruk"], 240, D.turn(2, 8), "第10インド旅団", training="regular"),
    reinforcement("br-2sa-6", "br", "infantry_regiment", EDGES["e_adem"], 270, D.turn(3, 8), "第6南アフリカ旅団", training="regular"),
    # 枢軸:補給の縦隊(弾と燃料。ビル・アケイムの南から。表していない)
]

EXITS = ["exit_tobruk"]
objectives = [
    objective("knightsbridge", "ナイツブリッジ", P["knightsbridge"], 2, "br"),
    objective("acroma", "アクロマ(海岸道路への道)", P["acroma"], 2, "br"),
    objective("el_adem", "エル・アデム", P["el_adem"], 2, "br"),
    objective("bir_hakeim", "ビル・アケイム", P["bir_hakeim"], 2, "br", 700),
    objective("sidi_muftah", "シディ・ムフタ(第150旅団の箱)", P["sidi_muftah"], 1, "br", 700),
    objective("gazala_n", "ガザラ線の北", P["gazala_n"], 1, "br"),
    objective("exit_tobruk", "トブルクへの出口", EDGES["e_tobruk"], 0, None, 2000),
]
victory = L(
    [
        (
            "ax",
            side_victory(
                [
                    hold("knightsbridge", 2), hold("acroma", 3), hold("el_adem", 2), hold("bir_hakeim", 2), hold("sidi_muftah", 1),
                    # 英の機甲を撃ち減らす(ロンメルの狙い)
                    enemy_loss(2, 0.3),
                    exit_share("exit", EXITS, 3, min_share=0.08),
                ],
                (9, ["hold:acroma"]),
                # 限定的は5点(6点では AI 同士で英の限定的5・引き分け1と英に寄りすぎた。4人で遊ぶ釣り合いのため下げた)
                (5, []),
                urgency=1.0,
            ),
        ),
        (
            "br",
            side_victory(
                [
                    hold("knightsbridge", 2), hold("acroma", 2), hold("el_adem", 2), hold("bir_hakeim", 2), hold("sidi_muftah", 1), hold("gazala_n", 1),
                    exit_share("deny-exit", EXITS, 2, max_share=0.05, side="ax"),
                    loss_ratio(2),
                ],
                (11, ["hold:knightsbridge", "hold:acroma", "hold:bir_hakeim"]),
                (7, ["hold:acroma"]),
            ),
        ),
    ]
)

COMMANDS = [
    ("ax-dak", "ax", "ドイツアフリカ軍団(第15・第21装甲師団)", ["ax-dak"]),
    ("ax-xx", "ax", "イタリア第20自動車化軍団(アリエテ・トリエステ)", ["ax-xx"]),
    ("ax-90", "ax", "第90軽師団", ["ax-90ld"]),
    ("ax-cruwell", "ax", "クリューウェル集団(ガザラ線の正面)", ["ax-cruwell"]),
    ("br-north", "br", "北:第1南アフリカ師団・第50師団の北(ガザラ線)", ["br-1sa", "br-50-north"]),
    ("br-center", "br", "中:第150旅団・陸軍戦車旅団(シディ・ムフタ〜アクロマ)", ["br-150", "br-armytank"]),
    ("br-1ad", "br", "第1機甲師団(ナイツブリッジ)", ["br-1ad"]),
    ("br-7ad", "br", "第7機甲師団と南の箱(ビル・アケイム〜エル・アデム)", ["br-7ad", "br-south"]),
]

FORMATIONS = [
    ("ax-pzarmee", "アフリカ装甲軍", "ax", None, []),
    ("ax-dak", "ドイツアフリカ軍団", "ax", "ax-pzarmee", ["ax-dak-flak135"]),
    ("ax-15pz", "第15装甲師団", "ax", "ax-dak", ["ax-15pz-pz8", "ax-15pz-sr115", "ax-15pz-arty", "ax-15pz-recon", "ax-15pz-pzjg33"]),
    ("ax-21pz", "第21装甲師団", "ax", "ax-dak", ["ax-21pz-pz5", "ax-21pz-sr104", "ax-21pz-arty", "ax-21pz-recon", "ax-21pz-pzjg39"]),
    ("ax-xx", "イタリア第20自動車化軍団", "ax", "ax-pzarmee", []),
    ("ax-ariete", "アリエテ装甲師団", "ax", "ax-xx", ["ax-ariete-132a", "ax-ariete-132b", "ax-ariete-8b", "ax-ariete-arty"]),
    ("ax-trieste", "トリエステ自動車化師団", "ax", "ax-xx", ["ax-trieste-65", "ax-trieste-66", "ax-trieste-tk", "ax-trieste-arty"]),
    ("ax-90ld", "第90軽師団", "ax", "ax-pzarmee", ["ax-90-155", "ax-90-200", "ax-90-361", "ax-90-580", "ax-90-arty"]),
    ("ax-cruwell", "クリューウェル集団", "ax", "ax-pzarmee", ["ax-sabratha-85", "ax-sabratha-86", "ax-trento-61", "ax-trento-62", "ax-15rb", "ax-brescia-19", "ax-brescia-20", "ax-pavia-27", "ax-x-arty", "ax-cruwell-arty"]),
    ("br-8army", "第8軍", "br", None, []),
    ("br-xiii", "第13軍団", "br", "br-8army", ["br-xiii-arty"]),
    ("br-1sa", "第1南アフリカ師団", "br", "br-xiii", ["br-1sa-1", "br-1sa-2", "br-1sa-3", "br-1sa-arty"]),
    ("br-50-north", "第50師団(北)", "br", "br-xiii", ["br-50-69", "br-50-151", "br-50-arty"]),
    ("br-150", "第150旅団", "br", "br-xiii", ["br-50-150"]),
    ("br-armytank", "陸軍戦車旅団", "br", "br-xiii", ["br-1atb", "br-32atb"]),
    ("br-xxx", "第30軍団", "br", "br-8army", []),
    ("br-1ad", "第1機甲師団", "br", "br-xxx", ["br-1ad-2ab", "br-1ad-22ab", "br-1ad-201", "br-1ad-arty"]),
    ("br-7ad", "第7機甲師団", "br", "br-xxx", ["br-7ad-4ab", "br-7ad-7mb", "br-3imb", "br-7ad-arty"]),
    ("br-south", "南の箱", "br", "br-xxx", ["br-1ff", "br-29ib", "br-adem", "br-10ib", "br-2sa-6"]),
]
# 第13軍団の砲兵は中の指揮区分(陸軍戦車旅団)で動かす
FORMATIONS[next(i for i, f in enumerate(FORMATIONS) if f[0] == "br-armytank")] = ("br-armytank", "陸軍戦車旅団", "br", "br-xiii", ["br-1atb", "br-32atb", "br-xiii-arty"])
FORMATIONS[next(i for i, f in enumerate(FORMATIONS) if f[0] == "br-xiii")] = ("br-xiii", "第13軍団", "br", "br-8army", [])

write_scenario(
    OUT,
    sid="gazala-1942-05-27",
    name="ガザラの戦い 1942年5月27〜29日(4人用・大地図 v0・概略図)",
    description=(
        "北アフリカ。ロンメルの装甲軍はビル・アケイムの南を回り込み、27日の夜明けに英第8軍のガザラ線の後ろへ出た。"
        "ドイツアフリカ軍団とアリエテは北へ、第90軽師団はエル・アデムへ。英軍は陣地の箱と散らばった機甲旅団で迎える。"
        "68×70kmの砂漠に両軍あわせて約60の連隊・旅団。両軍とも4つの指揮区分に分けてあり、4人までで遊べる。人の座らない指揮区分は味方の AI が動かす。"
        "史実では枢軸の機甲は英の機甲と箱に阻まれ、29日には燃料と弾が尽きかけて「大釜」に籠った。"
    ),
    notes=(
        "4人用・大地図 v0(ユーザー判断)。地名の位置・海岸線・断崖・陣地の箱は概略、部隊の位置と戦力の多くは TODO(要裏取り)。"
        "地雷原は表していない。起伏は自動で敷いた(史実の地形ではない)。汎用編成・勝利条件・指揮ポイント・補給量は仮置き。"
        "根拠は docs/research/gazala-1942-05.md。作り直しは tools/scenarios/build_gazala_1942_05_27.py。"
    ),
    packs=PACKS,
    sides=[("ax", "枢軸軍", "de"), ("br", "英連邦軍", "uk")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("ax", 24), ("br", 24)]),
    # 5月末の砂漠:晴れ(砂嵐は表していない。TODO(要裏取り))
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.0), ("minHoursBetweenChanges", 6), ("improveChance", 0.5), ("allowed", ["clear"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[
        depot("ax-balbia", "ax", "w_balbia", 900, 250),
        depot("ax-segnali", "ax", "w_segnali", 600, 200),
        # 回り込んだ機甲の補給はビル・アケイムの南の長い道だけ(少なめ。史実でも燃料と弾が尽きかけた)
        depot("ax-south", "ax", "s_hakeim", 300, 120),
        depot("br-tobruk", "br", "e_tobruk", 1200, 500),
        depot("br-adem", "br", "e_adem", 700, 300),
    ],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=("br", "limited", "27〜29日、枢軸の機甲は英の機甲旅団・ナイツブリッジ・ビル・アケイムに阻まれてアクロマに届かず、燃料と弾が尽きかけて英の地雷原の中の「大釜」に籠った。英の機甲も大きく減った。第150旅団の箱は6月1日に落ち、ビル・アケイムは6月11日まで持ちこたえた。"),
)
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 枢軸 {count(units, reinforcements, 'ax')}・英 {count(units, reinforcements, 'br')})")
