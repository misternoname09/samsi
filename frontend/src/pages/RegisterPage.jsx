import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, UserPlus } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [nom, setNom] = useState('');
  const [email, setEmail] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [codeInvitation, setCodeInvitation] = useState(() => searchParams.get('code') ?? '');
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setFieldErrors({});

    if (motDePasse !== confirmation) {
      setFieldErrors({ confirmation: 'Les deux mots de passe ne correspondent pas.' });
      return;
    }

    setSubmitting(true);
    try {
      await register({ nom, email, motDePasse, codeInvitation });
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message);
      if (Array.isArray(err.details)) {
        const mapped = {};
        for (const item of err.details) {
          if (item.champ && !mapped[item.champ]) {
            mapped[item.champ] = item.message;
          }
        }
        setFieldErrors(mapped);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-10 sm:py-14">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-6 text-center">
          <img src="/favicon.svg" alt="" className="mx-auto mb-3 h-11 w-11" />
          <h1 className="text-2xl font-bold">Rejoindre une classe</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Créez votre compte SAMSI à l’aide du code d’invitation fourni par la classe.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="reg-code" className="mb-1 block text-sm font-medium">
              Code d’invitation de la classe
            </label>
            <input
              id="reg-code"
              type="text"
              required
              value={codeInvitation}
              onChange={(e) => setCodeInvitation(e.target.value)}
              placeholder="Ex. MASTER-IA-2026"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm uppercase outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950"
            />
            {fieldErrors.codeInvitation && (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{fieldErrors.codeInvitation}</p>
            )}
          </div>

          <div>
            <label htmlFor="reg-nom" className="mb-1 block text-sm font-medium">
              Prénom et nom
            </label>
            <input
              id="reg-nom"
              type="text"
              required
              autoComplete="name"
              value={nom}
              onChange={(e) => setNom(e.target.value)}
              placeholder="Ex. Sarah Diallo"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950"
            />
            {fieldErrors.nom && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{fieldErrors.nom}</p>}
          </div>

          <div>
            <label htmlFor="reg-email" className="mb-1 block text-sm font-medium">
              Adresse e-mail
            </label>
            <input
              id="reg-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="prenom.nom@exemple.fr"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950"
            />
            {fieldErrors.email && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{fieldErrors.email}</p>}
          </div>

          <div>
            <label htmlFor="reg-password" className="mb-1 block text-sm font-medium">
              Mot de passe
            </label>
            <div className="relative">
              <input
                id="reg-password"
                type={showPwd ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={motDePasse}
                onChange={(e) => setMotDePasse(e.target.value)}
                placeholder="8 caractères minimum (lettres + chiffres)"
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 pr-10 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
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
            <label htmlFor="reg-confirm" className="mb-1 block text-sm font-medium">
              Confirmer le mot de passe
            </label>
            <input
              id="reg-confirm"
              type={showPwd ? 'text' : 'password'}
              required
              autoComplete="new-password"
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              placeholder="Répétez votre mot de passe"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950"
            />
            {fieldErrors.confirmation && (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{fieldErrors.confirmation}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            {submitting ? 'Création du compte…' : 'Créer mon compte'}
          </button>
        </form>

        <p className="mt-4 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          SAMSI ne collecte que votre nom et votre adresse e-mail. Vous pourrez supprimer votre compte et vos messages
          à tout moment.{' '}
          <Link to="/confidentialite" className="underline hover:text-indigo-600 dark:hover:text-indigo-400">
            Voir la politique de confidentialité
          </Link>
          .
        </p>

        <p className="mt-4 text-center text-sm text-slate-600 dark:text-slate-400">
          Déjà inscrit ?{' '}
          <Link to="/connexion" className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
            Se connecter
          </Link>
        </p>
      </div>
    </div>
  );
}
