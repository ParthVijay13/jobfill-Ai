#!/usr/bin/env bash
# Builds dist/job-autofill-<version>.zip for Chrome Web Store upload.
# Refuses to build if anything personal would ship.
set -euo pipefail
cd "$(dirname "$0")"

VERSION=$(grep -o '"version"[^,]*' manifest.json | grep -o '[0-9][0-9.]*')
OUT="dist/job-autofill-${VERSION}.zip"

# --- safety gates: never ship personal data ---
if [ ! -f src/secrets.js ]; then
  echo "FAIL: src/secrets.js is missing. background.js imports it statically; the build would be broken." >&2
  exit 1
fi
if grep -qE "GROQ_API_KEY\s*=\s*['\"].+['\"]" src/secrets.js; then
  echo "FAIL: src/secrets.js contains an API key. Publishing it would give every installer your key." >&2
  echo "      Blank it out before packaging: export const GROQ_API_KEY = '';" >&2
  exit 1
fi
if [ -f resume.pdf ]; then
  echo "FAIL: resume.pdf is in the folder. That is your personal resume and it must not be published." >&2
  exit 1
fi
if grep -qE "SEED\s*=\s*\{\s*[a-zA-Z]" src/seed.js; then
  echo "FAIL: src/seed.js has a non-empty SEED. Those values would become every installer's defaults." >&2
  exit 1
fi

rm -rf dist/pkg "$OUT"
mkdir -p dist/pkg/src/vendor/pdfjs dist/pkg/icons

cp manifest.json dist/pkg/
cp icons/16.png icons/48.png icons/128.png dist/pkg/icons/
cp src/background.js src/filler.js src/llm.js src/options.js src/popup.js \
   src/seed.js src/secrets.js src/options.html src/popup.html src/ui.css \
   src/profile-schema.js src/pdf-extract.js src/shortcut.js src/report.js dist/pkg/src/
cp src/vendor/pdfjs/pdf.min.mjs src/vendor/pdfjs/pdf.worker.min.mjs src/vendor/pdfjs/LICENSE dist/pkg/src/vendor/pdfjs/

# The packaged-resume fallback cannot work for store installs (users can't add files
# to an installed extension), and exposing a resume.pdf to <all_urls> reads badly in
# review. Strip the web_accessible_resources block from the store build only.
python3 - <<'ENDOFPY'
import json
m = json.load(open('dist/pkg/manifest.json'))
m.pop('web_accessible_resources', None)
json.dump(m, open('dist/pkg/manifest.json','w'), indent=2)
ENDOFPY

find dist/pkg -name '.DS_Store' -delete
(cd dist/pkg && zip -qr "../job-autofill-${VERSION}.zip" .)
rm -rf dist/pkg

echo "Built $OUT"
unzip -l "$OUT"
