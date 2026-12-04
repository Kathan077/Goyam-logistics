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

const assert = (cond, msg) => {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
};

async function runTests() {
  let server;
  const createdVehicleIds = [];
  const createdDriverIds = [];

  try {
    await mongoose.connect(envConfig.mongoUri);
    console.log('✓ Connected to MongoDB Atlas');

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

    const driverA = await createDrv(`Test Pilot Alpha ${ts}`, `98111${ts}`, `DL-A-${ts}`);
    const driverB = await createDrv(`Test Pilot Beta ${ts}`, `98222${ts}`, `DL-B-${ts}`);
    console.log('✓ Created Driver A and Driver B');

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

    // 4. Reassign V1 from Driver A -> Driver B via Vehicle PUT
    const resV1Upd = await fetch(`${baseUrl}/masters/vehicles/${v1._id}`, {
      method: 'PUT',
      headers: jsonHeaders,
      body: JSON.stringify({
        assigned_driver: driverB._id.toString(),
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
    console.log('✓ Vehicle reassignment unlinked Driver A and linked Driver B');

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
      }),
    });
    assert(resDrvAUpd.status === 200, 'Driver A PUT failed');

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

    console.log('\nALL VEHICLE-DRIVER BIDIRECTIONAL SYNC & YEAR-WISE DOCS TESTS PASSED!');
  } finally {
    if (createdVehicleIds.length > 0) {
      await VehicleMaster.deleteMany({ _id: { $in: createdVehicleIds } });
    }
    if (createdDriverIds.length > 0) {
      await DriverMaster.deleteMany({ _id: { $in: createdDriverIds } });
    }
    if (server) server.close();
    await mongoose.disconnect();
  }
}

runTests().catch((err) => {
  console.error('❌ TEST FAILED:', err);
  process.exit(1);
});

