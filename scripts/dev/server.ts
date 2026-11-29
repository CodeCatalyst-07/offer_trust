import { serve } from '@hono/node-server';
import { createProductionApp } from '../../src/server/main.js';

// Local API server for development. Vite proxies /api to this port (see vite.config.ts).
// Production uses api/index.ts on Vercel. Both build the app with createProductionApp().
const PORT = 3001;
const HOST = '127.0.0.1';

const app = createProductionApp(process.env);

serve({ fetch: app.fetch, port: PORT, hostname: HOST }, (info) => {
  console.log(`API listening on http://${info.address}:${String(info.port)}`);
});
