# Pixel Showcase Engine MVP1 方式設計書

Version: Draft MVP1

Base Concept:
"ドットプレート世界を舞台撮影・展示する Web Showcase Engine"

## 1. システム概要

Pixel Showcase Engine は、dotplatepro により生成されたドットプレート資産を3D空間上へ配置し、以下を用いて舞台演出するための Web Showcase Engine である。

- 構図
- ライティング
- 被写界深度
- 展示感
- ミニチュア感

本システムはゲームエンジンではなく、"展示・撮影エンジン"である。

MVP1 では以下を主目的とする。

- 固定構図
- 単一舞台
- ショット管理
- DOF演出
- プレート展示

## 2. MVP1 スコープ

### 対象

- Web Viewer
- Web Editor
- Asset Library
- Scene Composition
- Shot System
- DOF Rendering
- Pixel Fidelity Rendering
- dotplatepro連携

### 非対象（MVP2以降）

- Physics
- Animation
- 自由探索
- MMO/Realtime Multiplayer
- Procedural World
- Runtime Mesh Build
- 独自Binary
- WASM最適化
- Instancing最適化
- Streaming World
- Complex GI
- Advanced PBR

## 3. 技術スタック

### 3.1 Frontend

- TypeScript
- React
- Vite

理由:

- 高速開発
- HMR
- Three.js親和性
- AIコード生成相性
- Component分離容易
- Web配布容易

### 3.2 3D Runtime

- Three.js
- WebGL2

理由:

- glTF標準対応
- PostProcess容易
- DOF実装容易
- モバイル実績
- Web共有容易

### 3.3 Rendering

- Three.js Renderer
- EffectComposer
- DepthOfFieldPass

MVP1 PostProcess:

- DOF のみ

Bloom/Fog 等は MVP2。

### 3.4 Asset Format

Primary:

- glTF / GLB

Input:

- dotplatepro JSON
- glTF

### 3.5 Storage

想定:

- Cloudflare R2
- Firebase Storage
- S3互換Storage

用途:

- Asset Library
- Scene JSON
- Background Images

### 3.6 Authentication

dotplateproアカウントと共通化。

想定:

- Firebase Auth
- Auth.js
- Custom JWT

## 4. 世界座標系

### 4.1 World Unit

本システムは Pixel Unit World を採用する。

`1 unit = 1 pixel unit`

例:

- x = 1
- y = 1
- z = 1

### 4.2 Axis

X:
左右

Y:
高さ

Z:
奥行き

### 4.3 Ground Plane

床は XZ 平面。
Y が高さ。

### 4.4 Asset Orientation

MVP1 では `stage-front` 固定。

全プレートは同一方向を向く。

### 4.5 Asset Origin

Asset原点は `bottom-center`。

つまり "足元中央" を Asset Origin とする。

## 5. Asset System

### 5.1 Asset Philosophy

Asset は "展示素材" として扱う。

ゲームオブジェクトではなく、以下を含む。

- プレート
- 背景素材
- 前景素材
- 舞台小物

### 5.2 Asset Types

MVP1 Asset Types:

- character
- foreground
- background
- ground
- fx
- ui

### 5.3 Asset Pipeline

`dotplatepro JSON`
↓
`glTF Build`
↓
`Asset Metadata`
↓
`Asset Library`
↓
`Scene Composition`

### 5.4 Asset Metadata

```json
{
  "assetId": "eliot01",
  "glb": "eliot01.glb",
  "buildType": "merged-plate",
  "pixelWidth": 22,
  "pixelHeight": 34,
  "pixelDepth": 66,
  "origin": "bottom-center",
  "orientation": "stage-front",
  "renderType": "opaque",
  "snap": {
    "x": 1,
    "y": 1,
    "z": 1
  }
}
```

### 5.5 Build Types

MVP1 対応:

- merged-plate
- voxel

Showcase Runtime は生成方式非依存。

### 5.6 Asset Versioning

Immutable Asset を推奨する。

例:

- char_a_v1
- char_a_v2

理由:

- Scene再現性
- SNS共有整合性
- Shot維持

## 6. dotplatepro JSON 連携

### 6.1 基本思想

dotplatepro JSON は "プレート生成ソース" として扱う。

### 6.2 色と高さ

dotplatepro仕様では `color = height`。

同色は同一高さ。

### 6.3 Runtime Handling

MVP1 では以下の両対応とする。

- dotplatepro JSON 直接Import
- glTF Import

### 6.4 Internal Flow

`dp.json`
↓
`glTF生成（必要時）`
↓
`Runtime Asset化`

## 7. Scene System

### 7.1 Scene Philosophy

`1 Scene = 1 Stage`

Scene は "舞台" として扱う。

### 7.2 Shot Philosophy

`1 Shot = 1 Composition`

Shot は以下を持つ。

- カメラ
- DOF
- Lighting

### 7.3 Scene Structure

```json
{
  "sceneId": "ff_stage_001",
  "defaultShot": "main",
  "environment": {},
  "ground": {},
  "objects": [],
  "shots": {}
}
```

### 7.4 Objects

```json
{
  "id": "hero",
  "asset": "eliot01",
  "position": [0, 0, 0],
  "orientation": "stage-front",
  "layer": "main"
}
```

### 7.5 Shots

```json
{
  "main": {
    "camera": {},
    "lighting": {},
    "dof": {}
  },
  "dramatic": {
    "camera": {},
    "lighting": {},
    "dof": {}
  }
}
```

## 8. Camera System

### 8.1 Camera Philosophy

ゲームカメラではなく、"撮影カメラ"を採用する。

### 8.2 Camera Type

MVP1 は Perspective Camera のみ。

### 8.3 Camera Parameters

- position
- target
- fov
- focusDistance
- focusObject
- blurStrength

### 8.4 Viewer Interaction

許可:

- 軽いパン
- 軽いズーム
- 微視差

禁止:

- 自由Fly
- 裏側探索
- 自由移動

## 9. DOF System

### 9.1 DOF Philosophy

DOF は "映画的演出" ではなく、"ミニチュア展示感" を目的とする。

### 9.2 Focus System

`focusObject` を持つ。

主役 Asset を中心に以下を生成する。

- 前ボケ
- 背景ボケ

### 9.3 Rendering Priority

pixel fidelity を優先する。

過剰 blur は避ける。

## 10. Lighting System

### 10.1 MVP1 Lighting

- Directional Light x1
- Ambient Light x1

### 10.2 Shadow

Single Shadow Map のみ。

### 10.3 Lighting Philosophy

物理リアリズムではなく、"展示ライティング" を重視する。

## 11. Background System

### 11.1 MVP1 Background

- 2D Background Image
- Optional Plane Layers

### 11.2 Background Philosophy

背景は主役ではない。

背景は "舞台装置" として扱う。

## 12. Foreground System

### 12.1 Foreground

前景オブジェクトを許可する。

例:

- 草
- 柱
- ガラス
- ライブ照明
- フレーム

### 12.2 Render Type

将来的に以下を許容する。

- opaque
- translucent

## 13. Rendering Philosophy

### 13.1 Pixel Fidelity

以下を重視する。

- nearest filtering
- pixel snap mandatory
- limited anti-alias
- integer-ish camera
- subpixel抑制

### 13.2 Core Rendering Goal

"ドットプレート世界を撮影する"

### 13.3 Render Pipeline

`Background Pass`
↓
`Ground Pass`
↓
`Plate Pass`
↓
`Shadow Pass`
↓
`DOF Pass`
↓
`Final Composite`

## 14. Viewer System

### 14.1 Viewer Philosophy

Viewer は "作品鑑賞" を目的とする。

### 14.2 Viewer Runtime

Editor Runtime と分離する。

### 14.3 Opening Direction

URL表示時、以下を許可する。

- Fade In
- Camera Drift
- Focus Settle

## 15. Editor System

### 15.1 Editor Philosophy

Unity風 Editor ではなく、"撮影スタジオ" を採用する。

### 15.2 Editor Layout

推奨:

Top:
Toolbar

Left:
Asset Tray

Center:
Stage View

Right:
Shot / Camera / DOF / Lighting

### 15.3 Asset Placement

Asset Tray から Drag & Drop。

### 15.4 Editing Style

以下を中心とする。

- Stage Composition
- Shot Creation
- Lighting Adjustment
- DOF Adjustment

## 16. Asset Library

### 16.1 Global Asset Library

Scene と Asset を分離する。

### 16.2 Asset Reuse

Asset は複数 Scene で再利用可能。

### 16.3 dotplatepro Integration

dotplatepro アカウントに紐づく Storage から以下を可能とする。

- Asset Upload
- Asset Publish

## 17. URL Structure

### 17.1 Viewer URL

`/scene/{sceneId}`

### 17.2 Shot URL

`/scene/{sceneId}?shot=dramatic`

### 17.3 Editor URL

Viewer と Editor は分離する。

## 18. モバイル対応

### 18.1 Mobile First

スマホ閲覧を重視する。

### 18.2 SNS Compatibility

Xポスト等からの閲覧を重視する。

### 18.3 Viewer Priority

編集より閲覧を優先する。

## 19. 将来構想

### 19.1 MVP2以降

- WASM Runtime
- Instancing
- Runtime Batching
- Procedural Diorama
- AI Shot Suggestion
- AI Lighting
- AI Showcase Theme
- Advanced Transparency
- Advanced PostProcess

### 19.2 MRPAF Evolution

MRPAF は将来的に以下へ発展可能。

- material
- roughness
- glow
- translucent
- semantic layer
- zOffset

## 20. AI時代での戦略

本プロジェクトは、"AI生成物そのもの" ではなく、"AI生成物をどう展示演出するか" に価値を置く。

## 21. 本プロジェクトの核

本プロジェクトの核は "ドット絵を3D化する" ことではない。

"ドットプレート世界を舞台演出する" ことである。
