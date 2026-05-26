# Pixel Showcase Engine AI Operating Rules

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

## Project Priorities

- Preserve showcase philosophy
- Preserve pixel fidelity
- Preserve plate feeling
- Preserve composition-first design
- Preserve miniature showcase depth of field

## Repository Rules

- Respect ADRs in `/docs/adr/`
- Respect non-goals in `/docs/non-goals.md`
- Respect terminology in `/docs/terminology.md`
- Prefer clear, responsibility-based directories
- Do not introduce vague folders such as `misc`, `helpers-final`, `common2`, `utils2`, or `temp-final`

## Architecture Protection

Do not change any of the following without explicit architecture review:

- Rendering approach
- Scene schema
- Asset contract
- State management foundation
- Dependency stack
- Camera system
- DOF system
- Asset pipeline

## Rendering Rules

- Nearest filtering is mandatory
- Pixel snap is mandatory
- Suppress subpixel drift
- Avoid excessive anti-aliasing
- Avoid smoothing
- Avoid excessive blur

## Product Identity

- Scene is a stage
- Shot is a composition
- Viewer is for appreciation, not exploration
- Editor is a shooting studio, not a Unity clone

## Review Checklist

- Does it preserve showcase philosophy?
- Does it preserve plate feeling?
- Does it preserve pixel fidelity?
- Does it avoid gameplay drift?
- Does it avoid free-roam viewer behavior?
- Does it stay within MVP1 scope?
- Does it preserve Scene/Shot separation?
- Is the change small and reviewable?
