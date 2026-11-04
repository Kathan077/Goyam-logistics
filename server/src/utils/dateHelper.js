/**
 * Date and Time utilities for Goyam Logistics
 * Standardized for Indian Standard Time (Asia/Kolkata) and Container Retention rules.
 */

const TIMEZONE_IST = 'Asia/Kolkata';

/**
 * Format a Date object or timestamp into an IST human-readable string
 */
export const toISTString = (date = new Date()) => {
  if (!date) return null;
  const d = new Date(date);
  if (isNaN(d.getTime())) return null;

  return d.toLocaleString('en-IN', {
    timeZone: TIMEZONE_IST,
    hour12: true,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
};

/**
 * Format a Date object into DD/MM/YYYY in IST
 */
export const formatISTDate = (date) => {
  if (!date) return 'N/A';
  const d = new Date(date);
  if (isNaN(d.getTime())) return 'N/A';

  return d.toLocaleDateString('en-IN', {
    timeZone: TIMEZONE_IST,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
};

/**
 * Format a Date object into DD/MM/YYYY, hh:mm A in IST
 */
export const formatISTDateTime = (date) => {
  if (!date) return 'N/A';
  const d = new Date(date);
  if (isNaN(d.getTime())) return 'N/A';

  return d.toLocaleString('en-IN', {
    timeZone: TIMEZONE_IST,
    hour12: true,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

/**
 * Compute the Effective Date for Container Retention
 * Rule (SRS 6.2): Effective Date = Departure Date if entered, otherwise Planned Date.
 */
export const getEffectiveDate = (plannedDate, departureDate = null) => {
  if (departureDate) {
    const dep = new Date(departureDate);
    if (!isNaN(dep.getTime())) return dep;
  }
  return new Date(plannedDate);
};

/**
 * Calculate the Removal Date for Container Retention
 * Rule (SRS 6.2): Removal Date = Effective Date + Retention Days (default 30 days).
 */
export const calculateRemovalDate = (effectiveDate, retentionDays = 30) => {
  const eff = new Date(effectiveDate);
  if (isNaN(eff.getTime())) {
    throw new Error('Invalid effective date provided for retention calculation.');
  }

  const days = Math.max(30, Math.min(60, parseInt(retentionDays || 30, 10)));
  const removal = new Date(eff.getTime());
  removal.setDate(removal.getDate() + days);
  removal.setHours(23, 59, 59, 999); // Expire at the very end of the removal day
  return removal;
};

/**
 * Check if a document (licence, fitness, insurance, permit, PUC) is expiring within N days or already expired
 * Rule (SRS 9): Driver licence and vehicle document expiring in 30 days.
 */
export const isExpiringWithinDays = (expiryDate, thresholdDays = 30) => {
  if (!expiryDate) return false;
  const target = new Date(expiryDate);
  if (isNaN(target.getTime())) return false;

  const now = new Date();
  const diffMs = target.getTime() - now.getTime();
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  return diffDays <= thresholdDays;
};

/**
 * Check if a document is already expired
 */
export const isExpired = (expiryDate) => {
  if (!expiryDate) return false;
  const target = new Date(expiryDate);
  if (isNaN(target.getTime())) return false;
  return target.getTime() < Date.now();
};

/**
 * Check if Date A is strictly earlier than Date B (ignoring time if compareDateOnly is true)
 * Rule (SRS 8): Departure date cannot be earlier than the LR date.
 */
export const isDateBefore = (dateA, dateB, compareDateOnly = true) => {
  const dA = new Date(dateA);
  const dB = new Date(dateB);

  if (compareDateOnly) {
    dA.setHours(0, 0, 0, 0);
    dB.setHours(0, 0, 0, 0);
  }

  return dA.getTime() < dB.getTime();
};

/**
 * Get start of day in IST (00:00:00.000)
 */
export const startOfDay = (date = new Date()) => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
};

/**
 * Get end of day in IST (23:59:59.999)
 */
export const endOfDay = (date = new Date()) => {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
};

/**
 * Difference in full calendar days between two dates
 */
export const diffInDays = (startDate, endDate) => {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const diffMs = end.getTime() - start.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
};

export default {
  toISTString,
  getEffectiveDate,
  calculateRemovalDate,
  isExpiringWithinDays,
  isExpired,
  isDateBefore,
  startOfDay,
  endOfDay,
  diffInDays,
};
