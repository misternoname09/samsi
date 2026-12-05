import { Link } from 'react-router-dom';
import { ArrowLeft, Shield, Trash2 } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';

export default function PrivacyPage() {
  const { user } = useAuth();

  return (
    <div className="animate-fade-up mx-auto max-w-3xl px-4 py-6 sm:py-8">
      <Link
        to={user ? '/' : '/connexion'}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Retour
      </Link>

      <article className="surface-card space-y-6 p-6 sm:p-8">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-600/20">
            <Shield className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Politique de confidentialité</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">SAMSI — Plateforme de classe Master IA</p>
          </div>
        </div>

        <section className="space-y-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">1. Données collectées</h2>
          <p>
            SAMSI applique le principe de minimisation : seuls votre <strong>nom</strong> et votre{' '}
            <strong>adresse e-mail</strong> sont demandés à l’inscription, ainsi que les contenus que vous choisissez
            de publier (messages, publications, fichiers, échéances). Aucun traceur publicitaire ni cookie tiers n’est
            utilisé.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">2. Sécurité et cloisonnement</h2>
          <p>
            Votre mot de passe est haché avec l’algorithme <strong>bcrypt</strong> et n’est jamais stocké en clair. Les
            échanges en production transitent en HTTPS. Chaque membre n’accède qu’aux salons, fichiers, annonces,
            échéances et membres de sa propre classe, et aucun étudiant ni délégué ne peut lire les messages privés
            d’un autre utilisateur.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            3. Mode anonyme et supervision par l’administrateur
          </h2>
          <p>
            Vous pouvez envoyer des messages dans les salons et publier sur le mur en mode <strong>anonyme</strong> :
            votre identité est alors remplacée par « Anonyme » pour tous les étudiants et délégués (aucun identifiant
            n’est transmis à leur navigateur). Toutefois, afin de garantir la modération et le respect de la charte de
            la classe, <strong>l’administrateur de la plateforme</strong> a accès à l’auteur réel des contenus anonymes
            ainsi qu’au journal de supervision des échanges de la classe.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            4. Conservation et suppression du compte (RGPD)
          </h2>
          <p>
            Vos données sont conservées pour la durée de l’année universitaire. Vous pouvez à tout moment supprimer
            définitivement votre compte, ce qui entraîne l’effacement immédiat de vos données personnelles, de tous vos
            messages (salons, anonymes et messages privés), de vos publications et de vos fichiers partagés.
          </p>
          {user && (
            <div className="pt-2">
              <Link
                to="/compte"
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Gérer mes données ou supprimer mon compte
              </Link>
            </div>
          )}
        </section>
      </article>
    </div>
  );
}
