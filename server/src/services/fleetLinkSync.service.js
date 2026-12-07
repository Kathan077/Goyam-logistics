import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { VehicleMaster } from '../models/VehicleMaster.model.js';
import { DriverMaster } from '../models/DriverMaster.model.js';
import { CustomerMaster } from '../models/CustomerMaster.model.js';
import { Company } from '../models/Company.model.js';
import { normalizeYearDocsArray, parseOptionalDate } from '../models/sharedDocSchema.js';

const VEHICLE_POPULATE_DRIVER =
  'driver_id name mobile mobile_numbers licence_number licence_type rto_issue_authority licence_expiry joining_date leaving_date aadhaar_number pan_number bank_name bank_account_no bank_ifsc upi_id bank_accounts address status carrier_type experience_years emergency_contact blood_group documents';

const VEHICLE_POPULATE_CUSTOMER =
  'name code phone contact_no gstin pan_no city state address party_category';

const DRIVER_POPULATE_VEHICLE =
  'vehicle_number truck_size type owner_company owner_company_name owner_company_code owner_company_type owner_company_gstin owner_customer owner_customer_name owner_customer_mobile owner_customer_gstin owner_customer_pan owner_details transporter_name insurance_expiry fitness_expiry permit_expiry puc_expiry documents driver_assigned_from';

const escapeRegex = (str = '') => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Close any open (is_current: true) history rows in a vehicle's driver_history array.
 */
const closeVehicleDriverHistoryRows = async (vehicleId, toDate = new Date(), keepDriverId = null) => {
  const veh = await VehicleMaster.findById(vehicleId);
  if (!veh) return;
  const hist = Array.isArray(veh.driver_history) ? veh.driver_history : [];
  let changed = false;
  for (const row of hist) {
    if (row.is_current && (!keepDriverId || String(row.driver) !== String(keepDriverId))) {
      row.is_current = false;
      if (!row.to_date) row.to_date = toDate;
      changed = true;
    }
  }
  if (changed) {
    veh.driver_history = hist;
    await veh.save();
  }
};

/**
 * Close any open (is_current: true) history rows in a driver's vehicle_history array.
 */
const closeDriverVehicleHistoryRows = async (driverId, toDate = new Date(), keepVehicleId = null) => {
  const drv = await DriverMaster.findById(driverId);
  if (!drv) return;
  const hist = Array.isArray(drv.vehicle_history) ? drv.vehicle_history : [];
  let changed = false;
  for (const row of hist) {
    if (row.is_current && (!keepVehicleId || String(row.vehicle) !== String(keepVehicleId))) {
      row.is_current = false;
      if (!row.to_date) row.to_date = toDate;
      changed = true;
    }
  }
  if (changed) {
    drv.vehicle_history = hist;
    await drv.save();
  }
};

/**
 * Ensure active current row in VehicleMaster.driver_history & DriverMaster.vehicle_history matches current link.
 */
const recordActiveLinkHistory = async ({ vehicleDoc, driverDoc, effectiveFromDate = null }) => {
  const startDt = parseOptionalDate(effectiveFromDate) || new Date();

  // Update vehicle.driver_history
  const freshVehicle = await VehicleMaster.findById(vehicleDoc._id);
  if (freshVehicle) {
    const vHist = Array.isArray(freshVehicle.driver_history) ? freshVehicle.driver_history : [];
    const activeRow = vHist.find((h) => h.is_current && String(h.driver) === String(driverDoc._id));

    for (const row of vHist) {
      if (row.is_current && String(row.driver) !== String(driverDoc._id)) {
        row.is_current = false;
        if (!row.to_date) row.to_date = startDt;
      }
    }

    if (activeRow) {
      activeRow.driver_name = driverDoc.name || '';
      activeRow.driver_mobile = driverDoc.mobile || '';
      if (effectiveFromDate && parseOptionalDate(effectiveFromDate)) {
        activeRow.from_date = parseOptionalDate(effectiveFromDate);
      }
      freshVehicle.driver_assigned_from = activeRow.from_date;
    } else {
      vHist.push({
        driver: driverDoc._id,
        driver_name: driverDoc.name || '',
        driver_mobile: driverDoc.mobile || '',
        from_date: startDt,
        to_date: null,
        is_current: true,
        notes: 'Active Assignment',
      });
      freshVehicle.driver_assigned_from = startDt;
    }
    freshVehicle.driver_history = vHist;
    await freshVehicle.save();
  }

  // Update driver.vehicle_history
  const freshDriver = await DriverMaster.findById(driverDoc._id);
  if (freshDriver) {
    const dHist = Array.isArray(freshDriver.vehicle_history) ? freshDriver.vehicle_history : [];
    const activeRow = dHist.find((h) => h.is_current && String(h.vehicle) === String(vehicleDoc._id));

    for (const row of dHist) {
      if (row.is_current && String(row.vehicle) !== String(vehicleDoc._id)) {
        row.is_current = false;
        if (!row.to_date) row.to_date = startDt;
      }
    }

    if (activeRow) {
      activeRow.vehicle_number = vehicleDoc.vehicle_number || '';
      if (effectiveFromDate && parseOptionalDate(effectiveFromDate)) {
        activeRow.from_date = parseOptionalDate(effectiveFromDate);
      }
      freshDriver.vehicle_assigned_from = activeRow.from_date;
    } else {
      dHist.push({
        vehicle: vehicleDoc._id,
        vehicle_number: vehicleDoc.vehicle_number || '',
        from_date: startDt,
        to_date: null,
        is_current: true,
        notes: 'Active Assignment',
      });
      freshDriver.vehicle_assigned_from = startDt;
    }
    freshDriver.vehicle_history = dHist;
    await freshDriver.save();
  }
};

/**
 * Resolve Company metadata for Vehicle or Driver ownership assignment.
 */
export const resolveOwnerCompanyFields = async (companyId) => {
  if (!companyId || !mongoose.Types.ObjectId.isValid(String(companyId))) {
    return {
      owner_company: null,
      owner_company_name: '',
      owner_company_code: '',
      owner_company_type: '',
      owner_company_gstin: '',
    };
  }
  const comp = await Company.findById(companyId)
    .select('name code type gstin')
    .lean();
  if (!comp) {
    return {
      owner_company: null,
      owner_company_name: '',
      owner_company_code: '',
      owner_company_type: '',
      owner_company_gstin: '',
    };
  }
  return {
    owner_company: comp._id,
    owner_company_name: comp.name || '',
    owner_company_code: comp.code || '',
    owner_company_type: comp.type || '',
    owner_company_gstin: comp.gstin || '',
  };
};

/**
 * Symmetrically synchronize Vehicle <-> Driver assignment + History Timeline when triggered from Vehicle save.
 */
export const syncFromVehicleSave = async (vehicleDoc, requestedDriverId, effectiveFromDate = null) => {
  if (!vehicleDoc) return vehicleDoc;

  const cleanDriverId =
    requestedDriverId && mongoose.Types.ObjectId.isValid(String(requestedDriverId))
      ? String(requestedDriverId)
      : '';

  const transitionDate = parseOptionalDate(effectiveFromDate) || new Date();

  if (!cleanDriverId) {
    // Close active history on this vehicle & previously attached drivers
    await closeVehicleDriverHistoryRows(vehicleDoc._id, transitionDate, null);
    const prevDrivers = await DriverMaster.find({ assigned_vehicle_id: vehicleDoc._id }).select('_id');
    for (const d of prevDrivers) {
      await closeDriverVehicleHistoryRows(d._id, transitionDate, null);
    }

    await VehicleMaster.findByIdAndUpdate(vehicleDoc._id, {
      $set: {
        assigned_driver: null,
        assigned_driver_name: '',
        assigned_driver_mobile: '',
        driver_assigned_from: null,
      },
    });
    await DriverMaster.updateMany(
      { assigned_vehicle_id: vehicleDoc._id },
      { $set: { assigned_vehicle_id: null, assigned_vehicle: '', vehicle_assigned_from: null } }
    );

    return await VehicleMaster.findById(vehicleDoc._id)
      .populate('assigned_driver', VEHICLE_POPULATE_DRIVER)
      .populate('owner_company', 'name code type gstin state phone address')
      .populate('owner_customer', VEHICLE_POPULATE_CUSTOMER);
  }

  const targetDriver = await DriverMaster.findById(cleanDriverId);
  if (!targetDriver) {
    return await VehicleMaster.findById(vehicleDoc._id)
      .populate('assigned_driver', VEHICLE_POPULATE_DRIVER)
      .populate('owner_company', 'name code type gstin state phone address')
      .populate('owner_customer', VEHICLE_POPULATE_CUSTOMER);
  }

  // 1. Unlink any OTHER drivers previously assigned to this vehicle & close their vehicle history
  const displacedDrivers = await DriverMaster.find({
    _id: { $ne: targetDriver._id },
    assigned_vehicle_id: vehicleDoc._id,
  }).select('_id');
  for (const d of displacedDrivers) {
    await closeDriverVehicleHistoryRows(d._id, transitionDate, null);
  }
  await DriverMaster.updateMany(
    { _id: { $ne: targetDriver._id }, assigned_vehicle_id: vehicleDoc._id },
    { $set: { assigned_vehicle_id: null, assigned_vehicle: '', vehicle_assigned_from: null } }
  );

  // 2. Unlink any OTHER vehicle previously owning targetDriver & close its driver history
  const oldVehiclesForDriver = await VehicleMaster.find({
    _id: { $ne: vehicleDoc._id },
    assigned_driver: targetDriver._id,
  }).select('_id');
  for (const ov of oldVehiclesForDriver) {
    await closeVehicleDriverHistoryRows(ov._id, transitionDate, null);
  }
  await VehicleMaster.updateMany(
    { _id: { $ne: vehicleDoc._id }, assigned_driver: targetDriver._id },
    {
      $set: {
        assigned_driver: null,
        assigned_driver_name: '',
        assigned_driver_mobile: '',
        driver_assigned_from: null,
      },
    }
  );

  // 3. Link both cleanly
  await VehicleMaster.findByIdAndUpdate(vehicleDoc._id, {
    $set: {
      assigned_driver: targetDriver._id,
      assigned_driver_name: targetDriver.name || '',
      assigned_driver_mobile: targetDriver.mobile || '',
    },
  });

  const driverPatch = {
    assigned_vehicle_id: vehicleDoc._id,
    assigned_vehicle: vehicleDoc.vehicle_number,
  };
  if (vehicleDoc.owner_company) {
    driverPatch.owner_company = vehicleDoc.owner_company;
    driverPatch.owner_company_name = vehicleDoc.owner_company_name || '';
  }
  await DriverMaster.findByIdAndUpdate(targetDriver._id, { $set: driverPatch });

  // 4. Record or update active tenure timeline on both Vehicle & Driver
  await recordActiveLinkHistory({
    vehicleDoc,
    driverDoc: targetDriver,
    effectiveFromDate: effectiveFromDate || vehicleDoc.driver_assigned_from,
  });

  return await VehicleMaster.findById(vehicleDoc._id)
    .populate('assigned_driver', VEHICLE_POPULATE_DRIVER)
    .populate('owner_company', 'name code type gstin state phone address')
    .populate('owner_customer', VEHICLE_POPULATE_CUSTOMER);
};

/**
 * Symmetrically synchronize Driver <-> Vehicle assignment + History Timeline when triggered from Driver save.
 */
export const syncFromDriverSave = async (
  driverDoc,
  requestedVehicleId,
  requestedVehiclePlate,
  effectiveFromDate = null
) => {
  if (!driverDoc) return driverDoc;

  let targetVehicle = null;
  if (requestedVehicleId && mongoose.Types.ObjectId.isValid(String(requestedVehicleId))) {
    targetVehicle = await VehicleMaster.findById(requestedVehicleId);
  } else if (requestedVehiclePlate && String(requestedVehiclePlate).trim()) {
    targetVehicle = await VehicleMaster.findOne({
      vehicle_number: String(requestedVehiclePlate).trim().toUpperCase(),
    });
  }

  const transitionDate = parseOptionalDate(effectiveFromDate) || parseOptionalDate(driverDoc.vehicle_assigned_from) || new Date();

  if (!targetVehicle) {
    const fallbackPlate = String(requestedVehiclePlate || '').trim().toUpperCase();
    await closeDriverVehicleHistoryRows(driverDoc._id, transitionDate, null);
    const oldVehicles = await VehicleMaster.find({ assigned_driver: driverDoc._id }).select('_id');
    for (const ov of oldVehicles) {
      await closeVehicleDriverHistoryRows(ov._id, transitionDate, null);
    }

    await DriverMaster.findByIdAndUpdate(driverDoc._id, {
      $set: {
        assigned_vehicle_id: null,
        assigned_vehicle: fallbackPlate,
        vehicle_assigned_from: null,
      },
    });
    await VehicleMaster.updateMany(
      { assigned_driver: driverDoc._id },
      {
        $set: {
          assigned_driver: null,
          assigned_driver_name: '',
          assigned_driver_mobile: '',
          driver_assigned_from: null,
        },
      }
    );

    return await DriverMaster.findById(driverDoc._id)
      .populate('assigned_vehicle_id', DRIVER_POPULATE_VEHICLE)
      .populate('owner_company', 'name code type gstin state phone address');
  }

  // 1. Unlink any OTHER vehicle previously holding this driver & close history
  const oldVehicles = await VehicleMaster.find({
    _id: { $ne: targetVehicle._id },
    assigned_driver: driverDoc._id,
  }).select('_id');
  for (const ov of oldVehicles) {
    await closeVehicleDriverHistoryRows(ov._id, transitionDate, null);
  }
  await VehicleMaster.updateMany(
    { _id: { $ne: targetVehicle._id }, assigned_driver: driverDoc._id },
    {
      $set: {
        assigned_driver: null,
        assigned_driver_name: '',
        assigned_driver_mobile: '',
        driver_assigned_from: null,
      },
    }
  );

  // 2. Unlink any OTHER driver previously linked to targetVehicle & close their history
  const displacedDrivers = await DriverMaster.find({
    _id: { $ne: driverDoc._id },
    assigned_vehicle_id: targetVehicle._id,
  }).select('_id');
  for (const dd of displacedDrivers) {
    await closeDriverVehicleHistoryRows(dd._id, transitionDate, null);
  }
  await DriverMaster.updateMany(
    { _id: { $ne: driverDoc._id }, assigned_vehicle_id: targetVehicle._id },
    { $set: { assigned_vehicle_id: null, assigned_vehicle: '', vehicle_assigned_from: null } }
  );

  // 3. Link both cleanly
  await DriverMaster.findByIdAndUpdate(driverDoc._id, {
    $set: {
      assigned_vehicle_id: targetVehicle._id,
      assigned_vehicle: targetVehicle.vehicle_number,
      ...(targetVehicle.owner_company && !driverDoc.owner_company
        ? {
            owner_company: targetVehicle.owner_company,
            owner_company_name: targetVehicle.owner_company_name || '',
          }
        : {}),
    },
  });

  await VehicleMaster.findByIdAndUpdate(targetVehicle._id, {
    $set: {
      assigned_driver: driverDoc._id,
      assigned_driver_name: driverDoc.name || '',
      assigned_driver_mobile: driverDoc.mobile || '',
    },
  });

  // 4. Record / update active tenure timeline on both Driver & Vehicle
  await recordActiveLinkHistory({
    vehicleDoc: targetVehicle,
    driverDoc,
    effectiveFromDate: effectiveFromDate || driverDoc.vehicle_assigned_from || targetVehicle.driver_assigned_from,
  });

  return await DriverMaster.findById(driverDoc._id)
    .populate('assigned_vehicle_id', DRIVER_POPULATE_VEHICLE)
    .populate('owner_company', 'name code type gstin state phone address');
};

/**
 * Sync Vehicle top-level compliance expiry dates from year-wise documents (latest expiry wins per type).
 */
export const syncVehicleExpiryDatesFromDocs = (vehicleTarget) => {
  if (!vehicleTarget || !Array.isArray(vehicleTarget.documents)) return;
  const mapping = [
    { match: ['INSURANCE'], field: 'insurance_expiry' },
    { match: ['FITNESS'], field: 'fitness_expiry' },
    { match: ['PERMIT', 'NATIONAL_PERMIT', 'STATE_PERMIT'], field: 'permit_expiry' },
    { match: ['PUC', 'POLLUTION'], field: 'puc_expiry' },
    { match: ['ROAD_TAX', 'TAX', 'MV_TAX'], field: 'tax_expiry' },
  ];

  for (const m of mapping) {
    const dated = vehicleTarget.documents
      .filter((d) => m.match.includes(String(d.doc_type || '').toUpperCase()) && !d.is_lifetime && d.expiry_date)
      .map((d) => new Date(d.expiry_date))
      .filter((dt) => !isNaN(dt.getTime()))
      .sort((a, b) => b.getTime() - a.getTime());

    if (dated.length > 0) {
      vehicleTarget[m.field] = dated[0];
    }
  }
};

/**
 * Sync Driver top-level licence_expiry from uploaded LICENCE year-wise doc if newer/provided.
 */
export const syncDriverExpiryFromDocs = (driverTarget) => {
  if (!driverTarget || !Array.isArray(driverTarget.documents)) return;
  const dated = driverTarget.documents
    .filter((d) => ['LICENCE', 'DL', 'DRIVING_LICENCE'].includes(String(d.doc_type || '').toUpperCase()) && !d.is_lifetime && d.expiry_date)
    .map((d) => new Date(d.expiry_date))
    .filter((dt) => !isNaN(dt.getTime()))
    .sort((a, b) => b.getTime() - a.getTime());
  if (dated.length > 0) {
    driverTarget.licence_expiry = dated[0];
  }
};

export const removeDiskDocFile = (dirPath, fileUrl) => {
  if (!fileUrl) return;
  try {
    const safeName = path.basename(String(fileUrl));
    const full = path.join(dirPath, safeName);
    if (fs.existsSync(full)) fs.unlinkSync(full);
  } catch {
    // non-fatal cleanup
  }
};

/**
 * Shared upsert helper for year-wise / common / extra Vehicle & Driver documents.
 */
export const upsertMasterYearDocument = async ({
  docRecord,
  body,
  file,
  docsDir,
  urlPrefix,
  onSyncExpiries,
}) => {
  const docId = String(body.doc_id || '').trim();
  const docScopeRaw = String(body.doc_scope || 'YEAR_WISE').trim().toUpperCase();
  const docScope = ['COMMON', 'YEAR_WISE', 'EXTRA'].includes(docScopeRaw) ? docScopeRaw : 'YEAR_WISE';
  const docYear = docScope === 'COMMON' ? 'COMMON' : String(body.doc_year || '').trim();
  const docType = String(body.doc_type || body.doc_label || 'OTHER').trim().toUpperCase();
  const docLabel = String(body.doc_label || docType).trim();
  const isLifetime = body.is_lifetime === true || body.is_lifetime === 'true';
  const isExtra = body.is_extra === true || body.is_extra === 'true' || docScope === 'EXTRA';

  const docs = normalizeYearDocsArray(docRecord.documents || []);
  const matchIdx = docId
    ? docs.findIndex((d) => d.doc_id === docId)
    : docs.findIndex((d) => d.doc_type === docType && d.doc_year === docYear && d.doc_scope === docScope);

  const prev = matchIdx >= 0 ? docs[matchIdx] : {};
  if (file && prev.file_url) {
    removeDiskDocFile(docsDir, prev.file_url);
  }

  const nextEntry = {
    doc_id: docId || prev.doc_id || `DOC-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    doc_year: docYear || prev.doc_year || '',
    doc_scope: docScope,
    doc_type: docType,
    doc_label: docLabel,
    file_url: file ? `${urlPrefix}/${file.filename}` : (body.file_url || prev.file_url || ''),
    file_name: file ? file.originalname : (body.file_name || prev.file_name || ''),
    mime_type: file ? file.mimetype : (prev.mime_type || ''),
    issue_date: body.issue_date !== undefined ? parseOptionalDate(body.issue_date) : (prev.issue_date || null),
    expiry_date: isLifetime
      ? null
      : body.expiry_date !== undefined
      ? parseOptionalDate(body.expiry_date)
      : (prev.expiry_date || null),
    is_lifetime: isLifetime,
    is_extra: isExtra,
    uploaded_at: file ? new Date() : (prev.uploaded_at || new Date()),
    remarks: body.remarks !== undefined ? String(body.remarks).trim() : (prev.remarks || ''),
  };

  if (matchIdx >= 0) {
    docs[matchIdx] = nextEntry;
  } else {
    docs.push(nextEntry);
  }

  docRecord.documents = docs;
  if (typeof onSyncExpiries === 'function') {
    onSyncExpiries(docRecord);
  }
  await docRecord.save();
  return docRecord;
};

/**
 * Shared delete helper for year-wise Vehicle & Driver documents.
 */
export const deleteMasterYearDocument = async ({ docRecord, docKey, docsDir, onSyncExpiries }) => {
  const key = String(docKey || '').trim();
  const docs = normalizeYearDocsArray(docRecord.documents || []);
  const target = docs.find((d) => d.doc_id === key || d.doc_type === key.toUpperCase());
  if (target?.file_url) {
    removeDiskDocFile(docsDir, target.file_url);
  }
  docRecord.documents = docs.filter((d) => d.doc_id !== key && d.doc_type !== key.toUpperCase());
  if (typeof onSyncExpiries === 'function') {
    onSyncExpiries(docRecord);
  }
  await docRecord.save();
  return docRecord;
};

export const normalizeDriverBankAccounts = (payload = {}) => {
  let list = Array.isArray(payload.bank_accounts) ? payload.bank_accounts : null;

  if (list) {
    list = list
      .filter(
        (b) =>
          b &&
          (String(b.bank_name || '').trim() ||
            String(b.bank_account_no || '').trim() ||
            String(b.bank_ifsc || '').trim() ||
            String(b.upi_id || '').trim())
      )
      .map((b) => ({
        bank_name: String(b.bank_name || '').trim(),
        account_holder_name: String(b.account_holder_name || '').trim(),
        bank_account_no: String(b.bank_account_no || '').trim(),
        bank_ifsc: String(b.bank_ifsc || '').trim().toUpperCase(),
        upi_id: String(b.upi_id || '').trim(),
        is_primary: Boolean(b.is_primary),
        remarks: String(b.remarks || '').trim(),
      }));

    if (list.length > 0 && !list.some((b) => b.is_primary)) {
      list[0].is_primary = true;
    }

    const primary = list.find((b) => b.is_primary) || list[0] || {};
    payload.bank_accounts = list;
    payload.bank_name = primary.bank_name || '';
    payload.bank_account_no = primary.bank_account_no || '';
    payload.bank_ifsc = primary.bank_ifsc || '';
    payload.upi_id = primary.upi_id || '';
  } else if (
    payload.bank_name ||
    payload.bank_account_no ||
    payload.bank_ifsc ||
    payload.upi_id
  ) {
    payload.bank_accounts = [
      {
        bank_name: String(payload.bank_name || '').trim(),
        account_holder_name: String(payload.name || '').trim(),
        bank_account_no: String(payload.bank_account_no || '').trim(),
        bank_ifsc: String(payload.bank_ifsc || '').trim().toUpperCase(),
        upi_id: String(payload.upi_id || '').trim(),
        is_primary: true,
        remarks: '',
      },
    ];
  }
  return payload;
};

export const normalizeDriverMobiles = (payload = {}) => {
  let list = Array.isArray(payload.mobile_numbers) ? payload.mobile_numbers : null;

  if (list) {
    list = list
      .filter((m) => m && String(m.number || '').trim())
      .map((m) => ({
        number: String(m.number || '').trim(),
        label: String(m.label || '').trim() || 'Alternate',
        is_primary: Boolean(m.is_primary),
      }));

    if (list.length > 0 && !list.some((m) => m.is_primary)) {
      list[0].is_primary = true;
    }

    // Ensure only one primary entry
    let foundPrimary = false;
    list = list.map((m) => {
      if (m.is_primary && !foundPrimary) {
        foundPrimary = true;
        return m;
      }
      return { ...m, is_primary: false };
    });

    const primary = list.find((m) => m.is_primary) || list[0] || null;
    payload.mobile_numbers = list;
    if (primary?.number) {
      payload.mobile = primary.number;
    }
  } else if (payload.mobile && String(payload.mobile).trim()) {
    payload.mobile_numbers = [
      {
        number: String(payload.mobile).trim(),
        label: 'Primary',
        is_primary: true,
      },
    ];
  }

  return payload;
};

/**
 * Rebuild CustomerMaster.owned_vehicles from authoritative VehicleMaster.owner_customer links
 * and ensure party_category reflects vehicle ownership if attached.
 */
export const rebuildCustomerOwnedVehicles = async (customerId) => {
  if (!customerId || !mongoose.Types.ObjectId.isValid(String(customerId))) return null;
  const cust = await CustomerMaster.findById(customerId);
  if (!cust) return null;

  const linkedVehicles = await VehicleMaster.find({ owner_customer: cust._id })
    .select('_id vehicle_number truck_size type createdAt')
    .sort({ vehicle_number: 1 })
    .lean();

  const existingMap = new Map(
    (Array.isArray(cust.owned_vehicles) ? cust.owned_vehicles : []).map((ov) => [
      String(ov.vehicle),
      ov.attached_at || new Date(),
    ])
  );

  cust.owned_vehicles = linkedVehicles.map((v) => ({
    vehicle: v._id,
    vehicle_number: v.vehicle_number || '',
    truck_size: v.truck_size || '',
    type: v.type || 'Market',
    attached_at: existingMap.get(String(v._id)) || new Date(),
  }));

  if (cust.owned_vehicles.length > 0 && cust.party_category === 'CUSTOMER') {
    cust.party_category = 'BOTH';
  }

  await cust.save();
  return cust;
};

/**
 * Symmetrically synchronize Vehicle -> CustomerMaster (Owner / Transporter).
 * If requestedOwnerCustomerId is absent for a Market / external vehicle and autoCreateOwner !== false,
 * automatically finds or creates a CustomerMaster record so Owners always appear in Customer Master too.
 */
export const syncVehicleOwnerCustomer = async ({
  vehicleDoc,
  requestedOwnerCustomerId = null,
  activeCompanyId = null,
  transporterName = '',
  ownerCustomerName = '',
  ownerMobile = '',
  ownerGstin = '',
  ownerPan = '',
  ownerDetails = '',
  autoCreateOwner = true,
}) => {
  if (!vehicleDoc) return vehicleDoc;

  const cleanCustId =
    requestedOwnerCustomerId && mongoose.Types.ObjectId.isValid(String(requestedOwnerCustomerId))
      ? String(requestedOwnerCustomerId)
      : '';

  const previousCustomers = await CustomerMaster.find({
    'owned_vehicles.vehicle': vehicleDoc._id,
  })
    .select('_id')
    .lean();
  const prevCustomerIds = new Set(previousCustomers.map((c) => String(c._id)));
  if (vehicleDoc.owner_customer) {
    prevCustomerIds.add(String(vehicleDoc.owner_customer));
  }

  let targetCustomer = null;
  const cleanMobile = String(ownerMobile || '').trim();
  const cleanGstin = String(ownerGstin || '').trim().toUpperCase();
  const cleanPan = String(ownerPan || '').trim().toUpperCase();
  const candidateName = String(ownerCustomerName || transporterName || '').trim();

  if (cleanCustId) {
    targetCustomer = await CustomerMaster.findById(cleanCustId);
    if (targetCustomer) {
      let enriched = false;
      if (cleanMobile && !targetCustomer.phone && !targetCustomer.contact_no) {
        targetCustomer.phone = cleanMobile;
        targetCustomer.contact_no = cleanMobile;
        enriched = true;
      }
      if (cleanGstin && !targetCustomer.gstin) {
        targetCustomer.gstin = cleanGstin;
        enriched = true;
      }
      if (cleanPan && !targetCustomer.pan_no) {
        targetCustomer.pan_no = cleanPan;
        enriched = true;
      }
      if (enriched) await targetCustomer.save();
    }
  } else {
    const isExternalFleet =
      String(vehicleDoc.type || '').toLowerCase() !== 'own' || !vehicleDoc.owner_company;

    if (autoCreateOwner !== false && isExternalFleet && candidateName.length >= 2) {
      let resolvedCompanyId =
        activeCompanyId && mongoose.Types.ObjectId.isValid(String(activeCompanyId))
          ? String(activeCompanyId)
          : vehicleDoc.owner_company && mongoose.Types.ObjectId.isValid(String(vehicleDoc.owner_company))
          ? String(vehicleDoc.owner_company)
          : null;

      if (!resolvedCompanyId) {
        const defaultComp = await Company.findOne({ isActive: true })
          .sort({ isDefault: -1, createdAt: 1 })
          .select('_id')
          .lean();
        resolvedCompanyId = defaultComp?._id ? String(defaultComp._id) : null;
      }

      if (resolvedCompanyId) {
        const matchOr = [{ company: resolvedCompanyId, name: new RegExp(`^${escapeRegex(candidateName)}$`, 'i') }];
        if (cleanGstin.length === 15) {
          matchOr.push({ company: resolvedCompanyId, gstin: cleanGstin });
        }
        targetCustomer = await CustomerMaster.findOne({ $or: matchOr });

        if (!targetCustomer) {
          targetCustomer = await CustomerMaster.create({
            company: resolvedCompanyId,
            name: candidateName,
            contact_person: candidateName,
            phone: cleanMobile,
            contact_no: cleanMobile,
            gstin: cleanGstin,
            pan_no: cleanPan,
            remarks: String(ownerDetails || '').trim()
              ? `Vehicle Owner / Transporter: ${String(ownerDetails).trim()}`
              : 'Auto-created from Vehicle Master',
            party_category: 'VEHICLE_OWNER',
            owned_vehicles: [
              {
                vehicle: vehicleDoc._id,
                vehicle_number: vehicleDoc.vehicle_number || '',
                truck_size: vehicleDoc.truck_size || '',
                type: vehicleDoc.type || 'Market',
              },
            ],
          });
        }
      }
    }
  }

  if (targetCustomer) {
    const effectiveTransporter =
      String(transporterName || '').trim() || targetCustomer.name || '';
    await VehicleMaster.findByIdAndUpdate(vehicleDoc._id, {
      $set: {
        owner_customer: targetCustomer._id,
        owner_customer_name: targetCustomer.name || '',
        owner_customer_mobile:
          targetCustomer.phone || targetCustomer.contact_no || cleanMobile || '',
        owner_customer_gstin: targetCustomer.gstin || cleanGstin || '',
        owner_customer_pan: targetCustomer.pan_no || cleanPan || '',
        transporter_name: effectiveTransporter,
      },
    });
  } else {
    await VehicleMaster.findByIdAndUpdate(vehicleDoc._id, {
      $set: {
        owner_customer: null,
        owner_customer_name: '',
        owner_customer_mobile: '',
        owner_customer_gstin: '',
        owner_customer_pan: '',
      },
    });
  }

  for (const prevId of prevCustomerIds) {
    if (!targetCustomer || prevId !== String(targetCustomer._id)) {
      await rebuildCustomerOwnedVehicles(prevId);
    }
  }
  if (targetCustomer) {
    await rebuildCustomerOwnedVehicles(targetCustomer._id);
  }

  return await VehicleMaster.findById(vehicleDoc._id)
    .populate('assigned_driver', VEHICLE_POPULATE_DRIVER)
    .populate('owner_company', 'name code type gstin state phone address')
    .populate('owner_customer', VEHICLE_POPULATE_CUSTOMER);
};

/**
 * Symmetrically synchronize CustomerMaster -> VehicleMaster (Owned Vehicles + Owner metadata propagation).
 */
export const syncFromCustomerOwnerSave = async (customerDoc, requestedVehicleIds = null) => {
  if (!customerDoc?._id) return customerDoc;

  const affectedOtherCustomerIds = new Set();

  if (Array.isArray(requestedVehicleIds)) {
    const cleanIds = Array.from(
      new Set(
        requestedVehicleIds
          .map((id) => String(id || '').trim())
          .filter((id) => mongoose.Types.ObjectId.isValid(id))
      )
    );

    // Unlink any vehicle previously owned by this customer that was unchecked
    await VehicleMaster.updateMany(
      {
        owner_customer: customerDoc._id,
        _id: { $nin: cleanIds },
      },
      {
        $set: {
          owner_customer: null,
          owner_customer_name: '',
          owner_customer_mobile: '',
          owner_customer_gstin: '',
          owner_customer_pan: '',
        },
      }
    );

    if (cleanIds.length > 0) {
      const targetVehicles = await VehicleMaster.find({ _id: { $in: cleanIds } })
        .select('_id owner_customer type transporter_name')
        .lean();

      for (const tv of targetVehicles) {
        if (tv.owner_customer && String(tv.owner_customer) !== String(customerDoc._id)) {
          affectedOtherCustomerIds.add(String(tv.owner_customer));
        }
      }

      await VehicleMaster.updateMany(
        { _id: { $in: cleanIds } },
        {
          $set: {
            owner_customer: customerDoc._id,
            owner_customer_name: customerDoc.name || '',
            owner_customer_mobile: customerDoc.phone || customerDoc.contact_no || '',
            owner_customer_gstin: customerDoc.gstin || '',
            owner_customer_pan: customerDoc.pan_no || '',
            transporter_name: customerDoc.name || '',
          },
        }
      );
    }
  }

  // Propagate Customer profile edits (Name, Phone, GSTIN, PAN) simultaneously to all owned Vehicles
  await VehicleMaster.updateMany(
    { owner_customer: customerDoc._id },
    {
      $set: {
        owner_customer_name: customerDoc.name || '',
        owner_customer_mobile: customerDoc.phone || customerDoc.contact_no || '',
        owner_customer_gstin: customerDoc.gstin || '',
        owner_customer_pan: customerDoc.pan_no || '',
        transporter_name: customerDoc.name || '',
      },
    }
  );

  for (const otherId of affectedOtherCustomerIds) {
    await rebuildCustomerOwnedVehicles(otherId);
  }

  return await rebuildCustomerOwnedVehicles(customerDoc._id);
};

/**
 * Evaluate Vehicle, Owner, and Driver KYC completeness for an LR (non-blocking warning computation).
 */
export const evaluateLrKycCompliance = async (lrPayload = {}) => {
  const missing = [];
  const plate = String(lrPayload.vehicle_number || '').trim().toUpperCase();

  let vehDoc = null;
  if (lrPayload.vehicle && mongoose.Types.ObjectId.isValid(String(lrPayload.vehicle))) {
    vehDoc = await VehicleMaster.findById(lrPayload.vehicle).lean();
  } else if (plate) {
    vehDoc = await VehicleMaster.findOne({ vehicle_number: plate }).lean();
  }

  const isMarketVehicle = vehDoc
    ? vehDoc.ownership_mode === 'MARKET' || String(vehDoc.type || '').toLowerCase() === 'market'
    : lrPayload.vehicle_ownership_snapshot === 'MARKET' ||
      String(lrPayload.vehicle_type || '').toLowerCase() === 'market' ||
      (!vehDoc && Boolean(lrPayload.transporter_name && !String(lrPayload.transporter_name).toLowerCase().includes('own')));

  if (!vehDoc) {
    missing.push(`Vehicle ${plate || ''} is NOT registered in Vehicle Master`.trim());
    if (!String(lrPayload.transporter_name || '').trim() || String(lrPayload.transporter_name).trim() === 'Goyam Own Fleet') {
      missing.push('Vehicle Owner / Transporter details missing');
    }
  } else {
    if (
      !vehDoc.owner_company &&
      !vehDoc.owner_customer &&
      !String(vehDoc.owner_customer_name || '').trim() &&
      !String(vehDoc.transporter_name || '').trim() &&
      !String(vehDoc.owner_details || '').trim()
    ) {
      missing.push('Vehicle Owner Company / Transporter details missing');
    }

    // Statutory RC Book, Insurance, Fitness, Permit, PUC, Road Tax apply ONLY to Own / Contract Own Company Fleet
    if (!isMarketVehicle) {
      const vDocs = Array.isArray(vehDoc.documents) ? vehDoc.documents : [];
      const hasRcBook = vDocs.some(
        (d) => String(d.doc_type || '').toUpperCase() === 'RC_BOOK' && (d.file_url || d.issue_date)
      );
      if (!hasRcBook) missing.push('RC Book KYC missing');

      const now = new Date();
      const expiryFields = [
        { key: 'insurance_expiry', label: 'Insurance' },
        { key: 'fitness_expiry', label: 'Fitness Certificate' },
        { key: 'permit_expiry', label: 'Permit' },
        { key: 'puc_expiry', label: 'PUC' },
        { key: 'tax_expiry', label: 'Road Tax' },
      ];
      for (const f of expiryFields) {
        if (!vehDoc[f.key]) {
          missing.push(`${f.label} date missing`);
        } else if (new Date(vehDoc[f.key]) < now) {
          missing.push(`${f.label} expired`);
        }
      }
    }
  }

  let drvDoc = null;
  if (lrPayload.driver && mongoose.Types.ObjectId.isValid(String(lrPayload.driver))) {
    drvDoc = await DriverMaster.findById(lrPayload.driver).lean();
  }

  const drvName = String(lrPayload.driver_name || drvDoc?.name || '').trim();
  const drvMobile = String(lrPayload.driver_mobile || drvDoc?.mobile || '').trim();
  const drvDl = String(lrPayload.driver_licence_number || lrPayload.driver_license || drvDoc?.licence_number || '').trim();
  const drvDlExp = lrPayload.driver_licence_expiry || drvDoc?.licence_expiry || null;

  if (!drvName) missing.push('Driver Name missing');
  if (!drvMobile || drvMobile.length < 10) missing.push('Driver Mobile missing');

  // Strict DL & Aadhaar/PAN/Bank KYC apply to Own / Contract Own Fleet Drivers; Market trucks only need basic Owner + Driver Contact
  if (!isMarketVehicle) {
    if (!drvDl) missing.push('Driver Licence (DL) missing');
    if (!drvDlExp) {
      missing.push('Driver Licence Expiry missing');
    } else if (new Date(drvDlExp) < new Date()) {
      missing.push('Driver Licence expired');
    }

    if (drvDoc) {
      if (!String(drvDoc.aadhaar_number || '').trim()) missing.push('Driver Aadhaar missing');
      if (!String(drvDoc.pan_number || '').trim()) missing.push('Driver PAN missing');
      if (!String(drvDoc.bank_account_no || '').trim()) missing.push('Driver Bank details missing');
    }
  }

  return {
    vehicleId: vehDoc?._id || lrPayload.vehicle || null,
    kyc_incomplete: missing.length > 0,
    kyc_missing_items: missing,
  };
};
