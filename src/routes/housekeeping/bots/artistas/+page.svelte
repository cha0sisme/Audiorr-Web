<script lang="ts">
  /**
   * Housekeeping › Bots › Artistas — cambios que el bot no se atreve a hacer
   * solo. Los hay equivocados: se deciden de uno en uno, sin «aceptar todas».
   */
  import { createInfiniteQuery, createQuery } from '@tanstack/svelte-query';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import PageTitle from '$components/shared/PageTitle.svelte';
  import Button from '$components/shared/Button.svelte';
  import SegmentedControl from '$components/shared/SegmentedControl.svelte';
  import AdminPanel from '$components/housekeeping/AdminPanel.svelte';
  import ArtistFixRow from '$components/housekeeping/bots/ArtistFixRow.svelte';
  import DismissedFixesDrawer from '$components/housekeeping/bots/DismissedFixesDrawer.svelte';
  import DuosDrawer from '$components/housekeeping/bots/DuosDrawer.svelte';
  import { BOT_KEYS, fixTotalsQuery, useArtistFixes } from '$components/housekeeping/bots/bots.svelte';
  import { getArtistFixes } from '$services/bots';
  import { botsLoadError, FIX_KINDS } from '$utils/bots';
  import type { ArtistFix, ArtistFixKind, ArtistFixPage } from '$types/bots';

  const PAGE = 20;
  const fixes = useArtistFixes();
  const totalsQ = createQuery(fixTotalsQuery);
  const totals = $derived(totalsQ.data?.totals);

  const kind = $derived(FIX_KINDS.find((k) => k.id === page.url.searchParams.get('tipo')) ?? FIX_KINDS[0]!);
  function show(id: ArtistFixKind) {
    void goto(`?tipo=${id}`, { replaceState: true, keepFocus: true, noScroll: true });
  }

  /** En el móvil no caben los tres: trae a la vista el elegido. */
  function revealActive(node: HTMLElement, _id: string) {
    const reveal = () =>
      requestAnimationFrame(() => node.querySelector('[aria-selected="true"]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' }));
    reveal();
    return { update: reveal };
  }

  const flat = (pages: readonly ArtistFixPage[]): ArtistFix[] => [
    ...new Map(pages.flatMap((p) => p.items).map((f) => [f.id, f])).values()
  ];
  const pending = (f: ArtistFix) => ['open', 'applying'].includes(fixes.stateOf(f));

  const listQ = createInfiniteQuery(() => ({
    queryKey: [...BOT_KEYS.fixes, kind.id],
    queryFn: ({ pageParam }: { pageParam: number }) => getArtistFixes({ kind: kind.id, offset: pageParam, limit: PAGE }),
    initialPageParam: 0,
    // El backend quita de su lista lo decidido: se cuenta lo que sigue en ella.
    getNextPageParam: (last: ArtistFixPage, pages: ArtistFixPage[]) =>
      last.items.length < PAGE ? undefined : flat(pages).filter(pending).length,
    staleTime: Infinity,
    // Cada entrada empieza de cero: lo decidido la vez anterior ya no está.
    gcTime: 0,
    retry: false
  }));
  const items = $derived(flat(listQ.data?.pages ?? []));
  const left = $derived((totals?.[kind.id] ?? 0) > items.filter(pending).length);

  const applying = $derived(items.some((f) => fixes.stateOf(f) === 'applying'));
  $effect(() => {
    if (!applying) return;
    const id = kind.id;
    // Un fallo suelto no importa: se vuelve a preguntar.
    const timer = setInterval(() => void fixes.settle(id, items).catch(() => {}), 3000);
    return () => clearInterval(timer);
  });
  /** Si el motivo es el mismo en todas, ya lo dice la explicación de arriba. */
  const reasons = $derived(new Set(items.map((f) => f.reason)).size > 1);
  const applied = $derived(items.some((f) => fixes.stateOf(f) === 'applied'));
</script>

<PageTitle segments={['Artistas por revisar', 'Housekeeping']} />

<AdminPanel title="Artistas por revisar" subtitle="Cambios que no están demostrados y que el bot no hace por su cuenta">
  {#snippet action()}
    <div class="tools">
      <DuosDrawer />
      <DismissedFixesDrawer {fixes} />
    </div>
  {/snippet}

  <div class="kinds" use:revealActive={kind.id}>
    <SegmentedControl
      items={FIX_KINDS.map((k) => ({ id: k.id, label: k.label, ...(totals ? { count: totals[k.id] } : {}) }))}
      value={kind.id}
      onChange={show}
      ariaLabel="Tipo de propuesta"
    />
  </div>
  <div class="notes">
    <p>{kind.help}</p>
    <p>Habrá propuestas equivocadas: a un grupo como «AC/DC» no hay que partirle el nombre. Decídelas una a una.</p>
    {#if applied}<p role="status">Navidrome tarda unos segundos en enseñar los cambios.</p>{/if}
  </div>

  {#if listQ.isPending}
    <p class="empty" aria-busy="true">Cargando…</p>
  {:else if listQ.isError && !listQ.data}
    <div class="empty">
      <p>{botsLoadError(listQ.error, 'No se han podido leer las propuestas.')}</p>
      <Button variant="secondary" size="sm" loading={listQ.isFetching} onclick={() => listQ.refetch()}>Reintentar</Button>
    </div>
  {:else if items.length === 0}
    <p class="empty">No queda nada por revisar aquí.</p>
  {:else}
    <div>
      {#each items as fix (fix.id)}<ArtistFixRow {fix} {fixes} showReason={reasons} />{/each}
    </div>
    {#if listQ.isFetchNextPageError}<p class="empty">No se han podido leer más propuestas.</p>{/if}
    {#if listQ.hasNextPage && left}
      <div class="center">
        <Button variant="secondary" size="sm" loading={listQ.isFetchingNextPage} disabled={fixes.busy.size > 0} onclick={() => listQ.fetchNextPage()}>Cargar más</Button>
      </div>
    {/if}
  {/if}
</AdminPanel>

<style>
  .tools { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--space-2); }
  .kinds { max-width: 100%; overflow-x: auto; scrollbar-width: none; }
  .kinds::-webkit-scrollbar { display: none; }
  p { margin: 0; font-size: var(--text-sm); line-height: 1.45; color: var(--text-secondary); }
  .notes { display: grid; gap: 2px; }
  .empty { padding: var(--space-8) 0; display: flex; flex-direction: column; align-items: center; gap: var(--space-3); text-align: center; }
  .center { display: flex; justify-content: center; }
  @media (max-width: 640px) {
    /* En fila no dejan sitio al título. */
    .tools { flex-direction: column; align-items: flex-end; }
    .center :global(button[data-size]) { height: 44px; }
  }
</style>
