import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { logger } from '../config/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backupRootDir = path.resolve(__dirname, '../../backups');

/**
 * Daily Database Backup Job
 * Creates structured JSON collection snapshots of database state
 */
export const runDatabaseBackupJob = async () => {
  logger.info('[CRON JOB] Starting daily database backup job...');
  try {
    if (!fs.existsSync(backupRootDir)) {
      fs.mkdirSync(backupRootDir, { recursive: true });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupDir = path.join(backupRootDir, `backup-${timestamp}`);
    fs.mkdirSync(backupDir, { recursive: true });

    const collections = await mongoose.connection.db.listCollections().toArray();
    let totalDocsExported = 0;

    for (const col of collections) {
      const data = await mongoose.connection.db.collection(col.name).find().toArray();
      const filePath = path.join(backupDir, `${col.name}.json`);
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
      totalDocsExported += data.length;
    }

    logger.info(
      `[CRON JOB] Database backup completed: ${collections.length} collections, ${totalDocsExported} documents saved to ${backupDir}.`
    );

    return { backupDir, collectionsCount: collections.length, totalDocsExported };
  } catch (error) {
    logger.error(`[CRON JOB ERROR] Database backup failed: ${error.message}`, { error });
  }
};

export default {
  runDatabaseBackupJob,
};
