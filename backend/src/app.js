import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { config } from './config/env.js';
import healthRouter from './routes/health.js';
import authRouter from './routes/auth.js';
import classeRouter from './routes/classe.js';
import adminRouter from './routes/admin.js';
import salonsRouter from './routes/salons.js';
import directMessagesRouter from './routes/directMessages.js';
import fichiersRouter from './routes/fichiers.js';
import annoncesRouter from './routes/annonces.js';
import publicationsRouter from './routes/publications.js';
import evenementsRouter from './routes/evenements.js';
import reactionsRouter from './routes/reactions.js';
import { errorHandler, notFound } from './middleware/errors.js';

const frontendDist = fileURLToPath(new URL('../../frontend/dist', import.meta.url));

export function createApp({ serveFrontend = config.isProd } = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1); // Render / Railway sont derrière un proxy
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          ...helmet.contentSecurityPolicy.getDefaultDirectives(),
          'connect-src': ["'self'", 'ws:', 'wss:'],
          'img-src': ["'self'", 'data:', 'blob:'],
        },
      },
    }),
  );
  app.use(cors({ origin: config.clientOrigin }));
  app.use(express.json({ limit: '100kb' }));

  // --- API ---
  const api = express.Router();
  api.use('/health', healthRouter);
  api.use('/auth', authRouter);
  api.use('/classe', classeRouter);
  api.use('/admin', adminRouter);
  api.use('/salons', salonsRouter);
  api.use('/messages-prives', directMessagesRouter);
  api.use('/fichiers', fichiersRouter);
  api.use('/annonces', annoncesRouter);
  api.use('/publications', publicationsRouter);
  api.use('/evenements', evenementsRouter);
  api.use('/reactions', reactionsRouter);
  api.use(notFound);
  app.use('/api', api);

  // --- Frontend compilé (production : un seul service sert tout) ---
  if (serveFrontend && existsSync(frontendDist)) {
    app.use(express.static(frontendDist, { index: false, maxAge: '1h' }));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/socket.io')) return next();
      res.sendFile('index.html', { root: frontendDist });
    });
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
