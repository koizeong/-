#!/usr/bin/env python3
"""
効果音の素材を CC0・パブリックドメインの録音から取り込む(ユーザー判断 2026-12:合成の音が安っぽいので差し替える。
OpenGameArt と Wikimedia Commons から。Freesound はキーが要るので使わない)。

    python3 tools/assets/fetch_sfx.py [--cache <取り込んだ元の置き場>] [--offline]

(--offline は取り込まず、置き場にある元の素材から切り出しだけやり直す)

出力: packages/client/public/audio/sfx/<種類>-<番号>.mp3 と manifest.json(種類 → ファイル・素材ごとの音量・出典)。
元の素材は1発ずつ切り出し(撃ち始めを探して頭をそろえる)、大きさをそろえ(いちばん大きな 0.3 秒の平均を -16 dBFS に、山は -1 dBFS まで)、
終わりをなだらかに消して、モノラルの mp3(96kbps)にする。高さを変えた変わり種も作る(同じ素材が続いて聞こえないように)。
一斉射撃(volley)は黒色火薬の1発をいくつかずらして重ねて作る。

使うのは CC0・パブリックドメインだけ(公開のリポジトリに入るため)。素材ごとの許諾は SOURCES に書き、取り込むときにページで確かめた。
CC BY・CC BY-SA のもの(Commons の Sexton の砲声・プロペラ機の録音、OpenGameArt の Tabasco の銃声=中の許諾の書類が CC BY 3.0)は使わない。
合成のまま残す種類:plane・flak(CC0 の良い録音が見つからない)と画面の音(click・order・turnEnd・alert・victory・defeat)。

要るもの: ffmpeg、numpy、py7zr(.7z を開く)。OpenGameArt・Commons への問い合わせは2秒に1回まで。
"""

import argparse
import io
import json
import subprocess
import sys
import time
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "packages/client/public/audio/sfx"
UA = "StratagemAssetFetcher/0.1 (CC0 sound effects for a strategy game; one request per two seconds)"
SR = 44100

OGA = "https://opengameart.org/sites/default/files/"


def commons(name):
    import hashlib

    h = hashlib.md5(name.encode()).hexdigest()
    return f"https://upload.wikimedia.org/wikipedia/commons/{h[0]}/{h[:2]}/{urllib.parse.quote(name)}"


# 素材:キー → 取り込む URL・題・作者・許諾・ページ。archive は書庫の中のファイル
SOURCES = {
    "firearm": {
        "url": OGA + "Prepared%20SFX%20Library.7z",
        "title": "The Free Firearm Sound Library",
        "author": "bart(The Free Firearm Sound Library)",
        "license": "CC0",
        "page": "https://opengameart.org/content/the-free-firearm-sound-library",
    },
    "naval": {
        "url": OGA + "qubodup-NavalBattleSoundSet-cc0_0.7z",
        "title": "Tiny Naval Battle Sounds Set",
        "author": "qubodup(Iwan Gabovitch。米軍の映像とパブリックドメインの録音から)",
        "license": "CC0",
        "page": "https://opengameart.org/content/tiny-naval-battle-sounds-set",
    },
    "blackpowder": {
        "url": OGA + "Black%20Powder.wav",
        "title": "Gunshots(Black Powder)",
        "author": "kurt",
        "license": "CC0",
        "page": "https://opengameart.org/content/gunshots",
    },
    "cannonfire": {
        "url": OGA + "cannon_fire_1.ogg",
        "title": "Battle at sea(cannon_fire_1)",
        "author": "Thimras",
        "license": "CC0",
        "page": "https://opengameart.org/content/battle-at-sea",
    },
    "cannonhit": {
        "url": OGA + "cannon_hit_1.ogg",
        "title": "Battle at sea(cannon_hit_1)",
        "author": "Thimras",
        "license": "CC0",
        "page": "https://opengameart.org/content/battle-at-sea",
    },
    "cannonmiss": {
        "url": OGA + "cannon_miss_1.ogg",
        "title": "Battle at sea(cannon_miss_1)",
        "author": "Thimras",
        "license": "CC0",
        "page": "https://opengameart.org/content/battle-at-sea",
    },
    "shipdestroyed": {
        "url": OGA + "ship_destroyed_1.ogg",
        "title": "Battle at sea(ship_destroyed_1)",
        "author": "Thimras",
        "license": "CC0",
        "page": "https://opengameart.org/content/battle-at-sea",
    },
    "chunky": {
        "url": OGA + "Chunky%20Explosion.mp3",
        "title": "Chunky Explosion",
        "author": "Joth",
        "license": "CC0",
        "page": "https://opengameart.org/content/chunky-explosion",
    },
    "far": {
        "url": OGA + "explosion_somewhere_far.mp3",
        "title": "Explosion somewhere far",
        "author": "pauliuw",
        "license": "CC0",
        "page": "https://opengameart.org/content/explosion-somewhere-far",
    },
    "muffled": {
        "url": OGA + "NenadSimic%20-%20Muffled%20Distant%20Explosion.wav",
        "title": "Muffled Distant Explosion",
        "author": "NenadSimic",
        "license": "CC0",
        "page": "https://opengameart.org/content/muffled-distant-explosion",
    },
    "explosion10": {
        "url": commons("Explosion_10.ogg"),
        "title": "Explosion 10",
        "author": "tcpp(Wikimedia Commons。作者がパブリックドメインに)",
        "license": "パブリックドメイン",
        "page": "https://commons.wikimedia.org/wiki/File:Explosion_10.ogg",
    },
}

FIRE = "Prepared SFX Library/"
NAVAL = "qubodup-NavalBattleSoundSet-cc0/"

# 種類 → 切り出し。src=素材・member=書庫の中・o=何発目の撃ち始めか(または at=秒)・len=長さ(秒)・rate=高さ(再生の速さ)
CLIPS = {
    "rifle": [
        {"src": "firearm", "member": FIRE + "Mosin Nagant/M_21P.wav", "o": 0, "len": 1.4},
        {"src": "firearm", "member": FIRE + "Mosin Nagant/M_26P.wav", "o": 1, "len": 1.4},
        {"src": "firearm", "member": FIRE + "Arisaka/E_25P.wav", "o": 0, "len": 1.4},
        {"src": "firearm", "member": FIRE + "Arisaka/E_18P.wav", "o": 1, "len": 1.4},
        {"src": "firearm", "member": FIRE + "1917/B_24P.wav", "o": 0, "len": 1.4},
    ],
    "mg": [
        {"src": "firearm", "member": FIRE + "AK-47/C_27P.wav", "o": 0, "len": 1.8, "rate": 0.85},
        {"src": "firearm", "member": FIRE + "PPSh/P_18P.wav", "o": 1, "len": 1.8, "rate": 0.85},
        {"src": "firearm", "member": FIRE + "AK-47/C_29P.wav", "o": 0, "len": 1.8, "rate": 0.9},
        {"src": "firearm", "member": FIRE + "AK-47/C_34P.wav", "o": 1, "len": 1.8, "rate": 0.9},
        {"src": "firearm", "member": FIRE + "Carl Gustav M45/G_33P.wav", "o": 0, "len": 1.8, "rate": 0.85},
    ],
    "cannon": [
        {"src": "naval", "member": NAVAL + "GunShot.wav", "o": 0, "len": 1.0, "rate": 1.15},
        {"src": "naval", "member": NAVAL + "GunShot.wav", "o": 0, "len": 1.0, "rate": 1.3},
        {"src": "cannonfire", "o": 0, "len": 2.2, "rate": 1.1},
    ],
    "naval": [
        {"src": "naval", "member": NAVAL + "GunShotGverb.wav", "o": 0, "len": 2.0},
        {"src": "naval", "member": NAVAL + "GunShotGverb.wav", "o": 0, "len": 2.0, "rate": 0.88},
        {"src": "naval", "member": NAVAL + "GunShot.wav", "o": 0, "len": 1.0, "rate": 0.92},
        {"src": "cannonfire", "o": 0, "len": 2.6, "rate": 0.85},
    ],
    "artillery": [
        {"src": "chunky", "o": 0, "len": 2.6},
        {"src": "explosion10", "o": 0, "len": 2.4, "rate": 0.9},
        {"src": "far", "o": 0, "len": 2.4},
        {"src": "muffled", "o": 0, "len": 2.6},
        {"src": "chunky", "o": 0, "len": 2.6, "rate": 0.85},
    ],
    "explosion": [
        {"src": "explosion10", "o": 0, "len": 2.0},
        {"src": "naval", "member": NAVAL + "ExplosionMetal.wav", "o": 0, "len": 1.5},
        {"src": "chunky", "o": 0, "len": 2.2, "rate": 1.12},
        {"src": "cannonhit", "o": 0, "len": 2.0},
    ],
    "bigExplosion": [
        {"src": "shipdestroyed", "at": 0.2, "len": 4.5},
        {"src": "naval", "member": NAVAL + "ExplosionMetalGverb.wav", "o": 0, "len": 1.5, "rate": 0.75},
        {"src": "chunky", "o": 0, "len": 3.2, "rate": 0.75},
    ],
    "splash": [
        {"src": "naval", "member": NAVAL + "Splash.wav", "at": 0.0, "len": 2.2},
        {"src": "naval", "member": NAVAL + "SplashGverb.wav", "at": 0.0, "len": 2.5},
        {"src": "cannonmiss", "at": 0.0, "len": 1.6},
        {"src": "naval", "member": NAVAL + "WaterSurfaceExplosion06.wav", "o": 0, "len": 1.5},
        {"src": "naval", "member": NAVAL + "WaterSurfaceExplosion08.wav", "o": 0, "len": 1.6},
    ],
    "shellHit": [
        {"src": "naval", "member": NAVAL + "ExplosionMetal.wav", "o": 0, "len": 1.5, "rate": 0.9},
        {"src": "cannonhit", "o": 0, "len": 2.4},
        {"src": "naval", "member": NAVAL + "ExplosionMetalGverb.wav", "o": 0, "len": 1.5},
    ],
    "torpedo": [
        {"src": "naval", "member": NAVAL + "WaterSurfaceExplosion01.wav", "o": 0, "len": 2.5, "rate": 0.85},
        {"src": "naval", "member": NAVAL + "WaterSurfaceExplosion02.wav", "o": 0, "len": 2.7, "rate": 0.85},
        {"src": "naval", "member": NAVAL + "WaterSurfaceExplosion04.wav", "o": 0, "len": 2.6, "rate": 0.85},
        {"src": "naval", "member": NAVAL + "WaterSurfaceExplosion07.wav", "o": 0, "len": 2.7, "rate": 0.85},
    ],
    "musket": [
        {"src": "blackpowder", "o": 0, "len": 0.55},
        {"src": "blackpowder", "o": 1, "len": 0.55},
        {"src": "blackpowder", "o": 2, "len": 0.55},
        {"src": "blackpowder", "o": 3, "len": 0.55},
    ],
    # 一斉射撃:黒色火薬の1発を、ずらして重ねる(shots=発数、spread=ずれの幅(秒)、seed=ずらし方)
    "volley": [
        {"src": "blackpowder", "volley": True, "shots": 7, "spread": 0.22, "seed": 1, "len": 1.4},
        {"src": "blackpowder", "volley": True, "shots": 9, "spread": 0.35, "seed": 2, "len": 1.6},
        {"src": "blackpowder", "volley": True, "shots": 6, "spread": 0.15, "seed": 3, "len": 1.3},
    ],
}

# 素材ごとの音量の物差し(切り出しで大きさをそろえた後の、種類どうしの釣り合い)
GAIN = {
    "rifle": 0.45,
    "mg": 0.5,
    "cannon": 0.75,
    "naval": 0.9,
    "artillery": 0.8,
    "explosion": 0.75,
    "bigExplosion": 1.0,
    "splash": 0.6,
    "shellHit": 0.8,
    "torpedo": 1.0,
    "musket": 0.5,
    "volley": 0.75,
}

_last = [0.0]


def get(url):
    for attempt in range(6):
        wait = 2.0 - (time.time() - _last[0])
        if wait > 0:
            time.sleep(wait)
        _last[0] = time.time()
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        try:
            with urllib.request.urlopen(req, timeout=300) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(10 * (attempt + 1))
                continue
            raise
    raise RuntimeError(f"混んでいて答えません: {url}")


def fetch_all(cache, offline):
    cache.mkdir(parents=True, exist_ok=True)
    for key, s in SOURCES.items():
        name = urllib.parse.unquote(s["url"].rsplit("/", 1)[-1])
        dest = cache / name
        if not dest.exists() or dest.stat().st_size == 0:
            if offline:
                sys.exit(f"取り込んでいない素材があります: {name}")
            print("取り込む", name, file=sys.stderr)
            dest.write_bytes(get(s["url"]))
        s["file"] = dest


def raw_of(path):
    return subprocess.run(
        ["ffmpeg", "-v", "error", "-i", "-", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
        input=path,
        capture_output=True,
        check=True,
    ).stdout


def load(src, member=None):
    s = SOURCES[src]
    f = s["file"]
    if member is None:
        data = f.read_bytes()
    elif f.suffix == ".7z":
        # 書庫は置き場の中に1度だけ開く
        d = f.with_suffix("")
        if not d.exists():
            import py7zr

            with py7zr.SevenZipFile(f) as z:
                z.extractall(path=d)
        data = (d / member).read_bytes()
    else:
        data = zipfile.ZipFile(io.BytesIO(f.read_bytes())).read(member)
    return np.frombuffer(raw_of(data), dtype=np.float32).copy()


def envelope(x):
    w = int(SR * 0.005)
    return np.sqrt(np.convolve(x * x, np.ones(w) / w, "same"))


def onsets(x, gap=0.25, rel=0.25):
    """撃ち始め(山の 1/4 を超えたところ。前の音が半分まで下がって gap 秒たってから次を探す)"""
    env = envelope(x)
    th = env.max() * rel
    out, i = [], 0
    while i < len(env):
        if env[i] > th:
            out.append(i)
            k = i
            while k < len(env) and (env[k] > th * 0.5 or (k - i) / SR < gap):
                k += 1
            i = k
            continue
        i += 1
    return out


def resample(x, rate):
    """高さを変える(再生の速さを rate 倍。長さは 1/rate)"""
    if abs(rate - 1) < 1e-6:
        return x
    n = int(len(x) / rate)
    return np.interp(np.arange(n) * rate, np.arange(len(x)), x).astype(np.float32)


def shape(x, length):
    x = x[: int(SR * length)].copy()
    n = len(x)
    fi = min(n, int(SR * 0.003))
    x[:fi] *= np.linspace(0, 1, fi)
    fo = int(n * 0.35)
    x[n - fo :] *= np.linspace(1, 0, fo) ** 2
    return x


def normalize(x):
    win = int(SR * 0.3)
    rms = np.sqrt(np.convolve(x * x, np.ones(win) / win, "valid").max()) if len(x) > win else np.sqrt((x * x).mean())
    x = x * (10 ** (-16 / 20) / max(rms, 1e-6))
    peak = np.abs(x).max()
    lim = 10 ** (-1 / 20)
    if peak > lim:
        x = x * (lim / peak)
    return x


def cut(c):
    x = load(c["src"], c.get("member"))
    if c.get("volley"):
        shots = [shape(x[max(0, o - int(SR * 0.005)) :], 0.45) for o in onsets(x)]
        rng = np.random.default_rng(c["seed"])
        out = np.zeros(int(SR * (c["len"] + 0.1)), dtype=np.float32)
        for i in range(c["shots"]):
            s = resample(shots[i % len(shots)], 0.92 + rng.random() * 0.16)
            at = int(SR * rng.random() * c["spread"]) if i else 0
            g = 0.55 + rng.random() * 0.45
            end = min(len(out), at + len(s))
            out[at:end] += s[: end - at] * g
        return shape(out, c["len"])
    if "o" in c:
        start = max(0, onsets(x)[c["o"]] - int(SR * 0.005))
    else:
        start = int(SR * c["at"])
    rate = c.get("rate", 1.0)
    x = resample(x[start : start + int(SR * c["len"] * rate) + SR], rate)
    return shape(x, c["len"])


def encode(x, dest):
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-",
         "-c:a", "libmp3lame", "-b:a", "96k", str(dest)],
        input=x.astype(np.float32).tobytes(),
        check=True,
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default=str(Path.home() / ".cache/brigade-sfx"))
    ap.add_argument("--offline", action="store_true")
    a = ap.parse_args()
    fetch_all(Path(a.cache), a.offline)
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*.mp3"):
        old.unlink()
    files, used = {}, set()
    for kind, clips in CLIPS.items():
        names = []
        for i, c in enumerate(clips, 1):
            name = f"{kind}-{i}.mp3"
            encode(normalize(cut(c)), OUT / name)
            names.append(name)
            used.add(c["src"])
        files[kind] = names
    credits, seen = [], set()
    for key in SOURCES:
        if key not in used:
            continue
        s = SOURCES[key]
        # 同じページの素材(Battle at sea の4つ)は1行にまとめる
        if s["page"] in seen:
            continue
        seen.add(s["page"])
        title = s["title"].split("(")[0] if s["page"].endswith("battle-at-sea") else s["title"]
        credits.append({"title": title, "author": s["author"], "license": s["license"], "source": s["page"]})
    manifest = {
        "_note": "tools/assets/fetch_sfx.py で作る。CC0・パブリックドメインの録音だけ。plane・flak と画面の音は合成のまま",
        "files": files,
        "gain": GAIN,
        "credits": credits,
    }
    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    total = sum(p.stat().st_size for p in OUT.glob("*.mp3"))
    print(f"{sum(len(v) for v in files.values())} 個・計 {total / 1024:.0f} KB", file=sys.stderr)


if __name__ == "__main__":
    main()
