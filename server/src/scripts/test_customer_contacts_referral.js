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

const assert = (cond, msg) => {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
};

async function runTests() {
  let server;
  const cleanupIds = [];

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
        code: `RP${ts}`,
        city: 'Mundra',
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
        code: `GE${ts}`,
        city: 'Ahmedabad',
        email: `billing${ts}@globalexports.test`,
        ref_company_name: `Oceanic Forwarders ${ts}`,
        ref_type: 'CHA / Forwarder',
        ref_person_name: `Rameshbhai Desai ${ts}`,
        ref_person_designation: 'Managing Partner',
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
    assert(cust.ref_company_name === `Oceanic Forwarders ${ts}`, 'ref_company_name persisted');
    assert(cust.ref_type === 'CHA / Forwarder', 'ref_type persisted');
    assert(cust.ref_person_name === `Rameshbhai Desai ${ts}`, 'ref_person_name persisted');
    assert(cust.ref_person_designation === 'Managing Partner', 'ref_person_designation persisted');
    assert(Array.isArray(cust.contact_persons) && cust.contact_persons.length === 4, 'All 4 contact_persons persisted');
    assert(cust.contact_persons[3].designation === 'Custom Clearance Head', 'Custom designation on Person 4 persisted');
    assert(cust.contact_person === `Vikram Shah ${ts}`, 'Legacy contact_person synced from Person 1');
    assert(cust.contact_no === '9825000001' && cust.phone === '9825000001', 'Legacy contact_no/phone synced from Person 1');
    console.log('✓ Test 1: Create Customer with external CHA/Forwarder Referral + 4 Role Contacts passed');

    // 3. Search by Sales/Accountant/Custom contact person name & referral person name
    const [searchSalesRes, searchRefRes] = await Promise.all([
      fetch(`${baseUrl}/masters/customers?search=${encodeURIComponent(`Kiran Patel ${ts}`)}`, { headers }).then((r) => r.json()),
      fetch(`${baseUrl}/masters/customers?search=${encodeURIComponent(`Rameshbhai Desai ${ts}`)}`, { headers }).then((r) => r.json()),
    ]);
    assert((searchSalesRes.data || []).some((c) => c._id === cust._id), 'Search finds customer by Person 3 Accountant name');
    assert((searchRefRes.data || []).some((c) => c._id === cust._id), 'Search finds customer by Referrer Person name');
    console.log('✓ Test 2: Search across contact_persons and referral metadata passed');

    // 4. Update Customer: link existing customer referral ID & update Person 1 name/mobile
    const resUpdate = await fetch(`${baseUrl}/masters/customers/${cust._id}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        referred_by: baseRefJson.data._id,
        ref_company_name: baseRefJson.data.name,
        ref_type: 'Forwarder',
        ref_person_name: 'Mahesh Kothari',
        ref_person_designation: 'Regional Head',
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
    assert(updJson.data.contact_person === `Vikram Updated ${ts}`, 'Legacy contact_person re-synced on PUT update');
    assert(updJson.data.contact_no === '9999900001', 'Legacy contact_no re-synced on PUT update');
    console.log('✓ Test 3: PUT update referral link + contact_persons sync passed');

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

    console.log('\n🎉 ALL CUSTOMER REFERRAL, MULTI-CONTACT, UPLOAD & KYC PDF TESTS PASSED!');
  } finally {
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

