import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ChevronDown, Eye, EyeOff, Lock, LogIn, Mail } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import AuthShowcase from '../components/AuthShowcase.jsx';
import Avatar from '../components/Avatar.jsx';

const DEMO_ACCOUNTS = [
  { role: 'Admin', nom: 'Nadia Benali', email: 'nadia.benali@samsi.local' },
  { role: 'Délégué', nom: 'Lucas Moreau', email: 'lucas.moreau@samsi.local' },
  { role: 'Étudiante', nom: 'Inès Haddad', email: 'ines.haddad@samsi.local' },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showDemo, setShowDemo] = useState(false);

  const destination = location.state?.from ?? '/';

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login({ email, motDePasse });
      navigate(destination, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  function fillDemo(demoEmail) {
    setEmail(demoEmail);
    setMotDePasse('Samsi2026!');
    setError('');
  }

  return (
    <div className="mx-auto grid min-h-[calc(100dvh-4rem)] max-w-6xl items-center gap-8 px-4 py-8 lg:grid-cols-2 lg:py-12">
      <AuthShowcase />

      <div className="animate-fade-up mx-auto w-full max-w-md">
        <div className="surface-card p-6 sm:p-8">
          <div className="mb-7 text-center">
            <img
              src="/favicon.svg"
              alt=""
              className="mx-auto mb-3.5 h-12 w-12 rounded-2xl shadow-md shadow-indigo-600/25"
            />
            <h1 className="text-2xl font-extrabold tracking-tight">Bon retour sur SAMSI</h1>
            <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
              Connectez-vous pour accéder à votre promotion.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50/90 p-3.5 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Adresse e-mail
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="prenom.nom@samsi.local"
                  className="input-field !pl-10"
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Mot de passe
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-password"
                  type={showPwd ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={motDePasse}
                  onChange={(e) => setMotDePasse(e.target.value)}
                  placeholder="Votre mot de passe"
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
            </div>

            <button type="submit" disabled={submitting} className="btn-primary mt-2 w-full">
              <LogIn className="h-4 w-4" aria-hidden="true" />
              {submitting ? 'Connexion en cours…' : 'Se connecter'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
            Pas encore de compte ?{' '}
            <Link to="/inscription" className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
              Rejoindre la classe
            </Link>
          </p>

          {import.meta.env.DEV && (
            <div className="mt-6 border-t border-slate-200/80 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowDemo((v) => !v)}
                className="flex w-full items-center justify-between text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                <span>Comptes de démonstration (1 clic)</span>
                <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${showDemo ? 'rotate-180' : ''}`} />
              </button>
              {showDemo && (
                <div className="mt-3 space-y-2">
                  {DEMO_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => fillDemo(acc.email)}
                      className="flex w-full items-center justify-between rounded-xl border border-slate-200/90 bg-slate-50/70 px-3 py-2 text-left text-xs transition hover:border-indigo-300 hover:bg-indigo-50/50 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-indigo-700"
                    >
                      <span className="flex items-center gap-2.5">
                        <Avatar nom={acc.nom} size="xs" />
                        <span>
                          <strong className="block font-semibold text-slate-800 dark:text-slate-100">{acc.nom}</strong>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">{acc.role}</span>
                        </span>
                      </span>
                      <span className="rounded-lg bg-indigo-100/80 px-2 py-1 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                        Remplir
                      </span>
                    </button>
                  ))}
                  <p className="pt-1 text-center text-[11px] text-slate-500 dark:text-slate-400">
                    Code : <code className="font-mono font-semibold">MASTER-IA-2026</code> · Mdp :{' '}
                    <code className="font-mono font-semibold">Samsi2026!</code>
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
