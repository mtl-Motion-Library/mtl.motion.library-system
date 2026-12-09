# Motion Package Format (MPF) 1.0

Status: **draft**, implemented by `@mtl-motion/sdk` 0.1.0. Extended by [MPF 1.1](MPF-1.1.md) (SDK 0.2.0); everything here still holds.
Authoritative schema: [`sdk/schema/motion-package-1.0.schema.json`](../../sdk/schema/motion-package-1.0.schema.json).
Reference package: [`smooth-zoom-transition`](../../content/packages/free/transitions/smooth-zoom-transition/manifest.json).

## 1. Package layout

A package is a directory whose root contains `manifest.json`. Everything else is optional,
but every file in the directory must be listed in `manifest.files`.

```text
<slug>/
├── manifest.json            required
├── README.md                role: readme
├── CHANGELOG.md             role: changelog
├── LICENSE.txt              role: license
├── motion/definition.json   role: motion-definition
├── comfyui/workflow.json    role: workflow       (ComfyUI editor format)
├── comfyui/workflow_api.json role: workflow-api  (ComfyUI API/prompt format)
├── preview/thumbnail.webp   role: preview-thumbnail
├── preview/poster.webp      role: preview-poster
├── preview/preview.mp4      role: preview-video
├── assets/...               role: asset
└── tests/...                role: test | test-evidence
```

## 2. Manifest fields

| Field | Rule |
|---|---|
| `format`, `format_version` | `"mpf"`, `"1.x.y"` |
| `id` | `<publisher-id>.<slug>`, lowercase kebab-case. Never changes after release. |
| `version` | SemVer of the package. |
| `publisher` | `{ id, name, url? }`. `id` must equal the `id` prefix. |
| `category` | `transition`, `effect`, `motion-graphic`, `text-animation`, `camera-motion` |
| `visibility` | `free` or `premium`. Premium is only delivered through an entitlement-checked channel. |
| `motion` | `duration_seconds`, `fps`, `resolution`, `inputs[]`, `outputs[]`, optional `definition` path. |
| `parameters[]` | `id`, `name`, `type`, `default`, `scope`. Numbers need `min`/`max`/`step`; enums need `options`. |
| `hosts[]` | One entry per host adapter (only `comfyui` in 1.0). |
| `preview` | `thumbnail` required; `poster`, `video` optional. |
| `dependencies[]` | Custom nodes, models, Python packages. |
| `license` | `{ type: "spdx" \| "proprietary", spdx_id?, file }` |
| `sdk.minimum_version` | Oldest SDK that can read this package. |
| `files[]` | `{ path, role, sha256?, size? }` for every file except `manifest.json`. |

### Parameter scope

- `build`: the value is baked into host files when the package is generated (for example, per-frame crop sizes).
  Changing it means rebuilding the package.
- `host`: the value can be changed inside the host. It must list `bindings` (`node_id` + `input`) so an
  adapter can set it.

### Inputs and bindings

An input such as `image_a` may list `bindings` pointing at the node input that receives it
(for ComfyUI, the API-format node id and input name). The desktop app's Apply step uses these to fill in
the user's media.

### Hosts: ComfyUI

| Field | Rule |
|---|---|
| `support_type` | `workflow-only` (core nodes only, no code), `custom-node`, `hybrid` |
| `workflow` | Editor-format graph the user opens. |
| `workflow_api` | API-format graph for execution. **Not interchangeable with `workflow`.** |
| `required_nodes[]` | Every node class used by either file. `source: core` or `custom` + `dependency`. |
| `compatibility.min_version` | Oldest ComfyUI version claimed. |
| `compatibility.tested[]` | `{ host_version, date, os, device?, evidence }`. `evidence` is a file in the package. |

An empty `tested` list is allowed while the package is a draft, but it produces a warning and the package
must not be approved or released.

## 3. Path rules

- Forward slashes, relative to the package root.
- No absolute paths, drive letters, UNC paths, `~`, `.` or `..` segments, backslashes or symlinks.
- The validator also scans every JSON file in the package for absolute machine paths such as `C:\Users\...` or `/home/...`.

## 4. Motion definition (`motion/definition.json`)

Host-independent description of the motion. Version `1.0` supports layers that show one input over a time
range and animate `scale` with keyframes:

```json
{
  "definition_version": "1.0",
  "duration_seconds": 1,
  "fps": 24,
  "layers": [
    { "input": "image_a", "start": 0, "end": 0.5,
      "tracks": { "scale": [ { "time": 0, "value": 1 }, { "time": 0.5, "value": 2, "easing": "easeInCubic" } ] } }
  ]
}
```

- Times are seconds from the start of the motion. Keyframe times must strictly increase.
- A keyframe's `easing` applies to the segment that ends at it (default `linear`).
- Easings: `linear`, `easeInQuad`, `easeOutQuad`, `easeInOutQuad`, `easeInCubic`, `easeOutCubic`, `easeInOutCubic`, `easeInOutSine`.
- Every frame time must fall inside a layer. Duration and FPS must match the manifest.

More properties (position, rotation, opacity) will be added in a minor version without changing existing meaning.

## 5. Validation (`mpf validate`)

Errors block release. Warnings must be reviewed.

1. JSON Schema.
2. Semantics: unique ids, parameter defaults inside range/options, publisher prefix, SDK version.
3. Files: every listed file exists, nothing unlisted, no symlinks, SHA-256 and size match when present.
4. References: each path in the manifest is listed with the expected role.
5. JSON content: no machine-specific absolute paths.
6. Motion definition: parses, matches the manifest, uses declared inputs, covers every frame.
7. ComfyUI: correct format per file, no dangling links, every node class declared, bindings point at real inputs.
8. Dependencies: custom nodes must be `approved`, pinned and have a source; `workflow-only` packages may not use them.
9. Security: `workflow-only` packages may not contain executable files (`.py`, `.js`, `.exe`, `.bat`, `.ps1`, ...).

## 6. Versioning

- MPF 1.x stays readable by every 1.x validator. New optional fields only.
- Removing a field or changing its meaning requires MPF 2.0.
- Packages use SemVer. A changed workflow is at least a minor bump. A changed `id` is a new package.
