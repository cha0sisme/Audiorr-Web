/** bots — capa de datos de Housekeeping › Bots. Todo cuelga de `/api/admin/bots`. */
import { adminRequest as request } from './admin-request';
import {
  ArtistFixAcceptSchema,
  ArtistFixPageSchema,
  BotOkSchema,
  BotsResponseSchema,
  DuosSchema,
  LogPageSchema,
  type ArtistFixKind,
  type ArtistFixPage,
  type BotConfig,
  type BotsResponse,
  type Duos,
  type LogKind,
  type LogPage
} from '$types/bots';

const BASE = '/api/admin/bots';

// ── Estado y control ───────────────────────────────────────────────────────

export function getBots(): Promise<BotsResponse> {
  return request('GET', BASE, BotsResponseSchema);
}

export type BotPatch = Partial<Pick<BotConfig, 'enabled' | 'activeWindow' | 'maxPerRun'>>;

export async function patchBot(id: string, patch: BotPatch): Promise<void> {
  await request('PATCH', `${BASE}/${id}`, BotOkSchema, patch);
}

/** `run`: 409 si no puede arrancar, con el motivo en `AdminApiError.code`.
    `stop` corta la tanda; `pause` la corta y apaga el bot. */
export async function commandBot(id: string, command: 'run' | 'stop' | 'pause'): Promise<void> {
  await request('POST', `${BASE}/${id}/${command}`, BotOkSchema);
}

/** Freno general. No cambia qué bots están encendidos. */
export async function setKillAll(on: boolean): Promise<void> {
  await request('POST', `${BASE}/${on ? 'pause-all' : 'resume-all'}`, BotOkSchema);
}

// ── Registro ───────────────────────────────────────────────────────────────

export type LogFilter = { bot?: string | undefined; kind?: LogKind | undefined; q?: string | undefined };

export function getBotLog(filter: LogFilter, offset: number, limit: number): Promise<LogPage> {
  const q = new URLSearchParams({ offset: String(offset), limit: String(limit) });
  if (filter.bot) q.set('bot', filter.bot);
  if (filter.kind) q.set('kind', filter.kind);
  if (filter.q) q.set('q', filter.q);
  return request('GET', `${BASE}/log?${q}`, LogPageSchema);
}

/** 409 si el archivo se ha cambiado después: el motivo llega en el mensaje. */
export async function undoLogEntry(id: number): Promise<void> {
  await request('POST', `${BASE}/log/${id}/undo`, BotOkSchema);
}

// ── Artistas por revisar ───────────────────────────────────────────────────

export function getArtistFixes(opts: {
  dismissed?: boolean;
  kind?: ArtistFixKind | undefined;
  offset?: number;
  limit?: number;
}): Promise<ArtistFixPage> {
  const q = new URLSearchParams({
    status: opts.dismissed ? 'dismissed' : 'suggested',
    offset: String(opts.offset ?? 0),
    limit: String(opts.limit ?? 20)
  });
  if (opts.kind) q.set('kind', opts.kind);
  return request('GET', `${BASE}/artists/suggestions?${q}`, ArtistFixPageSchema);
}

/** `after` corrige la propuesta; en `name` solo cuenta el primero. */
export async function acceptArtistFix(id: string, after?: string[]): Promise<void> {
  await request('POST', `${BASE}/artists/suggestions/accept`, ArtistFixAcceptSchema, after ? { id, after } : { id });
}

export async function setArtistFixDismissed(id: string, dismissed: boolean): Promise<void> {
  await request('POST', `${BASE}/artists/suggestions/${dismissed ? 'dismiss' : 'restore'}`, BotOkSchema, { id });
}

// ── Dúos fijos ─────────────────────────────────────────────────────────────

export function getDuos(): Promise<Duos> {
  return request('GET', `${BASE}/artists/duos`, DuosSchema);
}

export function addDuo(name: string, members: string[]): Promise<Duos> {
  return request('POST', `${BASE}/artists/duos`, DuosSchema, { name, members });
}

export function removeDuo(name: string): Promise<Duos> {
  return request('POST', `${BASE}/artists/duos/remove`, DuosSchema, { name });
}
