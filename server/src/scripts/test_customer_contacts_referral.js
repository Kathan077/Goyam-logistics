import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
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
import { VEHICLE_TYPES } from '../constants/statuses.js';

const assert = (cond, msg) => {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
};

async function runTests() {
  let server;
  const cleanupIds = [];
  const cleanupBookingIds = [];
  const cleanupLrIds = [];

  try {
    await mongoose.connect(envConfig.mongoUri);
    console.log('✓ Connected to MongoDB Atlas');

    const adminUser = await User.findOne({ role: 'ADMIN' }).lean();
    const company = (await Company.findOne({ isActive: true }).lean()) || (await Company.findOne().lean());
    assert(adminUser && company, 'Admin user and active Company must exist');

    const token = jwt.sign({ id: adminUser._id, role: adminUser.role }, envConfig.jwt.secret, {
      expiresIn: '1h',
    });

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const serverOrigin = `http://127.0.0.1:${server.address().port}`;
    const baseUrl = `${serverOrigin}/api/v1`;
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'x-company-id': company._id.toString(),
    };

    const ts = Date.now().toString().slice(-5);

    // 1. Create a base customer to serve as an existing customer referral target
    const resBaseRef = await fetch(`${baseUrl}/masters/customers`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: `Referral Partner Ltd ${ts}`,
        common_name: `RefPartner ${ts}`,
        customer_category: 'CHA_FORWARDER',
        code: `RP${ts}`,
        city: 'Mundra',
        state: 'Gujarat',
        gstin: '24AABCR1234F1Z5',
        pan: 'AABCR1234F',
        address: 'Plot 99, Port Area, Mundra',
        area_name: 'Mundra Port SEZ',
        area_code: 'MUN-09',
      }),
    });
    const baseRefJson = await resBaseRef.json();
    assert(resBaseRef.status === 201 && baseRefJson.data?._id, `Base ref customer create failed: ${JSON.stringify(baseRefJson)}`);
    cleanupIds.push(baseRefJson.data._id);

    // 2. Create Customer with External CHA/Forwarder referral + 4 Contact Persons (with custom designations)
    const resCreate = await fetch(`${baseUrl}/masters/customers`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: `Global Exports Pvt Ltd ${ts}`,
        common_name: `GlobalExp ${ts}`,
        customer_category: 'BOTH',
        code: `GE${ts}`,
        city: 'Ahmedabad',
        area_name: 'GIDC Sanand',
        area_code: 'SND-01',
        email: `billing${ts}@globalexports.test`,
        ref_company_name: `Oceanic Forwarders ${ts}`,
        ref_type: 'CHA / Forwarder',
        ref_person_name: `Rameshbhai Desai ${ts}`,
        ref_person_designation: 'Managing Partner',
        factory_addresses: [
          {
            unit_name: `Sanand Plant ${ts}`,
            area_name: 'Sanand Phase II',
            area_code: 'SND-02',
            address: 'Plot 45, GIDC Phase II, Sanand',
            city: 'Sanand',
            state: 'Gujarat',
            pincode: '382110',
            contact_person: 'Maheshbhai',
            contact_no: '9825011111',
          },
          {
            unit_name: `Chakan Unit 2 ${ts}`,
            area_name: 'Chakan MIDC',
            area_code: 'CHK-02',
            address: 'MIDC Chakan Sector 4',
            city: 'Pune',
            state: 'Maharashtra',
            pincode: '410501',
            contact_person: 'Rajeshwar',
            contact_no: '9825022222',
          },
        ],
        contact_persons: [
          { slot_label: 'Person 1', designation: 'Director', name: `Vikram Shah ${ts}`, mobile: '9825000001', email: 'director@global.test', is_primary: true },
          { slot_label: 'Person 2', designation: 'Sales Person', name: `Neha Joshi ${ts}`, mobile: '9825000002', email: 'sales@global.test', is_primary: false },
          { slot_label: 'Person 3', designation: 'Accountant', name: `Kiran Patel ${ts}`, mobile: '9825000003', email: 'accounts@global.test', is_primary: false },
          { slot_label: 'Person 4', designation: 'Custom Clearance Head', name: `Suresh Nair ${ts}`, mobile: '9825000004', email: 'ops@global.test', is_primary: false },
        ],
      }),
    });
    const createJson = await resCreate.json();
    assert(resCreate.status === 201 && createJson.data?._id, `Customer create failed: ${JSON.stringify(createJson)}`);
    cleanupIds.push(createJson.data._id);

    const cust = createJson.data;
    if (cust.referred_by?._id) {
      cleanupIds.push(cust.referred_by._id);
    }
    assert(cust.common_name === `GlobalExp ${ts}`, 'common_name persisted');
    assert(cust.customer_category === 'BOTH', 'customer_category BOTH persisted');
    assert(cust.area_name === 'GIDC Sanand' && cust.area_code === 'SND-01', 'Primary area_name & area_code persisted');
    assert(cust.referred_by?._id && cust.referred_by?.customer_category === 'CHA_FORWARDER', 'Unregistered CHA / Forwarder auto-registered into CustomerMaster');
    assert(cust.ref_company_name === `Oceanic Forwarders ${ts}`, 'ref_company_name persisted');
    assert(cust.ref_type === 'CHA / Forwarder', 'ref_type persisted');
    assert(cust.ref_person_name === `Rameshbhai Desai ${ts}`, 'ref_person_name persisted');
    assert(cust.ref_person_designation === 'Managing Partner', 'ref_person_designation persisted');
    assert(Array.isArray(cust.contact_persons) && cust.contact_persons.length === 4, 'All 4 contact_persons persisted');
    assert(cust.contact_persons[3].designation === 'Custom Clearance Head', 'Custom designation on Person 4 persisted');
    assert(cust.contact_person === `Vikram Shah ${ts}`, 'Legacy contact_person synced from Person 1');
    assert(cust.contact_no === '9825000001' && cust.phone === '9825000001', 'Legacy contact_no/phone synced from Person 1');
    assert(Array.isArray(cust.factory_addresses) && cust.factory_addresses.length === 2, 'Multiple factory_addresses persisted');
    assert(cust.factory_addresses[0].unit_number === 'Unit 1' && cust.factory_addresses[1].unit_number === 'Unit 2', 'Sequential Unit 1 / Unit 2 numbering assigned');
    assert(cust.factory_addresses[1].area_code === 'CHK-02', 'Unit 2 area_code persisted');
    console.log('✓ Test 1: Create Customer with Common Name, Exim Category, Area/Unit 1-2 & Auto-Registered CHA/Forwarder passed');

    // 3. Search by Sales/Accountant/Custom contact person, referral person, common name, and factory area code
    const [searchSalesRes, searchRefRes, searchFactoryRes, searchCommonRes] = await Promise.all([
      fetch(`${baseUrl}/masters/customers?search=${encodeURIComponent(`Kiran Patel ${ts}`)}`, { headers }).then((r) => r.json()),
      fetch(`${baseUrl}/masters/customers?search=${encodeURIComponent(`Rameshbhai Desai ${ts}`)}`, { headers }).then((r) => r.json()),
      fetch(`${baseUrl}/masters/customers?search=${encodeURIComponent('CHK-02')}`, { headers }).then((r) => r.json()),
      fetch(`${baseUrl}/masters/customers?search=${encodeURIComponent(`GlobalExp ${ts}`)}`, { headers }).then((r) => r.json()),
    ]);
    assert((searchSalesRes.data || []).some((c) => c._id === cust._id), 'Search finds customer by Person 3 Accountant name');
    assert((searchRefRes.data || []).some((c) => c._id === cust._id), 'Search finds customer by Referrer Person name');
    assert((searchFactoryRes.data || []).some((c) => c._id === cust._id), 'Search finds customer by Factory Address area_code');
    assert((searchCommonRes.data || []).some((c) => c._id === cust._id), 'Search finds customer by common_name');
    console.log('✓ Test 2: Search across contact_persons, referral, common_name, and factory unit area_code passed');

    // 4. Update Customer: link existing customer referral ID, set billing_mode REFERRED_PARTY & update Person 1
    const resUpdate = await fetch(`${baseUrl}/masters/customers/${cust._id}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        referred_by: baseRefJson.data._id,
        ref_company_name: baseRefJson.data.name,
        ref_type: 'Forwarder',
        ref_person_name: 'Mahesh Kothari',
        ref_person_designation: 'Regional Head',
        billing_mode: 'REFERRED_PARTY',
        contact_persons: [
          { slot_label: 'Person 1', designation: 'Managing Director', name: `Vikram Updated ${ts}`, mobile: '9999900001', email: 'md@global.test', is_primary: true },
          ...cust.contact_persons.slice(1),
        ],
      }),
    });
    const updJson = await resUpdate.json();
    assert(resUpdate.status === 200, `Update customer failed: ${JSON.stringify(updJson)}`);
    assert(updJson.data.referred_by?._id === baseRefJson.data._id, 'Linked referred_by ObjectId updated');
    assert(updJson.data.ref_type === 'Forwarder', 'ref_type updated');
    assert(updJson.data.billing_mode === 'REFERRED_PARTY', 'billing_mode updated to REFERRED_PARTY');
    assert(updJson.data.billing_party_name === baseRefJson.data.name, 'Billing Party auto-resolved to Referred Party name');
    assert(updJson.data.billing_party_gstin === '24AABCR1234F1Z5', 'Billing Party GSTIN auto-resolved');
    assert(updJson.data.billing_party_pan === 'AABCR1234F', 'Billing Party PAN auto-resolved');
    assert(updJson.data.contact_person === `Vikram Updated ${ts}`, 'Legacy contact_person re-synced on PUT update');
    assert(updJson.data.contact_no === '9999900001', 'Legacy contact_no re-synced on PUT update');
    console.log('✓ Test 3: PUT update referral link, REFERRED_PARTY Billing Party auto-resolution & contact_persons sync passed');

    // 5. Upload statutory documents (GST, PAN, TDS, KYC) with BOTH Issue Date and Expiry Date
    const samplePdfBytes = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n', 'utf8');
    const docTypes = [
      { type: 'GST', label: 'GST Registration Certificate', issue: '2025-04-01', expiry: '2027-03-31' },
      { type: 'PAN', label: 'Company PAN Card', issue: '2020-01-15', expiry: '2035-01-14' },
      { type: 'TDS', label: 'TDS Certificate / Declaration', issue: '2026-04-01', expiry: '2027-03-31' },
      { type: 'KYC', label: 'Signed KYC Form', issue: '2026-12-01', expiry: '2028-11-30' },
    ];

    let latestCustomerData = updJson.data;
    for (const d of docTypes) {
      const fd = new FormData();
      fd.append('doc_type', d.type);
      fd.append('doc_label', d.label);
      fd.append('issue_date', d.issue);
      fd.append('expiry_date', d.expiry);
      fd.append('document', new Blob([samplePdfBytes], { type: 'application/pdf' }), `${d.type.toLowerCase()}_test_${ts}.pdf`);

      const upRes = await fetch(`${baseUrl}/masters/customers/${cust._id}/documents`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'x-company-id': company._id.toString(),
        },
        body: fd,
      });
      const upJson = await upRes.json();
      assert(upRes.status === 200 && upJson.data?.documents, `Document upload failed for ${d.type}: ${JSON.stringify(upJson)}`);
      latestCustomerData = upJson.data;
    }

    assert(latestCustomerData.documents.length === 4, 'All 4 statutory documents (GST, PAN, TDS, KYC) saved');
    const gstDoc = latestCustomerData.documents.find((d) => d.doc_type === 'GST');
    assert(gstDoc?.file_url?.startsWith('/uploads/customer-docs/'), 'Uploaded GST file URL uses /uploads/customer-docs');
    assert(gstDoc?.issue_date && gstDoc?.expiry_date, 'GST document stores both issue_date and expiry_date');

    // Verify static serving returns 200 for uploaded document
    const staticRes = await fetch(`${serverOrigin}${gstDoc.file_url}`);
    assert(staticRes.status === 200, `Static file download failed (${staticRes.status})`);
    console.log('✓ Test 4: Uploaded GST, PAN, TDS, and KYC files with Issue & Expiry dates + static serving passed');

    // 6. Download Customer KYC Form PDF (both saved customer GET & live draft preview POST)
    const kycGetRes = await fetch(`${baseUrl}/masters/customers/${cust._id}/kyc-pdf`, {
      headers: {
        Authorization: `Bearer ${token}`,
        'x-company-id': company._id.toString(),
      },
    });
    assert(kycGetRes.status === 200, `GET kyc-pdf failed with ${kycGetRes.status}`);
    assert((kycGetRes.headers.get('content-type') || '').includes('application/pdf'), 'KYC GET returns application/pdf');
    const kycBuf = Buffer.from(await kycGetRes.arrayBuffer());
    assert(kycBuf.length > 1500 && kycBuf.slice(0, 5).toString('utf8') === '%PDF-', 'Saved Customer KYC PDF header & size valid');

    const kycPreviewRes = await fetch(`${baseUrl}/masters/customers/kyc-pdf-preview`, {
      method: 'POST',
      headers,
      body: JSON.stringify(latestCustomerData),
    });
    assert(kycPreviewRes.status === 200, `POST kyc-pdf-preview failed with ${kycPreviewRes.status}`);
    const kycPreviewBuf = Buffer.from(await kycPreviewRes.arrayBuffer());
    assert(kycPreviewBuf.length > 1500 && kycPreviewBuf.slice(0, 5).toString('utf8') === '%PDF-', 'Draft KYC PDF preview valid');
    console.log(`✓ Test 5: Pre-filled Customer KYC PDF download (${kycBuf.length} bytes) & draft preview passed`);

    // 7. Delete uploaded documents cleanly (removes DB entries and disk files)
    for (const d of docTypes) {
      const delRes = await fetch(`${baseUrl}/masters/customers/${cust._id}/documents/${d.type}`, {
        method: 'DELETE',
        headers,
      });
      assert(delRes.status === 200, `Delete document ${d.type} failed (${delRes.status})`);
    }
    const afterDelCustomer = await CustomerMaster.findById(cust._id).lean();
    assert((afterDelCustomer.documents || []).length === 0, 'All test documents deleted cleanly');
    console.log('✓ Test 6: Customer document removal & file cleanup passed');

    // 7. Booking -> LR Unit 2 & Billing Party inheritance
    const shippingLine =
      (await ShippingLineMaster.findOne({ company: company._id }).lean()) ||
      (await ShippingLineMaster.findOne().lean());
    if (shippingLine) {
      const resBkg = await fetch(`${baseUrl}/bookings`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          shipping_line: shippingLine._id.toString(),
          customer: cust._id,
          factory_unit_number: 'Unit 2',
          container_lines: [{ container_size: '40 ft', quantity: 1, container_type: 'DRY', container_category: 'EX' }],
          empty_start_location: 'Mundra Yard',
          loaded_drop_location: 'Mundra Port',
        }),
      });
      const bkgJson = await resBkg.json();
      const bkg = bkgJson.data?.booking || bkgJson.data;
      assert(resBkg.status === 201 && bkg?._id, `Booking create with Unit 2 failed: ${JSON.stringify(bkgJson)}`);
      cleanupBookingIds.push(bkg._id);
      assert(bkg.factory_unit_number === 'Unit 2', 'Booking persisted factory_unit_number = Unit 2');
      assert(bkg.factory_area_code === 'CHK-02', 'Booking auto-resolved Unit 2 area_code');
      assert((bkg.factory_unit_address || '').includes('MIDC Chakan Sector 4'), 'Booking auto-picked Unit 2 factory address');
      assert(bkg.billing_mode === 'REFERRED_PARTY' && bkg.billing_party_gstin === '24AABCR1234F1Z5', 'Booking inherited Customer REFERRED_PARTY Billing Party');

      // Confirm booking and create an LR to verify automatic Unit 2 + Billing Party inheritance on LR
      await Booking.findByIdAndUpdate(bkg._id, { status: 'Confirmed' });
      const resLr = await fetch(`${baseUrl}/lrs`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          booking: bkg._id,
          planned_date: new Date().toISOString(),
          vehicle_type: VEHICLE_TYPES.OWN || Object.values(VEHICLE_TYPES)[0],
          vehicle_number: `GJ01TEST${ts}`.slice(0, 12),
          truck_size: '40 ft',
          container_allocation_status: 'Pending',
          containers: [
            {
              container_size: '40 ft',
              allocation_status: 'Pending',
              container_category: 'EX',
            },
          ],
        }),
      });
      const lrJson = await resLr.json();
      const lr = lrJson.data?.lr || lrJson.data;
      assert(resLr.status === 201 && lr?._id, `LR create from Unit 2 booking failed: ${JSON.stringify(lrJson)}`);
      cleanupLrIds.push(lr._id);
      assert(lr.factory_unit_number === 'Unit 2', 'LR auto-inherited factory_unit_number = Unit 2');
      assert(lr.factory_area_code === 'CHK-02', 'LR auto-inherited Unit 2 area_code');
      assert((lr.factory_unit_address || '').includes('MIDC Chakan Sector 4'), 'LR auto-inherited Unit 2 factory address');
      assert(lr.billing_mode === 'REFERRED_PARTY' && lr.billing_party_gstin === '24AABCR1234F1Z5', 'LR auto-inherited Billing Party GSTIN');
      console.log('✓ Test 7: Booking & LR automatic Unit 2 address pickup + Billing Party inheritance passed');
    } else {
      console.log('⚠ Skipped Test 7 Booking/LR check because no ShippingLineMaster exists');
    }

    console.log('\n🎉 ALL CUSTOMER UNITS, CHA AUTO-REGISTRATION, BILLING PARTY, REFERRAL, CONTACTS & KYC PDF TESTS PASSED!');
  } finally {
    if (cleanupLrIds.length > 0) {
      await LR.deleteMany({ _id: { $in: cleanupLrIds } });
    }
    if (cleanupBookingIds.length > 0) {
      await Booking.deleteMany({ _id: { $in: cleanupBookingIds } });
    }
    // Best-effort sweep of any leftover uploaded files for test customer
    try {
      const __dirname = path.dirname(fileURLToPath(import.meta.url));
      const docsDir = path.resolve(__dirname, '../../uploads/customer-docs');
      if (fs.existsSync(docsDir)) {
        for (const f of fs.readdirSync(docsDir)) {
          if (f.includes(`test_`)) {
            fs.unlinkSync(path.join(docsDir, f));
          }
        }
      }
    } catch (e) {
      // ignore
    }
    if (cleanupIds.length > 0) {
      await CustomerMaster.deleteMany({ _id: { $in: cleanupIds } });
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
  }
}

runTests().catch((err) => {
  console.error('❌ Test Failed:', err);
  process.exit(1);
});

