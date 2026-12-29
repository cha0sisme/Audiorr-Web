<script lang="ts">
  /** «Descartados · N»: discos a los que no se les quiere añadir nada. */
  import { createInfiniteQuery } from '@tanstack/svelte-query';
  import Button from '$components/shared/Button.svelte';
  import DetailDrawer from '$components/housekeeping/DetailDrawer.svelte';
  import { getGenreIdeas } from '$services/curation';
  import { genreAlbums, loadError } from '$utils/curation';
  import type { GenrePage } from '$types/curation';
  import { CURATION_KEYS } from './decisions.svelte';
  import type { GenreIdeas } from './genres.svelte';

  let { ideas, count }: { ideas: GenreIdeas; count: number } = $props();
  let open = $state(false);

  const listQ = createInfiniteQuery(() => ({
    queryKey: CURATION_KEYS.genresDismissed,
    queryFn: ({ pageParam }: { pageParam: number }) => getGenreIdeas('dismissed', pageParam),
    initialPageParam: 0,
    getNextPageParam: (last: GenrePage, pages: GenrePage[]) => {
      const loaded = pages.reduce((n, p) => n + p.items.length, 0);
      return last.items.length > 0 && loaded < last.totals.dismissed ? loaded : undefined;
    },
    enabled: open,
    retry: false
  }));
  const items = $derived(genreAlbums(listQ.data));
</script>

<Button variant="secondary" size="sm" onclick={() => (open = true)}>Descartados · {count}</Button>

<DetailDrawer {open} title="Descartados" onClose={() => (open = false)}>
  {#if listQ.isPending}
    <p aria-busy="true">Cargando…</p>
  {:else if listQ.isError && !listQ.data}
    <p>{loadError(listQ.error, 'No se ha podido leer la lista.')}</p>
    <Button variant="secondary" size="sm" onclick={() => listQ.refetch()}>Reintentar</Button>
  {:else if items.length === 0}
    <p>Aquí quedan los discos que descartes y los que deshagas.</p>
  {:else}
    <ul>
      {#each items as idea (idea.albumId)}
        {@const error = ideas.errors.get(idea.albumId)}
        <li>
          <div class="text">
            <span class="name">{idea.title}</span>
            <span class="sub">{idea.artist} · {idea.suggestions.map((s) => s.genre).join(', ')}</span>
            {#if error}<span class="error" role="alert">{error}</span>{/if}
          </div>
          <Button
            variant="ghost"
            size="sm"
            loading={ideas.busy.has(idea.albumId)}
            onclick={() => ideas.restore(idea)}
            aria-label={`Recuperar ${idea.title}`}>Recuperar</Button>
        </li>
      {/each}
    </ul>
    {#if listQ.hasNextPage}
      <Button variant="secondary" size="sm" loading={listQ.isFetchingNextPage} onclick={() => listQ.fetchNextPage()}>Cargar más</Button>
    {/if}
  {/if}
</DetailDrawer>

<style>
  p { margin: 0 0 var(--space-3); font-size: var(--text-sm); color: var(--text-secondary); }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-3) 0; border-bottom: 1px solid var(--separator-subtle); }
  li:last-child { border-bottom: 0; }
  .text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .name { font-size: var(--text-sm); font-weight: 600; color: var(--text-primary); overflow-wrap: anywhere; }
  .sub, .error { font-size: var(--text-xs); line-height: 1.4; color: var(--text-secondary); }
  .error { color: var(--status-danger-text); }
</style>
