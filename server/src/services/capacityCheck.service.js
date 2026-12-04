import { ApiError } from '../utils/customError.js';
import { ERROR_CODES } from '../constants/errorCodes.js';
import { TRUCK_SIZES } from '../constants/statuses.js';

/**
 * Extract physical length in feet from a size string
 * Normalizes '20 ft', '40 ft', and '40 ft HC' per SRS Section 5.4
 * @param {string} sizeString e.g. '20 ft', '40 ft', '40 ft HC'
 * @returns {number} 20 or 40
 */
export const parseLengthFeet = (sizeString) => {
  if (!sizeString || typeof sizeString !== 'string') return 0;
  const clean = sizeString.trim().toLowerCase();
  if (clean.includes('40')) return 40;
  if (clean.includes('20')) return 20;
  const numMatch = clean.match(/(\d+(?:\.\d+)?)/);
  return numMatch ? parseFloat(numMatch[1]) : 0;
};

/**
 * Evaluate physical truck capacity vs container row sizes
 * Rule (SRS Section 5.2): Sum of container sizes <= Truck size
 *
 * Matrix per SRS 5.3:
 * - 20 ft Truck: [20ft] Accepted, [20ft+20ft] Declined, [40ft] Declined
 * - 40 ft Truck: [40ft] Accepted, [20ft+20ft] Accepted, [40ft+20ft] Declined, [40ft+40ft] Declined
 *
 * @param {string} truckSize '20 ft' or '40 ft' or custom manual size
 * @param {Array<object|string>} containers Container rows or size strings
 * @returns {{ isValid: boolean, capacityFt: number, usedFt: number, remainingFt: number, error: string|null, metricsDisplay: string }}
 */
export const checkTruckCapacity = (truckSize, containers = []) => {
  const capacityFt = parseLengthFeet(truckSize);

  if (!capacityFt) {
    if (!truckSize || !String(truckSize).trim()) {
      return {
        isValid: false,
        capacityFt: 0,
        usedFt: 0,
        remainingFt: 0,
        error: `Invalid truck size: '${truckSize}'. Truck size is required.`,
        metricsDisplay: 'Capacity: 0 ft | Used: 0 ft | Remaining: 0 ft',
      };
    }
    return {
      isValid: !Array.isArray(containers) || containers.length <= 2,
      capacityFt: 0,
      usedFt: 0,
      remainingFt: 0,
      error: Array.isArray(containers) && containers.length > 2 ? 'An LR truck cannot carry more than 2 containers.' : null,
      metricsDisplay: `Custom Truck: ${String(truckSize).trim()}`,
    };
  }

  if (!Array.isArray(containers) || containers.length === 0) {
    return {
      isValid: true,
      capacityFt,
      usedFt: 0,
      remainingFt: capacityFt,
      error: null,
      metricsDisplay: `Capacity: ${capacityFt} ft | Used: 0 ft | Remaining: ${capacityFt} ft`,
    };
  }

  // An LR cannot carry more than 2 containers under any circumstance
  if (containers.length > 2) {
    return {
      isValid: false,
      capacityFt,
      usedFt: 0,
      remainingFt: 0,
      error: 'An LR truck cannot carry more than 2 containers.',
      metricsDisplay: `Capacity: ${capacityFt} ft | Used: 0 ft | Remaining: 0 ft`,
    };
  }

  // Calculate sum of all container lengths on this LR
  const usedFt = containers.reduce((sum, item) => {
    const sizeStr = typeof item === 'string' ? item : item.container_size;
    return sum + parseLengthFeet(sizeStr);
  }, 0);

  const remainingFt = capacityFt - usedFt;
  const isValid = remainingFt >= 0;

  const error = !isValid
    ? `Truck size is ${truckSize}. Total container size ${usedFt} ft exceeds the truck capacity.`
    : null;

  return {
    isValid,
    capacityFt,
    usedFt,
    remainingFt: Math.max(0, remainingFt),
    error,
    metricsDisplay: `Capacity: ${capacityFt} ft | Used: ${usedFt} ft | Remaining: ${Math.max(0, remainingFt)} ft`,
  };
};

/**
 * Assert truck capacity, throwing standardized ApiError if capacity check fails
 */
export const assertTruckCapacity = (truckSize, containers = []) => {
  const result = checkTruckCapacity(truckSize, containers);

  if (!result.isValid) {
    throw ApiError.badRequest(result.error, ERROR_CODES.CAPACITY_EXCEEDED, [
      {
        field: 'containers',
        message: result.error,
        metrics: {
          capacityFt: result.capacityFt,
          usedFt: result.usedFt,
          remainingFt: result.remainingFt,
        },
      },
    ]);
  }

  return result;
};

/**
 * Guard against duplicate container numbers on the exact same LR
 * Rule (SRS Section 6.4 Safeguard 6): The same container number cannot appear twice on the same LR.
 */
export const assertNoDuplicateContainersOnLR = (containers = []) => {
  if (!Array.isArray(containers) || containers.length <= 1) return;

  const seen = new Set();
  for (const c of containers) {
    const num = (typeof c === 'string' ? c : c.container_no || '').trim().toUpperCase();
    if (num) {
      if (seen.has(num)) {
        throw ApiError.badRequest(
          `The same container number '${num}' cannot appear twice on the same LR.`,
          ERROR_CODES.DUPLICATE_CONTAINER_ON_SAME_LR,
          [{ field: 'containers', message: `Duplicate container number on same LR: ${num}` }]
        );
      }
      seen.add(num);
    }
  }
};

/**
 * Determine truck size based on Vehicle Master lookup (SRS 5.1)
 * If vehicle is in master: size is auto-assigned from master and locked.
 * If not in master: employee-provided size is used.
 */
export const resolveTruckSize = (vehicleMasterDoc, manualTruckSize = TRUCK_SIZES.SIZE_40) => {
  if (vehicleMasterDoc && vehicleMasterDoc.truck_size) {
    return {
      truckSize: vehicleMasterDoc.truck_size,
      isFromMaster: true,
    };
  }

  return {
    truckSize: manualTruckSize || TRUCK_SIZES.SIZE_40,
    isFromMaster: false,
  };
};

export default {
  parseLengthFeet,
  checkTruckCapacity,
  assertTruckCapacity,
  assertNoDuplicateContainersOnLR,
  resolveTruckSize,
};
