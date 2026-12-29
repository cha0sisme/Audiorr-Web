import { z } from 'zod';

/**
 * Contratos de `/api/admin/curation` y del bot de captura
 * (`/api/admin/bots`, id `trends`). Alimentan Housekeeping › Curaduría ›
 * Música: Recomendaciones, Selección y Tendencias.
 */

export const CurationDecisionSchema = z.enum(['pending', 'dismissed', 'owned']);
export type CurationDecision = z.infer<typeof CurationDecisionSchema>;

/** Presencia en la biblioteca. `approved` = ya entra en las playlists. */
const LibraryMatchSchema = z.object({ songId: z.string(), approved: z.boolean() }).nullable();

const LinksSchema = z.object({ deezer: z.string().nullable(), apple: z.string().nullable() });

// ── GET /trends ────────────────────────────────────────────────────────────
export const TrendLabelSchema = z.enum([
  'rising',
  'arrived_home',
  'new_entry',
  'recent',
  'editor_pick',
  'watching'
]);
export type TrendLabel = z.infer<typeof TrendLabelSchema>;

export const TrendSourceSchema = z.object({
  id: z.string(),
  label: z.string(),
  /** `stale` = el editor ha abandonado la lista: no se arregla esperando. */
  status: z.enum(['ok', 'partial', 'failed', 'stale', 'never']),
  failingDays: z.number(),
  error: z.string().nullable()
});
export type TrendSource = z.infer<typeof TrendSourceSchema>;

export const TrendStatusSchema = z.object({
  today: z.string(),
  daysCaptured: z.number(),
  daysNeeded: z.number(),
  /** Mientras sea true no puede haber ninguna canción «En ascenso». */
  warmingUp: z.boolean(),
  lastCapture: z.string().nullable(),
  sources: z.array(TrendSourceSchema)
});
export type TrendStatus = z.infer<typeof TrendStatusSchema>;

export const TrendPositionSchema = z.object({
  source: z.string(),
  label: z.string(),
  country: z.string().nullable(),
  position: z.number(),
  previous: z.number().nullable()
});
export type TrendPosition = z.infer<typeof TrendPositionSchema>;

export const TrendItemSchema = z.object({
  id: z.number(),
  title: z.string(),
  artist: z.string(),
  cover: z.string().nullable(),
  releaseDate: z.string(),
  ageDays: z.number(),
  label: TrendLabelSchema,
  reason: z.string(),
  positions: z.array(TrendPositionSchema),
  editorials: z.array(z.string()),
  genres: z.array(z.string()),
  /** Los días sin captura no aparecen: no es una serie diaria completa. */
  history: z.array(z.object({ day: z.string(), strength: z.number() })),
  /** Rank de Deezer (0 a ~1.000.000); null = sin dato, no cero. */
  popularity: z.number().nullable(),
  popularityGain: z.number().nullable(),
  fromYourArtists: z.boolean(),
  library: LibraryMatchSchema,
  decision: CurationDecisionSchema.nullable(),
  links: LinksSchema
});
export type TrendItem = z.infer<typeof TrendItemSchema>;

export const TrendsResponseSchema = z.object({
  status: TrendStatusSchema,
  genres: z.array(z.object({ id: z.string(), label: z.string() })),
  items: z.array(TrendItemSchema)
});
export type TrendsResponse = z.infer<typeof TrendsResponseSchema>;

// ── GET /recommendations ───────────────────────────────────────────────────
export const RecommendationSchema = z.object({
  key: z.string(),
  title: z.string(),
  artist: z.string(),
  cover: z.string().nullable(),
  popularity: z.number().nullable(),
  /** Con valor: clásico de ese género. null: éxito de un artista tuyo. */
  genre: z.string().nullable(),
  reason: z.string(),
  decision: CurationDecisionSchema.nullable(),
  links: LinksSchema
});
export type Recommendation = z.infer<typeof RecommendationSchema>;

export const RecommendationsResponseSchema = z.object({
  /** Lunes de la semana en curso (YYYY-MM-DD): entonces cambian las ignoradas. */
  week: z.string(),
  items: z.array(RecommendationSchema)
});
export type RecommendationsResponse = z.infer<typeof RecommendationsResponseSchema>;

// ── GET /pending ───────────────────────────────────────────────────────────
export const PendingItemSchema = z.object({
  key: z.string(),
  title: z.string(),
  artist: z.string(),
  since: z.string(),
  /** Relleno = la canción ya ha entrado en la biblioteca. */
  library: LibraryMatchSchema
});
export type PendingItem = z.infer<typeof PendingItemSchema>;
export const PendingResponseSchema = z.object({ items: z.array(PendingItemSchema) });
export type PendingResponse = z.infer<typeof PendingResponseSchema>;

// ── GET /selection ─────────────────────────────────────────────────────────
export const SelectionTabSchema = z.enum(['new', 'pending']);
export type SelectionTab = z.infer<typeof SelectionTabSchema>;

export const SelectionTrackSchema = z.object({
  songId: z.string(),
  title: z.string(),
  artist: z.string(),
  track: z.number().nullable(),
  duration: z.number(),
  playCount: z.number(),
  /** 0-100 relativa al disco (la más popular = 100); null = sin dato. */
  popularity: z.number().nullable(),
  suggested: z.boolean()
});
export type SelectionTrack = z.infer<typeof SelectionTrackSchema>;

export const SelectionAlbumSchema = z.object({
  albumId: z.string(),
  album: z.string(),
  artist: z.string(),
  year: z.number().nullish(),
  addedAt: z.string(),
  /** `none` = Deezer no conoce el disco: no hay propuesta. */
  basis: z.enum(['isrc', 'search', 'none']),
  tracks: z.array(SelectionTrackSchema)
});
export type SelectionAlbum = z.infer<typeof SelectionAlbumSchema>;

export const SelectionPageSchema = z.object({
  defaultPlayCount: z.number(),
  totals: z.object({ new: z.number(), pending: z.number() }),
  items: z.array(SelectionAlbumSchema)
});
export type SelectionPage = z.infer<typeof SelectionPageSchema>;

export const ApprovalResultSchema = z.object({
  songId: z.string(),
  title: z.string(),
  status: z.enum(['approved', 'already', 'failed']),
  before: z.number().nullable(),
  after: z.number().nullable(),
  error: z.string().optional()
});
export type ApprovalResult = z.infer<typeof ApprovalResultSchema>;

/** HTTP 200 no significa éxito: cada canción trae su propio `status`. */
export const ApprovalResponseSchema = z.object({
  batchId: z.string(),
  results: z.array(ApprovalResultSchema)
});
export type ApprovalResponse = z.infer<typeof ApprovalResponseSchema>;

export const UndoResponseSchema = z.object({
  restored: z.number(),
  unchanged: z.number(),
  failed: z.number()
});
export type UndoResponse = z.infer<typeof UndoResponseSchema>;

export const HistoryBatchSchema = z.object({
  batchId: z.string(),
  at: z.string(),
  by: z.string(),
  canUndo: z.boolean(),
  songs: z.array(
    z.object({
      songId: z.string(),
      title: z.string(),
      artist: z.string(),
      before: z.number(),
      after: z.number(),
      status: z.string()
    })
  )
});
export type HistoryBatch = z.infer<typeof HistoryBatchSchema>;
export const HistoryResponseSchema = z.object({ items: z.array(HistoryBatchSchema) });
export type HistoryResponse = z.infer<typeof HistoryResponseSchema>;

export const OkSchema = z.object({ ok: z.boolean() });

// ── Bot de captura ─────────────────────────────────────────────────────────
export const BotStatusSchema = z.object({
  id: z.string(),
  state: z.enum(['idle', 'running', 'paused', 'degraded']),
  config: z.object({
    enabled: z.boolean(),
    activeWindow: z.object({ start: z.string(), end: z.string(), tz: z.string() }).optional()
  }),
  lastRun: z
    .object({
      startedAt: z.string().nullable(),
      finishedAt: z.string().nullable(),
      errors: z.number()
    })
    .nullable()
});
export type BotStatus = z.infer<typeof BotStatusSchema>;

export const BotsResponseSchema = z.object({
  /** Interruptor maestro: con él activo no corre ningún bot. */
  killAll: z.boolean(),
  bots: z.array(BotStatusSchema)
});

// ── GET /playlists ─────────────────────────────────────────────────────────
export const PlaylistIdeaSchema = z.object({
  /** Lleva «:» («era:pop:2010»). */
  key: z.string(),
  kind: z.enum(['scene', 'around', 'era', 'bsides']),
  status: z.enum(['suggested', 'active', 'dismissed']),
  name: z.string(),
  reason: z.string(),
  stats: z.object({
    songs: z.number(),
    artists: z.number(),
    /** Canciones que no están en ninguna playlist suya; null = no se sabe. */
    hidden: z.number().nullable(),
    topArtists: z.array(z.string())
  }),
  /** Tope de canciones de cada tanda. */
  size: z.number(),
  navidromeId: z.string().nullable(),
  proposedAt: z.string(),
  refreshedDay: z.string().nullable(),
  /** Texto para mostrar tal cual. */
  lastError: z.string().nullable()
});
export type PlaylistIdea = z.infer<typeof PlaylistIdeaSchema>;

export const PlaylistIdeasSchema = z.object({
  /** Buscando propuestas ahora mismo. */
  proposing: z.boolean(),
  /** Por qué falló la última búsqueda; texto para mostrar tal cual. */
  proposeError: z.string().nullish(),
  suggested: z.array(PlaylistIdeaSchema),
  active: z.array(PlaylistIdeaSchema),
  dismissed: z.array(PlaylistIdeaSchema)
});
export type PlaylistIdeas = z.infer<typeof PlaylistIdeasSchema>;

export const PlaylistIdeaPreviewSchema = PlaylistIdeaSchema.extend({
  tracks: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      artist: z.string(),
      album: z.string(),
      albumId: z.string(),
      year: z.number().nullable(),
      duration: z.number(),
      playCount: z.number()
    })
  )
});
export type PlaylistIdeaPreview = z.infer<typeof PlaylistIdeaPreviewSchema>;

// ── GET /albums ────────────────────────────────────────────────────────────
export const AlbumIdeaSchema = z.object({
  key: z.string(),
  title: z.string(),
  artist: z.string(),
  cover: z.string().nullable(),
  songs: z.number(),
  /** Canciones del disco que ya están en la biblioteca. */
  owned: z.number(),
  /** `related` = artista que aún no está en la biblioteca. */
  origin: z.enum(['artist', 'related']),
  genre: z.string().nullable(),
  reason: z.string(),
  /** Solo de las que faltan. Popularidad: rank de Deezer, 0 a ~1.000.000. */
  highlights: z.array(z.object({ title: z.string(), popularity: z.number() })),
  links: z.object({ deezer: z.string() }),
  /** El backend solo lista discos sin decidir: esto lo apunta la pantalla. */
  decision: CurationDecisionSchema.nullable().default(null)
});
export type AlbumIdea = z.infer<typeof AlbumIdeaSchema>;

export const AlbumIdeasSchema = z.object({
  week: z.string(),
  scanning: z.boolean(),
  scanError: z.string().nullable(),
  /** Discos sin decidir en total, también los que no se muestran. */
  available: z.number(),
  items: z.array(AlbumIdeaSchema)
});
export type AlbumIdeas = z.infer<typeof AlbumIdeasSchema>;

export const PendingAlbumSchema = z.object({
  key: z.string(),
  title: z.string(),
  artist: z.string(),
  cover: z.string().nullable(),
  since: z.string(),
  /** null = ya no se sabe cuántas tiene. */
  songs: z.number().nullable(),
  owned: z.number(),
  inLibrary: z.boolean()
});
export type PendingAlbum = z.infer<typeof PendingAlbumSchema>;
export const PendingAlbumsSchema = z.object({ items: z.array(PendingAlbumSchema) });
export type PendingAlbums = z.infer<typeof PendingAlbumsSchema>;

// ── GET /genres ────────────────────────────────────────────────────────────
export const GenreStatusSchema = z.enum(['suggested', 'applying', 'partial', 'applied', 'dismissed']);
export type GenreStatus = z.infer<typeof GenreStatusSchema>;

export const GenreSuggestionSchema = z.object({
  genre: z.string(),
  confidence: z.enum(['high', 'medium']),
  /** Texto para mostrar tal cual. */
  reason: z.string(),
  /** `now` entrarían ya; `later`, además, con más reproducciones. */
  playlists: z.array(z.object({ playlist: z.string(), now: z.number(), later: z.number() }))
});
export type GenreSuggestion = z.infer<typeof GenreSuggestionSchema>;

export const GenreIdeaSchema = z.object({
  albumId: z.string(),
  status: GenreStatusSchema,
  title: z.string(),
  artist: z.string(),
  songs: z.number(),
  isNew: z.boolean(),
  current: z.array(z.string()),
  suggestions: z.array(GenreSuggestionSchema)
});
export type GenreIdea = z.infer<typeof GenreIdeaSchema>;

export const GenrePageSchema = z.object({
  scanning: z.boolean(),
  progress: z.object({ done: z.number(), total: z.number() }).nullable(),
  scanError: z.string().nullable(),
  /** false: no se han podido leer las playlists; vacío no significa ninguna. */
  playlistsKnown: z.boolean(),
  totals: z.record(GenreStatusSchema, z.number()),
  items: z.array(GenreIdeaSchema)
});
export type GenrePage = z.infer<typeof GenrePageSchema>;

/** Responde antes de terminar: el disco pasa luego a `applied` o `partial`. */
export const GenreAcceptSchema = z.object({ batchId: z.string(), songs: z.number() });
export type GenreAccept = z.infer<typeof GenreAcceptSchema>;

export const GenreBatchSchema = z.object({
  batchId: z.string(),
  albumId: z.string(),
  by: z.string(),
  at: z.string(),
  /** De la primera canción: las demás pueden seguir sin deshacer. */
  undoneAt: z.string().nullable(),
  songs: z.array(
    z.object({
      songId: z.string(),
      title: z.string(),
      artist: z.string(),
      /** null = no se llegó a leer el archivo. */
      before: z.array(z.string()).nullable(),
      after: z.array(z.string()).nullable(),
      error: z.string().nullable()
    })
  )
});
export type GenreBatch = z.infer<typeof GenreBatchSchema>;
export const GenreHistorySchema = z.object({ items: z.array(GenreBatchSchema) });
export type GenreHistory = z.infer<typeof GenreHistorySchema>;

export const GenreUndoSchema = z.object({
  restored: z.number(),
  skipped: z.array(z.object({ title: z.string(), error: z.string() }))
});
export type GenreUndo = z.infer<typeof GenreUndoSchema>;
