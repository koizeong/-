#!/usr/bin/env python3
"""
バトル・オブ・ブリテン 1940年8月の機種と地上の施設の武器・編制表を作る(BOB3。docs/research/battle-of-britain-1940.md の5)。

    python3 tools/packs/build_bob_1940.py

出力: data/weapons/bob-1940.json・data/toe/bob-1940.json
使い方:シナリオの packs に ["ww1-korea-generic", "naval-generic", "bob-1940"] と重ねる。ルールパックは ww1-korea(空対空の誘導弾 aam はない。
空戦は機銃の撃ち合い、地上の電探は対空の捜索電探 airSearchRadarM、海の側だけを見る扇 airSearchArcDeg)。

中身:
- 盤上の航空隊(海戦の航空隊と同じ仕組み):Bf 109E・Bf 110C・Ju 87B・Do 17Z・He 111H・Ju 88A、ハリケーン I・スピットファイア I。1隊12機
- 動かない地上の施設(fixedSite):区の飛行場・前の飛行場(airbase=盤上の航空隊の基地)、チェーン・ホーム(CH)・チェーン・ホーム・ロー(CHL)の電探の局、
  監視隊(Observer Corps)の見張りの網(陸の上の短い目。低い機も見る)

ID は bob-。数値はすべて仮置き。機銃の空戦の力・爆弾の威力は大西洋 1940〜41年の航空隊(atlantic-air-1941)の物差しにそろえた。
巡航の速さ・行動半径は一般に知られた値の概数。Bf 109E の行動半径は、北フランスから出てロンドンの上にいられるのが10〜20分という調査メモの数に合わせて約 200km。
電探の届く距離は調査メモの1(CH は高い所の大きな編隊を約 160km〜、低い機は約 40km。CHL は届く距離が短く低い機も見る)。
TODO(要裏取り):出典候補は Price『The Hardest Day』、Wood & Dempster『The Narrow Margin』、Mason『The Battle of Britain』、
英の公式戦史『The Defence of the United Kingdom』、Green『Warplanes of the Third Reich』、飛行場の対空砲の数は Dobinson『AA Command』。
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TOD = "TODO(要裏取り)"


def w(name, bands, soft=1.0, armored=1.0, aa=0.0, suppression=0.5, **extra):
    d = {"name": name, "bands": [{"maxRangeM": r, "power": p} for r, p in bands], "effectiveness": {"soft": soft, "armored": armored}, "indirect": False, "ammoPerMin": 0, "suppression": suppression, "antiAir": aa}
    d.update(extra)
    return d


WEAPONS = {
    # ---- 機銃・機関砲(1機分)----
    # 空戦の力 aa は atlantic-air-1941(Bf 109 3.4・ハリケーン 3.0)の約 0.15 倍。海戦の物差しのままでは3日の間に両軍とも7割近くを、0.35 倍でも英の戦闘機の6割を失った
    # (v0 の試し。史実の8月16〜18日は独の損失が出撃の数%、英は戦闘機の1〜2割ほど。調査メモの3)
    "bob-bf109e-guns": w("Bf 109E の 7.92mm 機銃2・20mm 機関砲2(1機分)", [(500, 0.5)], armored=0.05, aa=0.5),
    "bob-bf110c-guns": w("Bf 110C の機銃4・機関砲2(1機分)", [(500, 0.8)], armored=0.05, aa=0.36),
    "bob-hurricane-guns": w("ハリケーン I の .303 機銃8(1機分)", [(500, 0.45)], armored=0.05, aa=0.42),
    "bob-spitfire-guns": w("スピットファイア I の .303 機銃8(1機分)", [(500, 0.45)], armored=0.05, aa=0.45),
    "bob-gunner-mg": w("爆撃機の旋回機銃(1機分)", [(500, 0.1)], armored=0.02, aa=0.12),
    # ---- 爆弾(1機分。地上の施設を叩く。威力は atlantic-air-1941 の物差し)----
    "bob-ju87-bomb": w("Ju 87B の急降下爆撃(500kg・1機分)", [(500, 160)], armored=0.8, aa=0.6),
    "bob-do17-bombs": w("Do 17Z の水平爆撃・低空の爆撃(1機分)", [(500, 45)], armored=0.5, aa=0.8),
    "bob-he111-bombs": w("He 111H の水平爆撃(1機分)", [(500, 55)], armored=0.5, aa=0.8),
    "bob-ju88-bombs": w("Ju 88A の緩降下爆撃(1機分)", [(500, 80)], armored=0.6, aa=0.8),
    "bob-bf110-bombs": w("Bf 110C の戦闘爆撃(第210試験飛行隊。1機分)", [(500, 50)], armored=0.5, aa=2.0),
    # ---- 飛行場の対空砲(1門)----
    "bob-bofors": w("40mm 機関砲 ボフォース(1門)", [(2000, 0.3)], aa=0.6, antiAirRadiusM=2000),
    "bob-37in": w("3.7インチ 高射砲(1門)", [(4000, 0.5)], aa=1.0, antiAirRadiusM=5000),
    "bob-lmg-aa": w("対空機関銃(ルイス・ブレン。1挺)", [(800, 0.1)], aa=0.15, antiAirRadiusM=800),
}

TOES = {}


def air_group(tid, name, role, n, hp, weapons, speed_kmh, radius_km, nation, cap=None, turn=None, altitude=None, vision_m=None, notes=TOD):
    a = {"role": role, "speedMpm": round(speed_kmh * 1000 / 60), "radiusM": int(radius_km * 1000)}
    if vision_m:
        a["visionM"] = vision_m
    if altitude:
        a["altitude"] = altitude
    if cap:
        a["capMinutes"] = cap
    if turn:
        a["turnaroundMinutes"] = turn
    TOES[tid] = {
        "name": name, "branch": "air_group", "armorRatio": 0, "frontageM": 0,
        "supply": {"ammoCapacityT": 1, "fuelCapacityT": 0, "fuelPerKmT": 0},
        "air": a,
        "elements": [{"name": "機", "count": n, "hitPoints": hp, "weapons": [{"weapon": wid, "count": 1} for wid in weapons]}],
        "symbol": {"echelon": "company", "modifiers": []},
        "nation": nation,
        "notes": notes,
    }


def site(tid, name, branch, nation, elements, radar_km=None, look_down=False, arc=None, airbase=False, notes=TOD):
    """動かない地上の施設(fixedSite)。elements=(名前, 数, 1つの耐久, [(武器, 数)])"""
    t = {
        "name": name, "branch": branch, "armorRatio": 0, "frontageM": 500,
        "supply": {"ammoCapacityT": 50, "fuelCapacityT": 50, "fuelPerKmT": 0.01},
        "fixedSite": True,
        "elements": [{"name": en, "count": c, "hitPoints": hp, "weapons": [{"weapon": wid, "count": k} for wid, k in ws]} for en, c, hp, ws in elements],
        "symbol": {"echelon": "battalion" if airbase else "company", "modifiers": []},
        "nation": nation,
        "notes": notes,
    }
    if airbase:
        t["airbase"] = True
    if radar_km:
        t["airSearchRadarM"] = int(radar_km * 1000)
    if look_down:
        t["airSearchLookDown"] = True
    if arc:
        t["airSearchArcDeg"] = arc
    TOES[tid] = t


# ---- 盤上の航空隊(1隊12機)。速さは巡航(km/時)、行動半径(km)は概数 ----
# 1機の耐久は atlantic-air-1941 にそろえる(戦闘機 2〜2.6、爆撃機 3〜4)
# 帰ってから再び出られるまで(turn。分):独の爆撃機は 150〜180、Bf 109E は 120、英の戦闘機は 60(仮置き。独の飛行隊は1日に1〜3回、英は2〜4回ほど出た。TODO(要裏取り))
# Ju 87・Do 17 の一部は低く来る(電探の CH では近くまで見えない。CHL と監視隊が見る)。8月18日のケンリーへの Do 17 の低空の奇襲
air_group("bob-de-bf109e-12", "Bf 109E 戦闘機中隊(12機)", "fighter", 12, 2.0, ["bob-bf109e-guns"], 480, 200, "de", cap=20, turn=120,
          notes=f"行動半径は北フランスからロンドンの上に10〜20分いられる概数(調査メモの2)。{TOD}")
air_group("bob-de-bf110c-12", "Bf 110C 駆逐機中隊(12機)", "fighter", 12, 2.6, ["bob-bf110c-guns"], 450, 400, "de", cap=40, turn=150)
air_group("bob-de-bf110f-12", "Bf 110C 戦闘爆撃機中隊(第210試験飛行隊。12機)", "strike", 12, 2.6, ["bob-bf110-bombs", "bob-gunner-mg"], 450, 350, "de", turn=150, altitude="low",
          notes=f"低く速く来て飛行場・電探を叩いた戦闘爆撃の隊。{TOD}")
air_group("bob-de-ju87b-12", "Ju 87B 急降下爆撃機中隊(12機)", "strike", 12, 2.5, ["bob-ju87-bomb", "bob-gunner-mg"], 300, 250, "de", turn=150)
air_group("bob-de-do17z-12", "Do 17Z 爆撃機中隊(12機)", "strike", 12, 3.0, ["bob-do17-bombs", "bob-gunner-mg"], 350, 330, "de", turn=165)
air_group("bob-de-do17z-12l", "Do 17Z 爆撃機中隊(低空の奇襲。12機)", "strike", 12, 3.0, ["bob-do17-bombs", "bob-gunner-mg"], 350, 330, "de", turn=165, altitude="low",
          notes=f"8月18日のケンリーへの低空の奇襲(第76爆撃航空団の第9中隊)のように、低く来て電探の CH には近くまで見えない隊。{TOD}")
air_group("bob-de-he111h-12", "He 111H 爆撃機中隊(12機)", "strike", 12, 4.0, ["bob-he111-bombs", "bob-gunner-mg"], 330, 500, "de", turn=180)
air_group("bob-de-ju88a-12", "Ju 88A 爆撃機中隊(12機)", "strike", 12, 3.5, ["bob-ju88-bombs", "bob-gunner-mg"], 370, 500, "de", turn=180)
air_group("bob-uk-hurricane-12", "ハリケーン I 戦闘機飛行隊(12機)", "fighter", 12, 2.2, ["bob-hurricane-guns"], 450, 200, "uk", cap=60, turn=60,
          notes=f"緊急発進して上空直衛に1時間ほど。着陸して給油・弾込めに約1時間。{TOD}")
air_group("bob-uk-spitfire-12", "スピットファイア I 戦闘機飛行隊(12機)", "fighter", 12, 2.1, ["bob-spitfire-guns"], 480, 200, "uk", cap=60, turn=60,
          notes=f"緊急発進して上空直衛に1時間ほど。着陸して給油・弾込めに約1時間。{TOD}")

# ---- 動かない地上の施設 ----
# 区の飛行場:耐久は爆弾の威力との釣り合いで置いた仮置き。戦力6割を割ると発着できない。
# 中部ヨーロッパの航空戦の飛行場と同じ 220 では、Ju 87 の1回の攻撃で飛行場・電探の局が丸ごと壊れた(v0 の試し。史実では数時間〜1日で戻った)ので2倍にした
site("bob-uk-sector", "区の飛行場(区の作戦室)", "infantry", "uk",
     [("滑走路・格納庫", 1, 200, []), ("区の作戦室・燃料・宿舎", 1, 200, []), ("対空の守り(ボフォース・3.7インチ・機関銃)", 1, 20, [("bob-bofors", 4), ("bob-37in", 4), ("bob-lmg-aa", 8)])],
     airbase=True, notes=f"耐久は爆弾の威力との釣り合いで置いた仮置き。対空砲の数は {TOD}(Dobinson『AA Command』)")
site("bob-uk-forward", "前の飛行場(衛星の飛行場)", "infantry", "uk",
     [("滑走路・格納庫", 1, 160, []), ("燃料・宿舎", 1, 120, []), ("対空の守り(ボフォース・機関銃)", 1, 15, [("bob-bofors", 2), ("bob-lmg-aa", 8)])],
     airbase=True, notes=f"マンストン・ホーキンジ・リムなど海岸の前の飛行場。{TOD}")
# 電探の局:海の側だけを見る(扇 120度。局の向きを海へ)。CH は低い機を見下ろせない(ルールパックの lowAltitudeRadarShare)
site("bob-uk-ch", "チェーン・ホームの電探の局(CH)", "anti_aircraft", "uk", [("送信塔・受信塔・送受信所", 1, 250, [("bob-lmg-aa", 4)])], radar_km=180, arc=120,
     notes=f"高い所の大きな編隊をおよそ 160〜320km 先から見た(調査メモの1。条件で違う)。低い機は約 40km まで見えない。{TOD}")
site("bob-uk-chl", "チェーン・ホーム・ローの電探の局(CHL)", "anti_aircraft", "uk", [("回る空中線・送受信所", 1, 160, [("bob-lmg-aa", 2)])], radar_km=60, look_down=True, arc=120,
     notes=f"低く飛ぶ機を約 150m まで見る。届く距離は CH より短い(調査メモの1)。{TOD}")
# 監視隊:陸の上の目と耳。届く距離は短いが低い機も見る(電探の仕組みを借りた見張りの網。電波は出さない)
site("bob-uk-roc", "監視隊の見張りの網(Observer Corps)", "anti_aircraft", "uk", [("見張り所の群れ", 1, 20, [])], radar_km=25, look_down=True,
     notes=f"見張り所の群れを1つにまとめた。目と耳で数と高さを見積もる。雲の中・高い所は追いにくい(調査メモの1)。{TOD}")

weapons = {"id": "bob-1940", "notes": "バトル・オブ・ブリテン 1940年8月の機銃・爆弾と飛行場の対空砲。1機・1門あたり。数値は仮置き(tools/packs/build_bob_1940.py)。", "weapons": WEAPONS}
# 急降下爆撃の装備(ダイブブレーキ・急降下に耐える機体・降下の照準器。ジェットはスピードブレーキと降下の投弾)のある攻撃機(ユーザー判断 2026-12)。
# 攻撃機は書かなければ急降下爆撃に出せない(双発でも装備があれば出せる。例:銀河・Ju 88)
for _k, _t in TOES.items():
    if _k.startswith(("bob-de-ju87b-", "bob-de-ju88a-")):
        _t["air"]["diveCapable"] = True
toe = {"id": "bob-1940", "notes": "バトル・オブ・ブリテン 1940年8月の盤上の航空隊(1隊12機)と、動かない地上の施設(飛行場・電探の局・監視隊)。数値は仮置き(tools/packs/build_bob_1940.py)。", "toes": TOES}
(ROOT / "data/weapons/bob-1940.json").write_text(json.dumps(weapons, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
(ROOT / "data/toe/bob-1940.json").write_text(json.dumps(toe, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"wrote data/weapons/bob-1940.json, data/toe/bob-1940.json ({len(WEAPONS)} weapons, {len(TOES)} toes)")
