# Pixel Showcase Engine Editor 再建仕様書

Status: Active
Scope: Editor scratch rebuild
Last updated: 2026-06-04

この文書は、現在作っている Pixel Showcase Engine Editor の要件・仕様・最終ゴール・ユーザー要望を一つにまとめた正本である。

以後、Editor 実装・UI 判断・AI-DLC タスク化・レビューでは、この文書を参照する。

## 1. 目的

Pixel Showcase Engine Editor は、ゲーム開発ツールではなく、ドットプレート世界を舞台演出するための `showcase shooting studio` である。

目的は、ユーザーがドットプレート素材を舞台上に置き、見えている画角そのものを構図として調整し、光・見え方・質感を整え、Web展示URLまたはシーンデータとして出力できるようにすること。

重要なのは「機能がたくさんあること」ではない。

重要なのは以下である。

- 触った瞬間に何をすればよいか分かる
- プレビューが主役に見える
- ドットプレートの板感・ミニチュア感が保たれる
- 操作がカチカチと pixel world に合っている
- UI が格好よく、使うモチベーションが上がる
- 初心者に内部概念を考えさせない

## 2. 最終ゴール

最終的な MVP ゴールは次である。

> 非専門家ユーザーが、空の舞台を開き、プレビュー上で素材・カメラ・光を直接選び、pixel 単位で配置を整え、見えている画角をそのまま最終構図として決定し、見え方を整えて、展示用URLまたは JSON として出力できる desktop-first editor。

最終形は、一般的なゲームエンジンや Unity clone ではない。

目指す感覚は以下に近い。

- Blender/Fusion360 的に、直接触って配置やカメラを決められる
- GlifStudio 的に、触る前から見た目の質が高い
- 撮影スタジオ的に、構図・光・質感が主役
- Pixel Showcase Engine らしく、plate feeling と pixel fidelity が崩れない

## 3. 最重要思想

### 3.1 This is NOT a game engine

Editor はゲームエンジンではない。

禁止する方向:

- gameplay system
- free-roam movement
- battle / quest / inventory
- character controller
- physics gameplay
- open world
- AAA rendering
- photoreal drift

### 3.2 Editor is a shooting studio

Editor は Unity clone ではなく、構図を作る撮影スタジオである。

ユーザーがやりたいことは、内部データを編集することではなく、舞台を見ながら「ここに置く」「この角度で見せる」「この光で魅せる」を決めること。

### 3.3 Scene = stage / Shot = composition

内部的には Scene / Shot 分離を守る。

ただし UI 前面には `Scene` や `Shot` のような内部用語を出しすぎない。

ユーザー向けには以下の言葉を優先する。

- 素材
- カメラ
- 光
- 見え方
- 舞台
- 出力

## 4. ユーザーから明示された要望

この章は会話中にユーザーから出た要望の保存場所である。実装時に失念してはいけない。

### 4.1 AI-DLC と既存資産

- AI-DLC 関連ファイルは残す
- AGENTS.md、ADR、Non-Goals、Terminology、Skills、Schemas は維持する
- アプリケーション本体は scratch rebuild してよい
- 既存の失敗実装は破棄してよいが、履歴として push 済みにしておく
- 既存保存ブランチ: `feature/issue-30-ui-skeleton-reset`
- scratch rebuild ブランチ: `codex/editor-scratch-rebuild`

### 4.2 Node 運用

- Node バージョンを勝手に上げ下げしない
- PATH を切り替えて別 Node を使わない
- `node@22` などへ切り替えない
- 起動や build の失敗は、実装・Vite・import/export・server 設定を普通に調査して直す

### 4.3 初期スコープ

- 最初は desktop only でよい
- 最初は空ステージでよい
- 最初は背景なしでよい
- 最初は import なしでよい
- ただし、操作検証用に最低限のデフォルト素材を置くことは許容する
- モバイルは後続でよいが、将来は desktop 縮小版ではなく専用設計にする

### 4.4 UI 品質基準

ユーザーの不合格基準:

- 使いづらい
- かっこ悪い
- 何が何の機能か分からない
- 何ができるか分からない
- いま何をしているか分からない
- 画面がぐちゃぐちゃ
- 1画面に収まっていない
- 余白が無駄に多い
- 解像度が低く見える
- raw browser default に見える
- debug UI に見える

過去 UI は `2/100` と評価された。これは改善対象ではなく、破棄すべき失敗 baseline と扱う。

### 4.5 Preview 操作

- プレビューが主役
- プレビュー上で素材を直接クリック選択したい
- inspector のリストから素材を選ぶのは主操作として不適切
- hero 以外の前景素材も preview 上で選択できる必要がある
- preview 上で object / camera / light を直接触れる方向にする
- 自カメラの水色四角のような邪魔 marker は不要
- プレビューに余計な説明カードやチップを置かない
- 見えている画角そのものが最終構図になる

### 4.6 操作体系

- object と camera の操作体系をできるだけ同じにする
- 「何を操作するか」を選ぶ
- 選んだ対象に同じ transform 操作を適用する
- 移動は `1 unit = 1 pixel` の stepwise 操作
- ドラッグしても連続補間ではなく、カチカチ進む感覚を優先する
- object 回転は MVP1 では Y 回転に絞る
- camera / light は MVP1 では移動を優先する
- Shift + マウス操作でカメラ pan できるようにしたい
- camera はもっと引けるようにする
- カメラロック / アンロック、構図ロックを上部に置きたい

### 4.7 Inspector

- inspector は preview に被せない
- desktop は preview + right inspector が基本
- 狭い desktop や mobile では下部固定 inspector を検討する
- inspector 内だけスクロールする
- タブと中身が preview を挟んで分断される構造は禁止
- inspector は補助であり、preview 操作の代替として重複しすぎない
- 詳細値は `詳細` に隠す
- 初期表示は初心者に分かる項目だけにする

### 4.8 見え方・素材・舞台

- 露出が暗すぎて、最大値が普通に見える状態は禁止
- DOF / ぼけ / 露出 / FOV など、カメラをいい感じにする機能は重要
- 素材には material preset が必要
- material preset は `標準 / プラスチック / メタル / ミラー`
- 色は asset 由来を維持し、質感だけ変える
- dotplatepro JSON も素材として使いたい
- dotplatepro JSON は色情報と透過色を正しく扱う
- 舞台背景の ON/OFF と差し替えが必要
- 遠景背景と舞台背面画像は区別する

### 4.9 GitHub / Issue 運用

- feature branch で開発し、main に入れる運用にする
- 決めたことは issue / docs に残す
- チケットは順次 close またはステータス更新する
- エビデンスを残す
- ユーザーに確認を求めるときは、チケット内容と確認すべきことを明確にする

### 4.10 フィードバック時の必須情報

ユーザーへ動作確認を依頼する場合、常に以下を出す。

- 動作確認URL
- 見てほしい点
- 次に進めようとしているタスク

## 5. 初心者優先ポリシー

UI に出すのは、初心者でも意味が想像できる操作だけにする。

原則:

- 分かりづらい機能は削除する
- 必要なら自動適用する
- 必要なら `詳細` に隠す
- 内部概念名を UI 前面に出さない
- 設定しないと成立しない挙動を禁止する

UI 前面に出さない言葉:

- Scene
- Shot
- Placement
- dragAxis
- transformMode
- focusObject
- layer
- asset metadata

ただし内部実装としては保持してよい。

## 6. Layout 仕様

### 6.1 Desktop MVP

desktop は以下を基本とする。

- Top bar
- Preview
- Right inspector
- Status / evidence area if needed

重要:

- preview が最大領域
- right inspector は preview に被せない
- body 全体の縦スクロールは避ける
- inspector 内だけスクロールする
- top bar は最小限にする

Top bar に常設してよいもの:

- PSE / app identity
- 読込
- 戻す
- やり直し
- 出力
- カメラロック

Top bar から退避するもの:

- URL 発行フォーム
- 下書き / 破棄の大きな常設ボタン
- 長い状態表示
- 技術用語チップ

### 6.2 Mobile 将来仕様

mobile は desktop の縮小版にしない。

将来仕様:

- Top bar
- Preview
- Bottom fixed inspector
- inspector は preview に被せない
- inspector 内だけスクロール
- desktop 用の横長 toolbar をそのまま縮小しない

## 7. Interaction 仕様

### 7.1 選択

主選択は preview 上で行う。

必須:

- object を preview クリックで選べる
- hero 以外の object も選べる
- object 以外の stage クリックで camera 操作へ戻れる
- 選択状態は輪郭など、邪魔しない表現にする
- 本体色を発光させたり塗り替えたりしない

### 7.2 共通 Transform

object / camera / light は、可能な限り同じ操作モデルにする。

モデル:

1. 操作対象を選ぶ
2. 同じ move 操作を使う
3. 対象に応じて適用先が変わる

適用先:

- object: object position
- camera: camera rig position / target
- light: light position / direction

### 7.3 Stepwise Movement

移動は pixel step が必須。

- `1 unit = 1 pixel`
- 連続補間しない
- 一定 delta ごとに `+1 / -1`
- カチカチ進む体験にする
- rendering だけでなく操作感にも pixel world を貫く

### 7.4 Rotation

MVP1 の object 回転:

- Y 回転のみ
- stepwise
- 大きなリングで対象を隠さない
- 15度単位など、段階操作にする

camera / light:

- MVP1 では移動を優先
- 向き変更は camera target 操作または view 操作で整理する

### 7.5 Camera

Camera は最重要である。

必須:

- 見えている view が最終構図
- カメラをもっと引ける
- Shift + mouse pan
- 構図ロック / アンロック
- FOV 調整
- 露出 / ぼけ / DOF と一体で扱う

禁止:

- viewer を自由探索化する
- ゲーム的 free-roam camera にする
- camera marker が主役を邪魔する

### 7.6 Light

MVP1:

- Directional light x1
- Ambient light x1
- 光の強さを調整できる
- light を選択・移動できる方向へ進める

MVP1 外:

- multi-light rig
- light1 / light2 の複数管理

## 8. Inspector 仕様

Inspector は補助である。

通常表示と詳細表示を分ける。

### 8.1 素材

通常:

- 選択中 object
- 移動
- Y 回転
- 質感
- 削除
- リセット

詳細:

- asset id
- layer
- visible
- size
- metadata

### 8.2 カメラ

通常:

- 構図ロック
- FOV
- カメラ位置
- カメラ pan / 引き
- リセット

詳細:

- position 数値
- target 数値
- manual focus

### 8.3 光

通常:

- 主光源の位置 / 方向
- 主光源の強さ
- ambient 強度
- リセット

詳細:

- 数値座標

### 8.4 見え方

通常:

- look preset
- ぼけ
- 露出
- DOF on/off

詳細:

- manual focus point
- focus X/Y/Z
- blur strength raw value

### 8.5 舞台

通常:

- 床
- 舞台背面 ON/OFF
- 舞台背面差し替え
- 遠景背景差し替え / クリア

詳細:

- stage size
- ground size
- backdrop position

### 8.6 出力

通常:

- JSON export
- Viewer URL
- share URL

詳細:

- raw scene JSON
- raw shot JSON

## 9. Visual Direction

目標:

- ultra chic
- ultra minimal
- artistic
- professional creative tool
- 触るだけでモチベーションが上がる

避ける:

- browser default
- debug UI
- 角丸 pill だらけ
- 無駄な余白
- テキストボタンの壁
- 低密度で低解像度に見える UI
- 右・左・下に意味不明なパネルが散る構造

採用:

- sharp rectangle
- dark polished surface
- bone text
- muted brass accent
- clear active state
- compact icon-first controls
- tabular numbers
- preview を引き立てる細線

ただし、デザインは装飾ではなく操作理解を助けるために使う。

## 10. 自動適用

ユーザーが毎回設定しないと成立しない挙動は禁止する。

自動適用するもの:

- 初期 camera は舞台全体が読める位置
- 初期 look は暗すぎない
- DOF は pixel readability を壊さない
- 新規素材は preview 内に見える位置へ置く
- 新規素材は自動選択する
- 新規素材は必要なら focus 対象にする
- 背景がなくても舞台として破綻しない default を持つ

## 11. 不採用になった方向

以下は不採用。

- Studio / Finder の二画面構成
- inspector が preview に被る構成
- preview を挟んで toolbar と inspector が分断される構成
- object list から選ぶことを主操作にする
- camera marker の大きな水色四角
- preview 上の説明カード
- `自由 / X / Y / Z` のような内部軸状態ボタンの常設
- `X +2 / 向きX +2` のようなボタン羅列
- URL / 下書き / 破棄の常設大型 UI
- desktop UI を mobile に縮小流用すること

## 12. MVP1 受け入れ条件

MVP1 editor は以下を満たす必要がある。

- 開いた瞬間に preview が主役に見える
- 1画面で主要操作が成立する
- object を preview 上でクリック選択できる
- hero 以外の object も選択できる
- object を pixel step で移動できる
- object を Y 回転できる
- camera 操作が object 操作と同じ考え方で扱える
- camera を引ける
- Shift + mouse pan ができる
- 光と見え方の変更が見た目に効く
- inspector が preview を邪魔しない
- 初心者に内部概念を考えさせない
- UI が触りたくなる品質に達している

MVP1 editor は以下なら不合格。

- 素材が置かれない / 表示されない
- preview 上で選択できない
- 操作対象が分からない
- 何ができるか分からない
- UI がぐちゃぐちゃ
- preview が主役に見えない
- build/runtime error が頻発する
- dist / dev / cloudflare で挙動差が大きい

## 13. 後続 Backlog

最初の clean desktop foundation 後に進める。

- glTF import
- dotplatepro JSON import
- dotplatepro 透過色 / 色互換
- stage backdrop image
- far background image
- material preset 強化
- mobile dedicated editor
- multi-light rig
- golden image comparison
- GitHub issue status automation
- Cloudflare tunnel stable preview

## 14. 実装・運用ルール

### 14.1 AI-DLC

- 1 task = 1 responsibility = 1 reviewable change
- 大量変更を一括で混ぜない
- AGENTS.md / ADR / Non-Goals を守る
- 迷ったら showcase philosophy を優先する

### 14.2 GitHub

- feature branch で作業する
- main へは merge で入れる
- issue には判断・実装・エビデンスを残す
- 完了した issue は close または status 更新する

### 14.3 動作確認

動作確認を依頼するときは必ず以下を出す。

- 動作確認URL
- 見てほしい点
- 次に進めようとしているタスク

### 14.4 Node

Node バージョンは変えない。

失敗時は build/runtime/import/export/キャッシュ/server を調査する。

## 15. 現在の最優先タスク

scratch rebuild の直近優先は以下。

1. 古い editor UI を捨て、preview + right inspector の最小構成にする
2. object を preview クリックで選択できるようにする
3. object / camera の操作モデルを統一する
4. 1 pixel step movement を実装する
5. 余計な UI を削除する
6. 起動・build・dist 反映を安定させる

ここが成立するまで、import や高度な見た目調整に進まない。
