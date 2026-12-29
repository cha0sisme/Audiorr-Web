/**
 * curation — capa de datos de Housekeeping › Curaduría › Música.
 *
 * Todo cuelga de `/api/admin/curation` (Bearer + rol admin), salvo el bot de
 * captura diaria, que es uno más de `/api/admin/bots`.
 *
 * No usa `backendService.get/post` porque aquí el cuerpo del error importa:
 * trae el motivo (`{ error, code? }`) que hay que enseñar, y un 404 con cuerpo
 * JSON («canción no encontrada») no es lo mismo que un 404 pelado (backend sin
 * esta versión desplegada).
 */
import type { z } from 'zod';
import { backendService } from './BackendService.svelte';
import {
  AlbumIdeasSchema,
  ApprovalResponseSchema,
  BotsResponseSchema,
  GenreAcceptSchema,
  GenreHistorySchema,
  GenrePageSchema,
  GenreUndoSchema,
  HistoryResponseSchema,
  OkSchema,
  PendingAlbumsSchema,
  PendingResponseSchema,
  PlaylistIdeaPreviewSchema,
  PlaylistIdeaSchema,
  PlaylistIdeasSchema,
  RecommendationsResponseSchema,
  SelectionPageSchema,
  TrendsResponseSchema,
  UndoResponseSchema,
  type AlbumIdeas,
  type ApprovalResponse,
  type BotStatus,
  type CurationDecision,
  type GenreAccept,
  type GenreHistory,
  type GenrePage,
  type GenreStatus,
  type GenreUndo,
  type HistoryResponse,
  type PendingAlbums,
  type PendingResponse,
  type PlaylistIdea,
  type PlaylistIdeaPreview,
  type PlaylistIdeas,
  type RecommendationsResponse,
  type SelectionPage,
  type SelectionTab,
  type TrendsResponse,
  type UndoResponse
} from '$types/curation';

const BASE = '/api/admin/curation';
const BOTS = '/api/admin/bots';
const TRENDS_BOT = 'trends';

export class CurationApiError extends Error {
  constructor(
    public status: number,
    message: string,
    /** `code` del cuerpo (o `reason` en los 409 del bot). */
    public code: string | null,
    /** 404 sin cuerpo JSON: la ruta no existe en el backend desplegado. */
    public notDeployed: boolean
  ) {
    super(message);
    this.name = 'CurationApiError';
  }
}

async function request<S extends z.ZodType>(
  method: 'GET' | 'POST' | 'PATCH',
  path: string,
  schema: S,
  body?: unknown
): Promise<z.output<S>> {
  const res = await backendService.authedFetch(path, {
    method,
    ...(body === undefined
      ? {}
      : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  });
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const b = (json && typeof json === 'object' ? json : {}) as Record<string, unknown>;
    const message = typeof b.error === 'string' ? b.error : `El backend respondió ${res.status}`;
    const code = typeof b.code === 'string' ? b.code : typeof b.reason === 'string' ? b.reason : null;
    throw new CurationApiError(res.status, message, code, res.status === 404 && json === null);
  }
  return schema.parse(json);
}

// ── Tendencias y recomendaciones ───────────────────────────────────────────

export function getTrends(opts: {
  limit?: number;
  genre?: string | null;
}): Promise<TrendsResponse> {
  const q = new URLSearchParams({ limit: String(opts.limit ?? 30) });
  if (opts.genre) q.set('genre', opts.genre);
  return request('GET', `${BASE}/trends?${q}`, TrendsResponseSchema);
}

export function getRecommendations(): Promise<RecommendationsResponse> {
  return request('GET', `${BASE}/recommendations`, RecommendationsResponseSchema);
}

export function getPending(): Promise<PendingResponse> {
  return request('GET', `${BASE}/pending`, PendingResponseSchema);
}

export type DecisionTarget = { trendId: number } | { key: string };

/** `null` deshace la decisión. */
export async function decide(target: DecisionTarget, decision: CurationDecision | null): Promise<void> {
  await request('POST', `${BASE}/decisions`, OkSchema, { ...target, decision });
}

// ── Discos recomendados ────────────────────────────────────────────────────

export function getAlbumIdeas(): Promise<AlbumIdeas> {
  return request('GET', `${BASE}/albums`, AlbumIdeasSchema);
}

export function getPendingAlbums(): Promise<PendingAlbums> {
  return request('GET', `${BASE}/albums/pending`, PendingAlbumsSchema);
}

/** `null` deshace la decisión. */
export async function decideAlbum(key: string, decision: CurationDecision | null): Promise<void> {
  await request('POST', `${BASE}/albums/decisions`, OkSchema, { key, decision });
}

// ── Selección ──────────────────────────────────────────────────────────────

export function getSelection(tab: SelectionTab, offset: number, limit: number): Promise<SelectionPage> {
  const q = new URLSearchParams({ tab, offset: String(offset), limit: String(limit) });
  return request('GET', `${BASE}/selection?${q}`, SelectionPageSchema);
}

/** Puede haber fallos parciales con HTTP 200: mirar siempre `results`. */
export function approveSongs(songIds: string[], playCount: number): Promise<ApprovalResponse> {
  return request('POST', `${BASE}/selection/approve`, ApprovalResponseSchema, { songIds, playCount });
}

export async function setAlbumSkipped(albumId: string, skipped: boolean): Promise<void> {
  await request('POST', `${BASE}/selection/skip`, OkSchema, { albumId, skipped });
}

export function getSelectionHistory(limit = 20): Promise<HistoryResponse> {
  return request('GET', `${BASE}/selection/history?limit=${limit}`, HistoryResponseSchema);
}

export function undoApproval(batchId: string): Promise<UndoResponse> {
  return request('POST', `${BASE}/selection/undo`, UndoResponseSchema, { batchId });
}

// ── Playlists sugeridas ────────────────────────────────────────────────────

export function getPlaylistIdeas(): Promise<PlaylistIdeas> {
  return request('GET', `${BASE}/playlists`, PlaylistIdeasSchema);
}

/** Las canciones que tendría hoy. */
export function previewPlaylistIdea(key: string): Promise<PlaylistIdeaPreview> {
  return request('GET', `${BASE}/playlists/preview?${new URLSearchParams({ key })}`, PlaylistIdeaPreviewSchema);
}

/** `accept` la crea en Navidrome y tarda segundos; `remove` la borra de allí. */
export type IdeaAction = 'accept' | 'dismiss' | 'restore' | 'remove';

export function actOnPlaylistIdea(key: string, action: IdeaAction): Promise<PlaylistIdea> {
  return request('POST', `${BASE}/playlists/${action}`, PlaylistIdeaSchema, { key });
}

export function renamePlaylistIdea(key: string, name: string): Promise<PlaylistIdea> {
  return request('POST', `${BASE}/playlists/rename`, PlaylistIdeaSchema, { key, name });
}

// ── Géneros sugeridos ──────────────────────────────────────────────────────

/** Máximo del backend por petición. */
export const MAX_GENRE_PAGE = 50;

export function getGenreIdeas(status: GenreStatus, offset = 0, limit = MAX_GENRE_PAGE): Promise<GenrePage> {
  const q = new URLSearchParams({ status, offset: String(offset), limit: String(limit) });
  return request('GET', `${BASE}/genres?${q}`, GenrePageSchema);
}

/** Responde antes de terminar de escribir en los archivos. */
export function acceptGenres(albumId: string, genres: string[]): Promise<GenreAccept> {
  return request('POST', `${BASE}/genres/accept`, GenreAcceptSchema, { albumId, genres });
}

export async function setGenresDismissed(albumId: string, dismissed: boolean): Promise<void> {
  await request('POST', `${BASE}/genres/${dismissed ? 'dismiss' : 'restore'}`, OkSchema, { albumId });
}

export function getGenreHistory(limit = 20): Promise<GenreHistory> {
  return request('GET', `${BASE}/genres/history?limit=${limit}`, GenreHistorySchema);
}

/** Puede quedar a medias con HTTP 200: mirar siempre `skipped`. */
export function undoGenres(batchId: string): Promise<GenreUndo> {
  return request('POST', `${BASE}/genres/undo`, GenreUndoSchema, { batchId });
}

// ── Bot de captura diaria ──────────────────────────────────────────────────

export type TrendsBot = BotStatus & { killAll: boolean };

/** null = el backend no conoce el bot. */
export async function getTrendsBot(): Promise<TrendsBot | null> {
  const { killAll, bots } = await request('GET', BOTS, BotsResponseSchema);
  const bot = bots.find((b) => b.id === TRENDS_BOT);
  return bot ? { ...bot, killAll } : null;
}

export async function enableTrendsBot(): Promise<void> {
  await request('PATCH', `${BOTS}/${TRENDS_BOT}`, OkSchema, { enabled: true });
}

/** Lanza una captura en segundo plano. 409 si no puede arrancar ahora: el
    motivo llega en `CurationApiError.code`. */
export async function runTrendsBot(): Promise<void> {
  await request('POST', `${BOTS}/${TRENDS_BOT}/run`, OkSchema);
}
