export interface TeknosaPriceFetchResult {
  ok: boolean;
  price?: number;
  currency?: 'TRY';
  title?: string;
  source?: 'json-ld' | 'meta' | 'dom';
  fetchedAt?: string;
  blocked?: boolean;
  upstreamStatus?: number;
  reason?: string;
}

const MAX_URL_LENGTH = 2048;
const MAX_REDIRECTS = 3;
const MAX_HTML_BYTES = 1_500_000;
const FETCH_TIMEOUT_MS = 8_000;
const MIN_VALID_TRY_PRICE = 100;
const MAX_VALID_TRY_PRICE = 9_999_999;

const HOSTNAME_ALLOWLIST_RE = /^[a-z0-9.-]+$/;

/**
 * Validates that a target URL is strictly HTTPS on teknosa.com or a subdomain,
 * without embedded credentials or non-standard ports (SSRF defense).
 */
export function validateTeknosaTargetUrl(rawUrl: string): URL | null {
  if (typeof rawUrl !== 'string') {
    return null;
  }
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:') {
    return null;
  }
  if (parsed.username || parsed.password || parsed.port !== '') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!HOSTNAME_ALLOWLIST_RE.test(host) || host.endsWith('.')) {
    return null;
  }

  if (host !== 'teknosa.com' && !host.endsWith('.teknosa.com')) {
    return null;
  }

  return parsed;
}

function parseTryNumber(raw: unknown): number | null {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) {
      return null;
    }
    const rounded = Math.round(raw);
    return rounded >= MIN_VALID_TRY_PRICE && rounded <= MAX_VALID_TRY_PRICE ? rounded : null;
  }

  if (typeof raw !== 'string') {
    return null;
  }

  let cleaned = raw
    .replace(/[₺]/g, '')
    .replace(/\b(tl|try)\b/gi, '')
    .replace(/\s+/g, '')
    .trim();

  if (!cleaned) {
    return null;
  }

  // Handle decimal separators: "89.999,00" or "89999.00" or "89,999.00"
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(cleaned)) {
    cleaned = cleaned.replace(/,\d{1,2}$/, '').replace(/\./g, '');
  } else if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(cleaned)) {
    cleaned = cleaned.replace(/\.\d{1,2}$/, '').replace(/,/g, '');
  } else if (/^\d+([.,]\d{1,2})?$/.test(cleaned)) {
    cleaned = cleaned.replace(/[.,]\d{1,2}$/, '');
  } else {
    return null;
  }

  if (!/^\d+$/.test(cleaned)) {
    return null;
  }

  const parsed = Number.parseInt(cleaned, 10);
  if (!Number.isFinite(parsed) || parsed < MIN_VALID_TRY_PRICE || parsed > MAX_VALID_TRY_PRICE) {
    return null;
  }
  return parsed;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isCloudflareBlockedResponse(status: number, headers: Headers, bodyPreview: string): boolean {
  const cfMitigated = (headers.get('cf-mitigated') ?? '').toLowerCase();
  const server = (headers.get('server') ?? '').toLowerCase();
  const setCookie = (headers.get('set-cookie') ?? '').toLowerCase();

  if (cfMitigated === 'challenge') {
    return true;
  }

  const hasChallengeBody =
    /__cf_chl_|cf-browser-verification|Just a moment\.\.\.|Attention Required!\s*\|\s*Cloudflare|Enable JavaScript and cookies to continue/i.test(
      bodyPreview
    );

  if (hasChallengeBody) {
    return true;
  }

  if (status === 403 || status === 429 || status === 503) {
    if (server.includes('cloudflare') || setCookie.includes('__cf_bm') || status === 403) {
      return true;
    }
  }

  return false;
}

async function readBoundedText(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) {
    const text = await response.text();
    return text.slice(0, maxBytes);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let total = 0;
  let result = '';

  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done || !value) {
        break;
      }
      total += value.byteLength;
      result += decoder.decode(value, { stream: true });
      if (total >= maxBytes) {
        await reader.cancel();
        break;
      }
    }
    result += decoder.decode();
  } catch {
    // Return partial buffer collected so far.
  }

  return result;
}

function extractOfferPriceFromNode(offer: unknown): number | null {
  if (!offer || typeof offer !== 'object') {
    return null;
  }
  if (Array.isArray(offer)) {
    for (const item of offer) {
      const found = extractOfferPriceFromNode(item);
      if (found !== null) {
        return found;
      }
    }
    return null;
  }

  const rec = offer as Record<string, unknown>;
  const currency = typeof rec.priceCurrency === 'string' ? rec.priceCurrency.toUpperCase() : '';
  if (currency && currency !== 'TRY' && currency !== 'TL') {
    return null;
  }

  for (const key of ['price', 'lowPrice', 'highPrice']) {
    if (key in rec) {
      const parsed = parseTryNumber(rec[key]);
      if (parsed !== null) {
        return parsed;
      }
    }
  }

  if (rec.offers) {
    return extractOfferPriceFromNode(rec.offers);
  }

  return null;
}

function hasType(node: Record<string, unknown>, targetType: string): boolean {
  const raw = node['@type'];
  if (typeof raw === 'string') {
    return raw.toLowerCase().includes(targetType.toLowerCase());
  }
  if (Array.isArray(raw)) {
    return raw.some((t) => typeof t === 'string' && t.toLowerCase().includes(targetType.toLowerCase()));
  }
  return false;
}

function walkJsonLdForProduct(node: unknown): { price: number; title?: string } | null {
  if (!node || typeof node !== 'object') {
    return null;
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = walkJsonLdForProduct(item);
      if (found) {
        return found;
      }
    }
    return null;
  }

  const rec = node as Record<string, unknown>;
  if (hasType(rec, 'Product')) {
    const price = extractOfferPriceFromNode(rec.offers ?? rec);
    if (price !== null) {
      const title = typeof rec.name === 'string' ? decodeHtmlEntities(rec.name) : undefined;
      return { price, title };
    }
  }

  if (hasType(rec, 'Offer') || hasType(rec, 'AggregateOffer')) {
    const price = extractOfferPriceFromNode(rec);
    if (price !== null) {
      return { price };
    }
  }

  if (Array.isArray(rec['@graph'])) {
    const found = walkJsonLdForProduct(rec['@graph']);
    if (found) {
      return found;
    }
  }

  return null;
}

function extractMetaContent(html: string, attrName: string, attrValue: string): string | undefined {
  const metaRe = /<meta\b[^>]*>/gi;
  let match: RegExpExecArray | null;
  const targetAttrRe = new RegExp(`\\b${attrName}\\s*=\\s*["']${attrValue}["']`, 'i');
  const contentRe = /\bcontent\s*=\s*["']([^"']+)["']/i;

  while ((match = metaRe.exec(html)) !== null) {
    const tag = match[0];
    if (!targetAttrRe.test(tag)) {
      continue;
    }
    const contentMatch = tag.match(contentRe);
    if (contentMatch?.[1]) {
      return decodeHtmlEntities(contentMatch[1]);
    }
  }
  return undefined;
}

function extractTitleFromHtml(html: string): string | undefined {
  const ogTitle = extractMetaContent(html, 'property', 'og:title');
  if (ogTitle) {
    return ogTitle;
  }
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch?.[1]) {
    return decodeHtmlEntities(titleMatch[1]);
  }
  return undefined;
}

export function extractPriceFromTeknosaHtml(html: string): {
  price: number;
  title?: string;
  source: 'json-ld' | 'meta' | 'dom';
} | null {
  const fallbackTitle = extractTitleFromHtml(html);

  // 1. JSON-LD Product / Offer blocks
  const jsonLdRe = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let scriptMatch: RegExpExecArray | null;
  while ((scriptMatch = jsonLdRe.exec(html)) !== null) {
    const rawJson = scriptMatch[1]?.trim();
    if (!rawJson) {
      continue;
    }
    try {
      const parsed = JSON.parse(rawJson) as unknown;
      const found = walkJsonLdForProduct(parsed);
      if (found) {
        return {
          price: found.price,
          title: found.title ?? fallbackTitle,
          source: 'json-ld',
        };
      }
    } catch {
      // Ignore malformed JSON-LD block and continue.
    }
  }

  // 2. OpenGraph / schema.org meta tags
  const metaCandidates = [
    extractMetaContent(html, 'property', 'product:price:amount'),
    extractMetaContent(html, 'property', 'og:price:amount'),
    extractMetaContent(html, 'itemprop', 'price'),
    extractMetaContent(html, 'name', 'twitter:data1'),
  ];
  for (const candidate of metaCandidates) {
    if (!candidate) {
      continue;
    }
    const price = parseTryNumber(candidate);
    if (price !== null) {
      return { price, title: fallbackTitle, source: 'meta' };
    }
  }

  // 3. Standard Teknosa DOM price patterns
  const domPatterns = [
    /class\s*=\s*["'][^"']*\bprc-last\b[^"']*["'][^>]*>([\s\S]*?)<\//i,
    /class\s*=\s*["'][^"']*\bprc-third\b[^"']*["'][^>]*>([\s\S]*?)<\//i,
    /\bdata-price\s*=\s*["']([^"']+)["']/i,
  ];
  for (const pattern of domPatterns) {
    const m = html.match(pattern);
    if (!m?.[1]) {
      continue;
    }
    const stripped = m[1].replace(/<[^>]+>/g, ' ').trim();
    const price = parseTryNumber(stripped);
    if (price !== null) {
      return { price, title: fallbackTitle, source: 'dom' };
    }
  }

  return null;
}

/**
 * Performs a single compliant, standard HTTP GET (no Cloudflare bypass or spoofing)
 * and extracts the TRY price if accessible, or reports Cloudflare blocking honestly.
 */
export async function fetchTeknosaPrice(rawUrl: string): Promise<{
  status: number;
  body: TeknosaPriceFetchResult;
}> {
  const initialTarget = validateTeknosaTargetUrl(rawUrl);
  if (!initialTarget) {
    return {
      status: 400,
      body: {
        ok: false,
        blocked: false,
        reason: 'Yalnızca geçerli https://www.teknosa.com/... adresleri desteklenir.',
      },
    };
  }

  let currentUrl = initialTarget;
  let response: Response | null = null;

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      const res = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: {
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7',
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location || hop === MAX_REDIRECTS) {
          return {
            status: 200,
            body: {
              ok: false,
              blocked: false,
              upstreamStatus: res.status,
              reason: 'Teknosa yönlendirmesi takip edilemedi.',
            },
          };
        }
        let nextResolved: string;
        try {
          nextResolved = new URL(location, currentUrl).toString();
        } catch {
          return {
            status: 200,
            body: {
              ok: false,
              blocked: false,
              reason: 'Geçersiz yönlendirme adresi.',
            },
          };
        }
        const safeNext = validateTeknosaTargetUrl(nextResolved);
        if (!safeNext) {
          return {
            status: 200,
            body: {
              ok: false,
              blocked: false,
              reason: 'Teknosa dışı yönlendirmeye güvenlik nedeniyle izin verilmedi.',
            },
          };
        }
        currentUrl = safeNext;
        continue;
      }

      response = res;
      break;
    }
  } catch {
    return {
      status: 200,
      body: {
        ok: false,
        blocked: false,
        reason: 'Teknosa sunucusuna bağlanılamadı veya zaman aşımına uğradı.',
      },
    };
  }

  if (!response) {
    return {
      status: 200,
      body: {
        ok: false,
        blocked: false,
        reason: 'Teknosa yanıtı alınamadı.',
      },
    };
  }

  const html = await readBoundedText(response, MAX_HTML_BYTES);

  if (isCloudflareBlockedResponse(response.status, response.headers, html)) {
    return {
      status: 200,
      body: {
        ok: false,
        blocked: true,
        upstreamStatus: response.status,
        reason:
          'Teknosa sayfası Cloudflare bot koruması nedeniyle otomatik okunamadı. Linki açıp fiyatı canlı görerek hızlıca girebilirsiniz.',
      },
    };
  }

  if (!response.ok) {
    return {
      status: 200,
      body: {
        ok: false,
        blocked: false,
        upstreamStatus: response.status,
        reason: `Teknosa sayfası HTTP ${response.status} döndürdü.`,
      },
    };
  }

  const extracted = extractPriceFromTeknosaHtml(html);
  if (!extracted) {
    return {
      status: 200,
      body: {
        ok: false,
        blocked: false,
        upstreamStatus: response.status,
        reason: 'Teknosa sayfasından fiyat etiketi okunamadı. Linki açarak canlı kontrol edebilirsiniz.',
      },
    };
  }

  return {
    status: 200,
    body: {
      ok: true,
      price: extracted.price,
      currency: 'TRY',
      title: extracted.title,
      source: extracted.source,
      fetchedAt: new Date().toISOString(),
    },
  };
}

export async function GET(request: Request): Promise<Response> {
  const reqUrl = new URL(request.url);
  const targetUrl = reqUrl.searchParams.get('url') ?? '';
  const { status, body } = await fetchTeknosaPrice(targetUrl);

  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}
