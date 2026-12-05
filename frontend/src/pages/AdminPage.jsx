import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Hash,
  Mail,
  RefreshCw,
  Settings,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import { api } from '../lib/api.js';
import Avatar from '../components/Avatar.jsx';
import CreateUserForm from '../components/CreateUserForm.jsx';

function formatDate(iso) {
  return new Date(iso).toLocaleString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function AdminPage() {
  const { user, refreshUser } = useAuth();

  const [tab, setTab] = useState('comptes'); // 'comptes' | 'anonymes' | 'activite' | 'classe'
  const [users, setUsers] = useState([]);
  const [supervision, setSupervision] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showCreateUser, setShowCreateUser] = useState(false);

  // Paramètres classe
  const [classeNom, setClasseNom] = useState(user.classe?.nom ?? '');
  const [codeInvitation, setCodeInvitation] = useState(user.classe?.codeInvitation ?? '');
  const [savingClasse, setSavingClasse] = useState(false);

  // Sous-onglet Activité
  const [activitySubTab, setActivitySubTab] = useState('salons'); // 'salons' | 'mp'

  useEffect(() => {
    let active = true;
    Promise.all([api('/admin/users'), api('/admin/supervision')])
      .then(([usersRes, supRes]) => {
        if (!active) return;
        setUsers(usersRes.users);
        setSupervision(supRes);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function reloadSupervision() {
    const sup = await api('/admin/supervision');
    setSupervision(sup);
  }

  async function handleRoleChange(targetUser, newRole) {
    setError('');
    setSuccess('');
    try {
      const data = await api(`/admin/users/${targetUser.id}/role`, {
        method: 'PATCH',
        body: { role: newRole },
      });
      setUsers((prev) => prev.map((u) => (u.id === targetUser.id ? { ...u, role: data.user.role } : u)));
      setSuccess(`Rôle de ${targetUser.nom} mis à jour.`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteUser(targetUser) {
    if (
      !window.confirm(
        `Supprimer définitivement le compte de ${targetUser.nom} ainsi que tous ses messages et fichiers ?`,
      )
    ) {
      return;
    }
    setError('');
    setSuccess('');
    try {
      const res = await api(`/admin/users/${targetUser.id}`, { method: 'DELETE' });
      setUsers((prev) => prev.filter((u) => u.id !== targetUser.id));
      setSuccess(res.message);
      reloadSupervision().catch(() => {});
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleModerateSalonMessage(msg) {
    if (!window.confirm('Supprimer ce message du salon ?')) return;
    setError('');
    try {
      await api(`/salons/${msg.salon.id}/messages/${msg.id}`, { method: 'DELETE' });
      await reloadSupervision();
      setSuccess('Message supprimé.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleModeratePublication(pub) {
    if (!window.confirm(`Supprimer la publication « ${pub.titre} » ?`)) return;
    setError('');
    try {
      await api(`/publications/${pub.id}`, { method: 'DELETE' });
      await reloadSupervision();
      setSuccess('Publication supprimée.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleModerateAnnonce(ann) {
    if (!window.confirm(`Supprimer l’annonce « ${ann.titre} » ?`)) return;
    setError('');
    try {
      await api(`/annonces/${ann.id}`, { method: 'DELETE' });
      await reloadSupervision();
      setSuccess('Annonce supprimée.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleModerateDm(dm) {
    if (!window.confirm('Supprimer ce message privé ?')) return;
    setError('');
    try {
      await api(`/messages-prives/message/${dm.id}`, { method: 'DELETE' });
      await reloadSupervision();
      setSuccess('Message privé supprimé.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSaveClasse(e, { regenererCode = false } = {}) {
    e?.preventDefault();
    setError('');
    setSuccess('');
    setSavingClasse(true);
    try {
      const body = regenererCode
        ? { regenererCode: true }
        : { nom: classeNom, codeInvitation };
      const res = await api('/admin/classe', { method: 'PATCH', body });
      setClasseNom(res.classe.nom);
      setCodeInvitation(res.classe.codeInvitation);
      await refreshUser();
      setSuccess(
        regenererCode
          ? `Nouveau code d’invitation généré : ${res.classe.codeInvitation}`
          : 'Paramètres de la classe enregistrés.',
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingClasse(false);
    }
  }

  const stats = supervision?.stats;
  const anon = supervision?.contenusAnonymes;

  return (
    <div className="animate-fade-up mx-auto max-w-6xl space-y-6 px-4 py-6 sm:py-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-md shadow-amber-600/20">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </span>
            Administration & Supervision
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Gestion des comptes, visibilité complète sur les contenus anonymes et modération de la classe.
          </p>
        </div>
      </div>

      {/* Statistiques rapides */}
      {stats && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {[
            { label: 'Membres', value: stats.membres },
            { label: 'Messages salons', value: stats.messagesSalon },
            { label: 'Messages privés', value: stats.messagesPrives },
            { label: 'Contenus anonymes', value: stats.contenusAnonymes, highlight: true },
            { label: 'Fichiers partagés', value: stats.fichiers },
          ].map((s) => (
            <div
              key={s.label}
              className={`surface-card p-4 ${
                s.highlight ? '!border-amber-300 dark:!border-amber-700' : ''
              }`}
            >
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{s.label}</p>
              <p className={`mt-1 text-3xl font-extrabold tracking-tight ${s.highlight ? 'text-amber-600 dark:text-amber-400' : ''}`}>
                {s.value}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Onglets */}
      <div className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-slate-200/80 bg-slate-100/80 p-1.5 dark:border-slate-800 dark:bg-slate-900/80">
        {[
          { id: 'comptes', label: `Comptes (${users.length})`, Icon: Users },
          { id: 'anonymes', label: `Contenus anonymes (${stats?.contenusAnonymes ?? 0})`, Icon: Eye },
          { id: 'activite', label: 'Supervision échanges', Icon: Hash },
          { id: 'classe', label: 'Paramètres classe', Icon: Settings },
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setTab(id);
              setError('');
              setSuccess('');
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
              tab === id
                ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/25'
                : 'text-slate-600 hover:bg-white/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {loading ? (
        <p className="py-10 text-center text-sm text-slate-500">Chargement des données d’administration…</p>
      ) : tab === 'comptes' ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Comptes de la promotion</h2>
            <button
              type="button"
              onClick={() => setShowCreateUser((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <UserPlus className="h-4 w-4" />
              Créer un compte
            </button>
          </div>

          {showCreateUser && (
            <CreateUserForm
              onCancel={() => setShowCreateUser(false)}
              onCreated={(created) => {
                setUsers((prev) => [...prev, { ...created, stats: { messagesEnvoyes: 0, fichiers: 0, publications: 0 } }]);
                reloadSupervision().catch(() => {});
              }}
            />
          )}

          <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
            {users.map((u) => {
              const isMe = u.id === user.id;
              return (
                <div
                  key={u.id}
                  className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar nom={u.nom} size="md" />
                    <div className="min-w-0">
                      <p className="font-semibold">
                        {u.nom} {isMe && <span className="text-xs font-normal text-slate-500">(vous)</span>}
                      </p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">{u.email}</p>
                      {u.stats && (
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {u.stats.messagesEnvoyes} msg · {u.stats.fichiers} fichiers · {u.stats.publications} publications
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <select
                      aria-label={`Rôle de ${u.nom}`}
                      value={u.role}
                      onChange={(e) => handleRoleChange(u, e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value="ETUDIANT">Étudiant</option>
                      <option value="DELEGUE">Délégué</option>
                      <option value="ADMIN">Administrateur</option>
                    </select>
                    {!isMe && (
                      <button
                        type="button"
                        onClick={() => handleDeleteUser(u)}
                        title={`Supprimer le compte de ${u.nom}`}
                        aria-label={`Supprimer ${u.nom}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : tab === 'anonymes' ? (
        <div className="space-y-5">
          {/* Messages anonymes */}
          <section className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm dark:border-amber-900/60 dark:bg-slate-900">
            <h2 className="text-base font-semibold">Messages anonymes dans les salons ({anon?.messages?.length ?? 0})</h2>
            {!anon?.messages?.length ? (
              <p className="mt-3 text-sm text-slate-500">Aucun message anonyme.</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
                {anon.messages.map((m) => (
                  <li key={m.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-900 dark:bg-amber-950/70 dark:text-amber-300">
                          Auteur réel : {m.auteur.nom} ({m.auteur.email})
                        </span>
                        <span className="font-medium text-indigo-600 dark:text-indigo-400">
                          # {m.salon?.nom}
                        </span>
                        <time className="text-slate-400">{formatDate(m.createdAt)}</time>
                      </div>
                      <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-200">{m.texte}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleModerateSalonMessage(m)}
                      title="Supprimer ce message"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Publications anonymes */}
          <section className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm dark:border-amber-900/60 dark:bg-slate-900">
            <h2 className="text-base font-semibold">Publications anonymes ({anon?.publications?.length ?? 0})</h2>
            {!anon?.publications?.length ? (
              <p className="mt-3 text-sm text-slate-500">Aucune publication anonyme.</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
                {anon.publications.map((p) => (
                  <li key={p.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-900 dark:bg-amber-950/70 dark:text-amber-300">
                          Auteur réel : {p.auteur.nom} ({p.auteur.email})
                        </span>
                        <time className="text-slate-400">{formatDate(p.createdAt)}</time>
                      </div>
                      <p className="font-semibold">{p.titre}</p>
                      <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-200">{p.texte}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleModeratePublication(p)}
                      title="Supprimer cette publication"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Annonces anonymes */}
          {anon?.annonces?.length > 0 && (
            <section className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm dark:border-amber-900/60 dark:bg-slate-900">
              <h2 className="text-base font-semibold">Annonces anonymes ({anon.annonces.length})</h2>
              <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
                {anon.annonces.map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-900 dark:bg-amber-950/70 dark:text-amber-300">
                          Auteur réel : {a.auteur.nom} ({a.auteur.email})
                        </span>
                        <time className="text-slate-400">{formatDate(a.createdAt)}</time>
                      </div>
                      <p className="font-semibold">{a.titre}</p>
                      <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-200">{a.texte}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleModerateAnnonce(a)}
                      title="Supprimer cette annonce"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      ) : tab === 'activite' ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 p-1 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setActivitySubTab('salons')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  activitySubTab === 'salons' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Hash className="h-3.5 w-3.5" />
                Salons ({supervision?.messagesSalonsRecents?.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setActivitySubTab('mp')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  activitySubTab === 'mp' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Mail className="h-3.5 w-3.5" />
                Messages privés ({supervision?.messagesPrivesRecents?.length ?? 0})
              </button>
            </div>
            <button
              type="button"
              onClick={() => reloadSupervision()}
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Actualiser
            </button>
          </div>

          {activitySubTab === 'salons' ? (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {(supervision?.messagesSalonsRecents ?? []).map((m) => (
                <li key={m.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold">{m.auteur.nom}</span>
                      {m.anonyme && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900 dark:bg-amber-950/70 dark:text-amber-300">
                          Posté en anonyme
                        </span>
                      )}
                      <span className="text-indigo-600 dark:text-indigo-400"># {m.salon?.nom}</span>
                      <time className="text-slate-400">{formatDate(m.createdAt)}</time>
                    </div>
                    <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-200">{m.texte}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleModerateSalonMessage(m)}
                    title="Supprimer ce message"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {(supervision?.messagesPrivesRecents ?? []).map((m) => (
                <li key={m.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-semibold">{m.auteur.nom}</span>
                      <span className="text-slate-400">→</span>
                      <span className="font-semibold">{m.destinataire?.nom ?? 'Inconnu'}</span>
                      <span className="text-slate-400">·</span>
                      <time className="text-slate-400">{formatDate(m.createdAt)}</time>
                      <span className="text-[11px] text-slate-400">({m.luAt ? 'Lu' : 'Non lu'})</span>
                    </div>
                    <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-200">{m.texte}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleModerateDm(m)}
                    title="Supprimer ce message privé"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <section className="max-w-xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-semibold">Paramètres de la classe</h2>
          <form onSubmit={handleSaveClasse} className="mt-4 space-y-4">
            <div>
              <label htmlFor="classe-nom" className="mb-1 block text-xs font-medium">
                Nom de la classe
              </label>
              <input
                id="classe-nom"
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={classeNom}
                onChange={(e) => setClasseNom(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label htmlFor="classe-code" className="block text-xs font-medium">
                  Code d’invitation
                </label>
                <button
                  type="button"
                  disabled={savingClasse}
                  onClick={() => handleSaveClasse(null, { regenererCode: true })}
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  <RefreshCw className="h-3 w-3" />
                  Régénérer automatiquement
                </button>
              </div>
              <input
                id="classe-code"
                type="text"
                required
                minLength={4}
                maxLength={40}
                value={codeInvitation}
                onChange={(e) => setCodeInvitation(e.target.value.toUpperCase())}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm uppercase outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>

            <button
              type="submit"
              disabled={savingClasse}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {savingClasse ? 'Enregistrement…' : 'Enregistrer les paramètres'}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
