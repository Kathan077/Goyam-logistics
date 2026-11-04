import { Router } from 'express';
import { getCompanies, getCompanyById } from '../controllers/company.controller.js';

const router = Router();

// Public / Authenticated route to fetch companies directly from MongoDB
router.get('/', getCompanies);
router.get('/:id', getCompanyById);

export default router;
