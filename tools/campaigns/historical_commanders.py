#!/usr/bin/env python3
"""
戦役の師団・軍団・艦隊(formations)の史実の指揮官(ユーザー判断 2026-12。CLAUDE.md の「戦役は未着手」の続き)。

    python3 tools/campaigns/historical_commanders.py      # data/campaigns の該当する戦役を書き換える

各 build スクリプトも apply() を呼ぶので、作り直しても消えない。書いた人は、戦闘ではその上級部隊の指揮官になり、隷下に半分の強さで効く。
書かなかった上級部隊・部隊には、戦役を通して同じ架空の人が付く(戦闘のシナリオの commanderScope)。

載せたのは次の2通りだけ(推測では埋めない):
1. 作戦の史実の指揮官(tools/scenarios/historical_commanders.py)で、調査メモ・検索の要約で役職を確かめた人。その戦役の師団・軍団が同じ部隊で、
   戦役の始めにその職にあった人(バルジ・ノルマンディー)。階級もそこで確かめたものだけ
2. 戦役の調査メモ(docs/research/<戦役>.md)と build スクリプトで、部隊の名前に指揮官として書いてある人(例「第2装甲集団(グデーリアン)」)。
   姓だけ・階級なし(名の表記・その時の階級を確かめていないため)。戦役の途中で替わった人(モスクワの第3装甲集団のホート→ラインハルト)と、
   2人の名前を並べた部隊(第67任務部隊(キャラハン・スコット)・北岸のバスティーユ(タルボット・スケールズ))は書かない
特性はその人の評判からのゲームの設計で、史実の評価ではない。名前を持たない師団・軍団の長は TODO(要裏取り):各戦役の戦闘序列の資料
(Wikipedia の戦闘序列の記事・各国の公刊戦史)で、戦役の始めの長を確かめてから足す
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def cm(name, traits, rank=None, note=None):
    d = {"name": name, "traits": traits}
    if rank:
        d["rank"] = rank
    if note:
        d["note"] = note
    return d


COMMANDERS = {
    # 1. 作戦の史実の指揮官と同じ人(tools/scenarios/historical_commanders.py の出典)
    "bulge-1944": {
        "de-1sspzk": cm("ヘルマン・プリース", ["aggressive"], note="第1SS装甲軍団長"),
        "de-47pzk": cm("リュトヴィッツ", ["aggressive", "mobile"], note="第47装甲軍団長"),
        "de-66k": cm("ヴァルター・ルヒト", ["methodical"], note="第66軍団長"),
        "us-99id": cm("ウォルター・E・ラウアー", ["tenacious"], rank="少将", note="第99歩兵師団長"),
        "us-2id": cm("ウォルター・M・ロバートソン", ["tenacious", "methodical"], rank="少将", note="第2歩兵師団長"),
        "us-106id": cm("アラン・W・ジョーンズ", ["cautious"], rank="少将", note="第106歩兵師団長。18日には師団の掌握を失った"),
        "us-7ad": cm("ロバート・ハスブルック", ["methodical", "tenacious"], rank="准将", note="第7機甲師団長"),
        "us-10ad": cm("W・L・ロバーツ", ["methodical", "tenacious"], rank="大佐", note="第10機甲師団B戦闘団の指揮官"),
        "us-101": cm("アンソニー・マコーリフ", ["tenacious", "inspiring"], rank="准将", note="師団長テイラーの留守に、第101空挺師団を率いた(師団長代理)"),
        "us-82": cm("ジェームズ・ギャヴィン", ["aggressive", "inspiring"], note="第82空挺師団長"),
        "us-30id": cm("リーランド・ホッブス", ["tenacious"], note="第30歩兵師団長"),
        "us-1id": cm("アンドラス", ["methodical"], rank="准将", note="第1歩兵師団長"),
    },
    "normandy-1944": {
        "uk-2army": cm("マイルズ・デンプシー", ["methodical"], rank="中将", note="英第2軍司令官"),
        "ca-2corps": cm("ガイ・シモンズ", ["methodical", "observant"], note="カナダ第2軍団長"),
        "de-pzgw": cm("ハインリヒ・エーベルバッハ", ["methodical", "tenacious"], note="西方装甲集団司令官"),
        "us-8corps": cm("トロイ・ミドルトン", ["methodical", "tenacious"], note="第8軍団長"),
    },
    # 2. 戦役の調査メモ・build スクリプトで部隊の名前に書いてある人(姓だけ)
    "austerlitz-1805": {
        "fr-1": cm("ベルナドット", ["cautious"]),
        "fr-2": cm("マルモン", ["methodical"]),
        "fr-3": cm("ダヴー", ["tenacious", "methodical", "inspiring"]),
        "fr-4": cm("スルト", ["aggressive", "observant"]),
        "fr-5": cm("ランヌ", ["aggressive", "inspiring"]),
        "fr-6": cm("ネイ", ["aggressive", "reckless"]),
        "fr-guard": cm("ベシエール", ["tenacious"]),
        "fr-cav": cm("ミュラ", ["aggressive", "mobile", "reckless"]),
        "fr-7": cm("オージュロー", ["tenacious"]),
        "at-mack-ulm": cm("マック", ["cautious"]),
        "at-jellacic": cm("イェラチッチ", ["cautious"]),
        "at-kienmayer": cm("キーンマイヤー", ["methodical"]),
        "at-johann": cm("ヨハン大公", ["cautious"]),
        "ru-kutuzov": cm("クトゥーゾフ", ["cautious", "observant"]),
        "ru-buxhowden": cm("ブクスヘーヴデン", ["methodical"]),
        "ru-guard": cm("コンスタンチン大公", ["aggressive"]),
        "at-liechtenstein": cm("リヒテンシュタイン公", ["methodical"]),
        "at-karl": cm("カール大公", ["methodical", "observant"]),
    },
    "a-go-1944": {
        "us-tg581": cm("クラーク", ["aggressive"]),
        "us-tg582": cm("モンゴメリー", ["methodical"]),
        "us-tg583": cm("リーヴス", ["methodical"]),
        "us-tg584": cm("ハリル", ["cautious"]),
        "us-tg587": cm("リー", ["gunnery", "methodical"]),
        "jp-force-a": cm("小沢", ["observant", "methodical"]),
        "jp-force-b": cm("城島", ["methodical"]),
        "jp-van": cm("栗田", ["cautious"]),
    },
    "africa-1942": {
        "ff-1bde": cm("ケーニグ", ["tenacious", "inspiring"]),
    },
    "bagration-1944": {
        "su-5gta": cm("ロトミストロフ", ["aggressive", "reckless"]),
        "su-oslik": cm("オスリコフスキー", ["mobile"]),
        "su-pliev": cm("プリーエフ", ["mobile", "aggressive"]),
    },
    "barbarossa-1941": {
        "de-pzg3": cm("ホート", ["methodical", "mobile"]),
        "de-pzg2": cm("グデーリアン", ["aggressive", "mobile"]),
    },
    "burma-1945": {
        # 師団長(Slim『Defeat into Victory』の要約で名の知れた人。姓だけ)
        "uk-17id": cm("コーワン", ["aggressive"]),
        "uk-19id": cm("リース", ["aggressive"]),
        "uk-20id": cm("グレイシー", ["methodical"]),
    },
    "philippines-1941": {
        # 師団長・部隊長(Morton『The Fall of the Philippines』・戦史叢書の要約で名の知れた人。姓だけ)
        "jp-48": cm("土橋", ["methodical"]),
        "jp-16": cm("森岡", ["cautious"]),
        "jp-65": cm("奈良", ["tenacious"]),
        "jp-4": cm("北野", ["methodical"]),
        "fa-phil": cm("ラフ", ["tenacious"]),
        "fa-26cav": cm("ピアース", ["aggressive"]),
        "fa-41": cm("リム", ["tenacious"]),
        "fa-corr": cm("ハワード", ["tenacious"]),
        "fa-tank": cm("ウィーバー", ["mobile"]),
    },
    "crete-1941": {
        "uk-force-d": cm("グレニー", ["tenacious"]),
        "uk-force-c": cm("キング", ["cautious"]),
    },
    "fall-gelb-1940": {
        "de-18army": cm("キュヒラー", ["methodical"]),
        "de-6army": cm("ライヒェナウ", ["aggressive"]),
        "de-guderian": cm("グデーリアン", ["aggressive", "mobile"]),
        "de-reinhardt": cm("ラインハルト", ["mobile"]),
        "de-hoth": cm("ホート", ["methodical", "mobile"]),
        "fr-7army": cm("ジロー", ["aggressive"]),
        "fr-1army": cm("ブランシャール", ["methodical"]),
        "fr-9army": cm("コラプ", ["cautious"]),
        "fr-2army": cm("ンツィジェール", ["cautious"]),
        "fr-4dcr": cm("ド・ゴール", ["aggressive", "inspiring"]),
    },
    "guadalcanal-1942": {
        "us-crutchley": cm("クラッチリー", ["cautious"]),
        "us-tf64": cm("リー", ["gunnery", "methodical"]),
        "us-tf67b": cm("ライト", ["methodical"]),
        "jp-mikawa": cm("三川", ["aggressive", "observant"]),
        "jp-tanaka": cm("田中", ["tenacious", "precise"]),
        "jp-kido": cm("南雲", ["cautious"]),
        "jp-kurita": cm("栗田", ["cautious"]),
        "jp-kakuta": cm("角田", ["aggressive"]),
        "jp-abe": cm("阿部", ["cautious"]),
        "jp-ichiki": cm("一木", ["aggressive", "reckless"]),
        "jp-kawaguchi": cm("川口", ["methodical"]),
        "jp-oka": cm("岡", ["tenacious"]),
    },
    "ichigo-1944": {
        "roc-10army": cm("方先覚", ["tenacious", "inspiring"]),
        "roc-1wa-r": cm("湯恩伯", ["cautious"]),
    },
    "imphal-1944": {
        "jp-33d": cm("柳田", ["cautious"]),
        "jp-yamamoto": cm("山本", ["aggressive"]),
        "jp-15d": cm("山内", ["methodical"]),
        "jp-31d": cm("佐藤", ["tenacious"]),
    },
    "italy-1944": {
        "pl-2corps": cm("アンデルス", ["tenacious", "inspiring"]),
        "de-14army": cm("マッケンゼン", ["methodical"]),
    },
    "leyte-1944": {
        "us-tg772": cm("オルデンドルフ", ["gunnery", "methodical"]),
        "us-tg382": cm("ボーガン", ["methodical"]),
        "us-tg383": cm("シャーマン", ["aggressive"]),
        "us-tg384": cm("デヴィソン", ["methodical"]),
        "us-tg381": cm("マケイン", ["aggressive"]),
        "jp-kurita": cm("栗田", ["cautious"]),
        "jp-nishimura": cm("西村", ["aggressive", "reckless"]),
        "jp-shima": cm("志摩", ["cautious"]),
        "jp-ozawa": cm("小沢", ["observant", "methodical"]),
    },
    "loire-1429": {
        "en-tourelles": cm("グラスデール", ["tenacious"]),
        "en-suffolk": cm("サフォーク伯", ["methodical"]),
        "en-paris": cm("ベドフォード公", ["methodical"]),
        "en-fastolf": cm("ファストルフ", ["cautious"]),
        "fr-orleans": cm("デュノワ", ["tenacious", "observant"]),
        "fr-joan": cm("ジャンヌ・ダルク", ["inspiring", "aggressive"]),
        "fr-alencon": cm("アランソン公", ["aggressive"]),
        "fr-richemont": cm("リッシュモン", ["methodical"]),
        "fr-royal": cm("王太子シャルル", ["cautious"]),
    },
    "moscow-1941": {
        "de-9army": cm("シュトラウス", ["methodical"]),
        "de-pzg4": cm("ヘプナー", ["aggressive", "mobile"]),
        "de-4army": cm("クルーゲ", ["methodical"]),
        "de-2army": cm("ヴァイクス", ["methodical"]),
        "de-pzg2": cm("グデーリアン", ["aggressive", "mobile"]),
        "su-yermakov": cm("イェルマコフ", ["tenacious"]),
        "su-katukov": cm("カトゥコフ", ["tenacious", "mobile"]),
    },
    "okinawa-1945": {
        "jp-naval": cm("大田", ["tenacious"]),
        "jp-udo": cm("宇土", ["tenacious"]),
    },
    "market-garden-1944": {
        "al-gds": cm("アデア", ["methodical"]),
        "al-101-son": cm("テイラー", ["aggressive", "inspiring"]),
        "al-82-gb": cm("ギャヴィン", ["aggressive", "inspiring"]),
        "al-1ab": cm("アーカート", ["tenacious", "inspiring"]),
        "al-1ab-4pb": cm("ハケット", ["aggressive"]),
        "al-pol": cm("ソサボフスキ", ["tenacious", "cautious"]),
        "de-6fjr": cm("フォン・デア・ハイテ", ["tenacious", "observant"]),
        "de-9ss": cm("ハルツァー", ["aggressive", "methodical"]),
        "de-10ss": cm("ハルメル", ["methodical", "tenacious"]),
        "de-tettau": cm("フォン・テッタウ", ["cautious"]),
        "de-walther": cm("ヴァルター", ["tenacious"]),
    },
    "rhine-ruhr-1945": {
        # 軍団長は1945年3月23日の時点(第3軍団は3月17日にミリキンからヴァン・フリートへ)。第1降下猟兵軍は渡河の前後で
        # シュレムが負傷して替わったので書かない。装甲教導・第9装甲の残りなど2つ並べた部隊も書かない
        "al-30c": cm("ホロックス", ["mobile", "inspiring"]),
        "al-12c": cm("リッチー", ["methodical"]),
        "al-6ab": cm("ボルス", ["aggressive"]),
        "al-17ab": cm("マイリー", ["aggressive"]),
        "al-9a-16c": cm("アンダーソン", ["methodical"]),
        "al-9a-19c": cm("マクレーン", ["mobile"]),
        "al-9a-13c": cm("ギレム", ["mobile"]),
        "al-1a-7c": cm("コリンズ", ["aggressive", "mobile"]),
        "al-1a-3c": cm("ヴァン・フリート", ["tenacious"]),
        "al-1a-5c": cm("ヒューブナー", ["methodical"]),
        "de-47pzk": cm("リュトヴィッツ", ["mobile", "tenacious"]),
        "de-5pza": cm("ハルペ", ["tenacious"]),
        "de-15a": cm("ツァンゲン", ["cautious"]),
        "de-53k": cm("バイエルライン", ["mobile"]),
    },
    "berlin-1945": {
        "su-8ga": cm("チュイコフ", ["tenacious", "aggressive"]),
        "su-1gta": cm("カトゥコフ", ["tenacious", "mobile"]),
        "su-3gta": cm("ルイバルコ", ["tenacious", "mobile"]),
        "su-4gta": cm("レリュシェンコ", ["mobile"]),
        "de-lvi": cm("ヴァイトリング", ["tenacious", "methodical"]),
        "de-12a": cm("ヴェンク", ["methodical", "inspiring"]),
        "de-steiner": cm("シュタイナー", ["cautious"]),
    },
    "manstein-1943": {
        "de-lah": cm("ディートリヒ", ["aggressive", "inspiring"]),
        "su-3ta": cm("ルイバルコ", ["tenacious", "mobile"]),
        "su-popov": cm("ポポフ", ["aggressive"]),
    },
    "uranus-1942": {
        "su-62a": cm("チュイコフ", ["tenacious", "inspiring"]),
        "su-2ga": cm("マリノフスキー", ["methodical", "aggressive"]),
        "de-hollidt": cm("ホリト", ["methodical"]),
    },
    "korea-spring-1951": {
        "un-29bde": cm("ブロディ", ["methodical", "tenacious"]),
    },
    "weserubung-1940": {
        "de-dietl": cm("ディートル", ["tenacious", "inspiring"]),
        "no-6div": cm("フライシャー", ["tenacious"]),
        "uk-2df": cm("ウォーバートン=リー", ["aggressive"]),
        "uk-home": cm("フォーブス", ["cautious"]),
    },
}


def apply(data):
    """戦役のデータ(dict)の formations に、確かめた指揮官を書く。戦役にない上級部隊は飛ばす"""
    table = COMMANDERS.get(data.get("id"), {})
    for f in data.get("formations", []):
        f.pop("commander", None)
        if f["id"] in table:
            f["commander"] = table[f["id"]]
    # 史実の地形の寄せも、ここを通るすべての build スクリプトで書く
    from historical_terrain import apply as apply_terrain

    return apply_terrain(data)


def main():
    for p in sorted((ROOT / "data" / "campaigns").glob("*.json")):
        data = json.loads(p.read_text(encoding="utf-8"))
        before = json.dumps(data, ensure_ascii=False)
        apply(data)
        missing = set(COMMANDERS.get(data["id"], {})) - {f["id"] for f in data["formations"]}
        if missing:
            print(f"{p.name}: 上級部隊がない {sorted(missing)}", file=sys.stderr)
        if json.dumps(data, ensure_ascii=False) != before:
            p.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            print(f"書き換え: {p.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
