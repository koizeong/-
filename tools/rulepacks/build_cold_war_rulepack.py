#!/usr/bin/env python3
"""
冷戦(1960〜1990年)の時代ルールを作る(ユーザー判断 2026-12:架空の米ソ大戦の作戦。docs/research/cold-war.md)。

    python3 tools/rulepacks/build_cold_war_rulepack.py

出力: data/rulepacks/cold-war.json

WWI〜朝鮮戦争のルールパック(data/rulepacks/ww1-korea.json)を元に、冷戦で足すものだけを書き足す。
1962年と1980年の違いはここでは分けず、装備品のデータ(誘導弾の有無・砲の安定装置・熱線映像)で出す。
核兵器は使わない(通常戦力だけ)。数値はすべて仮置き TODO(要裏取り)。
"""

import copy
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = json.loads((ROOT / "data/rulepacks/ww1-korea.json").read_text())

rp = copy.deepcopy(BASE)
rp["id"] = "cold-war"
rp["name"] = "冷戦(1960〜1990年)"
rp["notes"] = (
    "冷戦の時代ルール(ユーザー判断 2026-12。tools/rulepacks/build_cold_war_rulepack.py)。WWI〜朝鮮戦争のルールパックを元に、"
    "誘導弾の当たり(combat.guided)と暗視・熱線映像の照準器(detection.sights)を足した。砲の安定装置は装備品の stabilized で効く。"
    "根拠と残りの裏取りは docs/research/cold-war.md。数値はすべて仮置き"
)
rp["tuning"] = "冷戦の時代ルールは作りはじめです(誘導弾・安定装置・熱線映像・地対空誘導弾の高さの帯・攻撃ヘリコプター・空中機動。作戦はフルダ峡谷 1980・1962 と東地中海 1980 の v0 だけ)。数値はすべて仮置きです"

# ---------------------------------------------------------------- 誘導弾(docs/research/cold-war.md の 2.1・3.1)
# 手動指令(MCLOS。AT-3 サガー):射手が飛ぶ間ずっと操縦桿で誘導する。当たりは練度で大きく変わる
#   (手動指令の型は約25%・半自動の型は60%余り=weaponsystems.net、米の試験で 2,500m で撃破の見込み 0.67=捕獲した弾、
#    並の兵が最大射程で撃つと25%未満=DIA の評価の要約)。標準の射手を 0.8、未熟を 0.4、古参を 1.0 とした(帯の power は古参の当たりで書く)。
#   動く目標:3,000m まで25秒飛ぶ間、射手が目標を追い続ける。1秒に2%ずつ外れる(25秒で半分)=仮置き
# 半自動指令(SACLOS。TOW・AT-4・AT-5):射手は照準を目標に置き続けるだけ。練度の差は小さく、動く目標にも強い
#   (TOW は 3,750m まで約13秒。1秒に0.5%=13秒で約6%)=仮置き
# 射手が制圧されると照準を保てない(制圧1で8割外れる)=仮置き
rp["combat"]["guided"] = {
    "guidance": {
        "mclos": {"trainingMultiplier": {"green": 0.4, "regular": 0.8, "veteran": 1.0, "elite": 1.1}, "movingTargetMissPerSec": 0.02},
        "saclos": {"trainingMultiplier": {"green": 0.85, "regular": 1.0, "veteran": 1.05, "elite": 1.1}, "movingTargetMissPerSec": 0.005},
    },
    "suppressionMiss": 0.8,
}

# ---------------------------------------------------------------- 暗視・熱線映像(docs/research/cold-war.md の 2.2・3.2)
# 熱線映像(M60A3 TTS は1979年から欧州へ、M1 も):夜・霧・煙を通して、昼の視界の8割まで見える。煙幕を通す見通しは7割=仮置き
# 能動式の赤外線(T-55・T-62・T-72 の赤外線の投光器と暗視の照準器):夜の視界を6割まで戻すが、照らせる約800m までで打ち切る。
#   投光器は相手の赤外線の暗視に見えるが、それは表さない。煙幕は通さない=仮置き
# 夜の視界の倍率(ww1-korea の night.visibilityMultiplier)は 0.25 のまま
rp["detection"]["sights"] = {
    "thermal": {"visibility": 0.8, "obscurants": 0.7},
    "activeIr": {"visibility": 0.6, "obscurants": 0, "rangeM": 800},
}

# ---------------------------------------------------------------- 防空の高さの帯(CW3a。docs/research/cold-war.md の3.3・7)
# 武器の狙える高さの帯(weapon の antiAirAltitude)× 機の飛ぶ高さ(編制表の air.altitude)の対空の力の倍率。仮置き:
# - low(機関砲・携帯式の誘導弾):高い所(3,000m 以上の爆撃機など)には 0.2(届かない)。低く飛ぶヘリコプター・中高度は満
# - high(ホーク・SA-6):最低の高さ(50〜100m)より下を地形に隠れて飛ぶヘリコプターは 0.3(電探の陰と地面の反射)
# - both(SA-8・S-60 など、書かない武器も):どれも満
rp["antiAir"]["altitude"] = {
    "low": {"high": 0.2},
    "high": {"low": 0.3},
}

# ---------------------------------------------------------------- 攻撃ヘリコプター(CW3b。docs/research/cold-war.md の3.5・8)
# 基地(前進の給油・弾薬の点)は前線から 20〜50km。片道が短いので1日に何度も出られ、積み直しも短い。
# 地形に隠れて浮かび、誘導弾を1発ずつ撃つので攻撃にかける分が長い(戦闘爆撃機の5分に対して15分)。どれも仮置き TODO(要裏取り):FM 1-112(攻撃ヘリコプターの運用)
rp["airOps"]["roles"]["attackHelicopter"] = {
    "maxSortiesPerDay": 3,
    "turnaroundMinutes": 30,
    "flightSize": 4,
    "stationMinutes": 40,
    "strikeMinutes": 15,
    "missions": ["support", "armedRecon"],
}
# 地形に隠れて低く飛ぶヘリコプターは、戦闘機に見つけにくく撃ちにくい(落ちる機 0.3倍。仮置き)
rp["airOps"]["flight"]["altitudeAirCombatTaken"] = {"low": 0.3}

# 空中機動(CW3c。docs/research/cold-war.md の9。すべて仮置き。TODO(要裏取り):FM 90-4 Air Assault Operations、FM 1-113)
# 特技 airmobile の部隊を、司令部コマンド airAssault でこのターンの始めに降着地点へ運ぶ(運び込むだけ)
rp["specialties"]["airmobile"] = {"name": "空中機動"}
rp["airAssault"] = {
    "rangeM": 50000,  # 地図の上の空輸の距離(UH-1H・Mi-8 の行動半径より短い。仮置き)
    "pickupClearM": 1000,  # 飛び立つ地点の近くに敵がいれば、熱い降着地点と同じだけ失う
    "flakLossScale": 0.02,  # シルカの中隊のそばの降着地点で約8%
    "flakSaturation": 5,
    "maxLoss": 0.4,
    "enemyNearM": 1500,
    "enemyNearLoss": 0.05,
    "hotSuppression": 0.3,
    "suppression": 0.15,
    "moraleLoss": 0.03,
}

# ---------------------------------------------------------------- 対艦誘導弾(CW6。docs/research/cold-war.md の12。sea/missile.ts)。数値はすべて仮置き
# 当たり:Schulte(1994、NPS の修士論文)の歴史の数え=守りのない艦にはほとんど当たり(タンカー戦争のエグゾセ 53発中52発が命中という要約もある)、
# 守っている艦には大きく落ちる(同じ要約で 124発中34発≒27%)。ここでは着いた誘導弾の当たり 0.85、チャフ・妨害でそれる 0.3(1973年のラタキア沖で
# イスラエルの艇はスティクスを電波妨害とチャフでかわした)、撃ち落としは艦の編制表の層ごとに。弾頭の重さの3倍の砲弾として損害を数える
# (砲弾の重さは殻が大半で、誘導弾の弾頭は炸薬が多い)、残った燃料で火災 0.6
rp["naval"]["missiles"] = {
    "launchRangeShare": 0.9,
    "salvoPerShip": 2,
    "reloadMinutes": 2,
    "maxInFlightPerTarget": 6,
    "seekerConeDeg": 30,
    "targetSizeExponent": 1,
    "seaSkimmerHorizonM": 20000,
    "seaSkimmerAreaMultiplier": 0.6,
    "chaffDecoy": 0.3,
    "terminalHit": 0.85,
    "warheadKgMultiplier": 3,
    "deckShare": 0.2,
    "fireChance": 0.6,
}

# 艦隊の防空(CW6):上空直衛の戦闘機は、守る艦隊から capPursuitM の内に来た敵の攻撃機・偵察機を迎え撃ちに出る
# (第6艦隊の F-14 の上空直衛の輪は艦隊から 150〜250 海里とされる=外周の空の戦い。ここでは持ち場を敵の来る向きへ 200km 前に出し、そこから 350km の内の敵を迎え撃つ、仮置き。TODO(要裏取り):出典候補は
# Friedman『The US Maritime Strategy』、Lehman の「外周の空の戦い」の資料)。低く飛ぶ機は対空の捜索電探で 15% の距離まで(水平線)
rp["airGroups"]["capPursuitM"] = 350000
rp["airGroups"]["capStationM"] = 200000
rp["airGroups"]["lowAltitudeRadarShare"] = 0.15
# 制空の厚さ(CAP1):ジェットと機上の電探で、同じ機数が覆える円は第二次大戦よりずっと広い(半径 60km に 4機で「普通」。仮置き)
rp["airGroups"]["coverage"] = {**rp["airGroups"]["coverage"], "refAircraft": 4, "refRadiusM": 60000}

# 全天候機(AIR3):機上の電探を持つ機は夜・暗い間も飛ぶ(1980年の米ソの戦闘機・攻撃機の多くは全天候。仮置き)
rp["airGroups"]["night"] = {**rp["airGroups"]["night"], "radarAllWeather": True}

# SEAD・電子妨害・空中給油(AIR3。docs/air-missions.md の12)。冷戦だけの任務。数値はすべて仮置き。TODO(要裏取り):出典候補は
# ヴェトナムのワイルド・ウィーゼルの記録(Davies『F-105 Wild Weasel vs SA-2』)、1973年の第四次中東戦争のイスラエル空軍の SEAD、
# Price『War in the Fourth Dimension』(電子戦)
rp["airGroups"]["sead"] = {"rangeM": 40000, "hitChance": 0.3, "damage": 0.25, "suppressMinutes": 20}
rp["airGroups"]["tanker"] = {"extendShare": 1, "rangeShare": 0.5, "beforeMinutes": 10}
rp["airGroups"]["missions"]["sead"] = {
    "name": "SEAD",
    "kind": "patrol",
    "roles": ["strike", "fighter"],
    "sead": True,
    "notes": "対電波放射源の誘導弾を積んだ隊だけ。区域の上を回り、誘導弾を撃った敵の地対空の陣地へ撃ち返す(陣地はしばらく電探を止める)",
}
rp["airGroups"]["missions"]["jam"] = {
    "name": "電子妨害",
    "kind": "patrol",
    "jam": True,
    "notes": "電子妨害の機だけ。区域の上を回り、近くの味方の機を敵の電探と電波誘導の誘導弾から隠す",
}
rp["airGroups"]["missions"]["tanker"] = {
    "name": "空中給油",
    "kind": "patrol",
    "tanker": True,
    "notes": "給油機だけ。区域の上を回る。周回している間は味方の機の行動半径が延び、近くの機は上にいられる時間が延びる",
}

# 空対空の誘導弾(BVR2。docs/research/bvr.md の3.3)。物差しの目安は、ヴェトナムの AIM-7 の撃墜率約1割・1991年の視程外の約3分の1・
# フォークランドの AIM-9L の約7割(どれも二次資料の要約。TODO(要裏取り):Higby 2005・GWAPS)。武器の pk は開発の試験の値の側に書き、
# 戦いの中の落ち方はここの回避の倍率・撃った距離・練度で出す。数値はすべて仮置き。
# 目で敵味方を確かめる距離は 10km(VID の目安、仮置き)。早期警戒機・艦の電探で捉えた敵を1分ごとに 25% で敵と識別(仮置き)
rp["airGroups"]["aam"] = {
    "launchRangeShare": 0.8,
    "salvoPerAircraft": 1,
    "rangeFalloff": 0.5,
    "evade": {"semiActive": 0.6, "active": 0.7, "ir": 0.85},
    "training": {"green": 0.5, "regular": 1.0, "veteran": 1.2, "elite": 1.35},
    "vidRangeM": 10000,
    "identifyChancePerMin": 0.25,
    "relaunchMinutes": 2,
    # BVR3:地上の地対空誘導弾の陣地は1度に2発(1つの目標に2発ずつ撃つ習い)。1つの隊に同時に向かう誘導弾は機数の1倍まで
    # (2倍では 12機の飛行隊どうしが2分ごとに 24発を撃ち合い、開戦の最初の20分で両軍の戦闘機の3〜4割が落ちた。中部ヨーロッパの航空戦 v0 の試し)
    "samSalvo": 2,
    "inFlightPerAircraft": 1,
}

out = ROOT / "data/rulepacks/cold-war.json"
out.write_text(json.dumps(rp, ensure_ascii=False, indent=2) + "\n")
print(f"wrote {out.relative_to(ROOT)}")
