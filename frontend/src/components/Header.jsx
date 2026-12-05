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
import Avatar from './Avatar.jsx';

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
    `rounded-xl px-3 py-1.5 text-sm font-medium transition-all whitespace-nowrap ${
      isActive
        ? 'bg-white text-indigo-700 shadow-xs ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-indigo-300 dark:ring-slate-700/80'
        : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100'
    }`;

  const mobileLinkClass = ({ isActive }) =>
    `rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
    }`;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/75 backdrop-blur-xl dark:border-slate-800/80 dark:bg-[#070b14]/80">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4">
        <div className="flex min-w-0 items-center gap-4">
          <Link
            to={user ? '/' : '/connexion'}
            className="group flex shrink-0 items-center gap-2.5 focus:outline-none"
          >
            <img
              src="/favicon.svg"
              alt=""
              className="h-9 w-9 shrink-0 rounded-xl shadow-sm shadow-indigo-600/25 transition-transform duration-200 group-hover:scale-105"
            />
            <div className="leading-tight">
              <span className="block bg-gradient-to-r from-indigo-600 via-indigo-700 to-violet-600 bg-clip-text text-lg font-extrabold tracking-tight text-transparent dark:from-indigo-400 dark:via-indigo-300 dark:to-violet-400">
                SAMSI
              </span>
              <span className="hidden text-[10px] font-semibold uppercase tracking-wider text-slate-400 sm:block dark:text-slate-500">
                Master IA
              </span>
            </div>
          </Link>

          {user ? (
            <nav
              className="hidden items-center gap-0.5 rounded-2xl border border-slate-200/80 bg-slate-100/75 p-1 lg:flex dark:border-slate-800/80 dark:bg-slate-900/75"
              aria-label="Navigation principale"
            >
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
                      className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1.5 text-[11px] font-bold text-white shadow-xs shadow-rose-600/30"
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
                    <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                    Admin
                  </span>
                </NavLink>
              )}
            </nav>
          ) : (
            <nav className="hidden items-center gap-1 md:flex" aria-label="Navigation">
              <NavLink to="/confidentialite" className={mobileLinkClass}>
                Confidentialité
              </NavLink>
            </nav>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {user ? (
            <>
              <Link
                to="/compte"
                title="Mon compte et données personnelles"
                className="hidden items-center gap-2.5 rounded-full border border-slate-200/80 bg-white/80 py-1 pl-1.5 pr-3 transition hover:border-indigo-300 hover:bg-white sm:flex dark:border-slate-800 dark:bg-slate-900/80 dark:hover:border-indigo-700"
              >
                <Avatar nom={user.nom} size="xs" />
                <span className="max-w-32 truncate text-xs font-semibold">{user.nom}</span>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${roleMeta.badgeClass}`}>
                  {roleMeta.label}
                </span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                title="Se déconnecter"
                aria-label="Déconnexion"
                className="hidden items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/70 px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 sm:inline-flex dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300 dark:hover:border-rose-900 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span className="hidden xl:inline">Déconnexion</span>
              </button>
            </>
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Link
                to="/connexion"
                className="rounded-xl px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Connexion
              </Link>
              <Link to="/inscription" className="btn-primary !py-2">
                Rejoindre
              </Link>
            </div>
          )}

          <button
            type="button"
            onClick={toggle}
            className="rounded-xl border border-transparent p-2 text-slate-600 transition hover:border-slate-200 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:text-slate-300 dark:hover:border-slate-800 dark:hover:bg-slate-800/80"
            aria-label={dark ? 'Activer le mode clair' : 'Activer le mode sombre'}
            title={dark ? 'Mode clair' : 'Mode sombre'}
          >
            {dark ? <Sun className="h-5 w-5" aria-hidden="true" /> : <Moon className="h-5 w-5" aria-hidden="true" />}
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className="relative rounded-xl p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label={menuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
            {!menuOpen && unreadDms > 0 && (
              <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-rose-600 ring-2 ring-white dark:ring-slate-900" />
            )}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="animate-fade-up border-t border-slate-200 bg-white/95 px-4 py-4 backdrop-blur-xl lg:hidden dark:border-slate-800 dark:bg-slate-900/95">
          {user ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar nom={user.nom} size="md" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">{user.nom}</p>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
                  </div>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${roleMeta.badgeClass}`}>
                  {roleMeta.label}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <NavLink to="/" end className={mobileLinkClass} onClick={() => setMenuOpen(false)}>
                  Accueil
                </NavLink>
                <NavLink to="/salons" className={mobileLinkClass} onClick={() => setMenuOpen(false)}>
                  <span className="inline-flex items-center gap-1.5">
                    <Hash className="h-4 w-4" aria-hidden="true" />
                    Salons
                  </span>
                </NavLink>
                <NavLink to="/messages" className={mobileLinkClass} onClick={() => setMenuOpen(false)}>
                  <span className="inline-flex w-full items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="h-4 w-4" aria-hidden="true" />
                      Messages
                    </span>
                    {unreadDms > 0 && (
                      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1.5 text-[11px] font-bold text-white">
                        {unreadDms}
                      </span>
                    )}
                  </span>
                </NavLink>
                <NavLink to="/fichiers" className={mobileLinkClass} onClick={() => setMenuOpen(false)}>
                  <span className="inline-flex items-center gap-1.5">
                    <FolderOpen className="h-4 w-4" aria-hidden="true" />
                    Fichiers
                  </span>
                </NavLink>
                <NavLink to="/annonces" className={mobileLinkClass} onClick={() => setMenuOpen(false)}>
                  <span className="inline-flex items-center gap-1.5">
                    <Megaphone className="h-4 w-4" aria-hidden="true" />
                    Annonces
                  </span>
                </NavLink>
                <NavLink to="/agenda" className={mobileLinkClass} onClick={() => setMenuOpen(false)}>
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-4 w-4" aria-hidden="true" />
                    Agenda
                  </span>
                </NavLink>
                {isAdmin && (
                  <NavLink to="/admin" className={mobileLinkClass} onClick={() => setMenuOpen(false)}>
                    <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                      <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                      Admin
                    </span>
                  </NavLink>
                )}
                <NavLink to="/compte" className={mobileLinkClass} onClick={() => setMenuOpen(false)}>
                  <span className="inline-flex items-center gap-1.5">
                    <User className="h-4 w-4" aria-hidden="true" />
                    Mon compte
                  </span>
                </NavLink>
                <NavLink to="/confidentialite" className={mobileLinkClass} onClick={() => setMenuOpen(false)}>
                  <span className="inline-flex items-center gap-1.5">
                    <Shield className="h-4 w-4" aria-hidden="true" />
                    Confidentialité
                  </span>
                </NavLink>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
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
                className="rounded-xl border border-slate-200 px-3 py-2.5 text-center text-sm font-semibold dark:border-slate-700"
              >
                Connexion
              </Link>
              <Link to="/inscription" onClick={() => setMenuOpen(false)} className="btn-primary">
                Rejoindre la classe
              </Link>
              <Link
                to="/confidentialite"
                onClick={() => setMenuOpen(false)}
                className="rounded-xl px-3 py-2 text-center text-sm text-slate-600 dark:text-slate-400"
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
