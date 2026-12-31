# 建国顔で建国

王様の3Dの顔を指でひっぱって「国顔」を作り、その顔で国を動かすバカゲーです。ブラウザだけで動きます。

## 遊びかた

`index.html` をブラウザで開くだけです（ビルド不要）。GitHub Pages でもそのまま公開できます。

- マップのマスをタップして、行き先と使う顔を選ぶ
- 顔をひっぱって注文どおりの国顔を作る（この間は時間が止まる）
- 「この顔で行く！」で判定。1回の行動に3ヶ月（15秒）か半年（30秒）、遠いとさらに3ヶ月かかる
- 10年（ちょうど10分）後のお金が得点

| 顔 | 使う場面 |
| --- | --- |
| 建国顔 | ゲーム開始、領土づくり、町の発展 |
| 傾国顔 | 敵の武力と民心を下げ、貢がせる |
| 亡国顔 | 幸の薄さで国ごと滅ぼす |
| 救国顔 | 味方を救い、仕送りを増やす |
| 護国顔 | 攻めてきた敵を追い返す |

## ファイル

| ファイル | 中身 |
| --- | --- |
| `faces.js` | 国顔の判定基準。配点、合格ライン、減点、根拠 |
| `logic.js` | 国のパラメータ、行動、お金、敵襲などのルール |
| `head.js` | ひっぱれる3Dの顔と、顔の特徴量の計算 |
| `map.js` / `app.js` / `sound.js` | 地図の描画 / 画面と進行 / 音 |
| `tools/balance.js` | 自動プレイで得点の分布を見る（`node tools/balance.js`） |

## 判定基準の根拠

SNSで広まった「国顔」の解説を調べ、書かれていた特徴を顔のパーツの動きに置きかえました。項目ごとの根拠は `faces.js` の `src` と、ゲーム内の「国顔ずかん」にあります。

- 国顔診断：[建国顔](https://fasme.asia/etc/kokugao-1/)、[傾国顔](https://fasme.asia/etc/kokugao-2/)、[護国顔](https://fasme.asia/etc/kokugao-3/)、[救国顔](https://fasme.asia/etc/kokugao-5/)
- 俳優アンケートの理由コメント：[建国顔](https://news.allabout.co.jp/articles/o/126232/)、[傾国顔](https://news.allabout.co.jp/articles/o/108958/)、[亡国顔](https://news.allabout.co.jp/articles/o/125748/)、[救国顔](https://news.allabout.co.jp/articles/o/126036/)、[護国顔](https://news.allabout.co.jp/articles/o/125882/)
- 解説：[国顔7タイプ診断](https://note.com/dethos_2025/n/n1be70de92067)、[国顔診断のやり方](https://mo-la.jp/trend/140452/)、[韓国顔ガイド](https://otanew.jp/korean-face-characteristics-complete-guide/)、[顔タイプのまとめ](https://www.lemon8-app.com/@user8579224815456/7581116147462947340?region=jp)

もともと印象で語られる言葉なので、公式な定義はありません。亡国顔の眉など、印象語から補った項目には［推］と書いています。

## ライブラリ

[three.js](https://threejs.org/) r128（MIT License、`THREE-LICENSE.txt`）
