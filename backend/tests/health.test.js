import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';

const app = createApp();
const frontendDist = fileURLToPath(new URL('../../frontend/dist/index.html', import.meta.url));

describe('Socle API', () => {
  it('GET /api/health répond ok avec la base de données', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', service: 'SAMSI', db: 'ok' });
  });

  it('renvoie une 404 en français pour une route inconnue', async () => {
    const res = await request(app).get('/api/nexiste-pas');
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/Route introuvable/);
  });

  it('refuse un JSON mal formé avec un message clair', async () => {
    const res = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"mal": forme');
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Corps de requête JSON invalide.');
  });

  it('ajoute les en-têtes de sécurité et masque Express', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toMatch(/connect-src[^;]*wss:/);
    expect(res.headers['content-security-policy']).toMatch(/img-src[^;]*blob:/);
  });

  it.skipIf(!existsSync(frontendDist))('sert le frontend compilé et les routes SPA en mode production', async () => {
    const prodApp = createApp({ serveFrontend: true });
    const home = await request(prodApp).get('/');
    expect(home.status).toBe(200);
    expect(home.headers['content-type']).toMatch(/text\/html/);
    expect(home.text).toContain('<title>SAMSI</title>');

    // Route profonde React Router -> renvoie index.html
    const deepRoute = await request(prodApp).get('/salons/test-id');
    expect(deepRoute.status).toBe(200);
    expect(deepRoute.text).toContain('<title>SAMSI</title>');

    // Les routes /api inconnues renvoient toujours 404 JSON
    const apiMissing = await request(prodApp).get('/api/inconnue');
    expect(apiMissing.status).toBe(404);
    expect(apiMissing.body.error).toMatch(/Route introuvable/);
  });
});
