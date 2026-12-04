import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import envConfig from './env.js';
import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Base uploads root directory
const uploadsRootDir = path.resolve(__dirname, '../../uploads');
const attachmentsDir = path.join(uploadsRootDir, 'attachments');
const podsDir = path.join(uploadsRootDir, 'pods');
const customerDocsDir = path.join(uploadsRootDir, 'customer-docs');
const vehicleDocsDir = path.join(uploadsRootDir, 'vehicle-docs');
const driverDocsDir = path.join(uploadsRootDir, 'driver-docs');

// Ensure destination directories exist
[attachmentsDir, podsDir, customerDocsDir, vehicleDocsDir, driverDocsDir].forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

/**
 * Sanitizes original filenames to prevent directory traversal and special character issues
 */
const sanitizeFilename = (prefix, originalname) => {
  const ext = path.extname(originalname).toLowerCase();
  const base = path.basename(originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
  const timestamp = Date.now();
  const randomSuffix = Math.round(Math.random() * 1e4);
  return `${prefix}-${timestamp}-${randomSuffix}-${base}${ext}`;
};

/**
 * Storage configuration for booking email attachments
 */
const attachmentStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, attachmentsDir);
  },
  filename: (req, file, cb) => {
    cb(null, sanitizeFilename('attachment', file.originalname));
  },
});

/**
 * Storage configuration for Proof of Delivery (POD) documents
 */
const podStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, podsDir);
  },
  filename: (req, file, cb) => {
    cb(null, sanitizeFilename('pod', file.originalname));
  },
});

/**
 * Storage configuration for Customer KYC & Statutory Compliance Documents (GST/PAN/TDS/KYC)
 */
const customerDocStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, customerDocsDir);
  },
  filename: (req, file, cb) => {
    const docTag = String(req.body?.doc_type || 'doc').toLowerCase().replace(/[^a-z0-9]/g, '');
    cb(null, sanitizeFilename(`cust-${docTag}`, file.originalname));
  },
});

const vehicleDocStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, vehicleDocsDir);
  },
  filename: (req, file, cb) => {
    const docTag = String(req.body?.doc_type || 'doc').toLowerCase().replace(/[^a-z0-9]/g, '');
    cb(null, sanitizeFilename(`veh-${docTag}`, file.originalname));
  },
});

const driverDocStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, driverDocsDir);
  },
  filename: (req, file, cb) => {
    const docTag = String(req.body?.doc_type || 'doc').toLowerCase().replace(/[^a-z0-9]/g, '');
    cb(null, sanitizeFilename(`drv-${docTag}`, file.originalname));
  },
});

/**
 * File filter allowing only PDF and standard image formats
 */
const allowedMimeTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const extendedDocMimeTypes = [
  ...allowedMimeTypes,
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
];

const extendedDocFileFilter = (req, file, cb) => {
  if (extendedDocMimeTypes.includes(file.mimetype.toLowerCase())) {
    cb(null, true);
  } else {
    cb(
      ApiError.badRequest(
        `Invalid file type '${file.mimetype}'. Supported formats: PDF, JPEG, PNG, WEBP, DOC, XLS, TXT.`,
        ERROR_CODES.FILE_UPLOAD_ERROR
      ),
      false
    );
  }
};

const fileFilter = (req, file, cb) => {
  if (allowedMimeTypes.includes(file.mimetype.toLowerCase())) {
    cb(null, true);
  } else {
    cb(
      ApiError.badRequest(
        `Invalid file type '${file.mimetype}'. Only PDF, JPEG, PNG, and WEBP documents are permitted.`,
        ERROR_CODES.FILE_UPLOAD_ERROR
      ),
      false
    );
  }
};

const maxSizeBytes = (envConfig.upload.maxSizeMb || 10) * 1024 * 1024;

/**
 * Single booking mail attachment uploader
 */
export const uploadAttachment = multer({
  storage: attachmentStorage,
  limits: { fileSize: maxSizeBytes },
  fileFilter,
}).single('attachment');

/**
 * Single Proof of Delivery (POD) uploader
 */
export const uploadPod = multer({
  storage: podStorage,
  limits: { fileSize: maxSizeBytes },
  fileFilter,
}).single('pod');

/**
 * Multi-attachment uploader (up to 5 documents)
 */
export const uploadMultipleAttachments = multer({
  storage: attachmentStorage,
  limits: { fileSize: maxSizeBytes },
  fileFilter,
}).array('attachments', 5);

/**
 * Single Customer KYC / Statutory document uploader
 */
export const uploadCustomerDoc = multer({
  storage: customerDocStorage,
  limits: { fileSize: maxSizeBytes },
  fileFilter: extendedDocFileFilter,
}).single('document');

export const uploadVehicleDoc = multer({
  storage: vehicleDocStorage,
  limits: { fileSize: maxSizeBytes },
  fileFilter: extendedDocFileFilter,
}).single('document');

export const uploadDriverDoc = multer({
  storage: driverDocStorage,
  limits: { fileSize: maxSizeBytes },
  fileFilter: extendedDocFileFilter,
}).single('document');

export default {
  uploadAttachment,
  uploadPod,
  uploadMultipleAttachments,
  uploadCustomerDoc,
  uploadVehicleDoc,
  uploadDriverDoc,
};
