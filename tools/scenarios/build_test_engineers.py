#!/usr/bin/env python3
"""
工兵の試験シナリオ(工兵の司令部コマンドの手触り・画面の確かめ用。史実ではない)を作る。

    python3 tools/scenarios/build_test_engineers.py

出力: data/scenarios/test-engineers.json

左右対称の試験シナリオ(test-symmetric)に、
- 西軍の後ろ(x=2000〜2250)の南北の大河。東西の道路が渡る所は橋になる(爆破・修理・架橋の試し)
- 両陣営に汎用の工兵大隊を1つずつ
- 東軍が前もって敷いた地雷原(西軍に知られている)と鉄条網(知られていない)
を足したもの。数値は試験の値
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "data/scenarios/test-symmetric.json"
OUT = ROOT / "data/scenarios/test-engineers.json"


def main():
    d = json.loads(SRC.read_text())
    d["id"] = "test-engineers"
    d["name"] = "工兵の試験"
    d["description"] = "左右対称の試験シナリオに、大河・工兵大隊・東軍の地雷原と鉄条網を足したもの。地雷原・障害物・啓開・架橋・橋の爆破と修理を試す。史実ではない。"
    m = d["map"]
    m["legend"]["~"] = "large_river"
    m["rows"] = [r[:8] + "~" + r[9:] for r in m["rows"]]
    d["units"].append({"id": "us-eng", "side": "us", "toe": "engineer_battalion", "x": 1500, "y": 5625, "facing": 90, "name": "西軍工兵大隊"})
    d["units"].append({"id": "de-eng", "side": "de", "toe": "engineer_battalion", "x": 8250, "y": 4625, "facing": 270, "name": "東軍工兵大隊"})
    d["rules"]["obstacles"] = [
        {"id": "de-mf1", "side": "de", "kind": "minefield", "mines": "mixed", "density": "standard", "from": {"x": 6375, "y": 4125}, "to": {"x": 6375, "y": 6125}, "known": True},
        {"id": "de-wire1", "side": "de", "kind": "wire", "from": {"x": 6125, "y": 7625}, "to": {"x": 6125, "y": 8625}},
    ]
    for side in ("us", "de"):
        d["formations"][f"{side}-bde"]["units"].append(f"{side}-eng")
    for dep in d["depots"]:
        dep["engineerT"] = 200
        dep["engineerPerDayT"] = 50
    d.pop("customization", None)
    OUT.write_text(json.dumps(d, ensure_ascii=False, indent=2) + "\n")
    print(f"wrote {OUT}")


if __name__ == "__main__":
    main()
