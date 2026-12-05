import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config/env.js';
import { DiskStorage } from './DiskStorage.js';
import { S3Storage } from './S3Storage.js';

const backendRoot = fileURLToPath(new URL('../..', import.meta.url));

/**
 * Fabrique de fournisseur de stockage (DiskStorage en dev, S3Storage en prod S3).
 */
export function createStorageProvider(storageConfig = config.storage) {
  if (storageConfig.driver === 's3') {
    return new S3Storage(storageConfig.s3);
  }
  const baseDir = path.isAbsolute(storageConfig.uploadDir)
    ? storageConfig.uploadDir
    : path.resolve(backendRoot, storageConfig.uploadDir);
  return new DiskStorage(baseDir);
}

export const storage = createStorageProvider();
