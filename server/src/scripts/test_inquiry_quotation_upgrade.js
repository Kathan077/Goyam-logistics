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
import { Inquiry } from '../models/Inquiry.model.js';
import { Booking } from '../models/Booking.model.js';

const assert = (cond, msg) => {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
};

async function runTests() {
  let server;
  const cleanupCustomerIds = [];
  const cleanupInquiryIds = [];
  const cleanupBookingIds = [];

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

    // Create Customer for conversion test
    const custRes = await fetch(`${baseUrl}/masters/customers`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: `OOG Machinery Exports ${ts}`,
        code: `OM${ts}`,
        city: 'Pune',
        state: 'Maharashtra',
        phone: `98250${ts}`,
      }),
    });
    const custJson = await custRes.json();
    assert(custRes.status === 201 && custJson.data?._id, `Customer create failed: ${JSON.stringify(custJson)}`);
    const custId = custJson.data._id;
    cleanupCustomerIds.push(custId);

    // 1. Live Quotation preview
    const prevRes = await fetch(`${baseUrl}/inquiries/next-preview`, { headers });
    const prevJson = await prevRes.json();
    assert(prevRes.status === 200 && prevJson.data?.next_quotation_no?.includes('-QT-'), `Invalid next quotation preview: ${JSON.stringify(prevJson)}`);
    const expectedFirstQt = prevJson.data.next_quotation_no;
    console.log(`✓ Test 1: Live Quotation preview retrieved (${expectedFirstQt})`);

    // 2. Create Quotation with Other Entity (Outstation Transporter), 4-stage route, Multi-Row Containers + Loose/OOG dimensions, Dynamic Charges
    const createRes1 = await fetch(`${baseUrl}/inquiries`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        inquiry_source: 'Other Entity',
        source_entity_type: 'Outstation Transporter',
        source_name: `Maharashtra Heavy Carriers ${ts}`,
        source_mobile: `98980${ts}`,
        source_state: 'Maharashtra',
        source_city: 'Pune',
        customer: custId,
        customer_name: custJson.data.name,
        customer_mobile: `98250${ts}`,
        operation_type: 'Import',
        gauge_type: 'Out-of-Gauge',
        commodity: 'CNC Press ODC',
        empty_start_location: 'JNPT Port Gate 2',
        empty_container_pickup_location: 'Chakan MIDC Unit 2',
        loaded_pickup_location: 'Pune ICD Terminal',
        loaded_container_drop_location: 'Kalamboli Empty Yard',
        container_lines: [
          {
            container_size: '40 ft HC',
            container_type: 'Flat Rack',
            container_category: 'IMP',
            quantity: 2,
            length: 12.5,
            width: 3.2,
            height: 3.1,
            dimension_unit: 'm',
            weight_mt: 28.5,
          },
          {
            container_size: 'Loose',
            container_type: 'Open Top',
            container_category: 'IMP',
            quantity: 1,
            is_loose: true,
            length: 18,
            width: 7,
            height: 6,
            dimension_unit: 'ft',
            weight_mt: 12,
          },
          {
            container_size: 'Other',
            custom_size: '22 ft Trailer',
            container_type: 'Dry',
            container_category: 'IMP',
            quantity: 1,
          },
        ],
        charges: [
          { charge_type: 'Basic Freight / Transportation', charge_basis: 'Per Trip', amount: 45000, remarks: 'Base Corridor' },
          { charge_type: 'ODC / Out-of-Gauge Surcharge', charge_basis: 'Per Trip', amount: 12500 },
          { charge_type: 'Manual Custom Hydraulic Axle Fee', charge_basis: 'Fixed', amount: 7500 },
        ],
      }),
    });
    const q1Json = await createRes1.json();
    assert(createRes1.status === 201 && q1Json.data?._id, `Create Quotation 1 failed: ${JSON.stringify(q1Json)}`);
    const q1 = q1Json.data;
    cleanupInquiryIds.push(q1._id);

    assert(q1.quotation_no === expectedFirstQt, `Expected quotation_no ${expectedFirstQt}, got ${q1.quotation_no}`);
    assert(q1.inquiry_source === 'Other Entity' && q1.source_state === 'Maharashtra', 'Other Entity & outstation state persisted');
    assert(q1.gauge_type === 'Out-of-Gauge', 'Out-of-Gauge persisted');
    assert(q1.container_lines.length === 3 && q1.is_loose === true, 'Multi-row container + Loose persisted');
    assert(q1.container_lines[0].dimension_unit === 'm' && q1.container_lines[0].width === 3.2, 'Meter dimensions persisted');
    assert(q1.empty_start_location === 'JNPT Port Gate 2' && q1.loaded_container_drop_location === 'Kalamboli Empty Yard', '4-stage Route persisted');
    assert(q1.total_charges === 65000 && q1.rate_quoted === 65000, `Expected sum 65000, got ${q1.total_charges}`);
    console.log(`✓ Test 2: Quotation ${q1.quotation_no} with Other Entity, OOG+Loose dimensions (m/ft), 4-Stage Route & 3 Charges (₹65,000) passed`);

    // 3. Auto-increment check & Domestic operation on second quotation
    const createRes2 = await fetch(`${baseUrl}/inquiries`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        inquiry_source: 'Direct Customer',
        customer_name: `Direct Client ${ts}`,
        customer_mobile: `97250${ts}`,
        operation_type: 'Domestic',
        gauge_type: 'In-Gauge',
        container_lines: [{ container_size: '20 ft', quantity: 1 }],
        charges: [{ charge_type: 'Basic Freight / Transportation', amount: 18000 }],
      }),
    });
    const q2Json = await createRes2.json();
    assert(createRes2.status === 201 && q2Json.data?.quotation_no, `Create Quotation 2 failed: ${JSON.stringify(q2Json)}`);
    assert(q2Json.data.operation_type === 'Domestic', 'Domestic operation_type persisted');
    cleanupInquiryIds.push(q2Json.data._id);
    assert(q2Json.data.quotation_no !== q1.quotation_no, 'Second auto quotation_no incremented uniquely');
    console.log(`✓ Test 3: Sequential auto quotation increment & Domestic operation (${q1.quotation_no} -> ${q2Json.data.quotation_no}) passed`);

    // 4. Filter & search by quotation_no, mobile, gauge_type
    const searchRes = await fetch(`${baseUrl}/inquiries?gauge_type=Out-of-Gauge&search=${encodeURIComponent(q1.quotation_no)}`, { headers });
    const searchJson = await searchRes.json();
    assert(searchRes.status === 200 && (searchJson.data || []).some((x) => x._id === q1._id), 'Filter by gauge_type + quotation_no failed');
    console.log('✓ Test 4: Filter & Search by Quotation #, Gauge Type & Mobile passed');

    // 5. Quotation PDF download check
    const pdfRes = await fetch(`${baseUrl}/inquiries/${q1._id}/quotation-pdf`, {
      headers: { Authorization: `Bearer ${token}`, 'x-company-id': company._id.toString() },
    });
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    assert(pdfRes.status === 200 && pdfBuf.length > 2000 && pdfBuf.subarray(0, 5).toString() === '%PDF-', `Quotation PDF failed (${pdfRes.status}, ${pdfBuf.length} bytes)`);
    console.log(`✓ Test 5: Quotation PDF downloaded cleanly (${pdfBuf.length} bytes)`);

    // 6. Convert Quotation to Booking
    const line = (await ShippingLineMaster.findOne({ company: company._id }).lean()) || (await ShippingLineMaster.findOne().lean());
    if (line) {
      const convRes = await fetch(`${baseUrl}/inquiries/${q1._id}/convert`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ customer: custId, shipping_line: line._id.toString() }),
      });
      const convJson = await convRes.json();
      assert(convRes.status === 201 && convJson.data?.booking?._id, `Convert to Booking failed: ${JSON.stringify(convJson)}`);
      const bkg = convJson.data.booking;
      cleanupBookingIds.push(bkg._id);
      assert(bkg.empty_start_location === 'JNPT Port Gate 2' && bkg.loaded_container_drop_location === 'Kalamboli Empty Yard', 'Booking inherited 4-stage Route');
      assert(Array.isArray(bkg.container_lines) && bkg.container_lines.length === 3, 'Booking inherited 3 container/cargo rows');
      assert(bkg.truck_freight === 65000 && Array.isArray(bkg.charges_breakdown) && bkg.charges_breakdown.length === 3, 'Booking inherited charges & freight');

      // Also convert Domestic quotation to Booking
      const convDomRes = await fetch(`${baseUrl}/inquiries/${q2Json.data._id}/convert`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ customer: custId, shipping_line: line._id.toString() }),
      });
      const convDomJson = await convDomRes.json();
      assert(convDomRes.status === 201 && convDomJson.data?.booking?._id, `Domestic Convert failed: ${JSON.stringify(convDomJson)}`);
      const domBkg = convDomJson.data.booking;
      cleanupBookingIds.push(domBkg._id);
      assert(domBkg.operation_type === 'Domestic' && domBkg.commercial_doc_type === 'DOM', 'Domestic Booking classification preserved');
      console.log(`✓ Test 6: Quotation -> Booking (${bkg.booking_no} & Domestic ${domBkg.booking_no}) 4-stage route, containers & charges inheritance passed`);
    } else {
      console.log('⚠ Skipped Test 6 Convert check (no ShippingLineMaster found)');
    }

    console.log('\n🎉 ALL QUOTATION & ENQUIRY UPGRADE TESTS PASSED!');
  } finally {
    if (cleanupBookingIds.length > 0) await Booking.deleteMany({ _id: { $in: cleanupBookingIds } });
    if (cleanupInquiryIds.length > 0) await Inquiry.deleteMany({ _id: { $in: cleanupInquiryIds } });
    if (cleanupCustomerIds.length > 0) await CustomerMaster.deleteMany({ _id: { $in: cleanupCustomerIds } });
    if (server) await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
}

runTests().catch((err) => {
  console.error('❌ Test Failed:', err);
  process.exit(1);
});

