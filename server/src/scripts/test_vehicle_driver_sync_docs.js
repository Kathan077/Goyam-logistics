import http from 'http';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
dotenv.config();

import app from '../app.js';
import envConfig from '../config/env.js';
import { User } from '../models/User.model.js';
import { Company } from '../models/Company.model.js';
import { VehicleMaster } from '../models/VehicleMaster.model.js';
import { DriverMaster } from '../models/DriverMaster.model.js';
import { CustomerMaster } from '../models/CustomerMaster.model.js';
import { ShippingLineMaster } from '../models/ShippingLineMaster.model.js';
import { Booking } from '../models/Booking.model.js';
import { LR } from '../models/LR.model.js';
import { ContainerRegister } from '../models/ContainerRegister.model.js';
import { Counter } from '../services/numberSequence.service.js';

const assert = (cond, msg) => {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
};

async function runTests() {
  let server;
  const createdVehicleIds = [];
  const createdDriverIds = [];
  let createdCustomerId = null;
  let createdOwnerCustomerId = null;
  let createdShippingLineId = null;
  let createdBookingId = null;
  let createdLrId = null;
  let prevDriverCounterSeq = null;

  try {
    await mongoose.connect(envConfig.mongoUri);
    console.log('✓ Connected to MongoDB Atlas');
    const preCounter = await Counter.findOne({ company: null, entity: 'DRIVER_ID', year: 0 }).lean();
    prevDriverCounterSeq = preCounter ? preCounter.seq : 0;

    const adminUser = await User.findOne({ role: 'ADMIN' }).lean();
    const companies = await Company.find({ isActive: true }).sort({ code: 1 }).lean();
    assert(adminUser && companies.length >= 1, 'Admin user and active Companies must exist');

    const company1 = companies[0];
    const company2 = companies[1] || companies[0];

    const token = jwt.sign({ id: adminUser._id, role: adminUser.role }, envConfig.jwt.secret, {
      expiresIn: '1h',
    });

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const serverOrigin = `http://127.0.0.1:${server.address().port}`;
    const baseUrl = `${serverOrigin}/api/v1`;
    const jsonHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'x-company-id': company1._id.toString(),
    };
    const authHeaders = {
      Authorization: `Bearer ${token}`,
      'x-company-id': company1._id.toString(),
    };

    const ts = Date.now().toString().slice(-5);

    // 1. Verify /api/v1/companies returns all active companies with full metadata
    const resComp = await fetch(`${baseUrl}/companies`, { headers: jsonHeaders });
    const compJson = await resComp.json();
    assert(resComp.status === 200 && Array.isArray(compJson.data), 'GET /companies failed');
    assert(compJson.data.length >= 1, 'No active companies returned');
    console.log(`✓ Operating companies returned: ${compJson.data.map((c) => c.code).join(', ')}`);

    // 2. Create two Drivers (Driver A and Driver B)
    const createDrv = async (name, mobile, dl) => {
      const r = await fetch(`${baseUrl}/masters/drivers`, {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({
          name,
          mobile,
          mobile_numbers: [
            { number: mobile, label: 'Primary', is_primary: true },
            { number: `97000${ts}`, label: 'WhatsApp', is_primary: false },
          ],
          joining_date: '2025-06-15',
          leaving_date: '2026-10-01',
          aadhaar_number: '123412341234',
          pan_number: 'ABCDE1234F',
          address: 'Transport Nagar, Kalamboli',
          bank_accounts: [
            {
              bank_name: 'HDFC Bank',
              account_holder_name: 'Secondary Holder',
              bank_account_no: '501001234567',
              bank_ifsc: 'HDFC0000123',
              upi_id: 'pilot@hdfc',
              is_primary: false,
              remarks: 'Alternate',
            },
            {
              bank_name: 'SBI Bank',
              account_holder_name: name,
              bank_account_no: '301122334455',
              bank_ifsc: 'SBIN0000456',
              upi_id: 'pilot@oksbi',
              is_primary: true,
              remarks: 'Primary Salary',
            },
          ],
          licence_number: dl,
          licence_expiry: '2028-05-01',
          licence_type: 'HMV',
        }),
      });
      const j = await r.json();
      assert(r.status === 201 && j.data?._id, `Create driver failed: ${JSON.stringify(j)}`);
      createdDriverIds.push(j.data._id);
      return j.data;
    };

    const nextIdRes = await (await fetch(`${baseUrl}/masters/drivers/next-id`, { headers: jsonHeaders })).json();
    assert(nextIdRes.data?.nextDriverId?.startsWith('DRV-'), 'GET /drivers/next-id preview failed');

    // Create Driver A and Driver B concurrently without driver_id -> must auto-assign strictly unique DRV-XXXX IDs
    const [driverA, driverB, driverC] = await Promise.all([
      createDrv(`Test Pilot Alpha ${ts}`, `98111${ts}`, `DL-A-${ts}`),
      createDrv(`Test Pilot Beta ${ts}`, `98222${ts}`, `DL-B-${ts}`),
      createDrv(`Test Pilot Gamma ${ts}`, `98333${ts}`, `DL-C-${ts}`),
    ]);
    assert(
      driverA.driver_id && driverB.driver_id && driverC.driver_id,
      'Concurrent drivers without driver_id must all receive automatic DRV-XXXX IDs'
    );
    const idSet = new Set([driverA.driver_id, driverB.driver_id, driverC.driver_id]);
    assert(idSet.size === 3, `Concurrent driver IDs collided: ${[...idSet].join(', ')}`);

    // Verify search by driver_id returns exact driver
    const searchByIdRes = await (
      await fetch(`${baseUrl}/masters/drivers?search=${encodeURIComponent(driverB.driver_id)}`, {
        headers: jsonHeaders,
      })
    ).json();
    const searchMatches = searchByIdRes.data || [];
    assert(
      searchMatches.some((d) => d._id === driverB._id && d.driver_id === driverB.driver_id),
      `Search by driver_id '${driverB.driver_id}' did not return Driver B`
    );

    assert(
      driverA.joining_date &&
        driverA.leaving_date &&
        Array.isArray(driverA.bank_accounts) &&
        driverA.bank_accounts.length === 2 &&
        driverA.bank_name === 'SBI Bank' &&
        driverA.bank_account_no === '301122334455',
      'Driver joining_date, leaving_date and multiple bank_accounts with primary sync must persist cleanly'
    );
    console.log(`✓ Concurrent auto Driver IDs [${driverA.driver_id}, ${driverB.driver_id}, ${driverC.driver_id}] & ID Search verified`);

    // 3. Create Vehicle V1 owned by company1 and linked to Driver A
    const resV1 = await fetch(`${baseUrl}/masters/vehicles`, {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({
        vehicle_number: `GJ12T${ts}1`,
        truck_size: '40 ft',
        type: 'Own',
        owner_company: company1._id.toString(),
        owner_details: 'Hypothecated HDFC Test Note',
        assigned_driver: driverA._id.toString(),
        driver_assigned_from: '2026-01-01',
      }),
    });
    const v1Json = await resV1.json();
    assert(resV1.status === 201 && v1Json.data?._id, `Create V1 failed: ${JSON.stringify(v1Json)}`);
    const v1 = v1Json.data;
    createdVehicleIds.push(v1._id);

    assert(v1.owner_company_code === company1.code, 'V1 owner_company_code should match company1');
    assert(
      (v1.assigned_driver?._id || v1.assigned_driver) === driverA._id,
      'V1 should be linked to Driver A'
    );

    // Check reverse side on Driver A immediately
    const drvAAfterV1 = await (await fetch(`${baseUrl}/masters/drivers/${driverA._id}`, { headers: jsonHeaders })).json();
    assert(
      (drvAAfterV1.data.assigned_vehicle_id?._id || drvAAfterV1.data.assigned_vehicle_id) === v1._id,
      'Driver A assigned_vehicle_id must auto-sync to V1'
    );
    assert(
      drvAAfterV1.data.assigned_vehicle === v1.vehicle_number,
      'Driver A assigned_vehicle plate must match V1'
    );
    console.log('✓ Bidirectional sync confirmed on Vehicle create -> Driver updated');

    // 4. Reassign V1 from Driver A -> Driver B via Vehicle PUT with explicit transfer date 2026-06-01
    const resV1Upd = await fetch(`${baseUrl}/masters/vehicles/${v1._id}`, {
      method: 'PUT',
      headers: jsonHeaders,
      body: JSON.stringify({
        assigned_driver: driverB._id.toString(),
        driver_assigned_from: '2026-06-01',
      }),
    });
    assert(resV1Upd.status === 200, 'V1 update failed');

    const drvAAfterReassign = await (await fetch(`${baseUrl}/masters/drivers/${driverA._id}`, { headers: jsonHeaders })).json();
    const drvBAfterReassign = await (await fetch(`${baseUrl}/masters/drivers/${driverB._id}`, { headers: jsonHeaders })).json();
    assert(
      !drvAAfterReassign.data.assigned_vehicle_id && !drvAAfterReassign.data.assigned_vehicle,
      'Old Driver A must be unlinked after V1 reassigned to Driver B'
    );
    assert(
      (drvBAfterReassign.data.assigned_vehicle_id?._id || drvBAfterReassign.data.assigned_vehicle_id) === v1._id,
      'New Driver B must be linked to V1'
    );

    // Check driver_history & vehicle_history exact handover dates on V1 and Driver A
    const v1AfterReassign = await (await fetch(`${baseUrl}/masters/vehicles/${v1._id}`, { headers: jsonHeaders })).json();
    const v1Hist = v1AfterReassign.data.driver_history || [];
    assert(v1Hist.length === 2, `V1 driver_history expected 2 entries, got ${v1Hist.length}`);
    assert(!v1Hist[0].is_current && new Date(v1Hist[0].to_date).toISOString().startsWith('2026-06-01'), 'Old Driver A tenure on V1 must close on handover date 2026-06-01');
    assert(v1Hist[1].is_current && new Date(v1Hist[1].from_date).toISOString().startsWith('2026-06-01') && v1Hist[1].to_date === null, 'Driver B tenure on V1 must start on 2026-06-01 (to_date null)');
    const dAHist = drvAAfterReassign.data.vehicle_history || [];
    assert(
      dAHist.length >= 1 &&
        !dAHist[0].is_current &&
        new Date(dAHist[0].from_date).toISOString().startsWith('2026-01-01') &&
        new Date(dAHist[0].to_date).toISOString().startsWith('2026-06-01'),
      'Driver A past vehicle tenure must show exact 2026-01-01 -> 2026-06-01 dates'
    );
    console.log('✓ Vehicle reassignment unlinked Driver A, linked Driver B & preserved exact From->To dates');

    // 5. Create V2 (for company2) without driver, then link from Driver A side + edit Driver A name/mobile
    const resV2 = await fetch(`${baseUrl}/masters/vehicles`, {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({
        vehicle_number: `GJ12T${ts}2`,
        truck_size: '20 ft',
        type: 'Own',
        owner_company: company2._id.toString(),
      }),
    });
    const v2 = (await resV2.json()).data;
    createdVehicleIds.push(v2._id);

    const resDrvAUpd = await fetch(`${baseUrl}/masters/drivers/${driverA._id}`, {
      method: 'PUT',
      headers: jsonHeaders,
      body: JSON.stringify({
        name: `Pilot Alpha Updated ${ts}`,
        mobile: `99999${ts}`,
        assigned_vehicle_id: v2._id.toString(),
        vehicle_assigned_from: '2026-09-15',
      }),
    });
    assert(resDrvAUpd.status === 200, 'Driver A PUT failed');

    const resDrvAFetched = await (await fetch(`${baseUrl}/masters/drivers/${driverA._id}`, { headers: jsonHeaders })).json();
    assert(
      resDrvAFetched.data.vehicle_assigned_from &&
        new Date(resDrvAFetched.data.vehicle_assigned_from).toISOString().startsWith('2026-09-15'),
      'Driver A vehicle_assigned_from must record exact transfer date 2026-09-15'
    );

    const v2AfterDrv = await (await fetch(`${baseUrl}/masters/vehicles/${v2._id}`, { headers: jsonHeaders })).json();
    assert(
      (v2AfterDrv.data.assigned_driver?._id || v2AfterDrv.data.assigned_driver) === driverA._id,
      'V2 assigned_driver must sync when edited from Driver side'
    );
    assert(
      v2AfterDrv.data.assigned_driver_name === `Pilot Alpha Updated ${ts}` &&
        v2AfterDrv.data.assigned_driver_mobile === `99999${ts}`,
      'Driver name & mobile edits must propagate to linked Vehicle'
    );
    console.log('✓ Driver -> Vehicle two-way sync and name/mobile propagation confirmed');

    // 6. Upload Year-Wise PDF doc to Vehicle V1 (INSURANCE, FY 2026-27) & check static download + auto expiry sync
    const dummyPdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n', 'utf8');
    const vForm = new FormData();
    vForm.append('doc_id', `VDOC-${ts}`);
    vForm.append('doc_year', '2026-27');
    vForm.append('doc_type', 'INSURANCE');
    vForm.append('doc_label', 'Motor Insurance Policy');
    vForm.append('issue_date', '2026-08-15');
    vForm.append('expiry_date', '2027-08-15');
    vForm.append('document', new Blob([dummyPdf], { type: 'application/pdf' }), `ins_${ts}.pdf`);

    const upVRes = await fetch(`${baseUrl}/masters/vehicles/${v1._id}/documents`, {
      method: 'POST',
      headers: authHeaders,
      body: vForm,
    });
    const upVJson = await upVRes.json();
    assert(upVRes.status === 200, `Vehicle doc upload failed: ${JSON.stringify(upVJson)}`);
    const vDoc = (upVJson.data.documents || []).find((d) => d.doc_id === `VDOC-${ts}`);
    assert(vDoc && vDoc.doc_year === '2026-27' && vDoc.file_url, 'Uploaded vehicle doc metadata missing');
    assert(
      new Date(upVJson.data.insurance_expiry).toISOString().startsWith('2027-08-15'),
      'Vehicle insurance_expiry must auto-sync from year-wise INSURANCE doc'
    );

    const staticVRes = await fetch(`${serverOrigin}${vDoc.file_url}`);
    assert(staticVRes.status === 200, `Uploaded vehicle PDF not reachable: ${staticVRes.status}`);

    // Upload Year-Wise PDF doc to Driver A (LICENCE, FY 2026-27)
    const dForm = new FormData();
    dForm.append('doc_id', `DDOC-${ts}`);
    dForm.append('doc_year', '2026-27');
    dForm.append('doc_type', 'LICENCE');
    dForm.append('doc_label', 'Driving Licence (DL)');
    dForm.append('issue_date', '2026-04-01');
    dForm.append('expiry_date', '2029-11-20');
    dForm.append('document', new Blob([dummyPdf], { type: 'application/pdf' }), `dl_${ts}.pdf`);

    const upDRes = await fetch(`${baseUrl}/masters/drivers/${driverA._id}/documents`, {
      method: 'POST',
      headers: authHeaders,
      body: dForm,
    });
    const upDJson = await upDRes.json();
    assert(upDRes.status === 200, `Driver doc upload failed: ${JSON.stringify(upDJson)}`);
    const dDoc = (upDJson.data.documents || []).find((d) => d.doc_id === `DDOC-${ts}`);
    assert(dDoc && dDoc.file_url, 'Uploaded driver doc metadata missing');
    assert(
      new Date(upDJson.data.licence_expiry).toISOString().startsWith('2029-11-20'),
      'Driver licence_expiry must auto-sync from year-wise LICENCE doc'
    );

    const staticDRes = await fetch(`${serverOrigin}${dDoc.file_url}`);
    assert(staticDRes.status === 200, `Uploaded driver PDF not reachable: ${staticDRes.status}`);
    console.log('✓ Year-wise PDF upload, HTTP 200 download & expiry sync verified on Vehicle & Driver');

    // 7. Delete uploaded docs & confirm cleanup
    const delVDoc = await fetch(`${baseUrl}/masters/vehicles/${v1._id}/documents/${vDoc.doc_id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    assert(delVDoc.status === 200, 'Delete vehicle doc failed');

    const delDDoc = await fetch(`${baseUrl}/masters/drivers/${driverA._id}/documents/${dDoc.doc_id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    assert(delDDoc.status === 200, 'Delete driver doc failed');
    console.log('✓ Document deletion & cleanup verified');

    // 8. Verify Common/Lifetime RC_BOOK doc + Driver Complete Dossier PDF endpoint ("चिठ्ठा")
    const rcForm = new FormData();
    rcForm.append('doc_id', `RC-${ts}`);
    rcForm.append('doc_year', 'COMMON');
    rcForm.append('doc_scope', 'COMMON');
    rcForm.append('doc_type', 'RC_BOOK');
    rcForm.append('doc_label', 'RC Book (Registration Certificate)');
    rcForm.append('issue_date', '2022-04-01');
    rcForm.append('is_lifetime', 'true');
    rcForm.append('document', new Blob([dummyPdf], { type: 'application/pdf' }), `rc_${ts}.pdf`);
    const rcUp = await fetch(`${baseUrl}/masters/vehicles/${v1._id}/documents`, {
      method: 'POST',
      headers: authHeaders,
      body: rcForm,
    });
    const rcJson = await rcUp.json();
    assert(rcUp.status === 200, 'Vehicle Common/Lifetime RC Book upload failed');
    const rcDoc = (rcJson.data.documents || []).find((d) => d.doc_type === 'RC_BOOK');
    assert(rcDoc?.doc_scope === 'COMMON' && rcDoc?.is_lifetime === true && rcDoc?.expiry_date === null, 'RC Book must save as permanent lifetime doc with no expiry');

    const pdfRes = await fetch(`${baseUrl}/masters/drivers/${driverA._id}/dossier-pdf`, {
      headers: authHeaders,
    });
    assert(pdfRes.status === 200, `Driver dossier PDF failed: ${pdfRes.status}`);
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    assert(pdfBuf.subarray(0, 5).toString('utf8') === '%PDF-' && pdfBuf.length > 1200, 'Driver dossier PDF output invalid');
    console.log(`✓ Common/Lifetime RC Book & Driver Complete Dossier PDF (${pdfBuf.length} bytes) verified`);

    // Cleanup temporary RC PDF disk file before finishing
    await fetch(`${baseUrl}/masters/vehicles/${v1._id}/documents/${rcDoc.doc_id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });

    // 9. Verify non-blocking LR creation with ONLY unregistered walk-in vehicle_number & missing KYC
    const testCust = await CustomerMaster.create({
      name: `WalkIn KYC Test Client ${ts}`,
      code: `WK${ts}`,
      company: company1._id,
    });
    createdCustomerId = testCust._id;

    const testLine = await ShippingLineMaster.create({
      name: `WalkIn Test Line ${ts}`,
      code: `WL${ts}`,
    });
    createdShippingLineId = testLine._id;

    const testBooking = await Booking.create({
      company: company1._id,
      booking_no: `BK-KYC-${ts}`,
      shipping_line_booking_ref_no: `SLREF-${ts}`,
      book_type: 'Container Export',
      operation_type: 'Export',
      customer: testCust._id,
      shipping_line: testLine._id,
      vessel_name: 'MV TEST VESSEL',
      voyage_no: 'V101',
      pickup_location: 'Mundra Empty Yard',
      loading_location: 'Ahmedabad Factory',
      port: 'Mundra Port',
      container_size: '40 ft',
      container_type: 'Dry',
      number_of_containers: 1,
      status: 'Confirmed',
    });
    createdBookingId = testBooking._id;

    const testContainer = `WALK10${ts}`;
    const lrRes = await fetch(`${baseUrl}/bookings/${testBooking._id}/lrs`, {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({
        company: company1._id.toString(),
        vehicle_type: 'Market',
        vehicle_number: `MH99WALKIN${ts}`,
        truck_size: '40 ft',
        driver_name: '',
        driver_mobile: '',
        driver_licence_number: '',
        driver_licence_expiry: null,
        planned_date: '2026-12-05',
        containers: [{ container_no: testContainer, allocation_status: 'Allocated', container_size: '40 ft', container_type: 'Dry', container_category: 'EX' }],
        freight_amount: 15000,
        truck_freight: 15000,
        from_location: 'Mundra',
        to_location: 'Ahmedabad',
        pickup_locations: [{ location: 'Mundra' }],
        drop_locations: [{ location: 'Ahmedabad' }],
      }),
    });
    const lrJson = await lrRes.json();
    assert(lrRes.status === 201, `Non-blocking walk-in LR creation failed: ${JSON.stringify(lrJson)}`);
    const lrRecord = lrJson.data?.lr || lrJson.data;
    createdLrId = lrRecord._id;
    assert(lrRecord.kyc_incomplete === true, 'LR for unregistered walk-in vehicle must flag kyc_incomplete=true');
    assert(
      Array.isArray(lrRecord.kyc_missing_items) &&
        lrRecord.kyc_missing_items.some((msg) => msg.includes('NOT registered')),
      'kyc_missing_items must list unregistered vehicle notice'
    );
    console.log(`✓ Non-blocking walk-in LR created (${lrRecord.lr_no}) with Red KYC alert flags: [${lrRecord.kyc_missing_items.join(', ')}]`);

    // 10. Verify Vehicle -> Customer Master auto-creation & simultaneous two-way Owner sync
    const marketOwnerName = `Auto Owner Carrier ${ts}`;
    const vOwnRes = await fetch(`${baseUrl}/masters/vehicles`, {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({
        vehicle_number: `MH99OWN${ts}`,
        truck_size: '40 ft',
        type: 'Market',
        transporter_name: marketOwnerName,
        owner_customer_mobile: '9811122333',
        owner_customer_pan: 'ABCDE1234F',
        auto_add_owner_to_customer: true,
      }),
    });
    const vOwnJson = await vOwnRes.json();
    assert(vOwnRes.status === 201, `Market vehicle with auto owner failed: ${JSON.stringify(vOwnJson)}`);
    const vOwn = vOwnJson.data;
    createdVehicleIds.push(vOwn._id);
    const autoOwnerId = vOwn.owner_customer?._id || vOwn.owner_customer;
    assert(autoOwnerId, 'Market vehicle must auto-create and link CustomerMaster owner_customer');
    createdOwnerCustomerId = autoOwnerId;

    const ownerCustRes = await fetch(`${baseUrl}/masters/customers/${autoOwnerId}`, { headers: authHeaders });
    const ownerCustJson = await ownerCustRes.json();
    const ownerCust = ownerCustJson.data;
    assert(ownerCust && ownerCust.party_category === 'VEHICLE_OWNER', 'Auto-created owner must have party_category=VEHICLE_OWNER');
    assert(
      Array.isArray(ownerCust.owned_vehicles) && ownerCust.owned_vehicles.some((ov) => String(ov.vehicle?._id || ov.vehicle) === String(vOwn._id)),
      'CustomerMaster.owned_vehicles must include newly created vehicle'
    );

    const renamedOwner = `Updated Owner Logistics ${ts}`;
    const updOwnerRes = await fetch(`${baseUrl}/masters/customers/${autoOwnerId}`, {
      method: 'PUT',
      headers: jsonHeaders,
      body: JSON.stringify({
        name: renamedOwner,
        phone: '9899900011',
        gstin: '24ABCDE1234F1Z5',
        pan_no: 'ABCDE1234F',
        party_category: 'BOTH',
        owned_vehicle_ids: [String(vOwn._id)],
      }),
    });
    const updOwnerJson = await updOwnerRes.json();
    assert(updOwnerRes.status === 200, `Customer update failed: ${JSON.stringify(updOwnerJson)}`);

    const vOwnFreshRes = await fetch(`${baseUrl}/masters/vehicles/${vOwn._id}`, { headers: authHeaders });
    const vOwnFresh = (await vOwnFreshRes.json()).data;
    assert(
      vOwnFresh.owner_customer_name === renamedOwner &&
        vOwnFresh.transporter_name === renamedOwner &&
        vOwnFresh.owner_customer_mobile === '9899900011' &&
        vOwnFresh.owner_customer_gstin === '24ABCDE1234F1Z5',
      'Customer edits must propagate simultaneously to linked VehicleMaster'
    );
    console.log(`✓ Vehicle <-> Customer Master auto-create & simultaneous two-way Owner sync verified (${renamedOwner})`);

    // 11. Verify multiple mobile_numbers + search by alternate number on DriverMaster
    assert(
      Array.isArray(driverA.mobile_numbers) && driverA.mobile_numbers.length === 2,
      'Driver must store multiple mobile_numbers'
    );
    const altMobSearch = await (
      await fetch(`${baseUrl}/masters/drivers?search=${encodeURIComponent(`97000${ts}`)}`, {
        headers: jsonHeaders,
      })
    ).json();
    assert(
      altMobSearch.data?.some((d) => String(d._id) === String(driverA._id)),
      'Driver search must match alternate WhatsApp/mobile_numbers entry'
    );
    console.log(`✓ Driver multiple mobile numbers (+ Add Number) & alternate search verified (97000${ts})`);

    console.log('\nALL VEHICLE-DRIVER & OWNER-CUSTOMER SYNC, MULTI-MOBILE, DOCS, DOSSIER PDF & WALK-IN LR TESTS PASSED!');
  } finally {
    if (createdLrId) {
      await ContainerRegister.deleteMany({ lr: createdLrId });
      await LR.deleteOne({ _id: createdLrId });
    }
    if (createdBookingId) await Booking.deleteOne({ _id: createdBookingId });
    if (createdShippingLineId) await ShippingLineMaster.deleteOne({ _id: createdShippingLineId });
    if (createdCustomerId) await CustomerMaster.deleteOne({ _id: createdCustomerId });
    if (createdOwnerCustomerId) await CustomerMaster.deleteOne({ _id: createdOwnerCustomerId });
    if (createdVehicleIds.length > 0) {
      await VehicleMaster.deleteMany({ _id: { $in: createdVehicleIds } });
    }
    if (createdDriverIds.length > 0) {
      await DriverMaster.deleteMany({ _id: { $in: createdDriverIds } });
    }
    if (prevDriverCounterSeq !== null) {
      await Counter.updateOne(
        { company: null, entity: 'DRIVER_ID', year: 0 },
        { $set: { seq: prevDriverCounterSeq } }
      );
    }
    if (server) server.close();
    await mongoose.disconnect();
  }
}

runTests().catch((err) => {
  console.error('❌ TEST FAILED:', err);
  process.exit(1);
});

