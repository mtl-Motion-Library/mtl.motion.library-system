# Creating a motion package (instructions for Claude Code)

1. Read `docs/standards/MPF-1.0.md`, `docs/standards/MPF-1.1.md` and `sdk/schema/motion-package-1.0.schema.json`.
   Use `content/packages/free/transitions/smooth-zoom-transition/` as the reference package.
2. Create `content/packages/<free|premium>/<category>/<slug>/`. The slug must match the `id` after the dot.
   Premium packages never go in this public repository.
3. Write `motion/definition.json` (timeline, layers, keyframes, easing) when the motion is keyframe-driven.
4. Build the ComfyUI files:
   - Prefer **workflow-only** using core nodes. Add a custom node only if workflow-only cannot do it, and ask first.
   - Generate `comfyui/workflow_api.json` with `node content/generators/package-workflow.ts <pkg>` (or a script in
     `content/generators/`) so it is reproducible. It also sets input bindings and `required_nodes`.
   - Produce `comfyui/workflow.json` with `content/scripts/comfyui-ui-workflow.ts export` (ComfyUI's own editor serialises it). Do not hand-write editor JSON.
5. Run it for real:
   - `node content/scripts/comfyui-smoke-test.ts <pkg> --image <input>=<file> ... --write-evidence --save-output <dir>`
   - `node content/scripts/comfyui-ui-workflow.ts verify <pkg> --run`
   - Look at the frames. Check the motion, timing and the cut.
6. Make previews: `python -I content/scripts/make-previews.py <render.webp> <pkg>`.
7. Write `README.md` (usage, nodes, parameters, tested table, known limitations), `CHANGELOG.md`, `LICENSE.txt`.
8. List every file in `manifest.files`, add the test record under `hosts[].compatibility.tested`, then
   `node sdk/dist/cli.js checksum <pkg> --write` and `node sdk/dist/cli.js validate <pkg>`.
9. Report: files created, nodes and dependencies, ComfyUI version/OS/device tested, results, known limitations.

Never claim a host version, OS or install type (Desktop, Portable) that has no evidence file.
