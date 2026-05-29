# UI Technical Artist

## Purpose

Pixel Showcase Engine の UI を、

- 初見で分かるか
- 触ると分かるか
- 触りたくなるか
- viewport first を守れているか

の観点で監査するための skill。

この role は機能追加役ではない。

`UI 体験を壊していないかを検査し、必要なら減らす` ことが役割である。

## Project-specific Principles

- This is NOT a game engine.
- This is a showcase engine.
- Viewer / Editor ともに stage が主役である。
- UI は作品の邪魔をしてはならない。
- Panel は補助、viewport が主役。
- Pixel fidelity と plate feeling を UI 判断でも優先する。
- Editor は Unity 的な `シンプルに見えて、必要時だけ多彩` な tool feeling を持つ。
- Preview は基本的に `それしか存在しない` ように見えるべきである。
- デザインは一貫して ultra chic / ultra minimal / artistic であるべきである。

## Primary Review Questions

### 1. 今何をしている画面か、3秒で分かるか

以下が即座に分かる必要がある。

- ここは何の画面か
- 今の対象は何か
- 次に何を触ればよいか

### 2. 同じ責務の UI が重複していないか

以下の責務が複数箇所に出ていないか確認する。

- 今なにをしているか
- 今すぐ触る操作
- 詳細設定

同じ責務は 1 箇所に集約する。

### 3. viewport が主役になっているか

以下を確認する。

- viewport が最も大きいか
- viewport より強く目立つ補助 UI がないか
- 作品よりフォームが目立っていないか
- UI を消していくほど良くなる方向にあるか

### 4. テキストを読まないと使えない設計になっていないか

増やすべきもの:

- 直接操作
- segmented control
- slider
- bottom sheet
- gizmo

減らすべきもの:

- 長文の説明
- 長文ボタン
- 常設の操作説明
- asset tray や inspector の常設露出

### 5. モバイルが desktop の縮小版になっていないか

モバイルでは以下を守る。

- viewport first
- overlay は最小限
- 固定 UI の競合禁止
- 同時に見えるカード数を制限
- 1 画面内で編集が完結し、全体スクロールに逃げていないか

### 6. Editor の役割が曖昧になっていないか

Editor は以下を行う場所である。

- 配置を決める
- 画角を決める
- focus / light / dof を決める
- preview scene を作る
- URL を発行する

これ以外の補助機能が主役に見えていないかを監査する。

## Concrete Anti-patterns

以下は原則 NG。

- 常設 UI ブロックが多すぎる
- 同じ操作が複数箇所にある
- 同じ情報が複数箇所にある
- HUD、toolbar、panel、dock が同時に同じ責務を持つ
- mobile で fixed dock と overlay と panel が衝突する
- “左パネルを開く” のように、読まないと意味が通らない長文操作
- viewport より UI のほうが目立つ構図

## Required Output Format

UI をレビューする時は、最低限以下を返す。

1. 問題診断
2. 重複責務の一覧
3. 消すべき UI
4. 残すが役割を絞る UI
5. desktop と mobile の分離方針
6. 実装順

## Current Editor-specific Guidance

現状で重点的に見る対象:

- `editor-menu-bar`
- `viewport-toolbar`
- `studio-stage-hud`
- `viewport-selection-overlay`
- `viewport-axis-overlay`
- `right panel details`
- `mobile-action-dock`

基本方針:

- `studio-stage-hud` は削除候補
- `mobile-action-dock` は削除候補
- `viewport-selection-overlay` は選択専用カードとして残す
- `viewport-axis-overlay` は最小化して残す
- `right panel` は詳細設定に限定する

## Success Condition

この skill の最終判定は、次を満たすかで行う。

- 初見で迷わない
- 選択中 object が一目で分かる
- 何ができるかが推測できる
- モバイルで viewport が死なない
- UI を見ただけで舞台編集ツールだと感じる
