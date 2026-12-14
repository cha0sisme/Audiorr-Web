import { describe, expect, it } from 'vitest';
import { decadeBuckets, genreShares, addedSince, OTHER_GENRES } from './library-composition';
import type { NavidromeAlbum } from '$types/navidrome';

const album = (p: Partial<NavidromeAlbum>): NavidromeAlbum =>
  ({ id: Math.random().toString(36), name: 'x', ...p }) as NavidromeAlbum;

describe('genreShares', () => {
  it('ordena por canciones, pliega el resto en Otros y las cuotas suman 1', () => {
    const rows = genreShares(
      [
        { value: 'Pop', songCount: 50, albumCount: 5 },
        { value: 'Rock', songCount: 30, albumCount: 3 },
        { value: 'Jazz', songCount: 15, albumCount: 2 },
        { value: 'Folk', songCount: 5, albumCount: 1 },
        { value: '  ', songCount: 99 },
        { value: 'Vacío', songCount: 0 }
      ],
      2
    );
    expect(rows.map((r) => r.genre)).toEqual(['Pop', 'Rock', OTHER_GENRES]);
    expect(rows[2]!.songs).toBe(20);
    expect(rows.reduce((s, r) => s + r.share, 0)).toBeCloseTo(1);
  });
});

describe('decadeBuckets', () => {
  it('rellena décadas vacías y cuenta los álbumes sin año', () => {
    const { decades, withoutYear } = decadeBuckets([
      album({ year: 1975 }),
      album({ year: 1999 }),
      album({ year: 1991 }),
      album({}),
      album({ year: 0 }),
      album({ year: 9999 })
    ]);
    expect(decades).toEqual([
      { decade: 1970, albums: 1 },
      { decade: 1980, albums: 0 },
      { decade: 1990, albums: 2 }
    ]);
    expect(withoutYear).toBe(3);
  });
});

describe('addedSince', () => {
  it('cuenta solo los indexados dentro de la ventana', () => {
    const now = new Date(2026, 11, 14);
    const n = addedSince(
      [
        album({ created: new Date(2026, 11, 2).toISOString() }),
        album({ created: new Date(2026, 10, 20).toISOString() }),
        album({ created: new Date(2026, 9, 1).toISOString() }),
        album({ created: new Date(2027, 0, 1).toISOString() }),
        album({ created: 'no-es-fecha' }),
        album({})
      ],
      30,
      now
    );
    expect(n).toBe(2);
  });
});
