import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TransitionPlayer, type TransitionChain } from './transition-player';
import type { TransitionPlan } from '$services/TransitionService';

const plan = (over: Partial<TransitionPlan> = {}): TransitionPlan => ({
  version: 't1', type: 'reverb', exitAt: 100, bDelay: 1, fadeOut: { start: -0.35, duration: 0.35 },
  highpass: null, clip: { id: 'x', start: -3, duration: 13 }, endAt: 0, reasons: [], ...over
});

function setup(p: TransitionPlan, positionA = 96) {
  const ctx = { currentTime: 50, sampleRate: 48000 } as { currentTime: number; sampleRate: number } & Record<string, unknown>;
  const param = () => ({
    value: 1, cancelScheduledValues: vi.fn(), setValueAtTime: vi.fn(), setValueCurveAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(), setTargetAtTime: vi.fn()
  });
  const sources: { start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[] = [];
  ctx.createGain = () => ({ gain: param(), connect: vi.fn((n: unknown) => n), disconnect: vi.fn() });
  ctx.createBufferSource = () => {
    const s = { start: vi.fn(), stop: vi.fn(), connect: vi.fn((n: unknown) => n) };
    sources.push(s);
    return s;
  };
  const chain = (currentTime: number) => {
    const gain = param();
    const audio = { currentTime, play: vi.fn(async () => {}), pause: vi.fn() };
    return { gain, audio, node: { audio, gain: { gain }, replayGainLinear: 0.5 } as unknown as TransitionChain };
  };
  const a = chain(positionA), b = chain(0);
  const calls = { onDone: vi.fn(), onError: vi.fn(), setFilterA: vi.fn() };
  const player = new TransitionPlayer({
    ctx: ctx as unknown as AudioContext, output: {} as AudioNode, a: a.node, b: b.node, plan: p,
    clip: { duration: 13 } as AudioBuffer, ...calls
  });
  const advance = async (to: number) => {
    ctx.currentTime = to;
    await vi.advanceTimersByTimeAsync(20);
  };
  return { player, a, b, sources, calls, advance };
}

describe('TransitionPlayer', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('programa caída, efecto y entrada en su sitio', async () => {
    const { player, a, b, sources, calls, advance } = setup(plan());
    player.start(); // la salida cae en 54
    const [curve, at, length] = a.gain.setValueCurveAtTime.mock.calls[0]!;
    expect(at).toBeCloseTo(53.65);
    expect(length).toBeCloseTo(0.35);
    expect([curve[0], curve.at(-1)]).toEqual([0.5, expect.closeTo(0)]);
    expect(sources[0]!.start).toHaveBeenCalledWith(51, 0);
    await advance(54.9);
    expect(b.audio.play).not.toHaveBeenCalled();
    await advance(54.995);
    expect(b.audio.play).toHaveBeenCalledTimes(1);
    expect(b.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0.5, expect.closeTo(55.007));
    expect(calls.onDone).not.toHaveBeenCalled();
    await advance(55.06);
    expect(calls.onDone).toHaveBeenCalledTimes(1);
  });

  it('si llega tarde, engancha el efecto por la mitad y no programa en el pasado', () => {
    const { player, a, sources } = setup(plan(), 99.8);
    player.start();
    expect(sources[0]!.start).toHaveBeenCalledWith(expect.closeTo(50), expect.closeTo(2.8));
    expect(a.gain.setValueCurveAtTime.mock.calls[0]![1]).toBeCloseTo(50);
  });

  it('final propio: filtra A poco a poco y la deja acabar', async () => {
    const { player, calls, advance } = setup(
      plan({ type: 'soft', bDelay: 0, clip: null, fadeOut: { start: 5, duration: 5 }, highpass: { hz: 160, start: 0, duration: 1.5 }, endAt: 10 })
    );
    player.start();
    await advance(53);
    expect(calls.setFilterA).not.toHaveBeenCalled();
    await advance(55);
    expect(calls.setFilterA).toHaveBeenCalled();
    await advance(63.9);
    expect(calls.onDone).not.toHaveBeenCalled();
    await advance(64);
    expect(calls.onDone).toHaveBeenCalled();
  });

  it('seguidas en el disco: no toca el volumen de A', () => {
    const { player, a } = setup(plan({ type: 'gapless', bDelay: 0, clip: null, fadeOut: { start: 0, duration: 0 } }));
    player.start();
    expect(a.gain.setValueCurveAtTime).not.toHaveBeenCalled();
    expect(a.gain.value).toBe(0.5);
  });

  it('cancelar devuelve A a su volumen, para B y calla el efecto', async () => {
    const { player, a, b, sources, calls, advance } = setup(plan());
    player.start();
    await advance(53.8);
    player.cancel();
    expect(a.gain.value).toBe(0.5);
    expect(b.audio.pause).toHaveBeenCalled();
    expect(sources[0]!.stop).toHaveBeenCalled();
    await advance(60);
    expect(calls.onDone).not.toHaveBeenCalled();
  });

  it('avisa si B no puede sonar', async () => {
    const { player, b, calls, advance } = setup(plan());
    b.audio.play.mockRejectedValue(new Error('red'));
    player.start();
    await advance(55);
    expect(calls.onError).toHaveBeenCalledTimes(1);
    await advance(60);
    expect(calls.onDone).not.toHaveBeenCalled();
  });

  it('el primer suceso puede ser la entrada de B', () => {
    expect(TransitionPlayer.firstEvent(plan())).toBe(97);
    expect(TransitionPlayer.firstEvent(plan({ bDelay: -5 }))).toBe(95);
  });
});
