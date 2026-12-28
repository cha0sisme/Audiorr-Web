/**
 * Sesión de trabajo de Curaduría › Selección. Vive fuera de la página para que
 * ir a escuchar un disco y volver no pierda las marcas ni lo ya resuelto.
 */
import { SvelteMap } from 'svelte/reactivity';
import type { ApprovalResult } from '$types/curation';

export type AlbumOutcome =
  | { kind: 'skipped' }
  /** `closed` = plegado. Abierto solo mientras queden canciones con error. */
  | { kind: 'approved'; count: number; batchIds: string[]; closed: boolean };

class SelectionSession {
  /** Marcas que el usuario ha cambiado respecto a la propuesta. */
  picks = new SvelteMap<string, boolean>();
  /** Último resultado por canción (aprobada o con error). */
  results = new SvelteMap<string, ApprovalResult>();
  /** Discos que el backend ya no lista pero la pantalla conserva. */
  outcomes = new SvelteMap<string, AlbumOutcome>();
  /** null = el valor por defecto del backend. */
  playCount = $state<number | null>(null);

  forget(album: { albumId: string; tracks: { songId: string }[] }) {
    this.outcomes.delete(album.albumId);
    for (const t of album.tracks) this.results.delete(t.songId);
  }
}

export const selectionSession = new SelectionSession();
