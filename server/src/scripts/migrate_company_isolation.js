import mongoose from 'mongoose';

async function migrate() {
  const conn = await mongoose.connect(
    'mongodb+srv://sanmoratechno_db_user:sanmora_db2025@cluster0.ubbchtn.mongodb.net/logistics?appName=Cluster0'
  );
  const db = conn.connection.db;

  console.log('--- STARTING COMPANY ISOLATION MIGRATION ---');

  // 1. Fetch the 3 companies
  const companies = await db.collection('companies').find({}).toArray();
  const wet = companies.find((c) => c.code === 'WET-GST1' || c.name.includes('Western Express'));
  const ofc = companies.find((c) => c.code === 'OFC-GST2' || c.name.includes('Om Freight'));
  const ssr = companies.find((c) => c.code === 'SSR-NONGST' || c.name.includes('Shiv Shakti'));

  if (!wet || !ofc || !ssr) {
    throw new Error('Could not find all 3 default companies in database!');
  }

  console.log(`Western Express ID: ${wet._id}`);
  console.log(`Om Freight ID: ${ofc._id}`);
  console.log(`Shiv Shakti ID: ${ssr._id}`);

  // 2. Drop old name_1 index if exists
  const existingIndexes = await db.collection('customermasters').indexes();
  console.log('Existing CustomerMaster indexes:', existingIndexes.map(i => i.name));
  const hasNameIndex = existingIndexes.some((idx) => idx.name === 'name_1');
  if (hasNameIndex) {
    try {
      await db.collection('customermasters').dropIndex('name_1');
      console.log('✅ Successfully dropped old global name_1 index.');
    } catch (e) {
      console.warn('Could not drop name_1 index:', e.message);
    }
  }

  // 3. Ensure compound index on { company: 1, name: 1 }
  try {
    await db.collection('customermasters').createIndex({ company: 1, name: 1 }, { unique: true });
    console.log('✅ Created compound unique index on { company: 1, name: 1 }');
  } catch (e) {
    console.warn('Index creation notice:', e.message);
  }

  // 4. Distribute existing customers cleanly
  // A. Western Express Customers
  const wetCustomerNames = [
    'Jindal Steel and Power Limited',
    'Tata Steel Limited',
    'Adani Ports & SEZ Logistics Ltd',
    'Larsen & Toubro Heavy Cargo Division',
  ];
  const wetRes = await db.collection('customermasters').updateMany(
    { name: { $in: wetCustomerNames } },
    { $set: { company: wet._id } }
  );
  console.log(`Updated ${wetRes.modifiedCount} customers for Western Express`);

  // B. Om Freight Customers
  const ofcCustomerNames = [
    'Mahindra & Mahindra Logistics',
    'Reliance Industries Limited',
    'JSW Steel Limited - Dolvi Works',
    'bbb',
    'MAHAVEER ENTERPRISES CST2362',
  ];
  const ofcRes = await db.collection('customermasters').updateMany(
    { name: { $in: ofcCustomerNames } },
    { $set: { company: ofc._id } }
  );
  console.log(`Updated ${ofcRes.modifiedCount} customers for Om Freight`);

  // C. Shiv Shakti Customers
  const ssrCustomerNames = [
    'UltraTech Cement Limited',
    'Asian Paints Supply Chain Network',
  ];
  const ssrRes = await db.collection('customermasters').updateMany(
    { name: { $in: ssrCustomerNames } },
    { $set: { company: ssr._id } }
  );
  console.log(`Updated ${ssrRes.modifiedCount} customers for Shiv Shakti`);

  // If BK-2026-00010 (Om Freight) was linked to Jindal Steel (now Western Express),
  // link it to Mahindra & Mahindra Logistics (Om Freight's customer)
  const ofcCust = await db.collection('customermasters').findOne({ company: ofc._id, name: 'Mahindra & Mahindra Logistics' });
  if (ofcCust) {
    await db.collection('bookings').updateOne(
      { booking_no: 'BK-2026-00010' },
      { $set: { customer: ofcCust._id } }
    );
  }

  // If BK-2026-00008 (Shiv Shakti) was linked to Jindal Steel (Western Express),
  // link it to UltraTech Cement Limited (Shiv Shakti's customer)
  const ssrCust = await db.collection('customermasters').findOne({ company: ssr._id, name: 'UltraTech Cement Limited' });
  if (ssrCust) {
    await db.collection('bookings').updateOne(
      { booking_no: 'BK-2026-00008' },
      { $set: { customer: ssrCust._id } }
    );
  }

  // Let's add 1 extra realistic customer for Shiv Shakti so it has 3 full active customers
  const existingSsrExtra = await db.collection('customermasters').findOne({ company: ssr._id, name: 'Mundra Port Local Freight Traders' });
  if (!existingSsrExtra) {
    await db.collection('customermasters').insertOne({
      company: ssr._id,
      name: 'Mundra Port Local Freight Traders',
      code: 'CUST-MPLF-10',
      address: 'Plot 12, Old Port Road, Mundra, Kutch, Gujarat',
      city: 'Mundra',
      state: 'Gujarat',
      state_code: '24',
      gstin: '',
      pan_no: 'AAACM8877F',
      contact_person: 'Rameshwar Patel',
      phone: '+91 98251 44556',
      contact_no: '+91 98251 44556',
      email: 'logistics@mundratraders.com',
      remarks: 'Local Mundra Cartage & Non-GST Billing Entity',
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    console.log('✅ Created dedicated local freight customer for Shiv Shakti');
  }

  // 5. Verification summary
  console.log('\n--- VERIFICATION SUMMARY ---');
  for (const comp of [wet, ofc, ssr]) {
    const custCount = await db.collection('customermasters').countDocuments({ company: comp._id });
    const bookCount = await db.collection('bookings').countDocuments({ company: comp._id });
    console.log(`🏢 ${comp.name} (${comp.code}):`);
    console.log(`   Customers: ${custCount}`);
    console.log(`   Bookings : ${bookCount}`);
  }

  await mongoose.disconnect();
  console.log('--- MIGRATION COMPLETE ---');
}

migrate().catch(console.error);
