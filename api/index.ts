import { createProductionApp } from '../src/server/main.js';

// Vercel entry only. All logic lives in src/server.
// Web-standard `fetch` export: https://vercel.com/docs/functions/runtimes/node-js
const app = createProductionApp(process.env);

export default { fetch: app.fetch };
