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
  encodeConnectHash,
  isMissingTableError,
  isSecretSupabaseKey,
  parseConnectHash,
} from '../services/syncService';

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

describe('syncService pure helpers', () => {
  it('blocks sb_secret_ keys while allowing publishable keys', () => {
    expect(isSecretSupabaseKey('sb_secret_test_key')).toBe(true);
    expect(isSecretSupabaseKey('  sb_secret_trimmed  ')).toBe(true);
    expect(isSecretSupabaseKey('sb_publishable_test_123')).toBe(false);
    expect(isSecretSupabaseKey('anon_public_key_sample')).toBe(false);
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

  it('encodes and parses #connect= deep-link hashes in a roundtrip', () => {
    const hash = encodeConnectHash({
      url: 'https://example.supabase.co/',
      anonKey: 'sb_publishable_test_123',
      storeCode: 'TEKNOSA-TEST-01',
      enabled: true,
    });

    expect(hash.startsWith('#connect=')).toBe(true);

    const parsed = parseConnectHash(hash);
    expect(parsed).toEqual({
      url: 'https://example.supabase.co',
      anonKey: 'sb_publishable_test_123',
      storeCode: 'TEKNOSA-TEST-01',
      enabled: true,
    });

    expect(parseConnectHash('')).toBeNull();
    expect(parseConnectHash('#other=abc')).toBeNull();
    expect(parseConnectHash('#connect=%%%')).toBeNull();
  });
});
