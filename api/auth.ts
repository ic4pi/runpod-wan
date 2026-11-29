import { defaultDeps, authConfigured } from '../lib/env';
import { COOKIE_ACCESS, parseCookies } from '../lib/cookies';
import { json, sameOrigin, sessionCookies, signedOutCookies, validCredentials, validEmail, validLogin, validUsername } from '../lib/http';
import { passwordLogin, signOut, signUp, usernameLoginEmail } from '../lib/supabase';

/** POST { action: 'login' | 'signup' | 'logout', identifier/email, username, password } */
export async function POST(request: Request): Promise<Response> {
  if (!sameOrigin(request)) return json({ error: 'forbidden' }, 403);
  const d = defaultDeps();
  if (!authConfigured(d.env)) return json({ error: 'not_configured' }, 503);

  let body: { action?: string; identifier?: unknown; email?: unknown; username?: unknown; password?: unknown };
  try { body = await request.json(); } catch { return json({ error: 'bad_request' }, 400); }

  if (body.action === 'logout') {
    const token = parseCookies(request.headers.get('cookie'))[COOKIE_ACCESS];
    if (token) await signOut(d, token);
    return json({ ok: true }, 200, signedOutCookies());
  }

  try {
    if (body.action === 'login') {
      const creds = validLogin(body.identifier ?? body.email, body.password);
      if (!creds) return json({ error: 'invalid_input', message: 'Enter your username or email and password.' }, 400);
      const usingEmail = creds.identifier.includes('@');
      const email = usingEmail ? validEmail(creds.identifier) : validUsername(creds.identifier) ? await usernameLoginEmail(d, creds.identifier) : null;
      if (!email) return json({ error: 'invalid_login', message: 'Wrong username/email or password.' }, 401);
      const s = await passwordLogin(d, email, creds.password);
      if (!s) return json({ error: 'invalid_login', message: 'Wrong username/email or password.' }, 401);
      return json({ ok: true }, 200, sessionCookies(s));
    }

    if (body.action !== 'signup') return json({ error: 'bad_request' }, 400);
    const creds = validCredentials(body.email, body.password);
    const username = validUsername(body.username);
    if (!creds || !username) return json({ error: 'invalid_input', message: 'Use a valid email, a username of 3–32 letters/numbers/underscores, and a password of 8–72 characters.' }, 400);
    const r = await signUp(d, creds.email, creds.password, username);
    if (r === 'rejected') return json({ error: 'signup_rejected', message: 'Could not create that account. Try another username or password, or sign in if you already have one.' }, 400);
    if (r === 'confirm') return json({ ok: true, confirm: true });
    return json({ ok: true }, 200, sessionCookies(r));
  } catch {
    return json({ error: 'unavailable', message: 'Sign-in is unavailable right now. Try again in a minute.' }, 503);
  }
}
