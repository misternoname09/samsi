import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  FolderOpen,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import { api } from '../lib/api.js';
import { socket } from '../lib/socket.js';
import {
  ACCEPT_FILES,
  downloadAuthenticatedFile,
  formatFileSize,
  getFileBadge,
  validateFileClient,
} from '../lib/files.js';

function formatDate(iso) {
  return new Date(iso).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function FichiersPage() {
  const { user } = useAuth();
  const { salonId: routeSalonId } = useParams();
  const navigate = useNavigate();

  const isAdmin = user.role === 'ADMIN';

  const [salons, setSalons] = useState([]);
  const [fichiers, setFichiers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Upload
  const [uploadSalonId, setUploadSalonId] = useState(routeSalonId ?? '');
  const [selectedFile, setSelectedFile] = useState(null);
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [downloadingId, setDownloadingId] = useState(null);

  const fileInputRef = useRef(null);

  const effectiveUploadSalonId = uploadSalonId || routeSalonId || salons[0]?.id || '';

  useEffect(() => {
    let active = true;
    const query = routeSalonId ? `?salonId=${encodeURIComponent(routeSalonId)}` : '';

    Promise.all([api('/salons'), api(`/fichiers${query}`)])
      .then(([salonsRes, fichiersRes]) => {
        if (!active) return;
        setSalons(salonsRes.salons);
        setFichiers(fichiersRes.fichiers);
        setError('');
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
  }, [routeSalonId]);

  // Synchronisation temps réel
  useEffect(() => {
    const onNewFile = (fichier) => {
      if (routeSalonId && fichier.salonId !== routeSalonId) return;
      setFichiers((prev) => (prev.some((f) => f.id === fichier.id) ? prev : [fichier, ...prev]));
    };
    const onDeletedFile = ({ id }) => {
      setFichiers((prev) => prev.filter((f) => f.id !== id));
    };

    socket.on('fichier:new', onNewFile);
    socket.on('fichier:deleted', onDeletedFile);
    return () => {
      socket.off('fichier:new', onNewFile);
      socket.off('fichier:deleted', onDeletedFile);
    };
  }, [routeSalonId]);

  const filteredFiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return fichiers;
    return fichiers.filter(
      (f) =>
        f.nom.toLowerCase().includes(q) ||
        f.salon?.nom?.toLowerCase().includes(q) ||
        f.auteur?.nom?.toLowerCase().includes(q),
    );
  }, [fichiers, search]);

  function handleFileChange(e) {
    const file = e.target.files?.[0] ?? null;
    setError('');
    setSuccess('');
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const validationError = validateFileClient(file);
    if (validationError) {
      setError(validationError);
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setSelectedFile(file);
  }

  async function handleUpload(e) {
    e.preventDefault();
    if (!selectedFile || !effectiveUploadSalonId || uploading) return;

    setError('');
    setSuccess('');
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('fichier', selectedFile);
      if (caption.trim()) formData.append('texte', caption.trim());

      const data = await api(`/fichiers/salon/${effectiveUploadSalonId}`, {
        method: 'POST',
        body: formData,
      });

      if (!routeSalonId || routeSalonId === effectiveUploadSalonId) {
        setFichiers((prev) => (prev.some((f) => f.id === data.fichier.id) ? prev : [data.fichier, ...prev]));
      }
      setSuccess(`Fichier « ${data.fichier.nom} » partagé avec succès.`);
      setSelectedFile(null);
      setCaption('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(fichier) {
    setError('');
    setDownloadingId(fichier.id);
    try {
      await downloadAuthenticatedFile(fichier.id, fichier.nom);
    } catch (err) {
      setError(err.message);
    } finally {
      setDownloadingId(null);
    }
  }

  async function handleDelete(fichier) {
    if (!window.confirm(`Supprimer le fichier « ${fichier.nom} » ?`)) return;
    setError('');
    try {
      await api(`/fichiers/${fichier.id}`, { method: 'DELETE' });
      setFichiers((prev) => prev.filter((f) => f.id !== fichier.id));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <FolderOpen className="h-6 w-6 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            Fichiers partagés
          </h1>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            Tous les documents déposés dans les salons de la classe (PDF, Word, PowerPoint, images — 20 Mo max).
          </p>
        </div>
      </div>

      {/* Filtre par salon */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => navigate('/fichiers')}
          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
            !routeSalonId
              ? 'bg-indigo-600 text-white'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          Tous les salons
        </button>
        {salons.map((salon) => {
          const active = routeSalonId === salon.id;
          return (
            <button
              key={salon.id}
              type="button"
              onClick={() => {
                setUploadSalonId(salon.id);
                navigate(`/fichiers/${salon.id}`);
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              # {salon.nom}
            </button>
          );
        })}
      </div>

      {/* Formulaire de dépôt de fichier */}
      <form
        onSubmit={handleUpload}
        className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
      >
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Upload className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          Partager un document dans un salon
        </h2>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        <div className="grid gap-3 md:grid-cols-3">
          <div>
            <label htmlFor="upload-salon" className="mb-1 block text-xs font-medium">
              Salon de destination
            </label>
            <select
              id="upload-salon"
              value={effectiveUploadSalonId}
              onChange={(e) => setUploadSalonId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
            >
              {salons.map((s) => (
                <option key={s.id} value={s.id}>
                  # {s.nom}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="upload-file" className="mb-1 block text-xs font-medium">
              Fichier (20 Mo max)
            </label>
            <input
              ref={fileInputRef}
              id="upload-file"
              type="file"
              accept={ACCEPT_FILES}
              onChange={handleFileChange}
              className="block w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-indigo-700 hover:file:bg-indigo-100 dark:border-slate-700 dark:bg-slate-950 dark:file:bg-indigo-950/60 dark:file:text-indigo-300"
            />
          </div>

          <div>
            <label htmlFor="upload-caption" className="mb-1 block text-xs font-medium">
              Commentaire (optionnel)
            </label>
            <input
              id="upload-caption"
              type="text"
              maxLength={300}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Ex. Cours semaine 4"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {selectedFile
              ? `Sélectionné : ${selectedFile.name} (${formatFileSize(selectedFile.size)})`
              : 'Formats autorisés : PDF, Word, PowerPoint, PNG, JPG, GIF, WebP.'}
          </p>
          <button
            type="submit"
            disabled={!selectedFile || !effectiveUploadSalonId || uploading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            {uploading ? 'Envoi en cours…' : 'Envoyer le fichier'}
          </button>
        </div>
      </form>

      {/* Liste des fichiers */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-base font-semibold">
            Documents ({filteredFiles.length})
          </h2>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrer par nom, salon ou auteur…"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
        </div>

        {loading ? (
          <p className="py-8 text-center text-sm text-slate-500">Chargement des fichiers…</p>
        ) : filteredFiles.length === 0 ? (
          <div className="py-12 text-center text-slate-500 dark:text-slate-400">
            <FileText className="mx-auto mb-2 h-9 w-9 opacity-40" />
            <p className="text-sm">Aucun fichier dans cette vue pour le moment.</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredFiles.map((f) => {
              const badge = getFileBadge(f.type, f.nom);
              const canDelete = f.estMoi || f.auteurId === user.id || isAdmin;
              return (
                <li
                  key={f.id}
                  className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span className={`mt-0.5 shrink-0 rounded-lg px-2 py-1 text-[11px] font-bold ${badge.className}`}>
                      {badge.label}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{f.nom}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                        <span>{formatFileSize(f.taille)}</span>
                        <span>·</span>
                        {f.salon && (
                          <>
                            <Link
                              to={`/salons/${f.salon.id}`}
                              className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                            >
                              # {f.salon.nom}
                            </Link>
                            <span>·</span>
                          </>
                        )}
                        <span>
                          {f.anonyme && !isAdmin ? (
                            'Anonyme'
                          ) : f.anonyme && isAdmin ? (
                            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                              <Eye className="h-3 w-3" />
                              Anonyme (Admin : {f.auteur?.nom})
                            </span>
                          ) : (
                            f.auteur?.nom
                          )}
                        </span>
                        <span>·</span>
                        <time>{formatDate(f.createdAt)}</time>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      disabled={downloadingId === f.id}
                      onClick={() => handleDownload(f)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      {downloadingId === f.id ? 'Téléchargement…' : 'Télécharger'}
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDelete(f)}
                        title="Supprimer ce fichier"
                        aria-label={`Supprimer ${f.nom}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
