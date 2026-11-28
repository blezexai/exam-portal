import { connectDatabase, disconnectDatabase } from '../config/db';
import { User } from '../models/User';
import { hashPassword } from '../utils/crypto';

async function run() {
  const email = (process.env.ADMIN_EMAIL || process.argv[2] || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || process.argv[3] || '';
  const name = (process.env.ADMIN_NAME || process.argv[4] || 'System Administrator').trim();
  const phone = (process.env.ADMIN_PHONE || process.argv[5] || '+10000000000').trim();

  if (!email || !password || password.length < 10) {
    console.error(
      'Usage: ADMIN_EMAIL=admin@domain.com ADMIN_PASSWORD=<10+ chars> npm run create-admin'
    );
    process.exit(1);
  }

  await connectDatabase();

  const existing = await User.findOne({ email });
  if (existing) {
    console.error(`An account with email ${email} already exists.`);
    await disconnectDatabase();
    process.exit(1);
  }

  const passwordHash = await hashPassword(password);
  const admin = await User.create({
    name,
    email,
    phone,
    passwordHash,
    role: 'admin',
    status: 'active',
  });

  console.log(`Administrator created successfully: ${admin.email} (ID: ${admin._id})`);
  await disconnectDatabase();
}

run().catch(async (err) => {
  console.error('Failed to create administrator:', err);
  await disconnectDatabase();
  process.exit(1);
});
