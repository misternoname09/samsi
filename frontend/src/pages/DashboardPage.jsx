import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  Calendar,
  Check,
  Clock,
  Copy,
  Eye,
  FolderOpen,
  Hash,
  Mail,
  Megaphone,
  Pin,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import { useUnreadDms } from '../hooks/useUnreadDms.js';
import { useOnlineUsers } from '../hooks/useOnlineUsers.js';
import { api } from '../lib/api.js';
import { socket } from '../lib/socket.js';
import { getRoleMeta } from '../lib/roles.js';
import Avatar from '../components/Avatar.jsx';
import CreateUserForm from '../components/CreateUserForm.jsx';

function formatShortDate(iso) {
  return new Date(iso).toLocaleString('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getDateBadge(iso) {
  const d = new Date(iso);
  return {
    day: String(d.getDate()).padStart(2, '0'),
    month: d.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '').toUpperCase(),
  };
}

function formatCountdown(iso) {
  const diffHours = Math.round((new Date(iso).getTime() - Date.now()) / (1000 * 60 * 60));
  if (diffHours <= 0) return 'Maintenant';
  if (diffHours < 24) return `Dans ${diffHours} h`;
  const days = Math.ceil(diffHours / 24);
  if (days === 1) return 'Demain';
  return `Dans ${days} j`;
}

function getGreeting() {
  const h = new Date().getHours();
  return h >= 18 || h < 5 ? 'Bonsoir' : 'Bonjour';
}

export default function DashboardPage() {
  const { user } = useAuth();
  const unreadDms = useUnreadDms(user.id);
  const onlineIds = useOnlineUsers();
  const roleMeta = getRoleMeta(user.role);
  const isAdmin = user.role === 'ADMIN';

  const [membres, setMembres] = useState([]);
  const [classeInfo, setClasseInfo] = useState(null);
  const [pinnedAnnonces, setPinnedAnnonces] = useState([]);
  const [prochainesEcheances, setProchainesEcheances] = useState([]);
  const [rtConnected, setRtConnected] = useState(() => socket.connected);
  const [copied, setCopied] = useState(false);
  const [showCreateUser, setShowCreateUser] = useState(false);

  useEffect(() => {
    let active = true;

    const loadHomeData = () => {
      Promise.all([
        api('/classe/info'),
        api('/classe/membres'),
        api('/annonces?epinglees=true'),
        api('/evenements?prochains=3'),
      ])
        .then(([infoRes, membresRes, annRes, evRes]) => {
          if (!active) return;
          setClasseInfo(infoRes.classe);
          setMembres(membresRes.membres);
          setPinnedAnnonces(annRes.annonces);
          setProchainesEcheances(evRes.evenements);
        })
        .catch(() => {});
    };

    const refreshPinned = () => {
      api('/annonces?epinglees=true')
        .then((res) => {
          if (active) setPinnedAnnonces(res.annonces);
        })
        .catch(() => {});
    };

    const refreshUpcoming = () => {
      api('/evenements?prochains=3')
        .then((res) => {
          if (active) setProchainesEcheances(res.evenements);
        })
        .catch(() => {});
    };

    loadHomeData();

    const onConnect = () => setRtConnected(true);
    const onDisconnect = () => setRtConnected(false);

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('annonce:created', refreshPinned);
    socket.on('annonce:updated', refreshPinned);
    socket.on('annonce:deleted', refreshPinned);
    socket.on('evenement:created', refreshUpcoming);
    socket.on('evenement:updated', refreshUpcoming);
    socket.on('evenement:deleted', refreshUpcoming);

    return () => {
      active = false;
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('annonce:created', refreshPinned);
      socket.off('annonce:updated', refreshPinned);
      socket.off('annonce:deleted', refreshPinned);
      socket.off('evenement:created', refreshUpcoming);
      socket.off('evenement:updated', refreshUpcoming);
      socket.off('evenement:deleted', refreshUpcoming);
    };
  }, []);

  async function copyInviteLink() {
    const code = classeInfo?.codeInvitation ?? user.classe?.codeInvitation;
    if (!code) return;
    const link = `${window.location.origin}/inscription?code=${encodeURIComponent(code)}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* presse-papiers non disponible */
    }
  }

  const inviteCode = classeInfo?.codeInvitation ?? user.classe?.codeInvitation;
  const rappelsVeille = prochainesEcheances.filter((e) => e.rappelVeille);
  const firstName = user.nom.split(/\s+/)[0];

  return (
    <div className="animate-fade-up mx-auto max-w-6xl space-y-6 px-4 py-6 sm:py-8">
      {/* Bannière Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-indigo-700 to-violet-800 p-6 text-white shadow-xl shadow-indigo-900/20 sm:p-8">
        <div className="hero-grid pointer-events-none absolute inset-0 opacity-45" aria-hidden="true" />
        <div
          className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-fuchsia-400/25 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-sky-400/20 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur-md">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                {user.classe?.nom}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium backdrop-blur-md">
                <span
                  className={`h-2 w-2 rounded-full ${
                    rtConnected ? 'animate-pulse bg-emerald-400' : 'bg-slate-300'
                  }`}
                />
                {rtConnected ? 'Temps réel actif' : 'Connexion…'}
              </span>
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              {getGreeting()}, {firstName}
            </h1>
            <p className="max-w-xl text-sm text-indigo-100/90">
              Accédez en un clic aux discussions de la promo, aux fichiers de cours, aux annonces et aux prochaines
              échéances.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/salons"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-indigo-700 shadow-md shadow-indigo-950/20 transition hover:bg-indigo-50 active:scale-[0.98]"
            >
              <Hash className="h-4 w-4" aria-hidden="true" />
              Ouvrir les salons
            </Link>
            <Link
              to="/annonces"
              className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-white/20 active:scale-[0.98]"
            >
              <Megaphone className="h-4 w-4" aria-hidden="true" />
              Annonces & Mur
            </Link>
            {isAdmin && (
              <Link
                to="/admin"
                className="inline-flex items-center gap-2 rounded-xl border border-amber-300/40 bg-amber-400/20 px-4 py-2.5 text-sm font-semibold text-amber-100 backdrop-blur-md transition hover:bg-amber-400/30 active:scale-[0.98]"
              >
                <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                Supervision
              </Link>
            )}
          </div>
        </div>

        {/* 4 tuiles KPI cliquables */}
        <div className="relative mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Link
            to="/salons"
            className="group rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-md transition hover:bg-white/15"
          >
            <div className="flex items-center justify-between text-xs text-indigo-100/85">
              <span>Salons</span>
              <Hash className="h-4 w-4 opacity-80 transition group-hover:translate-x-0.5" />
            </div>
            <p className="mt-1.5 text-2xl font-extrabold">{classeInfo?.compteurs?.salons ?? '—'}</p>
            <p className="text-[11px] text-indigo-100/75">Discussions de groupe</p>
          </Link>

          <Link
            to="/messages"
            className="group rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-md transition hover:bg-white/15"
          >
            <div className="flex items-center justify-between text-xs text-indigo-100/85">
              <span>Messages privés</span>
              <Mail className="h-4 w-4 opacity-80" />
            </div>
            <p className="mt-1.5 flex items-baseline gap-2 text-2xl font-extrabold">
              <span>{unreadDms}</span>
              <span className="text-xs font-medium text-indigo-100/80">
                {unreadDms > 1 ? 'non lus' : 'non lu'}
              </span>
            </p>
            <p className="text-[11px] text-indigo-100/75">Messagerie directe 1-à-1</p>
          </Link>

          <Link
            to="/agenda"
            className="group rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-md transition hover:bg-white/15"
          >
            <div className="flex items-center justify-between text-xs text-indigo-100/85">
              <span>Prochaine échéance</span>
              <Calendar className="h-4 w-4 opacity-80" />
            </div>
            <p className="mt-1.5 truncate text-xl font-extrabold">
              {prochainesEcheances[0] ? formatCountdown(prochainesEcheances[0].date) : 'Aucune'}
            </p>
            <p className="truncate text-[11px] text-indigo-100/75">
              {prochainesEcheances[0]?.titre ?? 'Agenda à jour'}
            </p>
          </Link>

          <Link
            to="/fichiers"
            className="group rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-md transition hover:bg-white/15"
          >
            <div className="flex items-center justify-between text-xs text-indigo-100/85">
              <span>Promotion</span>
              <FolderOpen className="h-4 w-4 opacity-80" />
            </div>
            <p className="mt-1.5 text-2xl font-extrabold">{membres.length || '—'}</p>
            <p className="text-[11px] text-indigo-100/75">Membres · Accès fichiers</p>
          </Link>
        </div>
      </section>

      {/* Rappel avant échéance */}
      {rappelsVeille.length > 0 && (
        <section className="flex flex-col gap-3 rounded-2xl border border-amber-300/90 bg-gradient-to-r from-amber-50 via-amber-50/80 to-orange-50/70 p-4 text-amber-950 shadow-xs sm:flex-row sm:items-center sm:justify-between dark:border-amber-700/70 dark:from-amber-950/60 dark:via-amber-950/40 dark:to-orange-950/30 dark:text-amber-100">
          <div className="flex items-start gap-3 text-sm">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-200/80 text-amber-900 dark:bg-amber-900/70 dark:text-amber-200">
              <Bell className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <p className="font-bold">Rappel — échéance imminente</p>
              <p className="mt-0.5 text-xs opacity-90">
                {rappelsVeille.map((e) => `${e.titre} (${formatShortDate(e.date)})`).join(' · ')}
              </p>
            </div>
          </div>
          <Link
            to="/agenda"
            className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-amber-900/10 px-3 py-1.5 text-xs font-bold text-amber-950 transition hover:bg-amber-900/20 dark:bg-amber-400/15 dark:text-amber-200 dark:hover:bg-amber-400/25"
          >
            Voir l’agenda
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </section>
      )}

      {/* Annonces épinglées + 3 prochaines échéances */}
      <div className="grid gap-6 lg:grid-cols-5">
        <section className="surface-card p-5 sm:p-6 lg:col-span-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold tracking-tight">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600 dark:bg-indigo-950/80 dark:text-indigo-300">
                <Pin className="h-4 w-4" aria-hidden="true" />
              </span>
              Annonces épinglées
            </h2>
            <Link
              to="/annonces"
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Annonces & publications
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {pinnedAnnonces.length === 0 ? (
            <p className="mt-5 rounded-2xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
              Aucune annonce épinglée pour le moment.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {pinnedAnnonces.map((a) => (
                <article
                  key={a.id}
                  className="relative overflow-hidden rounded-2xl border border-indigo-200/70 bg-gradient-to-br from-indigo-50/80 via-white to-violet-50/40 p-4 transition hover:border-indigo-300 dark:border-indigo-900/60 dark:from-indigo-950/40 dark:via-slate-900 dark:to-violet-950/20"
                >
                  <div className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-indigo-500 to-violet-600" />
                  <div className="pl-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                        <Megaphone className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                        {a.titre}
                      </h3>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {a.anonyme && !isAdmin ? (
                          'Anonyme'
                        ) : a.anonyme && isAdmin ? (
                          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                            <Eye className="h-3 w-3" />
                            Anonyme ({a.auteur?.nom})
                          </span>
                        ) : (
                          a.auteur?.nom
                        )}
                      </span>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      {a.texte}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="surface-card p-5 sm:p-6 lg:col-span-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold tracking-tight">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-100 text-violet-600 dark:bg-violet-950/80 dark:text-violet-300">
                <Calendar className="h-4 w-4" aria-hidden="true" />
              </span>
              3 prochaines échéances
            </h2>
            <Link
              to="/agenda"
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Tout voir
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {prochainesEcheances.length === 0 ? (
            <p className="mt-5 rounded-2xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
              Aucune échéance à venir.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {prochainesEcheances.map((ev) => {
                const badge = getDateBadge(ev.date);
                return (
                  <li
                    key={ev.id}
                    className={`flex items-start gap-3.5 rounded-2xl border p-3 transition ${
                      ev.rappelVeille
                        ? 'border-amber-300/90 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/30'
                        : 'border-slate-200/80 bg-slate-50/60 hover:border-indigo-200 dark:border-slate-800 dark:bg-slate-950/40 dark:hover:border-indigo-900'
                    }`}
                  >
                    <div
                      className={`flex w-12 shrink-0 flex-col items-center justify-center rounded-xl py-1.5 text-center ${
                        ev.rappelVeille
                          ? 'bg-amber-500 text-white shadow-xs'
                          : 'bg-indigo-600 text-white shadow-xs'
                      }`}
                    >
                      <span className="text-[10px] font-bold tracking-wider opacity-90">{badge.month}</span>
                      <span className="text-lg font-extrabold leading-none">{badge.day}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-bold leading-snug">{ev.titre}</p>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            ev.rappelVeille
                              ? 'bg-amber-200 text-amber-950 dark:bg-amber-900 dark:text-amber-100'
                              : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300'
                          }`}
                        >
                          {formatCountdown(ev.date)}
                        </span>
                      </div>
                      <p className="mt-1 flex items-center gap-1 text-xs capitalize text-slate-500 dark:text-slate-400">
                        <Clock className="h-3 w-3 shrink-0" />
                        {formatShortDate(ev.date)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Droits + Annuaire des membres */}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="surface-card p-5 sm:p-6 lg:col-span-1">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold tracking-tight">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              Vos droits
            </h2>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${roleMeta.badgeClass}`}>
              {roleMeta.label}
            </span>
          </div>

          <ul className="mt-4 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
            {roleMeta.droits.map((droit) => (
              <li key={droit} className="flex items-start gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500" />
                <span className="leading-snug">{droit}</span>
              </li>
            ))}
          </ul>

          {inviteCode && (
            <div className="mt-6 rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50 to-violet-50/70 p-4 dark:border-indigo-900/70 dark:from-indigo-950/40 dark:to-violet-950/30">
              <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-800 dark:text-indigo-300">
                Code d’invitation de la classe
              </p>
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <code className="rounded-lg bg-white/80 px-2.5 py-1 font-mono text-sm font-bold text-indigo-950 shadow-2xs dark:bg-slate-900/90 dark:text-indigo-100">
                  {inviteCode}
                </code>
                <button
                  type="button"
                  onClick={copyInviteLink}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 active:scale-95"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copié !' : 'Copier le lien'}
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="surface-card p-5 sm:p-6 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold tracking-tight">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300">
                <Users className="h-4 w-4" aria-hidden="true" />
              </span>
              Membres de la classe ({membres.length})
              {onlineIds.size > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/70">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  {onlineIds.size} en ligne
                </span>
              )}
            </h2>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowCreateUser((v) => !v)}
                className="btn-primary !px-3.5 !py-1.5 !text-xs"
              >
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                Créer un compte
              </button>
            )}
          </div>

          {isAdmin && showCreateUser && (
            <CreateUserForm
              onCancel={() => setShowCreateUser(false)}
              onCreated={(created) => {
                setMembres((prev) => [...prev, created]);
              }}
            />
          )}

          <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
            {membres.map((m) => {
              const meta = getRoleMeta(m.role);
              const isMe = m.id === user.id;
              return (
                <div
                  key={m.id}
                  className="group flex items-center justify-between gap-2.5 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-3 transition hover:border-indigo-200 hover:bg-white dark:border-slate-800/90 dark:bg-slate-950/40 dark:hover:border-indigo-900 dark:hover:bg-slate-900"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar nom={m.nom} online={onlineIds.has(m.id)} size="md" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">
                        {m.nom} {isMe && <span className="text-xs font-normal text-slate-400">(vous)</span>}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}>
                          {meta.label}
                        </span>
                      </div>
                      {m.email && (
                        <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">{m.email}</p>
                      )}
                    </div>
                  </div>
                  {!isMe && (
                    <Link
                      to={`/messages/${m.id}`}
                      title={`Envoyer un message privé à ${m.nom}`}
                      aria-label={`Envoyer un message privé à ${m.nom}`}
                      className="shrink-0 rounded-xl border border-transparent p-2 text-slate-400 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:border-indigo-900 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-400"
                    >
                      <Mail className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
