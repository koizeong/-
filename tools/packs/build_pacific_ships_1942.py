#!/usr/bin/env python3
"""
太平洋 1942年の艦級(日本・米・豪・英・蘭)の武器と編制表を作る。艦は1隻ずつのユニット(編制表の ship)。

    python3 tools/packs/build_pacific_ships_1942.py

出力: data/weapons/pacific-ships-1942.json・data/toe/pacific-ships-1942.json
使い方:シナリオの packs に ["ww1-korea-generic", "naval-generic", "pacific-ships-1942"] と重ねる(対空機銃 naval_aa は汎用のもの)。

艦級の諸元(排水量・速力・装甲・砲の数と配置・発射管)は、出典候補の数字をもとにした。根拠と確かめの残りは
docs/research/pacific-ships-1942.md。出典候補:
- NavWeaps(navweaps.com)の各砲・魚雷の頁
- Campbell『Naval Weapons of World War Two』(1985)
- Lacroix & Wells『Japanese Cruisers of the Pacific War』(1997)、Jentschura ほか『Warships of the Imperial Japanese Navy 1869–1945』
- Friedman『U.S. Cruisers』『U.S. Destroyers』『U.S. Battleships』、Raven & Roberts『British Cruisers of World War Two』

ゲームの値への直し方(どれも仮置き):
- 耐久(浮力)= 60 ×(基準排水量 千トン)^0.85。駆逐艦 ≒110、重巡 ≒500、戦艦 ≒1200
- 砲の威力は1門あたり。汎用の艦砲(gun_8in など)を物差しにして、弾の重さと発射の速さで上下させた。貫通力は S2 で入れる
- 艦首・片舷・艦尾へ向けられる数は、砲塔・砲架の配置から数えた。舷側の砲廓・両舷の砲架は片舷に半分、艦首・艦尾は配置から
  TODO(要裏取り):砲廓砲・両舷の高角砲の艦首・艦尾への射界は、艦ごとの射界図で確かめる
- 魚雷は走る魚雷(雷速・射程・炸薬・信頼性 torpedoRun)。米の Mk15 は1942年の不発・深度の不具合で、当たって爆発するのは5割(仮置き)。
  日本の重巡・陽炎型・吹雪型は次発装填1回(艦ごとの有無は TODO(要裏取り))。TODO(要裏取り):Newpower『Iron Men and Tin Fish』
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
KN = 30.87  # 1ノット(m/分)


def w(name, bands, armored=0.7, aa=0.0, ammo=0.0001, suppression=0.5, **extra):
    d = {"name": name, "bands": [{"maxRangeM": r, "power": p} for r, p in bands], "effectiveness": {"soft": 1.0, "armored": armored}, "indirect": False, "ammoPerMin": ammo, "suppression": suppression, "antiAir": aa}
    d.update(extra)
    return d


def gun(rof, kg, belt, deck):
    """砲戦の諸元:1分あたりの発射の数(斉射の間隔から)・徹甲弾の重さ・距離(km)ごとの舷側と甲板を抜ける厚さ(mm)。
    TODO(要裏取り):NavWeaps の各砲の頁の貫通の表(ここの値は、その表の大まかな読み取り)"""
    return {
        "rofPerMin": rof,
        "shellKg": kg,
        "beltPenetration": [{"rangeM": int(r * 1000), "mm": mm} for r, mm in belt],
        "deckPenetration": [{"rangeM": int(r * 1000), "mm": mm} for r, mm in deck],
    }


NAVAL = {
    "jp_14in_45": gun(1.5, 673, [(5, 500), (10, 400), (15, 320), (20, 250), (25, 200), (30, 160)], [(5, 30), (10, 40), (15, 55), (20, 75), (25, 100), (30, 130)]),
    "us_16in_45": gun(1.2, 1225, [(5, 700), (10, 580), (15, 480), (20, 390), (25, 310), (30, 250)], [(5, 30), (10, 60), (15, 90), (20, 120), (25, 150), (30, 190)]),
    "jp_20cm_50": gun(2.0, 126, [(5, 280), (10, 200), (15, 145), (20, 105), (25, 80)], [(5, 15), (10, 25), (15, 38), (20, 55), (25, 75)]),
    "us_8in_55": gun(2.0, 118, [(5, 250), (10, 180), (15, 130), (20, 95), (25, 70)], [(5, 15), (10, 25), (15, 38), (20, 55), (25, 75)]),
    "uk_8in_50": gun(2.0, 116, [(5, 240), (10, 170), (15, 125), (20, 90), (25, 65)], [(5, 15), (10, 25), (15, 38), (20, 52), (25, 70)]),
    "us_6in_47": gun(6.0, 59, [(5, 170), (10, 115), (15, 80), (20, 55)], [(5, 10), (10, 20), (15, 35), (20, 50)]),
    "jp_15cm_50": gun(3.0, 45, [(5, 130), (10, 85), (15, 55), (20, 38)], [(5, 8), (10, 15), (15, 25), (20, 36)]),
    "jp_14cm_50": gun(4.0, 38, [(5, 110), (10, 70), (15, 45)], [(5, 8), (10, 14), (15, 22)]),
    "jp_127_50": gun(4.0, 23, [(5, 70), (10, 40), (15, 25)], [(5, 5), (10, 10), (15, 16)]),
    "jp_127_40": gun(5.0, 23, [(5, 60), (10, 35)], [(5, 5), (10, 10)]),
    "jp_12cm_45": gun(5.0, 20, [(5, 60), (10, 35)], [(5, 5), (10, 9)]),
    "us_5in_38": gun(6.0, 25, [(5, 80), (10, 50), (15, 30)], [(5, 5), (10, 11), (15, 18)]),
    "us_5in_25": gun(5.0, 25, [(5, 60), (10, 35)], [(5, 5), (10, 10)]),
    "uk_4in": gun(6.0, 14, [(5, 45), (9, 25)], [(5, 4), (9, 8)]),
    "jp_20cm_casemate": gun(1.5, 110, [(5, 250), (10, 180), (15, 130), (20, 95)], [(5, 14), (10, 23), (15, 35), (20, 50)]),
    # ---- スラバヤ沖の連合軍(ABDA)----
    "uk_6in_50": gun(6.0, 51, [(5, 150), (10, 100), (15, 70), (20, 48)], [(5, 9), (10, 18), (15, 30), (20, 45)]),
    "nl_15cm_50": gun(5.0, 46, [(5, 140), (10, 95), (15, 62), (20, 42)], [(5, 8), (10, 16), (15, 27), (20, 40)]),
    "uk_47in_45": gun(5.0, 23, [(5, 65), (10, 38), (15, 22)], [(5, 5), (10, 10), (15, 15)]),
    "nl_12cm_50": gun(5.0, 24, [(5, 65), (10, 38)], [(5, 5), (10, 10)]),
    "us_4in_50": gun(6.0, 15, [(5, 48), (9, 27)], [(5, 4), (9, 8)]),
    # ---- マレー沖・エンダウ沖の英艦(Z部隊・旧式駆逐艦)。貫通の表は、同じくらいの砲(36cm・16in)から重さで見積もった仮置き。TODO(要裏取り):NavWeaps の 14in/45 Mk VII・15in/42 Mk I の頁 ----
    "uk_14in_45": gun(1.5, 721, [(5, 520), (10, 420), (15, 335), (20, 265), (25, 210), (30, 170)], [(5, 30), (10, 42), (15, 58), (20, 78), (25, 105), (30, 135)]),
    "uk_15in_42": gun(1.3, 871, [(5, 540), (10, 430), (15, 340), (20, 265), (25, 205), (30, 160)], [(5, 32), (10, 45), (15, 62), (20, 85), (25, 112), (30, 145)]),
    "uk_525in": gun(6.0, 36, [(5, 110), (10, 70), (15, 45)], [(5, 8), (10, 14), (15, 22)]),
    "uk_4in_mk4": gun(6.0, 14, [(5, 45), (9, 25)], [(5, 4), (9, 8)]),
}

WEAPONS = {
    # 主砲(1門)
    "jp_14in_45": w("36cm/45 砲(金剛型・1門)", [(10000, 50), (20000, 44), (30000, 28), (35000, 12)], armored=1.0, ammo=0.0002),
    "us_16in_45": w("16in/45 砲(ノースカロライナ級・サウスダコタ級・1門)", [(10000, 70), (20000, 62), (30000, 40), (36000, 18)], armored=1.0, ammo=0.0003),
    "jp_20cm_50": w("20cm/50 砲(重巡・1門)", [(10000, 22), (20000, 18), (29000, 9)], ammo=0.0001),
    "us_8in_55": w("8in/55 砲(重巡・1門)", [(10000, 22), (20000, 18), (28000, 9)], ammo=0.0001),
    "uk_8in_50": w("8in/50 Mk VIII 砲(ケント級・1門)", [(10000, 20), (20000, 16), (27000, 8)], ammo=0.0001),
    "us_6in_47": w("6in/47 砲(ブルックリン級・1門。発射が速い)", [(8000, 16), (16000, 11), (23000, 5)], armored=0.45, ammo=0.0001),
    "jp_15cm_50": w("15cm/50 砲(金剛型の副砲・1門)", [(8000, 12), (16000, 8), (21000, 4)], armored=0.4, ammo=0.00008),
    "jp_14cm_50": w("14cm/50 砲(軽巡・1門)", [(8000, 10), (14000, 7), (19000, 3)], armored=0.35, ammo=0.00008),
    "jp_127_50": w("12.7cm/50 三年式砲(駆逐艦・1門)", [(6000, 7), (12000, 5), (18000, 2)], armored=0.25, ammo=0.00008),
    "jp_127_40": w("12.7cm/40 八九式高角砲(1門)", [(6000, 6), (12000, 4), (14000, 1)], armored=0.2, aa=1.0, ammo=0.00008),
    "jp_12cm_45": w("12cm/45 砲(1門)", [(6000, 5), (10000, 3), (16000, 1)], armored=0.2, aa=0.6, ammo=0.00006),
    "us_5in_38": w("5in/38 両用砲(1門)", [(6000, 8), (12000, 6), (16000, 2)], armored=0.25, aa=1.5, ammo=0.00008),
    "us_5in_25": w("5in/25 高角砲(1門)", [(6000, 6), (10000, 3), (13000, 1)], armored=0.2, aa=1.0, ammo=0.00006),
    "uk_4in": w("4in Mk V 高角砲(1門)", [(5000, 4), (9000, 2), (14000, 1)], armored=0.15, aa=0.8, ammo=0.00005),
    "jp_20cm_casemate": w("20cm/50 砲(空母の砲廓・1門)", [(10000, 18), (20000, 14), (24000, 6)], ammo=0.0001),
    # スラバヤ沖の連合軍(ABDA)の砲(1門)。威力は 20cm 砲と 6in 砲を物差しにした仮置き
    "uk_6in_50": w("6in/50 Mk XXIII 砲(リアンダー級・1門)", [(8000, 14), (16000, 10), (22000, 5)], armored=0.45, ammo=0.0001),
    "nl_15cm_50": w("15cm/50 砲(デ・ロイテル・ジャワ・1門)", [(8000, 13), (16000, 9), (21000, 4)], armored=0.4, ammo=0.0001),
    "uk_47in_45": w("4.7in/45 砲(英の駆逐艦・1門)", [(6000, 7), (12000, 4), (15000, 2)], armored=0.25, ammo=0.00008),
    "nl_12cm_50": w("12cm/50 砲(アドミラーレン級・1門)", [(6000, 6), (12000, 4), (15000, 1)], armored=0.2, ammo=0.00006),
    "us_4in_50": w("4in/50 砲(平甲板の旧式駆逐艦・1門)", [(5000, 5), (9000, 3), (14000, 1)], armored=0.15, ammo=0.00005),
    # マレー沖・エンダウ沖の英艦の砲(1門)。威力は 36cm 砲・16in 砲・5in 両用砲を物差しにした仮置き
    "uk_14in_45": w("14in/45 Mk VII 砲(キング・ジョージ5世級・1門)", [(10000, 52), (20000, 46), (30000, 29), (35000, 12)], armored=1.0, ammo=0.0002),
    "uk_15in_42": w("15in/42 Mk I 砲(レナウン級・1門)", [(10000, 58), (20000, 50), (28000, 30), (30000, 12)], armored=1.0, ammo=0.0002),
    "uk_525in": w("5.25in 両用砲(キング・ジョージ5世級の副砲・1門)", [(6000, 9), (12000, 6), (20000, 2)], armored=0.3, aa=1.5, ammo=0.00008),
    "uk_4in_mk4": w("4in QF Mk IV・Mk V 砲(第一次大戦の駆逐艦・1門)", [(5000, 4), (9000, 2), (12000, 1)], armored=0.15, ammo=0.00005),
    # 魚雷(1射線)
    "jp_type93": w("九三式魚雷 61cm(1射線)", [(5000, 120), (12000, 100), (20000, 70)], armored=1.0, ammo=0.00025, torpedo=True),
    "jp_53cm": w("53cm 魚雷(旧式・1射線)", [(4000, 80), (7000, 50)], armored=1.0, ammo=0.0002, torpedo=True),
    "us_mk15": w("Mk15 魚雷 21in(1射線。1942年の不具合で威力6割)", [(4000, 54), (8000, 30), (13000, 12)], armored=1.0, ammo=0.00025, torpedo=True),
    "uk_21in": w("21in Mk VII 魚雷(1射線)", [(4000, 90), (9000, 50)], armored=1.0, ammo=0.00025, torpedo=True),
    "us_mk8": w("Mk8 魚雷 21in(平甲板の旧式駆逐艦・1射線)", [(4000, 60), (10000, 25)], armored=1.0, ammo=0.00025, torpedo=True),
    "nl_53cm": w("53.3cm 魚雷(オランダの駆逐艦・1射線)", [(4000, 80), (9000, 45)], armored=1.0, ammo=0.00025, torpedo=True),
    "jp_type89_sub": w("八九式魚雷 53cm(潜水艦・1射線)", [(3000, 90), (5500, 60)], armored=1.0, ammo=0.00025, torpedo=True),
}

SUPPLY = {"ammoCapacityT": 50, "fuelCapacityT": 400, "fuelPerKmT": 0.3}


# 1門あたりの徹甲弾・榴弾(対地・対空の弾)の数。すべて仮置き。ソルトレイクシティ(ペンサコラ級、8in 10門)はコマンドルスキー諸島沖で徹甲弾806発を
# 撃ち尽くして榴弾26発を撃った(1門あたり徹甲弾 80発ほど。Wikipedia の写しの数字)。TODO(要裏取り):各艦の弾薬庫の定数は Friedman・Lacroix & Wells、
# ソルトレイクシティの数は Lorelli『The Battle of the Komandorski Islands』
SHELLS = {
    "jp_14in_45": (90, 40), "us_16in_45": (100, 30),
    "jp_20cm_50": (110, 40), "us_8in_55": (80, 40), "uk_8in_50": (100, 50), "jp_20cm_casemate": (100, 40),
    "us_6in_47": (150, 100), "jp_15cm_50": (120, 80), "jp_14cm_50": (120, 80),
    "jp_127_50": (150, 150), "jp_127_40": (50, 250), "jp_12cm_45": (100, 150),
    "us_5in_38": (150, 250), "us_5in_25": (50, 250), "uk_4in": (50, 200),
    "uk_6in_50": (150, 50), "nl_15cm_50": (120, 60), "uk_47in_45": (150, 100), "uk_14in_45": (100, 40), "uk_15in_42": (100, 40), "uk_525in": (100, 200), "uk_4in_mk4": (100, 100), "nl_12cm_50": (120, 80), "us_4in_50": (120, 80),
}


def b(weapon, guns, bow, beam, stern):
    d = {"weapon": weapon, "guns": guns, "bow": bow, "beam": beam, "stern": stern}
    if weapon in SHELLS:
        d["apPerGun"], d["hePerGun"] = SHELLS[weapon]
    return d


def ship(name, type_, disp, kn, batteries, aa, belt=0, deck=0, turret=0, carrier=False, note=None, radar=None, reloads=0, fc=None, night_lookout=None):
    hp = round(60 * (disp / 1000) ** 0.85)
    weapons = [{"weapon": x["weapon"], "count": x["guns"]} for x in batteries] + [{"weapon": "naval_aa", "count": 1} for _ in range(aa)]
    t = {
        "name": name,
        "branch": "naval",
        "armorRatio": 0.6 if belt >= 150 else 0.4 if belt >= 75 else 0.2,
        "frontageM": 0,
        "naval": True,
        "speedMpm": round(kn * KN),
        "supply": SUPPLY,
        "elements": [{"name": name, "count": 1, "hitPoints": hp, "weapons": weapons}],
        "ship": {"type": type_, "displacementT": disp, "beltMm": belt, "deckMm": deck, "turretMm": turret, "batteries": batteries},
        "symbol": {"modifiers": []},
    }
    if carrier:
        t["carrier"] = True
    if radar:
        t["radarRangeM"] = radar
    if fc:
        t["fireControlRadar"] = {"rangeM": fc}
    if reloads:
        t["ship"]["torpedoReloads"] = reloads
    if night_lookout:
        t["ship"]["nightLookout"] = night_lookout
    if radar and not carrier:
        note = f"{note}。{RADAR_NOTE}" if note else RADAR_NOTE
    if note:
        t["notes"] = note
    return t


TOD = "TODO(要裏取り)"

# 日本海軍の夜の見張り:夜戦の訓練を重ねた専門の見張り員と大型の双眼鏡で、暗いときの目視の距離が米艦の 1.8 倍ほど
# (ガダルカナル沖の夜戦で、米艦の目視はほぼ 4.6km 以内、日本の見張りは 8〜10km で見つけた例が多い。サボ島沖では約16km でブルーを見た)。
# 数値は仮置き。TODO(要裏取り):出典候補は Evans & Peattie『Kaigun』、USN Night Combat in 1942、Hornfischer『Neptune's Inferno』
JP_NIGHT_LOOKOUT = 1.8
JP_SEARCHLIGHT_LARGE_M = 7000
JP_SEARCHLIGHT_DD_M = 5000

# 米艦の電探(1942年後半。サボ島沖の8月とガダルカナル沖の11月で艦ごとに違う)。日本の艦は1942年には電探なし(二号一型を積んだ艦は少ない)。
# 対水上の探知距離と射撃用の電探(Mk3・Mk4)の距離は仮置き。TODO(要裏取り):出典候補は Friedman『Naval Radar』、各艦の戦闘報告
RADAR_NOTE = f"電探(捜索用 SC・SG と射撃用 Mk3・Mk4)の有無と距離は1942年後半の仮置き。艦ごとの装備の時期は {TOD}:Friedman『Naval Radar』"

TOES = {
    # ---- 日本海軍 ----
    "jp-bb-kongo": ship("金剛型戦艦", "battleship", 32200, 30.3,
        [b("jp_14in_45", 8, 4, 8, 4), b("jp_15cm_50", 14, 4, 7, 2), b("jp_127_40", 8, 2, 4, 2)], aa=3, belt=203, deck=120, turret=229,
        note=f"1942年の比叡・霧島。副砲の数(14門→後に減らす)と甲板の装甲は {TOD}"),
    "jp-ca-myoko": ship("妙高型重巡", "heavy_cruiser", 13000, 33.9,
        [b("jp_20cm_50", 10, 6, 10, 4), b("jp_127_40", 8, 2, 4, 2), b("jp_type93", 16, 0, 8, 0)], aa=2, belt=102, deck=35, turret=25, reloads=1),
    "jp-ca-takao": ship("高雄型重巡(高雄・愛宕)", "heavy_cruiser", 13400, 34.2,
        [b("jp_20cm_50", 10, 6, 10, 4), b("jp_12cm_45", 4, 1, 2, 1), b("jp_type93", 16, 0, 8, 0)], aa=2, belt=102, deck=35, turret=25, reloads=1),
    "jp-ca-chokai": ship("高雄型重巡(鳥海・摩耶)", "heavy_cruiser", 13400, 34.2,
        [b("jp_20cm_50", 10, 6, 10, 4), b("jp_12cm_45", 4, 1, 2, 1), b("jp_type93", 8, 0, 4, 0)], aa=2, belt=102, deck=35, turret=25,
        note=f"発射管は連装4基のまま(高雄・愛宕は四連装に換装)。{TOD}", reloads=1),
    "jp-ca-furutaka": ship("古鷹型・青葉型重巡", "heavy_cruiser", 8700, 33.0,
        [b("jp_20cm_50", 6, 4, 6, 2), b("jp_12cm_45", 4, 1, 2, 1), b("jp_type93", 8, 0, 4, 0)], aa=1, belt=76, deck=32, turret=25,
        note=f"改装後(連装砲塔3基・四連装発射管2基)。{TOD}", reloads=1),
    "jp-ca-tone": ship("利根型重巡", "heavy_cruiser", 11213, 35.0,
        [b("jp_20cm_50", 8, 8, 8, 0), b("jp_127_40", 8, 2, 4, 2), b("jp_type93", 12, 0, 6, 0)], aa=2, belt=100, deck=35, turret=25,
        note=f"主砲塔4基はすべて前部(後部は水上機の甲板)。艦尾へは撃てない。艦首への射界は {TOD}", reloads=1),
    "jp-cl-tenryu": ship("天龍型軽巡", "light_cruiser", 3230, 33.0,
        [b("jp_14cm_50", 4, 2, 4, 2), b("jp_53cm", 6, 0, 6, 0)], aa=1, belt=51, deck=25,
        note=f"発射管は中心線の三連装2基(旧式の53cm)。砲の射界は {TOD}"),
    "jp-cl-yubari": ship("軽巡 夕張", "light_cruiser", 2890, 35.5,
        [b("jp_14cm_50", 6, 3, 6, 3), b("jp_type93", 4, 0, 4, 0)], aa=1, belt=38, deck=25,
        note=f"魚雷の型(九三式か八年式か)は {TOD}"),
    "jp-cl-5500t": ship("5500トン級軽巡(長良型・川内型)", "light_cruiser", 5170, 35.5,
        [b("jp_14cm_50", 7, 3, 6, 2), b("jp_type93", 8, 0, 4, 0)], aa=1, belt=64, deck=29,
        note=f"九三式への換装の時期は艦ごとに違う。砲の射界は {TOD}"),
    "jp-dd-kamikaze": ship("神風型駆逐艦", "destroyer", 1400, 37.25,
        [b("jp_12cm_45", 4, 1, 4, 2), b("jp_53cm", 6, 0, 6, 0)], aa=1, note=f"サボ島沖の夕凪。射界は {TOD}"),
    "jp-dd-fubuki": ship("吹雪型駆逐艦(特型)", "destroyer", 1750, 35.0,
        [b("jp_127_50", 6, 2, 6, 4), b("jp_type93", 9, 0, 9, 0)], aa=1, note=f"九三式への換装の有無は艦ごとに {TOD}", reloads=1),
    "jp-dd-kagero": ship("陽炎型駆逐艦", "destroyer", 2033, 35.0, [b("jp_127_50", 6, 2, 6, 4), b("jp_type93", 8, 0, 8, 0)], aa=1, reloads=1),
    "jp-cv-akagi": ship("空母 赤城", "carrier", 36500, 31.2,
        [b("jp_20cm_casemate", 6, 1, 3, 2), b("jp_12cm_45", 12, 3, 6, 3)], aa=4, belt=152, deck=79, carrier=True,
        note=f"砲廓の20cm砲の射界は {TOD}"),
    "jp-cv-kaga": ship("空母 加賀", "carrier", 38200, 28.3,
        [b("jp_20cm_casemate", 10, 2, 5, 3), b("jp_127_40", 16, 4, 8, 4)], aa=4, belt=152, deck=38, carrier=True),
    "jp-cv-soryu": ship("空母 蒼龍", "carrier", 15900, 34.5, [b("jp_127_40", 12, 4, 6, 4)], aa=4, belt=46, deck=25, carrier=True),
    "jp-cv-hiryu": ship("空母 飛龍", "carrier", 17300, 34.3, [b("jp_127_40", 12, 4, 6, 4)], aa=4, belt=90, deck=25, carrier=True,
        note=f"舷側の装甲(機関部と弾薬庫で違う)は {TOD}"),
    # ---- ガダルカナルの空母戦(1942年8〜10月)の空母。基準排水量・速力・高角砲は概数、装甲は大づかみ({TOD}:Lengerer の日本空母の資料、Friedman『U.S. Aircraft Carriers』)----
    "jp-cv-shokaku": ship("空母 翔鶴型(翔鶴・瑞鶴)", "carrier", 25675, 34.2, [b("jp_127_40", 16, 4, 8, 4)], aa=5, belt=165, deck=65, carrier=True,
        note=f"舷側 165mm は弾薬庫の上。機関部は薄い({TOD})"),
    "jp-cvl-ryujo": ship("空母 龍驤", "light_carrier", 10600, 29.0, [b("jp_127_40", 8, 2, 4, 2)], aa=3, carrier=True),
    "jp-cv-junyo": ship("空母 隼鷹型(隼鷹・飛鷹)", "carrier", 24140, 25.5, [b("jp_127_40", 12, 3, 6, 3)], aa=4, belt=50, deck=25, carrier=True,
        note=f"商船(橿原丸級)からの改造。装甲は機関部の一部だけ({TOD})"),
    "jp-cvl-zuiho": ship("空母 瑞鳳", "light_carrier", 11262, 28.0, [b("jp_127_40", 8, 2, 4, 2)], aa=3, carrier=True),
    # 輸送船・給油艦(珊瑚海海戦の2人用。ユーザー判断 2026-12)。兵装は自衛の小さな砲1門、排水量・速さは仮置き(TODO(要裏取り):
    # 攻略部隊の輸送船の船名と総トン数は Lundstrom『The First Team』、Wikipedia「Battle of the Coral Sea order of battle」。ネオショーはシマロン級)
    "jp-ap-transport": ship("輸送船(陸軍・海軍の徴用船)", "auxiliary", 7000, 12.0, [b("jp_12cm_45", 1, 1, 1, 1)], aa=1, note=f"船団の1隻。排水量・速さ・兵装は仮置き。{TOD}"),
    "us-ao-cimarron": ship("シマロン級給油艦(ネオショー)", "auxiliary", 25000, 18.0, [b("us_5in_38", 4, 1, 2, 1)], aa=1, note=f"艦隊の給油艦。兵装は 5in/38 で代えた(実際は 5in/51 ほか)。{TOD}"),
    "us-cv-lexington": ship("レキシントン級空母(サラトガ)", "carrier", 36000, 33.0, [b("us_5in_38", 8, 2, 4, 2)], aa=5, belt=152, deck=50, carrier=True,
        note=f"1942年の改装で 8in 砲を降ろし 5in/38 連装4基。CXAM 電探(対水上 30km は仮置き。{TOD})", radar=30000),
    "us-cv-wasp": ship("空母 ワスプ", "carrier", 14700, 29.5, [b("us_5in_38", 8, 2, 4, 2)], aa=3, belt=16, deck=32, carrier=True,
        note=f"高角砲は 5in/25 だが、両用砲の 5in/38 で代える({TOD})", radar=30000),
    # ---- 米海軍 ----
    "us-bb-north-carolina": ship("ノースカロライナ級戦艦", "battleship", 35000, 28.0,
        [b("us_16in_45", 9, 6, 9, 3), b("us_5in_38", 20, 4, 10, 4)], aa=4, belt=305, deck=140, turret=406,
        note=f"甲板の装甲(主装甲甲板と上甲板の合計)は {TOD}", radar=30000, fc=30000),
    "us-bb-south-dakota": ship("サウスダコタ級戦艦", "battleship", 35000, 27.5,
        [b("us_16in_45", 9, 6, 9, 3), b("us_5in_38", 16, 4, 8, 4)], aa=4, belt=310, deck=146, turret=457, note=f"甲板の装甲は {TOD}", radar=30000, fc=30000),
    "us-ca-new-orleans": ship("ニューオーリンズ級重巡", "heavy_cruiser", 9950, 32.7,
        [b("us_8in_55", 9, 6, 9, 3), b("us_5in_25", 8, 2, 4, 2)], aa=2, belt=127, deck=57, turret=203, radar=18000, fc=20000),
    "us-ca-northampton": ship("ノーザンプトン級重巡", "heavy_cruiser", 9006, 32.7,
        [b("us_8in_55", 9, 6, 9, 3), b("us_5in_25", 8, 2, 4, 2)], aa=2, belt=76, deck=25, turret=63, note=f"甲板・砲塔の装甲は {TOD}", radar=18000, fc=20000),
    "us-ca-pensacola": ship("ペンサコラ級重巡", "heavy_cruiser", 9100, 32.5,
        [b("us_8in_55", 10, 5, 10, 5), b("us_5in_25", 8, 2, 4, 2)], aa=2, belt=76, deck=25, turret=63,
        note=f"主砲は三連装2基と連装2基(前後に5門ずつ)。高角砲の数と甲板の装甲は {TOD}", radar=18000, fc=20000),
    "us-ca-portland": ship("ポートランド級重巡", "heavy_cruiser", 10258, 32.7,
        [b("us_8in_55", 9, 6, 9, 3), b("us_5in_25", 8, 2, 4, 2)], aa=2, belt=102, deck=54, turret=63,
        note=f"舷側の装甲(弾薬庫 146mm・機関部 64mm ほど)を 102mm にまとめた。{TOD}", radar=18000, fc=20000),
    "us-cl-atlanta": ship("アトランタ級軽巡", "light_cruiser", 6000, 32.5,
        [b("us_5in_38", 16, 6, 14, 6), b("us_mk15", 8, 0, 4, 0)], aa=3, belt=95, deck=32, turret=32, radar=18000, fc=15000),
    "us-cl-brooklyn": ship("ブルックリン級軽巡(セントルイス型)", "light_cruiser", 9700, 32.5,
        [b("us_6in_47", 15, 9, 15, 6), b("us_5in_38", 8, 2, 4, 2)], aa=2, belt=127, deck=52, turret=165,
        note="ヘレナ・セントルイス(5in/38 の連装4基)", radar=25000, fc=20000),
    "us-dd-fletcher": ship("フレッチャー級駆逐艦", "destroyer", 2050, 36.5, [b("us_5in_38", 5, 2, 5, 3), b("us_mk15", 10, 0, 10, 0)], aa=1, radar=20000, fc=15000),
    "us-dd-benson": ship("ベンソン級・グリーブス級駆逐艦", "destroyer", 1620, 37.5, [b("us_5in_38", 4, 2, 4, 2), b("us_mk15", 10, 0, 10, 0)], aa=1,
        note=f"1942年の砲の数(4〜5門)・発射管(5〜10)は艦ごとに {TOD}", radar=12000),
    "us-dd-benham": ship("ベンハム級駆逐艦", "destroyer", 1637, 36.5, [b("us_5in_38", 4, 2, 4, 2), b("us_mk15", 16, 0, 8, 0)], aa=1, radar=12000),
    "us-dd-bagley": ship("バグレー級駆逐艦", "destroyer", 1500, 36.5, [b("us_5in_38", 4, 2, 4, 2), b("us_mk15", 16, 0, 8, 0)], aa=1, radar=12000),
    "us-dd-mahan": ship("マハン級駆逐艦", "destroyer", 1450, 36.5, [b("us_5in_38", 5, 2, 5, 3), b("us_mk15", 12, 0, 8, 0)], aa=1, radar=12000),
    "us-cv-yorktown": ship("ヨークタウン級空母", "carrier", 19800, 32.5, [b("us_5in_38", 8, 2, 4, 2)], aa=4, belt=102, deck=25, carrier=True,
        note=f"CXAM 電探(対水上の探知距離 30km は仮置き。{TOD}:CXAM の対水上の探知距離)", radar=30000),
    # ---- 豪州海軍 ----
    "au-ca-kent": ship("ケント級重巡(キャンベラ)", "heavy_cruiser", 9850, 31.5,
        [b("uk_8in_50", 8, 4, 8, 4), b("uk_4in", 4, 1, 2, 1), b("uk_21in", 8, 0, 4, 0)], aa=1, belt=25, deck=35, turret=25,
        note=f"キャンベラは舷側の装甲の追加を受けていない。発射管の有無は {TOD}"),
    # ---- スラバヤ沖の連合軍(ABDA 打撃部隊)。諸元はすべて仮置き。{TOD}:Raven & Roberts『British Cruisers』、Whitley『Cruisers of World War Two』
    #      『Destroyers of World War Two』、Friedman『U.S. Destroyers』、NavWeaps の各砲・魚雷の頁。電探はどの艦もなし ----
    "uk-ca-york": ship("ヨーク級重巡(エクセター)", "heavy_cruiser", 8390, 32.0,
        [b("uk_8in_50", 6, 4, 6, 2), b("uk_4in", 4, 1, 2, 1), b("uk_21in", 6, 0, 3, 0)], aa=1, belt=76, deck=37, turret=25,
        note=f"主砲は連装3基(前2・後1)。{TOD}"),
    "au-cl-perth": ship("改リアンダー級軽巡(パース)", "light_cruiser", 6830, 32.5,
        [b("uk_6in_50", 8, 4, 8, 4), b("uk_4in", 4, 1, 2, 1), b("uk_21in", 8, 0, 4, 0)], aa=1, belt=76, deck=51, turret=25,
        note=f"主砲は連装4基(前2・後2)。{TOD}"),
    "nl-cl-de-ruyter": ship("軽巡 デ・ロイテル", "light_cruiser", 6450, 32.0,
        [b("nl_15cm_50", 7, 3, 7, 4)], aa=2, belt=50, deck=30, turret=30,
        note=f"主砲は連装3基と単装1基。発射管なし。{TOD}"),
    "nl-cl-java": ship("ジャワ級軽巡", "light_cruiser", 6670, 31.0,
        [b("nl_15cm_50", 10, 2, 7, 2)], aa=1, belt=75, deck=25, turret=25,
        note=f"主砲は単装10基(中心線と両舷)。片舷・艦首・艦尾へ向けられる数は {TOD}。発射管なし"),
    "uk-dd-e": ship("E 級駆逐艦(エレクトラ・エンカウンター)", "destroyer", 1375, 35.5,
        [b("uk_47in_45", 4, 2, 4, 2), b("uk_21in", 8, 0, 8, 0)], aa=1, note=f"{TOD}"),
    "uk-dd-j": ship("J 級駆逐艦(ジュピター)", "destroyer", 1690, 36.0,
        [b("uk_47in_45", 6, 4, 6, 2), b("uk_21in", 5, 0, 5, 0)], aa=1, note=f"1942年の発射管(五連装1基に減らした艦がある)は {TOD}"),
    "nl-dd-admiralen": ship("アドミラーレン級駆逐艦(コルテノール・ウィッテ・デ・ウィット)", "destroyer", 1316, 36.0,
        [b("nl_12cm_50", 4, 2, 4, 2), b("nl_53cm", 6, 0, 6, 0)], aa=1, note=f"{TOD}"),
    # ---- マレー沖(Z部隊・1941年12月)とエンダウ沖(1942年1月)の英艦 ----
    # 諸元は検索の要約と一般に知られた値。信頼度 中〜低。TODO(要裏取り):Wikipedia の各艦の頁・Conway's All the World's Fighting Ships 1922–1946、Middlebrook & Mahoney『Battleship』
    # キング・ジョージ5世級(プリンス・オブ・ウェールズ):14in 四連装2基(前・後)と連装1基(前)、5.25in 連装8基。電探(Type 284 の射撃用)
    "uk-bb-kgv": ship("キング・ジョージ5世級戦艦(プリンス・オブ・ウェールズ)", "battleship", 42000, 28.0,
        [b("uk_14in_45", 10, 6, 10, 4), b("uk_525in", 16, 4, 8, 4)], aa=4, belt=374, deck=152, turret=324,
        note=f"主砲10門(四連装2・連装1)・副砲 5.25in 16門は検索の要約で確かめた。装甲・速力・排水量は {TOD}", radar=20000, fc=20000),
    # レナウン級巡洋戦艦(レパルス):15in 連装3基(前2・後1)、4in 三連装砲塔・単装の高角砲。1941年の改装で Type 284 の射撃用の電探(検索の要約)
    "uk-bc-renown": ship("レナウン級巡洋戦艦(レパルス)", "battlecruiser", 32000, 28.5,
        [b("uk_15in_42", 6, 4, 6, 2), b("uk_4in", 12, 3, 6, 3), b("uk_21in", 8, 0, 4, 0)], aa=2, belt=229, deck=76, turret=229,
        note=f"1941年の姿。舷側(1920年前後の改装で厚くした)・速力・発射管・副砲の数は {TOD}", fc=20000),
    # S 級駆逐艦(サネット・テネドス):4in 3門・21in 連装2基(サネットの頁の要約で確かめた)、36ノット
    "uk-dd-s": ship("S 級駆逐艦(サネット・テネドス。第一次大戦の旧式)", "destroyer", 1075, 36.0,
        [b("uk_4in_mk4", 3, 1, 3, 1), b("uk_21in", 4, 0, 4, 0)], aa=1, note=f"1941〜42年の兵装(対空砲の追加・発射管の数)は {TOD}"),
    # V 級駆逐艦(ヴァンパイア):4in 4門・21in 連装2基、34ノット
    "uk-dd-vw": ship("V 級駆逐艦(ヴァンパイア。第一次大戦の旧式)", "destroyer", 1090, 34.0,
        [b("uk_4in_mk4", 4, 2, 4, 2), b("uk_21in", 4, 0, 4, 0)], aa=1, note=f"兵装・速力は一般に知られた値。1942年の姿は {TOD}:オーストラリア戦争記念館の HMAS Vampire (D68) の頁"),
    "us-dd-clemson": ship("クレムソン級駆逐艦(平甲板の旧式)", "destroyer", 1190, 35.0,
        [b("us_4in_50", 4, 2, 3, 2), b("us_mk8", 12, 0, 6, 0)], aa=1, note=f"4in 砲は中心線2・両舷2。発射管は両舷に三連装2基ずつ。{TOD}"),
}

# ---- 艦載の水上偵察機(戦艦・巡洋艦のカタパルトから出す索敵機。シナリオを読むとき、母艦にした航空隊が自動で載る) ----
# 機の性能はゲームの仮置き:日本は零式水偵・零観、米は SOC シーガル・OS2U キングフィッシャー。行動半径は航続距離のおよそ半分より控えめに。
# TODO(要裏取り):行動半径と巡航の速さ(出典候補:Francillon『Japanese Aircraft of the Pacific War』、NavWeaps・各機の頁)
def floatplane(name, n, speed, radius):
    return {
        "name": f"{name}({n}機)", "branch": "air_group", "armorRatio": 0, "frontageM": 0,
        "supply": {"ammoCapacityT": 1, "fuelCapacityT": 0, "fuelPerKmT": 0},
        "air": {"role": "scout", "speedMpm": speed, "radiusM": radius, "visionM": 40000},
        "elements": [{"name": "機", "count": n, "hitPoints": 2, "weapons": [{"weapon": "gunner_mg", "count": 1}]}],
        "symbol": {"echelon": "company", "modifiers": []},
    }


for n in (1, 2, 3, 4, 6):
    TOES[f"fp-jp-{n}"] = {**floatplane("艦載の水上偵察機(零式水偵・零観)", n, 3700, 600000), "nation": "jp"}
    TOES[f"fp-us-{n}"] = {**floatplane("艦載の水上偵察機(SOC・OS2U)", n, 3300, 400000), "nation": "us"}

# 艦級ごとの機数(調べて確かめた値だけ。2026-11-13、検索の要約で):
# - 高雄・愛宕 3機(E13A 1・F1M 2)、鳥海 2機(Wikipedia の各艦の頁の要約)
# - 妙高型 2〜3機と頁で食い違う → 少ない方の 2
# - 古鷹・加古 1〜2機 → 少ない方の 1(青葉型は確かめられず、同じ艦級にまとめているので 1)
# - 利根型:筑摩 6機(fandom の要約。利根の数は確かめていない)→ 6
# - ノーザンプトン級 4機(Wikipedia の要約)、ブルックリン級 4機(Wikipedia の頁)、ペンサコラ級 2機(Wikipedia の頁)
# - ニューオーリンズ級・ポートランド級:個別の数は確かめられず(ポートランド級は 3機と4機で食い違う)。米の巡洋艦の多くは SOC 4機
#   (navalmarinearchive.com『Cruiser Roles and Missions』)なので 4
# - 米の戦艦:各艦 SOC 3機(USNI Naval History 1997年8月『Historic Aircraft』)→ 3
# 確かめられず載せていない(TODO(要裏取り)):金剛型・5500トン級・天龍型・夕張・アトランタ級(水偵なし)・英豪蘭の艦。
# 出典候補:Jentschura ほか『Warships of the Imperial Japanese Navy』、combinedfleet.com、Friedman『U.S. Cruisers』
FLOATPLANES = {
    "jp-ca-takao": "fp-jp-3", "jp-ca-chokai": "fp-jp-2", "jp-ca-myoko": "fp-jp-2", "jp-ca-furutaka": "fp-jp-1", "jp-ca-tone": "fp-jp-6",
    "us-ca-northampton": "fp-us-4", "us-cl-brooklyn": "fp-us-4", "us-ca-pensacola": "fp-us-2",
    "us-ca-new-orleans": "fp-us-4", "us-ca-portland": "fp-us-4",
    "us-bb-north-carolina": "fp-us-3", "us-bb-south-dakota": "fp-us-3",
}
for k, fp in FLOATPLANES.items():
    TOES[k]["ship"]["floatplanes"] = {"toe": fp}

# ---- 潜水艦(docs/research/submarines.md の2)----
# 海大六型a(伊168):水上 23 ノット・水中 8.2 ノット・3 ノットで 65 浬(約22時間)・基準排水量 1,400 トン・発射管6(艦首4・艦尾2)・魚雷14本(中:Navypedia・Wikipedia)。
# 艦首の発射管は斜進の調定で横の目標にも撃てるとみて片舷 4(仮置き)。10cm 砲1門は載せていない(水上の砲戦はしない。TODO(要裏取り))。
# 次発装填は1回(14本 ÷ 6門。戦いの間に装填できるのは1回とみる。仮置き)
TOES["jp-ss-kaidai6a"] = ship("海大六型a 潜水艦(伊168 ほか)", "submarine", 1400, 23.0, [b("jp_type89_sub", 6, 4, 4, 2)], aa=0, reloads=1,
    note=f"水中の速さ・電池は Navypedia・Wikipedia の要約。艦首の発射管を横へ撃てる数・砲は {TOD}")
TOES["jp-ss-kaidai6a"]["ship"]["submarine"] = {"submergedKnots": 8.2, "batteryHours": 22, "lowKnots": 3}

# 爆雷(対潜戦は簡単に:docs/research/submarines.md の3)。depthCharges は1回の攻撃(1つの散布)の数。
# 1942年の米の駆逐艦は艦尾の投下軌条2条と K 砲で、1回の散布に5〜9発、積むのは数十発とみて6回(仮置き)。日本の駆逐艦は少なめに4回(仮置き)。
# TODO(要裏取り):出典候補は NavWeaps の米の対潜兵器の頁、Friedman『U.S. Destroyers』、ASW-51、日本は Jentschura ほか
DEPTH_CHARGE_ATTACKS = {"us": 6, "jp": 4, "au": 4, "uk": 5, "nl": 3}
for k, t in TOES.items():
    if t.get("ship", {}).get("type") in ("destroyer", "escort"):
        t["ship"]["asw"] = {"depthCharges": DEPTH_CHARGE_ATTACKS[k.split("-")[0]]}

# 日本の艦級(空母を除く水上艦)に夜の見張りを付ける
for k, t in TOES.items():
    if k.startswith("jp-") and "ship" in t:
        t["ship"]["nightLookout"] = JP_NIGHT_LOOKOUT
        # 探照灯:夜戦の決まりとして照らして撃った(戦艦・巡洋艦は 110cm、駆逐艦は 90cm)。米艦は電探に頼り、探照灯をほとんど使わなかったので付けない。
        # 届く距離は仮置き。TODO(要裏取り):出典候補は Evans & Peattie『Kaigun』、NavWeaps の日本の探照灯の頁
        if t["ship"]["type"] in ("battleship", "battlecruiser", "heavy_cruiser", "light_cruiser"):
            t["ship"]["searchlightM"] = JP_SEARCHLIGHT_LARGE_M
        elif t["ship"]["type"] == "destroyer":
            t["ship"]["searchlightM"] = JP_SEARCHLIGHT_DD_M

for k, v in NAVAL.items():
    WEAPONS[k]["naval"] = v

# 走る魚雷:雷速(ノット)・その雷速での射程(m)・炸薬(kg)・当たって爆発する割合。TODO(要裏取り):NavWeaps の各魚雷の頁、Newpower『Iron Men and Tin Fish』
TORPEDO_RUN = {
    "jp_type93": (48, 20000, 490, 0.9),
    "jp_53cm": (38, 7000, 200, 0.85),
    "us_mk15": (33.5, 9100, 375, 0.5),
    "uk_21in": (33, 14600, 340, 0.85),
    "us_mk8": (27, 11400, 210, 0.6),
    "nl_53cm": (39, 4000, 250, 0.8),
    # 八九式(潜水艦):45 ノットで 5,500m・炸薬 300kg(中:NavWeaps の要約)。当たって爆発する割合は仮置き
    "jp_type89_sub": (45, 5500, 300, 0.85),
}
for k, (kn, rng_m, kg, rel) in TORPEDO_RUN.items():
    WEAPONS[k]["torpedoRun"] = {"speedMpm": round(kn * KN), "rangeM": rng_m, "warheadKg": kg, "reliability": rel}
# 酸素魚雷(九三式)は雷跡がほとんど見えない。0.3 は仮置き。TODO(要裏取り):Evans & Peattie『Kaigun』の酸素魚雷の雷跡
WEAPONS["jp_type93"]["torpedoRun"]["wakeVisibility"] = 0.3

weapons = {"id": "pacific-ships-1942", "notes": "太平洋 1942年の艦砲(1門)・魚雷(1射線)。数値は仮置き(tools/packs/build_pacific_ships_1942.py、根拠は docs/research/pacific-ships-1942.md)。", "weapons": WEAPONS}
toe = {"id": "pacific-ships-1942", "notes": "太平洋 1942年の艦級(日本・米・豪・英・蘭)。1隻ずつのユニット(編制表の ship)。対空機銃は汎用の naval_aa(naval-generic を先に重ねる)。数値は仮置き(tools/packs/build_pacific_ships_1942.py、根拠は docs/research/pacific-ships-1942.md)。", "toes": TOES}

(ROOT / "data/weapons/pacific-ships-1942.json").write_text(json.dumps(weapons, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
(ROOT / "data/toe/pacific-ships-1942.json").write_text(json.dumps(toe, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"wrote data/weapons/pacific-ships-1942.json, data/toe/pacific-ships-1942.json ({len(TOES)} classes)")
