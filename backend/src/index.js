import { config } from './config/env.js';
import { createServer } from './server.js';
import { disconnectPrisma } from './db/prisma.js';

const { server, io } = createServer();

server.listen(config.port, () => {
  console.log(`✔ API SAMSI démarrée sur http://localhost:${config.port} (${config.env})`);
});

function shutdown(signal) {
  console.log(`${signal} reçu, arrêt du serveur…`);
  io.close();
  server.close(async () => {
    await disconnectPrisma().catch(() => {});
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
