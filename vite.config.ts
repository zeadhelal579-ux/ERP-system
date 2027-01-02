/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite';
import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

// Generate the application icon and distribute the font license with built assets.
function plantBrand(): import('vite').Plugin {
  const icon = `<svg viewBox="0 0 96 96" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Qatra">
    <rect x="2" y="2" width="92" height="92" rx="27" fill="#112733"/>
    <path fill="#5eead4" fill-rule="evenodd" d="M46 11C36 26 18 38 18 54A28 28 0 1 0 74 54C74 38 55 25 46 11ZM46 34Q33 46 33 54A13 13 0 0 0 59 54Q59 46 46 34Z"/>
    <path fill="white" d="M46 53Q57 51 66 61L82 77Q68 81 59 71Z"/>
  </svg>`;
  return {
    name: 'plant-brand',
    configureServer(server) {
      server.middlewares.use('/favicon.svg', (_req, res) => {
        res.setHeader('Content-Type', 'image/svg+xml');
        res.end(icon);
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'favicon.svg', source: icon });
      const license = new URL(
        './node_modules/@fontsource/ibm-plex-sans-arabic/LICENSE',
        import.meta.url
      );
      this.emitFile({
        type: 'asset',
        fileName: 'IBM-Plex-LICENSE.txt',
        source: readFileSync(license),
      });
    },
  };
}

export default defineConfig(({ command, mode }) => {
  if (command === 'build' && mode === 'production') {
    const apiUrl = loadEnv(mode, process.cwd(), 'VITE_').VITE_API_BASE_URL?.trim();
    if (apiUrl) {
      const url = new URL(apiUrl);
      const isLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
      const localPreview = isLoopback && url.protocol === 'http:' && !process.env.VERCEL;
      if (
        (!localPreview && (url.protocol !== 'https:' || (isLoopback && process.env.VERCEL))) ||
        !url.pathname.replace(/\/$/, '').endsWith('/api/v1') ||
        url.username ||
        url.password ||
        url.search ||
        url.hash
      ) {
        throw new Error('VITE_API_BASE_URL must be an HTTPS API URL ending in /api/v1 for Vercel.');
      }
    }
  }
  return {
    publicDir: false,
    plugins: [react(), plantBrand()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      port: 5173,
    },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./src/test/setup.ts'],
    },
  };
});
