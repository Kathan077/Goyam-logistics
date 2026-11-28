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
import { Inquiry } from '../models/Inquiry.model.js';

const assert = (cond, msg) => {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
};

async function runStep5Tests() {
  let server;
  const cleanup = { inquiryIds: [], bookingIds: [], userIds: [] };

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

    // 1. Validation: Reject invalid inquiry_source
    const invalidRes = await fetch(`${baseUrl}/inquiries`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        inquiry_source: 'WalkIn',
        customer_name: `Invalid Test ${ts}`,
      }),
    });
    assert(invalidRes.status === 400, `Invalid inquiry_source rejected with 400 (got ${invalidRes.status})`);
    console.log('✓ 1. Validated inquiry_source strictly requires CHA or Forwarder');

    // 2. Create Inquiry with CHA source
    const chaRes = await fetch(`${baseUrl}/inquiries`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        inquiry_source: 'CHA',
        source_name: `Desai Customs CHA ${ts}`,
        source_contact: '9825011122',
        customer: customer._id,
        operation_type: 'Export',
        container_size: '40 ft',
        container_type: 'Dry',
        container_category: 'IMP',
        container_quantity: 2,
        pickup_location: 'Sanand Plant',
        drop_location: 'Mundra CT2 Terminal',
        commodity: 'Ceramic Tiles',
        rate_quoted: 31500,
        financial_year: '27-28',
        remarks: 'Priority CHA inquiry',
      }),
    });
    const chaJson = await chaRes.json();
    assert(chaRes.ok && chaJson.success, `CHA inquiry created: ${chaJson.message}`);
    const chaInq = chaJson.data;
    cleanup.inquiryIds.push(chaInq._id);
    assert(chaInq.inquiry_source === 'CHA', 'CHA inquiry_source persisted');
    assert(chaInq.inquiry_no?.startsWith('INQ-'), `Auto inquiry_no generated: ${chaInq.inquiry_no}`);
    assert(chaInq.financial_year === '27-28', 'Manual financial_year persisted');
    console.log(`✓ 2. Created CHA Inquiry ${chaInq.inquiry_no}`);

    // 3. Create Inquiry with Forwarder source (Import, manual customer name)
    const fwdRes = await fetch(`${baseUrl}/inquiries`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        inquiry_source: 'Forwarder',
        source_name: `Global Ocean Forwarders ${ts}`,
        source_contact: 'ops@gofwd.in',
        customer_name: `Prospect Imp Client ${ts}`,
        operation_type: 'Import',
        container_size: '20 ft',
        container_type: 'Dry',
        container_category: 'EX',
        container_quantity: 1,
        pickup_location: 'Mundra CFS',
        drop_location: 'Ahmedabad ICD',
        rate_quoted: 22000,
      }),
    });
    const fwdJson = await fwdRes.json();
    assert(fwdRes.ok && fwdJson.success, `Forwarder inquiry created: ${fwdJson.message}`);
    const fwdInq = fwdJson.data;
    cleanup.inquiryIds.push(fwdInq._id);
    assert(fwdInq.inquiry_source === 'Forwarder', 'Forwarder inquiry_source persisted');
    console.log(`✓ 3. Created Forwarder Inquiry ${fwdInq.inquiry_no}`);

    // 4. Filter by inquiry_source & Inspect single inquiry
    const filterChaRes = await fetch(`${baseUrl}/inquiries?inquiry_source=CHA&search=${encodeURIComponent(ts)}`, { headers });
    const filterChaJson = await filterChaRes.json();
    assert(filterChaRes.ok && (filterChaJson.data || []).some((x) => x._id === chaInq._id), 'CHA filter includes CHA inquiry');
    assert((filterChaJson.data || []).every((x) => x.inquiry_source === 'CHA'), 'CHA filter excludes Forwarder inquiries');

    const filterFwdRes = await fetch(`${baseUrl}/inquiries?inquiry_source=Forwarder&search=${encodeURIComponent(ts)}`, { headers });
    const filterFwdJson = await filterFwdRes.json();
    assert(filterFwdRes.ok && (filterFwdJson.data || []).some((x) => x._id === fwdInq._id), 'Forwarder filter includes Forwarder inquiry');

    const getOneRes = await fetch(`${baseUrl}/inquiries/${chaInq._id}`, { headers });
    const getOneJson = await getOneRes.json();
    assert(getOneRes.ok && getOneJson.data?.inquiry_source === 'CHA', 'GET /:id returns inquiry_source cleanly');

    // 5. Edit & Save persistence
    const editRes = await fetch(`${baseUrl}/inquiries/${fwdInq._id}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        status: 'Quoted',
        rate_quoted: 24500,
        inquiry_source: 'CHA',
      }),
    });
    const editJson = await editRes.json();
    assert(editRes.ok && editJson.data?.status === 'Quoted' && editJson.data?.rate_quoted === 24500, 'PUT /inquiries/:id updates status & rate');
    assert(editJson.data?.inquiry_source === 'CHA', 'PUT updates inquiry_source cleanly');
    console.log('✓ 4. Verified Inquiry Filters (CHA/Forwarder), View (GET /:id), and Edit (PUT /:id)');

    // 6. Stats & Convert to Booking
    const statsRes = await fetch(`${baseUrl}/inquiries/stats`, { headers });
    const statsJson = await statsRes.json();
    assert(statsRes.ok && typeof statsJson.data?.chaCount === 'number' && typeof statsJson.data?.forwarderCount === 'number', 'Stats returns CHA/Forwarder breakdown');

    const convRes = await fetch(`${baseUrl}/inquiries/${chaInq._id}/convert`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        shipping_line: shippingLine._id,
        status: 'Confirmed',
      }),
    });
    const convJson = await convRes.json();
    assert(convRes.ok && convJson.success, `Convert to Booking succeeded: ${convJson.message}`);
    const convertedBooking = convJson.data?.booking;
    if (convertedBooking?._id) cleanup.bookingIds.push(convertedBooking._id);
    assert(convJson.data?.inquiry?.status === 'Converted', 'Inquiry status marked Converted');
    assert(convJson.data?.inquiry?.linked_booking_no === convertedBooking?.booking_no, 'Linked booking number recorded on Inquiry');

    const blockDelConverted = await fetch(`${baseUrl}/inquiries/${chaInq._id}`, { method: 'DELETE', headers });
    assert(blockDelConverted.status === 400, 'Deleting a Converted inquiry linked to a Booking is safely blocked');
    console.log(`✓ 5. Verified Convert to Booking (${convertedBooking?.booking_no}) & delete guard`);

    // 7. Permission Guard Check (non-admin without inquiries permission gets 403)
    const restrictedUser = await User.create({
      name: `NoInqStaff ${ts}`,
      email: `noinq.${ts}@goyamtest.local`,
      password: 'password123',
      role: 'EMPLOYEE',
      permissions: { modules: { dashboard: true, inquiries: false, bookings: true } },
    });
    cleanup.userIds.push(restrictedUser._id);
    const restrictedToken = jwt.sign({ id: restrictedUser._id, role: restrictedUser.role }, envConfig.jwt.secret, { expiresIn: '1h' });
    const deniedRes = await fetch(`${baseUrl}/inquiries`, {
      headers: { Authorization: `Bearer ${restrictedToken}`, 'x-company-id': company._id.toString() },
    });
    assert(deniedRes.status === 403, `Non-admin without inquiries permission blocked with 403 (got ${deniedRes.status})`);
    console.log('✓ 6. Verified module-level Inquiry access control (403 for unauthorized staff)');

    // 8. Delete unconverted Inquiry
    const delRes = await fetch(`${baseUrl}/inquiries/${fwdInq._id}`, { method: 'DELETE', headers });
    assert(delRes.ok, 'DELETE unconverted inquiry succeeded');
    console.log('✓ 7. Verified DELETE /api/v1/inquiries/:id');

    console.log('\n🎉 ALL STEP 5 API TESTS PASSED SUCCESSFULLY!');
  } finally {
    if (cleanup.inquiryIds.length) {
      await Inquiry.deleteMany({ _id: { $in: cleanup.inquiryIds } });
    }
    if (cleanup.bookingIds.length) {
      await Booking.deleteMany({ _id: { $in: cleanup.bookingIds } });
    }
    if (cleanup.userIds.length) {
      await User.deleteMany({ _id: { $in: cleanup.userIds } });
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
    console.log('✓ Cleaned up Step 5 test fixtures & disconnected');
  }
}

runStep5Tests().catch((err) => {
  console.error('❌ STEP 5 TEST ERROR:', err);
  process.exit(1);
});

