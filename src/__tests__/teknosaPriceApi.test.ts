import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  extractPriceFromTeknosaHtml,
  fetchTeknosaPrice,
  validateTeknosaTargetUrl,
} from '../../api/teknosa-price';
import { canonicalizeModelName, getModelDedupeKey } from '../data/samsungCatalog';

describe('api/teknosa-price & model deduplication', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('validateTeknosaTargetUrl', () => {
    it('accepts valid HTTPS Teknosa URLs', () => {
      const www = validateTeknosaTargetUrl(
        'https://www.teknosa.com/samsung-galaxy-s26-ultra-512-gb-p-125079999'
      );
      expect(www?.hostname).toBe('www.teknosa.com');

      const apex = validateTeknosaTargetUrl('https://teknosa.com/arama/?s=S26');
      expect(apex?.hostname).toBe('teknosa.com');
    });

    it('rejects non-HTTPS, non-Teknosa, credentialed, and non-standard port URLs', () => {
      expect(validateTeknosaTargetUrl('http://www.teknosa.com/test')).toBeNull();
      expect(validateTeknosaTargetUrl('https://evil.example.com/teknosa.com')).toBeNull();
      expect(validateTeknosaTargetUrl('https://notteknosa.com/product')).toBeNull();
      expect(validateTeknosaTargetUrl('https://user:pass@www.teknosa.com/product')).toBeNull();
      expect(validateTeknosaTargetUrl('https://www.teknosa.com:8443/product')).toBeNull();
      expect(validateTeknosaTargetUrl('javascript:alert(1)')).toBeNull();
      expect(validateTeknosaTargetUrl('')).toBeNull();
      expect(
        validateTeknosaTargetUrl(`https://www.teknosa.com/${'a'.repeat(2050)}`)
      ).toBeNull();
    });
  });

  describe('extractPriceFromTeknosaHtml', () => {
    it('parses price from JSON-LD Product/Offer and @graph blocks', () => {
      const htmlProduct = `
        <html>
          <head>
            <script type="application/ld+json">
              {
                "@context": "https://schema.org",
                "@type": "Product",
                "name": "Samsung Galaxy S26 Ultra 512 GB",
                "offers": {
                  "@type": "Offer",
                  "priceCurrency": "TRY",
                  "price": "99999.00"
                }
              }
            </script>
          </head>
          <body></body>
        </html>
      `;
      expect(extractPriceFromTeknosaHtml(htmlProduct)).toEqual({
        price: 99999,
        title: 'Samsung Galaxy S26 Ultra 512 GB',
        source: 'json-ld',
      });

      const htmlGraph = `
        <script type="application/ld+json">
          {
            "@graph": [
              { "@type": "WebSite", "name": "Teknosa" },
              {
                "@type": "Product",
                "name": "Galaxy Z Fold7",
                "offers": { "@type": "AggregateOffer", "priceCurrency": "TRY", "lowPrice": 109999 }
              }
            ]
          }
        </script>
      `;
      expect(extractPriceFromTeknosaHtml(htmlGraph)).toEqual({
        price: 109999,
        title: 'Galaxy Z Fold7',
        source: 'json-ld',
      });
    });

    it('parses price from meta tags when JSON-LD is absent', () => {
      const htmlMeta = `
        <html>
          <head>
            <meta property="og:title" content="Galaxy A56 5G 256 GB" />
            <meta property="product:price:amount" content="24.999,00" />
          </head>
        </html>
      `;
      expect(extractPriceFromTeknosaHtml(htmlMeta)).toEqual({
        price: 24999,
        title: 'Galaxy A56 5G 256 GB',
        source: 'meta',
      });
    });

    it('parses price from standard Teknosa prc-last DOM markup', () => {
      const htmlDom = `
        <html>
          <head><title>Samsung Galaxy S26 256 GB - Teknosa</title></head>
          <body>
            <div class="prd-prc2">
              <span class="prc prc-last">₺54.999,00 TL</span>
            </div>
          </body>
        </html>
      `;
      expect(extractPriceFromTeknosaHtml(htmlDom)).toEqual({
        price: 54999,
        title: 'Samsung Galaxy S26 256 GB - Teknosa',
        source: 'dom',
      });
    });
  });

  describe('fetchTeknosaPrice', () => {
    it('returns parsed price when Teknosa responds with 200 HTML', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          `<html><head><script type="application/ld+json">{"@type":"Product","name":"Galaxy S26 Ultra","offers":{"@type":"Offer","priceCurrency":"TRY","price":94999}}</script></head></html>`,
          {
            status: 200,
            headers: { 'content-type': 'text/html; charset=utf-8' },
          }
        )
      );
      vi.stubGlobal('fetch', fetchMock);

      const res = await fetchTeknosaPrice(
        'https://www.teknosa.com/samsung-galaxy-s26-ultra-p-123'
      );

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        ok: true,
        price: 94999,
        currency: 'TRY',
        source: 'json-ld',
        title: 'Galaxy S26 Ultra',
      });
    });

    it('returns honest blocked: true result on Cloudflare 403 challenge without bypassing', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response('<html><title>Just a moment...</title></html>', {
          status: 403,
          headers: {
            server: 'cloudflare',
            'cf-mitigated': 'challenge',
            'content-type': 'text/html; charset=UTF-8',
          },
        })
      );
      vi.stubGlobal('fetch', fetchMock);

      const res = await fetchTeknosaPrice(
        'https://www.teknosa.com/samsung-galaxy-s26-ultra-p-123'
      );

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(false);
      expect(res.body.blocked).toBe(true);
      expect(res.body.upstreamStatus).toBe(403);
      expect(res.body.reason).toMatch(/Cloudflare/i);
    });

    it('blocks non-Teknosa redirects and invalid URLs', async () => {
      const badInput = await fetchTeknosaPrice('http://evil.com/test');
      expect(badInput.status).toBe(400);
      expect(badInput.body.ok).toBe(false);

      const redirectMock = vi.fn().mockResolvedValue(
        new Response(null, {
          status: 302,
          headers: { location: 'https://evil.example.com/steal' },
        })
      );
      vi.stubGlobal('fetch', redirectMock);

      const redirectRes = await fetchTeknosaPrice(
        'https://www.teknosa.com/samsung-galaxy-s26-ultra-p-123'
      );
      expect(redirectRes.status).toBe(200);
      expect(redirectRes.body.ok).toBe(false);
      expect(redirectRes.body.blocked).toBe(false);
      expect(redirectMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('canonicalizeModelName & getModelDedupeKey', () => {
    it('unifies prefix and spacing variants of the same model', () => {
      expect(canonicalizeModelName('Samsung Galaxy S26 Ultra')).toBe('Galaxy S26 Ultra');
      expect(canonicalizeModelName('galaxy s 26 ultra')).toBe('Galaxy S26 Ultra');
      expect(canonicalizeModelName('S26 Ultra')).toBe('Galaxy S26 Ultra');

      expect(getModelDedupeKey('Samsung Galaxy S26 Ultra')).toBe(
        getModelDedupeKey('galaxy s 26 ultra')
      );
      expect(getModelDedupeKey('S26 Ultra')).toBe(getModelDedupeKey('Galaxy S26 Ultra'));
    });

    it('keeps 4G and 5G models strictly distinct and maps Galaxy A16 4G', () => {
      expect(canonicalizeModelName('Galaxy A17 4G')).toBe('Galaxy A17 4G');
      expect(canonicalizeModelName('Galaxy A17 5G')).toBe('Galaxy A17 5G');
      expect(getModelDedupeKey('Galaxy A17 4G')).not.toBe(getModelDedupeKey('Galaxy A17 5G'));

      expect(canonicalizeModelName('Galaxy A16 4G')).toBe('Galaxy A16 (4G)');
      expect(canonicalizeModelName('Galaxy A16 5G')).toBe('Galaxy A16 5G');
      expect(getModelDedupeKey('Galaxy A16 4G')).not.toBe(getModelDedupeKey('Galaxy A16 5G'));
    });
  });
});
