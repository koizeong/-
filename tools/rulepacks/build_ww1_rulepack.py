#!/usr/bin/env python3
"""
第一次世界大戦のルールパックを作る(ユーザー判断 2026-12:「第一次は戦車の遅さや防御の優位性を事実準拠で実装。第二次と差別化して」)。

    python3 tools/rulepacks/build_ww1_rulepack.py

出力: data/rulepacks/ww1.json

WWI〜朝鮮戦争のルールパック(data/rulepacks/ww1-korea.json)を元に、第一次大戦で違う所だけを書き換える。
戦車の遅さ・故障・擱座・車内の疲れは車両ごとに違うので編制表(breakdown・speedMpm・crewFatigueMultiplier)に書き、
ここには地形の擱座の危険(ditchRisk)と、塹壕の守りの強さを書く。根拠と残りの裏取りは docs/research/ww1-tanks-trenches.md。
"""

import copy
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = json.loads((ROOT / "data/rulepacks/ww1-korea.json").read_text())

rp = copy.deepcopy(BASE)
rp["id"] = "ww1"
rp["name"] = "第一次世界大戦(1914〜1918年)"
rp["notes"] = (
    "第一次大戦の時代ルール(ユーザー判断 2026-12。tools/rulepacks/build_ww1_rulepack.py)。WWI〜朝鮮戦争のルールパックを元に、"
    "塹壕の守りの強さ(深い掩蔽壕で砲撃に耐える・前進しながらの射撃が弱い・陣地への肉薄に大きな力の比)と、"
    "砲弾穴の地帯・戦車の擱座の危険を書き換えた。根拠は docs/research/ww1-tanks-trenches.md"
)

# ---------------------------------------------------------------- 戦役の作戦の層
# 作戦の AI が攻めに出るのに要る戦力比を1.5倍に(始めは1.3倍 → 約2倍)。1918年の西部戦線の攻勢は、攻める正面に
# 師団・砲を大きく集めてから出た(ミヒャエル作戦の初日は攻める正面で独の師団が英の約3倍。docs/research/michael-1918-03.md)。
# 二次大戦と同じ1.3倍では、塹壕の守りに少しずつ攻めかかって負け続けた(docs/research/michael-1918-campaign.md)。倍率は仮置き
rp["campaign"] = {"attackRatioMultiplier": 1.5}

# ---------------------------------------------------------------- 塹壕の守り
# 深い掩蔽壕:ソンム(1916年)の独軍の掩蔽壕は 6〜9m の深さで、7日間の準備砲撃でも第1線の守備隊はほとんど損害を出さず、
# 砲撃が止むと地上へ上がって機関銃で迎えた(Wikipedia「Capture of La Boisselle」ほか。docs/research/ww1-tanks-trenches.md の2)。
# 塹壕陣地(4)・坑道陣地(5)への間接射撃(砲撃・空襲)の倍率を、WWI〜朝鮮の 0.7・0.3 から 0.35・0.2 へ下げる
# (陣地の 0.2・0.12 と掛けて、平地の約7%・2%)。倍率そのものは仮置き TODO(要裏取り):出典候補は Middlebrook『The First Day on the Somme』、
# Griffith『Battle Tactics of the Western Front』。制圧は今までどおり効く(掩蔽壕に籠もって撃ち返せない)
rp["combat"]["indirectEntrenchmentDamageTaken"] = [1, 1, 1, 1, 0.35, 0.2]
# 前進しながらの射撃:1916〜18年の歩兵は小銃と少数の軽機関銃(ルイス・ショーシャ)で、走りながら撃ち返して守り手を抑えることが
# 第二次大戦の分隊の火力と運動より難しかった(歩兵の小隊の軽機関銃は1917年から)。WWI〜朝鮮の 0.7 を 0.5 に(仮置き TODO(要裏取り):
# 出典候補は Griffith 同上、Lupfer『The Dynamics of Doctrine』)
rp["combat"]["combatMoveFirepowerMultiplier"] = 0.5
# 陣地への肉薄:塹壕陣地・坑道陣地に取りつくのに要る力の比を 2.5・3 → 3・3.5 に(仮置き TODO(要裏取り))
rp["combat"]["assault"]["entrenchmentRatioMultiplier"] = [1, 1, 1.5, 2, 3, 3.5]
# 立って前進する歩兵(ユーザー判断 2026-12):1916〜18年の攻撃は、歩兵が横隊で立って無人地帯を歩いて渡り、機関銃の掃射(地面すれすれの
# 弾が帯の全体を払う)の前で大きな損害を出した(ソンムの初日は攻めた兵の約2割=英の損害約5万7千人。docs/research/somme-1916-07.md)。
# 第二次大戦の歩兵は伏せて射撃と運動で進むので、汎用の直接射撃の物差しのままでは攻める側の損害がずっと軽い
# (1918年の独の歩兵連隊が 300m 先の英の旅団を1時間撃って1%)。このステップに動いた歩兵・工兵が直接射撃で受ける損害を multiplier 倍に。
# 浸透(小さな組で地形を伝って進む)は4分の1(小さな組でも無人地帯は渡った。外すとミヒャエル作戦の独の損耗が2〜11%と英の約38,500名に比べて軽すぎた。
# 独の初日の損害は TODO(要裏取り):出典候補は Middlebrook『The Kaiser's Battle』)。倍率は AI 同士の作戦の攻める側の損耗で合わせた仮置き TODO(要裏取り):出典候補は
# Middlebrook『The First Day on the Somme』、Griffith『Battle Tactics of the Western Front』
ADVANCING_MULT = 16.0
rp["combat"]["advancingDamageTaken"] = {"multiplier": ADVANCING_MULT, "branches": ["infantry", "engineer"], "stances": {"infiltrate": ADVANCING_MULT / 4}}

# ---------------------------------------------------------------- 地形
# 擱座の危険(編制表の breakdown.ditchPerKm に掛ける)。ditchPerKm はカンブレーの初日(塹壕の帯を越えた)の擱座から決めたので、
# 塹壕線・砲弾穴の地帯を1、ほかの地形は小さく(仮置き TODO(要裏取り))
DITCH = {"plain": 0.3, "forest": 0.6, "town": 0.4, "hill": 0.5, "river": 1.0, "trench": 1.0}
for k, v in DITCH.items():
    if k in rp["terrain"]:
        rp["terrain"][k]["ditchRisk"] = v
# 砲弾穴の地帯(無人地帯・砲撃で耕された地面):徒歩は遅く、車両はさらに遅い。穴は身を隠す場所になる(陣地の上限2)。
# パッシェンデールでは泥の砲弾穴で戦車が動けなくなった。数値は仮置き TODO(要裏取り)
# 陣地戦の砲は、準備砲撃のために砲側に弾を積んでいた。ミヒャエル作戦の初日に独軍は300万発を超えて撃ち(中:Cambridge『1918 German offensives』)、
# 砲約6,500門・迫撃砲約3,500門(中:Wikipedia)で割ると1門あたり300発ほど。基数(第二次大戦の 100発)を3倍にする(倍率は見立て。TODO(要裏取り):
# 英の公刊戦史の1門あたりの砲側の弾数)。段列の速さ(supply.resupply)は変えない=積んだ弾を撃ち尽くすと続かない
rp["supply"]["shells"]["basicLoadRounds"] = 300

rp["terrain"]["cratered"] = {
    "name": "砲弾穴の地帯",
    "notes": "無人地帯・砲撃で耕された地面(第一次大戦)。徒歩0.6・車両0.25倍、穴が身を隠す場所になり陣地の上限2。戦車の擱座の危険1(数値は仮置き)",
    "entrenchmentCap": 2,
    "speedMultiplier": 0.6,
    "vehicleSpeedMultiplier": 0.25,
    "concealment": 0.9,
    "moveFatigueMultiplier": 1.3,
    "ditchRisk": 1.0,
}

# ---------------------------------------------------------------- 連絡(仮実装。ユーザー判断 2026-12、docs/research/command-comms.md)
# 1918年の歩兵は無線を持たず、塹壕を出ると電話線が切れて伝令・伝書鳩・信号弾に頼った。砲兵の修正の要請は、よくても30分以上かかり
# 200〜300m ずれた(Field Artillery Journal 1935年7〜8月号、仏の実際。docs/research/ww1-vs-ww2-units.md の4.2)。
# ゲームでは命令は遅らせず(回り込み・別働隊はそのまま動く)、観測射撃の修正だけを伝令の足の分遅らせる。電話線から freeM までは遅れず、
# 動いたターンは時速0.6km・止まったターンは時速2.4km で線が追いつく(1ターン止まって線を延ばせば元に戻る)。近くの味方の線まで走ってもよい。
# 古参・精鋭の部隊と、機動戦・猛将の指揮官は自分の判断で戦い続けるので遅れが小さい。数値はすべて仮置き TODO(要裏取り):
# 出典候補は Griffith『Battle Tactics of the Western Front』の信号の章、英の公刊戦史の信号の巻(Priestley『The Signal Service in the European War』)
rp["comms"] = {
    "freeM": 1500,
    "runnerMpm": 60,
    "maxMinutes": 40,
    "wireLayMpm": 10,
    "wireCatchUpMpm": 40,
    "relayM": 2000,
    "trainingMultiplier": {"green": 1.3, "regular": 1.0, "veteran": 0.7, "elite": 0.5},
}
rp["commanders"]["traits"]["mobile"]["commsDelay"] = 0.75
rp["commanders"]["traits"]["mobile"]["description"] += "。任された部隊は伝令を待たずに戦い続ける(連絡の遅れ0.75倍)"
rp["commanders"]["traits"]["aggressive"]["commsDelay"] = 0.9
rp["commanders"]["traits"]["aggressive"]["description"] += "。連絡の遅れ0.9倍"

out = ROOT / "data/rulepacks/ww1.json"
out.write_text(json.dumps(rp, ensure_ascii=False, indent=2) + "\n")
print("wrote", out)
