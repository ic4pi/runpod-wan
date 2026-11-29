import { BEAT_LICENSE_VERSION, CATALOG_BEATS, beatHasAudio } from './beats';
import type { Deps } from './env';
import { MODULES } from './modules';
import { adminCreateUser, findProfileByUsername, grantBeatLicense, grantEntitlement, upsertProfile } from './supabase';

export interface ProvisionedAccount {
  username: string;
  created: boolean;
  modules: number;
  beatLeases: number;
}

/**
 * Owner-run complimentary access. These are manual grants, not Stripe purchases.
 * Re-running grants missing access but never resets an existing user's password.
 */
export async function provisionFullAccessAccount(d: Deps, username: string, temporaryPassword: string): Promise<ProvisionedAccount> {
  let profile = await findProfileByUsername(d, username);
  let created = false;

  if (!profile) {
    const placeholderEmail = `${username}@accounts.invalid`;
    const user = await adminCreateUser(d, { email: placeholderEmail, password: temporaryPassword, username });
    if (!user) throw new Error(`Could not create @${username}. If the placeholder user already exists, link its profile before retrying.`);
    profile = {
      user_id: user.id,
      username,
      email: null,
      email_required: true,
      password_change_required: true,
    };
    await upsertProfile(d, profile);
    created = true;
  }

  for (const module of MODULES) {
    await grantEntitlement(d, { user_id: profile.user_id, module: module.id, stripe_session_id: null, amount_cents: 0 });
  }
  const beats = CATALOG_BEATS.filter(beatHasAudio);
  for (const beat of beats) {
    await grantBeatLicense(d, {
      user_id: profile.user_id,
      beat_id: beat.id,
      beat_title: beat.title,
      producer: beat.producer,
      stripe_session_id: null,
      amount_cents: 0,
      license_version: BEAT_LICENSE_VERSION,
    });
  }
  return { username, created, modules: MODULES.length, beatLeases: beats.length };
}
