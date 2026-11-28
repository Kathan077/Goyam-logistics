/**
 * Mandatory Container Number Format Validator
 * Rule (Document Section 2.7):
 * - First 4 characters: English alphabets (A-Z)
 * - Next 7 characters: Numeric digits (0-9)
 * - Total length: exactly 11 characters (e.g. ABCD1234567)
 */

export const normalizeContainerNo = (rawValue) => {
  if (!rawValue || typeof rawValue !== 'string') return '';
  return rawValue.trim().toUpperCase();
};

export const validateContainerNumber = (containerNo) => {
  if (!containerNo || typeof containerNo !== 'string') {
    return { isValid: false, reason: 'Container number is required', normalized: '' };
  }

  const clean = containerNo.trim().toUpperCase();

  if (clean.length !== 11) {
    return {
      isValid: false,
      reason: `Length must be exactly 11 characters (current: ${clean.length}). Format: 4 letters + 7 digits (e.g. ABCD1234567)`,
      normalized: clean,
    };
  }

  const prefix = clean.substring(0, 4);
  const digits = clean.substring(4, 11);

  if (!/^[A-Z]{4}$/.test(prefix)) {
    return {
      isValid: false,
      reason: 'First 4 characters must contain only English alphabets (A-Z)',
      normalized: clean,
    };
  }

  if (!/^\d{7}$/.test(digits)) {
    return {
      isValid: false,
      reason: 'Remaining 7 characters must contain only numeric digits (0-9)',
      normalized: clean,
    };
  }

  return {
    isValid: true,
    normalized: clean,
    reason: 'Valid Container Number (4 Letters + 7 Digits)',
  };
};

export const validateContainerFormat = (rawValue) => {
  const normalized = normalizeContainerNo(rawValue);
  if (!normalized) {
    return { isValid: null, normalized: '', error: null };
  }
  const result = validateContainerNumber(normalized);
  return {
    isValid: result.isValid,
    normalized: result.normalized,
    error: result.isValid ? null : result.reason,
  };
};

export default validateContainerNumber;
