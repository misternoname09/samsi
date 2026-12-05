import { useState } from 'react';
import { AlertCircle, CheckCircle2, Eye, EyeOff, RefreshCw, UserPlus } from 'lucide-react';
import { api } from '../lib/api.js';

function generateTempPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  let pwd = '';
  for (const b of bytes) pwd += chars[b % chars.length];
  return `${pwd}7a`;
}

export default function CreateUserForm({ onCreated, onCancel }) {
  const [nom, setNom] = useState('');
  const [email, setEmail] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [role, setRole] = useState('ETUDIANT');
  const [showPwd, setShowPwd] = useState(true);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setFieldErrors({});
    setSuccess('');
    setSubmitting(true);

    try {
      const data = await api('/admin/users', {
        method: 'POST',
        body: { nom, email, motDePasse, role },
      });
      setSuccess(`Compte créé pour ${data.user.nom} (${data.user.email}).`);
      setNom('');
      setEmail('');
      setMotDePasse('');
      setRole('ETUDIANT');
      onCreated?.(data.user);
    } catch (err) {
      setError(err.message);
      if (Array.isArray(err.details)) {
        const mapped = {};
        for (const item of err.details) {
          if (item.champ && !mapped[item.champ]) mapped[item.champ] = item.message;
        }
        setFieldErrors(mapped);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Créer un compte utilisateur</h3>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="text-xs text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
          >
            Fermer
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{success}</span>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="admin-user-nom" className="mb-1 block text-xs font-medium">
            Prénom et nom
          </label>
          <input
            id="admin-user-nom"
            type="text"
            required
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            placeholder="Ex. Sarah Diallo"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-900"
          />
          {fieldErrors.nom && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{fieldErrors.nom}</p>}
        </div>

        <div>
          <label htmlFor="admin-user-email" className="mb-1 block text-xs font-medium">
            Adresse e-mail
          </label>
          <input
            id="admin-user-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="sarah.diallo@samsi.local"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-900"
          />
          {fieldErrors.email && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{fieldErrors.email}</p>}
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label htmlFor="admin-user-pwd" className="block text-xs font-medium">
              Mot de passe initial
            </label>
            <button
              type="button"
              onClick={() => setMotDePasse(generateTempPassword())}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              Générer
            </button>
          </div>
          <div className="relative">
            <input
              id="admin-user-pwd"
              type={showPwd ? 'text' : 'password'}
              required
              minLength={8}
              value={motDePasse}
              onChange={(e) => setMotDePasse(e.target.value)}
              placeholder="8 car. min (lettres + chiffres)"
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-9 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-900"
            />
            <button
              type="button"
              onClick={() => setShowPwd((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-slate-700 dark:text-slate-400"
              aria-label={showPwd ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
            >
              {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {fieldErrors.motDePasse && (
            <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{fieldErrors.motDePasse}</p>
          )}
        </div>

        <div>
          <label htmlFor="admin-user-role" className="mb-1 block text-xs font-medium">
            Rôle
          </label>
          <select
            id="admin-user-role"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="ETUDIANT">Étudiant</option>
            <option value="DELEGUE">Délégué</option>
            <option value="ADMIN">Administrateur</option>
          </select>
          {fieldErrors.role && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{fieldErrors.role}</p>}
        </div>
      </div>

      <div className="flex justify-end pt-1">
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          {submitting ? 'Création…' : 'Créer le compte'}
        </button>
      </div>
    </form>
  );
}
