"""
4人用の大地図のシナリオ(ユーザー判断 2026-11:バルジの戦い 北部と同じくらいの規模=地図60×50km前後・連隊60〜70・3日以上・両軍4つの指揮区分)
を作るスクリプトで共通に使う道具。

- Days:昼のターンと夜1ターンの並び(1日目は始めの時刻から、2日目からは夜明けから)と、日付・時刻 → ターン番号
- reinforcement・hold・exit_share・loss_ratio:増援と勝利条件の部品
- write_scenario:シナリオファイルを組み立てて書き出す(指揮区分・上級部隊の木・史実の結末)
"""

import json
from collections import OrderedDict as L

from common import formations, unit


class Days:
    """first_start〜day_end を1日目の昼、2日目からは day_start〜day_end を昼とし、そのあいだの夜を1ターンにまとめる"""

    def __init__(self, first_date, first_start, day_start, day_end, days):
        self.first_date, self.first_start, self.day_start, self.day_end, self.days = first_date, first_start, day_start, day_end, days
        self.first_turns = round(day_end - first_start)
        self.day_turns = round(day_end - day_start)
        self.night_hours = round(24 - day_end + day_start)
        self.night1 = self.first_turns + 1
        self.per_day = self.day_turns + 1
        self.max_turns = self.first_turns + (days - 1) * self.per_day

    def turn(self, day, hour):
        """day 日目(1始まり)の hour 時(昼)のターン番号"""
        if day == 1:
            return 1 + round(hour - self.first_start)
        return self.night1 + 1 + (day - 2) * self.per_day + round(hour - self.day_start)

    def night(self):
        return L([("turn", self.night1), ("hours", self.night_hours), ("everyTurns", self.per_day)])

    def time(self):
        return L([("turnSeconds", 3600), ("stepSeconds", 60), ("startHour", self.first_start), ("startDate", self.first_date)])


def reinforcement(uid, side, toe, p, facing, turn, name, formation="column", **extra):
    u = unit(uid, side, toe, p, facing, formation, **extra)
    return L(list(u.items()) + [("turn", turn), ("name", name)])


def hold(oid, pts, per_turn=False):
    return L([("id", f"hold:{oid}"), ("type", "hold"), ("objective", oid), ("points", pts)] + ([("perTurn", True)] if per_turn else []))


def exit_share(cid, exits, pts, *, min_share=None, max_share=None, side=None):
    c = L([("id", cid), ("type", "exitShare"), ("objectives", exits)])
    if side:
        c["side"] = side
    if min_share is not None:
        c["min"] = min_share
    if max_share is not None:
        c["max"] = max_share
    c["points"] = pts
    return c


def loss_ratio(pts, cid="loss-ratio", max_ratio=1):
    return L([("id", cid), ("type", "lossRatio"), ("max", max_ratio), ("points", pts)])


def enemy_loss(pts, min_loss, cid="enemy-loss"):
    return L([("id", cid), ("type", "enemyLoss"), ("min", min_loss), ("points", pts)])


def side_victory(conditions, decisive, limited, urgency=None):
    """decisive・limited は (minPoints, requires)"""
    v = L([("conditions", conditions), ("decisive", L([("minPoints", decisive[0]), ("requires", decisive[1])])), ("limited", L([("minPoints", limited[0]), ("requires", limited[1])]))])
    if urgency is not None:
        v["urgency"] = urgency
    return v


def write_scenario(
    out,
    *,
    sid,
    name,
    description,
    notes,
    packs,
    sides,
    days,
    sketch,
    objectives,
    victory,
    command_points,
    weather,
    units,
    reinforcements,
    depots,
    formation_spec,
    commands,
    outcome,
    air=None,
    extra_rules=None,
):
    """シナリオファイルを書き出す。commands は (id, side, name, [上級部隊の ID]) の並び、outcome は (winner, level, summary)"""
    rules = L(
        [
            ("maxTurns", days.max_turns),
            ("objectives", objectives),
            ("victory", victory),
            ("commandPoints", command_points),
            ("weather", weather),
            ("air", air if air is not None else L()),
            ("night", days.night()),
            ("reinforcements", reinforcements),
        ]
    )
    for k, v in (extra_rules or {}).items():
        rules[k] = v
    scenario = L(
        [
            ("id", sid),
            ("name", name),
            ("description", description),
            ("notes", notes),
            ("packs", packs),
            # sides は (id, 名前) か (id, 名前, 国)。国は架空の指揮官の名前の国(ルールパックの commands.names.nations)
            ("sides", [L([("id", x[0]), ("name", x[1])] + ([("nation", x[2])] if len(x) > 2 else [])) for x in sides]),
            ("time", days.time()),
            ("map", sketch.map()),
            ("roads", sketch.roads()),
            ("rules", rules),
            ("units", units),
            ("depots", depots),
        ]
    )
    scenario["formations"] = formations(scenario, formation_spec)
    scenario["commands"] = [L([("id", cid), ("side", side), ("name", nm), ("formations", fs)]) for cid, side, nm, fs in commands]
    winner, level, summary = outcome
    scenario["historicalOutcome"] = L([("winner", winner), ("level", level), ("summary", summary)])
    # 史実の指揮官(確かめた人だけ。tools/scenarios/historical_commanders.py)
    __import__("historical_commanders").apply(scenario)
    # 既定の編制表を国ごとの実数の編制表に(汎用は編成の選択へ。tools/scenarios/national_toes.py)
    __import__("national_toes").apply(scenario)
    out.write_text(json.dumps(scenario, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return scenario


def depot(did, side, node, ammo, fuel, ammo_per_day=None, fuel_per_day=None):
    """ammo_per_day・fuel_per_day:後方から1日に入ってくる量(トン。ユーザー判断 2026-12。省略は0=始めの在庫だけ)"""
    d = L([("id", did), ("side", side), ("nodeId", node), ("ammoT", ammo), ("fuelT", fuel)])
    if ammo_per_day:
        d["ammoPerDayT"] = ammo_per_day
    if fuel_per_day:
        d["fuelPerDayT"] = fuel_per_day
    return d


def count(units, reinforcements, side):
    return sum(1 for u in units if u["side"] == side) + sum(1 for u in reinforcements if u["side"] == side)


class Hourly:
    """1ターン1時間を通しで(夜も1時間ごと。暗い時間はシナリオの darkTurns で書く。bigmap の夜1ターンは使わない)"""

    def __init__(self, date, start_hour, turns):
        self.date, self.start_hour, self.max_turns = date, start_hour, turns

    def turn(self, day, hour):
        """day 日目(1始まり)の hour 時のターン番号"""
        return 1 + (day - 1) * 24 + hour - self.start_hour

    def night(self):
        return None

    def time(self):
        return L([("turnSeconds", 3600), ("stepSeconds", 60), ("startHour", self.start_hour), ("startDate", self.date)])

    def dark(self, spans):
        """spans:[((日, 時), (日, 時)), …] を darkTurns に"""
        return [L([("from", self.turn(*a)), ("to", self.turn(*b))]) for a, b in spans]
