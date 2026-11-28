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
import { Purchase } from '../models/Purchase.model.js';
import { ContainerRegister } from '../models/ContainerRegister.model.js';

const assert = (cond, msg) => {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
};

const make4A7N = (prefix = 'STSX') => {
  const digits = String(Math.floor(1000000 + Math.random() * 9000000));
  return `${prefix}${digits}`;
};

async function runStep6And7Tests() {
  let server;
  const cleanup = { purchaseIds: [], bookingIds: [], lrIds: [], userIds: [], containers: [] };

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

    // ════════════════════════════════════════════════════════════════
    // STEP 6: PURCHASING MODULE (Document Section 2.15)
    // ════════════════════════════════════════════════════════════════
    const createPurRes = await fetch(`${baseUrl}/purchases`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        vendor_name: `Bharat Fleet Spares ${ts}`,
        vendor_gstin: '24AABCU9603R1ZM',
        bill_no: `BILL-${ts}`,
        category: 'Tyres & Tubes',
        vehicle_number: 'GJ12BW4455',
        financial_year: '27-28',
        paid_amount: 5000,
        items: [
          { item_name: '295/90 R20 Radial Tyre', quantity: 2, unit: 'Nos', rate: 10000, gst_percent: 18 },
        ],
      }),
    });
    const createPurJson = await createPurRes.json();
    assert(createPurRes.ok && createPurJson.success, `Purchase created: ${createPurJson.message}`);
    const pur = createPurJson.data;
    cleanup.purchaseIds.push(pur._id);

    // Subtotal = 20000, GST 18% = 3600, Total = 23600, Paid = 5000, Balance = 18600, Status = Partial
    assert(pur.purchase_no?.startsWith('PUR-'), `Auto purchase_no generated: ${pur.purchase_no}`);
    assert(pur.subtotal_amount === 20000, `Subtotal = 20000 (got ${pur.subtotal_amount})`);
    assert(pur.gst_amount === 3600, `GST = 3600 (got ${pur.gst_amount})`);
    assert(pur.total_amount === 23600, `Total = 23600 (got ${pur.total_amount})`);
    assert(pur.balance_amount === 18600, `Balance = 18600 (got ${pur.balance_amount})`);
    assert(pur.payment_status === 'Partial', `Payment status derived as Partial (got ${pur.payment_status})`);

    // List & filter purchases
    const listPurRes = await fetch(`${baseUrl}/purchases?category=${encodeURIComponent('Tyres & Tubes')}&search=${encodeURIComponent(ts)}`, { headers });
    const listPurJson = await listPurRes.json();
    assert(listPurRes.ok && (listPurJson.data || []).some((x) => x._id === pur._id), 'Purchase filter & search finds created bill');

    // Update paid_amount to settle full balance -> auto transitions to Paid
    const updatePurRes = await fetch(`${baseUrl}/purchases/${pur._id}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ paid_amount: 23600 }),
    });
    const updatePurJson = await updatePurRes.json();
    assert(updatePurRes.ok && updatePurJson.data?.payment_status === 'Paid' && updatePurJson.data?.balance_amount === 0, 'Settling payment transitions purchase to Paid with 0 balance');

    // Purchasing Stats check
    const purStatsRes = await fetch(`${baseUrl}/purchases/stats`, { headers });
    const purStatsJson = await purStatsRes.json();
    assert(purStatsRes.ok && purStatsJson.data?.totalCount >= 1, 'Purchase stats aggregation succeeded');

    // Module permission block check for Purchasing
    const noPurUser = await User.create({
      name: `NoPurStaff ${ts}`,
      email: `nopur.${ts}@goyamtest.local`,
      password: 'password123',
      role: 'EMPLOYEE',
      permissions: { modules: { dashboard: true, purchasing: false } },
    });
    cleanup.userIds.push(noPurUser._id);
    const noPurToken = jwt.sign({ id: noPurUser._id, role: noPurUser.role }, envConfig.jwt.secret, { expiresIn: '1h' });
    const blockedPurRes = await fetch(`${baseUrl}/purchases`, {
      headers: { Authorization: `Bearer ${noPurToken}`, 'x-company-id': company._id.toString() },
    });
    assert(blockedPurRes.status === 403, `Unauthorized staff blocked from /purchases with 403 (got ${blockedPurRes.status})`);
    console.log('✓ 1. Step 6 Purchasing CRUD, GST/Balance calculations, Stats & RBAC Permission verified');

    // ════════════════════════════════════════════════════════════════
    // STEP 7: GOOGLE MAPS / CORRIDOR ROUTE, SEGMENTS & TOLLS (Doc 2.5)
    // ════════════════════════════════════════════════════════════════
    const routeRes = await fetch(`${baseUrl}/routes/calculate`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        origin: 'Sanand',
        intermediates: ['Changodar'],
        destination: 'Mundra Port',
      }),
    });
    const routeJson = await routeRes.json();
    assert(routeRes.ok && routeJson.success, `Route calculation returned 200: ${routeJson.message}`);
    const calcData = routeJson.data;
    assert(Array.isArray(calcData.routes) && calcData.routes.length >= 1, 'Suggested routes returned');
    const shortest = calcData.recommended_route;
    assert(shortest && shortest.is_shortest === true, 'Shortest route explicitly flagged');
    assert(Array.isArray(shortest.segments) && shortest.segments.length === 2, `Expected 2 route segments (Sanand->Changodar, Changodar->Mundra), got ${shortest.segments?.length}`);
    assert(shortest.total_distance_km > 0 && shortest.estimated_toll_inr > 0, `Positive total KM (${shortest.total_distance_km}) and Toll (₹${shortest.estimated_toll_inr}) calculated`);
    assert(Array.isArray(shortest.toll_plazas) && shortest.toll_plazas.length > 0, 'Toll plaza list returned');
    console.log(`✓ 2. Step 7 Route Calculator verified (${calcData.provider}): ${shortest.total_distance_km} KM, ₹${shortest.estimated_toll_inr} Toll across ${shortest.segments.length} segments`);

    // Apply calculated route_plan & tolls onto a Booking -> LR
    const bRes = await fetch(`${baseUrl}/bookings`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        customer: customer._id,
        shipping_line: shippingLine._id,
        shipping_line_booking_ref_no: `S7BK-${ts}`,
        container_allocation_status: 'Pending',
        pickup_location: 'Sanand',
        loading_location: 'Mundra Port',
        status: 'Confirmed',
        container_lines: [{ container_size: '20 ft', container_type: 'Dry', quantity: 1 }],
      }),
    });
    const bJson = await bRes.json();
    assert(bRes.ok && bJson.success, 'Step 7 test booking created');
    cleanup.bookingIds.push(bJson.data._id);

    const contNo = make4A7N('RTPL');
    cleanup.containers.push(contNo);
    const lrRes = await fetch(`${baseUrl}/bookings/${bJson.data._id}/lrs`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        lr_no: `S7-LR-${ts}`,
        vehicle_number: 'GJ12BW7788',
        driver_name: 'Route Test Driver',
        driver_mobile: '9825077880',
        container_no: contNo,
        from_location: 'Sanand',
        to_location: 'Mundra Port',
        pickup_locations: [{ location: 'Sanand' }],
        drop_locations: [{ location: 'Mundra Port' }],
        total_distance_km: shortest.total_distance_km,
        toll_expense: shortest.estimated_toll_inr,
        route_plan: { ...shortest, calculated_at: calcData.calculated_at },
        via_stops: [{ location: 'Changodar', distance_km: shortest.segments[0].distance_km, sequence: 1 }],
        truck_freight: 35000,
      }),
    });
    const lrJson = await lrRes.json();
    assert(lrRes.ok && lrJson.success, `Step 7 LR created: ${lrJson.message}`);
    const savedLR = lrJson.data?.lr || lrJson.data;
    cleanup.lrIds.push(savedLR._id);
    assert(savedLR.total_distance_km === shortest.total_distance_km, 'LR total_distance_km persisted accurately');
    assert(savedLR.toll_expense === shortest.estimated_toll_inr, 'LR toll_expense persisted accurately');
    assert(savedLR.route_plan?.segments?.length === 2, 'LR route_plan segments persisted in MongoDB');
    console.log('✓ 3. Applied Route Distance, Segments & Estimated Toll onto LR record cleanly');

    // Delete Purchase check
    const delPurRes = await fetch(`${baseUrl}/purchases/${pur._id}`, { method: 'DELETE', headers });
    assert(delPurRes.ok, 'DELETE /api/v1/purchases/:id succeeded');
    console.log('✓ 4. Verified DELETE /api/v1/purchases/:id');

    console.log('\n🎉 ALL STEP 6 & STEP 7 API TESTS PASSED SUCCESSFULLY!');
  } finally {
    if (cleanup.lrIds.length) await LR.deleteMany({ _id: { $in: cleanup.lrIds } });
    if (cleanup.bookingIds.length) await Booking.deleteMany({ _id: { $in: cleanup.bookingIds } });
    if (cleanup.purchaseIds.length) await Purchase.deleteMany({ _id: { $in: cleanup.purchaseIds } });
    if (cleanup.userIds.length) await User.deleteMany({ _id: { $in: cleanup.userIds } });
    if (cleanup.containers.length) await ContainerRegister.deleteMany({ container_no: { $in: cleanup.containers } });
    if (server) await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
    console.log('✓ Cleaned up Step 6 & 7 test fixtures & disconnected');
  }
}

runStep6And7Tests().catch((err) => {
  console.error('❌ STEP 6 & 7 TEST ERROR:', err);
  process.exit(1);
});

