# Creative Motion Library --- GitHub Organization & Repository Blueprint

> This document defines the GitHub organization, repository boundaries,
> directory structures, branch conventions, CI, and release workflows
> that Claude Code should create and maintain. Do not merge repositories
> or change module boundaries without explaining the reason first.

## 1. GitHub Organization

Create a GitHub Organization for the brand/studio. Suggested
placeholder: `your-studio` (replace with the actual brand name).

Proposed repositories:

  ------------------------------------------------------------------------
  Repository               Initial visibility      Responsibility
  ------------------------ ----------------------- -----------------------
  `creative-motion-app`    Public or private,      Windows desktop
                           depending on strategy   application

  `motion-sdk`             Public                  SDK, MPF, schemas,
                                                   validators

  `motion-content`         Private if it contains  Animation packages and
                           Premium source          catalog

  `comfyui-motion-nodes`   Public if official      First-party ComfyUI
                           custom nodes are        custom nodes
                           released                

  `motion-website`         Private                 Website, account,
                                                   storefront

  `motion-docs`            Public                  Product and developer
                                                   documentation
  ------------------------------------------------------------------------

### Principles

-   Do not create all six repositories on day one. Create them as
    implementation requires.
-   `motion-sdk` is shared infrastructure and should be public if
    consistent with the open-source strategy.
-   The desktop app and SDK may be open source.
-   Never put Premium package source or paid downloadable assets in a
    public repository.
-   Do not commit website/backend secrets.
-   GitHub manages source and releases; the backend is the source of
    truth for accounts, orders, and entitlements.
-   Avoid empty repositories with no purpose. Every repository must have
    a README, an owner, and a clear responsibility.

## 2. Repository 1 --- `creative-motion-app`

### Purpose

Standalone Windows application: Motion Library, Preview, Package
Manager, ComfyUI Apply, account, and settings.

### Proposed Structure

``` text
creative-motion-app/
├── apps/
│   └── desktop/
│       ├── public/
│       │   ├── icons/
│       │   └── fonts/
│       ├── src/
│       │   ├── app/
│       │   │   ├── routes/
│       │   │   ├── providers/
│       │   │   └── layouts/
│       │   ├── components/
│       │   │   ├── ui/
│       │   │   ├── navigation/
│       │   │   └── feedback/
│       │   ├── features/
│       │   │   ├── home/
│       │   │   ├── library/
│       │   │   ├── animation-detail/
│       │   │   ├── preview/
│       │   │   ├── installed/
│       │   │   ├── apply/
│       │   │   ├── account/
│       │   │   └── settings/
│       │   ├── services/
│       │   ├── stores/
│       │   ├── hooks/
│       │   ├── types/
│       │   └── styles/
│       ├── src-tauri/
│       │   ├── src/
│       │   │   ├── commands/
│       │   │   ├── filesystem/
│       │   │   ├── security/
│       │   │   └── main.rs
│       │   ├── capabilities/
│       │   ├── icons/
│       │   └── tauri.conf.json
│       ├── tests/
│       └── package.json
│
├── packages/
│   ├── package-manager/
│   │   ├── src/
│   │   │   ├── download/
│   │   │   ├── validation/
│   │   │   ├── install/
│   │   │   ├── update/
│   │   │   ├── uninstall/
│   │   │   └── rollback/
│   │   └── tests/
│   ├── comfyui-connector/
│   │   ├── src/
│   │   │   ├── detection/
│   │   │   ├── connection/
│   │   │   ├── system-info/
│   │   │   ├── workflow-validation/
│   │   │   ├── workflow-import/
│   │   │   └── api/
│   │   └── tests/
│   ├── catalog-client/
│   ├── auth-client/
│   ├── local-database/
│   └── shared-types/
│
├── docs/
│   ├── architecture/
│   ├── decisions/
│   ├── user-guide/
│   └── release/
│
├── scripts/
├── .github/
│   ├── ISSUE_TEMPLATE/
│   ├── workflows/
│   ├── CODEOWNERS
│   └── pull_request_template.md
├── .env.example
├── .gitignore
├── LICENSE
├── README.md
└── CONTRIBUTING.md
```

### Module Rules

-   UI components must not perform unrestricted filesystem operations
    directly.
-   Filesystem operations must go through narrowly scoped Tauri
    commands.
-   `package-manager` must not depend on the UI.
-   `comfyui-connector` must not depend on React.
-   `catalog-client` reads catalog data and metadata; it is not the
    source of truth for entitlements.
-   `auth-client` calls the backend and must not contain server secrets.
-   Modules must expose clear interfaces and be independently testable.

## 3. Repository 2 --- `motion-sdk`

### Purpose

Define the Motion Package Format (MPF), Motion Definitions, TypeScript
SDK, JSON Schemas, package validation, and examples.

### Proposed Structure

``` text
motion-sdk/
├── packages/
│   ├── core/
│   │   └── src/
│   │       ├── motion-definition.ts
│   │       ├── motion-parameters.ts
│   │       ├── inputs.ts
│   │       ├── outputs.ts
│   │       ├── timeline.ts
│   │       ├── keyframes.ts
│   │       ├── easing.ts
│   │       └── index.ts
│   │
│   ├── schema/
│   │   ├── motion-package-1.0.schema.json
│   │   ├── catalog-1.0.schema.json
│   │   └── examples/
│   │
│   ├── validator/
│   │   └── src/
│   │       ├── validate-manifest.ts
│   │       ├── validate-files.ts
│   │       ├── validate-assets.ts
│   │       ├── validate-dependencies.ts
│   │       ├── validate-hosts.ts
│   │       └── index.ts
│   │
│   ├── package-tools/
│   │   └── src/
│   │       ├── pack.ts
│   │       ├── checksum.ts
│   │       └── inspect.ts
│   │
│   └── adapters/
│       └── comfyui/
│           └── src/
│               ├── workflow-types.ts
│               ├── workflow-validator.ts
│               ├── compatibility.ts
│               └── index.ts
│
├── templates/
│   └── motion-package/
│       ├── manifest.json
│       ├── README.md
│       ├── CHANGELOG.md
│       ├── motion/
│       ├── comfyui/
│       ├── preview/
│       └── tests/
│
├── examples/
│   ├── workflow-only/
│   ├── custom-node/
│   └── hybrid/
│
├── docs/
│   ├── MPF-1.0.md
│   ├── manifest-reference.md
│   ├── SDK-API.md
│   ├── package-authoring.md
│   ├── comfyui-adapter.md
│   └── security-model.md
│
├── tests/
├── scripts/
├── .github/
│   └── workflows/
├── package.json
├── tsconfig.json
├── LICENSE
└── README.md
```

### Responsibility Boundaries

-   `core`: data types and pure logic; no dependency on Tauri, React, or
    ComfyUI.
-   `schema`: authoritative data structure definitions.
-   `validator`: package and file-reference validation.
-   `package-tools`: package creation, inspection, and checksum
    calculation.
-   `adapters/comfyui`: validation of ComfyUI formats and compatibility.
-   `templates`: package starter template for Claude Code.
-   `examples`: example packages that pass validation.

### Versioning Rules

-   MPF has its own version, for example `1.0.0`.
-   SDK uses semantic versioning.
-   Each package declares `sdk.minimum_version`.
-   Breaking schema changes require a major version increment.
-   Never silently change the meaning of a manifest field that has
    already been released.

## 4. Repository 3 --- `motion-content`

### Purpose

Manage studio-created animation content, catalog data, previews,
metadata, and package releases.

### Proposed Structure

``` text
motion-content/
├── catalog/
│   ├── catalog.json
│   ├── categories.json
│   ├── featured.json
│   └── releases.json
│
├── packages/
│   ├── free/
│   │   ├── transitions/
│   │   ├── motion-graphics/
│   │   └── visual-effects/
│   │
│   └── premium/
│       ├── cinematic-pack/
│       ├── liquid-pack/
│       └── professional-pack/
│
├── schemas/
│   ├── catalog.schema.json
│   └── release-index.schema.json
│
├── templates/
│   └── package-template/
│
├── scripts/
│   ├── validate-all.ts
│   ├── generate-catalog.ts
│   ├── calculate-checksums.ts
│   ├── build-package.ts
│   └── prepare-release.ts
│
├── docs/
│   ├── content-guidelines.md
│   ├── review-checklist.md
│   └── release-process.md
│
└── .github/
    └── workflows/
        ├── validate-content.yml
        └── publish-free-content.yml
```

### Content Rules

-   Each animation is an independent package following MPF.
-   Every package has a stable ID, version, and publisher.
-   Do not commit unnecessary build output or cache files.
-   Do not commit large model weights to Git.
-   Never put Premium packages in a public repository.
-   A private repository still requires controlled access and release
    tokens.
-   A public catalog must not expose unauthenticated Premium download
    URLs.
-   Public previews may only be published when the studio has the rights
    to use the underlying images and videos.

### Example Catalog Record

``` json
{
  "catalog_version": "1.0.0",
  "generated_at": "2026-01-01T00:00:00Z",
  "items": [
    {
      "id": "studio.smooth-zoom-transition",
      "version": "1.0.0",
      "name": "Smooth Zoom Transition",
      "category": "transition",
      "visibility": "free",
      "manifest_url": "RELEASE_OR_CDN_URL",
      "thumbnail": "PREVIEW_IMAGE_URL",
      "tags": ["zoom", "cinematic", "transition"]
    }
  ]
}
```

The URLs above are placeholders. Do not hardcode fake URLs into
production.

## 5. Repository 4 --- `comfyui-motion-nodes`

### Purpose

Host first-party custom nodes if the product genuinely requires them.
Not every animation needs this repository; workflow-only packages should
not depend on custom nodes.

### Proposed Structure

``` text
comfyui-motion-nodes/
├── __init__.py
├── nodes/
│   ├── motion_transition.py
│   ├── motion_effects.py
│   └── utilities.py
├── web/
│   └── extensions/
├── requirements.txt
├── pyproject.toml
├── tests/
├── docs/
├── README.md
├── LICENSE
└── .github/
    └── workflows/
```

### Security and Compatibility Rules

-   Include only code controlled by the studio.
-   Declare tested ComfyUI and Python versions.
-   Pin dependencies where appropriate.
-   Do not run installation commands from unknown sources.
-   Do not upgrade dependencies in the user's ComfyUI environment
    without consent.
-   Document installation and removal.
-   Verify the current ComfyUI custom-node conventions before release.

## 6. Repository 5 --- `motion-website`

### Purpose

Website storefront, sign-in, product pages, checkout, orders, and
account pages. The website and desktop app share the same backend
identity and entitlement system.

### Proposed Structure

``` text
motion-website/
├── apps/
│   └── web/
│       ├── app/
│       │   ├── (marketing)/
│       │   ├── (store)/
│       │   ├── account/
│       │   ├── checkout/
│       │   └── api/
│       ├── components/
│       ├── features/
│       │   ├── products/
│       │   ├── checkout/
│       │   ├── orders/
│       │   ├── entitlements/
│       │   └── auth/
│       └── lib/
│
├── packages/
│   ├── database/
│   ├── payment/
│   ├── entitlement/
│   ├── auth/
│   └── shared/
│
├── supabase/
│   ├── migrations/
│   ├── functions/
│   └── seed.sql
│
├── docs/
│   ├── auth-flow.md
│   ├── payment-webhooks.md
│   ├── entitlement-model.md
│   └── privacy.md
│
├── .env.example
├── .github/
│   └── workflows/
├── package.json
└── README.md
```

### Minimum Backend Entities

-   `profiles`
-   `accounts`
-   `products`
-   `orders`
-   `order_items`
-   `entitlements`
-   `licenses`
-   `app_installs`

The backend must verify payment webhooks before creating entitlements.
Never trust payment status supplied only by a frontend redirect.

Never expose a service-role key, payment secret, or Notion token in
client-side code.

Notion, if integrated, is a secondary CRM synchronization target. A
Notion outage must not break registration or purchasing.

## 7. Repository 6 --- `motion-docs`

### Purpose

Centralize documentation so developers and Claude Code understand the
product, architecture, standards, and workflows.

### Proposed Structure

``` text
motion-docs/
├── product/
│   ├── PRODUCT-DIRECTION.md
│   ├── MVP-SCOPE.md
│   └── USER-FLOWS.md
│
├── architecture/
│   ├── SYSTEM-ARCHITECTURE.md
│   ├── DESKTOP-ARCHITECTURE.md
│   ├── MOTION-SDK.md
│   ├── COMFYUI-ADAPTER.md
│   ├── PACKAGE-MANAGER.md
│   └── SECURITY.md
│
├── standards/
│   ├── MOTION-PACKAGE-FORMAT.md
│   ├── CATALOG-FORMAT.md
│   └── VERSIONING.md
│
├── claude/
│   ├── CLAUDE.md
│   ├── CREATE-MOTION-PACKAGE.md
│   ├── IMPLEMENT-FEATURE.md
│   └── REVIEW-PULL-REQUEST.md
│
├── operations/
│   ├── RELEASE-CHECKLIST.md
│   ├── CONTENT-REVIEW.md
│   └── TROUBLESHOOTING.md
│
└── README.md
```

## 8. Shared Conventions Across Repositories

### 8.1. Branch Strategy

Keep the strategy simple: - `main`: stable, releasable code. -
`feature/<short-name>`: new features. - `fix/<short-name>`: bug fixes. -
`release/<version>`: release preparation when needed.

Avoid committing large changes directly to `main`. Use Pull Requests and
CI.

### 8.2. Commit Convention

Use Conventional Commits: - `feat: add ComfyUI workflow import` -
`fix: handle missing custom nodes` - `docs: update package format` -
`test: add manifest validation tests` -
`refactor: isolate package manager` - `chore: update dependencies`

### 8.3. Required Files in Each Repository

Every repository should include: - `README.md`: purpose, setup,
structure, and test commands. - `LICENSE`: an appropriate license. -
`.gitignore`. - `.env.example` if environment configuration is
required. - Development instructions. - Tests for important logic. -
GitHub Actions for appropriate lint, typecheck, test, and build steps.

### 8.4. Secret Management

Never commit: - Google OAuth client secrets. - Supabase service-role
keys. - Payment secrets/API keys. - Notion integration tokens. - Signing
private keys. - Personal access tokens. - `.env` files containing
secrets.

Use GitHub Actions Secrets/Environments and an appropriate secret
manager. The desktop app receives only public configuration; privileged
operations must go through the backend.

## 9. GitHub Actions and CI/CD

### 9.1. Desktop App CI

On Pull Requests: 1. Install dependencies. 2. Run lint. 3. Run
typecheck. 4. Run unit tests. 5. Run suitable integration tests. 6.
Build the frontend. 7. Build Tauri on a Windows runner. 8. Upload test
artifacts when useful.

### 9.2. Motion SDK CI

1.  Lint and typecheck.
2.  Run unit tests.
3.  Validate JSON Schemas.
4.  Validate example packages.
5.  Build packages.
6.  Check compatibility and versioning.
7.  Publish packages after an approved release.

### 9.3. Motion Content CI

1.  Identify changed packages.
2.  Validate manifests.
3.  Check file references.
4.  Validate workflow JSON.
5.  Check dependency declarations.
6.  Calculate SHA-256 checksums.
7.  Build release artifacts.
8.  Update the catalog.
9.  Publish only after approval.

CI must not automatically execute arbitrary Python/JavaScript from
untrusted packages.

### 9.4. Release Channels

Suggested channels: - `dev`: internal development. - `beta`: testers. -
`stable`: general users.

The desktop app and content packages have independent versions. A new
animation package does not necessarily require a desktop app update.

## 10. CLAUDE.md Structure

Each repository should have a root-level `CLAUDE.md` to explain project
rules to Claude Code.

Minimum content:

``` markdown
# Project Instructions

## Product Context
This repository belongs to Creative Motion Library.
Read the product and architecture documentation first.

## Before Making Changes
- Inspect the existing codebase.
- Read the relevant docs.
- Identify affected modules.
- Propose a concise implementation plan.

## Engineering Rules
- Use TypeScript strict mode where applicable.
- Keep modules independent and testable.
- Avoid unnecessary dependencies.
- Do not expose secrets.
- Do not bypass package validation.
- Do not execute untrusted package code.
- Preserve backward compatibility unless a migration is specified.

## Quality Rules
- Add tests for important logic.
- Run lint, typecheck and tests.
- Report commands and results honestly.
- Do not claim untested functionality works.

## Scope
Implement only the requested milestone.
Do not add unrelated features.
Document assumptions and unresolved risks.
```

### Specific Instructions for Claude-Generated Motion Packages

In `motion-content/CLAUDE.md` or a dedicated prompt, require Claude
to: - Read MPF and schemas from `motion-sdk`. - Use the official package
template. - Create manifest, workflow, preview, README, and tests. -
Avoid creating a custom node when workflow-only is sufficient. - Never
claim compatibility without testing. - Report dependencies, tested
ComfyUI version, test results, and known limitations.

## 11. Repository Creation Order

Do not create every repository at once. Recommended order:

1.  `motion-docs` --- record product direction and decisions.
2.  `motion-sdk` --- MPF, schema, validator, and package template.
3.  `creative-motion-app` --- desktop shell and package manager.
4.  `motion-content` --- create 1--3 test packages.
5.  `comfyui-motion-nodes` --- only if workflow-only packages are
    insufficient.
6.  `motion-website` --- implement after the library/app flow proves its
    value.

## 12. First Milestone: End-to-End Vertical Slice

Before building the full application, Claude Code must complete one
small end-to-end flow:

1.  Create one `smooth-zoom-transition` package following MPF.
2.  Validate it using the SDK.
3.  Have the desktop app read the catalog and display the package.
4.  Let the user open the detail page and preview it.
5.  Let the user click Apply.
6.  Check ComfyUI and required dependencies.
7.  Transfer the workflow into ComfyUI.
8.  Open and successfully run the workflow in the tested ComfyUI
    environment.

Only after this vertical slice works in practice should the project
expand to 20--30 animations and account/website features.

## 13. Instructions for Claude Code When Receiving These Documents

Follow this sequence:

1.  Read `PRODUCT-DIRECTION.md` and this GitHub blueprint.
2.  Propose repositories and an implementation milestone plan.
3.  Check current official documentation for Tauri, React, Supabase, and
    ComfyUI when needed.
4.  Create `motion-docs` and `motion-sdk` first.
5.  Complete MPF 1.0, JSON Schema, and the validator.
6.  Create a workflow-only example package.
7.  Prove that Apply works with ComfyUI.
8.  Only then implement the full desktop UI.

Do not generate the entire codebase in one large operation. Work in
small milestones, run tests after each milestone, record architecture
decisions, and report what has not been tested.

**Definition of Done for each milestone:** working code, appropriate
tests executed, documentation updated, no committed secrets, and no
compatibility claims without evidence.
