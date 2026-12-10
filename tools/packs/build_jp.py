#!/usr/bin/env python3
"""
日本陸軍の装備品パックと実数の編制パック(data/weapons/jp.json・data/toe/jp.json)を作る。

    python3 tools/packs/build_jp.py

汎用のパック(ww1-korea-generic)の後ろに重ねて使う。書き方は build_de.py と同じ(equipment_common.Pack)。
1丁・1両あたりの威力は tools/packs/equipment_common.py の物差し(docs/research/equipment-calibration.md)。
根拠と信頼度は docs/research/equipment-jp.md(多くは pacific-weapons-1941-45.md の値を流用)。
この環境では資料のページを直接読めず、検索結果の要約だけで組み立てた。**仮置き**の値は調査メモに一覧。

ID は「jp-」で始める(太平洋のパックの jp_ と重ならないように)。
"""

import copy
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import equipment_common as c  # noqa: E402

P = c.Pack("jp")
W, far = P.W, P.far

# ---------------------------------------------------------------- 武器(1丁・1門・1両あたり)
W["jp-rifle"] = c.rifle("小銃(ボルトアクション)", c.RE["bolt_rifle"])
W["jp-lmg"] = c.mg("軽機関銃(弾倉式)", c.RE["lmg"])
# 九二式重機関銃:毎分450〜500発と遅く、30発の保弾板で給弾(オチキスの系統)。重機関銃の 0.9 倍(米のオチキスと同じ見立て)
W["jp-hmg"] = c.mg("重機関銃 九二式(三脚)", c.RE["hmg"] * 0.9, tripod=True)
W["jp-mg-vehicle"] = c.mg("車載機関銃", c.RE["lmg"])
# 九七式自動砲(20mm):垂直で 30/250m(中)、20/700m(ww2db。低)
W["jp-type97-atr"] = c.at_weapon("九七式自動砲(20mm)", [30, 20], 250, 700)
# 八九式重擲弾筒:八九式榴弾の弾薬 0.79kg(中)・最大670m(中〜高)。曲射の直接射撃(迫撃砲と同じ扱い)
W["jp-knee-mortar"] = c.mortar("八九式重擲弾筒(50mm)", 0.79, 670)
# 九二式歩兵砲(大隊砲):榴弾 4.48kg(中)・最大2,785m(中)。四一式山砲(連隊砲):最大7,022m(中)・弾は**仮置き** 6.0kg
# (同じ 75mm 山砲の米 M48 の 6.24kg に近いとみなした。TODO(要裏取り))。どちらも歩兵の砲なので曲射の直接射撃(独の leIG 18 と同じ扱い)
W["jp-type92-bn-gun"] = c.mortar("九二式歩兵砲(70mm)", 4.48, 2785)
W["jp-type41-mtn"] = c.mortar("四一式山砲(75mm・連隊砲)", 6.0, 7022)
# 速射砲:九四式三十七粍砲 約40/500m・30/1000m(角度不明。低)。一式四十七粍速射砲:一式中戦車の項の戦車砲の値 55/100m・40/500m・30/1000m(中〜低)
# (0°で 67/500m とするゲームの値より低い方)
PEN37 = [(500, 40), (1000, 30)]
PEN47 = [(100, 55), (500, 40), (1000, 30)]
W["jp-type94-37"] = c.at_gun("九四式三十七粍砲", 37, PEN37, far, "jp-type94-37")
W["jp-type1-47"] = c.at_gun("一式機動四十七粍速射砲", 47, PEN47, far, "jp-type1-47")
# 戦車砲:九五式軽戦車の 37mm 36/275m・25/500m(中〜低)。九七式五糎七 約25/1000m(低。短砲身で榴弾が主)。一式四十七粍戦車砲は速射砲と同じ表
W["jp-type94-tank37"] = c.tank_gun("九四式三十七粍戦車砲(九五式軽戦車)", 37, [(275, 36), (500, 25)], far, "jp-type94-tank37")
W["jp-type97-57"] = c.tank_gun("九七式五糎七戦車砲(九七式中戦車)", 57, [(1000, 25)], far, "jp-type97-57")
# 三式七糎半戦車砲(三式中戦車):徹甲弾 6.6kg で 90/100m・65/1000m(historyofwar。tanks-encyclopedia はもっと低い 61〜76mm/685〜1,370m。中〜低)
W["jp-type3-75"] = c.tank_gun("三式七糎半戦車砲(三式中戦車)", 75, [(100, 90), (1000, 65)], far, "jp-type3-75")
W["jp-type1-tank47"] = c.tank_gun("一式四十七粍戦車砲(新砲塔チハ)", 47, PEN47, far, "jp-type1-tank47")

# 師団・軍の砲兵(間接射撃。1門あたり。弾の重さと最大射程は検索の要約と各砲の解説。中〜低):
# 九四式山砲 75mm 榴弾 6.34kg・8,300m、九〇式野砲 75mm 6.56kg・13,890m(九五式野砲 11,000m も同じ系統)、九一式十糎榴弾砲 15.76kg・10,800m、
# 九六式十五糎榴弾砲 31.3kg・11,900m。九七式中迫撃砲(150mm)・九八式臼砲(320mm のスピゴット)・噴進砲(20cm)・海軍の12cm 砲は硫黄島の部隊
W["jp-type94-mtn"] = c.howitzer("九四式山砲(75mm)", 6.34, 8300)
W["jp-type90-field"] = c.howitzer("九〇式野砲(75mm)", 6.56, 13890)
W["jp-type91-105"] = c.howitzer("九一式十糎榴弾砲", 15.76, 10800)
W["jp-type96-150"] = c.howitzer("九六式十五糎榴弾砲", 31.3, 11900)
# 九七式中迫撃砲(150mm):弾 約26kg・最大約3,900m(低。TODO(要裏取り))。九八式臼砲(320mm):弾 約300kg・最大約1,200m(中〜低)。噴進砲 20cm:弾 約90kg・最大約2,500m(低)
W["jp-type97-150mor"] = c.howitzer("九七式中迫撃砲(150mm)", 26.0, 3900)
# 臼砲と噴進砲は当たりがばらつく(米軍の記録で「不正確」)ので、威力を測る弾の重さを臼砲 0.3 倍・噴進砲 0.5 倍にした(ゲームの見立て)
W["jp-type98-320"] = c.howitzer("九八式臼砲(320mm)", 300.0 * 0.3, 1200)
W["jp-rocket-20cm"] = c.howitzer("噴進砲(20cm)", 90.0 * 0.5, 2500)
# 海軍の十二糎砲(陸に揚げた砲台):弾 約20kg・最大約15,000m(低。TODO(要裏取り):硫黄島の海軍の砲台の砲の種類)
W["jp-navy-12cm"] = c.howitzer("海軍 十二糎砲(陸揚げ)", 20.4, 15000)
W["jp-type98-20"] = c.piece("aa_gun", 0.6, "九八式二十粍高射機関砲")
W["jp-type88-75"] = c.at_gun("八八式七糎野戦高射砲", 75, [(500, 80), (1000, 68), (1500, 58)], far, "jp-type88-75", antiAir=1.0)

# ---------------------------------------------------------------- 装備品
item = P.item
Y = c.years
HP = c.VEHICLE_HP

item("jp-type38", "三八式歩兵銃", "rifle", Y(1906, 1945), [("jp-rifle", 1)], specs={"口径 mm": 6.5, "有効射程 m": "366〜457"}, short="三八式")
item("jp-type99", "九九式小銃", "rifle", Y(1939, 1945), [("jp-rifle", 1)], specs={"口径 mm": 7.7}, desc="三八式より弾が重い。行き渡らず、終戦まで三八式と混ざった(割合は TODO(要裏取り))", short="九九式")
item("jp-type96-lmg", "九六式軽機関銃", "lmg", Y(1936, 1945), [("jp-lmg", 1)], crew=2, specs={"口径 mm": 6.5, "発射速度 発/分": 550}, short="九六式軽機")
item("jp-type99-lmg", "九九式軽機関銃", "lmg", Y(1939, 1945), [("jp-lmg", 1)], crew=2, specs={"口径 mm": 7.7, "発射速度 発/分": "700〜850"}, short="九九式軽機")
item("jp-type92-hmg", "九二式重機関銃", "hmg", Y(1932, 1945), [("jp-hmg", 1)], crew=6, specs={"口径 mm": 7.7, "発射速度 発/分": "450〜500"}, desc="発射音が遅く、米兵は「キツツキ」と呼んだ", short="九二式重機")
item("jp-type97-atr", "九七式自動砲", "at_rifle", Y(1938, 1945), [("jp-type97-atr", 1)], crew=4, specs={"口径 mm": 20, "貫通 mm/250m(垂直)": 30}, desc="重さ約50kg(防楯つき68kg)", short="九七式自動砲")
item("jp-knee-mortar", "八九式重擲弾筒", "mortar", Y(1929, 1945), [("jp-knee-mortar", 1)], crew=2, specs={"口径 mm": 50, "最大射程 m": 670}, desc="小隊に擲弾筒分隊1個(3筒)。軽く、日本の歩兵の小隊の火力の柱", short="擲弾筒")
item("jp-type92-bn-gun", "九二式歩兵砲", "infantry_gun", Y(1932, 1945), [("jp-type92-bn-gun", 1)], crew=5, specs={"口径 mm": 70, "弾 kg": 4.48, "最大射程 m": 2785}, desc="大隊砲。重さ約212kg で分解して運べた", short="大隊砲")
item("jp-type41-mtn", "四一式山砲", "infantry_gun", Y(1908, 1945), [("jp-type41-mtn", 1)], crew=7, specs={"口径 mm": 75, "弾 kg": "6.0(仮置き)", "最大射程 m": 7022}, desc="九四式山砲に替わったあと、歩兵連隊の連隊砲になった", short="連隊砲")
item("jp-type94-37", "九四式三十七粍砲", "at_gun", Y(1936, 1945), [("jp-type94-37", 1)], crew=11, specs={"貫通 mm/500m": "約40"}, short="37mm 速射砲")
item("jp-type1-47", "一式機動四十七粍速射砲", "at_gun", Y(1942, 1945), [("jp-type1-47", 1)], crew=11, specs={"貫通 mm/500m": 40}, short="47mm 速射砲")
# 戦車(装甲は実質の厚さ mm)
item("jp-hago", "九五式軽戦車(ハ号)", "tank", Y(1936, 1945), [("jp-type94-tank37", 1), ("jp-mg-vehicle", 2)], crew=3, hp=HP["light_tank"], armor={"front": 12, "side": 12, "rear": 12, "turretFront": 12, "turretSide": 12}, specs={"重量 t": 7.4}, desc="装甲 12mm(中〜低。pacific-weapons-1941-45.md)。ボーイズ対戦車銃でも近くなら抜ける", short="九五式軽戦車")
item("jp-type89", "八九式中戦車(イ号)", "tank", Y(1931, 1942), [("jp-type97-57", 1), ("jp-mg-vehicle", 2)], crew=4, hp=HP["medium_tank"], armor={"front": 17, "side": 15, "rear": 15, "turretFront": 17, "turretSide": 15}, specs={"重量 t": 12.8}, desc="ノモンハンの戦車第3連隊の主力。主砲は九〇式五十七粍戦車砲(チハと同じ威力とみなした)。装甲は17mm 前後で**仮置き**(TODO(要裏取り):『戦史叢書 関東軍(1)』、Zaloga『Japanese Tanks 1939-45』)", short="八九式")
item("jp-chiha", "九七式中戦車(チハ)", "tank", Y(1938, 1945), [("jp-type97-57", 1), ("jp-mg-vehicle", 2)], crew=4, hp=HP["medium_tank"], armor={"front": 25, "side": 20, "rear": 20, "turretFront": 33, "turretSide": 26}, specs={"重量 t": 15}, desc="車体前面25・側面20、砲塔は防盾33・側面26(資料で幅がある。中〜低)。短砲身の57mm は歩兵の支援が主", short="チハ")
item("jp-chiha-kai", "九七式中戦車改(新砲塔チハ)", "tank", Y(1942, 1945), [("jp-type1-tank47", 1), ("jp-mg-vehicle", 2)], crew=4, hp=HP["medium_tank"], armor={"front": 25, "side": 20, "rear": 20, "turretFront": 33, "turretSide": 26}, specs={"重量 t": 15.8}, desc="47mm の長い砲に積み替えた。新しい砲塔の厚さは見つからず、旧い砲塔と同じにした(仮置き)", short="新砲塔チハ")
item("jp-chihe", "一式中戦車(チヘ)", "tank", Y(1943, 1945), [("jp-type1-tank47", 1), ("jp-mg-vehicle", 2)], crew=5, hp=HP["medium_tank"], armor={"front": 50, "side": 25, "rear": 20, "turretFront": 50, "turretSide": 25}, specs={"重量 t": 17.2}, desc="新砲塔チハと同じ 47mm で、装甲を前面50mm に厚くした(中〜低:ゲームの wiki と一致)。本土決戦のために温存された", short="チヘ")
item("jp-chinu", "三式中戦車(チヌ)", "tank", Y(1944, 1945), [("jp-type3-75", 1), ("jp-mg-vehicle", 1)], crew=5, hp=HP["medium_tank"], armor={"front": 50, "side": 20, "rear": 20, "turretFront": 50, "turretSide": 25}, specs={"重量 t": 18.8}, desc="九〇式野砲を元にした 75mm を積んだ。側面は 20mm と 25mm の資料があり、薄い方。実戦には出なかったとされる(中)", short="チヌ")
item("jp-type94-mtn", "九四式山砲", "howitzer", Y(1935, 1945), [("jp-type94-mtn", 1)], crew=8, specs={"口径 mm": 75, "弾 kg": 6.34, "最大射程 m": 8300}, desc="分解して駄馬で運べる。山砲兵連隊(師団に 36門)の砲", short="九四式山砲")
item("jp-type90-field", "九〇式野砲", "howitzer", Y(1932, 1945), [("jp-type90-field", 1)], crew=8, specs={"口径 mm": 75, "弾 kg": 6.56, "最大射程 m": 13890}, desc="長い砲身で射程が長い。九五式野砲・三八式改と混ざった(割合は TODO(要裏取り))", short="九〇式野砲")
item("jp-type91-105", "九一式十糎榴弾砲", "howitzer", Y(1932, 1945), [("jp-type91-105", 1)], crew=9, specs={"口径 mm": 105, "弾 kg": 15.76, "最大射程 m": 10800}, short="九一式十榴")
item("jp-type96-150", "九六式十五糎榴弾砲", "heavy_artillery", Y(1937, 1945), [("jp-type96-150", 1)], crew=11, specs={"口径 mm": 149, "弾 kg": 31.3, "最大射程 m": 11900}, short="九六式十五榴")
item("jp-type97-150mor", "九七式中迫撃砲", "mortar", Y(1937, 1945), [("jp-type97-150mor", 1)], crew=8, specs={"口径 mm": 150, "弾 kg": "約26(低)", "最大射程 m": "約3,900(低)"}, short="九七式中迫")
item("jp-type98-320", "九八式臼砲(320mm)", "heavy_artillery", Y(1938, 1945), [("jp-type98-320", 1)], crew=10, specs={"口径 mm": 320, "弾 kg": "約300", "最大射程 m": "約1,200"}, desc="弾が筒の外にかぶさるスピゴット式。硫黄島の独立臼砲第20大隊。米兵は「空飛ぶドラム缶」と呼んだ", short="320mm 臼砲")
item("jp-rocket-20cm", "噴進砲(20cm)", "heavy_artillery", Y(1944, 1945), [("jp-rocket-20cm", 1)], crew=6, specs={"弾 kg": "約90(低)", "最大射程 m": "約2,500(低)"}, desc="発射台から撃つロケット弾。当たりはばらついた", short="噴進砲")
item("jp-navy-12cm", "海軍 十二糎砲(陸揚げ)", "heavy_artillery", Y(1922, 1945), [("jp-navy-12cm", 1)], crew=10, specs={"弾 kg": "約20(低)", "最大射程 m": "約15,000(低)"}, desc="艦の砲を陸の砲台にした。砲の種類は TODO(要裏取り)", short="海軍 12cm 砲")
item("jp-truck", "九四式六輪自動貨車", "truck", Y(1934, 1945), desc="年・名前は TODO(要裏取り)", short="トラック")
item("jp-type98-20", "九八式二十粍高射機関砲", "aa_gun", Y(1938, 1945), [("jp-type98-20", 1)], crew=6, desc="師団・連隊の野戦機関砲隊の砲。地上の目標にも撃った", short="九八式 20mm")
item("jp-type88-75", "八八式七糎野戦高射砲", "aa_gun", Y(1928, 1945), [("jp-type88-75", 1)], crew=10, desc="野戦高射砲隊の砲。対戦車にも使われた", short="八八式 75mm")

# ---------------------------------------------------------------- 編制表
el = P.el
toe = P.toe

# 1941〜42年の歩兵連隊(3個大隊)。中隊 181名・小銃139・軽機9・擲弾筒9(TM-E 30-480 1944年版の (B) type。中)、
# 大隊は中隊4+機関銃中隊(九二式 12。中〜低)+大隊砲小隊(九二式歩兵砲 2。中)で約1,100名(中)。
# 連隊砲中隊 四一式山砲4・約122名(中。6門とする資料もある)、速射砲中隊 37mm 6(中)。本部・機関銃中隊・大隊砲小隊の人員の内訳は TODO(要裏取り)
toe(
    "jp-inf-regt-1941",
    "歩兵連隊(日本1941〜42)",
    "infantry_regiment",
    [
        el("連隊本部", 1, 150, [("jp-type38", 120)], "連隊本部"),
        el("大隊本部", 3, 60, [("jp-type38", 45)], "大隊", 3),
        el("歩兵中隊", 12, 181, [("jp-type38", 139), ("jp-type96-lmg", 9), ("jp-knee-mortar", 9)], "大隊", 3),
        el("機関銃中隊", 3, 230, [("jp-type38", 150), ("jp-type92-hmg", 12)], "大隊", 3),
        el("大隊砲小隊", 3, 55, [("jp-type38", 40), ("jp-type92-bn-gun", 2)], "大隊", 3),
        el("連隊砲中隊", 1, 122, [("jp-type38", 90), ("jp-type41-mtn", 4)], "連隊直轄"),
        el("速射砲中隊", 1, 110, [("jp-type38", 70), ("jp-type94-37", 6)], "連隊直轄"),
    ],
)
# 1941〜42年の歩兵大隊:1941年の連隊の大隊1つ分(大隊本部・中隊4・機関銃中隊・大隊砲小隊。約1,100名とする資料に近い。中)
_r41 = P.T["jp-inf-regt-1941"]["elements"]
toe(
    "jp-inf-bn-1941",
    "歩兵大隊(日本1941〜42)",
    "infantry_battalion",
    [{**e, "count": e["count"] // 3, "group": "大隊", "groupCount": 1} for e in _r41 if e.get("group") == "大隊"],
)

# 1944年の歩兵連隊:九九式小銃・九九式軽機と一式47mm に替わった形(換わり方の割合と、1944年の定数は TODO(要裏取り))。
# 中隊・大隊の形は1941年と同じとした。九七式自動砲は大隊の対戦車に1〜2挺ずつあったとされる(数は TODO)
toe(
    "jp-inf-regt-1944",
    "歩兵連隊(日本1944)",
    "infantry_regiment",
    [
        el("連隊本部", 1, 150, [("jp-type99", 120)], "連隊本部"),
        el("大隊本部", 3, 60, [("jp-type99", 45), ("jp-type97-atr", 2)], "大隊", 3),
        el("歩兵中隊", 12, 181, [("jp-type99", 139), ("jp-type99-lmg", 9), ("jp-knee-mortar", 9)], "大隊", 3),
        el("機関銃中隊", 3, 230, [("jp-type99", 150), ("jp-type92-hmg", 12)], "大隊", 3),
        el("大隊砲小隊", 3, 55, [("jp-type99", 40), ("jp-type92-bn-gun", 2)], "大隊", 3),
        el("連隊砲中隊", 1, 122, [("jp-type99", 90), ("jp-type41-mtn", 4)], "連隊直轄"),
        el("速射砲中隊", 1, 110, [("jp-type99", 70), ("jp-type1-47", 6)], "連隊直轄"),
    ],
)
# 1941年の戦車連隊:軽戦車中隊1(九五式10)・中戦車中隊3(九七式10+九五式2)(戦車第23連隊の例と TM-E 30-480 の記述B を合わせた形。中〜低)。
# 本部の両数・人員は TODO(要裏取り:Niehorster の戦車団の表、『戦史叢書 マレー進攻作戦』)
# 1939年(ノモンハン)の戦車連隊。安岡支隊の戦車第3連隊=八九式26・九七式4・九四式軽装甲車、戦車第4連隊=九五式35・八九式8(広く引かれる数。中〜低。
# TODO(要裏取り):『戦史叢書 関東軍(1)』、Coox『Nomonhan』)。中隊への分け方・人員は仮置き。九四式軽装甲車は表さない
toe(
    "jp-tank-regt-3-1939",
    "戦車第3連隊(八九式中戦車・日本1939)",
    "tank_battalion",
    [
        el("連隊本部(戦車)", 1, 30, [("jp-chiha", 4)], "連隊本部"),
        el("中戦車中隊(八九式)", 2, 60, [("jp-type89", 13)], "中隊"),
    ],
    echelon="regiment",
)
toe(
    "jp-tank-regt-4-1939",
    "戦車第4連隊(九五式軽戦車・日本1939)",
    "tank_battalion",
    [
        el("連隊本部(戦車)", 1, 30, [("jp-type89", 8)], "連隊本部"),
        el("軽戦車中隊(九五式)", 3, 40, [("jp-hago", 12)], "中隊"),
    ],
    echelon="regiment",
)
toe(
    "jp-tank-regt-1941",
    "戦車連隊(九七式中戦車・日本1941)",
    "tank_battalion",
    [
        el("連隊本部(戦車)", 1, 30, [("jp-chiha", 2), ("jp-hago", 1)], "連隊本部"),
        el("軽戦車中隊(九五式)", 1, 50, [("jp-hago", 10)], "中隊"),
        el("中戦車中隊(九七式)", 3, 70, [("jp-chiha", 10), ("jp-hago", 2)], "中隊"),
    ],
    echelon="regiment",
)
toe(
    "jp-tank-regt-1944",
    "戦車連隊(新砲塔チハ・日本1944)",
    "tank_battalion",
    [
        el("連隊本部(戦車)", 1, 30, [("jp-chiha-kai", 2), ("jp-hago", 1)], "連隊本部"),
        el("軽戦車中隊(九五式)", 1, 50, [("jp-hago", 10)], "中隊"),
        el("中戦車中隊(新砲塔チハ)", 3, 70, [("jp-chiha-kai", 10), ("jp-hago", 2)], "中隊"),
    ],
    echelon="regiment",
)
# 独立速射砲大隊(一式47mm):中隊3 × 6門(TODO(要裏取り))
toe(
    "jp-at-bn-1944",
    "独立速射砲大隊(一式47mm・日本1944)",
    "antitank_battalion",
    [
        el("大隊本部", 1, 40, [("jp-type99", 30)], "大隊本部"),
        el("速射砲中隊", 3, 110, [("jp-type99", 70), ("jp-type1-47", 6)], "中隊"),
    ],
    modifiers=[],
)

# 1945年の本土決戦の戦車連隊(三式中戦車・一式中戦車)。中隊・両数の内訳は TODO(要裏取り:『戦史叢書 本土決戦準備』、Zaloga『Japanese Tanks 1939–45』)。
# 1941〜44年の連隊の形(軽戦車中隊1・中戦車中隊3)で置いた**仮置き**
toe(
    "jp-tank-regt-1945",
    "戦車連隊(三式・一式中戦車・日本1945)",
    "tank_battalion",
    [
        el("連隊本部(戦車)", 1, 30, [("jp-chinu", 2), ("jp-hago", 1)], "連隊本部"),
        el("軽戦車中隊(九五式)", 1, 50, [("jp-hago", 10)], "中隊"),
        el("中戦車中隊(三式)", 1, 70, [("jp-chinu", 10), ("jp-hago", 2)], "中隊"),
        el("中戦車中隊(一式)", 2, 70, [("jp-chihe", 10), ("jp-hago", 2)], "中隊"),
    ],
    echelon="regiment",
)

# ---- 師団・軍の砲兵(汎用の砲兵大隊の仮置きを置き換える。根拠は docs/research/equipment-jp.md の「砲兵」の節)----
# 師団の砲兵連隊は大隊3(一部の師団は4)、大隊は中隊3 × 4門(中:TM-E 30-480、検索の要約)。山砲兵連隊は九四式山砲 36門で約3,400名、野砲兵連隊は約2,300名(中〜低)。
# 1個大隊ぶんで置く(戦役の師団の部隊は「砲兵大隊」を数で並べるため)。人員は連隊の数の比で割った**仮置き**、中隊・大隊本部の内訳は TODO(要裏取り)
def _art_bn(tid, name, gun, men_per_bty, base="artillery_battalion"):
    toe(
        tid,
        name,
        base,
        [
            el("大隊本部・観測", 1, 90, [("jp-type38", 60)], "大隊本部"),
            el("砲兵中隊", 3, men_per_bty, [("jp-type38", 40), (gun, 4)], "中隊"),
        ],
    )


_art_bn("jp-mtn-art-bn-1941", "山砲兵大隊(九四式山砲・日本)", "jp-type94-mtn", 300)
_art_bn("jp-field-art-bn-1941", "野砲兵大隊(九〇式野砲・日本)", "jp-type90-field", 220)
_art_bn("jp-how-bn-105", "野戦重砲兵大隊(九一式十榴・日本)", "jp-type91-105", 230)
_art_bn("jp-how-bn-150", "野戦重砲兵大隊(九六式十五榴・日本)", "jp-type96-150", 260)
# 硫黄島の迫撃砲・臼砲・噴進砲の部隊と海軍の砲台(根拠は docs/research/iwo-jima-1945-02.md。門数の多くは TODO(要裏取り))
# 迫撃砲大隊(九七式中迫撃砲):中隊 × 4門 × 3 の**仮置き**(第2・第3中迫撃砲大隊)
toe(
    "jp-med-mortar-bn-1944",
    "中迫撃砲大隊(150mm・日本1944)",
    "artillery_battalion",
    [
        el("大隊本部", 1, 60, [("jp-type99", 40)], "大隊本部"),
        el("迫撃砲中隊", 3, 110, [("jp-type99", 40), ("jp-type97-150mor", 4)], "中隊"),
    ],
)
# 独立臼砲第20大隊(九八式臼砲):臼砲 約12 の**仮置き**(TODO(要裏取り))
toe(
    "jp-spigot-bn-1944",
    "独立臼砲大隊(320mm・日本1944)",
    "artillery_battalion",
    [
        el("大隊本部", 1, 60, [("jp-type99", 40)], "大隊本部"),
        el("臼砲中隊", 3, 100, [("jp-type99", 40), ("jp-type98-320", 4)], "中隊"),
    ],
)
# 噴進砲中隊:発射台 約8 の**仮置き**
toe(
    "jp-rocket-coy-1945",
    "噴進砲中隊(20cm・日本1945)",
    "artillery_battalion",
    [el("噴進砲中隊", 1, 150, [("jp-type99", 60), ("jp-rocket-20cm", 8)], "中隊")],
    echelon="company",
)
# 海軍の砲台:12cm 砲 8 の**仮置き**(硫黄島の海軍の沿岸砲・高角砲の数は TODO(要裏取り))
toe(
    "jp-navy-battery-1945",
    "海軍の砲台(12cm 砲・日本1945)",
    "artillery_battalion",
    [el("砲台", 2, 120, [("jp-type99", 50), ("jp-navy-12cm", 4)], "砲台")],
)

W_NOTES = (
    "日本陸軍の武器(1丁・1門・1両あたり)と装備品の一覧。汎用のパックの後ろに重ねて使う。威力の物差しは docs/research/equipment-calibration.md、"
    "射程・貫通力・装甲・年の根拠は docs/research/equipment-jp.md(検索結果の要約による二次資料。仮置きの値あり)。"
    f"TODO(要裏取り):表より遠い帯は表の最後の値({'、'.join(far)})。作り直しは tools/packs/build_jp.py"
)
T_NOTES = (
    "日本陸軍の実数の編制表(人員・装備品で書く)。1941〜42年・1944年。根拠は docs/research/equipment-jp.md。甲・乙の違い、1944年の定数、本部の人員などは "
    "TODO(要裏取り)。作り直しは tools/packs/build_jp.py"
)
# 段列(docs/research/organic-recon-trains.md):日本の装備は駄馬か人で運べるように作られ、道のない所では駄馬を使う
# (TM-E 30-480『Handbook on Japanese Military Forces』)。連隊の行李の内訳(輓馬と駄馬の数)は TODO(要裏取り:戦史叢書、rikukaigun.org の丙編制の表)
for _t in ["jp-inf-regt-1941", "jp-inf-bn-1941", "jp-inf-regt-1944"]:
    P.support(_t, trains="porter")


# ---- 師団直轄の工兵大隊・捜索(騎兵)部隊(ユーザー判断 2026-12。全作戦の師団に置く tools/scenarios/divisional_troops.py)。
# 人員・装備の多くは仮置きで TODO(要裏取り)。根拠と出典の候補は docs/research/divisional-troops.md

toe("jp-eng-regt-1941", "工兵連隊(日1941)", "engineer_battalion", [
    el("連隊本部", 1, 60, [("jp-type38", 50)], "連隊本部"),
    el("工兵中隊", 3, 200, [("jp-type38", 180), ("jp-type96-lmg", 6)], "連隊"),
    el("材料中隊", 1, 150, [("jp-type38", 120), ("jp-truck", 15)], "連隊"),
], echelon="regiment")
toe("jp-eng-bn-1944", "工兵隊(大隊・日1944)", "engineer_battalion", [
    el("本部", 1, 40, [("jp-type99", 30)], "本部"),
    el("工兵中隊", 3, 150, [("jp-type99", 140), ("jp-type99-lmg", 4)], "大隊"),
])
toe("jp-recon-regt-1941", "捜索連隊(日1941)", "recon_squadron", [
    el("連隊本部", 1, 50, [("jp-type38", 40)], "連隊本部"),
    {**el("乗馬中隊", 1, 150, [("jp-type38", 140), ("jp-type96-lmg", 6)], "連隊"), "recon": "horse"},
    el("装甲車中隊", 1, 80, [("jp-type38", 40), ("jp-hago", 7)], "連隊"),
    {**el("自動車化歩兵中隊", 1, 150, [("jp-type38", 130), ("jp-type96-lmg", 6), ("jp-truck", 10)], "連隊"), "recon": "motor"},
], echelon="regiment")

# 1944年の師団の捜索隊(ユーザー判断 2026-12-10:列強の師団にはみな置く。1944年には捜索連隊を廃した師団が多いが、推測で小さな捜索隊を置く。TODO(要裏取り))
toe("jp-recon-1944", "捜索隊(日1944)", "recon_squadron", [
    el("本部", 1, 30, [("jp-type99", 25)], "本部"),
    {**el("乗馬中隊", 1, 130, [("jp-type99", 120), ("jp-type99-lmg", 6)], "隊"), "recon": "horse"},
    el("徒歩中隊", 1, 150, [("jp-type99", 135), ("jp-type99-lmg", 6), ("jp-knee-mortar", 3)], "隊"),
])
# 歩兵連隊の中の作業(工兵)小隊・乗馬小隊(ユーザー判断 2026-12-10:推測。乗馬小隊は連隊本部に数えていたとみなして分け、作業小隊は足す。TODO(要裏取り):TM-E 30-480)
for _t, _r in [("jp-inf-regt-1941", "jp-type38"), ("jp-inf-regt-1944", "jp-type99")]:
    P.organic(_t, "作業小隊(工兵)", 1, 40, [(_r, 36)], "連隊本部", engineer=True)
    P.organic(_t, "乗馬小隊", 1, 30, [(_r, 28)], "連隊本部", recon="horse", carve="連隊本部")

# 師団の対空砲兵(ユーザー判断 2026-12-10:推測で置く。docs/research/divisional-troops.md の対空。門数・人員は TODO(要裏取り))
# 日:師団の野戦機関砲隊(推測。師団によって配属の野戦高射砲隊・機関砲中隊。2個中隊 × 4門とみなす)
for _tid, _y, _r in [("jp-aa-1941", "1941〜42", "jp-type38"), ("jp-aa-1944", "1943〜45", "jp-type99")]:
    toe(_tid, f"野戦機関砲隊(日{_y})", "aa_battalion", [
        el("本部", 1, 30, [(_r, 20)], "本部"),
        el("機関砲中隊", 2, 70, [(_r, 40), ("jp-type98-20", 4), ("jp-truck", 4)], "中隊"),
    ], echelon="company")

# 野戦の重高射砲(ユーザー判断 2026-12-10:推測。対空の力は1門 1.0、地上の目標・戦車にも撃てる。貫通力・門数・人員は TODO(要裏取り)。docs/research/divisional-troops.md の2.2)
toe("jp-field-aa-bn-1941", "野戦高射砲大隊(日1939〜45)", "aa_battalion", [
    el("本部", 1, 40, [("jp-type38", 26)], "本部"),
    el("高射砲中隊", 3, 110, [("jp-type38", 55), ("jp-type88-75", 4)] + ([("jp-truck", 7)] if "jp-truck" else []), "中隊"),
], echelon="battalion")

# 海軍の陸戦隊(根拠地隊・特別陸戦隊の陸上部隊)の連隊規模:1944年の歩兵連隊の写しに特技の海兵(水ぎわ)。沖縄の大田少将の沖縄方面根拠地隊など。
# 実際は艦艇の乗員・設営隊を集めた部隊で、火器は陸軍より乏しかった。人員・火器の内訳は TODO(要裏取り):
# 出典候補は『戦史叢書 沖縄方面海軍作戦』、Rottman『Japanese Special Naval Landing Forces』
P.T["jp-snlf-regt-1944"] = {**copy.deepcopy(P.T["jp-inf-regt-1944"]), "name": "陸戦隊(連隊規模・日本海軍1944)", "specialties": ["marine"]}

P.write(W_NOTES, T_NOTES)
