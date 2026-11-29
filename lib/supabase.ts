import type { Deps } from './env';

/** Thin Supabase REST wrappers. All take injected deps so they can be tested. */

export interface SupaUser { id: string; email: string }
export interface SupaSession { access_token: string; refresh_token: string; expires_in: number; user?: { id: string; email?: string } }

const json = (h: Record<string, string>) => ({ 'Content-Type': 'application/json', ...h });

/** Returns the user if the token is valid, null if Supabase rejects it. Throws on outages. */
export async function getUser(d: Deps, token: string): Promise<SupaUser | null> {
  const r = await d.fetch(`${d.env.SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: d.env.SUPABASE_ANON_KEY!, Authorization: `Bearer ${token}` },
  });
  if (r.status === 401 || r.status === 403) return null;
  if (!r.ok) throw new Error(`supabase user ${r.status}`);
  const u = (await r.json()) as { id?: string; email?: string };
  return u.id ? { id: u.id, email: u.email ?? '' } : null;
}

/** Row-level security means this only ever returns the signed-in user's own purchases. */
export async function listOwned(d: Deps, token: string): Promise<string[]> {
  const r = await d.fetch(`${d.env.SUPABASE_URL}/rest/v1/produce_entitlements?select=module`, {
    headers: { apikey: d.env.SUPABASE_ANON_KEY!, Authorization: `Bearer ${token}` },
  });
  if (!r.ok) throw new Error(`supabase entitlements ${r.status}`);
  const rows = (await r.json()) as { module?: string }[];
  return rows.map((x) => x.module).filter((m): m is string => typeof m === 'string');
}

export interface BeatLicenseRow {
  id: string;
  beat_id: string;
  beat_title: string;
  producer: string;
  license_version: string;
  created_at: string;
}

/** RLS limits this read to the signed-in buyer. */
export async function getBeatLicense(d: Deps, token: string, beatId: string): Promise<BeatLicenseRow | null> {
  const r = await d.fetch(`${d.env.SUPABASE_URL}/rest/v1/grocery_beat_licenses?select=id,beat_id,beat_title,producer,license_version,created_at&beat_id=eq.${encodeURIComponent(beatId)}&limit=1`, {
    headers: { apikey: d.env.SUPABASE_ANON_KEY!, Authorization: `Bearer ${token}` },
  });
  if (!r.ok) throw new Error(`supabase beat license ${r.status}`);
  const rows = (await r.json()) as BeatLicenseRow[];
  return rows[0] ?? null;
}

export interface AccountProfile {
  user_id: string;
  username: string;
  email: string | null;
  email_required: boolean;
  password_change_required: boolean;
}

const PROFILE_SELECT = 'user_id,username,email,email_required,password_change_required';

/** RLS restricts this profile read to the session's own user. */
export async function getProfile(d: Deps, token: string, userId: string): Promise<AccountProfile | null> {
  const r = await d.fetch(`${d.env.SUPABASE_URL}/rest/v1/produce_profiles?select=${PROFILE_SELECT}&user_id=eq.${encodeURIComponent(userId)}&limit=1`, {
    headers: { apikey: d.env.SUPABASE_ANON_KEY!, Authorization: `Bearer ${token}` },
  });
  if (!r.ok) throw new Error(`supabase profile ${r.status}`);
  const rows = (await r.json()) as AccountProfile[];
  return rows[0] ?? null;
}

/** Server-only username lookup. The table never exposes other users to browsers. */
export async function findProfileByUsername(d: Deps, username: string): Promise<AccountProfile | null> {
  if (!d.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('username lookup is not configured');
  const r = await d.fetch(`${d.env.SUPABASE_URL}/rest/v1/produce_profiles?select=${PROFILE_SELECT}&username=eq.${encodeURIComponent(username)}&limit=1`, {
    headers: service(d),
  });
  if (!r.ok) throw new Error(`supabase username lookup ${r.status}`);
  const rows = (await r.json()) as AccountProfile[];
  return rows[0] ?? null;
}

export async function adminGetUser(d: Deps, userId: string): Promise<SupaUser | null> {
  const r = await d.fetch(`${d.env.SUPABASE_URL}/auth/v1/admin/users/${encodeURIComponent(userId)}`, { headers: service(d) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`supabase admin user ${r.status}`);
  const u = (await r.json()) as { id?: string; email?: string };
  return u.id ? { id: u.id, email: u.email ?? '' } : null;
}

/** Resolve a username to its current Auth email without exposing that mapping publicly. */
export async function usernameLoginEmail(d: Deps, username: string): Promise<string | null> {
  const profile = await findProfileByUsername(d, username);
  if (!profile) return null;
  const user = await adminGetUser(d, profile.user_id);
  return user?.email || null;
}

export async function adminCreateUser(d: Deps, input: { email: string; password: string; username: string }): Promise<SupaUser | null> {
  const r = await d.fetch(`${d.env.SUPABASE_URL}/auth/v1/admin/users`, {
    method: 'POST', headers: json(service(d)),
    body: JSON.stringify({
      email: input.email,
      password: input.password,
      email_confirm: true,
      user_metadata: { username: input.username, email_required: true, password_change_required: true },
    }),
  });
  if (r.status === 400 || r.status === 422) return null;
  if (!r.ok) throw new Error(`supabase admin create ${r.status}`);
  const u = (await r.json()) as { id?: string; email?: string };
  return u.id ? { id: u.id, email: u.email ?? '' } : null;
}

export async function adminUpdateUser(d: Deps, userId: string, input: { email?: string; password?: string }): Promise<boolean> {
  const r = await d.fetch(`${d.env.SUPABASE_URL}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
    method: 'PUT', headers: json(service(d)),
    body: JSON.stringify({ ...input, ...(input.email ? { email_confirm: true } : {}) }),
  });
  if (r.status === 400 || r.status === 422) return false;
  if (!r.ok) throw new Error(`supabase admin update ${r.status}`);
  return true;
}

export async function upsertProfile(d: Deps, profile: AccountProfile): Promise<void> {
  const r = await d.fetch(`${d.env.SUPABASE_URL}/rest/v1/produce_profiles?on_conflict=user_id`, {
    method: 'POST', headers: json({ ...service(d), Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify(profile),
  });
  if (!r.ok) throw new Error(`supabase profile upsert ${r.status}`);
}

export async function completeProfileSetup(d: Deps, userId: string, email: string | null): Promise<void> {
  const r = await d.fetch(`${d.env.SUPABASE_URL}/rest/v1/produce_profiles?user_id=eq.${encodeURIComponent(userId)}`, {
    method: 'PATCH', headers: json({ ...service(d), Prefer: 'return=minimal' }),
    body: JSON.stringify({ ...(email ? { email } : {}), email_required: false, password_change_required: false, updated_at: new Date().toISOString() }),
  });
  if (!r.ok) throw new Error(`supabase profile setup ${r.status}`);
}

export async function passwordLogin(d: Deps, email: string, password: string): Promise<SupaSession | null> {
  const r = await d.fetch(`${d.env.SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST', headers: json({ apikey: d.env.SUPABASE_ANON_KEY! }), body: JSON.stringify({ email, password }),
  });
  if (r.status === 400 || r.status === 401 || r.status === 422) return null;
  if (!r.ok) throw new Error(`supabase login ${r.status}`);
  return (await r.json()) as SupaSession;
}

/** Returns a session if sign-up logs the user straight in, or 'confirm' when an email must be confirmed first. */
export async function signUp(d: Deps, email: string, password: string, username: string): Promise<SupaSession | 'confirm' | 'rejected'> {
  const r = await d.fetch(`${d.env.SUPABASE_URL}/auth/v1/signup`, {
    method: 'POST', headers: json({ apikey: d.env.SUPABASE_ANON_KEY! }), body: JSON.stringify({ email, password, data: { username } }),
  });
  if (r.status === 400 || r.status === 422) return 'rejected';
  if (!r.ok) throw new Error(`supabase signup ${r.status}`);
  const body = (await r.json()) as Partial<SupaSession>;
  return body.access_token && body.refresh_token ? (body as SupaSession) : 'confirm';
}

export async function refreshSession(d: Deps, refreshToken: string): Promise<SupaSession | null> {
  const r = await d.fetch(`${d.env.SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST', headers: json({ apikey: d.env.SUPABASE_ANON_KEY! }), body: JSON.stringify({ refresh_token: refreshToken }),
  });
  if (r.status === 400 || r.status === 401 || r.status === 403) return null;
  if (!r.ok) throw new Error(`supabase refresh ${r.status}`);
  return (await r.json()) as SupaSession;
}

export async function signOut(d: Deps, token: string): Promise<void> {
  try {
    await d.fetch(`${d.env.SUPABASE_URL}/auth/v1/logout`, { method: 'POST', headers: { apikey: d.env.SUPABASE_ANON_KEY!, Authorization: `Bearer ${token}` } });
  } catch { /* best effort: cookies are cleared either way */ }
}

const service = (d: Deps) => ({ apikey: d.env.SUPABASE_SERVICE_ROLE_KEY!, Authorization: `Bearer ${d.env.SUPABASE_SERVICE_ROLE_KEY}` });

/** Server-only. Safe to call twice for the same purchase. */
export async function grantEntitlement(d: Deps, row: { user_id: string; module: string; stripe_session_id: string | null; amount_cents: number }): Promise<void> {
  const r = await d.fetch(`${d.env.SUPABASE_URL}/rest/v1/produce_entitlements?on_conflict=user_id,module`, {
    method: 'POST',
    headers: json({ ...service(d), Prefer: 'resolution=ignore-duplicates,return=minimal' }),
    body: JSON.stringify({ ...row, source: row.stripe_session_id ? 'stripe' : 'manual' }),
  });
  if (!r.ok) throw new Error(`grant failed ${r.status}`);
}

/** Server-only. One verified lease per buyer and beat; safe on webhook retry. */
export async function grantBeatLicense(d: Deps, row: { user_id: string; beat_id: string; beat_title: string; producer: string; stripe_session_id: string | null; amount_cents: number; license_version: string }): Promise<void> {
  const r = await d.fetch(`${d.env.SUPABASE_URL}/rest/v1/grocery_beat_licenses?on_conflict=user_id,beat_id`, {
    method: 'POST',
    headers: json({ ...service(d), Prefer: 'resolution=ignore-duplicates,return=minimal' }),
    body: JSON.stringify(row),
  });
  if (!r.ok) throw new Error(`beat license grant failed ${r.status}`);
}

/** Server-only. Records that a Stripe event was handled. */
export async function recordEvent(d: Deps, eventId: string): Promise<void> {
  const r = await d.fetch(`${d.env.SUPABASE_URL}/rest/v1/produce_stripe_events?on_conflict=id`, {
    method: 'POST',
    headers: json({ ...service(d), Prefer: 'resolution=ignore-duplicates,return=minimal' }),
    body: JSON.stringify({ id: eventId }),
  });
  if (!r.ok) throw new Error(`event log failed ${r.status}`);
}
