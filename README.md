# Yixuan Wang · Portfolio

The `main` branch contains the site source, its prepared `dist/` build, and the
original guestbook Worker and SQL migration. The `gh-pages` branch contains the
static public export. The public export displays a notice in the guestbook
until a shared backend is available. The original site uses the Worker and D1.

To rebuild the public export, run
`bash scripts/package-github-pages.sh /absolute/path/to/an/empty/directory`.
