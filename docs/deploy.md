# Deploying SASSYGAME

The app (`app/`) runs on Vercel. The database is Postgres on Railway, e-mail goes through Resend, and media is stored in Cloudflare R2. Payments go through Montonio, with a built-in test checkout until Montonio is ready.

## Vercel

- **Project:** `sassygame`, region `fra1`, Node 22.x.
- **Root Directory:** `app`. The build runs `npm run vercel-build`, which applies the database migrations and then runs `next build`.
- **Domains:** `sassygame.diipsolutions.eu` is the staging domain (CNAME and TXT records in Cloudflare DNS). The production domain will be added at launch.
- **Cron:** `/api/cron/sweep` runs daily at 03:00 UTC (`app/vercel.json`) and deletes expired sign-ins, sessions, rate-limit rows, old rows of the letter log, gift cards and presents nobody paid for within 14 days, and reminder codes that ended 90 days ago. `/api/cron/mail/morning` runs daily between 06:00 and 07:00 UTC and sends the purchase letters that did not go out when the money came, the gift cards and presents whose day it is, and then the owner's own letters that are on their way. `/api/cron/mail/evening` runs daily between 16:00 and 17:00 UTC (18:00 to 20:00 in Tallinn) and sends the reminders of unfinished purchases. The Hobby plan allows each cron once a day.

### Environment variables

| Name | Where | Value |
|---|---|---|
| `DATABASE_URL` | Production, Preview | Railway Postgres **public** URL (`DATABASE_PUBLIC_URL`) + `?sslmode=require`. Secret. |
| `SITE_URL` | Production | `https://sassygame.diipsolutions.eu` (the launch domain later). |
| `ADMIN_EMAILS` | Production, Preview | Comma-separated addresses that may open `/admin`. |
| `MAIL_FROM` | Production, Preview | `SASSYGAME <hello@sassygame.diipsolutions.eu>` |
| `RESEND_API_KEY` | Production, Preview | Resend → API keys → "Sending access" for the domain. Secret. |
| `MAIL_DAILY_CAP` | Optional | Letters a day the Resend plan allows, a little under it. Unset = 90 (Resend Free sends 100). Offers stop 30 before it (the owner's own letters 9 earlier still, so the evening's reminders have room) and sign-in letters 9 before it, so that neither a campaign nor a flood of sign-in requests uses up the purchase letters' share. A purchase letter over the limit goes out the next morning. |
| `PAYMENT_PROVIDER` | Production, Preview | `mock` until Montonio is live, then `montonio`. A production build refuses `mock` unless `SITE_GATE` is set. |
| `MONTONIO_ENV`, `MONTONIO_ACCESS_KEY`, `MONTONIO_SECRET_KEY` | Production | From the Montonio partner system. Keys are secrets. `MONTONIO_ENV=sandbox` takes the test store's keys, `live` the real store's; the two cannot be mixed. A test card for the sandbox is in Montonio's help centre; its bank page pays at once when a bank is picked. |
| `MONTONIO_REFERENCE_PREFIX` | Optional | What order numbers start with (`SG-`). A computer that uses the same test store needs its own, for example `SGL-`. On `localhost` Montonio cannot reach the site, so there the payer's return settles the order. |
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

## Letters

- The look is `app/src/server/mails/layout.ts`; the words are `app/src/domain/mails.ts`, changed by the owner in the admin (Kirjad).
- Pictures and fonts of the letters are in `app/public/mail` and load without the staging passphrase, as do the packs' uploaded covers (`/media/covers/`): a mail program has no passphrase. After changing a photo in `app/public/photos`, run `node scripts/mail-pictures.mjs` in `app/`.
- Every purchase letter goes out once: `mail_log` has a row per order. No address and no text is kept there.
- The owner's own letters (Kirjad, "Sinu kirjutatud") go to everyone who asked for offers before she pressed "Saada", each person once, those who asked first going first: 51 a day on the free plan. The first ones go right after the button, the rest with the next mornings' runs. Whether the person still wants offers is asked again before each letter. With more than some 2000 readers, `sendCampaigns` should use Resend's batch call.
- A purchase letter that does not go out is tried again with the next runs, five times in all; from the second failure the admin's front page says so. From 80 % of the day's limit the front page warns too.
- Reminders go only to people who asked for offers (`users.offers_consent_at`), at most one series in 14 days, and never past the day's share for offers. Each has a link and a mail program button that stops the offers without signing in (`/{language}/offers`, `/api/mail/stop`). The button works without the staging passphrase; the page asks for it while `SITE_GATE` is set.

## Git deploys

- The CLI can deploy from the repository root: `vercel deploy --prod`.
- For deploys on every push, connect the Vercel project to the GitHub repository: Vercel → Project → Settings → Git. This installs the Vercel GitHub app on the organization.

## Launch checklist

- [ ] Production domain added in Vercel and DNS. `SITE_URL` updated.
- [ ] Resend domain for the production domain verified. `MAIL_FROM` updated.
- [ ] Company name, registry code and answer address filled in (admin → Kirjad): they stand under every letter.
- [ ] Resend plan checked against the expected number of letters. `MAIL_DAILY_CAP` updated with it.
- [ ] Decided whether the sign-in form needs a bot check: one address can ask for 30 sign-in letters a day, but many addresses together could still use up the day's share.
- [ ] Montonio live keys in place, `PAYMENT_PROVIDER=montonio`, and one real test purchase refunded for each way of paying (bank link and card).
- [ ] Card payments switched on for the store in Montonio (Google Pay and Apple Pay come with them), and refunds of bank payments too. The checkouts ask Montonio what the store takes and show the card within ten minutes of it being switched on; until then they offer the bank link alone.
- [ ] Terms, privacy and refund pages replaced with reviewed texts (admin → Lehed). They cover gift cards: valid one year, what a refund does, the 14 days in which an unused card can be returned. They cover games bought as a present: the link waits one year, what a refund does, the 14 days in which one nobody has opened can be returned, and the gift card the receiver gets for a game they already have.
- [ ] Demo packs archived. Real content published.
- [ ] Trial orders, accounts, gift cards, discount codes and withdrawal statements cleared, or the shop started on an empty database: all environments share one database, so what was tried on staging would count in the sales figures.
- [ ] The three scheduled runs (`vercel.json`) seen to answer 200 with `CRON_SECRET` set: they re-check waiting payments and send letters that did not go.
- [ ] `SITE_GATE` removed, `SITE_INDEX=1`. The "Kommentaar" button on the site and in the admin goes away with the passphrase.
- [ ] Repository made private.
