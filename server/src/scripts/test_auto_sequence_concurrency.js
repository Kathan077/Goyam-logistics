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
import { Counter, ensureCounterIndexes } from '../services/numberSequence.service.js';
import { getCurrentSequenceYear, parseSequenceNumber, isValidSequenceFormat } from '../utils/sequenceGenerator.js';

const assert = (cond, msg) => {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
};

const make4A7N = (prefix, idx) => {
  const digits = String(Math.floor(1000000 + Math.random() * 8000000) + idx).slice(0, 7);
  return `${prefix}${digits}`;
};

async function runConcurrencyTests() {
  let server;
  const cleanup = {
    companyIds: [],
    customerIds: [],
    bookingIds: [],
    lrIds: [],
    containers: [],
  };

  try {
    await mongoose.connect(envConfig.mongoUri);
    console.log('✓ Connected to MongoDB Atlas');

    // 0. Ensure Counter unique index migrated to { company, entity, year }
    await ensureCounterIndexes();
    const counterIndexes = await Counter.collection.indexes();
    const hasCompanyCompoundIdx = counterIndexes.some(
      (idx) => idx.unique && idx.key?.company === 1 && idx.key?.entity === 1 && idx.key?.year === 1
    );
    const hasLegacyGlobalIdx = counterIndexes.some(
      (idx) => idx.unique && idx.key?.entity === 1 && idx.key?.year === 1 && !('company' in idx.key)
    );
    assert(hasCompanyCompoundIdx && !hasLegacyGlobalIdx, 'Counter index must be unique on { company, entity, year } without legacy global { entity, year }');
    console.log('✓ Test 0: Counter compound unique index { company, entity, year } verified');

    const adminUser = await User.findOne({ role: 'ADMIN' }).lean();
    const shippingLine =
      (await ShippingLineMaster.findOne({ isActive: true }).lean()) ||
      (await ShippingLineMaster.findOne().lean());
    assert(adminUser && shippingLine, 'Admin user and shipping line must exist');

    const ts = Date.now().toString().slice(-5);
    const compA = await Company.create({
      name: `Seq Test Co A ${ts}`,
      code: `QAA-${ts}`,
      short_code: 'QAA',
      type: 'GST',
      isGst: true,
      isActive: true,
    });
    const compB = await Company.create({
      name: `Seq Test Co B ${ts}`,
      code: `QAB-${ts}`,
      short_code: 'QAB',
      type: 'GST',
      isGst: true,
      isActive: true,
    });
    cleanup.companyIds.push(compA._id, compB._id);

    const cust = await CustomerMaster.create({
      name: `Seq Concurrency Customer ${ts}`,
      code: `SQC${ts}`,
      company: compA._id,
      city: 'Mundra',
    });
    cleanup.customerIds.push(cust._id);

    const token = jwt.sign({ id: adminUser._id, role: adminUser.role }, envConfig.jwt.secret, {
      expiresIn: '1h',
    });

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;
    const baseUrl = `http://127.0.0.1:${port}/api/v1`;

    const headersA = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'x-company-id': compA._id.toString(),
    };
    const headersB = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'x-company-id': compB._id.toString(),
    };

    const curYear = getCurrentSequenceYear();

    // 1. Live Preview Check (non-mutating)
    const [prevBkA1, prevBkA2, prevLrA, prevBkB, prevLrB] = await Promise.all([
      fetch(`${baseUrl}/bookings/next-number?financial_year=26-27`, { headers: headersA }).then((r) => r.json()),
      fetch(`${baseUrl}/bookings/next-number?financial_year=26-27`, { headers: headersA }).then((r) => r.json()),
      fetch(`${baseUrl}/lrs/next-number`, { headers: headersA }).then((r) => r.json()),
      fetch(`${baseUrl}/bookings/next-number?financial_year=26-27`, { headers: headersB }).then((r) => r.json()),
      fetch(`${baseUrl}/lrs/next-number`, { headers: headersB }).then((r) => r.json()),
    ]);

    assert(prevBkA1.data?.next_booking_no === `QAA-BK-${curYear}-00001`, `Expected QAA-BK-${curYear}-00001, got ${prevBkA1.data?.next_booking_no}`);
    assert(prevBkA2.data?.next_booking_no === `QAA-BK-${curYear}-00001`, 'Calling preview twice must NOT advance counter');
    assert(prevBkA1.data?.next_entry_no === `QAA/B/26-27/00001`, `Expected QAA/B/26-27/00001, got ${prevBkA1.data?.next_entry_no}`);
    assert(prevLrA.data?.next_lr_no === `QAA-LR-${curYear}-00001`, `Expected QAA-LR-${curYear}-00001, got ${prevLrA.data?.next_lr_no}`);
    assert(prevBkB.data?.next_booking_no === `QAB-BK-${curYear}-00001`, `Company B booking preview mismatch: ${prevBkB.data?.next_booking_no}`);
    assert(prevLrB.data?.next_lr_no === `QAB-LR-${curYear}-00001`, `Company B LR preview mismatch: ${prevLrB.data?.next_lr_no}`);
    assert(isValidSequenceFormat(prevLrA.data.next_lr_no, 'QAA-LR'), 'Sequence validator recognizes company prefix');
    assert(parseSequenceNumber(prevLrA.data.next_lr_no)?.sequence === 1, 'Sequence parser parses company prefix cleanly');
    console.log('✓ Test 1: Non-mutating live per-company preview endpoints passed');

    // 2. 5 Simultaneous Concurrent Booking Creations in Company A
    const parallelBookingRes = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        fetch(`${baseUrl}/bookings`, {
          method: 'POST',
          headers: headersA,
          body: JSON.stringify({
            customer: cust._id,
            shipping_line: shippingLine._id,
            shipping_line_booking_ref_no: `PARBK-A-${ts}-${i}`,
            financial_year: '26-27',
            status: 'Confirmed',
            consignor: cust.name,
            container_lines: [{ container_size: '20 ft', container_type: 'Dry', quantity: 5 }],
          }),
        }).then(async (r) => ({ status: r.status, body: await r.json() }))
      )
    );

    for (const r of parallelBookingRes) {
      assert(r.status === 201, `Parallel Booking failed: ${JSON.stringify(r.body)}`);
      cleanup.bookingIds.push(r.body.data._id);
    }

    const bkNosA = parallelBookingRes.map((r) => r.body.data.booking_no).sort();
    const entryNosA = parallelBookingRes.map((r) => r.body.data.entry_no).sort();
    assert(
      JSON.stringify(bkNosA) === JSON.stringify([1, 2, 3, 4, 5].map((n) => `QAA-BK-${curYear}-0000${n}`)),
      `Parallel Bookings must strictly allocate 00001..00005, got ${JSON.stringify(bkNosA)}`
    );
    assert(
      JSON.stringify(entryNosA) === JSON.stringify([1, 2, 3, 4, 5].map((n) => `QAA/B/26-27/0000${n}`)),
      `Parallel Entry Nos must strictly allocate 00001..00005, got ${JSON.stringify(entryNosA)}`
    );
    console.log('✓ Test 2: 5 simultaneous Bookings received strictly unique 00001..00005 (+ atomic Entry Nos)');

    // 3. 5 Simultaneous Concurrent LR Creations onto the SAME Booking in Company A
    const targetBookingAId = parallelBookingRes[0].body.data._id;
    const parallelLRResA = await Promise.all(
      Array.from({ length: 5 }, (_, i) => {
        const contNo = make4A7N('QAAA', i);
        cleanup.containers.push(contNo);
        return fetch(`${baseUrl}/bookings/${targetBookingAId}/lrs`, {
          method: 'POST',
          headers: headersA,
          body: JSON.stringify({
            financial_year: '26-27',
            vehicle_number: `GJ01QAA${10 + i}`,
            truck_size: '20 ft',
            container_no: contNo,
            container_size: '20 ft',
            truck_freight: 18000,
          }),
        }).then(async (r) => ({ status: r.status, body: await r.json() }));
      })
    );

    for (const r of parallelLRResA) {
      assert(r.status === 201, `Parallel addLRToBooking failed: ${JSON.stringify(r.body)}`);
      cleanup.lrIds.push(r.body.data.lr._id);
    }

    const lrNosA = parallelLRResA.map((r) => r.body.data.lr.lr_no).sort();
    assert(
      JSON.stringify(lrNosA) === JSON.stringify([1, 2, 3, 4, 5].map((n) => `QAA-LR-${curYear}-0000${n}`)),
      `Parallel LRs on same Booking must strictly get 00001..00005 (independent from Booking seq), got ${JSON.stringify(lrNosA)}`
    );
    console.log('✓ Test 3: 5 simultaneous LRs on same Booking received independent 00001..00005 without VersionError');

    // 4. Company B Isolation + Direct POST /api/v1/lrs Concurrency
    const resBkB = await fetch(`${baseUrl}/bookings`, {
      method: 'POST',
      headers: headersB,
      body: JSON.stringify({
        customer: cust._id,
        shipping_line: shippingLine._id,
        shipping_line_booking_ref_no: `PARBK-B-${ts}`,
        financial_year: '26-27',
        status: 'Confirmed',
        consignor: cust.name,
        container_lines: [{ container_size: '20 ft', container_type: 'Dry', quantity: 5 }],
      }),
    }).then(async (r) => ({ status: r.status, body: await r.json() }));
    assert(resBkB.status === 201 && resBkB.body.data.booking_no === `QAB-BK-${curYear}-00001`, `Company B first booking must be 00001, got ${resBkB.body.data?.booking_no}`);
    cleanup.bookingIds.push(resBkB.body.data._id);

    const parallelDirectLRsB = await Promise.all(
      Array.from({ length: 5 }, (_, i) => {
        const contNo = make4A7N('QABB', i);
        cleanup.containers.push(contNo);
        return fetch(`${baseUrl}/lrs`, {
          method: 'POST',
          headers: headersB,
          body: JSON.stringify({
            booking: resBkB.body.data._id,
            vehicle_type: 'Own',
            vehicle_number: `GJ12QAB${20 + i}`,
            truck_size: '20 ft',
            driver_name: `Driver ${i}`,
            driver_mobile: `982501234${i}`,
            driver_licence_number: `GJ12-2025-00${i}`,
            driver_licence_expiry: new Date(Date.now() + 180 * 86400000).toISOString(),
            planned_date: new Date().toISOString(),
            containers: [{ container_no: contNo, container_size: '20 ft', allocation_status: 'Allocated' }],
          }),
        }).then(async (r) => ({ status: r.status, body: await r.json() }));
      })
    );

    for (const r of parallelDirectLRsB) {
      assert(r.status === 201, `Parallel POST /lrs failed: ${JSON.stringify(r.body)}`);
      cleanup.lrIds.push(r.body.data._id);
    }

    const lrNosB = parallelDirectLRsB.map((r) => r.body.data.lr_no).sort();
    assert(
      JSON.stringify(lrNosB) === JSON.stringify([1, 2, 3, 4, 5].map((n) => `QAB-LR-${curYear}-0000${n}`)),
      `Company B concurrent LRs must strictly allocate QAB-LR 00001..00005, got ${JSON.stringify(lrNosB)}`
    );
    console.log('✓ Test 4: Company B isolation & 5 parallel direct POST /lrs strictly got QAB-LR 00001..00005');

    // 5. Duplicate-Safe Self-Healing & Manual Override Duplicate Block
    const preBlockedCont = make4A7N('QBLC', 8);
    cleanup.containers.push(preBlockedCont);
    const manualPreBlockRes = await fetch(`${baseUrl}/bookings/${targetBookingAId}/lrs`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({
        lr_no: `QAA-LR-${curYear}-00006`,
        vehicle_number: 'GJ01BLOCK6',
        truck_size: '20 ft',
        container_no: preBlockedCont,
        truck_freight: 15000,
      }),
    }).then(async (r) => ({ status: r.status, body: await r.json() }));
    assert(manualPreBlockRes.status === 201, 'Manual override insert 00006 succeeded');
    cleanup.lrIds.push(manualPreBlockRes.body.data.lr._id);

    // Duplicate manual override must reject with 400
    const dupCont = make4A7N('QDUP', 9);
    const dupManualRes = await fetch(`${baseUrl}/bookings/${targetBookingAId}/lrs`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({
        lr_no: `QAA-LR-${curYear}-00006`,
        vehicle_number: 'GJ01DUP6',
        truck_size: '20 ft',
        container_no: dupCont,
        truck_freight: 15000,
      }),
    });
    assert(dupManualRes.status === 400, `Duplicate manual lr_no must reject with 400, got ${dupManualRes.status}`);

    // Auto create when next counter seq=6 collides with manual 00006 -> auto-advances to 00007
    const autoHealCont = make4A7N('QAHL', 7);
    cleanup.containers.push(autoHealCont);
    const autoHealRes = await fetch(`${baseUrl}/bookings/${targetBookingAId}/lrs`, {
      method: 'POST',
      headers: headersA,
      body: JSON.stringify({
        lr_no: '',
        vehicle_number: 'GJ01HEAL7',
        truck_size: '20 ft',
        container_no: autoHealCont,
        truck_freight: 15000,
      }),
    }).then(async (r) => ({ status: r.status, body: await r.json() }));
    assert(
      autoHealRes.status === 201 && autoHealRes.body.data.lr.lr_no === `QAA-LR-${curYear}-00007`,
      `Auto-sequence collision self-heal must skip 00006 and assign 00007, got ${autoHealRes.body.data?.lr?.lr_no}`
    );
    cleanup.lrIds.push(autoHealRes.body.data.lr._id);
    console.log('✓ Test 5: Manual duplicate guard (400) + auto E11000 self-healing retry (00006 -> 00007) passed');

    console.log('\n🎉 ALL PER-COMPANY REAL-TIME AUTO-SEQUENCE CONCURRENCY TESTS PASSED!');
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
    if (cleanup.customerIds.length > 0) {
      await CustomerMaster.deleteMany({ _id: { $in: cleanup.customerIds } });
    }
    if (cleanup.companyIds.length > 0) {
      await Counter.deleteMany({ company: { $in: cleanup.companyIds } });
      await Company.deleteMany({ _id: { $in: cleanup.companyIds } });
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
  }
}

runConcurrencyTests().catch((err) => {
  console.error('❌ Concurrency Test Failed:', err);
  process.exit(1);
});

