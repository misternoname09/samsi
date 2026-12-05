import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Megaphone,
  MessageSquarePlus,
  Pin,
  PinOff,
  Send,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import { api } from '../lib/api.js';
import { socket } from '../lib/socket.js';
import { getRoleMeta } from '../lib/roles.js';

function formatDate(iso) {
  return new Date(iso).toLocaleString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function sortAnnonces(list) {
  return [...list].sort((a, b) => {
    if (a.epinglee !== b.epinglee) return a.epinglee ? -1 : 1;
    return new Date(b.createdAt) - new Date(a.createdAt);
  });
}

export default function AnnoncesPage() {
  const { user } = useAuth();
  const canManageAnnonces = user.role === 'DELEGUE' || user.role === 'ADMIN';
  const isAdmin = user.role === 'ADMIN';

  const [tab, setTab] = useState('annonces');
  const [annonces, setAnnonces] = useState([]);
  const [publications, setPublications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Formulaire Annonce
  const [annTitre, setAnnTitre] = useState('');
  const [annTexte, setAnnTexte] = useState('');
  const [annEpinglee, setAnnEpinglee] = useState(true);
  const [annAnonyme, setAnnAnonyme] = useState(false);
  const [submittingAnn, setSubmittingAnn] = useState(false);

  // Formulaire Publication (ouvert à tous)
  const [pubTitre, setPubTitre] = useState('');
  const [pubTexte, setPubTexte] = useState('');
  const [pubAnonyme, setPubAnonyme] = useState(false);
  const [submittingPub, setSubmittingPub] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([api('/annonces'), api('/publications')])
      .then(([annRes, pubRes]) => {
        if (!active) return;
        setAnnonces(sortAnnonces(annRes.annonces));
        setPublications(pubRes.publications);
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

  // Synchronisation temps réel Socket.IO
  useEffect(() => {
    const onAnnCreated = (a) => {
      setAnnonces((prev) =>
        sortAnnonces(prev.some((x) => x.id === a.id) ? prev : [a, ...prev]),
      );
    };
    const onAnnUpdated = (a) => {
      setAnnonces((prev) => sortAnnonces(prev.map((x) => (x.id === a.id ? { ...x, ...a } : x))));
    };
    const onAnnDeleted = ({ id }) => {
      setAnnonces((prev) => prev.filter((x) => x.id !== id));
    };

    const onPubCreated = (p) => {
      setPublications((prev) => {
        const idx = prev.findIndex((x) => x.id === p.id);
        if (idx !== -1) {
          const copy = [...prev];
          copy[idx] = { ...copy[idx], ...p, estMoi: copy[idx].estMoi || p.estMoi };
          return copy;
        }
        return [p, ...prev];
      });
    };
    const onPubDeleted = ({ id }) => {
      setPublications((prev) => prev.filter((x) => x.id !== id));
    };

    socket.on('annonce:created', onAnnCreated);
    socket.on('annonce:updated', onAnnUpdated);
    socket.on('annonce:deleted', onAnnDeleted);
    socket.on('publication:created', onPubCreated);
    socket.on('publication:deleted', onPubDeleted);
    return () => {
      socket.off('annonce:created', onAnnCreated);
      socket.off('annonce:updated', onAnnUpdated);
      socket.off('annonce:deleted', onAnnDeleted);
      socket.off('publication:created', onPubCreated);
      socket.off('publication:deleted', onPubDeleted);
    };
  }, []);

  async function handleCreateAnnonce(e) {
    e.preventDefault();
    setError('');
    setSubmittingAnn(true);
    try {
      const data = await api('/annonces', {
        method: 'POST',
        body: { titre: annTitre, texte: annTexte, epinglee: annEpinglee, anonyme: annAnonyme },
      });
      setAnnonces((prev) =>
        sortAnnonces(prev.some((x) => x.id === data.annonce.id) ? prev : [data.annonce, ...prev]),
      );
      setAnnTitre('');
      setAnnTexte('');
      setAnnAnonyme(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmittingAnn(false);
    }
  }

  async function handleTogglePin(annonce) {
    setError('');
    try {
      const data = await api(`/annonces/${annonce.id}`, {
        method: 'PATCH',
        body: { epinglee: !annonce.epinglee },
      });
      setAnnonces((prev) => sortAnnonces(prev.map((x) => (x.id === annonce.id ? data.annonce : x))));
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteAnnonce(annonce) {
    if (!window.confirm(`Supprimer l’annonce « ${annonce.titre} » ?`)) return;
    setError('');
    try {
      await api(`/annonces/${annonce.id}`, { method: 'DELETE' });
      setAnnonces((prev) => prev.filter((x) => x.id !== annonce.id));
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCreatePublication(e) {
    e.preventDefault();
    setError('');
    setSubmittingPub(true);
    try {
      const data = await api('/publications', {
        method: 'POST',
        body: { titre: pubTitre, texte: pubTexte, anonyme: pubAnonyme },
      });
      setPublications((prev) =>
        prev.some((x) => x.id === data.publication.id) ? prev : [data.publication, ...prev],
      );
      setPubTitre('');
      setPubTexte('');
      setPubAnonyme(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmittingPub(false);
    }
  }

  async function handleDeletePublication(pub) {
    if (!window.confirm(`Supprimer la publication « ${pub.titre} » ?`)) return;
    setError('');
    try {
      await api(`/publications/${pub.id}`, { method: 'DELETE' });
      setPublications((prev) => prev.filter((x) => x.id !== pub.id));
    } catch (err) {
      setError(err.message);
    }
  }

  function renderAuthor(item) {
    const isMine = item.estMoi || (item.auteurId && item.auteurId === user.id);
    if (item.anonyme) {
      return (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-200">
            <EyeOff className="h-3.5 w-3.5" />
            Anonyme
          </span>
          {isMine && (
            <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              vous
            </span>
          )}
          {isAdmin && item.auteur?.nom && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-950/70 dark:text-amber-300">
              <Eye className="h-3 w-3" />
              Admin : {item.auteur.nom}
            </span>
          )}
        </span>
      );
    }
    const roleMeta = item.auteur?.role ? getRoleMeta(item.auteur.role) : null;
    return (
      <span className="inline-flex items-center gap-1.5">
        <span className="font-medium text-slate-700 dark:text-slate-200">{item.auteur?.nom}</span>
        {roleMeta && item.auteur.role !== 'ETUDIANT' && (
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${roleMeta.badgeClass}`}>
            {roleMeta.label}
          </span>
        )}
      </span>
    );
  }

  return (
    <div className="animate-fade-up mx-auto max-w-4xl space-y-6 px-4 py-6 sm:py-8">
      <div>
        <h1 className="flex items-center gap-2.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-600/20">
            <Megaphone className="h-5 w-5" aria-hidden="true" />
          </span>
          Annonces & Publications
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Les annonces officielles sont publiées par les délégués et l’administrateur ; les publications sont ouvertes
          à toute la classe (mode normal ou anonyme).
        </p>
      </div>

      {/* Onglets */}
      <div className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-slate-200/80 bg-slate-100/80 p-1.5 dark:border-slate-800 dark:bg-slate-900/80">
        <button
          type="button"
          onClick={() => setTab('annonces')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
            tab === 'annonces'
              ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/25'
              : 'text-slate-600 hover:bg-white/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <Megaphone className="h-4 w-4" aria-hidden="true" />
          Annonces officielles ({annonces.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('publications')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
            tab === 'publications'
              ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/25'
              : 'text-slate-600 hover:bg-white/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
          Publications ({publications.length})
        </button>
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

      {tab === 'annonces' ? (
        <div className="space-y-5">
          {canManageAnnonces && (
            <form
              onSubmit={handleCreateAnnonce}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <h2 className="text-sm font-semibold">Publier une annonce officielle</h2>
              <input
                type="text"
                required
                minLength={3}
                maxLength={120}
                value={annTitre}
                onChange={(e) => setAnnTitre(e.target.value)}
                placeholder="Titre de l’annonce"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
              <textarea
                rows={3}
                required
                minLength={3}
                maxLength={4000}
                value={annTexte}
                onChange={(e) => setAnnTexte(e.target.value)}
                placeholder="Détails de l’annonce pour la promotion…"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <label className="inline-flex cursor-pointer items-center gap-2 font-medium">
                    <input
                      type="checkbox"
                      checked={annEpinglee}
                      onChange={(e) => setAnnEpinglee(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    Épingler en haut de l’accueil
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-600 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={annAnonyme}
                      onChange={(e) => setAnnAnonyme(e.target.checked)}
                      className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                    />
                    Publier anonymement
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={submittingAnn}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5" />
                  {submittingAnn ? 'Publication…' : 'Publier l’annonce'}
                </button>
              </div>
            </form>
          )}

          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">Chargement des annonces…</p>
          ) : annonces.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">Aucune annonce publiée pour le moment.</p>
          ) : (
            <div className="space-y-3">
              {annonces.map((a) => (
                <article
                  key={a.id}
                  className={`rounded-2xl border bg-white p-5 shadow-sm dark:bg-slate-900 ${
                    a.epinglee
                      ? 'border-indigo-300 ring-1 ring-indigo-500/15 dark:border-indigo-800'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {a.epinglee && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300">
                            <Pin className="h-3 w-3" />
                            Épinglée
                          </span>
                        )}
                        <h3 className="text-base font-bold">{a.titre}</h3>
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        {renderAuthor(a)}
                        <span>·</span>
                        <time>{formatDate(a.createdAt)}</time>
                      </p>
                    </div>

                    {canManageAnnonces && (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleTogglePin(a)}
                          title={a.epinglee ? 'Désépingler' : 'Épingler en haut de l’accueil'}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800 dark:hover:text-indigo-400"
                        >
                          {a.epinglee ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAnnonce(a)}
                          title="Supprimer cette annonce"
                          aria-label={`Supprimer ${a.titre}`}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                    {a.texte}
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Formulaire publication ouvert à tous */}
          <form
            onSubmit={handleCreatePublication}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <h2 className="text-sm font-semibold">Nouvelle publication (ouvert à tous les membres)</h2>
            <input
              type="text"
              required
              minLength={3}
              maxLength={120}
              value={pubTitre}
              onChange={(e) => setPubTitre(e.target.value)}
              placeholder="Titre (ex. Groupe de révision, idée, question…)"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
            />
            <textarea
              rows={3}
              required
              minLength={3}
              maxLength={4000}
              value={pubTexte}
              onChange={(e) => setPubTexte(e.target.value)}
              placeholder="Exprimez-vous librement avec la promotion…"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
            />

            {pubAnonyme && (
              <div className="flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                <EyeOff className="h-4 w-4 shrink-0" />
                <span>
                  Publication anonyme : affichée comme « Anonyme » aux étudiants et délégués. L’administrateur voit
                  toujours l’auteur réel.
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={pubAnonyme}
                  onChange={(e) => setPubAnonyme(e.target.checked)}
                  className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                />
                Publier anonymement
              </label>
              <button
                type="submit"
                disabled={submittingPub}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5" />
                {submittingPub ? 'Publication…' : pubAnonyme ? 'Publier anonymement' : 'Publier'}
              </button>
            </div>
          </form>

          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">Chargement des publications…</p>
          ) : publications.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">Aucune publication pour le moment.</p>
          ) : (
            <div className="space-y-3">
              {publications.map((p) => {
                const canDelete = p.estMoi || p.auteurId === user.id || isAdmin;
                return (
                  <article
                    key={p.id}
                    className={`rounded-2xl border bg-white p-5 shadow-sm dark:bg-slate-900 ${
                      p.anonyme
                        ? 'border-dashed border-slate-300 dark:border-slate-700'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-base font-bold">{p.titre}</h3>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          {renderAuthor(p)}
                          <span>·</span>
                          <time>{formatDate(p.createdAt)}</time>
                        </p>
                      </div>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDeletePublication(p)}
                          title="Supprimer cette publication"
                          aria-label={`Supprimer ${p.titre}`}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                      {p.texte}
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
