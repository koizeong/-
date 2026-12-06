# 音の素材の置き場

## BGM(`bgm/`)
曲のファイル(.ogg か .mp3)をここに置き、`bgm/manifest.json` に場面ごとに書きます。

```json
{
  "tracks": [
    { "file": "title.ogg", "title": "表紙", "scenes": ["title"] },
    { "file": "briefing.ogg", "scenes": ["briefing"] },
    { "file": "battle1.ogg", "scenes": ["battle"] },
    { "file": "battle2.ogg", "scenes": ["battle"] },
    { "file": "naval.ogg", "scenes": ["naval"] },
    { "file": "campaign.ogg", "scenes": ["campaign", "war"] },
    { "file": "victory.ogg", "scenes": ["victory"], "once": true },
    { "file": "defeat.ogg", "scenes": ["defeat"], "once": true }
  ]
}
```

- 場面:`title`(表紙とメニュー)・`briefing`(作戦命令)・`battle`(陸の戦闘)・`naval`(海戦)・`campaign`(戦役地図)・`war`(戦争地図)・`victory`・`defeat`(結果)
- 1つの場面に曲が2つ以上あれば順に回します。曲のない場面は `title` の曲(勝敗は鳴らさない)
- `once: true` の曲は繰り返しません。場面が変わると2秒かけて入れ替えます
- 音量は設定の画面の「BGM」(`packages/client/src/audio.ts`)

## 効果音(`sfx/`)
置かなければブラウザの中で合成した音が鳴ります。今の素材は `tools/assets/fetch_sfx.py` が OpenGameArt と Wikimedia Commons の CC0・パブリックドメインの録音から切り出したもの(小銃・機関銃・砲・艦砲・砲撃・爆発・水柱・被弾・魚雷・マスケット・一斉射撃。飛行機・対空砲火と画面の音は合成のまま)。出典は表紙の「写真と音の出典」に出ます。素材を替えるときはスクリプトの `CLIPS`・`SOURCES` を直して作り直すか、ファイルを置いて `sfx/manifest.json` に書きます。

```json
{
  "files": { "artillery": ["artillery-1.ogg", "artillery-2.ogg", "artillery-3.ogg"], "naval": "naval-gun.ogg" },
  "gain": { "artillery": 0.8 }
}
```

- 1つの種類に何通りか並べると、鳴らすたびに前と違うものを選びます(同じ音の繰り返しを避ける)
- 戦場の音は鳴らすたびに高さ(±6%)と大きさ(±15%)を少し揺らし、遠い・小さい出来事は高い音を削ってくぐもらせます。画面の音(click・order・turnEnd・alert・victory・defeat)は揺らしません
- `gain` は素材ごとの音量の物差し(素材の大きさの違いをそろえる)
- 公開のリポジトリに入るので、使えるのは CC0・パブリックドメインの素材だけ(出典は `credits` に書く)

種類:rifle・mg・cannon・artillery・explosion・bigExplosion・naval・splash・shellHit・torpedo・plane・flak・volley・musket・click・order・turnEnd・alert・victory・defeat(`audio.ts` の `SFX_KINDS`)
