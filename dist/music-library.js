// Load the current library on demand. Audio remains unloaded until a track is selected.
export async function loadAlbums() {
  const result = await fetch('assets/music/imported/library.json', {
    cache: 'no-cache',
    signal: AbortSignal.timeout(10000)
  });
  if (!result.ok) throw new Error('Music library request failed');
  const {albums} = await result.json();
  const available = Array.isArray(albums) ? albums.filter(album => album.tracks?.length) : [];
  if (!available.length) throw new Error('Music library is empty');
  return available;
}

// Headphone clips are registered to the workspace image. workingIdle uses its existing local mask.
export const characterClips = {
  drinking: 'assets/drinking.mp4',
  drinkingWithHeadphones: 'assets/drinking-headphones.mp4',
  workingIdle: 'assets/typing-working.mp4',
  headphonesOn: 'assets/headphones-on.mp4?v=5',
  workingWithHeadphones: 'assets/working-headphones.mp4?v=2',
  headphonesOff: 'assets/headphones-off-optimized.mp4?v=2'
};
