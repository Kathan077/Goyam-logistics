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

const make4A7N = (prefix = 'STWO') => {
  const digits = String(Math.floor(1000000 + Math.random() * 9000000));
  return `${prefix}${digits}`;
};

async function runStep2Tests() {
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
    const futureValidDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const pastExpiredDate = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString();

    // Test 1: Import Booking -> BE Classification + Valid Date + Shipping Line Seal No
    const resImpBooking = await fetch(`${baseUrl}/bookings`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        customer: customer._id,
        shipping_line: shippingLine._id,
        shipping_line_booking_ref_no: `IMP-${ts}`,
        book_type: 'Container Import',
        operation_type: 'Import',
        commercial_doc_no: `BE/2026/${ts}`,
        commercial_doc_date: new Date().toISOString(),
        booking_validation_date: futureValidDate,
        shipping_line_seal_no: `SLIMP${ts}`,
        status: 'Confirmed',
        container_lines: [{ container_size: '20 ft', container_type: 'Dry', quantity: 2 }],
      }),
    });
    const impBody = await resImpBooking.json();
    assert(resImpBooking.status === 201, `Import Booking failed: ${JSON.stringify(impBody)}`);
    const impBooking = impBody.data;
    cleanup.bookingIds.push(impBooking._id);

    assert(impBooking.operation_type === 'Import', 'Operation type must be Import');
    assert(impBooking.commercial_doc_type === 'BE', 'Import must classify commercial_doc_type as BE');
    assert(impBooking.commercial_doc_no === `BE/2026/${ts}` && impBooking.be_invoice_no === `BE/2026/${ts}`, 'BE doc no synced');
    assert(impBooking.shipping_line_seal_no === `SLIMP${ts}` && impBooking.seal_no === `SLIMP${ts}`, 'Shipping line seal synced');
    assert(impBooking.booking_validity_status === 'Valid', `Expected Valid, got ${impBooking.booking_validity_status}`);
    console.log('✓ Test 1: Import Booking (BE Classification, Valid Date, Shipping Line Seal) passed');

    // Test 2: Export Booking -> SB Classification + Expired Validation Date
    const resExpBooking = await fetch(`${baseUrl}/bookings`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        customer: customer._id,
        shipping_line: shippingLine._id,
        shipping_line_booking_ref_no: `EXP-${ts}`,
        book_type: 'Container Export',
        operation_type: 'Export',
        commercial_doc_no: `SB/2026/${ts}`,
        booking_validation_date: pastExpiredDate,
        shipping_line_seal_no: `SLEXP${ts}`,
        status: 'Confirmed',
        container_lines: [{ container_size: '20 ft', container_type: 'Dry', quantity: 1 }],
      }),
    });
    const expBody = await resExpBooking.json();
    assert(resExpBooking.status === 201, `Export Booking failed: ${JSON.stringify(expBody)}`);
    const expBooking = expBody.data;
    cleanup.bookingIds.push(expBooking._id);

    assert(expBooking.operation_type === 'Export', 'Operation type must be Export');
    assert(expBooking.commercial_doc_type === 'SB', 'Export must classify commercial_doc_type as SB');
    assert(expBooking.booking_validity_status === 'Expired', `Expected Expired, got ${expBooking.booking_validity_status}`);
    console.log('✓ Test 2: Export Booking (SB Classification & Expired Date status) passed');

    // Test 3: Booking List Filters (operation_type & validity)
    const resValidFilter = await fetch(`${baseUrl}/bookings?operation_type=Import&validity=valid&search=IMP-${ts}`, { headers });
    const validFilterBody = await resValidFilter.json();
    assert(resValidFilter.status === 200 && validFilterBody.data?.length === 1, 'Import + valid filter must match 1 record');

    const resExpiredFilter = await fetch(`${baseUrl}/bookings?operation_type=Export&validity=expired&search=EXP-${ts}`, { headers });
    const expiredFilterBody = await resExpiredFilter.json();
    assert(resExpiredFilter.status === 200 && expiredFilterBody.data?.length === 1, 'Export + expired filter must match 1 record');
    console.log('✓ Test 3: Booking List Filters (Import/Export & Valid/Expired) passed');

    // Test 4: Carry-Forward from Import Booking to LR + Update LR Operation Type to Export -> SB
    const cont1 = make4A7N('STWO');
    cleanup.containers.push(cont1);

    const resLR = await fetch(`${baseUrl}/bookings/${impBooking._id}/lrs`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        vehicle_number: 'GJ01STEP22',
        truck_size: '20 ft',
        container_no: cont1,
        container_size: '20 ft',
        container_type: 'Dry',
        truck_freight: 28000,
      }),
    });
    const lrBody = await resLR.json();
    assert(resLR.status === 201, `LR creation failed: ${JSON.stringify(lrBody)}`);
    const createdLR = lrBody.data.lr;
    cleanup.lrIds.push(createdLR._id);

    assert(createdLR.operation_type === 'Import' && createdLR.commercial_doc_type === 'BE', 'LR must inherit Import & BE from booking');
    assert(createdLR.shipping_line_seal_no === `SLIMP${ts}`, 'LR must inherit Shipping Line Seal No from booking');
    assert(createdLR.containers?.[0]?.seal_no === `SLIMP${ts}`, 'LR container seal_no must sync with shipping_line_seal_no');

    // Switch LR to Export & update Shipping Line Seal
    const resLRUpd = await fetch(`${baseUrl}/lrs/${createdLR._id}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        operation_type: 'Export',
        commercial_doc_no: `SB-UPD-${ts}`,
        shipping_line_seal_no: `SLNEW${ts}`,
      }),
    });
    const lrUpdBody = await resLRUpd.json();
    assert(resLRUpd.status === 200, `LR update failed: ${JSON.stringify(lrUpdBody)}`);
    assert(lrUpdBody.data.commercial_doc_type === 'SB', 'Updating LR to Export must auto-classify commercial_doc_type to SB');
    assert(lrUpdBody.data.shipping_line_seal_no === `SLNEW${ts}`, 'Updating LR shipping_line_seal_no must persist');
    console.log('✓ Test 4: LR Inherited Fields (BE/SB & Shipping Line Seal) & Update passed');

    console.log('\n🎉 ALL STEP 2 HTTP API TESTS PASSED WITH 0 ERRORS!');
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

runStep2Tests().catch((err) => {
  console.error('❌ STEP 2 TEST FAILED:', err);
  process.exit(1);
});

