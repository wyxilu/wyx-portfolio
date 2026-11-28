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

### CloudBase same-origin guestbook

If phones can open the frontend but cannot connect directly to the shared
guestbook host, deploy `cloudbase/guestbook` as a CloudBase Cloud Run service.
Its container listens on port 8080 and provides a health check at `/healthz`.
Route `/api/notes` on the existing frontend origin to that service, preserving
the URL path and query. The relay accepts visitor GET and POST requests and
shares the existing database through the upstream API.

Before switching the frontend, verify that the CloudBase runtime can reach
the upstream and that the existing frontend URL plus `/api/notes` returns JSON.
Then build the CloudBase static files with
`GUESTBOOK_API_ORIGIN=same-origin bash scripts/package-github-pages.sh /absolute/path/to/staging`
and deploy that directory on the existing frontend origin. The default export
continues to use the currently configured direct API. Admin actions stay on the
original authenticated host.
