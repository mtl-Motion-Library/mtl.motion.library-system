# Creative Motion Library --- Product Direction & Technical Brief

> This document defines the product direction and high-level technical
> requirements for Claude Code. Treat it as the product source of truth.
> If a technical decision is unresolved, document the assumption and
> propose an option instead of silently expanding the scope.

## 1. Product Vision

**Creative Motion Library** is a standalone Windows desktop application
that provides a curated library of high-quality animations, transitions,
motion effects, and motion graphics.

Users browse the library, preview an item, inspect its requirements, and
click **Apply** to bring it into a supported creative application.
**ComfyUI is the first integration target.**

The product prioritizes quality, consistency, compatibility, and
practical usability over catalog size. The initial MVP should contain
approximately **20--30 carefully reviewed motion packages**.

### Positioning

*A curated library of premium motion, transitions & effects.*

## 2. Confirmed Product Decisions

  -----------------------------------------------------------------------
  Area                                Decision
  ----------------------------------- -----------------------------------
  Product type                        Standalone desktop application

  Initial operating system            Windows

  Primary user flow                   Library → Preview → Apply →
                                      Install/Update

  First host integration              ComfyUI

  Future host targets                 After Effects, Premiere Pro, CapCut

  Content source                      Created and curated by the product
                                      owner

  Community marketplace               Out of scope for MVP

  Content model                       Free content and Premium Packs

  Checkout                            Separate website; no in-app
                                      checkout

  Accounts                            Shared identity between website and
                                      desktop app

  Content distribution                GitHub catalog/releases and/or
                                      controlled CDN/backend delivery

  Content production                  Product owner creates/imports
                                      motion; Claude Code assists with
                                      code and packaging

  MVP objective                       Ship a genuinely usable product
                                      with ComfyUI as the first host
  -----------------------------------------------------------------------

## 3. Target Users and Core Value

Target users include content creators, video editors, motion designers,
and ComfyUI users who want curated motion workflows and effects that are
easier to discover, preview, install, and use.

Core value: - Reduce time spent searching for or assembling motion
workflows. - Preview content before installation or application. -
Provide consistent packages with clear dependencies and compatibility
information. - Support controlled installation, updates, removal, and
rollback. - Use one account to manage Free and Premium entitlements.

## 4. Desktop Application Scope

### 4.1. Main Screens

1.  **Home** --- featured content, collections, and new releases.
2.  **Library** --- searchable catalog with categories, tags, and
    filters.
3.  **Animation Detail** --- preview, description, parameters, supported
    hosts, dependencies, license, and Apply action.
4.  **Installed** --- installed packages, versions, updates, and
    uninstall actions.
5.  **Settings** --- ComfyUI configuration, cache, account, preferences,
    and diagnostics.

### 4.2. Core Modules

-   Motion Library: reads the catalog and presents searchable content.
-   Animation Detail: displays package metadata and requirements.
-   Preview Engine: plays preview video or an appropriate interactive
    preview.
-   Package Manager: downloads, validates, installs, updates,
    uninstalls, and rolls back packages.
-   Host Detector: detects and inspects supported ComfyUI installations.
-   ComfyUI Connector: connects to local ComfyUI; user-configured remote
    support may be considered if included in scope.
-   Workflow Manager: validates and transfers workflows into ComfyUI.
-   Custom Node Manager: only for controlled, approved custom-node
    packages; never blindly executes untrusted code.
-   Account & Entitlement: sign-in and ownership synchronization.
-   Settings & Diagnostics: configuration and actionable error
    reporting.

## 5. Technical Architecture

The following stack is the proposed baseline. Claude Code may recommend
changes if it identifies compatibility or implementation concerns, but
must explain the trade-offs before changing the architecture.

  -----------------------------------------------------------------------
  Layer                               Proposed technology
  ----------------------------------- -----------------------------------
  Desktop shell                       Tauri 2

  Frontend                            React + TypeScript

  UI styling                          Tailwind CSS

  Local database                      SQLite

  Motion SDK                          TypeScript

  ComfyUI integration                 TypeScript connector; Python only
                                      where custom nodes genuinely
                                      require it

  Backend                             Supabase + PostgreSQL

  Authentication                      Google OAuth/OIDC through the
                                      backend

  Website                             Next.js

  Content distribution                GitHub catalog/releases plus CDN or
                                      authenticated backend delivery

  CI                                  GitHub Actions
  -----------------------------------------------------------------------

### 5.1. Architectural Boundaries

-   **Motion Core**: animation definitions, parameters, inputs, outputs,
    timing, and metadata.
-   **Motion Package Format (MPF)**: package structure and manifest
    specification.
-   **Preview Runtime**: renders previews inside the desktop
    application.
-   **Host Adapter**: translates or packages content for a specific host
    application.
-   **Package Manager**: downloads, verifies, installs, updates, and
    removes packages.
-   **Backend**: accounts, entitlements, licenses, and synchronized
    data.

Do not assume that one animation code implementation can execute in
every host. Previewing inside the desktop application and executing
inside ComfyUI, After Effects, Premiere Pro, or CapCut are different
runtime environments.

## 6. ComfyUI Is the First Host

ComfyUI is a node-based workflow system. The MVP should focus on
**workflow integration** rather than building a replacement rendering
engine.

### 6.1. ComfyUI Package Types

1.  **Workflow-only** --- workflow JSON using nodes already available in
    the user's environment. This is the MVP priority.
2.  **Custom-node** --- includes custom node code and additional
    dependencies. Install only from approved sources and require
    explicit user confirmation.
3.  **Hybrid** --- workflow plus custom nodes and assets. Support only
    after the secure installation process is stable.

Distinguish between: - `workflow.json`: a workflow graph intended to be
opened and edited in the ComfyUI interface. - `workflow_api.json`: an
API/prompt representation intended for execution through the API when
supported.

Do not assume these formats are interchangeable.

### 6.2. Target Apply Flow

1.  The user selects an animation.
2.  The app downloads the package from an approved source.
3.  The Package Manager verifies the manifest, version, checksum,
    signature where available, and entitlement.
4.  The ComfyUI Adapter detects the instance and checks compatibility.
5.  The validator checks required nodes and dependencies.
6.  The app displays missing requirements and asks for confirmation
    before any additional installation.
7.  The app transfers the workflow using a tested ComfyUI-compatible
    mechanism.
8.  The user opens the workflow, connects inputs, and runs it in
    ComfyUI.

The MVP must not overwrite existing workflows or configuration without
consent. Do not restart ComfyUI automatically without user approval.

### 6.3. ComfyUI Detection

Plan for progressive support for: - ComfyUI Desktop. - ComfyUI
Portable. - Manual installations. - User-configured remote servers,
potentially after the MVP.

Never assume all users install ComfyUI in the same directory. Provide a
path selection and connection test. Remote support must use an address
explicitly supplied by the user; do not scan the local network
automatically.

## 7. Motion SDK and Motion Package Format

The SDK must make it possible for Claude Code to generate consistent,
validatable, releasable packages.

### 7.1. Core Concepts

-   Motion: an animation/effect with a stable ID and metadata.
-   Timeline: duration, FPS, and sequence.
-   Keyframe: a value at a point in time.
-   Easing: interpolation behavior.
-   Parameter: a user-adjustable setting.
-   Input: an image, video, mask, text, or other declared data.
-   Output: an image, video, or frame sequence.
-   Host Adapter: implementation strategy for a specific host.
-   Dependency: a required custom node, model, or other component.

### 7.2. Data Rules

-   Every package must have a stable, unique ID namespaced by publisher.
-   Use semantic versioning for package releases.
-   Express duration in seconds and declare FPS explicitly.
-   Parameters must define type, default, and applicable min/max/step or
    options.
-   Inputs and outputs must declare their types and required status.
-   Use relative paths for files inside a package.
-   Never use absolute paths from the creator's machine.
-   Declare supported hosts, tested versions, and dependencies.
-   Validate manifests against JSON Schema.
-   Provide checksums; sign official releases where practical.
-   Packages must not execute arbitrary code inside the desktop
    application.

### 7.3. Example Package Layout

``` text
smooth-zoom-transition/
├── manifest.json
├── README.md
├── LICENSE.txt
├── CHANGELOG.md
├── motion/
│   ├── definition.json
│   └── parameters.json
├── comfyui/
│   ├── workflow.json
│   ├── workflow_api.json
│   └── requirements.json
├── preview/
│   ├── thumbnail.webp
│   ├── poster.webp
│   └── preview.mp4
├── assets/
└── tests/
```

Not every package needs every directory. The manifest must accurately
describe the files that exist and their roles.

### 7.4. Minimum Manifest Fields

-   `format`, `format_version`
-   `id`, `name`, `version`
-   `publisher`
-   `category`, `description`, `tags`
-   `motion`: duration, FPS, resolution, inputs, outputs
-   `parameters`
-   `hosts`: adapter, support type, workflow path, required nodes,
    compatibility
-   `preview`
-   `dependencies`
-   `license`
-   `sdk.minimum_version`

Claude Code must create the authoritative JSON Schema and valid examples
in the SDK repository. Do not rely only on illustrative JSON in this
document.

## 8. Claude Code Animation Production Pipeline

Standard pipeline:

**Idea/reference → Claude Code → MPF package → automated validation →
ComfyUI testing → visual review → signing/packaging → GitHub
release/catalog → Desktop App.**

Claude Code must: - Read `CLAUDE.md`, SDK documentation, schemas,
package templates, and examples before implementation. - Follow MPF
exactly. - Never change the schema or package structure without
approval. - Never add undeclared dependencies. - Never create
machine-specific absolute paths. - Never claim compatibility without
testing. - Report created files, dependencies, tested ComfyUI versions,
and known limitations.

Every package must pass: 1. Manifest/schema validation. 2.
File-reference validation. 3. Workflow-structure validation. 4.
Dependency/node validation. 5. Actual testing on a declared supported
ComfyUI version. 6. Output/preview consistency and visual-quality
review. 7. Security review.

Content lifecycle:
`draft → validating → testing → approved → released → deprecated`.

## 9. GitHub and Content Distribution

GitHub manages source code, schemas, SDK, package source, and release
automation. Do not place freely downloadable Premium package files in a
public repository.

A public catalog may contain metadata and public previews. Premium
packages must be delivered through a backend or access-controlled URL.

GitHub Actions should: - Validate schemas and packages. - Check
referenced files. - Validate workflow JSON. - Calculate checksums. -
Build release artifacts. - Update the catalog after an approved release.

Do not assume standard CI runners have the GPU and models required by
ComfyUI. Real render testing may require a dedicated runner.

## 10. Accounts, Website, and Monetization

The desktop app is free. Premium Packs are sold through a separate
website.

Flow: 1. The user signs in with Google. 2. The backend authenticates and
creates or retrieves the account. 3. The user purchases a pack on the
website. 4. The payment provider sends a webhook. 5. The backend
verifies the transaction. 6. The backend creates an entitlement. 7. The
desktop app synchronizes ownership. 8. The app authorizes download and
installation of the Premium content.

Rules: - No checkout inside the desktop app. - Never grant ownership
based only on a browser redirect. - The backend is the source of truth
for entitlements. - Never embed server secrets/API keys in the desktop
app. - Request only the minimum OAuth scopes required for sign-in; do
not request Gmail-reading access unless genuinely required. - Notion may
receive registration information as a secondary CRM integration, but
PostgreSQL/backend remains the primary data store. - Marketing consent
must be separate from account registration.

## 11. Local Data and Privacy

Use SQLite for: - Installed packages and versions. - Package cache and
checksums. - ComfyUI configuration. - User preferences. - Necessary
local action history.

Store authentication tokens and secrets using the operating system's
secure storage, not as plaintext in SQLite. Cloud synchronization of
usage history must have a clear purpose and appropriate user notice.

## 12. MVP Scope and Non-Goals

### In Scope

-   Windows desktop app.
-   Library, search, categories, and detail pages.
-   Video or suitable interactive previews.
-   MPF and JSON Schema.
-   Motion SDK and package validator.
-   GitHub catalog/package distribution.
-   ComfyUI detection and workflow Apply.
-   Basic dependency checks.
-   Install/update/uninstall for supported packages.
-   Google sign-in.
-   Premium storefront website and entitlement synchronization.
-   20--30 curated animations.
-   User documentation and Claude Code package-authoring instructions.

### Out of Scope

-   Community marketplace or creator uploads.
-   Deep integrations with After Effects, Premiere Pro, and CapCut.
-   A standalone video editor.
-   A rendering engine that replaces ComfyUI.
-   Automatic installation of arbitrary third-party custom nodes.
-   Cloud rendering.
-   Complex NAS/Google Drive/OneDrive synchronization.
-   Excessive user analytics.

## 13. Indicative Implementation Plan

Approximately 16 weeks for one developer using AI assistance. Adjust
based on technical spikes and actual integration results.

  ------------------------------------------------------------------------
  Phase                                     Timeline Deliverable
  --------------------- ---------------------------- ---------------------
  Foundation                              Weeks 1--2 Tauri app skeleton,
                                                     repositories, MPF
                                                     draft/schema

  SDK                                     Weeks 3--4 Motion SDK,
                                                     validator, package
                                                     template

  Library/Preview                         Weeks 5--6 Library UI, search,
                                                     detail, preview

  ComfyUI Adapter                         Weeks 7--9 Detection,
                                                     validation, workflow
                                                     Apply

  Distribution                          Weeks 10--11 Catalog, download,
                                                     checksums,
                                                     install/update

  Account/Website                       Weeks 12--13 Google sign-in,
                                                     website, payment
                                                     webhook, entitlement

  QA                                    Weeks 14--15 Windows/ComfyUI
                                                     compatibility,
                                                     security, rollback

  Release                                    Week 16 MVP 1.0 with 20--30
                                                     animations
  ------------------------------------------------------------------------

## 14. Acceptance Criteria

The MVP is acceptable only when: - It installs and runs on Windows. - It
displays and searches at least 20 animations. - Previews work and
metadata is accurate. - Packages validate against the schema. - It
detects supported ComfyUI installations. - It successfully applies a
workflow to a tested ComfyUI environment. - It reports missing
nodes/dependencies before Apply. - Install/update/uninstall do not
damage existing workflows or configuration. - Catalog/packages download
successfully and checksums are verified. - Google sign-in and Premium
entitlement work. - User documentation and Claude Code authoring
documentation are available.

Mandatory acceptance scenarios: 1. A new user installs the app, selects
a Free animation, and opens its workflow in ComfyUI. 2. A ComfyUI
Portable user installs an animation, updates it, and rolls back. 3. A
customer purchases Premium on the website, signs into the app, and
downloads an entitled package.

## 15. Instructions for Claude Code

At project start: 1. Read all project documentation. 2. Check current
official framework/API documentation when needed. 3. Propose an
implementation plan using small milestones. 4. Explain assumptions and
risks before changing architecture. 5. Build a small vertical slice: one
workflow-only package that validates and applies to ComfyUI. 6. Expand
only after the vertical slice works reliably.

Priorities: - Clear, modular, type-safe code. - Tests for important
logic. - Actionable error messages. - Avoid premature abstraction. - Do
not implement out-of-scope features unless requested. - Never claim a
feature is complete without tests or evidence that it works.

**Absolute priority order:** MPF + SDK → ComfyUI workflow Apply →
Library/Preview → Package distribution → Account/Premium → polish and
release.
