"""
無線の少なかった軍の編制表(連絡の決まり。docs/research/command-comms.md の5)。

第二次大戦のルールパック(ww1-korea)の連絡の決まりは試し(optIn)で、編制表に radio を書かなければ無線ありとみなす
(defaultRadio)。ここに挙げた編制表だけ radio: false を書き、観測射撃の修正が電話線と伝令に頼る。
「無線」は、観測した者が砲兵へ修正を無線で送れたか(前進観測班・中隊までの無線)の大まかな目安。

TODO(要裏取り):軍・年ごとの割り当ては一般に言われる傾向で、編制表ごとの無線機の数は確かめていない。出典候補:
  ソ連:Glantz『Colossus Reborn』(無線機の不足と有線への依存)、Sharp『Soviet Order of Battle』
  日本:TM-E 30-480 Handbook on Japanese Military Forces(1944、通信の章)
  仏・伊・ベルギー・オランダ・ノルウェー・国民政府軍:各国の通信の資料(未確認)
  朝鮮人民軍・志願軍:Appleman『South to the Naktong』、Spurr『Enter the Dragon』(ラッパ・笛・伝令)
  1918年:各国とも観測は電話線と伝令(docs/research/ww1-vs-ww2-units.md)
"""

# ID の頭(この頭で始まる陸の編制表はみな無線なし)
NO_RADIO_PREFIXES = ("jp-", "jp_", "kp-", "cn-", "fr-", "it-", "roc-", "no-", "be-", "nl-", "su_")
# ソ連:1944年の戦車・自走砲は無線あり(戦車にはほぼ行き渡った)。ほかのソ連の編制表は無線なし
SU_RADIO = {"su-tank-bde-1944", "su-heavy-tank-regt-1944", "su-sp-regt-su76", "su-sp-regt-su122", "su-sp-regt-su85"}


def no_radio(tid: str) -> bool:
    if "1918" in tid:
        return True
    if tid.startswith("su-"):
        return tid not in SU_RADIO
    return tid.startswith(NO_RADIO_PREFIXES)


def apply(toes: dict) -> None:
    """陸の編制表のうち無線の少なかった軍のものに radio: false を書く(艦・航空・戦隊は除く)"""
    for tid, t in toes.items():
        if t.get("ship") or t.get("air") or t.get("naval"):
            continue
        if no_radio(tid):
            t["radio"] = False
