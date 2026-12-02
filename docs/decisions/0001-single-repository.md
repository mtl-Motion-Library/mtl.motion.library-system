# ADR 0001: One repository for now, with blueprint boundaries as top-level folders

Date: 2026-12-02 · Status: accepted (revisit at Milestone 3)

## Context
The GitHub blueprint proposes six repositories, created as they are needed, starting with `motion-docs`
and `motion-sdk`. The organisation currently has one repository, `mtl.motion.library-system`, and it is **public**.

## Decision
Keep the early milestones in this repository as a pnpm workspace. Each future repository is a top-level folder
with the same internal boundaries:

| Blueprint repository | Folder here | Status |
|---|---|---|
| `motion-docs` | `docs/` | started |
| `motion-sdk` | `sdk/` | started |
| `motion-content` (free part) | `content/` | started, free packages only |
| `creative-motion-app` | `app/` | started: `app/packages/comfyui-connector` |
| `comfyui-motion-nodes` | — | not needed (no custom nodes) |
| `motion-website` | separate **private** repo `mtl-Motion-Library/motion-website` | started 2026-12-02 |

## Why
- One PR can change the schema, the validator and the reference package together while MPF is still settling.
- No empty repositories (blueprint principle).
- The folders map 1:1 to blueprint repos, so splitting later is a `git subtree split` per folder.

## Constraints
- This repository is public: **premium packages, paid assets and website/backend code must not be added here.**
  They need private repositories (`motion-content-premium`, `motion-website`) when that work starts.
- `sdk/` must not import from `content/` or `app/`.

## When to split
When MPF 1.0 is frozen, or when the desktop app needs an independent release cadence, whichever comes first.
