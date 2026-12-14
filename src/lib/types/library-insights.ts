import { z } from 'zod';

/**
 * Contrato propuesto de `GET /api/admin/library-insights?days=<n>` (admin).
 * Agrega las escuchas registradas por el backend (una fila por escucha con
 * usuario, canción, artista, género, duración, fecha y contexto). `days=0`
 * = todo el histórico.
 *
 * La composición de la biblioteca (totales, géneros por nº de canciones,
 * décadas, altas) NO va aquí: sale de Navidrome en el cliente.
 */

export const InsightsListenerSchema = z.object({
  username: z.string(),
  plays: z.number()
});

export const InsightsUserSchema = z.object({
  username: z.string(),
  plays: z.number(),
  /** Horas escuchadas (suma de duraciones de las escuchas). */
  hours: z.number(),
  topGenre: z.string().nullable(),
  topArtist: z.string().nullable(),
  lastPlayedAt: z.string().nullable()
});

export const InsightsGenreSchema = z.object({
  genre: z.string(),
  plays: z.number(),
  listeners: z.number()
});

export const InsightsArtistSchema = z.object({
  /** artistId de Navidrome si se pudo resolver; null si no. */
  id: z.string().nullable(),
  name: z.string(),
  plays: z.number(),
  listeners: z.number(),
  /** Quién lo escucha más, ordenado por escuchas (máx. 5). */
  topListeners: z.array(InsightsListenerSchema)
});

export const InsightsPlaylistSchema = z.object({
  id: z.string(),
  name: z.string(),
  plays: z.number(),
  listeners: z.number(),
  /** Quién la escucha más, ordenado por escuchas (máx. 5). */
  topListeners: z.array(InsightsListenerSchema)
});

export const LibraryInsightsSchema = z.object({
  range: z.object({
    days: z.number(),
    from: z.string().nullable(),
    to: z.string(),
    /** Primera escucha registrada. Si el periodo anterior empieza antes, la
        comparación con él no significa nada. */
    historyStart: z.string().nullable().optional()
  }),
  totals: z.object({
    plays: z.number(),
    listeners: z.number(),
    hours: z.number(),
    uniqueSongs: z.number(),
    uniqueArtists: z.number()
  }),
  /** Mismos totales en el periodo inmediatamente anterior de igual
      duración; null con `days=0`. */
  previous: z
    .object({ plays: z.number(), listeners: z.number(), hours: z.number() })
    .nullable(),
  users: z.array(InsightsUserSchema),
  /** Una canción con varios géneros suma en todos: la suma de `plays` puede
      superar `totals.plays`. */
  genres: z.array(InsightsGenreSchema),
  artists: z.array(InsightsArtistSchema),
  playlists: z.array(InsightsPlaylistSchema),
  /** Escuchas por día de la semana (0 = lunes) × hora (0-23), en
      Europe/Madrid. 7 filas de 24. */
  heatmap: z.array(z.array(z.number()).length(24)).length(7),
  /** Elementos distintos escuchados alguna vez (todo el histórico), para la
      cobertura del catálogo. */
  everPlayed: z.object({
    songs: z.number(),
    albums: z.number(),
    artists: z.number()
  })
});

export type LibraryInsights = z.infer<typeof LibraryInsightsSchema>;
export type InsightsUser = z.infer<typeof InsightsUserSchema>;
export type InsightsGenre = z.infer<typeof InsightsGenreSchema>;
export type InsightsArtist = z.infer<typeof InsightsArtistSchema>;
export type InsightsPlaylist = z.infer<typeof InsightsPlaylistSchema>;
