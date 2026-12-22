#!/usr/bin/env python3
"""
架空の米ソ大戦(1980年)の航空戦だけの作戦の武器と編制表を作る(BVR3。docs/research/bvr.md の3・4.2)。

    python3 tools/packs/build_cold_war_air.py

出力: data/weapons/cw-air.json・data/toe/cw-air.json
使い方:シナリオの packs に ["ww1-korea-generic", "naval-generic", "cw-air"] と重ねる(旋回機銃 gunner_mg は naval-generic のもの)。
ルールパックは cold-war(airGroups.aam がある)。

中身:
- 盤上の航空隊(海戦の航空隊と同じ仕組み)の戦闘機・攻撃機・早期警戒機・偵察機。空対空の誘導弾は武器の aam、機上の電探は air.radar、
  電波妨害は air.ecm、上空直衛の時間と再出撃までの時間は air.capMinutes・air.turnaroundMinutes(ジェット機は燃料の限りで短い)
- 動かない地上の施設(fixedSite):飛行場(airbase=盤上の航空隊の基地)・対空の捜索電探の基地(地上の要撃管制・管制報告所)・
  地対空誘導弾の陣地(武器の aam で、空対空の誘導弾と同じ仕組みで撃つ)

ID は cwa-(陸の cw-us・cw-su、海の cw-naval と重ならない名前)。
数値はすべて仮置き。誘導弾の射程・速さは一般に知られた値の概数、当たる見込みは調査メモの1の表(ベトナムの AIM-7 が約1割、
湾岸戦争の視程外 34%・視程内 67%、フォークランドの AIM-9L が約7割)に、ルールパックの回避(電波誘導 0.6・赤外線 0.85)と
距離の落ち方をかけて合うように置いた。機上の電探の見上げ・見下ろしの距離は MiG-23ML のサプフィール 23ML(見上げ 65km・見下ろし 25km)だけ
調査メモの数で、ほかは概数。
TODO(要裏取り):出典候補は Higby「Promise and Reality: Beyond Visual Range (BVR) Air-to-Air Combat」(2005、DTIC ADA460177)、
『Jane's All the World's Aircraft 1980-81』、Gordon『Mikoyan MiG-23/27』、Zaloga『Soviet Air Defence Missiles』、
米陸軍 FM 44-90(ホーク)・FM 44-1。
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TOD = "TODO(要裏取り)"


def w(name, bands=((1, 0),), armored=0.0, aa=0.0, suppression=0.0, **extra):
    d = {"name": name, "bands": [{"maxRangeM": r, "power": p} for r, p in bands], "effectiveness": {"soft": 1.0, "armored": armored}, "indirect": False, "ammoPerMin": 0, "suppression": suppression, "antiAir": aa}
    d.update(extra)
    return d


def aam(name, range_km, min_km, mach, guidance, pk, reliability, altitude=None):
    """空対空・地対空の誘導弾(武器の aam)。速さはマッハ × 330m/s の概数。直接射撃・対空砲火には使わない(bands・antiAir は形だけ)"""
    extra = {"aam": {"rangeM": int(range_km * 1000), "minRangeM": int(min_km * 1000), "speedMps": round(mach * 330), "guidance": guidance, "pk": pk, "reliability": reliability}}
    if altitude:
        extra["antiAirAltitude"] = altitude
    return w(name, **extra)


WEAPONS = {
    # ---- 空対空の誘導弾(1発)----
    "cwa-aim7f": aam("空対空誘導弾 AIM-7F スパロー", 45, 1.5, 4.0, "semiActive", 0.55, 0.85),
    "cwa-aim7e": aam("空対空誘導弾 AIM-7E スパロー", 30, 1.5, 3.5, "semiActive", 0.45, 0.7),
    "cwa-aim9l": aam("空対空誘導弾 AIM-9L サイドワインダー", 12, 0.5, 2.5, "ir", 0.75, 0.9),
    "cwa-aim9j": aam("空対空誘導弾 AIM-9J サイドワインダー", 8, 0.5, 2.5, "ir", 0.55, 0.85),
    "cwa-r23r": aam("空対空誘導弾 R-23R(AA-7 エイペックス)", 35, 1.0, 3.0, "semiActive", 0.45, 0.75),
    "cwa-r60": aam("空対空誘導弾 R-60(AA-8 エイフィッド)", 7, 0.3, 2.5, "ir", 0.6, 0.85),
    "cwa-r13m": aam("空対空誘導弾 R-13M(AA-2 アトール)", 8, 0.5, 2.5, "ir", 0.5, 0.8),
    # ---- 機関砲(1機分。視程内の空戦の力。airGroups の空戦は8km の内)----
    # 視程内の空戦(airGroups の空戦は8km の内・物差しは第二次大戦の機銃に合わせたもの)は、赤外線の誘導弾を aam で別に撃つので機関砲だけの小さな値。
    # 前は 3.0(1機)で、12機の隊が視程内で1分に相手の隊の2割を落としていた(v0 の試し)
    "cwa-m61": w("20mm 機関砲 M61(1機分)", ((500, 1.0),), armored=0.05, aa=1.0, suppression=0.5),
    "cwa-gsh23": w("23mm 機関砲 GSh-23L(1機分)", ((500, 1.0),), armored=0.05, aa=0.8, suppression=0.5),
    "cwa-gsh6": w("23mm・30mm 機関砲(MiG-27・Su-24。1機分)", ((500, 2.0),), armored=0.2, aa=0.5, suppression=0.5),
    # ---- 対地の兵装(1機分。陸の施設を叩く。威力は東地中海の A-7E の爆弾を物差しにした仮置き)----
    "cwa-f4-bombs": w("F-4E の爆弾(Mk 82 など。1機分)", ((500, 100),), armored=0.5, suppression=1.0),
    "cwa-su17-bombs": w("Su-17M3 の爆弾(FAB-250 など。1機分)", ((500, 90),), armored=0.5, suppression=1.0),
    "cwa-mig27-bombs": w("MiG-27 の爆弾(FAB-500 など。1機分)", ((500, 110),), armored=0.5, suppression=1.0),
    "cwa-su24-bombs": w("Su-24 の爆弾(FAB-500 など。1機分)", ((500, 160),), armored=0.5, suppression=1.0),
    # ---- 地対空誘導弾(1発)。届く距離・高さの帯は概数 ----
    "cwa-hawk": aam("地対空誘導弾 改良ホーク(MIM-23B)", 40, 1.5, 2.5, "semiActive", 0.6, 0.8, altitude="both"),
    "cwa-nike": aam("地対空誘導弾 ナイキ・ハーキュリーズ(MIM-14)", 140, 5, 3.5, "semiActive", 0.5, 0.75, altitude="high"),
    "cwa-chaparral": aam("地対空誘導弾 チャパラル(MIM-72)", 6, 0.5, 1.5, "ir", 0.4, 0.8, altitude="low"),
    "cwa-sa2": aam("地対空誘導弾 S-75(SA-2)", 40, 7, 3.5, "semiActive", 0.45, 0.75, altitude="high"),
    "cwa-sa3": aam("地対空誘導弾 S-125(SA-3)", 25, 3.5, 3.0, "semiActive", 0.5, 0.75, altitude="both"),
    "cwa-sa6": aam("地対空誘導弾 2K12 クーブ(SA-6)", 24, 4, 2.8, "semiActive", 0.55, 0.8, altitude="both"),
    "cwa-sa9": aam("地対空誘導弾 9K31 ストレラ-1(SA-9)", 4.2, 0.8, 1.8, "ir", 0.35, 0.8, altitude="low"),
    # ---- 対空機関砲(施設の守り。攻撃に入った機を撃つ。1門)----
    "cwa-vulcan": w("20mm 対空機関砲 M163 バルカン(1両)", ((1500, 0.5),), aa=1.0, antiAirRadiusM=2000, antiAirAltitude="low"),
    "cwa-zsu234": w("23mm 自走高射機関砲 ZSU-23-4 シルカ(1両)", ((2000, 0.6),), aa=1.2, antiAirRadiusM=2500, antiAirAltitude="low"),
    "cwa-s60": w("57mm 高射機関砲 S-60(1門)", ((4000, 0.4),), aa=0.8, antiAirRadiusM=5000, antiAirAltitude="both"),
    # ---- 対電波放射源の誘導弾(AIR3。SEAD の任務に出られる印 antiRadiation。地上の撃ち合いの威力は小さな仮置き)----
    "cwa-agm78": w("対電波放射源誘導弾 AGM-78 スタンダード ARM・AGM-45 シュライク(1機分)", ((500, 20),), armored=0.3, suppression=1.0, antiRadiation=True),
}

TOES = {}


def air_group(tid, name, role, n, weapons, speed_kmh, radius_km, hp, nation, radar=None, ecm=None, cap=None, turn=None, altitude=None, vision_m=None, search_km=None, look_down=False, notes=TOD):
    a = {"role": role, "speedMpm": round(speed_kmh * 1000 / 60), "radiusM": int(radius_km * 1000)}
    if vision_m:
        a["visionM"] = vision_m
    if altitude:
        a["altitude"] = altitude
    if radar:
        a["radar"] = {"lookUpM": int(radar[0] * 1000), "lookDownM": int(radar[1] * 1000)}
    if ecm is not None:
        a["ecm"] = ecm
    if cap:
        a["capMinutes"] = cap
    if turn:
        a["turnaroundMinutes"] = turn
    t = {
        "name": name, "branch": "air_group", "armorRatio": 0, "frontageM": 0,
        "supply": {"ammoCapacityT": 1, "fuelCapacityT": 0, "fuelPerKmT": 0},
        "air": a,
        "elements": [{"name": "機", "count": n, "hitPoints": hp, "weapons": [{"weapon": wid, "count": c} for wid, c in weapons]}],
        "symbol": {"echelon": "company", "modifiers": []},
        "nation": nation,
        "notes": notes,
    }
    if search_km:
        t["airSearchRadarM"] = int(search_km * 1000)
    if look_down:
        t["airSearchLookDown"] = True
    TOES[tid] = t


def site(tid, name, branch, nation, elements, radar_km=None, look_down=False, airbase=False, notes=TOD):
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
    TOES[tid] = t


# ---- 盤上の航空隊(12機の飛行隊。早期警戒機・偵察機は少数)。速さは巡航(km/時)、行動半径(km)は概数 ----
# 1機の耐久は10(早期警戒機は12)。損耗率は耐久の重みで数えるので、地上の施設(飛行場 220・陣地 70 前後)と航空隊の重みが近くなるように置いた。
# 誘導弾で落ちる機は耐久によらず1発1機(aamDamage)
# 電探(見上げ・見下ろし km)は戦闘機ほどの大きさの目標への概数。MiG-23ML のサプフィール 23ML は調査メモの数(65・25)
air_group("cwa-us-f15a-12", "F-15A 戦闘飛行隊(12機)", "fighter", 12, [("cwa-aim7f", 4), ("cwa-aim9l", 4), ("cwa-m61", 1)], 900, 600, 10.0, "us",
          radar=(100, 80), ecm=0.85, cap=60, turn=45)
air_group("cwa-us-f4e-12", "F-4E 戦闘飛行隊(12機。防空)", "fighter", 12, [("cwa-aim7e", 4), ("cwa-aim9j", 4), ("cwa-m61", 1)], 850, 500, 10.0, "us",
          radar=(60, 15), ecm=0.9, cap=50, turn=50)
air_group("cwa-us-f4e-12s", "F-4E 戦闘飛行隊(12機。対地)", "strike", 12, [("cwa-f4-bombs", 1), ("cwa-aim9j", 2), ("cwa-m61", 1)], 850, 450, 10.0, "us",
          radar=(60, 15), ecm=0.8, turn=60, altitude="low")
air_group("cwa-us-e3a-2", "E-3A 早期警戒管制機(2機)", "scout", 2, [("gunner_mg", 1)], 750, 1000, 12.0, "us",
          cap=420, turn=120, vision_m=30000, search_km=400, look_down=True,
          notes=f"見下ろしの対空捜索電探(AN/APY-1)。1980年に米空軍の E-3A が西ドイツの上を回っていたかは {TOD}(NATO の E-3A の部隊は1982年から)。滞空7時間は空中給油なしの概数")
air_group("cwa-us-rf4c-4", "RF-4C 偵察飛行隊(4機)", "scout", 4, [("gunner_mg", 1)], 900, 600, 10.0, "us", vision_m=20000, altitude="low", turn=60)
air_group("cwa-su-mig23ml-12", "MiG-23ML 戦闘機連隊の飛行隊(12機)", "fighter", 12, [("cwa-r23r", 2), ("cwa-r60", 4), ("cwa-gsh23", 1)], 850, 450, 10.0, "su",
          radar=(65, 25), ecm=0.95, cap=45, turn=40)
air_group("cwa-su-mig21bis-12", "MiG-21bis 戦闘機連隊の飛行隊(12機)", "fighter", 12, [("cwa-r13m", 2), ("cwa-r60", 2), ("cwa-gsh23", 1)], 850, 350, 10.0, "su",
          radar=(30, 0), cap=40, turn=35)
air_group("cwa-su-su17m3-12", "Su-17M3 戦闘爆撃機連隊の飛行隊(12機)", "strike", 12, [("cwa-su17-bombs", 1), ("cwa-r60", 2), ("cwa-gsh6", 1)], 850, 400, 10.0, "su",
          ecm=0.9, turn=50, altitude="low")
air_group("cwa-su-mig27-12", "MiG-27 戦闘爆撃機連隊の飛行隊(12機)", "strike", 12, [("cwa-mig27-bombs", 1), ("cwa-r60", 2), ("cwa-gsh6", 1)], 850, 350, 10.0, "su",
          ecm=0.9, turn=50, altitude="low")
air_group("cwa-su-su24-12", "Su-24 爆撃機連隊の飛行隊(12機)", "strike", 12, [("cwa-su24-bombs", 1), ("cwa-gsh6", 1)], 850, 600, 10.0, "su",
          ecm=0.8, turn=60, altitude="low")
air_group("cwa-su-mig21r-4", "MiG-21R 偵察飛行隊(4機)", "scout", 4, [("gunner_mg", 1)], 850, 400, 10.0, "su", vision_m=20000, altitude="low", turn=60)

# ---- SEAD・電子妨害・空中給油(AIR3。docs/air-missions.md の12)----
air_group("cwa-us-f4g-8", "F-4G ワイルド・ウィーゼル飛行隊(8機)", "strike", 8, [("cwa-agm78", 1), ("cwa-aim7e", 2), ("cwa-m61", 1)], 850, 450, 10.0, "us",
          radar=(60, 15), ecm=0.8, cap=50, turn=60,
          notes=f"F-4G は1978年から。1980年に西ドイツ(第52戦術戦闘航空団)にいたかは {TOD}。兵装は AGM-78・AGM-45(AGM-88 HARM は1985年から)")
air_group("cwa-us-kc135-2", "KC-135A 空中給油機(2機)", "scout", 2, [("gunner_mg", 1)], 800, 1500, 12.0, "us", cap=360, turn=120,
          notes=f"給油の届く距離・周回の時間は仮置き {TOD}")
TOES["cwa-us-kc135-2"]["air"]["tanker"] = {"radiusM": 60000}
air_group("cwa-su-yak28pp-4", "Yak-28PP 電子妨害機(4機)", "scout", 4, [("gunner_mg", 1)], 800, 500, 10.0, "su", cap=60, turn=60,
          notes=f"前線航空軍の遠くからの妨害機。妨害の強さ・届く距離は仮置き {TOD}")
TOES["cwa-su-yak28pp-4"]["air"]["jammer"] = {"radiusM": 60000, "multiplier": 0.6}

# ---- 動かない地上の施設 ----
# 飛行場:滑走路・誘導路・掩体と整備の施設。戦力6割(airGroups.carrierOpsMinStrength)を下回ると発着できない(滑走路の穴)
site("cwa-us-airbase", "飛行場(NATO)", "infantry", "us",
     [("滑走路・誘導路", 1, 100, []), ("掩体・整備・燃料", 1, 100, []), ("対空の守り(バルカン・チャパラル)", 1, 20, [("cwa-vulcan", 4), ("cwa-chaparral", 8)])],
     radar_km=60, airbase=True, notes=f"耐久は爆弾の威力との釣り合いで置いた仮置き。施設の守りの数は {TOD}")
site("cwa-su-airbase", "飛行場(ワルシャワ条約機構)", "infantry", "su",
     [("滑走路・誘導路", 1, 100, []), ("掩体・整備・燃料", 1, 100, []), ("対空の守り(S-60・SA-9)", 1, 20, [("cwa-s60", 6), ("cwa-sa9", 8)])],
     radar_km=60, airbase=True, notes=f"耐久は爆弾の威力との釣り合いで置いた仮置き。施設の守りの数は {TOD}")
# 対空の捜索電探の基地(管制報告所・地上の要撃管制)。地上の電探は低く飛ぶ機を見下ろせない(lowAltitudeRadarShare)
site("cwa-us-crc", "管制報告所(対空の捜索電探)", "anti_aircraft", "us", [("電探・管制", 1, 60, [])], radar_km=350)
site("cwa-su-gci", "地上の要撃管制の電探の基地(P-14・P-35)", "anti_aircraft", "su", [("電探・管制", 1, 60, [])], radar_km=300)
# 地対空誘導弾の陣地(中隊)。発射機の数 × 1基あたりの弾(予備を含む)。電探は射撃の電探と捕捉の電探をまとめた概数
site("cwa-us-hawk-bty", "改良ホークの中隊", "anti_aircraft", "us", [("発射機", 6, 8, [("cwa-hawk", 3)]), ("電探・射撃統制", 1, 20, [])], radar_km=60, look_down=True,
     notes=f"低空の捕捉電探(CWAR)で低く飛ぶ機も捉える。射撃の電探(HPIR)で照らす。発射機1基3発、予備の弾なし({TOD})")
site("cwa-us-nike-bty", "ナイキ・ハーキュリーズの中隊", "anti_aircraft", "us", [("発射機", 9, 8, [("cwa-nike", 1)]), ("電探・射撃統制", 1, 20, [])], radar_km=200,
     notes=f"高い所だけ(低く飛ぶ機は撃たない)。1980年の西ドイツの配置は {TOD}")
site("cwa-su-sa2-bn", "S-75(SA-2)の大隊", "anti_aircraft", "su", [("発射機", 6, 8, [("cwa-sa2", 2)]), ("電探・射撃統制", 1, 20, [])], radar_km=150)
site("cwa-su-sa3-bn", "S-125(SA-3)の大隊", "anti_aircraft", "su", [("発射機", 4, 8, [("cwa-sa3", 4)]), ("電探・射撃統制", 1, 20, [])], radar_km=50, look_down=True,
     notes=f"低空用(低く飛ぶ機も捉える)。発射機1基4発、予備の弾なし({TOD})")
site("cwa-su-sa6-bty", "2K12 クーブ(SA-6)の中隊", "anti_aircraft", "su", [("発射機", 4, 8, [("cwa-sa6", 3)]), ("電探・射撃統制", 1, 20, [("cwa-zsu234", 4)])], radar_km=50, look_down=True,
     notes=f"師団の防空。動ける装備だが、1日の航空戦の間は陣地にいるものとして動かない施設にした。シルカを添えた({TOD})")

weapons = {"id": "cw-air", "notes": "架空の米ソ大戦(1980年)の航空戦だけの作戦の空対空・地対空の誘導弾と機関砲・対地の兵装。naval-generic の後ろに重ねる。数値は仮置き(tools/packs/build_cold_war_air.py)。", "weapons": WEAPONS}
# 急降下爆撃の装備(ダイブブレーキ・急降下に耐える機体・降下の照準器。ジェットはスピードブレーキと降下の投弾)のある攻撃機(ユーザー判断 2026-12)。
# 攻撃機は書かなければ急降下爆撃に出せない(双発でも装備があれば出せる。例:銀河・Ju 88)
for _k, _t in TOES.items():
    if _k.startswith(("cwa-us-f4e-12s", "cwa-su-su17m3-", "cwa-su-mig27-", "cwa-su-su24-", "cwa-us-f4g-")):
        _t["air"]["diveCapable"] = True
toe = {"id": "cw-air", "notes": "架空の米ソ大戦(1980年)の航空戦だけの作戦の、盤上の航空隊と動かない地上の施設(飛行場・電探の基地・地対空誘導弾の陣地)。naval-generic の後ろに重ねる。数値は仮置き(tools/packs/build_cold_war_air.py)。", "toes": TOES}
(ROOT / "data/weapons/cw-air.json").write_text(json.dumps(weapons, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
(ROOT / "data/toe/cw-air.json").write_text(json.dumps(toe, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"wrote data/weapons/cw-air.json, data/toe/cw-air.json ({len(WEAPONS)} weapons, {len(TOES)} toes)")
