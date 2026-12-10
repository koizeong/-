#!/usr/bin/env python3
"""
朝鮮戦争の国連軍のうち、米英のほかの部隊(大韓民国陸軍・韓国海兵隊・トルコ旅団)の実数の編制パック(data/weapons/korea-south.json・data/toe/korea-south.json)を作る。

    python3 tools/packs/build_korea_south.py

どの部隊も米国の装備品(us.json)を使うので、ここでは編制表だけを書く(武器・装備品は空)。米のパックの後ろに重ねて使う。
根拠と信頼度は docs/research/equipment-korea.md の「国連軍(韓国・トルコ)」の節。連隊ごとの資料が見つからず、**仮置き**がほとんど。
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import equipment_common as c  # noqa: E402

P = c.Pack("kr")
el = P.el
toe = P.toe

# 1950年の大韓民国陸軍の歩兵連隊:大隊3。米国の第二次大戦の装備(M1・BAR・60mm/81mm 迫撃砲・2.36インチ バズーカ・57mm 対戦車砲)で、重迫撃砲・戦車・105mm の連隊砲はなかった(中:
# Appleman『South to the Naktong』第2章の要約)。連隊・中隊の人員と火器の数は TODO(要裏取り:Appleman、Sawyer『Military Advisors in Korea: KMAG』)。
# 米の 1944年の連隊から砲中隊・戦車を除き、重火器を減らした**仮置き**
toe(
    "rok-inf-regt-1950",
    "歩兵連隊(大韓民国陸軍1950)",
    "infantry_regiment",
    [
        el("連隊本部・本部中隊", 1, 150, [("us-m1", 90), ("us-carbine", 50)], "連隊本部"),
        el("大隊本部中隊", 3, 90, [("us-m1", 60), ("us-carbine", 25), ("us-bazooka", 4)], "大隊", 3),
        el("小銃中隊", 9, 180, [("us-m1", 140), ("us-carbine", 20), ("us-bar", 9), ("us-m1919a4", 2), ("us-mortar60", 3), ("us-bazooka", 3)], "大隊", 3),
        el("重火器中隊", 3, 140, [("us-m1", 70), ("us-carbine", 60), ("us-m1917a1", 6), ("us-mortar81", 4)], "大隊", 3),
        el("対戦車中隊(57mm)", 1, 120, [("us-m1", 70), ("us-carbine", 40), ("us-57mm", 6)], "連隊直轄"),
    ],
)
# トルコ旅団(1950年11月):歩兵大隊3と砲兵大隊1、約4,500〜5,000名(中:検索の要約)。装備は米国のもの。大隊は米の 1950年の歩兵大隊の形、
# 砲兵は 105mm 12門の**仮置き**(TODO(要裏取り):門数。18門とする資料もある)
import json  # noqa: E402

_us = json.loads((c.ROOT / "data/toe/us.json").read_text())["toes"]
_bn = _us["us-inf-bn-1950"]["elements"]
_fa = _us["us-fa-bn-105"]["elements"]
toe(
    "tr-bde-1950",
    "トルコ旅団(歩兵大隊3・砲兵大隊1・1950)",
    "infantry_regiment",
    [el("旅団本部・本部中隊", 1, 250, [("us-m1", 150), ("us-carbine", 90)], "旅団本部")]
    + [{**e, "count": e["count"] * 3, "group": "歩兵大隊", "groupCount": 3} for e in _bn]
    + [{**e, "group": "砲兵大隊(105mm)"} for e in _fa],
    echelon="brigade",
)
# 韓国海兵隊の大隊(仁川):小銃中隊3と武器中隊、米国の装備(中〜低)。人員は約 900名とする要約があるが、火器の数は TODO(要裏取り:Montross & Canzona)
toe(
    "kmc-bn-1950",
    "海兵大隊(韓国海兵隊1950)",
    "amphibious_infantry_battalion",
    [
        el("大隊本部・本部中隊", 1, 100, [("us-m1", 60), ("us-carbine", 35)], "大隊本部"),
        el("小銃中隊", 3, 200, [("us-m1", 150), ("us-carbine", 25), ("us-bar", 9), ("us-m1919a4", 2), ("us-mortar60", 3), ("us-bazooka", 3)], "中隊"),
        el("武器中隊", 1, 140, [("us-m1", 70), ("us-carbine", 60), ("us-m1917a1", 6), ("us-mortar81", 4)], "中隊"),
    ],
    amphibious=True,
    specialties=["marine"],
)

T_NOTES = (
    "朝鮮戦争の国連軍のうち韓国・トルコの部隊の実数の編制表(装備品は米のパック us)。根拠は docs/research/equipment-korea.md。"
    "ほとんど**仮置き**で TODO(要裏取り)。作り直しは tools/packs/build_korea_south.py"
)

# 韓国軍の連隊は米式の編成(本部中隊の情報偵察小隊・大隊本部中隊の A&P 小隊)。1950年6月の装備の差は TODO(要裏取り):Appleman『South to the Naktong』
P.organic("rok-inf-regt-1950", "弾薬・工兵小隊(A&P)", 3, 20, [("us-m1", 18)], "大隊", engineer=True, carve="大隊本部中隊")
P.organic("rok-inf-regt-1950", "情報偵察小隊", 1, 20, [("us-m1", 15), ("us-carbine", 5)], "連隊本部", recon="motor", carve="連隊本部・本部中隊")

P.write("朝鮮戦争の国連軍(韓国・トルコ)の武器と装備品。どれも米のパック(us)のものを使うので、ここには書かない。作り直しは tools/packs/build_korea_south.py", T_NOTES, "korea-south")
