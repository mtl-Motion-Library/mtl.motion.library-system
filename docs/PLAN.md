# Implementation plan

Order follows the brief's priority: MPF + SDK → ComfyUI Apply → Library/Preview → Distribution → Account/Premium → release.
Each milestone ends with working code, tests run, docs updated, no secrets, and no compatibility claims without evidence.

## M1: MPF 1.0 + SDK + first package ✅ (this change)
- MPF 1.0 JSON Schema, TypeScript types, spec (`docs/standards/MPF-1.0.md`).
- Core: easing, keyframes, timeline, motion definition sampling.
- Validator + `mpf` CLI (`validate`, `validate-all`, `checksum`).
- ComfyUI adapter checks: format detection, structure, node declarations, `/object_info` comparison.
- `mtl.smooth-zoom-transition` 0.1.0: workflow-only, core nodes, generated from its motion definition.
- Proven on ComfyUI 0.47.0 (Linux, CPU): API run, editor round-trip, editor run.
- CI: build, typecheck, tests, content validation on Ubuntu and Windows.

## M2: ComfyUI connector + Apply (no UI yet)
Goal: the Apply flow (brief §6.2) works from a command line on Windows.
- `app/packages/comfyui-connector`: detect ComfyUI Desktop, Portable and manual installs; connection test against a
  user-supplied URL (no network scanning); read `/system_stats`, `/object_info`.
- Report missing nodes and dependencies before Apply (reuse `checkAgainstObjectInfo`).
- Transfer: upload user images, set bindings, then either (a) write the workflow into the user's workflows folder
  without overwriting, or (b) open it through the frontend. **Spike needed** to pick a tested mechanism for each install type.
- First Windows test runs: Desktop and Portable. Add evidence files.

## M3: Desktop shell, Library, Detail, Preview
- Tauri 2 + React + TypeScript + Tailwind under `app/apps/desktop`.
- Local catalog read, search, categories, detail page with MP4 preview, Apply button wired to M2.
- Narrow Tauri commands for filesystem access. No package code execution.

## M4: Distribution
- `catalog-1.0.schema.json`, catalog generator, GitHub Releases for free packages.
- Package manager: download, checksum verify, install, update, uninstall, rollback (SQLite state).

## M5: Account + Premium
- Private repos for premium content and the website (see ADR 0001).
- Supabase auth (Google OIDC, minimum scopes), entitlements, payment webhook verification, signed download URLs.

## M6: QA + release
- Windows compatibility matrix, security review, rollback tests, 20–30 packages, user docs.

## Open decisions for the product owner
1. **Repository licence.** Currently all rights reserved. Should the SDK be open source (brief suggests it may be)?
2. **Publisher id.** Packages use `mtl` / "MTL Motion Library". Confirm the public brand name.
3. **Default output.** 1080×1920 vertical at 24 fps (Reels/TikTok). Should packages also ship 1000×1350 feed variants?
4. **Output format.** Animated WebP now. MP4 needs ComfyUI's `SaveVideo` node; worth a follow-up spike.
5. **Default sample images.** Should packages ship sample inputs so a workflow runs immediately after Apply?
