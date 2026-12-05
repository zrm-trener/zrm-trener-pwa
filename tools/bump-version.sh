#!/usr/bin/env bash
# Podbija wersję aplikacji i cache SW. Użycie: tools/bump-version.sh 0.2.1
set -euo pipefail
cd "$(dirname "$0")/.."
NEW="${1:?Podaj wersję, np. 0.2.1}"
BUILD=$(( $(grep -oP 'APP_BUILD = "\K\d+' js/config.js) + 1 ))
sed -i -E "s/APP_VERSION = \"[^\"]+\"/APP_VERSION = \"$NEW\"/; s/APP_BUILD = \"[0-9]+\"/APP_BUILD = \"$BUILD\"/" js/config.js
sed -i -E "s/const CACHE_VERSION = \"[^\"]+\"/const CACHE_VERSION = \"zrm-trener-$NEW-$BUILD\"/" sw.js
echo "Wersja $NEW (build $BUILD)"
python3 "$(dirname "$0")/stamp-urls.py"
