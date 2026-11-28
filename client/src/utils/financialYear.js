/**
 * Financial Year Utilities (Document Section 2.3)
 * Allows manual selection of past, current, and future financial years without restriction.
 */

export const getCurrentFinancialYear = (referenceDate = new Date()) => {
  const d = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
  const year = d.getFullYear();
  const month = d.getMonth() + 1;
  const startYr = month >= 4 ? year : year - 1;
  const endYr = startYr + 1;
  return `${String(startYr).slice(-2)}-${String(endYr).slice(-2)}`;
};

export const getFinancialYearOptions = (currentSelection = '', pastCount = 2, futureCount = 5) => {
  const now = new Date();
  const curMonth = now.getMonth() + 1;
  const curStartYr = curMonth >= 4 ? now.getFullYear() : now.getFullYear() - 1;
  const currentFyCode = `${String(curStartYr).slice(-2)}-${String(curStartYr + 1).slice(-2)}`;

  const options = [];
  for (let offset = -pastCount; offset <= futureCount; offset++) {
    const startYr = curStartYr + offset;
    const endYr = startYr + 1;
    const code = `${String(startYr).slice(-2)}-${String(endYr).slice(-2)}`;
    let tag = '';
    if (code === currentFyCode) tag = ' (Current)';
    else if (offset > 0) tag = ' (Advance)';
    options.push({
      value: code,
      label: `FY ${startYr}-${String(endYr).slice(-2)}${tag}`,
    });
  }

  const trimmedSelection = (currentSelection || '').trim();
  if (trimmedSelection && !options.some((o) => o.value === trimmedSelection)) {
    options.push({
      value: trimmedSelection,
      label: `FY ${trimmedSelection}`,
    });
  }

  return options;
};

export default {
  getCurrentFinancialYear,
  getFinancialYearOptions,
};

