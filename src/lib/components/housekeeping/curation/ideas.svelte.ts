/**
 * Acciones sobre las playlists sugeridas.
 *
 * Lo decidido se queda en la sección donde estaba (`section`) hasta volver a
 * entrar: la caché se parchea en vez de recargarse, y la fila no salta.
 */
import { useQueryClient, type QueryClient } from '@tanstack/svelte-query';
import { SvelteMap } from 'svelte/reactivity';
import { actOnPlaylistIdea, getPlaylistIdeas, renamePlaylistIdea, type IdeaAction } from '$services/curation';
import type { PlaylistIdea } from '$types/curation';
import { CURATION_KEYS } from './decisions.svelte';

export type IdeasData = { proposing: boolean; proposeError: string | null; ideas: PlaylistIdea[] };

/** En una sola lista: así decidir cambia una idea sin moverla de sitio. */
export async function loadIdeas(): Promise<IdeasData> {
  const { proposing, proposeError = null, suggested, active, dismissed } = await getPlaylistIdeas();
  return { proposing, proposeError, ideas: [...suggested, ...active, ...dismissed] };
}

export class Ideas {
  /** Operación en marcha por idea. */
  busy = new SvelteMap<string, IdeaAction | 'rename'>();
  errors = new SvelteMap<string, string>();
  /** Sección en la que se decidió, si ya no es la de su estado. */
  #heldIn = new SvelteMap<string, PlaylistIdea['status']>();
  #client: QueryClient;

  constructor(client: QueryClient) {
    this.#client = client;
  }

  section(idea: PlaylistIdea): PlaylistIdea['status'] {
    return this.#heldIn.get(idea.key) ?? idea.status;
  }

  act(idea: PlaylistIdea, action: IdeaAction): Promise<boolean> {
    return this.#run(idea, action, () => actOnPlaylistIdea(idea.key, action));
  }

  /** Desde «Descartadas»: vuelve a «Por decidir» aunque se quitara ahora mismo. */
  async recover(idea: PlaylistIdea): Promise<void> {
    if (await this.act(idea, 'restore')) this.#heldIn.delete(idea.key);
  }

  rename(idea: PlaylistIdea, name: string): Promise<boolean> {
    return this.#run(idea, 'rename', () => renamePlaylistIdea(idea.key, name));
  }

  async #run(idea: PlaylistIdea, action: IdeaAction | 'rename', send: () => Promise<PlaylistIdea>): Promise<boolean> {
    const { key } = idea;
    if (this.busy.has(key)) return false;
    this.busy.set(key, action);
    this.errors.delete(key);
    try {
      const next = await send();
      this.#heldIn.set(key, this.section(idea));
      this.#client.setQueryData<IdeasData>(CURATION_KEYS.ideas, (d) =>
        d ? { ...d, ideas: d.ideas.map((i) => (i.key === key ? next : i)) } : d
      );
      if (idea.status === 'active' || next.status === 'active') this.#refreshLibrary(next.navidromeId ?? idea.navidromeId);
      return true;
    } catch (err) {
      this.errors.set(key, err instanceof Error ? err.message : 'No se ha podido completar la operación');
      // Pudo hacerse y perderse la respuesta: manda lo que diga el backend.
      void this.#client.invalidateQueries({ queryKey: CURATION_KEYS.ideas });
      return false;
    } finally {
      this.busy.delete(key);
    }
  }

  /** La playlist ha cambiado en Navidrome: que la vea el resto de la app. */
  #refreshLibrary(id: string | null) {
    const keys = [['library', 'playlists'], ['library-grid', 'playlists'], ['playlistsLayout'], ...(id ? [['playlist', id]] : [])];
    for (const queryKey of keys) void this.#client.invalidateQueries({ queryKey });
  }
}

export const useIdeas = () => new Ideas(useQueryClient());
