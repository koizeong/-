#!/usr/bin/env python3
"""
戦役の地域の史実の地形の寄せ(ユーザー判断 2026-12)。

    python3 tools/campaigns/historical_terrain.py      # data/campaigns の該当する戦役を書き換える

史実で印象的な地形で戦われた地域は、その地域の戦闘を生成するとき、地図をその地形に少し寄せる(packages/generator の
TerrainFeature。乱数の地図はそのままで、川・尾根・高地・大きな町・峠・深い森を足す)。名前は目標の名前になる。
各 build スクリプトは historical_commanders.apply を通るので、そこから apply を呼び、作り直しても消えない。

載せたのは、戦いの名前そのものになっている地形・よく知られた地形だけ(モンテ・カッシーノ、ラピド川、スターリングラードの市街、
エルゼンボルン尾根、ムーズ川の渡河、107高地、嘉数高地、コヒマ、血染めの丘など)。位置・大きさは概略で、史実の地形ではない
(既定は 川は両軍の間を横切る・高地と町は守る側の陣地の中。地形の並びがほぼ決まる場所=シンガポール・スターリングラード・
カッシーノなどは、攻める側から見た奥行き at・横 across・大きさ size で並びを書く)。架空の戦役(オリンピック・コロネット)と演習には書かない
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def _f(kind, name=None, at=None, across=None, size=None, **extra):
    d = {"kind": kind, **extra}
    if at is not None:
        d["at"] = at
    if across is not None:
        d["across"] = across
    if size is not None:
        d["size"] = size
    if name:
        d["name"] = name
    return d


def river(name=None, big=False, **kw):
    return _f("river", name, **({"big": True} if big else {}), **kw)


def ridge(name=None, **kw):
    return _f("ridge", name, **kw)


def heights(name=None, **kw):
    return _f("heights", name, **kw)


def city(name=None, **kw):
    return _f("city", name, **kw)


def pass_(name=None, **kw):
    return _f("pass", name, **kw)


def forest(name=None, **kw):
    return _f("forest", name, **kw)


# at=攻める側の端からの奥行きの割合(守る側の陣地は 0.6〜0.9)、across=横の位置、size=大きさの倍率。
# 地形の並びがほぼ決まる場所は、攻める側から見た並びで書く(例:シンガポール=水道を渡り、ブキ・ティマ高地、奥に市街)
TERRAIN = {
    "italy-1944": {
        # ラピド川を渡り、山の麓の町、その上の修道院の山
        "cassino": [river("ラピド川", at=0.4), city("カッシーノ", at=0.56), heights("モンテ・カッシーノ", at=0.72, size=1.3)],
        "rapido": [river("ラピド川", at=0.45)],
        "garigliano": [river("ガリリアーノ川", big=True, at=0.4)],
        "ortona": [city("オルトーナ", at=0.65, size=1.5)],
        "alban": [heights("アルバーノ丘陵", at=0.7, size=1.5)],
    },
    "uranus-1942": {
        # ヴォルガ川を背にした市街の廃墟
        "stalingrad": [city("スターリングラード", at=0.78, size=3), river("ヴォルガ川", big=True, at=0.92)],
        "kalach": [river("ドン川", big=True, at=0.5)],
        "myshkova": [river("ミシュコヴァ川", at=0.5)],
    },
    "blau-1942": {
        "stalingrad": [city("スターリングラード", at=0.78, size=3), river("ヴォルガ川", big=True, at=0.92)],
        "voronezh": [river("ドン川", big=True, at=0.45), city("ヴォロネジ", at=0.7, size=2)],
    },
    "market-garden-1944": {
        # 低い牧草地を走る堤の道と、運河・大河の橋。ナイメーヘンの東のフルースベーク高地とライヒスヴァルトの森
        "son": [river("ウィルヘルミナ運河", at=0.5)],
        "best": [river("ウィルヘルミナ運河", at=0.5)],
        "veghel": [river("ザイト・ウィレムスファールト運河", at=0.5)],
        "grave": [river("マース川", big=True, at=0.5)],
        "mook": [river("マース・ワール運河", at=0.5)],
        "nijmegen": [river("ワール川", big=True, at=0.7), city("ナイメーヘン", at=0.5)],
        "arnhem": [river("ネーデルライン川", big=True, at=0.6), city("アルンヘム", at=0.75)],
        "driel": [river("ネーデルライン川", big=True, at=0.8)],
        "oosterbeek": [city("オーステルベーク", at=0.6)],
        "groesbeek": [heights("フルースベーク高地", at=0.6, size=1.5)],
        "reichswald": [forest("ライヒスヴァルト")],
    },
    "rhine-ruhr-1945": {
        # ヴェーゼル・リースのライン渡河(プランダー作戦)、ディールスフォルトの森への降下(ヴァーシティ作戦)、
        # ルール工業地帯の大きな町、ジーク川、ザウアーラントの高地
        "xanten": [river("ライン川", big=True, at=0.5)],
        "rheinberg": [river("ライン川", big=True, at=0.5)],
        "wesel": [river("ライン川", big=True, at=0.3), city("ヴェーゼル", at=0.6)],
        "diersfordt": [forest("ディールスフォルトの森")],
        "dorsten": [river("リッペ川", at=0.5)],
        "duisburg": [city("デュースブルク", at=0.5, size=1.5)],
        "essen": [city("エッセン", at=0.5, size=1.5)],
        "dortmund": [city("ドルトムント", at=0.5, size=1.5)],
        "wuppertal": [city("ヴッパータール", at=0.5)],
        "siegburg": [river("ジーク川", at=0.4)],
        "winterberg": [heights("ザウアーラントの高地", at=0.5, size=1.5)],
        "kassel": [city("カッセル", at=0.6)],
    },
    "berlin-1945": {
        # オーダーブルフの低地とゼーロウ高地の斜面、シュプレー川を背にした市街
        "seelow": [heights("ゼーロウ高地", at=0.6, size=1.5)],
        "berlin": [city("ベルリン", at=0.6, size=3), river("シュプレー川", at=0.75)],
        "frankfurt": [river("オーダー川", big=True, at=0.35), city("フランクフルト", at=0.7)],
        "cottbus": [river("ナイセ川", at=0.25), city("コットブス", at=0.75)],
        "spremberg": [river("シュプレー川", at=0.5)],
        "schwedt": [river("オーダー川", big=True, at=0.3)],
        "halbe": [forest("ハルベの森")],
        "torgau": [river("エルベ川", big=True, at=0.6)],
    },
    "manstein-1943": {
        # ハリコフの市街と北ドネツ川
        "kharkov": [city("ハリコフ", at=0.7, size=2)],
        "chuguev": [river("北ドネツ川", at=0.5)],
        "izyum": [river("北ドネツ川", at=0.5)],
        "belgorod": [river("北ドネツ川", at=0.4), city("ベルゴロド", at=0.7)],
        "zaporozhye": [river("ドニエプル川", big=True, at=0.8)],
        "dnepropetrovsk": [river("ドニエプル川", big=True, at=0.8)],
    },
    "meuse-argonne-1918": {
        # モンフォコンの丘、クリームヒルト陣地のロマーニュ・キュネルの高地(コート・ダム・マリー)、アルゴンヌの森とエール川、ムーズ川
        "montfaucon": [heights("モンフォコンの丘", at=0.6)],
        "romagne": [heights("コート・ダム・マリー", at=0.6)],
        "cunel": [heights("キュネルの高地", at=0.6), forest("ボワ・ド・ラ・ペルティエ")],
        "argonne": [forest("アルゴンヌの森")],
        "grandpre": [forest("アルゴンヌの森"), river("エール川", at=0.4)],
        "varennes": [river("エール川", at=0.5)],
        "exermont": [river("エール川", at=0.3)],
        "barricourt": [heights("バリクールの高地", at=0.6)],
        "dun": [river("ムーズ川", big=True, at=0.5)],
        "stenay": [river("ムーズ川", big=True, at=0.5)],
        "meuseheights": [river("ムーズ川", big=True, at=0.2), ridge("ムーズ高地", at=0.65)],
        "sedan": [river("ムーズ川", big=True, at=0.5), city("セダン", at=0.7)],
    },
    "michael-1918": {
        # ソンム川・クロザ運河の線とアンクル川。1916年の戦場の砲弾穴は地形の傾向では表せない
        "peronne": [river("ソンム川", big=True, at=0.5), city("ペロンヌ", at=0.7)],
        "ham": [river("ソンム川", at=0.5)],
        "tergnier": [river("クロザ運河", at=0.45)],
        "albert": [river("アンクル川", at=0.5), city("アルベール", at=0.7)],
        "amiens": [city("アミアン", at=0.75, size=2)],
        "moreuil": [river("アヴル川", at=0.5), forest("モルイユの森")],
    },
    "bulge-1944": {
        # 道の集まる町と、まわりの森
        "bastogne": [city("バストーニュ", at=0.55, size=1.5), forest()],
        "st-vith": [city("サン=ヴィット", at=0.6), forest()],
        # 森を抜けた先の尾根
        "elsenborn": [forest(), ridge("エルゼンボルン尾根", at=0.72)],
        "schnee-eifel": [ridge("シュネー・アイフェル", at=0.6), forest()],
        "dinant": [river("マース川", big=True, at=0.55)],
    },
    "fall-gelb-1940": {
        # ムーズ川を渡り、マルフェの高地
        "sedan": [river("ムーズ川", big=True, at=0.42), heights("マルフェの高地", at=0.62)],
        "dinant": [river("ムーズ川", big=True, at=0.45)],
        # 深い谷のムーズ川
        "montherme": [river("ムーズ川", big=True, at=0.45), pass_(at=0.5)],
        "albert-canal": [river("アルベール運河", at=0.45)],
        "moerdijk": [river("ホラントディープ", big=True, at=0.5)],
        "grebbe": [heights("グレッベベルフ", at=0.62)],
        "rotterdam": [river("マース川", big=True, at=0.5), city("ロッテルダム", at=0.7, size=2)],
    },
    "burma-1945": {
        # イラワジ川の渡河(ミンム・ンガズン・ニャウンウーは千数百m の大河)、マンダレー・ヒルと市街、メイクテーラの湖に挟まれた町
        "myinmu": [river("イラワジ川", at=0.35, big=True)],
        "sagaing": [river("イラワジ川", at=0.35, big=True)],
        "nyaungu": [river("イラワジ川", at=0.35, big=True)],
        "mandalay": [heights("マンダレー・ヒル", at=0.55), city("マンダレー", at=0.75, size=2.0)],
        "meiktila": [city("メイクテーラ", at=0.6, size=1.2)],
    },
    "philippines-1941": {
        # バターン:ナティブ山とサマット山が半島を分ける。カルンピットはパンパンガ川の橋。マニラは大きな市街
        "abucay": [heights("ナティブ山", at=0.7, size=1.3)],
        "orion": [heights("サマット山", at=0.7, size=1.2)],
        "calumpit": [river("パンパンガ川", at=0.5, big=True)],
        "manila": [city("マニラ", at=0.7, size=2.5)],
    },
    "crete-1941": {
        "maleme": [heights("107高地", at=0.6)],
    },
    "okinawa-1945": {
        "kakazu": [ridge("嘉数高地", at=0.55)],
        # 前田高地の尾根を越えると首里の高み
        "shuri": [ridge("前田高地", at=0.5), heights("首里", at=0.78, size=1.3)],
        "naha": [city("那覇", at=0.65, size=1.5)],
        "yonabaru": [heights("運玉森", at=0.65)],
        "motobu": [heights("八重岳", at=0.68, size=1.5)],
    },
    "imphal-1944": {
        # ディマプール道の鞍部の上の丘
        "kohima": [pass_(at=0.55), heights("ギャリソン・ヒル", at=0.66, size=0.8)],
        "palel": [pass_("シェナム峠")],
    },
    "guadalcanal-1942": {
        # 密林から飛行場の南の尾根へ
        "lunga": [ridge("血染めの丘", at=0.6)],
        "austen": [heights("アウステン山", size=1.3)],
        "matanikau": [river("マタニカウ川", at=0.5)],
    },
    "africa-1942": {
        "ruweisat": [ridge("ルワイサト尾根")],
        "alam-halfa": [ridge("アラム・ハルファ尾根")],
        "tobruk": [city("トブルク", at=0.75)],
    },
    "korea-winter-1950": {
        "koto": [pass_("黄草嶺")],
        "sunchon": [pass_("ガントレットの峠")],
        "anju": [river("清川江", big=True, at=0.5)],
    },
    "korea-spring-1951": {
        # 臨津江を渡って丘の陣地へ。加平は谷の両側の高地(677高地・504高地)
        "choksong": [river("臨津江", at=0.45)],
        "munsan": [river("臨津江", at=0.45)],
        "kapyong": [heights("677高地", at=0.6, size=1.2)],
        "hyonni": [river("昭陽江", at=0.5)],
        "seoul": [city("ソウル", at=0.7, size=2.5)],
    },
    "korea-1950": {
        "waegwan": [river("洛東江", big=True, at=0.45)],
        "yongsan": [river("洛東江", big=True, at=0.45)],
        # 漢江を渡って市街
        "seoul": [river("漢江", big=True, at=0.38), city("ソウル", at=0.68, size=2.5)],
    },
    "sicily-1943": {
        "primosole": [river("シメト川", at=0.5)],
        "nicosia": [heights("トロイーナ", at=0.65, size=1.3)],
    },
    "bagration-1944": {
        "berezino": [river("ベレジナ川", big=True, at=0.5)],
        "borisov": [river("ベレジナ川", big=True, at=0.5)],
        "vitebsk": [city("ヴィテプスク", at=0.65, size=1.5)],
    },
    "barbarossa-1941": {
        # ブーク川の国境の向こうの要塞の町
        "brest": [river("ブーク川", big=True, at=0.3), city("ブレスト", at=0.6, size=1.5)],
        "smolensk": [city("スモレンスク", at=0.6, size=1.5), river("ドニエプル川", big=True, at=0.8)],
    },
    "normandy-1944": {
        "caen": [city("カーン", at=0.65, size=2)],
        "st-lo": [city("サン=ロー", at=0.68)],
        "mortain": [heights("317高地", at=0.62)],
        "chambois": [heights("262高地", at=0.6)],
    },
    "leyte-1944": {
        "limon": [ridge("首折り尾根", at=0.58)],
    },
    "malaya-1941": {
        # 半島の南端の町と、背にしたジョホール水道
        "johor-bahru": [city("ジョホールバル", at=0.62), river("ジョホール水道", big=True, at=0.9)],
        # 水道を渡り、ブキ・ティマ高地、奥に市街
        "singapore": [river("ジョホール水道", big=True, at=0.3), heights("ブキ・ティマ高地", at=0.6), city("シンガポール", at=0.85, size=2.5)],
        # 道路を突進した先の橋
        "slim-river": [river("スリム川", at=0.75)],
        "kampar": [heights("カンパルの丘", at=0.62, size=1.5)],
        "muar": [river("ムアル川", big=True, at=0.45)],
    },
    "moscow-1941": {
        "tula": [city("トゥーラ", at=0.65, size=1.5)],
        "moscow": [city("モスクワ", at=0.7, size=3)],
    },
    "loire-1429": {
        # 北岸の町と、背のロワール川の橋
        "orleans": [city("オルレアン", at=0.62, size=1.5), river("ロワール川", big=True, at=0.85)],
        # 南岸の砦と、背の橋
        "tourelles": [river("ロワール川", big=True, at=0.8)],
        "meung": [river("ロワール川", big=True, at=0.6)],
    },
    "austerlitz-1805": {
        "austerlitz": [heights("プラツェン高地", at=0.55, size=1.5)],
        "ulm": [city("ウルム", at=0.65), river("ドナウ川", big=True, at=0.85)],
    },
    "a-go-1944": {
        "saipan-tapochau": [heights("タッポーチョ山", size=1.5)],
    },
    "ichigo-1944": {
        "hengyang": [city("衡陽", at=0.62, size=1.5), river("湘江", big=True, at=0.85)],
        "changsha": [city("長沙", at=0.62, size=1.5), river("湘江", big=True, at=0.85)],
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
