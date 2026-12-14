/**
 * Composición de la biblioteca a partir de Navidrome (funciones puras).
 * Alimenta la sección Biblioteca del Housekeeping.
 */
import type { NavidromeAlbum, NavidromeArtist, NavidromeGenre } from '$types/navidrome';

export type GenreShare = { genre: string; songs: number; albums: number; share: number };
export type DecadeBucket = { decade: number; albums: number };

export type LibraryComposition = {
  totals: {
    songs: number;
    albums: number;
    artists: number;
    genres: number;
    hours: number;
  };
  /** Top géneros por nº de canciones; el resto plegado en «Otros». */
  genresBySongs: GenreShare[];
  /** Álbumes por década de lanzamiento (sin año → fuera). */
  decades: DecadeBucket[];
  albumsWithoutYear: number;
  albumsWithoutGenre: number;
  /** Álbumes indexados en los últimos 30 días. `created` es la fecha de
      indexado en Navidrome, no la de alta real: una serie mensual pintaría el
      primer import como un pico falso, así que solo se usa el reciente. */
  addedLast30: number;
};

export const OTHER_GENRES = 'Otros';

export function genreShares(genres: readonly NavidromeGenre[], top = 10): GenreShare[] {
  const rows = genres
    .map((g) => ({ genre: g.value.trim(), songs: g.songCount ?? 0, albums: g.albumCount ?? 0 }))
    .filter((g) => g.genre.length > 0 && g.songs > 0)
    .sort((a, b) => b.songs - a.songs || a.genre.localeCompare(b.genre, 'es'));
  const total = rows.reduce((s, g) => s + g.songs, 0);
  if (total === 0) return [];
  const head = rows.slice(0, top);
  const rest = rows.slice(top);
  const out: GenreShare[] = head.map((g) => ({ ...g, share: g.songs / total }));
  if (rest.length > 0) {
    const songs = rest.reduce((s, g) => s + g.songs, 0);
    const albums = rest.reduce((s, g) => s + g.albums, 0);
    out.push({ genre: OTHER_GENRES, songs, albums, share: songs / total });
  }
  return out;
}

export function decadeBuckets(albums: readonly NavidromeAlbum[]): {
  decades: DecadeBucket[];
  withoutYear: number;
} {
  const counts = new Map<number, number>();
  let withoutYear = 0;
  // Un tag basura (0, 9999) no debe estirar el eje: cuenta como sin año.
  const maxYear = new Date().getFullYear() + 1;
  for (const a of albums) {
    if (!a.year || a.year < 1900 || a.year > maxYear) {
      withoutYear++;
      continue;
    }
    const d = Math.floor(a.year / 10) * 10;
    counts.set(d, (counts.get(d) ?? 0) + 1);
  }
  if (counts.size === 0) return { decades: [], withoutYear };
  // Rango continuo (décadas vacías a 0) para que el eje no mienta.
  const keys = [...counts.keys()];
  const min = Math.min(...keys);
  const max = Math.max(...keys);
  const decades: DecadeBucket[] = [];
  for (let d = min; d <= max; d += 10) decades.push({ decade: d, albums: counts.get(d) ?? 0 });
  return { decades, withoutYear };
}

export function addedSince(albums: readonly NavidromeAlbum[], days: number, now: Date = new Date()): number {
  const cutoff = now.getTime() - days * 86_400_000;
  let n = 0;
  for (const a of albums) {
    if (!a.created) continue;
    const t = Date.parse(a.created);
    if (!Number.isNaN(t) && t >= cutoff && t <= now.getTime()) n++;
  }
  return n;
}

export function computeComposition(input: {
  albums: readonly NavidromeAlbum[];
  genres: readonly NavidromeGenre[];
  artists: readonly NavidromeArtist[];
  songCount?: number | undefined;
  now?: Date;
}): LibraryComposition {
  const { albums, genres, artists } = input;
  const seconds = albums.reduce((s, a) => s + (a.duration ?? 0), 0);
  const songsFromAlbums = albums.reduce((s, a) => s + (a.songCount ?? 0), 0);
  const { decades, withoutYear } = decadeBuckets(albums);
  return {
    totals: {
      songs: input.songCount ?? songsFromAlbums,
      albums: albums.length,
      artists: artists.length,
      genres: genres.filter((g) => g.value.trim().length > 0).length,
      hours: seconds / 3600
    },
    genresBySongs: genreShares(genres),
    decades,
    albumsWithoutYear: withoutYear,
    albumsWithoutGenre: albums.filter((a) => !a.genre || !a.genre.trim()).length,
    addedLast30: addedSince(albums, 30, input.now)
  };
}
