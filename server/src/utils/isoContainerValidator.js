/**
 * ISO 6346 Shipping Container Number Validator & Check Digit Calculator
 * Enforces the international standard for container identification numbers:
 * - 4 Letters (Owner code + Category identifier, e.g. U, J, Z)
 * - 6 Serial Digits
 * - 1 Check Digit (Modulo 11 calculated)
 */

// ISO 6346 Character-to-Numerical Weight Conversion Map
// Notice that multiples of 11 (11, 22, 33) are deliberately excluded per ISO standard
const ISO_CHAR_VALUES = Object.freeze({
  A: 10, B: 12, C: 13, D: 14, E: 15, F: 16, G: 17, H: 18, I: 19, J: 20,
  K: 21, L: 23, M: 24, N: 25, O: 26, P: 27, Q: 28, R: 29, S: 30, T: 31,
  U: 32, V: 34, W: 35, X: 36, Y: 37, Z: 38,
  '0': 0, '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9,
});

// Powers of 2 position multipliers for index 0 to 9: 2^0, 2^1, ... 2^9
const POSITION_MULTIPLIERS = Object.freeze([1, 2, 4, 8, 16, 32, 64, 128, 256, 512]);

/**
 * Standardize and clean container number string
 */
export const normalizeContainerNumber = (rawNumber) => {
  if (!rawNumber || typeof rawNumber !== 'string') return '';
  return rawNumber.replace(/[\s\-_]/g, '').toUpperCase();
};

/**
 * Calculate the ISO 6346 Check Digit for the first 10 characters
 * @param {string} first10Chars 4 letters + 6 digits
 * @returns {number} Calculated check digit (0-9)
 */
export const calculateIsoCheckDigit = (first10Chars) => {
  if (!first10Chars || first10Chars.length < 10) {
    throw new Error('First 10 characters required to calculate ISO check digit.');
  }

  const clean = first10Chars.substring(0, 10).toUpperCase();
  let totalSum = 0;

  for (let i = 0; i < 10; i++) {
    const char = clean[i];
    const val = ISO_CHAR_VALUES[char];

    if (val === undefined) {
      throw new Error(`Invalid character '${char}' at index ${i} in container number.`);
    }

    totalSum += val * POSITION_MULTIPLIERS[i];
  }

  const remainder = totalSum % 11;
  // If remainder is 10, the check digit is 0
  return remainder === 10 ? 0 : remainder;
};

/**
 * Validate a full 11-character container number against ISO 6346 format and check digit
 * @param {string} containerNumber Full 11-char container number (e.g. ABCU1234567)
 * @returns {{ isValid: boolean, containerNumber: string, expectedCheckDigit?: number, actualCheckDigit?: number, error?: string }}
 */
export const validateIsoContainer = (containerNumber) => {
  const normalized = normalizeContainerNumber(containerNumber);

  // Format validation: Exactly 4 uppercase letters followed by 7 digits
  const isoFormatRegex = /^[A-Z]{4}\d{7}$/;

  if (!normalized || normalized.length !== 11) {
    return {
      isValid: false,
      containerNumber: normalized,
      error: 'Container number must be exactly 11 characters long (4 letters + 7 digits).',
    };
  }

  if (!isoFormatRegex.test(normalized)) {
    return {
      isValid: false,
      containerNumber: normalized,
      error: 'Invalid format. Container number must start with 4 letters followed by 7 digits.',
    };
  }

  const actualCheckDigit = parseInt(normalized[10], 10);
  const expectedCheckDigit = calculateIsoCheckDigit(normalized.substring(0, 10));

  if (actualCheckDigit !== expectedCheckDigit) {
    return {
      isValid: false,
      containerNumber: normalized,
      actualCheckDigit,
      expectedCheckDigit,
      error: `Check digit mismatch. Container ends with ${actualCheckDigit}, but calculated ISO check digit is ${expectedCheckDigit}.`,
    };
  }

  return {
    isValid: true,
    containerNumber: normalized,
    actualCheckDigit,
    expectedCheckDigit,
  };
};

export default {
  normalizeContainerNumber,
  calculateIsoCheckDigit,
  validateIsoContainer,
};
