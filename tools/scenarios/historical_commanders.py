#!/usr/bin/env python3
"""
史実の指揮官(調査メモ・検索結果で名前と役職を確かめた人だけ)を、シナリオの commanders に書く。

    python3 tools/scenarios/historical_commanders.py      # data/scenarios・mods の該当シナリオを書き換える

各 build スクリプトも apply() を呼ぶので、作り直しても消えない。
名前は確かめた範囲だけ(名が分からない人は姓だけ)、階級も確かめたものだけ書く(分からなければ省く)。
特性はその人の評判からのゲームの設計で、史実の評価ではない。書かなかった部隊・上級部隊には、架空の指揮官が自動で付く。
出典:各シナリオの調査メモ(docs/research/・mods/ww2-fronts/research/)と、検索結果の要約(ミッドウェーのスプルーアンス・フレッチャー・南雲、
バストーニュのマコーリフ(第101空挺師団の師団長代理)、B 戦闘団のロバーツ大佐)。2026-12 にユーザー判断(「史実の指揮官をできる限り。パイパー戦闘団や市丸少将など分かっている部隊は固定」)で、
史実の作戦すべてに広げた。出典は下の各ブロックの注に書く。検索で確かめられなかった人は書かず、架空の指揮官のまま
(apply は、シナリオにない部隊・上級部隊の指揮官を落とす)
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def c(cid, name, side, traits, rank=None, unit=None, formation=None, note=None):
    d = {"id": cid, "name": name, "side": side, "traits": traits}
    if rank:
        d["rank"] = rank
    if unit:
        d["unitId"] = unit
    if formation:
        d["formationId"] = formation
    if note:
        d["note"] = note
    return d


BASTOGNE = [
    c("mcauliffe", "アンソニー・マコーリフ", "us", ["tenacious", "inspiring"], rank="准将", formation="us-101abn", note="師団長テイラーの留守に、第101空挺師団を率いた(師団長代理)"),
    c("roberts", "W・L・ロバーツ", "us", ["methodical", "tenacious"], rank="大佐", formation="us-10ad-ccb", note="第10機甲師団B戦闘団の指揮官"),
    c("desobry", "デゾブリー", "us", ["aggressive", "tenacious"], unit="us-team-desobry", note="ノヴィルを守った任務部隊の指揮官"),
    c("cherry", "チェリー", "us", ["tenacious", "observant"], unit="us-team-cherry"),
    c("ohara", "オハラ", "us", ["methodical", "tenacious"], unit="us-team-ohara"),
    c("luttwitz", "リュトヴィッツ", "de", ["aggressive", "mobile"], formation="de-xlvii", note="第47装甲軍団長"),
    c("bayerlein", "バイエルライン", "de", ["aggressive", "observant"], formation="de-lehr", note="装甲教導師団長"),
]

# --- 西部戦線(2026-12、ユーザー判断「史実の指揮官をできる限り」)。出典:Wikipedia の各戦いの記事・戦闘序列の記事、
#     米陸軍の戦闘序列の資料(generalstaff.org)、7tharmddiv.org、Osprey『St Vith and the Northern Shoulder』、3945km.com・cairn.info の戦闘団の記事、
#     EUCMH(総統護衛旅団)の検索結果の要約。確かめられなかった人(第62国民擲弾兵師団・第67軍団・第15装甲擲弾兵師団の長など)は架空のまま
PEIPER = c("peiper", "ヨアヒム・パイパー", "de", ["aggressive", "mobile", "reckless"], rank="SS中佐", unit="de-1ss-peiper", note="第1SS装甲連隊長。パイパー戦闘団を率いてムーズ川を目指した")
HANSEN = c("hansen", "マックス・ハンゼン", "de", ["tenacious"], unit="de-1ss-hansen", note="第1SS装甲擲弾兵連隊。ハンゼン戦闘団")
SANDIG = c("sandig", "ルドルフ・ザンディヒ", "de", ["methodical"], unit="de-1ss-sandig", note="第2SS装甲擲弾兵連隊。ザンディヒ戦闘団")
KNITTEL = c("knittel", "グスタフ・クニッテル", "de", ["mobile", "observant"], unit="de-1ss-knittel", note="第1SS偵察大隊。クニッテル戦闘団")
CLARKE7 = c("clarke", "ブルース・C・クラーク", "us", ["tenacious", "mobile", "observant"], rank="准将", note="第7機甲師団B戦闘団長。ザンクト・フィートを21日まで守った")
HOGE = c("hoge", "ウィリアム・ホージ", "us", ["methodical", "tenacious"], rank="准将", note="第9機甲師団B戦闘団長")
DEVINE = c("devine", "マーク・ディヴァイン", "us", ["cautious"], rank="大佐", note="第14騎兵群の長")
AJONES = c("ajones", "アラン・W・ジョーンズ", "us", ["cautious"], rank="少将", note="第106歩兵師団長。18日には師団の掌握を失った")
HASBROUCK = c("hasbrouck", "ロバート・ハスブルック", "us", ["methodical", "tenacious"], rank="准将", note="第7機甲師団長")
LUCHT = c("lucht", "ヴァルター・ルヒト", "de", ["methodical"], note="第66軍団長")
ROBERTSON = c("robertson", "ウォルター・M・ロバートソン", "us", ["tenacious", "methodical"], rank="少将", note="第2歩兵師団長")
LAUER = c("lauer", "ウォルター・E・ラウアー", "us", ["tenacious"], rank="少将", note="第99歩兵師団長")
PRIESS = c("priess", "ヘルマン・プリース", "de", ["aggressive"], note="第1SS装甲軍団長")
KRAAS = c("kraas", "フーゴー・クラース", "de", ["aggressive"], rank="SS大佐", note="第12SS装甲師団長")
VIEBIG = c("viebig", "ヴィルヘルム・フィービッヒ", "de", ["methodical"], rank="大佐", note="第277国民擲弾兵師団長")

def _f(cmd, formation):
    return {**cmd, "formationId": formation}

def _u(cmd, unit):
    return {**cmd, "unitId": unit}

NORTHERN_BULGE = [
    c("gerow", "レナード・T・ジロー", "us", ["methodical"], rank="少将", formation="us-v-corps", note="第5軍団長"),
    _f(ROBERTSON, "us-2id"),
    _f(LAUER, "us-99id-n"),
    c("andrus", "アンドラス", "us", ["methodical"], rank="准将", formation="us-1id", note="第1歩兵師団長"),
    _f(HOGE, "us-9ad-ccb"),
    c("hobbs", "リーランド・ホッブス", "us", ["tenacious"], formation="us-30id", note="第30歩兵師団長"),
    c("gavin", "ジェームズ・ギャビン", "us", ["aggressive", "inspiring"], formation="us-82ab", note="第82空挺師団長。ラ・グレーズ・パイパーの進路に布陣した"),
    c("middleton", "トロイ・ミドルトン", "us", ["methodical", "tenacious"], formation="us-viii-corps", note="第8軍団長"),
    _f(AJONES, "us-106id"),
    _f(DEVINE, "us-14cav"),
    _f(HASBROUCK, "us-7ad"),
    _u(CLARKE7, "us-7-ccb"),
    c("dietrich", "ヨーゼフ・ディートリヒ", "de", ["aggressive", "reckless"], formation="de-6pzarmee", note="第6装甲軍司令官"),
    _f(PRIESS, "de-isspk"),
    _f(VIEBIG, "de-277vgd"),
    c("engel", "ゲルハルト・エンゲル", "de", ["methodical"], rank="少将", formation="de-12vgd", note="第12国民擲弾兵師団長"),
    c("wadehn", "ヴァルター・ヴァーデーン", "de", ["cautious"], rank="少将", formation="de-3fjd", note="第3降下猟兵師団長"),
    c("mohnke", "ヴィルヘルム・モーンケ", "de", ["aggressive"], formation="de-1sspd", note="第1SS装甲師団長"),
    _f(KRAAS, "de-12sspd"),
    c("manteuffel", "ハッソ・フォン・マントイフェル", "de", ["mobile", "aggressive", "observant"], formation="de-5pzarmee", note="第5装甲軍司令官"),
    _f(LUCHT, "de-lxvi"),
    PEIPER, HANSEN, SANDIG, KNITTEL,
]

ST_VITH = [
    _f(HASBROUCK, "us-7ad"),
    _f(CLARKE7, "us-7ad-ccb"),
    _f(HOGE, "us-9ad-ccb"),
    _f(DEVINE, "us-14cav-grp"),
    _f(AJONES, "us-106id"),
    _f(LUCHT, "de-lxvi"),
    c("hoffmann-schoenborn", "ギュンター・ホフマン=シェーンボルン", "de", ["methodical", "aggressive"], formation="de-18vgd", note="第18国民擲弾兵師団長。シュネー・アイフェルを囲んだ"),
    c("remer", "オットー・エルンスト・レーマー", "de", ["cautious"], formation="de-fbb", note="総統護衛旅団長。ザンクト・フィートへの正面攻撃を避けた"),
]

KRINKELT = [
    _f(ROBERTSON, "us-2id"),
    _f(LAUER, "us-99id"),
    _f(PRIESS, "de-1sspzk"),
    _f(KRAAS, "de-12ss"),
    _f(VIEBIG, "de-277vgd"),
]

ARRACOURT = [
    c("wood", "ジョン・S・ウッド", "us", ["mobile", "aggressive"], formation="us-4ad", note="第4機甲師団長"),
    c("clarke-cca", "ブルース・C・クラーク", "us", ["observant", "mobile"], rank="大佐", formation="us-4ad-cca", note="第4機甲師団A戦闘団長。2つの装甲旅団を退けた"),
    c("abrams", "クレイトン・エイブラムス", "us", ["aggressive", "mobile", "gunnery"], rank="中佐", unit="us-cca-abrams", note="第37戦車大隊長"),
    c("manteuffel", "ハッソ・フォン・マントイフェル", "de", ["mobile", "aggressive"], formation="de-5pza", note="第5装甲軍司令官"),
]

CARENTAN = [
    c("taylor", "マクスウェル・テイラー", "us", ["methodical", "aggressive"], rank="少将", formation="us-101abn", note="第101空挺師団長"),
    c("sink", "ロバート・シンク", "us", ["tenacious", "inspiring"], rank="大佐", unit="us-506-pir", note="第506落下傘歩兵連隊長"),
    c("hjohnson", "ハワード・R・ジョンソン", "us", ["aggressive", "reckless"], unit="us-501-pir", note="第501落下傘歩兵連隊長"),
    c("vonderheydte", "フリードリヒ・フォン・デア・ハイデ", "de", ["tenacious", "observant"], unit="de-fjr6", note="第6降下猟兵連隊長。ヒトラーの死守の命令の下で、弾が尽きて12日の夜に退いた"),
    c("ostendorff", "ヴェルナー・オステンドルフ", "de", ["aggressive"], formation="de-17ss", note="第17SS装甲擲弾兵師団長"),
]

CANTIGNY = [
    c("bullard", "ロバート・リー・ブラード", "us", ["methodical", "aggressive"], formation="us-1id", note="第1師団長"),
]

# --- サン=ミエル 1918年9月(docs/research/saint-mihiel-1918-09.md。Wikipedia の Battle of Saint-Mihiel・各人の記事)。独の師団長は確かめられず架空のまま
SAINT_MIHIEL = [
    c("dickman", "ジョセフ・T・ディッカーマン", "us", ["methodical"], rank="少将", formation="us-4c", note="第4軍団長"),
    c("summerall", "チャールズ・P・サマラル", "us", ["gunnery", "aggressive"], rank="少将", formation="us-1id", note="第1師団長。砲兵出身"),
    c("menoher", "チャールズ・T・メノハー", "us", ["methodical"], rank="少将", formation="us-42id", note="第42師団長"),
    c("macarthur", "ダグラス・マッカーサー", "us", ["aggressive", "inspiring"], rank="准将", formation="us-84bde", note="第84旅団長。前線で歩兵と進んだ"),
    c("patton", "ジョージ・S・パットン", "us", ["aggressive", "mobile"], rank="中佐", formation="us-304tb", note="第304戦車旅団長。歩いて戦車を導いた"),
]

# --- バストーニュの独軍の師団長と第4機甲師団(検索結果の要約:Wikipedia の Siege of Bastogne・各師団の記事)。
#     第2装甲師団長は名の表記が資料で割れる(Meinrad/Meinhard)ので姓だけ。第15装甲擲弾兵師団の長は確かめられず架空のまま
BASTOGNE += [
    c("kokott", "ハインツ・コーコット", "de", ["methodical", "tenacious"], rank="少将", formation="de-26vgd", note="第26国民擲弾兵師団長。包囲の輪を受け持った"),
    c("lauchert", "フォン・ラウヒェルト", "de", ["aggressive", "mobile"], rank="大佐", formation="de-2pz", note="第2装甲師団長。バストーニュを迂回してムーズ川へ急いだ"),
    c("heilmann", "ルートヴィヒ・ハイルマン", "de", ["tenacious"], formation="de-5fj", note="第5降下猟兵師団長。南の側面を守った"),
    c("gaffey", "ヒュー・ギャフィー", "us", ["methodical", "aggressive"], rank="少将", formation="us-4ad", note="第4機甲師団長。26日の救援"),
]

# --- 硫黄島(docs/research/iwo-jima-1945-02.md・iwo-suribachi-1945-02.md と検索結果の要約:Wikipedia の硫黄島の戦い・市丸利之助・西竹一、
#     iwojima.jp の主な指揮官)。混成第2旅団長は12月に大須賀少将から千田少将に代わった(調査メモ)。歩兵第145連隊長の名は資料で字が割れる(益雄/増雄)ので姓だけ
KURIBAYASHI = c("kuribayashi", "栗林忠道", "jp", ["tenacious", "methodical", "inspiring"], rank="中将", formation="jp-109div", note="第109師団長・小笠原兵団長。水際を捨てて島の地下に陣地を掘り、持久で米軍に出血を強いた")
ATSUCHI = c("atsuchi", "厚地兼彦", "jp", ["tenacious"], rank="大佐", note="摺鉢山地区隊長。艦砲射撃で戦死")
IWO_US = [
    c("schmidt", "ハリー・シュミット", "us", ["methodical"], rank="少将", formation="us-vac", note="第5水陸両用軍団長"),
    c("rockey", "ケラー・E・ロッキー", "us", ["methodical"], rank="少将", formation="us-5mardiv", note="第5海兵師団長"),
    c("cates", "クリフトン・B・ケーツ", "us", ["tenacious", "methodical"], rank="少将", formation="us-4mardiv", note="第4海兵師団長"),
    c("gerskine", "グレイヴス・B・アースキン", "us", ["aggressive"], rank="少将", formation="us-3mardiv", note="第3海兵師団長"),
    c("liversedge", "ハリー・B・リヴァセッジ", "us", ["tenacious", "inspiring"], rank="大佐", formation="us-28mar", note="第28海兵連隊長。摺鉢山を落とした"),
]
IWO_JIMA = [KURIBAYASHI, _f(ATSUCHI, "jp-suri"),
    c("senda", "千田貞季", "jp", ["tenacious", "aggressive"], rank="少将", formation="jp-2mb", note="混成第2旅団長"),
    c("ikeda", "池田", "jp", ["tenacious"], rank="大佐", formation="jp-145", note="歩兵第145連隊長"),
    c("nishi", "西竹一", "jp", ["mobile", "inspiring"], rank="中佐", formation="jp-26tk", note="戦車第26連隊長。ロサンゼルス五輪の馬術の金メダリスト(バロン西)"),
    c("ichimaru", "市丸利之助", "jp", ["tenacious", "inspiring"], rank="少将", formation="jp-navy", note="第27航空戦隊司令官。島の海軍部隊を率いた。戦死後に中将"),
] + IWO_US
IWO_SURIBACHI = [KURIBAYASHI, _f(ATSUCHI, "jp-suribachi")] + [x for x in IWO_US if x["formationId"] in ("us-5mardiv", "us-28mar")]

# --- マーケット・ガーデン・ナイメーヘン・グッドウッド(検索結果の要約:Wikipedia の Operation Market Garden・Battle of Nijmegen・Battle of Arnhem・
#     Operation Goodwood・Erich Walther・Hans von Luck・Edgar Feuchtinger、pegasusarchive.org・antonybeevor.com の戦闘序列、IWM の写真の説明)。
#     第59歩兵師団・第107装甲旅団・第406師団・第272歩兵師団の長は確かめられず架空のまま。名の分からない人は姓だけ
HORROCKS = c("horrocks", "ブライアン・ホロックス", "uk", ["aggressive", "inspiring"], rank="中将", note="第30軍団長")
GAVIN = c("gavin", "ジェームズ・ギャヴィン", "us", ["aggressive", "inspiring", "mobile"], rank="准将", note="第82空挺師団長")
TUCKER = c("tucker", "ルーベン・タッカー", "us", ["aggressive", "tenacious"], rank="大佐", note="第504落下傘歩兵連隊長。ワール川の舟艇での渡河")
HARMEL = c("harmel", "ハインツ・ハルメル", "de", ["tenacious", "methodical"], note="第10SS装甲師団(フルンツベルク)長")
HENKE = c("henke", "フリッツ・ヘンケ", "de", ["tenacious"], rank="大佐", note="戦闘団ヘンケ。ナイメーヘンの鉄道橋と公園を守った")
ADAIR = c("adair", "アラン・アデア", "uk", ["methodical"], rank="少将", note="近衛機甲師団長")
MARKET_GARDEN = [
    c("browning", "フレデリック・ブラウニング", "al", ["cautious"], rank="中将", formation="al-1abcorps", note="第1空挺軍団長"),
    c("taylor", "マクスウェル・テイラー", "al", ["methodical", "aggressive"], rank="少将", formation="al-101ab", note="第101空挺師団長"),
    {**GAVIN, "side": "al", "formationId": "al-82ab"},
    c("urquhart", "ロイ・アーカート", "al", ["tenacious", "inspiring"], rank="少将", formation="al-1ab", note="英第1空挺師団長"),
    {**HORROCKS, "side": "al", "formationId": "al-xxx"},
    {**TUCKER, "side": "al", "unitId": "al-82-504"},
    c("model", "ヴァルター・モーデル", "de", ["aggressive", "tenacious"], rank="元帥", formation="de-b", note="B軍集団司令官。降下の日はオーステルベークの司令部にいた"),
    c("walther", "エーリヒ・ヴァルター", "de", ["aggressive"], rank="大佐", formation="de-walther", note="戦闘団ヴァルター"),
    c("feldt", "フェルト", "de", ["methodical"], formation="de-feldt", note="フェルト軍団の長"),
    c("bittrich", "ヴィルヘルム・ビットリッヒ", "de", ["observant", "methodical"], formation="de-iiss", note="第2SS装甲軍団長"),
    _f(HARMEL, "de-10ss"),
    c("harzer", "ヴァルター・ハルツァー", "de", ["tenacious", "aggressive"], rank="SS中佐", formation="de-9ss", note="第9SS装甲師団(ホーエンシュタウフェン)の残りを率いた"),
    _u(HENKE, "de-henke"),
    c("spindler", "ルートヴィヒ・シュピンドラー", "de", ["tenacious"], rank="SS中佐", unit="de-9ss-spindler", note="第9SS砲兵連隊を核にした阻止線"),
    c("allworden", "アルヴェルデン", "de", ["tenacious"], unit="de-9ss-allworden", note="オーステルベークの北の阻止線"),
    c("tettau", "ハンス・フォン・テッタウ", "de", ["cautious", "methodical"], rank="中将", unit="de-tettau-a", note="戦闘団テッタウ。西から空挺の降下地を攻めた"),
]
NIJMEGEN = [
    _f(GAVIN, "us-82abn"), _f(TUCKER, "us-504"),
    {**HORROCKS, "side": "us", "formationId": "gb-xxx"}, {**ADAIR, "side": "us", "formationId": "gb-gds"},  # このシナリオは英の第30軍団も米の陣営
    _f(HENKE, "de-kg-henke"), _f(HARMEL, "de-10ss"),
]
GOODWOOD = [
    c("dempsey", "マイルズ・デンプシー", "br", ["methodical"], rank="中将", formation="br-2a", note="英第2軍司令官。作戦を立てた"),
    c("oconnor", "リチャード・オコーナー", "br", ["aggressive", "mobile"], rank="中将", formation="br-viii", note="第8軍団長。3つの機甲師団で主攻を担った"),
    c("roberts", "ピップ・ロバーツ", "br", ["aggressive", "observant"], rank="少将", formation="br-11ad", note="第11機甲師団長。計画に強い疑いを持っていた"),
    {**ADAIR, "side": "br", "formationId": "br-gds"},
    c("erskine", "ボビー・アースキン", "br", ["cautious", "methodical"], rank="少将", formation="br-7ad", note="第7機甲師団長"),
    c("crocker", "ジョン・クロッカー", "br", ["methodical"], formation="br-3id", note="第1軍団長"),
    c("simonds", "ガイ・シモンズ", "br", ["methodical", "observant"], formation="br-cdn", note="カナダ第2軍団長"),
    c("eberbach", "ハインリヒ・エーベルバッハ", "de", ["methodical", "tenacious"], formation="de-pgw", note="西方装甲集団司令官"),
    c("dietrich", "ゼップ・ディートリヒ", "de", ["tenacious", "aggressive"], formation="de-1ssk", note="第1SS装甲軍団長"),
    c("feuchtinger", "エドガー・フォイヒティンガー", "de", ["cautious"], formation="de-21pzd", note="第21装甲師団長"),
    c("luck", "ハンス・フォン・ルック", "de", ["tenacious", "observant", "mobile"], rank="少佐", unit="de-21-125", note="第125装甲擲弾兵連隊長。戦闘団ルックでブルゲビュの尾根の前で英の機甲を止めた"),
    c("becker", "アルフレート・ベッカー", "de", ["observant", "gunnery"], rank="少佐", unit="de-21-stug200", note="第200突撃砲大隊"),
    c("obstfelder", "ハンス・フォン・オプストフェルダー", "de", ["methodical"], formation="de-86k", note="第86軍団長"),
]

# --- 東部戦線・セダン・ガザラ(検索結果の要約:Wikipedia の Operation Citadel・Battle of Kursk・Battle of Prokhorovka・XXXXVIII/XXXXI Panzer Corps・
#     307th Rifle Division・Ivan Chistyakov・Mikhail Shumilov・Battle of Brody (1941)・Battle of Sedan (1940)・Charles Huntziger・Battle of Gazala・
#     Neil Ritchie、historyofwar.org の Gazala、warfarehistorynetwork.com の Kursk・Prokhorovka、調査メモ)。
#     師団長の多く(第18装甲師団・第292歩兵師団・独の装甲師団の長・第9機械化軍団など)は確かめられず架空のまま
KURSK_SOUTH = [
    c("manstein", "エーリッヒ・フォン・マンシュタイン", "de", ["observant", "mobile"], rank="元帥", formation="de-sud", note="南方軍集団司令官"),
    c("hoth", "ヘルマン・ホト", "de", ["methodical", "mobile"], rank="上級大将", formation="de-4pza", note="第4装甲軍司令官"),
    c("knobelsdorff", "オットー・フォン・クノーベルスドルフ", "de", ["methodical"], formation="de-48pzk", note="第48装甲軍団長。第4装甲軍の左を進んだ"),
    c("hausser", "パウル・ハウサー", "de", ["aggressive", "tenacious"], formation="de-iissk", note="第2SS装甲軍団長"),
    c("kempf", "ヴェルナー・ケンプフ", "de", ["methodical"], formation="de-kempf", note="ケンプフ軍支隊"),
    c("vatutin", "ニコライ・ヴァトゥーチン", "su", ["methodical", "tenacious"], formation="su-vf", note="ヴォロネジ方面軍司令官"),
    c("chistyakov", "イワン・チスチャコフ", "su", ["tenacious"], rank="中将", formation="su-6ga", note="第6親衛軍司令官。オボヤンの南を守った"),
    c("katukov", "ミハイル・カトゥコフ", "su", ["tenacious", "mobile"], formation="su-1ta", note="第1戦車軍司令官。オボヤンへの道を塞いだ"),
    c("shumilov", "ミハイル・シュミロフ", "su", ["tenacious"], rank="中将", formation="su-7g", note="第7親衛軍司令官"),
]
PROKHOROVKA = [
    c("rotmistrov", "パーヴェル・ロトミストロフ", "su", ["aggressive", "reckless"], formation="su-5gta", note="第5親衛戦車軍司令官。4つの戦車軍団を波のように突っ込ませた"),
    c("kirichenko", "I・F・キリチェンコ", "su", ["aggressive"], formation="su-29tc", note="第29戦車軍団長。約170両の T-34・T-70 で回廊の南半分を攻めた"),
    c("bakharov", "バハロフ", "su", ["aggressive"], formation="su-18tc", note="第18戦車軍団長。プショール川沿いの北半分を進んだ"),
    c("hausser", "パウル・ハウサー", "de", ["aggressive", "tenacious"], formation="de-iiss", note="第2SS装甲軍団長"),
]
KHARKOV43 = [
    c("hausser", "パウル・ハウサー", "de", ["aggressive", "tenacious"], formation="de-ssk", note="SS装甲軍団長。ヒトラーの死守の命令に反して2月にハリコフを捨て、3月に取り返した"),
    c("dietrich", "ヨーゼフ・ディートリヒ", "de", ["aggressive", "inspiring"], formation="de-lah", note="ライプシュタンダルテの師団長"),
    c("rybalko", "パーヴェル・ルイバルコ", "su", ["tenacious", "mobile"], formation="su-3ta", note="第3戦車軍司令官"),
]
SEELOW = [
    c("zhukov", "ゲオルギー・ジューコフ", "su", ["aggressive", "reckless"], rank="ソ連邦元帥", formation="su-1bf", note="第1白ロシア方面軍司令官。高地の前で止まると、予定を早めて戦車軍を投じた"),
    c("chuikov", "ワシーリー・チュイコフ", "su", ["tenacious", "aggressive"], formation="su-8ga", note="第8親衛軍司令官。スターリングラードの第62軍を率いた"),
    c("katukov", "ミハイル・カトゥコフ", "su", ["tenacious", "mobile"], formation="su-1gta", note="第1親衛戦車軍司令官"),
    c("busse", "テオドール・ブッセ", "de", ["methodical", "tenacious"], formation="de-9a", note="第9軍司令官"),
    c("weidling", "ヘルムート・ヴァイトリング", "de", ["tenacious", "methodical"], formation="de-lvi", note="第56装甲軍団長。のちベルリンの防衛司令官として降伏した"),
]
SCHMIDT = [
    c("cota", "ノーマン・コータ", "us", ["aggressive", "inspiring"], rank="少将", formation="us-28id", note="第28歩兵師団長。オマハ・ビーチで部下を励まして内陸へ進ませた"),
    c("waldenburg", "ジークフリート・フォン・ヴァルデンブルク", "de", ["methodical", "mobile"], formation="de-116", note="第116装甲師団長"),
]
REMAGEN = [
    c("hoge", "ウィリアム・ホーグ", "us", ["aggressive", "mobile"], rank="准将", formation="us-ccb", note="第9機甲師団 B 戦闘団長。落ちていない橋を見て渡らせた"),
    c("millikin", "ジョン・ミリキン", "us", ["cautious", "methodical"], rank="少将", formation="us-iii", note="第3軍団長。橋頭堡の広げ方が遅いとされ、17日に解任された"),
]
ARNHEM = [
    c("urquhart", "ロイ・アーカート", "uk", ["tenacious", "inspiring"], rank="少将", formation="uk-1ad", note="第1空挺師団長。前線を見に出て、町の中で2日近く司令部に戻れなかった"),
    c("frost", "ジョン・フロスト", "uk", ["tenacious", "inspiring"], rank="中佐", unit="uk-2para", note="第2空挺大隊長。橋の北の端を3日と3晩守った"),
    c("hackett", "ジョン・ハケット", "uk", ["aggressive"], rank="准将", formation="uk-4pb", note="第4空挺旅団長"),
    c("bittrich", "ヴィルヘルム・ビットリヒ", "de", ["methodical", "observant"], formation="de-iiss", note="第2SS装甲軍団長"),
    c("harzer", "ヴァルター・ハルツァー", "de", ["aggressive", "methodical"], formation="de-9ss", note="第9SS装甲師団長代理"),
]
KORSUN = [
    c("stemmermann", "ヴィルヘルム・シュテンマーマン", "de", ["tenacious", "inspiring"], formation="de-stemmermann", note="包囲された集団の長。脱出の後衛とともに戦死した"),
    c("breith", "ヘルマン・ブライト", "de", ["aggressive", "mobile"], formation="de-iiipk", note="第3装甲軍団長。救援の攻撃を率いた"),
    c("rotmistrov", "パーヴェル・ロトミストロフ", "su", ["aggressive", "reckless"], formation="su-5gta", note="第5親衛戦車軍司令官"),
]
PONYRI = [
    c("harpe", "ヨーゼフ・ハルペ", "de", ["methodical", "aggressive"], formation="de-xli", note="第41装甲軍団長。ポヌイリへ攻め寄せた"),
    c("yenshin", "ミハイル・エンシン", "su", ["tenacious", "inspiring"], rank="少将", formation="su-307", note="第307狙撃兵師団長。ポヌイリを守り抜いた"),
]
DUBNO = [
    c("kleist", "エーヴァルト・フォン・クライスト", "de", ["mobile", "methodical"], formation="de-pg1", note="第1装甲集団司令官"),
    c("kirponos", "ミハイル・キルポノス", "su", ["cautious"], formation="su-swf", note="南西方面軍司令官。兵力を集める前に反撃を命じられた"),
    c("ryabyshev", "ドミトリー・リャビシェフ", "su", ["aggressive", "tenacious"], formation="su-8mc", note="第8機械化軍団長"),
    c("karpezo", "カルペゾ", "su", ["aggressive"], formation="su-15mc", note="第15機械化軍団長。司令部が叩かれて負傷した"),
    c("feklenko", "フェクレンコ", "su", ["aggressive"], formation="su-19mc", note="第19機械化軍団長。26日にドゥブノの数 km 手前まで迫った"),
]
SEDAN = [
    c("guderian", "ハインツ・グデーリアン", "de", ["aggressive", "mobile", "reckless"], formation="de-19k", note="第19軍団長。ムーズ川を渡って突破の先頭に立った"),
    c("huntziger", "シャルル・アンツィジェール", "fr", ["cautious"], formation="fr-2a", note="第2軍司令官。ドイツ軍がセダンを攻めるとは思わないと言っていた"),
    c("grandsard", "グランサール", "fr", ["cautious", "methodical"], formation="fr-10k", note="第10軍団長。主攻は東のムーゾンと見ていた"),
    c("lafontaine", "ラフォンテーヌ", "fr", ["cautious"], formation="fr-55di", note="第55歩兵師団長。13日夜の反撃の命令は9時間遅れた"),
]
GAZALA = [
    c("rommel", "エルヴィン・ロンメル", "ax", ["aggressive", "mobile", "reckless"], formation="ax-pzarmee", note="アフリカ装甲軍司令官。ビル・アケイムの南を回り込んだ"),
    c("nehring", "ヴァルター・ネーリング", "ax", ["aggressive", "mobile"], formation="ax-dak", note="ドイツアフリカ軍団長"),
    c("cruwell", "ルートヴィヒ・クリューウェル", "ax", ["methodical"], formation="ax-cruwell", note="クリューウェル集団。ガザラ線の正面を押さえた"),
    c("ritchie", "ニール・リッチー", "br", ["cautious"], rank="中将", formation="br-8army", note="第8軍司令官。6月25日に解任された"),
    c("norrie", "ウィロビー・ノリー", "br", ["methodical"], rank="中将", formation="br-xxx", note="第30軍団長。第1・第7機甲師団"),
    c("gott", "W・H・E・ゴット", "br", ["tenacious", "inspiring"], rank="中将", formation="br-xiii", note="第13軍団長。歩兵の大部分"),
    c("pienaar", "D・H・ピーナール", "br", ["cautious", "tenacious"], formation="br-1sa", note="第1南アフリカ師団長"),
    c("ramsden", "ラムズデン", "br", ["tenacious"], rank="少将", formation="br-50-north", note="第50師団長"),
]

# --- 海戦・太平洋の陸戦・朝鮮・アウステルリッツ(検索結果の要約:Wikipedia の Battle of Savo Island・8th Fleet・Battle of Tassafaronga・
#     Naval Battle of Guadalcanal・Leyte Gulf order of battle・Battle of Tarawa・Keiji Shibazaki・31st Division・Battle of Inchon・Oliver P. Smith・
#     Raymond Murray・Battle of Chipyong-ni、historyofwar.org、USNI Proceedings の Surigao Strait、navweaps の戦闘序列、nam.ac.uk の Kohima、
#     調査メモ)。清川江の米第8軍・志願軍の長は検索で確かめられず架空のまま
SAVO = [
    c("mikawa", "三川軍一", "jp", ["aggressive", "observant"], formation="jp-8f", note="第八艦隊司令長官。夜襲で連合軍の巡洋艦を次々に沈めた"),
    c("crutchley", "ヴィクター・クラッチリー", "al", ["cautious"], rank="少将", formation="al-screen", note="護衛部隊の指揮官(英)。会議のため戦場を離れていた"),
]
TASSAFARONGA = [
    c("tanaka", "田中頼三", "jp", ["tenacious", "observant", "precise"], formation="jp-2sdf", note="第二水雷戦隊司令官。輸送の途中に襲われ、魚雷で反撃した"),
    c("wright", "カールトン・H・ライト", "us", ["methodical"], rank="少将", formation="us-tf67", note="第67任務部隊の指揮官。電探で先に見つけたが、魚雷の発射を遅らせた"),
]
GUADALCANAL_NB = [
    c("kondo", "近藤信竹", "jp", ["methodical"], formation="jp-kondo", note="前進部隊の指揮官。飛行場の砲撃に向かった"),
    c("lee", "ウィリス・A・リー", "us", ["gunnery", "tenacious", "observant"], rank="少将", formation="us-tf64", note="第64任務部隊の指揮官。ワシントンに座乗し、電探の射撃で霧島を沈めた"),
]
JAVA_SEA = [
    c("takagi", "高木武雄", "jp", ["cautious", "methodical"], formation="jp-east", note="東部攻略部隊の護衛の指揮官"),
    c("doorman", "カレル・ドールマン", "al", ["aggressive", "tenacious"], formation="al-strike", note="ABDA 打撃部隊の指揮官(蘭)。デ・ロイテルとともに沈んだ"),
]
SURIGAO = [
    c("nishimura", "西村祥治", "jp", ["reckless", "tenacious"], formation="jp-1yb", note="第一遊撃部隊第三部隊の指揮官。海峡へ突っ込み山城とともに沈んだ"),
    c("shima", "志摩清英", "jp", ["cautious"], formation="jp-2yb", note="第二遊撃部隊の指揮官。西村の後を追い、引き返した"),
    c("oldendorf", "ジェシー・オルデンドルフ", "us", ["methodical", "observant"], formation="us-tg77-2", note="第77.2任務群の指揮官。ルイヴィルに座乗し、左翼の巡洋艦も率いた"),
    c("weyler", "ウェイラー", "us", ["gunnery"], formation="us-bb", note="戦艦の戦列の指揮官(ミシシッピに座乗)"),
    c("berkey", "バーキー", "us", ["methodical"], formation="us-right", note="右翼の巡洋艦の指揮官"),
    c("coward", "カワード", "us", ["aggressive", "precise"], formation="us-ds54", note="第54駆逐隊の指揮官。最初の雷撃を行った"),
]
DENMARK_STRAIT = [
    c("lutjens", "ギュンター・リュッチェンス", "de", ["methodical", "cautious"], formation="de-rhine", note="艦隊司令長官。ライン演習作戦"),
    c("holland", "ランスロット・ホランド", "uk", ["aggressive"], formation="uk-h", note="巡洋戦艦の戦隊の指揮官。フッドとともに沈んだ"),
    c("wakewalker", "フレデリック・ウェイク=ウォーカー", "uk", ["cautious", "observant"], formation="uk-cs1", note="第1巡洋艦戦隊。ビスマルクに触接し続けた"),
]
TARAWA = [
    c("shibasaki", "柴崎恵次", "jp", ["tenacious", "methodical"], rank="少将", formation="jp-3sbf", note="タラワの守備隊の指揮官。初日に艦砲射撃で戦死"),
    c("jsmith", "ジュリアン・C・スミス", "us", ["methodical"], rank="少将", formation="us-2mardiv", note="第2海兵師団長"),
    c("shoup", "デヴィッド・シャウプ", "us", ["tenacious", "inspiring"], formation="us-2mar", note="第2海兵連隊長(前の連隊長が病気で代わった)。名誉勲章"),
]
PELELIU = [
    c("nakagawa", "中川州男", "jp", ["tenacious", "methodical"], rank="大佐", formation="jp-2ir", note="歩兵第2連隊長。水際をやめ洞窟の縦深陣地で戦った"),
    c("rupertus", "ウィリアム・ルパータス", "us", ["aggressive"], rank="少将", formation="us-1mardiv", note="第1海兵師団長。数日で終わると見込んでいた"),
    c("puller", "ルイス・プラー", "us", ["aggressive", "inspiring"], rank="大佐", formation="us-1mar", note="第1海兵連隊長。ポイントと稜線を攻め、連隊は半ば以上を失った"),
    c("harris", "ハロルド・ハリス", "us", ["methodical"], rank="大佐", formation="us-5mar", note="第5海兵連隊長。飛行場を取った"),
    c("hanneken", "ハーマン・ハネケン", "us", ["tenacious"], rank="大佐", formation="us-7mar", note="第7海兵連隊長。南の端を取った"),
]
KOHIMA = [
    c("sato", "佐藤幸徳", "jp", ["cautious", "tenacious"], rank="中将", formation="jp-31", note="第31師団長。補給の途絶から独断で退いた"),
    c("miyazaki", "宮崎繁三郎", "jp", ["tenacious", "aggressive"], formation="jp-58", note="左突進隊。4個大隊でコヒマの尾根を押さえた"),
    c("richards", "ヒュー・リチャーズ", "uk", ["tenacious", "inspiring"], rank="大佐", formation="uk-kohima", note="コヒマの守備隊長(もとチンディット)"),
]
INCHON = [
    c("osmith", "オリバー・P・スミス", "us", ["methodical", "cautious"], rank="少将", formation="us-1mardiv", note="第1海兵師団長"),
    c("puller", "ルイス・プラー", "us", ["aggressive", "inspiring", "tenacious"], formation="us-1mar", note="第1海兵連隊長。ソウルへの道を進んだ"),
    c("murray", "レイモンド・マレー", "us", ["methodical", "tenacious"], formation="us-5mar", note="第5海兵連隊長"),
]
CHIPYONG_NI = [
    c("freeman", "ポール・フリーマン", "us", ["tenacious", "methodical"], formation="us-23rct", note="第23連隊戦闘団長。負傷しても指揮を続けた"),
    c("monclar", "ラルフ・モンクラール", "us", ["inspiring", "tenacious"], unit="fr-bn", note="フランス大隊の長(本名マグラン=ヴェルヌレ。将官から階級を下げて大隊を率いた)"),
    c("crombez", "クロンベズ", "us", ["aggressive"], formation="us-tf-crombez", note="第5騎兵連隊長。戦車の任務部隊で包囲を破った"),
]
BATAAN = [
    c("parker", "ジョージ・パーカー", "fa", ["methodical", "tenacious"], rank="少将", formation="fa-2c", note="第2軍団長"),
    c("homma", "本間雅晴", "jp", ["methodical"], rank="中将", formation="jp-14a", note="第14軍司令官"),
    c("nara", "奈良晃", "jp", ["methodical"], rank="中将", formation="jp-65b", note="第65旅団長"),
    c("kitano", "北野憲造", "jp", ["aggressive"], rank="中将", formation="jp-4d", note="第4師団長"),
]
IMJIN = [
    c("brodie", "トム・ブロディ", "uk", ["methodical", "tenacious"], rank="准将", formation="uk-29bde", note="第29歩兵旅団長"),
    c("carne", "ジェームズ・カーン", "uk", ["tenacious", "inspiring"], rank="中佐", unit="uk-glosters", note="グロスター大隊長。235高地で囲まれ捕虜に。ヴィクトリア十字章"),
]
PRATZEN = [
    c("soult", "スルト", "fr", ["observant", "methodical"], formation="fr-4c", note="第4軍団長。ゴルトバッハの谷に隠れて高地を突いた"),
    c("sainthilaire", "サン=ティレール", "fr", ["aggressive", "tenacious"], formation="fr-sh", note="師団長"),
    c("vandamme", "ヴァンダム", "fr", ["aggressive"], formation="fr-va", note="師団長"),
    c("kolowrat", "コロヴラート", "co", ["methodical"], formation="co-4col", note="第4縦隊のオーストリアの部隊を率いた"),
    c("miloradovich", "ミロラドヴィチ", "co", ["aggressive", "inspiring"], unit="ru-milo-1", note="第4縦隊のロシアの部隊を率いた"),
]

# --- 清川江(検索結果の要約:Wikipedia の Battle of the Ch'ongch'on River・Laurence B. Keiser)。第25歩兵師団・志願軍の長は確かめられず架空のまま
CHONGCHON = [
    c("walker", "ウォルトン・ウォーカー", "un", ["aggressive"], formation="un-8a", note="米第8軍司令官。右翼の危険が見えても前進を続けさせた"),
    c("coulter", "ジョン・B・コールター", "un", ["cautious"], formation="un-ix", note="第9軍団長"),
    c("keiser", "ローレンス・カイザー", "un", ["tenacious"], formation="un-2id", note="第2歩兵師団長。軍隅里で師団が崩れ、戦いの終わりに解任された"),
]

TABLE = {
    "coral-sea-1942-05-08": [
        c("fletcher", "フランク・J・フレッチャー", "us", ["cautious", "tenacious"], rank="少将", formation="us-tf17", note="第17任務部隊"),
    ],
    "midway-1942-06-04": [
        c("nagumo", "南雲忠一", "jp", ["cautious", "methodical"], rank="中将", formation="jp-kb", note="第一航空艦隊司令長官"),
        c("spruance", "レイモンド・スプルーアンス", "us", ["observant", "methodical"], rank="少将", formation="us-tf16f", note="第16任務部隊(エンタープライズ・ホーネット)"),
        c("fletcher", "フランク・J・フレッチャー", "us", ["cautious", "tenacious"], rank="少将", formation="us-tf17f", note="第17任務部隊(ヨークタウン)。全体の指揮をとり、ヨークタウンが傷ついた後はスプルーアンスに戦術の指揮を譲った"),
    ],
    "midway-i168-1942-06-06": [
        c("tanabe", "田辺弥八", "jp", ["methodical", "observant"], rank="少佐", unit="jp-i168", note="伊168の艦長。警戒の駆逐艦の幕をくぐってヨークタウンとハムマンを雷撃し、爆雷の攻撃を逃れて帰った"),
    ],
    "malaya-sea-1941-12-10": [
        c("phillips", "トム・フィリップス", "uk", ["reckless"], rank="大将", formation="uk-force-z", note="東洋艦隊司令長官。無線を封止して戦闘機の援護を呼ばなかった。プリンス・オブ・ウェールズとともに戦死"),
        c("matsunaga", "松永貞市", "jp", ["methodical"], rank="少将", formation="jp-22af", note="第22航空戦隊司令官"),
    ],
    "bastogne-1944-12-19": BASTOGNE,
    "bastogne-1944-12": BASTOGNE,
    "edson-ridge-1942-09-12": [
        c("edson", "エドソン", "us", ["tenacious", "inspiring"], rank="中佐", formation="us-edson"),
        c("kawaguchi", "川口清健", "jp", ["aggressive", "reckless"], formation="jp-kawaguchi", note="川口支隊長"),
    ],
    "slim-river-1942-01-07": [
        c("shimada", "島田豊作", "jp", ["aggressive", "mobile"], rank="少佐", unit="jp-shimada", note="島田戦車隊を率いて夜の突進を行った"),
    ],
    "arras-1940-05-21": [
        c("rommel", "ロンメル", "de", ["aggressive", "mobile", "observant"], formation="de-7pz", note="第7装甲師団長。8.8cm 高射砲で急ごしらえの砲列を作った"),
    ],
    "hannut-1940-05-12": [
        c("prioux", "プリウー", "fr", ["methodical", "tenacious"], formation="fr-cc", note="騎兵軍団長"),
        c("hoepner", "ヘプナー", "de", ["aggressive", "mobile"], formation="de-xvi", note="第16自動車化軍団長"),
    ],
    "villers-bocage-1944-06-13": [
        c("erskine", "アースキン", "uk", ["cautious", "methodical"], formation="uk-7ad", note="第7機甲師団長。17時ごろ町からの撤退を命じた"),
        c("hinde", "ウィリアム・ハインド", "uk", ["aggressive", "mobile"], rank="准将", formation="uk-22", note="第22機甲旅団長"),
        c("wittmann", "ミハエル・ヴィットマン", "de", ["aggressive", "observant"], unit="de-101-2", note="第101SS重戦車大隊 第2中隊長"),
    ],
    "raseiniai-1941-06-24": [
        c("raus", "エアハルト・ラウス", "de", ["methodical", "tenacious"], formation="de-raus", note="ラウス戦闘団の指揮官"),
        c("solyankin", "エゴール・ソリャンキン", "su", ["aggressive", "tenacious"], formation="su-2td", note="第2戦車師団長"),
    ],
    "kasserine-1943-02-20": [
        c("stark", "アレクサンダー・スターク", "us", ["tenacious", "cautious"], rank="大佐", formation="us-stark", note="第26連隊戦闘団長。峠の陣地の指揮を任された"),
        c("robinett", "ポール・ロビネット", "us", ["methodical", "observant"], rank="大佐", formation="us-ccb", note="第1機甲師団B戦闘団の指揮官"),
        c("bulowius", "カール・ビューロヴィウス", "de", ["aggressive", "mobile"], rank="少将", formation="de-dak", note="アフリカ軍団戦闘団の指揮官"),
    ],
    "northern-bulge-1944-12-16": NORTHERN_BULGE,
    "st-vith-1944-12-20": ST_VITH,
    "krinkelt-rocherath-1944-12-17": KRINKELT,
    "arracourt-1944-09-19": ARRACOURT,
    "carentan-1944-06-12": CARENTAN,
    "cantigny-1918-05-28": CANTIGNY,
    "saint-mihiel-1918-09-12": SAINT_MIHIEL,
    "iwo-jima-1945-02-19": IWO_JIMA,
    "market-garden-1944-09-17": MARKET_GARDEN,
    "nijmegen-1944-09-17": NIJMEGEN,
    "goodwood-1944-07-18": GOODWOOD,
    "kursk-south-1943-07-05": KURSK_SOUTH,
    "prokhorovka-1943-07-12": PROKHOROVKA,
    "ponyri-1943-07-07": PONYRI,
    "kharkov-1943-03-11": KHARKOV43,
    "korsun-1944-02-16": KORSUN,
    "seelow-1945-04-16": SEELOW,
    "schmidt-1944-11-02": SCHMIDT,
    "remagen-1945-03-08": REMAGEN,
    "arnhem-1944-09-18": ARNHEM,
    "dubno-1941-06-26": DUBNO,
    "sedan-1940-05-13": SEDAN,
    "gazala-1942-05-27": GAZALA,
    "savo-1942-08-09": SAVO,
    "tassafaronga-1942-11-30": TASSAFARONGA,
    "guadalcanal-1942-11-14": GUADALCANAL_NB,
    "java-sea-1942-02-27": JAVA_SEA,
    "surigao-1944-10-25": SURIGAO,
    "denmark-strait-1941-05-24": DENMARK_STRAIT,
    "tarawa-1943-11-20": TARAWA,
    "kohima-1944-04-17": KOHIMA,
    "peleliu-1944-09-15": PELELIU,
    "inchon-1950-09-15": INCHON,
    "chipyong-ni-1951-02-13": CHIPYONG_NI,
    "imjin-1951-04-22": IMJIN,
    "bataan-1942-04-03": BATAAN,
    "pratzen-1805-12-02": PRATZEN,
    "chongchon-1950-11-25": CHONGCHON,
    "iwo-suribachi-1945-02-19": IWO_SURIBACHI,
    "ortona-1943-12-21": [
        c("heidrich", "リヒャルト・ハイドリッヒ", "fj", ["tenacious", "inspiring"], rank="中将", formation="fj-1", note="第1降下猟兵師団長"),
    ],
}


def apply(scenario):
    """シナリオの辞書に、史実の指揮官を書く(なければ何もしない)。支援ポイントの支給量(support_points.py)と航空司令部の機種(air_types.py)もここで書く"""
    __import__("support_points").apply(scenario)
    __import__("air_types").apply(scenario)
    if scenario["id"] in TABLE:
        rest = json.dumps({k: v for k, v in scenario.items() if k != "commanders"}, ensure_ascii=False)
        # シナリオにない部隊・上級部隊の指揮官は書かない(同じ表を版の違うシナリオで使い回すため)
        scenario["commanders"] = [x for x in TABLE[scenario["id"]] if f'"{x.get("unitId") or x.get("formationId")}"' in rest]
    return scenario


if __name__ == "__main__":
    files = list((ROOT / "data/scenarios").glob("*.json")) + list((ROOT / "mods").glob("*/scenarios/*.json"))
    for f in files:
        s = f.read_text(encoding="utf-8")
        d = json.loads(s)
        if d.get("id") not in TABLE:
            continue
        apply(d)
        f.write_text(json.dumps(d, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"wrote {f.relative_to(ROOT)}")
    sys.exit(0)
