import { describe, expect, it } from 'vitest';
import { buildSampleInsights } from './library-insights-sample';
import { LibraryInsightsSchema } from '$types/library-insights';

const genres = [
  { value: 'Pop', songCount: 500, albumCount: 40 },
  { value: 'Rock', songCount: 300, albumCount: 25 },
  { value: 'Jazz', songCount: 80, albumCount: 9 }
];
const artists = Array.from({ length: 30 }, (_, i) => ({ id: `ar-${i}`, name: `Artista ${i}`, albumCount: i % 7 }));
const playlists = [{ id: 'pl-1', name: 'Uno' }, { id: 'pl-2', name: 'Dos' }];

describe('buildSampleInsights', () => {
  it('cumple el contrato del endpoint real en todos los periodos', () => {
    for (const days of [7, 30, 90, 365, 0]) {
      const s = buildSampleInsights({ days, genres, artists, playlists, usernames: ['ana', 'bea'] });
      expect(() => LibraryInsightsSchema.parse(s)).not.toThrow();
      expect(s.previous === null).toBe(days === 0);
    }
  });

  it('es determinista y usa los usuarios dados', () => {
    const a = buildSampleInsights({ days: 30, genres, artists, playlists, usernames: ['ana', 'bea'], now: new Date(2026, 0, 1) });
    const b = buildSampleInsights({ days: 30, genres, artists, playlists, usernames: ['ana', 'bea'], now: new Date(2026, 0, 1) });
    expect(a).toEqual(b);
    expect(a.users.map((u) => u.username).sort()).toEqual(['ana', 'bea']);
  });

  it('sin usuarios cae a oyentes anónimos', () => {
    const s = buildSampleInsights({ days: 30, genres, artists, playlists });
    expect(s.users[0]?.username).toMatch(/^Oyente \d$/);
  });
});
