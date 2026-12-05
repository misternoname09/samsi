import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    env: {
      NODE_ENV: 'test',
      JWT_SECRET: 'secret-de-test-uniquement-pour-vitest-0123456789',
    },
  },
});
