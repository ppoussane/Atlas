import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The game server serves the built game at /jaddeh/ (Tarkib is at /tarkib/, the site's home page at /). In
// development the server runs separately (npm run dev:server, port 3000) and this dev server passes /api requests on to it.
// `vite build --mode app` (npm run build:app) builds the Android app's copy instead: the app serves it from its
// own files at the root, and it reaches the server by URL (VITE_API_URL in .env.app).
const api = process.env.API_PROXY || 'http://localhost:3000';

export default defineConfig(({ command, mode }) => ({
  base: command === 'build' && mode !== 'app' ? '/jaddeh/' : '/',
  plugins: [react()],
  server: { host: '127.0.0.1', port: Number(process.env.PORT) || 5199, strictPort: true, proxy: { '/api': api } },
  // Phaser alone is ~1.2 MB minified, so the default 500 kB warning is just noise.
  build: { outDir: mode === 'app' ? 'dist-app' : 'dist', chunkSizeWarningLimit: 2500 },
}));
