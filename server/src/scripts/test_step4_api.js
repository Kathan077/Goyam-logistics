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

const make4A7N = (prefix = 'STFR') => {
  const digits = String(Math.floor(1000000 + Math.random() * 9000000));
  return `${prefix}${digits}`;
};

const toYMD = (d) => new Date(d).toISOString().split('T')[0];

async function runStep4Tests() {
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
    const contA = make4A7N('EXPA');
    const contB = make4A7N('IMPB');
    const contC = make4A7N('SHFT');
    const contD = make4A7N('HIRE');
    cleanup.containers.push(contA, contB, contC, contD);

    // ── Seed Export & Import Bookings (without auto-LR so LR stays separated) ──
    const exportBookingRes = await fetch(`${baseUrl}/bookings`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        customer: customer._id,
        shipping_line: shippingLine._id,
        shipping_line_booking_ref_no: `S4EXP-${ts}`,
        operation_type: 'Export',
        commercial_doc_no: `SB-S4-${ts}`,
        shipping_line_seal_no: `SLBK-${ts}`,
        container_allocation_status: 'Pending',
        container_category: 'IMP',
        pickup_location: 'Sanand Export Factory',
        loading_location: 'Mundra CT2 Terminal',
        status: 'Confirmed',
        container_lines: [{ container_size: '20 ft', container_type: 'Dry', quantity: 4, container_category: 'IMP' }],
      }),
    });
    const exportBookingJson = await exportBookingRes.json();
    assert(exportBookingRes.ok && exportBookingJson.success, `Export Booking created: ${exportBookingJson.message}`);
    const exportBooking = exportBookingJson.data;
    cleanup.bookingIds.push(exportBooking._id);

    const importBookingRes = await fetch(`${baseUrl}/bookings`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        customer: customer._id,
        shipping_line: shippingLine._id,
        shipping_line_booking_ref_no: `S4IMP-${ts}`,
        operation_type: 'Import',
        commercial_doc_no: `BE-S4-${ts}`,
        shipping_line_seal_no: `SLIM-${ts}`,
        container_allocation_status: 'Pending',
        container_category: 'EX',
        pickup_location: 'Mundra Port CFS',
        loading_location: 'Ahmedabad ICD',
        status: 'Confirmed',
        container_lines: [{ container_size: '40 ft', container_type: 'Dry', quantity: 2, container_category: 'EX' }],
      }),
    });
    const importBookingJson = await importBookingRes.json();
    assert(importBookingRes.ok && importBookingJson.success, `Import Booking created: ${JSON.stringify(importBookingJson)}`);
    const importBooking = importBookingJson.data;
    cleanup.bookingIds.push(importBooking._id);
    console.log('✓ 1. Created Export & Import Bookings cleanly');

    // ── Test 2.12 + 2.13 + 2.14 (Shifter LR) + 2.16 (Multi-Pickup & Multi-Drop Export) ──
    const lrShifterRes = await fetch(`${baseUrl}/bookings/${exportBooking._id}/lrs`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        lr_no: `S4-SHF-${ts}`,
        lr_category: 'Shifter LR',
        lr_date: '2026-11-10',
        loading_date: '2026-11-15',
        operation_type: 'Export',
        vehicle_number: 'GJ12BW1101',
        driver_name: 'Suresh Parmar',
        driver_mobile: '9825011101',
        container_no: contA,
        container_size: '20 ft',
        container_type: 'Dry',
        container_category: 'IMP',
        shipping_line_seal_no: `SL77-${ts}`,
        e_seal_no: `ESEL99-${ts}`,
        pickup_locations: [
          { location: 'Sanand Plant Gate 1', address: 'Plot 14 GIDC', notes: 'Main loading' },
          { location: 'Khodiyar Empty Yard', address: 'SG Highway Yard', notes: 'GenSet pickup' },
        ],
        drop_locations: [
          { location: 'Mundra Adani CFS', address: 'Gate 2 Customs Yard', notes: 'E-Seal check' },
          { location: 'Mundra CT2 Terminal', address: 'Berth 4', notes: 'Final gate-in' },
        ],
        truck_freight: 32000,
      }),
    });
    const lrShifterJson = await lrShifterRes.json();
    assert(lrShifterRes.ok && lrShifterJson.success, `Shifter LR created: ${lrShifterJson.message}`);
    const lrShifter = lrShifterJson.data?.lr || lrShifterJson.data;
    cleanup.lrIds.push(lrShifter._id);

    assert(toYMD(lrShifter.lr_date) === '2026-11-10', `lr_date preserved independently: ${toYMD(lrShifter.lr_date)}`);
    assert(toYMD(lrShifter.loading_date) === '2026-11-15', `loading_date preserved independently: ${toYMD(lrShifter.loading_date)}`);
    assert(lrShifter.lr_category === 'Shifter LR', `lr_category is Shifter LR: ${lrShifter.lr_category}`);
    assert(lrShifter.shipping_line_seal_no === `SL77-${ts}`, 'shipping_line_seal_no saved cleanly');
    assert(lrShifter.e_seal_no === `ESEL99-${ts}`, 'e_seal_no saved separately without mixing with SL seal');
    assert(lrShifter.containers?.[0]?.seal_no === `SL77-${ts}`, 'container seal_no matches SL seal');
    assert(lrShifter.containers?.[0]?.e_seal_no === `ESEL99-${ts}`, 'container e_seal_no matches E-Seal');
    assert(Array.isArray(lrShifter.pickup_locations) && lrShifter.pickup_locations.length === 2, '2 pickup stops persisted');
    assert(Array.isArray(lrShifter.drop_locations) && lrShifter.drop_locations.length === 2, '2 drop stops persisted');
    assert(lrShifter.from_location === 'Sanand Plant Gate 1', `from_location synced to first pickup: ${lrShifter.from_location}`);
    assert(lrShifter.to_location === 'Mundra CT2 Terminal', `to_location synced to last drop: ${lrShifter.to_location}`);
    console.log('✓ 2. Tested independent LR Date vs Loading Date, separate E-Seal, Shifter LR, and multi-stop Export route');

    // ── Test Updating loading_date and e_seal_no independently without clobbering lr_date or SL seal ──
    const updateRes = await fetch(`${baseUrl}/lrs/${lrShifter._id}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        loading_date: '2026-11-18',
        e_seal_no: `ESELNEW-${ts}`,
      }),
    });
    const updateJson = await updateRes.json();
    assert(updateRes.ok && updateJson.success, `LR updated: ${updateJson.message}`);
    const updatedLR = updateJson.data;
    assert(toYMD(updatedLR.lr_date) === '2026-11-10', 'PUT loading_date kept original lr_date intact');
    assert(toYMD(updatedLR.loading_date) === '2026-11-18', 'PUT updated loading_date accurately');
    assert(updatedLR.shipping_line_seal_no === `SL77-${ts}`, 'PUT e_seal_no kept shipping_line_seal_no untouched');
    assert(updatedLR.e_seal_no === `ESELNEW-${ts}`, 'PUT updated e_seal_no accurately');
    console.log('✓ 3. Verified PUT independent date & seal updates');

    // ── Test Purchase LR (Import with flexible manual multi-locations) + Hiring LR ──
    const lrPurchaseRes = await fetch(`${baseUrl}/bookings/${importBooking._id}/lrs`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        lr_no: `S4-PUR-${ts}`,
        lr_category: 'Purchase LR',
        lr_date: '2026-11-12',
        loading_date: '2026-11-14',
        operation_type: 'Import',
        vehicle_number: 'GJ12BW2202',
        driver_name: 'Mahesh Jadeja',
        driver_mobile: '9825022202',
        container_no: contB,
        container_size: '40 ft',
        container_type: 'Dry',
        container_category: 'EX',
        e_seal_no: `IMPESEAL-${ts}`,
        pickup_locations: [
          { location: 'Mundra Old Port CFS', address: 'Gate 3', notes: 'Import destuff pickup' },
          { location: 'Kandla Transit Yard', address: 'NH-8A', notes: 'Weight bridge check' },
        ],
        drop_locations: [
          { location: 'Changodar Manual Depot', address: 'Phase 2 Shed 9', notes: 'Partial unload' },
          { location: 'Bavla Buyer Warehouse', address: 'NH-47 Yard', notes: 'Final handover' },
        ],
        truck_freight: 41000,
      }),
    });
    const lrPurchaseJson = await lrPurchaseRes.json();
    assert(lrPurchaseRes.ok && lrPurchaseJson.success, `Purchase LR created: ${lrPurchaseJson.message}`);
    const lrPurchase = lrPurchaseJson.data?.lr || lrPurchaseJson.data;
    cleanup.lrIds.push(lrPurchase._id);
    assert(lrPurchase.lr_category === 'Purchase LR', 'Purchase LR category saved');
    assert(lrPurchase.pickup_locations[1]?.location === 'Kandla Transit Yard', 'Import multi-pickup saved manually');
    assert(lrPurchase.drop_locations[0]?.location === 'Changodar Manual Depot', 'Import multi-drop saved manually');

    const lrHiringRes = await fetch(`${baseUrl}/bookings/${exportBooking._id}/lrs`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        lr_no: `S4-HIR-${ts}`,
        lr_category: 'Hiring LR',
        lr_date: '2026-11-16',
        loading_date: '2026-11-16',
        operation_type: 'Export',
        vehicle_number: 'GJ03AZ9903',
        transporter_name: 'External Market Fleet',
        driver_name: 'Ramesh Patel',
        driver_mobile: '9825033303',
        container_no: contC,
        container_size: '20 ft',
        container_type: 'Dry',
        pickup_locations: [{ location: 'Vapi Chemical Hub' }],
        drop_locations: [{ location: 'Hazira Port Gate' }],
        truck_freight: 25000,
      }),
    });
    const lrHiringJson = await lrHiringRes.json();
    assert(lrHiringRes.ok && lrHiringJson.success, `Hiring LR created: ${lrHiringJson.message}`);
    const lrHiring = lrHiringJson.data?.lr || lrHiringJson.data;
    cleanup.lrIds.push(lrHiring._id);
    assert(lrHiring.lr_category === 'Hiring LR', 'Hiring LR category saved');
    console.log('✓ 4. Created Purchase LR (Import multi-stop) and Hiring LR');

    // ── Test LR Category Filter & Multi-Location Search ──
    for (const [cat, expectedNo] of [
      ['Shifter LR', `S4-SHF-${ts}`],
      ['Purchase LR', `S4-PUR-${ts}`],
      ['Hiring LR', `S4-HIR-${ts}`],
    ]) {
      const fRes = await fetch(`${baseUrl}/lrs?lr_category=${encodeURIComponent(cat)}&search=${encodeURIComponent(ts)}`, { headers });
      const fJson = await fRes.json();
      assert(fRes.ok && fJson.success, `Filter ${cat} returned 200`);
      const rows = fJson.data || [];
      assert(rows.some((r) => r.lr_no === expectedNo), `${cat} filter includes ${expectedNo}`);
      assert(rows.every((r) => r.lr_category === cat), `All filtered results have category ${cat}`);
    }

    const searchStopRes = await fetch(`${baseUrl}/lrs?search=${encodeURIComponent('Changodar Manual Depot')}`, { headers });
    const searchStopJson = await searchStopRes.json();
    assert(searchStopRes.ok && (searchStopJson.data || []).some((r) => r.lr_no === `S4-PUR-${ts}`), 'Search finds LR by secondary manual drop location');
    console.log('✓ 5. Verified lr_category filters (Shifter/Purchase/Hiring) & multi-stop search');

    // ── Test PDF generation with Step 4 LR fields ──
    const pdfRes = await fetch(`${baseUrl}/lrs/${lrShifter._id}/pdf?type=COMPANY`, {
      headers: { Authorization: `Bearer ${token}`, 'x-company-id': company._id.toString() },
    });
    assert(pdfRes.ok, `PDF generation returned ${pdfRes.status}`);
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    assert(pdfBuf.subarray(0, 5).toString() === '%PDF-', 'Valid PDF binary output with Step 4 fields');
    console.log(`✓ 6. Verified LR PDF generation (${pdfBuf.length} bytes)`);

    console.log('\n🎉 ALL STEP 4 API TESTS PASSED SUCCESSFULLY!');
  } finally {
    if (cleanup.lrIds.length) {
      await LR.deleteMany({ _id: { $in: cleanup.lrIds } });
    }
    if (cleanup.bookingIds.length) {
      await Booking.deleteMany({ _id: { $in: cleanup.bookingIds } });
    }
    if (cleanup.containers.length) {
      await ContainerRegister.deleteMany({ container_no: { $in: cleanup.containers } });
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
    console.log('✓ Cleaned up Step 4 test fixtures & disconnected');
  }
}

runStep4Tests().catch((err) => {
  console.error('❌ STEP 4 TEST ERROR:', err);
  process.exit(1);
});
