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
import { ConsignorConsigneeMaster } from '../models/ConsignorConsigneeMaster.model.js';
import { ShippingLineMaster } from '../models/ShippingLineMaster.model.js';
import { Booking } from '../models/Booking.model.js';
import { LR } from '../models/LR.model.js';

const assert = (cond, msg) => {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
};

async function runTests() {
  let server;
  const cleanupCustIds = [];
  const cleanupCCIds = [];
  const cleanupBookingIds = [];
  const cleanupLrIds = [];

  try {
    await mongoose.connect(envConfig.mongoUri);
    console.log('✓ Connected to MongoDB Atlas');

    const adminUser = await User.findOne({ role: 'ADMIN' }).lean();
    const company = (await Company.findOne({ isActive: true }).lean()) || (await Company.findOne().lean());
    assert(adminUser && company, 'Admin user and active Company must exist');

    const token = jwt.sign({ id: adminUser._id, role: adminUser.role }, envConfig.jwt.secret, { expiresIn: '1h' });
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'x-company-id': company._id.toString(),
    };

    const ts = Date.now().toString().slice(-5);

    // 1. Create Customer "Lok Katha Pvt Ltd"
    const custRes = await fetch(`${baseUrl}/masters/customers`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: `Lok Katha Pvt Ltd ${ts}`,
        code: `LK${ts}`,
        city: 'Ahmedabad',
        state: 'Gujarat',
        address: 'Corporate House, SG Highway',
      }),
    });
    const custJson = await custRes.json();
    assert(custRes.status === 201 && custJson.data?._id, `Customer create failed: ${JSON.stringify(custJson)}`);
    const custId = custJson.data._id;
    cleanupCustIds.push(custId);

    // 2. Create multiple Consignors & Consignees under Lok Katha Pvt Ltd + 1 LR-only standalone Consignee
    const ccPayloads = [
      {
        party_role: 'Consignor',
        name: `Lok Katha Sanand Works ${ts}`,
        customer_id: custId,
        address: 'Plot 14, GIDC Phase 2, Sanand',
        city: 'Sanand',
        state: 'Gujarat',
        pincode: '382110',
        gstin: '24AABCL1111F1Z1',
        mobile: '9825010101',
      },
      {
        party_role: 'Consignee',
        name: `Lok Katha Chakan Depot ${ts}`,
        customer_id: custId,
        address: 'Sector 8, Chakan MIDC',
        city: 'Pune',
        state: 'Maharashtra',
        pincode: '410501',
        gstin: '27AABCL2222F1Z2',
        mobile: '9825020202',
      },
      {
        party_role: 'Consignee',
        name: `LR Standalone Port Warehouse ${ts}`,
        lr_only: true,
        address: 'Plot 88, CFS Zone, Mundra Port',
        city: 'Mundra',
        state: 'Gujarat',
        pincode: '370421',
        gstin: '24AABCS3333F1Z3',
        mobile: '9825030303',
      },
    ];

    const createdCCs = [];
    for (const body of ccPayloads) {
      const r = await fetch(`${baseUrl}/masters/consignors`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });
      const j = await r.json();
      assert(r.status === 201 && j.data?._id, `Create Consignor/Consignee failed: ${JSON.stringify(j)}`);
      cleanupCCIds.push(j.data._id);
      createdCCs.push(j.data);
    }
    const [ccConsignor, ccConsignee, ccLrOnly] = createdCCs;
    console.log('✓ Test 1: Multiple Consignor/Consignee parties created for Customer & LR Standalone');

    // 3. Query by customer_id & verify getCustomerById populates consignor_consignees
    const [byCustRes, custDetailRes] = await Promise.all([
      fetch(`${baseUrl}/masters/consignors?customer_id=${custId}`, { headers }).then((r) => r.json()),
      fetch(`${baseUrl}/masters/customers/${custId}`, { headers }).then((r) => r.json()),
    ]);
    assert((byCustRes.data || []).length === 2, `Expected 2 parties linked to Customer, got ${(byCustRes.data || []).length}`);
    assert((custDetailRes.data?.consignor_consignees || []).length === 2, 'Customer detail returned linked consignor_consignees');
    console.log('✓ Test 2: Customer -> Multiple Consignors/Consignees fetch & sync passed');

    // 4. Booking + LR automatic address & GSTIN pickup from ConsignorConsigneeMaster
    const line = (await ShippingLineMaster.findOne({ company: company._id }).lean()) || (await ShippingLineMaster.findOne().lean());
    if (line) {
      const bRes = await fetch(`${baseUrl}/bookings`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          shipping_line: line._id.toString(),
          customer: custId,
          book_type: 'Containerized',
          operation_type: 'Domestic',
          consignor_id: ccConsignor._id,
          consignor: ccConsignor.name,
          consignee_id: ccConsignee._id,
          consignee: ccConsignee.name,
          status: 'Confirmed',
          container_lines: [{ container_size: '20 ft', quantity: 1 }],
        }),
      });
      const bJson = await bRes.json();
      const bkg = bJson.data?.booking || bJson.data;
      assert(bRes.status === 201 && bkg?._id, `Booking create failed: ${JSON.stringify(bJson)}`);
      cleanupBookingIds.push(bkg._id);
      assert(bkg.consignor_address.includes('Sanand') && bkg.consignor_gstin === '24AABCL1111F1Z1', 'Booking auto-filled Consignor Address & GSTIN from Master');
      assert(bkg.consignee_address.includes('Chakan MIDC') && bkg.consignee_gstin === '27AABCL2222F1Z2', 'Booking auto-filled Consignee Address & GSTIN from Master');

      // Now create LR overriding Consignee with LR Standalone Master record -> verify LR grabs LR Standalone full address!
      const lrRes = await fetch(`${baseUrl}/lrs`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          booking: bkg._id,
          planned_date: new Date().toISOString(),
          vehicle_type: 'Own',
          vehicle_number: `GJ01CC${ts}`.slice(0, 12),
          truck_size: '20 ft',
          container_allocation_status: 'Pending',
          containers: [{ container_size: '20 ft', allocation_status: 'Pending' }],
          consignee_id: ccLrOnly._id,
          consignee: ccLrOnly.name,
        }),
      });
      const lrJson = await lrRes.json();
      const lr = lrJson.data?.lr || lrJson.data;
      assert(lrRes.status === 201 && lr?._id, `LR create failed: ${JSON.stringify(lrJson)}`);
      cleanupLrIds.push(lr._id);
      assert(lr.consignor_address.includes('Sanand') && lr.consignor_gstin === '24AABCL1111F1Z1', 'LR inherited Consignor Address & GSTIN from Booking');
      assert(lr.consignee_address.includes('Mundra Port') && lr.consignee_gstin === '24AABCS3333F1Z3', 'LR auto-picked LR-Standalone Consignee Address & GSTIN from Master');

      // Download LR PDF cleanly
      const pdfRes = await fetch(`${baseUrl}/lrs/${lr._id}/pdf?copy=COMPANY`, {
        headers: { Authorization: `Bearer ${token}`, 'x-company-id': company._id.toString() },
      });
      const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
      assert(pdfRes.status === 200 && pdfBuf.length > 2500 && pdfBuf.subarray(0, 5).toString() === '%PDF-', 'LR PDF generated cleanly');
      console.log(`✓ Test 3: Booking (${bkg.booking_no}) & LR (${lr.lr_no}) Consignor/Consignee Master Address pickup + LR PDF (${pdfBuf.length} bytes) passed`);
    } else {
      console.log('⚠ Skipped Booking/LR check because no ShippingLineMaster found');
    }

    console.log('\n🎉 ALL CONSIGNOR / CONSIGNEE MASTER & LR AUTO-ADDRESS TESTS PASSED!');
  } finally {
    if (cleanupLrIds.length > 0) await LR.deleteMany({ _id: { $in: cleanupLrIds } });
    if (cleanupBookingIds.length > 0) await Booking.deleteMany({ _id: { $in: cleanupBookingIds } });
    if (cleanupCCIds.length > 0) await ConsignorConsigneeMaster.deleteMany({ _id: { $in: cleanupCCIds } });
    if (cleanupCustIds.length > 0) await CustomerMaster.deleteMany({ _id: { $in: cleanupCustIds } });
    if (server) await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
}

runTests().catch((err) => {
  console.error('❌ Test Failed:', err);
  process.exit(1);
});

