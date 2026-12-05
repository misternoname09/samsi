function cleanSlug(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

/**
 * Génère des suggestions d'identifiant `@samsi.com` à partir du nom saisi.
 * Ex. "Samba" -> ["samba@samsi.com"]
 * Ex. "Sarah Diallo" -> ["sarah@samsi.com", "sarah.diallo@samsi.com"]
 */
export function buildEmailSuggestions(fullName) {
  const parts = String(fullName ?? '')
    .trim()
    .split(/\s+/)
    .map(cleanSlug)
    .filter(Boolean);

  if (parts.length === 0) return [];

  const suggestions = [`${parts[0]}@samsi.com`];
  if (parts.length >= 2) {
    const joined = `${parts[0]}.${parts[parts.length - 1]}@samsi.com`;
    if (!suggestions.includes(joined)) {
      suggestions.push(joined);
    }
  }
  return suggestions;
}
