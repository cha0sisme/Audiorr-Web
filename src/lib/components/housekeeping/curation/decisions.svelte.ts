/**
 * Decisiones sobre canciones (pendiente / descartada / ya la tengo).
 *
 * La canción decidida NO desaparece al momento: se queda en su sitio con
 * «Deshacer», y el backend deja de devolverla en la siguiente carga. Por eso
 * se parchea la caché en vez de invalidarla.
 */
import { useQueryClient, type QueryClient } from '@tanstack/svelte-query';
import { SvelteSet } from 'svelte/reactivity';
import { decide, getRecommendations, type DecisionTarget } from '$services/curation';
import { toasts } from '$stores/toasts.svelte';
import { topUp } from '$utils/curation';
import { DOWNLOAD_KEYS } from '$components/housekeeping/downloads/keys';
import type {
  CurationDecision,
  PendingItem,
  RecommendationsResponse,
  TrendsResponse
} from '$types/curation';

export const CURATION_KEYS = {
  trends: ['hk-curation', 'trends'],
  recommendations: ['hk-curation', 'recommendations'],
  pending: ['hk-curation', 'pending'],
  albums: ['hk-curation', 'albums'],
  pendingAlbums: ['hk-curation', 'pending-albums'],
  genreLabels: ['hk-curation', 'genre-labels'],
  bot: ['hk-curation', 'bot'],
  selection: ['hk-curation', 'selection'],
  history: ['hk-curation', 'history'],
  genres: ['hk-curation', 'genres'],
  genreStatus: ['hk-curation', 'genre-status'],
  genreHistory: ['hk-curation', 'genre-history'],
  genresDismissed: ['hk-curation', 'genres-dismissed'],
  ideas: ['hk-curation', 'ideas'],
  ideaPreview: ['hk-curation', 'idea-preview']
} as const;

type Song = { title: string; artist: string };

export class Decisions {
  #busy = new SvelteSet<string>();
  /** Lo que al marcarse se ha pedido también al bot de descargas. */
  #requested = new SvelteSet<string>();
  /** Lo que había antes de decidir: deshacer un descarte de algo que estaba en
      pendientes lo devuelve a pendientes. */
  #previous = new Map<string, CurationDecision | null>();
  #client: QueryClient;

  constructor(client: QueryClient) {
    this.#client = client;
  }

  isBusy(target: DecisionTarget) {
    return this.#busy.has(JSON.stringify(target));
  }

  wasRequested(target: DecisionTarget) {
    return this.#requested.has(JSON.stringify(target));
  }

  async set(target: DecisionTarget, song: Song, current: CurationDecision | null, next: CurationDecision) {
    if (await this.#send(target, song, next)) this.#previous.set(JSON.stringify(target), current);
  }

  async undo(target: DecisionTarget, song: Song) {
    const id = JSON.stringify(target);
    if (await this.#send(target, song, this.#previous.get(id) ?? null)) this.#previous.delete(id);
  }

  /** Lo marcado antes de que existiera el bot no se llegó a pedir. */
  async download(item: PendingItem) {
    await this.#send({ key: item.key }, item, 'pending');
  }

  async removePending(item: PendingItem) {
    await this.#send({ key: item.key }, item, null);
  }

  async #send(target: DecisionTarget, song: Song, decision: CurationDecision | null): Promise<boolean> {
    const id = JSON.stringify(target);
    if (this.#busy.has(id)) return false;
    this.#busy.add(id);
    try {
      if (await decide(target, decision)) this.#requested.add(id);
      else this.#requested.delete(id);
      this.#patch(song, decision);
      void this.#client.invalidateQueries({ queryKey: CURATION_KEYS.pending });
      void this.#client.invalidateQueries({ queryKey: DOWNLOAD_KEYS.list });
      if (decision !== null) void this.#topUp(song);
      return true;
    } catch (err) {
      toasts.error('No se ha completado', err instanceof Error ? err.message : undefined);
      return false;
    } finally {
      this.#busy.delete(id);
    }
  }

  /** Al decidir una recomendación entra otra en su lugar. */
  async #topUp(song: Song) {
    const key = CURATION_KEYS.recommendations;
    const shown = this.#client.getQueryData<RecommendationsResponse>(key);
    if (!shown?.items.some((i) => i.title === song.title && i.artist === song.artist)) return;
    // Si falla no se avisa: la decisión está guardada y saldrá al volver a entrar.
    const fresh = await getRecommendations().catch(() => null);
    if (!fresh) return;
    this.#client.setQueryData<RecommendationsResponse>(key, (d) => (d ? topUp(d, fresh) : d));
  }

  /** Por título y artista: la misma canción puede estar en Tendencias (con id),
      en Recomendaciones (con clave) y en varios filtros de género a la vez. */
  #patch(song: Song, decision: CurationDecision | null) {
    const apply = <T extends Song & { decision: CurationDecision | null }>(items: T[]) =>
      items.map((i) => (i.title === song.title && i.artist === song.artist ? { ...i, decision } : i));
    this.#client.setQueriesData<TrendsResponse>({ queryKey: CURATION_KEYS.trends }, (d) =>
      d ? { ...d, items: apply(d.items) } : d
    );
    this.#client.setQueriesData<RecommendationsResponse>(
      { queryKey: CURATION_KEYS.recommendations },
      (d) => (d ? { ...d, items: apply(d.items) } : d)
    );
  }
}

export const useDecisions = () => new Decisions(useQueryClient());
