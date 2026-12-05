import { createReadStream, existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { AppError } from '../utils/AppError.js';

/**
 * Implémentation locale sur disque du contrat StorageProvider.
 * Utilise des clés opaques et vérifie systématiquement que le chemin résolu
 * reste dans `baseDir` (protection contre la traversée de répertoires).
 */
export class DiskStorage {
  constructor(baseDir) {
    this.baseDir = path.resolve(baseDir);
  }

  _resolveSafePath(key) {
    const normalized = String(key ?? '').replace(/\\/g, '/').replace(/^\/+/, '');
    if (!normalized || normalized.includes('..') || normalized.includes('\0')) {
      throw AppError.badRequest('Clé de stockage invalide.');
    }
    const target = path.resolve(this.baseDir, normalized);
    const relative = path.relative(this.baseDir, target);
    if (relative.startsWith('..') || path.isAbsolute(relative)) {
      throw AppError.forbidden('Accès fichier hors du répertoire autorisé.');
    }
    return target;
  }

  async save({ key, buffer }) {
    const target = this._resolveSafePath(key);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, buffer);
    return key;
  }

  async getStream(key) {
    const target = this._resolveSafePath(key);
    if (!existsSync(target)) {
      throw AppError.notFound('Fichier introuvable dans le stockage.');
    }
    return createReadStream(target);
  }

  async delete(key) {
    const target = this._resolveSafePath(key);
    await rm(target, { force: true });
  }
}
