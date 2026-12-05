import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Calendar,
  FolderOpen,
  Hash,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  Moon,
  Shield,
  ShieldAlert,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useTheme } from '../hooks/useTheme.js';
import { useAuth } from '../hooks/useAuth.js';
import { useUnreadDms } from '../hooks/useUnreadDms.js';
import { getRoleMeta } from '../lib/roles.js';

export default function Header() {
  const { theme, toggle } = useTheme();
  const { user, logout } = useAuth();
  const unreadDms = useUnreadDms(user?.id);
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const dark = theme === 'dark';
  const roleMeta = user ? getRoleMeta(user.role) : null;
  const isAdmin = user?.role === 'ADMIN';

  async function handleLogout() {
    setMenuOpen(false);
    await logout();
    navigate('/connexion', { replace: true });
  }

  const navLinkClass = ({ isActive }) =>
    `rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors whitespace-nowrap ${
      isActive
        ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
    }`;

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/85 backdrop-blur dark:border-slate-800 dark:bg-slate-900/85">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link to={user ? '/' : '/connexion'} className="flex shrink-0 items-center gap-2 focus:outline-none">
            <img src="/favicon.svg" alt="" className="h-8 w-8 shrink-0" />
            <span className="text-lg font-bold tracking-wide">SAMSI</span>
          </Link>

          <nav className="hidden items-center gap-0.5 lg:flex" aria-label="Navigation principale">
            {user ? (
              <>
                <NavLink to="/" end className={navLinkClass}>
                  Accueil
                </NavLink>
                <NavLink to="/salons" className={navLinkClass}>
                  Salons
                </NavLink>
                <NavLink to="/messages" className={navLinkClass}>
                  <span className="inline-flex items-center gap-1.5">
                    Messages
                    {unreadDms > 0 && (
                      <span
                        className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1.5 text-[11px] font-bold text-white"
                        aria-label={`${unreadDms} messages non lus`}
                      >
                        {unreadDms}
                      </span>
                    )}
                  </span>
                </NavLink>
                <NavLink to="/fichiers" className={navLinkClass}>
                  Fichiers
                </NavLink>
                <NavLink to="/annonces" className={navLinkClass}>
                  Annonces
                </NavLink>
                <NavLink to="/agenda" className={navLinkClass}>
                  Agenda
                </NavLink>
                {isAdmin && (
                  <NavLink to="/admin" className={navLinkClass}>
                    <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                      <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                      Admin
                    </span>
                  </NavLink>
                )}
              </>
            ) : (
              <NavLink to="/confidentialite" className={navLinkClass}>
                Confidentialité
              </NavLink>
            )}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {user ? (
            <>
              <Link
                to="/compte"
                title="Mon compte et données personnelles"
                className="hidden items-center gap-2 rounded-lg px-2 py-1 hover:bg-slate-100 sm:flex dark:hover:bg-slate-800"
              >
                <span className="max-w-36 truncate text-sm font-medium">{user.nom}</span>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${roleMeta.badgeClass}`}>
                  {roleMeta.label}
                </span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                title="Se déconnecter"
                aria-label="Déconnexion"
                className="hidden items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 sm:inline-flex dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span className="hidden xl:inline">Déconnexion</span>
              </button>
            </>
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Link
                to="/connexion"
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Connexion
              </Link>
              <Link
                to="/inscription"
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
              >
                Inscription
              </Link>
            </div>
          )}

          <button
            type="button"
            onClick={toggle}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label={dark ? 'Activer le mode clair' : 'Activer le mode sombre'}
            title={dark ? 'Mode clair' : 'Mode sombre'}
          >
            {dark ? <Sun className="h-5 w-5" aria-hidden="true" /> : <Moon className="h-5 w-5" aria-hidden="true" />}
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label={menuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
            {!menuOpen && unreadDms > 0 && (
              <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-rose-600" />
            )}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden dark:border-slate-800 dark:bg-slate-900">
          {user ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold">{user.nom}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
                </div>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${roleMeta.badgeClass}`}>
                  {roleMeta.label}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <NavLink to="/" end className={navLinkClass} onClick={() => setMenuOpen(false)}>
                  Accueil
                </NavLink>
                <NavLink to="/salons" className={navLinkClass} onClick={() => setMenuOpen(false)}>
                  <span className="inline-flex items-center gap-1.5">
                    <Hash className="h-4 w-4" aria-hidden="true" />
                    Salons
                  </span>
                </NavLink>
                <NavLink to="/messages" className={navLinkClass} onClick={() => setMenuOpen(false)}>
                  <span className="inline-flex w-full items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="h-4 w-4" aria-hidden="true" />
                      Messages privés
                    </span>
                    {unreadDms > 0 && (
                      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1.5 text-[11px] font-bold text-white">
                        {unreadDms}
                      </span>
                    )}
                  </span>
                </NavLink>
                <NavLink to="/fichiers" className={navLinkClass} onClick={() => setMenuOpen(false)}>
                  <span className="inline-flex items-center gap-1.5">
                    <FolderOpen className="h-4 w-4" aria-hidden="true" />
                    Fichiers
                  </span>
                </NavLink>
                <NavLink to="/annonces" className={navLinkClass} onClick={() => setMenuOpen(false)}>
                  <span className="inline-flex items-center gap-1.5">
                    <Megaphone className="h-4 w-4" aria-hidden="true" />
                    Annonces & publications
                  </span>
                </NavLink>
                <NavLink to="/agenda" className={navLinkClass} onClick={() => setMenuOpen(false)}>
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-4 w-4" aria-hidden="true" />
                    Agenda
                  </span>
                </NavLink>
                {isAdmin && (
                  <NavLink to="/admin" className={navLinkClass} onClick={() => setMenuOpen(false)}>
                    <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                      <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                      Administration & supervision
                    </span>
                  </NavLink>
                )}
                <NavLink to="/compte" className={navLinkClass} onClick={() => setMenuOpen(false)}>
                  <span className="inline-flex items-center gap-1.5">
                    <User className="h-4 w-4" aria-hidden="true" />
                    Mon compte
                  </span>
                </NavLink>
                <NavLink to="/confidentialite" className={navLinkClass} onClick={() => setMenuOpen(false)}>
                  <span className="inline-flex items-center gap-1.5">
                    <Shield className="h-4 w-4" aria-hidden="true" />
                    Confidentialité
                  </span>
                </NavLink>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Déconnexion
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <Link
                to="/connexion"
                onClick={() => setMenuOpen(false)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-center text-sm font-medium dark:border-slate-700"
              >
                Connexion
              </Link>
              <Link
                to="/inscription"
                onClick={() => setMenuOpen(false)}
                className="rounded-lg bg-indigo-600 px-3 py-2 text-center text-sm font-medium text-white"
              >
                Inscription
              </Link>
              <Link
                to="/confidentialite"
                onClick={() => setMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-center text-sm text-slate-600 dark:text-slate-400"
              >
                Confidentialité
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
