# ADR 0004: Apply workflows through ComfyUI's user-data API

Date: 2026-12-02 · Status: accepted

## Context
Apply must put a package's workflow where the user can open it, on ComfyUI Desktop, Portable, manual and
user-configured remote installs, without overwriting anything (brief §6.2).

Options: (a) write into `<data>/user/default/workflows/` on disk; (b) open the workflow in the browser via a URL;
(c) `POST /api/userdata/workflows%2F<name>.json?overwrite=false` on the running server.

## Decision
Use (c). Upload input images through `POST /upload/image`. Detect installs on disk (a) only for diagnostics.

## Why
- One code path for every install type, local or remote. The server decides where its user folder is.
- `overwrite=false` makes ComfyUI refuse (409) to replace a file, so "never overwrite" is enforced by the server too.
- The workflow appears in ComfyUI's **Workflows** sidebar, which is where users look.
- Needs ComfyUI to be running, which preflight requires anyway (`/object_info` for missing nodes).

## Details
- Saved as `workflows/Motion Library/<Name> <version>.json`; on a name clash, ` (2)`, ` (3)`…
- Provenance in `extra.mtl_motion` (package id, version, time). Re-applying the same version without new images is a no-op.
- Input bindings are set in the editor file by widget order (inputs with a `widget` field match `widgets_values`).
- A receipt stores the SHA-256 of the bytes written. Remove deletes only if the file is unchanged; edited files are kept.
- Uploaded images are not deleted on remove (ComfyUI has no delete endpoint for inputs and they may be reused).

## Verified
ComfyUI 0.47.0, frontend 1.60.3, Linux, CPU: apply → open from the Workflows sidebar by clicking → bindings correct
(editor's `graphToPrompt`) → Run from the editor succeeded → remove. Not yet tested on Windows or a remote server.
