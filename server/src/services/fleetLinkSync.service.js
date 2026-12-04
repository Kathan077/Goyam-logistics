import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { VehicleMaster } from '../models/VehicleMaster.model.js';
import { DriverMaster } from '../models/DriverMaster.model.js';
import { Company } from '../models/Company.model.js';
import { normalizeYearDocsArray, parseOptionalDate } from '../models/sharedDocSchema.js';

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
 * Symmetrically synchronize Vehicle <-> Driver assignment when triggered from Vehicle create/update.
 */
export const syncFromVehicleSave = async (vehicleDoc, requestedDriverId) => {
  if (!vehicleDoc) return vehicleDoc;

  const cleanDriverId =
    requestedDriverId && mongoose.Types.ObjectId.isValid(String(requestedDriverId))
      ? String(requestedDriverId)
      : '';

  if (!cleanDriverId) {
    await VehicleMaster.findByIdAndUpdate(vehicleDoc._id, {
      $set: {
        assigned_driver: null,
        assigned_driver_name: '',
        assigned_driver_mobile: '',
      },
    });
    await DriverMaster.updateMany(
      { assigned_vehicle_id: vehicleDoc._id },
      { $set: { assigned_vehicle_id: null, assigned_vehicle: '' } }
    );
    return await VehicleMaster.findById(vehicleDoc._id)
      .populate('assigned_driver', 'name mobile licence_number licence_expiry status')
      .populate('owner_company', 'name code type gstin state phone address');
  }

  const targetDriver = await DriverMaster.findById(cleanDriverId);
  if (!targetDriver) {
    return await VehicleMaster.findById(vehicleDoc._id)
      .populate('assigned_driver', 'name mobile licence_number licence_expiry status')
      .populate('owner_company', 'name code type gstin state phone address');
  }

  // 1. Unlink any other drivers previously assigned to this vehicle
  await DriverMaster.updateMany(
    { _id: { $ne: targetDriver._id }, assigned_vehicle_id: vehicleDoc._id },
    { $set: { assigned_vehicle_id: null, assigned_vehicle: '' } }
  );

  // 2. Unlink any other vehicle that previously owned this driver
  await VehicleMaster.updateMany(
    { _id: { $ne: vehicleDoc._id }, assigned_driver: targetDriver._id },
    {
      $set: {
        assigned_driver: null,
        assigned_driver_name: '',
        assigned_driver_mobile: '',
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

  return await VehicleMaster.findById(vehicleDoc._id)
    .populate('assigned_driver', 'name mobile licence_number licence_expiry status')
    .populate('owner_company', 'name code type gstin state phone address');
};

/**
 * Symmetrically synchronize Driver <-> Vehicle assignment when triggered from Driver create/update.
 */
export const syncFromDriverSave = async (driverDoc, requestedVehicleId, requestedVehiclePlate) => {
  if (!driverDoc) return driverDoc;

  let targetVehicle = null;
  if (requestedVehicleId && mongoose.Types.ObjectId.isValid(String(requestedVehicleId))) {
    targetVehicle = await VehicleMaster.findById(requestedVehicleId);
  } else if (requestedVehiclePlate && String(requestedVehiclePlate).trim()) {
    targetVehicle = await VehicleMaster.findOne({
      vehicle_number: String(requestedVehiclePlate).trim().toUpperCase(),
    });
  }

  if (!targetVehicle) {
    const fallbackPlate = String(requestedVehiclePlate || '').trim().toUpperCase();
    await DriverMaster.findByIdAndUpdate(driverDoc._id, {
      $set: {
        assigned_vehicle_id: null,
        assigned_vehicle: fallbackPlate,
      },
    });
    await VehicleMaster.updateMany(
      { assigned_driver: driverDoc._id },
      {
        $set: {
          assigned_driver: null,
          assigned_driver_name: '',
          assigned_driver_mobile: '',
        },
      }
    );
    return await DriverMaster.findById(driverDoc._id)
      .populate('assigned_vehicle_id', 'vehicle_number truck_size type owner_company owner_company_name owner_company_code')
      .populate('owner_company', 'name code type gstin state phone address');
  }

  // 1. Unlink any other vehicle previously holding this driver
  await VehicleMaster.updateMany(
    { _id: { $ne: targetVehicle._id }, assigned_driver: driverDoc._id },
    {
      $set: {
        assigned_driver: null,
        assigned_driver_name: '',
        assigned_driver_mobile: '',
      },
    }
  );

  // 2. Unlink any other driver previously linked to targetVehicle
  await DriverMaster.updateMany(
    { _id: { $ne: driverDoc._id }, assigned_vehicle_id: targetVehicle._id },
    { $set: { assigned_vehicle_id: null, assigned_vehicle: '' } }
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

  return await DriverMaster.findById(driverDoc._id)
    .populate('assigned_vehicle_id', 'vehicle_number truck_size type owner_company owner_company_name owner_company_code')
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
  ];

  for (const m of mapping) {
    const dated = vehicleTarget.documents
      .filter((d) => m.match.includes(String(d.doc_type || '').toUpperCase()) && d.expiry_date)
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
    .filter((d) => ['LICENCE', 'DL', 'DRIVING_LICENCE'].includes(String(d.doc_type || '').toUpperCase()) && d.expiry_date)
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
 * Shared upsert helper for year-wise Vehicle & Driver documents.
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
  const docYear = String(body.doc_year || '').trim();
  const docType = String(body.doc_type || body.doc_label || 'OTHER').trim().toUpperCase();
  const docLabel = String(body.doc_label || docType).trim();

  const docs = normalizeYearDocsArray(docRecord.documents || []);
  const matchIdx = docId
    ? docs.findIndex((d) => d.doc_id === docId)
    : docs.findIndex((d) => d.doc_type === docType && d.doc_year === docYear);

  const prev = matchIdx >= 0 ? docs[matchIdx] : {};
  if (file && prev.file_url) {
    removeDiskDocFile(docsDir, prev.file_url);
  }

  const nextEntry = {
    doc_id: docId || prev.doc_id || `DOC-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    doc_year: docYear || prev.doc_year || '',
    doc_type: docType,
    doc_label: docLabel,
    file_url: file ? `${urlPrefix}/${file.filename}` : (body.file_url || prev.file_url || ''),
    file_name: file ? file.originalname : (body.file_name || prev.file_name || ''),
    mime_type: file ? file.mimetype : (prev.mime_type || ''),
    issue_date: body.issue_date !== undefined ? parseOptionalDate(body.issue_date) : (prev.issue_date || null),
    expiry_date: body.expiry_date !== undefined ? parseOptionalDate(body.expiry_date) : (prev.expiry_date || null),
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

