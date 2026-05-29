# Editor UI Recovery Plan

Status: Active

## 現状評価

現状の Editor UI は `2/100` と判定する。

理由は機能不足ではない。以下が同時に起きているためである。

- 何が主役の画面か分からない
- 何が今の操作対象か分からない
- 何ができるのか分からない
- 同じ責務の UI が複数箇所に重複している
- モバイルで構造が破綻している

## UI 再設計の原則

### 1. viewport を唯一の主役にする

- 画面を開いた瞬間に最初に見るのは stage
- object を触る中心は viewport
- panel は補助であり主役ではない
- 基本状態では `プレビューしか存在しない` ように感じること
- 写真のように stage がそこに存在し、UI は気配を消すこと

### 1.5. Editor は Unity 的なツール感を持つ

- 機能はシンプルに見える
- しかし必要な時には多彩な調整へすぐ入れる
- 必要でない UI は常時出さない
- `今必要な UI だけが存在する` 状態を保つ

### 2. 同じ責務の UI を 1 箇所に集約する

現在の重複:

- editor menu bar
- viewport toolbar
- stage HUD
- viewport selection overlay
- viewport axis overlay
- right panel
- mobile dock

再設計では責務を分ける。

- Global actions
- Selection actions
- Shot actions
- Asset actions
- Save / draft actions

### 3. 初見で理解できる情報だけ常設する

常設すべきもの:

- 何を選んでいるか
- 今どのモードか
- 次にどう触るか

常設してはいけないもの:

- 詳細値の一覧
- 長い説明文
- 同じ意味の複数カード
- URL 発行や保存のような補助導線の常設フォーム

### 3.5. Editor の役割を明確にする

Editor は以下を一貫して行う場所である。

- 画角を決める
- 配置を決める
- shot を決める
- preview scene を作る
- share URL を発行する

つまり editor は `設定画面` ではなく、`構図を作るスタジオ` である。

### 4. desktop と mobile は別レイアウト

mobile は desktop の縮小版ではなく、別の editor として扱う。

## 責務再編成

### 消す / 統合するもの

#### `studio-stage-hud`

削除する。

理由:

- viewport toolbar と viewport overlay に責務が重複している
- 常設情報の密度が高く、舞台より UI が目立つ

#### `mobile-action-dock`

削除する。

理由:

- viewport selection overlay と役割が重複
- 画面下部の占有が大きく、viewport を圧迫する

#### `viewport-toolbar` の長文説明

削除する。

理由:

- 長文は理解の補助ではなく視線ノイズになる

### 残すが責務を絞るもの

#### `editor-menu-bar`

Global action のみ残す。

- undo
- redo
- save
- draft
- panel toggle

#### `viewport-selection-overlay`

Selection action のみ残す。

- selected object 名
- 座標
- axis mode
- move controls
- focus / frame

#### `viewport-axis-overlay`

最小化して残す。

- X/Y/Z 色分け
- 現在の drag axis

`yaw / pitch / dist` は常設しない。

#### `right panel`

desktop のみ残す。

- assets
- shot
- stage
- export

ただし開いたまま常設しない。

## Desktop 再設計

### 画面構成

- Top bar
- Left asset column
- Center viewport
- Right inspector

### Top bar

含めるもの:

- project name
- current scene
- current shot
- undo / redo
- save / draft
- panel toggle

除外するもの:

- 操作説明文
- 状態チップの羅列
- asset tray 常設導線

### Center viewport

常設:

- stage
- selected object overlay
- axis overlay
- 最小の shot 状態

非表示:

- stage HUD
- duplicated info chips
- 常設の asset tray
- 常設の詳細フォーム群

### Right inspector

desktop の inspector は 4 section のみ。

- Selection
- Shot
- Stage
- Export

## Mobile 再設計

### 画面構成

- compact top bar
- large viewport
- bottom sheet

### Top bar

含めるもの:

- title
- undo
- save
- menu

### Viewport

主役。初期表示で必ず画面上部に入れる。

### Bottom sheet

tab は 3 つに固定する。

- 素材
- 選択
- 構図

モバイルでも desktop でも、`1画面内で編集が完結する` ことを優先し、body 全体を長くスクロールする構造は避ける。

### Mobile で消すもの

- right panel 常設
- long button rows
- duplicated chips
- floating dock

## 実装順

### Task 1. UI skeleton reset

- `studio-stage-hud` を削除
- `mobile-action-dock` を削除
- `viewport-toolbar` の長文説明を削る
- editor layout の責務を整理

### Task 2. Desktop viewport-first rebuild

- top bar の責務を global action のみに整理
- selected overlay を簡素化
- right inspector を 4 section に圧縮
- 左 panel から asset tray を除去
- viewport と inspector を同一画面高の中で完結させる

### Task 3. Mobile dedicated layout

- mobile top bar
- mobile viewport shell
- mobile bottom sheet
- 3 tab 構成

### Task 4. Control surface redesign

- axis mode segmented control
- shot sliders の再配置
- selection controls の一元化

### Task 5. Visual motivation pass

- typography
- spacing
- overlay hierarchy
- stage framing
- selection emphasis
- ultra chic / ultra minimal / artistic の一貫性

## 完了条件

以下を満たしたら UI recovery 完了とみなす。

- 初見で「今何をしている画面か」が分かる
- 選択中 object が一目で分かる
- 何ができるかを読まずに推測できる
- モバイルで viewport が主役のまま崩れない
- UI が stage を邪魔せず、触る気が起きる
