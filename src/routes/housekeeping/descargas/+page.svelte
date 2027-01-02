<script lang="ts">
  /** Housekeeping › Curaduría › Descargas — pedir música al bot de slskd y ver cómo va. */
  import { createQuery, keepPreviousData } from '@tanstack/svelte-query';
  import PageTitle from '$components/shared/PageTitle.svelte';
  import Button from '$components/shared/Button.svelte';
  import AdminPanel from '$components/housekeeping/AdminPanel.svelte';
  import DownloadRow from '$components/housekeeping/downloads/DownloadRow.svelte';
  import FlacDrawer from '$components/housekeeping/downloads/FlacDrawer.svelte';
  import RequestForm from '$components/housekeeping/downloads/RequestForm.svelte';
  import { DOWNLOADS_PAGE, downloadsQuery, useDownloads } from '$components/housekeeping/downloads/downloads.svelte';
  import { MAX_DOWNLOADS } from '$services/downloads';
  import { downloadsLoadError, isActive } from '$utils/downloads';

  const downloads = useDownloads();
  let limit = $state(DOWNLOADS_PAGE);
  const listQ = createQuery(() => ({ ...downloadsQuery(limit), placeholderData: keepPreviousData }));

  const data = $derived(listQ.data);
  const now = $derived(new Date(listQ.dataUpdatedAt || Date.now()));
  const groups = $derived(
    [
      { title: 'En marcha', items: (data?.items ?? []).filter(isActive) },
      { title: 'Terminadas', items: (data?.items ?? []).filter((d) => !isActive(d)) }
    ].filter((g) => g.items.length > 0)
  );
  const more = $derived(!!data && data.total > data.items.length && limit < MAX_DOWNLOADS);
</script>

<PageTitle segments={['Descargas', 'Housekeeping']} />

<AdminPanel
  title="Descargas"
  subtitle="Discos y canciones que el bot busca y baja por ti"
  loading={listQ.isPending}
  error={listQ.isError && !data ? downloadsLoadError(listQ.error, 'No se han podido leer las descargas.') : null}
  onRetry={() => listQ.refetch()}
>
  {#snippet action()}{#if data?.configured}<FlacDrawer />{/if}{/snippet}

  {#if data}
    {#if listQ.isError}<p class="warn" role="status">No se ha podido actualizar. Esto es lo último que se sabe.</p>{/if}
    {#if !data.configured}
      <p class="warn">Falta la dirección de slskd en el backend (<code>SLSKD_URL</code>). Sin ella no se puede pedir nada.</p>
    {:else}
      {#if data.paused}
        <p class="warn" role="status">Freno general puesto: lo que ya baja sigue, pero no empieza nada nuevo. Se quita en <a href="/housekeeping/bots">Bots</a>.</p>
      {/if}
      <RequestForm {downloads} />
    {/if}

    {#each groups as group (group.title)}
      <section>
        <h3>{group.title}</h3>
        <ul>
          {#each group.items as item (item.id)}<DownloadRow {item} {downloads} {now} />{/each}
        </ul>
      </section>
    {:else}
      {#if data.configured}<p class="empty">Aún no has pedido nada. También puedes pedir desde <a href="/housekeeping/recomendaciones">Recomendaciones</a> y <a href="/housekeeping/tendencias">Tendencias</a>.</p>{/if}
    {/each}
    {#if more}
      <div class="center">
        <Button variant="secondary" size="sm" loading={listQ.isPlaceholderData} onclick={() => (limit = Math.min(limit + DOWNLOADS_PAGE, MAX_DOWNLOADS))}>Cargar más</Button>
      </div>
    {/if}
  {/if}
</AdminPanel>

<style>
  section { padding-top: var(--space-5); border-top: 1px solid var(--separator-subtle); }
  h3 { margin: 0 0 var(--space-1); font-size: var(--text-sm); font-weight: 600; color: var(--text-secondary); }
  ul { list-style: none; margin: 0; padding: 0; }
  p { margin: 0; font-size: var(--text-sm); line-height: 1.45; color: var(--text-secondary); }
  a { color: var(--text-accent); }
  .warn { color: var(--status-warning-text); }
  .empty { padding: var(--space-6) 0; border-top: 1px solid var(--separator-subtle); text-align: center; }
  .center { display: flex; justify-content: center; }
  @media (max-width: 640px) { .center :global(button[data-size]) { height: 44px; } }
</style>
