# ADR 0006: MPF 1.1 adds position, rotation, opacity and layer stacking

Status: accepted, 2026-12-09 (approved by the product owner).

## Context

The style research (`docs/research/MOTION-STYLES.md`) found that 11 of 16 common styles need more than a centred
zoom: whip pans, shakes, fades, slide-ins, Ken Burns drifts and spins.

## Decision

- Add `position_x`, `position_y`, `rotation` and `opacity` tracks, an optional `background`, and stacking of
  overlapping layers, behind `definition_version: "1.1"`. Spec: `docs/standards/MPF-1.1.md`.
- Keep 1.0 meaning untouched: a 1.0 definition cannot use the new tracks, and overlapping 1.0 layers still show
  only the first one.
- Position is a share of the frame, not pixels, so motions are resolution-independent.
- ComfyUI support stays workflow-only (core nodes). Motion blur is made by averaging instants with `ImageBlend`.
- Rotation is in the format but not in the core-node compositor, because ComfyUI 0.47.0 has no core node for
  arbitrary rotation.

## Consequences

- SDK 0.2.0. Packages using 1.1 declare `format_version` 1.1.0 and `sdk.minimum_version` 0.2.0.
- Motion blur from averaged instants shows faint steps on very fast frames. More samples cost more nodes.
- Spins and rotating shakes are blocked until a rotation custom node is chosen and approved.
