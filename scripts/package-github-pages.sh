#!/usr/bin/env bash
set -euo pipefail
destination=${1:?Provide an empty staging directory}
cd "$(dirname "$0")/.."
mkdir -p "$destination"
test -z "$(ls -A "$destination")"
tar -C dist --exclude=./server -cf - . | tar -x -C "$destination"
touch "$destination/.nojekyll"
python3 - "$destination" <<'PY'
from pathlib import Path
import sys

root = Path(sys.argv[1])
path = root / 'guestbook.js'
source = path.read_text()
source = source.replace("let loadingNotes;", "const sharedGuestbookUnavailable = '公开预览暂未连接共享留言服务。';\nlet loadingNotes;")
start = source.index('let loadingNotes;')
end = source.index("more.addEventListener", start)
source = source[:start] + """async function loadNotes() {
  empty.textContent = sharedGuestbookUnavailable;
  more.hidden = true;
}
""" + source[end:]
source = source.replace("request('/api/notes/admin',{signal:AbortSignal.timeout(10000)}).then(() => {adminLink.hidden=false;}).catch(()=>{});\n", "")
source = source.replace("submit.disabled = busy || !message.trim();", "submit.disabled = true;")
source = source.replace("if (mode === 'write') updateDraft();", "if (mode === 'write') {\n    updateDraft();\n    error.textContent = sharedGuestbookUnavailable;\n  }")
start = source.index("form.addEventListener('submit',")
end = source.index('let adminNext',start)
source = source[:start] + "form.addEventListener('submit',event => event.preventDefault());\n\n" + source[end:]
path.write_text(source)
PY
