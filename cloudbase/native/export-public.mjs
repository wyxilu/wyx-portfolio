const base = new URL(process.argv[2] ?? 'https://wang-yixuan-portfolio.noblelemur128.chatgpt.site');
const notes = new Map();
let offset = 0;
while (offset !== null) {
  const url = new URL('/api/notes',base);
  url.searchParams.set('offset',offset);
  const response = await fetch(url,{signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw new Error(`Export failed with HTTP ${response.status}`);
  const page = await response.json();
  if (!Array.isArray(page.notes) || !(page.next === null || Number.isInteger(page.next) && page.next > offset)) {
    throw new Error('Invalid guestbook page');
  }
  for (const note of page.notes) {
    if (note.status === 'published') notes.set(note.id,note);
  }
  offset = page.next;
}
process.stdout.write(JSON.stringify({GUESTBOOK_SEED_JSON:JSON.stringify([...notes.values()])},null,2)+'\n');
process.stderr.write(`Exported ${notes.size} public notes.\n`);
