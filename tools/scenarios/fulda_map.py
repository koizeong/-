"""
フルダ峡谷の概略図(34×30km・400m のセル)。フルダ峡谷 1980(build_fulda_1980_08_04.py)と 1962(build_fulda_1962_10_27.py)で共用する。
地名の位置は記憶の緯度経度の概略、地形は概略(史実の地形ではない)。
"""

from collections import OrderedDict as L

from common import Sketch

# 34km × 30km(400m のセル 85 × 75)。真ん中はヒュンフェルトの南東
S = Sketch(origin=(50.655, 9.830), cols=85, rows=75, cell=400)


def at(lat, lon):
    return S.at(lat, lon)


PLACES = L(
    [
        ("fulda", ("フルダ(道の分かれ)", 50.553, 9.675)),
        ("petersberg", ("ペータースベルク(フルダの東の丘)", 50.562, 9.722)),
        ("huenfeld", ("ヒュンフェルト", 50.672, 9.766)),
        ("burghaun", ("ブルクハウン", 50.698, 9.727)),
        ("rasdorf", ("ラスドルフ", 50.718, 9.902)),
        ("alpha", ("監視所アルファ(国境)", 50.717, 9.948)),
        ("eiterfeld", ("アイターフェルト", 50.767, 9.800)),
        ("hilders", ("ヒルダース", 50.571, 9.999)),
        ("tann", ("タン", 50.643, 10.022)),
        ("milseburg", ("ミルゼブルク(レーンの山)", 50.545, 9.902)),
        ("hofbieber", ("ホーフビーバー", 50.587, 9.836)),
        ("geisa", ("ガイザ(東独)", 50.716, 9.985)),
    ]
)
P = {k: at(v[1], v[2]) for k, v in PLACES.items()}

S.terrain("H", "hill")
S.terrain("F", "forest")
S.terrain("T", "town")
S.terrain("R", "river")
# 南東はレーンの山地(森と高地。概略)、北東はラスドルフの北の丘、西はフルダ川の谷。フルダの盆地とヒュンフェルトの谷は開けている
S.rect(at(50.520, 9.860), at(50.600, 10.070), "H")
S.rect(at(50.535, 9.930), at(50.585, 10.010), "F")
S.mark(P["milseburg"], "F", 2)
S.rect(at(50.740, 9.840), at(50.790, 9.960), "H")
S.rect(at(50.755, 9.870), at(50.790, 9.930), "F")
S.rect(at(50.620, 9.600), at(50.700, 9.640), "F")
S.line([at(50.630, 9.850), at(50.660, 9.880), at(50.690, 9.860)], "F", 2)
# フルダ川(フルダから北へ)とハウネ川(ヒュンフェルトを北へ)。どちらも小さな川
S.line([at(50.520, 9.690), at(50.553, 9.668), at(50.620, 9.655), at(50.700, 9.665), at(50.790, 9.685)], "R", 0)
S.line([at(50.560, 9.790), at(50.620, 9.780), at(50.672, 9.758), at(50.720, 9.745), at(50.790, 9.760)], "R", 0)
S.mark(P["fulda"], "T", 3)
for k in ("petersberg", "huenfeld", "burghaun", "rasdorf", "eiterfeld", "hilders", "tann", "hofbieber", "geisa"):
    S.mark(P[k], "T", 1 if k in ("huenfeld",) else 0)
S.fill_terrain(seed=1980080401, hill=0.06, forest=0.10, scale_m=2500, keep=list(P.values()))

for k in P:
    S.node(k, P[k])
EDGES = {
    "e_edge": S.snap((S.width, P["geisa"][1])),
    "ne_edge": S.snap((S.width, S.height - 2000)),
    "se_edge": S.snap((S.width, P["tann"][1])),
    "s_edge": S.snap((P["milseburg"][0] - 4000, 0)),
    "sw_edge": S.snap((0, P["fulda"][1] - 3000)),
    "w_edge": S.snap((0, P["burghaun"][1])),
    "n_edge": S.snap((P["eiterfeld"][0] - 6000, S.height)),
}
for k, p in EDGES.items():
    S.node(k, p)
for a, b in [
    # 国道84号(ガイザ〜ラスドルフ〜ヒュンフェルト)と国道27号(フルダ〜ヒュンフェルト〜北)
    ("e_edge", "geisa"), ("geisa", "alpha"), ("alpha", "rasdorf"), ("rasdorf", "huenfeld"), ("huenfeld", "burghaun"), ("burghaun", "n_edge"),
    ("huenfeld", "petersberg"), ("petersberg", "fulda"), ("fulda", "sw_edge"), ("burghaun", "w_edge"), ("fulda", "s_edge"),
    ("rasdorf", "eiterfeld"), ("eiterfeld", "ne_edge"), ("eiterfeld", "burghaun"),
    ("se_edge", "tann"), ("tann", "hilders"), ("hilders", "hofbieber"), ("hofbieber", "petersberg"), ("tann", "rasdorf"), ("hofbieber", "huenfeld"),
    ("milseburg", "hofbieber"), ("milseburg", "hilders"),
]:
    S.road(a, b)
