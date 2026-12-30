/**
 * TransitionRunner — cuándo pedir, precargar y lanzar las transiciones que
 * decide el backend. Lo consulta QueueManager en cada progreso del modo DJ.
 *
 * El plan no depende de la posición, así que se pide al poco de empezar la
 * canción y un seek no lo invalida.
 */

import { TransitionPlayer } from '$lib/audio/transition-player';
import type { Transition } from './TransitionService';

const MIN_LISTEN_S = 5; // no gastar servidor en canciones que se saltan
const HURRY_S = 60; // con menos de esto por delante se pide ya
const GIVE_UP_S = 35; // cuando empieza a preparar el algoritmo de siempre: así no pierde margen
const PRELOAD_S = 30;
const RUN_LEAD_S = 1.2; // el progreso llega cada 0,25 s
const MIN_ROOM_S = 0.4; // por debajo ya no da tiempo a salir bien
const MAX_RECENT = 10;

export type RunnerSong = { id: string };

export type TransitionRunnerDeps<S extends RunnerSong> = {
  fetch(from: S, to: S, recent: readonly string[]): Promise<Transition>;
  preload(song: S): void;
  /** Ejecuta la transición. Resuelve con false si se canceló sin llegar a B. */
  run(transition: Transition): Promise<boolean>;
};

type State =
  | { step: 'idle' }
  | { step: 'loading' }
  | { step: 'ready'; transition: Transition; preloaded: boolean }
  | { step: 'running' }
  | { step: 'failed' };

export class TransitionRunner<S extends RunnerSong> {
  private state: State = { step: 'idle' };
  private pair = '';
  private token = 0;
  private recent: string[] = [];
  /** Canción a la que lleva la transición en curso. */
  nextSongId: string | null = null;

  constructor(private readonly deps: TransitionRunnerDeps<S>) {}

  get running(): boolean {
    return this.state.step === 'running';
  }

  reset(): void {
    this.token += 1;
    this.state = { step: 'idle' };
    this.pair = '';
    this.nextSongId = null;
  }

  /** true si el backend se encarga de esta unión; false si le toca al algoritmo de siempre. */
  update(current: S, next: S, time: number, duration: number): boolean {
    if (this.state.step === 'running') return true;
    const pair = `${current.id}>${next.id}`;
    if (pair !== this.pair) {
      this.reset();
      this.pair = pair;
    }
    const remaining = duration - time;

    if (this.state.step === 'idle') {
      if (time < MIN_LISTEN_S && remaining > HURRY_S) return true;
      void this.load(current, next);
      return true;
    }
    if (this.state.step === 'loading') {
      if (remaining > GIVE_UP_S) return true;
      this.token += 1; // si llega tarde, se descarta
      this.state = { step: 'failed' };
      return false;
    }
    if (this.state.step === 'failed') return false;

    const { transition } = this.state;
    const { plan } = transition;
    // Ya pasó el punto de salida (por un seek): A acaba sola.
    if (time > plan.exitAt - MIN_ROOM_S) return true;
    const lead = TransitionPlayer.firstEvent(plan) - time;
    if (!this.state.preloaded && lead <= PRELOAD_S) {
      this.state.preloaded = true;
      this.deps.preload(next);
    }
    if (lead <= RUN_LEAD_S) void this.launch(transition, next);
    return true;
  }

  private async load(current: S, next: S): Promise<void> {
    this.state = { step: 'loading' };
    const token = this.token;
    try {
      const transition = await this.deps.fetch(current, next, this.recent);
      if (token !== this.token) return;
      this.state = { step: 'ready', transition, preloaded: false };
      console.info('[DJ] plan del backend — %s en %ss (%s)', transition.plan.type, transition.plan.exitAt.toFixed(1), transition.plan.reasons.join(', '));
    } catch (err) {
      if (token !== this.token) return;
      this.state = { step: 'failed' };
      console.warn('[DJ] sin plan del backend — sigue el algoritmo de siempre', err);
    }
  }

  private async launch(transition: Transition, next: S): Promise<void> {
    this.state = { step: 'running' };
    this.nextSongId = next.id;
    const token = this.token;
    const reached = await this.deps.run(transition).catch((err) => {
      console.error('[DJ] la transición falló', err);
      return false;
    });
    if (reached) this.recent = [...this.recent, transition.plan.type].slice(-MAX_RECENT);
    // Cancelada: se queda lista para volver a salir si se sigue escuchando A.
    else if (token === this.token) this.state = { step: 'ready', transition, preloaded: true };
  }
}
