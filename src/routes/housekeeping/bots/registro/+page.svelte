<script lang="ts">
  /** Housekeeping › Bots › Registro — qué ha cambiado cada bot y cuándo. */
  import { createInfiniteQuery, useQueryClient, type InfiniteData } from '@tanstack/svelte-query';
  import { SvelteMap, SvelteSet } from 'svelte/reactivity';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { CaretDown } from 'phosphor-svelte';
  import PageTitle from '$components/shared/PageTitle.svelte';
  import Button from '$components/shared/Button.svelte';
  import FilterChips from '$components/shared/FilterChips.svelte';
  import Input from '$components/shared/Input.svelte';
  import AdminPanel from '$components/housekeeping/AdminPanel.svelte';
  import LogRow from '$components/housekeeping/bots/LogRow.svelte';
  import { BOT_KEYS } from '$components/housekeeping/bots/bots.svelte';
  import { getBotLog, undoLogEntry } from '$services/bots';
  import { BOT_IDS, botInfo, botsLoadError, clock, dayLabel, groupLog, type LogBlock } from '$utils/bots';
  import { plural } from '$utils/curation';
  import type { LogKind, LogPage } from '$types/bots';

  /** El máximo del backend: con menos, un grupo largo llegaría a trozos. */
  const PAGE = 200;
  const OPEN_STEP = 50;

  type View = 'cambios' | 'analisis' | 'tandas' | 'todo';
  const VIEWS: { id: View; label: string }[] = [
    { id: 'cambios', label: 'Cambios' },
    { id: 'analisis', label: 'Análisis' },
    { id: 'tandas', label: 'Tandas' },
    { id: 'todo', label: 'Todo' }
  ];
  const KIND: Record<View, LogKind | undefined> = { cambios: 'change', analisis: 'analysis', tandas: 'run', todo: undefined };

  // Los filtros viven en la dirección: se pueden enlazar y «atrás» los respeta.
  const params = $derived(page.url.searchParams);
  const shown = $derived(VIEWS.find((v) => v.id === params.get('ver'))?.id ?? 'cambios');
  const bot = $derived(params.get('bot') ?? '');
  const q = $derived(params.get('q') ?? '');
  function setParam(name: string, value: string) {
    const url = new URL(page.url);
    if (value) url.searchParams.set(name, value);
    else url.searchParams.delete(name);
    void goto(url, { replaceState: true, keepFocus: true, noScroll: true });
  }

  let typed = $state(page.url.searchParams.get('q') ?? '');
  let timer: ReturnType<typeof setTimeout> | undefined;
  function search() {
    clearTimeout(timer);
    timer = setTimeout(() => setParam('q', typed.trim()), 300);
  }
  $effect(() => () => clearTimeout(timer));

  const client = useQueryClient();
  const key = $derived([...BOT_KEYS.log, shown, bot, q]);
  const logQ = createInfiniteQuery(() => ({
    queryKey: key,
    queryFn: ({ pageParam }: { pageParam: number }): Promise<LogPage> => getBotLog({ bot, kind: KIND[shown], q }, pageParam, PAGE),
    initialPageParam: 0,
    getNextPageParam: (last: LogPage, pages: LogPage[]) => {
      const loaded = pages.reduce((n, p) => n + p.items.length, 0);
      return last.items.length > 0 && loaded < last.total ? loaded : undefined;
    },
    staleTime: 0,
    retry: false
  }));
  const last = $derived(logQ.data?.pages[logQ.data.pages.length - 1]);
  const days = $derived(groupLog((logQ.data?.pages ?? []).flatMap((p) => p.items)));
  const now = $derived(new Date(logQ.dataUpdatedAt || Date.now()));
  /** Al último grupo le puede faltar gente que está en la página siguiente. */
  const cut = $derived.by(() => {
    const block = logQ.hasNextPage ? days[days.length - 1]?.blocks.at(-1) : undefined;
    return block && block.entries.length > 1 ? block.key : undefined;
  });
  const AUTO_PAGES = 5;
  $effect(() => {
    if (cut === undefined || logQ.isFetching || logQ.isFetchNextPageError) return;
    if ((logQ.data?.pages.length ?? 0) < AUTO_PAGES) void logQ.fetchNextPage();
  });

  const open = new SvelteMap<number, number>();
  function span(block: LogBlock) {
    const from = clock(block.entries[block.entries.length - 1]!.at);
    const to = clock(block.entries[0]!.at);
    return from === to ? to : `${from}–${to}`;
  }

  const undoing = new SvelteSet<number>();
  const errors = new SvelteMap<number, string>();
  async function undo(id: number) {
    if (undoing.has(id)) return;
    undoing.add(id);
    errors.delete(id);
    try {
      await undoLogEntry(id);
      const undoneAt = new Date().toISOString();
      client.setQueriesData<InfiniteData<LogPage, number>>({ queryKey: BOT_KEYS.log }, (d) =>
        d && {
          ...d,
          pages: d.pages.map((p) => ({ ...p, items: p.items.map((e) => (e.id === id ? { ...e, undoneAt, canUndo: false } : e)) }))
        }
      );
    } catch (err) {
      errors.set(id, err instanceof Error ? err.message : 'No se ha podido deshacer.');
    } finally {
      undoing.delete(id);
    }
  }
</script>

<PageTitle segments={['Registro de los bots', 'Housekeeping']} />

<AdminPanel title="Registro" subtitle="Lo que han cambiado los bots, de lo más reciente a lo más antiguo">
  <div class="filters">
    <FilterChips items={VIEWS} value={shown} onChange={(v) => setParam('ver', v === 'cambios' ? '' : v)} ariaLabel="Qué ver" />
    <div class="narrow">
      <select aria-label="Bot" value={bot} onchange={(e) => setParam('bot', e.currentTarget.value)}>
        <option value="">Todos los bots</option>
        {#each BOT_IDS as id (id)}<option value={id}>{botInfo(id).name}</option>{/each}
      </select>
      <div class="search">
        <Input type="search" placeholder="Canción o artista" aria-label="Buscar en el registro" bind:value={typed} oninput={search} />
      </div>
    </div>
  </div>

  {#if last?.stale}
    <p class="stale" role="status">La Music API no contesta: pueden faltar los últimos cambios.</p>
  {/if}

  {#if logQ.isPending}
    <p class="empty" aria-busy="true">Cargando…</p>
  {:else if logQ.isError && !logQ.data}
    <div class="empty">
      <p>{botsLoadError(logQ.error, 'No se ha podido leer el registro.')}</p>
      <Button variant="secondary" size="sm" loading={logQ.isFetching} onclick={() => logQ.refetch()}>Reintentar</Button>
    </div>
  {:else if days.length === 0}
    <p class="empty">{q || bot ? 'Nada coincide con esos filtros.' : 'Todavía no hay nada que contar.'}</p>
  {:else}
    {#each days as day (day.key)}
      <section>
        <h3>{dayLabel(day.at, now)}</h3>
        {#each day.blocks as block (block.key)}
          {@const first = block.entries[0]!}
          {#if block.entries.length === 1}
            <LogRow entry={first} undoing={undoing.has(first.id)} error={errors.get(first.id) ?? null} onUndo={() => undo(first.id)} />
          {:else}
            {@const visible = open.get(block.key) ?? 0}
            <div class="group">
              <button
                type="button"
                class="head"
                aria-expanded={visible > 0}
                onclick={() => (visible > 0 ? open.delete(block.key) : open.set(block.key, OPEN_STEP))}
              >
                <span class="count">
                  {#if first.song}{block.entries.length}{block.key === cut ? ' o más' : ''} canciones{:else}{block.entries.length} veces{/if}
                </span>
                <span class="why" class:fail={!first.ok}>{botInfo(first.bot).name}: {first.text}</span>
                <span class="span">{span(block)}</span>
                <CaretDown size={12} weight="bold" />
              </button>
              {#if visible > 0}
                <div class="inside">
                  {#each block.entries.slice(0, visible) as entry (entry.id)}
                    <LogRow {entry} grouped undoing={undoing.has(entry.id)} error={errors.get(entry.id) ?? null} onUndo={() => undo(entry.id)} />
                  {/each}
                  {#if visible < block.entries.length}
                    <div class="center">
                      <Button variant="ghost" size="sm" onclick={() => open.set(block.key, visible + OPEN_STEP)}>
                        Ver {plural(Math.min(OPEN_STEP, block.entries.length - visible), 'más', 'más')}
                      </Button>
                    </div>
                  {/if}
                </div>
              {/if}
            </div>
          {/if}
        {/each}
      </section>
    {/each}
    {#if logQ.isFetchNextPageError}<p class="empty">No se han podido leer más.</p>{/if}
    {#if logQ.hasNextPage}
      <div class="center">
        <Button variant="secondary" size="sm" loading={logQ.isFetchingNextPage} onclick={() => logQ.fetchNextPage()}>Cargar más</Button>
      </div>
    {/if}
  {/if}
</AdminPanel>

<style>
  .filters { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-3); }
  /* Sobre el panel, el chip apagado del catálogo no se distinguiría del fondo. */
  .filters :global(.chip:not(.active)) { background: var(--bg-surface-elevated); }
  .narrow { display: flex; gap: var(--space-2); min-width: 0; }
  .search { width: 220px; min-width: 0; }
  select {
    height: 40px;
    padding: 0 var(--space-3);
    border: 1px solid var(--border-default);
    border-radius: var(--radius-md);
    background: var(--bg-input);
    color: var(--text-primary);
    font: inherit;
    font-size: var(--text-sm);
    color-scheme: light;
  }
  :global(:root.dark) select { color-scheme: dark; }
  select:focus-visible { outline: none; border-color: var(--border-focus); box-shadow: var(--focus-ring); }

  h3 { margin: var(--space-3) 0 0; padding-bottom: var(--space-2); font-size: var(--text-sm); font-weight: 600; color: var(--text-secondary); border-bottom: 1px solid var(--separator-default); }
  .stale { margin: 0; font-size: var(--text-sm); color: var(--status-warning-text); }
  .empty { margin: 0; padding: var(--space-8) 0; display: flex; flex-direction: column; align-items: center; gap: var(--space-3); font-size: var(--text-sm); text-align: center; color: var(--text-secondary); }
  .empty p { margin: 0; }
  .center { display: flex; justify-content: center; padding-top: var(--space-3); }

  .group { border-bottom: 1px solid var(--separator-subtle); }
  .head {
    display: flex;
    align-items: baseline;
    gap: var(--space-3);
    width: 100%;
    padding: var(--space-3) 0;
    border: 0;
    background: transparent;
    font: inherit;
    font-size: var(--text-sm);
    line-height: 1.4;
    text-align: left;
    color: var(--text-secondary);
    cursor: pointer;
  }
  .head:hover .count { text-decoration: underline; }
  .head:focus-visible { outline: none; box-shadow: var(--focus-ring); border-radius: var(--radius-sm); }
  .head :global(svg) { flex-shrink: 0; align-self: center; transition: transform var(--duration-fast) var(--ease-ios-default); }
  .head[aria-expanded='true'] :global(svg) { transform: rotate(180deg); }
  .count { flex-shrink: 0; font-weight: 600; color: var(--text-primary); }
  .why { flex: 1; min-width: 0; }
  .fail { color: var(--status-danger-text); }
  .span { flex-shrink: 0; font-variant-numeric: tabular-nums; }
  .inside { padding: 0 0 var(--space-3) var(--space-4); }
  .inside > :global(article:last-of-type) { border-bottom: 0; }

  @media (max-width: 640px) {
    .narrow { width: 100%; }
    .search { flex: 1; width: auto; }
    select, .search :global(input) { height: 44px; }
    .filters :global(.chip) { min-height: 44px; }
    .head { flex-wrap: wrap; gap: 2px var(--space-3); }
    .why { order: 3; flex-basis: 100%; }
    .count { flex: 1; }
    .inside { padding-left: 0; }
    .center :global(button[data-size]) { height: 44px; }
  }
  @media (prefers-reduced-motion: reduce) { .head :global(svg) { transition: none; } }
</style>
