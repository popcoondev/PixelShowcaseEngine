# MVP1 Implementation Roadmap

This roadmap follows the AI-DLC rule of `1 Task = 1 Responsibility = 1 Reviewable Change`.

## Priority Order

1. Core contracts
2. Viewer minimum runtime
3. Pixel fidelity baseline
4. Shot system runtime
5. DOF and lighting MVP
6. Asset library integration
7. Editor minimum runtime
8. dotplatepro JSON import

## Task Queue

### Task 1: Core Contracts

- Define JSON schemas for Asset, Scene, and Shot
- Add sample asset library data
- Add sample scene data

### Task 2: Viewer Scaffold

- Initialize TypeScript + React + Vite
- Add Three.js runtime shell
- Load one sample scene route

### Task 3: Stage Rendering

- Render background, ground, and object placeholders
- Keep `Scene = stage` boundaries explicit

### Task 4: Shot Runtime

- Read `defaultShot`
- Apply shot camera, lighting, and DOF configuration

### Task 5: Pixel Fidelity Baseline

- Nearest filtering
- Pixel snap
- Subpixel suppression

### Task 6: Asset Library Integration

- Resolve scene object references through asset metadata
- Separate asset contract from scene placement

### Task 7: Viewer Interaction MVP

- Allow light pan
- Allow light zoom
- Allow subtle parallax
- Reject free-roam behavior

### Task 8: Editor Skeleton

- Toolbar
- Asset tray
- Stage view
- Shot / camera / DOF / lighting panel

### Task 9: dotplatepro Integration Path

- Accept dotplatepro JSON input
- Convert to runtime asset form when needed
