# マチトリ | 夕凪港

絵本調の画面とアセット読み込み構成で作り直した、スマホ横画面向けのローカル2人対戦版です。

## 起動

1. このフォルダで `python3 -m http.server 8000 --bind 0.0.0.0` を実行します。
2. PCなら `http://localhost:8000/`、同じWi-Fiのスマホなら `http://PCのIPv4アドレス:8000/` を開きます。
3. 「2人対戦」から開始します。中断後は同じブラウザの「続きから」で再開できます。

HTMLの直接ダブルクリックでは、素材や画面テンプレートの取得がブラウザで制限されます。

## ディレクトリ

| パス | 用途 |
| --- | --- |
| `assets/manifest.json` | 使用するテーマファイルを指定 |
| `assets/themes/storybook/theme.json` | テンプレート・CSS・素材への参照と初期キャラID |
| `assets/themes/storybook/screens/` | ホーム、対戦、プレイヤー欄、物件、試合結果、メニュー、ダイスのHTML |
| `assets/themes/storybook/characters/` | 少女と少年の顔アイコン・立ち絵 |
| `assets/themes/storybook/board/` | 港の背景、埠頭、マスの台座と特殊マスの記号 |
| `assets/themes/storybook/buildings/` | 建設4段階の画像 |
| `assets/themes/storybook/dice/` | ダイスのスキンごとに1〜6の面画像 |
| `src/game/` | 対戦ルールと保存 |
| `src/data/` | 32マスの順番、物件データ、ゲーム設定 |
| `src/motion/` | ダイスの転がり、マス間の移動座標 |
| `src/view/` | 状態を画面に反映し、入力を対戦ルールに渡す処理 |
| `tests/` | ルール、マス、保存の自動テスト |
| `sw.js` | オフライン用 Service Worker（一覧は `tools/build-sw.mjs` が生成） |
| `icons/` | PWA 用 PNG アイコン |

## 差し替え

- キャラを追加するには、`characters` に新しいIDの `poses` を登録し、`players` に使うIDを指定します。最低限の画像は `standing` と `portrait` です。必要に応じて `idle`、`move`、`purchase`、`build`、`pay`、`win`、`lose` の画像も登録できます。今回の移動・反応は、共通アニメーションで立ち絵を動かしています。
- ダイスは `diceSkins` にラベルと面画像6枚を1〜6の順で登録します。出目はゲーム側が確定し、共通の動作で該当の面を上にして止めます。
- ボードやボタン、文字の色、画面の構成は同じテーマ内の画像・CSS・HTMLで変更できます。HTML内の `{{...}}` はゲームの状態を表示する挿入口です。ボタンの `data-action`、マスや駒の操作用属性は実行時に使われます。
- マス画像を置き換える場合は既存画像の縦横比と中心位置を基準にします。マスの並びと移動経路を変える場合は `src/data/harbor.mjs` と `src/motion/board.mjs` が対象です。

## GitHub Pages で公開

ビルド不要の静的サイトなので、リポジトリのルートをそのまま公開できます。

1. GitHub にリポジトリを作り、このフォルダを push します。
2. リポジトリの Settings → Pages → Build and deployment で、Source を「Deploy from a branch」、Branch を `main` / `/ (root)` にします。
3. 数分後に `https://<ユーザー名>.github.io/<リポジトリ名>/` で開けます。

## PWA（ホーム画面に追加・オフライン）

- Android の Chrome はメニューの「アプリをインストール」、iPhone の Safari は共有 →「ホーム画面に追加」で、全画面アプリとして起動できます。
- 一度開くと `sw.js` が全ファイルをキャッシュし、以後はオフラインでも遊べます。オンライン時は常に最新を取りに行きます。
- ファイルを追加・削除・変更したら、push 前に `node tools/build-sw.mjs` を実行して `sw.js` のキャッシュ一覧と版を更新してください。
- アイコンは `icon.svg` と `icons/` の PNG（通常・maskable・apple-touch-icon）です。

対戦ルールと保存方式は既存のローカル版から引き継いでいます。STARTは下、進行は下から左回り、勝利条件は独占または相手の破産です。

```sh
node --test tests/game.test.mjs
```
