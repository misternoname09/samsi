import { useMemo } from 'react';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Affiche le texte d'un message en mettant en évidence les mentions `@nom`
 * sans jamais injecter de HTML brut (protection XSS native React).
 */
export default function MessageText({ texte, memberNames = [], currentUserName = '' }) {
  const parts = useMemo(() => {
    if (!texte) return [];
    // Trie par longueur décroissante afin que "@Lucas Moreau" soit reconnu avant "@Lucas"
    const sortedNames = [...new Set(memberNames.filter(Boolean))].sort((a, b) => b.length - a.length);
    const patternSource =
      sortedNames.length > 0
        ? `@(?:${sortedNames.map(escapeRegex).join('|')}|[\\p{L}0-9._-]+)`
        : '@[\\p{L}0-9._-]+';

    const regex = new RegExp(`(${patternSource})`, 'giu');
    return texte.split(regex);
  }, [texte, memberNames]);

  const currentLower = currentUserName.toLowerCase();

  return (
    <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800 dark:text-slate-100">
      {parts.map((part, index) => {
        if (!part.startsWith('@') || part.length < 2) {
          return <span key={index}>{part}</span>;
        }
        const mentioned = part.slice(1).toLowerCase();
        const isMe =
          currentLower &&
          (mentioned === currentLower || currentLower.startsWith(`${mentioned} `));

        return (
          <span
            key={index}
            className={
              isMe
                ? 'rounded bg-amber-100 px-1 py-0.5 font-semibold text-amber-900 dark:bg-amber-900/50 dark:text-amber-200'
                : 'rounded bg-indigo-100 px-1 py-0.5 font-medium text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300'
            }
          >
            {part}
          </span>
        );
      })}
    </p>
  );
}
