#!/usr/bin/env python3
"""
史実の作戦の部隊の既定の編制表を、汎用の編制表(ww1-korea-generic)から国ごとの実数の編制表へ替える(ユーザー判断 2026-12)。

    python3 tools/scenarios/national_toes.py      # data/scenarios の該当シナリオを書き換える

各 build スクリプト(と bigmap.write_scenario)も apply() を呼ぶので、作り直しても消えない。
- 部隊の編制表は、シナリオの「史実の編成(実数・定数)」(presets.real)があればそれを元にし、なければ下の時代ごとの読み替え(陣営と汎用の型 → 国の編制表)、
  部隊ごとの書き換え(OVERRIDES)の順に決める。"" は汎用のまま
- 元の汎用の編制表は、編成の選択「汎用の編成」(presets.generic)に残す。presets.real は既定になったので外す
- 米独1944年の編成の選択(presets.historical)は、読み替えなかった部隊を元の汎用の編制表に戻して、前と同じ中身に保つ
- 使う国のパックをシナリオの packs に足す(ほかの国の装備品を使うパックは、その国のパックも)
根拠は docs/research/equipment-*.md、読み替えの一覧と理由は docs/research/national-toes.md
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
GENERIC = json.loads((ROOT / "data/toe/ww1-korea-generic.json").read_text())["toes"]

# 1944年の米独(バストーニュ・クリンケルト・アラクール・カランタン・北部バルジ・ザンクト・フィート・マーケット・ガーデン・ナイメーヘン)
E1944 = {
    ("us", "armored_task_force"): "us-armd-team-1944",
    ("us", "infantry_regiment"): "us-ir-1944",
    ("us", "airborne_regiment"): "us-pir-1944",
    ("us", "glider_infantry_regiment"): "us-gir-1944",
    ("us", "armor_combat_command"): "us-cc-1944",
    ("us", "tank_destroyer_battalion"): "us-td-bn-m10",
    ("us", "tank_battalion"): "us-tank-bn-1944",
    ("us", "artillery_battalion"): "us-fa-bn-105",
    ("us", "artillery_group"): "us-divarty-1944",
    ("us", "recon_squadron"): "us-cav-recon-sqdn-1944",
    ("us", "engineer_battalion"): "us-ecb-1944",
    ("us", "antitank_battalion"): "us-ab-aaat-bn-1944",
    ("us", "assault_boat_battalion"): "us-pir-bn-boats-1944",
    ("de", "panzer_regiment"): "de-pz-regt-1944",
    ("de", "panzergrenadier_regiment"): "de-pzgr-regt-1944",
    ("de", "volksgrenadier_regiment"): "de-vgr-1944",
    ("de", "infantry_regiment"): "de-gr-1944",
    ("de", "artillery_group"): "de-art-regt-1944",
    ("de", "artillery_battalion"): "de-art-abt-lefh18",
    ("de", "infantry_battalion"): "de-gr-bn-1944",
    ("de", "volksgrenadier_battalion"): "de-gr-bn-1944",
    ("de", "mechanized_infantry_battalion"): "de-pzgr-bn-1944",
    ("de", "tank_battalion"): "de-pz4-abt-1944",
    ("de", "tank_destroyer_battalion"): "de-jgpz-abt-1944",
    ("de", "assault_gun_battalion"): "de-stug-brigade-1944",
    ("de", "recon_squadron"): "de-pz-aa-1944",
    ("de", "antitank_battalion"): "de-pak-abt-1944",
    ("de", "aa_battalion"): "de-flak-abt-1944",
}

# ガザラ(1942年5月の西方砂漠)。枢軸は独・伊、英は英連邦
GAZALA = {
    ("ax", "panzer_regiment"): "de-pz-regt-1942",
    ("ax", "panzergrenadier_regiment"): "de-schuetzen-regt-1942",
    ("ax", "artillery_battalion"): "de-pz-art-regt-1942",
    ("ax", "recon_squadron"): "de-aa-1942",
    ("ax", "tank_battalion"): "it-m13-bn-1941",
    ("ax", "infantry_regiment"): "it-ir-1940",
    ("ax", "artillery_group"): "it-art-regt-1942",
    ("br", "infantry_regiment"): "uk-inf-bde-1942",
    ("br", "armor_combat_command"): "uk-armd-bde-1942",
    ("br", "armored_task_force"): "uk-army-tank-bde-1942",
    ("br", "artillery_group"): "uk-divarty-25pdr",
    ("br", "infantry_battalion"): "uk-inf-bn-1941",
}

# シナリオ ID → (時代ごとの読み替え, 部隊ごとの書き換え)
SCENARIOS = {
    "bastogne-1944-12-19": (E1944, {"us-101-divarty": "us-ab-divarty-1944", "us-420-afab": "us-afa-bn-m7", "us-755-fab": "us-fa-bn-155", "us-969-fab": "us-fa-bn-155"}),
    "bastogne-1944-12": (
        E1944,
        {
            "us-101-divarty": "us-ab-divarty-1944",
            "us-420-afab": "us-afa-bn-m7",
            "us-755-fab": "us-fa-bn-155",
            "us-969-fab": "us-fa-bn-155",
            # クンケル戦闘団:第26国民擲弾兵師団の偵察(フュージリア)大隊が基幹。偵察大隊の装備は分からず、国民擲弾兵大隊で置く(TODO(要裏取り))
            "de-26vgd-kg-kunkel": "de-vgr-bn-1944",
        },
    ),
    "krinkelt-rocherath-1944-12-17": (E1944, {}),
    "arracourt-1944-09-19": (E1944, {"us-cca-arty": "us-armd-divarty-1944"}),
    "carentan-1944-06-12": (E1944, {"us-101-divarty": "us-ab-divarty-1944"}),
    "northern-bulge-1944-12-16": (
        E1944,
        {
            "us-741-tk": "us-tank-bn-1944",
            "us-82-arty": "us-ab-divarty-1944",
            "us-7-ccb": "us-cc-1944",
            "us-7-cca": "us-cc-1944",
            "us-7-ccr": "us-cc-1944",
            "us-3-ccb": "us-cc-1944",
            "us-7-arty": "us-armd-divarty-1944",
            "de-3fj-5": "de-fjr-1944",
            "de-3fj-8": "de-fjr-1944",
            "de-3fj-9": "de-fjr-1944",
            "de-12ss-jg": "de-jgpz-abt-1944",
        },
    ),
    "st-vith-1944-12-20": (
        E1944,
        {
            # 第38機甲歩兵大隊・第31戦車大隊=戦車大隊1・機甲歩兵大隊1で、戦闘団の編制表と同じ形
            "us-ccb7-38": "us-cc-1944",
            "us-cca7": "us-cc-1944",
            "us-ccr7": "us-cc-1944",
            "us-7ad-arty": "us-armd-divarty-1944",
        },
    ),
    "market-garden-1944-09-17": (
        E1944,
        {
            "al-xxx-grenadier": "uk-guards-group-1944",
            "al-xxx-coldstream": "uk-guards-group-1944",
            "al-xxx-welsh": "uk-guards-group-1944",
            "al-xxx-irish": "uk-guards-group-1944",
            "al-xxx-hcr": "uk-ac-regt-1944",
            "al-xxx-arty": "uk-divarty-25pdr",
            "al-xxx-gdsarty": "uk-divarty-25pdr",
            "al-43-129": "uk-inf-bde-1944",
            "al-43-214": "uk-inf-bde-1944",
            "al-43-130": "uk-inf-bde-1944",
            "al-101-501": "us-pir-1944",
            "al-101-502": "us-pir-1944",
            "al-101-506": "us-pir-1944",
            "al-101-327": "us-gir-1944",
            # 第101空挺師団砲兵は大隊の型で置いていた(9月17日に降りたのは一部。TODO(要裏取り))。落下傘野砲兵大隊1つの大きさにする
            "al-101-arty": "us-pfab-1944",
            "al-82-504": "us-pir-1944",
            "al-82-505": "us-pir-1944",
            "al-82-508": "us-pir-1944",
            "al-82-376": "us-pfab-1944",
            "al-82-arty": "us-ab-divarty-1944",
            "al-82-80aaat": "us-ab-aaat-bn-1944",
            "al-1ab-1bn": "uk-para-bn-1944",
            "al-1ab-2bn": "uk-para-bn-1944",
            "al-1ab-3bn": "uk-para-bn-1944",
            "al-1ab-1alb": "uk-airlanding-bde-1944",
            "al-1ab-recon": "uk-ab-recon-sqn-1944",
            "al-1ab-arty": "uk-ab-lt-regt-1944",
            "al-1ab-4pb": "uk-para-bde-1944",
            # 第107装甲旅団:パンターの大隊1と半装軌車の擲弾兵大隊1(中)
            "de-107pz": "de-panther-abt-1944",
            "de-107pzg": "de-pzgr-bn-1944",
            "de-10ss-euling": "de-pzgr-bn-1944",
            "de-walther-6fj": "de-fjr-1944",
            "de-walther-hoffmann": "de-fjr-1944",
            "de-feldt-fj": "de-fjr-1944",
            # ナイメーヘン・アルンヘムの高射砲(対戦車に使った)は高射砲大隊
            "de-nijmegen-flak": "de-flak-abt-1944",
            "de-arnhem-flak": "de-flak-abt-1944",
        },
    ),
    "nijmegen-1944-09-17": (
        E1944,
        {
            "gb-hcr": "uk-ac-regt-1944",
            "gb-grenadier": "uk-guards-group-1944",
            "gb-irish": "uk-guards-group-1944",
            "us-376-pfab": "us-pfab-1944",
            "us-82-divarty": "us-ab-divarty-1944",
            "de-ii-fj-a": "de-fjr-1944",
            "de-ii-fj-b": "de-fjr-1944",
        },
    ),
    "gazala-1942-05-27": (
        GAZALA,
        {
            # ベルサリエーリ連隊は歩兵連隊の形で置く(自動車化・オートバイの大隊。TODO(要裏取り))
            "ax-ariete-8b": "it-ir-1940",
            "ax-ariete-arty": "it-art-regt-1942",
            "ax-trieste-arty": "it-art-regt-1942",
            "ax-90-155": "de-schuetzen-regt-1942",
            "ax-90-200": "de-schuetzen-regt-1942",
            "ax-90-361": "de-schuetzen-regt-1942",
            "ax-15rb": "de-schuetzen-regt-1942",
            "ax-15pz-pzjg33": "de-pzjg-abt-1942",
            "ax-21pz-pzjg39": "de-pzjg-abt-1942",
            # 第135高射砲大隊:8.8cm と 2cm の混成大隊を 1944年の混成高射砲大隊の形で置く(1942年の門数は TODO(要裏取り))
            "ax-dak-flak135": "de-flak-abt-1944",
            "br-7ad-7mb": "uk-motor-bde-1942",
            "br-3imb": "uk-motor-bde-1942",
            "br-1ad-201": "uk-motor-bde-1942",
        },
    ),
    "ponyri-1943-07-07": (
        {},
        {
            "de-654-jg": "de-ferdinand-abt-1943",
            "de-216-stpz": "de-sturmpz-abt-1944",
            "de-18pz-pg": "de-pzgr-regt-1943",
            # 第9装甲師団の戦車は7月に第33戦車連隊の大隊1つ(中:TODO(要裏取り))
            "de-9pz": "de-pz-abt-1942",
            "de-arty-1": "de-art-regt-1944",
            "de-arty-2": "de-art-regt-1944",
            "de-flak": "de-flak-abt-1944",
            "su-13-atb": "su-atk-regt-1943",
            "su-arty-1": "su-art-regt-1943",
            "su-arty-2": "su-art-regt-1943",
            "su-aa": "su-aa-regt-1943",
        },
    ),
    "inchon-1950-09-15": (
        {},
        {
            "us-5mar": "usmc-regt-1950",
            "us-1mar": "usmc-regt-1950",
            "us-3-5": "usmc-bn-1950",
            "us-kmc": "kmc-bn-1950",
            "us-11mar": "usmc-art-regt-1950",
            "nk-918-wolmi": "kp-art-bn-1950",
            "nk-918-city": "kp-art-bn-1950",
        },
    ),
    "chongchon-1950-11-25": (
        {("un", "infantry_regiment"): "rok-inf-regt-1950"},
        {"un-turk": "tr-bde-1950"},
    ),
    "slim-river-1942-01-07": ({}, {"jp-arty": "jp-field-art-bn-1941"}),
    "edson-ridge-1942-09-12": ({}, {"us-5-11": "usmc_pack_howitzer_battalion", "us-1tank": "us-lt-tank-bn-1942"}),
    "midway-1942-06-04": ({}, {"us-6def": "usmc_infantry_battalion_1942", "us-6def-aa": "usmc-def-aa-1942"}),
    "iwo-jima-1945-02-19": (
        {},
        {
            "us-3-13": "us-fa-bn-105",
            "us-3-14": "us-fa-bn-105",
            "us-corps-arty": "us-fa-bn-155",
            # 摺鉢山の砲台・混成第2旅団砲兵は 75mm、第109師団砲兵は 150mm 榴弾砲、師団直轄の迫撃砲は独立臼砲第20大隊(320mm)(中〜低。docs/research/iwo-jima-1945-02.md)
            "jp-suri-guns": "jp-field-art-bn-1941",
            "jp-2mb-arty": "jp-field-art-bn-1941",
            "jp-2mb-mortar": "jp-med-mortar-bn-1944",
            "jp-109-arty": "jp-how-bn-150",
            "jp-109-mortar": "jp-spigot-bn-1944",
            "jp-109-rocket": "jp-rocket-coy-1945",
            "jp-navy-guns": "jp-navy-battery-1945",
        },
    ),
    "iwo-suribachi-1945-02-19": ({}, {"jp-guns": "jp-field-art-bn-1941", "us-3-13": "us-fa-bn-105"}),
}

# パック ID → 先に読む必要のあるパック(ほかの国の装備品を使う)
NEEDS = {"korea-north": ["su"], "korea-south": ["us"], "ww2-pacific": ["ww2-1944-us-de"]}


def _toe_pack():
    out = {}
    for f in sorted((ROOT / "data/toe").glob("*.json")):
        pid = f.stem
        if pid == "ww1-korea-generic":
            continue
        for k in json.loads(f.read_text())["toes"]:
            out.setdefault(k, pid)
    return out


def _as_list(v):
    return list(v) if isinstance(v, list) else [v]


def _add_packs(packs, needed):
    """packs(weapons・toe)に needed を足す。依存するパックを先に、air-generic の前に入れる"""
    for key in ("weapons", "toe"):
        cur = _as_list(packs[key])
        for p in needed:
            for q in NEEDS.get(p, []) + [p]:
                if q in cur:
                    continue
                at = cur.index("air-generic") if "air-generic" in cur else len(cur)
                cur.insert(at, q)
        packs[key] = cur


def apply(scenario):
    _apply(scenario)
    # 師団直轄の工兵・捜索(ユーザー判断 2026-12。tools/scenarios/divisional_troops.py)
    __import__("divisional_troops").apply(scenario)
    return scenario


def _apply(scenario):
    spec = SCENARIOS.get(scenario.get("id"))
    if not spec:
        return scenario
    defaults, overrides = spec
    presets = scenario.setdefault("presets", {})
    real = presets.pop("real", None)
    base = dict(real["units"]) if real else {}
    pack_of = _toe_pack()
    all_units = list(scenario["units"]) + list(scenario["rules"].get("reinforcements", [])) + list(scenario["rules"].get("airborne", []))
    generic_units = {}
    needed = []
    for u in all_units:
        orig = u["toe"]
        if orig not in GENERIC:
            continue
        if u["id"] in overrides:
            t = overrides[u["id"]]
        elif u["id"] in base:
            t = base[u["id"]]
        else:
            t = defaults.get((u["side"], orig))
        if not t or t == orig:
            continue
        generic_units[u["id"]] = orig
        u["toe"] = t
        p = pack_of.get(t)
        if p and p not in needed:
            needed.append(p)
    if not generic_units:
        return scenario
    if real:
        for key in ("weapons", "toe"):
            for p in _as_list(real["packs"][key]):
                if p not in needed and p not in _as_list(scenario["packs"][key]):
                    needed.append(p)
    _add_packs(scenario["packs"], needed)
    # 米独1944年の選択は、読み替えなかった部隊を元の汎用に戻して前と同じ中身にする
    hist = presets.get("historical")
    if hist:
        for uid, g in generic_units.items():
            hist["units"].setdefault(uid, g)
    presets["generic"] = {
        "name": "汎用の編成(仮置き)",
        "description": (
            "部隊の編制表を、国によらない汎用の編制表(ww1-korea-generic。数値は仮置き)に戻す。"
            "国ごとの実数の編制表に替える前の中身で、AI 同士の勝敗の比べに使う。読み替えの一覧は docs/research/national-toes.md"
        ),
        "units": generic_units,
    }
    return scenario


def revert(scenario):
    """apply の逆:部隊の編制表を presets.generic の汎用のものに戻す(ほかのシナリオを元に組み立てる build スクリプトのため)"""
    gen = scenario.get("presets", {}).get("generic", {}).get("units", {})
    # 師団直轄・軍団の自動で足した部隊は除く(組み立てた後の apply で置き直す)
    auto = __import__("re").compile(r"-div-(eng|rec|aa)$|-corps-haa-\d+$")
    rules = scenario["rules"]
    scenario["units"] = [u for u in scenario["units"] if not auto.search(u["id"])]
    for k in ("reinforcements", "airborne"):
        if k in rules:
            rules[k] = [u for u in rules[k] if not auto.search(u["id"])]
    for f in (scenario.get("formations") or {}).values():
        f["units"] = [x for x in f["units"] if not auto.search(x)]
    for pr in (scenario.get("presets") or {}).values():
        for k in [k for k in pr.get("units", {}) if auto.search(k)]:
            del pr["units"][k]
    for u in list(scenario["units"]) + list(scenario["rules"].get("reinforcements", [])) + list(scenario["rules"].get("airborne", [])):
        if u["id"] in gen:
            u["toe"] = gen[u["id"]]
    return scenario


def main():
    for f in sorted((ROOT / "data/scenarios").glob("*.json")):
        d = json.loads(f.read_text())
        if d.get("id") not in SCENARIOS:
            continue
        before = json.dumps(d, ensure_ascii=False)
        apply(d)
        if json.dumps(d, ensure_ascii=False) != before:
            f.write_text(json.dumps(d, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            print("updated", f.name)


if __name__ == "__main__":
    sys.exit(main())
