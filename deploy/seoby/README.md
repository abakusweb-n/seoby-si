# seoby.si Docker pilot on Plesk

The pilot now uses [Cloudflare Workers](cloudflare/README.md). This Docker runbook
is retained as an alternative; no application deployment to VPS8 has been made.

The `seoby` branch contains our deployment additions. `main` stays aligned with
upstream. The initial app is unchanged OpenSEO v0.1.34, source commit
`67c22388ece0ed8a7cdc0ea99120875263459a53`. The image is pinned by digest in
`.env.example`; using a fork checkout alone does not change the published image.

This is an invite-only pilot, not the finished commercial SaaS. Standalone
configuration currently accepts `password` and `local_noauth` only. Public signup,
platform superadmin, billing, and publishing adapters require later development.
Use `AUTH_MODE=password` for this deployment.

## 1. Inspect the host

Run as the server operator, before installing packages or exposing a domain:

```bash
git clone --branch seoby --single-branch https://github.com/abakusweb-n/seoby-si.git /opt/seoby-si
cd /opt/seoby-si
bash deploy/seoby/preflight.sh
```

Do not overwrite an existing checkout at that path. The check is read-only and
does not print credentials. Review its findings: upstream asks for at least 4 GiB
available to Docker, with a 4096-byte kernel page size. Allow additional capacity
for the existing Plesk websites. Install Docker Engine/Compose from the official
distribution instructions only after checking current packages and networking.
The upstream backup helper also needs a current Node.js runtime on the host.

## 2. Prepare private configuration

From `/opt/seoby-si`, copy the template only on a new installation:

```bash
umask 077
test ! -e deploy/standalone/.env && cp deploy/seoby/.env.example deploy/standalone/.env
chmod 600 deploy/standalone/.env
nano deploy/standalone/.env
```

Generate a unique storage secret with `openssl rand -hex 32` on the server and
put it in `STORAGE_SECRET_KEY`. Keep the secret and the populated `.env` private.
Leave provider credentials empty until they are available; basic startup does
not require a paid lookup. `DATAFORSEO_API_KEY` is base64 of the provider's API
login and password, not the website login or a bearer token. Follow
[the upstream credential guide](../../docs/DATAFORSEO_API_KEY.md).

The template chooses `app.seoby.si`, project name `seoby`, and loopback port
`3001`. Confirm the port is free; if changed, use the same port in Plesk. Keep the
Compose project name stable because it identifies persistent Docker volumes.

## 3. Start privately and claim the admin account

Do not enable the public reverse proxy before the administrator exists. Every
Compose command below runs inside `deploy/standalone`, so Compose loads the
correct `compose.yaml` and `.env`. In a fresh shell, unset inherited Compose
overrides first:

```bash
cd /opt/seoby-si/deploy/standalone
unset COMPOSE_FILE COMPOSE_PROJECT_NAME COMPOSE_ENV_FILES
docker compose config --quiet
docker compose pull
docker compose up -d
docker compose logs --tail 60 init
curl --fail --max-time 15 http://127.0.0.1:3001/api/health
```

Wait for `OpenSEO initialized and ready.` and a successful health response. An
exited `init` container with code 0 is expected. The only host port is
`127.0.0.1:3001`; no Docker service should take host ports 80 or 443.

Create the first account from Bash on the server. Password entry is hidden and
sent through stdin, not a command-line argument. Do not paste it into chat:

```bash
read -rp 'Admin email: ' seoby_admin_email
read -rs -p 'Admin password: ' seoby_admin_password
printf '\n'
printf '%s\n' "$seoby_admin_password" | docker compose exec -T runtime node /opt/standalone/admin.mjs create-user "$seoby_admin_email" 'Administrator'
unset seoby_admin_password seoby_admin_email
```

Proceed only after the command reports success. The first account closes public
registration. Invite other users through Team settings after login.

## 4. Connect Plesk HTTPS

Create a separate Plesk site/subdomain for `app.seoby.si` and obtain its TLS
certificate. Inspect that subdomain's generated nginx configuration before
adding a proxy, so a second `location /` is not accidentally introduced.

Required behavior:

- Proxy this subdomain to `http://127.0.0.1:3001` (or the chosen port).
- Preserve the public Host, pass HTTPS forwarding information, use HTTP/1.1,
  and forward WebSocket upgrades for the assistant.
- Support streamed responses without proxy buffering and suitable read timeouts.
- Change PHP/proxy settings on this subdomain only; leave other sites alone.
- Keep the storage, runtime and crawl gateway private.

Use Plesk-managed configuration, not hand edits to generated nginx files.
After publishing the route, verify HTTPS, login/logout, refresh, project creation,
and the assistant connection if an AI provider is enabled. Confirm that visiting
the registration page cannot create an unsolicited second account.

## 5. Connect SEO data

Credentials stay in `deploy/standalone/.env`. Apply changes from that directory:

```bash
docker compose up -d --force-recreate init web crawl-gateway
```

For the operator's Google OAuth app, register these exact callbacks:

- `https://app.seoby.si/api/gsc/oauth/callback`
- `https://app.seoby.si/api/ga4/oauth/callback`

See [Google setup](../../docs/SELF_HOSTING_GOOGLE_SEARCH_CONSOLE.md).
Set a provider spending limit before the first paid query. Start with one small
audit and keyword lookup; expand only after their costs and results are verified.

## 6. Backups, updates and migration

Run the upstream backup helper from the Compose directory. It briefly stops the
stack and archives storage plus the configuration volume, including generated
secrets. It does not copy `.env`; save that separately in the same private backup.

```bash
cd /opt/seoby-si/deploy/standalone
unset COMPOSE_FILE COMPOSE_PROJECT_NAME COMPOSE_ENV_FILES
umask 077
mkdir -p /var/backups/seoby
seoby_backup="/var/backups/seoby/$(date -u +%Y%m%dT%H%M%SZ)"
node ../../scripts/celld/backup.mjs backup "$seoby_backup"
install -m 600 .env "$seoby_backup/deployment.env"
git rev-parse HEAD > "$seoby_backup/source-commit.txt"
```

Copy backups to protected off-server storage and test a restore before relying on
them. Restoring onto another VPS requires the matching image, storage credentials,
and `.env`; use the same public origin to minimize integration changes. A move to
Cloudflare is a separate migration, not simply a Docker volume copy.

For updates: make and verify a backup, merge an approved upstream release into
our branch in staging, update the image pin, then pull and restart:

```bash
docker compose pull
docker compose stop web crawl-gateway runtime
docker compose up -d
docker compose logs --tail 60 init
curl --fail --max-time 15 http://127.0.0.1:3001/api/health
```

Migrations run during initialization. Rolling back an image does not undo database
migrations: restore the matching backup into a stopped, empty deployment using
the [upstream restore procedure](../../docs/SELF_HOSTING_DOCKER.md#backup-and-restore).
Never use `docker compose down -v` for a routine update.

Our application changes will require our own built image. The upstream publishing
workflow is restricted to `every-app/open-seo`, so it does not publish the fork
automatically. Build our images in CI, verify them, then replace `OPENSEO_IMAGE`
with our immutable image reference. Avoid compilation on a busy shared VPS.

## Pilot acceptance

- HTTPS and private Docker port work; first admin exists before public routing.
- Restart preserves the account and projects; a backup restore has been tested.
- Separate project access is verified before inviting a client.
- Each connected site has a baseline audit and verified Search Console access.
- Provider cost is recorded; schedules and spending limits are deliberate.
- Deployment status is recorded as tested only after these checks run on the VPS.
