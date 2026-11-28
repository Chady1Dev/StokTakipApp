import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { fetchTeknosaPrice } from './api/teknosa-price.ts';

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
  plugins: [
    teknosaPriceDevPlugin(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        navigateFallbackDenylist: [/^\/api\//],
      },
      includeAssets: ['icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'],
      manifest: {
        id: '/',
        scope: '/',
        name: 'Samsung Stok Asistanı',
        short_name: 'Samsung Stok',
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
