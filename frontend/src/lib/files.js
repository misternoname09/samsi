import { getStoredToken } from './token.js';

export const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024;
export const ACCEPT_FILES = '.pdf,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg,.gif,.webp';
export const ACCEPT_FLAMMES = '.png,.jpg,.jpeg,.gif,.webp,.mp4,.webm';
export const MAX_FLAMME_VIDEO_SECONDS = 15;

const ALLOWED_EXT_SET = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
]);

const FLAMME_EXT_SET = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.mp4',
  '.webm',
]);

export function formatFileSize(bytes) {
  if (typeof bytes !== 'number' || bytes < 0) return '0 o';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2).replace('.', ',')} Mo`;
}

export function isImageFile(type = '', nom = '') {
  if (String(type).toLowerCase().startsWith('image/')) return true;
  return /\.(png|jpe?g|gif|webp)$/i.test(String(nom));
}

export function isVideoFile(type = '', nom = '') {
  if (String(type).toLowerCase().startsWith('video/')) return true;
  return /\.(mp4|webm)$/i.test(String(nom));
}

export function getFileBadge(type = '', nom = '') {
  const lower = nom.toLowerCase();
  if (type === 'application/pdf' || lower.endsWith('.pdf')) {
    return { label: 'PDF', className: 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300' };
  }
  if (type.includes('word') || lower.endsWith('.doc') || lower.endsWith('.docx')) {
    return { label: 'Word', className: 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300' };
  }
  if (type.includes('powerpoint') || type.includes('presentation') || lower.endsWith('.ppt') || lower.endsWith('.pptx')) {
    return { label: 'PPT', className: 'bg-orange-100 text-orange-800 dark:bg-orange-950/70 dark:text-orange-300' };
  }
  if (type.startsWith('image/')) {
    return { label: 'Image', className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300' };
  }
  return { label: 'Fichier', className: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' };
}

/**
 * Pré-validation rapide côté navigateur (la validation de sécurité définitive
 * avec signature binaire est toujours appliquée côté serveur).
 */
export function validateFileClient(file) {
  if (!file) return 'Veuillez sélectionner un fichier.';
  if (file.size === 0) return 'Le fichier est vide.';
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return 'Le fichier dépasse la taille maximale autorisée de 20 Mo.';
  }

  function getVideoDuration(file) {
    return new Promise((resolve, reject) => {
      const video = document.createElement('video');
      const url = URL.createObjectURL(file);
      video.preload = 'metadata';
      video.onloadedmetadata = () => {
        const duration = video.duration;
        URL.revokeObjectURL(url);
        if (!Number.isFinite(duration)) {
          reject(new Error('Impossible de lire la durée de cette vidéo.'));
        } else {
          resolve(duration);
        }
      };
      video.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Cette vidéo est illisible.'));
      };
      video.src = url;
    });
  }

  export async function validateFlammeClient(file) {
    if (!file) return 'Veuillez sélectionner une image ou une vidéo.';
    if (file.size === 0) return 'Le fichier est vide.';
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return 'La flamme dépasse la taille maximale autorisée de 20 Mo.';
    }

    const dot = file.name.lastIndexOf('.');
    const ext = dot !== -1 ? file.name.slice(dot).toLowerCase() : '';
    if (!FLAMME_EXT_SET.has(ext)) {
      return 'Type de flamme non autorisé. Formats acceptés : images PNG/JPG/GIF/WebP et vidéos MP4/WebM.';
    }

    if (isVideoFile(file.type, file.name)) {
      try {
        const duration = await getVideoDuration(file);
        if (duration > MAX_FLAMME_VIDEO_SECONDS) {
          return `La vidéo doit durer au maximum ${MAX_FLAMME_VIDEO_SECONDS} secondes.`;
        }
      } catch (err) {
        return err.message;
      }
    }

    return null;
  }
  const dot = file.name.lastIndexOf('.');
  const ext = dot !== -1 ? file.name.slice(dot).toLowerCase() : '';
  if (!ALLOWED_EXT_SET.has(ext)) {
    return 'Type de fichier non autorisé. Formats acceptés : PDF, Word (.doc, .docx), PowerPoint (.ppt, .pptx) et images (PNG, JPG, GIF, WebP).';
  }
  return null;
}

/**
 * Télécharge un fichier via un appel fetch authentifié par en-tête Authorization
 * (sans jamais exposer le jeton JWT dans l'URL).
 */
export async function downloadAuthenticatedFile(fichierId, filename) {
  const token = getStoredToken();
  const res = await fetch(`/api/fichiers/${encodeURIComponent(fichierId)}/download`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.error ?? `Téléchargement impossible (erreur ${res.status}).`);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename || 'fichier';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
