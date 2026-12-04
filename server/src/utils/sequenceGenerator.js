/**
 * Serial Number Formatting and Parsing Engine for Goyam Logistics
 * Implements SRS Rule 3.4 & 4.4:
 * - Bookings: BK-YYYY-XXXXX (e.g. BK-2026-00001)
 * - Lorry Receipts: LR-YYYY-XXXXX (e.g. LR-2026-00045)
 */

/**
 * Get current year in Indian Standard Time (IST)
 */
export const getCurrentSequenceYear = () => {
  const istDateString = new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' });
  return new Date(istDateString).getFullYear();
};

/**
 * Format a sequence number with prefix, year, and 5-digit zero padding
 * @param {string} prefix Entity prefix (e.g. 'BK' or 'LR')
 * @param {number} sequence Numeric counter (e.g. 1, 45)
 * @param {number} year 4-digit calendar year (default current IST year)
 * @param {number} padLength Zero-padding length (default 5)
 * @returns {string} Formatted serial (e.g. 'BK-2026-00001')
 */
export const formatSequenceNumber = (
  prefix = 'BK',
  sequence = 1,
  year = getCurrentSequenceYear(),
  padLength = 5
) => {
  const cleanPrefix = (prefix || 'REF').trim().toUpperCase();
  const cleanSeq = Math.max(1, parseInt(sequence || 1, 10));
  const padded = String(cleanSeq).padStart(padLength, '0');

  return `${cleanPrefix}-${year}-${padded}`;
};

/**
 * Parse an existing serial number into its constituent parts
 * Supports both 'BK-2026-00045' and company-prefixed 'WET-BK-2026-00045'
 * @param {string} sequenceString e.g. 'WET-BK-2026-00045'
 * @returns {{ prefix: string, year: number, sequence: number } | null}
 */
export const parseSequenceNumber = (sequenceString) => {
  if (!sequenceString || typeof sequenceString !== 'string') return null;

  const parts = sequenceString.trim().split('-');
  if (parts.length < 3) return null;

  const sequence = parseInt(parts[parts.length - 1], 10);
  const year = parseInt(parts[parts.length - 2], 10);
  const prefix = parts.slice(0, -2).join('-').toUpperCase();

  if (!prefix || isNaN(year) || isNaN(sequence)) return null;

  return { prefix, year, sequence };
};

/**
 * Check if a sequence string strictly matches the required format
 * Supports 'BK-2026-00001' as well as 'WET-BK-2026-00001'
 * @param {string} sequenceString e.g. 'WET-BK-2026-00001'
 * @param {string} [expectedPrefix] Optional prefix match ('BK', 'LR', 'WET-BK', 'WET-LR')
 * @returns {boolean}
 */
export const isValidSequenceFormat = (sequenceString, expectedPrefix = null) => {
  if (!sequenceString || typeof sequenceString !== 'string') return false;

  const clean = sequenceString.trim().toUpperCase();
  const regex = /^[A-Z0-9]{1,8}(?:-[A-Z0-9]{1,6})?-\d{4}-\d{3,8}$/;
  if (!regex.test(clean)) return false;

  if (expectedPrefix) {
    return clean.startsWith(`${expectedPrefix.trim().toUpperCase()}-`);
  }

  return true;
};

export default {
  getCurrentSequenceYear,
  formatSequenceNumber,
  parseSequenceNumber,
  isValidSequenceFormat,
};
