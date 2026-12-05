import { Link } from 'react-router-dom';
import { ArrowLeft, Shield } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';

export default function PrivacyPage() {
  const { user } = useAuth();

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Link
        to={user ? '/' : '/connexion'}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-400"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Retour
      </Link>

      <article className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-indigo-100 p-2.5 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
            <Shield className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Politique de confidentialité</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">SAMSI — Plateforme de classe Master IA</p>
          </div>
        </div>

        <section className="space-y-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">1. Données collectées</h2>
          <p>
            SAMSI applique le principe de minimisation : seuls votre <strong>nom</strong> et votre{' '}
            <strong>adresse e-mail</strong> sont demandés à l’inscription, ainsi que les contenus que vous choisissez
            de publier (messages, publications, fichiers, échéances). Aucun traceur publicitaire n’est présent.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">2. Sécurité et cloisonnement</h2>
          <p>
            Votre mot de passe est systématiquement haché (algorithme bcrypt) et n’est jamais stocké en clair. Chaque
            compte n’accède qu’aux salons, fichiers, annonces et membres de sa propre classe. Les adresses e-mail des
            autres étudiants ne sont pas affichées publiquement.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            3. Fonctionnement de l’anonymat et modération
          </h2>
          <p>
            Vous pouvez publier des messages ou des publications en mode <strong>anonyme</strong> : votre nom est alors
            remplacé par « Anonyme » pour tous les étudiants et les délégués. En revanche, afin de prévenir les abus et
            assurer la modération de la classe, <strong>l’administrateur de la plateforme</strong> voit l’auteur réel
            des contenus anonymes ainsi que l’activité de la classe.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            4. Vos droits et suppression de compte (RGPD)
          </h2>
          <p>
            Vous pouvez demander ou effectuer à tout moment la suppression complète de votre compte, ce qui entraîne
            l’effacement de vos données personnelles, de vos messages, de vos publications et des fichiers que vous avez
            déposés.
          </p>
        </section>
      </article>
    </div>
  );
}
