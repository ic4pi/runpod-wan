# Grocery Ecosystem

Grocery is a modular music platform built with React, TypeScript, Vite, Web Audio, Vercel, Supabase, and Stripe.

## Product lanes

- **Grocery** — real-audio beat store, tagged previews, optional non-exclusive leases, and direct upload of an artist's own track or stems.
- **Sprouts** — vocal recording, layered takes, effects, session export, and finished-song web-player sharing.
- **Pastry** — mixing, mastering, WAV export, and the same web-player sharing.
- **Beet** — retained synth/drum module; its addition is delayed, not deleted.
- **Diced** — planned sampler/loop module; not for sale.

Grocery does not duplicate Sprouts' recorder and never uses synthesized fallback audio as store inventory. Buying or leasing a beat is optional: an artist can upload one track or up to eight stems without signing in, recording and sharing from there.

## Beat flow

1. Five real recordings are active; five empty slots say **Coming soon**.
2. Public `audioUrl` files contain audible Capi Capi tags. Visitors can preview or record over those tagged beats.
3. Clean originals live in `private-beats/`, outside every public app folder.
4. Stripe Checkout and the signature-verified webhook create the lease in Supabase.
5. `api/beat-audio.ts` returns clean audio only to the signed-in buyer after a database-backed lease check.
6. Sprouts sends the performance and beat credit to Pastry; either app can publish the finished song to `/share/?id=…`.

No original-beat ZIP or original-file download button is offered. Clean audio sent to a browser for recording cannot be made theoretically copy-proof, but the originals have no public static URL and the site does not offer them as downloads.

## Add another beat

1. Put the clean master in `private-beats/` and add its server-only filename mapping in `lib/beat-files.ts`.
2. Render a full-length tagged MP3 into `grocery/public/beats/`, with tags at 4 seconds and every 24 seconds.
3. Point the matching `audioUrl` in `lib/beats.ts` to that tagged file.
4. Use the real title and producer. Leave BPM/key undefined unless they are known; do not invent them.
5. Verify price/license wording, run all tests and the production build, and test tagged and verified-leased recording.

## Finished-song sharing

- `POST /api/share` creates a random upload ID and a short-lived Supabase signed upload URL. Large WAVs upload directly to storage rather than through Vercel's request-body limit.
- A second call verifies the stored byte count and writes a small public metadata manifest.
- `GET /api/share?id=…` returns the public player metadata and finished-song audio URL.
- `/share/` is a public, cross-device player. IndexedDB is still used only for same-device module handoffs, never pretended to be public sharing.
- The `produce-shares` bucket is auto-provisioned with a 48 MB file cap and an audio/JSON MIME allowlist. Only finished songs and their public player metadata belong there; original beats never do.
- Sharing requires `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. If unavailable, the UI reports the failure and WAV export remains available.

## Project structure

```text
grocery/        Beat store at /
sprouts/        Vocal recording at /sprouts/
pastry/         Mixing and mastering at /pastry/
beet/           Retained module at /beet/
share/          Public finished-song player at /share/
account/        Account and module checkout at /account/
private-beats/  Server-only clean originals
api/            Auth, Stripe, lease, clean-audio, and share endpoints
lib/            Server-authoritative catalog and access logic
supabase/       Entitlement and beat-license migrations
scripts/        Multi-app production build
```

## Development

Use Node 22, matching CI.

```bash
npm ci
npm run typecheck
npm test
npm --prefix grocery ci
npm --prefix grocery test
npm --prefix beet test
npm run build
```

The root build assembles Grocery, Sprouts, Pastry, Beet, Account, and Share into `dist/` for one Vercel deployment. `vercel.json` includes `private-beats/**` only in the clean-audio function bundle.

`middleware.ts` protects paid module routes and fails closed when authentication or configuration is unclear. Beat leases use a separate `grocery_beat_licenses` table; buying a beat does not unlock a module, and buying a module does not grant a beat lease.

## Accounts and payments

See `docs/ACCOUNTS_SETUP.md`. Configure Supabase Auth, the server environment variables, Stripe, and the signature-verified `checkout.session.completed` webhook. Login accepts username or email; sign-up includes a unique username. The owner-only provisioning workflow creates the default `ldoyle` and `capi` complimentary full-access accounts with forced email/password setup, without fabricating Stripe purchases. Test the complete purchase, webhook grant, account setup, and clean in-app recording flow before using live keys.

Never paste secrets into chat or commit them. Purchases are granted only by the verified webhook, never by the browser. Review producer credit and license wording with the owner and qualified legal counsel before real sales; implementation wording is not legal advice.
