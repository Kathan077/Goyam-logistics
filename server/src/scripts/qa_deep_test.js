import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

import { Booking } from '../models/Booking.model.js';
import { LR } from '../models/LR.model.js';
import { CustomerMaster } from '../models/CustomerMaster.model.js';
import { ShippingLineMaster } from '../models/ShippingLineMaster.model.js';
import { VehicleMaster } from '../models/VehicleMaster.model.js';
import { DriverMaster } from '../models/DriverMaster.model.js';
import { Company } from '../models/Company.model.js';
import { User } from '../models/User.model.js';
import bookingService from '../services/booking.service.js';
import lrService from '../services/lr.service.js';
import { generateLRPdf } from '../services/pdfGenerator.service.js';
import { calculateIsoCheckDigit } from '../utils/isoContainerValidator.js';

const makeValidContainer = (prefix = 'MSCU') => {
  const serial = String(Math.floor(100000 + Math.random() * 900000));
  const first10 = `${prefix}${serial}`;
  const checkDigit = calculateIsoCheckDigit(first10);
  return `${first10}${checkDigit}`;
};

async function runQATests() {
  const issues = [];
  console.log('=== STARTING DEEP QA SYSTEM TEST SUITE ===\n');

  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('✓ Connected to MongoDB Atlas.\n');

    const adminUser = await User.findOne({ role: 'ADMIN' });
    const empUser = await User.findOne({ role: { $in: ['BOOKING_EXECUTIVE', 'OPERATIONS_EXECUTIVE', 'EMPLOYEE'] } }) || adminUser;
    const company = await Company.findOne({ status: 'active' }) || await Company.findOne();
    const customer = await CustomerMaster.findOne({ is_active: true }) || await CustomerMaster.findOne();
    const shippingLine = await ShippingLineMaster.findOne({ is_active: true }) || await ShippingLineMaster.findOne();
    const vehicle = await VehicleMaster.findOne({ is_active: true }) || await VehicleMaster.findOne();
    const driver = await DriverMaster.findOne({ is_active: true }) || await DriverMaster.findOne();

    console.log(`Test Context:
- Admin User: ${adminUser?.name} (${adminUser?.email})
- Non-Admin User: ${empUser?.name} (${empUser?.role})
- Company: ${company?.name} (${company?._id})
- Customer: ${customer?.name} (${customer?._id})
- Shipping Line: ${shippingLine?.name} (${shippingLine?._id})
- Vehicle: ${vehicle?.vehicle_number} (${vehicle?._id})
- Driver: ${driver?.name} (${driver?._id})\n`);

    // ==========================================
    // TEST 1: Booking Creation with Auto-LR
    // ==========================================
    console.log('--- TEST 1: Booking Creation with Initial Vehicle/Container ---');
    try {
      const testRef1 = `TEST-REF-${Date.now().toString().slice(-6)}`;
      const bookingData1 = {
        company: company._id,
        customer: customer._id,
        shipping_line: shippingLine._id,
        shipping_line_booking_ref_no: testRef1,
        vessel_name: 'TEST VESSEL',
        voyage_no: 'V100',
        commodity: 'Tiles',
        vehicle_number: 'GJ01AB1234',
        container_no: 'MSCU1234567',
        truck_freight: 35000,
        driver_advance: 5000,
        diesel_ltr: 100,
        diesel_rate: 90,
        pickup_location: 'Mundra Port',
        destination: 'Morbi',
        container_lines: [{ container_size: '20 ft', container_type: 'Dry', quantity: 2 }]
      };

      const result1 = await bookingService.createBooking(bookingData1, adminUser._id);
      const b1 = result1.booking;
      console.log(`Created Booking: ${b1.booking_no} (_id: ${b1._id})`);

      // Check if auto-LR was created
      const autoLR = await LR.findOne({ booking: b1._id });
      if (!autoLR) {
        issues.push({
          severity: 'P1 - High Bug',
          area: 'Booking Service -> createBooking',
          summary: 'Auto-LR creation failed silently when vehicle_number & container_no were provided in bookingData.',
          cause: 'LR.model requires "company" field, but bookingService.js line 155 does not pass company to new LR(). Caught and suppressed at line 241.'
        });
        console.log('❌ ISSUE DETECTED: Auto-LR was NOT created!');
      } else {
        console.log(`✓ Auto-LR successfully created: ${autoLR.lr_no}`);
      }
    } catch (err) {
      console.log('❌ Error in Test 1:', err.message);
      issues.push({ severity: 'P0 - Blocker', area: 'Booking Creation', summary: err.message });
    }

    // ==========================================
    // TEST 2: Booking Update with Transport ERP Fields
    // ==========================================
    console.log('\n--- TEST 2: Booking Update with Transport ERP Fields ---');
    try {
      const testRef2 = `TEST-REF-UPD-${Date.now().toString().slice(-6)}`;
      const createRes = await bookingService.createBooking({
        company: company._id,
        customer: customer._id,
        shipping_line: shippingLine._id,
        shipping_line_booking_ref_no: testRef2,
        status: 'Draft',
        consignor: 'Test Consignor Corp',
        consignee: 'Test Consignee Ltd',
        container_lines: [{ container_size: '20 ft', container_type: 'Dry', quantity: 1 }]
      }, adminUser._id);

      const b2 = createRes.booking;

      // Now update transport ERP fields
      const updatePayload = {
        remarks: 'Updated remarks test',
        sailing_date: new Date('2026-11-15'),
        port: 'Mundra Port Updated',
        pod: 'Jebel Ali',
        billing_party_name: 'Custom Billing Party Ltd',
        company_account: 'SBI Logistics A/c',
        particulars: 'Ceramic Glazed Tiles',
        be_invoice_no: 'INV-2026-999',
        declared_value: 500000
      };

      const updateRes = await bookingService.updateBooking(b2._id, updatePayload, 'ADMIN', adminUser._id);
      const b2Updated = await Booking.findById(b2._id);

      const fieldsToCheck = ['sailing_date', 'port', 'pod', 'billing_party_name', 'company_account', 'particulars', 'be_invoice_no', 'declared_value'];
      const missingFields = [];
      for (const f of fieldsToCheck) {
        if (!b2Updated[f] || (f === 'declared_value' && b2Updated[f] !== 500000)) {
          missingFields.push(f);
        }
      }

      if (missingFields.length > 0) {
        issues.push({
          severity: 'P1 - High Bug',
          area: 'Booking Service -> updateBooking',
          summary: `Booking update silently ignores fields: ${missingFields.join(', ')}.`,
          cause: 'allowedDirectFields in booking.service.js line 440 strictly restricts to 16 legacy fields and drops all new transport ERP fields.'
        });
        console.log(`❌ ISSUE DETECTED: Fields missing after update: ${missingFields.join(', ')}`);
      } else {
        console.log('✓ All transport ERP fields updated successfully on Booking.');
      }
    } catch (err) {
      console.log('❌ Error in Test 2:', err.message);
      issues.push({ severity: 'P1', area: 'Booking Update', summary: err.message });
    }

    // ==========================================
    // TEST 3: Editing Locked Booking (Non-Admin & Remarks)
    // ==========================================
    console.log('\n--- TEST 3: Editing Locked Booking (Non-Admin & Remarks) ---');
    try {
      const testRef3 = `TEST-REF-LOCK-${Date.now().toString().slice(-6)}`;
      const createRes = await bookingService.createBooking({
        company: company._id,
        customer: customer._id,
        shipping_line: shippingLine._id,
        shipping_line_booking_ref_no: testRef3,
        status: 'Draft',
        consignor: 'Test Consignor Corp',
        consignee: 'Test Consignee Ltd',
        container_lines: [{ container_size: '20 ft', container_type: 'Dry', quantity: 1 }]
      }, adminUser._id);

      const b3 = createRes.booking;
      // Confirm the booking
      await bookingService.confirmBooking(b3._id, adminUser._id);
      console.log(`Confirmed Booking: ${b3.booking_no} (is_locked: true)`);

      // Attempt updating with payload that UI sends (UI sends entire formData even if user only changes remarks)
      const uiPayload = {
        customer: b3.customer._id || b3.customer,
        shipping_line: b3.shipping_line._id || b3.shipping_line,
        shipping_line_booking_ref_no: b3.shipping_line_booking_ref_no,
        consignor: b3.consignor,
        remarks: 'Driver reported slight delay'
      };

      try {
        await bookingService.updateBooking(b3._id, uiPayload, 'BOOKING_EXECUTIVE', empUser._id);
        console.log('✓ Non-admin was able to update remarks.');
      } catch (lockErr) {
        issues.push({
          severity: 'P1 - High Bug',
          area: 'Booking Service -> updateBooking & CreateBookingModal',
          summary: 'Non-Admin user cannot update remarks on a Confirmed/Locked booking because CreateBookingModal submits all form fields, which triggers backend 403 BOOKING_LOCKED.',
          cause: 'Backend checks Object.keys(updateData).filter(f => f !== "remarks"). Since UI sends whole formData, non-admin gets blocked even when only changing remarks.'
        });
        console.log(`❌ ISSUE DETECTED: Non-admin blocked from updating remarks: ${lockErr.message}`);
      }
    } catch (err) {
      console.log('❌ Error in Test 3:', err.message);
    }

    // ==========================================
    // TEST 4: LR Creation, Capacity & ISO Container Check
    // ==========================================
    console.log('\n--- TEST 4: LR Creation, Capacity & ISO Container Check ---');
    try {
      const testRef4 = `TEST-REF-LR-${Date.now().toString().slice(-6)}`;
      const createRes = await bookingService.createBooking({
        company: company._id,
        customer: customer._id,
        shipping_line: shippingLine._id,
        shipping_line_booking_ref_no: testRef4,
        status: 'Draft',
        consignor: 'Test Consignor Corp',
        consignee: 'Test Consignee Ltd',
        container_lines: [{ container_size: '20 ft', container_type: 'Dry', quantity: 2 }]
      }, adminUser._id);

      const b4 = createRes.booking;
      await bookingService.confirmBooking(b4._id, adminUser._id);

      // 4A: Capacity violation check (2x 40ft on 40ft truck)
      try {
        await lrService.createLR({
          booking: b4._id,
          vehicle_type: 'Own',
          vehicle_number: 'MH12AB1234',
          truck_size: '40 ft',
          driver_name: 'Ramesh Singh',
          driver_mobile: '9876543210',
          driver_licence_number: 'MH1220100012345',
          driver_licence_expiry: new Date(Date.now() + 365*24*60*60*1000),
          containers: [
            { container_no: 'MSCU1234567', container_size: '40 ft', container_type: 'Dry' },
            { container_no: 'TGHU7654321', container_size: '40 ft', container_type: 'Dry' }
          ],
          planned_date: new Date(),
          from_location: 'Mundra',
          to_location: 'Ahmedabad'
        }, adminUser._id);
        console.log('❌ FAILED: Capacity violation was NOT blocked!');
      } catch (capErr) {
        console.log(`✓ Capacity violation correctly blocked: ${capErr.message}`);
      }

      // 4B: Invalid ISO container check
      try {
        await lrService.createLR({
          booking: b4._id,
          vehicle_type: 'Own',
          vehicle_number: 'MH12AB1234',
          truck_size: '20 ft',
          driver_name: 'Ramesh Singh',
          driver_mobile: '9876543210',
          driver_licence_number: 'MH1220100012345',
          driver_licence_expiry: new Date(Date.now() + 365*24*60*60*1000),
          containers: [
            { container_no: 'INVALID123', container_size: '20 ft', container_type: 'Dry' }
          ],
          planned_date: new Date(),
          from_location: 'Mundra',
          to_location: 'Ahmedabad'
        }, adminUser._id);
        console.log('❌ FAILED: Invalid ISO container was NOT blocked!');
      } catch (isoErr) {
        console.log(`✓ Invalid ISO container correctly blocked: ${isoErr.message}`);
      }

      // 4C: Valid LR Creation
      const validLR = await lrService.createLR({
        booking: b4._id,
        vehicle_type: 'Own',
        vehicle_number: 'MH12AB1234',
        truck_size: '20 ft',
        driver_name: 'Ramesh Singh',
        driver_mobile: '9876543210',
        driver_licence_number: 'MH1220100012345',
        driver_licence_expiry: new Date(Date.now() + 365*24*60*60*1000),
        containers: [
          { container_no: makeValidContainer('MSCU'), container_size: '20 ft', container_type: 'Dry' }
        ],
        planned_date: new Date(),
        from_location: 'Mundra',
        to_location: 'Ahmedabad',
        freight_amount: 40000,
        kick_off_money: 5000,
        diesel_ltr: 100,
        diesel_rate: 90
      }, adminUser._id);

      console.log(`✓ Valid LR created: ${validLR.lr_no} (Status: ${validLR.status})`);

      // Verify sync with booking
      const b4Synced = await Booking.findById(b4._id);
      console.log(`Booking ${b4Synced.booking_no} status: ${b4Synced.status}, Assigned: ${b4Synced.container_lines[0].assigned_quantity}/2`);
      if (b4Synced.status !== 'In Progress' || b4Synced.container_lines[0].assigned_quantity !== 1) {
        issues.push({
          severity: 'P1 - High Bug',
          area: 'Booking/LR Container Sync',
          summary: `Booking status or assigned_quantity not properly updated after LR creation. Expected 'In Progress' & 1 assigned, got '${b4Synced.status}' & ${b4Synced.container_lines[0].assigned_quantity}.`
        });
        console.log('❌ ISSUE DETECTED: Booking container assignment sync mismatch!');
      } else {
        console.log('✓ Booking container assignment sync verified.');
      }
    } catch (err) {
      console.log('❌ Error in Test 4:', err.message);
      issues.push({ severity: 'P1', area: 'LR Creation', summary: err.message });
    }

    // ==========================================
    // TEST 5: LR Financial & Surcharge Updates
    // ==========================================
    console.log('\n--- TEST 5: LR Update with Surcharges, Diesel & Vouchers ---');
    try {
      const testRef5 = `TEST-REF-LRUPD-${Date.now().toString().slice(-6)}`;
      const createRes = await bookingService.createBooking({
        company: company._id,
        customer: customer._id,
        shipping_line: shippingLine._id,
        shipping_line_booking_ref_no: testRef5,
        status: 'Draft',
        consignor: 'Test Consignor Corp',
        consignee: 'Test Consignee Ltd',
        container_lines: [{ container_size: '20 ft', container_type: 'Dry', quantity: 1 }]
      }, adminUser._id);
      await bookingService.confirmBooking(createRes.booking._id, adminUser._id);

      const lr5 = await lrService.createLR({
        booking: createRes.booking._id,
        vehicle_type: 'Own',
        vehicle_number: 'GJ01XY9999',
        truck_size: '20 ft',
        driver_name: 'Dinesh Kumar',
        driver_mobile: '9898989898',
        driver_licence_number: 'GJ0120150099999',
        driver_licence_expiry: new Date(Date.now() + 365*24*60*60*1000),
        containers: [{ container_no: makeValidContainer('MEDU'), container_size: '20 ft', container_type: 'Dry' }],
        planned_date: new Date(),
        from_location: 'Kandla',
        to_location: 'Surat',
        freight_amount: 50000,
        kick_off_money: 10000
      }, adminUser._id);

      // Now attempt to update with surcharges and diesel
      const lrUpdatePayload = {
        diesel_ltr: 150,
        diesel_rate: 92,
        diesel_slip_no: 'SLIP-9988',
        detention_charge: 2500,
        extra_charge: 1000,
        weighment_charge: 500,
        voucher_slips: {
          g_adv_e_no: 'V-001',
          diesel_e_no: 'D-002'
        }
      };

      await lrService.updateLR(lr5._id, lrUpdatePayload, 'ADMIN', adminUser._id);
      const lr5Updated = await LR.findById(lr5._id);

      console.log(`LR5 After Update:
- Diesel LTR: ${lr5Updated.diesel_ltr} (expected 150)
- Diesel Amount: ${lr5Updated.diesel_amount} (expected 13800)
- Diesel Slip No: ${lr5Updated.diesel_slip_no} (expected 'SLIP-9988')
- Detention Charge: ${lr5Updated.detention_charge} (expected 2500)
- Extra Charge: ${lr5Updated.extra_charge} (expected 1000)
- Voucher Slip G-Adv: ${lr5Updated.voucher_slips?.g_adv_e_no} (expected 'V-001')`);

      const missingLRFields = [];
      if (lr5Updated.diesel_ltr !== 150) missingLRFields.push('diesel_ltr');
      if (lr5Updated.diesel_slip_no !== 'SLIP-9988') missingLRFields.push('diesel_slip_no');
      if (lr5Updated.detention_charge !== 2500) missingLRFields.push('detention_charge');
      if (lr5Updated.voucher_slips?.g_adv_e_no !== 'V-001') missingLRFields.push('voucher_slips');

      if (missingLRFields.length > 0) {
        issues.push({
          severity: 'P1 - High Bug',
          area: 'LR Service -> updateLR',
          summary: `LR update silently ignores fields: ${missingLRFields.join(', ')}.`,
          cause: 'directFields in lr.service.js line 282 does not include diesel, surcharge, or voucher slip fields. Only standard 25 fields are mapped.'
        });
        console.log(`❌ ISSUE DETECTED: Missing LR updated fields: ${missingLRFields.join(', ')}`);
      } else {
        console.log('✓ All financial and surcharge fields updated successfully on LR.');
      }
    } catch (err) {
      console.log('❌ Error in Test 5:', err.message);
      issues.push({ severity: 'P1', area: 'LR Update', summary: err.message });
    }

    // ==========================================
    // TEST 6: Complete Lifecycle State Transitions
    // ==========================================
    console.log('\n--- TEST 6: Complete LR Lifecycle State Transitions ---');
    try {
      const testRef6 = `TEST-REF-FLOW-${Date.now().toString().slice(-6)}`;
      const createRes = await bookingService.createBooking({
        company: company._id,
        customer: customer._id,
        shipping_line: shippingLine._id,
        shipping_line_booking_ref_no: testRef6,
        status: 'Draft',
        consignor: 'Test Consignor Corp',
        consignee: 'Test Consignee Ltd',
        container_lines: [{ container_size: '20 ft', container_type: 'Dry', quantity: 1 }]
      }, adminUser._id);
      await bookingService.confirmBooking(createRes.booking._id, adminUser._id);

      const lr6 = await lrService.createLR({
        booking: createRes.booking._id,
        vehicle_type: 'Own',
        vehicle_number: 'GJ03AA1111',
        truck_size: '20 ft',
        driver_name: 'Mohan Lal',
        driver_mobile: '9123456780',
        driver_licence_number: 'GJ0320180011111',
        driver_licence_expiry: new Date(Date.now() + 365*24*60*60*1000),
        containers: [{ container_no: makeValidContainer('HLXU'), container_size: '20 ft', container_type: 'Dry' }],
        planned_date: new Date(),
        from_location: 'Mundra',
        to_location: 'Baroda',
        freight_amount: 30000
      }, adminUser._id);

      console.log(`LR State 1: ${lr6.status}`);

      // Step 2: Loaded
      const lrStep2 = await lrService.updateLRStatus(lr6._id, 'Loaded', { notes: 'Container loaded at port' }, 'ADMIN', adminUser._id);
      console.log(`LR State 2: ${lrStep2.status}`);

      // Step 3: In Transit without departure date should FAIL
      try {
        await lrService.updateLRStatus(lr6._id, 'In Transit', {}, 'ADMIN', adminUser._id);
        console.log('❌ FAILED: Transition to In Transit without departure_date was NOT blocked!');
      } catch (depErr) {
        console.log(`✓ In Transit departure date enforcement working: ${depErr.message}`);
      }

      // Step 4: In Transit with departure date
      const lrStep4 = await lrService.updateLRStatus(lr6._id, 'In Transit', { departure_date: new Date() }, 'ADMIN', adminUser._id);
      console.log(`LR State 3: ${lrStep4.status}`);

      // Step 5: Delivered
      const lrStep5 = await lrService.updateLRStatus(lr6._id, 'Delivered', { delivery_date: new Date() }, 'ADMIN', adminUser._id);
      console.log(`LR State 4: ${lrStep5.status}`);

      // Step 6: Closed
      const lrStep6 = await lrService.updateLRStatus(lr6._id, 'Closed', { notes: 'Settlement verified' }, 'ADMIN', adminUser._id);
      console.log(`LR State 5: ${lrStep6.status} (is_locked: ${lrStep6.is_locked})`);

      // Verify booking status is now Completed
      const b6Final = await Booking.findById(createRes.booking._id);
      console.log(`Booking Status after LR closed: ${b6Final.status} (expected: Completed)`);
      if (b6Final.status !== 'Completed') {
        issues.push({
          severity: 'P1 - High Bug',
          area: 'Booking Auto-Completion',
          summary: `Booking was not set to 'Completed' after all containers were fulfilled and linked LR closed. Status remained: '${b6Final.status}'.`,
          cause: 'updateLRStatus does not trigger syncBookingContainerAssignments on status transitions (only lr.save during updateLR does).'
        });
        console.log('❌ ISSUE DETECTED: Booking did NOT auto-complete when LR was closed!');
      } else {
        console.log('✓ Booking automatically updated to Completed!');
      }
    } catch (err) {
      console.log('❌ Error in Test 6:', err.message);
      issues.push({ severity: 'P1', area: 'LR Lifecycle Transitions', summary: err.message });
    }

    // ==========================================
    // TEST 7: PDF Generation Engine
    // ==========================================
    console.log('\n--- TEST 7: PDF Generation Engine ---');
    try {
      const anyLR = await LR.findOne().populate('booking').populate('vehicle').populate('driver');
      if (anyLR) {
        const buffer = await generateLRPdf(anyLR, 'COMPANY');
        if (buffer && buffer.length > 500) {
          console.log(`✓ PDF Generation succeeded: ${buffer.length} bytes.`);
        } else {
          console.log('❌ PDF buffer too small or empty!');
          issues.push({ severity: 'P1', area: 'PDF Generator', summary: 'PDF Buffer generation returned empty or corrupted buffer.' });
        }
      }
    } catch (err) {
      console.log('❌ Error in Test 7 PDF Generator:', err.message);
      issues.push({ severity: 'P1', area: 'PDF Generator', summary: err.message });
    }

    console.log('\n=== QA DEEP TEST EXECUTION SUMMARY ===');
    console.log(`Total Issues Discovered: ${issues.length}`);
    console.table(issues);

    await mongoose.disconnect();
  } catch (globalErr) {
    console.error('Fatal Test Harness Error:', globalErr);
  }
}

runQATests();
