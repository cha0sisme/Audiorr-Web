/**
 * Peticiones a `/api/admin/*` (Bearer + rol admin).
 *
 * No usa `backendService.get/post` porque aquí el cuerpo del error importa:
 * trae el motivo (`{ error, code? }`) que hay que enseñar, y un 404 con cuerpo
 * JSON («canción no encontrada») no es lo mismo que un 404 pelado (backend sin
 * esta versión desplegada).
 */
import type { z } from 'zod';
import { backendService } from './BackendService.svelte';

export class AdminApiError extends Error {
  constructor(
    public status: number,
    message: string,
    /** `code` del cuerpo (o `reason` en los 409 de los bots). */
    public code: string | null,
    /** 404 sin cuerpo JSON: la ruta no existe en el backend desplegado. */
    public notDeployed: boolean
  ) {
    super(message);
    this.name = 'AdminApiError';
  }
}

export async function adminRequest<S extends z.ZodType>(
  method: 'GET' | 'POST' | 'PATCH',
  path: string,
  schema: S,
  body?: unknown
): Promise<z.output<S>> {
  const res = await backendService.authedFetch(path, {
    method,
    ...(body === undefined
      ? {}
      : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  });
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const b = (json && typeof json === 'object' ? json : {}) as Record<string, unknown>;
    const message = typeof b.error === 'string' ? b.error : `El backend respondió ${res.status}`;
    const code = typeof b.code === 'string' ? b.code : typeof b.reason === 'string' ? b.reason : null;
    throw new AdminApiError(res.status, message, code, res.status === 404 && json === null);
  }
  return schema.parse(json);
}
