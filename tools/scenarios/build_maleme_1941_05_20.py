#!/usr/bin/env python3
"""
クレタ島の戦い・マレメとガラタス 1941年5月20〜21日 のシナリオファイル(2人用 v0・概略図)を作る。

    python3 tools/scenarios/build_maleme_1941_05_20.py

出力: data/scenarios/maleme-1941-05-20.json

ユーザー判断(2026-12):1人用と4人用の大地図の中間の規模で、2人用の作戦を作る。各陣営2つの指揮区分。

メルクール作戦の初日と2日目。5月20日の朝、突撃連隊(西集団)はグライダーと落下傘でマレメの飛行場のまわりに降り、
第3降下猟兵連隊(中央集団)はガラタスの南の「監獄の谷」に降りた。飛行場と107高地はニュージーランド第5旅団の
第22大隊(アンドリュー)が守ったが、中隊どうしの連絡が切れ、マチルダ2両の逆襲も失敗し、アンドリューは夜に高地を捨てて
第21大隊の方へ下がった。21日、独は107高地と飛行場を押さえ、山岳猟兵の輸送機が砲火の下の飛行場へ降り始めた。

根拠と残りの裏取りは docs/research/maleme-1941-05.md。地名の位置は記憶の緯度経度の概略、
大隊ごとの位置・戦力・時刻の多くは TODO(要裏取り):出典候補 Davin『Crete』(NZ 公刊戦史)、Henderson『22 Battalion』、
Beevor『Crete: The Battle and the Resistance』、MacDonald『The Lost Battle』、Kurowski・Kiriakopoulos の独側の記録。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, hold, reinforcement, side_victory, write_scenario  # noqa: E402
from common import Sketch, add_air_forces, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/maleme-1941-05-20.json"

PACKS = L(
    [
        ("rules", "ww1-korea"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "ww2-1942-de-su", "de", "uk"]),
        ("toe", ["ww1-korea-generic", "ww2-1942-de-su", "de", "uk"]),
    ]
)

# 36km × 24km(400m のセル 90 × 60)。origin は地図の真ん中。北の3分の1ほどは海
S = Sketch(origin=(35.505, 23.900), cols=90, rows=60, cell=400)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("airfield", ("マレメの飛行場", 35.530, 23.835)),
        ("hill107", ("107高地", 35.522, 23.843)),
        ("bridge", ("タヴロニティス川の橋", 35.527, 23.822)),
        ("pirgos", ("ピルゴス", 35.524, 23.855)),
        ("modhion", ("モディオン", 35.512, 23.872)),
        ("platanias", ("プラタニアス", 35.516, 23.910)),
        ("galatas", ("ガラタス", 35.497, 23.980)),
        ("prison", ("監獄の谷(アギアの監獄)", 35.473, 23.950)),
        ("alikianos", ("アリキアノス", 35.457, 23.925)),
        ("chania", ("ハニア", 35.512, 24.018)),
        ("kolymbari", ("コリンバリ", 35.540, 23.780)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("S", "sea")
S.terrain("H", "hill")
S.terrain("R", "river")
S.terrain("T", "town")
S.terrain("F", "forest")
# 北の海岸線(概略)。線より北は海
COAST = [(23.700, 35.548), (23.780, 35.545), (23.800, 35.536), (23.840, 35.533), (23.900, 35.522), (23.960, 35.520), (24.020, 35.518), (24.100, 35.528)]
for c in range(S.cols):
    x = c * S.cell + S.cell / 2
    lon = S.origin[1] + (x - S.width / 2) / S.m_per_deg_lon
    for (lo0, la0), (lo1, la1) in zip(COAST, COAST[1:]):
        if lo0 <= lon <= lo1:
            lat = la0 + (la1 - la0) * (lon - lo0) / (lo1 - lo0)
            break
    else:
        lat = COAST[0][1] if lon < COAST[0][0] else COAST[-1][1]
    yc = S.xy(lat, lon)[1]
    for r in range(S.rows):
        if r * S.cell + S.cell / 2 > yc:
            S.grid[S.rows - 1 - r][c] = "S"
# タヴロニティス川(ほとんど干上がった川床。南から北へ)。南の丘陵(白い山地の手前)は高地。オリーブの林は森で
S.line([at(35.450, 23.818), at(35.490, 23.820), at(35.530, 23.821)], "R")
S.mark(P["hill107"], "H", 1)
S.rect(S.xy(35.400, 23.700), S.xy(35.445, 24.100), "H")
S.mark(at(35.490, 23.985), "H", 1)  # ガラタスの高み(ピンク・ヒル・カスケード・ヒル)
for k in ("pirgos", "modhion", "platanias", "galatas", "alikianos", "chania", "kolymbari"):
    S.mark(P[k], "T", 0)
S.fill_terrain(seed=1941052001, hill=0.12, forest=0.2, scale_m=1500, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "w_kastelli": S.snap((0, P["kolymbari"][1] - 2000)),  # 西(カステリ)
    "e_suda": S.snap((S.width, P["chania"][1])),  # 東(スダ湾。連合の後ろ)
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    ("w_kastelli", "kolymbari"), ("kolymbari", "bridge"), ("bridge", "airfield"), ("airfield", "pirgos"), ("hill107", "pirgos"),
    ("pirgos", "modhion"), ("modhion", "platanias"), ("platanias", "galatas"), ("galatas", "chania"), ("chania", "e_suda"),
    ("prison", "galatas"), ("prison", "alikianos"), ("alikianos", "modhion"), ("prison", "chania"),
]:
    S.road(a, b)

# 時間:20日 07:00〜21日 20:00。昼は 06:00〜20:00、夜は10時間を1ターン。1ターン目はグライダーと落下傘の降りた直後(08:00 ごろ)
D = Days("1941-05-20", 7, 6, 20, 2)

# 降下猟兵は降りるときに重い火器と弾薬の多くを投下箱に分けて落とし、拾えないものも多かった(仮置き)
LANDED = {"ammo": 0.5, "indirectAmmo": 0.3, "fuel": 0.2}

DE = [
    # ======== 西集団(突撃連隊。マインドル)。大隊は降下猟兵連隊の編制表の割合で(TODO(要裏取り):各大隊の降りた人数と損害) ========
    unit("de-sr-1", "de", "de-fjr-1944", at(35.522, 23.832), 90, training="elite", name="突撃連隊 第1大隊(グライダー。コッホ)", strength=0.2, **LANDED),
    unit("de-sr-2", "de", "de-fjr-1944", at(35.522, 23.808), 90, training="elite", name="突撃連隊 第2大隊(タヴロニティス川の西)", strength=0.3, **LANDED),
    # 第3大隊は飛行場の東、ニュージーランドの陣地の上に降りてほとんど全滅した
    unit("de-sr-3", "de", "de-fjr-1944", at(35.515, 23.865), 270, training="elite", name="突撃連隊 第3大隊(ピルゴスの東)", strength=0.12, **LANDED),
    unit("de-sr-4", "de", "de-fjr-1944", at(35.528, 23.805), 90, training="elite", name="突撃連隊 第4大隊(重火器。タヴロニティス川の西)", strength=0.25, **LANDED),
    # ======== 中央集団(第3降下猟兵連隊。ハイドリヒ)。監獄の谷 ========
    unit("de-3fj-1", "de", "de-fjr-1944", at(35.475, 23.960), 0, training="elite", name="第3降下猟兵連隊 第1大隊", strength=0.25, **LANDED),
    unit("de-3fj-2", "de", "de-fjr-1944", at(35.468, 23.940), 0, training="elite", name="第3降下猟兵連隊 第2大隊", strength=0.25, **LANDED),
    unit("de-3fj-3", "de", "de-fjr-1944", at(35.480, 23.975), 0, training="elite", name="第3降下猟兵連隊 第3大隊(ガラタスの南に散った)", strength=0.15, **LANDED),
    unit("de-fj-pi", "de", "de-pi-bn-1940", at(35.457, 23.928), 30, training="elite", name="降下工兵大隊(アリキアノス)", strength=0.6, **LANDED),
]
units = list(DE)

AL = [
    # ======== ニュージーランド第5旅団(ハーゲスト)。マレメからプラタニアス ========
    unit("nz-5b-22", "al", "uk-inf-bn-1941", P["hill107"], 300, training="veteran", name="第22大隊(アンドリュー。107高地と飛行場)", entrenchment=2),
    unit("nz-5b-21", "al", "uk-inf-bn-1941", at(35.505, 23.845), 300, training="veteran", name="第21大隊(107高地の南)", strength=0.8, entrenchment=2),
    unit("nz-5b-23", "al", "uk-inf-bn-1941", at(35.515, 23.858), 300, training="veteran", name="第23大隊(ダスカリアナ)", entrenchment=2),
    unit("nz-5b-28", "al", "uk-inf-bn-1941", P["platanias"], 270, training="veteran", name="第28(マオリ)大隊(プラタニアス)", entrenchment=2),
    unit("nz-5b-eng", "al", "uk-inf-bn-1941", P["modhion"], 300, training="regular", name="第7野戦工兵中隊ほか(歩兵として。モディオン)", strength=0.5, entrenchment=1),
    # 飛行場のマチルダ2両(第7王立戦車連隊の分遣)と飛行場のボフォース(TODO(要裏取り))
    unit("uk-7rtr-det", "al", "uk-matilda-bn-1941", at(35.525, 23.845), 300, training="regular", name="第7王立戦車連隊の分遣(マチルダ2両)", strength=0.06),
    unit("uk-aa-maleme", "al", "uk-laa-regt-1941", at(35.529, 23.840), 300, training="regular", name="飛行場の軽対空砲(ボフォース)", strength=0.3, entrenchment=1),
    unit("nz-5b-art", "al", "uk-field-regt-25pdr", at(35.512, 23.880), 300, name="第27砲兵中隊ほか(鹵獲したイタリア・フランスの野砲。25ポンド砲で代えた)", strength=0.3),
    # ======== ニュージーランド第4・第10旅団(ガラタスとハニア) ========
    unit("nz-10b-cav", "al", "uk-recce-regt-1941", at(35.478, 23.970), 180, training="regular", name="師団騎兵(歩兵として。第10旅団)", strength=0.4, entrenchment=1),
    unit("nz-10b-comp", "al", "uk-inf-bn-1941", at(35.488, 23.965), 180, training="green", name="混成大隊(砲兵・輸送兵。第10旅団)", strength=0.6, entrenchment=1),
    unit("gr-6r", "al", "uk-inf-bn-1941", at(35.470, 23.985), 210, training="green", name="ギリシャ第6連隊(弾薬が少ない)", strength=0.6, ammo=0.3),
    unit("gr-8r", "al", "uk-inf-bn-1941", at(35.462, 23.915), 90, training="green", name="ギリシャ第8連隊(アリキアノスの近く)", strength=0.6, ammo=0.4),
    unit("nz-4b-18", "al", "uk-inf-bn-1941", at(35.500, 23.995), 210, training="veteran", name="第18大隊(第4旅団)", strength=0.8, entrenchment=1),
    unit("nz-4b-19", "al", "uk-inf-bn-1941", at(35.490, 23.998), 210, training="veteran", name="第19大隊(第4旅団)", strength=0.8, entrenchment=1),
    unit("nz-4b-20", "al", "uk-inf-bn-1941", at(35.515, 24.030), 270, training="veteran", name="第20大隊(第4旅団。ハニアの西)", strength=0.9),
    unit("nz-div-art", "al", "uk-field-regt-25pdr", at(35.505, 24.005), 210, name="ニュージーランド師団の砲兵(寄せ集めの野砲)", strength=0.4),
]
units += AL

# 21日:降下猟兵の予備(ラムケ)と第5山岳師団の第100山岳猟兵連隊は、空挺降下(着地・着陸)で選んだ地点へ(飛行場か、西の浜か)
def airborne(uid, toe, turn, name, **extra):
    a = L([("id", uid), ("side", "de"), ("toe", toe), ("availableFromTurn", turn), ("name", name)])
    a.update(extra)
    return a


AIRBORNE = [
    airborne("de-fj-ramcke", "de-fjr-1944", D.turn(2, 15), "降下猟兵の補充の部隊(ラムケ集団)", training="elite"),
    airborne("de-5geb-100", "de-geb-jr-1939", D.turn(2, 16), "第100山岳猟兵連隊(第5山岳師団。輸送機で着陸)", training="veteran"),
]

reinforcements = [
    # 突撃連隊の残りと第3降下猟兵連隊の補い(20日の午後の第2波は東のレティムノ・イラクリオンへ向かい、ここへは来ない)
    reinforcement("de-sr-hq", "de", "de-fjr-1944", EDGES["w_kastelli"], 90, D.turn(1, 15), "突撃連隊の残り(カステリからの寄せ集め)", training="elite", strength=0.15),
    # 連合:第23大隊の A 中隊・第28大隊の B 中隊を第22大隊の支えへ(20日の夜。ハーゲストの約束)、第2/7大隊(豪)はハニアの東から
    reinforcement("au-2-7", "al", "uk-inf-bn-1941", EDGES["e_suda"], 270, D.turn(2, 8), "第2/7大隊(オーストラリア。スダ湾から)", training="veteran", strength=0.8),
    reinforcement("uk-welch", "al", "uk-inf-bn-1941", EDGES["e_suda"], 270, D.turn(1, 16), "第1ウェルチ連隊大隊(クレタ守備隊の予備)", training="regular"),
]

objectives = [
    objective("airfield", "マレメの飛行場", P["airfield"], 3, "al", 700),
    objective("hill107", "107高地", P["hill107"], 3, "al", 500),
    objective("bridge", "タヴロニティス川の橋", P["bridge"], 1, "de", 400),
    objective("pirgos", "ピルゴス", P["pirgos"], 1, "al", 500),
    objective("platanias", "プラタニアス", P["platanias"], 1, "al", 700),
    objective("galatas", "ガラタス", P["galatas"], 2, "al", 700),
    objective("prison", "監獄の谷", P["prison"], 1, "de", 800),
]
HOLDS = [hold("airfield", 3), hold("hill107", 3), hold("bridge", 1), hold("pirgos", 1), hold("platanias", 1), hold("galatas", 2), hold("prison", 1)]
victory = L(
    [
        (
            "de",
            side_victory(
                HOLDS + [enemy_loss(2, 0.3)],
                (10, ["hold:airfield", "hold:hill107", "hold:galatas"]),
                (6, ["hold:airfield", "hold:hill107"]),
                urgency=1.0,
            ),
        ),
        (
            "al",
            side_victory(
                HOLDS + [enemy_loss(2, 0.5, "de-loss")],
                (9, ["hold:airfield", "hold:hill107", "hold:galatas"]),
                (5, ["hold:airfield", "hold:galatas"]),
            ),
        ),
    ]
)

COMMANDS = [
    ("de-west", "de", "西集団(突撃連隊。マレメ)と増援", ["de-sr", "de-5geb"]),
    ("de-mitte", "de", "中央集団(第3降下猟兵連隊。監獄の谷)", ["de-3fj"]),
    ("al-5b", "al", "ニュージーランド第5旅団(マレメ〜プラタニアス)", ["nz-5b", "uk-crete"]),
    ("al-gal", "al", "ガラタスとハニア(ニュージーランド第4・第10旅団・ギリシャ軍)", ["nz-4b", "nz-10b"]),
]

FORMATIONS = [
    ("de-7fl", "第7航空師団(シュトゥデント)", "de", None, []),
    ("de-sr", "突撃連隊(マインドル)", "de", "de-7fl", ["de-sr-1", "de-sr-2", "de-sr-3", "de-sr-4", "de-sr-hq", "de-fj-ramcke"]),
    ("de-3fj", "第3降下猟兵連隊(ハイドリヒ)", "de", "de-7fl", ["de-3fj-1", "de-3fj-2", "de-3fj-3", "de-fj-pi"]),
    ("de-5geb", "第5山岳師団", "de", "de-7fl", ["de-5geb-100"]),
    ("uk-crete", "クレタ守備隊(フライバーグ)", "al", None, ["uk-7rtr-det", "uk-aa-maleme", "uk-welch", "au-2-7"]),
    ("nz-2d", "ニュージーランド師団(パティック)", "al", "uk-crete", ["nz-div-art"]),
    ("nz-5b", "ニュージーランド第5旅団(ハーゲスト)", "al", "nz-2d", ["nz-5b-22", "nz-5b-21", "nz-5b-23", "nz-5b-28", "nz-5b-eng", "nz-5b-art"]),
    ("nz-4b", "ニュージーランド第4旅団(インギリス)", "al", "nz-2d", ["nz-4b-18", "nz-4b-19", "nz-4b-20"]),
    ("nz-10b", "ニュージーランド第10旅団(キッペンバーガー)", "al", "nz-2d", ["nz-10b-cav", "nz-10b-comp", "gr-6r", "gr-8r"]),
]
# 空挺の師団と寄せ集めの師団には師団直轄の工兵・捜索・対空を足さない
__import__("divisional_troops").SKIP["maleme-1941-05-20"] = {"第7航空師団(シュトゥデント)", "第5山岳師団", "ニュージーランド師団(パティック)"}

scenario = write_scenario(
    OUT,
    sid="maleme-1941-05-20",
    name="クレタ島・マレメとガラタス 1941年5月20〜21日(2人用 v0・概略図)",
    description=(
        "メルクール作戦の初日。降下猟兵はグライダーと落下傘でマレメの飛行場と監獄の谷に降りるが、重火器は投下箱の中でばらばら。"
        "ニュージーランドの大隊は107高地と飛行場を守る。飛行場を取れば、21日に山岳猟兵の輸送機が降りてくる。"
        "36×24km(北は海)に両軍あわせて約25の大隊。各陣営2つの指揮区分で、1対1でも2人で1つの陣営を受け持っても遊べる。"
        "史実では第22大隊は20日の夜に107高地を捨て、21日に独が飛行場を押さえた。"
    ),
    notes=(
        "2人用 v0(ユーザー判断 2026-12)。地名の位置・海岸線は概略、大隊ごとの位置・戦力・時刻の多くは TODO(要裏取り)。"
        "降下猟兵の大隊は1944年の降下猟兵連隊の編制表の割合、ニュージーランドの大隊は英の1941年の歩兵大隊、ギリシャの連隊も英の歩兵大隊で代えた。"
        "21日のラムケ集団と第100山岳猟兵連隊は空挺降下で選んだ地点へ降りる。勝利条件・指揮ポイント・補給量・航空は仮置き。"
        "根拠は docs/research/maleme-1941-05.md。作り直しは tools/scenarios/build_maleme_1941_05_20.py。"
    ),
    packs=PACKS,
    sides=[("de", "ドイツ軍", "de"), ("al", "連合軍", "uk")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("de", 12), ("al", 12)]),
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.01), ("minHoursBetweenChanges", 8), ("improveChance", 0.8), ("allowed", ["clear"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[
        depot("de-kastelli", "de", "w_kastelli", 120, 10, 60, 5),
        depot("al-suda", "al", "e_suda", 500, 60, 80, 10),
    ],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=(
        "de",
        "limited",
        "20日、突撃連隊の第3大隊はニュージーランドの陣地の上に降りてほとんど全滅し、監獄の谷の第3降下猟兵連隊もガラタスを取れなかった。"
        "しかし第22大隊は中隊どうしの連絡を失い、夜に107高地を捨てた。21日、独は高地と飛行場を押さえ、山岳猟兵の輸送機が降り始めた。"
        "22日の第20・第28大隊の逆襲は飛行場に届かず、クレタ島の戦いはここで決まった。",
    ),
    extra_rules={"airborne": AIRBORNE},
)

# 航空司令部(盤の外)。第8航空軍団(リヒトホーフェン)の急降下爆撃機・戦闘機。連合の戦闘機はほとんどエジプトへ下がっていた
# (TODO(要裏取り):機数。出典候補 Shores『Air War for Yugoslavia, Greece and Crete』)
add_air_forces(
    scenario,
    [
        (
            "de-8fk", "de", "第8航空軍団", 120000,
            [("stuka", "急降下爆撃機(Ju 87)", "gen_air_attack", 80), ("jg", "戦闘機(Bf 109・Bf 110)", "gen_air_fighter_bomber", 80)],
            (0.15, 0.35),
            "機数は仮置き。TODO(要裏取り)",
        ),
    ],
)
__import__("historical_commanders").apply(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 独 {count(scenario['units'], scenario['rules']['reinforcements'], 'de')}・連合 {count(scenario['units'], scenario['rules']['reinforcements'], 'al')})")
