# Creative Motion Library: system

A curated library of motion, transitions and effects that a desktop app applies to creative tools.
ComfyUI is the first host.

This repository holds the **Motion Package Format (MPF)**, the **SDK** that validates packages, and the
**free studio content**. The desktop app follows in later milestones (see `docs/PLAN.md`).

| Folder | What it is |
|---|---|
| `sdk/` | `@mtl-motion/sdk`: MPF 1.0 schema, types, validator, ComfyUI checks, `mpf` CLI |
| `content/` | Free motion packages, generators, dev scripts (ComfyUI smoke test, previews) |
| `app/packages/comfyui-connector` | Connection test, install detection, preflight, Apply/remove, `cml` CLI |
| `docs/` | Product direction, decisions, MPF spec, Claude Code instructions |

## Requirements
- Node.js 22.18 or newer (scripts use built-in TypeScript type stripping)
- pnpm 10 (`corepack enable`)
- Optional, for ComfyUI testing: a running ComfyUI, Playwright with Chromium, Python with Pillow, ffmpeg

## Commands
```bash
pnpm install
pnpm run check            # build, typecheck, tests, validate all content
node sdk/dist/cli.js validate content/packages/free/transitions/smooth-zoom-transition
node sdk/dist/cli.js checksum <package-dir> --write
```

Test a package against a live ComfyUI:

```bash
node content/scripts/comfyui-smoke-test.ts content/packages/free/transitions/smooth-zoom-transition \
  --image image_a=content/test-assets/mtl_test_a.jpg --image image_b=content/test-assets/mtl_test_b.jpg
```

Apply a package to a running ComfyUI (adds it to the Workflows sidebar; never overwrites):

```bash
node app/packages/comfyui-connector/dist/cli.js apply content/packages/free/transitions/smooth-zoom-transition \
  --server 127.0.0.1:8188 --image image_a=shot1.jpg --image image_b=shot2.jpg
```

The website, accounts and storefront live in the private repo `mtl-Motion-Library/motion-website`.

## Status
- MPF 1.0 draft + SDK 0.1.0: done, 50 unit tests.
- First package, `mtl.smooth-zoom-transition` 0.1.0: runs on ComfyUI 0.47.0 (Linux, CPU).
  **Not yet tested on Windows.**
- ComfyUI connector + Apply: works end to end on Linux (apply, open from sidebar, run, remove). **Windows not tested yet.**
- Desktop UI and distribution: not started. Website/accounts: scaffolded in the private repo.

This repository is public. Premium content does not belong here.
