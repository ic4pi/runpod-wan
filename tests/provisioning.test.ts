import { describe, expect, it } from 'vitest';
import { CATALOG_BEATS, beatHasAudio } from '../lib/beats';
import { MODULES } from '../lib/modules';
import { provisionFullAccessAccount } from '../lib/provisioning';
import { USER_ID, deps, fakeFetch, res } from './helpers';

describe('owner-provisioned full-access accounts', () => {
  it('creates ldoyle with mandatory setup and manually grants every module and available beat', async () => {
    const f = fakeFetch(
      (u, init) => u.includes('/rest/v1/produce_profiles?') && !init?.method ? res([]) : undefined,
      (u, init) => init?.method === 'POST' && u.endsWith('/auth/v1/admin/users') ? res({ id: USER_ID, email: 'ldoyle@accounts.invalid' }) : undefined,
      (u, init) => init?.method === 'POST' && u.includes('/rest/v1/') ? res({}) : undefined,
    );
    const result = await provisionFullAccessAccount(deps(f.fn), 'ldoyle', 'temporary');
    expect(result).toEqual({ username: 'ldoyle', created: true, modules: MODULES.length, beatLeases: CATALOG_BEATS.filter(beatHasAudio).length });

    const create = f.calls.find((c) => c.url.endsWith('/auth/v1/admin/users'))!;
    expect(JSON.parse(String(create.init?.body))).toMatchObject({
      email: 'ldoyle@accounts.invalid', password: 'temporary', email_confirm: true,
      user_metadata: { username: 'ldoyle', email_required: true, password_change_required: true },
    });
    const profile = f.calls.find((c) => c.url.includes('produce_profiles?on_conflict=user_id'))!;
    expect(JSON.parse(String(profile.init?.body))).toMatchObject({ username: 'ldoyle', email: null, email_required: true, password_change_required: true });

    const entitlements = f.calls.filter((c) => c.url.includes('produce_entitlements?on_conflict=user_id,module'));
    expect(entitlements).toHaveLength(MODULES.length);
    for (const call of entitlements) expect(JSON.parse(String(call.init?.body))).toMatchObject({ user_id: USER_ID, source: 'manual', stripe_session_id: null, amount_cents: 0 });
    expect(f.calls.filter((c) => c.url.includes('grocery_beat_licenses?on_conflict=user_id,beat_id'))).toHaveLength(5);
    expect(f.calls.some((c) => c.url.includes('stripe.com'))).toBe(false);
  });

  it('adds missing access on retry without resetting an existing account password', async () => {
    const f = fakeFetch(
      (u, init) => u.includes('/rest/v1/produce_profiles?') && !init?.method ? res([{ user_id: USER_ID, username: 'ldoyle', email: 'real@example.com', email_required: false, password_change_required: false }]) : undefined,
      (u, init) => init?.method === 'POST' && u.includes('/rest/v1/') ? res({}) : undefined,
    );
    const result = await provisionFullAccessAccount(deps(f.fn), 'ldoyle', 'temporary');
    expect(result.created).toBe(false);
    expect(f.calls.some((c) => c.url.includes('/auth/v1/admin/users'))).toBe(false);
    expect(f.calls.some((c) => c.url.includes('produce_profiles?on_conflict'))).toBe(false);
  });
});
