import { Booking } from '../models/Booking.model.js';
import { Setting } from '../models/Setting.model.js';
import { Notification } from '../models/Notification.model.js';
import notificationService from '../services/notification.service.js';
import { BOOKING_STATUS } from '../constants/statuses.js';
import { logger } from '../config/logger.js';

/**
 * Hourly Cut-off Approaching Alert Job
 * Rule (SRS Section 9):
 * Scans Confirmed and In-Progress bookings whose cut-off is approaching within 24 hours
 * with unassigned pending containers.
 */
export const runPendingBookingCutoffAlertJob = async () => {
  logger.info('[CRON JOB] Starting pending booking cut-off alert scan...');
  try {
    const settings = await Setting.getSettings();
    const thresholdHours = settings.cutoff_alert_hours || 24;

    const now = new Date();
    const thresholdDate = new Date(now.getTime() + thresholdHours * 60 * 60 * 1000);

    const activeBookings = await Booking.find({
      status: { $in: [BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.IN_PROGRESS] },
      cutoff_datetime: { $gte: now, $lte: thresholdDate },
    });

    let alertsRaised = 0;

    for (const booking of activeBookings) {
      // Calculate pending containers
      let pendingCount = 0;
      if (Array.isArray(booking.container_lines)) {
        for (const line of booking.container_lines) {
          pendingCount += Math.max(0, (line.quantity || 0) - (line.assigned_quantity || 0));
        }
      }

      if (pendingCount > 0) {
        // Prevent duplicate spam if alert was already created within last 6 hours
        const recentAlert = await Notification.findOne({
          type: 'CUTOFF_APPROACHING',
          reference_id: booking._id.toString(),
          createdAt: { $gte: new Date(now.getTime() - 6 * 60 * 60 * 1000) },
        });

        if (!recentAlert) {
          const hoursRemaining = Math.max(
            1,
            Math.round((new Date(booking.cutoff_datetime).getTime() - now.getTime()) / (1000 * 60 * 60))
          );

          await notificationService.createCutoffAlert(booking, hoursRemaining, pendingCount);
          alertsRaised++;
        }
      }
    }

    logger.info(`[CRON JOB] Cut-off alert scan finished. Raised ${alertsRaised} alert(s).`);
    return { alertsRaised };
  } catch (error) {
    logger.error(`[CRON JOB ERROR] Cut-off alert scan failed: ${error.message}`, { error });
  }
};

export default {
  runPendingBookingCutoffAlertJob,
};
