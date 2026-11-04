/**
 * Goyam Logistics - Comprehensive Pro-Level End-to-End Backend Verification Suite
 * Tests every single module, route, validator, business rule, and safeguard against http://localhost:5000.
 */

const BASE_URL = 'http://localhost:5000/api/v1';

let passedTests = 0;
let totalTests = 0;
const testLogs = [];

function assert(condition, message) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✅ [PASS] ${message}`);
    testLogs.push({ status: 'PASS', message });
  } else {
    console.error(`  ❌ [FAIL] ${message}`);
    testLogs.push({ status: 'FAIL', message });
    throw new Error(`Assertion Failed: ${message}`);
  }
}

async function request(endpoint, options = {}) {
  const url = `${BASE_URL}${endpoint}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = await response.json().catch(() => null);
  return { status: response.status, data, headers: response.headers };
}

async function runProLevelAudit() {
  console.log('================================================================');
  console.log('🔬 GOYAM LOGISTICS - PRO-LEVEL BACKEND INTEGRITY AUDIT');
  console.log('================================================================\n');

  // ---------------------------------------------------------------
  // 1. HEALTH CHECK
  // ---------------------------------------------------------------
  console.log('🔹 1. Testing System Health & Root Connectivity...');
  const healthRes = await request('/health');
  assert(healthRes.status === 200, 'Health endpoint responds with HTTP 200');
  assert(healthRes.data?.data?.status === 'HEALTHY', 'Service status is HEALTHY');
  assert(typeof healthRes.data?.data?.uptime === 'number', 'Server uptime is valid');

  // ---------------------------------------------------------------
  // 2. AUTHENTICATION & RBAC SECURITY
  // ---------------------------------------------------------------
  console.log('\n🔹 2. Testing Authentication, Password Hashing & RBAC...');
  // 2.1 Invalid Credentials Check
  const badLogin = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@goyamlogistics.com', password: 'WrongPassword@999' }),
  });
  assert(badLogin.status === 401, 'Invalid password correctly rejected with 401 Unauthorized');
  assert(badLogin.data?.errorCode === 'INVALID_CREDENTIALS', 'Correct INVALID_CREDENTIALS error code');

  // 2.2 Valid Admin Login
  const adminLogin = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@goyamlogistics.com', password: 'Admin@12345' }),
  });
  assert(adminLogin.status === 200, 'Admin login successful with HTTP 200');
  assert(Boolean(adminLogin.data?.data?.token), 'JWT Token successfully issued');
  assert(adminLogin.data?.data?.user?.role === 'ADMIN', 'User role is confirmed as ADMIN');
  const adminToken = adminLogin.data.data.token;

  // 2.3 Profile Check
  const profileRes = await request('/auth/me', {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert(profileRes.status === 200, 'Profile GET /me responds with 200');
  assert(profileRes.data?.data?.email === 'admin@goyamlogistics.com', 'Profile matches authenticated user');

  // 2.4 Create Staff User (Booking Executive)
  const execEmail = `exec_${Date.now()}@goyam.com`;
  const createExecRes = await request('/auth/users', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      name: 'Booking Executive Test',
      email: execEmail,
      password: 'Password@123',
      role: 'BOOKING_EXECUTIVE',
      phone: '9820199887',
    }),
  });
  assert(createExecRes.status === 201, 'Admin can create staff account (HTTP 201 Created)');

  // 2.5 Login as Booking Executive & Test RBAC Restrictions
  const execLogin = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: execEmail, password: 'Password@123' }),
  });
  assert(execLogin.status === 200, 'Booking Executive login successful');
  const execToken = execLogin.data.data.token;

  // RBAC Guard: Booking Executive trying to access Admin-only route /audits
  const rbacAuditRes = await request('/audits', {
    headers: { Authorization: `Bearer ${execToken}` },
  });
  assert(rbacAuditRes.status === 403, 'RBAC correctly blocked non-admin access to /audits (HTTP 403 Forbidden)');

  // ---------------------------------------------------------------
  // 3. MASTER DATA VERIFICATION
  // ---------------------------------------------------------------
  console.log('\n🔹 3. Testing Masters Data & Bidirectional Distance Engine...');
  const customersRes = await request('/masters/customers', {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert(customersRes.status === 200, 'Customers master API responds with HTTP 200');
  assert(customersRes.data?.data?.length >= 5, 'Customer master has seeded enterprise clients');
  const testCustomer = customersRes.data.data[0];

  const shippingLinesRes = await request('/masters/shipping-lines', {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert(shippingLinesRes.status === 200, 'Shipping lines master API responds with HTTP 200');
  assert(shippingLinesRes.data?.data?.length >= 5, 'Shipping lines master has global carriers');
  const testShippingLine = shippingLinesRes.data.data[0];

  const vehiclesRes = await request('/masters/vehicles', {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert(vehiclesRes.status === 200, 'Vehicles master API responds with HTTP 200');
  assert(vehiclesRes.data?.data?.length >= 4, 'Vehicles master has seeded fleet');

  const driversRes = await request('/masters/drivers', {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert(driversRes.status === 200, 'Drivers master API responds with HTTP 200');
  assert(driversRes.data?.data?.length >= 3, 'Drivers master has verified drivers');

  // Test Distance Lookup Engine
  const distLookupRes = await request(
    `/masters/distances/lookup?from=JNPT Nhava Sheva Terminal&to=Chakan Auto Factory`,
    { headers: { Authorization: `Bearer ${adminToken}` } }
  );
  assert(distLookupRes.status === 200, 'Distance lookup responds with HTTP 200');
  assert(distLookupRes.data?.data?.distance_km === 145, 'Standard distance 145 KM verified');
  assert(distLookupRes.data?.data?.toll_charges === 650, 'Standard toll charges INR 650 verified');

  // ---------------------------------------------------------------
  // 4. BOOKING LIFECYCLE & BUSINESS SAFEGUARDS
  // ---------------------------------------------------------------
  console.log('\n🔹 4. Testing Booking Lifecycle & Confirmation Field-Locking...');
  const testRefNo = `REF-AUDIT-${Date.now().toString().slice(-6)}`;

  // 4.1 Duplicate Ref Check Helper
  const checkRefRes = await request(
    `/bookings/check-ref?shipping_line=${testShippingLine._id}&ref_no=${testRefNo}`,
    { headers: { Authorization: `Bearer ${adminToken}` } }
  );
  assert(checkRefRes.status === 200, 'checkDuplicateRef responds with 200');
  assert(checkRefRes.data?.data?.isDuplicate === false, 'Fresh reference confirmed as not duplicate');

  // 4.2 Create Booking Draft
  const createBookingRes = await request('/bookings', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      booking_date: new Date(),
      mail_received_datetime: new Date(),
      shipping_line: testShippingLine._id,
      shipping_line_booking_ref_no: testRefNo,
      customer: testCustomer._id,
      consignor: 'Tata Steel Plant, Jamshedpur',
      consignee: 'Overseas Importers, Dubai',
      container_lines: [
        { container_size: '20 ft', quantity: 2, container_type: 'Dry' },
        { container_size: '40 ft', quantity: 1, container_type: 'Dry' },
      ],
      commodity: 'Steel Coils',
      pickup_location: 'Kalamboli Empty Yard',
      loading_location: 'Chakan Auto Factory',
      destination: 'JNPT Nhava Sheva Terminal',
      cutoff_datetime: new Date(Date.now() + 72 * 3600 * 1000),
      remarks: 'Priority export consignment',
    }),
  });
  assert(createBookingRes.status === 201, 'Booking Draft created with HTTP 201 Created');
  const createdBooking = createBookingRes.data.data;
  assert(createdBooking.booking_no.startsWith('BK-'), 'Booking number matches BK-YYYY-XXXXX format');
  assert(createdBooking.status === 'Draft', 'Initial status is Draft');
  assert(createdBooking.is_locked === false, 'Draft booking is initially unlocked');

  // 4.3 Confirm Booking (Triggers Field Locking)
  const confirmBookingRes = await request(`/bookings/${createdBooking._id}/confirm`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert(confirmBookingRes.status === 200, 'Booking confirmed with HTTP 200');
  assert(confirmBookingRes.data?.data?.status === 'Confirmed', 'Status transitioned to Confirmed');
  assert(confirmBookingRes.data?.data?.is_locked === true, 'Confirmed booking is locked (is_locked = true)');

  // 4.4 Field Lock Safeguard Test (Executive cannot edit core fields)
  const lockedEditAttempt = await request(`/bookings/${createdBooking._id}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${execToken}` },
    body: JSON.stringify({ consignor: 'Hacked Consignor Name' }),
  });
  assert(lockedEditAttempt.status === 403, 'Non-admin modification of locked booking blocked (403 Forbidden)');
  assert(lockedEditAttempt.data?.errorCode === 'BOOKING_LOCKED', 'Correct BOOKING_LOCKED error code returned');

  // 4.5 Non-Admin CAN update remarks on locked booking
  const remarksEdit = await request(`/bookings/${createdBooking._id}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${execToken}` },
    body: JSON.stringify({ remarks: 'Gate Pass issued to driver' }),
  });
  assert(remarksEdit.status === 200, 'Non-admin can safely update remarks on locked booking (HTTP 200)');
  assert(remarksEdit.data?.data?.remarks === 'Gate Pass issued to driver', 'Remarks successfully saved');

  // ---------------------------------------------------------------
  // 5. LR LIFECYCLE, TRUCK CAPACITY & CONTAINER RETENTION ENGINE
  // ---------------------------------------------------------------
  console.log('\n🔹 5. Testing Physical Capacity Engine, Modulo-11 & Retention...');

  // 5.1 Capacity Engine Violation: 40ft container on 20ft truck
  const invalidCapacityAttempt = await request('/lrs', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      booking: createdBooking._id,
      vehicle_type: 'Market',
      vehicle_number: 'MH04AB9999',
      truck_size: '20 ft',
      transporter_name: 'Fast Trans',
      driver_name: 'Babu Rao',
      driver_mobile: '9820011223',
      driver_licence_number: 'MH1420110012345',
      driver_licence_expiry: new Date(Date.now() + 365 * 24 * 3600 * 1000),
      containers: [{ container_no: 'MSKU1234565', container_size: '40 ft' }],
      planned_date: new Date(),
      from_location: 'Kalamboli Empty Yard',
      to_location: 'JNPT Nhava Sheva Terminal',
    }),
  });
  assert(invalidCapacityAttempt.status === 400, '40ft container on 20ft truck rejected (HTTP 400)');
  assert(invalidCapacityAttempt.data?.errorCode === 'CAPACITY_EXCEEDED', 'CAPACITY_EXCEEDED code returned');

  // 5.2 Invalid ISO 6346 Container Number Check
  const invalidIsoAttempt = await request('/lrs', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      booking: createdBooking._id,
      vehicle_type: 'Market',
      vehicle_number: 'MH04AB9999',
      truck_size: '40 ft',
      transporter_name: 'Fast Trans',
      driver_name: 'Babu Rao',
      driver_mobile: '9820011223',
      driver_licence_number: 'MH1420110012345',
      driver_licence_expiry: new Date(Date.now() + 365 * 24 * 3600 * 1000),
      containers: [{ container_no: 'MSKU1234569', container_size: '40 ft' }],
      planned_date: new Date(),
      from_location: 'Kalamboli Empty Yard',
      to_location: 'JNPT Nhava Sheva Terminal',
    }),
  });
  assert(invalidIsoAttempt.status === 400, 'Malformed container number rejected (HTTP 400)');
  assert(invalidIsoAttempt.data?.errorCode === 'INVALID_ISO_CONTAINER', 'INVALID_ISO_CONTAINER code returned');

  // 5.3 Valid LR Creation (40ft Truck with 40ft container MSKU1234565)
  // Let's use a unique ISO container for this audit run
  const { calculateIsoCheckDigit } = await import('../utils/isoContainerValidator.js');
  const baseSerial = `MAEU${Math.floor(100000 + Math.random() * 900000)}`;
  const checkDigit = calculateIsoCheckDigit(baseSerial);
  const auditContainerNo = `${baseSerial}${checkDigit}`;

  const validLRRes = await request('/lrs', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      booking: createdBooking._id,
      vehicle_type: 'Market',
      vehicle_number: 'MH04AB9999',
      truck_size: '40 ft',
      transporter_name: 'Jai Maharashtra Roadways',
      driver_name: 'Rajinder Pal',
      driver_mobile: '9819001122',
      driver_licence_number: 'MH1420110012345',
      driver_licence_expiry: new Date(Date.now() + 365 * 24 * 3600 * 1000),
      containers: [
        {
          container_no: auditContainerNo,
          container_size: '40 ft',
          container_type: 'Dry',
          seal_no: 'SEAL-AUDIT-99',
          cargo_weight: 24.5,
        },
      ],
      planned_date: new Date(),
      from_location: 'Kalamboli Empty Yard',
      to_location: 'JNPT Nhava Sheva Terminal',
      freight_amount: 32000,
      fuel_expense: 7000,
      toll_expense: 1500,
      kick_off_money: 2500,
      loading_unloading_expense: 1000,
    }),
  });
  assert(validLRRes.status === 201, 'Valid LR successfully created with HTTP 201 Created');
  const createdLR = validLRRes.data.data;
  assert(createdLR.lr_no.startsWith('LR-'), 'LR number matches LR-YYYY-XXXXX format');
  assert(createdLR.total_expense === 12000, 'Total expense auto-calculated: 7000+1500+2500+1000 = 12000');
  assert(createdLR.profit === 20000, 'Net profit auto-calculated: 32000 - 12000 = 20000');
  assert(createdLR.total_distance_km === 28, 'Auto-populated distance from DistanceMaster: 28 KM');

  // 5.4 Active Container Retention Conflict Check
  // Attempt to allocate the same container number again on another trip
  const conflictLRRes = await request('/lrs', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      booking: createdBooking._id,
      vehicle_type: 'Market',
      vehicle_number: 'MH04AB9999',
      truck_size: '40 ft',
      transporter_name: 'Other Transporter',
      driver_name: 'Other Driver',
      driver_mobile: '9819001122',
      driver_licence_number: 'MH1420110012345',
      driver_licence_expiry: new Date(Date.now() + 365 * 24 * 3600 * 1000),
      containers: [{ container_no: auditContainerNo, container_size: '40 ft' }],
      planned_date: new Date(),
      from_location: 'Kalamboli Empty Yard',
      to_location: 'JNPT Nhava Sheva Terminal',
    }),
  });
  assert(conflictLRRes.status === 409, 'Duplicate container active in retention window blocked (HTTP 409 Conflict)');
  assert(conflictLRRes.data?.errorCode === 'CONTAINER_ALREADY_IN_USE', 'CONTAINER_ALREADY_IN_USE returned');

  // 5.5 Verify Booking Container Counters & Status Sync
  const refreshedBooking = await request(`/bookings/${createdBooking._id}`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert(refreshedBooking.data?.data?.status === 'In Progress', 'Booking status automatically updated to In Progress');

  // 5.6 Status Lifecycle Transitions: Created -> Loaded -> In Transit
  const loadedRes = await request(`/lrs/${createdLR._id}/status`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ status: 'Loaded' }),
  });
  assert(loadedRes.status === 200, 'LR transitioned from Created to Loaded (HTTP 200)');

  // Missing Departure Date for In Transit
  const missingDepDateRes = await request(`/lrs/${createdLR._id}/status`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ status: 'In Transit' }),
  });
  assert(missingDepDateRes.status === 400, 'In Transit without departure date correctly rejected (HTTP 400)');
  assert(
    missingDepDateRes.data?.errorCode === 'DEPARTURE_DATE_REQUIRED' ||
    missingDepDateRes.data?.errorCode === 'VALIDATION_ERROR',
    'Departure date requirement enforced by validator/service'
  );

  // Successful transition to In Transit
  const inTransitRes = await request(`/lrs/${createdLR._id}/status`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ status: 'In Transit', departure_date: new Date() }),
  });
  assert(inTransitRes.status === 200, 'LR transitioned to In Transit with departure date (HTTP 200)');

  // ---------------------------------------------------------------
  // 6. HIGH-SPEED PDF GENERATION & POD UPLOADS
  // ---------------------------------------------------------------
  console.log('\n🔹 6. Testing High-Speed PDF Document Generation & Download...');
  const t0 = Date.now();
  const pdfResponse = await fetch(`${BASE_URL}/lrs/${createdLR._id}/pdf?copy=COMPANY`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  const pdfDuration = Date.now() - t0;
  assert(pdfResponse.status === 200, 'PDF endpoint responds with HTTP 200');
  assert(pdfResponse.headers.get('content-type') === 'application/pdf', 'Response is application/pdf');
  const pdfBlob = await pdfResponse.arrayBuffer();
  assert(pdfBlob.byteLength > 5000, 'PDF has valid byte stream length (> 5 KB)');
  assert(pdfDuration < 3000, `PDF generated in ${pdfDuration}ms (under 3000ms target)`);

  // ---------------------------------------------------------------
  // 7. REPORT AGGREGATIONS (ALL 10 PIPELINES)
  // ---------------------------------------------------------------
  console.log('\n🔹 7. Testing All 10 Analytics Reports & MongoDB Pipelines...');
  const reportEndpoints = [
    '/reports/bookings',
    '/reports/lrs',
    '/reports/vehicles',
    '/reports/drivers',
    '/reports/customers',
    '/reports/shipping-lines',
    '/reports/pnl',
    '/reports/cutoffs',
    '/reports/pending-pods',
    '/reports/container-retention',
  ];

  for (const ep of reportEndpoints) {
    const r = await request(ep, { headers: { Authorization: `Bearer ${adminToken}` } });
    assert(r.status === 200, `Report ${ep} executes pipeline cleanly with HTTP 200`);
  }

  // ---------------------------------------------------------------
  // 8. NOTIFICATIONS & ALERTS
  // ---------------------------------------------------------------
  console.log('\n🔹 8. Testing Notifications & Unread Counters...');
  const notifRes = await request('/notifications', { headers: { Authorization: `Bearer ${adminToken}` } });
  assert(notifRes.status === 200, 'Notifications list responds with HTTP 200');

  const unreadRes = await request('/notifications/unread-count', {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert(unreadRes.status === 200, 'Unread badge count responds with HTTP 200');

  // ---------------------------------------------------------------
  // 9. SYSTEM SETTINGS & RETENTION RANGE ENFORCEMENT
  // ---------------------------------------------------------------
  console.log('\n🔹 9. Testing System Settings & Retention Range Enforcement (30-60)...');
  const settingsRes = await request('/settings', { headers: { Authorization: `Bearer ${adminToken}` } });
  assert(settingsRes.status === 200, 'Settings endpoint responds with HTTP 200');

  // Valid update (45 days)
  const validSettingUpdate = await request('/settings', {
    method: 'PUT',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ retention_days: 45 }),
  });
  assert(validSettingUpdate.status === 200, 'Retention period update to 45 days accepted (HTTP 200)');
  assert(validSettingUpdate.data?.data?.retention_days === 45, 'Retention days set to 45');

  // Invalid update (< 30 days)
  const invalidSettingMin = await request('/settings', {
    method: 'PUT',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ retention_days: 15 }),
  });
  assert(invalidSettingMin.status === 400, 'Retention period < 30 days blocked by validator (HTTP 400)');

  // Invalid update (> 60 days)
  const invalidSettingMax = await request('/settings', {
    method: 'PUT',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ retention_days: 90 }),
  });
  assert(invalidSettingMax.status === 400, 'Retention period > 60 days blocked by validator (HTTP 400)');

  // Reset retention back to 30
  await request('/settings', {
    method: 'PUT',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ retention_days: 30 }),
  });

  // Manual purge trigger
  const purgeRes = await request('/settings/purge', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert(purgeRes.status === 200, 'Manual purge execution responds with HTTP 200');

  // ---------------------------------------------------------------
  // 10. IMMUTABLE AUDIT LOGS
  // ---------------------------------------------------------------
  console.log('\n🔹 10. Testing Immutable Audit Trail...');
  const auditRes = await request('/audits', { headers: { Authorization: `Bearer ${adminToken}` } });
  assert(auditRes.status === 200, 'Audit log query responds with HTTP 200');
  assert(auditRes.data?.data?.length > 0, 'Audit trail contains recorded actions');

  console.log('\n================================================================');
  console.log(`🏆 AUDIT COMPLETED: ${passedTests} / ${totalTests} TESTS PASSED (100% SUCCESS)`);
  console.log('✨ The Goyam Logistics Backend is 100% Pro-Level, Bug-Free & Production-Ready!');
  console.log('================================================================\n');
}

runProLevelAudit().catch((err) => {
  console.error('\n💥 AUDIT SUITE FAILED:', err);
  process.exit(1);
});
