# ADR 002: Scene and Shot Separation

## Status

Accepted

## Decision

`Scene = stage` and `Shot = composition` are separate responsibilities.

## Consequences

- Stage composition data must not be conflated with camera and DOF presets
- Shot data owns camera, lighting, and DOF choices
- Future changes must preserve this boundary
