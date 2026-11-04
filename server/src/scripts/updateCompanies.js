import mongoose from 'mongoose';
import envConfig from '../config/env.js';
import { Company } from '../models/Company.model.js';
import { DEFAULT_COMPANIES } from '../services/company.service.js';

async function main() {
  try {
    await mongoose.connect(envConfig.mongoUri);
    console.log('Connected to MongoDB Atlas');

    const existing = await Company.find({}).sort({ createdAt: 1 });
    console.log(`Found ${existing.length} existing companies.`);

    if (existing.length === 0) {
      await Company.insertMany(DEFAULT_COMPANIES);
      console.log('Inserted default companies.');
    } else {
      for (let i = 0; i < existing.length && i < DEFAULT_COMPANIES.length; i++) {
        await Company.findByIdAndUpdate(existing[i]._id, { $set: DEFAULT_COMPANIES[i] });
        console.log(`Updated ${existing[i]._id} -> ${DEFAULT_COMPANIES[i].name}`);
      }
    }

    const all = await Company.find({});
    console.log('Current companies in DB:');
    all.forEach((c) => console.log(`- [${c.code}] ${c.name} (${c.type})`));

    process.exit(0);
  } catch (err) {
    console.error('Error updating companies:', err);
    process.exit(1);
  }
}

main();
