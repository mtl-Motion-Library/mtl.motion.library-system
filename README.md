# Creative Motion Library: system

A curated library of motion, transitions and effects that a desktop app applies to creative tools.
ComfyUI is the first host.

This repository holds the **Motion Package Format (MPF)**, the **SDK** that validates packages, and the
**free studio content**. The desktop app follows in later milestones (see `docs/PLAN.md`).

| Folder | What it is |
|---|---|
| `sdk/` | `@mtl-motion/sdk`: MPF 1.0 schema, types, validator, ComfyUI checks, `mpf` CLI |
| `content/` | Free motion packages, generators, dev scripts (ComfyUI smoke test, previews) |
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

## Status
- MPF 1.0 draft + SDK 0.1.0: done, 50 unit tests.
- First package, `mtl.smooth-zoom-transition` 0.1.0: runs on ComfyUI 0.47.0 (Linux, CPU).
  **Not yet tested on Windows.**
- Desktop app, distribution and accounts: not started.

This repository is public. Premium content does not belong here.
