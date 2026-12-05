import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Shield, Trash2, User } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import { api } from '../lib/api.js';
import { getRoleMeta } from '../lib/roles.js';
import Avatar from '../components/Avatar.jsx';

export default function ComptePage() {
  const { user, refreshUser, logout } = useAuth();
  const navigate = useNavigate();
  const roleMeta = getRoleMeta(user.role);

  const [nom, setNom] = useState(user.nom);
  const [ancienMotDePasse, setAncienMotDePasse] = useState('');
  const [nouveauMotDePasse, setNouveauMotDePasse] = useState('');
  const [saving, setSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');

  // Suppression du compte
  const [deletePassword, setDeletePassword] = useState('');
  const [confirmCheck, setConfirmCheck] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  async function handleUpdateProfile(e) {
    e.preventDefault();
    setProfileError('');
    setProfileSuccess('');

    const body = {};
    if (nom.trim() && nom.trim() !== user.nom) body.nom = nom.trim();
    if (nouveauMotDePasse) {
      body.ancienMotDePasse = ancienMotDePasse;
      body.nouveauMotDePasse = nouveauMotDePasse;
    }

    if (Object.keys(body).length === 0) {
      setProfileError('Aucune modification à enregistrer.');
      return;
    }

    setSaving(true);
    try {
      await api('/auth/me', { method: 'PATCH', body });
      await refreshUser();
      setAncienMotDePasse('');
      setNouveauMotDePasse('');
      setProfileSuccess('Votre profil a été mis à jour.');
    } catch (err) {
      setProfileError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteAccount(e) {
    e.preventDefault();
    setDeleteError('');
    setDeleting(true);
    try {
      await api('/auth/me', {
        method: 'DELETE',
        body: { motDePasse: deletePassword },
      });
      await logout();
      navigate('/connexion', { replace: true });
    } catch (err) {
      setDeleteError(err.message);
      setDeleting(false);
    }
  }

  return (
    <div className="animate-fade-up mx-auto max-w-3xl space-y-6 px-4 py-6 sm:py-8">
      <div className="flex items-center gap-3.5">
        <Avatar nom={user.nom} size="lg" />
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight">
            <User className="h-5 w-5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            Mon compte & données personnelles
          </h1>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            Gérez vos informations et exercez votre droit à la suppression complète de vos données.
          </p>
        </div>
      </div>

      {/* Résumé des données minimales collectées */}
      <section className="surface-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Données conservées par SAMSI</h2>
          <Link
            to="/confidentialite"
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
          >
            <Shield className="h-3.5 w-3.5" />
            Politique de confidentialité
          </Link>
        </div>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-slate-500 dark:text-slate-400">Nom</dt>
            <dd className="font-medium">{user.nom}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500 dark:text-slate-400">Adresse e-mail</dt>
            <dd className="font-medium">{user.email}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500 dark:text-slate-400">Classe</dt>
            <dd className="font-medium">{user.classe?.nom}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500 dark:text-slate-400">Rôle</dt>
            <dd>
              <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${roleMeta.badgeClass}`}>
                {roleMeta.label}
              </span>
            </dd>
          </div>
        </dl>
      </section>

      {/* Modification du profil */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold">Modifier mon profil ou mon mot de passe</h2>

        {profileError && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{profileError}</span>
          </div>
        )}
        {profileSuccess && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{profileSuccess}</span>
          </div>
        )}

        <form onSubmit={handleUpdateProfile} className="mt-4 space-y-4">
          <div>
            <label htmlFor="profile-nom" className="mb-1 block text-xs font-medium">
              Prénom et nom
            </label>
            <input
              id="profile-nom"
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={nom}
              onChange={(e) => setNom(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="profile-old-pwd" className="mb-1 block text-xs font-medium">
                Mot de passe actuel (si changement)
              </label>
              <input
                id="profile-old-pwd"
                type="password"
                autoComplete="current-password"
                value={ancienMotDePasse}
                onChange={(e) => setAncienMotDePasse(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="profile-new-pwd" className="mb-1 block text-xs font-medium">
                Nouveau mot de passe (optionnel)
              </label>
              <input
                id="profile-new-pwd"
                type="password"
                autoComplete="new-password"
                value={nouveauMotDePasse}
                onChange={(e) => setNouveauMotDePasse(e.target.value)}
                placeholder="8 car. min (lettres + chiffres)"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {saving ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </form>
      </section>

      {/* Suppression du compte et des messages (RGPD) */}
      <section className="rounded-2xl border border-rose-200 bg-rose-50/40 p-5 dark:border-rose-900/60 dark:bg-rose-950/20">
        <h2 className="flex items-center gap-2 text-base font-semibold text-rose-800 dark:text-rose-300">
          <Trash2 className="h-5 w-5" aria-hidden="true" />
          Supprimer mon compte et tous mes messages
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-rose-900/80 dark:text-rose-200/80">
          Cette action est irréversible : votre compte, tous vos messages de salons (y compris anonymes), vos messages
          privés, vos publications et les fichiers que vous avez déposés seront définitivement effacés.
        </p>

        {deleteError && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-100 p-3 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{deleteError}</span>
          </div>
        )}

        <form onSubmit={handleDeleteAccount} className="mt-4 space-y-3">
          <div>
            <label htmlFor="delete-pwd" className="mb-1 block text-xs font-medium text-rose-900 dark:text-rose-200">
              Confirmez votre mot de passe actuel
            </label>
            <input
              id="delete-pwd"
              type="password"
              required
              autoComplete="current-password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              className="w-full max-w-sm rounded-xl border border-rose-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-rose-500 dark:border-rose-800 dark:bg-slate-950"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-2 text-xs text-rose-900 dark:text-rose-200">
            <input
              type="checkbox"
              checked={confirmCheck}
              onChange={(e) => setConfirmCheck(e.target.checked)}
              className="mt-0.5 rounded border-rose-300 text-rose-600 focus:ring-rose-500"
            />
            <span>Je comprends que la suppression de mon compte et de mes messages est définitive.</span>
          </label>

          <button
            type="submit"
            disabled={!confirmCheck || !deletePassword || deleting}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {deleting ? 'Suppression en cours…' : 'Supprimer définitivement mon compte'}
          </button>
        </form>
      </section>
    </div>
  );
}
