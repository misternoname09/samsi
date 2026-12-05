import { useEffect, useState } from 'react';
import { Download, Expand, ImageOff, X } from 'lucide-react';
import { getStoredToken } from '../lib/token.js';
import { downloadAuthenticatedFile, formatFileSize } from '../lib/files.js';

// Cache en mémoire des blob URLs (clé = id du fichier) pour un affichage instantané
const blobUrlCache = new Map();
const pendingFetches = new Map();

function fetchAuthenticatedImage(fichierId) {
  if (blobUrlCache.has(fichierId)) {
    return Promise.resolve(blobUrlCache.get(fichierId));
  }
  if (pendingFetches.has(fichierId)) {
    return pendingFetches.get(fichierId);
  }

  const token = getStoredToken();
  const promise = fetch(`/api/fichiers/${encodeURIComponent(fichierId)}/download?inline=1`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
    .then((res) => {
      if (!res.ok) throw new Error('Image indisponible');
      return res.blob();
    })
    .then((blob) => {
      const url = URL.createObjectURL(blob);
      blobUrlCache.set(fichierId, url);
      return url;
    })
    .finally(() => {
      pendingFetches.delete(fichierId);
    });

  pendingFetches.set(fichierId, promise);
  return promise;
}

/**
 * Affiche directement une image partagée (authentifiée par JWT via fetch -> Blob)
 * avec agrandissement en plein écran (lightbox) au clic et téléchargement.
 */
export default function AuthenticatedImage({ fichier, variant = 'chat' }) {
  const [state, setState] = useState(() => {
    const cached = blobUrlCache.get(fichier.id);
    return cached
      ? { id: fichier.id, url: cached, failed: false }
      : { id: null, url: null, failed: false };
  });
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const src = state.id === fichier.id ? state.url : blobUrlCache.get(fichier.id) ?? null;
  const failed = state.id === fichier.id && state.failed;

  useEffect(() => {
    if (blobUrlCache.has(fichier.id)) return undefined;

    let active = true;
    fetchAuthenticatedImage(fichier.id)
      .then((url) => {
        if (active) setState({ id: fichier.id, url, failed: false });
      })
      .catch(() => {
        if (active) setState({ id: fichier.id, url: null, failed: true });
      });

    return () => {
      active = false;
    };
  }, [fichier.id]);

  useEffect(() => {
    if (!lightboxOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setLightboxOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxOpen]);

  function handleDownload(e) {
    e.stopPropagation();
    downloadAuthenticatedFile(fichier.id, fichier.nom).catch(() => {});
  }

  if (failed) {
    return (
      <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
        <ImageOff className="h-4 w-4" />
        <span>Impossible d’afficher {fichier.nom}</span>
      </div>
    );
  }

  const isThumb = variant === 'thumb';

  return (
    <>
      {isThumb ? (
        <button
          type="button"
          onClick={() => src && setLightboxOpen(true)}
          title={`Agrandir ${fichier.nom}`}
          className="group relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-2xs dark:border-slate-700 dark:bg-slate-800"
        >
          {src ? (
            <>
              <img
                src={src}
                alt={fichier.nom}
                className="h-full w-full object-cover transition duration-200 group-hover:scale-105"
              />
              <span className="absolute inset-0 flex items-center justify-center bg-black/0 transition group-hover:bg-black/30">
                <Expand className="h-4 w-4 text-white opacity-0 transition group-hover:opacity-100" />
              </span>
            </>
          ) : (
            <div className="h-full w-full animate-pulse bg-slate-200 dark:bg-slate-700" />
          )}
        </button>
      ) : (
        <div className="group relative inline-block max-w-full overflow-hidden rounded-2xl border border-slate-200/90 bg-slate-100 shadow-xs dark:border-slate-700/80 dark:bg-slate-950">
          {src ? (
            <>
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                className="block max-w-full focus:outline-none"
                title="Cliquer pour agrandir la photo"
              >
                <img
                  src={src}
                  alt={fichier.nom}
                  className="max-h-80 w-auto max-w-full object-contain transition duration-200 group-hover:brightness-95"
                />
              </button>
              <div className="flex items-center justify-between gap-2 border-t border-slate-200/80 bg-white/95 px-3 py-1.5 text-[11px] dark:border-slate-800 dark:bg-slate-900/95">
                <span className="min-w-0 truncate font-medium text-slate-700 dark:text-slate-200">
                  {fichier.nom}
                  {typeof fichier.taille === 'number' && (
                    <span className="ml-1.5 text-slate-400">({formatFileSize(fichier.taille)})</span>
                  )}
                </span>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setLightboxOpen(true)}
                    title="Agrandir"
                    aria-label={`Agrandir ${fichier.nom}`}
                    className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800 dark:hover:text-indigo-400"
                  >
                    <Expand className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleDownload}
                    title="Télécharger"
                    aria-label={`Télécharger ${fichier.nom}`}
                    className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800 dark:hover:text-indigo-400"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="h-44 w-64 animate-pulse bg-slate-200 dark:bg-slate-800" />
          )}
        </div>
      )}

      {/* Lightbox plein écran */}
      {lightboxOpen && src && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={fichier.nom}
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/90 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="mb-3 flex w-full max-w-4xl items-center justify-between gap-3 text-white"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{fichier.nom}</p>
              {typeof fichier.taille === 'number' && (
                <p className="text-xs text-slate-300">{formatFileSize(fichier.taille)}</p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/25"
              >
                <Download className="h-4 w-4" />
                Télécharger
              </button>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label="Fermer l’aperçu"
                className="rounded-xl bg-white/15 p-1.5 text-white transition hover:bg-white/25"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
          <img
            src={src}
            alt={fichier.nom}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[82dvh] max-w-full rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
    </>
  );
}
