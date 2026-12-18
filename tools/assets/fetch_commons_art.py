#!/usr/bin/env python3
"""
画面の飾りに使う史実の写真・絵を Wikimedia Commons から取り込む(ユーザー判断 2026-11:史実の画像を参考・流用して飾る)。

    python3 tools/assets/fetch_commons_art.py [--only キー,キー] [--force] [--offline]

(--offline は取り込まず、手元の画像で manifest.json の割り当てだけ作り直す)

出力: packages/client/public/art/<キー>.jpg と packages/client/public/art/manifest.json
(画像ごとの題・作者・許諾・出典の URL と、作戦・戦役・戦争の ID → 画像のキー)。

使うのはパブリックドメイン・CC0 の画像だけ(許諾の名前で確かめる。CC BY・CC BY-SA などの帰属や継承の要るものは使わない)。
米軍・米政府の写真(PD-USGov)、英政府の古い写真(PD-UKGov)、古い絵画(PD-old)が主になる。
検索の言葉で候補を探し、許諾が合って横長で十分大きいものの最初を取る。選び直したいときは PICKS に題を直接書く。
Commons への問い合わせは2秒に1回まで(混んでいれば待って繰り返す)。ファイルのページの HTML から許諾を読む。
"""

import html
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "packages/client/public/art"
UA = "StratagemAssetFetcher/0.1 (public-domain art for a strategy game; one request per second)"
WIDTH = 960

# キー → 検索の言葉(または "File:..." で題を直接)。並びは表紙・時代・戦い
TOPICS = {
    "title": "American infantry advance 1944 Signal Corps photograph",
    "ardennes": "Battle of the Bulge 1944 infantrymen snow Signal Corps",
    "bastogne": "101st Airborne Bastogne 1944",
    "st-vith": "7th Armored Division 1944 tank snow",
    "krinkelt": "Elsenborn ridge 1944 infantry",
    "arracourt": "Sherman tank Lorraine 1944 Signal Corps",
    "carentan": "101st Airborne Normandy 1944 paratroopers Signal Corps",
    "normandy": "Normandy 1944 infantry hedgerow",
    "nijmegen": "Operation Market Garden 1944 parachutes Waco gliders landing zone",
    "arras": "Matilda tank France 1940",
    "hannut": "French tank 1940 Somua",
    "cantigny": "Cantigny 1918",
    "chipyong": "Korean War 1951 23rd Infantry Regiment",
    "inchon": "Inchon landing 1950 LST",
    "korea": "Korean War 1950 Marines",
    "midway": "Battle of Midway 1942 Yorktown",
    "coral-sea": "Battle of the Coral Sea Lexington 1942",
    "guadalcanal": "Guadalcanal 1942 Marines",
    "savo": "USS Quincy 1942 Savo",
    "surigao": "USS West Virginia 1944 Leyte",
    "denmark-strait": "HMS Hood battlecruiser 1924 photograph",
    "java-sea": "USS Houston CA-30",
    "malaya": "HMS Prince of Wales 1941",
    "iwo": "Iwo Jima landing February 1945 LVT Marines",
    "okinawa": "Okinawa 1945 Marines",
    "leyte": "Leyte landing 1944",
    "marianas": "Saipan landing June 1944 LVT amphtracs",
    "pacific-carrier": "SBD Dauntless dive bombers 1942 Navy photograph",
    "sicily": "Sicily 1943 landing",
    "italy": "Monte Cassino 1944",
    "africa": "Western Desert 1942 tank",
    "crete": "Crete 1941",
    "norway": "Narvik 1940",
    "eastfront": "Eastern Front 1941 German infantry",
    "burma": "Burma 1944 Chindits",
    "china": "Chinese Nationalist soldiers 1944 Salween",
    "pratzen": "Bataille d'Austerlitz Gérard 1810",
    "austerlitz": "Austerlitz painting 1805",
    "loire": "Joan of Arc siege of Orléans painting",
    "war": "Yalta Conference 1945",
    "naval": "USS Washington BB-56 1942",
    "air": "P-47 Thunderbolt 1944",
    "britain": "Spitfire Mk I 19 Squadron 1940 Battle of Britain",
}

# 作戦(シナリオ)・戦役・戦争の ID → 画像のキー(ないものは時代と種類で画面が選ぶ)
SCENARIOS = {
    "battle-of-britain-1940-08-16": "britain",
    "bastogne-1944-12": "bastogne",
    "bastogne-1944-12-19": "bastogne",
    "st-vith-1944-12-20": "st-vith",
    "krinkelt-rocherath-1944-12-17": "krinkelt",
    "arracourt-1944-09-19": "arracourt",
    "carentan-1944-06-12": "carentan",
    "nijmegen-1944-09-17": "nijmegen",
    "arras-1940-05-21": "arras",
    "hannut-1940-05-12": "hannut",
    "cantigny-1918-05-28": "cantigny",
    "chipyong-ni-1951-02-13": "chipyong",
    "inchon-1950-09-15": "inchon",
    "midway-1942-06-04": "midway",
    "coral-sea-1942-05-08": "coral-sea",
    "savo-1942-08-09": "savo",
    "tassafaronga-1942-11-30": "guadalcanal",
    "guadalcanal-1942-11-14": "naval",
    "edson-ridge-1942-09-12": "guadalcanal",
    "surigao-1944-10-25": "surigao",
    "denmark-strait-1941-05-24": "denmark-strait",
    "java-sea-1942-02-27": "java-sea",
    "malaya-sea-1941-12-10": "malaya",
    "slim-river-1942-01-07": "malaya",
    "iwo-suribachi-1945-02-19": "iwo",
    "ponyri-1943-07-07": "eastfront",
    "prokhorovka-1943-07-12": "eastfront",
    "pratzen-1805-12-02": "pratzen",
}
CAMPAIGNS = {
    "bulge-1944": "ardennes",
    "normandy-1944": "normandy",
    "italy-1944": "italy",
    "sicily-1943": "sicily",
    "africa-1942": "africa",
    "crete-1941": "crete",
    "weserubung-1940": "norway",
    "fall-gelb-1940": "hannut",
    "barbarossa-1941": "eastfront",
    "moscow-1941": "eastfront",
    "blau-1942": "eastfront",
    "uranus-1942": "eastfront",
    "bagration-1944": "eastfront",
    "malaya-1941": "malaya",
    "guadalcanal-1942": "guadalcanal",
    "leyte-1944": "leyte",
    "a-go-1944": "marianas",
    "okinawa-1945": "okinawa",
    "olympic-1945": "okinawa",
    "coronet-1946": "okinawa",
    "imphal-1944": "burma",
    "ichigo-1944": "china",
    "korea-1950": "korea",
    "korea-winter-1950": "chipyong",
    "austerlitz-1805": "austerlitz",
    "loire-1429": "loire",
}
WARS = {"europe-1941": "war"}

# 画像のキーが取れなかった・外したときの代わり(同じ戦域・時期の画像)
ALTERNATES = {
    "nijmegen": "normandy",
    "arracourt": "normandy",
    "carentan": "normandy",
    "marianas": "iwo",
    "china": "air",
    "britain": "air",
    "chipyong": "korea",
    "st-vith": "ardennes",
    "krinkelt": "ardennes",
}

LICENSE_OK = re.compile(r"public domain|^pd|cc0|no restrictions", re.I)
BASE = "https://commons.wikimedia.org"

_last = [0.0]


def get(url):
    """Commons のページを読む(2秒に1回まで。混んでいれば待って繰り返す)。
    API(w/api.php)はこの環境の出口では混雑の返事(429)が続くので、ファイルのページと検索のページの HTML から読む"""
    for attempt in range(6):
        wait = 2.0 - (time.time() - _last[0])
        if wait > 0:
            time.sleep(wait)
        _last[0] = time.time()
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(10 * (attempt + 1))
                continue
            raise
    raise RuntimeError(f"Commons が混んでいて答えません: {url}")


def text_of(h):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", h or ""))).strip()


def search(query):
    q = urllib.parse.urlencode({"search": f"{query} filetype:bitmap", "ns6": 1, "fulltext": 1, "limit": 20})
    page = get(f"{BASE}/wiki/Special:Search?{q}").decode("utf-8")
    seen = []
    for m in re.finditer(r'href="/wiki/(File:[^"#?]+)"', page):
        t = urllib.parse.unquote(html.unescape(m.group(1)))
        if t not in seen:
            seen.append(t)
    return seen


def row(page, key):
    m = re.search(r'id="fileinfotpl_' + key + r'"[^>]*>.*?</td>\s*<td[^>]*>(.*?)</td>', page, re.S)
    return text_of(m.group(1)) if m else ""


def file_info(title):
    """ファイルのページから:許諾(短い名前のすべて)・大きさ・元の画像の URL・作者・説明・日付"""
    try:
        page = get(f"{BASE}/wiki/{urllib.parse.quote(title.replace(' ', '_'))}").decode("utf-8")
    except urllib.error.HTTPError:
        return None
    lics = [text_of(x) for x in re.findall(r'class="licensetpl&#95;short"[^>]*>(.*?)</span>', page, re.S)]
    size = re.search(r"([\d,]+) × ([\d,]+) pixels", page)
    full = re.search(r'<div class="fullImageLink"[^>]*>\s*<a href="([^"?]+)', page)
    if not size or not full:
        return None
    w, h = (int(x.replace(",", "")) for x in size.groups())
    return {
        "licenses": lics,
        "width": w,
        "height": h,
        "url": full.group(1),
        "author": row(page, "aut")[:200],
        "description": row(page, "desc")[:300],
        "date": row(page, "date")[:40],
        "source": f"{BASE}/wiki/{urllib.parse.quote(title.replace(' ', '_'))}",
    }


# 目で確かめて外した画像(的外れ・現代の写真・戦死者・民間人・戦後の宣伝画)
REJECT = set([
    "1st_Cavalry_Division_commemorate_battle_of_Chipyong-ni_150916-A-AB123-001.jpg",
    "1967-05_张思德左.jpg",
    "American_Dead_Carentan_1944.jpg",
    "An_Airworthy_Douglas_SBD_Dauntless_from_1942.jpg",
    "Breitenbush_Loop_Recreation_Area,_Mount_Hood_and_Willamette_National_Forests,_Oregon,_1938._-_NARA_-_299235_(page_1).jpg",
    "Operation_Bring_Them_Home_to_Recover_Fallen_Kapyong_Hero_(9713815).jpg",
    "Operation_Market_Garden_77_(6862256).jpg",
    "Saipan_Civilians_1944.jpg",
    "Troops_of_the_U.S._7th_Armored_Division_camp_near_Verdun,_France,_in_late_Augsut_1944_(148727160).jpg",
    "WWII_armored_soldiers_killed_in_action_honored_with_monument_in_Ley,_France_(9954775).jpg"
])

# 飾りには使わない画像(戦死者・負傷者・遺体・墓・記念碑。画面を飾るものなので)
AVOID = re.compile(r"dead|killed|casualt|wounded|bod(y|ies)|corpse|grave|cemetery|memorial|monument|funeral|execution|prisoners? of war|fallen|repatriat|bring them home|recover|burial|injured|hospital|\bwards?\b", re.I)


def acceptable(fi, title):
    if title.removeprefix("File:") in REJECT or AVOID.search(title) or AVOID.search(fi.get("description", "")):
        return False, None
    lic = next((x for x in fi["licenses"] if LICENSE_OK.search(x)), None)
    ext = title.lower().rsplit(".", 1)[-1]
    return (lic is not None and ext in ("jpg", "jpeg", "png") and fi["width"] >= 800 and fi["width"] >= fi["height"] * 1.15), lic


def thumb_url(full, width):
    """元の画像の URL から、幅 width の縮小版の URL(Commons の決まった形)"""
    m = re.match(r"(https://upload\.wikimedia\.org/wikipedia/commons)/(\w)/(\w\w)/(.+)$", full)
    if not m:
        return full
    base, a, ab, name = m.groups()
    return f"{base}/thumb/{a}/{ab}/{name}/{width}px-{name}"


def pick(key, query):
    titles = [query] if query.startswith("File:") else search(query)[:8]
    for title in titles:
        fi = file_info(title)
        if not fi:
            continue
        ok, lic = acceptable(fi, title)
        if ok:
            return title, fi, lic
    return None


def resolve(table, keys):
    """ID → 画像のキー。キーの画像がなければ代わりの画像(ALTERNATES)"""
    out = {}
    for k, v in table.items():
        v = v if v in keys else ALTERNATES.get(v)
        if v in keys:
            out[k] = v
    return out


def shrink(path):
    """リポジトリを重くしないよう、幅 960 以下・JPEG の質 72 に詰め直す(PIL があるときだけ)"""
    try:
        from PIL import Image
    except ImportError:
        return
    im = Image.open(path)
    if im.mode not in ("RGB", "L"):
        im = im.convert("RGB")
    if im.width > WIDTH:
        im = im.resize((WIDTH, round(im.height * WIDTH / im.width)))
    out = path.with_suffix(".jpg")
    im.save(out, "JPEG", quality=72, optimize=True, progressive=True)
    if out != path:
        path.unlink()
    return out.name


def main():
    args = sys.argv[1:]
    only = set(args[args.index("--only") + 1].split(",")) if "--only" in args else None
    force = "--force" in args
    OUT.mkdir(parents=True, exist_ok=True)
    mpath = OUT / "manifest.json"
    manifest = json.loads(mpath.read_text(encoding="utf-8")) if mpath.exists() else {"images": {}}
    images = manifest.get("images", {})
    offline = "--offline" in args
    for key, query in TOPICS.items():
        if offline:
            break
        if only and key not in only:
            continue
        if key in images and (OUT / images[key]["file"]).exists() and not force:
            continue
        try:
            got = pick(key, query)
        except (urllib.error.URLError, RuntimeError) as e:
            print(f"  {key}: 読めない({e})")
            continue
        if not got:
            print(f"  {key}: パブリックドメインの横長の画像が見つからない({query})")
            continue
        title, fi, lic = got
        # 元の画像は混雑の返事(429)になりやすいので、決まった幅(960)の縮小版を取る
        url = thumb_url(fi["url"], WIDTH)
        try:
            data = get(url)
        except (urllib.error.URLError, RuntimeError) as e:
            print(f"  {key}: 画像を取れない({e})")
            continue
        file = f"{key}.png" if title.lower().endswith(".png") else f"{key}.jpg"
        (OUT / file).write_bytes(data)
        images[key] = {
            "file": file,
            "title": title.removeprefix("File:"),
            "description": fi["description"],
            "author": fi["author"],
            "date": fi["date"],
            "license": lic,
            "source": fi["source"],
        }
        print(f"  {key}: {title}({lic}, {len(data) // 1024}KB)")
    for key, img in images.items():
        f = OUT / img["file"]
        if f.exists() and (f.suffix != ".jpg" or f.stat().st_size > 160_000):
            img["file"] = shrink(f) or img["file"]
    keys = set(images)
    manifest = {
        "note": "tools/assets/fetch_commons_art.py が作る。画像はパブリックドメイン・CC0 だけ。出典は images の source",
        "images": dict(sorted(images.items())),
        "scenarios": resolve(SCENARIOS, keys),
        "campaigns": resolve(CAMPAIGNS, keys),
        "wars": resolve(WARS, keys),
    }
    mpath.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {mpath.relative_to(ROOT)}({len(images)} 枚)")


if __name__ == "__main__":
    main()
