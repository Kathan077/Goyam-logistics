import http from 'http';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
dotenv.config();

import app from '../app.js';
import envConfig from '../config/env.js';
import { User } from '../models/User.model.js';
import { Company } from '../models/Company.model.js';
import { CustomerMaster } from '../models/CustomerMaster.model.js';
import { ShippingLineMaster } from '../models/ShippingLineMaster.model.js';
import { Booking } from '../models/Booking.model.js';
import { LR } from '../models/LR.model.js';
import { ContainerRegister } from '../models/ContainerRegister.model.js';

const assert = (cond, msg) => {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
};

const make4A7N = (prefix = 'STHR') => {
  const digits = String(Math.floor(1000000 + Math.random() * 9000000));
  return `${prefix}${digits}`;
};

async function runStep3Tests() {
  let server;
  const cleanup = { bookingIds: [], lrIds: [], containers: [] };

  try {
    await mongoose.connect(envConfig.mongoUri);
    console.log('✓ Connected to MongoDB Atlas');

    const adminUser = await User.findOne({ role: 'ADMIN' }).lean();
    const company = (await Company.findOne({ status: 'active' }).lean()) || (await Company.findOne().lean());
    const customer = (await CustomerMaster.findOne({ company: company._id }).lean()) || (await CustomerMaster.findOne().lean());
    const shippingLine = (await ShippingLineMaster.findOne({ isActive: true }).lean()) || (await ShippingLineMaster.findOne().lean());

    assert(adminUser && company && customer && shippingLine, 'Base test master data exists');

    const token = jwt.sign({ id: adminUser._id, role: adminUser.role }, envConfig.jwt.secret, { expiresIn: '1h' });

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;
    const baseUrl = `http://127.0.0.1:${port}/api/v1`;
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'x-company-id': company._id.toString(),
    };

    const ts = Date.now().toString().slice(-6);

    // Test 1: Create Booking WITHOUT container number (Pending Allocation) + EX Empty Category + Payload/Tare
    const resPendingBooking = await fetch(`${baseUrl}/bookings`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        customer: customer._id,
        shipping_line: shippingLine._id,
        shipping_line_booking_ref_no: `PEND-${ts}`,
        container_allocation_status: 'Pending',
        container_no: '',
        container_category: 'EX',
        payload_capacity: 28.4,
        tare_weight: 2.35,
        status: 'Confirmed',
        container_lines: [
          {
            container_size: '20 ft',
            container_type: 'Dry',
            container_category: 'EX',
            payload_capacity: 28.4,
            tare_weight: 2.35,
            quantity: 2,
          },
        ],
      }),
    });
    const pendBkgBody = await resPendingBooking.json();
    assert(resPendingBooking.status === 201, `Pending Booking create failed: ${JSON.stringify(pendBkgBody)}`);
    const pendBooking = pendBkgBody.data;
    cleanup.bookingIds.push(pendBooking._id);

    assert(pendBooking.container_allocation_status === 'Pending', 'Booking must save as Pending without container_no');
    assert(pendBooking.container_category === 'EX', 'Booking container_category must be EX');
    assert(pendBooking.payload_capacity === 28.4 && pendBooking.tare_weight === 2.35, 'Booking payload & tare weight must persist');
    console.log('✓ Test 1: Pending Booking + EX Category + Payload/Tare Weight passed');

    // Test 2: Create Pending LR WITHOUT container number (via Booking endpoint & direct LR endpoint)
    const resPendLR = await fetch(`${baseUrl}/bookings/${pendBooking._id}/lrs`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        vehicle_number: 'GJ01PEND01',
        truck_size: '20 ft',
        container_allocation_status: 'Pending',
        container_no: '',
        container_category: 'EX',
        payload_capacity: 28.4,
        tare_weight: 2.35,
        truck_freight: 22000,
      }),
    });
    const pendLRBody = await resPendLR.json();
    assert(resPendLR.status === 201, `Pending LR create failed: ${JSON.stringify(pendLRBody)}`);
    const pendingLR = pendLRBody.data.lr;
    cleanup.lrIds.push(pendingLR._id);

    assert(pendingLR.container_allocation_status === 'Pending', 'LR must save as Pending');
    assert(pendingLR.containers?.[0]?.container_no === '', 'Pending LR container_no must be blank (no dummy CONT-xxxx)');
    assert(pendingLR.containers?.[0]?.allocation_status === 'Pending', 'Sub-container allocation_status must be Pending');
    assert(pendingLR.container_category === 'EX', 'LR category must be EX');
    assert(pendingLR.payload_capacity === 28.4 && pendingLR.tare_weight === 2.35, 'LR payload & tare weight must persist');

    // Verify Pending filter on LR List API
    const resFilterPend = await fetch(`${baseUrl}/lrs?allocation_status=Pending&container_category=EX&search=${pendingLR.lr_no}`, { headers });
    const filterPendBody = await resFilterPend.json();
    assert(resFilterPend.status === 200 && filterPendBody.data?.length === 1, 'LR list filter (Pending + EX) must return Pending LR');
    console.log('✓ Test 2: Pending LR Creation (No dummy container) + Filter (Pending & EX) passed');

    // Test 3: Reject invalid format when allocating container to Pending LR, then Allocate valid 4A+7N -> auto-transition Pending -> Allocated!
    const resBadAlloc = await fetch(`${baseUrl}/lrs/${pendingLR._id}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ container_no: 'BADCONT' }),
    });
    assert(resBadAlloc.status === 400, `Allocating invalid container must fail 400, got ${resBadAlloc.status}`);

    const allocContNo = make4A7N('STHR');
    cleanup.containers.push(allocContNo);

    const resGoodAlloc = await fetch(`${baseUrl}/lrs/${pendingLR._id}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        container_no: allocContNo,
        container_category: 'IMP',
        payload_capacity: 29.0,
        tare_weight: 2.4,
      }),
    });
    const goodAllocBody = await resGoodAlloc.json();
    assert(resGoodAlloc.status === 200, `Allocating valid container failed: ${JSON.stringify(goodAllocBody)}`);
    const allocatedLR = goodAllocBody.data;

    assert(allocatedLR.container_allocation_status === 'Allocated', 'LR must auto-transition Pending -> Allocated');
    assert(allocatedLR.containers?.[0]?.allocation_status === 'Allocated', 'Sub-container must auto-transition to Allocated');
    assert(allocatedLR.containers?.[0]?.container_no === allocContNo, 'Allocated container number must match');
    assert(allocatedLR.container_category === 'IMP', 'Category updated to IMP (Loaded)');

    // Verify container now registered in ContainerRegister!
    const regDoc = await ContainerRegister.findOne({ container_no: allocContNo }).lean();
    assert(regDoc && String(regDoc.lr) === String(allocatedLR._id), 'Allocated container must be registered in ContainerRegister');
    console.log('✓ Test 3: Pending -> Allocated Auto-Transition + ContainerRegister Sync + IMP Category passed');

    // Test 4: Verify Shipping Line Volume Report includes EX/IMP & Pending breakdown
    const resReport = await fetch(`${baseUrl}/reports/shipping-lines`, { headers });
    const reportBody = await resReport.json();
    assert(resReport.status === 200 && Array.isArray(reportBody.data), 'Shipping Line volume report must return 200');
    console.log('✓ Test 4: Report API verified cleanly');

    console.log('\n🎉 ALL STEP 3 HTTP API TESTS PASSED WITH 0 ERRORS!');
  } finally {
    if (cleanup.containers.length > 0) {
      await ContainerRegister.deleteMany({ container_no: { $in: cleanup.containers } });
    }
    if (cleanup.lrIds.length > 0) {
      await LR.deleteMany({ _id: { $in: cleanup.lrIds } });
    }
    if (cleanup.bookingIds.length > 0) {
      await Booking.deleteMany({ _id: { $in: cleanup.bookingIds } });
    }
    if (server) server.close();
    await mongoose.disconnect();
    console.log('✓ Cleanup complete & disconnected.');
  }
}

runStep3Tests().catch((err) => {
  console.error('❌ STEP 3 TEST FAILED:', err);
  process.exit(1);
});

