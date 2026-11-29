import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('../..', import.meta.url));
const read = (file: string): string => readFileSync(join(root, file), 'utf8');

interface VercelHeader {
  key: string;
  value: string;
}
interface VercelConfig {
  framework: string;
  outputDirectory: string;
  rewrites: { source: string; destination: string }[];
  headers: { source: string; headers: VercelHeader[] }[];
}
const vercel = JSON.parse(read('vercel.json')) as VercelConfig;

function parseCsp(policy: string): Map<string, string[]> {
  return new Map(
    policy
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const [name = '', ...values] = part.split(/\s+/);
        return [name, values] as const;
      }),
  );
}

describe('vercel.json: security headers', () => {
  const pageHeaders = vercel.headers.find((h) => h.source === '/((?!api/).*)')?.headers ?? [];
  const header = (key: string): string | undefined => pageHeaders.find((h) => h.key === key)?.value;

  it('sets exactly the required Content-Security-Policy', () => {
    const csp = parseCsp(header('Content-Security-Policy') ?? '');
    expect(Object.fromEntries(csp)).toEqual({
      'default-src': ["'self'"],
      'script-src': ["'self'"],
      'style-src': ["'self'"],
      'img-src': ["'self'", 'data:', 'blob:'],
      'connect-src': [
        "'self'",
        'https://identitytoolkit.googleapis.com',
        'https://securetoken.googleapis.com',
      ],
      'object-src': ["'none'"],
      'base-uri': ["'self'"],
      'frame-ancestors': ["'none'"],
    });
  });

  it('allows no inline or eval script and no wildcard', () => {
    const csp = header('Content-Security-Policy') ?? '';
    expect(csp).not.toMatch(/unsafe-inline|unsafe-eval|\*/);
  });

  it('sets nosniff, a Referrer-Policy and a Permissions-Policy', () => {
    expect(header('X-Content-Type-Options')).toBe('nosniff');
    expect(header('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(header('Permissions-Policy')).toMatch(/camera=\(\)/);
    expect(header('Permissions-Policy')).toMatch(/microphone=\(\)/);
    expect(header('Permissions-Policy')).toMatch(/geolocation=\(\)/);
  });

  it('caches fingerprinted assets for a year', () => {
    const assets = vercel.headers.find((h) => h.source === '/assets/(.*)');
    expect(assets?.headers[0]?.value).toContain('immutable');
  });
});

describe('vercel.json: routing', () => {
  const resolve = (path: string): string | undefined =>
    vercel.rewrites.find((r) => new RegExp(`^${r.source}$`).test(path))?.destination;

  it('uses the Vite framework preset and the dist output', () => {
    expect(vercel.framework).toBe('vite');
    expect(vercel.outputDirectory).toBe('dist');
  });

  it('sends every /api/* request to the api function, first', () => {
    expect(vercel.rewrites[0]).toEqual({ source: '/api/(.*)', destination: '/api' });
    for (const path of ['/api/healthz', '/api/me', '/api/anything/else']) {
      expect(resolve(path)).toBe('/api');
    }
  });

  it('falls back to index.html for every other route', () => {
    for (const path of [
      '/',
      '/sign-in',
      '/check',
      '/company',
      '/consent',
      '/moderation',
      '/registry',
      '/deep/link',
    ]) {
      expect(resolve(path)).toBe('/index.html');
    }
  });
});

describe('Node version', () => {
  const pkg = JSON.parse(read('package.json')) as { engines: { node: string } };

  it('pins the same major in .nvmrc and package.json engines', () => {
    const nvmrc = read('.nvmrc').trim();
    expect(nvmrc).toMatch(/^\d+$/);
    expect(pkg.engines.node).toBe(`${nvmrc}.x`);
  });

  it('has CI read the version from .nvmrc instead of repeating it', () => {
    const ci = read('.github/workflows/ci.yml');
    expect(ci).toContain('node-version-file: .nvmrc');
    expect(ci).not.toMatch(/node-version:\s*['"]?\d/);
  });
});

describe('CSP compatibility of the web app', () => {
  it('uses initializeAuth without a popup resolver, so no Google script or iframe is needed', () => {
    const firebase = read('src/web/lib/firebase.ts');
    expect(firebase).toContain('initializeAuth(');
    expect(firebase).toContain('indexedDBLocalPersistence');

    const sources = readdirSync(join(root, 'src/web'), { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.(ts|tsx)$/.test(file))
      .map((file) => read(join('src/web', file)))
      .join('\n');
    expect(sources).not.toMatch(
      /signInWithPopup|signInWithRedirect|popupRedirectResolver|GoogleAuthProvider|RecaptchaVerifier/,
    );
  });

  it('keeps the source index.html free of inline script, style and event handlers', () => {
    const html = read('src/web/index.html');
    expect(html).toContain('<html lang="en">');
    expect(html).not.toMatch(/<script(?![^>]*\ssrc=)/i);
    expect(html).not.toMatch(/<style/i);
    expect(html).not.toMatch(/\sstyle=|\son[a-z]+=/i);
  });

  describe('production build output', () => {
    let outDir = '';
    let html = '';
    let files: string[] = [];

    beforeAll(async () => {
      outDir = mkdtempSync(join(tmpdir(), 'offertrust-build-'));
      await build({
        configFile: join(root, 'vite.config.ts'),
        logLevel: 'silent',
        build: { outDir, emptyOutDir: true },
      });
      html = readFileSync(join(outDir, 'index.html'), 'utf8');
      files = readdirSync(outDir, { recursive: true, encoding: 'utf8' });
    }, 60_000);

    afterAll(() => {
      rmSync(outDir, { recursive: true, force: true });
    });

    it('has no inline script, inline style or event-handler attributes', () => {
      expect(html).not.toMatch(/<script(?![^>]*\ssrc=)/i);
      expect(html).not.toMatch(/<style/i);
      expect(html).not.toMatch(/\sstyle=|\son[a-z]+=/i);
    });

    it('loads only same-origin scripts and styles', () => {
      const urls = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1] ?? '');
      expect(urls.length).toBeGreaterThan(0);
      for (const url of urls) expect(url).toMatch(/^\/assets\//);
    });

    it('declares the language and a document title', () => {
      expect(html).toContain('<html lang="en">');
      expect(html).toMatch(/<title>[^<]+<\/title>/);
    });

    it('emits scripts and styles as separate files, never as data: URLs', () => {
      expect(files.some((f) => f.endsWith('.js'))).toBe(true);
      expect(files.some((f) => f.endsWith('.css'))).toBe(true);
      expect(html).not.toContain('data:');
    });

    it('does not bundle the Firebase Admin SDK or server code into the browser', () => {
      const js = files
        .filter((f) => f.endsWith('.js'))
        .map((f) => readFileSync(join(outDir, f), 'utf8'))
        .join('\n');
      // Boolean checks keep a failure from printing the whole bundle.
      expect(js.includes('firebase-admin')).toBe(false);
      expect(js.includes('FIREBASE_SERVICE_ACCOUNT')).toBe(false);
      expect(js.includes('PRIVATE KEY')).toBe(false);
    });
  });
});
