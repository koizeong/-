#!/usr/bin/env python3
"""
マーケット・ガーデン作戦 1944年9月17〜20日 のシナリオファイル(4人用・大地図 v0・概略図)を作る。

    python3 tools/scenarios/build_market_garden_1944_09_17.py

出力: data/scenarios/market-garden-1944-09-17.json

ユーザー判断(2026-11):バルジの戦い 北部と同じくらいの規模の4人用の大地図を、ほかの題材でも作る。
アイントホーフェンの南からアルンヘムまでの回廊(48×69km)。米第101・第82空挺師団と英第1空挺師団が17日の昼から降り
(空挺の部隊は地図の外で待ち、司令部コマンドの空挺降下で降りる地点を選ぶ)、英第30軍団が南から回廊を北上する。
独軍は南の戦闘団ヴァルターと第59歩兵師団、ライヒスヴァルトのフェルト軍団、ナイメーヘンの第10SS、アルンヘムの第9SS で迎える。

根拠と残りの裏取りは docs/research/market-garden-1944-09.md(ナイメーヘンの周りの座標は docs/research/nijmegen-1944-09.md で確かめたもの)。
ほかの町の位置は記憶の緯度経度の概略、川・運河・森の広がりも概略(TODO(要裏取り):出典候補 MacDonald『The Siegfried Line Campaign』第5〜8章、
Ryan『A Bridge Too Far』、Kershaw『It Never Snows in September』、Middlebrook『Arnhem 1944』、pegasusarchive.org)。
"""

import sys
from collections import OrderedDict as L
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bigmap import Days, count, depot, hold, loss_ratio, reinforcement, side_victory, write_scenario  # noqa: E402
from common import PACKS, Sketch, objective, unit  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/market-garden-1944-09-17.json"

# 48km × 69km(250m のセル 192 × 276)。南北に長い回廊
S = Sketch(origin=(51.700, 5.700), cols=192, rows=276)

PLACES = L(
    [
        ("aalst", ("アールスト(回廊の南の入口)", 51.400, 5.475)),
        ("eindhoven", ("アイントホーフェン", 51.441, 5.478)),
        ("son", ("ソン(ウィルヘルミナ運河の橋)", 51.513, 5.494)),
        ("best", ("ベスト(運河の橋)", 51.508, 5.390)),
        ("st_oedenrode", ("シント・ウーデンローデ", 51.565, 5.460)),
        ("veghel", ("フェーヘル(運河と川の橋)", 51.617, 5.549)),
        ("uden", ("ユーデン", 51.660, 5.618)),
        ("grave", ("グラーヴェ(マース川の橋)", 51.766, 5.737)),
        ("heumen", ("ヘウメン(運河の閘門の橋)", 51.770, 5.830)),
        ("mook", ("モーク", 51.750, 5.883)),
        ("groesbeek", ("フルースベーク(高地)", 51.783, 5.933)),
        ("wyler", ("ワイラー", 51.806, 5.966)),
        ("berg_en_dal", ("ベルフ・エン・ダル", 51.818, 5.920)),
        ("nijmegen", ("ナイメーヘン", 51.8475, 5.8625)),
        ("nijmegen_bridge", ("ナイメーヘンの道路橋", 51.8511, 5.8717)),
        ("lent", ("レント", 51.862, 5.866)),
        ("elst", ("エルスト", 51.919, 5.848)),
        ("arnhem_bridge", ("アルンヘムの道路橋", 51.977, 5.911)),
        ("arnhem", ("アルンヘム", 51.985, 5.902)),
        ("oosterbeek", ("オーステルベーク", 51.989, 5.835)),
        ("wolfheze", ("ヴォルフヘーゼ(降下地帯の近く)", 51.995, 5.792)),
        ("kranenburg", ("クラーネンブルク(独)", 51.790, 6.010)),
    ]
)
P = {k: S.at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("T", "town")
S.terrain("F", "forest")
S.terrain("H", "hill")
S.terrain("R", "large_river")
S.terrain("~", "river")

# 森(概略。TODO(要裏取り):広がり)
S.rect(S.xy(51.730, 5.970), S.xy(51.800, 6.050), "F")  # ライヒスヴァルト
S.rect(S.xy(51.740, 5.890), S.xy(51.760, 5.930), "F")  # シント・ヤンスベルフ
S.rect(S.xy(51.985, 5.760), S.xy(52.010, 5.900), "F")  # アルンヘム・オーステルベークの北の森とヒース
S.rect(S.xy(51.490, 5.455), S.xy(51.512, 5.500), "F")  # ソンの森
# フルースベークの高地(標高75〜90m。nijmegen-1944-09.md)
S.rect(S.xy(51.775, 5.900), S.xy(51.830, 5.955), "H")

# 川と運河(概略)。大河・運河は渡れない(橋を通る)。橋は道路が渡る所にできる
# ネーデル・ライン(下ライン川):アルンヘムの南
S.line([S.xy(51.955, 6.050), S.xy(51.975, 5.930), S.xy(51.972, 5.880), S.xy(51.978, 5.820), S.xy(51.968, 5.720), S.xy(51.960, 5.350)], "R")
# ワール川:ナイメーヘンの北
S.line([S.xy(51.865, 6.050), S.xy(51.870, 5.960), S.xy(51.855, 5.880), S.xy(51.858, 5.800), S.xy(51.885, 5.650), S.xy(51.860, 5.350)], "R")
# マース川:モークからグラーヴェを通って西へ
S.line([S.xy(51.720, 5.890), S.xy(51.755, 5.875), S.xy(51.772, 5.800), S.xy(51.768, 5.740), S.xy(51.790, 5.650), S.xy(51.810, 5.550), S.xy(51.800, 5.350)], "R")
# マース=ワール運河:ヘウメンからワール川へ(13.5km)
S.line([S.xy(51.770, 5.830), S.xy(51.800, 5.820), S.xy(51.830, 5.812), S.xy(51.857, 5.808)], "R")
# ウィルヘルミナ運河:ベスト〜ソン(東西)
S.line([S.xy(51.500, 5.350), S.xy(51.508, 5.390), S.xy(51.513, 5.494), S.xy(51.505, 5.560), S.xy(51.470, 5.640)], "R")
# ザイド・ウィレムスファールト運河:フェーヘル(南東〜北西)
S.line([S.xy(51.560, 5.650), S.xy(51.600, 5.580), S.xy(51.617, 5.549), S.xy(51.660, 5.470), S.xy(51.700, 5.400)], "R")
# アー川(フェーヘル)とドメル川(シント・ウーデンローデ)は渡れる川
S.line([S.xy(51.580, 5.600), S.xy(51.617, 5.560), S.xy(51.650, 5.520)], "~")
S.line([S.xy(51.520, 5.420), S.xy(51.565, 5.465), S.xy(51.600, 5.480)], "~")

big = ["eindhoven", "nijmegen", "arnhem"]
for k in P:
    if k in ("nijmegen_bridge", "arnhem_bridge", "groesbeek", "wolfheze"):
        continue
    S.mark(P[k], "T", 1 if k in big else 0)

S.fill_terrain(seed=1944091701, hill=0.0, forest=0.10, scale_m=2500, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "s_corridor": S.snap((P["aalst"][0], 0)),  # 回廊の南(英第30軍団・ネールペルトの橋頭堡から)
    "w_best": S.snap((0, P["best"][1])),  # ベストの西(独第59歩兵師団)
    "e_son": S.snap((S.width, P["son"][1] + 2000)),  # ソンの東(独第107装甲旅団)
    "e_reichswald": S.snap((S.width, P["kranenburg"][1])),  # ライヒスヴァルトの東(フェルト軍団)
    "ne_pannerden": S.snap((S.width, P["elst"][1] + 2000)),  # パンネルデンの渡しの方角(第10SS がワール川の北を回った)
    "n_arnhem": S.snap((P["arnhem"][0] + 3000, S.height)),  # アルンヘムの北(第9SS・独の増援)
    "w_tettau": S.snap((0, P["wolfheze"][1])),  # 西(フォン・テッタウ戦闘団)
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    # 回廊(地獄の街道):アールスト〜アイントホーフェン〜ソン〜シント・ウーデンローデ〜フェーヘル〜ユーデン〜グラーヴェ〜ナイメーヘン〜エルスト〜アルンヘム
    ("s_corridor", "aalst"), ("aalst", "eindhoven"), ("eindhoven", "son"), ("son", "st_oedenrode"), ("st_oedenrode", "veghel"),
    ("veghel", "uden"), ("uden", "grave"), ("grave", "nijmegen"), ("nijmegen", "nijmegen_bridge"), ("nijmegen_bridge", "lent"),
    ("lent", "elst"), ("elst", "arnhem_bridge"), ("arnhem_bridge", "arnhem"), ("arnhem", "oosterbeek"), ("oosterbeek", "wolfheze"),
    ("arnhem", "n_arnhem"), ("wolfheze", "w_tettau"),
    # 脇道
    ("eindhoven", "best"), ("best", "w_best"), ("best", "st_oedenrode"), ("son", "e_son"), ("grave", "heumen"), ("heumen", "mook"),
    ("heumen", "nijmegen"), ("mook", "groesbeek"), ("groesbeek", "berg_en_dal"), ("berg_en_dal", "nijmegen"), ("groesbeek", "wyler"),
    ("wyler", "kranenburg"), ("kranenburg", "e_reichswald"), ("berg_en_dal", "wyler"), ("elst", "ne_pannerden"), ("lent", "ne_pannerden"),
]:
    S.road(a, b)

# 時間:17日 13:00(第1次の降下)〜20日 19:00。1日目の昼は 19:00 まで(6ターン)、夜は12時間を1ターン、2日目からの昼は 07:00〜19:00(12ターン)
D = Days("1944-09-17", 13, 7, 19, 4)


def near(k, dx=0, dy=0):
    return S.offset(P[k], dx, dy)


def airborne(uid, toe, turn, name, **extra):
    a = L([("id", uid), ("side", "al"), ("toe", toe), ("availableFromTurn", turn), ("name", name)])
    a.update(extra)
    return a


# 空挺部隊:地図の外で待ち、司令部コマンド「空挺降下」で選んだ地点へ降りる。第2次の輸送は18日、霧で遅れて昼過ぎ(TODO(要裏取り))
AIRBORNE = [
    # ---- 米第101空挺師団:アイントホーフェン〜フェーヘル ----
    airborne("al-101-501", "airborne_regiment", 1, "第501落下傘歩兵連隊", training="elite"),
    airborne("al-101-502", "airborne_regiment", 1, "第502落下傘歩兵連隊", training="elite"),
    airborne("al-101-506", "airborne_regiment", 1, "第506落下傘歩兵連隊", training="elite"),
    airborne("al-101-327", "glider_infantry_regiment", D.turn(2, 14), "第327グライダー歩兵連隊", training="veteran"),
    airborne("al-101-arty", "artillery_battalion", D.turn(2, 14), "第101空挺師団砲兵"),
    # 第101空挺師団のグライダー野砲兵(第321・第907)は 19日のグライダーで着いた(docs/research/oob-audit-2026-12.md の B。確かさ中。
    # 着いた時刻・数は TODO(要裏取り):Rapport & Northwood『Rendezvous with Destiny』)
    airborne("al-101-gfab", "artillery_battalion", D.turn(3, 14), "第101空挺師団 グライダー野砲兵"),
    # ---- 米第82空挺師団:グラーヴェ〜ナイメーヘン〜フルースベーク ----
    airborne("al-82-504", "airborne_regiment", 1, "第504落下傘歩兵連隊", training="elite"),
    airborne("al-82-505", "airborne_regiment", 1, "第505落下傘歩兵連隊", training="elite"),
    airborne("al-82-508", "airborne_regiment", 1, "第508落下傘歩兵連隊", training="elite"),
    airborne("al-82-376", "artillery_battalion", 1, "第376落下傘野砲大隊"),
    airborne("al-82-arty", "artillery_group", D.turn(2, 14), "第82空挺師団砲兵"),
    airborne("al-82-80aaat", "antitank_battalion", D.turn(2, 14), "第80空挺対空・対戦車大隊"),
    # ---- 英第1空挺師団:アルンヘム。第1落下傘旅団(3個大隊)・第1空輸旅団は17日、第4落下傘旅団は18日 ----
    airborne("al-1ab-1bn", "airborne_battalion", 1, "第1落下傘大隊", training="elite"),
    airborne("al-1ab-2bn", "airborne_battalion", 1, "第2落下傘大隊(フロスト)", training="elite"),
    airborne("al-1ab-3bn", "airborne_battalion", 1, "第3落下傘大隊", training="elite"),
    airborne("al-1ab-1alb", "glider_infantry_regiment", 1, "第1空輸旅団", training="veteran"),
    airborne("al-1ab-recon", "recon_squadron", 1, "第1空挺偵察中隊", training="elite"),
    airborne("al-1ab-arty", "artillery_battalion", 1, "第1空輸軽砲兵連隊"),
    airborne("al-1ab-4pb", "airborne_regiment", D.turn(2, 15), "第4落下傘旅団", training="elite"),
]

units = [
    # ======== 独軍 ========
    # ---- 南:戦闘団ヴァルター(ネールペルトの橋頭堡の前。第6降下猟兵連隊ほか)とアイントホーフェンの守備隊 ----
    unit("de-walther-6fj", "de", "infantry_regiment", near("aalst", -1500, -800), 180, training="veteran", name="第6降下猟兵連隊(フォン・デア・ハイテ)"),
    unit("de-walther-hoffmann", "de", "infantry_regiment", near("aalst", 1500, -500), 180, training="green", strength=0.7, name="ホフマン降下猟兵大隊ほか"),
    unit("de-walther-559jg", "de", "tank_destroyer_battalion", near("aalst", 0, 1000), 180, strength=0.5, name="第559戦車駆逐大隊の一部"),
    unit("de-eindhoven", "de", "infantry_battalion", P["eindhoven"], 180, training="green", strength=0.6, name="アイントホーフェンの守備隊"),
    unit("de-south-arty", "de", "artillery_battalion", near("aalst", 0, 4000), 180, name="戦闘団ヴァルターの砲兵"),
    # ---- ライヒスヴァルト:フェルト軍団(第406師団=補充・訓練部隊の寄せ集め)。18日の朝からフルースベークへ攻めた ----
    unit("de-406-a", "de", "infantry_regiment", near("kranenburg", 0, -1500), 270, training="green", strength=0.7, name="第406師団の戦闘団(北)"),
    unit("de-406-b", "de", "infantry_regiment", near("kranenburg", -1500, -6000), 270, training="green", strength=0.7, name="第406師団の戦闘団(南)"),
    unit("de-feldt-arty", "de", "artillery_battalion", near("kranenburg", 2500, -3000), 270, name="フェルト軍団の砲兵"),
    # ---- ナイメーヘン:戦闘団ヘンケ(約750名)が道路橋とフンネル公園 ----
    unit("de-henke", "de", "infantry_battalion", near("nijmegen_bridge", 0, -300), 180, training="green", name="戦闘団ヘンケ"),
    unit("de-nijmegen-flak", "de", "antitank_battalion", near("nijmegen", -800, 300), 180, strength=0.6, name="ナイメーヘンの高射砲"),
    # ---- アルンヘム:第9SS ホーエンシュタウフェン(ノルマンディーの後で消耗)・SS 訓練大隊クラフト・戦闘団フォン・テッタウ ----
    unit("de-9ss-grabner", "de", "recon_squadron", near("arnhem", 2500, 2500), 180, training="veteran", name="第9SS偵察大隊(グレーブナー)"),
    unit("de-9ss-spindler", "de", "panzergrenadier_regiment", near("arnhem", 1500, 3500), 225, training="veteran", strength=0.6, name="戦闘団シュピンドラー"),
    unit("de-9ss-allworden", "de", "antitank_battalion", near("arnhem", -1500, 3000), 225, training="veteran", name="戦闘団フォン・アルヴェルデン(第9SS戦車駆逐大隊)"),
    unit("de-9ss-arty", "de", "artillery_battalion", near("arnhem", 4000, 3500), 225, name="第9SS砲兵連隊"),
    unit("de-krafft", "de", "infantry_battalion", near("wolfheze", 1000, 500), 225, training="regular", name="SS 訓練大隊クラフト"),
    unit("de-tettau-a", "de", "infantry_regiment", near("wolfheze", -8000, -1000), 90, training="green", strength=0.7, name="戦闘団フォン・テッタウ(北)"),
    unit("de-tettau-b", "de", "infantry_regiment", near("wolfheze", -9000, -1500), 90, training="green", strength=0.7, name="戦闘団フォン・テッタウ(南)"),
    unit("de-arnhem-flak", "de", "antitank_battalion", near("arnhem_bridge", 300, 500), 180, strength=0.6, name="アルンヘムの高射砲"),
    # ======== 連合軍:英第30軍団の先頭。17日 14:35 にネールペルトの橋頭堡から攻め始め、夕方ファルケンスワールト(地図の南の外)。
    # 始めに盤上に部隊がないと「全滅で決着」で終わるので、先頭の戦闘群を始めから地図の南の端に置く(史実より数km前。仮置き) ========
    unit("al-xxx-irish", "al", "armored_task_force", S.offset(EDGES["s_corridor"], 0, 800), 0, "column", training="veteran", name="アイリッシュ・ガーズ戦闘群"),
    unit("al-xxx-hcr", "al", "recon_squadron", S.offset(EDGES["s_corridor"], -1500, 600), 0, "column", training="veteran", name="近衛騎兵連隊(偵察)"),
    unit("al-xxx-gdsarty", "al", "artillery_group", S.offset(EDGES["s_corridor"], 0, 300), 0, "column", name="近衛機甲師団砲兵"),
]

reinforcements = [
    # ---- 英第30軍団(近衛機甲師団。戦車と歩兵を組んだ大隊の戦闘群)。17日 14:35 にネールペルトの橋頭堡から攻め始め、夕方ファルケンスワールト、
    # 18日の夕方アイントホーフェン、19日の朝グラーヴェ、19日の昼ナイメーヘン(TODO(要裏取り):時刻) ----
    reinforcement("al-xxx-grenadier", "al", "armored_task_force", EDGES["s_corridor"], 0, D.turn(2, 8), "グレナディア・ガーズ戦闘群", training="veteran"),
    reinforcement("al-xxx-coldstream", "al", "armored_task_force", EDGES["s_corridor"], 0, D.turn(2, 9), "コールドストリーム・ガーズ戦闘群", training="veteran"),
    reinforcement("al-xxx-welsh", "al", "armored_task_force", EDGES["s_corridor"], 0, D.turn(2, 10), "ウェルシュ・ガーズ戦闘群", training="veteran"),
    reinforcement("al-xxx-arty", "al", "artillery_group", EDGES["s_corridor"], 0, D.turn(2, 11), "第30軍団砲兵"),
    # 第43ウェセックス師団:回廊が混んで遅れた(着いた時刻は TODO(要裏取り)。19・20日に置いた)
    reinforcement("al-43-129", "al", "infantry_regiment", EDGES["s_corridor"], 0, D.turn(3, 10), "第129旅団", training="veteran"),
    reinforcement("al-43-214", "al", "infantry_regiment", EDGES["s_corridor"], 0, D.turn(3, 12), "第214旅団", training="veteran"),
    reinforcement("al-43-130", "al", "infantry_regiment", EDGES["s_corridor"], 0, D.turn(4, 8), "第130旅団", training="veteran"),
    # ---- 独の増援 ----
    # 第59歩兵師団:17日はベストの近くにいて、すぐ空挺部隊に向けられた(連隊が着いた時刻は TODO(要裏取り)。18日に置いた)
    reinforcement("de-59-1034", "de", "infantry_regiment", EDGES["w_best"], 90, D.turn(2, 7), "第1034擲弾兵連隊", training="regular", strength=0.7),
    reinforcement("de-59-1035", "de", "infantry_regiment", EDGES["w_best"], 90, D.turn(2, 10), "第1035擲弾兵連隊", training="regular", strength=0.7),
    reinforcement("de-59-1036", "de", "infantry_regiment", EDGES["w_best"], 90, D.turn(3, 8), "第1036擲弾兵連隊", training="regular", strength=0.7),
    # 第107装甲旅団:19日からソンを東から突いた(TODO(要裏取り):時刻)
    reinforcement("de-107pz", "de", "panzer_regiment", EDGES["e_son"], 270, D.turn(3, 9), "第107装甲旅団", training="regular", strength=0.6),
    reinforcement("de-107pzg", "de", "panzergrenadier_regiment", EDGES["e_son"], 270, D.turn(3, 10), "第107装甲旅団の擲弾兵", training="regular", strength=0.6),
    # 第10SS フルンツベルク:パンネルデンの渡しでライン川を渡り、ワール川の北からナイメーヘンへ(18日から)
    reinforcement("de-10ss-euling", "de", "panzergrenadier_regiment", EDGES["ne_pannerden"], 240, D.turn(2, 9), "戦闘団ラインホルト(オイリング大隊ほか)", training="veteran", strength=0.6),
    reinforcement("de-10ss-21", "de", "panzergrenadier_regiment", EDGES["ne_pannerden"], 240, D.turn(2, 13), "第21SS装甲擲弾兵連隊", training="veteran", strength=0.6),
    reinforcement("de-10ss-pz", "de", "tank_battalion", EDGES["ne_pannerden"], 240, D.turn(3, 8), "第10SS戦車連隊の残り", training="veteran", strength=0.5),
    reinforcement("de-10ss-arty", "de", "artillery_battalion", EDGES["ne_pannerden"], 240, D.turn(2, 15), "第10SS砲兵連隊"),
    # アルンヘム:第280突撃砲旅団・戦闘団ブリンクマンほか(18日から)
    reinforcement("de-280stug", "de", "assault_gun_battalion", EDGES["n_arnhem"], 180, D.turn(2, 9), "第280突撃砲旅団", training="regular"),
    reinforcement("de-9ss-harder", "de", "infantry_regiment", EDGES["n_arnhem"], 180, D.turn(2, 12), "戦闘団ハルダーほか(寄せ集め)", training="green", strength=0.7),
    # フェルト軍団の増援(第2降下猟兵軍団の部隊。TODO(要裏取り))
    reinforcement("de-feldt-fj", "de", "infantry_regiment", EDGES["e_reichswald"], 270, D.turn(3, 8), "第2降下猟兵軍団の補充連隊", training="green", strength=0.7),
]

objectives = [
    objective("eindhoven", "アイントホーフェン", P["eindhoven"], 1, "de", 700),
    objective("son", "ソンの橋", P["son"], 1, "de"),
    objective("veghel", "フェーヘルの橋", P["veghel"], 1, "de"),
    objective("grave", "グラーヴェの橋", P["grave"], 2, "de"),
    objective("heumen", "ヘウメンの橋", P["heumen"], 1, "de"),
    objective("groesbeek", "フルースベークの高地", P["groesbeek"], 1, None, 1000),
    objective("nijmegen_bridge", "ナイメーヘンの道路橋", P["nijmegen_bridge"], 3, "de", 600),
    objective("arnhem_bridge", "アルンヘムの道路橋", P["arnhem_bridge"], 3, "de", 600),
]
victory = L(
    [
        (
            "al",
            side_victory(
                [hold("arnhem_bridge", 3), hold("nijmegen_bridge", 3), hold("grave", 2), hold("son", 1), hold("veghel", 1), hold("eindhoven", 1), hold("heumen", 1), hold("groesbeek", 1)],
                (11, ["hold:arnhem_bridge", "hold:nijmegen_bridge"]),
                (6, ["hold:nijmegen_bridge"]),
                urgency=1.0,
            ),
        ),
        (
            "de",
            side_victory(
                [hold("arnhem_bridge", 3), hold("nijmegen_bridge", 3), hold("grave", 1), hold("son", 1), hold("veghel", 1), hold("eindhoven", 1), loss_ratio(2)],
                (8, ["hold:arnhem_bridge", "hold:nijmegen_bridge"]),
                (7, ["hold:arnhem_bridge"]),
            ),
        ),
    ]
)

COMMANDS = [
    ("al-101", "al", "米第101空挺師団(アイントホーフェン〜フェーヘル)", ["al-101ab"]),
    ("al-82", "al", "米第82空挺師団(グラーヴェ〜ナイメーヘン〜フルースベーク)", ["al-82ab"]),
    ("al-1ab", "al", "英第1空挺師団(アルンヘム)", ["al-1ab"]),
    ("al-xxx", "al", "英第30軍団(回廊)", ["al-xxx"]),
    ("de-south", "de", "南:戦闘団ヴァルター・第59歩兵師団・第107装甲旅団", ["de-walther", "de-59id", "de-107pzb"]),
    ("de-feldt", "de", "フェルト軍団(ライヒスヴァルト〜フルースベーク)", ["de-feldt"]),
    ("de-10ss", "de", "第10SS とナイメーヘンの守備隊", ["de-10ss", "de-nijmegen"]),
    ("de-9ss", "de", "第9SS・クラフト・フォン・テッタウ(アルンヘム)", ["de-9ss", "de-arnhem"]),
]

FORMATIONS = [
    ("al-1abcorps", "第1空挺軍団", "al", None, []),
    ("al-101ab", "米第101空挺師団", "al", "al-1abcorps", ["al-101-501", "al-101-502", "al-101-506", "al-101-327", "al-101-arty", "al-101-gfab"]),
    ("al-82ab", "米第82空挺師団", "al", "al-1abcorps", ["al-82-504", "al-82-505", "al-82-508", "al-82-376", "al-82-arty", "al-82-80aaat"]),
    ("al-1ab", "英第1空挺師団", "al", "al-1abcorps", ["al-1ab-1bn", "al-1ab-2bn", "al-1ab-3bn", "al-1ab-1alb", "al-1ab-recon", "al-1ab-arty", "al-1ab-4pb"]),
    ("al-xxx", "英第30軍団", "al", None, ["al-xxx-irish", "al-xxx-grenadier", "al-xxx-coldstream", "al-xxx-welsh", "al-xxx-hcr", "al-xxx-gdsarty", "al-xxx-arty", "al-43-129", "al-43-214", "al-43-130"]),
    ("de-b", "B軍集団", "de", None, []),
    ("de-walther", "戦闘団ヴァルター", "de", "de-b", ["de-walther-6fj", "de-walther-hoffmann", "de-walther-559jg", "de-eindhoven", "de-south-arty"]),
    ("de-59id", "第59歩兵師団", "de", "de-b", ["de-59-1034", "de-59-1035", "de-59-1036"]),
    ("de-107pzb", "第107装甲旅団", "de", "de-b", ["de-107pz", "de-107pzg"]),
    ("de-feldt", "フェルト軍団", "de", "de-b", ["de-406-a", "de-406-b", "de-feldt-arty", "de-feldt-fj"]),
    ("de-iiss", "第2SS装甲軍団", "de", "de-b", []),
    ("de-10ss", "第10SS装甲師団", "de", "de-iiss", ["de-10ss-euling", "de-10ss-21", "de-10ss-pz", "de-10ss-arty"]),
    ("de-nijmegen", "ナイメーヘンの守備隊", "de", "de-b", ["de-henke", "de-nijmegen-flak"]),
    ("de-9ss", "第9SS装甲師団", "de", "de-iiss", ["de-9ss-grabner", "de-9ss-spindler", "de-9ss-allworden", "de-9ss-arty", "de-9ss-harder", "de-280stug"]),
    ("de-arnhem", "アルンヘムの部隊", "de", "de-b", ["de-krafft", "de-tettau-a", "de-tettau-b", "de-arnhem-flak"]),
]

write_scenario(
    OUT,
    sid="market-garden-1944-09-17",
    name="マーケット・ガーデン作戦 1944年9月17〜20日(4人用・大地図 v0・概略図)",
    description=(
        "オランダ。米第101・第82空挺師団と英第1空挺師団がアイントホーフェンからアルンヘムまでの橋を取りに降り、英第30軍団が回廊を北上する。"
        "独軍は南の戦闘団ヴァルター・第59歩兵師団、ライヒスヴァルトのフェルト軍団、ナイメーヘンの第10SS、アルンヘムの第9SSで迎える。"
        "48×69kmの回廊に両軍あわせて約60の連隊・大隊。空挺部隊は降りる地点を選べる。両軍とも4つの指揮区分に分けてあり、4人までで遊べる。"
        "史実では回廊はナイメーヘンの橋(20日)までつながったが、アルンヘムの橋は21日の朝に落ち、作戦は届かなかった。"
    ),
    notes=(
        "4人用・大地図 v0(ユーザー判断)。ナイメーヘンの周りのほかは町の位置が概略、川・運河・森も概略。部隊の位置・戦力・着いた時刻の多くは TODO(要裏取り)。"
        "汎用編成・勝利条件・指揮ポイント・補給量は仮置き。根拠は docs/research/market-garden-1944-09.md。作り直しは tools/scenarios/build_market_garden_1944_09_17.py。"
    ),
    packs=PACKS,
    sides=[("al", "連合軍", "uk"), ("de", "ドイツ軍", "de")],
    days=D,
    sketch=S,
    objectives=objectives,
    victory=victory,
    command_points=L([("al", 24), ("de", 24)]),
    # 17日は晴れ、18・19日は霧と雲で第2・第3次の輸送が遅れた(TODO(要裏取り))
    weather=L([("initial", "clear"), ("changeChancePerHour", 0.06), ("minHoursBetweenChanges", 4), ("improveChance", 0.4), ("allowed", ["clear", "overcast", "fog"])]),
    units=units,
    reinforcements=reinforcements,
    depots=[
        depot("al-corridor", "al", "s_corridor", 1500, 600),
        depot("de-best", "de", "w_best", 500, 120),
        depot("de-reichswald", "de", "e_reichswald", 500, 120),
        depot("de-pannerden", "de", "ne_pannerden", 400, 120),
        depot("de-arnhem", "de", "n_arnhem", 700, 200),
        depot("de-tettau", "de", "w_tettau", 300, 60),
    ],
    formation_spec=FORMATIONS,
    commands=COMMANDS,
    outcome=("al", "limited", "回廊はアイントホーフェン(18日)・グラーヴェ・ナイメーヘンの道路橋(20日の夕方、第504連隊のワール川の渡河と近衛機甲師団で)までつながった。アルンヘムの橋の北のたもとはフロストの第2大隊が持ちこたえたが、21日の朝に落ちた。"),
    # 連合軍の空輸(補給の投下。回数・量は nijmegen-1944-09-17 と同じ仮置き)。航空戦力を持つのが連合軍だけなので、降下地点の制空権は連合軍
    air=L([("al", L([("airlift", L([("sortiesPerDay", 2), ("ammoT", 40), ("fuelT", 5)]))]))]),
    extra_rules={"airborne": AIRBORNE},
)
if __name__ == "__main__":
    print(f"wrote {OUT.relative_to(ROOT)}(規定 {D.max_turns} ターン、部隊 連合 {count(units, reinforcements, 'al') + len(AIRBORNE)}・独 {count(units, reinforcements, 'de')})")
