import path from 'node:path';
import { AppError } from '../utils/AppError.js';

const ZIP_SIGNATURES = [
  [0x50, 0x4b, 0x03, 0x04],
  [0x50, 0x4b, 0x05, 0x06],
  [0x50, 0x4b, 0x07, 0x08],
];
const OLE2_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

function startsWithBytes(buffer, bytes) {
  if (!buffer || buffer.length < bytes.length) return false;
  for (let i = 0; i < bytes.length; i += 1) {
    if (buffer[i] !== bytes[i]) return false;
  }
  return true;
}

function isZip(buffer) {
  return ZIP_SIGNATURES.some((sig) => startsWithBytes(buffer, sig));
}

function isWebp(buffer) {
  return (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  );
}

function isMp4(buffer) {
  return buffer.length >= 12 && buffer.subarray(4, 8).toString('ascii') === 'ftyp';
}

function isWebm(buffer) {
  return (
    buffer.length >= 4 &&
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  );
}

function isGif(buffer) {
  if (buffer.length < 6) return false;
  const header = buffer.subarray(0, 6).toString('ascii');
  return header === 'GIF87a' || header === 'GIF89a';
}

/**
 * Liste blanche stricte des types autorisés :
 * PDF, Word (.doc, .docx), PowerPoint (.ppt, .pptx) et images sûres (PNG, JPG, GIF, WebP).
 * SVG est volontairement exclu afin d'éviter tout risque de script embarqué (XSS).
 */
export const ALLOWED_FILE_TYPES = Object.freeze({
  '.pdf': {
    mimes: ['application/pdf'],
    canonicalMime: 'application/pdf',
    checkSignature: (buf) => buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-',
  },
  '.doc': {
    mimes: ['application/msword', 'application/octet-stream'],
    canonicalMime: 'application/msword',
    checkSignature: (buf) => startsWithBytes(buf, OLE2_SIGNATURE),
  },
  '.docx': {
    mimes: [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/octet-stream',
    ],
    canonicalMime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    checkSignature: isZip,
  },
  '.ppt': {
    mimes: ['application/vnd.ms-powerpoint', 'application/octet-stream'],
    canonicalMime: 'application/vnd.ms-powerpoint',
    checkSignature: (buf) => startsWithBytes(buf, OLE2_SIGNATURE),
  },
  '.pptx': {
    mimes: [
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/octet-stream',
    ],
    canonicalMime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    checkSignature: isZip,
  },
  '.png': {
    mimes: ['image/png'],
    canonicalMime: 'image/png',
    checkSignature: (buf) => startsWithBytes(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
  '.jpg': {
    mimes: ['image/jpeg', 'image/jpg'],
    canonicalMime: 'image/jpeg',
    checkSignature: (buf) => startsWithBytes(buf, [0xff, 0xd8, 0xff]),
  },
  '.jpeg': {
    mimes: ['image/jpeg', 'image/jpg'],
    canonicalMime: 'image/jpeg',
    checkSignature: (buf) => startsWithBytes(buf, [0xff, 0xd8, 0xff]),
  },
  '.gif': {
    mimes: ['image/gif'],
    canonicalMime: 'image/gif',
    checkSignature: isGif,
  },
  '.webp': {
    mimes: ['image/webp'],
    canonicalMime: 'image/webp',
    checkSignature: isWebp,
  },
  '.mp4': {
    mimes: ['video/mp4'],
    canonicalMime: 'video/mp4',
    checkSignature: isMp4,
  },
  '.webm': {
    mimes: ['video/webm'],
    canonicalMime: 'video/webm',
    checkSignature: isWebm,
  },
});

export const ALLOWED_TYPES_MESSAGE =
  'Type de fichier non autorisé. Formats acceptés : PDF, Word (.doc, .docx), PowerPoint (.ppt, .pptx) et images (PNG, JPG, GIF, WebP).';

export const ALLOWED_FLAMME_TYPES_MESSAGE =
  'Type de flamme non autorisé. Formats acceptés : images (PNG, JPG, GIF, WebP) et vidéos courtes (MP4, WebM).';

/**
 * Assainit un nom de fichier fourni par le client :
 * supprime tout chemin relatif, caractères de contrôle et tronque à 160 caractères.
 */
export function sanitizeFilename(rawName) {
  let name = String(rawName ?? 'fichier');

  // Multer peut décoder les noms UTF-8 en latin1 selon le navigateur ; on restaure l'UTF-8 si valide.
  if (/[ÃÂâ]/.test(name)) {
    const recovered = Buffer.from(name, 'latin1').toString('utf8');
    if (!recovered.includes('\uFFFD')) {
      name = recovered;
    }
  }

  // Ne garde que le nom de base (bloque ../ ou C:\...)
  name = path.basename(name.replace(/\\/g, '/'));
  // Supprime les caractères de contrôle, guillemets et séparateurs dangereux
  name = name
    .replace(/[\p{Cc}<>:"/\\|?*]/gu, '_')
    .replace(/\s+/g, ' ')
    .trim();

  if (!name || name === '.' || name === '..') {
    return 'fichier';
  }
  if (name.length > 160) {
    const ext = path.extname(name);
    const stem = name.slice(0, 160 - ext.length);
    return `${stem}${ext}`;
  }
  return name;
}

/**
 * Valide un fichier uploadé (présence, taille, extension, type MIME et signature binaire).
 * Renvoie `{ safeName, extension, mimeType }`.
 */
export function validateUploadedFile(file, maxFileSizeBytes, options = {}) {
  if (!file || !file.buffer) {
    throw AppError.badRequest('Aucun fichier reçu.');
  }

  if (file.size === 0 || file.buffer.length === 0) {
    throw AppError.badRequest('Le fichier est vide.');
  }

  if (file.size > maxFileSizeBytes || file.buffer.length > maxFileSizeBytes) {
    const maxMb = Math.round(maxFileSizeBytes / (1024 * 1024));
    throw new AppError(413, `Le fichier dépasse la taille maximale autorisée de ${maxMb} Mo.`);
  }

  const safeName = sanitizeFilename(file.originalname);
  const extension = path.extname(safeName).toLowerCase();
  const rule = ALLOWED_FILE_TYPES[extension];

  if (!rule) {
    throw AppError.badRequest(options.flamme ? ALLOWED_FLAMME_TYPES_MESSAGE : ALLOWED_TYPES_MESSAGE);
  }

  if (options.flamme && !rule.canonicalMime.startsWith('image/') && !rule.canonicalMime.startsWith('video/')) {
    throw AppError.badRequest(ALLOWED_FLAMME_TYPES_MESSAGE);
  }

  if (!options.flamme && rule.canonicalMime.startsWith('video/')) {
    throw AppError.badRequest(ALLOWED_TYPES_MESSAGE);
  }

  const declaredMime = String(file.mimetype ?? '').toLowerCase();
  if (!rule.mimes.includes(declaredMime)) {
    throw AppError.badRequest(options.flamme ? ALLOWED_FLAMME_TYPES_MESSAGE : ALLOWED_TYPES_MESSAGE);
  }

  if (!rule.checkSignature(file.buffer)) {
    throw AppError.badRequest(
      'Le contenu binaire du fichier ne correspond pas à son format déclaré. Envoi refusé par sécurité.',
    );
  }

  return {
    safeName,
    extension,
    mimeType: rule.canonicalMime,
  };
}
