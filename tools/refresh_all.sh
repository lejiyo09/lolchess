#!/usr/bin/env bash
# One-shot live refresh: fetch public sources → convert → rebuild bundle.
#   bash tools/refresh_all.sh      (then commit data/ + tools/sources/*live* and push → GitHub Pages redeploys)
set -euo pipefail
cd "$(dirname "$0")/.."
python3 tools/fetch_live_sources.py --ninja-details 200
# live patch label: tftflow patch-changes (e.g. 19.1d), else the tft.ninja version
VER=$(python3 -c "import json,os;f='tools/sources/live_patch.json';print((json.load(open(f)).get('patch') if os.path.exists(f) else None) or json.load(open('tools/sources/tftninja_live_comps.json'))['version'])")
KIND=$(python3 -c "import json;d=json.load(open('tools/sources/blitz_live_set19.json'));print(d['patchInfo']['data'][0].get('patch_type','latest'))")
if [ "$KIND" = "pbe" ]; then
  python3 tools/update_from_blitz_pbe.py --src tools/sources/blitz_live_set19.json --prev data
else
  python3 tools/update_from_blitz_pbe.py --src tools/sources/blitz_live_set19.json --prev data --live "$VER"
fi
python3 tools/apply_korean.py   # official ko_kr names/text (blitz.gg/ko) + encounters_ko.json
python3 tools/build_meta_comps.py
python3 tools/build_tier_decks.py
python3 tools/build_bundle.py
