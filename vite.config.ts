import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { fetchTeknosaPrice } from './api/teknosa-price.ts';

const BUILD_ID = new Date().toISOString();

function emitBuildVersionPlugin(buildId: string): Plugin {
  const payload = JSON.stringify({ buildId });
  return {
    name: 'emit-build-version-json',
    configureServer(server) {
      server.middlewares.use('/version.json', (_req, res) => {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(payload);
      });
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: payload,
      });
    },
  };
}

function teknosaPriceDevPlugin(): Plugin {
  return {
    name: 'teknosa-price-dev-middleware',
    configureServer(server) {
      server.middlewares.use('/api/teknosa-price', async (req, res, next) => {
        if (req.method !== 'GET') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(
            JSON.stringify({ ok: false, blocked: false, reason: 'Yalnızca GET desteklenir.' })
          );
          return;
        }
        try {
          const parsed = new URL(req.url ?? '', 'http://localhost');
          const targetUrl = parsed.searchParams.get('url') ?? '';
          const { status, body } = await fetchTeknosaPrice(targetUrl);
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(JSON.stringify(body));
        } catch {
          next();
        }
      });
    },
  };
}

export default defineConfig({
  define: {
    __APP_BUILD_ID__: JSON.stringify(BUILD_ID),
  },
  plugins: [
    emitBuildVersionPlugin(BUILD_ID),
    teknosaPriceDevPlugin(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null,
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        globPatterns: ['**/*.{js,css,ico,png,svg,webp,woff2}'],
        navigateFallback: null,
        runtimeCaching: [
          {
            urlPattern: ({ request }) => request.mode === 'navigate',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'html-pages-v1',
              networkTimeoutSeconds: 3,
              expiration: {
                maxEntries: 5,
              },
            },
          },
        ],
      },
      includeAssets: ['icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'],
      manifest: {
        id: '/',
        scope: '/',
        name: 'StokApp',
        short_name: 'StokApp',
        description:
          'Teknosa Samsung telefon standı için canlı senkronizasyonlu stok, satış ve prim takip uygulaması',
        theme_color: '#1428A0',
        background_color: '#F4F6F9',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
});
