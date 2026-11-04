import cron from 'node-cron';
import { runContainerRetentionPurgeJob } from './containerRetentionPurge.job.js';
import { runDocExpiryAlertJob } from './docExpiryAlert.job.js';
import { runPendingBookingCutoffAlertJob } from './pendingBookingCutoffAlert.job.js';
import { runDatabaseBackupJob } from './databaseBackup.job.js';
import { logger } from '../config/logger.js';

let tasks = [];

/**
 * Initialize all automated cron schedules
 */
export const startScheduler = () => {
  logger.info('[SCHEDULER] Initializing automated background jobs...');

  // 1. Daily Midnight: Container Retention Purge (00:00 AM IST)
  // Rule (SRS Section 6.2 Rule 5): Purges expired containers for delivered/closed trips
  const retentionPurgeTask = cron.schedule('0 0 * * *', async () => {
    logger.info('[SCHEDULED TRIGGER] Executing midnight container retention purge...');
    await runContainerRetentionPurgeJob();
  });

  // 2. Daily 02:00 AM: Database Snapshot Backup (02:00 AM IST)
  const databaseBackupTask = cron.schedule('0 2 * * *', async () => {
    logger.info('[SCHEDULED TRIGGER] Executing scheduled database backup...');
    await runDatabaseBackupJob();
  });

  // 3. Daily 06:00 AM: Document Expiry Alert Scanner (06:00 AM IST)
  // Rule (SRS Section 9): Driver licences & Vehicle documents expiring in 30 days
  const docExpiryTask = cron.schedule('0 6 * * *', async () => {
    logger.info('[SCHEDULED TRIGGER] Executing document expiry alert scan...');
    await runDocExpiryAlertJob();
  });

  // 4. Hourly: Pending Booking Cut-off Approaching Scanner
  // Rule (SRS Section 9): Cut-off within 24h with pending containers
  const cutoffAlertTask = cron.schedule('0 * * * *', async () => {
    logger.info('[SCHEDULED TRIGGER] Executing hourly cut-off scanner...');
    await runPendingBookingCutoffAlertJob();
  });

  tasks = [retentionPurgeTask, databaseBackupTask, docExpiryTask, cutoffAlertTask];

  logger.info(`[SCHEDULER] Successfully started ${tasks.length} background cron schedules.`);
};

/**
 * Gracefully stop all cron jobs upon server shutdown
 */
export const stopScheduler = () => {
  logger.info('[SCHEDULER] Stopping all active cron schedules...');
  tasks.forEach((task) => task.stop());
  tasks = [];
};

export default {
  startScheduler,
  stopScheduler,
};
