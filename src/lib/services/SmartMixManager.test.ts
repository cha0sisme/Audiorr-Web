import { expect, it, vi } from 'vitest';

import type { AnalysisResult } from '$types/analysis';
import type { NavidromeSong } from '$types/navidrome';
import { camelot } from './analysis-helpers';

const analysis = vi.hoisted(() => ({ map: {} as Record<string, unknown> }));
vi.mock('$app/environment', () => ({ browser: true }));
vi.mock('./NavidromeService', () => ({ getStreamUrl: () => '' }));
vi.mock('./AnalysisService', () => ({ getBulkAnalysisStatus: async () => analysis.map, analyzeSong: vi.fn() }));

import { smartMixManager } from './SmartMixManager.svelte';

it('usa el tono del backend, que distingue menor de mayor, y si falta traduce la tónica', () => {
  expect(camelot({ key: 'A', camelotKey: '8A' } as AnalysisResult)).toBe('8A');
  expect(camelot({ key: 'A', camelotKey: null } as AnalysisResult)).toBe('11B');
  expect(camelot({} as AnalysisResult)).toBeUndefined();
});

it('tras una en do mayor va antes su relativa menor (la menor) que re mayor', async () => {
  const song = (id: string) => ({ id, title: id, artist: id, duration: 200 }) as NavidromeSong;
  const base = { bpm: 100, energy: 0.6, danceability: 0.5 };
  analysis.map = {
    abre: { ...base, energy: 0.4, key: 'C', camelotKey: '8B' },
    re: { ...base, key: 'D', camelotKey: '10B' },
    la: { ...base, key: 'A', camelotKey: '8A' },
    cierra: { ...base, energy: 0.3, key: 'C', camelotKey: '8B' }
  };
  smartMixManager.generate('p', ['abre', 're', 'la', 'cierra'].map(song));
  await vi.waitFor(() => expect(smartMixManager.status).toBe('ready'));
  const order = smartMixManager.generatedMix.map((s) => s.id);
  expect(order[1]).toBe('la');
  expect(order).toHaveLength(4);
});

const order = async (id: string, songs: NavidromeSong[], map: Record<string, unknown>) => {
  analysis.map = map;
  smartMixManager.generate(id, songs);
  await vi.waitFor(() => expect(smartMixManager.status).toBe('ready'));
  const ids = smartMixManager.generatedMix.map((s) => s.id);
  expect([...ids].sort()).toEqual(songs.map((s) => s.id).sort());
  return ids;
};
const make = (id: string, over: Partial<NavidromeSong> = {}) =>
  ({ id, title: id, artist: id, duration: 200, ...over }) as NavidromeSong;
const sound = { bpm: 100, bpmConfidence: 0.9, energy: 0.5, camelotKey: '8B' };
const genres = (...names: string[]) => ({ genres: names.map((name) => ({ name })) });

it('compartir género pesa más que un choque de tonos', async () => {
  const ids = await order(
    'genero',
    [
      make('abre', genres('Reggaeton')),
      make('rock', genres('Rock')),
      make('perreo', genres('Reggaeton')),
      make('cierra', genres('Rock'))
    ],
    {
      abre: { ...sound, energy: 0.44 },
      rock: sound,
      perreo: { ...sound, camelotKey: '2B' },
      cierra: { ...sound, energy: 0.3 }
    }
  );
  expect(ids).toEqual(['abre', 'perreo', 'rock', 'cierra']);
});

it('con poca confianza en el ritmo usa la segunda medida', async () => {
  const ids = await order('ritmo', ['abre', 'rapida', 'callaita', 'cierra'].map((id) => make(id)), {
    abre: { ...sound, bpm: 90, energy: 0.44 },
    rapida: { ...sound, bpm: 118 },
    callaita: { ...sound, bpm: 117.5, bpmConfidence: 0.17, bpmEssentia: 88.5 },
    cierra: { ...sound, bpm: 75, energy: 0.3 }
  });
  expect(ids.indexOf('callaita')).toBe(1);
});

it('separa las versiones de un mismo tema, pero no dos canciones que solo comparten título', async () => {
  const songs = Array.from({ length: 24 }, (_, i) => make(`s${i}`, genres('Rock')));
  songs.push(
    make('v1', { title: 'Dumbai', artist: 'Dúo', ...genres('Pop') }),
    make('v2', { title: 'DUMBAI - Live at Tiny Desk', artist: 'dúo', ...genres('Pop') }),
    make('otra', { title: 'Dumbai', artist: 'Alguien', ...genres('Pop') })
  );
  const ids = await order('versiones', songs, Object.fromEntries(songs.map((s) => [s.id, sound])));
  const at = (id: string) => ids.indexOf(id);
  expect(Math.abs(at('v1') - at('v2'))).toBeGreaterThan(10);
  expect(Math.min(Math.abs(at('otra') - at('v1')), Math.abs(at('otra') - at('v2')))).toBe(1);
});
