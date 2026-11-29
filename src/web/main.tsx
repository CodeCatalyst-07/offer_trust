import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './App';
import { AuthProvider } from './auth/AuthContext';
import { createLazyAuthClient } from './lib/auth-client';
import { readFirebaseConfig } from './lib/firebase-config';
import './styles/tokens.css';
import './styles/base.css';

// Composition root. Missing Firebase settings show a friendly notice instead of a blank page.
// The Firebase SDK loads in its own chunk after the shell has painted.
const config = readFirebaseConfig(import.meta.env);
const client = config.ok
  ? createLazyAuthClient(async () => {
      const [{ createFirebaseAuth }, { createFirebaseAuthClient }] = await Promise.all([
        import('./lib/firebase'),
        import('./lib/firebase-auth-client'),
      ]);
      return createFirebaseAuthClient(createFirebaseAuth(config.value));
    })
  : null;

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root element in index.html.');

createRoot(container).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider client={client} configError={config.ok ? undefined : config.error}>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
