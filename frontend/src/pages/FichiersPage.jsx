import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  Download,
  Eye,
  FileText,
  FolderOpen,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import { api } from '../lib/api.js';
import { socket } from '../lib/socket.js';
import {
  ACCEPT_FILES,
  downloadAuthenticatedFile,
  formatFileSize,
  getFileBadge,
  isImageFile,
  validateFileClient,
} from '../lib/files.js';
import AuthenticatedImage from '../components/AuthenticatedImage.jsx';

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

  // Upload + Drag & Drop
  const [uploadSalonId, setUploadSalonId] = useState(routeSalonId ?? '');
  const [selectedFile, setSelectedFile] = useState(null);
  const [selectedPreviewUrl, setSelectedPreviewUrl] = useState(null);
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [downloadingId, setDownloadingId] = useState(null);

  const fileInputRef = useRef(null);
  const previewUrlRef = useRef(null);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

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

  function clearSelectedFile() {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setSelectedPreviewUrl(null);
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function pickFile(file) {
    setError('');
    setSuccess('');
    if (!file) {
      clearSelectedFile();
      return;
    }
    const validationError = validateFileClient(file);
    if (validationError) {
      setError(validationError);
      clearSelectedFile();
      return;
    }
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    if (isImageFile(file.type, file.name)) {
      const nextUrl = URL.createObjectURL(file);
      previewUrlRef.current = nextUrl;
      setSelectedPreviewUrl(nextUrl);
    } else {
      setSelectedPreviewUrl(null);
    }
    setSelectedFile(file);
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer?.files?.[0] ?? null;
    pickFile(file);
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
      clearSelectedFile();
      setCaption('');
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
    <div className="animate-fade-up mx-auto max-w-6xl space-y-6 px-4 py-6 sm:py-8">
      <div>
        <h1 className="flex items-center gap-2.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-600/20">
            <FolderOpen className="h-5 w-5" aria-hidden="true" />
          </span>
          Fichiers partagés
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Centralisez les supports de cours, TP et présentations de la promotion (PDF, Word, PowerPoint, images — 20 Mo
          max).
        </p>
      </div>

      {/* Filtre par salon */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => navigate('/fichiers')}
          className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
            !routeSalonId
              ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/25'
              : 'border border-slate-200/90 bg-white/80 text-slate-700 hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:border-indigo-700'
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
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/25'
                  : 'border border-slate-200/90 bg-white/80 text-slate-700 hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:border-indigo-700'
              }`}
            >
              # {salon.nom}
            </button>
          );
        })}
      </div>

      {/* Zone de dépôt Drag & Drop */}
      <form onSubmit={handleUpload} className="surface-card space-y-4 p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-sm font-bold">
          <Upload className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          Déposer un document dans un salon
        </h2>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50/90 p-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/90 p-3 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-7 text-center transition ${
            dragging
              ? 'border-indigo-500 bg-indigo-50/80 dark:border-indigo-400 dark:bg-indigo-950/40'
              : selectedFile
                ? 'border-emerald-400 bg-emerald-50/40 dark:border-emerald-700 dark:bg-emerald-950/20'
                : 'border-slate-300/90 bg-slate-50/60 hover:border-indigo-400 hover:bg-indigo-50/30 dark:border-slate-700 dark:bg-slate-950/40 dark:hover:border-indigo-600'
          }`}
        >
          <input
            ref={fileInputRef}
            id="upload-file"
            type="file"
            accept={ACCEPT_FILES}
            onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
            className="hidden"
          />
          {selectedPreviewUrl ? (
            <img
              src={selectedPreviewUrl}
              alt={selectedFile?.name ?? 'Aperçu'}
              className="mb-3 max-h-40 rounded-xl border border-emerald-200 object-contain shadow-xs dark:border-emerald-800"
            />
          ) : (
            <CloudUpload
              className={`mb-2 h-8 w-8 ${
                selectedFile ? 'text-emerald-600 dark:text-emerald-400' : 'text-indigo-500 dark:text-indigo-400'
              }`}
            />
          )}
          {selectedFile ? (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="text-sm font-bold text-emerald-800 dark:text-emerald-200">{selectedFile.name}</span>
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200">
                {formatFileSize(selectedFile.size)}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  clearSelectedFile();
                }}
                aria-label="Retirer le fichier"
                className="rounded-full p-1 text-slate-500 hover:bg-white hover:text-rose-600 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <>
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Glissez un fichier ici ou cliquez pour parcourir
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                PDF, Word (.doc, .docx), PowerPoint (.ppt, .pptx), images (PNG, JPG, GIF, WebP) · 20 Mo max
              </p>
            </>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="upload-salon" className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">
              Salon de destination
            </label>
            <select
              id="upload-salon"
              value={effectiveUploadSalonId}
              onChange={(e) => setUploadSalonId(e.target.value)}
              className="input-field !py-2"
            >
              {salons.map((s) => (
                <option key={s.id} value={s.id}>
                  # {s.nom}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="upload-caption" className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">
              Commentaire (optionnel)
            </label>
            <div className="flex gap-2">
              <input
                id="upload-caption"
                type="text"
                maxLength={300}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Ex. Support de cours semaine 4"
                className="input-field !py-2 flex-1"
              />
              <button
                type="submit"
                disabled={!selectedFile || !effectiveUploadSalonId || uploading}
                className="btn-primary !py-2 shrink-0"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                {uploading ? 'Envoi…' : 'Envoyer'}
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Liste des fichiers */}
      <section className="surface-card p-5 sm:p-6">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-base font-bold tracking-tight">Documents ({filteredFiles.length})</h2>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrer par nom, salon ou auteur…"
              className="input-field !py-2 !pl-10"
            />
          </div>
        </div>

        {loading ? (
          <p className="py-10 text-center text-sm text-slate-500">Chargement des fichiers…</p>
        ) : filteredFiles.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 py-14 text-center text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <FileText className="mx-auto mb-2.5 h-10 w-10 opacity-40" />
            <p className="text-sm font-medium">Aucun fichier dans cette vue pour le moment.</p>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {filteredFiles.map((f) => {
              const badge = getFileBadge(f.type, f.nom);
              const canDelete = f.estMoi || f.auteurId === user.id || isAdmin;
              return (
                <li
                  key={f.id}
                  className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-3.5 transition hover:border-indigo-200 hover:bg-white sm:flex-row sm:items-center sm:justify-between dark:border-slate-800/80 dark:bg-slate-950/40 dark:hover:border-indigo-900 dark:hover:bg-slate-900"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {isImageFile(f.type, f.nom) ? (
                      <AuthenticatedImage fichier={f} variant="thumb" />
                    ) : (
                      <span className={`shrink-0 rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold ${badge.className}`}>
                        {badge.label}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold">{f.nom}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-medium">{formatFileSize(f.taille)}</span>
                        <span>·</span>
                        {f.salon && (
                          <>
                            <Link
                              to={`/salons/${f.salon.id}`}
                              className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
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
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/60"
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
                        className="rounded-xl p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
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
