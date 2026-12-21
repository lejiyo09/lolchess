# TFT Set 19.2 Cosmetic and Model Catalogs

The collection keeps cosmetic metadata separate from the combat simulator. Its catalog inventory is built from Riot Data Dragon **16.24.1**, with English and Korean names joined by Riot IDs.

## Verified catalog inventory

| Catalog | Entries | Displayed |
|---|---:|---:|
| Arenas | 140 | 139 |
| Tacticians (Little Legends / Chibis) | 2,061 | 2,061 |
| Internal Set 19 champions | 101 | 101 |
| Official Set 19 champion art records | 94 | 94 |

The arena record `BaselineTest` is retained in source data but hidden because its Riot ID duplicates `Default Arena`.

## 3D models: Khada embed

The collection uses **Khada / ModelViewer.lol** as an external 3D viewer source:

- TFT model catalog: https://modelviewer.lol/tft
- Embed documentation and usage conditions: https://modelviewer.lol/embed-a-model
- Search endpoint: `https://modelviewer.lol/api/search?query=<name>`
- Embed endpoint: `https://modelviewer.lol/embed?id=<id>&group=<group>`

The TFT page currently lists **152 tacticians, 974 models and 1,102 extra models**. This is a searchable model inventory, not a guarantee that every one of the simulator's 2,061 tactician records or all arena boards has a corresponding 3D model. Khada does not show a dedicated arena-board category on the TFT index page, so arena coverage must be checked item by item.

### Usage restrictions

Khada's embed documentation says the models belong to Riot Games and must not be sold or used outside the Khada embed. The free embed may be used on external websites, but its watermark and Khada bar must remain visible. The provider may change or stop the embed at any time.

Accordingly, the simulator:
1. Searches by the selected item's name only after the user presses the search button.
2. Shows possible matches so the user can choose the correct model.
3. Loads only the selected model in one iframe, using Khada's `/embed` URL.
4. Does not download, mirror, or commit Khada's GLB model files to this repository.
5. Keeps Khada's watermark and bottom bar visible.

If the search API is unavailable, the detail panel links to the TFT model index so the user can search there manually. A missing search result is not proof that the model does not exist; it may use a different name or alias.

## Catalog files

- `data/arenas.json`: 140 arena entries, localized names, Riot IDs and official Data Dragon image metadata.
- `data/tacticians.json`: 2,061 tactician entries, localized names, source tier and official image metadata.
- `data/cosmetics.js`: runtime bridge for optional catalog data.
- `assets/index.js`: verified champion icon and splash filenames.
- `js/collection.js`: searchable catalog and on-demand Khada model search / embed.

## Official image sources

- Riot Games TFT Data Dragon documentation: https://developer.riotgames.com/docs/tft#static-data
- Arena data (en_US / ko_KR): https://ddragon.leagueoflegends.com/cdn/16.24.1/data/en_US/tft-arena.json and https://ddragon.leagueoflegends.com/cdn/16.24.1/data/ko_KR/tft-arena.json
- Tactician data (en_US / ko_KR): https://ddragon.leagueoflegends.com/cdn/16.24.1/data/en_US/tft-tactician.json and https://ddragon.leagueoflegends.com/cdn/16.24.1/data/ko_KR/tft-tactician.json
- Champion art data: https://ddragon.leagueoflegends.com/cdn/16.24.1/data/en_US/tft-champion.json
- Reproducible snapshot mirror: https://github.com/noxelisdev/TFT_DDragon/tree/7fa0ca2cc8b88f59c99a9af95244910e3197995f

Existing simulator champion cards and the combat engine are not changed by the collection view.
