# Pixel Showcase Engine GitHub 運用ルール

Status: Active

## 結論

本リポジトリは、以後 `main 直push 禁止`、`feature branch -> Pull Request -> squash merge` を標準運用とする。

## 基本ルール

### 1. `main` は統合専用

- `main` では直接作業しない
- `main` へ直接 push しない
- `main` は merge 専用 branch として扱う

### 2. 作業は必ず feature branch

branch 命名は以下のどちらかに固定する。

- `feature/issue-<番号>-<短い英名>`
- `fix/issue-<番号>-<短い英名>`

例:

- `feature/issue-25-viewport-gizmo`
- `fix/issue-23-mobile-editor-overlap`

### 3. 1 Issue = 1 branch = 1 reviewable change

- 複数 Issue を 1 branch に混ぜない
- branch の責務を明確にする
- AI-DLC の `1 Task = 1 Responsibility = 1 Reviewable Change` を Git 運用でも守る

### 4. merge 方法は squash merge

標準 merge は `Squash and merge` とする。

理由:

- Issue 単位で main の履歴を読みやすく保てる
- AI 作業の細かい途中 commit を main に持ち込まない
- MVP 開発初期の履歴管理が明確になる

### 5. branch は merge 後に削除

- PR merge 後は remote branch を削除する
- ローカル branch も不要なら削除する

## 初期立ち上げルール

現時点では `main` に commit がないため、最初の土台だけ特別扱いする。

### 初回のみの手順

remote に `main` がまだ存在しない場合、最初の 1 回だけ例外扱いとする。

1. `feature/bootstrap-mvp1-foundation` を切る
2. 現在の土台一式をその branch に commit する
3. 同じ commit を `origin/main` に push して、remote の基準 branch を作る
4. bootstrap branch も残して push する
5. 以後は通常の `feature/fix branch -> PR -> squash merge` に移行する

つまり、`remote main が未作成` という初期条件に限り、最初の bootstrap commit だけは `main` 初期化用として直接入る。

この bootstrap 完了後は、通常の Issue 単位運用に移行する。

## 推奨フロー

### 通常の開発手順

1. 対応 Issue を確認する
2. `main` 最新を基準に branch を切る
3. その Issue の範囲だけ実装する
4. local で build / test / 目視確認を行う
5. commit する
6. GitHub へ push する
7. PR を作る
8. review 可能状態になったら squash merge する

## commit ルール

commit message は英語の短文で統一する。

形式:

- `Add ...`
- `Fix ...`
- `Polish ...`
- `Refactor ...`
- `Document ...`

例:

- `Add editor mobile bottom sheet layout`
- `Fix viewport drag threshold on mobile`
- `Document GitHub workflow for MVP1`

## PR ルール

PR には最低限以下を含める。

- 対応 Issue 番号
- 変更の目的
- 影響範囲
- 確認方法
- UI 変更なら screenshot

## 禁止事項

- `main` への直接 push
- 複数責務をまとめた巨大 branch
- Issue と無関係な変更の混入
- PR を作らずに branch を積み上げ続けること

## 運用上の判断

### UI 作業

UI は変化量が大きくなりやすいため、以下の粒度に分割する。

- layout
- drag / interaction
- mobile
- shot controls
- asset import UX

### docs 作業

docs は単独 branch に分けてよい。

### hotfix

緊急修正は `fix/...` branch を切り、通常 PR で main に戻す。

## 現在の正式方針

本プロジェクトの GitHub 運用は、次の 1 行で要約できる。

`Issue を切る -> feature branch で実装する -> PR を作る -> squash merge で main に戻す`
