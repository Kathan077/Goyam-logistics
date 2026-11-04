/**
 * ISO 6346 Modulo-11 Container Number Validator
 * Standard format: 4 letters (3 letters owner code + 1 equipment identifier e.g. 'U') + 6 serial numbers + 1 check digit.
 * Example: MSKU9012456
 */
const letterValues = {
  A: 10, B: 12, C: 13, D: 14, E: 15, F: 16, G: 17, H: 18, I: 19, J: 20,
  K: 21, L: 23, M: 24, N: 25, O: 26, P: 27, Q: 28, R: 29, S: 30, T: 31,
  U: 32, V: 34, W: 35, X: 36, Y: 37, Z: 38
};

export const validateContainerNumber = (containerNo) => {
  if (!containerNo || typeof containerNo !== 'string') {
    return { isValid: false, reason: 'Container number is required' };
  }

  const clean = containerNo.trim().toUpperCase();

  if (clean.length !== 11) {
    return {
      isValid: false,
      reason: `Length must be exactly 11 characters (current: ${clean.length})`,
      normalized: clean
    };
  }

  const prefix = clean.substring(0, 4);
  const digits = clean.substring(4, 10);
  const checkDigitStr = clean.charAt(10);

  if (!/^[A-Z]{4}$/.test(prefix)) {
    return { isValid: false, reason: 'First 4 characters must be capital letters', normalized: clean };
  }

  if (!/^\d{6}$/.test(digits)) {
    return { isValid: false, reason: 'Characters 5-10 must be numeric digits', normalized: clean };
  }

  if (!/^\d$/.test(checkDigitStr)) {
    return { isValid: false, reason: '11th character must be a numeric check digit', normalized: clean };
  }

  // Calculate ISO 6346 check digit (Modulo 11)
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const char = clean.charAt(i);
    const val = i < 4 ? letterValues[char] : parseInt(char, 10);
    sum += val * Math.pow(2, i);
  }

  let calculatedCheckDigit = sum % 11;
  if (calculatedCheckDigit === 10) {
    calculatedCheckDigit = 0;
  }

  const actualCheckDigit = parseInt(checkDigitStr, 10);
  const matches = calculatedCheckDigit === actualCheckDigit;

  return {
    isValid: matches,
    normalized: clean,
    calculatedCheckDigit,
    actualCheckDigit,
    reason: matches
      ? 'Valid ISO 6346 Container Number'
      : `Check digit mismatch (expected: ${calculatedCheckDigit}, given: ${actualCheckDigit})`
  };
};

export default validateContainerNumber;
