import { describe, it, expect } from 'vitest';
import {
  DEFAULT_CANVAS_SETTINGS,
  isConsistent,
  reconcile,
  setDuration,
  setDurationFree,
  setFragments,
  setFragmentSec,
  type CanvasFragmentSettings
} from './canvasFragments';

const D = DEFAULT_CANVAS_SETTINGS;

function ok(s: CanvasFragmentSettings) {
  expect(isConsistent(s)).toBe(true);
  expect(s.fragments).toBeGreaterThanOrEqual(1);
  expect(s.fragments).toBeLessThanOrEqual(8);
  expect(s.fragmentSec).toBeGreaterThanOrEqual(1);
  expect(s.fragmentSec).toBeLessThanOrEqual(5);
  expect(s.durationSec).toBeGreaterThanOrEqual(3);
  expect(s.durationSec).toBeLessThanOrEqual(15);
}

describe('canvasFragments', () => {
  it('defaults 5 × 3 = 15', () => {
    expect(D).toEqual({ fragments: 5, fragmentSec: 3, durationSec: 15 });
    ok(D);
  });

  it('bajar fragmentos baja la duración', () => {
    expect(setFragments(D, 4)).toEqual({ fragments: 4, fragmentSec: 3, durationSec: 12 });
  });

  it('subir fragmentos pasando de 15 s reduce los segundos por fragmento', () => {
    expect(setFragments(D, 6)).toEqual({ fragments: 6, fragmentSec: 2, durationSec: 12 });
    expect(setFragments(D, 8)).toEqual({ fragments: 8, fragmentSec: 1, durationSec: 8 });
  });

  it('fragmentos a 1 sube los segundos para llegar a 3 s', () => {
    expect(setFragments({ fragments: 2, fragmentSec: 1, durationSec: 2 }, 1)).toEqual({
      fragments: 1,
      fragmentSec: 3,
      durationSec: 3
    });
  });

  it('segundos por fragmento recalcula duración', () => {
    expect(setFragmentSec({ fragments: 3, fragmentSec: 2, durationSec: 6 }, 4)).toEqual({
      fragments: 3,
      fragmentSec: 4,
      durationSec: 12
    });
  });

  it('segundos por fragmento fuera de duración ajusta fragmentos', () => {
    expect(setFragmentSec(D, 5)).toEqual({ fragments: 3, fragmentSec: 5, durationSec: 15 });
    expect(setFragmentSec({ fragments: 1, fragmentSec: 3, durationSec: 3 }, 1)).toEqual({
      fragments: 3,
      fragmentSec: 1,
      durationSec: 3
    });
  });

  it('duración ajusta fragmentos manteniendo los segundos si se puede', () => {
    expect(setDuration(D, 12)).toEqual({ fragments: 4, fragmentSec: 3, durationSec: 12 });
    expect(setDuration(D, 9)).toEqual({ fragments: 3, fragmentSec: 3, durationSec: 9 });
  });

  it('duración que no encaja con los segundos actuales cambia los segundos', () => {
    expect(setDuration(D, 10)).toEqual({ fragments: 5, fragmentSec: 2, durationSec: 10 });
    expect(setDuration({ fragments: 5, fragmentSec: 3, durationSec: 15 }, 4)).toEqual({
      fragments: 2,
      fragmentSec: 2,
      durationSec: 4
    });
  });

  it('duración sin par exacto salta en el sentido del cambio', () => {
    expect(setDuration(setDuration(D, 12), 13).durationSec).toBe(14);
    expect(setDuration(D, 13).durationSec).toBe(12);
    expect(setDuration(setDuration(D, 12), 11).durationSec).toBe(10);
  });

  it('clamp a 3–15', () => {
    expect(setDuration(D, 99).durationSec).toBe(15);
    expect(setDuration(D, 0).durationSec).toBe(3);
  });

  it('invariante en todo el espacio de entradas', () => {
    for (let v = -2; v <= 20; v++) {
      for (const base of [D, { fragments: 1, fragmentSec: 3, durationSec: 3 }, { fragments: 8, fragmentSec: 1, durationSec: 8 }]) {
        ok(setFragments(base, v));
        ok(setFragmentSec(base, v));
        ok(setDuration(base, v));
      }
    }
  });

  it('NaN no rompe', () => {
    expect(setFragments(D, NaN)).toEqual(D);
  });

  it('duración libre (loop) y reconcile', () => {
    const free = setDurationFree(D, 11);
    expect(free).toEqual({ fragments: 5, fragmentSec: 3, durationSec: 11 });
    expect(isConsistent(free)).toBe(false);
    ok(reconcile(free));
    expect(reconcile(D)).toBe(D);
  });
});
