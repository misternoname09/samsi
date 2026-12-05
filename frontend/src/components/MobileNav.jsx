import { NavLink, useLocation } from 'react-router-dom';
import { Calendar, Hash, Home, Mail, Megaphone } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import { useUnreadDms } from '../hooks/useUnreadDms.js';

/**
 * Barre d'onglets basse style application mobile (affichée uniquement sur téléphone/tablette
 * hors fil de discussion actif pour laisser un maximum d'espace au clavier).
 */
export default function MobileNav() {
  const { user } = useAuth();
  const unreadDms = useUnreadDms(user?.id);
  const { pathname } = useLocation();

  if (!user) return null;

  // Masquée dans une conversation active sur mobile pour laisser la place à la zone de saisie
  const inActiveChat = /^\/(salons|messages)\/[^/]+/.test(pathname);
  if (inActiveChat) return null;

  const itemClass = ({ isActive }) =>
    `relative flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold transition ${
      isActive
        ? 'text-indigo-600 dark:text-indigo-400'
        : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
    }`;

  return (
    <nav
      aria-label="Navigation mobile"
      className="fixed inset-x-0 bottom-0 z-30 flex items-center border-t border-slate-200/90 bg-white/90 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden dark:border-slate-800/90 dark:bg-[#070b14]/90"
    >
      <NavLink to="/" end className={itemClass}>
        <Home className="h-5 w-5" aria-hidden="true" />
        <span>Accueil</span>
      </NavLink>
      <NavLink to="/salons" className={itemClass}>
        <Hash className="h-5 w-5" aria-hidden="true" />
        <span>Salons</span>
      </NavLink>
      <NavLink to="/messages" className={itemClass}>
        <span className="relative">
          <Mail className="h-5 w-5" aria-hidden="true" />
          {unreadDms > 0 && (
            <span className="absolute -right-2.5 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
              {unreadDms}
            </span>
          )}
        </span>
        <span>Messages</span>
      </NavLink>
      <NavLink to="/annonces" className={itemClass}>
        <Megaphone className="h-5 w-5" aria-hidden="true" />
        <span>Annonces</span>
      </NavLink>
      <NavLink to="/agenda" className={itemClass}>
        <Calendar className="h-5 w-5" aria-hidden="true" />
        <span>Agenda</span>
      </NavLink>
    </nav>
  );
}
