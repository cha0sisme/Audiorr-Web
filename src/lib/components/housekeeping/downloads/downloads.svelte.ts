import { useQueryClient, type QueryClient } from '@tanstack/svelte-query';
import { SvelteSet } from 'svelte/reactivity';
import { CURATION_KEYS } from '$components/housekeeping/curation/decisions.svelte';
import { commandDownload, getDownloads, requestDownload, type DownloadOrder } from '$services/downloads';
import { toasts } from '$stores/toasts.svelte';
import { pollEvery } from '$utils/downloads';
import type { Download, DownloadsPage } from '$types/downloads';
import { DOWNLOAD_KEYS } from './keys';


export const DOWNLOADS_PAGE = 50;

/** La pantalla y la fila de Bots: se actualiza sola mientras hay algo en marcha. */
export const downloadsQuery = (limit = DOWNLOADS_PAGE) => ({
  queryKey: [...DOWNLOAD_KEYS.list, limit],
  queryFn: () => getDownloads(limit),
  staleTime: 5_000,
  retry: false,
  refetchInterval: (q: { state: { data?: DownloadsPage | undefined } }) => pollEvery(q.state.data?.items ?? [], new Date())
});

/** Los botones de Curaduría: hay muchos a la vez y no les hace falta ir preguntando. */
export const downloadsOnceQuery = () => ({ ...downloadsQuery(), staleTime: 60_000, refetchInterval: false as const });

export const orderId = (o: Pick<DownloadOrder, 'kind' | 'artist' | 'title'>) => JSON.stringify([o.kind, o.artist, o.title]);

export class Downloads {
  /** Id de la descarga, u `orderId` de lo que se está pidiendo. */
  busy = new SvelteSet<number | string>();
  /** Pedido desde esta pantalla. */
  asked = new SvelteSet<string>();
  #client: QueryClient;

  constructor(client: QueryClient) {
    this.#client = client;
  }

  request = (order: DownloadOrder): Promise<boolean> =>
    this.#do(orderId(order), 'No se ha podido pedir', async () => {
      await requestDownload(order);
      this.asked.add(orderId(order));
    });

  cancel = (d: Download) => this.#do(d.id, 'No se ha podido cancelar', () => commandDownload(d.id, 'cancel'));
  retry = (d: Download) => this.#do(d.id, 'No se ha podido reintentar', () => commandDownload(d.id, 'retry'));
  again = (d: Download) =>
    this.#do(d.id, 'No se ha podido pedir', () =>
      requestDownload({ kind: d.kind, artist: d.artist, title: d.title, format: d.wanted, force: true })
    );

  async #do(id: number | string, failed: string, fn: () => Promise<unknown>): Promise<boolean> {
    if (this.busy.has(id)) return false;
    this.busy.add(id);
    try {
      await fn();
      return true;
    } catch (err) {
      toasts.error(failed, err instanceof Error ? err.message : undefined);
      return false;
    } finally {
      // También si falla: cancelar puede quedar a medias.
      await refreshDownloads(this.#client);
      this.busy.delete(id);
    }
  }
}

export async function refreshDownloads(client: QueryClient): Promise<void> {
  // Cada pendiente de Curaduría lleva dentro su descarga.
  const keys = [DOWNLOAD_KEYS.list, CURATION_KEYS.pending, CURATION_KEYS.pendingAlbums];
  await Promise.all(keys.map((queryKey) => client.invalidateQueries({ queryKey })));
}

export const useDownloads = () => new Downloads(useQueryClient());
