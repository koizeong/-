#!/usr/bin/env python3
"""
サボ島沖夜戦(エスペランス岬沖海戦)1942年10月11〜12日 のシナリオファイル(2人用 v0・概略図)を作る。

    python3 tools/scenarios/build_cape_esperance_1942_10_11.py

出力: data/scenarios/cape-esperance-1942-10-11.json

ユーザー判断(2026-12):2人用の作戦を足す。各陣営2つの指揮区分。

五藤少将の第六戦隊(青葉・古鷹・衣笠と駆逐艦 吹雪・初雪)は、ヘンダーソン飛行場を艦砲射撃するためにスロットを下り、
城島少将の増援部隊(水上機母艦 日進・千歳と駆逐艦6隻。兵員と重火器を運ぶ)と同じ夜にガダルカナル島へ来た。
スコット少将の第64任務部隊(重巡 サンフランシスコ・ソルトレイクシティ、軽巡 ボイシ・ヘレナ、駆逐艦5隻)はサボ島の西で待ち受け、
23:25 にヘレナの SG 電探が方位 315 度・27,700ヤードに五藤の部隊を捉えた。スコットは反転(23:32〜35 ごろ、針路 230 度)の途中で
日本の T の頭を押さえる形になり、23:46 にヘレナが撃ち始めた。五藤は味方の増援部隊を撃っていると思って「我れ青葉」を送り続け、
致命傷を負った。古鷹と吹雪が沈み、青葉が大破した。米はダンカンを失い、ボイシ・ファーレンホルトが傷ついた。増援部隊は揚陸を済ませて引き揚げた。

地図はサボ島沖海戦の概略図(build_savo_1942_08_09.py)の海岸線を西へずらしたもの(1km のセルで 80km × 60km)。
位置・針路は資料の要約からの概略。TODO(要裏取り):両軍の航跡図。出典候補は ibiblio の Combat Narrative「Battle of Cape Esperance」、
NHHC H-Gram 011、Morison 5巻、戦史叢書『南東方面海軍作戦(2)』。根拠は docs/research/cape-esperance-1942-10.md。
"""

import json
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from historical_commanders import apply as apply_historical_commanders  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/scenarios/cape-esperance-1942-10-11.json"
CELL = 1000
COLS, ROWS = 80, 60
KM = 1000

# サボ島沖海戦の概略の海岸線を (+14km, −6km) ずらした。戦いはサボ島の西からエスペランス岬の北で起きたので、西と北に海を広く取る
DX, DY = 14 * KM, -6 * KM
SAVO = (34 * KM + DX, 40.5 * KM + DY)
SAVO_R = 3.5 * KM
GUADALCANAL = [(x + DX, y + DY) for x, y in [(-14 * KM, 9 * KM), (0, 18 * KM), (13 * KM, 27.6 * KM), (59 * KM, 11 * KM), (80 * KM, 5 * KM)]]
FLORIDA = [(x + DX, y + DY) for x, y in [(50 * KM, 52 * KM), (60 * KM, 48 * KM), (72 * KM, 45 * KM), (80 * KM, 44 * KM)]]
CAPE_ESPERANCE = (13 * KM + DX, 27.6 * KM + DY)


def line_y(pts, x):
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if x0 <= x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return None


rows = []
for r in range(ROWS):
    y = (ROWS - 1 - r) * CELL + CELL / 2
    row = ""
    for c in range(COLS):
        x = c * CELL + CELL / 2
        g = line_y(GUADALCANAL, x)
        f = line_y(FLORIDA, x)
        land = math.hypot(x - SAVO[0], y - SAVO[1]) <= SAVO_R or (g is not None and y < g) or (f is not None and y > f)
        row += "." if land else "~"
    rows.append(row)


def polar(base, bearing_deg, dist_m):
    r = math.radians(bearing_deg)
    return (round(base[0] + math.sin(r) * dist_m), round(base[1] + math.cos(r) * dist_m))


def column(prefix, side, base, facing, ships, training=None, spacing=600, unready=False, patrol=None):
    out = []
    for k, (sid, toe, name) in enumerate(ships):
        p = polar(base, facing + 180, spacing * k) if k else base
        d = {"id": f"{prefix}-{sid}", "side": side, "toe": toe, "x": p[0], "y": p[1], "facing": facing, "name": name}
        if training:
            d["training"] = training
        if unready:
            d["unready"] = True
        if patrol and k == 0:
            d["patrol"] = [{"x": x, "y": y} for x, y in patrol]
        out.append(d)
    return out


# 23:20 の位置(概略)。第64任務部隊はサボ島の西を北東(050度)へ。前に駆逐艦3、重巡・軽巡の単縦陣、後ろに駆逐艦2
US_POS = (SAVO[0] - 10 * KM, SAVO[1] - 3 * KM)
US_COURSE = 50
US_VAN_POS = polar(US_POS, US_COURSE, 3000)
US_REAR_POS = polar(US_POS, US_COURSE + 180, 4200)
# 第六戦隊:ヘレナから方位 315 度・約 25km(27,700ヤード)を南東へ。速力は約 26〜30 ノット(TODO(要裏取り))
JP_POS = polar(US_POS, 315, 25000)
JP_COURSE = 120
# 増援部隊:タサファロンガの沖で揚陸を終えるところ。エスペランス岬を回って北西へ引き揚げる。TODO(要裏取り):揚陸の終わった時刻と位置
JOSHIMA_POS = (52 * KM, 14.5 * KM)  # タサファロンガの沖
JOSHIMA_COURSE = 300

LUNGA_PT = (59 * KM + DX - 4 * KM, 11 * KM + DY + 4 * KM)

# 艦級:青葉・衣笠はパックの「古鷹型・青葉型重巡」。米の駆逐艦(グリーブス・ベンソン級)はベンソン級。
# 日進・千歳(水上機母艦。輸送に使った)は輸送船で代えた。TODO(要裏取り):青葉型・水上機母艦の艦級
GOTO = [
    ("aoba", "jp-ca-furutaka", "青葉(旗艦)"),
    ("furutaka", "jp-ca-furutaka", "古鷹"),
    ("kinugasa", "jp-ca-furutaka", "衣笠"),
]
GOTO_SCREEN_S = [("fubuki", "jp-dd-fubuki", "吹雪")]
GOTO_SCREEN_P = [("hatsuyuki", "jp-dd-fubuki", "初雪")]
JOSHIMA_TENDERS = [("nisshin", "jp-ap-transport", "日進(水上機母艦。輸送船で代えた)"), ("chitose", "jp-ap-transport", "千歳(水上機母艦。輸送船で代えた)")]
# 増援部隊の駆逐艦は6隻。資料で名を確かめられたのは夏雲・叢雲だけ。ほかの4隻の名と艦型は TODO(要裏取り)(朝潮型・吹雪型・秋月型が候補。陽炎型・吹雪型で代えた)
JOSHIMA_DD = [
    ("natsugumo", "jp-dd-kagero", "夏雲(朝潮型を陽炎型で代えた)"),
    ("murakumo", "jp-dd-fubuki", "叢雲"),
    ("dd3", "jp-dd-kagero", "増援部隊の駆逐艦(艦名は要裏取り)"),
    ("dd4", "jp-dd-kagero", "増援部隊の駆逐艦(艦名は要裏取り)"),
    ("dd5", "jp-dd-fubuki", "増援部隊の駆逐艦(艦名は要裏取り)"),
    ("dd6", "jp-dd-fubuki", "増援部隊の駆逐艦(艦名は要裏取り)"),
]
US_CRU = [
    ("san-francisco", "us-ca-new-orleans", "サンフランシスコ(旗艦)"),
    ("boise", "us-cl-brooklyn", "ボイシ"),
    ("salt-lake-city", "us-ca-pensacola", "ソルトレイクシティ"),
    ("helena", "us-cl-brooklyn", "ヘレナ"),
]
US_VAN = [("farenholt", "us-dd-benson", "ファーレンホルト"), ("duncan", "us-dd-benson", "ダンカン"), ("laffey", "us-dd-benson", "ラフィー")]
US_REAR = [("buchanan", "us-dd-benson", "ブキャナン"), ("mccalla", "us-dd-benson", "マッカラ")]

# 五藤は米の艦隊がいるとは思わず、見えた艦を味方の増援部隊と思い込んでいた(「我れ青葉」)。警戒配備のまま砲撃の地点へ進み、
# 自分で敵を見つけてから戦闘配置につく(ルールパックの naval.battleStations)。哨戒の点はサボ島の南を回ってルンガ沖へ
GOTO_ROUTE = [polar(SAVO, 250, 9000), polar(SAVO, 160, 12000), LUNGA_PT]
units = (
    column("jp-cd6", "jp", JP_POS, JP_COURSE, GOTO, training="elite", spacing=800, unready=True, patrol=GOTO_ROUTE)
    + column("jp-cd6s", "jp", polar(JP_POS, JP_COURSE + 90, 1500), JP_COURSE, GOTO_SCREEN_S, training="elite", unready=True, patrol=GOTO_ROUTE)
    + column("jp-cd6p", "jp", polar(JP_POS, JP_COURSE - 90, 1500), JP_COURSE, GOTO_SCREEN_P, training="elite", unready=True, patrol=GOTO_ROUTE)
    # 増援部隊は1つの戦隊(駆逐艦が前、水上機母艦が後ろ)。分けると任務部隊になり、AI の基準の戦隊(駆逐艦)が母艦の届け先を知らない
    + column("jp-rg", "jp", JOSHIMA_POS, JOSHIMA_COURSE, JOSHIMA_DD[:3], training="veteran")
    + column("jp-rg", "jp", polar(JOSHIMA_POS, JOSHIMA_COURSE + 180, 1800), JOSHIMA_COURSE, JOSHIMA_TENDERS, spacing=900)
    + column("jp-rg", "jp", polar(JOSHIMA_POS, JOSHIMA_COURSE + 180, 3600), JOSHIMA_COURSE, JOSHIMA_DD[3:], training="veteran")
    + column("us-van", "us", US_VAN_POS, US_COURSE, US_VAN)
    + column("us-cru", "us", US_POS, US_COURSE, US_CRU, spacing=900)
    + column("us-rear", "us", US_REAR_POS, US_COURSE, US_REAR)
)
ids = lambda prefix: [u["id"] for u in units if u["id"].startswith(prefix + "-")]

# 艦砲射撃の地点(ルンガ岬の沖。ヘンダーソン飛行場)と、増援部隊の引き揚げの出口(北西の端)
LUNGA = LUNGA_PT
# 増援部隊はエスペランス岬の西を回って西へ抜ければ、引き揚げたとする(サボ島の西の米の艦隊と離れた道)
# 輸送船で代えた水上機母艦は 12 ノット(実際は 28〜29 ノット。TODO(要裏取り):千歳型・日進の艦級)なので、出口はエスペランス岬の北西に近く置いた
W_EXIT = (CAPE_ESPERANCE[0] - 12 * KM, CAPE_ESPERANCE[1] + 4 * KM)
scenario = {
    "id": "cape-esperance-1942-10-11",
    "name": "サボ島沖夜戦(エスペランス岬沖)1942年10月11日(2人用 v0・概略図)",
    "description": (
        "夜、五藤の重巡3隻はヘンダーソン飛行場を砲撃しに、城島の増援部隊は兵員と重火器を降ろしてガダルカナル島から引き揚げる。"
        "スコットの巡洋艦部隊は電探で待ち受ける。日本は飛行場の沖まで抜けるか、米の艦隊を叩けば勝ち、米はそれを止めて沈めれば勝ち。"
        "各陣営2つの指揮区分(日本:第六戦隊/増援部隊、米:巡洋艦/駆逐艦)で、1対1でも2人で1つの陣営を受け持っても遊べる。"
    ),
    "notes": (
        "2人用 v0(ユーザー判断 2026-12)。サボ島沖海戦の概略図の海岸線を西へずらした地図(1km のセルで 80km × 60km)。位置・針路は資料の要約からの概略。"
        "青葉型は古鷹型、日進・千歳は輸送船、増援部隊の駆逐艦は陽炎型・吹雪型で代えた(4隻の艦名は要裏取り)。"
        "勝利条件は仮置き。根拠は docs/research/cape-esperance-1942-10.md。作り直しは tools/scenarios/build_cape_esperance_1942_10_11.py。"
    ),
    "packs": {"rules": "ww1-korea", "branches": "ww1-korea", "weapons": ["ww1-korea-generic", "naval-generic", "pacific-ships-1942"], "toe": ["ww1-korea-generic", "naval-generic", "pacific-ships-1942"]},
    "sides": [{"id": "jp", "name": "日本軍", "nation": "jp"}, {"id": "us", "name": "アメリカ軍", "nation": "us"}],
    "time": {"turnSeconds": 1200, "stepSeconds": 60, "startHour": 23, "startDate": "1942-10-11"},
    "visibilityMultiplier": 1,
    "map": {
        "cellSizeM": CELL,
        "legend": {"~": "sea", ".": "plain"},
        "rows": rows,
        "places": [
            {"name": "サボ島", "x": SAVO[0], "y": SAVO[1]},
            {"name": "エスペランス岬", "x": CAPE_ESPERANCE[0] - 3 * KM, "y": CAPE_ESPERANCE[1] - 3 * KM},
            {"name": "ガダルカナル島", "x": 50 * KM, "y": 4 * KM},
        ],
    },
    "roads": {"nodes": {}, "edges": []},
    "rules": {
        # 23:00 から 01:00 まで(6ターン。史実の撃ち合いは30分ほどで終わった)
        "maxTurns": 6,
        "darkTurns": [{"from": 1, "to": 6}],
        "objectives": [
            {"id": "lunga", "name": "ルンガ岬の沖(ヘンダーソン飛行場の砲撃の地点)", "x": LUNGA[0], "y": LUNGA[1], "radiusM": 4000, "weight": 1, "initialHolder": "us"},
            {"id": "w-exit", "name": "エスペランス岬の北西(引き揚げの出口)", "x": W_EXIT[0], "y": W_EXIT[1], "radiusM": 7000, "weight": 1, "initialHolder": None},
        ],
        "victory": {
            "jp": {
                "urgency": 1,
                "conditions": [
                    # 第六戦隊の重巡が飛行場の沖へ着けば、砲撃できたとする
                    {"id": "bombard", "type": "exitShare", "objectives": ["lunga"], "side": "jp", "min": 0.15, "points": 4},
                    {"id": "nisshin", "type": "unitReach", "unit": "jp-rg-nisshin", "objective": "w-exit", "minStrength": 0.5, "points": 1},
                    {"id": "chitose", "type": "unitReach", "unit": "jp-rg-chitose", "objective": "w-exit", "minStrength": 0.5, "points": 1},
                    {"id": "us-loss", "type": "enemyLoss", "min": 0.25, "points": 3},
                ],
                "decisive": {"minPoints": 7},
                "limited": {"minPoints": 5},
            },
            "us": {
                "conditions": [
                    {"id": "deny", "type": "exitShare", "objectives": ["lunga"], "side": "jp", "max": 0.005, "points": 2},
                    {"id": "aoba", "type": "unitLoss", "unit": "jp-cd6-aoba", "minLoss": 0.5, "points": 1},
                    {"id": "furutaka", "type": "unitLoss", "unit": "jp-cd6-furutaka", "minLoss": 0.5, "points": 1},
                    {"id": "kinugasa", "type": "unitLoss", "unit": "jp-cd6-kinugasa", "minLoss": 0.5, "points": 1},
                    {"id": "jp-loss", "type": "enemyLoss", "min": 0.3, "points": 2},
                ],
                "decisive": {"minPoints": 7, "requires": ["deny"]},
                # 砲撃を止めて重巡を2隻沈める・大破させれば限定的(史実)
                "limited": {"minPoints": 4, "requires": ["deny"]},
            },
        },
        "commandPoints": {},
        "weather": {"initial": "overcast", "changeChancePerHour": 0, "minHoursBetweenChanges": 0, "improveChance": 0.5, "allowed": ["overcast"]},
        "air": {},
        "reinforcements": [],
        # AI の日本の戦隊は 00:20 からエスペランス岬の北西へ引き揚げる(史実の五藤の部隊・増援部隊は夜のうちにスロットを戻った)
        "withdrawBy": [{"side": "jp", "fromTurn": 5, "x": W_EXIT[0], "y": W_EXIT[1]}],
    },
    "units": units,
    "depots": [],
    "formations": {
        "jp-8f": {"name": "外南洋部隊(第八艦隊)", "side": "jp", "units": []},
        "jp-cd6f": {"name": "支援部隊(五藤。第六戦隊)", "side": "jp", "parent": "jp-8f", "units": []},
        "jp-cd6": {"name": "第六戦隊", "side": "jp", "parent": "jp-cd6f", "units": ids("jp-cd6")},
        "jp-cd6s": {"name": "警戒の駆逐艦(右舷)", "side": "jp", "parent": "jp-cd6f", "units": ids("jp-cd6s")},
        "jp-cd6p": {"name": "警戒の駆逐艦(左舷)", "side": "jp", "parent": "jp-cd6f", "units": ids("jp-cd6p")},
        "jp-rgf": {"name": "増援部隊(城島)", "side": "jp", "parent": "jp-8f", "units": []},
        "jp-rg": {"name": "増援部隊(水上機母艦 日進・千歳と駆逐艦6隻)", "side": "jp", "parent": "jp-rgf", "units": ids("jp-rg")},
        "us-tf64": {"name": "第64任務部隊(スコット)", "side": "us", "units": []},
        "us-cru": {"name": "巡洋艦部隊", "side": "us", "parent": "us-tf64", "units": ids("us-cru")},
        "us-dd": {"name": "駆逐艦部隊", "side": "us", "parent": "us-tf64", "units": []},
        "us-van": {"name": "前衛の駆逐艦(第12駆逐隊)", "side": "us", "parent": "us-dd", "units": ids("us-van")},
        "us-rear": {"name": "後衛の駆逐艦", "side": "us", "parent": "us-dd", "units": ids("us-rear")},
    },
    "commands": [
        {"id": "jp-cd6", "side": "jp", "name": "支援部隊(五藤。第六戦隊と警戒の駆逐艦。飛行場の砲撃)", "formations": ["jp-cd6f"]},
        {"id": "jp-rg", "side": "jp", "name": "増援部隊(城島。水上機母艦と駆逐艦。北西へ引き揚げる)", "formations": ["jp-rgf"]},
        {"id": "us-cru", "side": "us", "name": "巡洋艦部隊(サンフランシスコ・ボイシ・ソルトレイクシティ・ヘレナ)", "formations": ["us-cru"]},
        {"id": "us-dd", "side": "us", "name": "駆逐艦部隊(前衛・後衛)", "formations": ["us-dd"]},
    ],
    "historicalOutcome": {
        "winner": "us",
        "level": "limited",
        "summary": (
            "ヘレナの電探が先に五藤の部隊を捉え、反転の途中のスコットの列は日本の T の頭を押さえた。五藤は味方を撃っていると思い込み、"
            "青葉は約40発を受けて大破し五藤は戦死、古鷹と吹雪が沈んだ。衣笠と初雪は向きを変えて難を逃れ、衣笠の砲火でボイシが大破した。"
            "米はダンカンを失い、ファーレンホルトも傷ついた。翌日、生存者を探しに出た叢雲・夏雲が空襲で沈んだ。増援部隊は揚陸を済ませて引き揚げた。"
            "飛行場の砲撃は止めたが増援は届いた、米の限定的な勝ち。"
        ),
        "losses": {
            "us": {"share": 0.12, "text": "駆逐艦ダンカン沈没、軽巡ボイシ大破、ファーレンホルト損傷(割合は基準排水量の重みの推定)"},
            "jp": {"share": 0.3, "text": "重巡古鷹・駆逐艦吹雪沈没、青葉大破(翌日の叢雲・夏雲は空襲なので含めない。割合は推定)"},
        },
        "lossNote": "艦の割合は基準排水量の重みの推定。TODO(要裏取り)",
    },
}
apply_historical_commanders(scenario)
__import__("national_toes").apply(scenario)
OUT.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"wrote {OUT.relative_to(ROOT)}({len(units)} 隻)")
