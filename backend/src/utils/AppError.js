/**
 * Erreur applicative avec un code HTTP et un message destiné à l'utilisateur
 * (toujours en français).
 */
export class AppError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }

  static badRequest(message = 'Requête invalide.', details) {
    return new AppError(400, message, details);
  }

  static unauthorized(message = 'Authentification requise.') {
    return new AppError(401, message);
  }

  static forbidden(message = "Vous n'avez pas les droits pour effectuer cette action.") {
    return new AppError(403, message);
  }

  static notFound(message = 'Ressource introuvable.') {
    return new AppError(404, message);
  }

  static conflict(message) {
    return new AppError(409, message);
  }
}
