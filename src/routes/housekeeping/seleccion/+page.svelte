<script lang="ts">
  /**
   * Housekeeping › Curaduría › Selección — discos sin ninguna canción aprobada.
   * Aprobar sube las reproducciones, que es lo que filtran las playlists.
   *
   * Lo resuelto se queda plegado en su sitio con «Deshacer». La lista no se
   * recarga tras cada acción: con una sola canción aprobada el backend deja de
   * devolver el disco, y se perderían de vista las que hayan fallado.
   */
  import { createInfiniteQuery, useQueryClient } from '@tanstack/svelte-query';
  import { SvelteSet } from 'svelte/reactivity';
  import PageTitle from '$components/shared/PageTitle.svelte';
  import Button from '$components/shared/Button.svelte';
  import SegmentedControl from '$components/shared/SegmentedControl.svelte';
  import Skeleton from '$components/shared/Skeleton.svelte';
  import AdminPanel from '$components/housekeeping/AdminPanel.svelte';
  import HistoryDrawer from '$components/housekeeping/curation/HistoryDrawer.svelte';
  import SelectionAlbumCard from '$components/housekeeping/curation/SelectionAlbumCard.svelte';
  import { CURATION_KEYS } from '$components/housekeeping/curation/decisions.svelte';
  import { approveSongs, getSelection, setAlbumSkipped, undoApproval } from '$services/curation';
  import { selectionSession as session } from '$stores/curation.svelte';
  import { toasts } from '$stores/toasts.svelte';
  import {
    MAX_PLAY_COUNT,
    MIN_PLAY_COUNT,
    clampPlayCount,
    loadError,
    nextSelectionOffset,
    readApproval,
    readUndo,
    selectionAlbums,
    shiftTotal,
    type SelectionData
  } from '$utils/curation';
  import type { SelectionAlbum, SelectionPage, SelectionTab } from '$types/curation';

  const PAGE = 10;
  let tab = $state<SelectionTab>('new');
  const client = useQueryClient();
  const keyOf = (t: SelectionTab) => [...CURATION_KEYS.selection, t];

  const selectionQ = createInfiniteQuery(() => {
    const t = tab;
    return {
      queryKey: keyOf(t),
      queryFn: async ({ pageParam }: { pageParam: number }) => {
        const page = await getSelection(t, pageParam, PAGE);
        // Si el backend lo lista, está por decidir: manda sobre lo recordado.
        for (const album of page.items) if (!busy.has(album.albumId)) session.forget(album);
        return page;
      },
      initialPageParam: 0,
      getNextPageParam: (_last: SelectionPage, pages: SelectionPage[]) =>
        nextSelectionOffset(pages, t, new Set(session.outcomes.keys())),
      staleTime: Infinity,
      retry: false
    };
  });

  const albums = $derived(selectionAlbums(selectionQ.data));
  const last = $derived(selectionQ.data?.pages[selectionQ.data.pages.length - 1]);
  const open = $derived(albums.filter((a) => !session.outcomes.has(a.albumId)).length);
  const hasMore = $derived(!!last && open < last.totals[tab]);
  const defaultPlayCount = $derived(last?.defaultPlayCount ?? 35);
  const playCount = $derived(session.playCount ?? defaultPlayCount);
  const tabs = $derived([
    { id: 'new' as const, label: 'Nuevos', ...(last ? { count: last.totals.new } : {}) },
    { id: 'pending' as const, label: 'Por revisar', ...(last ? { count: last.totals.pending } : {}) }
  ]);

  /** Discos con una petición en marcha. */
  const busy = new SvelteSet<string>();
  const undoing = new SvelteSet<string>();

  function adjustTotal(t: SelectionTab, by: number) {
    for (const k of ['new', 'pending'] as const) {
      client.setQueryData<SelectionData>(keyOf(k), (d) => (d ? shiftTotal(d, t, by) : d));
    }
  }

  async function withBusy(album: SelectionAlbum, title: string, fn: () => Promise<void>) {
    if (busy.has(album.albumId)) return;
    busy.add(album.albumId);
    try {
      await fn();
    } catch (err) {
      toasts.error(title, err instanceof Error ? err.message : undefined);
    } finally {
      busy.delete(album.albumId);
    }
  }

  function approve(album: SelectionAlbum, songIds: string[]) {
    const t = tab;
    return withBusy(album, 'No se han podido aprobar las canciones', async () => {
      const { batchId, results } = await approveSongs(songIds, playCount);
      for (const r of results) session.results.set(r.songId, r);
      const read = readApproval(results);
      const prev = session.outcomes.get(album.albumId);
      const before = prev?.kind === 'approved' ? prev : null;
      if (read.done > 0 || before) {
        session.outcomes.set(album.albumId, {
          kind: 'approved',
          count: (before?.count ?? 0) + read.done,
          batchIds: [...(before?.batchIds ?? []), ...(read.written ? [batchId] : [])],
          closed: read.failed.length === 0
        });
        if (!before) adjustTotal(t, -1);
      }
      if (read.failed.length > 0) toasts.error(read.title, read.firstError ?? undefined);
    });
  }

  function skip(album: SelectionAlbum) {
    const t = tab;
    return withBusy(album, 'No se ha podido omitir el disco', async () => {
      await setAlbumSkipped(album.albumId, true);
      session.outcomes.set(album.albumId, { kind: 'skipped' });
      adjustTotal(t, -1);
    });
  }

  function close(album: SelectionAlbum) {
    const o = session.outcomes.get(album.albumId);
    if (o?.kind === 'approved') session.outcomes.set(album.albumId, { ...o, closed: true });
  }

  function undo(album: SelectionAlbum) {
    const t = tab;
    return withBusy(album, 'No se ha podido deshacer', async () => {
      const o = session.outcomes.get(album.albumId);
      if (!o) return;
      if (o.kind === 'skipped') {
        await setAlbumSkipped(album.albumId, false);
      } else {
        for (const batchId of o.batchIds) {
          const read = readUndo(await undoApproval(batchId));
          if (!read.ok) {
            toasts.error(read.title, read.detail);
            return;
          }
          // Si falla uno posterior, el reintento no debe repetir este.
          const now = session.outcomes.get(album.albumId);
          if (now?.kind === 'approved') {
            session.outcomes.set(album.albumId, { ...now, batchIds: now.batchIds.filter((b) => b !== batchId) });
          }
        }
      }
      session.forget(album);
      adjustTotal(t, 1);
    });
  }

  /** Desde el historial el lote puede ser de cualquier disco, también de uno
      que no está en pantalla: se vuelve a preguntar al backend. */
  async function undoBatch(batchId: string) {
    if (undoing.has(batchId)) return;
    undoing.add(batchId);
    try {
      const read = readUndo(await undoApproval(batchId));
      if (read.ok) toasts.success(read.title, read.detail);
      else toasts.error(read.title, read.detail);
      await Promise.all([
        client.invalidateQueries({ queryKey: CURATION_KEYS.history }),
        client.invalidateQueries({ queryKey: CURATION_KEYS.selection })
      ]);
    } catch (err) {
      toasts.error('No se ha podido deshacer', err instanceof Error ? err.message : undefined);
    } finally {
      undoing.delete(batchId);
    }
  }
</script>

<PageTitle segments={['Selección', 'Housekeeping']} />

<AdminPanel title="Selección" subtitle="Elige qué canciones nuevas entran en tus playlists">
  {#snippet action()}<HistoryDrawer {undoing} onUndo={undoBatch} />{/snippet}

  <div class="bar">
    <SegmentedControl items={tabs} value={tab} onChange={(t) => (tab = t)} ariaLabel="Discos" />
    <label class="plays">
      Reproducciones al aprobar
      <input
        type="number"
        inputmode="numeric"
        min={MIN_PLAY_COUNT}
        max={MAX_PLAY_COUNT}
        value={playCount}
        onchange={(e) => {
          session.playCount = clampPlayCount(e.currentTarget.value, defaultPlayCount);
          e.currentTarget.value = String(session.playCount);
        }}
      />
    </label>
  </div>

  {#if selectionQ.isPending}
    <div aria-busy="true" aria-label="Cargando discos">
      {#each Array(3) as _, i (i)}
        <div class="sk">
          <Skeleton width="100%" height="auto" />
          <div class="sk-lines">
            <Skeleton width="40%" height="18px" />
            {#each Array(4) as _, j (j)}<Skeleton height="28px" />{/each}
          </div>
        </div>
      {/each}
    </div>
  {:else if albums.length > 0}
    <div>
      {#each albums as album (album.albumId)}
        <SelectionAlbumCard
          {album}
          busy={busy.has(album.albumId)}
          onApprove={(ids) => approve(album, ids)}
          onSkip={() => skip(album)}
          onClose={() => close(album)}
          onUndo={() => undo(album)}
        />
      {/each}
    </div>
  {:else if !selectionQ.isError}
    <p class="state">
      {tab === 'new' ? 'No hay discos nuevos por decidir.' : 'No queda ningún disco por revisar.'}
    </p>
  {/if}

  {#if selectionQ.isError}
    <div class="state">
      <p>{loadError(selectionQ.error, 'No se han podido leer los discos.')}</p>
      <Button
        variant="secondary"
        size="sm"
        loading={selectionQ.isFetching}
        onclick={() => (albums.length > 0 ? selectionQ.fetchNextPage() : selectionQ.refetch())}>Reintentar</Button>
    </div>
  {:else if hasMore}
    <!-- Con una petición en marcha no se sabe aún qué discos siguen en la lista. -->
    <div class="state">
      <Button
        variant="secondary"
        size="sm"
        loading={selectionQ.isFetchingNextPage}
        disabled={busy.size > 0}
        onclick={() => selectionQ.fetchNextPage()}>Cargar más</Button>
    </div>
  {/if}
</AdminPanel>

<style>
  .bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-3); }
  .plays { display: flex; align-items: center; gap: var(--space-2); font-size: var(--text-sm); color: var(--text-secondary); }
  .plays input {
    width: 64px;
    height: 32px;
    padding: 0 var(--space-2);
    border: 1px solid var(--border-default);
    border-radius: var(--radius-sm);
    background: var(--bg-input);
    color: var(--text-primary);
    font: inherit;
    font-variant-numeric: tabular-nums;
  }
  .plays input:focus-visible { outline: none; box-shadow: var(--focus-ring); }
  .state {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-3);
    margin: 0;
    padding: var(--space-6) 0;
    text-align: center;
    font-size: var(--text-sm);
    color: var(--text-secondary);
  }
  .state p { margin: 0; }
  .sk { display: grid; grid-template-columns: 96px minmax(0, 1fr); gap: var(--space-5); padding: var(--space-5) 0; }
  .sk > :global(.skeleton) { aspect-ratio: 1; }
  .sk-lines { display: flex; flex-direction: column; gap: var(--space-2); }
  @media (max-width: 640px) {
    .sk { grid-template-columns: 56px minmax(0, 1fr); }
    .plays input { height: 44px; }
  }
</style>
