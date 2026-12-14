/**
 * Datos de EJEMPLO para la sección Biblioteca mientras el backend no expone
 * `/api/admin/library-insights`. Se construyen sobre géneros y artistas
 * reales de la biblioteca y los usuarios reales del servidor (para que el
 * prototipo se lea con nombres y caras reconocibles), pero TODAS las cifras
 * de escuchas son sintéticas. La UI marca cada panel que las usa.
 *
 * Determinista (PRNG con semilla) para que el prototipo no baile entre
 * recargas.
 */
import type { NavidromeArtist, NavidromeGenre } from '$types/navidrome';
import type { LibraryInsights } from '$types/library-insights';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildSampleInsights(input: {
  days: number;
  genres: readonly NavidromeGenre[];
  artists: readonly NavidromeArtist[];
  playlists: readonly { id: string; name: string }[];
  /** Usuarios reales; sin ellos, oyentes anónimos «Oyente N». */
  usernames?: readonly string[];
  now?: Date;
}): LibraryInsights {
  const LISTENERS =
    input.usernames && input.usernames.length > 0
      ? input.usernames.slice(0, 6)
      : ['Oyente 1', 'Oyente 2', 'Oyente 3', 'Oyente 4', 'Oyente 5'];
  const rnd = mulberry32(20261214 + input.days);
  const scale = input.days === 0 ? 12 : Math.max(input.days, 7) / 30;
  const now = input.now ?? new Date();

  // Escuchas por oyente: una distribución larga (uno escucha mucho más).
  const userWeights = [1, 0.62, 0.41, 0.23, 0.09, 0.05];
  const basePlays = 2400 * scale;
  const users = LISTENERS.map((username, i) => {
    const plays = Math.round(basePlays * (userWeights[i] ?? 0.05) * (0.85 + rnd() * 0.3));
    return { username, plays };
  });
  const totalPlays = users.reduce((s, u) => s + u.plays, 0);

  // Géneros: los de más canciones pesan más, con ruido para que «% escuchas»
  // y «% biblioteca» no coincidan (es lo interesante del panel).
  const libGenres = [...input.genres]
    .filter((g) => (g.songCount ?? 0) > 0 && g.value.trim())
    .sort((a, b) => (b.songCount ?? 0) - (a.songCount ?? 0))
    .slice(0, 12);
  const gw = libGenres.map((g, i) => (g.songCount ?? 1) ** 0.8 * (0.4 + rnd() * 1.4) * (i < 3 ? 1.3 : 1));
  const gwSum = gw.reduce((s, w) => s + w, 0) || 1;
  const genres = libGenres
    .map((g, i) => ({
      genre: g.value.trim(),
      plays: Math.round((totalPlays * (gw[i] ?? 0)) / gwSum),
      listeners: 1 + Math.floor(rnd() * LISTENERS.length)
    }))
    .sort((a, b) => b.plays - a.plays);

  // Artistas: los de más álbumes como candidatos, escuchas en ley de potencia.
  const candidates = [...input.artists]
    .sort((a, b) => (b.albumCount ?? 0) - (a.albumCount ?? 0))
    .slice(0, 40);
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j]!, candidates[i]!];
  }
  const splitByListener = (plays: number) => {
    const shares = LISTENERS.map(() => rnd() ** 2);
    const sSum = shares.reduce((s, x) => s + x, 0) || 1;
    return LISTENERS.map((username, k) => ({
      username,
      plays: Math.round((plays * (shares[k] ?? 0)) / sSum)
    }))
      .filter((l) => l.plays > 0)
      .sort((x, y) => y.plays - x.plays)
      .slice(0, 5);
  };
  const artists = candidates.slice(0, 15).map((a, i) => {
    const plays = Math.round((totalPlays * 0.09) / (i + 1) ** 0.75);
    const topListeners = splitByListener(plays);
    return { id: a.id, name: a.name, plays, listeners: topListeners.length, topListeners };
  });

  const playlists = input.playlists.slice(0, 10).map((p, i) => {
    const plays = Math.round((totalPlays * 0.06) / (i + 1) ** 0.6 * (0.8 + rnd() * 0.4));
    const topListeners = splitByListener(plays);
    return { id: p.id, name: p.name, plays, listeners: topListeners.length, topListeners };
  });
  playlists.sort((a, b) => b.plays - a.plays);

  // Hábitos: picos de tarde-noche entre semana y mediodía el fin de semana.
  const heatmap = Array.from({ length: 7 }, (_, day) =>
    Array.from({ length: 24 }, (_, h) => {
      const weekend = day >= 5;
      const evening = Math.exp(-((h - (weekend ? 13 : 21)) ** 2) / 18);
      const commute = weekend ? 0 : 0.55 * Math.exp(-((h - 8.5) ** 2) / 2);
      const night = h < 6 ? 0.04 : 0;
      return Math.round((evening + commute + night) * 60 * scale * (0.7 + rnd() * 0.6));
    })
  );

  const avgTrackHours = 3.6 / 60;
  const lastPlayed = (i: number) =>
    new Date(now.getTime() - (i * 9 + rnd() * 8) * 3600_000).toISOString();

  return {
    range: {
      days: input.days,
      from: input.days === 0 ? null : new Date(now.getTime() - input.days * 86400_000).toISOString(),
      to: now.toISOString()
    },
    totals: {
      plays: totalPlays,
      listeners: LISTENERS.length,
      hours: totalPlays * avgTrackHours,
      uniqueSongs: Math.round(totalPlays * 0.38),
      uniqueArtists: Math.round(Math.min(input.artists.length, totalPlays * 0.05))
    },
    previous:
      input.days === 0
        ? null
        : {
            plays: Math.round(totalPlays * (0.8 + rnd() * 0.35)),
            listeners: LISTENERS.length - (rnd() > 0.6 ? 1 : 0),
            hours: totalPlays * avgTrackHours * (0.8 + rnd() * 0.35)
          },
    users: users
      .map((u, i) => ({
        username: u.username,
        plays: u.plays,
        hours: u.plays * avgTrackHours,
        topGenre: genres[i % Math.max(genres.length, 1)]?.genre ?? null,
        topArtist: artists[(i * 3) % Math.max(artists.length, 1)]?.name ?? null,
        lastPlayedAt: lastPlayed(i)
      }))
      .sort((a, b) => b.plays - a.plays),
    genres,
    artists,
    playlists,
    heatmap,
    everPlayed: {
      songs: Math.round(totalPlays * 0.9),
      albums: Math.round(Math.min(input.artists.length * 1.6, totalPlays * 0.2)),
      artists: Math.round(Math.min(input.artists.length * 0.7, totalPlays * 0.08))
    }
  };
}
