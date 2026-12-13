#!/usr/bin/env bash
# One-shot live refresh: fetch public sources → convert → rebuild bundle.
#   bash tools/refresh_all.sh      (then commit data/ + tools/sources/*live* and push → GitHub Pages redeploys)
set -euo pipefail
cd "$(dirname "$0")/.."
python3 tools/fetch_live_sources.py --ninja-details 30
VER=$(python3 -c "import json;print(json.load(open('tools/sources/tftninja_live_comps.json'))['version'])")
KIND=$(python3 -c "import json;d=json.load(open('tools/sources/blitz_live_set19.json'));print(d['patchInfo']['data'][0].get('patch_type','latest'))")
if [ "$KIND" = "pbe" ]; then
  python3 tools/update_from_blitz_pbe.py --src tools/sources/blitz_live_set19.json --prev data
else
  python3 tools/update_from_blitz_pbe.py --src tools/sources/blitz_live_set19.json --prev data --live "$VER"
fi
python3 tools/build_meta_comps.py
python3 tools/build_tier_decks.py
python3 tools/build_bundle.py
