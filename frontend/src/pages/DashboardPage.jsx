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
  Radio,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import { useUnreadDms } from '../hooks/useUnreadDms.js';
import { api } from '../lib/api.js';
import { socket } from '../lib/socket.js';
import { getRoleMeta } from '../lib/roles.js';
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

export default function DashboardPage() {
  const { user } = useAuth();
  const unreadDms = useUnreadDms(user.id);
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

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:py-8">
      {/* Bandeau de bienvenue & raccourcis */}
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold">Bonjour, {user.nom}</h1>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${roleMeta.badgeClass}`}>
              {roleMeta.label}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Classe : <strong className="font-semibold text-slate-900 dark:text-slate-100">{user.classe?.nom}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
          <Link
            to="/salons"
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Hash className="h-3.5 w-3.5" aria-hidden="true" />
            Salons
          </Link>
          <Link
            to="/messages"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <Mail className="h-3.5 w-3.5" aria-hidden="true" />
            Messages
            {unreadDms > 0 && (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                {unreadDms}
              </span>
            )}
          </Link>
          <Link
            to="/fichiers"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
            Fichiers
          </Link>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 ${
              rtConnected
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            {rtConnected ? 'En direct' : 'Connexion…'}
          </span>
        </div>
      </section>

      {/* Rappel de la veille */}
      {rappelsVeille.length > 0 && (
        <section className="flex flex-col gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 sm:flex-row sm:items-center sm:justify-between dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <div className="flex items-start gap-2.5 text-sm">
            <Bell className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
            <div>
              <p className="font-semibold">Rappel — échéance imminente</p>
              <p className="text-xs opacity-90">
                {rappelsVeille.map((e) => `${e.titre} (${formatShortDate(e.date)})`).join(' · ')}
              </p>
            </div>
          </div>
          <Link
            to="/agenda"
            className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-amber-900 underline hover:opacity-80 dark:text-amber-200"
          >
            Voir l’agenda
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </section>
      )}

      {/* Annonces épinglées + 3 prochaines échéances */}
      <div className="grid gap-6 lg:grid-cols-5">
        <section className="rounded-2xl border border-indigo-200/80 bg-white p-5 shadow-sm lg:col-span-3 dark:border-indigo-900/60 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Pin className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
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
            <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
              Aucune annonce épinglée pour le moment.
            </p>
          ) : (
            <div className="mt-3 space-y-3">
              {pinnedAnnonces.map((a) => (
                <article
                  key={a.id}
                  className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3.5 dark:border-indigo-950 dark:bg-indigo-950/30"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                      <Megaphone className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                      {a.titre}
                    </h3>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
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
                  <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    {a.texte}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Calendar className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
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
            <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">Aucune échéance à venir.</p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {prochainesEcheances.map((ev) => (
                <li
                  key={ev.id}
                  className={`rounded-xl border p-3 ${
                    ev.rappelVeille
                      ? 'border-amber-300 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/30'
                      : 'border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-950/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold">{ev.titre}</p>
                    {ev.rappelVeille && (
                      <span className="shrink-0 rounded-full bg-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-950 dark:bg-amber-900 dark:text-amber-100">
                        Bientôt
                      </span>
                    )}
                  </div>
                  <p className="mt-1 flex items-center gap-1 text-xs capitalize text-indigo-700 dark:text-indigo-400">
                    <Clock className="h-3 w-3 shrink-0" />
                    {formatShortDate(ev.date)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Droits + Membres de la classe */}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-1 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <ShieldCheck className="h-5 w-5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            Vos droits ({roleMeta.label})
          </h2>
          <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300">
            {roleMeta.droits.map((droit) => (
              <li key={droit} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500" />
                <span>{droit}</span>
              </li>
            ))}
          </ul>

          {inviteCode && (
            <div className="mt-5 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 dark:border-indigo-900/60 dark:bg-indigo-950/30">
              <p className="text-xs font-semibold uppercase tracking-wide text-indigo-800 dark:text-indigo-300">
                Code d’invitation de la classe
              </p>
              <div className="mt-2 flex items-center justify-between gap-2">
                <code className="font-mono text-sm font-bold text-indigo-950 dark:text-indigo-100">{inviteCode}</code>
                <button
                  type="button"
                  onClick={copyInviteLink}
                  className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-indigo-700 shadow-xs hover:bg-indigo-100 dark:bg-slate-900 dark:text-indigo-300 dark:hover:bg-slate-800"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Lien copié' : 'Copier le lien'}
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Users className="h-5 w-5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              Membres de la classe ({membres.length})
            </h2>
            <div className="flex items-center gap-3">
              {classeInfo?.compteurs && (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {classeInfo.compteurs.salons} salons · {classeInfo.compteurs.evenements} échéances
                </span>
              )}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setShowCreateUser((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Créer un compte
                </button>
              )}
            </div>
          </div>

          {isAdmin && showCreateUser && (
            <CreateUserForm
              onCancel={() => setShowCreateUser(false)}
              onCreated={(created) => {
                setMembres((prev) => [...prev, created]);
              }}
            />
          )}

          <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
            {membres.map((m) => {
              const meta = getRoleMeta(m.role);
              const isMe = m.id === user.id;
              return (
                <li key={m.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {m.nom} {isMe && <span className="text-xs text-slate-500">(vous)</span>}
                    </p>
                    {m.email && <p className="truncate text-xs text-slate-500 dark:text-slate-400">{m.email}</p>}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}>
                      {meta.label}
                    </span>
                    {!isMe && (
                      <Link
                        to={`/messages/${m.id}`}
                        title={`Envoyer un message privé à ${m.nom}`}
                        aria-label={`Envoyer un message privé à ${m.nom}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-400"
                      >
                        <Mail className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
