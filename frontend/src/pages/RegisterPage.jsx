import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Sparkles,
  User,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import AuthShowcase from '../components/AuthShowcase.jsx';
import { buildEmailSuggestions, generateSuggestedPassword } from '../lib/accountSuggestions.js';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [nom, setNom] = useState('');
  const [email, setEmail] = useState('');
  const [emailEditedManually, setEmailEditedManually] = useState(false);
  const [motDePasse, setMotDePasse] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [codeInvitation, setCodeInvitation] = useState(() => searchParams.get('code') ?? '');
  const [showPwd, setShowPwd] = useState(false);
  const [copiedPwd, setCopiedPwd] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const emailSuggestions = useMemo(() => buildEmailSuggestions(nom), [nom]);

  function handleNameChange(value) {
    setNom(value);
    if (!emailEditedManually) {
      const next = buildEmailSuggestions(value);
      setEmail(next[0] ?? '');
    }
  }

  function applySuggestion(suggestedEmail) {
    setEmail(suggestedEmail);
    setEmailEditedManually(false);
  }

  function handleSuggestPassword() {
    const pwd = generateSuggestedPassword();
    setMotDePasse(pwd);
    setConfirmation(pwd);
    setShowPwd(true);
    setCopiedPwd(false);
    setFieldErrors((prev) => ({ ...prev, motDePasse: undefined, confirmation: undefined }));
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
    <div className="mx-auto grid min-h-[calc(100dvh-4rem)] max-w-6xl items-center gap-8 px-4 py-8 lg:grid-cols-2 lg:py-12">
      <AuthShowcase />

      <div className="animate-fade-up mx-auto w-full max-w-md">
        <div className="surface-card p-6 sm:p-8">
          <div className="mb-6 text-center">
            <img
              src="/favicon.svg"
              alt=""
              className="mx-auto mb-3 h-12 w-12 rounded-2xl shadow-md shadow-indigo-600/25"
            />
            <h1 className="text-2xl font-extrabold tracking-tight">Rejoindre la classe</h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Créez votre compte avec le code d’invitation de la promotion.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50/90 p-3.5 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label
                htmlFor="reg-code"
                className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400"
              >
                Code d’invitation
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reg-code"
                  type="text"
                  required
                  value={codeInvitation}
                  onChange={(e) => setCodeInvitation(e.target.value)}
                  placeholder="Ex. MASTER-IA-2026"
                  className="input-field !pl-10 font-mono uppercase"
                />
              </div>
              {fieldErrors.codeInvitation && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{fieldErrors.codeInvitation}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="reg-nom"
                className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400"
              >
                Prénom et nom
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reg-nom"
                  type="text"
                  required
                  autoComplete="name"
                  value={nom}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="Ex. Sarah Diallo"
                  className="input-field !pl-10"
                />
              </div>
              {fieldErrors.nom && <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{fieldErrors.nom}</p>}
            </div>

            <div>
              <label
                htmlFor="reg-email"
                className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400"
              >
                Nom d’utilisateur (e-mail)
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reg-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setEmailEditedManually(Boolean(e.target.value.trim()));
                  }}
                  placeholder="votrenom@samsi.com"
                  className="input-field !pl-10"
                />
              </div>

              {emailSuggestions.length > 0 && (
                <div className="mt-2 rounded-xl border border-indigo-200/80 bg-indigo-50/60 px-3 py-2 text-xs dark:border-indigo-900/60 dark:bg-indigo-950/30">
                  <p className="font-medium text-indigo-900 dark:text-indigo-200">
                    Identifiant suggéré pour votre compte :
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {emailSuggestions.map((sug) => {
                      const active = email.toLowerCase() === sug;
                      return (
                        <button
                          key={sug}
                          type="button"
                          onClick={() => applySuggestion(sug)}
                          className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold transition ${
                            active
                              ? 'bg-indigo-600 text-white shadow-2xs'
                              : 'bg-white text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-100 dark:bg-slate-900 dark:text-indigo-300 dark:ring-indigo-800'
                          }`}
                        >
                          {sug}
                        </button>
                      );
                    })}
                  </div>
                  {!motDePasse && (
                    <p className="mt-1.5 text-[11px] text-indigo-700/90 dark:text-indigo-300/90">
                      Choisissez ou générez maintenant votre mot de passe ci-dessous.
                    </p>
                  )}
                </div>
              )}

              {fieldErrors.email && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{fieldErrors.email}</p>
              )}
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label
                  htmlFor="reg-password"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400"
                >
                  Mot de passe
                </label>
                <div className="flex items-center gap-2">
                  {motDePasse && (
                    <button
                      type="button"
                      onClick={handleCopyPassword}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400"
                    >
                      {copiedPwd ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                      {copiedPwd ? 'Copié' : 'Copier'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSuggestPassword}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:bg-indigo-950/70 dark:text-indigo-300 dark:hover:bg-indigo-900/70"
                  >
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    Proposer un mot de passe
                  </button>
                </div>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reg-password"
                  type={showPwd ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={motDePasse}
                  onChange={(e) => setMotDePasse(e.target.value)}
                  placeholder="8 car. min (lettres + chiffres)"
                  className="input-field !pl-10 !pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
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
              <label
                htmlFor="reg-confirm"
                className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400"
              >
                Confirmer le mot de passe
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reg-confirm"
                  type={showPwd ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={confirmation}
                  onChange={(e) => setConfirmation(e.target.value)}
                  placeholder="Répétez votre mot de passe"
                  className="input-field !pl-10"
                />
              </div>
              {fieldErrors.confirmation && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{fieldErrors.confirmation}</p>
              )}
            </div>

            <button type="submit" disabled={submitting} className="btn-primary mt-2 w-full">
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              {submitting ? 'Création du compte…' : 'Créer mon compte'}
            </button>
          </form>

          <p className="mt-4 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Seuls votre nom et votre e-mail sont collectés.{' '}
            <Link to="/confidentialite" className="underline hover:text-indigo-600 dark:hover:text-indigo-400">
              Politique de confidentialité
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
    </div>
  );
}
