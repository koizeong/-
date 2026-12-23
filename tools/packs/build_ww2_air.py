#!/usr/bin/env python3
"""
第二次大戦〜朝鮮戦争の陸の作戦の航空司令部(盤の外の飛行隊)で使う、史実の機種の武器と編成を作る(ユーザー判断 2026-12)。

    python3 tools/packs/build_ww2_air.py

出力: data/weapons/ww2-air.json・data/toe/ww2-air.json(air-generic の後ろに重ねる)

編制表は1機あたり(要素の数1)。飛行隊の機数はシナリオの airForces に書く。どの作戦の飛行隊にどの機種を当てるかは
tools/scenarios/air_types.py。

威力の物差し(汎用の air-generic にそろえた。ゲームの設計による換算):
- 爆弾:1機の通常の搭載量 kg × 0.016(500kg で 8 = 汎用の戦闘爆撃機の爆弾)。武器の airBomb で、落とし方
  (急降下爆撃・戦闘機の降下爆撃・水平爆撃。ルールパックの airOps.effects.delivery)の倍率がかかる
- 機銃・機関砲:1丁あたり 7.7mm 級 0.12・12.7mm 級 0.25・20mm 級 0.45・23〜37mm 級 0.6〜0.8(対空はその2倍)
- ロケット弾:1発あたり 0.75、RP-3 は弾頭が重く 1.0。装甲への効き目は 0.25(当たりにくい。英の研究では8発の斉射で戦車に1発当たる見込みは約0.7%。RAF『Air Power Review』vol.8 の1。TODO(要裏取り):英作戦研究班の報告そのもの)
- MK 103 は対戦車の専用の砲なので1門 2.0・装甲への効き目1。PTAB は1機分 4.5(ソ連側の戦果の報告は大きく、独側の記録で確かめられていない。TODO(要裏取り))
- 耐久:単発の戦闘機 2・装甲の厚い機(P-47・Fw 190 など)2.3〜2.6・急降下爆撃機 2.5・襲撃機(Il-2)4.5・双発の軽爆 3.5・
  中型爆撃機 5
諸元(巡航の速さ・行動半径・搭載量・武装)は機種の一般的な諸元の概数。TODO(要裏取り):出典候補は
Green & Swanborough『The Complete Book of Fighters』、各国の機種の取扱説明書・Jane's All the World's Aircraft、
英の作戦研究班(ORS)・米の戦略爆撃調査団の搭載の記録。貫通力は弾ごとの公称の概数で TODO(要裏取り)
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TOD = "数値はゲームの設計による換算と機種の概略の諸元。TODO(要裏取り)"

BOMB_PER_KG = 0.016


def w(name, power, soft=1.0, armored=0.1, aa=0.0, suppression=0.8, rng=500, pen=None, **extra):
    band = {"maxRangeM": rng, "power": round(power, 3)}
    if pen is not None:
        band["penetrationMm"] = pen
    d = {"name": name, "bands": [band], "effectiveness": {"soft": soft, "armored": armored}, "indirect": False, "ammoPerMin": 0, "suppression": suppression, "antiAir": round(aa, 3)}
    d.update(extra)
    return d


# 機銃・機関砲(1丁)。対空はその2倍
GUNS = {
    "mg7": ("7.7mm 級の機銃(1丁)", 0.12, 0.02, None),
    "mg12": ("12.7mm 級の機関銃(1丁)", 0.25, 0.08, None),
    "c20": ("20mm 機関砲(1門)", 0.45, 0.15, None),
    # 対戦車の機関砲(貫通力は公称の概数 TODO(要裏取り))
    "c23": ("23mm 機関砲 VYa-23(1門)", 0.6, 0.35, 25),
    "c30": ("30mm 機関砲 MK 103(1門。対戦車)", 2.0, 1.0, 60),
    "c37": ("37mm 機関砲 M4(P-39 の1門)", 0.7, 0.3, 30),
}

WEAPONS = {}
for k, (name, p, arm, pen) in GUNS.items():
    WEAPONS[f"wa-{k}"] = w(name, p, armored=arm, aa=p * 2, suppression=0.8, pen=pen)
# 後席・銃塔の旋回機銃(1機分。対地はほとんど撃たない)
WEAPONS["wa-gunner"] = w("旋回機銃(1機分)", 0.05, armored=0.02, aa=0.5, suppression=0.3)
WEAPONS["wa-gunner-heavy"] = w("爆撃機の銃塔・旋回機銃(1機分)", 0.05, armored=0.02, aa=1.0, suppression=0.3)
# ロケット弾(1発)
WEAPONS["wa-rp3"] = w("RP-3 60ポンド ロケット弾(1発)", 1.0, armored=0.25, suppression=0.9)
WEAPONS["wa-hvar"] = w("5インチ HVAR ロケット弾(1発)", 0.75, armored=0.4, suppression=0.9, pen=50)
WEAPONS["wa-rs82"] = w("RS-82 ロケット弾(1発)", 0.35, armored=0.3, suppression=0.8)
# 爆弾(1機の通常の搭載量。airBomb=落とし方の倍率がかかる)
def bombs(kg, name=None, armored=0.6):
    key = f"wa-bomb-{kg}"
    WEAPONS[key] = w(name or f"爆弾 {kg}kg(1機分)", kg * BOMB_PER_KG, armored=armored, suppression=1.0, airBomb=True)
    return key
# 成形炸薬の小型爆弾 PTAB-2.5-1.5(1機に約200発。上面を抜く。貫通力は公称の約60mm TODO(要裏取り))
WEAPONS["wa-ptab"] = w("PTAB 成形炸薬の小型爆弾(1機分、約200発)", 4.5, soft=0.4, armored=1.0, suppression=0.8, pen=60, heat=True)

# 機種:ID, 名, 国, 年, 役割, 巡航 km/h, 行動半径 km, 耐久, 武装 [(武器, 数)], 急降下爆撃の装備
TOES = {}


def plane(tid, name, nation, year, role, kmh, radius_km, hp, arms, dive=False, notes=None):
    air = {"role": role, "speedMpm": round(kmh * 1000 / 60), "radiusM": radius_km * 1000}
    if dive:
        air["diveCapable"] = True
    TOES[tid] = {
        "name": name,
        "nation": nation,
        "branch": "air_group",
        "armorRatio": 0,
        "frontageM": 0,
        "supply": {"ammoCapacityT": 1, "fuelCapacityT": 0, "fuelPerKmT": 0},
        "air": air,
        "elements": [{"name": "機", "count": 1, "hitPoints": hp, "weapons": [{"weapon": k, "count": n} for k, n in arms]}],
        "symbol": {"echelon": "company", "modifiers": []},
        "notes": f"{year}年。{notes + '。' if notes else ''}{TOD}",
    }


g = lambda k, n: (f"wa-{k}", n)

# ---- ドイツ
plane("wa-de-bf109e", "Bf 109E", "de", 1940, "fighter", 470, 300, 2, [g("mg7", 2), g("c20", 2)])
plane("wa-de-bf109e-jabo", "Bf 109E-4/B 戦闘爆撃機", "de", 1941, "fighterBomber", 450, 250, 2, [g("mg7", 2), g("c20", 2), (bombs(250), 1)])
plane("wa-de-bf109f", "Bf 109F", "de", 1941, "fighter", 500, 330, 2, [g("mg7", 2), g("c20", 1)])
plane("wa-de-bf109g", "Bf 109G", "de", 1943, "fighter", 510, 330, 2.1, [g("mg12", 2), g("c20", 1)])
plane("wa-de-fw190a", "Fw 190A", "de", 1943, "fighter", 520, 380, 2.3, [g("mg12", 2), g("c20", 4)])
plane("wa-de-fw190f", "Fw 190F・A 戦闘爆撃型", "de", 1943, "fighterBomber", 480, 330, 2.4, [g("mg12", 2), g("c20", 2), (bombs(500), 1)], notes="ダイブブレーキはない")
plane("wa-de-ju87b", "Ju 87B", "de", 1940, "diveBomber", 300, 250, 2.5, [g("mg7", 2), g("gunner", 1), (bombs(500), 1)], dive=True)
plane("wa-de-ju87d", "Ju 87D", "de", 1942, "diveBomber", 320, 300, 2.7, [g("mg7", 2), g("gunner", 1), (bombs(700), 1)], dive=True, notes="500kg と 50kg×4")
plane("wa-de-hs123", "Hs 123", "de", 1940, "attack", 280, 220, 2.5, [g("mg7", 2), (bombs(200), 1)], dive=True, notes="複葉の急降下爆撃・襲撃機")
plane("wa-de-hs129b", "Hs 129B", "de", 1943, "attack", 320, 250, 3.5, [g("mg7", 2), g("c20", 2), g("c30", 1)], notes="MK 103 の対戦車型")
plane("wa-de-do17z", "Do 17Z", "de", 1940, "attack", 300, 400, 3.5, [g("gunner-heavy", 1), (bombs(1000), 1)])
plane("wa-de-he111h", "He 111H", "de", 1941, "bomber", 340, 600, 5, [g("gunner-heavy", 1), (bombs(2000), 1)])

# ---- ソ連
plane("wa-su-i16", "I-16", "su", 1939, "fighter", 380, 250, 1.8, [g("mg7", 4)], notes="ShKAS 4。後期型の機関砲は入れない")
plane("wa-su-yak1", "Yak-1", "su", 1942, "fighter", 430, 250, 2, [g("mg7", 2), g("c20", 1)])
plane("wa-su-la5", "La-5", "su", 1943, "fighter", 450, 250, 2.2, [g("c20", 2)])
plane("wa-su-yak9", "Yak-9", "su", 1944, "fighter", 450, 300, 2, [g("mg12", 1), g("c20", 1)])
plane("wa-su-il2-1941", "Il-2(単座)", "su", 1941, "attack", 340, 250, 4.5, [g("mg7", 2), g("c23", 2), g("rs82", 8), (bombs(400), 1)])
plane("wa-su-il2-1942", "Il-2(複座)", "su", 1942, "attack", 330, 250, 4.5, [g("mg7", 2), g("c23", 2), g("gunner", 1), g("rs82", 4), (bombs(400), 1)])
plane("wa-su-il2-1943", "Il-2(複座。PTAB)", "su", 1943, "attack", 330, 250, 4.5, [g("mg7", 2), g("c23", 2), g("gunner", 1), g("rs82", 4), ("wa-ptab", 1)], notes="1943年7月から成形炸薬の小型爆弾 PTAB")
plane("wa-su-sb", "SB", "su", 1939, "attack", 350, 400, 3.5, [g("gunner", 1), (bombs(600), 1)])

# ---- 米
plane("wa-us-f4f", "F4F ワイルドキャット", "us", 1942, "fighter", 300, 350, 2.2, [g("mg12", 6)])
plane("wa-us-sbd", "SBD ドーントレス", "us", 1942, "diveBomber", 250, 400, 2.5, [g("mg12", 2), g("gunner", 1), (bombs(450), 1)], dive=True)
plane("wa-us-p39", "P-39・P-400 エアラコブラ", "us", 1942, "fighterBomber", 330, 300, 2.1, [g("mg12", 2), g("mg7", 4), g("c37", 1), (bombs(230), 1)], notes="P-400 は 20mm")
plane("wa-us-p40", "P-40 ウォーホーク", "us", 1942, "fighterBomber", 380, 350, 2.2, [g("mg12", 6), (bombs(230), 1)])
plane("wa-us-a36", "A-36 アパッチ", "us", 1943, "fighterBomber", 400, 300, 2.2, [g("mg12", 6), (bombs(450), 1)], dive=True, notes="ダイブブレーキつきの急降下爆撃型")
plane("wa-us-a20", "A-20・ボストン", "us", 1942, "attack", 400, 400, 3.5, [g("mg12", 4), g("gunner-heavy", 1), (bombs(900), 1)])
plane("wa-us-p47d", "P-47D サンダーボルト", "us", 1944, "fighterBomber", 480, 450, 2.6, [g("mg12", 8), (bombs(900), 1)], notes="500ポンド爆弾2")
plane("wa-us-p51d", "P-51 マスタング", "us", 1944, "fighter", 520, 600, 2, [g("mg12", 6)])
plane("wa-us-f6f", "F6F ヘルキャット", "us", 1944, "fighterBomber", 300, 450, 2.4, [g("mg12", 6), g("hvar", 6), (bombs(450), 1)])
plane("wa-us-tbm", "TBM アヴェンジャー", "us", 1944, "attack", 240, 400, 3.2, [g("mg12", 2), g("gunner-heavy", 1), g("hvar", 8), (bombs(900), 1)])
plane("wa-us-f4u", "F4U コルセア", "us", 1944, "fighterBomber", 340, 450, 2.4, [g("mg12", 6), g("hvar", 8), (bombs(900), 1)], notes="F4U-1D・F4U-4")
plane("wa-us-f51d", "F-51D マスタング(戦闘爆撃)", "us", 1950, "fighterBomber", 480, 450, 2, [g("mg12", 6), g("hvar", 6), (bombs(450), 1)], notes="爆弾かナパーム")
plane("wa-us-f80c", "F-80C シューティングスター", "us", 1950, "fighterBomber", 700, 350, 2.2, [g("mg12", 6), g("hvar", 8)], notes="ジェット。爆弾よりロケット弾とナパーム")

# ---- 英連邦
plane("wa-uk-hurricane1", "ハリケーン I", "uk", 1940, "fighter", 360, 300, 2, [g("mg7", 8)])
plane("wa-uk-hurricane2", "ハリケーン II(戦闘爆撃)", "uk", 1942, "fighterBomber", 350, 300, 2.1, [g("c20", 4), (bombs(230), 1)], notes="IIB・IIC の爆装")
plane("wa-uk-kittyhawk", "キティホーク", "uk", 1942, "fighterBomber", 380, 350, 2.2, [g("mg12", 6), (bombs(450), 1)])
plane("wa-uk-spitfire5", "スピットファイア V", "uk", 1942, "fighter", 400, 250, 2, [g("mg7", 4), g("c20", 2)])
plane("wa-uk-spitfire9", "スピットファイア IX", "uk", 1944, "fighter", 420, 300, 2, [g("mg7", 4), g("c20", 2)])
plane("wa-uk-typhoon", "タイフーン(ロケット弾)", "uk", 1944, "fighterBomber", 400, 250, 2.5, [g("c20", 4), ("wa-rp3", 8)], notes="RP-3 60ポンド8発")
plane("wa-uk-blenheim", "ブレニム IV", "uk", 1941, "attack", 320, 500, 3.5, [g("gunner", 1), (bombs(450), 1)])
plane("wa-uk-battle", "フェアリー バトル", "uk", 1940, "attack", 320, 400, 3, [g("gunner", 1), (bombs(450), 1)])

# ---- フランス
plane("wa-fr-ms406", "MS.406", "fr", 1940, "fighter", 400, 250, 2, [g("mg7", 2), g("c20", 1)])
plane("wa-fr-leo451", "LeO 451", "fr", 1940, "attack", 400, 500, 3.5, [g("gunner-heavy", 1), (bombs(1000), 1)])

# ---- 日本
plane("wa-jp-ki27", "九七式戦闘機(キ27)", "jp", 1939, "fighter", 350, 300, 1.8, [g("mg7", 2)])
plane("wa-jp-ki30", "九七式軽爆撃機(キ30)", "jp", 1939, "attack", 300, 350, 2.8, [g("mg7", 1), g("gunner", 1), (bombs(300), 1)])
plane("wa-jp-ki48", "九九式双発軽爆撃機(キ48)", "jp", 1942, "attack", 350, 500, 3.2, [g("gunner", 1), (bombs(400), 1)])
plane("wa-jp-a6m2", "零式艦上戦闘機二一型", "jp", 1942, "fighter", 330, 700, 1.8, [g("mg7", 2), g("c20", 2)])
plane("wa-jp-g3m", "九六式陸上攻撃機", "jp", 1941, "bomber", 300, 1000, 4, [g("gunner-heavy", 1), (bombs(800), 1)])
plane("wa-jp-g4m", "一式陸上攻撃機", "jp", 1942, "bomber", 315, 1100, 4, [g("gunner-heavy", 1), (bombs(800), 1)])

(ROOT / "data/weapons/ww2-air.json").write_text(json.dumps({"id": "ww2-air", "weapons": WEAPONS}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
(ROOT / "data/toe/ww2-air.json").write_text(json.dumps({"id": "ww2-air", "toes": TOES}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"wrote data/weapons/ww2-air.json ({len(WEAPONS)}), data/toe/ww2-air.json ({len(TOES)})")
