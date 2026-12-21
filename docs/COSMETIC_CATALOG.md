# TFT Set 19.2 Cosmetic and Model Catalogs

The collection keeps static appearance data separate from the combat simulator. The current inventory is built from Riot Data Dragon **16.24.1**, with English and Korean names joined by Riot IDs.

## Verified inventory

| Catalog | Entries | Displayed |
|---|---:|---:|
| Arenas | 140 | 139 |
| Tacticians (Little Legends / Chibis) | 2,061 | 2,061 |
| Internal Set 19 champions | 101 | 101 |
| Official Set 19 champion art records | 94 | 94 |

The arena record `BaselineTest` is retained in the source JSON for traceability but hidden in the collection because its Riot ID duplicates `Default Arena`. All other arena and tactician identifiers are unique within their own catalogs.

Sources:
- Riot Games TFT Data Dragon documentation: https://developer.riotgames.com/docs/tft#static-data
- Arena data (en_US / ko_KR): https://ddragon.leagueoflegends.com/cdn/16.24.1/data/en_US/tft-arena.json and https://ddragon.leagueoflegends.com/cdn/16.24.1/data/ko_KR/tft-arena.json
- Tactician data (en_US / ko_KR): https://ddragon.leagueoflegends.com/cdn/16.24.1/data/en_US/tft-tactician.json and https://ddragon.leagueoflegends.com/cdn/16.24.1/data/ko_KR/tft-tactician.json
- Champion art data: https://ddragon.leagueoflegends.com/cdn/16.24.1/data/en_US/tft-champion.json
- Reproducible snapshot mirror: https://github.com/noxelisdev/TFT_DDragon/tree/7fa0ca2cc8b88f59c99a9af95244910e3197995f

## Catalog files

- `data/arenas.json`: all 140 arena entries, localized names, Riot IDs, image metadata, and model slots.
- `data/tacticians.json`: all 2,061 tactician entries, localized names, source tier, image metadata, and model slots.
- `data/cosmetics.js`: runtime bridge so catalog data is available in both hosted and `file://` builds.
- `assets/index.js`: verified champion icon and splash filenames. The internal 101 champion rows map to the 94 Riot art records; variants share their parent art when Riot does not publish a separate record.
- `js/collection.js`: searchable catalog view with detail panels and model-path copy.

## 3D model files supplied separately

Use **GLB** as the preferred self-contained format. Place model files under these exact paths:

| Content | File path |
|---|---|
| Arena | `assets/models/arenas/<arena-id>.glb` |
| Tactician | `assets/models/tacticians/<tactician-id>.glb` |
| Champion | `assets/models/champions/<champion-id>.glb` |

The IDs are shown in the collection detail panel. Arena IDs are stable slug IDs (for example, `default-arena`); tactician IDs are Riot numeric strings; champion IDs are the existing internal IDs (for example, `ahri`).

After adding or replacing models, run:

```bash
python3 tools/build_bundle.py
```

The script regenerates `assets/models/index.js` by scanning the three model folders. Models are **not** added to the install-time precache because they can be large; they are fetched and cached when first opened. The current repository has the model folders and manifest, but no actual GLB models yet. The collection reports availability and the exact path; an interactive 3D viewer will be connected once the model files are supplied and their scale/orientation are checked.

## Image handling

Riot Data Dragon thumbnails use the official groups `tft-arena`, `tft-tactician`, and `tft-champion`. Image URLs are derived from the version-pinned Riot image filename. The service worker caches these after first successful online access.

Existing simulator champion cards and the combat engine are not changed by the collection view.
