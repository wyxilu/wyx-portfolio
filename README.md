# Yixuan Wang · Portfolio

The `main` branch contains the site source, its prepared `dist/` build, and the
original guestbook Worker and SQL migration. The `gh-pages` branch contains the
static public export. The public export displays a notice in the guestbook
until a shared backend is available. The original site uses the Worker and D1.

To rebuild the public export, run
`bash scripts/package-github-pages.sh /absolute/path/to/an/empty/directory`.

For public visitor submissions, deploy the guestbook Worker with a D1 database
and apply the SQL migration. Configure `NOTES_PUBLIC_ORIGIN=https://wyxilu.github.io`
on that Worker. Publish the static export with
`GUESTBOOK_API_ORIGIN=https://your-worker.example` in the packaging environment.
The checked-in Pages and CloudBase builds point to the existing shared API.
Set the backend allowlist to the exact frontend HTTPS origins, separated by
commas, when adding a new deployment domain. Keep moderation on the authenticated Worker host. The Pages frontend
only calls the visitor read and submit endpoints.
