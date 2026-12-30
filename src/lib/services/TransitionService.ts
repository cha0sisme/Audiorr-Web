/**
 * TransitionService — cliente del decisor de transiciones del backend.
 *
 * El backend decide cómo pasar de una canción a otra y entrega hecho el sonido
 * del efecto; aquí no hay criterio musical. Mismo contrato para web, iOS y
 * Android: `POST /api/transition/plan` + `GET /api/transition/clip/:id`.
 */

import { z } from 'zod';
import { backendService } from './BackendService.svelte';

const RampSchema = z.object({ start: z.number(), duration: z.number().nonnegative() });

/** Tiempos en segundos respecto a `exitAt`, que es un segundo de A. */
export const TransitionPlanSchema = z.object({
  version: z.string(),
  /** Solo informativo e historial: lo que hay que hacer está en el resto de campos. */
  type: z.string(),
  exitAt: z.number().nonnegative(),
  /** Cuándo arranca B, siempre desde su segundo 0. */
  bDelay: z.number(),
  /** Volumen de A de 1 a 0. */
  fadeOut: RampSchema,
  highpass: RampSchema.extend({ hz: z.number().positive() }).nullable(),
  /** Efecto ya mezclado: se reproduce encima, a ganancia 1. */
  clip: z.object({ id: z.string(), start: z.number(), duration: z.number() }).nullable(),
  /** Cuándo pasa a ser B la canción actual. */
  endAt: z.number(),
  reasons: z.array(z.string())
});

export type TransitionPlan = z.infer<typeof TransitionPlanSchema>;

export type TransitionSong = { id: string; gainDb: number };

export type Transition = { plan: TransitionPlan; clip: ArrayBuffer | null };

/** Pide el plan y descarga el efecto. Lanza si no hay plan; sin efecto, sigue sin él. */
export async function fetchTransition(
  from: TransitionSong,
  to: TransitionSong,
  recent: readonly string[]
): Promise<Transition> {
  const plan = await backendService.post(
    '/api/transition/plan',
    { from, to, recent },
    TransitionPlanSchema
  );
  if (!plan.clip) return { plan, clip: null };
  const res = await backendService.authedFetch(`/api/transition/clip/${plan.clip.id}`);
  return { plan, clip: res.ok ? await res.arrayBuffer() : null };
}
