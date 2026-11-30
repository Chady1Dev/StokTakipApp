export interface ColorPreset {
  name: string;
  hex: string;
  aliases: string[];
}

export interface VariantColorOption {
  name: string;
  hex: string;
}

export const SAMSUNG_VARIANT_COLOR_PALETTE: ReadonlyArray<VariantColorOption> = [
  { name: 'Açık Mavi', hex: '#93C5FD' },
  { name: 'Açık Yeşil', hex: '#A7F3D0' },
  { name: 'Adaçayı', hex: '#9CAF88' },
  { name: 'Antrasit', hex: '#2F3542' },
  { name: 'Beyaz', hex: '#F8FAFC' },
  { name: 'Buz Mavisi', hex: '#BAE6FD' },
  { name: 'Çam Yeşili', hex: '#1E4D3B' },
  { name: 'Gök Mavisi', hex: '#38BDF8' },
  { name: 'Grafit Gri', hex: '#4B5563' },
  { name: 'Gri', hex: '#9CA3AF' },
  { name: 'Gümüş', hex: '#CBD5E1' },
  { name: 'Haki', hex: '#6B705C' },
  { name: 'Kobalt Mor', hex: '#6D28D9' },
  { name: 'Koyu Mavi', hex: '#1D4ED8' },
  { name: 'Krem', hex: '#FEF3C7' },
  { name: 'Lacivert', hex: '#1E3A8A' },
  { name: 'Lavanta', hex: '#DDD6FE' },
  { name: 'Lavanta Moru', hex: '#A78BFA' },
  { name: 'Lila', hex: '#C4B5FD' },
  { name: 'Mavi', hex: '#2563EB' },
  { name: 'Mint', hex: '#6EE7B7' },
  { name: 'Mürdüm', hex: '#581C4C' },
  { name: 'Pembe', hex: '#F472B6' },
  { name: 'Pembe Altın', hex: '#E8B4A2' },
  { name: 'Siyah', hex: '#1F2937' },
  { name: 'Su Yeşili', hex: '#5EEAD4' },
  { name: 'Yaban Mersini', hex: '#4338CA' },
  { name: 'Yeşil', hex: '#16A34A' },
];

export const SAMSUNG_COLOR_PRESETS: ColorPreset[] = [
  {
    name: 'Açık Mavi',
    hex: '#93C5FD',
    aliases: ['acik mavi', 'icy blue', 'light blue'],
  },
  {
    name: 'Açık Yeşil',
    hex: '#A7F3D0',
    aliases: ['acik yesil', 'light green'],
  },
  {
    name: 'Adaçayı',
    hex: '#9CAF88',
    aliases: ['adacayi', 'sage', 'sage green'],
  },
  {
    name: 'Antrasit',
    hex: '#2F3542',
    aliases: ['antrasit', 'anthracite'],
  },
  {
    name: 'Beyaz',
    hex: '#F8FAFC',
    aliases: ['beyaz', 'white', 'titanium white', 'inci beyaz', 'pearl white'],
  },
  {
    name: 'Buz Mavisi',
    hex: '#BAE6FD',
    aliases: ['buz mavisi', 'ice blue', 'iceblue', 'awesome iceblue'],
  },
  {
    name: 'Çam Yeşili',
    hex: '#1E4D3B',
    aliases: ['cam yesili', 'pine green'],
  },
  {
    name: 'Gök Mavisi',
    hex: '#38BDF8',
    aliases: ['gok mavisi', 'sky blue'],
  },
  {
    name: 'Grafit Gri',
    hex: '#4B5563',
    aliases: ['grafit gri', 'graphite gray', 'graphite grey'],
  },
  {
    name: 'Gri',
    hex: '#9CA3AF',
    aliases: ['gri', 'gray', 'grey'],
  },
  {
    name: 'Gümüş',
    hex: '#CBD5E1',
    aliases: ['gumus', 'silver', 'silver shadow', 'titanyum gumus'],
  },
  {
    name: 'Haki',
    hex: '#6B705C',
    aliases: ['haki', 'khaki'],
  },
  {
    name: 'Kobalt Mor',
    hex: '#6D28D9',
    aliases: ['kobalt mor', 'cobalt violet'],
  },
  {
    name: 'Koyu Mavi',
    hex: '#1D4ED8',
    aliases: ['koyu mavi', 'dark blue'],
  },
  {
    name: 'Krem',
    hex: '#FEF3C7',
    aliases: ['krem', 'cream', 'bej', 'beige'],
  },
  {
    name: 'Lacivert',
    hex: '#1E3A8A',
    aliases: ['lacivert', 'navy', 'blue shadow'],
  },
  {
    name: 'Lavanta',
    hex: '#DDD6FE',
    aliases: ['lavanta', 'lavender'],
  },
  {
    name: 'Lavanta Moru',
    hex: '#A78BFA',
    aliases: ['lavanta moru', 'lavender purple', 'lavender violet'],
  },
  {
    name: 'Lila',
    hex: '#C4B5FD',
    aliases: ['lila', 'lilac', 'awesome lilac'],
  },
  {
    name: 'Mavi',
    hex: '#2563EB',
    aliases: ['mavi', 'blue'],
  },
  {
    name: 'Mint',
    hex: '#6EE7B7',
    aliases: ['mint', 'mint yesili', 'nane yesili'],
  },
  {
    name: 'Mürdüm',
    hex: '#581C4C',
    aliases: ['murdum', 'plum', 'burgundy'],
  },
  {
    name: 'Pembe',
    hex: '#F472B6',
    aliases: ['pembe', 'pink'],
  },
  {
    name: 'Pembe Altın',
    hex: '#E8B4A2',
    aliases: ['pembe altin', 'rose gold', 'pink gold'],
  },
  {
    name: 'Siyah',
    hex: '#1F2937',
    aliases: ['siyah', 'black', 'phantom black', 'onyx black', 'titanyum siyah', 'titanium black'],
  },
  {
    name: 'Su Yeşili',
    hex: '#5EEAD4',
    aliases: ['su yesili', 'aqua'],
  },
  {
    name: 'Yaban Mersini',
    hex: '#4338CA',
    aliases: ['yaban mersini', 'blueberry'],
  },
  {
    name: 'Yeşil',
    hex: '#16A34A',
    aliases: ['yesil', 'green'],
  },
  // Legacy presets kept for backward compatibility with existing variants/notes
  {
    name: 'Mor',
    hex: '#A855F7',
    aliases: ['mor', 'purple', 'violet', 'titanyum mor', 'titanium violet'],
  },
  {
    name: 'Titanyum Gri',
    hex: '#71717A',
    aliases: ['titanyum gri', 'titanium gray', 'titanium grey'],
  },
  {
    name: 'Grafit',
    hex: '#374151',
    aliases: ['grafit', 'graphite', 'awesome graphite'],
  },
  {
    name: 'Sarı',
    hex: '#FDE047',
    aliases: ['sari', 'yellow', 'amber yellow', 'limon'],
  },
  {
    name: 'Zeytin Yeşili',
    hex: '#84CC16',
    aliases: ['zeytin yesili', 'olive', 'olive green', 'awesome olive', 'lime'],
  },
  {
    name: 'Mercan',
    hex: '#FB7185',
    aliases: ['mercan', 'coral', 'coral red'],
  },
];

/**
 * Türkçe karakterleri arama ve eşleştirme için normalize eder.
 * İ/I/ı -> i, Ş -> s, Ğ -> g, Ü -> u, Ö -> o, Ç -> c.
 */
export function normalizeTurkish(str: string): string {
  return str
    .replace(/İ/g, 'i')
    .replace(/I/g, 'i')
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function findColorPreset(colorName: string): ColorPreset | undefined {
  const target = normalizeTurkish(colorName);
  if (!target) {
    return undefined;
  }

  // 1. Tam isim eşleşmesi
  for (const preset of SAMSUNG_COLOR_PRESETS) {
    if (normalizeTurkish(preset.name) === target) {
      return preset;
    }
  }

  // 2. Tam takma ad eşleşmesi
  for (const preset of SAMSUNG_COLOR_PRESETS) {
    if (preset.aliases.some((alias) => normalizeTurkish(alias) === target)) {
      return preset;
    }
  }

  // 3. Kısmi eşleşme (en uzun eşleşen takma ad veya isim kazanır)
  let bestPreset: ColorPreset | undefined;
  let bestScore = 0;

  for (const preset of SAMSUNG_COLOR_PRESETS) {
    const candidates = [preset.name, ...preset.aliases];
    for (const candidate of candidates) {
      const norm = normalizeTurkish(candidate);
      if (target.includes(norm) || norm.includes(target)) {
        const score = Math.min(norm.length, target.length);
        if (score > bestScore) {
          bestScore = score;
          bestPreset = preset;
        }
      }
    }
  }

  return bestPreset;
}

/**
 * Verilen renk metninden en uygun hex renk kodunu çözer.
 */
export function resolveColorHex(colorName: string): string {
  const match = findColorPreset(colorName);
  return match ? match.hex : '#64748B';
}

/**
 * Renk adını standart baş harfleri büyük ve düzgün Türkçe biçimine getirir.
 */
export function canonicalizeColorName(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) {
    return 'Diğer';
  }

  const target = normalizeTurkish(trimmed);
  for (const preset of SAMSUNG_COLOR_PRESETS) {
    if (normalizeTurkish(preset.name) === target) {
      return preset.name;
    }
  }

  for (const preset of SAMSUNG_COLOR_PRESETS) {
    if (preset.aliases.some((alias) => normalizeTurkish(alias) === target)) {
      return preset.name;
    }
  }

  return trimmed
    .split(' ')
    .map((word) =>
      word.length > 0
        ? word.charAt(0).toLocaleUpperCase('tr-TR') + word.slice(1).toLocaleLowerCase('tr-TR')
        : word
    )
    .join(' ');
}
