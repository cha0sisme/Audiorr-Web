/**
 * CanvasJobsStore — espejo reactivo de la cola de generación de Canvas del
 * backend (GET /api/canvas/generate/jobs; cola FIFO singleton en memoria).
 *
 * Polling SOLO mientras haya jobs queued/running; con la cola vacía se para.
 * Quien encola (CanvasQueueModal, panel de Housekeeping) llama a
 * `notifyEnqueued(job)` → el job aparece al instante y arranca el polling.
 * Al montar el panel de Housekeeping se llama a `refresh()` una vez para
 * recoger jobs lanzados desde otro sitio.
 *
 * Cuando un job pasa de activo a terminado avisa con un toast (aunque
 * Housekeeping no esté abierto), invalida la caché de canvas de la canción y
 * notifica a los listeners (`onFinished`) para que el panel invalide sus queries.
 */
import { listCanvasJobs } from '$services/CanvasGenerationService';
import { invalidateCanvas } from '$services/CanvasService';
import { toasts } from '$stores/toasts.svelte';
import { finishedTransitions, hasActiveJobs, upsertJob } from '$utils/canvasJobs';
import type { CanvasGenerationJob } from '$types/backend';

const POLL_MS = 1500;
const POLL_HIDDEN_MS = 6000;

class CanvasJobsStore {
  jobs = $state<CanvasGenerationJob[]>([]);
  error = $state<string | null>(null);

  readonly hasActive = $derived(hasActiveJobs(this.jobs));

  private timer: ReturnType<typeof setTimeout> | null = null;
  private inflight: Promise<void> | null = null;
  private lastStatus = new Map<string, CanvasGenerationJob['status']>();
  private finishedListeners = new Set<(job: CanvasGenerationJob) => void>();

  /** Registra un listener de jobs terminados (done/failed/canceled). Devuelve unsubscribe. */
  onFinished(cb: (job: CanvasGenerationJob) => void): () => void {
    this.finishedListeners.add(cb);
    return () => this.finishedListeners.delete(cb);
  }

  /** Llamar tras encolar con éxito: pinta el job ya y refresca contra el backend. */
  notifyEnqueued(job?: CanvasGenerationJob): void {
    if (job) this.apply(upsertJob(this.jobs, job));
    void this.refresh();
  }

  /** Refresco inmediato. Reentrante: si ya hay uno en vuelo, lo reutiliza. */
  refresh(): Promise<void> {
    if (this.inflight) return this.inflight;
    this.clearTimer();
    this.inflight = (async () => {
      try {
        const { jobs } = await listCanvasJobs();
        this.error = null;
        this.apply(jobs);
      } catch (e) {
        this.error = e instanceof Error ? e.message : 'No se pudo leer la cola de canvas';
      } finally {
        this.inflight = null;
        this.schedule();
      }
    })();
    return this.inflight;
  }

  private apply(next: CanvasGenerationJob[]): void {
    const finished = finishedTransitions(this.lastStatus, next);
    this.jobs = next;
    this.lastStatus = new Map(next.map((j) => [j.id, j.status]));
    for (const j of finished) this.handleFinished(j);
  }

  private handleFinished(job: CanvasGenerationJob): void {
    if (job.status === 'done') {
      invalidateCanvas(job.songId);
      toasts.success('Canvas generado', `«${job.songTitle}» — listo.`);
    } else if (job.status === 'failed') {
      toasts.error('Generación fallida', `«${job.songTitle}»: ${job.error ?? 'sin detalle'}`);
    }
    for (const cb of this.finishedListeners) cb(job);
  }

  private schedule(): void {
    this.clearTimer();
    // Se sigue haciendo polling mientras haya trabajo; con la cola vacía, paramos.
    if (!hasActiveJobs(this.jobs) || typeof window === 'undefined') return;
    const hidden = typeof document !== 'undefined' && document.hidden;
    this.timer = setTimeout(() => void this.refresh(), hidden ? POLL_HIDDEN_MS : POLL_MS);
  }

  private clearTimer(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}

export const canvasJobs = new CanvasJobsStore();
