import type { Deps } from '../lib/env';
import { validUsername } from '../lib/http';
import { provisionFullAccessAccount } from '../lib/provisioning';

const usernames = (process.argv.slice(2).length ? process.argv.slice(2) : ['ldoyle', 'capi']).map((name) => validUsername(name));
if (usernames.length !== 2 || usernames.some((name) => !name) || new Set(usernames).size !== 2) {
  throw new Error('Provide exactly two different valid usernames, for example: npm run provision:accounts -- ldoyle capi');
}
const password = process.env.ACCOUNT_TEMP_PASSWORD;
if (!password || password.length < 7 || password.length > 72) throw new Error('Set ACCOUNT_TEMP_PASSWORD in the runner secret environment (7–72 characters).');
const url = process.env.SUPABASE_URL?.replace(/\/+$/, '');
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the runner secret environment.');

const d: Deps = {
  env: { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: serviceKey },
  fetch: (input, init) => fetch(input, init),
  now: () => Date.now(),
};

async function main() {
  for (const username of usernames) {
    const result = await provisionFullAccessAccount(d, username!, password);
    console.log(`@${result.username}: ${result.created ? 'created' : 'existing account updated'}; ${result.modules} modules and ${result.beatLeases} beat leases granted.`);
  }
  console.log('Full access granted manually. No payment or Stripe purchase was created.');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Account provisioning failed.');
  process.exitCode = 1;
});
