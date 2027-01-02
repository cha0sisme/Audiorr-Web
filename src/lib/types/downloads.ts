import { z } from 'zod';

/** Contratos de `/api/admin/downloads`. Alimentan Housekeeping › Descargas. */

export const WantedSchema = z.enum(['mp3', 'flac']);
export type Wanted = z.infer<typeof WantedSchema>;

export const DownloadKindSchema = z.enum(['album', 'song']);
export type DownloadKind = z.infer<typeof DownloadKindSchema>;

export const DownloadStatusSchema = z.enum(['queued', 'searching', 'downloading', 'done', 'owned', 'not_found', 'canceled']);
export type DownloadStatus = z.infer<typeof DownloadStatusSchema>;

export const DownloadSchema = z.object({
  id: z.number(),
  kind: DownloadKindSchema,
  artist: z.string(),
  title: z.string(),
  cover: z.string().nullable(),
  wanted: WantedSchema,
  status: DownloadStatusSchema,
  /** Texto para mostrar tal cual. */
  detail: z.string(),
  /** 0–1. */
  progress: z.number(),
  /** En cola: cuándo toca. En el pasado = ya mismo. */
  nextAt: z.string().nullable(),
  /** Ya se ve en Navidrome. null = no se pudo comprobar. Solo viene en la lista. */
  inLibrary: z.boolean().nullish(),
  source: z
    .object({
      username: z.string(),
      folder: z.string(),
      quality: z.string(),
      edition: z.string(),
      tracks: z.number(),
      size: z.number()
    })
    .nullable(),
  tries: z.number(),
  updatedAt: z.string()
});
export type Download = z.infer<typeof DownloadSchema>;

export const DownloadsPageSchema = z.object({
  /** false: falta `SLSKD_URL` en el backend. */
  configured: z.boolean(),
  /** Freno general de los bots: no empieza nada nuevo. */
  paused: z.boolean(),
  total: z.number(),
  items: z.array(DownloadSchema)
});
export type DownloadsPage = z.infer<typeof DownloadsPageSchema>;

// ── POST /preview ──────────────────────────────────────────────────────────
export const DownloadPreviewSchema = z.object({
  kind: DownloadKindSchema,
  artist: z.string(),
  title: z.string(),
  cover: z.string().nullable(),
  wanted: WantedSchema,
  owned: z.boolean(),
  found: z.number(),
  /** La copia que más se acerca cuando no hay ninguna completa. */
  nearest: z.object({ have: z.number(), total: z.number() }).nullable(),
  candidates: z.array(z.object({ quality: z.string(), edition: z.string(), tracks: z.number() }))
});
export type DownloadPreview = z.infer<typeof DownloadPreviewSchema>;

export const FlacArtistsSchema = z.object({ items: z.array(z.string()) });
export type FlacArtists = z.infer<typeof FlacArtistsSchema>;
