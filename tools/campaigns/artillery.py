"""砲兵のない戦役に砲兵を足す(ユーザー判断 2026-12)。

部隊1つ≒1個師団の戦役では、師団砲兵を師団の部隊(連隊の編制表)に含めていなかった。
ここでは陣営ごとに、砲兵でない部隊 `per` つにつき砲兵1つ(軍団砲兵・師団砲兵をまとめた目安)を、
部隊の多い上級部隊から順に1つずつ足す。足した砲兵は上級部隊の始めの部隊の練度・戦力を受け継ぐ。
砲兵の数の割合は史実の数えではなく目安。TODO(要裏取り):軍団・軍ごとの砲兵の大隊の数
(出典候補:各国の戦闘序列 — 米 Center of Military History の Order of Battle、独 Tessin『Verbände und Truppen』、
ソ Glantz『Colossus Reborn』の砲兵の章)
"""


def add_artillery(campaign: dict, toes: dict, per: int = 3) -> dict:
    forms = campaign["formations"]
    for side, toe in toes.items():
        mine = [f for f in forms if f["side"] == side]
        total = sum(len(f["units"]) for f in mine)
        count = round(total / per)
        # 部隊の多い上級部隊から(同じ数なら並びの順)。足した数も数え、同じ上級部隊に偏らないようにする
        added = {f["id"]: 0 for f in mine}
        for _ in range(count):
            f = max(mine, key=lambda f: (len(f["units"]) - added[f["id"]] * per, -mine.index(f)))
            added[f["id"]] += 1
            first = f["units"][0]
            u = {"id": f"{f['id']}-art{added[f['id']]}", "toe": toe}
            for k in ("training", "strength"):
                if k in first:
                    u[k] = first[k]
            f["units"].append(u)
    return campaign
