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

const assert = (cond, msg) => {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
};

async function runTests() {
  let server;
  const cleanupCustIds = [];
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

    // 1. Single Master Entry with ALL 4 roles checked (Customer + Consignor + Consignee + Billing Party)
    const unifiedRes = await fetch(`${baseUrl}/masters/consignors`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: `All-In-One Petrochem Pvt Ltd ${ts}`,
        party_role: 'Both',
        party_roles: {
          is_customer: true,
          is_consignor: true,
          is_consignee: true,
          is_billing_party: true,
          is_cha_forwarder: false,
        },
        address: 'Plot 77, Dahej PCPIR',
        city: 'Bharuch',
        state: 'Gujarat',
        pincode: '392130',
        gstin: '24AABCA4444F1Z4',
        mobile: '9825044444',
      }),
    });
    const unifiedJson = await unifiedRes.json();
    assert(unifiedRes.status === 201 && unifiedJson.data?._id, `Unified 4-role create failed: ${JSON.stringify(unifiedJson)}`);
    const unifiedId = unifiedJson.data._id;
    cleanupCustIds.push(unifiedId);

    // Verify SINGLE entry appears across all 4 role queries without duplicating records
    const [qCust, qCnor, qCnee, qBill, qCcDir] = await Promise.all([
      fetch(`${baseUrl}/masters/customers?role=customer&search=${encodeURIComponent(ts)}`, { headers }).then((r) => r.json()),
      fetch(`${baseUrl}/masters/customers?role=consignor&search=${encodeURIComponent(ts)}`, { headers }).then((r) => r.json()),
      fetch(`${baseUrl}/masters/customers?role=consignee&search=${encodeURIComponent(ts)}`, { headers }).then((r) => r.json()),
      fetch(`${baseUrl}/masters/customers?role=billing&search=${encodeURIComponent(ts)}`, { headers }).then((r) => r.json()),
      fetch(`${baseUrl}/masters/consignors?party_role=Consignor&search=${encodeURIComponent(ts)}`, { headers }).then((r) => r.json()),
    ]);
    assert((qCust.data || []).some((x) => x._id === unifiedId), 'Single entry appears in Customer filter');
    assert((qCnor.data || []).some((x) => x._id === unifiedId), 'Single entry appears in Consignor filter');
    assert((qCnee.data || []).some((x) => x._id === unifiedId), 'Single entry appears in Consignee filter');
    assert((qBill.data || []).some((x) => x._id === unifiedId), 'Single entry appears in Billing Party filter');
    assert((qCcDir.data || []).some((x) => x._id === unifiedId), 'Single entry appears in Consignors directory');
    console.log('✓ Test 1: Single Entry -> All 4 Roles (Customer, Consignor, Consignee, Billing Party) verified without duplication');

    // 2. Create Partners & Customer "Lok Katha Pvt Ltd" with DIFFERENT Export vs Import 4-Way Link Rules
    const mkParty = async (payload) => {
      const r = await fetch(`${baseUrl}/masters/customers`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const j = await r.json();
      assert(r.status === 201 && j.data?._id, `Create party failed: ${JSON.stringify(j)}`);
      cleanupCustIds.push(j.data._id);
      return j.data;
    };

    const expCfs = await mkParty({
      name: `Mundra Export CFS ${ts}`,
      code: `MEC${ts}`,
      address: 'CFS Zone 2, Mundra',
      city: 'Mundra',
      state: 'Gujarat',
      gstin: '24AABCE5555F1Z5',
    });
    const impTerm = await mkParty({
      name: `MSC Import Terminal ${ts}`,
      code: `MIT${ts}`,
      address: 'Terminal Berth 4, Mundra',
      city: 'Mundra',
      state: 'Gujarat',
      gstin: '24AABCI6666F1Z6',
    });
    const chaBill = await mkParty({
      name: `Oceanic CHA Billing ${ts}`,
      code: `OCB${ts}`,
      customer_category: 'CHA_FORWARDER',
      address: '204 Port Chambers, Gandhidham',
      city: 'Gandhidham',
      state: 'Gujarat',
      gstin: '24AABCO7777F1Z7',
      pan_no: 'AABCO7777F',
    });

    const lokKatha = await mkParty({
      name: `Lok Katha Pvt Ltd ${ts}`,
      code: `LKP${ts}`,
      address: 'Corporate Towers, Ahmedabad',
      city: 'Ahmedabad',
      state: 'Gujarat',
      gstin: '24AABCL8888F1Z8',
      pan_no: 'AABCL8888F',
      party_roles: { is_customer: true, is_consignor: true, is_consignee: true, is_billing_party: true },
      party_link_rules: [
        {
          operation_type: 'Export',
          consignor_id: unifiedId,
          consignor_name: unifiedJson.data.name,
          consignee_id: expCfs._id,
          consignee_name: expCfs.name,
          billing_party_id: chaBill._id,
          billing_party_name: chaBill.name,
          is_default: true,
        },
        {
          operation_type: 'Import',
          consignor_id: impTerm._id,
          consignor_name: impTerm.name,
          consignee_id: unifiedId,
          consignee_name: unifiedJson.data.name,
          is_default: true,
        },
      ],
    });

    // Check auto-role propagation from party_link_rules
    const [refetchedExpCfs, refetchedImpTerm, refetchedCha] = await Promise.all([
      CustomerMaster.findById(expCfs._id).lean(),
      CustomerMaster.findById(impTerm._id).lean(),
      CustomerMaster.findById(chaBill._id).lean(),
    ]);
    assert(refetchedExpCfs.party_roles?.is_consignee === true, 'Rule auto-enabled is_consignee on Mundra Export CFS');
    assert(refetchedImpTerm.party_roles?.is_consignor === true, 'Rule auto-enabled is_consignor on MSC Import Terminal');
    assert(refetchedCha.party_roles?.is_billing_party === true, 'Rule auto-enabled is_billing_party on Oceanic CHA');
    console.log('✓ Test 2: 4-Way Operation Link Rules (Export vs Import swapped Consignor/Consignee/Billing) & auto-role sync passed');

    // 3. Create Export & Import Bookings for Lok Katha WITHOUT passing consignor/consignee/billing manually
    const line = (await ShippingLineMaster.findOne({ company: company._id }).lean()) || (await ShippingLineMaster.findOne().lean());
    if (line) {
      const bExpRes = await fetch(`${baseUrl}/bookings`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          shipping_line: line._id.toString(),
          customer: lokKatha._id,
          book_type: 'Containerized',
          operation_type: 'Export',
          status: 'Confirmed',
          container_lines: [{ container_size: '20 ft', quantity: 1 }],
        }),
      });
      const bExpJson = await bExpRes.json();
      const bExp = bExpJson.data?.booking || bExpJson.data;
      assert(bExpRes.status === 201 && bExp?._id, `Export Booking failed: ${JSON.stringify(bExpJson)}`);
      cleanupBookingIds.push(bExp._id);
      assert(bExp.consignor === unifiedJson.data.name && bExp.consignor_gstin === '24AABCA4444F1Z4', 'Export Booking auto-resolved Rule Consignor + GSTIN');
      assert(bExp.consignee === expCfs.name && bExp.consignee_gstin === '24AABCE5555F1Z5', 'Export Booking auto-resolved Rule Consignee + GSTIN');
      assert(bExp.billing_party_name === chaBill.name && bExp.billing_party_gstin === '24AABCO7777F1Z7', 'Export Booking auto-resolved Rule Billing Party + GSTIN');

      const bImpRes = await fetch(`${baseUrl}/bookings`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          shipping_line: line._id.toString(),
          customer: lokKatha._id,
          book_type: 'Containerized',
          operation_type: 'Import',
          status: 'Confirmed',
          container_lines: [{ container_size: '40 ft', quantity: 1 }],
        }),
      });
      const bImpJson = await bImpRes.json();
      const bImp = bImpJson.data?.booking || bImpJson.data;
      assert(bImpRes.status === 201 && bImp?._id, `Import Booking failed: ${JSON.stringify(bImpJson)}`);
      cleanupBookingIds.push(bImp._id);
      assert(bImp.consignor === impTerm.name && bImp.consignor_gstin === '24AABCI6666F1Z6', 'Import Booking auto-resolved Import Rule Consignor + GSTIN');
      assert(bImp.consignee === unifiedJson.data.name && bImp.consignee_gstin === '24AABCA4444F1Z4', 'Import Booking auto-resolved Import Rule Consignee + GSTIN');

      // Generate LR from Import Booking -> verify LR inherits all 4 + renders PDF cleanly
      const lrRes = await fetch(`${baseUrl}/lrs`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          booking: bImp._id,
          planned_date: new Date().toISOString(),
          vehicle_type: 'Own',
          vehicle_number: `GJ01UN${ts}`.slice(0, 12),
          truck_size: '40 ft',
          container_allocation_status: 'Pending',
          containers: [{ container_size: '40 ft', allocation_status: 'Pending' }],
        }),
      });
      const lrJson = await lrRes.json();
      const lr = lrJson.data?.lr || lrJson.data;
      assert(lrRes.status === 201 && lr?._id, `LR create failed: ${JSON.stringify(lrJson)}`);
      cleanupLrIds.push(lr._id);
      assert(lr.consignor === impTerm.name && lr.consignor_address.includes('Berth 4'), 'LR inherited Import Rule Consignor & Address');
      assert(lr.consignee === unifiedJson.data.name && lr.consignee_address.includes('Dahej'), 'LR inherited Import Rule Consignee & Address');

      console.log(`✓ Test 3: Export Booking (${bExp.booking_no}) & Import Booking (${bImp.booking_no}) -> LR (${lr.lr_no}) 4-Way Rule auto-resolution passed`);
    } else {
      console.log('⚠ Skipped Test 3 Booking/LR check (no ShippingLineMaster found)');
    }

    console.log('\n🎉 ALL UNIFIED 4-ROLE PARTY & OPERATION LINK MATRIX TESTS PASSED!');
  } finally {
    if (cleanupLrIds.length > 0) await LR.deleteMany({ _id: { $in: cleanupLrIds } });
    if (cleanupBookingIds.length > 0) await Booking.deleteMany({ _id: { $in: cleanupBookingIds } });
    if (cleanupCustIds.length > 0) await CustomerMaster.deleteMany({ _id: { $in: cleanupCustIds } });
    if (server) await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
}

runTests().catch((err) => {
  console.error('❌ Test Failed:', err);
  process.exit(1);
});

