import { readFile } from 'node:fs/promises';
import { defaultDeps, authConfigured } from '../lib/env';
import { COOKIE_ACCESS, parseCookies } from '../lib/cookies';
import { json } from '../lib/http';
import { getCatalogBeat } from '../lib/beats';
import { originalBeatPath } from '../lib/beat-files';
import { getBeatLicense, getProfile, getUser } from '../lib/supabase';

/** Clean in-app audio is released only to the signed-in buyer with a verified lease. */
export async function GET(request: Request): Promise<Response> {
  const d = defaultDeps();
  if (!authConfigured(d.env)) return json({ error: 'not_configured' }, 503);
  const beat = getCatalogBeat(new URL(request.url).searchParams.get('beat'));
  const file = beat ? originalBeatPath(beat.id) : null;
  if (!beat || !file) return json({ error: 'not_found', message: 'That beat does not exist.' }, 404);
  const token = parseCookies(request.headers.get('cookie'))[COOKIE_ACCESS];
  if (!token) return json({ error: 'signed_out' }, 401);
  try {
    const user = await getUser(d, token);
    if (!user) return json({ error: 'signed_out' }, 401);
    const profile = await getProfile(d, token, user.id);
    if (!profile) return json({ error: 'profile_unavailable' }, 503);
    if (profile.email_required || profile.password_change_required) return json({ error: 'account_setup_required', message: 'Finish account setup before opening clean audio.' }, 403);
    const license = await getBeatLicense(d, token, beat.id);
    if (!license) return json({ error: 'lease_required', message: 'A verified lease is required for clean audio.' }, 403);
    const bytes = await readFile(file);
    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': String(bytes.byteLength),
        'Content-Disposition': `inline; filename="${beat.id}-clean.mp3"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return json({ error: 'unavailable', message: 'Clean beat access is unavailable. Use the tagged version or try again.' }, 503);
  }
}
