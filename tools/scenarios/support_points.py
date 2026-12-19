"""支援ポイント(ユーザー判断 2026-12。前の指揮ポイントの作り直し。sim-core の support.ts)。

部隊への命令は使わず、砲撃・航空の要請・近接航空支援・艦砲射撃・空挺降下・伏撃班・橋の爆破と修理だけが1つずつ使う。
陣営ごとに 1ターンに増える数(rules.commandPoints)と、始めの持ち点(rules.supportPointsStart)を決める。
使わなかった分は上限なく持ち越す。

決め方(docs/research/support-points.md。ユーザー判断 2026-12):
- 1ターンの分 = 昼の1ターンに支援を出し切ったときの回数の3分の1(四捨五入、最低1。ユーザー判断 2026-12 で半分から絞った)。回数は sim-core の supportActionsPerTurn:
  砲兵の部隊(増援を含む)は1部隊1回、航空司令部の飛行隊は要請に回せる機 × 1機1日の回数 ÷ 編隊の機数 ÷ 昼のターン数
  (偵察・空輸は1日1回)、前の空と艦砲射撃は1日の回数 ÷ 昼のターン数。
  表は SUPPORT_CALC=1 npx vitest run packages/sim-core/test/support-points-calc.test.ts の出力から作る
- 始めの持ち点:
  - 艦砲射撃が1日に6回以上ある上陸(硫黄島・ジェーラ・仁川・ペリリュー・摺鉢山)の米軍に、艦砲の1日の回数
    (上陸の前の艦砲射撃・準備射撃の厚さ。ユーザー判断で「特に優勢な場合はあらかじめ多めに配り、増える量は通常」)
  - 空挺降下は1回きりなので、降下する部隊の数(マーケット・ガーデン・ナイメーヘン・マレメ)
  - 第一次大戦(ルールパック ww1)は序盤に多め:攻める側は砲兵の部隊の数 × 2(準備砲撃。始めの数ターンは全部の砲兵で撃てる)、
    守る側は砲兵の部隊の数 × 1(対砲兵戦・阻止砲撃)
数は仮置き。各 build スクリプトの書く値をここで上書きする(historical_commanders.apply から呼ぶ)
"""

# シナリオの ID → 陣営 → (1ターンの分, 始めの持ち点)
TABLE = {
    "alam-halfa-1942-08-31": {"ax": (1, 0), "br": (1, 0)},
    "amiens-1918-08-08": {"au": (2, 12), "de": (1, 2)},
    "arnhem-1944-09-18": {"uk": (1, 0), "de": (1, 0)},
    "arracourt-1944-09-19": {"de": (1, 0), "us": (1, 0)},
    "arras-1940-05-21": {"uk": (1, 0), "de": (1, 0)},
    # 米の支給は決め方では2だが、3のまま(2では AI 同士で独の決定的3・米の損耗58〜63%、3では独の限定的3・米30〜43%。
    # 砲兵の多い米軍は支給が縛る。docs/research/support-points.md の4.4)
    "bastogne-1944-12": {"de": (1, 0), "us": (3, 0)},
    # 米の支給は決め方では1だが、3のまま(3分の1にしたとき2では AI 同士で独の勝ち3・米は毎ターン使い切った。砲兵の多い米軍は支給が縛る。
    # docs/research/support-points.md の4・4.4)
    "bastogne-1944-12-19": {"de": (1, 0), "us": (3, 0)},
    "bataan-1942-04-03": {"jp": (1, 0), "fa": (1, 0)},
    "belleau-wood-1918-06-06": {"us": (1, 4), "de": (1, 2)},
    "bobruisk-1944-06-24": {"su": (2, 0), "de": (2, 0)},
    "cambrai-1917-11-20": {"uk": (1, 8), "de": (1, 4)},
    "cantigny-1918-05-28": {"us": (1, 4), "de": (1, 2)},
    "carentan-1944-06-12": {"us": (1, 0), "de": (1, 0)},
    "chipyong-ni-1951-02-13": {"cn": (1, 0), "us": (1, 0)},
    "chongchon-1950-11-25": {"cn": (1, 0), "un": (2, 0)},
    "chosin-1950-11-27": {"un": (1, 0), "cn": (2, 0)},
    "cobra-1944-07-25": {"us": (2, 0), "de": (1, 0)},
    "dubno-1941-06-26": {"de": (2, 0), "su": (1, 0)},
    "edson-ridge-1942-09-12": {"jp": (1, 0), "us": (1, 0)},
    "el-guettar-1943-03-23": {"ax": (1, 0), "us": (2, 0)},
    "fulda-1962-10-27": {"us": (1, 4), "su": (2, 16)},
    "fulda-1980-08-04": {"us": (1, 4), "su": (3, 16)},
    "gazala-1942-05-27": {"ax": (2, 0), "br": (2, 0)},
    "gela-1943-07-11": {"ax": (1, 0), "us": (2, 8)},
    "gembloux-1940-05-14": {"de": (2, 0), "fr": (2, 0)},
    "goodwood-1944-07-18": {"br": (2, 0), "de": (1, 0)},
    "hannut-1940-05-12": {"de": (1, 0), "fr": (1, 0)},
    "hill112-1944-07-10": {"br": (1, 0), "de": (1, 0)},
    "imjin-1951-04-22": {"cn": (1, 0), "uk": (1, 0)},
    "inchon-1950-09-15": {"us": (1, 6), "nk": (1, 0)},
    "isurava-1942-08-26": {"jp": (1, 0), "au": (1, 0)},
    "iwo-jima-1945-02-19": {"us": (3, 10), "jp": (2, 0)},
    "iwo-suribachi-1945-02-19": {"us": (1, 6), "jp": (1, 0)},
    "kapyong-1951-04-23": {"cn": (1, 0), "un": (1, 0)},
    "kasserine-1943-02-19": {"de": (1, 0), "us": (2, 0)},
    "kharkov-1943-03-11": {"de": (1, 0), "su": (1, 0)},
    "korsun-1944-02-16": {"de": (1, 0), "su": (1, 0)},
    "krinkelt-rocherath-1944-12-17": {"us": (1, 0), "de": (1, 0)},
    "kursk-south-1943-07-05": {"de": (2, 0), "su": (2, 0)},
    "lightfoot-1942-10-23": {"br": (2, 0), "ax": (1, 0)},
    "maleme-1941-05-20": {"de": (1, 2), "al": (1, 0)},
    "market-garden-1944-09-17": {"al": (1, 24), "de": (1, 0)},
    "mars-1942-11-25": {"su": (1, 0), "de": (1, 0)},
    "medenine-1943-03-06": {"ax": (1, 0), "br": (1, 0)},
    "meiktila-1945-03-18": {"jp": (1, 0), "br": (1, 0)},
    "messines-1917-06-07": {"br": (2, 12), "de": (1, 4)},
    "michael-1918-03-21": {"de": (2, 12), "uk": (1, 2)},
    "mont-ormel-1944-08-20": {"de": (1, 0), "al": (1, 0)},
    "mortain-1944-08-07": {"de": (1, 0), "us": (2, 0)},
    "naktong-bulge-1950-08-17": {"us": (1, 0), "kp": (1, 0)},
    "nijmegen-1944-09-17": {"us": (1, 6), "de": (1, 0)},
    "nomonhan-1939-07-03": {"jp": (1, 0), "su": (1, 0)},
    "northern-bulge-1944-12-16": {"us": (3, 0), "de": (1, 0)},
    "peleliu-1944-09-15": {"us": (1, 6), "jp": (1, 0)},
    "ponyri-1943-07-07": {"su": (1, 0), "de": (1, 0)},
    "pratzen-1805-12-02": {"fr": (1, 0), "co": (1, 0)},
    "prokhorovka-1943-07-12": {"su": (1, 0), "de": (1, 0)},
    "remagen-1945-03-08": {"us": (1, 0), "de": (1, 0)},
    "saint-mihiel-1918-09-12": {"us": (1, 6), "de": (1, 2)},
    "schmidt-1944-11-02": {"us": (1, 0), "de": (1, 0)},
    "sedan-1940-05-13": {"de": (3, 0), "fr": (2, 0)},
    "seelow-1945-04-16": {"su": (1, 0), "de": (1, 0)},
    "sidi-rezegh-1941-11-21": {"ax": (1, 0), "br": (2, 0)},
    "slim-river-1942-01-07": {"jp": (1, 0), "uk": (1, 0)},
    "somme-1916-07-01": {"br": (2, 12), "de": (1, 4)},
    "st-vith-1944-12-20": {"us": (1, 0), "de": (1, 0)},
    "stalingrad-factories-1942-10-14": {"de": (1, 0), "su": (1, 0)},
    "supercharge-1942-11-02": {"br": (1, 0), "ax": (1, 0)},
    "unsan-1950-11-01": {"cn": (1, 0), "un": (1, 0)},
    "uranus-serafimovich-1942-11-19": {"su": (1, 0), "ax": (1, 0)},
    "vimy-1917-04-09": {"ca": (2, 10), "de": (1, 3)},
    "yelnya-1941-08-30": {"su": (2, 0), "de": (1, 0)},
}


def apply(scenario):
    """シナリオの辞書に支援ポイントを書く(表にないシナリオは何もしない)"""
    t = TABLE.get(scenario.get("id"))
    if not t:
        return scenario
    rules = scenario.setdefault("rules", {})
    rules["commandPoints"] = {side: v[0] for side, v in t.items()}
    start = {side: v[1] for side, v in t.items() if v[1] > 0}
    if start:
        rules["supportPointsStart"] = start
    else:
        rules.pop("supportPointsStart", None)
    return scenario


if __name__ == "__main__":
    import json
    import sys
    from pathlib import Path

    root = Path(__file__).resolve().parents[2]
    for f in sorted((root / "data/scenarios").glob("*.json")):
        d = json.loads(f.read_text(encoding="utf-8"))
        if d.get("id") not in TABLE:
            continue
        apply(d)
        f.write_text(json.dumps(d, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"wrote {f.relative_to(root)}")
    sys.exit(0)
