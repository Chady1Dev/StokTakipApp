import { describe, expect, it } from 'vitest';
import {
  buildTeknosaSearchUrl,
  formatPriceFreshness,
  formatTryPrice,
  parsePriceListText,
  parseTryPriceInput,
  sanitizeTeknosaUrl,
} from '../utils/priceUtils';

describe('priceUtils', () => {
  it('formats and parses Turkish Lira prices cleanly', () => {
    expect(formatTryPrice(89999)).toBe('₺89.999');
    expect(formatTryPrice(24999)).toBe('₺24.999');

    expect(parseTryPriceInput('89.999')).toBe(89999);
    expect(parseTryPriceInput('₺89.999,00 TL')).toBe(89999);
    expect(parseTryPriceInput('24.999,90')).toBe(24999);
    expect(parseTryPriceInput('49999')).toBe(49999);
    expect(parseTryPriceInput('49999.00')).toBe(49999);

    expect(parseTryPriceInput('')).toBeNull();
    expect(parseTryPriceInput('0')).toBeNull();
    expect(parseTryPriceInput('-500')).toBeNull();
    expect(parseTryPriceInput('abc')).toBeNull();
  });

  it('builds Teknosa search URLs and restricts saved URLs to https Teknosa domains', () => {
    expect(buildTeknosaSearchUrl('Galaxy S26 Ultra', '512 GB')).toBe(
      'https://www.teknosa.com/arama/?s=Samsung%20Galaxy%20S26%20Ultra%20512%20GB'
    );
    expect(buildTeknosaSearchUrl('Samsung Galaxy A56 5G')).toBe(
      'https://www.teknosa.com/arama/?s=Samsung%20Galaxy%20A56%205G'
    );
    expect(buildTeknosaSearchUrl('Galaxy S26 Ultra', '256 GB', 'Açık Mavi')).toBe(
      'https://www.teknosa.com/arama/?s=Samsung%20Galaxy%20S26%20Ultra%20256%20GB%20A%C3%A7%C4%B1k%20Mavi'
    );

    expect(sanitizeTeknosaUrl('https://www.teknosa.com/samsung-galaxy-s26-p-12345')).toBe(
      'https://www.teknosa.com/samsung-galaxy-s26-p-12345'
    );
    expect(sanitizeTeknosaUrl('javascript:alert(1)')).toBeUndefined();
    expect(sanitizeTeknosaUrl('http://www.teknosa.com/test')).toBeUndefined();
    expect(sanitizeTeknosaUrl('https://evil.example.com/phish')).toBeUndefined();
  });

  it('parses bulk Teknosa / WhatsApp / Excel price lists accurately', () => {
    const rawText = [
      'S26 Ultra 512 GB: 99.999 TL',
      'Galaxy A56 5G 256 GB - 24.999 ₺',
      'Z Fold7 512\t109.999',
      'Galaxy S26 54999',
      '- S26+ 256: 64.999,00 TL',
    ].join('\n');

    const parsed = parsePriceListText(rawText);

    expect(parsed).toEqual([
      expect.objectContaining({ model: 'Galaxy S26 Ultra', storage: '512 GB', price: 99999 }),
      expect.objectContaining({ model: 'Galaxy A56 5G', storage: '256 GB', price: 24999 }),
      expect.objectContaining({ model: 'Galaxy Z Fold7', storage: '512 GB', price: 109999 }),
      expect.objectContaining({ model: 'Galaxy S26', storage: undefined, price: 54999 }),
      expect.objectContaining({ model: 'Galaxy S26+', storage: '256 GB', price: 64999 }),
    ]);
  });

  it('formats price freshness labels and flags stale prices older than 3 days', () => {
    expect(formatPriceFreshness(undefined)).toBeNull();
    expect(formatPriceFreshness('')).toBeNull();
    expect(formatPriceFreshness('not-a-date')).toBeNull();

    const now = new Date();
    const todayIso = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 10, 30, 0).toISOString();
    const todayRes = formatPriceFreshness(todayIso);
    expect(todayRes).not.toBeNull();
    expect(todayRes?.isStale).toBe(false);
    expect(todayRes?.label).toMatch(/^Bugün /);

    const twoDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 2, 14, 15, 0).toISOString();
    const twoDaysRes = formatPriceFreshness(twoDaysAgo);
    expect(twoDaysRes).not.toBeNull();
    expect(twoDaysRes?.isStale).toBe(false);

    const fiveDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 5, 11, 0, 0).toISOString();
    expect(formatPriceFreshness(fiveDaysAgo)).toEqual({
      label: '5 gün önce — doğrulayın',
      isStale: true,
    });
  });
});
