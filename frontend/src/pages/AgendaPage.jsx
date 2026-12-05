import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  List,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import { api } from '../lib/api.js';
import { socket } from '../lib/socket.js';

const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

function dayKey(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatFullDate(iso) {
  return new Date(iso).toLocaleString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatTimeOnly(iso) {
  return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function sortByDate(list) {
  return [...list].sort((a, b) => new Date(a.date) - new Date(b.date));
}

function buildMonthGrid(year, month) {
  const firstDay = new Date(year, month, 1);
  // Lundi = 0 ... Dimanche = 6
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells = [];
  for (let i = startOffset - 1; i >= 0; i -= 1) {
    cells.push({ date: new Date(year, month, -i), inMonth: false });
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({ date: new Date(year, month, day), inMonth: true });
  }
  while (cells.length % 7 !== 0) {
    const nextDay = cells.length - startOffset - daysInMonth + 1;
    cells.push({ date: new Date(year, month + 1, nextDay), inMonth: false });
  }
  return cells;
}

function getDateBadge(iso) {
  const d = new Date(iso);
  return {
    day: String(d.getDate()).padStart(2, '0'),
    month: d.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '').toUpperCase(),
  };
}

function renderEventCard(ev, canManage, handleDelete) {
  const badge = getDateBadge(ev.date);
  return (
    <article
      key={ev.id}
      className={`surface-card flex flex-col gap-3 p-4 transition sm:flex-row sm:items-start sm:justify-between ${
        ev.rappelVeille
          ? '!border-amber-300 ring-2 ring-amber-400/20 dark:!border-amber-700'
          : ev.estPasse
            ? 'opacity-65'
            : 'hover:border-indigo-200 dark:hover:border-indigo-900'
      }`}
    >
      <div className="flex min-w-0 items-start gap-3.5">
        <div
          className={`flex w-13 shrink-0 flex-col items-center justify-center rounded-2xl py-2 text-center text-white shadow-sm ${
            ev.rappelVeille
              ? 'bg-gradient-to-br from-amber-500 to-orange-600'
              : ev.estPasse
                ? 'bg-slate-400 dark:bg-slate-700'
                : 'bg-gradient-to-br from-indigo-600 to-violet-600'
          }`}
        >
          <span className="text-[10px] font-bold tracking-wider opacity-90">{badge.month}</span>
          <span className="text-xl font-extrabold leading-none">{badge.day}</span>
        </div>
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold tracking-tight">{ev.titre}</h3>
            {ev.rappelVeille && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-950/70 dark:text-amber-300">
                <Bell className="h-3 w-3" />
                Échéance imminente
              </span>
            )}
            {ev.estPasse && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                Passée
              </span>
            )}
          </div>
          <p className="flex items-center gap-1.5 text-xs font-semibold capitalize text-indigo-600 dark:text-indigo-400">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            {formatFullDate(ev.date)}
          </p>
          {ev.description && (
            <p className="whitespace-pre-wrap pt-1 text-sm text-slate-600 dark:text-slate-300">{ev.description}</p>
          )}
          {ev.createur && (
            <p className="text-[11px] text-slate-400 dark:text-slate-500">Ajouté par {ev.createur.nom}</p>
          )}
        </div>
      </div>

      {canManage && (
        <button
          type="button"
          onClick={() => handleDelete(ev)}
          title="Supprimer cette échéance"
          aria-label={`Supprimer ${ev.titre}`}
          className="self-end rounded-xl p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 sm:self-start dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      )}
    </article>
  );
}

export default function AgendaPage() {
  const { user } = useAuth();
  const canManage = user.role === 'DELEGUE' || user.role === 'ADMIN';

  const [evenements, setEvenements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [view, setView] = useState('liste'); // 'liste' | 'mois'

  // Navigation vue mois
  const today = useMemo(() => new Date(), []);
  const [cursorYear, setCursorYear] = useState(today.getFullYear());
  const [cursorMonth, setCursorMonth] = useState(today.getMonth());
  const [selectedDayKey, setSelectedDayKey] = useState(() => dayKey(today));

  // Formulaire nouvelle échéance
  const [showForm, setShowForm] = useState(false);
  const [titre, setTitre] = useState('');
  const [dateInput, setDateInput] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    api('/evenements')
      .then((data) => {
        if (active) setEvenements(sortByDate(data.evenements));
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

  // Temps réel Socket.IO : une échéance ajoutée par le délégué apparaît aussitôt chez tous
  useEffect(() => {
    const onCreated = (ev) => {
      setEvenements((prev) => sortByDate(prev.some((x) => x.id === ev.id) ? prev : [...prev, ev]));
    };
    const onUpdated = (ev) => {
      setEvenements((prev) => sortByDate(prev.map((x) => (x.id === ev.id ? ev : x))));
    };
    const onDeleted = ({ id }) => {
      setEvenements((prev) => prev.filter((x) => x.id !== id));
    };

    socket.on('evenement:created', onCreated);
    socket.on('evenement:updated', onUpdated);
    socket.on('evenement:deleted', onDeleted);
    return () => {
      socket.off('evenement:created', onCreated);
      socket.off('evenement:updated', onUpdated);
      socket.off('evenement:deleted', onDeleted);
    };
  }, []);

  const eventsByDay = useMemo(() => {
    const map = new Map();
    for (const ev of evenements) {
      const k = dayKey(new Date(ev.date));
      const arr = map.get(k) ?? [];
      arr.push(ev);
      map.set(k, arr);
    }
    return map;
  }, [evenements]);

  const rappelsVeille = useMemo(() => evenements.filter((e) => e.rappelVeille), [evenements]);
  const aVenir = useMemo(() => evenements.filter((e) => !e.estPasse), [evenements]);
  const passes = useMemo(() => evenements.filter((e) => e.estPasse), [evenements]);

  const monthCells = useMemo(() => buildMonthGrid(cursorYear, cursorMonth), [cursorYear, cursorMonth]);
  const monthLabel = new Date(cursorYear, cursorMonth, 1).toLocaleDateString('fr-FR', {
    month: 'long',
    year: 'numeric',
  });
  const todayKey = dayKey(today);
  const selectedDayEvents = eventsByDay.get(selectedDayKey) ?? [];

  function changeMonth(delta) {
    const next = new Date(cursorYear, cursorMonth + delta, 1);
    setCursorYear(next.getFullYear());
    setCursorMonth(next.getMonth());
  }

  async function handleCreate(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const isoDate = new Date(dateInput).toISOString();
      const data = await api('/evenements', {
        method: 'POST',
        body: { titre, date: isoDate, description },
      });
      setEvenements((prev) =>
        sortByDate(prev.some((x) => x.id === data.evenement.id) ? prev : [...prev, data.evenement]),
      );
      setTitre('');
      setDateInput('');
      setDescription('');
      setShowForm(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(ev) {
    if (!window.confirm(`Supprimer l’échéance « ${ev.titre} » ?`)) return;
    setError('');
    try {
      await api(`/evenements/${ev.id}`, { method: 'DELETE' });
      setEvenements((prev) => prev.filter((x) => x.id !== ev.id));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="animate-fade-up mx-auto max-w-6xl space-y-6 px-4 py-6 sm:py-8">
      {/* En-tête + bascule vue liste / vue mois */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-600/20">
              <CalendarIcon className="h-5 w-5" aria-hidden="true" />
            </span>
            Agenda de la classe
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Rendus, soutenances et examens de la promotion.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setView('liste')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                view === 'liste'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Vue liste
            </button>
            <button
              type="button"
              onClick={() => setView('mois')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                view === 'mois'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <CalendarIcon className="h-3.5 w-3.5" />
              Vue mois
            </button>
          </div>

          {canManage && (
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {showForm ? 'Fermer' : 'Ajouter une échéance'}
            </button>
          )}
        </div>
      </div>

      {/* Rappels de la veille */}
      {rappelsVeille.length > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <p className="flex items-center gap-2 font-semibold">
            <Bell className="h-4 w-4 shrink-0" />
            Rappel avant échéance ({rappelsVeille.length})
          </p>
          <ul className="mt-1.5 space-y-1 text-xs">
            {rappelsVeille.map((e) => (
              <li key={e.id}>
                <strong>{e.titre}</strong> — <span className="capitalize">{formatFullDate(e.date)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Formulaire ajout d'échéance (délégué / admin) */}
      {canManage && showForm && (
        <form
          onSubmit={handleCreate}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <h2 className="text-sm font-semibold">Nouvelle échéance</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="ev-titre" className="mb-1 block text-xs font-medium">
                Titre (rendu, soutenance, examen…)
              </label>
              <input
                id="ev-titre"
                type="text"
                required
                minLength={3}
                maxLength={120}
                value={titre}
                onChange={(e) => setTitre(e.target.value)}
                placeholder="Ex. Rendu TP Deep Learning"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="ev-date" className="mb-1 block text-xs font-medium">
                Date et heure
              </label>
              <input
                id="ev-date"
                type="datetime-local"
                required
                value={dateInput}
                onChange={(e) => setDateInput(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>
          <div>
            <label htmlFor="ev-desc" className="mb-1 block text-xs font-medium">
              Description / consignes (optionnel)
            </label>
            <textarea
              id="ev-desc"
              rows={2}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Salle, format attendu, lien de dépôt…"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting ? 'Ajout…' : 'Enregistrer dans l’agenda'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="py-10 text-center text-sm text-slate-500">Chargement de l’agenda…</p>
      ) : view === 'liste' ? (
        <div className="space-y-6">
          <section className="space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Prochaines échéances ({aVenir.length})
            </h2>
            {aVenir.length === 0 ? (
              <p className="surface-card p-6 text-center text-sm text-slate-500">
                Aucune échéance à venir.
              </p>
            ) : (
              aVenir.map((ev) => renderEventCard(ev, canManage, handleDelete))
            )}
          </section>

          {passes.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                Échéances passées ({passes.length})
              </h2>
              {passes.map((ev) => renderEventCard(ev, canManage, handleDelete))}
            </section>
          )}
        </div>
      ) : (
        /* Vue mois (calendrier complet) */
        <div className="grid gap-6 lg:grid-cols-3">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold capitalize">{monthLabel}</h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => changeMonth(-1)}
                  aria-label="Mois précédent"
                  className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCursorYear(today.getFullYear());
                    setCursorMonth(today.getMonth());
                    setSelectedDayKey(todayKey);
                  }}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  Aujourd’hui
                </button>
                <button
                  type="button"
                  onClick={() => changeMonth(1)}
                  aria-label="Mois suivant"
                  className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
              {WEEKDAYS.map((w) => (
                <div key={w} className="py-1.5">
                  {w}
                </div>
              ))}
            </div>

            <div className="mt-1 grid grid-cols-7 gap-1">
              {monthCells.map(({ date, inMonth }) => {
                const key = dayKey(date);
                const dayEvents = eventsByDay.get(key) ?? [];
                const isToday = key === todayKey;
                const isSelected = key === selectedDayKey;

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedDayKey(key)}
                    className={`flex min-h-16 flex-col items-start rounded-xl border p-1.5 text-left transition sm:min-h-20 ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500 dark:bg-indigo-950/40'
                        : 'border-slate-100 hover:bg-slate-50 dark:border-slate-800/80 dark:hover:bg-slate-800/50'
                    } ${!inMonth ? 'opacity-40' : ''}`}
                  >
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                        isToday ? 'bg-indigo-600 text-white' : ''
                      }`}
                    >
                      {date.getDate()}
                    </span>
                    <div className="mt-1 w-full space-y-0.5">
                      {dayEvents.slice(0, 2).map((ev) => (
                        <p
                          key={ev.id}
                          className={`truncate rounded px-1 py-0.5 text-[10px] font-semibold ${
                            ev.rappelVeille
                              ? 'bg-amber-200 text-amber-950 dark:bg-amber-900/70 dark:text-amber-100'
                              : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-200'
                          }`}
                        >
                          {ev.titre}
                        </p>
                      ))}
                      {dayEvents.length > 2 && (
                        <p className="px-1 text-[10px] font-medium text-slate-500">+{dayEvents.length - 2}</p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Détail du jour sélectionné */}
          <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-bold capitalize">
              {new Date(`${selectedDayKey}T12:00:00`).toLocaleDateString('fr-FR', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
              })}
            </h3>
            {selectedDayEvents.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">Aucune échéance ce jour-là.</p>
            ) : (
              <div className="mt-3 space-y-3">
                {selectedDayEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold">{ev.titre}</p>
                        <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                          {formatTimeOnly(ev.date)}
                        </p>
                      </div>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => handleDelete(ev)}
                          aria-label={`Supprimer ${ev.titre}`}
                          className="rounded p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    {ev.description && (
                      <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">{ev.description}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
