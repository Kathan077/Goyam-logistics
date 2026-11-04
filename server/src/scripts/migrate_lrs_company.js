import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const MONGODB_URI =
  process.env.MONGODB_URI ||
  'mongodb+srv://sanmoratechno_db_user:sanmora_db2025@cluster0.ubbchtn.mongodb.net/logistics?appName=Cluster0';

async function migrateLRCompanyIsolation() {
  console.log('Connecting to MongoDB...');
  const conn = await mongoose.connect(MONGODB_URI);
  const db = conn.connection.db;

  console.log('--- STARTING LR COMPANY ISOLATION MIGRATION ---');

  // 1. Fetch available companies
  const companies = await db.collection('companies').find({}).toArray();
  const wet = companies.find((c) => c.code === 'WET-GST1' || c.name.includes('Western Express'));
  const ofc = companies.find((c) => c.code === 'OFC-GST2' || c.name.includes('Om Freight'));
  const ssr = companies.find((c) => c.code === 'SSR-NONGST' || c.name.includes('Shiv Shakti'));

  if (!wet || !ofc || !ssr) {
    console.warn('Could not find all 3 companies. Available:', companies.map((c) => ({ id: c._id, name: c.name })));
  }

  const defaultCompany = wet || companies[0];
  console.log(`Default fallback company: ${defaultCompany?.name} (${defaultCompany?._id})`);

  // 2. Fetch all LRs
  const lrs = await db.collection('lrs').find({}).toArray();
  console.log(`Total LRs found in database: ${lrs.length}`);

  let updatedCount = 0;
  let alreadyIsolatedCount = 0;

  for (const lr of lrs) {
    if (lr.company && mongoose.Types.ObjectId.isValid(lr.company)) {
      alreadyIsolatedCount++;
      continue;
    }

    let targetCompanyId = null;

    // Check 1: From linked booking
    if (lr.booking) {
      const booking = await db.collection('bookings').findOne({ _id: lr.booking });
      if (booking && booking.company) {
        targetCompanyId = booking.company;
      }
    }

    // Check 2: Match by company_account or customer
    if (!targetCompanyId && lr.company_account) {
      const matched = companies.find((c) =>
        c.name.toLowerCase().includes(lr.company_account.toLowerCase()) ||
        lr.company_account.toLowerCase().includes(c.name.toLowerCase())
      );
      if (matched) {
        targetCompanyId = matched._id;
      }
    }

    // Fallback to default operating entity
    if (!targetCompanyId) {
      targetCompanyId = defaultCompany._id;
    }

    await db.collection('lrs').updateOne(
      { _id: lr._id },
      { $set: { company: targetCompanyId } }
    );
    updatedCount++;
    console.log(`Assigned LR ${lr.lr_no} -> Company ${targetCompanyId}`);
  }

  console.log(`\nLR Migration Summary:`);
  console.log(`- Total LRs: ${lrs.length}`);
  console.log(`- Already isolated: ${alreadyIsolatedCount}`);
  console.log(`- Newly populated with company: ${updatedCount}`);

  // 3. Ensure indexes
  console.log('\nCreating/verifying LR collection compound indexes...');
  try {
    await db.collection('lrs').createIndex({ company: 1, createdAt: -1 });
    await db.collection('lrs').createIndex({ company: 1, status: 1 });
    await db.collection('lrs').createIndex({ booking: 1 });
    await db.collection('lrs').createIndex({ customer: 1 });
    console.log('✅ LR collection indexes verified successfully.');
  } catch (err) {
    console.warn('Index notice:', err.message);
  }

  // 4. Report per-company LR breakdown
  const stats = await db.collection('lrs').aggregate([
    { $group: { _id: '$company', count: { $sum: 1 } } }
  ]).toArray();

  console.log('\nFinal LR Distribution across Companies:');
  for (const s of stats) {
    const comp = companies.find((c) => String(c._id) === String(s._id));
    console.log(`  - ${comp?.name || 'Unknown'} (${s._id}): ${s.count} LRs`);
  }

  await mongoose.disconnect();
  console.log('--- MIGRATION COMPLETE ---');
}

migrateLRCompanyIsolation().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
