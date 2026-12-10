#!/usr/bin/env python3
"""
イタリア軍の装備品パックと実数の編制パック(data/weapons/it.json・data/toe/it.json)を作る。1940〜43年(北アフリカ)。

    python3 tools/packs/build_it.py

汎用のパック(ww1-korea-generic)の後ろに重ねて使う。書き方は build_de.py と同じ(equipment_common.Pack)。
根拠と信頼度は docs/research/equipment-it.md。この環境では資料のページを直接読めず、検索結果の要約だけで組み立てた。**仮置きが特に多い**。
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import equipment_common as c  # noqa: E402

P = c.Pack("it")
W, far = P.W, P.far

# ---------------------------------------------------------------- 武器(1丁・1門・1両あたり)
W["it-rifle"] = c.rifle("小銃(ボルトアクション)", c.RE["bolt_rifle"])
# ブレダ M30:20発の固定弾倉で故障が多いとされる。軽機関銃の 0.8 倍(ゲームの見立て。TODO(要裏取り))
W["it-lmg"] = c.mg("軽機関銃 ブレダ M30", c.RE["lmg"] * 0.8)
# ブレダ M37:20発の保弾板。重機関銃の 0.9 倍(オチキスと同じ見立て)
W["it-hmg"] = c.mg("重機関銃 ブレダ M37(三脚)", c.RE["hmg"] * 0.9, tripod=True)
W["it-mg-vehicle"] = c.mg("車載機関銃", c.RE["lmg"])
# 45mm ブリクシア:弾0.46kg・最大約540m は**仮置き**(TODO(要裏取り))。81mm mod.35 はブラントの系統とみなし米の 81mm と同じ値(3.12kg・3,000m)
W["it-mortar45"] = c.mortar("45mm 迫撃砲 ブリクシア mod.35", 0.46, 540)
W["it-mortar81"] = c.mortar("81mm 迫撃砲 mod.35", 3.12, 3000)
# 47/32:500m で約45mm(中:2件が一致。角度は不明)。1000m の32は**仮置き**
PEN47 = [(500, 45), (1000, 32)]
W["it-47-32"] = c.at_gun("47/32 対戦車砲 mod.35", 47, PEN47, far, "it-47-32")
W["it-47-32-tank"] = c.tank_gun("47/32 戦車砲(M13/40)", 47, PEN47, far, "it-47-32-tank")
# 65/17 歩兵砲:弾4.2kg・最大6,800m は**仮置き**(TODO(要裏取り))。連隊の砲なので曲射の直接射撃
W["it-65-17"] = c.mortar("65/17 歩兵砲 mod.13", 4.2, 6800)

# 師団の砲(間接射撃):75/27 mod.06・mod.11(弾 6.35kg・最大 10,240m。中:Wikipedia)、100/17 mod.14(弾 13.3kg・最大 9,280m。中)
W["it-75-27"] = c.howitzer("75/27 野砲", 6.35, 10240)
W["it-100-17"] = c.howitzer("100/17 榴弾砲 mod.14", 13.3, 9280)
W["it-breda20"] = c.piece("aa_gun", 0.6, "20/65 機関砲 mod.35(ブレダ)")
W["it-75-46"] = c.at_gun("75/46 高射砲 mod.34", 75, [(500, 90), (1000, 80), (1500, 70)], far, "it-75-46", antiAir=1.0)

item = P.item
Y = c.years
HP = c.VEHICLE_HP

item("it-carcano", "カルカノ M91 小銃", "rifle", Y(1891, 1945), [("it-rifle", 1)], specs={"口径 mm": "6.5 / 7.35"}, short="カルカノ")
item("it-breda30", "ブレダ M30 軽機関銃", "lmg", Y(1930, 1945), [("it-lmg", 1)], crew=2, desc="20発の固定弾倉。故障が多いとされる(TODO(要裏取り))", short="ブレダ M30")
item("it-breda37", "ブレダ M37 重機関銃", "hmg", Y(1937, 1945), [("it-hmg", 1)], crew=4, short="ブレダ M37")
item("it-mortar45", "45mm 迫撃砲 ブリクシア mod.35", "mortar", Y(1935, 1945), [("it-mortar45", 1)], crew=2, specs={"弾 kg": "0.46(仮置き)", "最大射程 m": "540(仮置き)"}, short="45mm迫")
item("it-mortar81", "81mm 迫撃砲 mod.35", "mortar", Y(1935, 1945), [("it-mortar81", 1)], crew=6, short="81mm迫")
item("it-47-32", "47/32 対戦車砲 mod.35", "at_gun", Y(1935, 1945), [("it-47-32", 1)], crew=5, specs={"貫通 mm/500m": "約45"}, short="47/32")
item("it-65-17", "65/17 歩兵砲 mod.13", "infantry_gun", Y(1913, 1945), [("it-65-17", 1)], crew=6, specs={"弾 kg": "4.2(仮置き)", "最大射程 m": "6,800(仮置き)"}, desc="もとは山砲。連隊の支援火器の中隊にあった", short="65/17")
item("it-75-27", "75/27 野砲", "field_gun", Y(1906, 1945), [("it-75-27", 1)], crew=8, specs={"弾 kg": 6.35, "最大射程 m": 10240}, desc="第一次大戦からの野砲。アリエテ師団の砲兵連隊の主力(中)", short="75/27")
item("it-100-17", "100/17 榴弾砲 mod.14", "howitzer", Y(1914, 1945), [("it-100-17", 1)], crew=8, specs={"弾 kg": 13.3, "最大射程 m": 9280}, desc="オーストリア=ハンガリーのシュコダの榴弾砲を戦利品として使った(中)", short="100/17")
item("it-m13", "M13/40 中戦車", "tank", Y(1940, 1942), [("it-47-32-tank", 1), ("it-mg-vehicle", 3)], crew=4, hp=HP["medium_tank"], armor={"front": 30, "side": 25, "rear": 25, "turretFront": 42, "turretSide": 25}, specs={"重量 t": "13〜14", "弾数": 104}, desc="前面30・砲塔前面42・側面25(中:2件が一致)。後面・砲塔側面は**仮置き**", short="M13/40")
item("it-breda20", "20/65 機関砲 mod.35(ブレダ)", "aa_gun", Y(1935, 1945), [("it-breda20", 1)], crew=6, desc="師団の砲兵連隊の対空砲中隊の砲。北アフリカでは地上の目標にも撃った", short="ブレダ 20mm")
item("it-75-46", "75/46 高射砲 mod.34", "aa_gun", Y(1934, 1945), [("it-75-46", 1)], crew=8, short="75/46")

el = P.el
toe = P.toe

# 1940年の歩兵連隊(二単位師団):大隊3 ×(小銃中隊3+機関銃中隊)、連隊に迫撃砲中隊(81mm 9)・対戦車中隊(47/32 8=4門の小隊2)・
# 支援火器の中隊(65/17 4)。機関銃中隊にブレダ M37 と 45mm(中:Wikipedia の師団の記事)。迫撃砲・対戦車の数は Scribd の資料(低)。
# 中隊のブレダ M30・45mm・M37 の数と人員はすべて**仮置き**(TODO(要裏取り):1940年の編制表、Jowett『The Italian Army 1940–45』)
toe(
    "it-ir-1940",
    "歩兵連隊(伊1940)",
    "infantry_regiment",
    [
        el("連隊本部・本部中隊", 1, 150, [("it-carcano", 130)], "連隊本部"),
        el("小銃中隊", 9, 170, [("it-carcano", 150), ("it-breda30", 6), ("it-mortar45", 3)], "大隊", 3),
        el("機関銃中隊", 3, 150, [("it-carcano", 110), ("it-breda37", 12)], "大隊", 3),
        el("迫撃砲中隊(81mm)", 1, 150, [("it-carcano", 110), ("it-mortar81", 9)], "連隊直轄"),
        el("対戦車中隊(47/32)", 1, 100, [("it-carcano", 70), ("it-47-32", 8)], "連隊直轄"),
        el("支援火器中隊(65/17)", 1, 100, [("it-carcano", 75), ("it-65-17", 4)], "連隊直轄"),
    ],
)
# 1941年の戦車大隊(M13/40):中隊16両 × 3+本部1 の**仮置き**(TODO(要裏取り):アリエテ師団の戦闘序列)
toe(
    "it-m13-bn-1941",
    "戦車大隊(M13/40・伊1941)",
    "tank_battalion",
    [
        el("大隊本部(戦車)", 1, 15, [("it-m13", 1)], "大隊本部"),
        el("戦車中隊(M13/40)", 3, 60, [("it-m13", 16)], "中隊"),
    ],
)

# 砲兵大隊(グルッポ):中隊3 × 4門(中:師団の砲兵連隊の大隊)。人員は TODO(要裏取り)
for _tid, _name, _gun in [("it-art-grp-75", "砲兵大隊(75/27・伊)", "it-75-27"), ("it-art-grp-100", "砲兵大隊(100/17・伊)", "it-100-17")]:
    toe(
        _tid,
        _name,
        "artillery_battalion",
        [
            el("大隊本部・観測", 1, 50, [("it-carcano", 40)], "大隊本部"),
            el("砲兵中隊", 3, 110, [("it-carcano", 80), (_gun, 4)], "中隊"),
        ],
    )
# 師団の砲兵連隊(1942年のアリエテ・トリエステ・歩兵師団):75/27 の大隊2と 100/17 の大隊1(中〜低:アリエテの第132砲兵連隊は 75/27 の大隊2。100/17 はほかの師団。
# 1942年5月の実際の門数は TODO(要裏取り))
_a75 = P.T["it-art-grp-75"]["elements"]
_a100 = P.T["it-art-grp-100"]["elements"]
toe(
    "it-art-regt-1942",
    "砲兵連隊(75/27・100/17・伊1942)",
    "artillery_group",
    [el("連隊本部", 1, 60, [("it-carcano", 50)], "連隊本部")]
    + [{**e, "count": e["count"] * 2, "group": "大隊(75/27)", "groupCount": 2} for e in _a75]
    + [{**e, "group": "大隊(100/17)"} for e in _a100],
)

W_NOTES = (
    "イタリア軍の武器(1丁・1門・1両あたり)と装備品の一覧(1940〜43年)。汎用のパックの後ろに重ねて使う。威力の物差しは docs/research/equipment-calibration.md、"
    "根拠は docs/research/equipment-it.md(仮置きが特に多い)。"
    f"TODO(要裏取り):表より遠い帯は表の最後の値({'、'.join(far)})。作り直しは tools/packs/build_it.py"
)
T_NOTES = "イタリア軍の実数の編制表(1940〜41年)。根拠は docs/research/equipment-it.md。多くは TODO(要裏取り)。作り直しは tools/packs/build_it.py"

# ---- 師団直轄の工兵大隊・捜索(騎兵)部隊(ユーザー判断 2026-12。全作戦の師団に置く tools/scenarios/divisional_troops.py)。
# 人員・装備の多くは仮置きで TODO(要裏取り)。根拠と出典の候補は docs/research/divisional-troops.md

toe("it-genio-bn-1940", "師団工兵大隊(伊1940〜42)", "engineer_battalion", [
    el("大隊本部", 1, 30, [("it-carcano", 25)], "大隊本部"),
    el("工兵中隊", 2, 180, [("it-carcano", 170), ("it-breda30", 6)], "大隊"),
])
toe("it-recon-1942", "捜索群(ベルサリエリのオートバイ・伊1942)", "recon_squadron", [
    el("群本部", 1, 30, [("it-carcano", 25)], "群本部"),
    {**el("オートバイ中隊", 2, 120, [("it-carcano", 100), ("it-breda30", 9), ("it-47-32", 2)], "群"), "recon": "motor"},
])

# 歩兵連隊の中の偵察(エスプロラトーリ)小隊・工兵(ピオニエーリ)小隊(ユーザー判断 2026-12-10:推測。偵察小隊は連隊本部に数えていたとみなして分け、工兵小隊は足す。
# TODO(要裏取り):Jowett『The Italian Army 1940–45』)
P.organic("it-ir-1940", "工兵小隊", 1, 35, [("it-carcano", 32)], "連隊本部", engineer=True)
P.organic("it-ir-1940", "偵察小隊(自転車)", 1, 30, [("it-carcano", 27), ("it-breda30", 1)], "連隊本部", recon="bicycle", carve="連隊本部・本部中隊")

# 師団の対空砲兵(ユーザー判断 2026-12-10:推測で置く。docs/research/divisional-troops.md の対空。門数・人員は TODO(要裏取り))
# 伊:師団の砲兵連隊の 20mm 対空砲中隊(推測で2個中隊 × 4門)
toe("it-aa-bty-1940", "20mm 対空砲中隊(伊1940〜43)", "aa_battalion", [
    el("本部", 1, 20, [("it-carcano", 15)], "本部"),
    el("20mm 対空砲中隊", 2, 50, [("it-carcano", 30), ("it-breda20", 4)], "中隊"),
], echelon="company")

# 野戦の重高射砲(ユーザー判断 2026-12-10:推測。対空の力は1門 1.0、地上の目標・戦車にも撃てる。貫通力・門数・人員は TODO(要裏取り)。docs/research/divisional-troops.md の2.2)
toe("it-aa75-grp-1940", "高射砲大隊(75mm・伊1940〜43)", "aa_battalion", [
    el("本部", 1, 30, [("it-carcano", 20)], "本部"),
    el("高射砲中隊", 2, 80, [("it-carcano", 40), ("it-75-46", 4)] + ([("", 7)] if "" else []), "中隊"),
], echelon="battalion")

P.write(W_NOTES, T_NOTES)
