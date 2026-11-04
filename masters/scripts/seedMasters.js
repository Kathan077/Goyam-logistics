import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from '../../server/node_modules/mongoose/index.js';
import dotenv from '../../server/node_modules/dotenv/lib/main.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables from server/.env
const envPath = path.resolve(__dirname, '../../server/.env');
dotenv.config({ path: envPath });

// Import Models
import { CustomerMaster } from '../../server/src/models/CustomerMaster.model.js';
import { ShippingLineMaster } from '../../server/src/models/ShippingLineMaster.model.js';
import { VehicleMaster } from '../../server/src/models/VehicleMaster.model.js';
import { DriverMaster } from '../../server/src/models/DriverMaster.model.js';
import { LocationMaster } from '../../server/src/models/LocationMaster.model.js';
import { DistanceMaster } from '../../server/src/models/DistanceMaster.model.js';
import { ExpenseHeadMaster } from '../../server/src/models/ExpenseHeadMaster.model.js';
import { Setting } from '../../server/src/models/Setting.model.js';
import { User } from '../../server/src/models/User.model.js';
import { USER_ROLES } from '../../server/src/constants/roles.js';

const seedsDir = path.resolve(__dirname, '../seeds');

const readSeedFile = (filename) => {
  const filePath = path.join(seedsDir, filename);
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw);
};

const runSeeder = async () => {
  const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!mongoUri) {
    console.error('❌ MONGO_URI not found in server/.env');
    process.exit(1);
  }

  console.log('🌱 [SEEDER] Connecting to MongoDB Atlas...');
  await mongoose.connect(mongoUri);
  console.log('✅ Connected to MongoDB Atlas.');

  try {
    // 1. Seed Customer Master
    const customers = readSeedFile('customers.seed.json');
    for (const c of customers) {
      await CustomerMaster.findOneAndUpdate({ name: c.name }, c, { upsert: true, new: true });
    }
    console.log(`✅ Seeded ${customers.length} Customers`);

    // 2. Seed Shipping Line Master
    const shippingLines = readSeedFile('shippingLines.seed.json');
    for (const s of shippingLines) {
      await ShippingLineMaster.findOneAndUpdate({ code: s.code }, s, { upsert: true, new: true });
    }
    console.log(`✅ Seeded ${shippingLines.length} Shipping Lines`);

    // 3. Seed Vehicle Master
    const vehicles = readSeedFile('vehicles.seed.json');
    for (const v of vehicles) {
      await VehicleMaster.findOneAndUpdate({ vehicle_number: v.vehicle_number }, v, { upsert: true, new: true });
    }
    console.log(`✅ Seeded ${vehicles.length} Vehicles`);

    // 4. Seed Driver Master
    const drivers = readSeedFile('drivers.seed.json');
    for (const d of drivers) {
      await DriverMaster.findOneAndUpdate({ licence_number: d.licence_number }, d, { upsert: true, new: true });
    }
    console.log(`✅ Seeded ${drivers.length} Drivers`);

    // 5. Seed Location Master
    const locations = readSeedFile('locations.seed.json');
    for (const l of locations) {
      await LocationMaster.findOneAndUpdate({ name: l.name, city: l.city }, l, { upsert: true, new: true });
    }
    console.log(`✅ Seeded ${locations.length} Locations`);

    // 6. Seed Distance Master
    const distances = readSeedFile('distances.seed.json');
    for (const dist of distances) {
      await DistanceMaster.findOneAndUpdate(
        { from_location: dist.from_location, to_location: dist.to_location },
        dist,
        { upsert: true, new: true }
      );
    }
    console.log(`✅ Seeded ${distances.length} Standard Distance Pairs`);

    // 7. Seed Expense Head Master
    const expenseHeads = readSeedFile('expenseHeads.seed.json');
    for (const e of expenseHeads) {
      await ExpenseHeadMaster.findOneAndUpdate({ code: e.code }, e, { upsert: true, new: true });
    }
    console.log(`✅ Seeded ${expenseHeads.length} Expense Heads`);

    // 8. Seed Default System Settings
    await Setting.getSettings();
    console.log('✅ Initialized Global Settings (30 Days Retention)');

    // 9. Seed Default Admin User if none exists
    const existingAdmin = await User.findOne({ email: 'admin@goyamlogistics.com' });
    if (!existingAdmin) {
      await User.create({
        name: 'System Administrator',
        email: 'admin@goyamlogistics.com',
        password: 'Admin@12345',
        role: USER_ROLES.ADMIN,
        phone: '9820012345',
      });
      console.log('✅ Created Default Admin User: admin@goyamlogistics.com (Password: Admin@12345)');
    } else {
      console.log('ℹ️ Default Admin User already exists.');
    }

    console.log('\n🎉 [SEED COMPLETE] All master data and administrator profile seeded successfully!');
  } catch (error) {
    console.error('❌ [SEED FAILED]:', error);
  } finally {
    await mongoose.disconnect();
    console.log('📦 Disconnected from MongoDB Atlas.');
  }
};

runSeeder();
