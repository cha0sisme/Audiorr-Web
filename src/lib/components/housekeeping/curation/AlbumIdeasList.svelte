<script lang="ts">
  /** Discos recomendados, separados por origen. El backend repone los decididos. */
  import { createQuery, useQueryClient } from '@tanstack/svelte-query';
  import AdminStatusPill from '$components/housekeeping/AdminStatusPill.svelte';
  import { useDownloads } from '$components/housekeeping/downloads/downloads.svelte';
  import { getAlbumIdeas, getTrends } from '$services/curation';
  import { loadError, topUp } from '$utils/curation';
  import type { AlbumIdeas } from '$types/curation';
  import AlbumIdeaCard from './AlbumIdeaCard.svelte';
  import ListState from './ListState.svelte';
  import { useAlbumDecisions } from './albums.svelte';
  import { CURATION_KEYS } from './decisions.svelte';

  const decisions = useAlbumDecisions();
  const downloads = useDownloads();
  const client = useQueryClient();
  /** Al entrar se empieza de cero; después, lo que hay en pantalla no se mueve. */
  let entered = false;

  const albumsQ = createQuery(() => ({
    queryKey: CURATION_KEYS.albums,
    queryFn: async () => {
      const fresh = await getAlbumIdeas();
      const shown = entered ? client.getQueryData<AlbumIdeas>(CURATION_KEYS.albums) : undefined;
      entered = true;
      return shown ? topUp(shown, fresh) : fresh;
    },
    staleTime: Infinity,
    refetchOnMount: 'always' as const,
    retry: false,
    // Vacía puede ser que la primera búsqueda aún no haya empezado.
    refetchInterval: (q) => {
      const d = q.state.data;
      return d?.scanning ? 10_000 : d?.items.length === 0 ? 30_000 : false;
    }
  }));
  // La lista de géneros solo viene con las tendencias. Sin ella no se muestran.
  const labelsQ = createQuery(() => ({
    queryKey: CURATION_KEYS.genreLabels,
    queryFn: async () => (await getTrends({ limit: 1 })).genres,
    staleTime: Infinity,
    retry: false
  }));

  const data = $derived(albumsQ.data);
  const groups = $derived(
    [
      { origin: 'artist', title: 'De tus artistas' },
      { origin: 'related', title: 'Artistas nuevos' }
    ]
      .map((g) => ({ ...g, items: (data?.items ?? []).filter((i) => i.origin === g.origin) }))
      .filter((g) => g.items.length > 0)
  );
  const labelOf = (id: string | null) => labelsQ.data?.find((g) => g.id === id)?.label ?? null;
</script>

{#if !data}
  <ListState
    error={albumsQ.isError ? loadError(albumsQ.error, 'No se han podido leer los discos recomendados.') : null}
    retrying={albumsQ.isFetching}
    onRetry={() => albumsQ.refetch()}
  />
{:else if groups.length === 0}
  <div class="none">
    {#if data.scanning}
      <AdminStatusPill tone="running" label="Buscando discos" />
      <p>Van apareciendo poco a poco. Recorrer toda la biblioteca lleva varias noches.</p>
    {:else}
      <p>{data.scanError ? `No se han podido buscar discos: ${data.scanError}` : 'No quedan discos por recomendar.'}</p>
    {/if}
  </div>
{:else}
  <p class="note">Al decidir uno entra otro. Los que no decidas cambian cada lunes.</p>
  {#if data.scanning}
    <div><AdminStatusPill tone="running" label="Buscando más discos" /></div>
  {:else if data.scanError}
    <p class="note">La última búsqueda no ha terminado: {data.scanError}</p>
  {/if}
  {#each groups as group (group.origin)}
    <section>
      <h4>{group.title}</h4>
      <ul>
        {#each group.items as album (album.key)}
          <AlbumIdeaCard {album} genre={labelOf(album.genre)} {decisions} {downloads} />
        {/each}
      </ul>
    </section>
  {/each}
{/if}

<style>
  .note, .none p { margin: 0; font-size: var(--text-sm); color: var(--text-secondary); }
  .none { display: flex; flex-direction: column; align-items: center; gap: var(--space-3); padding: var(--space-8) 0; text-align: center; }
  h4 { margin: var(--space-2) 0 var(--space-4); font-size: var(--text-sm); font-weight: 600; color: var(--text-secondary); }
  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 380px), 1fr));
    gap: var(--space-8) var(--space-6);
    list-style: none;
    margin: 0;
    padding: 0;
  }
</style>
