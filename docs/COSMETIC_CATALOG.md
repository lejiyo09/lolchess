# TFT Set 19 Cosmetic Catalogs

The cosmetic data is separate from combat data.

## Files
- `data/arenas.json`: arena skins and image references.
- `data/tacticians.json`: Little Legends and Chibi tacticians.
- `assets/arenas/<id>.webp`: optional local arena artwork.
- `assets/tacticians/<id>.webp`: optional local tactician artwork.

Catalog IDs are strings. Riot Data Dragon fields are retained as the source of truth:

| Field | Meaning |
|---|---|
| `id` | Stable Data Dragon identifier |
| `name`, `nameKo` | English and Korean labels |
| `tier` | Source tier, retained as supplied |
| `image.full` | Image filename from Data Dragon |
| `image.group` | `tft-arena` or `tft-tactician` |
| `assetPath` | Optional local or custom image path |
| `variantOf`, `series`, `tags` | Optional catalogue classification |

Unknown source fields may be retained. Runtime code depends only on `id`, `name`, and image metadata.

## Image resolution
1. Explicit `assetPath`
2. Local WebP named by the stable ID in the relevant assets folder
3. Riot Data Dragon 16.23.1 image path

Champion data remains in `data/champions.json`. Existing champion-card portrait rendering is unchanged. `TL.img.champIcon()` resolves official square icons; `TL.img.champSplash()` resolves splash art. Form variants use their base champion's `apiName`.

For full arena board scenes, keep the background resource separate from the small Data Dragon catalogue icon. Populate the optional `background` object with `assetPath`, `url`, or `file`; the runtime exposes `TL.img.arenaBackground(id)` to resolve it.

## Build and import
Run `python3 tools/build_bundle.py` after changing catalog JSON. It includes the optional catalogs in `data/bundle.js`, emits `data/cosmetics.js` for older bundles and `file://` support, and indexes the new art folders.

Data & Settings accepts `arenas.json` and `tacticians.json` as standalone optional imports. Older full-bundle backups remain valid.

## Verification state
The catalog files currently contain schema only (`count: 0`, `status: unverified`). This does not mean the game has no arenas or tacticians. Inventory entries must be filled only after reconciling the official Data Dragon JSON for the target patch and locale.
