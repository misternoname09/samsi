import { useMemo, useState } from 'react';
import { AlertCircle, Check, CheckCircle2, Copy, Eye, EyeOff, Sparkles, UserPlus } from 'lucide-react';
import { api } from '../lib/api.js';
import { buildEmailSuggestions, generateSuggestedPassword } from '../lib/accountSuggestions.js';

export default function CreateUserForm({ onCreated, onCancel }) {
  const [nom, setNom] = useState('');
  const [email, setEmail] = useState('');
  const [emailEditedManually, setEmailEditedManually] = useState(false);
  const [motDePasse, setMotDePasse] = useState('');
  const [role, setRole] = useState('ETUDIANT');
  const [showPwd, setShowPwd] = useState(true);
  const [copiedPwd, setCopiedPwd] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const emailSuggestions = useMemo(() => buildEmailSuggestions(nom), [nom]);

  function handleNameChange(value) {
    setNom(value);
    if (!emailEditedManually) {
      const next = buildEmailSuggestions(value);
      setEmail(next[0] ?? '');
    }
  }

  function handleSuggestPassword() {
    setMotDePasse(generateSuggestedPassword());
    setShowPwd(true);
    setCopiedPwd(false);
  }

  async function handleCopyPassword() {
    if (!motDePasse) return;
    try {
      await navigator.clipboard.writeText(motDePasse);
      setCopiedPwd(true);
      setTimeout(() => setCopiedPwd(false), 2000);
    } catch {
      /* presse-papiers indisponible */
    }
  }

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
      setSuccess(`Compte créé : ${data.user.nom} (${data.user.email}) — mot de passe : ${motDePasse}`);
      setNom('');
      setEmail('');
      setEmailEditedManually(false);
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
      className="mt-4 space-y-3 rounded-2xl border border-slate-200 bg-slate-50/90 p-4 dark:border-slate-800 dark:bg-slate-950/60"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold">Créer un compte utilisateur</h3>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="text-xs font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
          >
            Fermer
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{success}</span>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="admin-user-nom" className="mb-1 block text-xs font-semibold">
            Prénom et nom
          </label>
          <input
            id="admin-user-nom"
            type="text"
            required
            value={nom}
            onChange={(e) => handleNameChange(e.target.value)}
            placeholder="Ex. Sarah Diallo"
            className="input-field !py-2"
          />
          {fieldErrors.nom && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{fieldErrors.nom}</p>}
        </div>

        <div>
          <label htmlFor="admin-user-email" className="mb-1 block text-xs font-semibold">
            Nom d’utilisateur (e-mail)
          </label>
          <input
            id="admin-user-email"
            type="email"
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setEmailEditedManually(Boolean(e.target.value.trim()));
            }}
            placeholder="votrenom@samsi.com"
            className="input-field !py-2"
          />
          {emailSuggestions.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {emailSuggestions.map((sug) => (
                <button
                  key={sug}
                  type="button"
                  onClick={() => {
                    setEmail(sug);
                    setEmailEditedManually(false);
                  }}
                  className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold transition ${
                    email.toLowerCase() === sug
                      ? 'bg-indigo-600 text-white'
                      : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/70 dark:text-indigo-300'
                  }`}
                >
                  {sug}
                </button>
              ))}
            </div>
          )}
          {fieldErrors.email && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{fieldErrors.email}</p>}
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label htmlFor="admin-user-pwd" className="block text-xs font-semibold">
              Mot de passe
            </label>
            <div className="flex items-center gap-2">
              {motDePasse && (
                <button
                  type="button"
                  onClick={handleCopyPassword}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-indigo-600 dark:text-slate-400"
                >
                  {copiedPwd ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                  {copiedPwd ? 'Copié' : 'Copier'}
                </button>
              )}
              <button
                type="button"
                onClick={handleSuggestPassword}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
              >
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Proposer
              </button>
            </div>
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
              className="input-field !py-2 !pr-9"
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
          <label htmlFor="admin-user-role" className="mb-1 block text-xs font-semibold">
            Rôle
          </label>
          <select
            id="admin-user-role"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="input-field !py-2"
          >
            <option value="ETUDIANT">Étudiant</option>
            <option value="DELEGUE">Délégué</option>
            <option value="ADMIN">Administrateur</option>
          </select>
          {fieldErrors.role && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{fieldErrors.role}</p>}
        </div>
      </div>

      <div className="flex justify-end pt-1">
        <button type="submit" disabled={submitting} className="btn-primary !px-4 !py-2 !text-xs">
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          {submitting ? 'Création…' : 'Créer le compte'}
        </button>
      </div>
    </form>
  );
}
