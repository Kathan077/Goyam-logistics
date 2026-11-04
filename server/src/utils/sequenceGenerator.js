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
 * @param {string} sequenceString e.g. 'BK-2026-00045'
 * @returns {{ prefix: string, year: number, sequence: number } | null}
 */
export const parseSequenceNumber = (sequenceString) => {
  if (!sequenceString || typeof sequenceString !== 'string') return null;

  const parts = sequenceString.trim().split('-');
  if (parts.length !== 3) return null;

  const prefix = parts[0].toUpperCase();
  const year = parseInt(parts[1], 10);
  const sequence = parseInt(parts[2], 10);

  if (isNaN(year) || isNaN(sequence)) return null;

  return { prefix, year, sequence };
};

/**
 * Check if a sequence string strictly matches the required format
 * @param {string} sequenceString e.g. 'BK-2026-00001'
 * @param {string} [expectedPrefix] Optional prefix match ('BK' or 'LR')
 * @returns {boolean}
 */
export const isValidSequenceFormat = (sequenceString, expectedPrefix = null) => {
  if (!sequenceString || typeof sequenceString !== 'string') return false;

  const regex = /^[A-Z]{2,6}-\d{4}-\d{5}$/;
  if (!regex.test(sequenceString.trim())) return false;

  if (expectedPrefix) {
    return sequenceString.trim().toUpperCase().startsWith(`${expectedPrefix.toUpperCase()}-`);
  }

  return true;
};

export default {
  getCurrentSequenceYear,
  formatSequenceNumber,
  parseSequenceNumber,
  isValidSequenceFormat,
};
