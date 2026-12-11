"""
史実の作戦の師団に、師団直轄の工兵大隊と捜索(騎兵・偵察)部隊・対空砲兵を置く(ユーザー判断 2026-12。docs/research/divisional-troops.md)。

- 師団の見分け:部隊の名前の「第N…師団」「第N戦車軍団」など、なければいちばん近い上級部隊の名前。名前のない有名な師団(GD・LAH ほか)は KNOWN
- 師団の中(上級部隊の木の下と、名前で同じ師団の部隊)に工兵の兵科・捜索の兵科の部隊があれば足さない
- 編制表は国・師団の種類・年で選ぶ(choose)。列強の師団にはみな工兵と捜索を置く(ユーザー判断 2026-12-10。定数になかった米の空挺・1918年の師団、日本の1944年の師団、降下猟兵師団、仏の予備機甲師団も推測で置く)。置かないのは、それ自体が騎兵の師団(仏の軽騎兵師団)だけ
- 置き場所は、その師団の始めからいる部隊の真ん中から、敵の真ん中と反対の向きへ 1.5km(後方)。陸でない升目は避ける。
  師団の部隊がみな増援なら同じ入口から1ターン後の増援、みな空挺降下なら同じターンの空挺降下にする
- 位置・名前(部隊番号)は史実を確かめていない(TODO(要裏取り))。各調査メモの戦闘序列で確かめたら build スクリプトで上書きする

各 build スクリプトから national_toes.apply を通して呼ばれる。単独で動かすと data/scenarios の JSON に直接足す(足してあれば何もしない)。
"""
from __future__ import annotations

import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

_TOES: dict | None = None


def _toes():
    global _TOES
    if _TOES is None:
        _TOES = {}
        for f in sorted((ROOT / "data/toe").glob("*.json")):
            for k, v in json.loads(f.read_text())["toes"].items():
                _TOES[k] = v
    return _TOES


# 番号のない師団(部隊・上級部隊の名前に含まれる文字 → 師団の呼び名)
KNOWN = [
    ("GD", "グロースドイッチュラント師団"),
    ("LAH", "ライプシュタンダルテ"),
    ("ライプシュタンダルテ", "ライプシュタンダルテ"),
    ("ダス・ライヒ", "ダス・ライヒ"),
    ("トーテンコップ", "トーテンコップ"),
    ("装甲教導師団", "装甲教導師団"),
    ("近衛機甲師団", "近衛機甲師団"),
    ("アリエテ", "アリエテ装甲師団"),
    ("トリエステ", "トリエステ自動車化師団"),
]
DIV_RE = re.compile(r"(第\d+[^\s()()の、・]*?(?:師団|師|戦車軍団|機械化軍団))")
NATION_PREFIX = [("usmc", "usmc"), ("us", "us"), ("uk", "uk"), ("de", "de"), ("su", "su"), ("jp", "jp"), ("fr", "fr"), ("it", "it"), ("cn", "cn"), ("kp", "kp"), ("rok", "rok"), ("tr", "tr"), ("kmc", "rok")]
# 陸の部隊を置けない地形(名前に含む文字)
WET = ("sea", "river", "lake", "ocean", "tidal", "flat", "swamp", "marsh", "cliff")


def division_of(name: str | None) -> str | None:
    if not name:
        return None
    for s, key in KNOWN:
        if s in name:
            return key
    m = DIV_RE.search(name)
    return m.group(1) if m else None


def _nation(toe_id: str) -> str | None:
    head = re.split(r"[-_]", toe_id)[0]
    for p, n in NATION_PREFIX:
        if head == p:
            return n
    return None


def _kind(key: str, nation: str) -> str:
    if any(s in key for s in ("空挺", "降下猟兵", "落下傘")):
        return "airborne"
    if "海兵" in key or nation == "usmc":
        return "marine"
    if any(s in key for s in ("機甲", "装甲", "戦車", "機械化", "LAH", "ライプシュタンダルテ", "ダス・ライヒ", "トーテンコップ", "グロースドイッチュラント")):
        return "armored"
    if "自動車化" in key:
        return "motorized"
    return "infantry"


def choose(nation: str, kind: str, year: int) -> tuple[str | None, str | None]:
    """(工兵, 捜索) の編制表。None は置かない(史実にない・確かめていない)"""
    if nation in ("us", "usmc", "rok"):
        if year <= 1918:
            return "us-eng-regt-1918", "us-mtd-recon-1918"  # AEF の師団の定数に騎兵はない。ユーザー判断で推測の騎乗偵察隊を置く
        if kind == "marine" or nation == "usmc":
            return "usmc-eng-bn-1944", "usmc-recon-coy-1944"
        if kind == "airborne":
            return "us-ab-eng-bn-1944", "us-ab-recon-plt-1944"  # 師団本部中隊の偵察小隊(推測。ユーザー判断)
        if kind == "armored":
            return "us-aeb-1944", "us-cav-recon-sqdn-1944"
        return "us-ecb-1944", ("us-recon-coy-1950" if year >= 1950 else "us-cav-recon-troop")
    if nation == "de":
        if year <= 1918:
            return "de-pi-bn-1918", "de-kav-esk-1918"
        eng = "de-pi-bn-1940" if year <= 1943 else "de-pi-bn-1944"
        if kind == "airborne":
            return eng, "de-fus-bn-1944"  # 降下猟兵師団の捜索は推測でフュージリア大隊(ユーザー判断。TODO(要裏取り))
        if kind in ("armored", "motorized"):
            return eng, "de-aa-1940" if year <= 1941 else "de-aa-1942" if year <= 1943 else "de-pz-aa-1944"
        return eng, "de-aa-id-1940" if year <= 1943 else "de-fus-bn-1944"
    if nation == "uk":
        if kind == "airborne":
            return "uk-ab-eng-sqn-1944", "uk-ab-recon-sqn-1944"
        eng = "uk-re-fd-coys-1941" if year <= 1942 else "uk-re-fd-coys-1944"
        if kind == "armored":
            return eng, "uk-ac-regt-1944" if year >= 1944 else "uk-recce-regt-1941"
        return eng, "uk-recce-regt-1941" if year <= 1942 else "uk-recce-regt-1944"
    if nation == "su":
        y = "1941" if year <= 1941 else "1942"
        if kind == "armored":
            return f"su-sap-bn-{y}", f"su-moto-bn-{y}"
        return f"su-sap-bn-{y}", "su-recon-bn-1941" if year <= 1941 else "su-recon-coy-1942"
    if nation == "jp":
        return ("jp-eng-regt-1941", "jp-recon-regt-1941") if year <= 1942 else ("jp-eng-bn-1944", "jp-recon-1944")
    if nation == "fr":
        return "fr-genie-bn-1940", "fr-grdi-1940" if year >= 1939 else None
    if nation == "it":
        return "it-genio-bn-1940", "it-recon-1942"
    if nation == "cn":
        return "cn-eng-bn-1950", "cn-recon-coy-1950"
    return None, None


def choose_aa(nation: str, kind: str, year: int) -> str | None:
    """師団の対空砲兵の編制表(ユーザー判断 2026-12-10:推測で置く。TODO(要裏取り))。None は置かない"""
    if year < 1939 and nation != "jp":
        return None  # 第一次大戦の師団に対空の部隊はない
    if nation == "us":
        return None if kind == "airborne" else "us-aaa-aw-bn-1944"  # 空挺は対空・対戦車大隊(us-ab-aaat-bn-1944)で、あるシナリオだけ
    if nation == "de":
        if kind in ("armored", "motorized") and year >= 1942:
            return "de-flak-abt-1944"
        return "de-fla-kp-1940"
    if nation == "uk":
        return None if kind == "airborne" else "uk-laa-regt-1941" if year <= 1942 else "uk-laa-regt-1944"
    if nation == "su":
        return "su-aa-regt-1943" if kind == "armored" and year >= 1943 else "su-aa-bn-1941"
    if nation == "jp":
        return "jp-aa-1941" if year <= 1942 else "jp-aa-1944"
    if nation == "it":
        return "it-aa-bty-1940"
    if nation == "fr":
        return "fr-aa-bty-1940"
    return None  # 海兵・韓国・志願軍・朝鮮人民軍などは置かない


def choose_haa(nation: str, year: int) -> str | None:
    """軍団・軍の野戦の重高射砲(ユーザー判断 2026-12-10:推測。師団3つにつき1つ)。None は置かない"""
    if year < 1939 and nation != "jp":
        return None
    return {
        "de": "de-flak-abt-1944",
        "us": "us-aaa-gun-bn-1944" if year >= 1942 else None,
        "uk": "uk-haa-regt-1941",
        "su": "su-aa85-bn-1941",
        "jp": "jp-field-aa-bn-1941",
        "it": "it-aa75-grp-1940",
        "fr": "fr-aa75-grp-1940",
    }.get(nation)


# 重高射砲を持つ編制表(もうあれば、その数だけ軍団の重高射砲を減らす)
HEAVY_AA_TOES = {"de-flak-abt-1944", "de-flak88-bty-1940", "usmc-def-aa-1942", "uk-haa-regt-1941", "su-aa85-bn-1941", "us-aaa-gun-bn-1944", "jp-field-aa-bn-1941", "it-aa75-grp-1940", "fr-aa75-grp-1940"}
HAA_PER_DIVISIONS = 3

# 対空の部隊とみなす編制表(兵科が対空でないもの)
AA_TOES = {"us-ab-aaat-bn-1944"}


def _year(scenario) -> int:
    t = scenario.get("time") or {}
    m = re.match(r"(\d{4})", str(t.get("startDate") or scenario.get("id", "")))
    if m:
        return int(m.group(1))
    m = re.search(r"(\d{4})", scenario.get("id", ""))
    return int(m.group(1)) if m else 1944


def _land(toe_id):
    t = _toes().get(toe_id) or {}
    return not (t.get("ship") or t.get("air") or t.get("naval"))


class _Terrain:
    def __init__(self, scenario):
        m = scenario["map"]
        self.cell = m["cellSizeM"]
        self.rows = m["rows"]
        self.legend = m["legend"]
        self.h = len(self.rows)
        self.w = len(self.rows[0]) if self.rows else 0

    def ok(self, c, r):
        if not (0 <= r < self.h and 0 <= c < self.w):
            return False
        # 地図の rows は北の行から書き、升目の行は南から数える(sim-core の terrain.ts)
        name = self.legend.get(self.rows[self.h - 1 - r][c], "plain")
        return not any(s in name for s in WET)

    def place(self, x, y, taken):
        c0, r0 = int(x // self.cell), int(y // self.cell)
        c0 = min(max(c0, 1), self.w - 2)
        r0 = min(max(r0, 1), self.h - 2)
        best = None
        for rad in range(0, 40):
            for dc in range(-rad, rad + 1):
                for dr in range(-rad, rad + 1):
                    if max(abs(dc), abs(dr)) != rad:
                        continue
                    c, r = c0 + dc, r0 + dr
                    if not self.ok(c, r) or (c, r) in taken:
                        continue
                    d = dc * dc + dr * dr
                    if best is None or d < best[0]:
                        best = (d, c, r)
            if best:
                break
        if not best:
            return None
        taken.add((best[1], best[2]))
        return (best[1] * self.cell + self.cell / 2, best[2] * self.cell + self.cell / 2)


def _short(toe_id):
    return _toes()[toe_id]["name"].split("(")[0]


# 足さない師団(作戦の ID → 師団の呼び名)。師団の一部(砲兵だけなど)しか来ていない戦い。各 build スクリプトが書く
SKIP: dict[str, set[str]] = {}


def apply(scenario):
    sid = scenario.get("id", "")
    if sid.startswith("test") or "rules" not in scenario or not scenario.get("map"):
        return scenario
    packs = scenario.get("packs", {})
    rules_pack = packs.get("rules") if isinstance(packs, dict) else None
    if rules_pack and rules_pack not in ("ww1-korea", "ww1"):
        return scenario  # ナポレオン戦争・中世は工兵の決まりがない
    toes = _toes()
    rules = scenario["rules"]
    start = list(scenario["units"])
    reinf = list(rules.get("reinforcements", []))
    air = list(rules.get("airborne", []))
    every = start + reinf + air
    if not any(_land(u["toe"]) for u in every):
        return scenario
    forms = scenario.get("formations") or {}
    parent = {k: f.get("parent") for k, f in forms.items()}
    form_of = {}
    for k, f in forms.items():
        for uid in f["units"]:
            form_of[uid] = k

    def ancestors(fid):
        while fid:
            yield fid
            fid = parent.get(fid)

    # 部隊 → 師団の呼び名と、師団の上級部隊
    groups: dict[str, dict] = {}
    for u in every:
        if not _land(u["toe"]):
            continue
        key = division_of(u.get("name"))
        fdiv = None
        for fid in ancestors(form_of.get(u["id"])):
            k2 = division_of(forms[fid]["name"])
            if k2:
                fdiv = fid
                key = key or k2
                break
        if not key:
            continue
        key = re.sub(r"^(米|英|独|ソ|仏|伊|韓国|日本)", "", key)
        if key in SKIP.get(sid, ()):
            continue
        g = groups.setdefault(key, {"units": [], "form": None})
        g["units"].append(u)
        if fdiv and g["form"] is None:
            g["form"] = fdiv
    if not groups:
        return scenario
    year = _year(scenario)
    terrain = _Terrain(scenario)
    taken = {(int(u["x"] // terrain.cell), int(u["y"] // terrain.cell)) for u in start + reinf if "x" in u}
    ids = {u["id"] for u in every}
    side_nation = {s["id"]: s.get("nation") for s in scenario.get("sides", [])}

    def centroid(us):
        us = [u for u in us if "x" in u]
        if not us:
            return None
        return (sum(u["x"] for u in us) / len(us), sum(u["y"] for u in us) / len(us))

    added = []
    divs = []
    for key, g in groups.items():
        us = g["units"]
        side = us[0]["side"]
        branches = {(toes.get(u["toe"]) or {}).get("branch") for u in us}
        # 国は歩兵の部隊から(配属の戦車・砲兵はほかの国のこともある。カンティニーの仏の戦車と砲兵)
        inf = [u for u in us if (toes.get(u["toe"]) or {}).get("branch") == "infantry"] or us
        nats = [n for n in (_nation(u["toe"]) for u in inf) if n]
        nation = max(set(nats), key=nats.count) if nats else side_nation.get(side)
        if not nation:
            continue
        kind = _kind(key, nation)
        divs.append((key, side, nation, g))
        eng, rec = choose(nation, kind, year)
        if nation == "fr" and "騎兵師団" in key:
            rec = None  # 軽騎兵師団(DLC)はそれ自体が騎兵
        want = []
        if eng and "engineer" not in branches and eng in toes:
            want.append(("eng", eng))
        if rec and "recon" not in branches and rec in toes:
            want.append(("rec", rec))
        aa = choose_aa(nation, kind, year)
        if aa and "anti_aircraft" not in branches and not any(u["toe"] in AA_TOES for u in us) and aa in toes:
            want.append(("aa", aa))
        if not want:
            continue
        g_start = [u for u in us if u in start]
        base_id = g["form"] or us[0]["id"]
        for n, (tag, toe_id) in enumerate(want):
            uid = f"{base_id}-div-{tag}"
            if uid in ids:
                continue
            name = f"{key} {_short(toe_id)}"
            training = us[0].get("training")
            extra = {"training": training} if training else {}
            if g_start:
                own = centroid(g_start)
                enemy = centroid([u for u in start if u["side"] != side and _land(u["toe"])])
                if enemy:
                    dx, dy = own[0] - enemy[0], own[1] - enemy[1]
                    d = math.hypot(dx, dy) or 1
                    dx, dy = dx / d, dy / d
                else:
                    dx, dy = 0, 0
                # 後ろへ 1.5km、2つ目は横へ 1km、3つ目は反対の横へ 1km ずらす
                side_off = (0, 1, -1)[n] if n < 3 else n
                x = own[0] + dx * 1500 + (-dy) * 1000 * side_off
                y = own[1] + dy * 1500 + dx * 1000 * side_off
                p = terrain.place(x, y, taken)
                if not p:
                    continue
                u = {"id": uid, "side": side, "toe": toe_id, "x": p[0], "y": p[1], "facing": g_start[0]["facing"], "formation": g_start[0].get("formation", "deployed"), **extra, "name": name}
                scenario["units"].append(u)
            elif all(u in air for u in us):
                a0 = us[0]
                u = {"id": uid, "side": side, "toe": toe_id, "availableFromTurn": a0.get("availableFromTurn", 1), "name": name, **extra}
                rules["airborne"].append(u)
            else:
                r0 = min((u for u in us if u in reinf), key=lambda u: u.get("turn", 0))
                u = {k: v for k, v in r0.items() if k in ("side", "x", "y", "facing", "turn")}
                u.update({"id": uid, "toe": toe_id, "formation": "column", "turn": r0.get("turn", 1) + 1, "name": name, **extra})
                rules["reinforcements"].append(u)
            ids.add(uid)
            fid = g["form"] or form_of.get(us[0]["id"])
            if fid:
                forms[fid]["units"].append(uid)
            added.append((uid, tag, toe_id))
    # 軍団の重高射砲:陣営ごとに師団3つにつき1つ。始めからいる部隊の多い師団の後ろ 3km に置く
    for side in sorted({d[1] for d in divs}):
        sd = [d for d in divs if d[1] == side and [u for u in d[3]["units"] if u in start]]
        nats = [d[2] for d in sd]
        if not nats:
            continue
        nation = max(set(nats), key=nats.count)
        toe_id = choose_haa(nation, year)
        if not toe_id or toe_id not in toes:
            continue
        have = sum(1 for u in every if u["side"] == side and u["toe"] in HEAVY_AA_TOES)
        need = -(-len(sd) // HAA_PER_DIVISIONS) - have
        sd.sort(key=lambda d: -len(d[3]["units"]))
        enemy = centroid([u for u in start if u["side"] != side and _land(u["toe"])])
        for i, (key, _, _, g) in enumerate(sd[: max(0, need)]):
            uid = f"{side}-corps-haa-{i + 1}"
            if uid in ids:
                continue
            g_start = [u for u in g["units"] if u in start]
            own = centroid(g_start)
            dx, dy = (own[0] - enemy[0], own[1] - enemy[1]) if enemy else (0, 0)
            d = math.hypot(dx, dy) or 1
            p = terrain.place(own[0] + dx / d * 3000, own[1] + dy / d * 3000, taken)
            if not p:
                continue
            u = {"id": uid, "side": side, "toe": toe_id, "x": p[0], "y": p[1], "facing": g_start[0]["facing"], "formation": "deployed", "name": f"軍団の{_short(toe_id)}"}
            scenario["units"].append(u)
            ids.add(uid)
            fid = g["form"] and parent.get(g["form"])
            if fid:
                forms[fid]["units"].append(uid)
            added.append((uid, "aa", toe_id))
    if added:
        nt = __import__("national_toes")
        pack_of = nt._toe_pack()
        needed = []
        # 編成の選択:汎用の編成と、自分のパックを持つ編成(米独1944年の史実の編成など)では汎用の工兵大隊・捜索大隊
        for pid, pr in (scenario.get("presets") or {}).items():
            plist = (pr.get("packs") or {}).get("toe")
            for uid, tag, t in added:
                if pid == "generic" or (plist is not None and pack_of.get(t) not in plist):
                    pr.setdefault("units", {})[uid] = {"eng": "engineer_battalion", "rec": "recon_squadron", "aa": "aa_battalion"}[tag]
        for _, _, t in added:
            p = pack_of.get(t)
            if p and p not in needed:
                needed.append(p)
        nt._add_packs(scenario["packs"], needed)
    return scenario


def main():
    for f in sorted((ROOT / "data/scenarios").glob("*.json")):
        d = json.loads(f.read_text(encoding="utf-8"))
        before = json.dumps(d, ensure_ascii=False)
        apply(d)
        after = json.dumps(d, ensure_ascii=False)
        if after != before:
            f.write_text(json.dumps(d, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            print(f.name)


if __name__ == "__main__":
    import sys

    sys.path.insert(0, str(Path(__file__).resolve().parent))
    main()
