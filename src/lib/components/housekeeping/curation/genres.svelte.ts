/**
 * Acciones sobre los géneros sugeridos.
 *
 * El disco decidido se queda en su sitio: la caché se parchea en vez de
 * recargarse. Aceptar responde antes de terminar, así que después se pregunta
 * hasta que el disco deja de estar en `applying`.
 */
import { useQueryClient, type QueryClient } from '@tanstack/svelte-query';
import { SvelteMap } from 'svelte/reactivity';
import { acceptGenres, getGenreIdeas, setGenresDismissed, undoGenres } from '$services/curation';
import { toasts } from '$stores/toasts.svelte';
import { genreAlbums, moveGenreIdea, readGenreUndo, type GenreData } from '$utils/curation';
import type { GenreIdea, GenrePage, GenreStatus, GenreSuggestion } from '$types/curation';
import { CURATION_KEYS } from './decisions.svelte';

export class GenreIdeas {
  /** Operación en marcha, por disco o por lote del historial. */
  busy = new SvelteMap<string, 'accept' | 'dismiss' | 'restore' | 'undo'>();
  errors = new SvelteMap<string, string>();
  /** Casillas cambiadas a mano respecto a la propuesta. */
  #picks = new SvelteMap<string, boolean>();
  /** Lotes escritos desde aquí, para deshacer sin pasar por el historial. */
  #batches = new SvelteMap<string, string[]>();
  #settling = false;
  #client: QueryClient;

  constructor(client: QueryClient) {
    this.#client = client;
  }

  /** Lo menos seguro no se marca solo. */
  picked(idea: GenreIdea, s: GenreSuggestion): boolean {
    return this.#picks.get(`${idea.albumId} ${s.genre}`) ?? s.confidence === 'high';
  }
  pick(idea: GenreIdea, s: GenreSuggestion, on: boolean) {
    this.#picks.set(`${idea.albumId} ${s.genre}`, on);
  }
  canUndo(idea: GenreIdea): boolean {
    return (this.#batches.get(idea.albumId)?.length ?? 0) > 0;
  }

  accept(idea: GenreIdea): Promise<void> {
    const genres = idea.suggestions.filter((s) => this.picked(idea, s)).map((s) => s.genre);
    return this.#run(idea.albumId, 'accept', async () => {
      const { batchId } = await acceptGenres(idea.albumId, genres);
      this.#batches.set(idea.albumId, [...(this.#batches.get(idea.albumId) ?? []), batchId]);
      this.#move(idea.albumId, idea.status, 'applying');
    });
  }

  dismiss(idea: GenreIdea): Promise<void> {
    return this.#run(idea.albumId, 'dismiss', async () => {
      await setGenresDismissed(idea.albumId, true);
      this.#move(idea.albumId, idea.status, 'dismissed');
    });
  }

  restore(idea: GenreIdea): Promise<void> {
    return this.#run(idea.albumId, 'restore', async () => {
      await setGenresDismissed(idea.albumId, false);
      this.#move(idea.albumId, 'dismissed', 'suggested');
    });
  }

  /** Del último al primero: el backend no deja deshacer uno con otro encima. */
  undo(idea: GenreIdea): Promise<void> {
    return this.#run(idea.albumId, 'undo', async () => {
      for (const batchId of [...(this.#batches.get(idea.albumId) ?? [])].reverse()) {
        const read = readGenreUndo(await undoGenres(batchId));
        if (!read.ok) {
          toasts.error(read.title, read.detail);
          return;
        }
        this.#batches.set(idea.albumId, (this.#batches.get(idea.albumId) ?? []).filter((b) => b !== batchId));
      }
      this.#move(idea.albumId, idea.status, 'dismissed');
      toasts.success('Géneros quitados', 'El disco queda en Descartados.');
    });
  }

  /** Desde el historial. */
  undoBatch(batchId: string, albumId: string): Promise<void> {
    return this.#run(batchId, 'undo', async () => {
      const read = readGenreUndo(await undoGenres(batchId));
      if (!read.ok) toasts.error(read.title, read.detail);
      else this.#batches.set(albumId, (this.#batches.get(albumId) ?? []).filter((b) => b !== batchId));
      // El disco puede no estar en pantalla, o seguir con otro cambio encima.
      await this.#client.invalidateQueries({ queryKey: CURATION_KEYS.genres });
      void this.#client.invalidateQueries({ queryKey: CURATION_KEYS.genreStatus });
    });
  }

  /** ¿Han terminado los que se estaban escribiendo? */
  async settle(): Promise<void> {
    // Dos a la vez moverían el mismo disco dos veces.
    if (this.#settling) return;
    this.#settling = true;
    try {
      await this.#settle();
    } finally {
      this.#settling = false;
    }
  }

  async #settle(): Promise<void> {
    const writing = genreAlbums(this.#client.getQueryData<GenreData>(CURATION_KEYS.genres)).filter((i) => i.status === 'applying');
    if (writing.length === 0) return;
    const still = new Set((await getGenreIdeas('applying')).items.map((i) => i.albumId));
    const finished = writing.filter((i) => !still.has(i.albumId));
    if (finished.length === 0) return;
    const partial = new Set((await getGenreIdeas('partial')).items.map((i) => i.albumId));
    for (const i of finished) this.#move(i.albumId, 'applying', partial.has(i.albumId) ? 'partial' : 'applied');
    void this.#client.invalidateQueries({ queryKey: CURATION_KEYS.genreHistory });
  }

  async #run(id: string, action: 'accept' | 'dismiss' | 'restore' | 'undo', fn: () => Promise<void>): Promise<void> {
    if (this.busy.has(id)) return;
    this.busy.set(id, action);
    this.errors.delete(id);
    try {
      await fn();
    } catch (err) {
      this.errors.set(id, err instanceof Error ? err.message : 'No se ha podido completar la operación');
    } finally {
      this.busy.delete(id);
      void this.#client.invalidateQueries({ queryKey: CURATION_KEYS.genreHistory });
      void this.#client.invalidateQueries({ queryKey: CURATION_KEYS.genresDismissed });
    }
  }

  #move(albumId: string, from: GenreStatus, to: GenreStatus) {
    this.#client.setQueryData<GenreData>(CURATION_KEYS.genres, (d) =>
      // Uno recuperado que no está en pantalla no cambia esta lista: es «nuevo».
      d && genreAlbums(d).some((i) => i.albumId === albumId)
        ? { ...d, pages: d.pages.map((p) => moveGenreIdea(p, albumId, from, to)) }
        : d
    );
    this.#client.setQueryData<GenrePage>(CURATION_KEYS.genreStatus, (d) => (d ? moveGenreIdea(d, albumId, from, to) : d));
    // Descarta una lectura en marcha: traería los totales de antes.
    void this.#client.invalidateQueries({ queryKey: CURATION_KEYS.genreStatus });
  }
}

export const useGenreIdeas = () => new GenreIdeas(useQueryClient());
