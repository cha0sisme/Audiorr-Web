<script lang="ts">
  /**
   * Botón «Pendientes · N» y su cajón: la lista de la compra. Conseguir la
   * canción es cosa del admin; aquí solo se le acercan las tiendas.
   */
  import { createQuery } from '@tanstack/svelte-query';
  import { X } from 'phosphor-svelte';
  import Button from '$components/shared/Button.svelte';
  import DetailDrawer from '$components/housekeeping/DetailDrawer.svelte';
  import AdminStatusPill from '$components/housekeeping/AdminStatusPill.svelte';
  import { getPending } from '$services/curation';
  import { formatDay, storeLinks } from '$utils/curation';
  import { CURATION_KEYS, type Decisions } from './decisions.svelte';

  let { decisions }: { decisions: Decisions } = $props();
  let open = $state(false);

  const pendingQ = createQuery(() => ({
    queryKey: CURATION_KEYS.pending,
    queryFn: getPending,
    staleTime: 60_000,
    retry: false
  }));
  const items = $derived(pendingQ.data?.items ?? []);
  const wanted = $derived(items.filter((i) => !i.library));
  const got = $derived(items.filter((i) => i.library));
</script>

<Button variant="secondary" size="sm" onclick={() => (open = true)}>
  Pendientes{#if pendingQ.data}{' · '}{wanted.length}{/if}
</Button>

<DetailDrawer {open} title="Pendientes" onClose={() => (open = false)}>
  {#if pendingQ.isPending}
    <p class="note" aria-busy="true">Cargando…</p>
  {:else if pendingQ.isError}
    <p class="note">No se ha podido leer la lista: {pendingQ.error.message}</p>
    <Button variant="secondary" size="sm" onclick={() => pendingQ.refetch()}>Reintentar</Button>
  {:else if items.length === 0}
    <p class="note">Aquí se guardan las canciones que quieres conseguir.</p>
  {:else}
    {#if wanted.length > 0}
      <ul>
        {#each wanted as item (item.key)}
          <li>
            <div class="text">
              <span class="title">{item.title}</span>
              <span class="sub">{item.artist} · desde el {formatDay(item.since)}</span>
              <span class="stores">
                Buscar en
                {#each storeLinks(item.title, item.artist) as store (store.name)}
                  <a href={store.url} target="_blank" rel="noopener noreferrer">{store.name}</a>
                {/each}
              </span>
            </div>
            <button
              type="button"
              class="remove"
              disabled={decisions.isBusy({ key: item.key })}
              onclick={() => decisions.removePending(item)}
              aria-label={`Quitar de pendientes: ${item.title}`}
              title="Quitar de pendientes"
            ><X size={14} weight="bold" /></button>
          </li>
        {/each}
      </ul>
    {/if}
    {#if got.length > 0}
      <h3>Ya en tu biblioteca</h3>
      <ul>
        {#each got as item (item.key)}
          <li>
            <div class="text">
              <span class="title">{item.title}</span>
              <span class="sub">{item.artist}</span>
            </div>
            <AdminStatusPill tone="ok" label="Conseguida" />
            <button
              type="button"
              class="remove"
              disabled={decisions.isBusy({ key: item.key })}
              onclick={() => decisions.removePending(item)}
              aria-label={`Quitar de pendientes: ${item.title}`}
              title="Quitar de pendientes"
            ><X size={14} weight="bold" /></button>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</DetailDrawer>

<style>
  .note { margin: 0 0 var(--space-3); font-size: var(--text-sm); color: var(--text-secondary); }
  ul { list-style: none; margin: 0; padding: 0; }
  h3 { margin: var(--space-6) 0 var(--space-1); font-size: var(--text-sm); font-weight: 600; color: var(--text-secondary); }
  li {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-3) 0;
    border-bottom: 1px solid var(--separator-subtle);
  }
  li:last-child { border-bottom: 0; }
  .text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .title { font-size: var(--text-sm); font-weight: 600; color: var(--text-primary); overflow-wrap: anywhere; }
  .sub, .stores { font-size: var(--text-xs); color: var(--text-secondary); }
  .stores { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  .stores a { color: var(--text-accent); font-weight: 600; text-decoration: none; }
  .stores a:hover { text-decoration: underline; }
  .remove {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    flex-shrink: 0;
    border: 0;
    border-radius: var(--radius-full);
    background: transparent;
    color: var(--text-secondary);
    cursor: pointer;
  }
  .remove:hover:not(:disabled) { background: var(--bg-surface-hover); color: var(--text-primary); }
  .remove:focus-visible { outline: none; box-shadow: var(--focus-ring); }
  .remove:disabled { opacity: 0.5; }
  @media (max-width: 640px) { .remove { width: 44px; height: 44px; } }
</style>
