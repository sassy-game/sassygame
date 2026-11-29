# Deploying SASSYGAME

The app (`app/`) runs on Vercel. The database is Postgres on Railway, e-mail goes through Resend, and media is stored in Cloudflare R2. Payments go through Montonio, with a built-in test checkout until Montonio is ready.

## Vercel

- **Project:** `sassygame`, region `fra1`, Node 22.x.
- **Root Directory:** `app`. The build runs `npm run vercel-build`, which applies the database migrations and then runs `next build`.
- **Domains:** `sassygame.diipsolutions.eu` is the staging domain (CNAME and TXT records in Cloudflare DNS). The production domain will be added at launch.
- **Cron:** `/api/cron/sweep` runs daily at 03:00 UTC (`app/vercel.json`) and deletes expired sign-ins, sessions and rate-limit rows.

### Environment variables

| Name | Where | Value |
|---|---|---|
| `DATABASE_URL` | Production, Preview | Railway Postgres **public** URL (`DATABASE_PUBLIC_URL`) + `?sslmode=require`. Secret. |
| `SITE_URL` | Production | `https://sassygame.diipsolutions.eu` (the launch domain later). |
| `ADMIN_EMAILS` | Production, Preview | Comma-separated addresses that may open `/admin`. |
| `MAIL_FROM` | Production, Preview | `SASSYGAME <hello@sassygame.diipsolutions.eu>` |
| `RESEND_API_KEY` | Production, Preview | Resend → API keys → "Sending access" for the domain. Secret. |
| `PAYMENT_PROVIDER` | Production, Preview | `mock` until Montonio is live, then `montonio`. A production build refuses `mock` unless `SITE_GATE` is set. |
| `MONTONIO_ENV`, `MONTONIO_ACCESS_KEY`, `MONTONIO_SECRET_KEY` | Production | From the Montonio partner system. Keys are secrets. |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Production, Preview | R2 bucket `sassygame-media` and an API token scoped to it. Keys are secrets. |
| `SITE_GATE` | Production, Preview | Staging passphrase. Remove at launch. Secret. |
| `CRON_SECRET` | Production | A long random string. Vercel sends it to the cron route. Secret. |
| `SITE_INDEX` | Production | Set to `1` at launch so search engines may index the site. |

Mark secrets as **Sensitive** in Vercel. After changing a variable, redeploy.

To create `SITE_GATE` and `CRON_SECRET` without typing a value, run these from the repository root with the Vercel CLI linked to the project:

```powershell
$p = -join ((48..57)+(97..122) | Get-Random -Count 16 | ForEach-Object {[char]$_}); vercel env add SITE_GATE --environment production,preview --value $p --sensitive --yes; "Staging passphrase: $p"
```

```powershell
$c = -join ((48..57)+(65..90)+(97..122) | Get-Random -Count 40 | ForEach-Object {[char]$_}); vercel env add CRON_SECRET --environment production --value $c --sensitive --yes
```

## Database (Railway)

1. In the Postgres service, open **Variables** and copy `DATABASE_PUBLIC_URL` (host `…proxy.rlwy.net`). Not `DATABASE_URL`: that one points at Railway's private network (`postgres.railway.internal`), which Vercel cannot reach, and the build stops with a message saying so. If there is no public URL, turn on **Settings → Networking → Public networking (TCP proxy)** first.
2. Add `?sslmode=require` to the end and save it as `DATABASE_URL` in Vercel.
3. The next deploy applies the migrations by itself.
4. To load the demo content once, run this locally with the same URL:

   ```powershell
   cd app; $env:DATABASE_URL="<url>"; npm run db:seed; Remove-Item Env:DATABASE_URL
   ```

## Media (Cloudflare R2)

1. In R2, create the bucket `sassygame-media`. Location: *Automatic*, or the location hint *Western Europe*. Do **not** set a jurisdiction (EU): the app talks to the default endpoint `https://<account id>.r2.cloudflarestorage.com`, which does not serve jurisdiction buckets. The bucket stays private; the app serves the files itself under `/media/…`.
2. R2 → **Manage API tokens** → **Create API token**: permission *Object Read & Write*, applied to `sassygame-media` only. Copy the **Access Key ID** and **Secret Access Key** (the secret is shown once).
3. Add `R2_ACCOUNT_ID` (on the R2 overview page), `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` (Sensitive) and `R2_BUCKET=sassygame-media` for Production and Preview, then redeploy.

## Git deploys

- The CLI can deploy from the repository root: `vercel deploy --prod`.
- For deploys on every push, connect the Vercel project to the GitHub repository: Vercel → Project → Settings → Git. This installs the Vercel GitHub app on the organization.

## Launch checklist

- [ ] Production domain added in Vercel and DNS. `SITE_URL` updated.
- [ ] Resend domain for the production domain verified. `MAIL_FROM` updated.
- [ ] Montonio live keys in place, `PAYMENT_PROVIDER=montonio`, and one real test purchase refunded.
- [ ] Terms, privacy and refund pages replaced with reviewed texts (admin → Lehed).
- [ ] Demo packs archived. Real content published.
- [ ] `SITE_GATE` removed, `SITE_INDEX=1`.
- [ ] Repository made private.
