import http from 'http';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
dotenv.config();

import app from '../app.js';
import envConfig from '../config/env.js';
import { User } from '../models/User.model.js';
import { Company } from '../models/Company.model.js';
import { DistanceMaster } from '../models/DistanceMaster.model.js';

const assert = (cond, msg) => {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
};

async function runTests() {
  let server;
  const createdRouteIds = [];

  try {
    await mongoose.connect(envConfig.mongoUri);
    console.log('✓ Connected to MongoDB Atlas');

    const adminUser = await User.findOne({ role: 'ADMIN' }).lean();
    const company1 = await Company.findOne({ isActive: true }).lean();
    assert(adminUser && company1, 'Admin user and active Company must exist');

    const token = jwt.sign(
      { id: adminUser._id, role: adminUser.role },
      envConfig.jwt.secret,
      { expiresIn: '1h' }
    );

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;
    const baseUrl = `http://localhost:${port}/api/v1`;
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'x-company-id': company1._id.toString(),
    };

    const ts = Date.now().toString().slice(-5);

    // 1. Create Export 4-stage corridor without specifying legacy from_location/to_location
    const r1Res = await fetch(`${baseUrl}/masters/distances`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        operation_type: 'Export',
        route_code: `EXP-${ts}`,
        empty_start_location: `Sanand Hub ${ts}`,
        empty_container_pickup_location: `ICD Khodiyar Yard ${ts}`,
        loaded_pickup_location: `Hazira Factory ${ts}`,
        loaded_container_drop_location: `JNPT Terminal ${ts}`,
        pickup_locations: [
          { location: `Sanand Hub ${ts}`, address: 'Gate 1', notes: 'Empty Start' },
          { location: `ICD Khodiyar Yard ${ts}`, address: 'Yard Gate B', notes: 'Empty Container Pickup' },
        ],
        drop_locations: [
          { location: `Hazira Factory ${ts}`, address: 'Plant 2', notes: 'Loaded Pickup' },
          { location: `JNPT Terminal ${ts}`, address: 'NSICT', notes: 'Loaded Container Drop' },
        ],
        distance_km: 410,
        toll_charges: 1450,
        estimated_duration_hours: 8.5,
      }),
    });
    const r1Json = await r1Res.json();
    assert(r1Res.status === 201 && r1Json.data?._id, `Route 1 creation failed: ${JSON.stringify(r1Json)}`);
    createdRouteIds.push(r1Json.data._id);
    assert(
      r1Json.data.from_location === `Sanand Hub ${ts}` &&
        r1Json.data.to_location === `JNPT Terminal ${ts}` &&
        r1Json.data.route_name.includes(`ICD Khodiyar Yard ${ts}`),
      'Auto-derived from_location, to_location, and route_name failed'
    );

    // 2. Create second corridor sharing SAME origin & destination but DIFFERENT Stage 2 & Stage 3 intermediate stops
    const r2Res = await fetch(`${baseUrl}/masters/distances`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        route_name: `Via Baroda Bypass ${ts}`,
        operation_type: 'Export',
        empty_start_location: `Sanand Hub ${ts}`,
        empty_container_pickup_location: `Baroda ICD ${ts}`,
        loaded_pickup_location: `Bharuch Unit ${ts}`,
        loaded_container_drop_location: `JNPT Terminal ${ts}`,
        distance_km: 435,
        toll_charges: 1600,
      }),
    });
    const r2Json = await r2Res.json();
    assert(r2Res.status === 201 && r2Json.data?._id, `Route 2 with alternate intermediate stops failed: ${JSON.stringify(r2Json)}`);
    createdRouteIds.push(r2Json.data._id);

    // 3. Search by intermediate Stage 2 name & verify match
    const searchRes = await (
      await fetch(`${baseUrl}/masters/distances?operation_type=Export&search=${encodeURIComponent(`ICD Khodiyar Yard ${ts}`)}`, {
        headers,
      })
    ).json();
    assert(
      Array.isArray(searchRes.data) && searchRes.data.some((d) => String(d._id) === String(r1Json.data._id)),
      'Search by intermediate Stage 2 location must return the matching 4-stage corridor'
    );

    console.log(`✓ 4-Stage Route & Location Master API verified (${r1Json.data.route_name} & ${r2Json.data.route_name})`);
  } finally {
    if (createdRouteIds.length > 0) {
      await DistanceMaster.deleteMany({ _id: { $in: createdRouteIds } });
    }
    if (server) server.close();
    await mongoose.disconnect();
  }
}

runTests().catch((err) => {
  console.error('❌ TEST FAILED:', err);
  process.exit(1);
});
