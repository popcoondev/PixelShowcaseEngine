# Pixel Showcase Engine 要件定義書

## プロジェクト概要

本プロジェクトは、
「ドット絵を3D空間内で"展示・演出"するためのエンジン」を構築するものである。

一般的な3Dゲームエンジンやモデリングツールとは異なり、以下を重視する。

- 構図
- 舞台
- 質感
- プレート感

本エンジンは、以下を融合することを目的とする。

- ドット絵
- ドットプレート
- 3Dプリント文化
- ミニチュア
- ジオラマ
- レトロゲーム演出
- 展示演出
- 被写界深度
- pixel-perfect世界

## 背景

2026年時点では、AIによる以下が急速に普及している。

- 画像生成
- 3D生成
- 動画生成
- ゲーム生成

その中で、本プロジェクトは
"何でも作れる"ではなく、
"独自制約の中で魅せる"ことに価値を置く。

特に以下を維持する点が特徴である。

- pixel snap mandatory
- plate thickness
- 展示舞台
- 固定構図
- pixel world
- ドットプレート感

## コンセプト

### 本質

本エンジンは"ゲームエンジン"ではなく、"展示・演出エンジン"である。

また、"3Dモデリング"ではなく、"3D空間を使った構図演出"を目的とする。

### ゴール

ユーザーは以下を3D空間内に配置し、"舞台"として演出できる。

- ドットプレート
- キャラクター
- 背景
- UI
- 演出物

最終成果物は以下を主目的とする。

- 静止構図
- スクリーンショット
- Web展示URL

## 世界観・思想

### Pixel World

世界単位は mm ではなく、`XYZ = pixel unit` とする。

つまり以下で構成される。

- x = 1px
- y = 1px
- z = 1px

物理的な mm サイズはレンダリング時に可変とする。

### プレート思想

重要な思想として、"プレート感を消さない"を採用する。

一般的な3D化のように、ドットを滑らかな3Dへ変換するのではなく、以下を維持する。

- 厚み
- 積層感
- 板感
- アクリル感
- フィラメント感
- 印刷感

## 用途

本エンジンは以下との親和性を持つ。

- ジオラマ
- ミニチュア展示
- レトロRPG演出
- タクティクスオウガ的演出
- FF的背景演出
- 音楽ステージ
- Web展示
- 3Dプリント展示

## MVP1 スコープ

### MVP1 の目的

まずは"世界を配置して魅せる"ことを成立させる。

以下は MVP2 以降とする。

- WASM
- 暗号化
- runtime mesh build
- 独自binary

### MVP1 機能要件

#### 1. 背景表示

- 背景画像を設定可能
- 天井画像にも対応可能
- 画像形式ベースで実装
- skybox は将来検討

#### 2. 地面表示

- 展示空間として地面を表示
- プレートは完全接地ではなく少し浮かせる

理由は"展示されている感"を出すため。
なお、浮かせ量は過剰にならないよう制御する。

#### 3. glTF配置

各オブジェクトは `1 object = 1 plate(glTF)` とする。

例:

- `charA.glb`
- `charB.glb`
- `tree.glb`
- `ui.glb`

#### 4. Asset Library

Scene と Asset は分離する。

Scene 側は以下のように参照する。

```json
{
  "asset": "char_a_v2",
  "x": 10,
  "y": 3,
  "z": 2
}
```

#### 5. Asset Metadata

各 Asset は pixel dimension metadata を持つ。

glTF 自体は自由スケール文化であるため、Pixel World に統合するための情報が必要。

例:

```json
{
  "assetId": "char_a",
  "pixelWidth": 32,
  "pixelHeight": 48,
  "pixelDepth": 4
}
```

これにより以下を維持する。

- pixel snap
- world integration
- consistent scale

#### 6. 編集

編集時は以下を可能とする。

- カメラ移動可能
- perspective調整可能
- 配置後移動可能

#### 7. 編集ビュー

MVP1 では"2D編集 + 3Dプレビュー"思想を採用する。

例:

- XY
- YZ
- ZX

等の平面編集。

#### 8. カメラ

閲覧時:

- 固定構図重視
- 作者保存カメラを初期表示

編集時:

- 自由カメラ操作可能

#### 9. 被写界深度

DOF（Depth of Field）を実装する。
調整可能とする。

理由:

- ミニチュア感
- 実物感
- 展示感

を強化するため。

ただし pixel fidelity を優先し、過剰な cinematic blur は避ける。

#### 10. ライティング

MVP1 は以下のみ。

- Directional Light
- Ambient Light

#### 11. Pixel Fidelity

以下を重視する。

- nearest filtering
- pixel snap
- anti-alias抑制
- pixel感維持

#### 12. スナップ

`pixel snap mandatory`

自由配置ではなく、pixel単位で配置する。

#### 13. レイヤー構造

Scene は複数 Layer を持つ。

例:

- background
- ground
- object
- ui
- fx

#### 14. Perspective

Perspective はユーザー調整可能。

ただし公開時は以下を優先する。

- 作者意図の構図
- 保存済みカメラ

#### 15. 影

リアルタイム影を採用する。

プレート厚みや浮遊感による立体感を重視する。

#### 16. 背景

背景画像は自由画像を許可する。

ただし以下との親和性を推奨する。

- pixel art
- stylized
- retro

#### 17. Scene Size

内部的には将来的な拡張を考慮し、chunk化可能な設計を意識する。
ただし MVP1 では明示的制限を設けない。

#### 18. Showcase思想

本エンジンは"ゲームプレイ"ではなく、"舞台演出"を目的とする。

特に以下を重視する。

- 構図
- 光
- 奥行き
- 質感
- 展示感

## MRPAF との関係

MRPAF は将来的に重要な位置を占める。
ただし、MRPAF フォーマットは未確定である。

このため MVP1 では `MRPAF = glTF生成元` 程度の位置づけとする。
MVP1 は glTF ベースで成立可能とする。

## 将来構想

### MVP2 以降

将来的には以下を検討する。

- WASM runtime
- 独自binary
- 暗号化
- runtime mesh build
- procedural generation
- instancing
- runtime batching

### 将来の MRPAF 構想

MRPAF は単なる画像形式ではなく、"世界構成フォーマット"へ拡張される可能性がある。

例:

- material
- roughness
- glow
- translucent
- layer semantic
- zOffset

ただし現時点では未確定。

重要なのは、MRPAF を先に完成させることではなく、
showcase体験
↓
必要なsemantic抽出
↓
MRPAF進化

の順序で進化させること。

## 戦略

### AI時代での立ち位置

本プロジェクトは AI生成物そのものではなく、AI生成物をどう舞台化・演出するかに価値を置く。

### 差別化要因

一般的な3Dとの差異

一般的な3D:

- リアルCG
- AAA
- 自由空間

本プロジェクト:

- pixel制約
- plate感
- 展示感
- ミニチュア感
- fixed composition
- 舞台演出

### 本プロジェクトの核

"ドット絵を3Dにする"のではない。

"ドットプレート世界を演出する"のである。
