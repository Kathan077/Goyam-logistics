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
import { LocationMaster } from '../models/LocationMaster.model.js';
import { ShippingLineMaster } from '../models/ShippingLineMaster.model.js';
import { Booking } from '../models/Booking.model.js';

const assert = (cond, msg) => {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
};

async function runTests() {
  let server;
  const createdCustomerIds = [];
  const createdLocationIds = [];
  const createdBookingIds = [];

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
    const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'x-company-id': String(company._id),
    };

    const reqJson = async (method, path, body = null) => {
      const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await res.json();
      return { status: res.status, json };
    };

    // 1. Next Customer Code preview
    const nextCodeRes = await reqJson('GET', `/masters/customers/next-code?company=${company._id}`);
    assert(nextCodeRes.status === 200, `next-code failed: ${JSON.stringify(nextCodeRes.json)}`);
    const previewCode = nextCodeRes.json?.data?.next_code;
    assert(/^CUST\d{3,}$/.test(previewCode), `Expected CUSTxxx code, got: ${previewCode}`);
    console.log(`✓ 1. Next Customer Code previewed: ${previewCode}`);

    // 2. Create Customer with blank code, CONSIGNOR_CONSIGNEE, Factory short_name, and separate Courier Address
    const suffix = Date.now().toString().slice(-5);
    const cust1Res = await reqJson('POST', '/masters/customers', {
      company: String(company._id),
      name: `QA E2E Consignor Party ${suffix}`,
      code: '',
      customer_category: 'CONSIGNOR_CONSIGNEE',
      address: '101 GST Tower, SG Highway',
      city: 'Ahmedabad',
      state: 'Gujarat',
      pincode: '380054',
      courier_same_as_gst: false,
      courier_address: '202 Courier Annex, Navrangpura',
      courier_city: 'Ahmedabad',
      courier_state: 'Gujarat',
      courier_pincode: '380009',
      factory_addresses: [
        {
          unit_number: 'Unit 1',
          unit_name: 'Sanand Plant',
          short_name: `QASHORT${suffix}`,
          area_name: 'Sanand GIDC',
          area_code: 'SND-01',
          city: 'Ahmedabad',
          state: 'Gujarat',
        },
      ],
    });
    assert(cust1Res.status === 201, `Create CONSIGNOR_CONSIGNEE failed: ${JSON.stringify(cust1Res.json)}`);
    const cust1 = cust1Res.json.data;
    createdCustomerIds.push(cust1._id);
    assert(cust1.code === previewCode, `Expected auto-generated code ${previewCode}, got ${cust1.code}`);
    assert(cust1.party_roles?.is_consignor && cust1.party_roles?.is_consignee, 'Expected is_consignor & is_consignee true');
    assert(cust1.factory_addresses?.[0]?.short_name === `QASHORT${suffix}`, 'Expected factory short_name saved');
    assert(cust1.courier_city === 'Ahmedabad' && cust1.courier_state === 'Gujarat' && cust1.courier_pincode === '380009', 'Expected separate courier address saved');
    console.log(`✓ 2. Created Customer ${cust1.name} with auto-code ${cust1.code}, factory short_name & courier address`);

    // 3. Search Customer by factory short_name
    const searchRes = await reqJson('GET', `/masters/customers?search=QASHORT${suffix}`);
    assert(searchRes.status === 200 && (searchRes.json?.data?.length || 0) >= 1, 'Search by factory short_name failed');
    console.log(`✓ 3. Search by factory short_name returned ${searchRes.json.data.length} record(s)`);

    // 4. Create CHA, Forwarder, Transporter customers
    for (const [cat, roleCheck] of [
      ['CHA', (d) => d.party_roles?.is_cha_forwarder === true],
      ['FORWARDER', (d) => d.party_roles?.is_cha_forwarder === true],
      ['TRANSPORTER', (d) => d.party_roles?.is_vehicle_owner === true],
    ]) {
      const r = await reqJson('POST', '/masters/customers', {
        company: String(company._id),
        name: `QA E2E ${cat} ${suffix}`,
        customer_category: cat,
        party_category: cat === 'TRANSPORTER' ? 'TRANSPORTER' : 'CUSTOMER',
      });
      assert(r.status === 201, `Create ${cat} failed: ${JSON.stringify(r.json)}`);
      createdCustomerIds.push(r.json.data._id);
      assert(roleCheck(r.json.data), `Role sync failed for ${cat}`);
      console.log(`✓ 4. Created ${cat} customer with auto-code ${r.json.data.code} & synced roles`);
    }

    // 5. Location Master with multiple Yards (Point 20)
    const locRes = await reqJson('POST', '/masters/locations', {
      name: `QA Hub ${suffix}`,
      city: 'Mundra',
      type: 'port',
      state: 'Gujarat',
      pincode: '370421',
      yards: [
        { yard_name: `QA Adani Yard ${suffix}`, yard_code: 'QAAY', address: 'Gate 1', contact_no: '9825000001' },
        { yard_name: `QA Maersk Yard ${suffix}`, yard_code: 'QAMY', address: 'Gate 2', contact_no: '9825000002' },
      ],
    });
    assert(locRes.status === 201, `Create Location with yards failed: ${JSON.stringify(locRes.json)}`);
    const loc = locRes.json.data;
    createdLocationIds.push(loc._id);
    assert(loc.yards?.length === 2 && loc.yards[0].yard_name === `QA Adani Yard ${suffix}`, 'Expected 2 yards saved under Location');
    console.log(`✓ 5. Created Location ${loc.name} with ${loc.yards.length} yards`);

    // 6. Booking with Container Location (Point 25)
    const shippingLine = await ShippingLineMaster.findOne().lean();
    const bkRes = await reqJson('POST', '/bookings', {
      company: String(company._id),
      customer: String(cust1._id),
      consignor: cust1.name,
      consignee: 'QA Receiver',
      ...(shippingLine ? { shipping_line: String(shippingLine._id), shipping_line_booking_ref_no: `QASO-${suffix}` } : { book_type: 'Domestic', operation_type: 'Domestic' }),
      book_type: shippingLine ? 'Container Export' : 'Domestic',
      operation_type: shippingLine ? 'Export' : 'Domestic',
      booking_date: new Date().toISOString().split('T')[0],
      empty_start_location: 'Sanand',
      empty_container_pickup_location: `QA Adani Yard ${suffix}`,
      loaded_pickup_location: 'Sanand Plant',
      loaded_container_drop_location: 'Mundra Port',
      container_location: `QA Adani Yard ${suffix}`,
      container_lines: [
        {
          container_size: '20 ft',
          container_type: 'Dry',
          container_location: `QA Adani Yard ${suffix}`,
          quantity: 1,
        },
      ],
    });
    assert(bkRes.status === 201, `Create Booking with container_location failed: ${JSON.stringify(bkRes.json)}`);
    const bk = bkRes.json.data;
    createdBookingIds.push(bk._id);
    assert(bk.container_lines?.[0]?.container_location === `QA Adani Yard ${suffix}`, 'Expected container_location saved on Booking container_lines');
    console.log(`✓ 6. Created Booking ${bk.booking_no} with container_location="${bk.container_lines[0].container_location}"`);

    // 7. Case B: CHA Customer -> Sub-Client with Factory Units -> Auto-link Billing Party to Parent CHA
    const chaCustomer = await CustomerMaster.findOne({ name: `QA E2E CHA ${suffix}` }).lean();
    assert(chaCustomer, 'CHA customer must exist');
    const subRes = await reqJson('POST', '/masters/consignors', {
      company: String(company._id),
      name: `QA Sub-Client Export ${suffix}`,
      party_role: 'Both',
      linked_customers: [String(chaCustomer._id)],
      parent_billing_party: String(chaCustomer._id),
      factory_addresses: [
        {
          unit_number: 'Unit 1',
          unit_name: 'SubClient Plant',
          short_name: `SUB${suffix}`,
          city: 'Surat',
          state: 'Gujarat',
        },
      ],
    });
    assert(subRes.status === 201, `Create sub-client under CHA failed: ${JSON.stringify(subRes.json)}`);
    const subClient = subRes.json.data;
    createdCustomerIds.push(subClient._id);
    assert(
      String(subClient.billing_party?._id || subClient.billing_party) === String(chaCustomer._id) &&
        subClient.billing_party_name === chaCustomer.name,
      'Expected sub-client billing_party auto-linked to parent CHA'
    );
    assert(subClient.factory_addresses?.[0]?.short_name === `SUB${suffix}`, 'Expected factory_addresses saved on sub-client');
    console.log(`✓ 7. Created CHA Sub-Client ${subClient.name} with Factory Units & Billing Party -> ${subClient.billing_party_name}`);

    console.log('\n🎉 ALL E2E TESTS PASSED WITH ZERO ERRORS!');
  } finally {
    if (createdBookingIds.length) await Booking.deleteMany({ _id: { $in: createdBookingIds } });
    if (createdLocationIds.length) await LocationMaster.deleteMany({ _id: { $in: createdLocationIds } });
    if (createdCustomerIds.length) await CustomerMaster.deleteMany({ _id: { $in: createdCustomerIds } });
    console.log('✓ Cleaned up all QA test entries from MongoDB');
    if (server) server.close();
    await mongoose.disconnect();
  }
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
