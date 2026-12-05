import { EyeOff } from 'lucide-react';

const GRADIENTS = [
  'from-indigo-500 to-violet-600',
  'from-sky-500 to-indigo-600',
  'from-emerald-500 to-teal-600',
  'from-violet-500 to-fuchsia-600',
  'from-amber-500 to-orange-600',
  'from-rose-500 to-pink-600',
  'from-cyan-500 to-blue-600',
  'from-teal-500 to-emerald-600',
];

function hashString(str = '') {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) {
    h = (h * 31 + str.charCodeAt(i)) >>> 0;
  }
  return h;
}

function getInitials(nom) {
  if (!nom) return '?';
  return nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

const SIZE_CLASSES = {
  xs: 'h-7 w-7 text-[11px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-9 w-9 text-xs',
  lg: 'h-11 w-11 text-sm',
};

const DOT_CLASSES = {
  xs: 'h-2 w-2',
  sm: 'h-2.5 w-2.5',
  md: 'h-2.5 w-2.5',
  lg: 'h-3 w-3',
};

/**
 * Avatar initiales avec dégradé harmonieux déterministe par personne,
 * mode anonyme et indicateur de présence « En ligne » optionnel.
 */
export default function Avatar({ nom, anonyme = false, online = false, size = 'md', className = '' }) {
  const sizeCls = SIZE_CLASSES[size] ?? SIZE_CLASSES.md;
  const dotCls = DOT_CLASSES[size] ?? DOT_CLASSES.md;

  if (anonyme) {
    return (
      <div
        className={`relative flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-slate-600 to-slate-800 text-white shadow-xs ring-2 ring-white/60 dark:from-slate-700 dark:to-slate-900 dark:ring-slate-900 ${sizeCls} ${className}`}
      >
        <EyeOff className="h-4 w-4" aria-hidden="true" />
      </div>
    );
  }

  const grad = GRADIENTS[hashString(nom) % GRADIENTS.length];
  return (
    <div
      className={`relative flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-bold text-white shadow-xs ring-2 ring-white/70 dark:ring-slate-900 ${grad} ${sizeCls} ${className}`}
    >
      {getInitials(nom)}
      {online && (
        <span
          title="En ligne"
          aria-label="En ligne"
          className={`absolute -bottom-0.5 -right-0.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900 ${dotCls}`}
        />
      )}
    </div>
  );
}
