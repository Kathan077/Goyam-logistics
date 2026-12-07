import mongoose from 'mongoose';
import { OfficeMaster } from '../models/OfficeMaster.model.js';
import { LocationMaster } from '../models/LocationMaster.model.js';
import { FuelPumpMaster } from '../models/FuelPumpMaster.model.js';
import { OfficeCashTransaction } from '../models/OfficeCashTransaction.model.js';
import { YardPDTransaction } from '../models/YardPDTransaction.model.js';

const toOid = (val) => {
  if (!val) return null;
  const s = typeof val === 'object' ? val._id || val.id : val;
  return s && mongoose.Types.ObjectId.isValid(String(s)) ? new mongoose.Types.ObjectId(String(s)) : null;
};

/**
 * Recompute persisted pd_current_balance for a Yard Location.
 */
export const recomputeYardPDBalance = async (locationId) => {
  const locOid = toOid(locationId);
  if (!locOid) return 0;
  const loc = await LocationMaster.findById(locOid).select('pd_opening_balance').lean();
  if (!loc) return 0;

  const agg = await YardPDTransaction.aggregate([
    { $match: { location: locOid } },
    {
      $group: {
        _id: '$txn_type',
        total: { $sum: '$amount' },
      },
    },
  ]);

  let credits = 0;
  let debits = 0;
  for (const row of agg) {
    if (row._id === 'CREDIT') credits = Number(row.total) || 0;
    if (row._id === 'DEBIT') debits = Number(row.total) || 0;
  }

  const currentBalance = Math.round(((Number(loc.pd_opening_balance) || 0) + credits - debits) * 100) / 100;
  await LocationMaster.findByIdAndUpdate(locOid, {
    $set: { pd_current_balance: currentBalance },
  });
  return currentBalance;
};

/**
 * Record an Admin Deposit / Top-Up into a Yard PD Account.
 */
export const recordYardPDTopUp = async ({ locationId, amount, txnDate, paymentRef, remarks, user }) => {
  const loc = await LocationMaster.findById(locationId);
  if (!loc) throw new Error('Yard location not found.');

  const numAmt = Number(amount) || 0;
  if (numAmt <= 0) throw new Error('Deposit amount must be greater than 0.');

  if (!loc.has_pd_account) {
    loc.has_pd_account = true;
    await loc.save();
  }

  const txn = await YardPDTransaction.create({
    location: loc._id,
    yard_name: loc.name,
    txn_type: 'CREDIT',
    amount: numAmt,
    txn_date: txnDate ? new Date(txnDate) : new Date(),
    payment_ref: String(paymentRef || '').trim(),
    remarks: String(remarks || 'Yard PD Top-Up Deposit').trim(),
    created_by: user?._id || null,
    created_by_name: user?.name || '',
  });

  const balance = await recomputeYardPDBalance(loc._id);
  return { txn, current_balance: balance };
};

/**
 * Record an Admin Petty Cash Top-Up for an Office (e.g. Sanand Office, Khodiyar Office).
 */
export const recordOfficeCashTopUp = async ({ officeId, amount, txnDate, companyId, companyName, paymentRef, remarks, user }) => {
  const office = await OfficeMaster.findById(officeId);
  if (!office) throw new Error('Office not found.');

  const numAmt = Number(amount) || 0;
  if (numAmt <= 0) throw new Error('Cash top-up amount must be greater than 0.');

  const txn = await OfficeCashTransaction.create({
    office: office._id,
    office_name: office.name,
    txn_type: 'CREDIT',
    amount: numAmt,
    txn_date: txnDate ? new Date(txnDate) : new Date(),
    company: toOid(companyId),
    company_name: String(companyName || '').trim(),
    source_type: 'ADMIN_TOPUP',
    expense_head: 'Admin Cash Issue / Top-Up',
    payment_ref: String(paymentRef || '').trim(),
    remarks: String(remarks || `Cash issued to ${office.name}`).trim(),
    created_by: user?._id || null,
    created_by_name: user?.name || '',
  });

  return txn;
};

/**
 * Resolve Office doc from explicit ID, name, Pump mapping, or User's default office.
 */
const resolveOfficeDetails = async ({ officeId, officeName, fuelPumpId, fallbackUser }) => {
  let oid = toOid(officeId);
  let oname = String(officeName || '').trim();

  if (!oid && fuelPumpId && toOid(fuelPumpId)) {
    const pump = await FuelPumpMaster.findById(toOid(fuelPumpId)).select('office office_name').lean();
    if (pump?.office) {
      oid = pump.office;
      oname = pump.office_name || oname;
    }
  }

  if (!oid && fallbackUser?.default_office) {
    oid = toOid(fallbackUser.default_office);
    oname = fallbackUser.default_office_name || fallbackUser.default_office?.name || oname;
  }

  if (oid && !oname) {
    const off = await OfficeMaster.findById(oid).select('name').lean();
    oname = off?.name || '';
  } else if (!oid && oname) {
    const esc = oname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const off = await OfficeMaster.findOne({ name: new RegExp(`^${esc}$`, 'i') }).select('_id name').lean();
    if (off) {
      oid = off._id;
      oname = off.name;
    }
  }

  return { oid, oname };
};

/**
 * Idempotently synchronize all Cash-paid Office debits and PD-Account Yard debits for a given LR.
 * Safe to invoke on Create, Update, and Cancel (Cancelled LRs release all prior debits).
 */
export const syncLRFinancialLedgers = async (lrDoc, actorUser = null) => {
  if (!lrDoc?._id) return;

  const lrId = lrDoc._id;
  const isCancelled = String(lrDoc.status || '').toLowerCase() === 'cancelled';

  // Fetch existing Yard PD locations impacted before clearing so all affected yards recompute cleanly
  const priorPdTxns = await YardPDTransaction.find({ lr: lrId, txn_type: 'DEBIT' }).select('location').lean();
  const impactedYardIds = new Set(priorPdTxns.map((t) => String(t.location)));

  // Remove old auto-synced DEBIT entries for this LR before rebuilding
  await Promise.all([
    OfficeCashTransaction.deleteMany({ lr: lrId, txn_type: 'DEBIT' }),
    YardPDTransaction.deleteMany({ lr: lrId, txn_type: 'DEBIT' }),
  ]);

  if (isCancelled) {
    for (const yid of impactedYardIds) {
      await recomputeYardPDBalance(yid);
    }
    return;
  }

  const companyOid = toOid(lrDoc.company);
  const companyName =
    (typeof lrDoc.company === 'object' && lrDoc.company?.name) || lrDoc.company_account || '';
  const txnDate = lrDoc.lr_date || lrDoc.loading_date || lrDoc.createdAt || new Date();

  const defaultOff = await resolveOfficeDetails({
    officeId: lrDoc.dispatch_office,
    officeName: lrDoc.dispatch_office_name,
    fallbackUser: actorUser,
  });

  const cashDocs = [];
  const pdDocs = [];

  // Helper: resolve Yard by ObjectId or exact case-insensitive name
  const yardCache = new Map();
  const resolveYard = async (yardId, yardName) => {
    const key = `${yardId || ''}|${String(yardName || '').trim().toLowerCase()}`;
    if (yardCache.has(key)) return yardCache.get(key);
    let doc = null;
    if (toOid(yardId)) {
      doc = await LocationMaster.findById(toOid(yardId)).select('_id name').lean();
    } else if (yardName && String(yardName).trim()) {
      const esc = String(yardName).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      doc = await LocationMaster.findOne({ name: new RegExp(`^${esc}$`, 'i') }).select('_id name').lean();
    }
    yardCache.set(key, doc);
    return doc;
  };

  // 1. Driver Advance (Cash paid by Company)
  const advAmt = Number(lrDoc.driver_advance || lrDoc.kick_off_money) || 0;
  const advPaidBy = lrDoc.expense_paid_by?.driver_advance || 'Company';
  const advMode = lrDoc.expense_payment_modes?.driver_advance || 'Cash';
  if (advAmt > 0 && advPaidBy === 'Company' && advMode === 'Cash') {
    const advOff = await resolveOfficeDetails({
      officeId: lrDoc.expense_offices?.driver_advance || defaultOff.oid,
      officeName: defaultOff.oname,
      fallbackUser: actorUser,
    });
    if (advOff.oid) {
      cashDocs.push({
        office: advOff.oid,
        office_name: advOff.oname,
        txn_type: 'DEBIT',
        amount: advAmt,
        txn_date: txnDate,
        company: companyOid,
        company_name: companyName,
        source_type: 'LR_ADVANCE',
        lr: lrId,
        lr_no: lrDoc.lr_no || '',
        lr_component_key: 'driver_advance',
        expense_head: 'Driver Advance',
        vehicle_number: lrDoc.vehicle_number || '',
        remarks: `LR #${lrDoc.lr_no} Driver Advance`,
        created_by: actorUser?._id || lrDoc.updated_by || lrDoc.created_by || null,
        created_by_name: actorUser?.name || '',
      });
    }
  }

  // 2. Fuel Entries (only entries whose payment_mode === 'Cash' debit office cashbook; Pump Credit Bills stay on Fuel Pump Statement)
  if (Array.isArray(lrDoc.fuel_entries)) {
    for (let i = 0; i < lrDoc.fuel_entries.length; i += 1) {
      const fe = lrDoc.fuel_entries[i];
      const fAmt = Number(fe.amount) || 0;
      const paidBy = fe.paid_by || 'Company';
      const pMode = fe.payment_mode || 'Pump Credit Bill';
      if (fAmt > 0 && paidBy === 'Company' && pMode === 'Cash') {
        const fOff = await resolveOfficeDetails({
          officeId: fe.paid_office || defaultOff.oid,
          officeName: fe.paid_office_name || defaultOff.oname,
          fuelPumpId: fe.fuel_pump,
          fallbackUser: actorUser,
        });
        if (fOff.oid) {
          cashDocs.push({
            office: fOff.oid,
            office_name: fOff.oname,
            txn_type: 'DEBIT',
            amount: fAmt,
            txn_date: fe.fuel_date || txnDate,
            company: companyOid,
            company_name: companyName,
            source_type: 'LR_DIESEL',
            lr: lrId,
            lr_no: lrDoc.lr_no || '',
            lr_component_key: `fuel_entry_${i}`,
            expense_head: 'Diesel / Pump Cash Slip',
            vehicle_number: lrDoc.vehicle_number || '',
            fuel_pump_name: fe.pump_name || '',
            remarks: `Slip ${fe.diesel_slip_no || '—'} @ ${fe.pump_name || 'Pump'}`,
            created_by: actorUser?._id || lrDoc.updated_by || lrDoc.created_by || null,
            created_by_name: actorUser?.name || '',
          });
        }
      }
    }
  }

  // 3. Fixed Incidental Charges (Detention, L/U, Handling, Washing, Weighment, Repair, KB, Extra)
  const fixedChargeSpecs = [
    ['detention_charge', 'Detention Charge'],
    ['extra_charge', 'Extra Charge'],
    ['loading_charge', 'Loading / Unloading Charge'],
    ['handling_charge', 'Handling Charge'],
    ['washing_charge', 'Washing Charge'],
    ['weighment_charge', 'Weighment Charge'],
    ['repair_charge', 'Repair Charge'],
    ['kb_amount', 'KB Amount'],
  ];

  for (const [key, label] of fixedChargeSpecs) {
    const amt = Number(lrDoc[key]) || 0;
    if (amt <= 0) continue;
    const paidBy = lrDoc.expense_paid_by?.[key] || 'Company';
    if (paidBy !== 'Company') continue;

    const pMode = lrDoc.expense_payment_modes?.[key] || 'Cash';
    const explicitYardName = key === 'loading_charge' ? lrDoc.loading_unloading_location : (lrDoc.expense_yards?.[key] || '');

    if (pMode === 'Cash') {
      const chOff = await resolveOfficeDetails({
        officeId: lrDoc.expense_offices?.[key] || defaultOff.oid,
        officeName: defaultOff.oname,
        fallbackUser: actorUser,
      });
      if (chOff.oid) {
        cashDocs.push({
          office: chOff.oid,
          office_name: chOff.oname,
          txn_type: 'DEBIT',
          amount: amt,
          txn_date: txnDate,
          company: companyOid,
          company_name: companyName,
          source_type: 'LR_CHARGE',
          lr: lrId,
          lr_no: lrDoc.lr_no || '',
          lr_component_key: key,
          expense_head: label,
          vehicle_number: lrDoc.vehicle_number || '',
          yard_name: explicitYardName || '',
          remarks: `LR #${lrDoc.lr_no} ${label}`,
          created_by: actorUser?._id || lrDoc.updated_by || lrDoc.created_by || null,
          created_by_name: actorUser?.name || '',
        });
      }
    } else if (pMode === 'PD Account') {
      const yardDoc = await resolveYard(lrDoc.expense_yard_ids?.[key], explicitYardName);
      if (yardDoc?._id) {
        impactedYardIds.add(String(yardDoc._id));
        pdDocs.push({
          location: yardDoc._id,
          yard_name: yardDoc.name,
          txn_type: 'DEBIT',
          amount: amt,
          txn_date: txnDate,
          company: companyOid,
          company_name: companyName,
          lr: lrId,
          lr_no: lrDoc.lr_no || '',
          lr_component_key: key,
          charge_label: label,
          vehicle_number: lrDoc.vehicle_number || '',
          remarks: `LR #${lrDoc.lr_no} ${label}`,
          created_by: actorUser?._id || lrDoc.updated_by || lrDoc.created_by || null,
          created_by_name: actorUser?.name || '',
        });
      }
    }
  }

  // 4. Dynamic Itemized / Other Charges Table (charges_breakdown[])
  if (Array.isArray(lrDoc.charges_breakdown)) {
    for (let i = 0; i < lrDoc.charges_breakdown.length; i += 1) {
      const row = lrDoc.charges_breakdown[i];
      const rowAmt = Number(row.amount ?? row.bill_amt) || 0;
      const paidBy = row.paid_by || 'Company';
      if (rowAmt <= 0 || paidBy !== 'Company') continue;

      const pMode = row.payment_mode || 'Cash';
      const label = row.charge_type || row.category || 'Additional Charge';

      if (pMode === 'Cash') {
        const chOff = await resolveOfficeDetails({
          officeId: row.paid_office || defaultOff.oid,
          officeName: row.paid_office_name || defaultOff.oname,
          fallbackUser: actorUser,
        });
        if (chOff.oid) {
          cashDocs.push({
            office: chOff.oid,
            office_name: chOff.oname,
            txn_type: 'DEBIT',
            amount: rowAmt,
            txn_date: txnDate,
            company: companyOid,
            company_name: companyName,
            source_type: 'LR_CHARGE',
            lr: lrId,
            lr_no: lrDoc.lr_no || '',
            lr_component_key: `charge_row_${i}`,
            expense_head: label,
            vehicle_number: lrDoc.vehicle_number || '',
            yard_name: row.yard_name || '',
            remarks: row.remarks || `LR #${lrDoc.lr_no} ${label}`,
            created_by: actorUser?._id || lrDoc.updated_by || lrDoc.created_by || null,
            created_by_name: actorUser?.name || '',
          });
        }
      } else if (pMode === 'PD Account') {
        const yardDoc = await resolveYard(row.yard_id, row.yard_name);
        if (yardDoc?._id) {
          impactedYardIds.add(String(yardDoc._id));
          pdDocs.push({
            location: yardDoc._id,
            yard_name: yardDoc.name,
            txn_type: 'DEBIT',
            amount: rowAmt,
            txn_date: txnDate,
            company: companyOid,
            company_name: companyName,
            lr: lrId,
            lr_no: lrDoc.lr_no || '',
            lr_component_key: `charge_row_${i}`,
            charge_label: label,
            vehicle_number: lrDoc.vehicle_number || '',
            remarks: row.remarks || `LR #${lrDoc.lr_no} ${label}`,
            created_by: actorUser?._id || lrDoc.updated_by || lrDoc.created_by || null,
            created_by_name: actorUser?.name || '',
          });
        }
      }
    }
  }

  if (cashDocs.length > 0) await OfficeCashTransaction.insertMany(cashDocs);
  if (pdDocs.length > 0) await YardPDTransaction.insertMany(pdDocs);

  for (const yid of impactedYardIds) {
    await recomputeYardPDBalance(yid);
  }
};

export default {
  recomputeYardPDBalance,
  recordYardPDTopUp,
  recordOfficeCashTopUp,
  syncLRFinancialLedgers,
};

