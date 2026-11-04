import { DriverMaster } from '../models/DriverMaster.model.js';
import { VehicleMaster } from '../models/VehicleMaster.model.js';
import { Setting } from '../models/Setting.model.js';
import notificationService from '../services/notification.service.js';
import { isExpiringWithinDays, isExpired, diffInDays } from '../utils/dateHelper.js';
import { logger } from '../config/logger.js';

/**
 * Daily Driver & Vehicle Document Expiry Scanning Job
 * Rule (SRS Section 8 & Section 9):
 * Scans active drivers and vehicles for documents expiring within 30 days (or configured threshold)
 */
export const runDocExpiryAlertJob = async () => {
  logger.info('[CRON JOB] Starting daily document expiry alert scan...');
  try {
    const settings = await Setting.getSettings();
    const alertThresholdDays = settings.doc_expiry_alert_days || 30;

    let alertCount = 0;

    // 1. Scan Driver Licences
    const drivers = await DriverMaster.find({ isActive: true });
    for (const driver of drivers) {
      if (driver.licence_expiry) {
        const expiring = isExpiringWithinDays(driver.licence_expiry, alertThresholdDays);
        if (expiring) {
          const daysLeft = diffInDays(new Date(), driver.licence_expiry);
          await notificationService.createDocExpiryAlert({
            entityType: 'Driver',
            entityName: driver.name,
            docType: 'Driving Licence',
            expiryDate: driver.licence_expiry,
            daysRemaining: Math.max(0, daysLeft),
          });
          alertCount++;
        }
      }
    }

    // 2. Scan Vehicle Documents (Fitness, Insurance, Permit, PUC)
    const vehicles = await VehicleMaster.find({ isActive: true });
    for (const vehicle of vehicles) {
      const docFields = [
        { name: 'Fitness Certificate', date: vehicle.fitness_expiry },
        { name: 'Insurance Policy', date: vehicle.insurance_expiry },
        { name: 'Permit', date: vehicle.permit_expiry },
        { name: 'PUC Certificate', date: vehicle.puc_expiry },
      ];

      for (const doc of docFields) {
        if (doc.date && isExpiringWithinDays(doc.date, alertThresholdDays)) {
          const daysLeft = diffInDays(new Date(), doc.date);
          await notificationService.createDocExpiryAlert({
            entityType: 'Vehicle',
            entityName: vehicle.vehicle_number,
            docType: doc.name,
            expiryDate: doc.date,
            daysRemaining: Math.max(0, daysLeft),
          });
          alertCount++;
        }
      }
    }

    logger.info(`[CRON JOB] Document expiry scan completed. Raised ${alertCount} alert(s).`);
    return { alertCount };
  } catch (error) {
    logger.error(`[CRON JOB ERROR] Document expiry scan failed: ${error.message}`, { error });
  }
};

export default {
  runDocExpiryAlertJob,
};
