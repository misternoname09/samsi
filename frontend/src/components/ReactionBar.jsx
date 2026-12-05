import { useState } from 'react';
import { SmilePlus } from 'lucide-react';
import { api } from '../lib/api.js';

const QUICK_EMOJIS = ['👍', '❤️', '😂', '🔥', '✅', '🎉', '👀', '🙏'];

/**
 * Barre de réactions emoji sous un message (salon ou message privé)
 * avec sélecteur rapide au clic et synchronisation en temps réel.
 */
export default function ReactionBar({ messageId, reactions = [], currentUserId, onUpdated, alignRight = false }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function toggleEmoji(emoji) {
    if (busy) return;
    setBusy(true);
    setOpen(false);
    try {
      const data = await api(`/reactions/${messageId}`, {
        method: 'POST',
        body: { emoji },
      });
      onUpdated?.(messageId, data.reactions);
    } catch {
      /* ignoré silencieusement */
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`relative mt-1.5 flex flex-wrap items-center gap-1 ${alignRight ? 'justify-end' : ''}`}>
      {reactions.map((r) => {
        const mine = r.parMoi || (Array.isArray(r.userIds) && r.userIds.includes(currentUserId));
        return (
          <button
            key={r.emoji}
            type="button"
            disabled={busy}
            onClick={() => toggleEmoji(r.emoji)}
            title={r.auteurs?.length ? r.auteurs.join(', ') : r.emoji}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold transition active:scale-95 ${
              mine
                ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                : 'border-slate-200 bg-white/90 text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <span>{r.emoji}</span>
            <span className="text-[11px]">{r.count}</span>
          </button>
        );
      })}

      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          title="Ajouter une réaction"
          aria-label="Ajouter une réaction"
          className={`inline-flex items-center justify-center rounded-full p-1 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 ${
            reactions.length === 0 ? 'opacity-70 sm:opacity-0 sm:group-hover:opacity-100' : ''
          }`}
        >
          <SmilePlus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        {open && (
          <div
            className={`absolute bottom-full z-20 mb-1 flex items-center gap-0.5 rounded-full border border-slate-200 bg-white px-2 py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900 ${
              alignRight ? 'right-0' : 'left-0'
            }`}
          >
            {QUICK_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => toggleEmoji(emoji)}
                className="rounded-full p-1 text-base transition hover:scale-125 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
