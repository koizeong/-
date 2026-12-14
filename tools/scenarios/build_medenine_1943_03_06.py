#!/usr/bin/env python3
"""
メドニンの戦い 1943年3月6日 のシナリオファイル(1人用 v0・概略図)を作る。

    python3 tools/scenarios/build_medenine_1943_03_06.py

出力: data/scenarios/medenine-1943-03-06.json

ユーザー判断(2026-12):1人用・2人用・4人用の作戦を6つずつ。これは1人用(指揮区分なし)。

ロンメルのアフリカでの最後の攻撃(カプリ作戦)。マレト線の前に出てきた英第8軍を叩こうと、第10・第15・第21装甲師団は
6日の朝、霧の中をマトマタの丘から東へ、メドニンの北西の高み(タジェラ・ケール)へ出た。
暗号の解読で攻撃を知ったモントゴメリーは、対戦車砲を数百門、隠して並べ、戦車は後ろに控えさせていた。
独の戦車は対戦車砲の幕に3度ぶつかって約50両を失い、夕方にメッセは攻撃をやめた。英は戦車を1両も失わなかったとされる。

部隊は国ごとの実数の編制表。英は旅団・連隊、枢軸は連隊。英の対戦車連隊は1944年の編制表(17ポンド砲)で代える
(メドニンでは6ポンド砲が主で、17ポンド砲は少数。TODO(要裏取り))。
根拠と残りの裏取りは docs/research/medenine-1943-03.md。地名の位置は記憶の緯度経度の概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り):
出典候補 Playfair『The Mediterranean and Middle East』4巻、Stevens『Bardia to Enfidaville』(NZ 公刊戦史)、Wikipedia『Battle of Medenine』。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, hold, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/medenine-1943-03-06.json"

PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "ww2-1942-de-su", "de", "uk", "it"]),
        ("toe", ["ww1-korea-generic", "ww2-1942-de-su", "de", "uk", "it"]),
    ]
)

# 20km × 16km(250m のセル 80 × 64)
S = Sketch(origin=(33.410, 10.430), cols=80, rows=64, cell=250)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("medenine", ("メドニン", 33.355, 10.505)),
        ("tadjera", ("タジェラ・ケール(高み)", 33.420, 10.455)),
        ("metameur", ("メタムール", 33.375, 10.470)),
        ("road_mareth", ("マレトへの道(北)", 33.470, 10.420)),
        ("pass", ("ハッルーフの峠(マトマタの丘の出口)", 33.400, 10.350)),
        ("wadi", ("ワディ・ゼス", 33.445, 10.390)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("H", "hill")
S.terrain("T", "town")
S.terrain("R", "river")
# 西の端はマトマタの丘。真ん中のタジェラ・ケールの高みと、北のワディ(涸れ川。概略)
S.rect((0, 0), (int(S.cell * 10), S.height), "H")
S.mark(P["tadjera"], "H", 3)
S.line([at(33.470, 10.340), at(33.445, 10.390), at(33.430, 10.470), at(33.440, 10.540)], "R", 0)
for k in ("medenine", "metameur"):
    S.mark(P[k], "T", 1 if k == "medenine" else 0)
S.fill_terrain(seed=1943030601, hill=0.05, forest=0.0, scale_m=2000, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {"w_edge": S.snap((0, P["pass"][1])), "n_edge": S.snap((P["road_mareth"][0], S.height)), "se_edge": S.snap((S.width, 1500))}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("n_edge", "road_mareth"), ("road_mareth", "tadjera"), ("tadjera", "metameur"), ("metameur", "medenine"), ("medenine", "se_edge"),
    ("w_edge", "pass"), ("pass", "metameur"), ("pass", "wadi"), ("wadi", "road_mareth"), ("wadi", "tadjera"),
]:
    S.road(a, b)

# 時間:6日 06:00〜18:00。昼だけの1日(12ターン)。朝は霧
D = Days("1943-03-06", 6, 6, 18, 1)

BR = [
    # ======== 第7機甲師団・第51(ハイランド)師団・NZ 師団の受け持ち(TODO(要裏取り):旅団の位置) ========
    unit("br-201g", "br", "uk-inf-bde-1942", at(33.425, 10.455), 315, name="第201近衛旅団(タジェラ・ケール)", training="veteran", entrenchment=2),
    unit("br-131", "br", "uk-inf-bde-1942", at(33.395, 10.440), 270, name="第131(クィーンズ)旅団(第7機甲師団)", training="veteran", entrenchment=2),
    unit("br-5nz", "br", "uk-inf-bde-1942", at(33.365, 10.455), 270, name="NZ 第5旅団(メドニンの西)", training="veteran", entrenchment=2),
    unit("br-154", "br", "uk-inf-bde-1942", at(33.455, 10.440), 315, name="第154旅団(第51ハイランド師団)", training="veteran", entrenchment=2),
    unit("br-atk-1", "br", "uk-atk-regt-1944", at(33.418, 10.445), 315, name="対戦車砲の幕(北。第7機甲師団の対戦車連隊)", training="veteran", entrenchment=2),
    unit("br-atk-2", "br", "uk-atk-regt-1944", at(33.398, 10.430), 270, name="対戦車砲の幕(中。第65対戦車連隊)", training="veteran", entrenchment=2),
    unit("br-atk-3", "br", "uk-atk-regt-1944", at(33.372, 10.445), 270, name="対戦車砲の幕(南。NZ 第7対戦車連隊)", training="veteran", entrenchment=2),
    unit("br-22-a", "br", "uk-armd-regt-1942", at(33.405, 10.480), 270, name="第22機甲旅団の連隊(後ろに控える)", training="veteran"),
    unit("br-22-b", "br", "uk-armd-regt-1942", at(33.385, 10.485), 270, name="第22機甲旅団の連隊(第2)", training="veteran"),
    unit("br-4lab", "br", "uk-armd-regt-1942", at(33.355, 10.490), 270, name="NZ 第4軽機甲旅団の連隊", training="veteran"),
    unit("br-7art", "br", "uk-divarty-25pdr", at(33.400, 10.495), 270, name="第7機甲師団の砲兵"),
    unit("br-nzart", "br", "uk-divarty-25pdr", at(33.360, 10.500), 270, name="NZ 師団の砲兵"),
    unit("br-51art", "br", "uk-field-regt-25pdr", at(33.445, 10.475), 315, name="第51師団の野砲連隊"),
]
units = list(BR)

AX = [
    # ======== アフリカ軍団(クラーマー)。第10・第15・第21装甲師団。戦車は合わせて約160両(TODO(要裏取り)) ========
    unit("de-10pz-pz", "ax", "de-pz-regt-1942", at(33.400, 10.355), 90, "column", name="第7戦車連隊(第10装甲師団)", training="veteran", strength=0.5),
    unit("de-10pz-86", "ax", "de-schuetzen-regt-1942", at(33.392, 10.345), 90, "column", name="第86装甲擲弾兵連隊(第10装甲師団)", training="veteran", strength=0.6),
    unit("de-21pz-pz", "ax", "de-pz-regt-1942", at(33.420, 10.365), 90, "column", name="第5戦車連隊(第21装甲師団)", training="veteran", strength=0.4),
    unit("de-21pz-104", "ax", "de-schuetzen-regt-1942", at(33.428, 10.355), 90, "column", name="第104装甲擲弾兵連隊(第21装甲師団)", training="veteran", strength=0.5),
    unit("de-15pz-pz", "ax", "de-pz-regt-1942", at(33.455, 10.395), 135, "column", name="第8戦車連隊(第15装甲師団)", training="veteran", strength=0.4),
    unit("de-15pz-115", "ax", "de-schuetzen-regt-1942", at(33.462, 10.405), 135, "column", name="第115装甲擲弾兵連隊(第15装甲師団)", training="veteran", strength=0.5),
    unit("de-90l", "ax", "de-ir-1942", at(33.470, 10.425), 180, name="第90軽師団の連隊(北から)", training="veteran", strength=0.5),
    unit("it-spezia", "ax", "it-ir-1940", at(33.475, 10.440), 180, name="スペツィア師団の連隊(北から)", training="regular", strength=0.6),
    unit("de-art-1", "ax", "de-pz-art-regt-1942", at(33.410, 10.335), 90, name="装甲師団の砲兵(第10・第21)", strength=0.7),
    unit("de-art-2", "ax", "de-pz-art-regt-1942", at(33.468, 10.400), 135, name="装甲師団の砲兵(第15)", strength=0.7),
    unit("it-art", "ax", "it-art-regt-1942", at(33.478, 10.410), 180, name="イタリア軍の砲兵", strength=0.6),
]
units += AX

reinforcements = [
    reinforcement("de-164", "ax", "de-ir-1942", EDGES["n_edge"], 180, D.turn(1, 10), "第164軽師団の連隊", training="regular", strength=0.6),
    reinforcement("br-guards-tk", "br", "uk-armd-regt-1942", EDGES["se_edge"], 315, D.turn(1, 12), "第8機甲旅団の連隊(南から)", training="regular", strength=0.8),
]

objectives = [
    objective("medenine", "メドニン", P["medenine"], 3, "br", 700),
    objective("tadjera", "タジェラ・ケールの高み", P["tadjera"], 3, "br", 600),
    objective("metameur", "メタムール", P["metameur"], 2, "br", 500),
    objective("pass", "ハッルーフの峠", P["pass"], 1, "ax", 500),
]
HOLDS = [hold(o["id"], o["weight"]) for o in objectives]
victory = L(
    [
        (
            "ax",
            side_victory(
                HOLDS + [enemy_loss(2, 0.15, "br-loss")],
                (7, ["hold:tadjera", "hold:metameur"]),
                # 第8軍に大きな出血を強いれば、陣地を取れなくても引き分けに持ち込める(史実では英の損害は約130人)
                (3, ["br-loss"]),
                urgency=1.0,
            ),
        ),
        (
            "br",
            side_victory(
                HOLDS + [enemy_loss(3, 0.3, "ax-loss")],
                (10, ["hold:medenine", "hold:tadjera", "hold:metameur", "ax-loss"]),
                (6, ["hold:medenine", "hold:tadjera"]),
            ),
        ),
    ]
)

FORMATIONS = [
    ("br-30c", "第30軍団(リース)", "br", None, ["br-51art", "br-154"]),
    ("br-7ad", "第7機甲師団", "br", "br-30c", ["br-131", "br-22-a", "br-22-b", "br-7art", "br-atk-1", "br-atk-2"]),
    ("br-201", "第201近衛旅団", "br", "br-30c", ["br-201g"]),
    ("br-nz", "ニュージーランド師団(フライバーグ)", "br", "br-30c", ["br-5nz", "br-4lab", "br-nzart", "br-atk-3"]),
    ("br-8ab", "第8機甲旅団", "br", "br-30c", ["br-guards-tk"]),
    ("ax-dak", "アフリカ軍団(クラーマー)", "ax", None, []),
    ("de-10pz", "第10装甲師団", "ax", "ax-dak", ["de-10pz-pz", "de-10pz-86", "de-art-1"]),
    ("de-21pz", "第21装甲師団", "ax", "ax-dak", ["de-21pz-pz", "de-21pz-104"]),
    ("de-15pz", "第15装甲師団", "ax", "ax-dak", ["de-15pz-pz", "de-15pz-115", "de-art-2"]),
    ("ax-north", "第90軽・第164軽・スペツィア師団の一部", "ax", "ax-dak", ["de-90l", "it-spezia", "it-art", "de-164"]),
]

# 戦力の落ちた装甲師団と、一部だけの師団・旅団には師団直轄の部隊を足さない
__import__("divisional_troops").SKIP["medenine-1943-03-06"] = {
    "第10装甲師団", "第21装甲師団", "第15装甲師団", "第7機甲師団", "ニュージーランド師団(フライバーグ)", "ニュージーランド師団",
}

scenario = write_scenario(
    OUT,
    sid="medenine-1943-03-06",
    name="メドニンの戦い 1943年3月6日(1人用 v0・概略図)",
    description=(
        "ロンメルのアフリカでの最後の攻撃。第10・第15・第21装甲師団は霧の朝、マトマタの丘から東へ出て、メドニンの前の英第8軍を叩きにかかる。"
        "暗号の解読で攻撃を知ったモントゴメリーは、対戦車砲の幕を隠して待っている。装甲師団は幕を破ってタジェラ・ケールの高みを取れるか。"
        "20×16km、昼だけの1日。"
    ),
    notes=(
        "1人用 v0(ユーザー判断 2026-12)。地名の位置・丘・ワディは概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り)。"
        "英の対戦車連隊は1944年の編制表(17ポンド砲)で代える(実際は6ポンド砲が主)。勝利条件・指揮ポイント・補給量・航空は仮置き。"
        "根拠は docs/research/medenine-1943-03.md。作り直しは tools/scenarios/build_medenine_1943_03_06.py。"
    ),
    packs=PACKS,
    sides=[("br", "イギリス軍(第8軍)", "uk"), ("ax", "枢軸軍(独・伊)", "de")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("br", 8), ("ax", 9)]),
    weather=L(
        [
            ("initial", "fog"),
            ("changeChancePerHour", 0.03),
            ("minHoursBetweenChanges", 4),
            ("improveChance", 0.7),
            ("allowed", ["fog"]),
            ("schedule", [L([("turn", D.turn(1, 9)), ("weather", "clear"), ("allowed", ["clear", "overcast"])])]),
        ]
    ),
    units=units,
    reinforcements=reinforcements,
    depots=[depot("br-medenine", "br", "se_edge", 500, 200, 200, 80), depot("ax-mareth", "ax", "n_edge", 300, 80), depot("ax-pass", "ax", "w_edge", 200, 80)],
    formation_spec=FORMATIONS,
    commands=[],
    outcome=(
        "br",
        "decisive",
        "独の装甲師団は朝の霧の中で英の陣地へ出たが、隠れた対戦車砲の幕に3度ぶつかって41〜52両を失い、夕方にメッセは攻撃をやめた。"
        "英の損害は約130人、戦車の損失はほとんどなかった。3日後、ロンメルはアフリカを去った。",
    ),
)
del scenario["rules"]["night"]

add_air_forces(
    scenario,
    [
        ("br-daf", "br", "西方砂漠空軍", 80000, [("kh", "キティホーク・ハリケーン", "gen_air_fighter_bomber", 48), ("sp", "スピットファイア", "gen_air_fighter", 24)], (0.2, 0.4), "霧が晴れてから。仮置き"),
        ("ax-fl", "ax", "アフリカ航空司令部", 100000, [("jabo", "Bf 109・Ju 87", "gen_air_dive_bomber", 24), ("jg", "Bf 109", "gen_air_fighter", 24)], (0.2, 0.4), "仮置き"),
    ],
)
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 英 {count(scenario['units'], scenario['rules']['reinforcements'], 'br')}・枢軸 {count(scenario['units'], scenario['rules']['reinforcements'], 'ax')})")
