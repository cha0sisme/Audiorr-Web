/**
 * rewind — cliente de `GET /api/stats/wrapped` (Audiorr Rewind).
 *
 * Mirrors BackendApi.wrappedManifest (Android). El backend abre el Rewind
 * solo en diciembre (gate automático); fuera de temporada responde 403, que
 * aquí se traduce a `null` = "no hay Rewind" (la tarjeta del Home no sale).
 */

import { backendService, BackendError } from './BackendService.svelte';
import { RewindManifestSchema, type RewindManifest } from '$types/rewind';

/** Mes de temporada (0-based, diciembre). Fuera de él ni preguntamos. */
export const REWIND_SEASON_MONTH = 11;

export function isRewindSeason(now: Date = new Date()): boolean {
  return now.getMonth() === REWIND_SEASON_MONTH;
}

/** Query key compartida Home ↔ /rewind: la ruta abre con el cache del Home. */
export function rewindQueryKey(username: string, year: number) {
  return ['rewind', username, year] as const;
}

function hasListening(m: RewindManifest): boolean {
  return m.slides.some(
    (s) => s.type === 'topArtist' || (s.type === 'bigNumber' && s.data.value > 0)
  );
}

export async function getRewindManifest(
  username: string,
  year: number
): Promise<RewindManifest | null> {
  const path = `/api/stats/wrapped?username=${encodeURIComponent(username)}&year=${year}`;
  try {
    const manifest = await backendService.get(path, RewindManifestSchema);
    // El backend responde 200 también a un usuario SIN escuchas en el año
    // (manifiesto con 0 minutos y sin tops). Eso no es un Rewind: se oculta.
    return manifest && hasListening(manifest) ? manifest : null;
  } catch (err) {
    if (err instanceof BackendError && err.status === 403) return null;
    throw err;
  }
}
