# Implementation plan

Order follows the brief's priority: MPF + SDK → ComfyUI Apply → Library/Preview → Distribution → Account/Premium → release.
Each milestone ends with working code, tests run, docs updated, no secrets, and no compatibility claims without evidence.

## M1: MPF 1.0 + SDK + first package ✅
- MPF 1.0 JSON Schema, TypeScript types, spec (`docs/standards/MPF-1.0.md`).
- Core: easing, keyframes, timeline, motion definition sampling.
- Validator + `mpf` CLI (`validate`, `validate-all`, `checksum`).
- ComfyUI adapter checks: format detection, structure, node declarations, `/object_info` comparison.
- `mtl.smooth-zoom-transition` 0.1.0: workflow-only, core nodes, generated from its motion definition.
- Proven on ComfyUI 0.47.0 (Linux, CPU): API run, editor round-trip, editor run.
- CI: build, typecheck, tests, content validation on Ubuntu and Windows.

## M2: ComfyUI connector + Apply (no UI yet) ✅ on Linux, ⏳ Windows
- `app/packages/comfyui-connector` + `cml` CLI: connection test (user-supplied address only), install detection
  (Portable, manual, Desktop data folder), preflight (version, missing nodes, dependencies), Apply via the
  user-data API without overwriting (ADR 0004), image upload + binding, receipts, safe remove.
- 24 unit tests against a fake server built from real 0.47.0 responses, plus a live test (`COMFYUI_URL`).
- End to end on ComfyUI 0.47.0 (Linux, CPU): apply → open from Workflows sidebar → run → remove.
- **Still to do:** run the same on Windows with ComfyUI Desktop and Portable, and record evidence. Desktop folder
  detection is based on documentation only.

## Content: style research + first catalogue (2026-12-09)
- Style research: `docs/research/MOTION-STYLES.md` (16 styles; 5 buildable with MPF 1.0 scale-only motion).
- New free packages, all run on ComfyUI 0.47.0 (Linux, CPU) via API and from the editor:
  `mtl.punch-in-cut`, `mtl.slow-push-in`, `mtl.zoom-out-reveal`, `mtl.beat-bump`.
- Generic generator `content/generators/package-workflow.ts` (centre zoom for 1.0, compositor for 1.1).
- Packs by reference: `content/packs/<slug>/pack.json`, checked by `pnpm validate:packs` (ADR 0005).
- `make-previews.py` now expands frames the WebP encoder merged (held frames), so previews keep real timing.

## MPF 1.1 (approved 2026-12-09)
- `position_x`, `position_y`, `rotation`, `opacity` tracks, layer stacking and `background` (spec `docs/standards/MPF-1.1.md`, ADR 0006). SDK 0.2.0.
- Core-node compositor generator with motion blur (`content/generators/compositor-workflow.ts`).
- New free packages on ComfyUI 0.47.0 (Linux, CPU), API and editor runs: `mtl.whip-pan-transition`,
  `mtl.crossfade-transition`, `mtl.dip-to-black-transition`, `mtl.camera-shake`, `mtl.ken-burns-drift`,
  `mtl.photo-slide-in`. New pack `mtl.pack.transitions-essentials`.

## M3: Desktop shell, Library, Detail, Preview
- Tauri 2 + React + TypeScript + Tailwind under `app/apps/desktop`.
- Local catalog read, search, categories, detail page with MP4 preview, Apply button wired to M2.
- Narrow Tauri commands for filesystem access. No package code execution.

## M4: Distribution
- `catalog-1.0.schema.json`, catalog generator, GitHub Releases for free packages.
- Package manager: download, checksum verify, install, update, uninstall, rollback (SQLite state).

## M5: Account + Premium (started early, on request)
- Private repo `mtl-Motion-Library/motion-website` created: Next.js site, Supabase schema + RLS (25 DB checks),
  verified payment webhook → entitlements (8 tests), desktop entitlements API. Not yet connected to live services.
- Still needed: Supabase project, Google OAuth client, payment provider decision and account, private premium content repo.
- Supabase auth (Google OIDC, minimum scopes), entitlements, payment webhook verification, signed download URLs.

## M6: QA + release
- Windows compatibility matrix, security review, rollback tests, 20–30 packages, user docs.

## Open decisions for the product owner
1. **Repository licence.** Currently all rights reserved. Should the SDK be open source (brief suggests it may be)?
2. **Publisher id.** Packages use `mtl` / "MTL Motion Library". Confirm the public brand name.
3. **Default output.** 1080×1920 vertical at 24 fps (Reels/TikTok). Should packages also ship 1000×1350 feed variants?
4. **Output format.** Animated WebP now. MP4 needs ComfyUI's `SaveVideo` node; worth a follow-up spike.
5. **Payment provider.** Lemon Squeezy is proposed (merchant of record). See motion-website `docs/payment-webhooks.md`.
6. **Default sample images.** Should packages ship sample inputs so a workflow runs immediately after Apply?
7. **Rotation custom node.** MPF 1.1 can describe rotation, but ComfyUI core cannot render it. Spins need a
   vetted custom node (needs approval).
8. **Private premium content repo.** Paid motions and paid packs need a private repository (ADR 0005).
