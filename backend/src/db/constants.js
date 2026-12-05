export const ROLES = Object.freeze({
  ETUDIANT: 'ETUDIANT',
  DELEGUE: 'DELEGUE',
  ADMIN: 'ADMIN',
});

export const ROLE_VALUES = Object.freeze(Object.values(ROLES));

export const SALON_TYPES = Object.freeze({
  GENERAL: 'GENERAL',
  MATIERE: 'MATIERE',
  PROJET: 'PROJET',
});

export const SALON_TYPE_VALUES = Object.freeze(Object.values(SALON_TYPES));

export const ALLOWED_REACTION_EMOJIS = Object.freeze([
  '👍',
  '❤️',
  '😂',
  '🔥',
  '✅',
  '🎉',
  '👀',
  '🙏',
]);
