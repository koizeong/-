#!/usr/bin/env python3
"""
アルンヘム橋 1944年9月18〜20日 のシナリオファイル(v0・概略図)を作る。

    python3 tools/scenarios/build_arnhem_1944_09_18.py

出力: data/scenarios/arnhem-1944-09-18.json

マーケット・ガーデン作戦の英第1空挺師団(アーカート)。降下の翌朝から。
17日の夜にフロスト中佐の第2空挺大隊が道路橋の北の端に着き、周りの家に立てこもった。降下地帯から町へ進んだ第1・第3空挺大隊は、
第9SS装甲師団「ホーエンシュタウフェン」の阻止線(戦闘団シュピンドラー)にぶつかって聖エリザベート病院のあたりで止まった。
18日の午後に第4空挺旅団が2回目の降下で降りる。独軍は南から橋を渡ってくるグレーブナーの偵察大隊、東から第10SS の戦闘団ブリンクマンで橋の英兵を囲む。
部隊は国ごとの実数の編制表。この環境では資料を確かめていない。位置・兵力・戦力の割合・着いた時刻の多くは TODO(要裏取り)。
根拠と残りの裏取りは docs/research/arnhem-1944-09.md。大地図のマーケット・ガーデン作戦(market-garden-1944-09-17)の北の端を大隊の大きさで描き直したもの。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import apply_names, formations, objective, Sketch, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/arnhem-1944-09-18.json"

S = Sketch(origin=(51.995, 5.85), cols=72, rows=36)  # 18km × 9km

# 町と場所(緯度, 経度)。座標は町の記事とマーケット・ガーデン作戦の大地図と同じ概略(TODO(要裏取り):1944年の地図で確かめる)
PLACES = L(
    [
        ("bridge", ("アルンヘムの道路橋(北の端)", 51.979, 5.911)),
        ("arnhem", ("アルンヘムの町", 51.985, 5.902)),
        ("hospital", ("聖エリザベート病院", 51.987, 5.885)),
        ("denbrink", ("デン・ブリンク", 51.993, 5.888)),
        ("oosterbeek", ("オーステルベーク", 51.989, 5.835)),
        ("hartenstein", ("ハルテンシュタイン(師団司令部)", 51.991, 5.828)),
        ("wolfheze", ("ヴォルフヘーゼ", 51.995, 5.792)),
        ("renkum", ("レンクムの荒れ地(降下地帯)", 51.990, 5.765)),
        ("ginkel", ("ヒンケルの荒れ地(第2降下地帯)", 52.025, 5.725)),
        ("heveadorp", ("ヘフェアドルプの渡し", 51.980, 5.811)),
        ("velp", ("フェルプ", 51.995, 5.975)),
    ]
)
P = {k: S.at(v[1], v[2]) for k, v in PLACES.items()}
BR, AR, HO, DB, OO, HA, WO, RE, GI, HE, VE = (P[k] for k in PLACES)

# 北:森の多い砂の丘(ヴェルウェ)。降下地帯の荒れ地は開けている(森の縁は概略)
S.terrain("F", "forest")
S.rect(S.offset(RE, -4000, 800), S.offset(DB, 0, 6000), "F")
S.terrain("P", "plain")
for p, r in ((RE, 4), (GI, 4), (WO, 1)):
    S.mark(p, "P", r)
# ネーデルライン川:町の南を西から東へ(線は概略)。南岸は低い牧草地(ベトゥーヴェ)
S.terrain("T", "town")
S.line([HO, AR, BR], "T", 1)
S.line([OO, HA], "T", 1)
S.mark(VE, "T", 1)
S.mark(DB, "T", 0)
S.mark(WO, "T", 0)
# 川は町の後に引く(町の帯が川をふさがないように)
S.terrain("W", "large_river")
RHINE = [S.at(51.972, 5.700), S.at(51.976, 5.760), S.at(51.978, 5.810), S.at(51.980, 5.860), S.at(51.9755, 5.911), S.at(51.968, 5.960), S.at(51.966, 5.990)]
S.line(RHINE, "W", 0)
S.line([S.offset(q, 0, -250) for q in RHINE], "W", 0)  # 斜めのすき間をふさぐ(川幅は約 250m)

SB = S.snap((BR[0], BR[1] - 1500))  # 橋の南の端の先(エルスト・ナイメーヘン方面への道)
for k in P:
    S.node(k, P[k])
S.node("s_bridge", SB)
S.node("s_edge", S.snap((BR[0] - 1000, 0)))  # 南:エルスト・ナイメーヘン(独のグレーブナー、のちの英第30軍団の方角)
S.node("e_edge", S.snap((S.width, VE[1])))  # 東:フェルプ・ツトフェン方面(第10SS)
S.node("ne_edge", S.snap((S.width - 3000, S.height)))  # 北東:アペルドールン方面(第9SS の本隊)
S.node("w_edge", S.snap((0, RE[1] + 800)))  # 西:エーデ・ヴァーゲニンゲン方面(戦闘団フォン・テッタウ)
S.node("nw_edge", S.snap((GI[0], S.height)))
for a, b in [
    ("w_edge", "renkum"), ("renkum", "wolfheze"), ("renkum", "oosterbeek"), ("wolfheze", "oosterbeek"), ("oosterbeek", "hartenstein"),
    ("hartenstein", "wolfheze"), ("oosterbeek", "heveadorp"), ("oosterbeek", "hospital"), ("wolfheze", "denbrink"), ("denbrink", "hospital"),
    ("hospital", "arnhem"), ("arnhem", "bridge"), ("bridge", "s_bridge"), ("s_bridge", "s_edge"), ("arnhem", "velp"), ("velp", "e_edge"),
    ("denbrink", "ne_edge"), ("arnhem", "ne_edge"), ("ginkel", "wolfheze"), ("ginkel", "nw_edge"), ("ginkel", "w_edge"),
]:
    S.road(a, b)

# 時間:18日 07:00 から。昼は 07:00〜20:00 の13ターン、夜は 20:00〜翌07:00 の1ターン(11時間)。3日間
# TODO(要裏取り):日の出・日の入り(9月中旬のオランダ)
DAY = 13
NIGHT_HOURS = 11
MAX_TURNS = DAY + 1 + DAY + 1 + DAY

units = [
    # ===== 英:第1空挺師団(アーカート)=====
    # 橋の北の端:第2空挺大隊と旅団司令部・工兵・第3大隊の C 中隊ほか(約740人。TODO(要裏取り):数)
    unit("uk-2para", "uk", "uk-para-bn-1944", S.offset(BR, -100, 250), 180, strength=0.8, training="elite", entrenchment=1, ammo=0.7),
    unit("uk-bridge-mix", "uk", "uk-para-bn-1944", S.offset(BR, -400, 300), 90, strength=0.35, training="veteran", entrenchment=1, ammo=0.7),
    # 町へ向かう第1・第3空挺大隊:病院の西と北で止められた
    unit("uk-3para", "uk", "uk-para-bn-1944", S.offset(HO, -900, -100), 90, strength=0.7, training="veteran", ammo=0.7),
    unit("uk-1para", "uk", "uk-para-bn-1944", S.offset(DB, -1500, 400), 90, strength=0.7, training="veteran", ammo=0.7),
    # 降下地帯を守る第1空輸旅団と、偵察中隊・空挺軽砲兵連隊
    unit("uk-kosb", "uk", "uk-airlanding-bn-1944", S.offset(GI, 500, -800), 270, strength=0.9, training="veteran"),
    unit("uk-border", "uk", "uk-airlanding-bn-1944", S.offset(RE, -500, 0), 270, strength=0.9, training="veteran"),
    unit("uk-staffs", "uk", "uk-airlanding-bn-1944", S.offset(OO, 500, 200), 90, strength=0.9, training="veteran"),
    unit("uk-recon", "uk", "uk-ab-recon-sqn-1944", S.offset(WO, 500, 600), 45, strength=0.7, training="veteran"),
    unit("uk-ltregt", "uk", "uk-ab-lt-regt-1944", S.offset(OO, -300, -300), 90, strength=0.9, indirectAmmo=0.6),
    # ===== 独:第2SS装甲軍団(ビットリヒ)=====
    # 第9SS装甲師団「ホーエンシュタウフェン」(ハルツァー)。オランダで建て直し中の弱った師団で、戦闘団に分けた(戦力は**仮置き**)
    unit("de-spindler-1", "de", "de-pzgr-bn-1944", S.offset(HO, 400, 200), 270, strength=0.75, training="veteran", entrenchment=2),
    unit("de-spindler-2", "de", "de-pzgr-bn-1944", S.offset(DB, 300, 400), 270, strength=0.75, training="veteran", entrenchment=2),
    unit("de-moeller", "de", "de-pi-bn-1944", S.offset(HO, 600, -500), 270, strength=0.6, training="veteran", entrenchment=1),
    # 町の西の阻止線には、急いで集めた警報部隊(空軍・海軍の地上要員、高射砲を地上へ向けた砲列)が加わった(戦闘団ハルダー・グロップほか。TODO(要裏取り))
    unit("de-harder", "de", "de-gr-bn-1944", S.offset(DB, 200, -400), 270, strength=0.6, entrenchment=1),
    unit("de-flak-ground", "de", "de-flak-abt-1944", S.offset(AR, -300, 600), 270, strength=0.5, entrenchment=1),
    unit("de-9ss-mortar", "de", "de-art-regt-1944", S.offset(AR, 1500, 2500), 250, strength=0.4),
    unit("de-allworden", "de", "de-pak-abt-1944", S.offset(DB, 800, 1200), 225, strength=0.6, training="veteran"),
    unit("de-krafft", "de", "de-gr-bn-1944", S.offset(WO, 1500, 400), 270, strength=0.7),
    unit("de-bridge-flak", "de", "de-flak-abt-1944", S.offset(BR, 700, 500), 270, strength=0.3),
    unit("de-tettau", "de", "de-gr-1944", S.offset(GI, -1500, -1500), 90, strength=0.55, training="green"),
]

objectives = [
    objective("bridge", "アルンヘムの道路橋(北の端)", BR, 3, "uk", 400),
    objective("arnhem", "アルンヘムの町", AR, 1, "de", 500),
    objective("oosterbeek", "オーステルベーク", OO, 2, "uk", 700),
    objective("ginkel", "ヒンケルの荒れ地(第2降下地帯)", GI, 1, "uk", 800),
]

S.fill_terrain(19440918, hill=0.05, forest=0.06, scale_m=2000, keep=[(u["x"], u["y"]) for u in units] + [(o["x"], o["y"]) for o in objectives])


def rein(turn, uid, side, toe, p, facing, **extra):
    q = S.snap(p)
    return L([("turn", turn), ("id", uid), ("side", side), ("toe", toe), ("x", q[0]), ("y", q[1]), ("facing", facing)] + list(extra.items()))


reinforcements = [
    # 独:グレーブナーの第9SS偵察大隊は南へ橋を渡った後、18日の朝に戻って橋を渡ろうとして撃ち崩された(TODO(要裏取り):時刻 09:30 ごろ)
    rein(3, "de-graebner", "de", "de-pzgr-bn-1944", (SB[0], SB[1] - 1000), 0, strength=0.6, training="veteran"),
    # 第10SS装甲師団「フルンツベルク」の戦闘団ブリンクマンが東から橋の英兵を囲む
    rein(2, "de-brinkmann", "de", "de-pzgr-bn-1944", (S.width - 400, VE[1] - 800), 270, strength=0.8, training="veteran"),
    rein(3, "de-9ss-art", "de", "de-art-regt-1944", (S.width - 3000, S.height - 400), 225, strength=0.7),
    # 英:第4空挺旅団(ハケット)の2回目の降下。霧で遅れ、18日の15:00 ごろにヒンケルの荒れ地へ(TODO(要裏取り))
    rein(9, "uk-156para", "uk", "uk-para-bn-1944", S.offset(GI, 0, 400), 90, strength=0.7, training="veteran"),
    rein(9, "uk-10para", "uk", "uk-para-bn-1944", S.offset(GI, 600, -200), 90, strength=0.7, training="veteran"),
    rein(9, "uk-11para", "uk", "uk-para-bn-1944", S.offset(GI, -500, -300), 90, strength=0.7, training="veteran"),
    # 独:第280突撃砲旅団・ティーガーを持つ重戦車中隊・戦闘団クナウスト(19〜20日に着いた。ここでは19日に寄せた。TODO(要裏取り))
    rein(DAY + 2, "de-stug280", "de", "de-stug-brigade-1944", (S.width - 400, VE[1]), 270, strength=0.7),
    rein(DAY + 9, "de-knaust", "de", "de-gr-bn-1944", (S.width - 400, VE[1] + 1000), 270, strength=0.7),
    rein(DAY + 1 + 3, "de-tiger", "de", "de-tiger-abt-1943", (S.width - 400, VE[1] - 1000), 270, strength=0.3),
]

scenario = L(
    [
        ("id", "arnhem-1944-09-18"),
        ("name", "アルンヘム橋 1944年9月18〜20日(v0・概略図)"),
        (
            "description",
            "マーケット・ガーデン作戦の英第1空挺師団。降下の翌朝、フロストの第2空挺大隊は道路橋の北の端に立てこもり、町へ向かうほかの大隊は第9SS装甲師団の阻止線で止められている。"
            "英軍は橋の英兵のところへ道を開き、援軍の第30軍団が来るまで橋の北の端を守れば勝ち。独軍は橋とオーステルベークを取れば勝ち。",
        ),
        (
            "notes",
            "v0。町・川・森の位置は概略で、高地・森の一部は自動生成(史実の地形ではない)。英の無線が通じなかったこと、補給の投下の多くが独の手に落ちたこと、"
            "南からの第30軍団は表していない(地図の外)。部隊は国ごとの実数の編制表(定数)に戦力の割合を掛けた仮置き。勝利条件・指揮ポイント・補給量は仮置き。"
            "根拠は docs/research/arnhem-1944-09.md。作り直しは tools/scenarios/build_arnhem_1944_09_18.py。",
        ),
        ("packs", L([("rules", "ww1-korea"), ("branches", "ww1-korea"), ("weapons", ["ww1-korea-generic", "uk", "de"]), ("toe", ["ww1-korea-generic", "uk", "de"])])),
        ("sides", [L([("id", "uk"), ("name", "英軍")]), L([("id", "de"), ("name", "ドイツ軍")])]),
        ("time", L([("turnSeconds", 3600), ("stepSeconds", 60), ("startHour", 7), ("startDate", "1944-09-18")])),
        ("map", S.map()),
        ("roads", S.roads()),
        (
            "rules",
            L(
                [
                    ("maxTurns", MAX_TURNS),
                    ("objectives", objectives),
                    (
                        "victory",
                        L(
                            [
                                # 英:橋の北の端と町とオーステルベークで決定的、橋の北の端とオーステルベークで限定的
                                ("uk", L([("decisive", L([("required", ["bridge", "arnhem", "oosterbeek"])])), ("limited", L([("required", ["bridge", "oosterbeek"])])), ("urgency", 0.7)])),
                                # 独:橋とオーステルベークで決定的、橋だけで限定的(史実:橋は21日の朝に取り返し、オーステルベークの円陣は25日の夜に川を渡って退いた)
                                ("de", L([("decisive", L([("required", ["bridge", "oosterbeek"])])), ("limited", L([("required", ["bridge"])])), ("urgency", 0.7)])),
                            ]
                        ),
                    ),
                    ("commandPoints", L([("uk", 4), ("de", 4)])),
                    # 天候:朝は霧(2回目の降下が遅れた)、のち曇り
                    ("weather", L([("initial", "fog"), ("changeChancePerHour", 0.15), ("minHoursBetweenChanges", 2), ("improveChance", 0.7), ("allowed", ["clear", "overcast", "fog", "rain"])])),
                    ("night", L([("turn", DAY + 1), ("hours", NIGHT_HOURS), ("everyTurns", DAY + 1)])),
                    ("reinforcements", reinforcements),
                ]
            ),
        ),
        ("units", units),
        (
            "depots",
            [
                # 英:降下地帯の投下物資(多くは独の手に落ちた)。補給路は道路網の上で、橋の英兵には届きにくい
                L([("id", "uk-dz"), ("side", "uk"), ("nodeId", "renkum"), ("ammoT", 60), ("fuelT", 5), ("ammoPerDayT", 15), ("fuelPerDayT", 1)]),
                L([("id", "de-e"), ("side", "de"), ("nodeId", "e_edge"), ("ammoT", 120), ("fuelT", 40), ("ammoPerDayT", 50), ("fuelPerDayT", 15)]),
                L([("id", "de-ne"), ("side", "de"), ("nodeId", "ne_edge"), ("ammoT", 80), ("fuelT", 20), ("ammoPerDayT", 30), ("fuelPerDayT", 8)]),
                L([("id", "de-w"), ("side", "de"), ("nodeId", "w_edge"), ("ammoT", 40), ("fuelT", 5), ("ammoPerDayT", 15), ("fuelPerDayT", 2)]),
            ],
        ),
    ]
)
scenario["historicalOutcome"] = L(
    [
        ("winner", "de"),
        ("level", "limited"),
        ("summary", "ほかの大隊は町の西で撃ち崩され、橋の北の端へ届かなかった。フロストの部隊は3日と3晩守ったが、21日の朝までに弾が尽きて降伏した。師団の残りはオーステルベークの円陣で25日まで守り、夜に川を渡って退いた。"),
    ]
)
apply_names(scenario, {
    "uk-2para": "第2空挺大隊(フロスト)",
    "uk-bridge-mix": "橋の寄せ集め(第1空挺旅団司令部・工兵・第3大隊 C 中隊)",
    "uk-3para": "第3空挺大隊",
    "uk-1para": "第1空挺大隊",
    "uk-kosb": "第7キングズ・オウン・スコティッシュ・ボーダラーズ大隊",
    "uk-border": "第1ボーダー連隊大隊",
    "uk-staffs": "第2サウス・スタッフォードシャー連隊大隊",
    "uk-recon": "第1空挺偵察中隊",
    "uk-ltregt": "第1空挺軽砲兵連隊",
    "uk-156para": "第156空挺大隊",
    "uk-10para": "第10空挺大隊",
    "uk-11para": "第11空挺大隊",
    "de-spindler-1": "戦闘団シュピンドラー(病院)",
    "de-spindler-2": "戦闘団シュピンドラー(デン・ブリンク)",
    "de-allworden": "戦闘団フォン・アルヴェルデン(第9SS戦車駆逐大隊)",
    "de-moeller": "第9SS工兵大隊(メーラー)",
    "de-krafft": "SS 訓練大隊クラフト",
    "de-harder": "警報部隊(戦闘団ハルダー)",
    "de-flak-ground": "地上へ向けた高射砲(町の西)",
    "de-9ss-mortar": "第9SS砲兵連隊の一部",
    "de-bridge-flak": "橋の高射砲",
    "de-tettau": "戦闘団フォン・テッタウ",
    "de-graebner": "第9SS偵察大隊(グレーブナー)",
    "de-brinkmann": "戦闘団ブリンクマン(第10SS偵察大隊)",
    "de-9ss-art": "第9SS砲兵連隊",
    "de-stug280": "第280突撃砲旅団",
    "de-knaust": "戦闘団クナウスト",
    "de-tiger": "重戦車中隊(ティーガー)",
})
scenario["formations"] = formations(
    scenario,
    [
        ("uk-1ad", "第1空挺師団", "uk", None, ["uk-recon", "uk-ltregt"]),
        ("uk-1pb", "第1空挺旅団", "uk", "uk-1ad", ["uk-2para", "uk-bridge-mix", "uk-3para", "uk-1para"]),
        ("uk-1alb", "第1空輸旅団", "uk", "uk-1ad", ["uk-kosb", "uk-border", "uk-staffs"]),
        ("uk-4pb", "第4空挺旅団", "uk", "uk-1ad", ["uk-156para", "uk-10para", "uk-11para"]),
        ("de-iiss", "第2SS装甲軍団", "de", None, ["de-krafft", "de-bridge-flak", "de-tettau", "de-stug280", "de-knaust", "de-tiger"]),
        ("de-9ss", "第9SS装甲師団", "de", "de-iiss", ["de-spindler-1", "de-spindler-2", "de-moeller", "de-harder", "de-flak-ground", "de-9ss-mortar", "de-allworden", "de-graebner", "de-9ss-art"]),
        ("de-10ss", "第10SS装甲師団", "de", "de-iiss", ["de-brinkmann"]),
    ],
)

# 空挺師団の直轄(偵察・軽砲兵)は書いた。第9SS・第10SS は戦闘団に分かれていて、直轄の部隊を自動で足すと多すぎる
__import__("divisional_troops").SKIP["arnhem-1944-09-18"] = {"第1空挺師団", "第9SS装甲師団", "第10SS装甲師団", "第1空挺旅団", "第1空輸旅団", "第4空挺旅団"}
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {MAX_TURNS} ターン)")
