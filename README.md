# 建国顔で建国

写真のようにリアルな3Dの王様の顔を指で引っぱって「国顔」を作り、その顔で国を動かすバカゲーです。ブラウザだけで動きます。

![お手本の建国顔](assets/face/ref_found.jpg) ![お手本の傾国顔](assets/face/ref_lure.jpg) ![お手本の亡国顔](assets/face/ref_ruin.jpg)

## 動かしかた

ビルドは不要です。ES Modules を使っているので、ファイルを直接開くのではなく、サーバー経由で開いてください。

```
python3 -m http.server 8000
```

`http://localhost:8000/` を開きます。GitHub Pages でもそのまま動きます。

## 遊びかた

- 3Dの地図をドラッグで動かし、2本の指で拡大。土地を選んで、行き先と使う顔を決める
- 顔の点をつまんで引っぱり、注文どおりの国顔を作る（この間は時間が止まる）。色のついた点が、まだ注文に届いていない所
- 「決め手」だけは、ひかえめ・しっかり・思いきりの加減まで見られる
- 作った顔はリセットされない。同じ国顔は、次も前の続きから始まる
- 顔のまわりをなぞると360度まわる。鼻の高さ、鼻先の向き、アゴの前後、眉のほりは横顔から引っぱる。2本の指か「目もと」で拡大できる
- 「この顔で行く！」で判定。1回の行動に3ヶ月（15秒）か半年（30秒）かかる
- 敵は「ドヤ帝国」ひとつ。各地に5つの拠点があり、残りの拠点が多いほど帝都の守りが固い。全部落とすと600万
- 10年（ちょうど10分）後のお金が得点

| 顔 | 使う場面 |
| --- | --- |
| 建国顔 | ゲーム開始、領土づくり、町の発展 |
| 傾国顔 | 敵の武力と民心を下げ、貢がせる |
| 亡国顔 | 幸の薄さで拠点ごと滅ぼす |
| 救国顔 | 味方を救い、仕送りを増やす |
| 護国顔 | 攻めてきた帝国軍を追い返す |

## 顔の作りこみ

操作は引っぱるだけです。正面と横顔あわせて18種類の点があり、縦・横・前後に引くと、眉と目の距離、目の開き、鼻の高さ、アゴの長さなどが変わります。髪型11種、髪色10色、顔立ち5種、ひげ6種、メイク4種、瞳5色は「見た目」から選べます。

- 眉・目・鼻・口・輪郭は、それぞれ専用の形の変化で動きます。眉は形を保ったまま上下し、目の位置は変わりません
- ほぼまっすぐ引いたときは、ななめのぶれを無視します。眉の点は、目の点と重ならないように少し上に出しています
- いっぱいまで引いても、顔として成り立つ範囲で止まります。組み合わせで不自然になるところは `face.js` の `weights()` で抑えています
- 仕上げは `photo.js` で、やわらかい光のにじみ、フィルムのような階調、細かい粒子を重ねています

## ファイル

| ファイル | 中身 |
| --- | --- |
| `faces.js` | 国顔の判定基準。配点、合格ライン、減点、根拠 |
| `logic.js` | 国のパラメータ、行動、お金、敵襲などのルール |
| `face.js` | 顔。引っぱる点の定義、形の変化、肌・目・眉・ひげの質感、特徴量の計算 |
| `photo.js` | 写真らしい仕上げ（光、階調、粒子、背景） |
| `hair.js` | 髪型。毛束の道すじを頭の形にそって計算する |
| `map3d.js` | 3Dの地図 |
| `app.js` / `sound.js` | 画面と進行 / 音 |
| `tools/balance.mjs` | 自動プレイで得点の分布を見る（`node tools/balance.mjs`） |
| `tools/portraits.html` | 各国の王とお手本の顔写真を作るページ |

## 判定基準の根拠

SNSで広まった「国顔」の解説を調べ、書かれていた特徴を顔のパーツの動きに置きかえました。項目ごとの根拠は `faces.js` の `src` と、ゲーム内の「国顔ずかん」にあります。

- 国顔診断：[建国顔](https://fasme.asia/etc/kokugao-1/)、[傾国顔](https://fasme.asia/etc/kokugao-2/)、[護国顔](https://fasme.asia/etc/kokugao-3/)、[救国顔](https://fasme.asia/etc/kokugao-5/)
- 俳優アンケートの理由コメント：[建国顔](https://news.allabout.co.jp/articles/o/126232/)、[傾国顔](https://news.allabout.co.jp/articles/o/108958/)、[亡国顔](https://news.allabout.co.jp/articles/o/125748/)、[救国顔](https://news.allabout.co.jp/articles/o/126036/)、[護国顔](https://news.allabout.co.jp/articles/o/125882/)
- 解説：[国顔7タイプ診断](https://note.com/dethos_2025/n/n1be70de92067)、[国顔診断のやり方](https://mo-la.jp/trend/140452/)、[韓国顔ガイド](https://otanew.jp/korean-face-characteristics-complete-guide/)、[顔タイプのまとめ](https://www.lemon8-app.com/@user8579224815456/7581116147462947340?region=jp)

もともと印象で語られる言葉なので、公式な定義はありません。印象語から補った項目と、メイクの条件の一部には［推］と書いています。

## 使っているもの

- 顔、目、まつ毛、歯、服の土台：[MakeHuman](https://static.makehumancommunity.org/) の CC0 データ（Data Collection AB、Joel Palmius、Jonas Hauquier。服は Margaret Toigo）を加工
- 3D表示：[three.js](https://threejs.org/) 0.187（MIT License、`vendor/THREE-LICENSE.txt`）
- フォント：Shippori Mincho B1、Zen Kaku Gothic New（SIL Open Font License、Google Fonts）

登場する顔はすべて架空で、実在の人物をモデルにしていません。
