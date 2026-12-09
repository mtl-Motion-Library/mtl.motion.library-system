# ADR 0005: One package folder per motion, packs by reference, short-lived branches

Status: proposed, 2026-12-09.

## Context

The product owner wants every motion to be self-contained, so customers can download a single motion and the
studio can bundle motions into packs for sale without the data getting mixed up. The request suggested a
distinct branch per motion.

## Decision

1. **One folder per motion.** Each motion is an MPF package at
   `content/packages/<free|premium>/<category>/<slug>/`, holding its own manifest, motion definition,
   ComfyUI files, previews, licence, changelog and test evidence. Every file is listed and checksummed in
   `manifest.json`, so a package can be zipped and shipped on its own.
2. **Packs reference packages; they never copy them.** A pack is `content/packs/<slug>/pack.json` with an id
   (`mtl.pack.<slug>`), a version and a list of `{ id, version }` package references.
   `pnpm validate:packs` checks every reference exists at that exact version and that free packs only
   contain free packages. The same motion can be in several packs, and there is still one copy of it.
3. **Branches are short-lived, one per motion.** New or changed motions are built on
   `feature/motion-<slug>` and merged to `main` through a pull request with CI. The branch is deleted after
   merge.
4. **Releases are tags, not branches.** A released package is tagged `<id>@<version>`
   (for example `mtl.punch-in-cut@0.1.0`) and a released pack `<pack-id>@<version>`. A tag points at one
   exact, validated state of the files, which is what a customer download or a pack build needs.
5. **Premium content stays out of this repository.** Paid motions and paid packs live in a private content
   repository with the same layout and the same checks. This public repository holds free motions,
   free packs and the tooling.

## Why not one long-lived branch per motion

- `main` would not contain the library, so CI, the catalogue and pack checks could not see all motions at once.
- Shared tooling fixes (SDK, generators, schema) would need to be merged into every motion branch by hand.
- A pack would have to pull files from several branches, which is the mix-up the request wants to avoid.
- Branch counts grow with the catalogue (hundreds of branches), while folders and tags scale without effort.

Tags give the "frozen, downloadable copy of one motion" that a per-motion branch would have given, without
those costs.

## Consequences

- A pack build step (zip the referenced package folders + pack.json, checksum, upload) is still to be
  written in M4 Distribution.
- The pack format is a content-repo convention for now. If the desktop app or website needs to read packs,
  it should become a versioned JSON Schema in the SDK.
