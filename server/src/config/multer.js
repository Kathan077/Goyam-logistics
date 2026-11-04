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

// Ensure destination directories exist
[attachmentsDir, podsDir].forEach((dir) => {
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
 * File filter allowing only PDF and standard image formats
 */
const allowedMimeTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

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

export default {
  uploadAttachment,
  uploadPod,
  uploadMultipleAttachments,
};
