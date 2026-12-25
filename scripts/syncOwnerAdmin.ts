import 'dotenv/config';
import { getPool, isDatabaseConfigured } from '../src/db/index.ts';
import { ensureOwnerAdminAccount, getDefaultOwnerAdminConfig } from '../src/server/auth.ts';

async function main() {
  if (!isDatabaseConfigured()) {
    console.error('Error: DATABASE_URL is not configured in .env.');
    process.exitCode = 1;
    return;
  }

  const { email, name } = getDefaultOwnerAdminConfig();
  console.log(`Syncing Owner Dashboard account (${name} <${email}>)...`);
  await ensureOwnerAdminAccount({ force: true });
  console.log(`Done! Owner Dashboard login is ready for ${email}.`);
}

main()
  .catch((err) => {
    console.error('Failed to sync Owner Dashboard credentials:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (isDatabaseConfigured()) {
      await getPool().end().catch(() => {});
    }
  });
