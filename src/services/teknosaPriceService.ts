export interface TeknosaPriceFetchResult {
  ok: boolean;
  price?: number;
  currency?: 'TRY';
  title?: string;
  source?: string;
  fetchedAt?: string;
  blocked?: boolean;
  upstreamStatus?: number;
  reason?: string;
}

export async function fetchLiveTeknosaPrice(url: string): Promise<TeknosaPriceFetchResult> {
  try {
    const endpoint = `/api/teknosa-price?url=${encodeURIComponent(url)}`;
    const response = await fetch(endpoint, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(12_000),
    });

    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        blocked: false,
        reason: 'Fiyat servisi beklenen JSON yanıtını döndürmedi.',
      };
    }

    const data = (await response.json()) as Partial<TeknosaPriceFetchResult> | null;
    if (!data || typeof data !== 'object') {
      return {
        ok: false,
        blocked: false,
        reason: 'Fiyat servisi yanıtı ayrıştırılamadı.',
      };
    }

    return {
      ok: Boolean(data.ok),
      price: typeof data.price === 'number' ? data.price : undefined,
      currency: data.currency === 'TRY' ? 'TRY' : undefined,
      title: typeof data.title === 'string' ? data.title : undefined,
      source: typeof data.source === 'string' ? data.source : undefined,
      fetchedAt: typeof data.fetchedAt === 'string' ? data.fetchedAt : undefined,
      blocked: Boolean(data.blocked),
      upstreamStatus:
        typeof data.upstreamStatus === 'number' ? data.upstreamStatus : undefined,
      reason: typeof data.reason === 'string' ? data.reason : undefined,
    };
  } catch {
    return {
      ok: false,
      blocked: false,
      reason: 'Fiyat servisine erişilemedi. İnternet bağlantısını kontrol edip tekrar deneyin.',
    };
  }
}
