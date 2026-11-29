import { defaultDeps, authConfigured } from '../lib/env';
import { COOKIE_ACCESS, parseCookies } from '../lib/cookies';
import { json, sameOrigin, validEmail } from '../lib/http';
import { adminUpdateUser, completeProfileSetup, getProfile, getUser } from '../lib/supabase';

/** Completes mandatory email/password setup after a provisioned user's first login. */
export async function POST(request: Request): Promise<Response> {
  if (!sameOrigin(request)) return json({ error: 'forbidden' }, 403);
  const d = defaultDeps();
  if (!authConfigured(d.env) || !d.env.SUPABASE_SERVICE_ROLE_KEY) return json({ error: 'not_configured' }, 503);
  const token = parseCookies(request.headers.get('cookie'))[COOKIE_ACCESS];
  if (!token) return json({ error: 'signed_out' }, 401);

  let body: { email?: unknown; password?: unknown };
  try { body = await request.json(); } catch { return json({ error: 'bad_request' }, 400); }

  try {
    const user = await getUser(d, token);
    if (!user) return json({ error: 'signed_out' }, 401);
    const profile = await getProfile(d, token, user.id);
    if (!profile) return json({ error: 'profile_unavailable' }, 503);
    if (!profile.email_required && !profile.password_change_required) return json({ ok: true });

    const email = profile.email_required ? validEmail(body.email) : null;
    if (profile.email_required && !email) return json({ error: 'invalid_email', message: 'Enter a valid email address.' }, 400);
    const password = profile.password_change_required ? body.password : undefined;
    if (profile.password_change_required && (typeof password !== 'string' || password.length < 8 || password.length > 72)) {
      return json({ error: 'invalid_password', message: 'Choose a new password of 8 to 72 characters.' }, 400);
    }

    const updated = await adminUpdateUser(d, user.id, { ...(email ? { email } : {}), ...(typeof password === 'string' ? { password } : {}) });
    if (!updated) return json({ error: 'setup_rejected', message: 'That email may already be in use. Try another email.' }, 400);
    await completeProfileSetup(d, user.id, email);
    return json({ ok: true });
  } catch {
    return json({ error: 'unavailable', message: 'Account setup could not be saved. Try again in a minute.' }, 503);
  }
}
