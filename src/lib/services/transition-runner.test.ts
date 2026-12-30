import { describe, expect, it, vi } from 'vitest';
import { TransitionRunner } from './transition-runner';
import type { Transition } from './TransitionService';

const A = { id: 'a' }, B = { id: 'b' }, C = { id: 'c' };
const DURATION = 200;
const transition = (over: Partial<Transition['plan']> = {}): Transition => ({
  plan: {
    version: 't1', type: 'reverb', exitAt: 190, bDelay: 1, fadeOut: { start: -0.35, duration: 0.35 },
    highpass: null, clip: { id: 'x', start: -3, duration: 13 }, endAt: 0, reasons: [], ...over
  },
  clip: null
});
const flush = () => new Promise((r) => setTimeout(r));

function setup(result: Transition | Error = transition(), reached = true) {
  const deps = {
    fetch: vi.fn(async () => {
      if (result instanceof Error) throw result;
      return result;
    }),
    preload: vi.fn(),
    run: vi.fn(async () => reached)
  };
  return { deps, runner: new TransitionRunner(deps) };
}

describe('TransitionRunner', () => {
  it('pide al poco de empezar, precarga y sale antes del primer sonido del efecto', async () => {
    const { deps, runner } = setup();
    expect(runner.update(A, B, 1, DURATION)).toBe(true);
    expect(deps.fetch).not.toHaveBeenCalled();
    runner.update(A, B, 6, DURATION);
    runner.update(A, B, 6.25, DURATION);
    await flush();
    expect(deps.fetch).toHaveBeenCalledTimes(1);
    runner.update(A, B, 150, DURATION);
    expect(deps.preload).not.toHaveBeenCalled();
    runner.update(A, B, 160, DURATION);
    runner.update(A, B, 170, DURATION);
    expect(deps.preload).toHaveBeenCalledTimes(1);
    expect(deps.run).not.toHaveBeenCalled();
    runner.update(A, B, 186, DURATION); // 190 - 3 de efecto - 1,2 de margen
    expect(deps.run).toHaveBeenCalledTimes(1);
    expect(runner.nextSongId).toBe('b');
    runner.update(A, B, 186.25, DURATION);
    await flush();
    expect(deps.run).toHaveBeenCalledTimes(1);
  });

  it('si el backend falla, cede el turno al algoritmo de siempre', async () => {
    const { runner } = setup(new Error('502'));
    runner.update(A, B, 6, DURATION);
    await flush();
    expect(runner.update(A, B, 7, DURATION)).toBe(false);
    expect(runner.update(A, B, 170, DURATION)).toBe(false);
    // la siguiente unión se vuelve a intentar
    expect(runner.update(B, C, 1, DURATION)).toBe(true);
  });

  it('si tarda demasiado, cede el turno y descarta la respuesta', async () => {
    const { deps, runner } = setup();
    let answer!: (t: Transition) => void;
    deps.fetch.mockImplementation(() => new Promise<Transition>((r) => (answer = r)));
    runner.update(A, B, 10, DURATION);
    expect(runner.update(A, B, 164, DURATION)).toBe(true);
    expect(runner.update(A, B, 166, DURATION)).toBe(false);
    answer(transition());
    await flush();
    expect(runner.update(A, B, 187, DURATION)).toBe(false);
    expect(deps.run).not.toHaveBeenCalled();
  });

  it('cambiar la siguiente canción pide otro plan y olvida el anterior', async () => {
    const { deps, runner } = setup();
    runner.update(A, B, 10, DURATION);
    await flush();
    runner.update(A, C, 187, DURATION);
    expect(deps.run).not.toHaveBeenCalled();
    expect(deps.fetch).toHaveBeenLastCalledWith(A, C, []);
  });

  it('un salto más allá de la salida deja acabar a A', async () => {
    const { deps, runner } = setup();
    runner.update(A, B, 10, DURATION);
    await flush();
    expect(runner.update(A, B, 195, DURATION)).toBe(true);
    expect(deps.run).not.toHaveBeenCalled();
  });

  it('manda el historial, sin contar las canceladas, y permite repetir tras cancelar', async () => {
    const { deps, runner } = setup(transition(), false);
    runner.update(A, B, 10, DURATION);
    await flush();
    runner.update(A, B, 186, DURATION);
    await flush();
    expect(runner.running).toBe(false);
    deps.run.mockResolvedValue(true);
    runner.update(A, B, 186.5, DURATION);
    await flush();
    expect(deps.run).toHaveBeenCalledTimes(2);
    runner.reset(); // lo hace la cola al completar
    runner.update(B, C, 10, DURATION);
    expect(deps.fetch).toHaveBeenLastCalledWith(B, C, ['reverb']);
  });
});
