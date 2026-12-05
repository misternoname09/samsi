import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    fileParallelism: false,
    globalSetup: ['./tests/setup.js'],
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'file:./test.db',
      UPLOAD_DIR: './uploads-test',
      JWT_SECRET: 'secret-de-test-uniquement-pour-vitest-0123456789',
    },
  },
});
