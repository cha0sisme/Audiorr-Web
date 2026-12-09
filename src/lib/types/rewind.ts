import { z } from 'zod';

/**
 * Audiorr Rewind — manifiesto declarativo de `GET /api/stats/wrapped`.
 *
 * Mirrors RewindManifest.kt (Android) y el contrato compartido
 * `design/audiorr-wrapped/contract.schema.json`. El backend manda datos +
 * tokens de tema + lista ORDENADA de slides; el cliente tiene un catálogo
 * CERRADO de plantillas por `type`.
 *
 * Tolerancia hacia delante: un slide con `type` desconocido, o cuyo `data` no
 * valida, se SALTA en vez de tumbar el manifiesto entero (`parseRewindManifest`).
 */

/** Hex `#RRGGBB` / `#RRGGBBAA`. Se valida porque acaba en un inline style. */
const HexSchema = z.string().regex(/^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/);

export const RewindColorsSchema = z.object({
  bgBase: HexSchema,
  bgElevated: HexSchema.optional(),
  onBg: HexSchema,
  onBgMuted: HexSchema.optional(),
  accent: HexSchema,
  accent2: HexSchema,
  accent3: HexSchema.optional()
});
export type RewindColors = z.infer<typeof RewindColorsSchema>;

export const RewindThemeSchema = z.object({
  colors: RewindColorsSchema,
  grainOpacity: z.number().min(0).max(1).default(0.06)
});

export const LocalizedCopySchema = z.object({ es: z.string(), en: z.string() });
export type LocalizedCopy = z.infer<typeof LocalizedCopySchema>;

export const ImageRefSchema = z.object({
  albumId: z.string().optional(),
  artistId: z.string().optional(),
  songId: z.string().optional()
});
export type ImageRef = z.infer<typeof ImageRefSchema>;

/** Roles de acento del contrato. 'artwork' cae a `accent` (igual que Android). */
export type RewindAccentRole = 'accent' | 'accent2' | 'accent3' | 'artwork';

const base = {
  accentRole: z.string().default('accent'),
  dwellMs: z.number().int().min(0),
  copy: z.record(z.string(), LocalizedCopySchema).default({})
};

export const IntroSlideSchema = z.object({
  ...base,
  type: z.literal('intro'),
  data: z.object({ userName: z.string().default(''), year: z.number().int() })
});

export const BigNumberSlideSchema = z.object({
  ...base,
  type: z.literal('bigNumber'),
  data: z.object({
    value: z.number(),
    unit: z.string().default('minutes'),
    rollFrom: z.number().default(0)
  })
});

export const TopArtistSlideSchema = z.object({
  ...base,
  type: z.literal('topArtist'),
  data: z.object({
    name: z.string(),
    plays: z.number(),
    minutesListened: z.number().optional(),
    distinctSongs: z.number().optional(),
    image: ImageRefSchema.optional()
  })
});

export const RankItemSchema = z.object({
  rank: z.number().int(),
  primary: z.string(),
  secondary: z.string().optional(),
  metric: z.string(),
  image: ImageRefSchema.optional()
});
export type RankItem = z.infer<typeof RankItemSchema>;

export const RankedListSlideSchema = z.object({
  ...base,
  type: z.literal('rankedList'),
  data: z.object({
    variant: z.enum(['circle', 'square']),
    items: z.array(RankItemSchema).min(1)
  })
});

export const TopTrackSlideSchema = z.object({
  ...base,
  type: z.literal('topTrack'),
  data: z.object({
    title: z.string(),
    artist: z.string(),
    plays: z.number(),
    image: ImageRefSchema.optional()
  })
});

export const SummaryCardSlideSchema = z.object({
  ...base,
  type: z.literal('summaryCard'),
  data: z.object({
    userName: z.string(),
    year: z.number().int(),
    topArtistName: z.string().optional(),
    topTrackTitle: z.string().optional(),
    totalMinutes: z.number().optional(),
    topGenre: z.string().optional(),
    distinctArtists: z.number().optional(),
    distinctSongs: z.number().optional(),
    distinctAlbums: z.number().optional()
  })
});

export const OutroSlideSchema = z.object({
  ...base,
  type: z.literal('outro'),
  data: z.object({
    year: z.number().int(),
    hasPlaylist: z.boolean().default(false),
    playlistId: z.string().optional()
  })
});

// ── Slides narrativos (aditivos sobre v1, los clientes viejos los saltan) ──

export const GenreItemSchema = z.object({
  name: z.string(),
  share: z.number(),
  minutes: z.number().optional()
});
export type GenreItem = z.infer<typeof GenreItemSchema>;

export const TopGenresSlideSchema = z.object({
  ...base,
  type: z.literal('topGenres'),
  data: z.object({ items: z.array(GenreItemSchema).min(1) })
});

export const PersonalitySlideSchema = z.object({
  ...base,
  type: z.literal('personality'),
  data: z.object({
    auraFrom: HexSchema,
    auraTo: HexSchema,
    avgBpm: z.number().optional(),
    avgEnergy: z.number().optional()
  })
});

export const EvolutionPhaseSchema = z.object({
  period: z.string(),
  label: z.string(),
  artist: z.string().optional(),
  accentRole: z.string().default('accent')
});
export type EvolutionPhase = z.infer<typeof EvolutionPhaseSchema>;

export const EvolutionSlideSchema = z.object({
  ...base,
  type: z.literal('evolution'),
  data: z.object({ phases: z.array(EvolutionPhaseSchema).min(1) })
});

export const RewindSlideSchema = z.discriminatedUnion('type', [
  IntroSlideSchema,
  BigNumberSlideSchema,
  TopArtistSlideSchema,
  RankedListSlideSchema,
  TopTrackSlideSchema,
  SummaryCardSlideSchema,
  OutroSlideSchema,
  TopGenresSlideSchema,
  PersonalitySlideSchema,
  EvolutionSlideSchema
]);
export type RewindSlide = z.infer<typeof RewindSlideSchema>;
export type RewindSlideOf<T extends RewindSlide['type']> = Extract<RewindSlide, { type: T }>;

/** Envoltorio: los slides llegan como `unknown[]` y se validan uno a uno. */
const RawManifestSchema = z.object({
  version: z.number().int(),
  year: z.number().int(),
  generatedAt: z.string().optional(),
  isPreview: z.boolean().default(false),
  theme: RewindThemeSchema,
  slides: z.array(z.unknown())
});

export type RewindManifest = Omit<z.infer<typeof RawManifestSchema>, 'slides'> & {
  slides: RewindSlide[];
};

/** Schema para `backendService.get`: valida el envoltorio y filtra slides. */
export const RewindManifestSchema = RawManifestSchema.transform(
  (raw): RewindManifest => ({
    ...raw,
    slides: raw.slides.flatMap((s) => {
      const parsed = RewindSlideSchema.safeParse(s);
      if (parsed.success) return [parsed.data];
      // Se salta sin romper, pero que quede rastro: un type nuevo del backend
      // o un data que cambió de forma se ve aquí y no como "falta un slide".
      const type = (s as { type?: unknown } | null)?.type;
      console.warn('[Rewind] slide descartado', type, parsed.error.issues);
      return [];
    })
  })
);
