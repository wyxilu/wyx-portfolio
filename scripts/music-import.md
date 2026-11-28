# Music library import

Use Python 3, FFmpeg, and FFprobe. Run from the project directory.

```sh
python scripts/import-music.py --output /path/to/preview/assets/music/imported \
  --alias '张悬=安溥' /path/to/music/*.zip
```

The importer also accepts unpacked folders, loose audio, and named cover files. Run it again against the same output to append tracks. Its manifest retains existing tracks and alias mappings. ZIP volume suffixes collapse into the same collection; named album subfolders or covers matching album tags can separate releases. The importer checks decoded PCM for duplicates. Lossy encodes or different mixes may produce different fingerprints.

Preview by serving the generated directory at `/assets/music/imported/`. The site loads the manifest on first opening the record browser, and requests audio only when selected. A missing or empty manifest shows a retry notice. The source preview serves the current library from `assets/music/imported/`. Sync that directory to `dist/assets/music/imported/` for deployment. Keep imported tracks and covers out of public releases unless their web playback and display rights have been confirmed.
