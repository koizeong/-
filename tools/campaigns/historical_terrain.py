#!/usr/bin/env python3
"""
戦役の地域の史実の地形の寄せ(ユーザー判断 2026-12)。

    python3 tools/campaigns/historical_terrain.py      # data/campaigns の該当する戦役を書き換える

史実で印象的な地形で戦われた地域は、その地域の戦闘を生成するとき、地図をその地形に少し寄せる(packages/generator の
TerrainFeature。乱数の地図はそのままで、川・尾根・高地・大きな町・峠・深い森を足す)。名前は目標の名前になる。
各 build スクリプトは historical_commanders.apply を通るので、そこから apply を呼び、作り直しても消えない。

載せたのは、戦いの名前そのものになっている地形・よく知られた地形だけ(モンテ・カッシーノ、ラピド川、スターリングラードの市街、
エルゼンボルン尾根、ムーズ川の渡河、107高地、嘉数高地、コヒマ、血染めの丘など)。位置・大きさは概略で、史実の地形ではない
(川は両軍の間を横切る・高地と町は守る側の陣地の中、など決まった置き方)。架空の戦役(オリンピック・コロネット)と演習には書かない
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def river(name=None, big=False):
    d = {"kind": "river"}
    if big:
        d["big"] = True
    if name:
        d["name"] = name
    return d


def ridge(name=None):
    return {"kind": "ridge", **({"name": name} if name else {})}


def heights(name=None):
    return {"kind": "heights", **({"name": name} if name else {})}


def city(name=None):
    return {"kind": "city", **({"name": name} if name else {})}


def pass_(name=None):
    return {"kind": "pass", **({"name": name} if name else {})}


def forest(name=None):
    return {"kind": "forest", **({"name": name} if name else {})}


TERRAIN = {
    "italy-1944": {
        "cassino": [heights("モンテ・カッシーノ"), city("カッシーノ")],
        "rapido": [river("ラピド川")],
        "garigliano": [river("ガリリアーノ川", big=True)],
        "ortona": [city("オルトーナ")],
        "alban": [heights("アルバーノ丘陵")],
    },
    "uranus-1942": {
        "stalingrad": [city("スターリングラード")],
        "kalach": [river("ドン川", big=True)],
        "myshkova": [river("ミシュコヴァ川")],
    },
    "blau-1942": {
        "stalingrad": [river("ヴォルガ川", big=True), city("スターリングラード")],
        "voronezh": [river("ドン川", big=True), city("ヴォロネジ")],
    },
    "bulge-1944": {
        "bastogne": [city("バストーニュ")],
        "st-vith": [city("サン=ヴィット")],
        "elsenborn": [ridge("エルゼンボルン尾根")],
        "schnee-eifel": [ridge("シュネー・アイフェル"), forest()],
        "dinant": [river("マース川", big=True)],
    },
    "fall-gelb-1940": {
        "sedan": [river("ムーズ川", big=True), heights("マルフェの森の高地")],
        "dinant": [river("ムーズ川", big=True)],
        "montherme": [river("ムーズ川", big=True), pass_()],
        "albert-canal": [river("アルベール運河")],
        "moerdijk": [river("ホラントディープ", big=True)],
        "grebbe": [heights("グレッベベルフ")],
        "rotterdam": [river("マース川", big=True), city("ロッテルダム")],
    },
    "crete-1941": {
        "maleme": [heights("107高地")],
    },
    "okinawa-1945": {
        "kakazu": [ridge("嘉数高地")],
        "shuri": [heights("前田高地"), city("首里")],
        "yonabaru": [heights("運玉森")],
        "motobu": [heights("八重岳")],
    },
    "imphal-1944": {
        "kohima": [heights("ギャリソン・ヒル")],
        "palel": [pass_("シェナム峠")],
    },
    "guadalcanal-1942": {
        "lunga": [ridge("血染めの丘")],
        "austen": [heights("アウステン山")],
        "matanikau": [river("マタニカウ川")],
    },
    "africa-1942": {
        "ruweisat": [ridge("ルワイサト尾根")],
        "alam-halfa": [ridge("アラム・ハルファ尾根")],
        "tobruk": [city("トブルク")],
    },
    "korea-winter-1950": {
        "koto": [pass_("黄草嶺")],
        "sunchon": [pass_("ガントレットの峠")],
        "anju": [river("清川江", big=True)],
    },
    "korea-1950": {
        "waegwan": [river("洛東江", big=True)],
        "yongsan": [river("洛東江", big=True)],
        "seoul": [river("漢江", big=True), city("ソウル")],
    },
    "sicily-1943": {
        "primosole": [river("シメト川")],
        "nicosia": [heights("トロイーナ")],
    },
    "bagration-1944": {
        "berezino": [river("ベレジナ川", big=True)],
        "borisov": [river("ベレジナ川", big=True)],
        "vitebsk": [city("ヴィテプスク")],
    },
    "barbarossa-1941": {
        "brest": [river("ブーク川", big=True), city("ブレスト")],
        "smolensk": [river("ドニエプル川", big=True), city("スモレンスク")],
    },
    "normandy-1944": {
        "caen": [city("カーン")],
        "st-lo": [city("サン=ロー")],
        "mortain": [heights("317高地")],
        "chambois": [heights("262高地")],
    },
    "leyte-1944": {
        "limon": [ridge("首折り尾根")],
    },
    "malaya-1941": {
        "slim-river": [river("スリム川")],
        "kampar": [heights("カンパルの丘")],
        "muar": [river("ムアル川", big=True)],
        "johor-bahru": [river("ジョホール水道", big=True)],
    },
    "moscow-1941": {
        "tula": [city("トゥーラ")],
        "moscow": [city("モスクワ")],
    },
    "loire-1429": {
        "orleans": [river("ロワール川", big=True), city("オルレアン")],
        "tourelles": [river("ロワール川", big=True)],
        "meung": [river("ロワール川", big=True)],
    },
    "austerlitz-1805": {
        "austerlitz": [heights("プラツェン高地")],
        "ulm": [river("ドナウ川", big=True), city("ウルム")],
    },
    "a-go-1944": {
        "saipan-tapochau": [heights("タッポーチョ山")],
    },
    "ichigo-1944": {
        "hengyang": [city("衡陽")],
        "changsha": [river("湘江", big=True), city("長沙")],
    },
}


def apply(data):
    """戦役のデータ(dict)の地域に、史実の地形の寄せを書く。戦役にない地域は飛ばす"""
    table = TERRAIN.get(data.get("id"), {})
    for rid, region in data.get("regions", {}).items():
        region.pop("terrain", None)
        if rid in table:
            region["terrain"] = table[rid]
    return data


def main():
    for p in sorted((ROOT / "data" / "campaigns").glob("*.json")):
        data = json.loads(p.read_text(encoding="utf-8"))
        before = json.dumps(data, ensure_ascii=False)
        apply(data)
        missing = set(TERRAIN.get(data["id"], {})) - set(data["regions"])
        if missing:
            print(f"{p.name}: 地域がない {sorted(missing)}")
        if json.dumps(data, ensure_ascii=False) != before:
            p.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            print(f"書き換え: {p.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
