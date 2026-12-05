export const ROLE_META = {
  ETUDIANT: {
    label: 'Étudiant',
    badgeClass:
      'bg-slate-100 text-slate-700 ring-1 ring-slate-200/80 dark:bg-slate-800/90 dark:text-slate-300 dark:ring-slate-700/80',
    droits: [
      'Lire et écrire dans les salons de la classe (mode normal ou anonyme)',
      'Publier sur le mur de la classe (mode normal ou anonyme)',
      'Envoyer des messages privés aux membres de la classe',
      'Partager et télécharger des fichiers, consulter les annonces et l’agenda',
    ],
  },
  DELEGUE: {
    label: 'Délégué',
    badgeClass:
      'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80 dark:bg-indigo-950/70 dark:text-indigo-300 dark:ring-indigo-800/70',
    droits: [
      'Tous les droits d’un étudiant',
      'Créer de nouveaux salons par matière ou par projet',
      'Publier et épingler des annonces de classe',
      'Ajouter, modifier et gérer les échéances de l’agenda',
    ],
  },
  ADMIN: {
    label: 'Administrateur',
    badgeClass:
      'bg-amber-50 text-amber-800 ring-1 ring-amber-200/90 dark:bg-amber-950/70 dark:text-amber-300 dark:ring-amber-800/70',
    droits: [
      'Tous les droits de la plateforme',
      'Créer et gérer les comptes, attribuer les rôles (étudiant, délégué, admin)',
      'Modérer et supprimer tout contenu',
      'Voir l’auteur réel des messages et publications anonymes ainsi que l’activité de la classe',
    ],
  },
};

export function getRoleMeta(role) {
  return ROLE_META[role] ?? ROLE_META.ETUDIANT;
}
