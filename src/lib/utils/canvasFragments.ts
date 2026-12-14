/**
 * Ajustes enlazados de generación de Canvas (modo `random`).
 *
 * Invariante: durationSec = fragments × fragmentSec.
 * Rangos = los que impone el backend (canvas.routes.ts, POST /generate):
 *   fragments 1–8 · fragmentSec 1–5 · durationSec 3–15.
 * El backend NO exige que duración = fragmentos × segundos (en modo `loop` solo
 * usa durationSec y descarta fragments/fragmentSec), pero en `random` es lo
 * coherente: son N cortes de S segundos concatenados.
 *
 * Defaults: 5 × 3 s = 15 s.
 */

export type CanvasFragmentSettings = {
  fragments: number;
  fragmentSec: number;
  durationSec: number;
};

export const FRAGMENTS_MIN = 1;
export const FRAGMENTS_MAX = 8;
export const FRAGMENT_SEC_MIN = 1;
export const FRAGMENT_SEC_MAX = 5;
export const DURATION_MIN = 3;
export const DURATION_MAX = 15;

export const DEFAULT_CANVAS_SETTINGS: CanvasFragmentSettings = {
  fragments: 5,
  fragmentSec: 3,
  durationSec: 15
};

function clampInt(v: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, Math.round(v)));
}

function make(fragments: number, fragmentSec: number): CanvasFragmentSettings {
  return { fragments, fragmentSec, durationSec: fragments * fragmentSec };
}

/** Cambia fragmentos; la duración se recalcula. Si se sale de 3–15 s se ajustan
    los segundos por fragmento (manda el nº de fragmentos recién introducido). */
export function setFragments(
  s: CanvasFragmentSettings,
  value: number
): CanvasFragmentSettings {
  const f = clampInt(value, FRAGMENTS_MIN, FRAGMENTS_MAX, s.fragments);
  let sec = s.fragmentSec;
  if (f * sec > DURATION_MAX) sec = Math.max(FRAGMENT_SEC_MIN, Math.floor(DURATION_MAX / f));
  if (f * sec < DURATION_MIN) sec = Math.min(FRAGMENT_SEC_MAX, Math.ceil(DURATION_MIN / f));
  return make(f, sec);
}

/** Cambia segundos por fragmento; la duración se recalcula. Si se sale de 3–15 s
    se ajustan los fragmentos (manda el valor recién introducido). */
export function setFragmentSec(
  s: CanvasFragmentSettings,
  value: number
): CanvasFragmentSettings {
  const sec = clampInt(value, FRAGMENT_SEC_MIN, FRAGMENT_SEC_MAX, s.fragmentSec);
  let f = s.fragments;
  if (f * sec > DURATION_MAX) f = Math.max(FRAGMENTS_MIN, Math.floor(DURATION_MAX / sec));
  if (f * sec < DURATION_MIN) f = Math.min(FRAGMENTS_MAX, Math.ceil(DURATION_MIN / sec));
  return make(f, sec);
}

/** Cambia la duración total. Busca fragmentos × segundos == duración, prefiriendo
    el par con segundos por fragmento más cercanos a los actuales (y, a igualdad,
    más fragmentos). Hay duraciones sin par exacto en rango (11, 13): se salta al
    valor representable más cercano, preferiblemente en el sentido del cambio
    (así las flechas del input no se quedan atascadas). */
export function setDuration(
  s: CanvasFragmentSettings,
  value: number
): CanvasFragmentSettings {
  const wanted = clampInt(value, DURATION_MIN, DURATION_MAX, s.durationSec);
  const dir = wanted >= s.durationSec ? 1 : -1;
  for (let delta = 0; delta <= DURATION_MAX - DURATION_MIN; delta++) {
    const candidates = delta === 0 ? [wanted] : [wanted + dir * delta, wanted - dir * delta];
    for (const d of candidates) {
      if (d < DURATION_MIN || d > DURATION_MAX) continue;
      const pair = bestPairFor(d, s.fragmentSec);
      if (pair) return make(pair.fragments, pair.fragmentSec);
    }
  }
  return { ...DEFAULT_CANVAS_SETTINGS };
}

function bestPairFor(
  duration: number,
  preferredSec: number
): { fragments: number; fragmentSec: number } | null {
  let best: { fragments: number; fragmentSec: number } | null = null;
  for (let sec = FRAGMENT_SEC_MIN; sec <= FRAGMENT_SEC_MAX; sec++) {
    if (duration % sec !== 0) continue;
    const f = duration / sec;
    if (f < FRAGMENTS_MIN || f > FRAGMENTS_MAX) continue;
    if (
      !best ||
      Math.abs(sec - preferredSec) < Math.abs(best.fragmentSec - preferredSec) ||
      (Math.abs(sec - preferredSec) === Math.abs(best.fragmentSec - preferredSec) &&
        f > best.fragments)
    ) {
      best = { fragments: f, fragmentSec: sec };
    }
  }
  return best;
}

/** Duración libre (modo loop): solo importa durationSec, entero 3–15. */
export function setDurationFree(
  s: CanvasFragmentSettings,
  value: number
): CanvasFragmentSettings {
  return { ...s, durationSec: clampInt(value, DURATION_MIN, DURATION_MAX, s.durationSec) };
}

/** True si se cumple duración = fragmentos × segundos. */
export function isConsistent(s: CanvasFragmentSettings): boolean {
  return s.durationSec === s.fragments * s.fragmentSec;
}

/** Reconcilia ajustes que han podido quedar incoherentes (p. ej. tras editar la
    duración libre en modo loop y volver a random). Conserva la duración. */
export function reconcile(s: CanvasFragmentSettings): CanvasFragmentSettings {
  return isConsistent(s) ? s : setDuration(s, s.durationSec);
}
