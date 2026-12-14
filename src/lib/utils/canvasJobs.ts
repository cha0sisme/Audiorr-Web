/**
 * Utilidades puras para pintar la cola de generación de Canvas
 * (lista de jobs de GET /api/canvas/generate/jobs).
 */
import type { CanvasGenerationJob } from '$types/backend';

export const RECENT_FINISHED_LIMIT = 5;

export function isActiveJob(j: Pick<CanvasGenerationJob, 'status'>): boolean {
  return j.status === 'queued' || j.status === 'running';
}

export function hasActiveJobs(jobs: readonly CanvasGenerationJob[]): boolean {
  return jobs.some(isActiveJob);
}

function byEnqueued(a: CanvasGenerationJob, b: CanvasGenerationJob): number {
  return Date.parse(a.enqueuedAt) - Date.parse(b.enqueuedAt);
}

export type GroupedCanvasJobs = {
  /** En curso (el runner es singleton, normalmente 0 o 1). */
  running: CanvasGenerationJob[];
  /** En cola, en orden FIFO (primero = el siguiente). */
  queued: CanvasGenerationJob[];
  /** Terminados/fallidos/cancelados, el más reciente primero, recortados. */
  finished: CanvasGenerationJob[];
};

export function groupJobs(
  jobs: readonly CanvasGenerationJob[],
  finishedLimit = RECENT_FINISHED_LIMIT
): GroupedCanvasJobs {
  const running = jobs.filter((j) => j.status === 'running').sort(byEnqueued);
  const queued = jobs.filter((j) => j.status === 'queued').sort(byEnqueued);
  const finished = jobs
    .filter((j) => !isActiveJob(j))
    .sort(
      (a, b) =>
        Date.parse(b.finishedAt ?? b.enqueuedAt) - Date.parse(a.finishedAt ?? a.enqueuedAt)
    )
    .slice(0, finishedLimit);
  return { running, queued, finished };
}

/** Inserta/reemplaza un job por id (no muta). */
export function upsertJob(
  jobs: readonly CanvasGenerationJob[],
  job: CanvasGenerationJob
): CanvasGenerationJob[] {
  const i = jobs.findIndex((j) => j.id === job.id);
  if (i === -1) return [...jobs, job];
  const next = jobs.slice();
  next[i] = job;
  return next;
}

/** Jobs que estaban activos en `prev` y ya no lo están en `next` (por id). */
export function finishedTransitions(
  prev: ReadonlyMap<string, CanvasGenerationJob['status']>,
  next: readonly CanvasGenerationJob[]
): CanvasGenerationJob[] {
  return next.filter((j) => {
    const was = prev.get(j.id);
    return (was === 'queued' || was === 'running') && !isActiveJob(j);
  });
}
