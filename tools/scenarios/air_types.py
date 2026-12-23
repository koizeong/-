#!/usr/bin/env python3
"""
史実の作戦の航空司令部(rules.airForces)の飛行隊に、汎用の機種(gen_air_*)の代わりに史実の機種
(data/toe/ww2-air.json。tools/packs/build_ww2_air.py)を当てる(ユーザー判断 2026-12)。

飛行隊の名前に書いた機種名(先に書いたもの=主な機種)で選び、名前に機種がなければ陣営の国と年と役割で選ぶ。
偵察機・輸送機は汎用のまま。冷戦の作戦は触らない。
historical_commanders.apply から呼ぶので build スクリプトで消えない。単独でも

    python3 tools/scenarios/air_types.py

で data/scenarios の全シナリオに書く。
名前のない飛行隊の機種は、その時期・戦域でいちばん多かった機種の推定 TODO(要裏取り):出典候補は各国空軍の
戦闘序列(Bergström『Kursk: The Air Battle』『Barbarossa: The Air Battle』、Shores『Bloody Shambles』『Air War for Burma』、
Hooton『Luftwaffe at War』)
"""

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

# 名前に書いた機種名 → 年ごとの機種(最初に当たった年以下のうちいちばん新しいもの)
NAMES = [
    ("Bf 109", {1940: "wa-de-bf109e", 1941: "wa-de-bf109f", 1943: "wa-de-bf109g"}),
    ("Fw 190", {1943: "wa-de-fw190a"}),
    ("Ju 87", {1940: "wa-de-ju87b", 1942: "wa-de-ju87d"}),
    ("Hs 129", {1943: "wa-de-hs129b"}),
    ("Hs 123", {1940: "wa-de-hs123"}),
    ("Do 17", {1940: "wa-de-do17z"}),
    ("He 111", {1940: "wa-de-he111h"}),
    ("I-16", {1939: "wa-su-i16"}),
    ("Yak-1", {1941: "wa-su-yak1"}),
    ("Yak-9", {1943: "wa-su-yak9"}),
    ("La-5", {1943: "wa-su-la5"}),
    ("Il-2", {1941: "wa-su-il2-1941", 1942: "wa-su-il2-1942", 1943: "wa-su-il2-1943"}),
    ("SB", {1939: "wa-su-sb"}),
    ("F4F", {1942: "wa-us-f4f"}),
    ("SBD", {1942: "wa-us-sbd"}),
    ("P-400", {1942: "wa-us-p39"}),
    ("P-39", {1942: "wa-us-p39"}),
    ("P-40", {1942: "wa-us-p40"}),
    ("A-36", {1943: "wa-us-a36"}),
    ("A-20", {1942: "wa-us-a20"}),
    ("ボストン", {1942: "wa-us-a20"}),
    ("P-47", {1944: "wa-us-p47d"}),
    ("サンダーボルト", {1944: "wa-us-p47d"}),
    ("P-51", {1944: "wa-us-p51d"}),
    ("F6F", {1944: "wa-us-f6f"}),
    ("TBM", {1944: "wa-us-tbm"}),
    ("F4U", {1944: "wa-us-f4u"}),
    ("コルセア", {1944: "wa-us-f4u"}),
    ("F-51", {1950: "wa-us-f51d"}),
    ("F-80", {1950: "wa-us-f80c"}),
    ("キティホーク", {1942: "wa-uk-kittyhawk"}),
    ("タイフーン", {1944: "wa-uk-typhoon"}),
    ("スピットファイア", {1941: "wa-uk-spitfire5", 1944: "wa-uk-spitfire9"}),
    ("ハリケーン", {1940: "wa-uk-hurricane1", 1942: "wa-uk-hurricane2"}),
    ("ブレニム", {1940: "wa-uk-blenheim"}),
    ("バトル", {1940: "wa-uk-battle"}),
    ("LeO 451", {1940: "wa-fr-leo451"}),
    ("九七式戦闘機", {1939: "wa-jp-ki27"}),
    ("九七式軽爆撃機", {1939: "wa-jp-ki30"}),
    ("零戦", {1942: "wa-jp-a6m2"}),
    ("一式陸攻", {1942: "wa-jp-g4m"}),
]

# 名前に機種のない飛行隊:国 → 役割(汎用の toe の後ろ)→ 年ごとの機種
BY_NATION = {
    "de": {"fighter": {1940: "wa-de-bf109e", 1941: "wa-de-bf109f", 1943: "wa-de-bf109g"}, "dive_bomber": {1940: "wa-de-ju87b", 1942: "wa-de-ju87d"}, "attack": {1940: "wa-de-do17z"}},
    "su": {"fighter": {1939: "wa-su-i16", 1942: "wa-su-yak1", 1943: "wa-su-la5", 1944: "wa-su-yak9"}, "attack": {1941: "wa-su-il2-1941", 1942: "wa-su-il2-1942", 1943: "wa-su-il2-1943"}},
    "fr": {"fighter": {1940: "wa-fr-ms406"}, "attack": {1940: "wa-fr-leo451"}},
    "jp": {"fighter": {1939: "wa-jp-ki27"}, "attack": {1942: "wa-jp-ki48"}, "bomber": {1941: "wa-jp-g3m"}},
    "us": {"fighter_bomber": {1942: "wa-us-p40", 1944: "wa-us-p47d", 1950: "wa-us-f51d"}, "fighter": {1942: "wa-us-p40", 1944: "wa-us-p51d"}},
    "uk": {"fighter": {1940: "wa-uk-hurricane1", 1942: "wa-uk-spitfire5", 1944: "wa-uk-spitfire9"}, "fighter_bomber": {1942: "wa-uk-kittyhawk", 1944: "wa-uk-typhoon"}, "attack": {1941: "wa-uk-blenheim", 1942: "wa-us-a20", 1944: "wa-uk-typhoon"}},
}
# 陣営の名前 → 国(枢軸の ax はドイツ、国連軍は米)
SIDE_NATION = {"de": "de", "ax": "de", "su": "su", "fr": "fr", "jp": "jp", "us": "us", "un": "us", "al": "uk", "br": "uk", "uk": "uk"}
# 戦闘爆撃機の役割で名前に戦闘機だけを書いた飛行隊は、戦闘爆撃型へ
JABO = {"wa-de-bf109e": "wa-de-bf109e-jabo", "wa-de-bf109f": "wa-de-bf109e-jabo", "wa-de-bf109g": "wa-de-fw190f", "wa-de-fw190a": "wa-de-fw190f"}


ROLES = {k: v["air"]["role"] for k, v in json.loads((ROOT / "data/toe/ww2-air.json").read_text(encoding="utf-8"))["toes"].items()}
# 役割の組(戦闘機と戦闘爆撃機は同じ組。急降下爆撃機の飛行隊に戦闘機の名が先に書いてあれば急降下爆撃機を選ぶ)
GROUP = {"fighter": "f", "fighterBomber": "f", "fighter_bomber": "f", "diveBomber": "d", "dive_bomber": "d", "attack": "a", "bomber": "b"}


# 操縦者の練度(国と年。通説の大づかみ。飛行隊ごとの差は表さない。ユーザー判断 2026-12)。書かない国・年は標準のまま
# - 独:1939〜43年は古参(スペイン・ポーランド・フランスからの経験)。1944年からは未熟(燃料不足で訓練の飛行時間が大きく減った)
# - ソ:1941〜42年は未熟(大粛清と急な拡張、開戦直後の損失)。1943年からは標準
# - 日(陸軍・海軍の航空):1939〜42年は古参(日華事変からの経験)
# TODO(要裏取り):出典候補は Murray『Strategy for Defeat: The Luftwaffe 1933–1945』(訓練の飛行時間の推移)、
# Hardesty & Grinberg『Red Phoenix Rising』、Bergström『Barbarossa: The Air Battle』、Coox『Nomonhan』、Sakaida『Japanese Army Air Force Aces』
TRAINING = {"de": {1939: "veteran", 1944: "green"}, "su": {1939: "green", 1943: None}, "jp": {1939: "veteran", 1943: None}}


def pick(table, year):
    keys = sorted(k for k in table if k <= year)
    return table[keys[-1]] if keys else table[min(table)]


def year_of(scenario):
    m = re.search(r"(19[1-9]\d)", scenario.get("id", ""))
    return int(m.group(1)) if m else None


def choose(name, side, role, year):
    # 先に書いた機種を選ぶ(同じ所なら長い名前=SBD を SB より先に)。役割の合う機種があればそれを先に(「Bf 109・Ju 87」の急降下爆撃機隊は Ju 87)
    hits = [(name.find(k), -len(k), pick(t, year)) for k, t in NAMES if k in name]
    if hits:
        fit = [h for h in hits if GROUP.get(ROLES.get(h[2])) == GROUP.get(role)]
        toe = min(fit or hits)[2]
        return JABO.get(toe, toe) if role == "fighter_bomber" else toe
    nation = SIDE_NATION.get(side)
    table = BY_NATION.get(nation, {}).get(role)
    return pick(table, year) if table else None


def apply(scenario):
    year = year_of(scenario)
    forces = (scenario.get("rules") or {}).get("airForces")
    if not forces or year is None or year >= 1955:
        return scenario
    used = False
    for force in forces:
        for sq in force.get("squadrons", []):
            toe = sq["toe"]
            if not toe.startswith("gen_air_") or toe in ("gen_air_recon", "gen_air_transport"):
                continue
            new = choose(sq.get("name", ""), force.get("side"), toe[len("gen_air_"):], year)
            if new:
                sq["toe"] = new
                used = True
    for force in forces:
        table = TRAINING.get(SIDE_NATION.get(force.get("side")))
        tr = pick(table, year) if table else None
        for sq in force.get("squadrons", []):
            if not sq["toe"].startswith("wa-"):
                continue
            if tr:
                sq["training"] = tr
            else:
                sq.pop("training", None)
    used = used or any(sq["toe"].startswith("wa-") for f in forces for sq in f.get("squadrons", []))
    if used:
        # 編成の選択(presets)が自前の packs を持てば、そちらにも足す
        for packs in [scenario["packs"]] + [p["packs"] for p in (scenario.get("presets") or {}).values() if p.get("packs")]:
            for k in ("weapons", "toe"):
                if isinstance(packs[k], str):
                    packs[k] = [packs[k]]
                if "ww2-air" not in packs[k]:
                    i = packs[k].index("air-generic") + 1 if "air-generic" in packs[k] else len(packs[k])
                    packs[k].insert(i, "ww2-air")
    return scenario


if __name__ == "__main__":
    for f in sorted((ROOT / "data/scenarios").glob("*.json")):
        if f.name.startswith("test-"):
            continue
        d = json.loads(f.read_text(encoding="utf-8"))
        before = json.dumps(d, ensure_ascii=False)
        apply(d)
        if json.dumps(d, ensure_ascii=False) != before:
            f.write_text(json.dumps(d, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            print(f"wrote {f.relative_to(ROOT)}")
    sys.exit(0)
