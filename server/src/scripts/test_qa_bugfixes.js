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
import { LocationMaster } from '../models/LocationMaster.model.js';
import { DistanceMaster } from '../models/DistanceMaster.model.js';

const assert = (cond, msg) => {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
};

const make4A7N = (prefix = 'QAFX') => {
  const digits = String(Math.floor(1000000 + Math.random() * 9000000));
  return `${prefix}${digits}`;
};

async function runQABugfixTests() {
  let server;
  const cleanup = {
    userIds: [],
    customerIds: [],
    locationIds: [],
    distanceIds: [],
    bookingIds: [],
    lrIds: [],
    containers: [],
  };

  try {
    await mongoose.connect(envConfig.mongoUri);
    console.log('Connected to MongoDB Atlas');

    const adminUser = await User.findOne({ role: 'ADMIN' }).lean();
    const company =
      (await Company.findOne({ status: 'active' }).lean()) || (await Company.findOne().lean());
    const customer =
      (await CustomerMaster.findOne({ company: company._id }).lean()) ||
      (await CustomerMaster.findOne().lean());
    const shippingLine =
      (await ShippingLineMaster.findOne({ isActive: true }).lean()) ||
      (await ShippingLineMaster.findOne().lean());

    assert(adminUser && company && customer && shippingLine, 'Base test data exists');

    const ts = Date.now().toString().slice(-6);

    // Create temp EMPLOYEE, VIEWER, and restricted OPERATIONS_EXECUTIVE users
    const empUser = await User.create({
      name: `QA Employee ${ts}`,
      email: `qa_emp_${ts}@goyam.test`,
      password: 'Password@123',
      role: 'EMPLOYEE',
      assignedCompanies: [company._id],
      isActive: true,
    });
    cleanup.userIds.push(empUser._id);

    const viewerUser = await User.create({
      name: `QA Viewer ${ts}`,
      email: `qa_viewer_${ts}@goyam.test`,
      password: 'Password@123',
      role: 'VIEWER',
      assignedCompanies: [company._id],
      isActive: true,
    });
    cleanup.userIds.push(viewerUser._id);

    const restrictedOps = await User.create({
      name: `QA Restricted Ops ${ts}`,
      email: `qa_r_ops_${ts}@goyam.test`,
      password: 'Password@123',
      role: 'OPERATIONS_EXECUTIVE',
      assignedCompanies: [company._id],
      isActive: true,
      permissions: {
        modules: {
          bookings: true,
          container_register: false,
          reports: false,
          settings: false,
          inquiries: true,
          purchasing: true,
          customers: true,
          vehicles: true,
          drivers: true,
          locations: true,
        },
      },
    });
    cleanup.userIds.push(restrictedOps._id);

    const signToken = (u) => jwt.sign({ id: u._id, role: u.role }, envConfig.jwt.secret, { expiresIn: '1h' });
    const mkHeaders = (u) => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${signToken(u)}`,
      'x-company-id': company._id.toString(),
    });

    const adminHeaders = mkHeaders(adminUser);
    const empHeaders = mkHeaders(empUser);
    const viewerHeaders = mkHeaders(viewerUser);
    const restrictedHeaders = mkHeaders(restrictedOps);

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;
    const baseUrl = `http://127.0.0.1:${port}/api/v1`;

    // 1. EMPLOYEE RBAC: Create & Update Customer, Location, Distance
    const custRes = await fetch(`${baseUrl}/masters/customers`, {
      method: 'POST',
      headers: empHeaders,
      body: JSON.stringify({
        name: `QA Emp Customer ${ts}`,
        company: company._id.toString(),
        phone: '9876543210',
        city: 'Ahmedabad',
      }),
    });
    const custJson = await custRes.json();
    assert(custRes.ok && custJson.success, `EMPLOYEE created customer: ${custJson.message}`);
    cleanup.customerIds.push(custJson.data._id);

    const locRes = await fetch(`${baseUrl}/masters/locations`, {
      method: 'POST',
      headers: empHeaders,
      body: JSON.stringify({
        name: `QA Terminal ${ts}`,
        city: 'Mundra',
        type: 'port',
        state: 'Gujarat',
      }),
    });
    const locJson = await locRes.json();
    assert(locRes.ok && locJson.success, `EMPLOYEE created location: ${locJson.message}`);
    cleanup.locationIds.push(locJson.data._id);

    const distRes = await fetch(`${baseUrl}/masters/distances`, {
      method: 'POST',
      headers: empHeaders,
      body: JSON.stringify({
        from_location: `Sanand-${ts}`,
        to_location: `Mundra-${ts}`,
        distance_km: 315,
        toll_charges: 850,
      }),
    });
    const distJson = await distRes.json();
    assert(distRes.ok && distJson.success, `EMPLOYEE created distance: ${distJson.message}`);
    cleanup.distanceIds.push(distJson.data._id);

    // 2. EMPLOYEE RBAC: Create Pending Booking, Confirm Booking, Create Pending LR, Update LR & Status
    const bkRes = await fetch(`${baseUrl}/bookings`, {
      method: 'POST',
      headers: empHeaders,
      body: JSON.stringify({
        customer: customer._id.toString(),
        shipping_line: shippingLine._id.toString(),
        shipping_line_booking_ref_no: `QAREF-${ts}`,
        pickup_location: 'Sanand',
        loading_location: 'Mundra Port',
        destination: 'Mundra Port',
        container_allocation_status: 'Pending',
        financial_year: '26-27',
        container_lines: [
          {
            container_size: '20 ft',
            container_type: 'Dry',
            quantity: 1,
            container_category: 'IMP',
            payload_capacity: 24,
            tare_weight: 2.3,
          },
        ],
      }),
    });
    const bkJson = await bkRes.json();
    assert(bkRes.ok && bkJson.success, `EMPLOYEE created booking: ${bkJson.message}`);
    const bkId = bkJson.data._id;
    cleanup.bookingIds.push(bkId);

    const confirmRes = await fetch(`${baseUrl}/bookings/${bkId}/confirm`, {
      method: 'POST',
      headers: empHeaders,
    });
    const confirmJson = await confirmRes.json();
    assert(confirmRes.ok && confirmJson.success, `EMPLOYEE confirmed booking: ${confirmJson.message}`);

    // VIEWER cannot PUT /bookings/:id
    const viewerPutRes = await fetch(`${baseUrl}/bookings/${bkId}`, {
      method: 'PUT',
      headers: viewerHeaders,
      body: JSON.stringify({ remarks: 'Should fail' }),
    });
    assert(viewerPutRes.status === 403, `VIEWER blocked with 403 on PUT booking (got ${viewerPutRes.status})`);

    // EMPLOYEE creates Pending LR without loading_date -> should default loading_date cleanly
    const futureExpiry = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
    const lrRes = await fetch(`${baseUrl}/lrs`, {
      method: 'POST',
      headers: empHeaders,
      body: JSON.stringify({
        booking: bkId,
        from_location: 'Sanand',
        to_location: 'Mundra Port',
        vehicle_type: 'Own',
        vehicle_number: 'GJ12BW9988',
        truck_size: '20 ft',
        driver_name: 'Ramesh QA',
        driver_mobile: '9876500001',
        driver_licence_number: 'GJ01DL998877',
        driver_licence_expiry: futureExpiry,
        planned_date: new Date().toISOString(),
        container_allocation_status: 'Pending',
        container_category: 'IMP',
        payload_capacity: 24,
        tare_weight: 2.3,
        containers: [
          {
            container_no: '',
            container_size: '20 ft',
            allocation_status: 'Pending',
            container_category: 'IMP',
            payload_capacity: 24,
            tare_weight: 2.3,
          },
        ],
      }),
    });
    const lrJson = await lrRes.json();
    assert(lrRes.ok && lrJson.success, `EMPLOYEE created Pending LR: ${lrJson.message}`);
    const lrId = lrJson.data._id;
    cleanup.lrIds.push(lrId);
    assert(!!lrJson.data.loading_date, 'LR loading_date defaulted automatically when omitted');

    // EMPLOYEE updates LR & LR status
    const lrEditRes = await fetch(`${baseUrl}/lrs/${lrId}`, {
      method: 'PUT',
      headers: empHeaders,
      body: JSON.stringify({ remarks: `QA updated ${ts}` }),
    });
    assert(lrEditRes.ok, `EMPLOYEE updated LR (status ${lrEditRes.status})`);

    const lrStatusRes = await fetch(`${baseUrl}/lrs/${lrId}/status`, {
      method: 'PATCH',
      headers: empHeaders,
      body: JSON.stringify({ status: 'Loaded' }),
    });
    assert(lrStatusRes.ok, `EMPLOYEE updated LR status to Loaded (status ${lrStatusRes.status})`);

    // 3. Pending Booking container allocation -> propagates to child Pending LR + ContainerRegister populate
    const allocatedNo = make4A7N('QAFX');
    cleanup.containers.push(allocatedNo);
    const bkAllocRes = await fetch(`${baseUrl}/bookings/${bkId}`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({
        container_allocation_status: 'Allocated',
        container_no: allocatedNo,
      }),
    });
    const bkAllocJson = await bkAllocRes.json();
    assert(bkAllocRes.ok && bkAllocJson.success, `Booking allocated container ${allocatedNo}`);

    const updatedLr = await LR.findById(lrId).lean();
    assert(
      updatedLr?.containers?.[0]?.container_no === allocatedNo,
      `Child Pending LR synced container_no ${allocatedNo} (got ${updatedLr?.containers?.[0]?.container_no})`
    );
    assert(
      updatedLr?.container_allocation_status === 'Allocated',
      `Child Pending LR status synced to Allocated`
    );

    const crListRes = await fetch(`${baseUrl}/container-register?search=${allocatedNo}`, {
      headers: adminHeaders,
    });
    const crListJson = await crListRes.json();
    assert(crListRes.ok && Array.isArray(crListJson.data) && crListJson.data.length >= 1, 'ContainerRegister populated newly allocated container');
    const crEntry = crListJson.data[0];
    assert(
      crEntry.lr?.payload_capacity === 24 && crEntry.lr?.tare_weight === 2.3 && crEntry.lr?.container_category === 'IMP',
      'ContainerRegister populates payload_capacity, tare_weight, and container_category'
    );

    // 4. authorizeModule permissions.modules enforcement
    const modCrRes = await fetch(`${baseUrl}/container-register`, { headers: restrictedHeaders });
    assert(modCrRes.status === 403, `Disabled container_register module blocked with 403 (got ${modCrRes.status})`);
    const modRepRes = await fetch(`${baseUrl}/reports/bookings`, { headers: restrictedHeaders });
    assert(modRepRes.status === 403, `Disabled reports module blocked with 403 (got ${modRepRes.status})`);
    const modSetRes = await fetch(`${baseUrl}/settings`, { headers: restrictedHeaders });
    assert(modSetRes.status === 403, `Disabled settings module blocked with 403 (got ${modSetRes.status})`);

    // 5. Reports company isolation & LR filters
    const fakeCompanyId = new mongoose.Types.ObjectId().toString();
    const isolatedHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${signToken(adminUser)}`,
      'x-company-id': fakeCompanyId,
    };
    const isoBookingsRes = await fetch(`${baseUrl}/reports/bookings`, { headers: isolatedHeaders });
    const isoBookingsJson = await isoBookingsRes.json();
    assert(
      isoBookingsRes.ok && Array.isArray(isoBookingsJson.data) && isoBookingsJson.data.length === 0,
      'Reports bookings isolated strictly to active x-company-id'
    );

    const isoCrRes = await fetch(`${baseUrl}/container-register`, { headers: isolatedHeaders });
    const isoCrJson = await isoCrRes.json();
    assert(
      isoCrRes.ok && Array.isArray(isoCrJson.data) && isoCrJson.data.length === 0,
      'ContainerRegister isolated strictly to active x-company-id'
    );

    const isoCrReportRes = await fetch(`${baseUrl}/reports/container-retention`, { headers: isolatedHeaders });
    const isoCrReportJson = await isoCrReportRes.json();
    assert(
      isoCrReportRes.ok && Array.isArray(isoCrReportJson.data?.activeContainers) && isoCrReportJson.data.activeContainers.length === 0,
      'Container Retention report isolated strictly to active x-company-id'
    );

    const lrReportRes = await fetch(
      `${baseUrl}/reports/lrs?lr_category=Standard&container_category=IMP`,
      { headers: adminHeaders }
    );
    const lrReportJson = await lrReportRes.json();
    assert(
      lrReportRes.ok && lrReportJson.data.some((row) => String(row._id) === String(lrId)),
      'LR Register filter supports lr_category and container_category'
    );

    // 6. Settings GET endpoint check
    const setRes = await fetch(`${baseUrl}/settings`, { headers: adminHeaders });
    const setJson = await setRes.json();
    assert(setRes.ok && setJson.data?.retention_days >= 30, 'Settings GET returned active policy');

    // 7. 4-Stage Empty Location & Loaded Drop Workflow (Booking -> LR Auto-Inherit + 3-Leg Route Calc)
    const rBkRes = await fetch(`${baseUrl}/bookings`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        customer: customer._id.toString(),
        shipping_line: shippingLine._id.toString(),
        shipping_line_booking_ref_no: `R4STG-${ts}`,
        empty_start_location: 'Sanand',
        empty_container_pickup_location: 'ICD Khodiyar',
        loaded_pickup_location: 'Sanand',
        loaded_container_drop_location: 'ICD Khodiyar',
        destination: 'ICD Khodiyar Terminal 2',
        port: 'ICD Khodiyar',
        pod: 'Jebel Ali',
        total_distance_km: 124,
        toll_expense: 420,
        route_plan: {
          provider: 'OPENSTREETMAP_OSRM',
          route_label: 'Shortest Highway Route',
          is_shortest: true,
          total_distance_km: 124,
          estimated_toll_inr: 420,
        },
        container_allocation_status: 'Pending',
        status: 'Confirmed',
        container_lines: [{ container_size: '20 ft', container_type: 'Dry', quantity: 1 }],
      }),
    });
    const rBkJson = await rBkRes.json();
    assert(rBkRes.ok && rBkJson.success, `4-stage Booking created: ${rBkJson.message}`);
    const rBk = rBkJson.data;
    cleanup.bookingIds.push(rBk._id);
    assert(
      rBk.empty_start_location === 'Sanand' &&
        rBk.empty_container_pickup_location === 'ICD Khodiyar' &&
        rBk.loaded_pickup_location === 'Sanand' &&
        rBk.loaded_container_drop_location === 'ICD Khodiyar',
      'Booking persisted all 4 sequential Empty/Loaded movement fields'
    );

    const cont4 = make4A7N('STGF');
    cleanup.containers.push(cont4);
    const rLrRes = await fetch(`${baseUrl}/bookings/${rBk._id}/lrs`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        vehicle_number: 'GJ01RT4455',
        driver_name: 'Route Inherit Driver',
        driver_mobile: '9876543211',
        container_no: cont4,
        container_size: '20 ft',
        truck_freight: 18500,
      }),
    });
    const rLrJson = await rLrRes.json();
    assert(rLrRes.ok && rLrJson.success, `Child LR auto-inherited 4-stage route from Booking: ${rLrJson.message}`);
    const rLr = rLrJson.data?.lr || rLrJson.data;
    cleanup.lrIds.push(rLr._id);
    assert(
      rLr.empty_start_location === 'Sanand' &&
        rLr.empty_container_pickup_location === 'ICD Khodiyar' &&
        rLr.loaded_pickup_location === 'Sanand' &&
        rLr.loaded_container_drop_location === 'ICD Khodiyar' &&
        rLr.total_distance_km === 124 &&
        rLr.toll_expense === 420 &&
        rLr.port === 'ICD Khodiyar' &&
        rLr.pod === 'Jebel Ali',
      'Child LR auto-populated all 4 movement fields, KM, Toll, Port & POD from Booking cleanly'
    );

    const rCalcRes = await fetch(`${baseUrl}/routes/calculate`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        origin: 'Sanand',
        intermediates: ['ICD Khodiyar', 'Sanand'],
        destination: 'ICD Khodiyar',
      }),
    });
    const rCalcJson = await rCalcRes.json();
    assert(
      rCalcRes.ok && rCalcJson.data?.recommended_route?.segments?.length === 3,
      `4-stage route calculation computed 3 legs (got ${rCalcJson.data?.recommended_route?.segments?.length})`
    );

    // 8. 2-LR Split (Repositioning LR + Final LR on same 1-container Booking & Container) + Loose Cargo & Import order
    const cont2LR = make4A7N('REPF');
    cleanup.containers.push(cont2LR);
    const repoLrRes = await fetch(`${baseUrl}/bookings/${rBk._id}/lrs`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        vehicle_number: 'GJ01RP1122',
        driver_name: 'Repo Leg Pilot',
        driver_mobile: '9876501122',
        container_no: cont2LR,
        container_size: '20 ft',
        lr_stage: 'Repositioning LR',
        lr_category: 'Shifter LR',
        truck_freight: 5000,
      }),
    });
    const repoLrJson = await repoLrRes.json();
    assert(repoLrRes.ok && repoLrJson.success, `Repositioning LR created: ${repoLrJson.message}`);
    const repoLr = repoLrJson.data?.lr || repoLrJson.data;
    cleanup.lrIds.push(repoLr._id);
    assert(repoLr.lr_stage === 'Repositioning LR', 'LR stage Repositioning LR persisted');

    const finalLrRes = await fetch(`${baseUrl}/bookings/${rBk._id}/lrs`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        vehicle_number: 'GJ01FN3344',
        driver_name: 'Final Leg Pilot',
        driver_mobile: '9876503344',
        container_no: cont2LR,
        container_size: '20 ft',
        lr_stage: 'Final LR',
        lr_category: 'Standard',
        truck_freight: 22000,
      }),
    });
    const finalLrJson = await finalLrRes.json();
    assert(finalLrRes.ok && finalLrJson.success, `Final LR sharing same container created cleanly: ${finalLrJson.message}`);
    const finalLr = finalLrJson.data?.lr || finalLrJson.data;
    const updatedRBk = finalLrJson.data?.booking;
    cleanup.lrIds.push(finalLr._id);
    assert(finalLr.lr_stage === 'Final LR', 'LR stage Final LR persisted');
    assert(
      updatedRBk?.container_lines?.[0]?.assigned_quantity === 2 || updatedRBk?.container_lines?.[0]?.assigned_quantity === 1,
      'Booking container sync tracks Repositioning+Final LRs cleanly without overflow'
    );

    const crOwner = await ContainerRegister.findOne({ container_no: cont2LR }).lean();
    assert(crOwner && String(crOwner.lr) === String(finalLr._id), 'ContainerRegister smoothly transferred ownership from Repositioning LR to Final LR');

    const impBkRes = await fetch(`${baseUrl}/bookings`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        customer: customer._id.toString(),
        shipping_line: shippingLine._id.toString(),
        shipping_line_booking_ref_no: `IMP-${ts}`,
        operation_type: 'Import',
        book_type: 'Loose Cargo',
        loaded_pickup_location: 'Mundra Port CFS',
        loaded_container_drop_location: 'Sanand Factory',
        empty_start_location: 'Sanand Factory',
        empty_container_pickup_location: 'ICD Khodiyar Yard',
        container_allocation_status: 'Pending',
        container_lines: [{ container_size: '20 ft', container_type: 'Dry', quantity: 1 }],
      }),
    });
    const impBkJson = await impBkRes.json();
    assert(impBkRes.ok && impBkJson.success, `Loose Cargo / Import booking created: ${impBkJson.message}`);
    const impBk = impBkJson.data;
    cleanup.bookingIds.push(impBk._id);
    assert(impBk.book_type === 'Loose Cargo', 'Loose Cargo book_type persisted');

    console.log('✅ ALL QA BUGFIX TESTS PASSED SUCCESSFULLY!');
  } finally {
    if (cleanup.containers.length) {
      await ContainerRegister.deleteMany({ container_no: { $in: cleanup.containers } });
    }
    if (cleanup.lrIds.length) {
      await LR.deleteMany({ _id: { $in: cleanup.lrIds } });
    }
    if (cleanup.bookingIds.length) {
      await Booking.deleteMany({ _id: { $in: cleanup.bookingIds } });
    }
    if (cleanup.distanceIds.length) {
      await DistanceMaster.deleteMany({ _id: { $in: cleanup.distanceIds } });
    }
    if (cleanup.locationIds.length) {
      await LocationMaster.deleteMany({ _id: { $in: cleanup.locationIds } });
    }
    if (cleanup.customerIds.length) {
      await CustomerMaster.deleteMany({ _id: { $in: cleanup.customerIds } });
    }
    if (cleanup.userIds.length) {
      await User.deleteMany({ _id: { $in: cleanup.userIds } });
    }
    if (server) server.close();
    await mongoose.disconnect();
  }
}

runQABugfixTests().catch((err) => {
  console.error('❌ QA BUGFIX TEST FAILED:', err);
  process.exit(1);
});
