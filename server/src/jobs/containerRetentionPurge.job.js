import { executeContainerRetentionPurge } from '../services/containerRegister.service.js';
import { logger } from '../config/logger.js';

/**
 * Daily Midnight Container Retention Purge Job
 * Rule (SRS Section 6.2 Rule 5 & SRS 6.4 Safeguard 2, 4):
 * - Purges container records where Removal Date has passed AND LR is Delivered or Closed.
 * - Open trips (Created, Loaded, In Transit) stay blocked even after Removal Date.
 */
export const runContainerRetentionPurgeJob = async () => {
  logger.info('[CRON JOB] Starting daily container retention purge job...');
  try {
    const result = await executeContainerRetentionPurge();
    logger.info(
      `[CRON JOB] Container retention purge completed successfully: ${result.purgedCount} purged, ${result.skippedActiveTripsCount} skipped.`
    );
    return result;
  } catch (error) {
    logger.error(`[CRON JOB ERROR] Container retention purge failed: ${error.message}`, { error });
  }
};

export default {
  runContainerRetentionPurgeJob,
};
