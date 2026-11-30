import mongoose from 'mongoose';
import { Booking } from '../models/Booking.model.js';
import { LR } from '../models/LR.model.js';
import { ContainerRegister } from '../models/ContainerRegister.model.js';
import { PurgeLog } from '../models/PurgeLog.model.js';
import { BOOKING_STATUS, LR_STATUS, CONTAINER_SIZES } from '../constants/statuses.js';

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

  if (filters.customer) {
    match.customer = new mongoose.Types.ObjectId(filters.customer);
  }

  if (filters.shipping_line) {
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
        booking_date: 1,
        status: 1,
        financial_year: 1,
        operation_type: 1,
        commercial_doc_type: 1,
        commercial_doc_no: 1,
        booking_validation_date: 1,
        shipping_line_seal_no: 1,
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
  if (filters.vehicle_number) match.vehicle_number = new RegExp(filters.vehicle_number.trim(), 'i');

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
};
