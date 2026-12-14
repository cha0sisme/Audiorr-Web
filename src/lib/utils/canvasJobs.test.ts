import { describe, it, expect } from 'vitest';
import {
  finishedTransitions,
  groupJobs,
  hasActiveJobs,
  upsertJob
} from './canvasJobs';
import type { CanvasGenerationJob } from '$types/backend';

function job(id: string, status: CanvasGenerationJob['status'], t: number, fin?: number): CanvasGenerationJob {
  return {
    id,
    songId: 's' + id,
    songTitle: id,
    songArtist: 'a',
    youtubeUrl: 'u',
    mode: 'random',
    fragments: 5,
    fragmentSec: 3,
    durationSec: 15,
    force: false,
    status,
    phase: null,
    phaseDetail: null,
    outputPath: null,
    outputUrl: null,
    error: null,
    log: null,
    enqueuedAt: new Date(t).toISOString(),
    startedAt: null,
    finishedAt: fin ? new Date(fin).toISOString() : null
  };
}

describe('canvasJobs', () => {
  const jobs = [
    job('c', 'queued', 3000),
    job('a', 'done', 1000, 5000),
    job('b', 'running', 2000),
    job('d', 'queued', 4000),
    job('e', 'failed', 500, 9000)
  ];

  it('agrupa y ordena', () => {
    const g = groupJobs(jobs);
    expect(g.running.map((j) => j.id)).toEqual(['b']);
    expect(g.queued.map((j) => j.id)).toEqual(['c', 'd']);
    expect(g.finished.map((j) => j.id)).toEqual(['e', 'a']);
  });

  it('limita terminados', () => {
    expect(groupJobs(jobs, 1).finished).toHaveLength(1);
  });

  it('hasActiveJobs', () => {
    expect(hasActiveJobs(jobs)).toBe(true);
    expect(hasActiveJobs([job('a', 'done', 1)])).toBe(false);
    expect(hasActiveJobs([])).toBe(false);
  });

  it('upsert no muta', () => {
    const base = [job('a', 'queued', 1)];
    const next = upsertJob(base, job('a', 'running', 1));
    expect(base[0]!.status).toBe('queued');
    expect(next[0]!.status).toBe('running');
    expect(upsertJob(base, job('z', 'queued', 2))).toHaveLength(2);
  });

  it('transiciones a terminado', () => {
    const prev = new Map<string, CanvasGenerationJob['status']>([
      ['b', 'running'],
      ['c', 'queued'],
      ['a', 'done']
    ]);
    const next = [job('b', 'done', 1, 2), job('c', 'queued', 1), job('a', 'done', 1, 2), job('n', 'failed', 1, 2)];
    expect(finishedTransitions(prev, next).map((j) => j.id)).toEqual(['b']);
  });
});
