# Zundamon Atlas Runtime Contract

This document is the project-local contract for the Zundamon runtime sprite atlas. It keeps future generated assets compatible with the current React renderer.

## Status

- Default renderer: split Atlas
- Fallback renderer: original PNG expression images
- Toggle: StatusBar `Atlas` / `PNG`
- URL override: `?petSkin=atlas` or `?petSkin=png`
- Stored preference: `localStorage.zundamon-pet-skin`

The current Atlas is the formal runtime default, generated deterministically from approved PNG assets. PNG expression images remain an explicit fallback. The generated manifest keeps its historical `preview` filename for consumer compatibility; contact sheets are QA-only and are never runtime assets.

## Geometry

| Field | Value |
|---|---:|
| Cell width | `320` |
| Cell height | `360` |
| Columns | `8` |
| Rows per group | `4` |
| Runtime atlas size | `2560x1440` per group |

Runtime source rect:

```ts
sourceX = slot * 320
sourceY = groupRowIndex * 360
```

## Split Groups

| Group | Rows | Purpose |
|---|---|---|
| `base` | `idle`, `waiting`, `listening`, `thinking` | Main-screen and low-pressure conversation states. |
| `reaction` | `speaking`, `failed`, `waving`, `jumping` | User-visible response and emotional reaction states. |
| `resident` | `running`, `review`, `dragging`, `minimized` | PiP and resident companion states. |

## Runtime Files

- Renderer contract: `src/services/petAtlas.ts`
- Sprite component: `src/components/PetAtlasSprite.tsx`
- Generated manifest: `public/images/zundamon/generated/zundamon-preview-manifest.json`
- Generator: `scripts/generate-zundamon-preview-atlas.mjs`
- Atlas artifacts: `public/images/zundamon/generated/zundamon-existing-png-*-atlas.png`
- QA contact sheets: `public/images/zundamon/generated/zundamon-existing-png-*-contact-sheet.png`

## Replacement Rules

- Keep `group`, `groupRowIndex`, `cell size`, and `columns` stable for asset-only replacement.
- Update `src/services/petAtlas.ts`, the manifest, and tests together if the contract changes.
- Inspect contact sheets as QA evidence for Atlas changes; do not load them at runtime.
- Preserve PNG as an explicit fallback while Atlas changes undergo browser QA and licensing review.
- Do not generate one giant all-motion sheet if split groups keep quality higher.

## Guard Tests

`src/services/petAtlas.test.ts` checks that runtime group/row placement matches `zundamon-preview-manifest.json`. If a future generator changes rows, dimensions, or groups without updating runtime code, tests must fail.
