# 音の素材の置き場

## BGM(`bgm/`)
曲はユーザーの作曲(STRATAGEM 戦機のために)。ファイル(.m4a・.mp3・.ogg)をここに置き、`bgm/manifest.json` に場面ごとに書きます。今の割り当て:

| 曲 | ファイル | 場面 |
|---|---|---|
| Main Theme | `main-theme.m4a` | `title`(表紙・作戦の選択・続きから・手引きなど)・`winning`(戦闘で優勢) |
| Strategy | `strategy.m4a` | `strategy`(作戦命令・戦場を作る・オンライン対戦と待合・設定・シナリオパック・戦役と戦争の地図) |
| 戦闘詳報 | `battle-report.m4a` | `report`(結果の画面・図鑑) |
| Rearguard | `rearguard.m4a` | `losing`(戦闘で劣勢) |
| Art of War・空母機動部隊・訓示 | `art-of-war.m4a`・`carrier-task-force.m4a`・`address.m4a` | `battle`(戦闘の通常時。前と違う曲をでたらめに) |

- 場面:`title`・`strategy`・`report`・`battle`・`naval`(海戦の通常時。なければ `battle`)・`winning`・`losing`。曲のない場面は、戦闘の系統なら `battle`、ほかは `title` の曲
- 曲の切れ目は4秒の溶暗・溶明。1曲だけの場面も終わりの前に溶暗して頭から。新しい場面にも今の曲が合えば切らずに流す
- 戦闘の戦況(`src/battleMood.ts`):自軍の損耗・敵の損耗の見積もり・始めからの目標の得失で測り、3ターン目から、同じ判定が2ターン続いたら変える(入る閾値ととどまる閾値を分ける)。そのうえ今の曲を90秒より長く流してから入れ替える(`bgm.ts` の `BATTLE_MIN_PLAY`)
- 曲の大きさは -23 LUFS ほどにそろえ、AAC 128kbps に詰めた。音量の既定は控えめ(設定の「BGM」 0.3。`src/audio.ts`)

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
