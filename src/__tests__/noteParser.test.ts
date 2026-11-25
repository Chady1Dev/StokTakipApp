import { describe, expect, it } from 'vitest';
import { inferSeriesFromModel, parseStockNote } from '../utils/noteParser';

describe('noteParser', () => {
  it('parses the exact Google Keep inventory note format accurately', () => {
    const keepNote = `
S 26 FE: Su yeşili  / Siyah


S26:

11 açık mavi
7 beyaz
11 siyah
13 mor

S26+ :

6 açık mavi
2 siyah

S26 Ultra 256:

2 açık mavi
5 siyah

S26 Ultra 512:

1 mor
12 siyah
4 beyaz

S26 Ultra 1 TB:
    `;

    const parsed = parseStockNote(keepNote);

    expect(parsed).toHaveLength(13);

    // Galaxy S26 FE (sayım girilmemiş renkler needsCount: true ve quantity: 0)
    expect(parsed).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          series: 'S Serisi',
          model: 'Galaxy S26 FE',
          storage: '256 GB',
          colorName: 'Su Yeşili',
          quantity: 0,
          needsCount: true,
        }),
        expect.objectContaining({
          series: 'S Serisi',
          model: 'Galaxy S26 FE',
          storage: '256 GB',
          colorName: 'Siyah',
          quantity: 0,
          needsCount: true,
        }),
      ])
    );

    // Galaxy S26 256 GB
    expect(parsed).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          model: 'Galaxy S26',
          storage: '256 GB',
          colorName: 'Açık Mavi',
          quantity: 11,
        }),
        expect.objectContaining({
          model: 'Galaxy S26',
          storage: '256 GB',
          colorName: 'Beyaz',
          quantity: 7,
        }),
        expect.objectContaining({
          model: 'Galaxy S26',
          storage: '256 GB',
          colorName: 'Siyah',
          quantity: 11,
        }),
        expect.objectContaining({
          model: 'Galaxy S26',
          storage: '256 GB',
          colorName: 'Mor',
          quantity: 13,
        }),
      ])
    );

    // Galaxy S26+ 256 GB
    expect(parsed).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          model: 'Galaxy S26+',
          storage: '256 GB',
          colorName: 'Açık Mavi',
          quantity: 6,
        }),
        expect.objectContaining({
          model: 'Galaxy S26+',
          storage: '256 GB',
          colorName: 'Siyah',
          quantity: 2,
        }),
      ])
    );

    // Galaxy S26 Ultra 256 GB & 512 GB
    expect(parsed).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          model: 'Galaxy S26 Ultra',
          storage: '256 GB',
          colorName: 'Açık Mavi',
          quantity: 2,
        }),
        expect.objectContaining({
          model: 'Galaxy S26 Ultra',
          storage: '256 GB',
          colorName: 'Siyah',
          quantity: 5,
        }),
        expect.objectContaining({
          model: 'Galaxy S26 Ultra',
          storage: '512 GB',
          colorName: 'Mor',
          quantity: 1,
        }),
        expect.objectContaining({
          model: 'Galaxy S26 Ultra',
          storage: '512 GB',
          colorName: 'Siyah',
          quantity: 12,
        }),
        expect.objectContaining({
          model: 'Galaxy S26 Ultra',
          storage: '512 GB',
          colorName: 'Beyaz',
          quantity: 4,
        }),
      ])
    );
  });

  it('supports Z Fold7, A56 5G, trailing count ("siyah 12"), and colon count ("siyah: 4") variants', () => {
    const variantNote = `
Z Fold7 512:
siyah 12
lacivert: 4

A56 5G 128 GB:
siyah: 4
buz mavisi 7
    `;

    const parsed = parseStockNote(variantNote);

    expect(parsed).toEqual([
      expect.objectContaining({
        series: 'Z Serisi',
        model: 'Galaxy Z Fold7',
        storage: '512 GB',
        colorName: 'Siyah',
        quantity: 12,
      }),
      expect.objectContaining({
        series: 'Z Serisi',
        model: 'Galaxy Z Fold7',
        storage: '512 GB',
        colorName: 'Lacivert',
        quantity: 4,
      }),
      expect.objectContaining({
        series: 'A Serisi',
        model: 'Galaxy A56 5G',
        storage: '128 GB',
        colorName: 'Siyah',
        quantity: 4,
      }),
      expect.objectContaining({
        series: 'A Serisi',
        model: 'Galaxy A56 5G',
        storage: '128 GB',
        colorName: 'Buz Mavisi',
        quantity: 7,
      }),
    ]);

    expect(inferSeriesFromModel('Galaxy S26 Ultra')).toBe('S Serisi');
    expect(inferSeriesFromModel('Galaxy Z Fold7')).toBe('Z Serisi');
    expect(inferSeriesFromModel('Galaxy A56 5G')).toBe('A Serisi');
  });

  it('parses Note 20 Ultra, rejects pure numeric color tokens, and deduplicates duplicate lines', () => {
    const note = `
Note 20 Ultra 256:
3 siyah
10
siyah 5
    `;

    const parsed = parseStockNote(note);

    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      series: 'Note Serisi',
      model: 'Galaxy Note 20 Ultra',
      storage: '256 GB',
      colorName: 'Siyah',
      quantity: 8,
    });
  });
});
