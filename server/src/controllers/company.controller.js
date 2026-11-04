import companyService from '../services/company.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { ApiError } from '../utils/customError.js';

/**
 * Controller to fetch all active companies from MongoDB
 */
export const getCompanies = async (req, res, next) => {
  try {
    const companies = await companyService.getAllActiveCompanies();
    return ApiResponse.success(res, companies, 'Companies fetched successfully from database');
  } catch (error) {
    next(error);
  }
};

/**
 * Controller to fetch specific company by ID
 */
export const getCompanyById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const company = await companyService.getCompanyById(id);
    if (!company) {
      throw ApiError.notFound('Company not found in database.');
    }
    return ApiResponse.success(res, company, 'Company fetched successfully');
  } catch (error) {
    next(error);
  }
};

export default {
  getCompanies,
  getCompanyById,
};
