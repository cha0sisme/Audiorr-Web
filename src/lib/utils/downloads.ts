/** Lógica pura de Housekeeping › Descargas: estados, textos y cada cuánto mirar. */
import { clock, dayLabel } from './bots';
import { plural } from './curation';
import type { Download, DownloadKind, DownloadPreview, DownloadsPage } from '$types/downloads';

type Tone = 'idle' | 'running' | 'ok' | 'warn' | 'error';
export type DownloadView = {
  tone: Tone;
  label: string;
  detail: string;
  /** 0–100, solo mientras baja. */
  percent: number | null;
  actions: DownloadAction[];
};
/** `now`: no esperar al siguiente intento. `again`: bajarlo aunque ya esté. */
export type DownloadAction = 'cancel' | 'now' | 'retry' | 'again';

const ACTIVE: readonly Download['status'][] = ['queued', 'searching', 'downloading'];
export const isActive = (d: Pick<Download, 'status'>) => ACTIVE.includes(d.status);

/** «Descargado» el disco, «Descargada» la canción. */
const ended = (kind: DownloadKind, stem: string) => stem + (kind === 'album' ? 'o' : 'a');

export function downloadView(d: Download, now: Date): DownloadView {
  const view = (tone: Tone, label: string, actions: DownloadAction[] = [], detail = d.detail, percent: number | null = null) =>
    ({ tone, label, detail, percent, actions });
  switch (d.status) {
    case 'queued': {
      const waits = d.nextAt !== null && new Date(d.nextAt) > now;
      return waits
        ? view('idle', `Reintento: ${dayLabelAhead(d.nextAt!, now)}, ${clock(d.nextAt!)}`, ['now', 'cancel'])
        : view('idle', 'En cola', ['cancel'], d.detail === 'En cola' ? '' : d.detail);
    }
    case 'searching':
      return view('running', 'Buscando', ['cancel'], 'Puede tardar un minuto.');
    case 'downloading': {
      const percent = Math.min(99, Math.round(d.progress * 100));
      return view('running', `Descargando ${percent} %`, ['cancel'], d.detail, percent);
    }
    case 'done':
      return d.inLibrary
        ? view('ok', 'En tu biblioteca')
        : view('ok', ended(d.kind, 'Descargad'), [], `${d.detail}.${d.inLibrary === false ? ` Falta pasarl${d.kind === 'album' ? 'o' : 'a'} a la biblioteca.` : ''}`);
    case 'owned':
      return view('idle', `Ya ${d.kind === 'album' ? 'lo' : 'la'} tenías`, ['again'], 'No se ha bajado nada.');
    case 'not_found':
      return view('warn', ended(d.kind, 'No encontrad'), ['retry']);
    case 'canceled':
      return view('idle', ended(d.kind, 'Cancelad'), ['retry'], '');
  }
}

function dayLabelAhead(iso: string, now: Date): string {
  const at = new Date(iso);
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return at.toDateString() === tomorrow.toDateString() ? 'mañana' : dayLabel(iso, now).toLowerCase();
}

/** El backend avanza cada 20 s. Lo que espera a otra hora no corre prisa. */
export function pollEvery(items: readonly (Download | null | undefined)[], now: Date): number | false {
  const active = items.filter((d): d is Download => !!d && isActive(d));
  if (active.length === 0) return false;
  return active.some((d) => d.status !== 'queued' || !d.nextAt || new Date(d.nextAt) <= now) ? 10_000 : 60_000;
}

/** La fila de Bots › Estado. Lo activo viene primero, así que basta la primera página. */
export function downloadsSummary(page: DownloadsPage): { tone: Tone; label: string; detail: string } {
  if (!page.configured) return { tone: 'warn', label: 'Sin configurar', detail: 'Falta la dirección de slskd en el backend.' };
  const count = (s: Download['status']) => page.items.filter((d) => d.status === s).length;
  const [down, search, wait] = [count('downloading'), count('searching'), count('queued')];
  const detail = wait > 0 ? `${wait} en cola.` : '';
  if (down > 0) return { tone: 'running', label: `Descargando ${down}`, detail };
  if (page.paused) return { tone: 'idle', label: 'En pausa', detail };
  if (search > 0) return { tone: 'running', label: 'Buscando', detail };
  return { tone: 'idle', label: 'En espera', detail };
}

export function previewText(p: DownloadPreview): string {
  const best = p.candidates[0];
  if (best) {
    const what = p.kind === 'song' ? `versión ${best.edition.toLowerCase()}` : plural(best.tracks, 'canción', 'canciones');
    return `${best.quality}, ${what}. ${plural(p.found, 'copia encontrada', 'copias encontradas')}.`;
  }
  const format = p.wanted.toUpperCase();
  return p.nearest
    ? `Nadie lo tiene completo en ${format}. Lo más cercano: ${p.nearest.have} de ${p.nearest.total} canciones.`
    : `Nadie conectado lo comparte en ${format} ahora mismo.`;
}

export function downloadsLoadError(err: unknown, fallback: string): string {
  return (err as { notDeployed?: boolean } | null)?.notDeployed ? 'El backend desplegado todavía no incluye las descargas.' : fallback;
}
