# Pixel Showcase Engine AI-DLC / Codex 開発運用ガイドライン

Version: MVP1

Status: Active

## 1. 目的

本ドキュメントは、Pixel Showcase Engine を AI-DLC（AI-Driven Life Cycle）方式で継続開発するための以下を定義する。

- AI運用ルール
- Repository運用
- Architecture保護
- Prompt運用
- 世界観維持

本ドキュメントは以下の共通基準とする。

- Codex
- Copilot
- LLM Agent
- AI Reviewer
- Human Reviewer

## 2. 本プロジェクトの最重要思想

### 2.1 本プロジェクトはゲームエンジンではない

Pixel Showcase Engine は "展示・舞台演出エンジン" である。

Gameplay は目的ではない。

### 2.2 本プロジェクトの核

本プロジェクトの核は "ドット絵を3D化する" ことではない。

"ドットプレート世界を舞台演出する" ことにある。

### 2.3 最優先事項

- Showcase思想
- Pixel Fidelity
- Plate感
- 構図
- DOF
- ミニチュア感

### 2.4 AIは制約を守ること

AIは一般論ではなく、本プロジェクトの思想・制約・世界観を優先する。

## 3. AGENTS.md 必須ルール

Repository Root に `AGENTS.md` を必ず配置する。

### 3.1 AGENTS.md の目的

`AGENTS.md` は AI への常駐システムプロンプトとして扱う。

### 3.2 AGENTS.md 必須内容

最低限以下を含む。

```text
This is NOT a game engine.
This is a showcase engine.

Pixel fidelity is mandatory.
Plate feeling must remain.

Do not add gameplay systems.
Do not add free-roam movement.
Do not smooth pixel art.

Scene = stage.
Shot = composition.

Viewer is not free-roam.
DOF is miniature showcase DOF.
```

## 4. ADR（Architecture Decision Record）

### 4.1 ADR 必須

重要設計判断は ADR として保存する。

### 4.2 ADR Directory

`/docs/adr/`

### 4.3 必須ADR

- `001-showcase-not-game.md`
- `002-scene-shot-separation.md`
- `003-pixel-fidelity-policy.md`
- `004-stage-front-orientation.md`
- `005-viewer-not-free-roam.md`

### 4.4 AI Rule

AI は ADR 無視、および ADR と矛盾する変更を禁止する。

## 5. NON-GOALS

### 5.1 Non-Goals 必須

`/docs/non-goals.md` を必ず維持する。

### 5.2 MVP1 Non-Goals

禁止:

- Open World
- Battle
- Quest
- Character Controller
- Inventory
- Physics Gameplay
- Crafting
- Complex Animation
- MMO
- VR
- 自由Fly Camera
- AAA Rendering
- Photoreal
- Complex GI

### 5.3 AI Rule

AI は "便利そう" という理由だけで Non-Goals を侵害してはならない。

## 6. TERMINOLOGY

### 6.1 Terminology 必須

`/docs/terminology.md` を維持する。

### 6.2 必須定義

Scene:
舞台

Shot:
構図

Asset:
展示素材

Viewer:
鑑賞runtime

Editor:
撮影スタジオ

Plate:
完成プレート

Foreground:
前景演出素材

### 6.3 AI Rule

AI は用語を独自解釈してはならない。

## 7. VISUAL GOLDENS

### 7.1 Visual Golden 必須

`/docs/references/` を維持する。

### 7.2 Structure

- `good/`
- `bad/`

### 7.3 good に含めるもの

- 良いDOF
- 良いplate感
- 良いforeground
- 良い展示感
- 良いミニチュア感
- 良いpixel fidelity

### 7.4 bad に含めるもの

- ゲームっぽい
- 滑らかすぎる
- AAA寄り
- plate感喪失
- pixel感喪失

### 7.5 AI Rule

AI は Visual Golden を優先し、一般的 Rendering を優先してはならない。

## 8. Repository Structure

### 8.1 推奨構造

- `/viewer`
- `/editor`
- `/runtime`
- `/rendering`
- `/postprocess`
- `/scenes`
- `/assets`
- `/shots`
- `/storage`
- `/ui`
- `/docs`
- `/ai`
- `/schemas`

### 8.2 禁止

禁止:

- `/misc`
- `/helpers-final`
- `/common2`
- `/utils2`
- `/temp-final`

### 8.3 AI Rule

AI は責務不明 Directory を生成してはならない。

## 9. AI Prompt Rules

### 9.1 Prompt Layering

Prompt は以下の順で構成する。

1. Project Identity
2. Architecture Constraints
3. Task Scope
4. Output Requirements
5. Forbidden Behaviors

### 9.2 最優先

AI は "何を作るか" より先に "何を壊してはいけないか" を読むこと。

### 9.3 Prompt Assets

`/ai/prompts/` を維持する。

### 9.4 推奨Prompt

- `implement-feature.md`
- `review-feature.md`
- `refactor-safe.md`
- `shader-task.md`
- `rendering-task.md`

## 10. AI Modification Policy

### 10.1 AI禁止事項

AI は以下を独断で行ってはならない。

- Rendering方式変更
- Scene Schema変更
- Asset Contract変更
- State管理全面変更
- 依存ライブラリ変更

### 10.2 Architecture Review Required

以下は Architecture Review 必須。

- Renderer変更
- Scene構造変更
- Asset Pipeline変更
- Camera System変更
- DOF System変更

## 11. Rendering Rules

### 11.1 Pixel Fidelity Mandatory

常に以下を優先する。

- nearest filtering
- pixel snap
- subpixel抑制

### 11.2 禁止

禁止:

- 過剰AA
- 滑らか化
- pixel dissolve
- 過剰blur

### 11.3 DOF Philosophy

DOF は映画感ではなく、ミニチュア展示感を目的とする。

### 11.4 Camera Philosophy

カメラはゲームカメラではなく、撮影カメラ。

### 11.5 Viewer Philosophy

Viewer は "少しだけ覗き込める展示" である。

## 12. Editor Rules

### 12.1 Unity化禁止

Editor を Unity Clone にしてはならない。

### 12.2 Editor Philosophy

Editor は撮影スタジオとして設計する。

### 12.3 Asset Tray Mandatory

Hierarchy中心ではなく、Asset Tray 中心とする。

## 13. Testing Rules

### 13.1 AI生成コード

最低限以下を持つ。

- unit test
- scene serialization test
- asset loading test

### 13.2 Rendering Test

golden image comparison を推奨する。

## 14. Performance Budget

### 14.1 MVP1 Target

Mobile:

- 60fps target
- 30fps minimum stable

### 14.2 AI禁止事項

禁止:

- 毎frame JSON parse
- 毎frame scene traversal
- 無制限 rerender
- 無制限 postprocess stack

## 15. State Management

### 15.1 MVP1 Philosophy

軽量 State 管理を優先する。

### 15.2 推奨

- Zustand
- React Context minimal usage

### 15.3 禁止

過剰 Flux architecture。

## 16. Shader Rules

### 16.1 Shader Priority

最優先:

- Pixel Fidelity
- Plate Visibility
- DOF Compatibility

### 16.2 禁止

過剰 Screen Effect。

## 17. Task Size Policy

### 17.1 基本原則

`1 Task = 1 Responsibility = 1 Reviewable Change`

### 17.2 AI禁止事項

禁止:

- 巨大PR
- 巨大責務混在
- 大量変更一括実装

## 18. AI Review Checklist

### 18.1 必須レビュー観点

- Showcase思想を守っているか
- Plate感を壊していないか
- Pixel Fidelityを壊していないか
- Gameplay化していないか
- Viewerが自由探索化していないか
- MVP1責務を超えていないか
- Scene/Shot責務を壊していないか
- コード責務が肥大化していないか

## 19. AI Skills

### 19.1 Skill Directory

`/ai/skills/`

### 19.2 推奨Skills

- `showcase-philosophy.md`
- `pixel-fidelity.md`
- `plate-world.md`
- `camera-language.md`
- `shot-composition.md`
- `editor-philosophy.md`
- `viewer-philosophy.md`

### 19.3 Skill Purpose

Skill はコード知識ではなく、"文化・世界観" を AI へ与える。

## 20. AI時代戦略

本プロジェクトは "AI生成" そのものではなく、"AI生成物をどう展示演出するか" に価値を置く。

## 21. 最終思想

本プロジェクトの核は "ドット絵を3D化する" ことではない。

"ドットプレート世界を舞台演出する" ことである。
