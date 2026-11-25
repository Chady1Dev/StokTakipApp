import { describe, expect, it } from 'vitest';
import {
  classifyBarcode,
  computeEan13CheckDigit,
  isLikelyImei,
  isValidEan13,
  isValidLuhn,
  makeValidEan13,
} from '../utils/barcode';
import {
  MISSING_TABLE_TR_MESSAGE,
  SyncServiceError,
  isMissingTableError,
  isRetryableSyncError,
  isSecretSupabaseKey,
  normalizeLoginEmail,
  resolveStaffNameFromEmail,
} from '../services/syncService';
import { computeScanCropRect } from '../hooks/useBarcodeScanner';
import {
  ALL_CATALOG_MODELS,
  SAMSUNG_MODEL_CATALOG,
  canonicalizeModelName,
  canonicalizeStorage,
} from '../data/samsungCatalog';
import { inferSeriesFromModel } from '../utils/noteParser';
import { validateBackupPayload } from '../utils/validation';

describe('barcode utilities', () => {
  it('computes EAN-13 check digits and builds valid Samsung EAN-13 codes', () => {
    const checkDigit = computeEan13CheckDigit('880609510018');
    expect(checkDigit).toMatch(/^\d$/);

    const ean = makeValidEan13('880609510018');
    expect(ean).toHaveLength(13);
    expect(ean.startsWith('880609510018')).toBe(true);
    expect(isValidEan13(ean)).toBe(true);

    // Standart bilinen EAN-13 doğrulaması (4006381333931)
    expect(computeEan13CheckDigit('400638133393')).toBe('1');
    expect(isValidEan13('4006381333931')).toBe(true);
  });

  it('rejects invalid EAN-13 check digits, wrong lengths, and invalid prefixes', () => {
    const valid = makeValidEan13('880609510006');
    const lastDigit = Number(valid[12]);
    const wrongDigit = String((lastDigit + 1) % 10);
    const corrupted = valid.slice(0, 12) + wrongDigit;

    expect(isValidEan13(corrupted)).toBe(false);
    expect(isValidEan13('88060951000')).toBe(false);
    expect(isValidEan13('88060951000612')).toBe(false);
    expect(() => computeEan13CheckDigit('8806')).toThrow();
    expect(() => computeEan13CheckDigit('88060951001A')).toThrow();
  });

  it('validates Luhn checksum and detects 15-digit IMEIs accurately', () => {
    expect(isValidLuhn('354812091234567')).toBe(true);
    expect(isLikelyImei('354812091234567')).toBe(true);
    expect(isLikelyImei('3548-1209-123456-7')).toBe(true);

    // Son hanesi bozulmuş 15 haneli sayı
    expect(isValidLuhn('354812091234568')).toBe(false);
    expect(isLikelyImei('354812091234568')).toBe(false);

    // 13 haneli EAN barkodu IMEI sayılmaz
    const samsungEan = makeValidEan13('880609510018');
    expect(isLikelyImei(samsungEan)).toBe(false);
    expect(isValidLuhn('')).toBe(false);
  });

  it('classifies Samsung EAN, generic EAN-13, IMEI, Code128, and unknown inputs', () => {
    const samsungEan = makeValidEan13('880609510018');
    expect(classifyBarcode(` ${samsungEan.slice(0, 4)}-${samsungEan.slice(4)} `)).toEqual({
      normalized: samsungEan,
      kind: 'samsung_ean',
    });

    const nonSamsungEan = makeValidEan13('400638133393');
    expect(classifyBarcode(nonSamsungEan)).toEqual({
      normalized: nonSamsungEan,
      kind: 'ean13',
    });

    const imeiResult = classifyBarcode('354812091234567');
    expect(imeiResult.kind).toBe('imei');
    expect(imeiResult.normalized).toBe('354812091234567');
    expect(imeiResult.warning).toContain('IMEI');
    expect(imeiResult.warning).toContain('8806');

    expect(classifyBarcode('sm-s948bzkg')).toEqual({
      normalized: 'SM-S948BZKG',
      kind: 'code128',
    });

    expect(classifyBarcode('123')).toEqual({
      normalized: '123',
      kind: 'unknown',
    });
    expect(classifyBarcode('AB@12')).toEqual({
      normalized: 'AB@12',
      kind: 'unknown',
    });
  });
});

function makeSyntheticJwt(payload: Record<string, unknown>): string {
  const b64url = (obj: Record<string, unknown>) =>
    btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  return `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url(payload)}.synthetic_sig`;
}

describe('syncService pure helpers', () => {
  it('blocks sb_secret_ and service_role JWT keys while allowing publishable and anon keys', () => {
    expect(isSecretSupabaseKey('sb_secret_test_key')).toBe(true);
    expect(isSecretSupabaseKey('  sb_secret_trimmed  ')).toBe(true);
    expect(isSecretSupabaseKey(makeSyntheticJwt({ role: 'service_role' }))).toBe(true);

    expect(isSecretSupabaseKey('sb_publishable_test_123')).toBe(false);
    expect(isSecretSupabaseKey('anon_public_key_sample')).toBe(false);
    expect(isSecretSupabaseKey(makeSyntheticJwt({ role: 'anon' }))).toBe(false);
  });

  it('distinguishes permanent DB/business errors from transient network/retryable errors', () => {
    expect(isRetryableSyncError({ code: '23505', message: 'duplicate key' })).toBe(false);
    expect(isRetryableSyncError({ code: 'P0001', message: 'Yetersiz stok' })).toBe(false);
    expect(isRetryableSyncError({ status: 403, message: 'Forbidden' })).toBe(false);
    expect(isRetryableSyncError(new Error('Varyant bulunamadı'))).toBe(false);
    expect(
      isRetryableSyncError(new SyncServiceError('Kalıcı hata', { retryable: false }))
    ).toBe(false);

    expect(isRetryableSyncError(new Error('Failed to fetch'))).toBe(true);
    expect(isRetryableSyncError({ status: 503, message: 'Service Unavailable' })).toBe(true);
    expect(isRetryableSyncError({ status: 429, message: 'Too Many Requests' })).toBe(true);
  });

  it('detects missing Supabase schema / table errors', () => {
    expect(isMissingTableError({ code: 'PGRST205', message: 'Could not find the table' })).toBe(
      true
    );
    expect(isMissingTableError({ status: 404, message: 'Not Found' })).toBe(true);
    expect(isMissingTableError({ code: '42P01' })).toBe(true);
    expect(isMissingTableError({ message: 'relation "public.stock_variants" does not exist' })).toBe(
      true
    );
    expect(isMissingTableError(new Error(MISSING_TABLE_TR_MESSAGE))).toBe(true);
    expect(isMissingTableError({ code: 'PGRST116', status: 400, message: 'Bad request' })).toBe(
      false
    );
    expect(isMissingTableError(null)).toBe(false);
  });
});

describe('validation & catalog canonicalization', () => {
  it('validates and sanitizes JSON backup payloads and rejects malformed or oversized inputs', () => {
    const oversized = 'x'.repeat(2 * 1024 * 1024 + 10);
    expect(validateBackupPayload(oversized)).toMatchObject({ ok: false });
    expect(validateBackupPayload('{not-json')).toMatchObject({ ok: false });
    expect(validateBackupPayload(JSON.stringify({ movements: [] }))).toMatchObject({
      ok: false,
    });
    expect(
      validateBackupPayload(
        JSON.stringify({
          variants: [
            {
              id: 'v1',
              model: 'galaxy s26 ultra',
              storage: '512gb',
              colorName: 'black',
              quantity: -2,
            },
          ],
        })
      )
    ).toMatchObject({ ok: false });

    const validJson =
      '{"variants":[{"id":"v1","series":"S Serisi","model":"galaxy s26 ultra","storage":"512gb","colorName":"siyah","quantity":5,"__proto__":{"polluted":true}}],"movements":[]}';
    const validRes = validateBackupPayload(validJson);
    expect(validRes.ok).toBe(true);
    if (validRes.ok) {
      expect(validRes.variants).toHaveLength(1);
      expect(validRes.variants[0].model).toBe('Galaxy S26 Ultra');
      expect(validRes.variants[0].storage).toBe('512 GB');
      expect(validRes.variants[0].colorName).toBe('Siyah');
      expect(validRes.variants[0].quantity).toBe(5);
      expect(Object.prototype.hasOwnProperty.call(validRes.variants[0], '__proto__')).toBe(
        false
      );
    }
  });

  it('canonicalizes model names and storage capacities consistently', () => {
    expect(canonicalizeModelName('s26 ultra')).toBe('Galaxy S26 Ultra');
    expect(canonicalizeModelName('  note 20 ultra ')).toBe('Galaxy Note 20 Ultra');
    expect(canonicalizeStorage('256gb')).toBe('256 GB');
    expect(canonicalizeStorage('1tb')).toBe('1 TB');
  });
});

describe('computeScanCropRect (ROI +20% padding)', () => {
  it('maps viewfinder rect over object-cover video and expands by +20% with clamping', () => {
    // Video 1280x720, ekranda 400x400 kare (scale = max(400/1280, 400/720) = 400/720)
    // Ortadaki 180x90 kutu -> video koordinatlarında yaklaşık 324x162 boyutunda olmalı; +%20 -> ~389x194
    const crop = computeScanCropRect(
      1280,
      720,
      { left: 0, top: 0, width: 400, height: 400 },
      { left: 110, top: 155, width: 180, height: 90 },
      0.2
    );

    expect(crop.sx).toBeGreaterThanOrEqual(0);
    expect(crop.sy).toBeGreaterThanOrEqual(0);
    expect(crop.sx + crop.sw).toBeLessThanOrEqual(1280);
    expect(crop.sy + crop.sh).toBeLessThanOrEqual(720);
    expect(crop.sw).toBe(390);
    expect(crop.sh).toBe(196);
    // Merkezin 1280x720 ortasında kaldığını doğrula
    expect(Math.abs(crop.sx + crop.sw / 2 - 640)).toBeLessThanOrEqual(2);
    expect(Math.abs(crop.sy + crop.sh / 2 - 360)).toBeLessThanOrEqual(2);
  });

  it('clamps to video boundaries and falls back cleanly when frameRect is null', () => {
    const edgeCrop = computeScanCropRect(
      1000,
      500,
      { left: 0, top: 0, width: 1000, height: 500 },
      { left: 0, top: 0, width: 1000, height: 500 },
      0.2
    );
    expect(edgeCrop).toEqual({ sx: 0, sy: 0, sw: 1000, sh: 500 });

    const fallbackCrop = computeScanCropRect(1000, 1000, null, null, 0.2);
    // 72% * 1.2 = 86.4% -> 864px wide; 38% * 1.2 = 45.6% -> 456px high
    expect(fallbackCrop.sw).toBe(864);
    expect(fallbackCrop.sh).toBe(456);
    expect(fallbackCrop.sx).toBe(68);
    expect(fallbackCrop.sy).toBe(272);
  });
});

describe('62-model Samsung catalog & series inference', () => {
  it('contains all 62 canonical models across 5 series', () => {
    expect(SAMSUNG_MODEL_CATALOG['S Serisi']).toHaveLength(20);
    expect(SAMSUNG_MODEL_CATALOG['A Serisi']).toHaveLength(22);
    expect(SAMSUNG_MODEL_CATALOG['Z Serisi']).toHaveLength(12);
    expect(SAMSUNG_MODEL_CATALOG['Note Serisi']).toHaveLength(4);
    expect(SAMSUNG_MODEL_CATALOG['M Serisi']).toHaveLength(4);
    expect(ALL_CATALOG_MODELS).toHaveLength(62);
  });

  it('infers all 5 Samsung series from model names', () => {
    expect(inferSeriesFromModel('Galaxy S26 Ultra')).toBe('S Serisi');
    expect(inferSeriesFromModel('Galaxy A57 5G')).toBe('A Serisi');
    expect(inferSeriesFromModel('Galaxy Z Fold8 Ultra')).toBe('Z Serisi');
    expect(inferSeriesFromModel('Galaxy Note 20 Ultra')).toBe('Note Serisi');
    expect(inferSeriesFromModel('Galaxy M52 5G')).toBe('M Serisi');
  });
});

describe('auth email & staff resolution helpers', () => {
  it('normalizes full emails and appends @teknosa.app when only short staff name is entered', () => {
    expect(normalizeLoginEmail('danisman1@example.com')).toBe('danisman1@example.com');
    expect(normalizeLoginEmail('  danisman1@example.com ')).toBe('danisman1@example.com');
    expect(normalizeLoginEmail('sefa')).toBe('danisman1@example.com');
    expect(normalizeLoginEmail('Gül')).toBe('danisman2@example.com');
    expect(normalizeLoginEmail('')).toBe('');
  });

  it('resolves staff display names from advisor emails cleanly', () => {
    expect(resolveStaffNameFromEmail('danisman1@example.com', ['Sefa', 'Gül'])).toBe('Sefa');
    expect(resolveStaffNameFromEmail('danisman2@example.com', ['Sefa', 'Gül'])).toBe('Gül');
    expect(resolveStaffNameFromEmail('deniz@teknosa.app', ['Sefa', 'Gül', 'Deniz'])).toBe(
      'Deniz'
    );
    expect(resolveStaffNameFromEmail('ali.can@teknosa.app')).toBe('Ali Can');
  });
});
