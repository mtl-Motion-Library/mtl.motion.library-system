# Packs

A pack groups motion packages for download or sale. It never copies them: `pack.json` lists package ids and
exact versions, and each motion stays self-contained in `content/packages/`. See ADR 0005.

```json
{
  "pack_format": "1.0",
  "id": "mtl.pack.<slug>",
  "name": "Display name",
  "version": "0.1.0",
  "visibility": "free",
  "description": "One or two sentences.",
  "packages": [{ "id": "mtl.punch-in-cut", "version": "0.1.0" }]
}
```

Check with `pnpm validate:packs`. Premium packs belong in the private content repository, not here.
