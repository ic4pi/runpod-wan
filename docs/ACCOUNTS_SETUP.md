# Accounts, beat leases, and paywall: setup

One deployment serves Grocery at `/`, Sprouts at `/sprouts/`, Pastry at `/pastry/`, the retained Beet module at `/beet/`, and Account at `/account/`.

Grocery is the real-audio beat store. Sprouts handles vocal recording. Pastry handles mixing and mastering. Beet's addition is delayed; its code remains in the repository.

Paid module routes are locked by `middleware.ts`: before any file is served, the visitor must be signed in and own that module. Anything unclear—missing settings, Supabase down, or a bad cookie—means locked. Purchases are granted only by the signature-verified Stripe webhook (`api/stripe-webhook.ts`), never by the browser.

Module prices are set in `lib/modules.ts`. Beat prices and availability are set separately in `lib/beats.ts`; the server is authoritative for both.

## 1. Database (Supabase project `autobuild`)

Easiest: paste `supabase/run-this-once.sql` into the Supabase SQL Editor and press Run. It is safe to repeat.

The combined script creates:

- `produce_profiles` — unique usernames and mandatory email/password-setup state; users can read only their own row.
- `produce_entitlements` — who owns which module; customers can read only their own rows.
- `produce_stripe_events` — idempotent Stripe event processing.
- `grocery_beat_licenses` — verified non-exclusive beat leases; customers can read only their own rows.

The equivalent individual migrations are:

1. `supabase/migrations/20261111000000_produce_entitlements.sql`
2. `supabase/migrations/20261112000000_rename_bakery_to_pastry.sql`
3. `supabase/migrations/20261113000000_beat_licenses.sql`
4. `supabase/migrations/20261128000000_account_profiles.sql`

Supabase logins are shared across the whole project, so Grocery customers are also users of `autobuild`. Sign-in accepts a username or email. New accounts choose a unique username of 3–32 letters, numbers, or underscores.

## 2. Add real beat recordings

Five real recordings are activated with tagged public audio. Five empty slots say **Coming soon** and cannot be previewed or purchased.

For each additional beat:

1. Add the clean master under `private-beats/` and map its beat ID in `lib/beat-files.ts`.
2. Render a tagged copy under `grocery/public/beats/` and point the catalog `audioUrl` to that tagged file only.
3. Verify title, producer credit, price, and license wording; leave unknown BPM/key blank.
4. Test preview, tagged recording, checkout, webhook grant, and verified clean in-app recording.

Clean originals have no public static URL and no original-file download action. `api/beat-audio.ts` serves them only after a database-backed lease check. Finished-song sharing uses the separate public `produce-shares` bucket, which the share API auto-provisions with file type and 48 MB size limits; never place original beats in that bucket.

## 3. Supabase sign-in settings

- Authentication > Providers > Email: keep **Confirm email** on so customers confirm before first sign-in.
- Authentication > URL Configuration: set Site URL to the production address.
- Supabase's built-in email sender is rate limited; add an SMTP provider for a real launch.

## 4. Provision the two complimentary full-access accounts

The defaults are `ldoyle` and `capi`. Both receive every module and clean in-app leases for all five currently available beats. These are **manual complimentary grants**, not purchases: no Stripe checkout, payment, or receipt is created.

1. Run the combined SQL first so `produce_profiles` and its new-user trigger exist.
2. In GitHub, open the repository's **Settings > Secrets and variables > Actions** and add `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `ACCOUNT_TEMP_PASSWORD`. Use the agreed temporary password for the last secret. Never paste it into source, chat, logs, or workflow inputs.
3. Open **Actions > Provision full-access accounts > Run workflow**. The default usernames are `ldoyle` and `capi`; replace the second name in the workflow form if a different second account is wanted.
4. Give each person only their own username and temporary password through a private channel. At every login, each provisioned user must supply an email and choose a new password if either step remains incomplete. Paid routes and clean-audio access stay closed until setup is complete.

The workflow is safe to retry for missing entitlements. It does not reset the password or required-setup state of an account whose username already exists. A local/server run is also available with `npm run provision:accounts -- ldoyle capi` using the same three environment variables.

## 5. Environment variables (Vercel > project `grocery` > Settings > Environment Variables)

Add these in the Vercel dashboard. Never paste secrets into chat or commit them.

| Name | Where to find it | Secret? |
|---|---|---|
| `SUPABASE_URL` | Supabase > Project Settings > API > Project URL | no |
| `SUPABASE_ANON_KEY` | same page, the `anon` / publishable key | no |
| `SUPABASE_SERVICE_ROLE_KEY` | same page, `service_role` key | YES, server only |
| `SESSION_SECRET` | make one: `openssl rand -base64 48` | YES |
| `STRIPE_SECRET_KEY` | Stripe > Developers > API keys; start with `sk_test_` | YES |
| `STRIPE_WEBHOOK_SECRET` | Stripe > Developers > Webhooks > endpoint > Signing secret | YES |
| `SITE_URL` (optional) | public address, for example `https://yourdomain.com` | no |

Until `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SESSION_SECRET` are set, paid modules stay locked. Until the Stripe keys and service-role key are set, checkout stays unavailable. Clean in-app beat audio also requires a database-backed verified license; website sharing requires the Supabase URL and service-role key.

## 6. Stripe

Create an endpoint at `https://<your-site>/api/stripe-webhook` listening for `checkout.session.completed`.

Use test mode first. Test both flows separately:

1. A module purchase unlocks only that module.
2. An available beat purchase grants only that beat's lease, then enables its clean audio inside Sprouts. It never enables an original-beat download.

The webhook must verify the signature, paid status, catalog item, amount, user, and session before granting anything. Retried events must not create duplicate ownership rows.

Switch to live keys only after the complete test purchase, webhook grant, buyer-only license read, and clean-audio playback all pass.

## 7. Going live

1. Add the real beat recordings and activate their `audioUrl` values.
2. Run the SQL setup, including the beat-license table.
3. Add the environment variables and redeploy.
4. Complete Stripe test verification.
5. Review producer credit and license wording with the owner and qualified legal counsel.
6. Confirm original-beat files remain unavailable as downloads.

The included license text is an implementation draft, not legal advice.
