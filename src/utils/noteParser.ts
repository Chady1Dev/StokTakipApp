import type { ParsedNoteItem, SeriesName } from '../types/inventory';
import { canonicalizeColorName, resolveColorHex } from './colors';

/**
 * Model adından Samsung ürün serisini çıkarır.
 */
export function inferSeriesFromModel(model: string): SeriesName {
  const clean = model.trim();
  if (/z\s*(fold|flip)/i.test(clean)) {
    return 'Z Serisi';
  }
  if (/(?:galaxy\s*)?note/i.test(clean)) {
    return 'Note Serisi';
  }
  if (/(?:galaxy\s*)?m\s*\d+/i.test(clean)) {
    return 'M Serisi';
  }
  if (/(?:galaxy\s*)?a\s*\d+/i.test(clean)) {
    return 'A Serisi';
  }
  if (/(?:galaxy\s*)?s\s*\d+/i.test(clean)) {
    return 'S Serisi';
  }
  return 'Diğer';
}

function normalizeStorage(raw: string): string {
  const match = raw.match(/(\d+)\s*(tb|gb)?/i);
  if (!match) {
    return '256 GB';
  }
  const value = match[1];
  const unitHint = match[2]?.toUpperCase();
  if (unitHint === 'TB' || value === '1' || value === '2') {
    return `${value} TB`;
  }
  return `${value} GB`;
}

function normalizeModelName(rawModel: string): string {
  let text = rawModel
    .replace(/^(?:samsung\s+)?(?:galaxy\s+)?/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  // S 26 FE -> S26 FE, S26 + -> S26+, S 26 -> S26
  text = text
    .replace(/^([saSA])\s+(\d+)/, (_, letter: string, num: string) => `${letter.toUpperCase()}${num}`)
    .replace(/\s*\+\s*/g, '+')
    .replace(/\bplus\b/gi, '+')
    .replace(/\s*\+/g, '+')
    .replace(/\bfe\b/gi, 'FE')
    .replace(/\bultra\b/gi, 'Ultra')
    .replace(/\bz\s*fold\s*(\d+)/gi, (_, n: string) => `Z Fold${n}`)
    .replace(/\bz\s*flip\s*(\d+)/gi, (_, n: string) => `Z Flip${n}`)
    .replace(/\b5g\b/gi, '5G');

  // İlk harfi büyük tut
  text = text.replace(/^([a-z])/, (m) => m.toUpperCase());

  if (!text) {
    return 'Galaxy Model';
  }

  return text.startsWith('Galaxy ') ? text : `Galaxy ${text}`;
}

function looksLikeModelLine(text: string): boolean {
  const trimmed = text.trim();
  return /^(?:samsung\s+)?(?:galaxy\s+)?(?:s\s*\d+|z\s*(?:fold|flip)\s*\d+|a\s*\d+|m\s*\d+)/i.test(
    trimmed
  );
}

function parseHeader(headerText: string): { model: string; storage: string } {
  const cleaned = headerText.replace(/\s+/g, ' ').trim();
  // Sonundaki kapasiteyi yakala: "S26 Ultra 256", "S26 Ultra 1 TB", "A56 128 GB"
  const storageMatch = cleaned.match(
    /(?:^|\s)((?:128|256|512)\s*(?:gb)?|1\s*tb|2\s*tb)\s*$/i
  );

  if (storageMatch && storageMatch.index !== undefined) {
    const modelPart = cleaned.slice(0, storageMatch.index).trim();
    const storagePart = normalizeStorage(storageMatch[1]);
    return {
      model: normalizeModelName(modelPart),
      storage: storagePart,
    };
  }

  return {
    model: normalizeModelName(cleaned),
    storage: '256 GB',
  };
}

function parseColorCountSegment(segment: string): {
  quantity: number;
  colorName: string;
  needsCount: boolean;
} | null {
  const clean = segment.replace(/^[-•*]\s*/, '').trim();
  if (!clean) {
    return null;
  }

  // "11 açık mavi", "11x siyah", "11 adet mor"
  const leadingNumMatch = clean.match(/^(\d+)\s*(?:x|adet)?\s+(.+)$/i);
  if (leadingNumMatch) {
    const qty = Number.parseInt(leadingNumMatch[1], 10);
    const color = canonicalizeColorName(leadingNumMatch[2]);
    return {
      quantity: Number.isFinite(qty) && qty >= 0 ? qty : 1,
      colorName: color,
      needsCount: false,
    };
  }

  // "siyah 12", "siyah: 12", "açık mavi 4 adet"
  const trailingNumMatch = clean.match(/^([^\d:]+?)[\s:]+(\d+)\s*(?:adet|x)?$/i);
  if (trailingNumMatch && !looksLikeModelLine(trailingNumMatch[1])) {
    const qty = Number.parseInt(trailingNumMatch[2], 10);
    const color = canonicalizeColorName(trailingNumMatch[1]);
    return {
      quantity: Number.isFinite(qty) && qty >= 0 ? qty : 1,
      colorName: color,
      needsCount: false,
    };
  }

  return {
    quantity: 1,
    colorName: canonicalizeColorName(clean),
    needsCount: true,
  };
}

/**
 * WhatsApp / Google Keep formatındaki stok notlarını ayrıştırır.
 */
export function parseStockNote(text: string): ParsedNoteItem[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const items: ParsedNoteItem[] = [];
  let currentModel: string | null = null;
  let currentStorage = '256 GB';

  const pushItem = (
    model: string,
    storage: string,
    colorName: string,
    quantity: number,
    needsCount: boolean
  ) => {
    const series = inferSeriesFromModel(model);
    const colorHex = resolveColorHex(colorName);
    const existing = items.find(
      (item) =>
        item.model === model &&
        item.storage === storage &&
        item.colorName === colorName &&
        !item.needsCount &&
        !needsCount
    );

    if (existing) {
      existing.quantity += quantity;
      return;
    }

    items.push({
      series,
      model,
      storage,
      colorName,
      colorHex,
      quantity,
      ...(needsCount ? { needsCount: true } : {}),
    });
  };

  for (const rawLine of lines) {
    const line = rawLine.replace(/^[-•*]\s*/, '').trim();
    if (!line) {
      continue;
    }

    const colonIndex = line.indexOf(':');
    if (colonIndex !== -1) {
      const left = line.slice(0, colonIndex).trim();
      const right = line.slice(colonIndex + 1).trim();

      // Eğer hali hazırda bir model bloğundaysak ve "siyah: 12" gibi renk:adet satırıysa
      if (
        currentModel !== null &&
        /^\d+\s*(?:adet|x)?$/i.test(right) &&
        !looksLikeModelLine(left)
      ) {
        const qty = Number.parseInt(right, 10);
        const colorName = canonicalizeColorName(left);
        pushItem(currentModel, currentStorage, colorName, qty, false);
        continue;
      }

      // Model başlığı ("S26:", "S26+ :", "S26 Ultra 512:", "S 26 FE: Su yeşili / Siyah")
      const header = parseHeader(left);
      currentModel = header.model;
      currentStorage = header.storage;

      if (right.length > 0) {
        const segments = right
          .split(/[/,|]+/)
          .map((s) => s.trim())
          .filter(Boolean);

        for (const seg of segments) {
          const parsed = parseColorCountSegment(seg);
          if (parsed) {
            pushItem(
              currentModel,
              currentStorage,
              parsed.colorName,
              parsed.quantity,
              parsed.needsCount
            );
          }
        }
      }
      continue;
    }

    // İki nokta yok: Önce sayım satırı mı diye kontrol et
    if (currentModel !== null) {
      const leadingNumMatch = line.match(/^(\d+)\s*(?:x|adet)?\s+(.+)$/i);
      if (leadingNumMatch) {
        const qty = Number.parseInt(leadingNumMatch[1], 10);
        const colorName = canonicalizeColorName(leadingNumMatch[2]);
        pushItem(currentModel, currentStorage, colorName, qty, false);
        continue;
      }

      if (!looksLikeModelLine(line)) {
        const trailingNumMatch = line.match(/^(.+?)\s+(\d+)\s*(?:adet|x)?$/i);
        if (trailingNumMatch) {
          const qty = Number.parseInt(trailingNumMatch[2], 10);
          const colorName = canonicalizeColorName(trailingNumMatch[1]);
          pushItem(currentModel, currentStorage, colorName, qty, false);
          continue;
        }
      }
    }

    // İki noktasız model başlığı ("S26 Ultra 512")
    if (looksLikeModelLine(line)) {
      const header = parseHeader(line);
      currentModel = header.model;
      currentStorage = header.storage;
    }
  }

  return items;
}
