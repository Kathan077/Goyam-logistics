import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { CustomerMaster, normalizeCustomerContactsAndReferral } from '../models/CustomerMaster.model.js';
import { Company } from '../models/Company.model.js';
import { generateCustomerKycPdf } from '../services/pdfGenerator.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const customerDocsDir = path.resolve(__dirname, '../../uploads/customer-docs');

const removeLocalCustomerDocFile = (fileUrl) => {
  if (!fileUrl) return;
  try {
    const safeName = path.basename(String(fileUrl));
    const fullPath = path.join(customerDocsDir, safeName);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  } catch (err) {
    // non-fatal cleanup error
  }
};

const DOC_TYPE_LABELS = {
  GST: 'GST Registration Certificate',
  PAN: 'Company PAN Card',
  TDS: 'TDS Certificate / Declaration',
  KYC: 'Signed KYC Form',
};

/**
 * Resolve & validate customer referral link within active company
 */
const resolveReferredBy = async (referredById, companyId, excludeCustomerId = null) => {
  if (!referredById || String(referredById).trim() === '' || referredById === 'NONE') {
    return { referred_by: null, referred_by_name: '' };
  }

  const cleanId = String(referredById).trim();
  if (!mongoose.Types.ObjectId.isValid(cleanId)) {
    throw ApiError.badRequest('Invalid Referred By customer ID.', ERROR_CODES.VALIDATION_ERROR);
  }

  if (excludeCustomerId && String(cleanId) === String(excludeCustomerId)) {
    throw ApiError.badRequest('A customer cannot refer themselves.', ERROR_CODES.VALIDATION_ERROR);
  }

  const refCustomer = await CustomerMaster.findById(cleanId).select('_id name code company').lean();
  if (!refCustomer) {
    throw ApiError.badRequest('Referred By customer record not found.', ERROR_CODES.MASTER_NOT_FOUND);
  }

  if (companyId && refCustomer.company.toString() !== companyId.toString()) {
    throw ApiError.badRequest('Referred By customer must belong to the same operating company.', ERROR_CODES.VALIDATION_ERROR);
  }

  return {
    referred_by: refCustomer._id,
    referred_by_name: refCustomer.name,
  };
};

export const createCustomer = async (req, res, next) => {
  try {
    const rawCompanyId = req.headers['x-company-id'] || req.body.company;
    if (!rawCompanyId || !mongoose.Types.ObjectId.isValid(rawCompanyId)) {
      throw ApiError.badRequest('Operating transport company context is required to create a customer.');
    }
    const companyId = new mongoose.Types.ObjectId(rawCompanyId);

    const name = (req.body.name || '').trim();
    const code = (req.body.code || '').trim();

    const orConditions = [{ company: companyId, name: new RegExp(`^${name}$`, 'i') }];
    if (code) {
      orConditions.push({ company: companyId, code: new RegExp(`^${code}$`, 'i') });
    }

    const existing = await CustomerMaster.findOne({ $or: orConditions });
    if (existing) {
      throw ApiError.conflict(
        'Customer with this name or code already exists in this transport company.',
        ERROR_CODES.DUPLICATE_MASTER_ENTRY
      );
    }

    const referralData = await resolveReferredBy(req.body.referred_by, companyId);
    const manualRefCompany = (req.body.ref_company_name || req.body.referred_by_name || '').trim();
    const effectiveRefCompany = referralData.referred_by_name || manualRefCompany;

    const createPayload = normalizeCustomerContactsAndReferral({
      ...req.body,
      name,
      code,
      company: companyId,
      referred_by: referralData.referred_by,
      referred_by_name: referralData.referred_by_name || effectiveRefCompany,
      ref_company_name: (req.body.ref_company_name || '').trim() || effectiveRefCompany,
    });

    const customer = await CustomerMaster.create(createPayload);

    const populated = await CustomerMaster.findById(customer._id).populate('referred_by', 'name code city phone');
    return ApiResponse.created(res, populated, 'Customer created successfully');
  } catch (error) {
    next(error);
  }
};

export const getCustomerStats = async (req, res, next) => {
  try {
    const rawCompanyId = req.headers['x-company-id'] || req.query.company;
    const matchFilter = {};
    if (rawCompanyId && mongoose.Types.ObjectId.isValid(rawCompanyId)) {
      matchFilter.company = new mongoose.Types.ObjectId(rawCompanyId);
    }

    const bookingMatch = matchFilter.company ? { company: matchFilter.company } : {};

    const [total, active, gstVerified, cityAgg, bookingCount] = await Promise.all([
      CustomerMaster.countDocuments(matchFilter),
      CustomerMaster.countDocuments({ ...matchFilter, isActive: true }),
      CustomerMaster.countDocuments({ ...matchFilter, gstin: { $exists: true, $ne: '' } }),
      CustomerMaster.aggregate([
        { $match: { ...matchFilter, city: { $exists: true, $ne: '' } } },
        { $group: { _id: '$city', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 3 },
      ]),
      mongoose.model('Booking').countDocuments(bookingMatch),
    ]);

    return ApiResponse.success(
      res,
      {
        total,
        active,
        inactive: total - active,
        gstVerified,
        totalBookings: bookingCount,
        topCities: cityAgg.map((c) => ({ city: c._id, count: c.count })),
      },
      'Customer stats fetched successfully'
    );
  } catch (error) {
    next(error);
  }
};

export const getCustomers = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, Math.min(500, parseInt(req.query.limit, 10) || 12));
    const skip = (page - 1) * limit;

    const match = {};

    const rawCompanyId = req.headers['x-company-id'] || req.query.company;
    if (rawCompanyId && mongoose.Types.ObjectId.isValid(rawCompanyId)) {
      match.company = new mongoose.Types.ObjectId(rawCompanyId);
    }

    if (req.query.isActive !== undefined && req.query.isActive !== 'ALL' && req.query.isActive !== '') {
      match.isActive = req.query.isActive === 'true' || req.query.isActive === true;
    }

    if (req.query.hasGst !== undefined && req.query.hasGst !== 'ALL' && req.query.hasGst !== '') {
      if (req.query.hasGst === 'true' || req.query.hasGst === true) {
        match.gstin = { $exists: true, $ne: '' };
      } else {
        const gstCond = [{ gstin: { $exists: false } }, { gstin: '' }];
        if (match.$or) {
          match.$and = [{ $or: match.$or }, { $or: gstCond }];
          delete match.$or;
        } else {
          match.$or = gstCond;
        }
      }
    }

    if (req.query.city && req.query.city !== 'ALL' && req.query.city !== '') {
      match.city = new RegExp(`^${req.query.city.trim()}$`, 'i');
    }

    if (req.query.search && req.query.search.trim()) {
      const searchRegex = new RegExp(req.query.search.trim(), 'i');
      const searchCond = [
        { name: searchRegex },
        { code: searchRegex },
        { city: searchRegex },
        { state: searchRegex },
        { gstin: searchRegex },
        { pan_no: searchRegex },
        { contact_person: searchRegex },
        { phone: searchRegex },
        { contact_no: searchRegex },
        { 'contact_persons.name': searchRegex },
        { 'contact_persons.mobile': searchRegex },
        { 'contact_persons.designation': searchRegex },
        { ref_company_name: searchRegex },
        { ref_person_name: searchRegex },
        { ref_type: searchRegex },
      ];
      if (match.$and) {
        match.$and.push({ $or: searchCond });
      } else if (match.$or) {
        match.$and = [{ $or: match.$or }, { $or: searchCond }];
        delete match.$or;
      } else {
        match.$or = searchCond;
      }
    }

    const companyObjectId = match.company || null;

    const [results, totalCount] = await Promise.all([
      CustomerMaster.aggregate([
        { $match: match },
        { $sort: { createdAt: -1, name: 1 } },
        { $skip: skip },
        { $limit: limit },
        {
          $lookup: {
            from: 'bookings',
            let: { custId: '$_id' },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ['$customer', '$$custId'] },
                      ...(companyObjectId ? [{ $eq: ['$company', companyObjectId] }] : []),
                    ],
                  },
                },
              },
            ],
            as: 'bookings',
          },
        },
        {
          $lookup: {
            from: 'customermasters',
            localField: 'referred_by',
            foreignField: '_id',
            pipeline: [{ $project: { _id: 1, name: 1, code: 1, city: 1 } }],
            as: 'referred_by_doc',
          },
        },
        {
          $addFields: {
            bookingCount: { $size: '$bookings' },
            referred_by_obj: { $arrayElemAt: ['$referred_by_doc', 0] },
          },
        },
        {
          $addFields: {
            referred_by_name: {
              $ifNull: ['$referred_by_obj.name', { $ifNull: ['$referred_by_name', ''] }],
            },
          },
        },
        {
          $project: {
            bookings: 0,
            referred_by_doc: 0,
            __v: 0,
          },
        },
      ]),
      CustomerMaster.countDocuments(match),
    ]);

    return ApiResponse.paginated(res, results, {
      page,
      limit,
      total: totalCount,
      totalPages: Math.ceil(totalCount / limit) || 1,
    });
  } catch (error) {
    next(error);
  }
};

export const getCustomerById = async (req, res, next) => {
  try {
    const customer = await CustomerMaster.findById(req.params.id).populate(
      'referred_by',
      'name code city phone'
    );
    if (!customer) {
      throw ApiError.notFound('Customer not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }

    const rawCompanyId = req.headers['x-company-id'];
    if (rawCompanyId && mongoose.Types.ObjectId.isValid(rawCompanyId) && customer.company.toString() !== rawCompanyId) {
      throw ApiError.forbidden('Access denied. Customer belongs to a different operating transport company.');
    }

    // Retrieve up to 10 recent bookings associated with this customer
    const bookings = await mongoose
      .model('Booking')
      .find({ customer: customer._id, company: customer.company })
      .select('booking_no status estimated_weight_per_container createdAt company')
      .populate('company', 'name code')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    return ApiResponse.success(
      res,
      {
        ...customer.toObject(),
        bookingCount: bookings.length,
        recentBookings: bookings,
      },
      'Customer fetched successfully'
    );
  } catch (error) {
    next(error);
  }
};

export const updateCustomer = async (req, res, next) => {
  try {
    const customer = await CustomerMaster.findById(req.params.id);
    if (!customer) {
      throw ApiError.notFound('Customer not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }

    const rawCompanyId = req.headers['x-company-id'];
    if (rawCompanyId && mongoose.Types.ObjectId.isValid(rawCompanyId) && customer.company.toString() !== rawCompanyId) {
      throw ApiError.forbidden('Access denied. Cannot update customer belonging to a different transport company.');
    }

    // Prevent tampering with company assignment
    delete req.body.company;

    if (Object.prototype.hasOwnProperty.call(req.body, 'referred_by')) {
      const referralData = await resolveReferredBy(req.body.referred_by, customer.company, req.params.id);
      req.body.referred_by = referralData.referred_by;
      if (referralData.referred_by_name) {
        req.body.referred_by_name = referralData.referred_by_name;
        if (!req.body.ref_company_name) {
          req.body.ref_company_name = referralData.referred_by_name;
        }
      } else {
        const manualRef = (req.body.ref_company_name || req.body.referred_by_name || '').trim();
        req.body.referred_by_name = manualRef;
        req.body.ref_company_name = manualRef;
      }
    }

    normalizeCustomerContactsAndReferral(req.body);

    if (req.body.name || req.body.code) {
      const companyId = customer.company;
      const orConditions = [];
      if (req.body.name) {
        orConditions.push({ company: companyId, name: new RegExp(`^${req.body.name.trim()}$`, 'i') });
      }
      if (req.body.code && req.body.code.trim()) {
        orConditions.push({ company: companyId, code: new RegExp(`^${req.body.code.trim()}$`, 'i') });
      }

      if (orConditions.length > 0) {
        const existing = await CustomerMaster.findOne({
          _id: { $ne: req.params.id },
          $or: orConditions,
        });
        if (existing) {
          throw ApiError.conflict(
            'Another customer with this code or name already exists in this transport company.',
            ERROR_CODES.DUPLICATE_MASTER_ENTRY
          );
        }
      }
    }

    const updatedCustomer = await CustomerMaster.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    }).populate('referred_by', 'name code city phone');
    return ApiResponse.success(res, updatedCustomer, 'Customer updated successfully');
  } catch (error) {
    next(error);
  }
};

export const deleteCustomer = async (req, res, next) => {
  try {
    const customer = await CustomerMaster.findById(req.params.id);
    if (!customer) {
      throw ApiError.notFound('Customer not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }
    customer.isActive = !customer.isActive;
    await customer.save();
    return ApiResponse.success(res, customer, `Customer ${customer.isActive ? 'activated' : 'deactivated'} successfully`);
  } catch (error) {
    next(error);
  }
};

/**
 * Upload / attach or update dates on a Customer KYC/Statutory Document (GST, PAN, TDS, KYC)
 */
export const uploadCustomerDocument = async (req, res, next) => {
  try {
    const customer = await CustomerMaster.findById(req.params.id);
    if (!customer) {
      if (req.file?.path) removeLocalCustomerDocFile(req.file.path);
      throw ApiError.notFound('Customer not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }

    const rawCompanyId = req.headers['x-company-id'];
    if (rawCompanyId && mongoose.Types.ObjectId.isValid(rawCompanyId) && customer.company.toString() !== rawCompanyId) {
      if (req.file?.path) removeLocalCustomerDocFile(req.file.path);
      throw ApiError.forbidden('Access denied. Customer belongs to a different transport company.');
    }

    const docType = String(req.body.doc_type || '').trim().toUpperCase();
    if (!docType) {
      if (req.file?.path) removeLocalCustomerDocFile(req.file.path);
      throw ApiError.badRequest('Document type (GST, PAN, TDS, KYC) is required.', ERROR_CODES.VALIDATION_ERROR);
    }

    const parseDateInput = (val) => {
      if (val === '' || val === null || val === undefined || val === 'null') return null;
      const dt = new Date(val);
      return isNaN(dt.getTime()) ? null : dt;
    };

    const docs = Array.isArray(customer.documents) ? [...customer.documents] : [];
    const existingIdx = docs.findIndex((d) => String(d.doc_type).toUpperCase() === docType);
    const existingDoc = existingIdx >= 0 ? docs[existingIdx].toObject?.() || docs[existingIdx] : {};

    if (!req.file && !existingDoc.file_url && !req.body.file_url) {
      throw ApiError.badRequest('Please select a file (PDF/Image) to upload.', ERROR_CODES.VALIDATION_ERROR);
    }

    if (req.file && existingDoc.file_url) {
      removeLocalCustomerDocFile(existingDoc.file_url);
    }

    const updatedDoc = {
      doc_type: docType,
      doc_label: (req.body.doc_label || existingDoc.doc_label || DOC_TYPE_LABELS[docType] || docType).trim(),
      file_url: req.file ? `/uploads/customer-docs/${req.file.filename}` : (req.body.file_url || existingDoc.file_url || ''),
      file_name: req.file ? req.file.originalname : (req.body.file_name || existingDoc.file_name || ''),
      mime_type: req.file ? req.file.mimetype : (existingDoc.mime_type || ''),
      issue_date:
        req.body.issue_date !== undefined ? parseDateInput(req.body.issue_date) : (existingDoc.issue_date || null),
      expiry_date:
        req.body.expiry_date !== undefined ? parseDateInput(req.body.expiry_date) : (existingDoc.expiry_date || null),
      uploaded_at: req.file ? new Date() : (existingDoc.uploaded_at || new Date()),
      remarks: req.body.remarks !== undefined ? String(req.body.remarks).trim() : (existingDoc.remarks || ''),
    };

    if (existingIdx >= 0) {
      docs[existingIdx] = updatedDoc;
    } else {
      docs.push(updatedDoc);
    }

    customer.documents = docs;
    await customer.save();

    const populated = await CustomerMaster.findById(customer._id).populate('referred_by', 'name code city phone');
    return ApiResponse.success(res, populated, `${updatedDoc.doc_label} saved successfully`);
  } catch (error) {
    next(error);
  }
};

/**
 * Remove a specific document slot or file from Customer Master
 */
export const deleteCustomerDocument = async (req, res, next) => {
  try {
    const customer = await CustomerMaster.findById(req.params.id);
    if (!customer) {
      throw ApiError.notFound('Customer not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }

    const rawCompanyId = req.headers['x-company-id'];
    if (rawCompanyId && mongoose.Types.ObjectId.isValid(rawCompanyId) && customer.company.toString() !== rawCompanyId) {
      throw ApiError.forbidden('Access denied. Customer belongs to a different transport company.');
    }

    const docType = String(req.params.docType || '').trim().toUpperCase();
    const docs = Array.isArray(customer.documents) ? [...customer.documents] : [];
    const targetDoc = docs.find((d) => String(d.doc_type).toUpperCase() === docType);
    if (targetDoc?.file_url) {
      removeLocalCustomerDocFile(targetDoc.file_url);
    }

    customer.documents = docs.filter((d) => String(d.doc_type).toUpperCase() !== docType);
    await customer.save();

    const populated = await CustomerMaster.findById(customer._id).populate('referred_by', 'name code city phone');
    return ApiResponse.success(res, populated, `${docType} document removed successfully`);
  } catch (error) {
    next(error);
  }
};

/**
 * Generate & download pre-filled Customer KYC Form PDF for an existing Customer
 */
export const downloadCustomerKycPdf = async (req, res, next) => {
  try {
    const customer = await CustomerMaster.findById(req.params.id)
      .populate('referred_by', 'name code city phone')
      .populate('company')
      .lean();

    if (!customer) {
      throw ApiError.notFound('Customer not found.', ERROR_CODES.MASTER_NOT_FOUND);
    }

    const rawCompanyId = req.headers['x-company-id'];
    if (
      rawCompanyId &&
      mongoose.Types.ObjectId.isValid(rawCompanyId) &&
      (customer.company?._id || customer.company)?.toString() !== rawCompanyId
    ) {
      throw ApiError.forbidden('Access denied. Customer belongs to a different transport company.');
    }

    let companyDoc = customer.company && customer.company.name ? customer.company : null;
    if (!companyDoc && rawCompanyId && mongoose.Types.ObjectId.isValid(rawCompanyId)) {
      companyDoc = await Company.findById(rawCompanyId).lean();
    }

    const pdfBuffer = await generateCustomerKycPdf(customer, companyDoc);
    const safeTag = String(customer.code || customer.name || 'CUSTOMER')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 32);
    const filename = `KYC_FORM_${safeTag}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.end(pdfBuffer);
  } catch (error) {
    next(error);
  }
};

/**
 * Generate & download Customer KYC Form PDF directly from live form draft payload
 */
export const downloadCustomerKycPdfPreview = async (req, res, next) => {
  try {
    const rawCompanyId = req.headers['x-company-id'] || req.body?.company;
    let companyDoc = null;
    if (rawCompanyId && mongoose.Types.ObjectId.isValid(rawCompanyId)) {
      companyDoc = await Company.findById(rawCompanyId).lean();
    }

    const draft = req.body || {};
    const pdfBuffer = await generateCustomerKycPdf(draft, companyDoc);
    const safeTag = String(draft.code || draft.name || 'DRAFT_KYC')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 32);
    const filename = `KYC_FORM_${safeTag}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.end(pdfBuffer);
  } catch (error) {
    next(error);
  }
};

export default {
  createCustomer,
  getCustomerStats,
  getCustomers,
  getCustomerById,
  updateCustomer,
  deleteCustomer,
  uploadCustomerDocument,
  deleteCustomerDocument,
  downloadCustomerKycPdf,
  downloadCustomerKycPdfPreview,
};
