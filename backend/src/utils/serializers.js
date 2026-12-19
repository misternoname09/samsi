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

function serializeAuthorForViewer(auteur, anonyme, viewer) {
  const isAdmin = viewer?.role === ROLES.ADMIN;
  if (anonyme && !isAdmin) {
    return { id: null, nom: 'Anonyme', role: null };
  }
  return auteur ? { id: auteur.id, nom: auteur.nom, role: auteur.role } : { id: null, nom: 'Utilisateur supprimé', role: null };
}

export function serializeReactions(reactions = [], viewer = null) {
  const byEmoji = new Map();
  for (const r of reactions) {
    let group = byEmoji.get(r.emoji);
    if (!group) {
      group = { emoji: r.emoji, count: 0, userIds: [], auteurs: [], parMoi: false };
      byEmoji.set(r.emoji, group);
    }
    group.count += 1;
    group.userIds.push(r.userId);
    if (r.user?.nom) group.auteurs.push(r.user.nom);
    if (viewer?.id && r.userId === viewer.id) group.parMoi = true;
  }
  return [...byEmoji.values()];
}

/**
 * Sérialise un message (salon ou MP) en respectant strictement l'anonymat :
 * - Pour un étudiant ou un délégué, un message anonyme ne contient jamais l'identifiant
 *   ni le nom réel de l'auteur (ni sur le message, ni sur son message parent).
 * - Pour l'administrateur, l'auteur réel est toujours inclus avec `anonyme: true`.
 */
export function serializeMessage(message, viewer) {
  const isAdmin = viewer?.role === ROLES.ADMIN;
  const estMoi = viewer?.id ? message.auteurId === viewer.id : false;
  const auteurMasque = Boolean(message.anonyme && !isAdmin);
  const flammeViewed = Boolean(
    message.flamme &&
      viewer?.id &&
      message.flammeViews?.some((view) => view.userId === viewer.id),
  );

  return {
    id: message.id,
    salonId: message.salonId ?? null,
    destinataireId: message.destinataireId ?? null,
    texte: message.texte,
    anonyme: Boolean(message.anonyme),
    auteurMasque,
    estMoi,
    auteurId: auteurMasque ? null : message.auteurId,
    auteur: serializeAuthorForViewer(message.auteur, message.anonyme, viewer),
    parentId: message.parentId ?? null,
    parent: message.parent
      ? {
          id: message.parent.id,
          texte: message.parent.texte,
          anonyme: Boolean(message.parent.anonyme),
          auteur: serializeAuthorForViewer(message.parent.auteur, message.parent.anonyme, viewer),
        }
      : null,
    fichiers: (message.fichiers ?? []).map((f) => ({
      id: f.id,
      nom: f.nom,
      taille: f.taille,
      type: f.type,
      createdAt: f.createdAt,
    })),
    reactions: serializeReactions(message.reactions ?? [], viewer),
    flamme: Boolean(message.flamme),
    flammeExpiresAt: message.flammeExpiresAt ?? null,
    flammeViewed,
    luAt: message.luAt ?? null,
    createdAt: message.createdAt,
  };
}

/**
 * Sérialise une annonce ou une publication en masquant l'auteur si `anonyme` est vrai
 * pour tout utilisateur non administrateur.
 */
export function serializePost(post, viewer) {
  const isAdmin = viewer?.role === ROLES.ADMIN;
  const estMoi = viewer?.id ? post.auteurId === viewer.id : false;
  const auteurMasque = Boolean(post.anonyme && !isAdmin);

  return {
    id: post.id,
    titre: post.titre,
    texte: post.texte,
    ...(typeof post.epinglee === 'boolean' && { epinglee: post.epinglee }),
    anonyme: Boolean(post.anonyme),
    auteurMasque,
    estMoi,
    auteurId: auteurMasque ? null : post.auteurId,
    auteur: serializeAuthorForViewer(post.auteur, post.anonyme, viewer),
    createdAt: post.createdAt,
  };
}
