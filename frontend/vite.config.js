import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const API = 'http://localhost:4000';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // En développement, le frontend parle au backend via le même domaine.
    proxy: {
      '/api': API,
      '/socket.io': { target: API, ws: true },
    },
  },
});
