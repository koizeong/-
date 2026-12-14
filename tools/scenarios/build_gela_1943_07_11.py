#!/usr/bin/env python3
"""
ジェーラの反撃 1943年7月11日 のシナリオファイル(1人用 v0・概略図)を作る。

    python3 tools/scenarios/build_gela_1943_07_11.py

出力: data/scenarios/gela-1943-07-11.json

ユーザー判断(2026-12):1人用・2人用・4人用の作戦を6つずつ。これは1人用(指揮区分なし)。

シチリア上陸(ハスキー作戦)の翌日。ケッセルリングの命令で、ヘルマン・ゲーリング師団は11日の朝にジェーラの橋頭堡へ反撃した。
1つの戦車の縦隊はポンテ・オリーヴォの飛行場から国道117号を南へ、もう1つはニシェーミからピアーノ・ルーポの道の分かれへ。
西からはイタリアのリヴォルノ師団がジェーラの町を攻めた。米第1歩兵師団の第16・第26連隊戦闘団、ジェーラの町のレンジャー、
降りた空挺の兵は、艦砲射撃(巡洋艦ボイシ・サヴァンナと駆逐艦)と揚がったばかりの砲・戦車で、海岸の手前で戦車を止めた。
午後、グッツォーニは第16軍団に攻撃をやめさせ、ヘルマン・ゲーリング師団をカルタジローネへ下げた。

部隊は国ごとの実数の編制表。米は連隊・大隊、枢軸は連隊・大隊。レンジャーは米の1942年の歩兵連隊の3〜4割、
イタリアの第E機動群のルノー R35 は M13/40 の大隊の半分で代える。
根拠と残りの裏取りは docs/research/gela-1943-07.md。地名の位置は記憶の緯度経度の概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り):
出典候補 Garland・Smyth『Sicily and the Surrender of Italy』(米陸軍公刊戦史)8章、D'Este『Bitter Victory』、Wikipedia『Battle of Gela (1943)』。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, hold, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/gela-1943-07-11.json"

PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "ww2-1944-us-de", "us", "de", "it"]),
        ("toe", ["ww1-korea-generic", "ww2-1944-us-de", "us", "de", "it"]),
    ]
)

# 18km × 14km(250m のセル 72 × 56)。南は海
S = Sketch(origin=(37.085, 14.300), cols=72, rows=56, cell=250)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("gela", ("ジェーラの町", 37.066, 14.250)),
        ("piano_lupo", ("ピアーノ・ルーポの道の分かれ", 37.040, 14.330)),
        ("ponte_olivo", ("ポンテ・オリーヴォの飛行場", 37.118, 14.285)),
        ("priolo", ("カーサ・デル・プリオーロ", 37.070, 14.345)),
        ("niscemi_road", ("ニシェーミへの道(北東)", 37.130, 14.375)),
        ("butera_road", ("ブテーラへの道(北西)", 37.130, 14.200)),
        ("beach_e", ("東の海岸(第16連隊の揚がった浜)", 37.034, 14.305)),
        ("beach_w", ("ジェーラの浜(レンジャー)", 37.058, 14.245)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("H", "hill")
S.terrain("F", "forest")
S.terrain("T", "town")
S.terrain("S", "sea")
S.terrain("R", "river")
# 海岸線(西北西〜東南東。概略)。その南は海
coast = [at(37.070, 14.150), at(37.060, 14.230), at(37.050, 14.270), at(37.030, 14.310), at(37.010, 14.360), at(36.990, 14.410)]
for x in range(S.cols):
    for y in range(S.rows):
        px, py = x * S.cell + S.cell // 2, y * S.cell + S.cell // 2
        # 海岸線の y(線形の補間)
        for (ax, ay), (bx, by) in zip(coast, coast[1:]):
            if ax <= px <= bx:
                cy = ay + (by - ay) * (px - ax) / (bx - ax)
                if py < cy - 150:
                    S.mark((px, py), "S", 0)
                break
# ジェーラ川(町の東で海へ。概略)と北の高み(ニシェーミ・ブテーラの丘)
S.line([at(37.140, 14.300), at(37.100, 14.280), at(37.060, 14.265)], "R", 0)
S.line([at(37.140, 14.180), at(37.135, 14.260), at(37.140, 14.350), at(37.135, 14.400)], "H", 3)
S.mark(P["gela"], "T", 2)
S.mark(P["priolo"], "T", 0)
S.fill_terrain(seed=1943071101, hill=0.05, forest=0.03, scale_m=1500, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {"ne_edge": S.snap((S.width, S.height - 1500)), "n_edge": S.snap((P["ponte_olivo"][0], S.height)), "nw_edge": S.snap((0, S.height - 1500))}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("n_edge", "ponte_olivo"), ("ponte_olivo", "gela"), ("gela", "beach_w"), ("ne_edge", "niscemi_road"), ("niscemi_road", "priolo"),
    ("priolo", "piano_lupo"), ("piano_lupo", "beach_e"), ("piano_lupo", "gela"), ("nw_edge", "butera_road"), ("butera_road", "gela"),
    ("ponte_olivo", "priolo"),
]:
    S.road(a, b)

# 時間:11日 06:00〜21:00。昼だけの1日(15ターン)
D = Days("1943-07-11", 6, 6, 21, 1)

US = [
    # ======== 米第1歩兵師団(アレン)。TODO(要裏取り):大隊の位置 ========
    unit("us-16-1", "us", "us-ir-1942", at(37.055, 14.335), 0, name="第16歩兵連隊(ピアーノ・ルーポ)", training="veteran", strength=0.85, entrenchment=1),
    unit("us-26", "us", "us-ir-1942", at(37.080, 14.265), 0, name="第26歩兵連隊(ジェーラの北、国道117号)", training="veteran", strength=0.85, entrenchment=1),
    unit("us-rangers", "us", "us-ir-1942", at(37.068, 14.245), 270, name="ダービー部隊(第1・第4レンジャー大隊。ジェーラの町)", training="elite", strength=0.35, entrenchment=1),
    unit("us-505", "us", "us-pir-1944", at(37.065, 14.330), 0, name="第505落下傘歩兵連隊の降りた兵(散らばった。ピアーノ・ルーポの北)", training="elite", strength=0.25),
    unit("us-7fa", "us", "us-fa-bn-105", at(37.045, 14.300), 0, name="第7野砲大隊(揚がったばかり)", strength=0.6),
    unit("us-33fa", "us", "us-fa-bn-105", at(37.055, 14.260), 0, name="第33野砲大隊", strength=0.6),
    unit("us-ranger-cannon", "us", "us-afa-bn-m7", at(37.062, 14.250), 0, name="レンジャーの砲(イタリアの砲を奪ったもの・第83化学迫撃大隊を代える)", strength=0.4),
]
units = list(US)

AX = [
    # ======== ヘルマン・ゲーリング師団(コンラート)。2つの縦隊 ========
    unit("hg-pz-w", "ax", "de-pz-regt-1942", at(37.135, 14.290), 180, "column", name="ヘルマン・ゲーリング戦車連隊(西の縦隊。国道117号)", training="regular", strength=0.6),
    unit("hg-pg", "ax", "de-schuetzen-regt-1942", at(37.140, 14.300), 180, "column", name="ヘルマン・ゲーリング装甲擲弾兵連隊", training="green", strength=0.8),
    unit("hg-tiger", "ax", "de-tiger-abt-1942", at(37.135, 14.370), 225, "column", name="第504重戦車大隊の第2中隊(ティーガー。東の縦隊)", training="regular", strength=0.4),
    unit("hg-pz-e", "ax", "de-pz-regt-1942", at(37.140, 14.380), 225, "column", name="ヘルマン・ゲーリング戦車連隊の大隊(東の縦隊。ニシェーミから)", training="regular", strength=0.4),
    unit("hg-art", "ax", "de-pz-art-regt-1942", at(37.148, 14.320), 180, name="ヘルマン・ゲーリング砲兵連隊", strength=0.7),
    # ======== イタリア第6軍団のリヴォルノ師団と第E機動群 ========
    unit("it-33", "ax", "it-ir-1940", at(37.120, 14.200), 135, "column", name="第33歩兵連隊(リヴォルノ師団)", training="regular", strength=0.8),
    unit("it-34", "ax", "it-ir-1940", at(37.110, 14.185), 135, "column", name="第34歩兵連隊(リヴォルノ師団)", training="regular", strength=0.8),
    unit("it-28art", "ax", "it-art-regt-1942", at(37.130, 14.185), 135, name="第28砲兵連隊(リヴォルノ師団)", strength=0.8),
    unit("it-mge", "ax", "it-m13-bn-1941", at(37.120, 14.230), 180, "column", name="第E機動群(ルノー R35。M13/40 で代える)", training="green", strength=0.4),
]
units += AX

reinforcements = [
    # 米:第2機甲師団の B戦闘団の戦車(午後に揚がる)・第18歩兵連隊(予備)。TODO(要裏取り):揚がった時刻
    reinforcement("us-2ad-67", "us", "us-tank-bn-1944", P["beach_w"], 0, D.turn(1, 13), "第67機甲連隊の大隊(第2機甲師団 B戦闘団。M4)", training="regular", strength=0.5),
    reinforcement("us-18", "us", "us-ir-1942", P["beach_e"], 0, D.turn(1, 11), "第18歩兵連隊(予備から)", training="veteran", strength=0.9),
    reinforcement("us-32fa", "us", "us-fa-bn-105", P["beach_e"], 0, D.turn(1, 10), "第32野砲大隊", strength=0.8),
]

objectives = [
    objective("gela", "ジェーラの町", P["gela"], 3, "us", 600),
    objective("piano_lupo", "ピアーノ・ルーポの道の分かれ", P["piano_lupo"], 2, "us", 500),
    objective("beach_e", "東の海岸", P["beach_e"], 2, "us", 500),
    objective("ponte_olivo", "ポンテ・オリーヴォの飛行場", P["ponte_olivo"], 2, "ax", 600),
]
HOLDS = [hold(o["id"], o["weight"]) for o in objectives]
victory = L(
    [
        (
            "ax",
            side_victory(
                HOLDS + [enemy_loss(2, 0.35, "us-loss")],
                (7, ["hold:gela", "hold:beach_e"]),
                (4, ["hold:piano_lupo", "hold:ponte_olivo"]),
                urgency=1.0,
            ),
        ),
        (
            "us",
            side_victory(
                HOLDS + [enemy_loss(2, 0.3, "ax-loss")],
                (9, ["hold:gela", "hold:piano_lupo", "hold:ponte_olivo"]),
                (5, ["hold:gela", "hold:piano_lupo"]),
            ),
        ),
    ]
)

FORMATIONS = [
    ("us-2c", "米第2軍団(ブラッドレー)", "us", None, []),
    ("us-1id", "第1歩兵師団(アレン)", "us", "us-2c", ["us-16-1", "us-26", "us-18", "us-7fa", "us-33fa", "us-32fa"]),
    ("us-force-x", "ダービー部隊(レンジャー)", "us", "us-2c", ["us-rangers", "us-ranger-cannon"]),
    ("us-82", "第82空挺師団の第505落下傘歩兵連隊", "us", "us-2c", ["us-505"]),
    ("us-2ad", "第2機甲師団 B戦闘団", "us", "us-2c", ["us-2ad-67"]),
    ("ax-16c", "イタリア第16軍団", "ax", None, []),
    ("hg", "ヘルマン・ゲーリング師団(コンラート)", "ax", "ax-16c", ["hg-pz-w", "hg-pg", "hg-tiger", "hg-pz-e", "hg-art"]),
    ("it-livorno", "リヴォルノ師団", "ax", "ax-16c", ["it-33", "it-34", "it-28art"]),
    ("it-mge-f", "第E機動群", "ax", "ax-16c", ["it-mge"]),
]

# 揚がりかけの師団・一部だけの師団には師団直轄の部隊を足さない
__import__("divisional_troops").SKIP["gela-1943-07-11"] = {"第1歩兵師団", "第2機甲師団 B戦闘団", "第82空挺師団の第505落下傘歩兵連隊", "ヘルマン・ゲーリング師団", "リヴォルノ師団"}

scenario = write_scenario(
    OUT,
    sid="gela-1943-07-11",
    name="ジェーラの反撃 1943年7月11日(1人用 v0・概略図)",
    description=(
        "シチリア上陸の翌朝。ヘルマン・ゲーリング師団の戦車は北と北東から、イタリアのリヴォルノ師団は西から、"
        "揚がったばかりの米第1歩兵師団の橋頭堡を海へ追い落としにかかる。米軍は砲も戦車もまだ少ないが、沖の巡洋艦と駆逐艦の艦砲が届く。"
        "18×14km、昼だけの1日。"
    ),
    notes=(
        "1人用 v0(ユーザー判断 2026-12)。地名の位置・海岸線は概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り)。"
        "レンジャーは米の1942年の歩兵連隊の3〜4割、第E機動群の R35 は M13/40 の大隊の半分で代える。艦砲射撃・勝利条件・指揮ポイント・航空は仮置き。"
        "根拠は docs/research/gela-1943-07.md。作り直しは tools/scenarios/build_gela_1943_07_11.py。"
    ),
    packs=PACKS,
    sides=[("us", "アメリカ軍", "us"), ("ax", "枢軸軍(独・伊)", "de")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("us", 8), ("ax", 8)]),
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.0), ("minHoursBetweenChanges", 6), ("improveChance", 0.5)]),
    units=units,
    reinforcements=reinforcements,
    depots=[depot("us-beach", "us", "beach_e", 300, 80, 200, 50), depot("ax-north", "ax", "n_edge", 300, 100)],
    formation_spec=FORMATIONS,
    commands=[],
    outcome=(
        "us",
        "limited",
        "ヘルマン・ゲーリング師団の戦車は海岸の砂丘の手前まで迫ったが、艦砲射撃と揚がったばかりの砲・戦車、レンジャーと第16・第26連隊に止められた。"
        "リヴォルノ師団の攻撃はジェーラの町の前で崩れた。午後、グッツォーニは攻撃をやめさせ、ヘルマン・ゲーリング師団をカルタジローネへ下げた。"
        "ポンテ・オリーヴォの飛行場は12日に米軍が取った。",
    ),
    # 艦砲射撃(巡洋艦ボイシ・サヴァンナと駆逐艦。回数・門数は仮置き)
    extra_rules={"naval": L([("us", L([("gunfire", L([("missionsPerDay", 8), ("weapon", "naval_gun"), ("count", 12), ("rangeFromSeaM", 12000)]))]))])},
)

add_air_forces(
    scenario,
    [
        ("us-xii", "us", "第12航空支援軍団", 150000, [("fb", "戦闘爆撃機(A-36・P-40)", "gen_air_fighter_bomber", 36)], (0.1, 0.3), "マルタ・ゴゾ・チュニジアから。仮置き"),
        ("ax-lf2", "ax", "第2航空艦隊(シチリア)", 80000, [("jabo", "戦闘爆撃機(Fw 190・Bf 109)", "gen_air_fighter_bomber", 30), ("jg", "戦闘機", "gen_air_fighter", 30)], (0.2, 0.4), "沖の船を主に攻めた。仮置き"),
    ],
)
del scenario["rules"]["night"]
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 米 {count(scenario['units'], scenario['rules']['reinforcements'], 'us')}・枢軸 {count(scenario['units'], scenario['rules']['reinforcements'], 'ax')})")
