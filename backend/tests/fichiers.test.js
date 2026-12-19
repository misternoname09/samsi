import { rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createServer } from '../src/server.js';
import { prisma, disconnectPrisma } from '../src/db/prisma.js';
import { ROLES, SALON_TYPES } from '../src/db/constants.js';
import { seedDatabase } from '../prisma/seed.js';
import { signToken } from '../src/utils/jwt.js';
import { DiskStorage } from '../src/storage/DiskStorage.js';
import { S3Storage } from '../src/storage/S3Storage.js';
import { createStorageProvider } from '../src/storage/index.js';

const testUploadDir = fileURLToPath(new URL('../uploads-test', import.meta.url));

const VALID_PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n');
const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);
const VALID_DOCX = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00, 0x08, 0x00]);
const EXE_HEADER = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);

let app;
let server;
let io;
let admin;
let ines;
let thomas;
let adminToken;
let inesToken;
let thomasToken;
let salonGeneral;
let salonDeep;

beforeAll(async () => {
  await rm(testUploadDir, { recursive: true, force: true });
  await prisma.classe.deleteMany();
  await seedDatabase(prisma, { force: true });

  [admin, ines, thomas] = await Promise.all([
    prisma.user.findUnique({ where: { email: 'samba@samsi.com' } }),
    prisma.user.findUnique({ where: { email: 'ines@samsi.com' } }),
    prisma.user.findUnique({ where: { email: 'thomas@samsi.com' } }),
  ]);

  adminToken = signToken(admin);
  inesToken = signToken(ines);
  thomasToken = signToken(thomas);

  const salons = await prisma.salon.findMany({ where: { classeId: admin.classeId } });
  salonGeneral = salons.find((s) => s.type === SALON_TYPES.GENERAL);
  salonDeep = salons.find((s) => s.nom === 'Apprentissage Profond');

  ({ app, server, io } = createServer());
  await new Promise((resolve) => server.listen(0, resolve));
});

afterAll(async () => {
  io.close();
  await new Promise((resolve) => server.close(resolve));
  await disconnectPrisma();
  await rm(testUploadDir, { recursive: true, force: true });
});

describe('Partage de fichiers — upload, liste, téléchargement et suppression', () => {
  it('envoie un PDF, un PNG et un DOCX valides, les liste par salon et permet le téléchargement contrôlé', async () => {
    const upPdf = await request(app)
      .post(`/api/fichiers/salon/${salonDeep.id}`)
      .set('Authorization', `Bearer ${inesToken}`)
      .field('texte', 'Voici le support du cours')
      .attach('fichier', VALID_PDF, { filename: 'Cours_Transformers.pdf', contentType: 'application/pdf' });

    expect(upPdf.status).toBe(201);
    expect(upPdf.body.fichier).toMatchObject({
      nom: 'Cours_Transformers.pdf',
      type: 'application/pdf',
      taille: VALID_PDF.length,
      salonId: salonDeep.id,
    });
    expect(upPdf.body.fichier.chemin).toBeUndefined();
    expect(upPdf.body.message.fichiers).toHaveLength(1);

    const upPng = await request(app)
      .post(`/api/fichiers/salon/${salonGeneral.id}`)
      .set('Authorization', `Bearer ${inesToken}`)
      .attach('fichier', VALID_PNG, { filename: 'schema.png', contentType: 'image/png' });
    expect(upPng.status).toBe(201);

    const upDocx = await request(app)
      .post(`/api/fichiers/salon/${salonDeep.id}`)
      .set('Authorization', `Bearer ${inesToken}`)
      .attach('fichier', VALID_DOCX, {
        filename: 'compte-rendu.docx',
        contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      });
    expect(upDocx.status).toBe(201);

    // Liste filtrée par salon
    const listDeep = await request(app)
      .get(`/api/fichiers?salonId=${salonDeep.id}`)
      .set('Authorization', `Bearer ${thomasToken}`);
    expect(listDeep.status).toBe(200);
    expect(listDeep.body.fichiers).toHaveLength(2);

    // Liste complète de la classe
    const listAll = await request(app)
      .get('/api/fichiers')
      .set('Authorization', `Bearer ${thomasToken}`);
    expect(listAll.status).toBe(200);
    expect(listAll.body.fichiers).toHaveLength(3);

    // Téléchargement authentifié par un autre étudiant de la même classe
    const dl = await request(app)
      .get(`/api/fichiers/${upPdf.body.fichier.id}/download`)
      .set('Authorization', `Bearer ${thomasToken}`);
    expect(dl.status).toBe(200);
    expect(dl.headers['content-type']).toMatch(/application\/pdf/);
    expect(dl.headers['x-content-type-options']).toBe('nosniff');
    expect(dl.headers['content-disposition']).toMatch(/attachment;/);
    expect(Buffer.compare(dl.body, VALID_PDF)).toBe(0);

    // Aperçu ?inline=1 : autorisé pour une image sûre (PNG), mais forcé en attachment pour un PDF
    const inlineImg = await request(app)
      .get(`/api/fichiers/${upPng.body.fichier.id}/download?inline=1`)
      .set('Authorization', `Bearer ${thomasToken}`);
    expect(inlineImg.status).toBe(200);
    expect(inlineImg.headers['content-disposition']).toMatch(/^inline;/);

    const inlinePdf = await request(app)
      .get(`/api/fichiers/${upPdf.body.fichier.id}/download?inline=1`)
      .set('Authorization', `Bearer ${thomasToken}`);
    expect(inlinePdf.status).toBe(200);
    expect(inlinePdf.headers['content-disposition']).toMatch(/^attachment;/);

    // Téléchargement sans jeton refusé (401)
    const dlAnon = await request(app).get(`/api/fichiers/${upPdf.body.fichier.id}/download`);
    expect(dlAnon.status).toBe(401);

    // Thomas ne peut pas supprimer le fichier d'Inès (403)
    const delForbidden = await request(app)
      .delete(`/api/fichiers/${upPdf.body.fichier.id}`)
      .set('Authorization', `Bearer ${thomasToken}`);
    expect(delForbidden.status).toBe(403);

    // Admin peut supprimer un fichier ; Inès peut supprimer les siens
    expect(
      (
        await request(app)
          .delete(`/api/fichiers/${upDocx.body.fichier.id}`)
          .set('Authorization', `Bearer ${adminToken}`)
      ).status,
    ).toBe(200);
    expect(
      (
        await request(app)
          .delete(`/api/fichiers/${upPdf.body.fichier.id}`)
          .set('Authorization', `Bearer ${inesToken}`)
      ).status,
    ).toBe(200);
    expect(
      (
        await request(app)
          .delete(`/api/fichiers/${upPng.body.fichier.id}`)
          .set('Authorization', `Bearer ${inesToken}`)
      ).status,
    ).toBe(200);
  });

  it('envoie une flamme visible une seule fois par utilisateur dans un salon', async () => {
    const upload = await request(app)
      .post(`/api/fichiers/salon/${salonGeneral.id}`)
      .set('Authorization', `Bearer ${inesToken}`)
      .field('flamme', 'true')
      .attach('fichier', VALID_PNG, { filename: 'flamme.png', contentType: 'image/png' });

    expect(upload.status).toBe(201);
    expect(upload.body.message).toMatchObject({
      flamme: true,
      flammeViewed: false,
    });
    expect(upload.body.message.flammeExpiresAt).toBeTruthy();

    const firstView = await request(app)
      .get(`/api/fichiers/${upload.body.fichier.id}/download?inline=1`)
      .set('Authorization', `Bearer ${thomasToken}`);
    expect(firstView.status).toBe(200);
    expect(firstView.headers['cache-control']).toBe('private, no-store');

    const secondView = await request(app)
      .get(`/api/fichiers/${upload.body.fichier.id}/download?inline=1`)
      .set('Authorization', `Bearer ${thomasToken}`);
    expect(secondView.status).toBe(410);
    expect(secondView.body.error).toMatch(/déjà été ouverte/i);

    const authorView = await request(app)
      .get(`/api/fichiers/${upload.body.fichier.id}/download?inline=1`)
      .set('Authorization', `Bearer ${inesToken}`);
    expect(authorView.status).toBe(200);

    const salonMessages = await request(app)
      .get(`/api/salons/${salonGeneral.id}/messages`)
      .set('Authorization', `Bearer ${thomasToken}`);
    const flameMessage = salonMessages.body.messages.find((m) => m.id === upload.body.message.id);
    expect(flameMessage.flammeViewed).toBe(true);

    const list = await request(app)
      .get('/api/fichiers')
      .set('Authorization', `Bearer ${thomasToken}`);
    expect(list.body.fichiers.some((f) => f.id === upload.body.fichier.id)).toBe(false);

    await request(app)
      .delete(`/api/fichiers/${upload.body.fichier.id}`)
      .set('Authorization', `Bearer ${inesToken}`);
  });

  it('envoie une flamme privée visible une seule fois par le destinataire', async () => {
    const upload = await request(app)
      .post(`/api/fichiers/mp/${thomas.id}`)
      .set('Authorization', `Bearer ${inesToken}`)
      .field('flamme', 'true')
      .attach('fichier', VALID_PNG, { filename: 'privée.png', contentType: 'image/png' });

    expect(upload.status).toBe(201);
    expect(upload.body.message.flamme).toBe(true);

    expect(
      (
        await request(app)
          .get(`/api/fichiers/${upload.body.fichier.id}/download?inline=1`)
          .set('Authorization', `Bearer ${thomasToken}`)
      ).status,
    ).toBe(200);
    expect(
      (
        await request(app)
          .get(`/api/fichiers/${upload.body.fichier.id}/download?inline=1`)
          .set('Authorization', `Bearer ${thomasToken}`)
      ).status,
    ).toBe(410);

    await request(app)
      .delete(`/api/fichiers/${upload.body.fichier.id}`)
      .set('Authorization', `Bearer ${inesToken}`);
  });
});

describe('Partage de fichiers — limites de taille, validation stricte et sécurité', () => {
  it('refuse un fichier de plus de 20 Mo (21 Mo) avec un message clair (413)', async () => {
    const oversized = Buffer.alloc(21 * 1024 * 1024, 0x41);
    oversized.write('%PDF-1.4\n', 0, 'ascii');

    const res = await request(app)
      .post(`/api/fichiers/salon/${salonGeneral.id}`)
      .set('Authorization', `Bearer ${inesToken}`)
      .attach('fichier', oversized, { filename: 'trop-gros.pdf', contentType: 'application/pdf' });

    expect(res.status).toBe(413);
    expect(res.body.error).toMatch(/20 Mo/);
  });

  it('refuse les types non autorisés (.exe, .svg, .js) avec un message clair (400)', async () => {
    const exeRes = await request(app)
      .post(`/api/fichiers/salon/${salonGeneral.id}`)
      .set('Authorization', `Bearer ${inesToken}`)
      .attach('fichier', EXE_HEADER, {
        filename: 'programme.exe',
        contentType: 'application/x-msdownload',
      });
    expect(exeRes.status).toBe(400);
    expect(exeRes.body.error).toMatch(/Type de fichier non autorisé/);

    const svgRes = await request(app)
      .post(`/api/fichiers/salon/${salonGeneral.id}`)
      .set('Authorization', `Bearer ${inesToken}`)
      .attach('fichier', Buffer.from('<svg onload="alert(1)"></svg>'), {
        filename: 'xss.svg',
        contentType: 'image/svg+xml',
      });
    expect(svgRes.status).toBe(400);
    expect(svgRes.body.error).toMatch(/Type de fichier non autorisé/);
  });

  it('refuse un exécutable renommé en .pdf grâce à la vérification de signature binaire (400)', async () => {
    const spoofed = await request(app)
      .post(`/api/fichiers/salon/${salonGeneral.id}`)
      .set('Authorization', `Bearer ${inesToken}`)
      .attach('fichier', EXE_HEADER, { filename: 'faux-cours.pdf', contentType: 'application/pdf' });

    expect(spoofed.status).toBe(400);
    expect(spoofed.body.error).toMatch(/contenu binaire/i);
  });

  it('empêche un utilisateur d’une autre classe de télécharger ou déposer un fichier (403)', async () => {
    const up = await request(app)
      .post(`/api/fichiers/salon/${salonGeneral.id}`)
      .set('Authorization', `Bearer ${inesToken}`)
      .attach('fichier', VALID_PDF, { filename: 'confidentiel.pdf', contentType: 'application/pdf' });
    expect(up.status).toBe(201);

    const autreClasse = await prisma.classe.create({
      data: { nom: 'Autre Promo Fichiers', codeInvitation: 'EXT-FILE-99' },
    });
    const externe = await prisma.user.create({
      data: {
        nom: 'Externe Fichier',
        email: 'externe.fichier@samsi.com',
        motDePasseHash: 'hash',
        role: ROLES.ETUDIANT,
        classeId: autreClasse.id,
      },
    });
    const externeToken = signToken(externe);

    expect(
      (
        await request(app)
          .get(`/api/fichiers/${up.body.fichier.id}/download`)
          .set('Authorization', `Bearer ${externeToken}`)
      ).status,
    ).toBe(403);

    expect(
      (
        await request(app)
          .post(`/api/fichiers/salon/${salonGeneral.id}`)
          .set('Authorization', `Bearer ${externeToken}`)
          .attach('fichier', VALID_PDF, { filename: 'intrusion.pdf', contentType: 'application/pdf' })
      ).status,
    ).toBe(403);

    await prisma.classe.delete({ where: { id: autreClasse.id } });
    await request(app)
      .delete(`/api/fichiers/${up.body.fichier.id}`)
      .set('Authorization', `Bearer ${inesToken}`);
  });

  it('protège DiskStorage contre la traversée de répertoires et expose la fabrique S3Storage', async () => {
    const disk = new DiskStorage(testUploadDir);
    await expect(disk.save({ key: '../hors-dossier.pdf', buffer: VALID_PDF })).rejects.toThrow(/invalide/i);

    expect(() => createStorageProvider({ driver: 's3', s3: {} })).toThrow(/S3_BUCKET/);
    const s3 = createStorageProvider({
      driver: 's3',
      s3: { bucket: 'samsi-test', region: 'eu-west-3' },
    });
    expect(s3).toBeInstanceOf(S3Storage);
  });
});
