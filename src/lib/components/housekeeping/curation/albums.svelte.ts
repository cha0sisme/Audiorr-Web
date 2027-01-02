/**
 * Decisiones sobre discos recomendados. Como con las canciones, lo decidido se
 * queda en su sitio con «Deshacer» y lo que entra en su lugar va al final.
 */
import { useQueryClient, type QueryClient } from '@tanstack/svelte-query';
import { SvelteSet } from 'svelte/reactivity';
import { decideAlbum, getAlbumIdeas } from '$services/curation';
import { toasts } from '$stores/toasts.svelte';
import { topUp } from '$utils/curation';
import type { AlbumIdeas, CurationDecision } from '$types/curation';
import { DOWNLOAD_KEYS } from '$components/housekeeping/downloads/keys';
import { CURATION_KEYS } from './decisions.svelte';

export class AlbumDecisions {
  #busy = new SvelteSet<string>();
  /** Lo que al marcarse se ha pedido también al bot de descargas. */
  #requested = new SvelteSet<string>();
  #client: QueryClient;

  constructor(client: QueryClient) {
    this.#client = client;
  }

  isBusy(key: string) {
    return this.#busy.has(key);
  }

  wasRequested(key: string) {
    return this.#requested.has(key);
  }

  /** `null` deshace. */
  async set(key: string, decision: CurationDecision | null): Promise<void> {
    if (this.#busy.has(key)) return;
    this.#busy.add(key);
    try {
      if (await decideAlbum(key, decision)) this.#requested.add(key);
      else this.#requested.delete(key);
      this.#client.setQueryData<AlbumIdeas>(CURATION_KEYS.albums, (d) =>
        d ? { ...d, items: d.items.map((i) => (i.key === key ? { ...i, decision } : i)) } : d
      );
      void this.#client.invalidateQueries({ queryKey: CURATION_KEYS.pendingAlbums });
      void this.#client.invalidateQueries({ queryKey: DOWNLOAD_KEYS.list });
      if (decision !== null) void this.refill();
    } catch (err) {
      toasts.error('No se ha completado', err instanceof Error ? err.message : undefined);
    } finally {
      this.#busy.delete(key);
    }
  }

  /** Trae los que han entrado, sin mover lo que ya está en pantalla. */
  async refill(): Promise<void> {
    if (!this.#client.getQueryData(CURATION_KEYS.albums)) return;
    // Si falla no se avisa: saldrán al volver a entrar.
    const fresh = await getAlbumIdeas().catch(() => null);
    if (!fresh) return;
    this.#client.setQueryData<AlbumIdeas>(CURATION_KEYS.albums, (d) => (d ? topUp(d, fresh) : d));
  }
}

export const useAlbumDecisions = () => new AlbumDecisions(useQueryClient());
