import { useMemo, useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const CODE_TOKEN_RE =
  /(#[^\n]*|\/\/[^\n]*|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|\b(?:def|class|return|import|from|as|if|elif|else|for|while|in|not|and|or|True|False|None|try|except|with|yield|lambda|async|await|const|let|var|function|export|default|new|null|undefined|SELECT|FROM|WHERE|JOIN|GROUP|ORDER|BY)\b|\b\d+(?:\.\d+)?\b)/g;

function highlightCodeLine(code) {
  const tokens = code.split(CODE_TOKEN_RE);
  return tokens.map((tok, i) => {
    if (!tok) return null;
    if (tok.startsWith('#') || tok.startsWith('//')) {
      return (
        <span key={i} className="italic text-slate-400">
          {tok}
        </span>
      );
    }
    if ((tok.startsWith('"') && tok.endsWith('"')) || (tok.startsWith("'") && tok.endsWith("'"))) {
      return (
        <span key={i} className="text-emerald-300">
          {tok}
        </span>
      );
    }
    if (/^\d+(?:\.\d+)?$/.test(tok)) {
      return (
        <span key={i} className="text-amber-300">
          {tok}
        </span>
      );
    }
    if (
      /^(?:def|class|return|import|from|as|if|elif|else|for|while|in|not|and|or|True|False|None|try|except|with|yield|lambda|async|await|const|let|var|function|export|default|new|null|undefined|SELECT|FROM|WHERE|JOIN|GROUP|ORDER|BY)$/.test(
        tok,
      )
    ) {
      return (
        <span key={i} className="font-semibold text-indigo-300">
          {tok}
        </span>
      );
    }
    return <span key={i}>{tok}</span>;
  });
}

function CodeBlock({ lang, code }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* presse-papiers indisponible */
    }
  }

  return (
    <div className="my-2 overflow-hidden rounded-xl border border-slate-700/80 bg-slate-950 text-left text-xs text-slate-100 shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-3 py-1.5">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          {lang || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
          {copied ? 'Copié' : 'Copier'}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-[12px] leading-relaxed">
        <code>{highlightCodeLine(code)}</code>
      </pre>
    </div>
  );
}

/**
 * Découpe le texte en segments (blocs de code ```lang ... ``` vs texte courant).
 */
function splitBlocks(texte) {
  const blocks = [];
  const fenceRe = /```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;

  while ((match = fenceRe.exec(texte)) !== null) {
    if (match.index > lastIndex) {
      blocks.push({ type: 'text', content: texte.slice(lastIndex, match.index) });
    }
    blocks.push({
      type: 'code',
      lang: match[1] || '',
      content: match[2].replace(/\n$/, ''),
    });
    lastIndex = fenceRe.lastIndex;
  }

  if (lastIndex < texte.length) {
    blocks.push({ type: 'text', content: texte.slice(lastIndex) });
  }
  return blocks;
}

/**
 * Rend le texte enrichi d'un message sans jamais utiliser dangerouslySetInnerHTML (0 XSS) :
 * - Blocs de code ```python ... ``` colorés avec bouton Copier
 * - Code inline `...`
 * - Liens https:// / http:// cliquables (target="_blank" rel="noopener noreferrer")
 * - Mentions `@nom` surlignées
 */
export default function MessageText({ texte, memberNames = [], currentUserName = '', inverted = false }) {
  const blocks = useMemo(() => (texte ? splitBlocks(texte) : []), [texte]);

  const inlineRegex = useMemo(() => {
    const sortedNames = [...new Set(memberNames.filter(Boolean))].sort((a, b) => b.length - a.length);
    const mentionSource =
      sortedNames.length > 0
        ? `@(?:${sortedNames.map(escapeRegex).join('|')}|[\\p{L}0-9._-]+)`
        : '@[\\p{L}0-9._-]+';

    // Priorité : code inline `...`, puis URLs https?://, puis mentions @nom
    return new RegExp(
      '(`[^`\\n]+`|https?:\\/\\/[^\\s<>"]+?(?=[.,;:!?)\\]]*(?:\\s|$))|' + mentionSource + ')',
      'giu',
    );
  }, [memberNames]);

  const currentLower = currentUserName.toLowerCase();

  function renderInline(segment) {
    const parts = segment.split(inlineRegex);
    return parts.map((part, idx) => {
      if (!part) return null;

      // Code inline `...`
      if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
        return (
          <code
            key={idx}
            className={
              inverted
                ? 'rounded bg-white/20 px-1.5 py-0.5 font-mono text-[12px] text-white'
                : 'rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[12px] text-indigo-800 dark:bg-slate-800 dark:text-indigo-300'
            }
          >
            {part.slice(1, -1)}
          </code>
        );
      }

      // Lien cliquable sécurisé (http / https uniquement)
      if (/^https?:\/\//i.test(part)) {
        return (
          <a
            key={idx}
            href={part}
            target="_blank"
            rel="noopener noreferrer"
            className={
              inverted
                ? 'inline-flex items-center gap-0.5 break-all underline decoration-white/60 underline-offset-2 hover:decoration-white'
                : 'inline-flex items-center gap-0.5 break-all font-medium text-indigo-600 underline decoration-indigo-300 underline-offset-2 hover:text-indigo-700 dark:text-indigo-400 dark:decoration-indigo-700'
            }
          >
            <span>{part}</span>
            <ExternalLink className="inline h-3 w-3 shrink-0 opacity-80" aria-hidden="true" />
          </a>
        );
      }

      // Mention @nom
      if (part.startsWith('@') && part.length >= 2 && memberNames.length > 0) {
        const mentioned = part.slice(1).toLowerCase();
        const isMe =
          currentLower &&
          (mentioned === currentLower || currentLower.startsWith(`${mentioned} `));

        return (
          <span
            key={idx}
            className={
              inverted
                ? 'rounded bg-white/20 px-1 py-0.5 font-semibold text-white'
                : isMe
                  ? 'rounded bg-amber-100 px-1 py-0.5 font-semibold text-amber-900 dark:bg-amber-900/50 dark:text-amber-200'
                  : 'rounded bg-indigo-100 px-1 py-0.5 font-medium text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300'
            }
          >
            {part}
          </span>
        );
      }

      return <span key={idx}>{part}</span>;
    });
  }

  return (
    <div
      className={`text-sm leading-relaxed ${
        inverted ? 'text-white' : 'text-slate-800 dark:text-slate-100'
      }`}
    >
      {blocks.map((block, index) =>
        block.type === 'code' ? (
          <CodeBlock key={index} lang={block.lang} code={block.content} />
        ) : (
          <p key={index} className="whitespace-pre-wrap break-words">
            {renderInline(block.content)}
          </p>
        ),
      )}
    </div>
  );
}
