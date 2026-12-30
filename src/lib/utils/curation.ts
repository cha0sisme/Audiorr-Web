/**
 * Lógica pura de Curaduría › Música: textos derivados, enlaces a tiendas y
 * contabilidad de la lista de Selección. Sin red ni estado.
 */
import type {
  ApprovalResult,
  GenreBatch,
  GenreIdea,
  GenrePage,
  GenreStatus,
  GenreSuggestion,
  GenreUndo,
  PlaylistIdea,
  SelectionPage,
  SelectionAlbum,
  SelectionTab,
  SelectionTrack,
  TrendItem,
  TrendLabel,
  TrendSource,
  TrendStatus,
  UndoResponse
} from '$types/curation';

export const TREND_LABELS: Record<TrendLabel, string> = {
  rising: 'En ascenso',
  arrived_home: 'Llega a España',
  new_entry: 'Nueva entrada',
  recent: 'Reciente',
  editor_pick: 'Selección editorial',
  watching: 'En observación'
};

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Mensaje de una carga fallida, según lo que ha pasado de verdad. */
export function loadError(err: unknown, fallback: string): string {
  const e = (err ?? {}) as { notDeployed?: boolean; status?: number };
  if (e.notDeployed) return 'El backend desplegado todavía no incluye esta sección.';
  if (e.status === 503) return 'Navidrome no responde. No se puede leer la biblioteca ahora mismo.';
  return fallback;
}

// ── Tiendas sin DRM ────────────────────────────────────────────────────────

/** Búsqueda, no enlace directo: no hay forma de saber si la tienda la tiene. */
export function storeLinks(title: string, artist: string, what: 'song' | 'album' = 'song'): { name: string; url: string }[] {
  // «(feat. X)» estropea la búsqueda: las tiendas lo escriben cada una a su modo.
  const clean = title.replace(/\s*[([](?:feat|ft|con|with)\b[^)\]]*[)\]]/gi, '').trim() || title;
  const q = encodeURIComponent(`${artist} ${clean}`);
  return [
    { name: 'Bandcamp', url: `https://bandcamp.com/search?q=${q}&item_type=${what === 'album' ? 'a' : 't'}` },
    { name: 'Qobuz', url: `https://www.qobuz.com/es-es/search/${what === 'album' ? 'albums' : 'tracks'}/${q}` }
  ];
}

// ── Tendencias ─────────────────────────────────────────────────────────────

/** Mejor puesto y, si se conoce el anterior, cuánto ha subido (+) o bajado (−). */
export function bestPosition(item: Pick<TrendItem, 'positions'>) {
  const best = [...item.positions].sort((a, b) => a.position - b.position)[0];
  if (!best) return null;
  return { ...best, delta: best.previous === null ? null : best.previous - best.position };
}

export function warmupDaysLeft(s: Pick<TrendStatus, 'daysCaptured' | 'daysNeeded'>): number {
  return Math.max(0, s.daysNeeded - s.daysCaptured);
}

/** Fuentes que merecen aviso. Un día suelto de fallo no lo merece: el bot
    reintenta solo. Las abandonadas van aparte porque no se arreglan solas. */
export function troubledSources(sources: readonly TrendSource[]) {
  const bad = sources.filter((s) => s.failingDays >= 2);
  return {
    stale: bad.filter((s) => s.status === 'stale'),
    failing: bad.filter((s) => s.status !== 'stale')
  };
}

/** Por qué el bot no ha arrancado (409 de `/run`). */
export function botRunRefusal(reason: string | null, windowStart?: string): string {
  if (reason?.startsWith('other_bot_running')) return 'Está trabajando otro bot, y van de uno en uno. Prueba dentro de un rato.';
  switch (reason) {
    case 'outside_window':
      return windowStart ? `Empezará sola a partir de las ${windowStart}.` : 'Empezará sola en su horario.';
    case 'already_running':
      return 'Ya hay una captura en marcha.';
    case 'already_captured_today':
      return 'La captura de hoy ya está hecha.';
    case 'kill_all':
      return 'El freno general está puesto. Se quita en Bots.';
    case 'disabled':
      return 'La captura diaria está apagada.';
    default:
      return 'El backend no ha podido lanzar la captura.';
  }
}

// ── Recomendaciones ────────────────────────────────────────────────────────

/** Añade al final las que han entrado. Lo que ya está en pantalla no se mueve
    ni se quita: el backend deja de devolver lo decidido, y ahí va «Deshacer». */
export function topUp<T extends { items: { key: string }[] }>(shown: T, fresh: T): T {
  const seen = new Set(shown.items.map((i) => i.key));
  return { ...fresh, items: [...shown.items, ...fresh.items.filter((i) => !seen.has(i.key))] };
}

// ── Selección ──────────────────────────────────────────────────────────────

export type SelectionData = { pages: SelectionPage[]; pageParams: unknown[] };

export function selectionAlbums(data: SelectionData | undefined) {
  // Si entran discos nuevos entre dos páginas, el desplazamiento repite alguno.
  const seen = new Set<string>();
  return (data?.pages ?? [])
    .flatMap((p) => p.items)
    .filter((a) => (seen.has(a.albumId) ? false : (seen.add(a.albumId), true)));
}

/**
 * Desplazamiento de la página siguiente, o undefined si no queda nada.
 *
 * El backend quita de su lista los discos aprobados u omitidos, así que el
 * offset son los discos cargados que SIGUEN en ella. `settled` son los que ya
 * no están allí aunque la pantalla los conserve (aprobación a medias).
 */
export function nextSelectionOffset(
  pages: readonly SelectionPage[],
  tab: SelectionTab,
  settled: ReadonlySet<string>
): number | undefined {
  const last = pages[pages.length - 1];
  if (!last) return undefined;
  const ids = new Set(pages.flatMap((p) => p.items.map((a) => a.albumId)));
  const open = [...ids].filter((id) => !settled.has(id)).length;
  return open < last.totals[tab] ? open : undefined;
}

/** Ajusta el contador de una pestaña sin esperar al servidor. */
export function shiftTotal(data: SelectionData, tab: SelectionTab, by: number): SelectionData {
  return {
    ...data,
    pages: data.pages.map((p) => ({
      ...p,
      totals: { ...p.totals, [tab]: Math.max(0, p.totals[tab] + by) }
    }))
  };
}

/** Límites del backend para aprobar. */
export const MIN_PLAY_COUNT = 6;
export const MAX_PLAY_COUNT = 100;
export const MAX_SONGS_PER_APPROVAL = 50;

export function clampPlayCount(raw: string, fallback: number): number {
  const n = Math.round(Number(raw));
  if (!raw.trim() || Number.isNaN(n)) return fallback;
  return Math.min(MAX_PLAY_COUNT, Math.max(MIN_PLAY_COUNT, n));
}

/** Lectura de una aprobación. `done` incluye las que ya tenían suficientes
    reproducciones: para el usuario el resultado es el mismo. */
export function readApproval(results: readonly ApprovalResult[]) {
  const failed = results.filter((r) => r.status === 'failed');
  const done = results.length - failed.length;
  const title =
    failed.length === 0
      ? plural(done, 'canción aprobada', 'canciones aprobadas')
      : done === 0
        ? 'No se ha aprobado ninguna canción'
        : `${plural(done, 'aprobada', 'aprobadas')}, ${failed.length} con error`;
  return { done, written: results.some((r) => r.status === 'approved'), failed, title, firstError: failed.find((r) => r.error)?.error ?? null };
}

export function readUndo(r: UndoResponse): { ok: boolean; title: string; detail?: string } {
  if (r.failed > 0) {
    return {
      ok: false,
      title: r.restored > 0 ? 'Aprobación deshecha a medias' : 'No se ha podido deshacer',
      detail: `${plural(r.failed, 'canción sigue', 'canciones siguen')} con las reproducciones subidas.`
    };
  }
  if (r.restored === 0) {
    return { ok: true, title: 'No había nada que restar', detail: 'La subida no llegó a aplicarse en Navidrome.' };
  }
  return { ok: true, title: 'Aprobación deshecha' };
}

// ── Formato ────────────────────────────────────────────────────────────────

const dayMonth = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', timeZone: 'UTC' });
/** «28 de diciembre» a partir de YYYY-MM-DD o ISO. */
export function formatDay(iso: string): string {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? iso : dayMonth.format(t);
}

// ── Playlists sugeridas ────────────────────────────────────────────────────

/** Con tantas sin decidir, el backend deja de proponer. */
export const MAX_WAITING_IDEAS = 16;

const madridDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' });

/** Cuándo cambió por última vez una playlist creada. */
export function renewalText(idea: Pick<PlaylistIdea, 'kind' | 'refreshedDay'>, now = new Date()): string {
  // Su `refreshedDay` avanza a diario aunque las canciones sean las mismas.
  if (idea.kind === 'bsides') return 'Cambia cada lunes';
  if (!idea.refreshedDay) return 'Aún sin renovar';
  const age = Date.parse(madridDay.format(now)) - Date.parse(idea.refreshedDay);
  if (age === 0) return 'Renovada hoy';
  if (age === 86_400_000) return 'Renovada ayer';
  return `Renovada el ${formatDay(idea.refreshedDay)}`;
}

/** Cuántas suenan de las que hay. Si caben todas, no hay nada que rotar. */
export function rotationText(idea: Pick<PlaylistIdea, 'kind' | 'stats'>, today: number): string {
  if (today >= idea.stats.songs) return plural(today, 'canción', 'canciones');
  return `${today} de ${idea.stats.songs} canciones. Cambian cada ${idea.kind === 'bsides' ? 'lunes' : 'día'}.`;
}

// ── Géneros sugeridos ──────────────────────────────────────────────────────

export type GenreData = { pages: GenrePage[]; pageParams: unknown[] };

export function genreAlbums(data: GenreData | undefined): GenreIdea[] {
  const seen = new Set<string>();
  return (data?.pages ?? [])
    .flatMap((p) => p.items)
    .filter((a) => (seen.has(a.albumId) ? false : (seen.add(a.albumId), true)));
}

/** Pasa un disco a otro estado, con sus totales. El disco no se mueve de sitio. */
export function moveGenreIdea(page: GenrePage, albumId: string, from: GenreStatus, to: GenreStatus): GenrePage {
  return {
    ...page,
    totals: { ...page.totals, [from]: Math.max(0, page.totals[from] - 1), [to]: page.totals[to] + 1 },
    items: page.items.map((i) => (i.albumId === albumId ? { ...i, status: to } : i))
  };
}

/** Desplazamiento de la página siguiente: el backend solo cuenta los que siguen
    sin decidir. */
export function nextGenreOffset(pages: GenrePage[]): number | undefined {
  const last = pages[pages.length - 1];
  if (!last) return undefined;
  const open = genreAlbums({ pages, pageParams: [] }).filter((a) => a.status === 'suggested').length;
  return open < last.totals.suggested ? open : undefined;
}

/** «3 canciones ya y 5 más si suben de reproducciones». */
export function playlistEffectText({ now, later }: GenreSuggestion['playlists'][number]): string {
  if (now === 0) return `${plural(later, 'canción', 'canciones')} si ${later === 1 ? 'sube' : 'suben'} de reproducciones`;
  if (later === 0) return plural(now, 'canción', 'canciones');
  return `${plural(now, 'canción', 'canciones')} ya y ${later} más si ${later === 1 ? 'sube' : 'suben'} de reproducciones`;
}

/** Qué hizo un cambio. Las canciones que ya tenían el género no cuentan. */
export function readGenreBatch(batch: GenreBatch) {
  const changed = batch.songs.filter((s) => s.before && s.after && s.after.length > s.before.length);
  const added = [...new Set(changed.flatMap((s) => s.after!.filter((g) => !s.before!.includes(g))))];
  const failed = batch.songs.filter((s) => s.error !== null);
  return { added, changed: changed.length, failed, canUndo: batch.undoneAt === null && changed.length > 0 };
}

export function readGenreUndo(r: GenreUndo): { ok: boolean; title: string; detail: string } {
  const first = r.skipped[0];
  if (first) {
    return {
      ok: false,
      title: r.restored > 0 ? 'Deshecho a medias' : 'No se ha podido deshacer',
      detail: `${plural(r.skipped.length, 'canción conserva', 'canciones conservan')} los géneros. ${first.title}: ${first.error}`
    };
  }
  return { ok: true, title: 'Géneros quitados', detail: 'El disco queda en Descartados.' };
}

// ── Orden y agrupación ─────────────────────────────────────────────────────

/** De más a menos popular; sin dato, al final. Sin propuesta de Deezer no hay
    popularidad que valga: orden del disco, tal como llega. */
export function orderTracks(album: Pick<SelectionAlbum, 'basis' | 'tracks'>): SelectionTrack[] {
  if (album.basis === 'none') return album.tracks;
  return [...album.tracks].sort((a, b) => (b.popularity ?? -1) - (a.popularity ?? -1));
}

const LABEL_ORDER = Object.keys(TREND_LABELS) as TrendLabel[];

/** Grupos no vacíos, en el orden en que interesan; dentro, el del backend. */
export function groupTrends(items: readonly TrendItem[]): { label: TrendLabel; items: TrendItem[] }[] {
  return LABEL_ORDER.map((label) => ({ label, items: items.filter((i) => i.label === label) })).filter(
    (g) => g.items.length > 0
  );
}
