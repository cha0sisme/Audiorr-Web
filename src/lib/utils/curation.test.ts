import { describe, expect, it } from 'vitest';
import {
  bestPosition,
  botRunRefusal,
  clampPlayCount,
  groupTrends,
  loadError,
  moveGenreIdea,
  nextGenreOffset,
  nextSelectionOffset,
  orderTracks,
  playlistEffectText,
  readApproval,
  readGenreBatch,
  readGenreUndo,
  readUndo,
  renewalText,
  rotationText,
  selectionAlbums,
  shiftTotal,
  storeLinks,
  topUp,
  troubledSources,
  warmupDaysLeft
} from './curation';
import {
  AlbumIdeasSchema,
  ApprovalResponseSchema,
  GenrePageSchema,
  PendingResponseSchema,
  PlaylistIdeasSchema,
  RecommendationsResponseSchema,
  SelectionPageSchema,
  TrendsResponseSchema,
  type GenreStatus,
  type SelectionPage
} from '$types/curation';

const trendsExample = {
  status: {
    today: '2026-12-28',
    daysCaptured: 1,
    daysNeeded: 4,
    warmingUp: true,
    lastCapture: null,
    sources: [{ id: 'apple:es', label: 'Apple Music España', status: 'ok', failingDays: 0, error: null }]
  },
  genres: [{ id: 'rock', label: 'Rock' }],
  items: [
    {
      id: 7,
      title: 'Vuelve',
      artist: 'Anuel AA',
      cover: null,
      releaseDate: '2026-10-09',
      ageDays: 80,
      label: 'recent',
      reason: 'Salió hace 80 días; n.º 1 en Apple Music Argentina. De un artista de tu biblioteca',
      positions: [{ source: 'apple:ar', label: 'Apple Music Argentina', country: 'ar', position: 1, previous: null }],
      editorials: ['Hot New Rock'],
      genres: ['latin', 'hiphop'],
      history: [{ day: '2026-12-28', strength: 4.33 }],
      popularity: 632630,
      popularityGain: null,
      fromYourArtists: true,
      library: null,
      decision: null,
      links: { deezer: null, apple: null }
    }
  ]
};

const album = (id: string, popularity: (number | null)[] = [100]) => ({
  albumId: id,
  album: id,
  artist: 'Korn',
  year: 2002,
  addedAt: '2026-12-20T10:00:00Z',
  basis: 'isrc' as const,
  tracks: popularity.map((p, i) => ({
    songId: `${id}-${i}`,
    title: `T${i}`,
    artist: 'Korn',
    track: i + 1,
    duration: 271,
    playCount: 0,
    popularity: p,
    suggested: i === 0
  }))
});
const page = (ids: string[], pending: number): SelectionPage => ({
  defaultPlayCount: 35,
  totals: { new: 3, pending },
  items: ids.map((id) => album(id))
});

describe('contrato: ejemplos de respuesta', () => {
  it('acepta tendencias, recomendaciones, pendientes, selección y aprobación', () => {
    expect(TrendsResponseSchema.parse(trendsExample).items).toHaveLength(1);
    expect(
      RecommendationsResponseSchema.parse({
        week: '2026-12-28',
        items: [
          { key: 'k', title: 't', artist: 'a', cover: null, popularity: 9, genre: 'rock', reason: 'r', decision: null, links: { deezer: null, apple: null } }
        ]
      }).items
    ).toHaveLength(1);
    expect(
      PendingResponseSchema.parse({
        items: [{ key: 'k', title: 't', artist: 'a', since: '2026-12-28T10:00:00Z', library: { songId: 's', approved: false } }]
      }).items[0]?.library?.songId
    ).toBe('s');
    expect(SelectionPageSchema.parse(page(['a'], 198)).totals.pending).toBe(198);
    expect(
      ApprovalResponseSchema.parse({
        batchId: 'b',
        results: [{ songId: 's', title: 't', status: 'failed', before: null, after: null, error: 'x' }]
      }).results[0]?.error
    ).toBe('x');
  });
});

describe('tendencias', () => {
  const item = TrendsResponseSchema.parse(trendsExample).items[0]!;

  it('agrupa por etiqueta en orden y sin grupos vacíos', () => {
    const g = groupTrends([item, { ...item, id: 8, label: 'rising' }]);
    expect(g.map((x) => x.label)).toEqual(['rising', 'recent']);
  });

  it('elige el mejor puesto y calcula el movimiento solo si hay anterior', () => {
    const p = item.positions[0]!;
    expect(bestPosition(item)).toMatchObject({ position: 1, delta: null });
    expect(bestPosition({ positions: [{ ...p, position: 9 }, { ...p, position: 4, previous: 10 }] })).toMatchObject({ position: 4, delta: 6 });
    expect(bestPosition({ positions: [] })).toBeNull();
  });

  it('avisa solo de fuentes con dos días o más de fallos', () => {
    const s = { id: 'x', label: 'X', error: null };
    const r = troubledSources([
      { ...s, status: 'failed', failingDays: 1 },
      { ...s, status: 'failed', failingDays: 2 },
      { ...s, status: 'stale', failingDays: 5 }
    ]);
    expect(r.failing).toHaveLength(1);
    expect(r.stale).toHaveLength(1);
  });

  it('cuenta los días de calentamiento', () => {
    expect(warmupDaysLeft({ daysCaptured: 1, daysNeeded: 4 })).toBe(3);
    expect(warmupDaysLeft({ daysCaptured: 6, daysNeeded: 4 })).toBe(0);
  });

  it('explica por qué no arranca el bot', () => {
    expect(botRunRefusal('outside_window', '08:00')).toContain('08:00');
    expect(botRunRefusal('otra_cosa')).toContain('no ha podido');
    expect(botRunRefusal('other_bot_running:explicit')).toContain('de uno en uno');
  });
});

describe('selección', () => {
  it('ordena por popularidad, sin dato al final; sin propuesta, orden del disco', () => {
    const a = album('a', [20, null, 100]);
    expect(orderTracks(a).map((t) => t.popularity)).toEqual([100, 20, null]);
    expect(orderTracks({ ...a, basis: 'none' }).map((t) => t.popularity)).toEqual([20, null, 100]);
  });

  it('el desplazamiento descuenta los discos ya resueltos', () => {
    const pages = [page(['a', 'b', 'c'], 10)];
    expect(nextSelectionOffset(pages, 'pending', new Set())).toBe(3);
    expect(nextSelectionOffset(pages, 'pending', new Set(['b', 'ajeno']))).toBe(2);
    expect(nextSelectionOffset([page(['a'], 1)], 'pending', new Set())).toBeUndefined();
    expect(nextSelectionOffset([], 'pending', new Set())).toBeUndefined();
  });

  it('no repite un disco que llega en dos páginas', () => {
    const data = { pages: [page(['a', 'b'], 5), page(['b', 'c'], 5)], pageParams: [0, 2] };
    expect(selectionAlbums(data).map((a) => a.albumId)).toEqual(['a', 'b', 'c']);
    expect(nextSelectionOffset(data.pages, 'pending', new Set())).toBe(3);
  });

  it('ajusta el contador de una sola pestaña y nunca baja de cero', () => {
    const data = { pages: [page(['a'], 1)], pageParams: [0] };
    expect(shiftTotal(data, 'pending', -5).pages[0]?.totals).toEqual({ new: 3, pending: 0 });
  });

  it('lee aprobaciones completas, parciales, fallidas y ya hechas', () => {
    const r = (status: 'approved' | 'already' | 'failed') => ({
      songId: status, title: 't', status, before: 0, after: null, ...(status === 'failed' ? { error: 'motivo' } : {})
    });
    expect(readApproval([r('approved')])).toMatchObject({ done: 1, written: true, title: '1 canción aprobada' });
    expect(readApproval([r('approved'), r('already'), r('failed')])).toMatchObject({ done: 2, title: '2 aprobadas, 1 con error', firstError: 'motivo' });
    expect(readApproval([r('failed')])).toMatchObject({ done: 0, written: false });
    expect(readApproval([r('already')])).toMatchObject({ done: 1, written: false });
  });

  it('distingue deshecho, a medias y sin nada que restar', () => {
    expect(readUndo({ restored: 3, unchanged: 0, failed: 0 })).toMatchObject({ ok: true, title: 'Aprobación deshecha' });
    expect(readUndo({ restored: 0, unchanged: 1, failed: 0 }).ok).toBe(true);
    expect(readUndo({ restored: 1, unchanged: 0, failed: 1 }).ok).toBe(false);
  });

  it('acota las reproducciones al rango del backend', () => {
    expect(clampPlayCount('3', 35)).toBe(6);
    expect(clampPlayCount('500', 35)).toBe(100);
    expect(clampPlayCount('', 35)).toBe(35);
  });
});

describe('textos y enlaces', () => {
  it('busca sin el «feat.» y con los caracteres escapados', () => {
    const [bandcamp, qobuz] = storeLinks('Más & más (feat. Otro)', 'AC/DC');
    expect(bandcamp?.url).toBe('https://bandcamp.com/search?q=AC%2FDC%20M%C3%A1s%20%26%20m%C3%A1s&item_type=t');
    expect(qobuz?.url).not.toContain('Otro');
    expect(storeLinks('OK Computer', 'Radiohead', 'album').map((s) => s.url)).toEqual([
      'https://bandcamp.com/search?q=Radiohead%20OK%20Computer&item_type=a',
      'https://www.qobuz.com/es-es/search/albums/Radiohead%20OK%20Computer'
    ]);
  });

  it('distingue backend sin desplegar, Navidrome caído y el resto', () => {
    expect(loadError({ notDeployed: true, status: 404 }, 'x')).toContain('desplegado');
    expect(loadError({ status: 503 }, 'x')).toContain('Navidrome');
    expect(loadError(new Error('boom'), 'x')).toBe('x');
  });
});

describe('recomendaciones', () => {
  it('lo nuevo entra al final sin mover ni quitar lo decidido', () => {
    const rec = (key: string, decision: 'dismissed' | null = null) => ({
      key, title: key, artist: 'x', cover: null, popularity: null, genre: null, reason: '', decision, links: { deezer: null, apple: null }
    });
    const list = (...items: ReturnType<typeof rec>[]) => ({ week: '2026-12-28', items });
    const after = topUp(list(rec('a'), rec('b', 'dismissed'), rec('c')), list(rec('d'), rec('a'), rec('c')));
    expect(after.items.map((i) => [i.key, i.decision])).toEqual([['a', null], ['b', 'dismissed'], ['c', null], ['d', null]]);
  });
});

it('discos: acepta el contrato y los da por no decididos', () => {
  const album = {
    key: 'x|y', title: 'Y', artist: 'X', cover: null, songs: 12, owned: 0, origin: 'related', genre: null,
    reason: 'Artista nuevo para ti', highlights: [{ title: 'Z', popularity: 900_000 }], links: { deezer: 'https://www.deezer.com/album/1' }
  };
  const parsed = AlbumIdeasSchema.parse({ week: '2026-12-28', scanning: false, scanError: null, available: 1, items: [album] });
  expect(parsed.items[0]?.decision).toBeNull();
});

describe('playlists sugeridas', () => {
  const idea = {
    key: 'era:pop:2010',
    kind: 'era' as const,
    status: 'suggested' as const,
    name: 'Pop 2010s',
    reason: 'Pop publicado entre 2010 y 2019.',
    stats: { songs: 154, artists: 20, hidden: null, topArtists: ['Rihanna'] },
    size: 50,
    navidromeId: null,
    proposedAt: '2026-12-28',
    refreshedDay: null,
    lastError: null
  };

  it('acepta el contrato, también sin saber cuántas están olvidadas', () => {
    expect(PlaylistIdeasSchema.parse({ proposing: false, suggested: [idea], active: [], dismissed: [] }).suggested).toHaveLength(1);
  });

  it('cuenta los días de renovación en hora de Madrid', () => {
    // 23:30 UTC del 27 ya es día 28 en Madrid.
    const now = new Date('2026-12-27T23:30:00Z');
    const text = (refreshedDay: string | null) => renewalText({ kind: 'era', refreshedDay }, now);
    expect(text('2026-12-28')).toBe('Renovada hoy');
    expect(text('2026-12-27')).toBe('Renovada ayer');
    expect(text('2026-12-20')).toBe('Renovada el 20 de diciembre');
    expect(text(null)).toBe('Aún sin renovar');
    expect(renewalText({ kind: 'bsides', refreshedDay: '2026-12-28' }, now)).toBe('Cambia cada lunes');
  });

  it('solo promete cambios si no caben todas', () => {
    expect(rotationText(idea, 50)).toBe('50 de 154 canciones. Cambian cada día.');
    expect(rotationText({ ...idea, kind: 'bsides' }, 50)).toContain('cada lunes');
    expect(rotationText({ ...idea, stats: { ...idea.stats, songs: 41 } }, 41)).toBe('41 canciones');
  });
});

describe('géneros sugeridos', () => {
  const idea = (albumId: string, status: GenreStatus = 'suggested') => ({
    albumId, status, title: albumId, artist: 'x', songs: 10, isNew: false, current: ['Hip-Hop'],
    suggestions: [{ genre: 'Boom Bap', confidence: 'high' as const, reason: '', playlists: [] }]
  });
  const page = (suggested: number, ...items: ReturnType<typeof idea>[]) =>
    GenrePageSchema.parse({
      scanning: false, progress: null, scanError: null, playlistsKnown: true,
      totals: { suggested, applying: 0, partial: 0, applied: 0, dismissed: 0 }, items
    });

  it('decidir un disco no lo mueve, y la página siguiente cuenta solo los que quedan', () => {
    const before = page(4, idea('a'), idea('b'), idea('c'));
    expect(nextGenreOffset([before])).toBe(3);
    const after = moveGenreIdea(before, 'b', 'suggested', 'dismissed');
    expect(after.items.map((i) => i.status)).toEqual(['suggested', 'dismissed', 'suggested']);
    expect(after.totals).toMatchObject({ suggested: 3, dismissed: 1 });
    expect(nextGenreOffset([after])).toBe(2);
    expect(nextGenreOffset([moveGenreIdea(page(2, idea('a'), idea('b')), 'a', 'suggested', 'applying')])).toBeUndefined();
  });

  it('las playlists son una posibilidad, en singular y en plural', () => {
    expect(playlistEffectText({ playlist: 'p', now: 3, later: 5 })).toBe('3 canciones ya y 5 más si suben de reproducciones');
    expect(playlistEffectText({ playlist: 'p', now: 0, later: 1 })).toBe('1 canción si sube de reproducciones');
    expect(playlistEffectText({ playlist: 'p', now: 1, later: 0 })).toBe('1 canción');
  });

  it('lee un cambio: qué se añadió, qué falló y si hay algo que deshacer', () => {
    const song = (before: string[] | null, after: string[] | null, error: string | null = null) => ({
      songId: '1', title: 't', artist: 'x', before, after, error
    });
    const batch = { batchId: '1', albumId: 'a', by: 'x', at: '', undoneAt: null };
    const read = readGenreBatch({ ...batch, songs: [song(['A'], ['A', 'B']), song(['A', 'B'], ['A', 'B']), song(null, null, 'sin permiso')] });
    expect(read).toMatchObject({ added: ['B'], changed: 1, canUndo: true });
    expect(read.failed).toHaveLength(1);
    expect(readGenreBatch({ ...batch, songs: [song(['B'], ['B'])] }).canUndo).toBe(false);
    expect(readGenreBatch({ ...batch, undoneAt: 'x', songs: [song(['A'], ['A', 'B'])] }).canUndo).toBe(false);
  });

  it('deshacer con canciones saltadas no es un éxito', () => {
    expect(readGenreUndo({ restored: 9, skipped: [{ title: 'T', error: 'ha cambiado' }] })).toMatchObject({ ok: false, title: 'Deshecho a medias' });
    expect(readGenreUndo({ restored: 10, skipped: [] }).ok).toBe(true);
  });
});
