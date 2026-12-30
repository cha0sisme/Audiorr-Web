/**
 * TransitionPlayer — ejecuta un plan de transición del backend.
 *
 * Volumen y efecto se programan en el reloj del AudioContext; el arranque de B
 * depende de `<audio>.play()`, que no admite hora, así que se le da un pequeño
 * adelanto. Recibe los nodos del AudioEngine, no los crea.
 */

import { calcHighpass, PASSTHROUGH, type BiquadCoefficients } from './BiquadCoefficients';
import type { TransitionPlan } from '$services/TransitionService';

/** Lo que tarda `<audio>.play()` en sonar con la canción ya cargada. */
const PLAY_LEAD_S = 0.01;
const B_FADE_IN_S = 0.012;
const HIGHPASS_FROM_HZ = 20;
const TICK_MS = 16;
const CURVE_POINTS = 64;

export type TransitionChain = { audio: HTMLAudioElement; gain: GainNode; replayGainLinear: number };

export type TransitionPlayerArgs = {
  ctx: AudioContext;
  output: AudioNode;
  a: TransitionChain;
  b: TransitionChain;
  plan: TransitionPlan;
  clip: AudioBuffer | null;
  setFilterA(coeffs: BiquadCoefficients): void;
  /** B ya suena y A ha terminado. */
  onDone(): void;
  onError(err: unknown): void;
};

export class TransitionPlayer {
  private readonly exitTime: number;
  private readonly startB: number;
  private readonly endTime: number;
  private timer: ReturnType<typeof setInterval> | undefined;
  private clipSource: AudioBufferSourceNode | undefined;
  private clipGain: GainNode | undefined;
  private bStarted = false;
  private finished = false;

  constructor(private readonly args: TransitionPlayerArgs) {
    const { ctx, a, plan } = args;
    const now = ctx.currentTime;
    this.exitTime = now + (plan.exitAt - a.audio.currentTime);
    this.startB = Math.max(now + PLAY_LEAD_S, this.exitTime + plan.bDelay);
    this.endTime = Math.max(this.exitTime + plan.endAt, this.startB + 0.05);
  }

  /** Primer segundo de A en el que ocurre algo. */
  static firstEvent(plan: TransitionPlan): number {
    return (
      plan.exitAt +
      Math.min(0, plan.bDelay, plan.fadeOut.start, plan.clip?.start ?? 0, plan.highpass?.start ?? 0)
    );
  }

  start(): void {
    this.fadeOutA();
    this.playClip();
    const { b } = this.args;
    if (b.audio.currentTime !== 0) b.audio.currentTime = 0;
    b.gain.gain.cancelScheduledValues(0);
    b.gain.gain.value = 0;
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  /** ¿Suena ya B? Decide si una pausa a mitad se queda en A o pasa a B. */
  get entered(): boolean {
    return this.bStarted;
  }

  /** Termina ya: B pasa a sonar a su volumen y el efecto se apaga. */
  finishNow(): void {
    this.stopClip();
    this.done();
  }

  /** Deshace la transición y deja A como estaba. */
  cancel(): void {
    if (this.finished) return;
    this.finished = true;
    clearInterval(this.timer);
    this.stopClip();
    const { a, b, setFilterA } = this.args;
    a.gain.gain.cancelScheduledValues(0);
    a.gain.gain.value = a.replayGainLinear;
    b.gain.gain.cancelScheduledValues(0);
    b.gain.gain.value = 0;
    b.audio.pause();
    setFilterA(PASSTHROUGH);
  }

  /** Calla el efecto con una caída corta. Sirve también cuando su cola sigue sobre B. */
  stopClip(): void {
    const source = this.clipSource;
    if (!source || !this.clipGain) return;
    this.clipSource = undefined;
    const now = this.args.ctx.currentTime;
    this.clipGain.gain.setTargetAtTime(0, now, 0.015);
    source.stop(now + 0.1);
  }

  private fadeOutA(): void {
    const { ctx, a, plan } = this.args;
    const level = a.replayGainLinear;
    const gain = a.gain.gain;
    const end = this.exitTime + plan.fadeOut.start + plan.fadeOut.duration;
    const start = Math.max(ctx.currentTime, this.exitTime + plan.fadeOut.start);
    gain.cancelScheduledValues(0);
    gain.value = level;
    // Sin caída: A llega a su final por sí sola.
    if (plan.fadeOut.duration === 0) return;
    if (end - start < 0.005) {
      gain.setValueAtTime(0, start);
      return;
    }
    const curve = Float32Array.from(
      { length: CURVE_POINTS },
      (_, i) => level * Math.cos(((i / (CURVE_POINTS - 1)) * Math.PI) / 2) ** 2
    );
    gain.setValueCurveAtTime(curve, start, end - start);
  }

  private playClip(): void {
    const { ctx, output, plan, clip } = this.args;
    if (!clip || !plan.clip) return;
    const at = this.exitTime + plan.clip.start;
    const late = Math.max(0, ctx.currentTime - at);
    if (late >= clip.duration) return;
    const gain = ctx.createGain();
    const source = ctx.createBufferSource();
    source.buffer = clip;
    source.connect(gain).connect(output);
    source.onended = () => {
      gain.disconnect();
      if (this.clipSource === source) this.clipSource = undefined;
    };
    source.start(at + late, late);
    this.clipSource = source;
    this.clipGain = gain;
  }

  private tick(): void {
    const { ctx, plan, setFilterA } = this.args;
    const now = ctx.currentTime;
    if (!this.bStarted && now >= this.startB - PLAY_LEAD_S) this.playB();
    if (plan.highpass) {
      const since = now - (this.exitTime + plan.highpass.start);
      if (since > 0) {
        const p = plan.highpass.duration > 0 ? Math.min(1, since / plan.highpass.duration) : 1;
        const hz = HIGHPASS_FROM_HZ * (plan.highpass.hz / HIGHPASS_FROM_HZ) ** p;
        setFilterA(calcHighpass(hz, Math.SQRT1_2, ctx.sampleRate));
      }
    }
    if (now >= this.endTime) this.done();
  }

  private playB(): void {
    this.bStarted = true;
    const { b, ctx, onError } = this.args;
    const gain = b.gain.gain;
    // Se abre ya, no en `startB`: si `play()` arranca antes, no se pierde el primer golpe.
    gain.setValueAtTime(0, ctx.currentTime);
    gain.linearRampToValueAtTime(b.replayGainLinear, ctx.currentTime + B_FADE_IN_S);
    b.audio.play().catch((err: unknown) => {
      if (this.finished) return;
      this.finished = true;
      clearInterval(this.timer);
      this.stopClip();
      onError(err);
    });
  }

  private done(): void {
    if (this.finished) return;
    this.finished = true;
    clearInterval(this.timer);
    this.args.onDone();
  }
}
