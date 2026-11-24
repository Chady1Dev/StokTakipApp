export interface ColorPreset {
  name: string;
  hex: string;
  aliases: string[];
}

export const SAMSUNG_COLOR_PRESETS: ColorPreset[] = [
  {
    name: 'Açık Mavi',
    hex: '#93C5FD',
    aliases: ['acik mavi', 'sky blue', 'gok mavisi', 'icy blue', 'light blue'],
  },
  {
    name: 'Siyah',
    hex: '#1F2937',
    aliases: ['siyah', 'black', 'phantom black', 'onyx black', 'titanyum siyah', 'titanium black'],
  },
  {
    name: 'Beyaz',
    hex: '#F8FAFC',
    aliases: ['beyaz', 'white', 'titanium white', 'inci beyaz', 'pearl white'],
  },
  {
    name: 'Mor',
    hex: '#A855F7',
    aliases: ['mor', 'purple', 'violet', 'cobalt violet', 'titanyum mor', 'titanium violet'],
  },
  {
    name: 'Su Yeşili',
    hex: '#5EEAD4',
    aliases: ['su yesili', 'mint', 'mint yesili', 'nane yesili', 'aqua', 'yesil'],
  },
  {
    name: 'Titanyum Gri',
    hex: '#71717A',
    aliases: ['titanyum gri', 'titanium gray', 'titanium grey', 'gri', 'gray', 'grey'],
  },
  {
    name: 'Gümüş',
    hex: '#CBD5E1',
    aliases: ['gumus', 'silver', 'silver shadow', 'titanyum gumus'],
  },
  {
    name: 'Lacivert',
    hex: '#1E3A8A',
    aliases: ['lacivert', 'navy', 'koyu mavi', 'blue shadow'],
  },
  {
    name: 'Buz Mavisi',
    hex: '#BAE6FD',
    aliases: ['buz mavisi', 'ice blue', 'iceblue', 'awesome iceblue'],
  },
  {
    name: 'Grafit',
    hex: '#374151',
    aliases: ['grafit', 'graphite', 'awesome graphite', 'antrasit'],
  },
  {
    name: 'Lila',
    hex: '#C4B5FD',
    aliases: ['lila', 'lilac', 'lavender', 'lavanta', 'awesome lilac'],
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
    name: 'Krem',
    hex: '#FEF3C7',
    aliases: ['krem', 'cream', 'bej', 'beige'],
  },
  {
    name: 'Mercan',
    hex: '#FB7185',
    aliases: ['mercan', 'coral', 'coral red', 'pembe'],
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

  // 1. Tam isim veya takma ad eşleşmesi
  for (const preset of SAMSUNG_COLOR_PRESETS) {
    if (normalizeTurkish(preset.name) === target) {
      return preset;
    }
    if (preset.aliases.some((alias) => normalizeTurkish(alias) === target)) {
      return preset;
    }
  }

  // 2. Kısmi eşleşme (en uzun eşleşen takma ad veya isim kazanır)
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
    if (
      normalizeTurkish(preset.name) === target ||
      preset.aliases.some((alias) => normalizeTurkish(alias) === target)
    ) {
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
