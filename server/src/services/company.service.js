import { Company } from '../models/Company.model.js';
import { Booking } from '../models/Booking.model.js';
import logger from '../config/logger.js';

/**
 * 3 Default Transport Companies (Contractor / Fleet Carriers):
 * - 2 GST Registered Transport Companies
 * - 1 Non-GST Transport Entity (GTA Exempt)
 */
export const DEFAULT_COMPANIES = [
  {
    name: 'Western Express Transport Solutions',
    code: 'WET-GST1',
    type: 'GST',
    isGst: true,
    gstin: '24AAACW1234F1Z5',
    pan: 'AAACW1234F',
    state: 'Gujarat',
    stateCode: '24',
    address: 'Plot No. 42, Transport Nagar, Gandhidham, Gujarat - 370201',
    phone: '+91 98250 12345',
    email: 'dispatch@westernexpresstrans.com',
    tagline: 'Primary Multimodal Container Operations (GST Fleet)',
    badgeColor: 'blue',
    isActive: true,
  },
  {
    name: 'Om Freight & Roadlines Carriers LLP',
    code: 'OFC-GST2',
    type: 'GST',
    isGst: true,
    gstin: '27AAACO5678F1Z2',
    pan: 'AAACO5678F',
    state: 'Maharashtra',
    stateCode: '27',
    address: 'JNPT Port Highway, Sector 11, Navi Mumbai, Maharashtra - 400707',
    phone: '+91 98250 67890',
    email: 'operations@omfreightcarriers.com',
    tagline: 'Port Fleet & Express Freight Operations (GST Fleet)',
    badgeColor: 'emerald',
    isActive: true,
  },
  {
    name: 'Shiv Shakti Roadways & Transport Agency',
    code: 'SSR-NONGST',
    type: 'NON_GST',
    isGst: false,
    gstin: 'NON-GST / EXEMPT',
    pan: 'AAACS9012F',
    state: 'Gujarat',
    stateCode: '24',
    address: 'GIDC Industrial Estate, Mundra Port Road, Gujarat - 370421',
    phone: '+91 98250 99887',
    email: 'dispatch@shivshaktitransport.com',
    tagline: 'Local Cartage & Non-GST Freight Division (GTA Exempt)',
    badgeColor: 'amber',
    isActive: true,
  },
];

/**
 * Ensure default transport companies exist in MongoDB on boot
 */
export const seedDefaultCompanies = async () => {
  try {
    const count = await Company.countDocuments();
    if (count === 0) {
      await Company.insertMany(DEFAULT_COMPANIES);
      logger.info('🏢 [COMPANY SEED] Successfully seeded 3 default transport companies into MongoDB.');
    }
  } catch (error) {
    logger.error(`[COMPANY SEED ERROR] Failed to seed companies: ${error.message}`);
  }
};

/**
 * Fetch all active transport companies with live booking counts directly from MongoDB
 */
export const getAllActiveCompanies = async () => {
  // Ensure seeded
  await seedDefaultCompanies();

  const companies = await Company.find({ isActive: true }).sort({ type: 1, createdAt: 1 }).lean();

  if (companies.length === 0) return [];

  // Real-time booking count aggregation per transport company
  try {
    const companyIds = companies.map((c) => c._id);
    const bookingCounts = await Booking.aggregate([
      { $match: { company: { $in: companyIds } } },
      { $group: { _id: '$company', count: { $sum: 1 } } },
    ]);

    const countMap = {};
    bookingCounts.forEach((bc) => {
      countMap[bc._id.toString()] = bc.count;
    });

    return companies.map((comp) => ({
      ...comp,
      bookingCount: countMap[comp._id.toString()] || 0,
    }));
  } catch (err) {
    logger.warn(`Could not aggregate booking counts: ${err.message}`);
    return companies.map((comp) => ({ ...comp, bookingCount: 0 }));
  }
};

/**
 * Get company by ID with booking count
 */
export const getCompanyById = async (id) => {
  const company = await Company.findById(id).lean();
  if (!company) return null;

  const count = await Booking.countDocuments({ company: id });
  return {
    ...company,
    bookingCount: count,
  };
};

export default {
  seedDefaultCompanies,
  getAllActiveCompanies,
  getCompanyById,
};
