import { z } from 'zod';

/** Contratos de `/api/admin/bots`. Alimentan Housekeeping › Bots. */

// ── GET / ──────────────────────────────────────────────────────────────────
export const BotConfigSchema = z.object({
  enabled: z.boolean(),
  activeWindow: z.object({ start: z.string(), end: z.string(), tz: z.string() }).optional(),
  maxPerRun: z.number()
});
export type BotConfig = z.infer<typeof BotConfigSchema>;

export const BotRunSchema = z.object({
  startedAt: z.string().nullable(),
  finishedAt: z.string().nullable(),
  processed: z.number(),
  computed: z.number(),
  skipped: z.number(),
  errors: z.number(),
  deferred: z.number().optional(),
  capReached: z.boolean(),
  /** Código, no texto: ver `botReason`. */
  stoppedReason: z.string().nullish()
});
export type BotRun = z.infer<typeof BotRunSchema>;

export const BotStatusSchema = z.object({
  id: z.string(),
  label: z.string(),
  state: z.enum(['idle', 'running', 'paused', 'degraded']),
  /** Por qué espera a mitad de tanda. Código, como `stoppedReason`. */
  waitingFor: z.string().nullish(),
  config: BotConfigSchema,
  lastRun: BotRunSchema.nullable(),
  /** `resting`: archivos cambiados hace poco; se esperan a propósito. */
  pending: z.object({ ready: z.number(), resting: z.number() }).nullish(),
  breaker: z.object({
    open: z.boolean(),
    openedUntil: z.string().nullable(),
    consecutiveFailures: z.number()
  })
});
export type BotStatus = z.infer<typeof BotStatusSchema>;

export const BotsResponseSchema = z.object({
  /** Freno general: con él puesto no trabaja ningún bot. */
  killAll: z.boolean(),
  bots: z.array(BotStatusSchema)
});
export type BotsResponse = z.infer<typeof BotsResponseSchema>;

export const BotOkSchema = z.object({ ok: z.boolean() });

// ── GET /log ───────────────────────────────────────────────────────────────
export const LogKindSchema = z.enum(['change', 'analysis', 'run']);
export type LogKind = z.infer<typeof LogKindSchema>;

export const LogFieldSchema = z.object({
  field: z.string(),
  label: z.string(),
  /** null = no se sabe lo que había; [] = la etiqueta no existía. */
  before: z.array(z.string()).nullable(),
  after: z.array(z.string()),
  /** Identificadores de MusicBrainz. */
  technical: z.boolean()
});
export type LogField = z.infer<typeof LogFieldSchema>;

export const LogEntrySchema = z.object({
  id: z.number(),
  at: z.string(),
  bot: z.string(),
  kind: LogKindSchema,
  song: z.object({ id: z.string(), title: z.string(), artist: z.string() }).nullable(),
  fields: z.array(LogFieldSchema),
  /** Texto para mostrar tal cual. */
  text: z.string(),
  ok: z.boolean(),
  canUndo: z.boolean(),
  undoneAt: z.string().nullable()
});
export type LogEntry = z.infer<typeof LogEntrySchema>;

export const LogPageSchema = z.object({
  /** La Music API no contesta y pueden faltar los últimos cambios. */
  stale: z.boolean(),
  total: z.number(),
  items: z.array(LogEntrySchema)
});
export type LogPage = z.infer<typeof LogPageSchema>;

// ── GET /artists/suggestions ───────────────────────────────────────────────
export const ArtistFixKindSchema = z.enum(['feat', 'split', 'name']);
export type ArtistFixKind = z.infer<typeof ArtistFixKindSchema>;

export const ArtistFixSchema = z.object({
  /** Lleva espacios, tildes y barras: siempre en el cuerpo, nunca en la URL. */
  id: z.string(),
  kind: ArtistFixKindSchema,
  before: z.array(z.string()),
  after: z.array(z.string()),
  songs: z.number(),
  reason: z.string(),
  /** Solo en `name`: MusicBrainz dice que es el mismo. */
  confirmed: z.boolean().nullable(),
  song: z.object({ id: z.string(), title: z.string(), album: z.string() }).nullable(),
  applying: z.boolean(),
  error: z.string().nullable()
});
export type ArtistFix = z.infer<typeof ArtistFixSchema>;

export const ArtistFixPageSchema = z.object({
  totals: z.object({ feat: z.number(), split: z.number(), name: z.number() }),
  total: z.number(),
  /** Aceptadas que siguen en cola. */
  applying: z.number(),
  items: z.array(ArtistFixSchema)
});
export type ArtistFixPage = z.infer<typeof ArtistFixPageSchema>;

/** Responde antes de escribir: hay que volver a pedir la lista. */
export const ArtistFixAcceptSchema = z.object({ status: z.literal('applying') });

// ── GET /artists/duos ──────────────────────────────────────────────────────
export const DuoSchema = z.object({ name: z.string(), members: z.array(z.string()) });
export type Duo = z.infer<typeof DuoSchema>;
export const DuosSchema = z.object({ items: z.array(DuoSchema) });
export type Duos = z.infer<typeof DuosSchema>;
