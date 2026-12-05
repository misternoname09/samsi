import { getStoredToken } from './token.js';

/**
 * Client HTTP pour l'API SAMSI.
 * Ajoute automatiquement le jeton Bearer s'il existe et renvoie le JSON
 * ou lève une erreur contenant le message en français renvoyé par le serveur.
 */
export async function api(path, { method = 'GET', body, headers, token } = {}) {
  const authToken = token ?? getStoredToken();
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      ...(body && !isFormData && { 'Content-Type': 'application/json' }),
      ...(authToken && { Authorization: `Bearer ${authToken}` }),
      ...headers,
    },
    body: body ? (isFormData ? body : JSON.stringify(body)) : undefined,
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const error = new Error(data?.error ?? `Erreur ${res.status}`);
    error.status = res.status;
    error.details = data?.details;
    throw error;
  }
  return data;
}
