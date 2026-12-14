#!/usr/bin/env python3
"""
ジュピター作戦・112高地 1944年7月10〜11日 のシナリオファイル(1人用 v0・概略図)を作る。

    python3 tools/scenarios/build_hill112_1944_07_10.py

出力: data/scenarios/hill112-1944-07-10.json

ユーザー判断(2026-12):1人用・2人用・4人用の作戦を6つずつ。これは1人用(指揮区分なし)。

カーンの南西、オドン川とオルヌ川の間の112高地を英第8軍団の第43(ウェセックス)歩兵師団が攻めた戦い。
10日 05:00、砲撃の後に第130旅団がエテルヴィルとフォンテーヌ=エトゥプフールへ、第129旅団が112高地の北の斜面へ出た。
エテルヴィルは朝のうちに取れたが、マルトは持ち主が何度も替わって独の手に残り、高地の頂は一日じゅう奪い合った。
夜、第5コーンウォール軽歩兵大隊が頂の小さな森に入ったが、11日の朝に第102SS重戦車大隊のティーガーと第10SS装甲師団の反撃で失った。
頂は8月4日まで独の手にあった。

部隊は国ごとの実数の編制表。英は大隊、独は大隊。根拠と残りの裏取りは docs/research/hill112-1944-07.md。
地名の位置は記憶の緯度経度の概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り):出典候補 Saunders『Hill 112』、
Reynolds『Sons of the Reich』、Wikipedia『Operation Jupiter (1944)』、Latimer「Operation Jupiter」(Warfare History Network)。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, hold, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/hill112-1944-07-10.json"

PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "ww2-1944-us-de", "de", "uk"]),
        ("toe", ["ww1-korea-generic", "ww2-1944-us-de", "de", "uk"]),
    ]
)

# 16km × 12km(250m のセル 64 × 48)。origin は地図の真ん中
S = Sketch(origin=(49.130, -0.455), cols=64, rows=48, cell=250)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("hill112", ("112高地", 49.128, -0.485)),
        ("baron", ("バロン=シュル=オドン", 49.138, -0.503)),
        ("fontaine", ("フォンテーヌ=エトゥプフール", 49.146, -0.455)),
        ("eterville", ("エテルヴィル", 49.143, -0.427)),
        ("maltot", ("マルト", 49.126, -0.440)),
        ("esquay", ("エスケ=ノートルダム", 49.114, -0.503)),
        ("feuguerolles", ("フーゲロル(オルヌ川の橋)", 49.112, -0.398)),
        ("verson", ("ヴェルソン", 49.157, -0.452)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("H", "hill")
S.terrain("F", "forest")
S.terrain("R", "river")
S.terrain("T", "town")
# オドン川(北。英の出発線の後ろ)とオルヌ川(東の端)。どちらも概略
S.line([at(49.120, -0.560), at(49.135, -0.520), at(49.148, -0.490), at(49.158, -0.455), at(49.165, -0.420)], "R", 0)
S.line([at(49.180, -0.385), at(49.140, -0.392), at(49.100, -0.400), at(49.080, -0.395)], "R", 0)
# 112高地の広い頂と、頂の小さな森(「十字の森」)
S.mark(P["hill112"], "H", 4)
S.mark(at(49.127, -0.482), "F", 1)
for k in ("baron", "fontaine", "eterville", "maltot", "esquay", "feuguerolles", "verson"):
    S.mark(P[k], "T", 1 if k in ("eterville", "maltot", "verson") else 0)
S.fill_terrain(seed=1944071001, hill=0.05, forest=0.07, scale_m=1500, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "n_edge": S.snap((P["verson"][0], S.height)),
    "nw_edge": S.snap((0, S.height - 1500)),
    "s_edge": S.snap((P["hill112"][0], 0)),
    "se_edge": S.snap((P["feuguerolles"][0] + 1500, 0)),
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("n_edge", "verson"), ("verson", "fontaine"), ("fontaine", "eterville"), ("eterville", "maltot"), ("maltot", "feuguerolles"),
    ("nw_edge", "baron"), ("baron", "hill112"), ("hill112", "maltot"), ("hill112", "esquay"), ("esquay", "s_edge"),
    ("fontaine", "hill112"), ("baron", "fontaine"), ("feuguerolles", "se_edge"), ("maltot", "s_edge"),
]:
    S.road(a, b)

# 時間:10日 05:00〜11日 21:00。昼は 05:00〜22:00(夏のノルマンディー)、夜は7時間を1ターン
D = Days("1944-07-10", 5, 5, 22, 2)

BR = [
    # ======== 第43(ウェセックス)歩兵師団。第129旅団(112高地)・第130旅団(エテルヴィル・マルト)。TODO(要裏取り):大隊の出発位置 ========
    unit("br-4soml", "br", "uk-inf-bn-1944", at(49.142, -0.492), 180, name="第4サマセット軽歩兵大隊(第129旅団)", training="regular"),
    unit("br-4wilts", "br", "uk-inf-bn-1944", at(49.143, -0.478), 180, name="第4ウィルトシャー大隊(第129旅団)", training="regular"),
    unit("br-5wilts", "br", "uk-inf-bn-1944", at(49.150, -0.485), 180, name="第5ウィルトシャー大隊(第129旅団)", training="regular"),
    unit("br-5dorset", "br", "uk-inf-bn-1944", at(49.155, -0.440), 180, name="第5ドーセット大隊(第130旅団)", training="regular"),
    unit("br-4dorset", "br", "uk-inf-bn-1944", at(49.155, -0.428), 180, name="第4ドーセット大隊(第130旅団)", training="regular"),
    unit("br-7hamps", "br", "uk-inf-bn-1944", at(49.160, -0.450), 180, name="第7ハンプシャー大隊(第130旅団)", training="regular"),
    unit("br-7soml", "br", "uk-inf-bn-1944", at(49.160, -0.478), 180, "column", name="第7サマセット軽歩兵大隊(第214旅団)", training="regular"),
    unit("br-1worcs", "br", "uk-inf-bn-1944", at(49.163, -0.462), 180, "column", name="第1ウスターシャー大隊(第214旅団)", training="regular"),
    unit("br-5dcli", "br", "uk-inf-bn-1944", at(49.165, -0.490), 180, "column", name="第5コーンウォール公軽歩兵大隊(第214旅団)", training="regular"),
    # ======== 第31戦車旅団(チャーチル)と第4機甲旅団の一部 ========
    unit("br-7rtr", "br", "uk-churchill-regt-1944", at(49.150, -0.470), 180, name="第7王立戦車連隊(第31戦車旅団。チャーチル)", training="regular"),
    unit("br-9rtr", "br", "uk-churchill-regt-1944", at(49.153, -0.432), 180, name="第9王立戦車連隊(第31戦車旅団。チャーチル)", training="regular"),
    unit("br-44rtr", "br", "uk-armd-regt-sherman-1944", at(49.160, -0.505), 180, "column", name="第44王立戦車連隊(第4機甲旅団。シャーマン)", training="veteran"),
    # ======== 砲兵(師団砲兵と第8軍団の砲兵群。TODO(要裏取り):連隊の数) ========
    unit("br-94fd", "br", "uk-field-regt-25pdr", at(49.168, -0.470), 180, name="第94野砲連隊(第43師団砲兵)"),
    unit("br-112fd", "br", "uk-field-regt-25pdr", at(49.170, -0.445), 180, name="第112野砲連隊(第43師団砲兵)"),
    unit("br-179fd", "br", "uk-field-regt-25pdr", at(49.170, -0.495), 180, name="第179野砲連隊(第43師団砲兵)"),
    unit("br-agra", "br", "uk-field-regt-25pdr", at(49.175, -0.460), 180, name="第8軍団の砲兵群(中砲を25ポンド砲で代える)"),
    unit("br-59atk", "br", "uk-atk-regt-1944", at(49.158, -0.465), 180, name="第59対戦車連隊(第43師団)"),
]
units = list(BR)

DE = [
    # ======== 第10SS装甲師団「フルンツベルク」(ハルメル)。第21SS装甲擲弾兵連隊=112高地、第22=マルト・エテルヴィル ========
    unit("de-21-1", "de", "de-pzgr-bn-1944", at(49.130, -0.490), 0, name="第21SS装甲擲弾兵連隊の第1大隊(112高地)", training="regular", entrenchment=2),
    unit("de-21-2", "de", "de-pzgr-bn-1944", at(49.136, -0.470), 0, name="第21SS装甲擲弾兵連隊の第2大隊(高地の東の斜面)", training="regular", entrenchment=2),
    unit("de-21-3", "de", "de-pzgr-bn-1944", at(49.118, -0.498), 0, name="第21SS装甲擲弾兵連隊の第3大隊(エスケ)", training="regular", entrenchment=1),
    unit("de-22-1", "de", "de-pzgr-bn-1944", at(49.143, -0.430), 0, name="第22SS装甲擲弾兵連隊の第1大隊(エテルヴィル)", training="regular", entrenchment=2, strength=0.7),
    unit("de-22-2", "de", "de-pzgr-bn-1944", at(49.127, -0.442), 0, name="第22SS装甲擲弾兵連隊の第2大隊(マルト)", training="regular", entrenchment=2),
    unit("de-22-3", "de", "de-pzgr-bn-1944", at(49.145, -0.457), 0, name="第22SS装甲擲弾兵連隊の第3大隊(フォンテーヌ)", training="regular", entrenchment=1, strength=0.6),
    unit("de-10pz", "de", "de-pz4-abt-1944", at(49.118, -0.470), 0, name="第10SS戦車連隊の第2大隊(IV号)", training="regular", strength=0.8),
    unit("de-102", "de", "de-tiger-abt-1943", at(49.110, -0.485), 0, name="第102SS重戦車大隊(ティーガー)", training="veteran"),
    unit("de-10art", "de", "de-art-regt-1944", at(49.100, -0.460), 0, name="第10SS砲兵連隊"),
    unit("de-werfer", "de", "de-werfer-regt-1943", at(49.098, -0.440), 0, name="第8ネーベルヴェルファー旅団の連隊"),
    unit("de-10pzjg", "de", "de-pak-abt-1944", at(49.115, -0.450), 0, name="第10SS戦車駆逐大隊", training="regular"),
]
units += DE

reinforcements = [
    # 独の手当て:第9SS装甲師団「ホーエンシュタウフェン」の装甲擲弾兵と戦車、第102SS重戦車大隊の残り(TODO(要裏取り):着いた時刻と兵力)
    reinforcement("de-9ss-19", "de", "de-pzgr-bn-1944", EDGES["s_edge"], 0, D.turn(1, 11), "第19SS装甲擲弾兵連隊の大隊(第9SS装甲師団)", training="regular", strength=0.8),
    reinforcement("de-9ss-20", "de", "de-pzgr-bn-1944", EDGES["se_edge"], 330, D.turn(1, 14), "第20SS装甲擲弾兵連隊の大隊(第9SS装甲師団)", training="regular", strength=0.8),
    reinforcement("de-9ss-pz", "de", "de-pz4-abt-1944", EDGES["s_edge"], 0, D.turn(1, 16), "第9SS戦車連隊の大隊(第9SS装甲師団)", training="regular", strength=0.7),
    reinforcement("de-102-2", "de", "de-tiger-abt-1943", EDGES["s_edge"], 0, D.turn(2, 5), "第102SS重戦車大隊の第2中隊(11日の朝の反撃)", training="veteran", strength=0.5),
    # 英:第46(ハイランド)旅団の大隊(11日。TODO(要裏取り))
    reinforcement("br-46-a", "br", "uk-inf-bn-1944", EDGES["n_edge"], 180, D.turn(2, 6), "第46(ハイランド)旅団の大隊(第15師団から)", training="regular"),
]

objectives = [
    objective("hill112", "112高地の頂", P["hill112"], 3, "de", 600),
    objective("eterville", "エテルヴィル", P["eterville"], 1, "de", 500),
    objective("fontaine", "フォンテーヌ=エトゥプフール", P["fontaine"], 1, "de", 500),
    objective("maltot", "マルト", P["maltot"], 2, "de", 500),
    objective("baron", "バロン=シュル=オドン", P["baron"], 1, "br", 500),
]
HOLDS = [hold(o["id"], o["weight"]) for o in objectives]
victory = L(
    [
        (
            "br",
            side_victory(
                HOLDS + [enemy_loss(2, 0.35, "de-loss")],
                (8, ["hold:hill112", "hold:maltot"]),
                (5, ["hold:hill112"]),
                urgency=1.0,
            ),
        ),
        (
            "de",
            side_victory(
                HOLDS + [enemy_loss(2, 0.25, "br-loss")],
                (7, ["hold:hill112", "hold:maltot", "hold:eterville"]),
                (4, ["hold:hill112"]),
            ),
        ),
    ]
)

FORMATIONS = [
    ("br-8c", "第8軍団(オコナー)", "br", None, ["br-agra"]),
    ("br-43", "第43(ウェセックス)歩兵師団(トーマス)", "br", "br-8c", ["br-94fd", "br-112fd", "br-179fd", "br-59atk"]),
    ("br-129", "第129歩兵旅団", "br", "br-43", ["br-4soml", "br-4wilts", "br-5wilts"]),
    ("br-130", "第130歩兵旅団", "br", "br-43", ["br-5dorset", "br-4dorset", "br-7hamps"]),
    ("br-214", "第214歩兵旅団", "br", "br-43", ["br-7soml", "br-1worcs", "br-5dcli"]),
    ("br-31tb", "第31戦車旅団", "br", "br-8c", ["br-7rtr", "br-9rtr"]),
    ("br-4ab", "第4機甲旅団", "br", "br-8c", ["br-44rtr"]),
    ("br-46", "第46(ハイランド)旅団", "br", "br-8c", ["br-46-a"]),
    ("de-2sspk", "第2SS装甲軍団(ビットリヒ)", "de", None, ["de-102", "de-102-2", "de-werfer"]),
    ("de-10ss", "第10SS装甲師団「フルンツベルク」(ハルメル)", "de", "de-2sspk", ["de-10pz", "de-10art", "de-10pzjg"]),
    ("de-21", "第21SS装甲擲弾兵連隊", "de", "de-10ss", ["de-21-1", "de-21-2", "de-21-3"]),
    ("de-22", "第22SS装甲擲弾兵連隊", "de", "de-10ss", ["de-22-1", "de-22-2", "de-22-3"]),
    ("de-9ss", "第9SS装甲師団「ホーエンシュタウフェン」", "de", "de-2sspk", ["de-9ss-19", "de-9ss-20", "de-9ss-pz"]),
]

# 大隊で表した師団・援軍の一部だけの師団には師団直轄の部隊を足さない
__import__("divisional_troops").SKIP["hill112-1944-07-10"] = {
    "第9SS装甲師団「ホーエンシュタウフェン」", "第9SS装甲師団", "第15師団",
}

scenario = write_scenario(
    OUT,
    sid="hill112-1944-07-10",
    name="ジュピター作戦・112高地 1944年7月10〜11日(1人用 v0・概略図)",
    description=(
        "カーンの南西、オドン川とオルヌ川の間の112高地。第43(ウェセックス)歩兵師団はチャーチル戦車とともに、"
        "第10SS装甲師団が守る高地の頂と、東のエテルヴィル・マルトを攻める。頂を取っても、南の斜面から見下ろす"
        "ティーガーと第9SS装甲師団の反撃に耐えられるか。英・独とも大隊、16×12km。"
    ),
    notes=(
        "1人用 v0(ユーザー判断 2026-12)。地名の位置・川・森は概略、部隊の位置・戦力・時刻の多くは TODO(要裏取り)。"
        "第8軍団の中砲は25ポンド砲の連隊で代える。勝利条件・指揮ポイント・補給量・航空は仮置き。根拠は docs/research/hill112-1944-07.md。"
        "作り直しは tools/scenarios/build_hill112_1944_07_10.py。"
    ),
    packs=PACKS,
    sides=[("br", "イギリス軍", "uk"), ("de", "ドイツ軍", "de")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("br", 10), ("de", 9)]),
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.04), ("minHoursBetweenChanges", 6), ("improveChance", 0.6), ("allowed", ["clear", "overcast"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[
        depot("br-odon", "br", "n_edge", 700, 200, 300, 80),
        depot("de-south", "de", "s_edge", 350, 90, 120, 30),
    ],
    formation_spec=FORMATIONS,
    commands=[],
    outcome=(
        "de",
        "limited",
        "第130旅団は朝のうちにエテルヴィルを取ったが、マルトは何度も持ち主が替わって独の手に残った。第129旅団は高地の北の斜面で止まり、"
        "夜に頂の森へ入った第5コーンウォール公軽歩兵大隊は11日の朝、ティーガーと第10SS装甲師団の反撃で壊滅した。"
        "第43師団の損害は約2,000人。頂は8月4日まで独の手にあった。",
    ),
)

# 航空司令部(盤の外)。第2戦術空軍のタイフーンが昼じゅう飛んだ(TODO(要裏取り):この日の出撃数)。独の航空は少ない(仮置き)
add_air_forces(
    scenario,
    [
        (
            "br-2taf", "br", "第2戦術空軍(第83群)", 60000,
            [("typhoon", "タイフーン", "gen_air_attack", 72), ("spitfire", "スピットファイア", "gen_air_fighter", 72), ("recce", "写真偵察", "gen_air_recon", 12)],
            (0.2, 0.4),
            "機数・出撃数は TODO(要裏取り)。仮置き",
        ),
        (
            "de-lf3", "de", "第3航空艦隊(第2戦闘機軍団)", 150000,
            [("jg", "戦闘機(Fw 190・Bf 109)", "gen_air_fighter", 40)],
            (0.1, 0.3),
            "連合の制空のため昼はほとんど飛べなかった。仮置き",
        ),
    ],
)
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 英 {count(scenario['units'], scenario['rules']['reinforcements'], 'br')}・独 {count(scenario['units'], scenario['rules']['reinforcements'], 'de')})")
