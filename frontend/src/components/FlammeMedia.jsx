import { useEffect, useState } from 'react';
import { Flame, ImageOff, Video, X } from 'lucide-react';
import { getStoredToken } from '../lib/token.js';
import { isVideoFile } from '../lib/files.js';

export default function FlammeMedia({ message, fichier, onViewed }) {
  const [opening, setOpening] = useState(false);
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [url]);

  async function handleOpen() {
    if (opening || message.flammeViewed) return;
    setOpening(true);
    setError('');

    try {
      const token = getStoredToken();
      const res = await fetch(`/api/fichiers/${encodeURIComponent(fichier.id)}/download?inline=1`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? 'Impossible d’ouvrir cette flamme.');
      }

      const blob = await res.blob();
      setUrl(URL.createObjectURL(blob));
      setOpen(true);
      onViewed?.(message.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setOpening(false);
    }
  }

  if (message.flammeViewed && !open) {
    return (
      <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
        <Flame className="h-4 w-4" />
        Flamme déjà ouverte
      </div>
    );
  }

  const video = isVideoFile(fichier.type, fichier.nom);

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        disabled={opening}
        className="inline-flex items-center gap-2 rounded-xl border border-orange-300 bg-gradient-to-r from-orange-50 to-rose-50 px-3 py-2 text-xs font-semibold text-orange-800 shadow-xs transition hover:border-orange-400 hover:from-orange-100 hover:to-rose-100 disabled:opacity-60 dark:border-orange-800 dark:from-orange-950/50 dark:to-rose-950/50 dark:text-orange-200"
      >
        <Flame className={`h-4 w-4 ${opening ? 'animate-pulse' : ''}`} />
        {opening ? 'Ouverture…' : video ? 'Ouvrir la vidéo flamme' : 'Ouvrir la flamme'}
      </button>
      {error && (
        <p className="mt-1 inline-flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400">
          <ImageOff className="h-3.5 w-3.5" />
          {error}
        </p>
      )}

      {open && url && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Flamme"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 p-4"
          onClick={() => setOpen(false)}
        >
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Fermer la flamme"
            className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          <div
            className="flex max-h-[88dvh] max-w-[92vw] items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            {video ? (
              <video
                src={url}
                autoPlay
                playsInline
                controls
                className="max-h-[88dvh] max-w-[92vw] rounded-2xl bg-black"
              />
            ) : (
              <img
                src={url}
                alt="Flamme"
                className="max-h-[88dvh] max-w-[92vw] rounded-2xl object-contain"
              />
            )}
          </div>
          {video && (
            <div className="absolute bottom-5 inline-flex items-center gap-1.5 rounded-full bg-black/50 px-3 py-1 text-xs text-white">
              <Video className="h-3.5 w-3.5" />
              Une seule ouverture
            </div>
          )}
        </div>
      )}
    </>
  );
}
