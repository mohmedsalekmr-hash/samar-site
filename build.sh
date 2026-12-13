#!/usr/bin/env bash
# بناء نسخة Cloudflare Pages: ننسخ ملفات الموقع العامة فقط إلى dist
# (لا ننشر كود الخادم supabase/ ولا ملفات الإعداد)
set -euo pipefail
rm -rf dist && mkdir dist
cp -r index.html admin.html favicon.png og.jpg img m3d sfx yusr dist/
cp _headers _redirects dist/
echo "built: $(find dist -type f | wc -l) files"
