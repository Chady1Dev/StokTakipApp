export type BarcodeKind = 'samsung_ean' | 'ean13' | 'imei' | 'code128' | 'unknown';

export interface BarcodeClassification {
  normalized: string;
  kind: BarcodeKind;
  warning?: string;
}

/**
 * 12 haneli EAN-13 gövdesi için GS1 kontrol basamağını hesaplar.
 */
export function computeEan13CheckDigit(digits12: string): string {
  const clean = digits12.replace(/[\s-]/g, '');
  if (!/^\d{12}$/.test(clean)) {
    throw new Error(`EAN-13 ön eki tam 12 rakam olmalıdır: "${digits12}"`);
  }

  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    const digit = Number(clean[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }

  const check = (10 - (sum % 10)) % 10;
  return String(check);
}

/**
 * 12 haneli ön ekten geçerli 13 haneli EAN-13 barkodu üretir.
 */
export function makeValidEan13(prefix12: string): string {
  const clean = prefix12.replace(/[\s-]/g, '');
  return clean + computeEan13CheckDigit(clean);
}

/**
 * Verilen kodun 13 haneli ve geçerli EAN-13 kontrol basamağına sahip olup olmadığını doğrular.
 */
export function isValidEan13(code: string): boolean {
  const clean = code.replace(/[\s-]/g, '');
  if (!/^\d{13}$/.test(clean)) {
    return false;
  }
  return clean[12] === computeEan13CheckDigit(clean.slice(0, 12));
}

/**
 * Sayısal dizinin Luhn (mod 10) kontrol toplamını doğrular.
 */
export function isValidLuhn(digits: string): boolean {
  const clean = digits.replace(/[\s-]/g, '');
  if (!/^\d+$/.test(clean) || clean.length === 0) {
    return false;
  }

  let sum = 0;
  for (let i = clean.length - 1; i >= 0; i -= 1) {
    let val = Number(clean[i]);
    const posFromRight = clean.length - 1 - i;
    if (posFromRight % 2 === 1) {
      val *= 2;
      if (val > 9) {
        val -= 9;
      }
    }
    sum += val;
  }

  return sum % 10 === 0;
}

/**
 * 15 haneli Luhn doğrulamalı IMEI numarası olup olmadığını kontrol eder.
 */
export function isLikelyImei(code: string): boolean {
  const clean = code.replace(/[\s-]/g, '');
  return /^\d{15}$/.test(clean) && isValidLuhn(clean);
}

/**
 * Okutulan veya elle girilen barkodu sınıflandırır (Samsung EAN-13, genel EAN-13, IMEI, Code128).
 */
export function classifyBarcode(raw: string): BarcodeClassification {
  const trimmed = raw.trim();
  const stripped = trimmed.replace(/[\s-]/g, '');

  if (/^\d{15}$/.test(stripped) && isLikelyImei(stripped)) {
    return {
      normalized: stripped,
      kind: 'imei',
      warning:
        "IMEI barkodu okutuldu (15 hane). Stok takibi için kutudaki 13 haneli ürün barkodunu (EAN - 8806...) okutun veya IMEI'yi satış notu olarak ekleyin.",
    };
  }

  if (/^\d{13}$/.test(stripped) && isValidEan13(stripped)) {
    return {
      normalized: stripped,
      kind: stripped.startsWith('880') ? 'samsung_ean' : 'ean13',
    };
  }

  const compact = trimmed.replace(/\s+/g, '');
  if (/^[A-Za-z0-9]{6,}$/.test(stripped)) {
    return {
      normalized: compact.toUpperCase(),
      kind: 'code128',
    };
  }

  return {
    normalized: trimmed,
    kind: 'unknown',
  };
}
