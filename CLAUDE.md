# Project Instructions

## Product context
This repository is the Creative Motion Library system: Motion Package Format (MPF),
SDK, studio content, and (later) the Windows desktop app. Read first:

- `docs/product/PRODUCT-DIRECTION.md`: product source of truth
- `docs/product/GITHUB-BLUEPRINT.md`: repository boundaries and conventions
- `docs/PLAN.md`: milestones and current status
- `docs/decisions/`: architecture decisions (ADRs)
- `docs/standards/MPF-1.0.md`: package format

## Layout
- `sdk/`: `@mtl-motion/sdk`. Core types, JSON Schema, validator, ComfyUI adapter checks, `mpf` CLI.
  `core/` must not depend on Tauri, React or ComfyUI.
- `content/`: studio packages (`packages/free/...`), generators and dev scripts.
  **This repository is public. Never add premium packages or paid assets here.**
- `app/packages/comfyui-connector`: talks to ComfyUI and applies packages. Must not depend on React.
  Never overwrite user files, never install nodes or restart ComfyUI without explicit consent.
- `docs/`: product, decisions, standards, Claude instructions.
- Website/accounts/storefront: private repo `mtl-Motion-Library/motion-website`, never here.

## Before making changes
- Inspect the existing code and the relevant docs.
- Identify affected modules and propose a short plan.
- Never change the MPF schema or package layout without approval. Breaking schema changes need a major version.

## Engineering rules
- TypeScript strict mode. Keep modules independent and testable.
- Avoid new dependencies unless clearly needed.
- No secrets in code, config or commits.
- Never bypass package validation. Never execute code from a package.
- Never write machine-specific absolute paths into packages.
- Keep line endings LF (see `.gitattributes`): package checksums depend on exact bytes.

## Quality rules
- `pnpm run check` must pass: build, typecheck, tests, content validation.
- Add tests for important logic.
- Report commands and results honestly. Do not claim untested functionality works.
- Never claim ComfyUI compatibility without a test-evidence file in the package.

## Creating a motion package
Follow `docs/claude/CREATE-MOTION-PACKAGE.md`.

## Scope
Implement only the requested milestone. Document assumptions and unresolved risks.
