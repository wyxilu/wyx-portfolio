#!/usr/bin/env bash
set -euo pipefail
destination=${1:?Provide an empty staging directory}
cd "$(dirname "$0")/.."
mkdir -p "$destination"
test -z "$(ls -A "$destination")"
tar -C dist --exclude=./server -cf - . | tar -x -C "$destination"
touch "$destination/.nojekyll"
python3 - "$destination" <<'PY'
from html import escape
from pathlib import Path
from urllib.parse import urlsplit
import os
import sys

origin = os.environ.get('GUESTBOOK_API_ORIGIN')
if origin is None:
    raise SystemExit(0)
origin = origin.rstrip('/')
if origin:
    url = urlsplit(origin)
    if (
        url.scheme != 'https' or not url.hostname or url.username is not None
        or url.password is not None or url.path or url.query or url.fragment
    ):
        raise SystemExit('GUESTBOOK_API_ORIGIN must be an HTTPS origin without a path.')

path = Path(sys.argv[1]) / 'index.html'
source = path.read_text()
metadata = f'<meta name="guestbook-api" content="{escape(origin, quote=True)}">'
source = "\n".join(line for line in source.splitlines() if not line.strip().startswith('<meta name="guestbook-api"')) + "\n"
path.write_text(source.replace('</head>', f'  {metadata}\n</head>', 1))
PY
