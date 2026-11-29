import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Local API port. Must match scripts/dev/server.ts.
const API_DEV_ORIGIN = 'http://127.0.0.1:3001';

export default defineConfig({
  root: 'src/web',
  // Vite reads .env.local from the repository root, the same file the Node server uses.
  envDir: '../..',
  plugins: [react()],
  build: {
    outDir: '../../dist',
    emptyOutDir: true,
    sourcemap: false,
    // Keep every script and style as an external file so the strict CSP (no inline) holds.
    cssCodeSplit: true,
    assetsInlineLimit: 0,
    rolldownOptions: {
      output: {
        // Vendor chunks change rarely, so browsers keep them cached across app releases.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'router', test: /node_modules[\\/]react-router[\\/]/ },
            { name: 'zod', test: /node_modules[\\/]zod[\\/]/ },
          ],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: API_DEV_ORIGIN, changeOrigin: false },
    },
  },
});
