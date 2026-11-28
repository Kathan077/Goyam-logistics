import http from 'http';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
dotenv.config();

import app from '../app.js';
import envConfig from '../config/env.js';
import { User } from '../models/User.model.js';
import { Company } from '../models/Company.model.js';
import { ShippingLineMaster } from '../models/ShippingLineMaster.model.js';
import { CustomerMaster } from '../models/CustomerMaster.model.js';
import { Booking } from '../models/Booking.model.js';
import { LR } from '../models/LR.model.js';
import { ContainerRegister } from '../models/ContainerRegister.model.js';
import { validateIsoContainer } from '../utils/isoContainerValidator.js';

const assert = (cond, msg) => {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
};

const random4Letters = () => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  return Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
};

const make4A7N = (prefix) => {
  const p = prefix || random4Letters();
  const digits = String(Math.floor(1000000 + Math.random() * 9000000));
  return `${p}${digits}`;
};

async function runStep1Tests() {
  let server;
  const cleanup = { customerIds: [], bookingIds: [], lrIds: [], containers: [] };

  try {
    await mongoose.connect(envConfig.mongoUri);
    console.log('✓ Connected to MongoDB Atlas');

    const adminUser = await User.findOne({ role: 'ADMIN' }).lean();
    const company = (await Company.findOne({ status: 'active' }).lean()) || (await Company.findOne().lean());
    const shippingLine =
      (await ShippingLineMaster.findOne({ isActive: true }).lean()) ||
      (await ShippingLineMaster.findOne().lean());

    assert(adminUser, 'Admin user exists');
    assert(company, 'Company exists');
    assert(shippingLine, 'Shipping line exists');

    const token = jwt.sign({ id: adminUser._id, role: adminUser.role }, envConfig.jwt.secret, {
      expiresIn: '1h',
    });

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;
    const baseUrl = `http://127.0.0.1:${port}/api/v1`;
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'x-company-id': company._id.toString(),
    };

    console.log(`✓ Ephemeral HTTP API server started at ${baseUrl}`);

    // 1. Direct Container Format Validation tests (2.7)
    assert(validateIsoContainer('ABCD1234567').isValid === true, 'ABCD1234567 must be accepted');
    assert(validateIsoContainer('AB123456789').isValid === false, '2 letters + 9 digits must fail');
    assert(validateIsoContainer('ABCD123456').isValid === false, '10 chars must fail');
    assert(validateIsoContainer('12341234567').isValid === false, '11 digits must fail');
    assert(validateIsoContainer('ABCD123456X').isValid === false, 'Letter at end must fail');
    console.log('✓ Test 1: Container 4A+7N validator unit checks passed (ABCD1234567 accepted, invalid rejected)');

    // 2. Customer Referred By HTTP API Tests (2.4)
    const ts = Date.now().toString().slice(-6);
    const resCustA = await fetch(`${baseUrl}/masters/customers`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: `Step1 Ref A ${ts}`, code: `REFA${ts}`, city: 'Ahmedabad' }),
    });
    const custABody = await resCustA.json();
    assert(resCustA.status === 201 && custABody.data?._id, `Customer A create failed: ${JSON.stringify(custABody)}`);
    cleanup.customerIds.push(custABody.data._id);

    const resCustB = await fetch(`${baseUrl}/masters/customers`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: `Step1 Ref B ${ts}`,
        code: `REFB${ts}`,
        city: 'Mundra',
        referred_by: custABody.data._id,
      }),
    });
    const custBBody = await resCustB.json();
    assert(resCustB.status === 201, `Customer B create failed: ${JSON.stringify(custBBody)}`);
    assert(
      custBBody.data.referred_by?._id === custABody.data._id &&
        custBBody.data.referred_by_name === custABody.data.name,
      'Customer B must link referred_by & referred_by_name'
    );
    cleanup.customerIds.push(custBBody.data._id);

    // Self referral block
    const resSelfRef = await fetch(`${baseUrl}/masters/customers/${custBBody.data._id}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ referred_by: custBBody.data._id }),
    });
    assert(resSelfRef.status === 400, `Self referral must return 400, got ${resSelfRef.status}`);

    // Get customer by ID populated
    const resGetB = await fetch(`${baseUrl}/masters/customers/${custBBody.data._id}`, { headers });
    const getBBody = await resGetB.json();
    assert(resGetB.status === 200 && getBBody.data.referred_by?.name === custABody.data.name, 'GET Customer by ID must populate referred_by');
    console.log('✓ Test 2: Customer Referred By HTTP API (Create, Populate, Self-Ref Guard) passed');

    // 3. Booking Manual Financial Year + Invalid Container Block (2.3 & 2.7)
    const resBadBooking = await fetch(`${baseUrl}/bookings`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        customer: custABody.data._id,
        shipping_line: shippingLine._id,
        shipping_line_booking_ref_no: `BADREF-${ts}`,
        financial_year: '27-28',
        container_no: 'BAD1234',
        container_lines: [{ container_size: '20 ft', container_type: 'Dry', quantity: 2 }],
      }),
    });
    assert(resBadBooking.status === 400, `Booking with invalid container must return 400, got ${resBadBooking.status}`);

    const resBooking2728 = await fetch(`${baseUrl}/bookings`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        customer: custABody.data._id,
        shipping_line: shippingLine._id,
        shipping_line_booking_ref_no: `FY2728-${ts}`,
        financial_year: '27-28',
        status: 'Confirmed',
        consignor: custABody.data.name,
        consignee: custBBody.data.name,
        commodity: 'Step 1 Ceramic Tiles',
        container_lines: [{ container_size: '20 ft', container_type: 'Dry', quantity: 2 }],
      }),
    });
    const booking2728Body = await resBooking2728.json();
    assert(resBooking2728.status === 201, `Booking 27-28 create failed: ${JSON.stringify(booking2728Body)}`);
    assert(booking2728Body.data.financial_year === '27-28', 'Future FY 27-28 must persist on Booking');
    assert(booking2728Body.data.entry_no.includes('27-28'), 'Auto entry_no must use selected FY 27-28');
    cleanup.bookingIds.push(booking2728Body.data._id);

    const resFilterFY = await fetch(`${baseUrl}/bookings?financial_year=27-28&search=FY2728-${ts}`, { headers });
    const filterFYBody = await resFilterFY.json();
    assert(
      resFilterFY.status === 200 && Array.isArray(filterFYBody.data) && filterFYBody.data.length === 1,
      'Booking list filter by financial_year=27-28 must return matching record'
    );
    console.log('✓ Test 3: Booking Manual Future FY (27-28) & Invalid Container Block passed');

    // 4. LR via Booking Endpoint: Invalid container rejection, Valid 4A+7N + Future FY, Flat Edit Update
    const resBadLR = await fetch(`${baseUrl}/bookings/${booking2728Body.data._id}/lrs`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        vehicle_number: 'GJ01TEST11',
        truck_size: '20 ft',
        container_no: '1234ABCDEFG',
        truck_freight: 25000,
      }),
    });
    assert(resBadLR.status === 400, `Invalid container in addLRToBooking must return 400, got ${resBadLR.status}`);

    const resEmptyLR = await fetch(`${baseUrl}/bookings/${booking2728Body.data._id}/lrs`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        vehicle_number: 'GJ01TEST11',
        truck_size: '20 ft',
        container_no: '',
        truck_freight: 25000,
      }),
    });
    assert(resEmptyLR.status === 400, `Empty container in addLRToBooking must return 400, got ${resEmptyLR.status}`);

    const validCont1 = make4A7N('TEST');
    const validCont2 = make4A7N('ABCD');
    cleanup.containers.push(validCont1, validCont2);

    const resValidLR = await fetch(`${baseUrl}/bookings/${booking2728Body.data._id}/lrs`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        financial_year: '27-28',
        vehicle_number: 'GJ01TEST11',
        truck_size: '20 ft',
        container_no: validCont1,
        container_size: '20 ft',
        container_type: 'Dry',
        driver_name: 'Step1 Driver',
        driver_mobile: '9876543210',
        truck_freight: 32000,
      }),
    });
    const validLRBody = await resValidLR.json();
    assert(resValidLR.status === 201, `Valid LR create failed: ${JSON.stringify(validLRBody)}`);
    const createdLR = validLRBody.data.lr;
    assert(createdLR.financial_year === '27-28', 'Future FY 27-28 must persist on LR');
    assert(createdLR.containers?.[0]?.container_no === validCont1, 'Valid 4A+7N container must persist on LR');
    cleanup.lrIds.push(createdLR._id);

    // Filter LR list by FY=27-28
    const resLRFilter = await fetch(`${baseUrl}/lrs?financial_year=27-28&search=${createdLR.lr_no}`, { headers });
    const lrFilterBody = await resLRFilter.json();
    assert(resLRFilter.status === 200 && lrFilterBody.data?.length === 1, 'LR list filter by financial_year=27-28 must return matching LR');

    // Update LR with invalid container_no via PUT /lrs/:id
    const resBadLRUpdate = await fetch(`${baseUrl}/lrs/${createdLR._id}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ container_no: 'SHORT123' }),
    });
    assert(resBadLRUpdate.status === 400, `Invalid container on PUT /lrs/:id must return 400, got ${resBadLRUpdate.status}`);

    // Update LR with valid flat container_no + FY 28-29
    const resGoodLRUpdate = await fetch(`${baseUrl}/lrs/${createdLR._id}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ container_no: validCont2, financial_year: '28-29' }),
    });
    const goodLRUpdateBody = await resGoodLRUpdate.json();
    assert(resGoodLRUpdate.status === 200, `Valid LR PUT failed: ${JSON.stringify(goodLRUpdateBody)}`);
    assert(goodLRUpdateBody.data.containers?.[0]?.container_no === validCont2, 'Flat container_no update must update containers[0].container_no');
    assert(goodLRUpdateBody.data.financial_year === '28-29', 'LR financial_year update to 28-29 must persist');
    console.log('✓ Test 4: LR HTTP API (4A+7N validation, Future FY, Flat Edit Update, FY Filter) passed');

    console.log('\n🎉 ALL STEP 1 HTTP API TESTS PASSED WITH 0 ERRORS!');
  } finally {
    // Clean up test fixtures
    if (cleanup.containers.length > 0) {
      await ContainerRegister.deleteMany({ container_no: { $in: cleanup.containers } });
    }
    if (cleanup.lrIds.length > 0) {
      await LR.deleteMany({ _id: { $in: cleanup.lrIds } });
    }
    if (cleanup.bookingIds.length > 0) {
      await Booking.deleteMany({ _id: { $in: cleanup.bookingIds } });
    }
    if (cleanup.customerIds.length > 0) {
      await CustomerMaster.deleteMany({ _id: { $in: cleanup.customerIds } });
    }
    if (server) server.close();
    await mongoose.disconnect();
    console.log('✓ Cleanup complete & disconnected.');
  }
}

runStep1Tests().catch((err) => {
  console.error('❌ STEP 1 TEST FAILED:', err);
  process.exit(1);
});

