import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Import Zod Master Schemas
import {
  customerMasterSchema,
  shippingLineMasterSchema,
  vehicleMasterSchema,
  driverMasterSchema,
  locationMasterSchema,
  distanceMasterSchema,
  expenseHeadMasterSchema,
} from '../../server/src/validators/master.validator.js';

const seedsDir = path.resolve(__dirname, '../seeds');

const validateSeedFile = (filename, schema, entityName) => {
  const filePath = path.join(seedsDir, filename);
  const raw = fs.readFileSync(filePath, 'utf8');
  const items = JSON.parse(raw);

  let errors = 0;
  for (const [idx, item] of items.entries()) {
    const parseResult = schema.safeParse(item);
    if (!parseResult.success) {
      console.error(`❌ Validation failed for ${entityName} index ${idx}:`, parseResult.error.format());
      errors++;
    }
  }

  if (errors === 0) {
    console.log(`✅ [VALID] ${entityName} (${filename}): All ${items.length} records conform to schema.`);
  } else {
    console.error(`⚠️ [INVALID] ${entityName} (${filename}): ${errors} record(s) failed validation.`);
  }

  return errors;
};

const runValidator = () => {
  console.log('🔍 [VALIDATION] Verifying Master Seed JSON integrity against Zod schemas...\n');

  let totalErrors = 0;

  totalErrors += validateSeedFile('customers.seed.json', customerMasterSchema, 'Customer Master');
  totalErrors += validateSeedFile('shippingLines.seed.json', shippingLineMasterSchema, 'Shipping Line Master');
  totalErrors += validateSeedFile('vehicles.seed.json', vehicleMasterSchema, 'Vehicle Master');
  totalErrors += validateSeedFile('drivers.seed.json', driverMasterSchema, 'Driver Master');
  totalErrors += validateSeedFile('locations.seed.json', locationMasterSchema, 'Location Master');
  totalErrors += validateSeedFile('distances.seed.json', distanceMasterSchema, 'Distance Master');
  totalErrors += validateSeedFile('expenseHeads.seed.json', expenseHeadMasterSchema, 'Expense Head Master');

  console.log('\n--------------------------------------------------');
  if (totalErrors === 0) {
    console.log('🎉 [ALL PASS] All master seeds are 100% valid and verified!');
  } else {
    console.error(`💥 [FAILED] Found ${totalErrors} schema validation errors.`);
    process.exit(1);
  }
};

runValidator();
