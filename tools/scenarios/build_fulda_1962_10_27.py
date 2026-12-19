#!/usr/bin/env python3
"""
架空の米ソ大戦 1962年:フルダ峡谷 10月27〜29日 のシナリオファイル(2人用 v0・概略図。架空の戦い)を作る。

    python3 tools/scenarios/build_fulda_1962_10_27.py

出力: data/scenarios/fulda-1962-10-27.json

ユーザー判断(2026-12):架空の米ソ大戦(docs/research/cold-war.md。核なし・指揮官はすべて架空)。CW5 の2つ目の作戦で、1980年と同じ2人用・同じ地図(fulda_map.py)。

想定:1962年10月、キューバの危機が西ベルリンへ飛び火し、ワルシャワ条約軍が西ドイツへ攻め込む(核は使われない想定)。
第8親衛軍の先頭の自動車化狙撃兵師団が、ガイザからラスドルフ・ヒュンフェルトを抜けてフルダの道の分かれへ向かう。
フルダ峡谷を見張る米第14機甲騎兵連隊(1972年まで。のちの第11機甲騎兵連隊の前)が、第5軍団の第3機甲師団・第8歩兵師団の旅団の着くまで遅らせる。
対戦車の誘導弾もヘリコプターもまだない。M48A2・M60 と T-55 の戦車、BTR-152 と M113、牽引の砲、F-100・F-105 と MiG-17・Su-7 の戦い。

史実の戦いではない。部隊の駐屯地は資料で確かめた分だけ(docs/research/cold-war.md の11)、位置・戦力・到着の時刻・機数はみな仮置き。
"""

import json
import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, enemy_loss, hold, reinforcement, side_victory, write_scenario  # noqa: E402
from common import objective, unit  # noqa: E402
from fulda_map import EDGES, P, S, at  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/fulda-1962-10-27.json"
SID = "fulda-1962-10-27"

PACKS = L(
    [
        ("rules", "cold-war"),
        ("branches", "ww1-korea"),
        ("weapons", ["ww1-korea-generic", "cw-us", "cw-su"]),
        ("toe", ["ww1-korea-generic", "cw-us", "cw-su"]),
    ]
)

# 時間:10月27日 6時(夜明け前の攻撃)〜29日 17時。昼は7〜17時、夜は1ターンにまとめる(3日・33ターン。日の出・日の入りは概略)
D = Days("1962-10-27", 6, 7, 17, 3)

US = [
    # ======== 第14機甲騎兵連隊(援護部隊)。第1騎兵大隊=フルダ、第2=バート・キッシンゲン、第3=バート・ヘルスフェルト(調査メモの11)。国境の前に並ぶ ========
    unit("us-14-1", "us", "us62-acr-sqn", at(50.705, 9.885), 90, name="第14機甲騎兵連隊 第1騎兵大隊(ラスドルフの前)", training="veteran", entrenchment=1, strength=0.9),
    unit("us-14-3", "us", "us62-acr-sqn", at(50.760, 9.850), 100, name="第14機甲騎兵連隊 第3騎兵大隊(アイターフェルトの丘)", training="regular", entrenchment=1, strength=0.9),
    unit("us-14-2", "us", "us62-acr-sqn", at(50.630, 9.975), 80, name="第14機甲騎兵連隊 第2騎兵大隊(タンとレーン)", training="regular", entrenchment=1, strength=0.9),
    unit("us-fa", "us", "us62-fa-bn-155", at(50.660, 9.800), 90, name="第5軍団砲兵の野砲兵大隊(155mm。TODO(要裏取り))", training="regular"),
    unit("us-ada", "us", "us62-ada-bn", at(50.640, 9.740), 90, name="防空砲兵大隊(M42。TODO(要裏取り))", training="regular"),
    unit("us-hawk", "us", "uscw-hawk-bn", at(50.580, 9.640), 90, name="ホーク大隊(TODO(要裏取り))", training="regular"),
]
units = list(US)


def regiment(prefix, name, lat, lon, formation="column"):
    """1962年の自動車化狙撃兵連隊:大隊3(BTR-152)・戦車大隊(T-55)・砲兵大隊(M-30)・防空中隊(数は TODO(要裏取り):FM 30-40 の前の版、CIA の1961年の装備の一覧)"""
    out = []
    for i, dl in enumerate([0.0, -0.012, 0.012]):
        out.append(unit(f"{prefix}-{i + 1}", "su", "su62-mr-bn", at(lat + dl, lon), 270, formation, name=f"{name} 第{i + 1}大隊", training="regular"))
    out.append(unit(f"{prefix}-tk", "su", "su62-tank-bn-t55", at(lat - 0.006, lon + 0.008), 270, formation, name=f"{name}の戦車大隊(T-55)", training="regular"))
    out.append(unit(f"{prefix}-art", "su", "su62-art-bn-m30", at(lat + 0.006, lon + 0.012), 270, name=f"{name}の砲兵大隊(M-30)", training="regular"))
    out.append(unit(f"{prefix}-aa", "su", "su62-aa-bty", at(lat, lon + 0.010), 270, formation, name=f"{name}の防空中隊", training="regular"))
    return out


SU = []
SU += regiment("su-a", "第1の自動車化狙撃兵連隊", 50.725, 10.045)
SU += regiment("su-b", "第2の自動車化狙撃兵連隊(タンへ)", 50.655, 10.050)
SU += [
    unit("su-art-1", "su", "su62-art-bn-m30", at(50.700, 10.065), 270, name="師団砲兵連隊の大隊(M-30)", training="regular"),
    unit("su-art-2", "su", "su62-art-bn-m30", at(50.690, 10.066), 270, name="師団砲兵連隊の大隊(M-30)", training="regular"),
    unit("su-art-3", "su", "su62-art-bn-m30", at(50.680, 10.066), 270, name="軍の砲兵旅団の大隊(TODO(要裏取り):152mm か 130mm)", training="regular"),
    unit("su-art-4", "su", "su62-art-bn-m30", at(50.740, 10.066), 270, name="軍の砲兵旅団の大隊(TODO(要裏取り))", training="regular"),
    unit("su-aa", "su", "su62-aa-bn-s60", at(50.690, 10.060), 270, name="師団の高射砲大隊(S-60)", training="regular"),
]
units += SU

reinforcements = [
    # 米:第3機甲師団(フランクフルトの近く)の戦闘コマンドは1日目の昼に南西から、第8歩兵師団(バート・クロイツナハ)の旅団は2日目に西から(どちらも V 軍団の第1梯団=調査メモの11。時刻は仮置き)。
    # 1962年の歩兵師団はペントミック(戦闘群)で、ROAD への再編は1963年(TODO(要裏取り))。機械化歩兵大隊の編制表で代える
    reinforcement("us-3ad-t1", "us", "us62-tank-bn-m60", EDGES["sw_edge"], 60, D.turn(1, 12), "第3機甲師団の戦闘コマンドの戦車大隊(M60)", training="regular", strength=0.9),
    reinforcement("us-3ad-t2", "us", "us62-tank-bn-m48a2", EDGES["sw_edge"], 60, D.turn(1, 13), "第3機甲師団の戦闘コマンドの戦車大隊(M48A2)", training="regular", strength=0.9),
    reinforcement("us-3ad-m", "us", "us62-mech-bn", EDGES["sw_edge"], 60, D.turn(1, 13), "第3機甲師団の戦闘コマンドの機甲歩兵大隊", training="regular", strength=0.9),
    reinforcement("us-3ad-fa", "us", "us62-fa-bn-155", EDGES["sw_edge"], 60, D.turn(1, 14), "第3機甲師団の砲兵の大隊", training="regular"),
    reinforcement("us-8id-t", "us", "us62-tank-bn-m48a2", EDGES["w_edge"], 90, D.turn(2, 8), "第8歩兵師団の戦車大隊(M48A2)", training="regular", strength=0.9),
    reinforcement("us-8id-m1", "us", "us62-mech-bn", EDGES["w_edge"], 90, D.turn(2, 8), "第8歩兵師団の戦闘群(機械化歩兵大隊で代える)", training="regular", strength=0.9),
    reinforcement("us-8id-m2", "us", "us62-mech-bn", EDGES["s_edge"], 0, D.turn(2, 10), "第8歩兵師団の戦闘群(機械化歩兵大隊で代える)", training="regular", strength=0.9),
    reinforcement("us-8id-fa", "us", "us62-fa-bn-155", EDGES["w_edge"], 90, D.turn(2, 9), "第8歩兵師団の砲兵の大隊", training="regular"),
    # ソ:師団の戦車連隊(T-55)は朝のうちに、第3の連隊は昼に、第57親衛自動車化狙撃兵師団の先頭の連隊は夕方に、第79親衛戦車師団の先頭は2日目に(番号・時刻は仮置き TODO(要裏取り))
    reinforcement("su-tr-1", "su", "su62-tank-bn-t55", EDGES["e_edge"], 270, D.turn(1, 8), "師団の戦車連隊 第1大隊(T-55)", training="regular"),
    reinforcement("su-tr-2", "su", "su62-tank-bn-t55", EDGES["e_edge"], 270, D.turn(1, 8), "師団の戦車連隊 第2大隊(T-55)", training="regular"),
    reinforcement("su-tr-3", "su", "su62-tank-bn-t55", EDGES["ne_edge"], 270, D.turn(1, 9), "師団の戦車連隊 第3大隊(T-55)", training="regular"),
    reinforcement("su-c-1", "su", "su62-mr-bn", EDGES["se_edge"], 270, D.turn(1, 11), "第3の自動車化狙撃兵連隊 第1大隊", training="regular"),
    reinforcement("su-c-2", "su", "su62-mr-bn", EDGES["se_edge"], 270, D.turn(1, 11), "第3の自動車化狙撃兵連隊 第2大隊", training="regular"),
    reinforcement("su-c-3", "su", "su62-mr-bn", EDGES["se_edge"], 270, D.turn(1, 12), "第3の自動車化狙撃兵連隊 第3大隊", training="regular"),
    reinforcement("su-c-tk", "su", "su62-tank-bn-t55", EDGES["se_edge"], 270, D.turn(1, 12), "第3の自動車化狙撃兵連隊の戦車大隊(T-55)", training="regular"),
    reinforcement("su-c-art", "su", "su62-art-bn-m30", EDGES["se_edge"], 270, D.turn(1, 12), "第3の自動車化狙撃兵連隊の砲兵大隊(M-30)", training="regular"),
    reinforcement("su-57-1", "su", "su62-mr-bn", EDGES["e_edge"], 270, D.turn(1, 15), "第57親衛自動車化狙撃兵師団の連隊 第1大隊", training="regular"),
    reinforcement("su-57-2", "su", "su62-mr-bn", EDGES["e_edge"], 270, D.turn(1, 15), "第57親衛自動車化狙撃兵師団の連隊 第2大隊", training="regular"),
    reinforcement("su-57-3", "su", "su62-mr-bn", EDGES["ne_edge"], 270, D.turn(1, 16), "第57親衛自動車化狙撃兵師団の連隊 第3大隊", training="regular"),
    reinforcement("su-57-tk", "su", "su62-tank-bn-t55", EDGES["ne_edge"], 270, D.turn(1, 16), "第57親衛自動車化狙撃兵師団の連隊の戦車大隊(T-55)", training="regular"),
    reinforcement("su-57b-1", "su", "su62-mr-bn", EDGES["se_edge"], 270, D.turn(2, 7), "第57親衛自動車化狙撃兵師団の第2の連隊 第1大隊", training="regular"),
    reinforcement("su-57b-2", "su", "su62-mr-bn", EDGES["se_edge"], 270, D.turn(2, 7), "第57親衛自動車化狙撃兵師団の第2の連隊 第2大隊", training="regular"),
    reinforcement("su-57b-3", "su", "su62-mr-bn", EDGES["e_edge"], 270, D.turn(2, 8), "第57親衛自動車化狙撃兵師団の第2の連隊 第3大隊", training="regular"),
    reinforcement("su-57b-tk", "su", "su62-tank-bn-t55", EDGES["e_edge"], 270, D.turn(2, 8), "第57親衛自動車化狙撃兵師団の第2の連隊の戦車大隊(T-55)", training="regular"),
    reinforcement("su-79-1", "su", "su62-tank-bn-t55", EDGES["e_edge"], 270, D.turn(2, 10), "第79親衛戦車師団の戦車連隊 第1大隊(T-55)", training="regular"),
    reinforcement("su-79-2", "su", "su62-tank-bn-t55", EDGES["e_edge"], 270, D.turn(2, 10), "第79親衛戦車師団の戦車連隊 第2大隊(T-55)", training="regular"),
    reinforcement("su-79-3", "su", "su62-tank-bn-t55", EDGES["ne_edge"], 270, D.turn(2, 11), "第79親衛戦車師団の戦車連隊 第3大隊(T-55)", training="regular"),
    reinforcement("su-79-4", "su", "su62-mr-bn", EDGES["ne_edge"], 270, D.turn(2, 11), "第79親衛戦車師団の自動車化狙撃兵大隊", training="regular"),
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
        # 勝利条件は1980年と同じ形(遅滞戦)
        ("su", side_victory(HOLDS + [enemy_loss(3, 0.2, "us-loss")], (9, ["hold:fulda", "hold:huenfeld"]), (3, ["us-loss"]), urgency=1.0)),
        ("us", side_victory(HOLDS + [enemy_loss(2, 0.5, "su-loss")], (10, ["hold:fulda", "hold:huenfeld", "su-loss"]), (7, ["hold:fulda", "hold:huenfeld"]))),
    ]
)

COMMANDS = [
    ("us-acr", "us", "第14機甲騎兵連隊(援護部隊)と軍団の砲兵・防空", ["us-14acr", "us-vc-art"]),
    ("us-div", "us", "増援の第3機甲師団・第8歩兵師団", ["us-3ad", "us-8id"]),
    ("su-1st", "su", "第39親衛自動車化狙撃兵師団の第1梯団(2つの連隊)と砲兵", ["su-reg-a", "su-reg-b", "su-div-art"]),
    ("su-2nd", "su", "師団の戦車連隊・第3の連隊と第57・第79親衛師団の先頭", ["su-tank-regt", "su-reg-c", "su-57", "su-79gtd"]),
]

FORMATIONS = [
    ("us-vc", "米第5軍団", "us", None, []),
    ("us-14acr", "第14機甲騎兵連隊", "us", "us-vc", ["us-14-1", "us-14-2", "us-14-3"]),
    ("us-vc-art", "第5軍団の砲兵・防空", "us", "us-vc", ["us-fa", "us-ada", "us-hawk"]),
    ("us-3ad", "第3機甲師団の戦闘コマンド", "us", "us-vc", ["us-3ad-t1", "us-3ad-t2", "us-3ad-m", "us-3ad-fa"]),
    ("us-8id", "第8歩兵師団", "us", "us-vc", ["us-8id-t", "us-8id-m1", "us-8id-m2", "us-8id-fa"]),
    ("su-8ga", "第8親衛軍", "su", None, []),
    ("su-39", "第39親衛自動車化狙撃兵師団", "su", "su-8ga", []),
    ("su-reg-a", "第1の自動車化狙撃兵連隊", "su", "su-39", ["su-a-1", "su-a-2", "su-a-3", "su-a-tk", "su-a-art", "su-a-aa"]),
    ("su-reg-b", "第2の自動車化狙撃兵連隊", "su", "su-39", ["su-b-1", "su-b-2", "su-b-3", "su-b-tk", "su-b-art", "su-b-aa"]),
    ("su-reg-c", "第3の自動車化狙撃兵連隊", "su", "su-39", ["su-c-1", "su-c-2", "su-c-3", "su-c-tk", "su-c-art"]),
    ("su-tank-regt", "師団の戦車連隊", "su", "su-39", ["su-tr-1", "su-tr-2", "su-tr-3"]),
    ("su-div-art", "師団砲兵連隊・高射砲大隊と軍の砲兵旅団", "su", "su-8ga", ["su-art-1", "su-art-2", "su-art-3", "su-art-4", "su-aa"]),
    ("su-57", "第57親衛自動車化狙撃兵師団の先頭の2つの連隊", "su", "su-8ga", ["su-57-1", "su-57-2", "su-57-3", "su-57-tk", "su-57b-1", "su-57b-2", "su-57b-3", "su-57b-tk"]),
    ("su-79gtd", "第79親衛戦車師団の先頭", "su", "su-8ga", ["su-79-1", "su-79-2", "su-79-3", "su-79-4"]),
]

scenario = write_scenario(
    OUT,
    sid=SID,
    name="架空の米ソ大戦 1962年:フルダ峡谷 10月27〜29日(2人用 v0・架空の戦い)",
    description=(
        "1962年10月、もしキューバの危機が西ドイツでの戦争になっていたら。第8親衛軍の先頭の自動車化狙撃兵師団が、国境のガイザからラスドルフ・ヒュンフェルトを抜け、"
        "フルダの道の分かれへ向かう。米第14機甲騎兵連隊は、第5軍団の師団が着くまでフルダ峡谷で時間を稼ぐ。"
        "誘導弾もヘリコプターもまだない、M48A2・M60 と T-55、F-100・F-105 と MiG-17・Su-7 の戦い。核は使われない想定。"
        "1980年と同じ地図に両軍あわせて約50の大隊。各陣営2つの指揮区分で、1対1でも2人で1つの陣営を受け持っても遊べる。"
    ),
    notes=(
        "架空の戦い(ユーザー判断 2026-12、CW5)。指揮官はすべて架空。部隊の駐屯地は資料で確かめた分だけ、位置・戦力・到着の時刻・機数・勝利条件・支援ポイントは仮置き。"
        "地名の位置・地形は概略で史実の地形ではない。根拠は docs/research/cold-war.md の11。作り直しは tools/scenarios/build_fulda_1962_10_27.py。"
    ),
    packs=PACKS,
    sides=[("us", "アメリカ軍", "us"), ("su", "ソ連軍", "su")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("us", 1), ("su", 2)]),  # tools/scenarios/support_points.py の表で上書きされる
    weather=L([("initial", "overcast"), ("changeChancePerHour", 0.04), ("minHoursBetweenChanges", 6), ("improveChance", 0.5), ("allowed", ["clear", "overcast", "rain", "fog"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[depot("us-fulda", "us", "sw_edge", 800, 600, 400, 300), depot("su-geisa", "su", "e_edge", 900, 700, 450, 350)],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=("us", "limited", "架空の戦い"),
    extra_rules={"supportPointsStart": L([("us", 4), ("su", 16)])},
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
            ("name", "在欧米空軍"),
            ("bases", [L([("id", "air"), ("name", "西ドイツの飛行場"), ("distanceM", 180000)])]),
            (
                "squadrons",
                [
                    sq("f100", "F-100D", "us62-f100d", 18, "air"),
                    sq("f105", "F-105D", "us62-f105d", 18, "air"),
                    sq("f102", "F-102A", "us62-f102a", 12, "air"),
                    sq("rf101", "RF-101C", "us62-rf101c", 4, "air"),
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
            ("name", "在独ソ連軍の航空軍"),
            ("bases", [L([("id", "air"), ("name", "東ドイツの飛行場"), ("distanceM", 150000)])]),
            (
                "squadrons",
                [
                    sq("mig17", "MiG-17F", "su62-mig17f", 24, "air"),
                    sq("su7", "Su-7B", "su62-su7b", 18, "air"),
                    sq("mig21", "MiG-21F-13", "su62-mig21f13", 18, "air"),
                    sq("il28r", "Il-28R", "su62-il28r", 4, "air"),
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
