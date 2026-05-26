# ADR 003: Pixel Fidelity Policy

## Status

Accepted

## Decision

Pixel fidelity is mandatory.

## Consequences

- Prefer nearest filtering
- Suppress subpixel drift
- Avoid excessive anti-aliasing
- Avoid smoothing and over-blur
- Evaluate rendering changes against pixel readability first
