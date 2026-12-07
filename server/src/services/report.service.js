import mongoose from 'mongoose';
import { Booking } from '../models/Booking.model.js';
import { LR } from '../models/LR.model.js';
import { ContainerRegister } from '../models/ContainerRegister.model.js';
import { PurgeLog } from '../models/PurgeLog.model.js';
import { OfficeMaster } from '../models/OfficeMaster.model.js';
import { OfficeCashTransaction } from '../models/OfficeCashTransaction.model.js';
import { FuelPumpMaster } from '../models/FuelPumpMaster.model.js';
import { LocationMaster } from '../models/LocationMaster.model.js';
import { YardPDTransaction } from '../models/YardPDTransaction.model.js';
import { BOOKING_STATUS, LR_STATUS, CONTAINER_SIZES } from '../constants/statuses.js';
import { safeRegex } from '../utils/regexHelper.js';

/**
 * Report 1: Booking Register & Container Volume Report
 * Aggregates bookings by status, customer, and shipping line with size breakdown
 */
export const getBookingRegisterReport = async (filters = {}) => {
  const match = {};
  if (filters.company && mongoose.Types.ObjectId.isValid(filters.company)) {
    match.company = new mongoose.Types.ObjectId(filters.company);
  }

  if (filters.from_date || filters.to_date) {
    match.booking_date = {};
    if (filters.from_date) match.booking_date.$gte = new Date(filters.from_date);
    if (filters.to_date) match.booking_date.$lte = new Date(filters.to_date);
  }

  if (filters.customer && mongoose.Types.ObjectId.isValid(filters.customer)) {
    match.customer = new mongoose.Types.ObjectId(filters.customer);
  }

  if (filters.shipping_line && mongoose.Types.ObjectId.isValid(filters.shipping_line)) {
    match.shipping_line = new mongoose.Types.ObjectId(filters.shipping_line);
  }

  if (filters.status) {
    match.status = filters.status;
  }
  if (filters.financial_year && filters.financial_year !== 'ALL') {
    match.financial_year = filters.financial_year;
  }

  const results = await Booking.aggregate([
    { $match: match },
    {
      $lookup: {
        from: 'customermasters',
        localField: 'customer',
        foreignField: '_id',
        as: 'customerDetails',
      },
    },
    {
      $lookup: {
        from: 'shippinglinemasters',
        localField: 'shipping_line',
        foreignField: '_id',
        as: 'shippingLineDetails',
      },
    },
    {
      $project: {
        booking_no: 1,
        entry_no: 1,
        job_no: 1,
        booking_date: 1,
        status: 1,
        financial_year: 1,
        operation_type: 1,
        commercial_doc_type: 1,
        commercial_doc_no: 1,
        booking_validation_date: 1,
        shipping_line_seal_no: 1,
        e_seal_no: 1,
        port: 1,
        pod: 1,
        container_allocation_status: 1,
        shipping_line_booking_ref_no: 1,
        customerName: { $arrayElemAt: ['$customerDetails.name', 0] },
        shippingLineName: { $arrayElemAt: ['$shippingLineDetails.name', 0] },
        consignor: 1,
        consignee: 1,
        pickup_location: 1,
        loading_location: 1,
        destination: 1,
        cutoff_datetime: 1,
        container_lines: 1,
        totalQuantity: { $sum: '$container_lines.quantity' },
        totalAssigned: { $sum: '$container_lines.assigned_quantity' },
      },
    },
    { $sort: { booking_date: -1 } },
  ]);

  return results;
};

/**
 * Report 2: LR Movement & Daily Register Report
 * Lists trip dispatches with container, driver, vehicle, and route details
 */
export const getLRRegisterReport = async (filters = {}) => {
  const match = {};
  if (filters.company && mongoose.Types.ObjectId.isValid(filters.company)) {
    match.company = new mongoose.Types.ObjectId(filters.company);
  }

  if (filters.from_date || filters.to_date) {
    match.lr_date = {};
    if (filters.from_date) match.lr_date.$gte = new Date(filters.from_date);
    if (filters.to_date) match.lr_date.$lte = new Date(filters.to_date);
  }

  if (filters.status) match.status = filters.status;
  if (filters.lr_category && filters.lr_category !== 'ALL') match.lr_category = filters.lr_category;
  if (filters.container_category && filters.container_category !== 'ALL') {
    match.$or = [
      { container_category: filters.container_category },
      { 'containers.container_category': filters.container_category },
    ];
  }
  if (filters.financial_year && filters.financial_year !== 'ALL') {
    match.financial_year = filters.financial_year;
  }
  if (filters.operation_type && filters.operation_type !== 'ALL') {
    match.operation_type = filters.operation_type;
  }
  if (filters.vehicle_type) match.vehicle_type = filters.vehicle_type;
  if (filters.vehicle_number) match.vehicle_number = safeRegex(filters.vehicle_number);

  const results = await LR.find(match)
    .populate('customer', 'name code')
    .populate('shipping_line', 'name code')
    .sort({ lr_date: -1 })
    .lean();

  return results;
};

/**
 * Report 3: Vehicle Utilization & Trip Count Report
 * Trips completed, total distance covered, freight billed, expenses, and net profit per vehicle
 */
export const getVehicleUtilizationReport = async (filters = {}) => {
  const match = { status: { $ne: LR_STATUS.CANCELLED } };
  if (filters.company && mongoose.Types.ObjectId.isValid(filters.company)) {
    match.company = new mongoose.Types.ObjectId(filters.company);
  }

  if (filters.from_date || filters.to_date) {
    match.lr_date = {};
    if (filters.from_date) match.lr_date.$gte = new Date(filters.from_date);
    if (filters.to_date) match.lr_date.$lte = new Date(filters.to_date);
  }

  if (filters.vehicle_type) match.vehicle_type = filters.vehicle_type;

  const results = await LR.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$vehicle_number',
        vehicle_type: { $first: '$vehicle_type' },
        truck_size: { $first: '$truck_size' },
        transporter_name: { $first: '$transporter_name' },
        tripCount: { $sum: 1 },
        totalDistanceKm: { $sum: '$total_distance_km' },
        totalFreight: { $sum: '$freight_amount' },
        totalExpenses: { $sum: '$total_expense' },
        netProfit: { $sum: '$profit' },
      },
    },
    { $sort: { tripCount: -1 } },
  ]);

  return results;
};

/**
 * Report 4: Driver Performance & Trip Summary Report
 * Total trips, total distance, advances received, and delivery performance per driver
 */
export const getDriverPerformanceReport = async (filters = {}) => {
  const match = { status: { $ne: LR_STATUS.CANCELLED } };
  if (filters.company && mongoose.Types.ObjectId.isValid(filters.company)) {
    match.company = new mongoose.Types.ObjectId(filters.company);
  }

  if (filters.from_date || filters.to_date) {
    match.lr_date = {};
    if (filters.from_date) match.lr_date.$gte = new Date(filters.from_date);
    if (filters.to_date) match.lr_date.$lte = new Date(filters.to_date);
  }

  const results = await LR.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$driver_name',
        driver_mobile: { $first: '$driver_mobile' },
        driver_licence_number: { $first: '$driver_licence_number' },
        tripCount: { $sum: 1 },
        totalDistanceKm: { $sum: '$total_distance_km' },
        totalAdvances: { $sum: '$kick_off_money' },
        deliveredCount: {
          $sum: { $cond: [{ $in: ['$status', [LR_STATUS.DELIVERED, LR_STATUS.CLOSED]] }, 1, 0] },
        },
      },
    },
    {
      $project: {
        driverName: '$_id',
        driver_mobile: 1,
        driver_licence_number: 1,
        tripCount: 1,
        totalDistanceKm: 1,
        totalAdvances: 1,
        deliveredCount: 1,
        completionRate: {
          $cond: [
            { $eq: ['$tripCount', 0] },
            100,
            { $multiply: [{ $divide: ['$deliveredCount', '$tripCount'] }, 100] },
          ],
        },
      },
    },
    { $sort: { tripCount: -1 } },
  ]);

  return results;
};

/**
 * Report 5: Customer-wise Revenue & Volume Report
 * Total bookings, container movements, total freight revenue, and profit per customer
 */
export const getCustomerRevenueReport = async (filters = {}) => {
  const match = { status: { $ne: LR_STATUS.CANCELLED } };
  if (filters.company && mongoose.Types.ObjectId.isValid(filters.company)) {
    match.company = new mongoose.Types.ObjectId(filters.company);
  }

  if (filters.from_date || filters.to_date) {
    match.lr_date = {};
    if (filters.from_date) match.lr_date.$gte = new Date(filters.from_date);
    if (filters.to_date) match.lr_date.$lte = new Date(filters.to_date);
  }

  const results = await LR.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$customer',
        customerName: { $first: '$customer_name' },
        totalLRs: { $sum: 1 },
        totalFreight: { $sum: '$freight_amount' },
        totalExpenses: { $sum: '$total_expense' },
        netProfit: { $sum: '$profit' },
        containerCount: { $sum: { $size: '$containers' } },
      },
    },
    {
      $project: {
        customerId: '$_id',
        customerName: 1,
        totalLRs: 1,
        containerCount: 1,
        totalFreight: 1,
        totalExpenses: 1,
        netProfit: 1,
        profitMargin: {
          $cond: [
            { $eq: ['$totalFreight', 0] },
            0,
            { $multiply: [{ $divide: ['$netProfit', '$totalFreight'] }, 100] },
          ],
        },
      },
    },
    { $sort: { totalFreight: -1 } },
  ]);

  return results;
};

/**
 * Report 6: Shipping Line-wise Container Volume Report
 * Breakdown of 20ft and 40ft containers handled per shipping line
 */
export const getShippingLineVolumeReport = async (filters = {}) => {
  const match = { status: { $ne: LR_STATUS.CANCELLED } };
  if (filters.company && mongoose.Types.ObjectId.isValid(filters.company)) {
    match.company = new mongoose.Types.ObjectId(filters.company);
  }

  if (filters.from_date || filters.to_date) {
    match.lr_date = {};
    if (filters.from_date) match.lr_date.$gte = new Date(filters.from_date);
    if (filters.to_date) match.lr_date.$lte = new Date(filters.to_date);
  }

  const results = await LR.aggregate([
    { $match: match },
    { $unwind: '$containers' },
    {
      $group: {
        _id: {
          shipping_line: '$shipping_line',
          shipping_line_name: '$shipping_line_name',
          size: '$containers.container_size',
          category: '$containers.container_category',
          alloc: '$containers.allocation_status',
        },
        count: { $sum: 1 },
      },
    },
    {
      $group: {
        _id: '$_id.shipping_line',
        shippingLineName: { $first: '$_id.shipping_line_name' },
        size20Count: {
          $sum: { $cond: [{ $eq: ['$_id.size', CONTAINER_SIZES.SIZE_20] }, '$count', 0] },
        },
        size40Count: {
          $sum: { $cond: [{ $eq: ['$_id.size', CONTAINER_SIZES.SIZE_40] }, '$count', 0] },
        },
        exEmptyCount: {
          $sum: { $cond: [{ $eq: ['$_id.category', 'EX'] }, '$count', 0] },
        },
        impLoadedCount: {
          $sum: { $cond: [{ $eq: ['$_id.category', 'IMP'] }, '$count', 0] },
        },
        pendingAllocationCount: {
          $sum: { $cond: [{ $eq: ['$_id.alloc', 'Pending'] }, '$count', 0] },
        },
        totalContainers: { $sum: '$count' },
      },
    },
    { $sort: { totalContainers: -1 } },
  ]);

  return results;
};

/**
 * Report 7: Trip Profit & Loss (P&L) Report
 * Detailed breakdown of Freight, Fuel, Toll, Maintenance, Advance, Loading/Unloading, Net Profit & Margin %
 */
export const getTripPnLReport = async (filters = {}) => {
  const match = { status: { $ne: LR_STATUS.CANCELLED } };
  if (filters.company && mongoose.Types.ObjectId.isValid(filters.company)) {
    match.company = new mongoose.Types.ObjectId(filters.company);
  }

  if (filters.from_date || filters.to_date) {
    match.lr_date = {};
    if (filters.from_date) match.lr_date.$gte = new Date(filters.from_date);
    if (filters.to_date) match.lr_date.$lte = new Date(filters.to_date);
  }

  if (filters.vehicle_type) match.vehicle_type = filters.vehicle_type;

  const records = await LR.aggregate([
    { $match: match },
    {
      $project: {
        lr_no: 1,
        lr_date: 1,
        booking_no: 1,
        vehicle_number: 1,
        vehicle_type: 1,
        customer_name: 1,
        from_location: 1,
        to_location: 1,
        freight_amount: 1,
        fuel_expense: 1,
        toll_expense: 1,
        kick_off_money: 1,
        maintenance_expense: 1,
        loading_unloading_expense: 1,
        hire_charge: 1,
        total_expense: 1,
        profit: 1,
        profitPercentage: {
          $cond: [
            { $eq: ['$freight_amount', 0] },
            0,
            { $multiply: [{ $divide: ['$profit', '$freight_amount'] }, 100] },
          ],
        },
        status: 1,
      },
    },
    { $sort: { lr_date: -1 } },
  ]);

  // Aggregate grand totals
  const totals = records.reduce(
    (acc, curr) => {
      acc.totalFreight += curr.freight_amount || 0;
      acc.totalFuel += curr.fuel_expense || 0;
      acc.totalToll += curr.toll_expense || 0;
      acc.totalKickOff += curr.kick_off_money || 0;
      acc.totalMaintenance += curr.maintenance_expense || 0;
      acc.totalLoadingUnloading += curr.loading_unloading_expense || 0;
      acc.totalHire += curr.hire_charge || 0;
      acc.totalExpenses += curr.total_expense || 0;
      acc.netProfit += curr.profit || 0;
      return acc;
    },
    {
      totalFreight: 0,
      totalFuel: 0,
      totalToll: 0,
      totalKickOff: 0,
      totalMaintenance: 0,
      totalLoadingUnloading: 0,
      totalHire: 0,
      totalExpenses: 0,
      netProfit: 0,
    }
  );

  totals.marginPercent = totals.totalFreight > 0 ? (totals.netProfit / totals.totalFreight) * 100 : 0;

  return {
    records,
    totals,
  };
};

/**
 * Report 8: Approaching Cut-Offs & Pending Containers Alert Report
 * Confirmed/In-Progress bookings approaching cut-off within N hours with remaining containers
 */
export const getApproachingCutoffsReport = async (hoursAhead = 48, companyId = undefined) => {
  const now = new Date();
  const futureThreshold = new Date(now.getTime() + hoursAhead * 60 * 60 * 1000);

  const bookings = await Booking.find({
    ...(companyId && mongoose.Types.ObjectId.isValid(companyId) ? { company: new mongoose.Types.ObjectId(companyId) } : {}),
    status: { $in: [BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.IN_PROGRESS] },
    cutoff_datetime: { $gte: now, $lte: futureThreshold },
  })
    .populate('customer', 'name phone contact_person')
    .populate('shipping_line', 'name')
    .sort({ cutoff_datetime: 1 })
    .lean();

  return bookings.map((b) => {
    let pendingCount = 0;
    let totalCount = 0;
    if (Array.isArray(b.container_lines)) {
      for (const line of b.container_lines) {
        totalCount += line.quantity || 0;
        pendingCount += Math.max(0, (line.quantity || 0) - (line.assigned_quantity || 0));
      }
    }

    const hoursRemaining = Math.max(
      0,
      Math.round((new Date(b.cutoff_datetime).getTime() - now.getTime()) / (1000 * 60 * 60))
    );

    return {
      _id: b._id,
      booking_no: b.booking_no,
      customer_name: b.customer?.name,
      shipping_line_name: b.shipping_line?.name,
      shipping_line_booking_ref_no: b.shipping_line_booking_ref_no,
      cutoff_datetime: b.cutoff_datetime,
      hoursRemaining,
      destination: b.destination,
      totalContainers: totalCount,
      pendingContainers: pendingCount,
      status: b.status,
    };
  });
};

/**
 * Report 9: Pending Proof of Delivery (POD) Report
 * Delivered trips awaiting POD upload, tracking aging days
 */
export const getPendingPODReport = async (companyId = undefined) => {
  const lrs = await LR.find({
    ...(companyId && mongoose.Types.ObjectId.isValid(companyId) ? { company: new mongoose.Types.ObjectId(companyId) } : {}),
    status: { $in: [LR_STATUS.DELIVERED, LR_STATUS.CLOSED] },
    $or: [{ pod_url: null }, { pod_url: '' }],
  })
    .populate('customer', 'name')
    .sort({ delivery_date: 1 })
    .lean();

  const now = new Date();
  return lrs.map((lr) => {
    const deliveryTime = lr.delivery_date ? new Date(lr.delivery_date).getTime() : new Date(lr.updatedAt).getTime();
    const daysElapsed = Math.floor((now.getTime() - deliveryTime) / (1000 * 60 * 60 * 24));

    return {
      _id: lr._id,
      lr_no: lr.lr_no,
      booking_no: lr.booking_no,
      customer_name: lr.customer_name,
      vehicle_number: lr.vehicle_number,
      driver_name: lr.driver_name,
      delivery_date: lr.delivery_date,
      daysElapsed,
      status: lr.status,
    };
  });
};

/**
 * Report 10: Container Retention Register & Purge Log Report
 * Active containers currently held under retention, days until removal, and historical purge logs
 */
export const getContainerRetentionReport = async (company = null) => {
  const [rawContainers, recentPurges] = await Promise.all([
    ContainerRegister.find()
      .populate('lr', 'status vehicle_number company')
      .populate('booking', 'company')
      .sort({ removal_date: 1 })
      .lean(),
    PurgeLog.find().sort({ run_date: -1 }).limit(10).lean(),
  ]);

  const activeContainers =
    company && mongoose.Types.ObjectId.isValid(company)
      ? rawContainers.filter(
          (c) =>
            String(c.lr?.company || '') === String(company) ||
            String(c.booking?.company || '') === String(company)
        )
      : rawContainers;

  const now = new Date();
  const enhancedContainers = activeContainers.map((c) => {
    const removalTime = new Date(c.removal_date).getTime();
    const daysRemaining = Math.ceil((removalTime - now.getTime()) / (1000 * 60 * 60 * 24));

    return {
      _id: c._id,
      container_no: c.container_no,
      lr_no: c.lr_no,
      booking_no: c.booking_no,
      effective_date: c.effective_date,
      removal_date: c.removal_date,
      retention_days: c.retention_days,
      daysRemaining: Math.max(0, daysRemaining),
      isOverridden: c.is_overridden,
      tripStatus: c.lr?.status || 'Unknown',
    };
  });

  return {
    activeContainers: enhancedContainers,
    recentPurges,
  };
};

/**
 * Report 11: Multi-Office Petty Cashbook Report (Sanand / Khodiyar across all 3 companies)
 */
export const getOfficeCashbookReport = async (filters = {}) => {
  const officeFilter = { isActive: true };
  if (filters.officeId && mongoose.Types.ObjectId.isValid(filters.officeId)) {
    officeFilter._id = new mongoose.Types.ObjectId(filters.officeId);
  }
  const offices = await OfficeMaster.find(officeFilter).sort({ name: 1 }).lean();

  const txnMatch = {};
  if (filters.officeId && mongoose.Types.ObjectId.isValid(filters.officeId)) {
    txnMatch.office = new mongoose.Types.ObjectId(filters.officeId);
  }
  if (filters.company && mongoose.Types.ObjectId.isValid(filters.company)) {
    txnMatch.company = new mongoose.Types.ObjectId(filters.company);
  }
  if (filters.from_date || filters.to_date) {
    txnMatch.txn_date = {};
    if (filters.from_date) txnMatch.txn_date.$gte = new Date(filters.from_date);
    if (filters.to_date) {
      const end = new Date(filters.to_date);
      end.setHours(23, 59, 59, 999);
      txnMatch.txn_date.$lte = end;
    }
  }

  const allTxns = await OfficeCashTransaction.find(txnMatch)
    .populate('created_by', 'name email')
    .sort({ txn_date: 1, createdAt: 1 })
    .lean();

  const officeSummaries = offices.map((off) => {
    const offTxns = allTxns.filter((t) => String(t.office) === String(off._id));
    let running = Number(off.cash_opening_balance) || 0;
    let totalCredits = 0;
    let totalDebits = 0;
    const rowsWithBal = offTxns.map((t) => {
      const amt = Number(t.amount) || 0;
      if (t.txn_type === 'CREDIT') {
        totalCredits += amt;
        running += amt;
      } else {
        totalDebits += amt;
        running -= amt;
      }
      return {
        ...t,
        running_balance: Math.round(running * 100) / 100,
      };
    });

    const closing = Math.round(running * 100) / 100;
    return {
      office: off,
      opening_balance: Number(off.cash_opening_balance) || 0,
      total_credits: Math.round(totalCredits * 100) / 100,
      total_debits: Math.round(totalDebits * 100) / 100,
      closing_balance: closing,
      is_low_cash: closing <= (Number(off.low_cash_threshold) || 5000),
      transactions: rowsWithBal.reverse(),
    };
  });

  return {
    offices: officeSummaries,
    allOffices: offices,
    grandTotals: officeSummaries.reduce(
      (acc, s) => {
        acc.opening += s.opening_balance;
        acc.credits += s.total_credits;
        acc.debits += s.total_debits;
        acc.closing += s.closing_balance;
        return acc;
      },
      { opening: 0, credits: 0, debits: 0, closing: 0 }
    ),
  };
};

/**
 * Report 12: Fuel Pump Monthly Statement & Reconciliation Report (incl. Munikrupa Combined Slip mode)
 */
export const getFuelPumpLedgerReport = async (filters = {}) => {
  const pumps = await FuelPumpMaster.find({ isActive: true }).sort({ name: 1 }).lean();

  const lrMatch = {
    status: { $ne: LR_STATUS.CANCELLED },
    'fuel_entries.0': { $exists: true },
  };
  if (filters.company && mongoose.Types.ObjectId.isValid(filters.company)) {
    lrMatch.company = new mongoose.Types.ObjectId(filters.company);
  }
  if (filters.from_date || filters.to_date) {
    lrMatch.lr_date = {};
    if (filters.from_date) lrMatch.lr_date.$gte = new Date(filters.from_date);
    if (filters.to_date) {
      const end = new Date(filters.to_date);
      end.setHours(23, 59, 59, 999);
      lrMatch.lr_date.$lte = end;
    }
  }

  const lrs = await LR.find(lrMatch)
    .populate('company', 'name code')
    .sort({ lr_date: -1, createdAt: -1 })
    .lean();

  const targetPumpId = filters.pumpId && mongoose.Types.ObjectId.isValid(filters.pumpId) ? String(filters.pumpId) : '';
  const targetPumpName = filters.pumpName ? String(filters.pumpName).trim().toLowerCase() : '';
  const targetEntryMode = filters.entry_mode || '';

  const rows = [];
  const pumpSummaryMap = new Map();

  for (const lr of lrs) {
    for (const fe of lr.fuel_entries || []) {
      const fePumpId = fe.fuel_pump ? String(fe.fuel_pump) : '';
      const fePumpName = String(fe.pump_name || '').trim() || 'Unspecified Pump';
      if (targetPumpId && fePumpId !== targetPumpId) continue;
      if (targetPumpName && !fePumpName.toLowerCase().includes(targetPumpName)) continue;
      if (targetEntryMode && fe.entry_mode !== targetEntryMode) continue;

      const amt = Number(fe.amount) || 0;
      const ltr = Number(fe.diesel_ltr) || 0;
      const dieselComp = Number(fe.diesel_component_amt) || 0;
      const cashComp = Number(fe.cash_component_amt) || 0;

      rows.push({
        lr_id: lr._id,
        lr_no: lr.lr_no,
        lr_date: lr.lr_date,
        company_name: lr.company?.name || '',
        vehicle_number: lr.vehicle_number,
        driver_name: lr.driver_name,
        customer_name: lr.customer_name,
        from_location: lr.from_location,
        to_location: lr.to_location,
        fuel_pump_id: fePumpId,
        pump_name: fePumpName,
        entry_mode: fe.entry_mode || 'DETAILED_LTR_RATE',
        diesel_slip_no: fe.diesel_slip_no || '',
        diesel_ltr: ltr,
        diesel_rate: Number(fe.diesel_rate) || 0,
        amount: amt,
        diesel_component_amt: dieselComp,
        cash_component_amt: cashComp,
        payment_mode: fe.payment_mode || 'Pump Credit Bill',
        paid_by: fe.paid_by || 'Company',
        paid_office_name: fe.paid_office_name || lr.dispatch_office_name || '',
      });

      const sumKey = fePumpId || fePumpName;
      if (!pumpSummaryMap.has(sumKey)) {
        pumpSummaryMap.set(sumKey, {
          key: sumKey,
          pump_name: fePumpName,
          entry_mode: fe.entry_mode || 'DETAILED_LTR_RATE',
          slips_count: 0,
          total_ltr: 0,
          total_amount: 0,
          total_diesel_component: 0,
          total_cash_component: 0,
          credit_bill_amount: 0,
          office_cash_amount: 0,
        });
      }
      const pSum = pumpSummaryMap.get(sumKey);
      pSum.slips_count += 1;
      pSum.total_ltr += ltr;
      pSum.total_amount += amt;
      pSum.total_diesel_component += dieselComp;
      pSum.total_cash_component += cashComp;
      if (fe.payment_mode === 'Cash') pSum.office_cash_amount += amt;
      else pSum.credit_bill_amount += amt;
    }
  }

  const pumpSummaries = Array.from(pumpSummaryMap.values()).map((s) => ({
    ...s,
    total_ltr: Math.round(s.total_ltr * 100) / 100,
    total_amount: Math.round(s.total_amount * 100) / 100,
    total_diesel_component: Math.round(s.total_diesel_component * 100) / 100,
    total_cash_component: Math.round(s.total_cash_component * 100) / 100,
    credit_bill_amount: Math.round(s.credit_bill_amount * 100) / 100,
    office_cash_amount: Math.round(s.office_cash_amount * 100) / 100,
  }));

  const totals = pumpSummaries.reduce(
    (acc, s) => {
      acc.slips += s.slips_count;
      acc.totalLtr += s.total_ltr;
      acc.totalAmount += s.total_amount;
      acc.totalDieselComp += s.total_diesel_component;
      acc.totalCashComp += s.total_cash_component;
      acc.creditBillAmount += s.credit_bill_amount;
      return acc;
    },
    { slips: 0, totalLtr: 0, totalAmount: 0, totalDieselComp: 0, totalCashComp: 0, creditBillAmount: 0 }
  );

  return {
    pumps,
    pumpSummaries,
    rows,
    totals,
  };
};

/**
 * Report 13: Yard / CFS Prepaid Deposit (PD) Passbook Report
 */
export const getYardPDPassbookReport = async (filters = {}) => {
  const locMatch = { has_pd_account: true };
  if (filters.locationId && mongoose.Types.ObjectId.isValid(filters.locationId)) {
    locMatch._id = new mongoose.Types.ObjectId(filters.locationId);
  }
  const yards = await LocationMaster.find(locMatch).sort({ name: 1 }).lean();

  const txnMatch = {};
  if (filters.locationId && mongoose.Types.ObjectId.isValid(filters.locationId)) {
    txnMatch.location = new mongoose.Types.ObjectId(filters.locationId);
  }
  if (filters.company && mongoose.Types.ObjectId.isValid(filters.company)) {
    txnMatch.company = new mongoose.Types.ObjectId(filters.company);
  }
  if (filters.from_date || filters.to_date) {
    txnMatch.txn_date = {};
    if (filters.from_date) txnMatch.txn_date.$gte = new Date(filters.from_date);
    if (filters.to_date) {
      const end = new Date(filters.to_date);
      end.setHours(23, 59, 59, 999);
      txnMatch.txn_date.$lte = end;
    }
  }

  const allTxns = await YardPDTransaction.find(txnMatch)
    .populate('created_by', 'name')
    .sort({ txn_date: 1, createdAt: 1 })
    .lean();

  const yardLedgers = yards.map((yard) => {
    const yTxns = allTxns.filter((t) => String(t.location) === String(yard._id));
    let running = Number(yard.pd_opening_balance) || 0;
    let totalDeposits = 0;
    let totalDebits = 0;

    const passbook = yTxns.map((t) => {
      const amt = Number(t.amount) || 0;
      if (t.txn_type === 'CREDIT') {
        totalDeposits += amt;
        running += amt;
      } else {
        totalDebits += amt;
        running -= amt;
      }
      return {
        ...t,
        running_balance: Math.round(running * 100) / 100,
      };
    });

    const currentBal = Number(yard.pd_current_balance ?? running) || 0;
    return {
      yard,
      opening_balance: Number(yard.pd_opening_balance) || 0,
      total_deposits: Math.round(totalDeposits * 100) / 100,
      total_debits: Math.round(totalDebits * 100) / 100,
      current_balance: Math.round(currentBal * 100) / 100,
      low_balance_alert: currentBal <= (Number(yard.pd_low_alert_threshold) || 10000),
      transactions: passbook.reverse(),
    };
  });

  return {
    yards: yardLedgers,
    grandTotals: yardLedgers.reduce(
      (acc, y) => {
        acc.totalDeposits += y.total_deposits;
        acc.totalDebits += y.total_debits;
        acc.currentBalance += y.current_balance;
        if (y.low_balance_alert) acc.lowAlertCount += 1;
        return acc;
      },
      { totalDeposits: 0, totalDebits: 0, currentBalance: 0, lowAlertCount: 0 }
    ),
  };
};

/**
 * Report 14: Cross-Company Fleet Usage Report (e.g., Shivshakti Truck used on Goyam LR)
 */
export const getCrossCompanyFleetReport = async (filters = {}) => {
  const match = {
    status: { $ne: LR_STATUS.CANCELLED },
    vehicle_owner_company: { $ne: null },
  };
  if (filters.from_date || filters.to_date) {
    match.lr_date = {};
    if (filters.from_date) match.lr_date.$gte = new Date(filters.from_date);
    if (filters.to_date) {
      const end = new Date(filters.to_date);
      end.setHours(23, 59, 59, 999);
      match.lr_date.$lte = end;
    }
  }
  if (filters.company && mongoose.Types.ObjectId.isValid(filters.company)) {
    match.company = new mongoose.Types.ObjectId(filters.company);
  }
  if (filters.owner_company && mongoose.Types.ObjectId.isValid(filters.owner_company)) {
    match.vehicle_owner_company = new mongoose.Types.ObjectId(filters.owner_company);
  }

  const lrs = await LR.find(match)
    .populate('company', 'name code')
    .populate('vehicle_owner_company', 'name code')
    .sort({ lr_date: -1 })
    .lean();

  const crossCompanyRows = lrs
    .filter((lr) => {
      const billCompId = String(lr.company?._id || lr.company || '');
      const ownerCompId = String(lr.vehicle_owner_company?._id || lr.vehicle_owner_company || '');
      return billCompId && ownerCompId && billCompId !== ownerCompId;
    })
    .map((lr) => ({
      _id: lr._id,
      lr_no: lr.lr_no,
      lr_date: lr.lr_date,
      billing_company: lr.company?.name || '',
      billing_company_code: lr.company?.code || '',
      vehicle_owner_company: lr.vehicle_owner_company?.name || lr.vehicle_owner_company_name || '',
      vehicle_owner_code: lr.vehicle_owner_company?.code || '',
      vehicle_number: lr.vehicle_number,
      vehicle_ownership_snapshot: lr.vehicle_ownership_snapshot || 'OWN',
      customer_name: lr.customer_name,
      route: `${lr.from_location || '-'} -> ${lr.to_location || '-'}`,
      sales_billable: Number(lr.sales_billing?.total_sales_billable) || Number(lr.truck_freight) || 0,
      fuel_expense: Number(lr.fuel_expense) || 0,
      driver_advance: Number(lr.driver_advance) || 0,
      total_expense: Number(lr.total_expense) || 0,
      dispatch_office_name: lr.dispatch_office_name || '',
    }));

  const totals = crossCompanyRows.reduce(
    (acc, r) => {
      acc.trips += 1;
      acc.sales += r.sales_billable;
      acc.fuel += r.fuel_expense;
      acc.advance += r.driver_advance;
      acc.expense += r.total_expense;
      return acc;
    },
    { trips: 0, sales: 0, fuel: 0, advance: 0, expense: 0 }
  );

  return { rows: crossCompanyRows, totals };
};

/**
 * Report 15: Customer Quotation Sales vs Actual LR Cost P&L Report
 */
export const getQuotationVsActualPnLReport = async (filters = {}) => {
  const match = { status: { $ne: LR_STATUS.CANCELLED } };
  if (filters.company && mongoose.Types.ObjectId.isValid(filters.company)) {
    match.company = new mongoose.Types.ObjectId(filters.company);
  }
  if (filters.customer && mongoose.Types.ObjectId.isValid(filters.customer)) {
    match.customer = new mongoose.Types.ObjectId(filters.customer);
  }
  if (filters.vehicle_type) {
    match.vehicle_ownership_snapshot = filters.vehicle_type;
  }
  if (filters.from_date || filters.to_date) {
    match.lr_date = {};
    if (filters.from_date) match.lr_date.$gte = new Date(filters.from_date);
    if (filters.to_date) {
      const end = new Date(filters.to_date);
      end.setHours(23, 59, 59, 999);
      match.lr_date.$lte = end;
    }
  }

  const lrs = await LR.find(match)
    .populate('company', 'name code')
    .sort({ lr_date: -1 })
    .lean();

  const records = lrs.map((lr) => {
    const ownership = lr.vehicle_ownership_snapshot || (lr.vehicle_type === 'Market' ? 'MARKET' : 'OWN');
    const isMarket = ownership === 'MARKET';
    const salesBillable = Number(lr.sales_billing?.total_sales_billable) || Number(lr.truck_freight) || Number(lr.freight_amount) || 0;
    const actualCost = Number(lr.total_expense) || 0;
    const margin = Math.round((salesBillable - actualCost) * 100) / 100;
    const marginPct = salesBillable > 0 ? Math.round((margin / salesBillable) * 1000) / 10 : 0;

    return {
      _id: lr._id,
      lr_no: lr.lr_no,
      lr_date: lr.lr_date,
      company_name: lr.company?.name || '',
      dispatch_office_name: lr.dispatch_office_name || '',
      customer_name: lr.customer_name,
      vehicle_number: lr.vehicle_number,
      ownership_mode: ownership,
      route: `${lr.from_location || '-'} -> ${lr.to_location || '-'}`,
      quotation_no: lr.sales_billing?.quotation_no || '',
      rate_source: lr.sales_billing?.rate_source || 'None',
      agreed_freight_rate: Number(lr.sales_billing?.agreed_freight_rate) || 0,
      sales_billable: salesBillable,
      fuel_expense: Number(lr.fuel_expense) || 0,
      driver_advance: Number(lr.driver_advance) || 0,
      hire_charge: isMarket ? (Number(lr.hire_charge) || 0) : 0,
      market_deduction_total: isMarket ? (Number(lr.market_deduction_total) || 0) : 0,
      market_net_payable: isMarket ? (Number(lr.market_net_payable) || 0) : 0,
      actual_cost: actualCost,
      margin,
      margin_pct: marginPct,
      is_revised: Boolean(lr.is_revised),
      revision_count: Number(lr.revision_count) || 0,
    };
  });

  const totals = records.reduce(
    (acc, r) => {
      acc.trips += 1;
      acc.totalSales += r.sales_billable;
      acc.totalActualCost += r.actual_cost;
      acc.totalMargin += r.margin;
      if (r.ownership_mode === 'MARKET') {
        acc.marketPayableTotal += r.market_net_payable;
        acc.marketMargin += r.margin;
      } else {
        acc.ownMargin += r.margin;
      }
      return acc;
    },
    { trips: 0, totalSales: 0, totalActualCost: 0, totalMargin: 0, marketPayableTotal: 0, ownMargin: 0, marketMargin: 0 }
  );
  totals.avgMarginPct = totals.totalSales > 0 ? Math.round((totals.totalMargin / totals.totalSales) * 1000) / 10 : 0;

  return { records, totals };
};

export default {
  getBookingRegisterReport,
  getLRRegisterReport,
  getVehicleUtilizationReport,
  getDriverPerformanceReport,
  getCustomerRevenueReport,
  getShippingLineVolumeReport,
  getTripPnLReport,
  getApproachingCutoffsReport,
  getPendingPODReport,
  getContainerRetentionReport,
  getOfficeCashbookReport,
  getFuelPumpLedgerReport,
  getYardPDPassbookReport,
  getCrossCompanyFleetReport,
  getQuotationVsActualPnLReport,
};
