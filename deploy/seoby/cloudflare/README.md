# seoby.si on Cloudflare Workers

This is the selected hosting path for the initial pilot. Use the `seoby` branch
of `abakusweb-n/seoby-si`. The existing Docker guide remains an alternative;
neither VPS8 nor the shop server needs to run this application.

The first deployment uses the upstream password/invitation mode. It does not yet
provide our public SaaS signup, billing or platform superadmin.

## 1. Prepare the Cloudflare account and domain

In https://dash.cloudflare.com, select the account that will own the product.

1. Open Domains, choose **Onboard a domain**, and enter `seoby.si`.
2. Choose the **Free** domain plan. Workers Paid is a separate subscription.
3. Import and compare existing DNS records with the current DNS provider. Keep
   web records and all mail/verification records, including MX, SPF, DKIM and
   DMARC. Automatic discovery can miss records. Mail host records stay DNS only.
4. If DNSSEC is already enabled, follow Cloudflare's nameserver migration
   procedure: remove the old delegation's DNSSEC/DS configuration before changing
   nameservers, then enable Cloudflare DNSSEC after activation.
5. At the current registrar, replace the domain's nameservers with the exact two
   shown by Cloudflare. This changes DNS hosting, not the domain registrar.
6. Wait for the domain status to become **Active**. Check the existing website
   and mail records before proceeding.

Do not create a placeholder A record for `app.seoby.si`. The deployment creates
that hostname and its certificate through `CUSTOM_DOMAIN` once the zone is ready.

Account prerequisites (same Cloudflare account):

- Open **Workers & Pages**, and configure an available `workers.dev` subdomain
  if prompted. This is an account-level prerequisite even with a custom domain.
- Activate **Workers Paid**. It starts at USD 5 per month plus applicable usage;
  do not buy a domain Pro/Business plan for this purpose.
- Open **Storage & databases > R2 > Overview** and complete R2 activation. This
  needs a payment method and has included usage plus metered charges.
- Review billing notifications. Limits and alerts can cover different products;
  an alert is not a hard cap on the invoice.

Do not manually create the app Worker, database or bucket, and do not import
this repository as a generic Pages project. Alchemy creates the required resources.

## 2. Prepare a local Windows computer

The commands below are for **PowerShell on the developer's computer**, not VPS8.
Install Git for Windows and Node.js 24 LTS from their official download pages if
not already present. Upstream's minimum Node version is 22.6.

```powershell
git --version
node --version
npm.cmd install --global pnpm@10.30.1
git clone --branch seoby --single-branch https://github.com/abakusweb-n/seoby-si.git
cd seoby-si
pnpm.cmd config set --location=project --json shellEmulator true
pnpm.cmd install --frozen-lockfile
```

Use a new folder for the clone; if the local checkout already exists, inspect it
instead of overwriting it. `shellEmulator` changes the local project configuration
so the upstream Unix-style package scripts can run on Windows. Keep that local
change in mind before future pulls. The pinned pnpm version matches package.json.

## 3. Authenticate and configure

```powershell
pnpm.cmd alchemy login deploy/alchemy/alchemy.run.ts
pnpm.cmd alchemy cloudflare bootstrap
```

Complete browser OAuth in the chosen Cloudflare account. The default scopes are
sufficient for password mode. Bootstrap creates Alchemy's state-store Worker;
its persistent deployment state is needed for later updates.

Create the private configuration once:

```powershell
if (Test-Path .env.selfhost) { throw '.env.selfhost already exists; edit it instead.' }
Copy-Item deploy/seoby/cloudflare/.env.example .env.selfhost
notepad .env.selfhost
```

Set `DATAFORSEO_API_KEY` or `TREG_API_TOKEN`. This is required by the current
Cloudflare deployment preflight, even before a first paid lookup. For DataForSEO,
use the API Access Base64 credential containing the email and API password; see
[the provider guide](../../../docs/DATAFORSEO_API_KEY.md). Account creation and
funding are separate provider steps. Never put these credentials in Git or chat.

Generate the operator secret locally, then paste it into
`OPENSEO_OPERATOR_SECRET` in the private file:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Once the zone is Active, uncomment `CUSTOM_DOMAIN=app.seoby.si`. Prefer that final
hostname for the first deployment. Without it, the deployment prints a workers.dev
URL; changing the hostname later signs users out and requires MCP reconnection.
Do not set `BETTER_AUTH_URL` manually; deployment derives it.

Google and OpenRouter credentials can wait until the app is running.

## 4. Deploy and claim the first account

```powershell
pnpm.cmd deploy:selfhost --yes
```

The deployment builds and publishes the application and audit Workers, provisions
D1/KV/R2 and workflow bindings, applies migrations, and generates the session
secret. Workers Paid is detected by the deployment; it is not an env flag.

When deployment succeeds, immediately open its printed URL and create the first
administrator account, before sharing the URL. The first visitor can claim the
installation; later users join by invitation. Setting the operator secret does
not itself close this initial signup window.

Check `/api/health`, login/logout, project creation and access, then run one small
audit. Connect Search Console/GA4 using our own Google OAuth app and the exact
callbacks documented in [Google setup](../../../docs/SELF_HOSTING_GOOGLE_SEARCH_CONSOLE.md).
Enable paid provider checks and schedules only after reviewing their costs.

Use `deploy:selfhost` for this pilot. `deploy:prod` targets upstream production;
plain `deploy` is a different deployment path. Do not use either here.

## Updates and operations

Keep the private `.env.selfhost`, Cloudflare account access, and Alchemy state.
Before each release, preserve the current deployment and appropriate data backups;
test database migrations and a recovery procedure. Do not treat a previous Worker
version alone as a complete database rollback.

Merge reviewed upstream changes into our branch, install from the lockfile, then
redeploy with the same account, stage and custom domain. No automatic upstream
updates are enabled by this guide.

Further instructions: [Cloudflare deployment](../../../docs/SELF_HOSTING_CLOUDFLARE.md)
and [account operations](../../../docs/SELF_HOSTING_CLOUDFLARE_OPERATIONS.md).

References checked for this guide:

- https://developers.cloudflare.com/fundamentals/manage-domains/add-site/
- https://developers.cloudflare.com/r2/get-started/
- https://developers.cloudflare.com/workers/platform/pricing/
- https://developers.cloudflare.com/workers/configuration/routing/workers-dev/
- https://pnpm.io/10.x/cli/run

This guide has been checked against the repository source. A Cloudflare deployment
and native Windows execution have not yet been performed for this installation.
