import { ROLES } from '../db/constants.js';

/**
 * Sérialise un utilisateur sans jamais exposer son motDePasseHash.
 * Le code d'invitation de la classe n'est inclus que pour les rôles DELEGUE et ADMIN.
 */
export function serializeUser(user) {
  const canSeeCode = user.role === ROLES.ADMIN || user.role === ROLES.DELEGUE;
  return {
    id: user.id,
    nom: user.nom,
    email: user.email,
    role: user.role,
    classeId: user.classeId,
    createdAt: user.createdAt,
    ...(user.classe && {
      classe: {
        id: user.classe.id,
        nom: user.classe.nom,
        ...(canSeeCode && { codeInvitation: user.classe.codeInvitation }),
      },
    }),
  };
}

/**
 * Sérialise un membre de la classe vu par un autre utilisateur.
 * Pour respecter la minimisation des données, l'e-mail n'est visible
 * que par l'utilisateur lui-même et par l'administrateur.
 */
export function serializeMember(member, viewer) {
  const showEmail = viewer.role === ROLES.ADMIN || viewer.id === member.id;
  return {
    id: member.id,
    nom: member.nom,
    role: member.role,
    createdAt: member.createdAt,
    ...(showEmail && { email: member.email }),
  };
}
