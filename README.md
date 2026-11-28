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

### CloudBase standalone guestbook

Use this when the CloudBase runtime cannot reach the original guestbook API.
Deploy from the repository root with `Dockerfile.cloudbase`, service port
`8080` and a single instance. The container serves the portfolio and its
write/read API under one hostname.

- Mount a persistent filesystem at `/data` that supports SQLite file locking.
  Use a filesystem volume, as opposed to an object storage mount. Keep only
  one instance writing to this database, including during rollouts.
- Set `GUESTBOOK_FRONTEND_ORIGIN` to the exact final HTTPS website origin and
  `GUESTBOOK_ADMIN_PASSWORD` to a unique password of at least 16 characters.
  Set it in CloudBase, outside the repository. The admin login username is
  `owner`.
- Run `node cloudbase/native/export-public.mjs > guestbook-seed.json` from a
  network that can reach the old API. Paste the seed entry into CloudBase's
  JSON environment settings alongside the two entries above. The export
  includes published notes only. Keep it outside Git. Reusing the same seed
  is safe across restarts. Remove the seed environment setting after the
  import is verified.
- Test HTTPS `/healthz`, `/api/notes`, a new visitor note and owner deletion
  before switching the public website. Feed both forms into one datastore by
  pointing traffic to the new site at cutover. The old database is retained
  separately. The existing static hostname needs a domain mapping or a switch
  to the cloud service hostname to serve the new application.

### CloudBase private bucket mode

Set `GUESTBOOK_STORAGE_ORIGIN` to the PG Storage HTTPS API origin
(`https://<envId>.api.tcloudbasegateway.com` per the CloudBase PG Storage OpenAPI
specification), `GUESTBOOK_STORAGE_BUCKET` to `wyxportfolio-guestbook`, and
`GUESTBOOK_STORAGE_SERVICE_KEY` to the CloudBase `service_role` API Key in the
container environment only. Use the logical private bucket name, as opposed
to the underlying COS bucket name. Keep normal visitors out of bucket policies.
Storage mode uses the existing `Dockerfile.cloudbase` from repository root
and does not need a mounted volume or VPC. Set the same frontend origin, owner
password, and optional seed as in the standalone instructions. Verify the
service can authenticate to storage before cutting over the public site.
