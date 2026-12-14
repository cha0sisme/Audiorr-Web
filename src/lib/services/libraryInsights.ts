/**
 * Escuchas agregadas para la sección Biblioteca del Housekeeping.
 *
 * Fuente real: `GET /api/admin/library-insights?days=<n>` (admin). Mientras
 * el backend no lo exponga (404), devolvemos `null` y la vista cae a datos de
 * ejemplo marcados como tales.
 */
import { backendService } from './BackendService.svelte';
import { LibraryInsightsSchema, type LibraryInsights } from '$types/library-insights';

export async function getLibraryInsights(days: number): Promise<LibraryInsights | null> {
  return backendService.get(`/api/admin/library-insights?days=${days}`, LibraryInsightsSchema);
}
