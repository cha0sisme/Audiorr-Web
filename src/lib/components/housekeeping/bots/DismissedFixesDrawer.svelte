<script lang="ts">
  /** Propuestas descartadas, con «Recuperar». */
  import { createInfiniteQuery } from '@tanstack/svelte-query';
  import Button from '$components/shared/Button.svelte';
  import DetailDrawer from '$components/housekeeping/DetailDrawer.svelte';
  import { getArtistFixes } from '$services/bots';
  import { botsLoadError, FIX_KINDS } from '$utils/bots';
  import type { ArtistFixPage } from '$types/bots';
  import { BOT_KEYS, type ArtistFixes } from './bots.svelte';

  let { fixes }: { fixes: ArtistFixes } = $props();
  let open = $state(false);

  const listQ = createInfiniteQuery(() => ({
    queryKey: BOT_KEYS.dismissed,
    queryFn: ({ pageParam }: { pageParam: number }) => getArtistFixes({ dismissed: true, offset: pageParam, limit: 100 }),
    initialPageParam: 0,
    getNextPageParam: (last: ArtistFixPage, pages: ArtistFixPage[]) => {
      const loaded = pages.reduce((n, p) => n + p.items.length, 0);
      return last.items.length > 0 && loaded < last.total ? loaded : undefined;
    },
    enabled: open,
    staleTime: 0,
    retry: false
  }));
  const items = $derived([...new Map((listQ.data?.pages ?? []).flatMap((p) => p.items).map((f) => [f.id, f])).values()]);
  const kindLabel = (kind: string) => FIX_KINDS.find((k) => k.id === kind)?.label ?? '';
</script>

<Button variant="secondary" size="sm" onclick={() => (open = true)}>Descartadas</Button>

<DetailDrawer {open} title="Descartadas" onClose={() => (open = false)}>
  {#if listQ.isPending}
    <p aria-busy="true">Cargando…</p>
  {:else if listQ.isError && !listQ.data}
    <p>{botsLoadError(listQ.error, 'No se han podido leer las descartadas.')}</p>
    <Button variant="secondary" size="sm" onclick={() => listQ.refetch()}>Reintentar</Button>
  {:else if items.length === 0}
    <p>No has descartado ninguna.</p>
  {:else}
    <ul>
      {#each items as fix (fix.id)}
        {@const error = fixes.errorOf(fix)}
        <li>
          <div>
            <p class="title">{fix.song && fix.kind === 'feat' ? fix.song.title : fix.before.join(', ')}</p>
            <p>{kindLabel(fix.kind)}: {fix.after.join(', ')}</p>
            {#if error}<p class="fail" role="alert">{error}</p>{/if}
          </div>
          <Button variant="ghost" size="sm" loading={fixes.busy.get(fix.id) === 'restore'} onclick={() => fixes.restore(fix)}>Recuperar</Button>
        </li>
      {/each}
    </ul>
    {#if listQ.hasNextPage}
      <Button variant="secondary" size="sm" loading={listQ.isFetchingNextPage} onclick={() => listQ.fetchNextPage()}>Cargar más</Button>
    {/if}
  {/if}
</DetailDrawer>

<style>
  p { margin: 0; font-size: var(--text-sm); line-height: 1.4; color: var(--text-secondary); overflow-wrap: anywhere; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); padding: var(--space-3) 0; border-bottom: 1px solid var(--separator-subtle); }
  li:last-child { border-bottom: 0; }
  li div { min-width: 0; }
  .title { font-weight: 600; color: var(--text-primary); }
  .fail { color: var(--status-danger-text); }
  @media (max-width: 640px) { li :global(button[data-size]) { height: 44px; } }
</style>
