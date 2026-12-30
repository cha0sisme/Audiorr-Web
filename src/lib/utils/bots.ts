/** Lógica pura de Housekeeping › Bots: textos, agrupado del registro y correcciones. */
import { loadError, plural } from './curation';
import type { ArtistFix, ArtistFixKind, BotConfig, BotStatus, LogEntry } from '$types/bots';

// ── Quién es cada bot ──────────────────────────────────────────────────────

type BotInfo = { name: string; what: string; done: (n: number) => string };

const BOTS: Record<string, BotInfo> = {
  trends: {
    name: 'Tendencias',
    what: 'Guarda cada día las listas de éxitos.',
    done: (n) => plural(n, 'lista guardada', 'listas guardadas')
  },
  explicit: {
    name: 'Explícitas',
    what: 'Marca la música nueva como explícita o limpia.',
    done: (n) => plural(n, 'canción marcada', 'canciones marcadas')
  },
  artists: {
    name: 'Artistas',
    what: 'Separa artistas distintos juntados en un solo nombre.',
    done: (n) => plural(n, 'canción cambiada', 'canciones cambiadas')
  },
  'playlist-analysis': {
    name: 'Análisis',
    what: 'Estudia las canciones de las playlists para las transiciones.',
    done: (n) => plural(n, 'canción analizada', 'canciones analizadas')
  }
};
export const BOT_IDS = Object.keys(BOTS);

export function botInfo(id: string, label = id): BotInfo {
  return BOTS[id] ?? { name: label, what: '', done: (n) => plural(n, 'cambio', 'cambios') };
}

// ── Códigos del backend → texto ────────────────────────────────────────────

const REASONS: Record<string, string> = {
  disabled: 'Está apagado.',
  outside_window: 'Está fuera de su horario.',
  window_closed: 'Se acabó su horario.',
  kill_all: 'El freno general está puesto.',
  stopped: 'Se paró a mano.',
  pedido: 'Se paró a mano.',
  already_running: 'Ya está trabajando.',
  music_api_busy: 'La Music API está con otra cosa. Lo intentará luego.',
  music_api_unconfigured: 'Falta configurar la Music API.',
  navidrome_unconfigured: 'Falta configurar Navidrome.',
  cap_reached: 'Llegó a su tope. Sigue en la próxima.',
  already_captured_today: 'Ya tiene las listas de hoy.',
  retries_exhausted: 'Hoy ya no lo intenta más.',
  breaker_open: 'Ha fallado demasiadas veces seguidas.',
  breaker_tripped: 'Ha fallado demasiadas veces seguidas.',
  'demasiados errores': 'Ha fallado demasiadas veces seguidas.',
  timeout: 'Tardó demasiado.',
  low_disk: 'Queda poco espacio en disco.',
  exception: 'Hubo un fallo inesperado.',
  error: 'Hubo un fallo inesperado.'
};

const BUSY: Record<string, string> = {
  cpu_busy: 'procesador ocupado',
  disk_busy: 'disco ocupado',
  low_memory: 'poca memoria libre',
  hot: 'servidor caliente',
  app_busy: 'alguien está usando Audiorr'
};

export function botReason(code: string | null | undefined): string {
  if (!code) return 'No ha podido seguir.';
  const [kind, extra] = code.split(':', 2) as [string, string?];
  if (kind === 'other_bot_running') return extra ? `Está trabajando ${botInfo(extra).name}.` : 'Está trabajando otro bot.';
  if (kind === 'server_busy') return `Servidor ocupado: ${BUSY[extra ?? ''] ?? 'tiene mucha carga'}.`;
  return REASONS[code] ?? 'No ha podido seguir.';
}

/** Las rutas nuevas dan 404 «bot no encontrado» en un backend sin actualizar. */
export function botsLoadError(err: unknown, fallback: string): string {
  const status = (err as { status?: number } | null)?.status;
  return loadError(status === 404 ? { notDeployed: true } : err, fallback);
}

// ── Estado ─────────────────────────────────────────────────────────────────

export function inWindow(w: BotConfig['activeWindow'], now: Date): boolean {
  if (!w) return true;
  const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: w.tz }).format(now);
  return w.start <= w.end ? time >= w.start && time < w.end : time >= w.start || time < w.end;
}

export type BotView = {
  tone: 'idle' | 'running' | 'ok' | 'warn' | 'error';
  label: string;
  /** Por qué, si no lo dice ya la etiqueta. */
  detail: string | null;
  /** «Ejecutar ahora» serviría de algo. */
  canRun: boolean;
};

export function botView(bot: BotStatus, all: { killAll: boolean; bots: readonly BotStatus[] }, now: Date): BotView {
  const view = (tone: BotView['tone'], label: string, detail: string | null = null, canRun = false): BotView => ({ tone, label, detail, canRun });
  if (bot.state === 'running') {
    return bot.waitingFor
      ? view('idle', 'Esperando', `Seguirá solo: ${BUSY[bot.waitingFor] ?? 'servidor ocupado'}.`)
      : view('running', 'Trabajando');
  }
  if (!bot.config.enabled) return view('idle', 'Apagado');
  // El porqué ya está en el aviso de arriba.
  if (all.killAll) return view('warn', 'Frenado');
  if (bot.breaker.open) {
    const until = bot.breaker.openedUntil ? ` Descansa hasta las ${clock(bot.breaker.openedUntil)}.` : '';
    return view('error', 'Con fallos', `${REASONS.breaker_open}${until}`);
  }
  if (!inWindow(bot.config.activeWindow, now)) {
    return view('idle', 'Fuera de horario', `Empieza a las ${bot.config.activeWindow?.start}.`);
  }
  const other = all.bots.find((b) => b.id !== bot.id && b.state === 'running');
  const wait = other ? `Espera a que acabe ${botInfo(other.id, other.label).name}.` : null;
  if (bot.state === 'degraded') return view('warn', 'Con fallos', wait ?? 'La última pasada tuvo fallos.', !other);
  return view('ok', 'Al día', wait, !other);
}

/** Qué hizo la última vez que miró. */
export function lastRunText(bot: BotStatus): string {
  const run = bot.lastRun;
  if (!run) return 'Todavía no ha hecho ninguna pasada.';
  const parts = [
    run.computed > 0 ? botInfo(bot.id).done(run.computed) : null,
    run.errors > 0 ? plural(run.errors, 'fallo', 'fallos') : null
  ].filter((p) => p !== null);
  const did = parts.length > 0 ? `${parts.join(' y ')}.` : run.stoppedReason ? '' : 'Nada que hacer.';
  const why = run.stoppedReason ? botReason(run.stoppedReason) : run.capReached ? REASONS.cap_reached : '';
  return [did, why].filter(Boolean).join(' ');
}

/** El backend no valida lo que se le manda. */
export function settingsProblem(s: { start: string; end: string; max: string; capped: boolean }): string | null {
  if (!s.start || !s.end) return 'Pon la hora de inicio y la de fin.';
  if (s.start === s.end) return 'El inicio y el fin no pueden ser la misma hora.';
  if (s.capped && !/^[1-9]\d{0,3}$/.test(s.max.trim())) return 'El tope tiene que ser un número entero, de 1 a 9999.';
  return null;
}

// ── Fechas ─────────────────────────────────────────────────────────────────

const CLOCK = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' });
export const clock = (iso: string) => CLOCK.format(new Date(iso));

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export function dayLabel(iso: string, now: Date): string {
  const d = new Date(iso);
  if (dayKey(d) === dayKey(now)) return 'Hoy';
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (dayKey(d) === dayKey(yesterday)) return 'Ayer';
  return new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'long',
    ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' })
  }).format(d);
}

// ── Registro ───────────────────────────────────────────────────────────────

/** Una entrada suelta es un bloque de una. */
export type LogBlock = { key: number; entries: LogEntry[] };
export type LogDay = { key: string; at: string; blocks: LogBlock[] };

const GROUP_FROM = 3;

/** Por días y, dentro, juntas las seguidas que cuentan lo mismo. */
export function groupLog(entries: readonly LogEntry[]): LogDay[] {
  const days: LogDay[] = [];
  const seen = new Set<number>();
  let run: LogEntry[] = [];
  const flush = () => {
    const day = days[days.length - 1];
    if (!day || run.length === 0) return;
    if (run.length >= GROUP_FROM) day.blocks.push({ key: run[0]!.id, entries: run });
    else for (const e of run) day.blocks.push({ key: e.id, entries: [e] });
    run = [];
  };
  for (const e of entries) {
    // Si entran cambios entre dos páginas, el desplazamiento repite alguno.
    if (seen.has(e.id)) continue;
    seen.add(e.id);
    const key = dayKey(new Date(e.at));
    if (days[days.length - 1]?.key !== key) {
      flush();
      days.push({ key, at: e.at, blocks: [] });
    }
    const last = run[run.length - 1];
    if (last && (last.bot !== e.bot || last.kind !== e.kind || last.text !== e.text || last.ok !== e.ok)) flush();
    run.push(e);
  }
  flush();
  return days;
}

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((v, i) => v === b[i]);

/** Lo que cambió de verdad, con los identificadores aparte. */
export function changedFields(entry: LogEntry) {
  const changed = entry.fields.filter((f) => f.before === null || !same(f.before, f.after));
  return { shown: changed.filter((f) => !f.technical), technical: changed.filter((f) => f.technical) };
}

// ── Artistas por revisar ───────────────────────────────────────────────────

export const FIX_KINDS: { id: ArtistFixKind; label: string; help: string }[] = [
  { id: 'feat', label: 'Artista sin acreditar', help: 'El título nombra a alguien que no está entre los artistas de la canción.' },
  { id: 'split', label: 'Nombres juntados', help: 'Un solo nombre que podrían ser varios artistas.' },
  { id: 'name', label: 'Dos formas del nombre', help: 'El mismo artista, escrito de dos maneras.' }
];

/** Cada artista de `after`, y si es de los que se añaden. */
export function fixResult(fix: Pick<ArtistFix, 'before' | 'after'>) {
  return fix.after.map((name) => ({ name, added: !fix.before.includes(name) }));
}

const plainSigns = (s: string) =>
  s.normalize('NFC').replace(/[\u2010-\u2015\u2212]/g, '-').replace(/[\u2018\u2019\u00b4`]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, ' ');

/** Dos grafías que a la vista son la misma: guiones, comillas o espacios raros. */
export const looksSame = (a: string, b: string) => a !== b && plainSigns(a) === plainSigns(b);

const cleanNames = (names: readonly string[]) => names.map((n) => n.trim());

/** Por qué no se puede aceptar una corrección, o null. */
export function correctionProblem(fix: Pick<ArtistFix, 'before'>, names: readonly string[]): string | null {
  const list = cleanNames(names);
  if (list.length === 0 || list.some((n) => n === '')) return 'Escribe el nombre de cada artista.';
  if (new Set(list).size < list.length) return 'Hay un artista repetido.';
  if (same(list, fix.before)) return 'Así se quedaría igual que ahora.';
  return null;
}

/** Un dúo necesita nombre y al menos dos miembros. */
export function duoProblem(name: string, members: readonly string[]): string | null {
  if (name.trim() === '') return 'Escribe el nombre del dúo.';
  const list = cleanNames(members);
  if (list.length < 2 || list.some((n) => n === '')) return 'Escribe los nombres de sus miembros, al menos dos.';
  if (new Set(list).size < list.length) return 'Hay un miembro repetido.';
  return null;
}
