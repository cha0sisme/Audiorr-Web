<script lang="ts">
  /** Descargas en Bots › Estado. No es un bot de tandas: se maneja en su pantalla. */
  import { createQuery } from '@tanstack/svelte-query';
  import AdminStatusPill from '$components/housekeeping/AdminStatusPill.svelte';
  import { clock, dayLabel } from '$utils/bots';
  import { downloadsLoadError, downloadsSummary } from '$utils/downloads';
  import { downloadsQuery } from './downloads.svelte';

  const listQ = createQuery(() => downloadsQuery());
  const now = $derived(new Date(listQ.dataUpdatedAt || Date.now()));
  const summary = $derived(listQ.data ? downloadsSummary(listQ.data) : null);
  const last = $derived(
    listQ.data?.items.filter((d) => d.status === 'done').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
  );
</script>

<article>
  <div class="who">
    <h3>Descargas</h3>
    <p>Busca los discos y canciones que le pides y los baja.</p>
  </div>
  <div class="state">
    {#if summary}
      <AdminStatusPill tone={summary.tone} label={summary.label} />
      {#if summary.detail}<p>{summary.detail}</p>{/if}
    {:else}
      <p>{listQ.isError ? downloadsLoadError(listQ.error, 'No se ha podido leer su estado.') : 'Cargando…'}</p>
    {/if}
  </div>
  <div class="last">
    {#if last}
      <p class="when">{dayLabel(last.updatedAt, now)}, {clock(last.updatedAt)}</p>
      <p>{last.title}, de {last.artist}.</p>
    {:else if listQ.data && listQ.data.total <= listQ.data.items.length}
      <p>Aún no ha descargado nada.</p>
    {/if}
  </div>
  <div class="controls"><a href="/housekeeping/descargas">Abrir Descargas</a></div>
</article>

<style>
  /* La misma rejilla que `BotRow`. */
  article {
    display: grid;
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1.2fr) minmax(290px, auto);
    align-items: start;
    gap: var(--space-2) var(--space-5);
    padding: var(--space-4) 0 0;
  }
  h3 { margin: 0 0 2px; font-size: var(--text-base); font-weight: 600; color: var(--text-primary); }
  p { margin: 0; font-size: var(--text-sm); line-height: 1.4; color: var(--text-secondary); overflow-wrap: anywhere; }
  .state { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
  .when { color: var(--text-primary); font-variant-numeric: tabular-nums; }
  .controls { display: flex; justify-content: flex-end; }
  a {
    display: inline-flex;
    align-items: center;
    min-height: 32px;
    border-radius: var(--radius-sm);
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--text-accent);
    text-decoration: none;
  }
  a:hover { text-decoration: underline; }
  a:focus-visible { outline: none; box-shadow: var(--focus-ring); }
  @media (max-width: 1280px) {
    article { grid-template-columns: minmax(0, 1fr) auto; }
    .who { grid-area: 1 / 1; }
    .state { grid-area: 2 / 1; }
    .last { grid-area: 3 / 1; }
    .controls { grid-area: 1 / 2; }
  }
  @media (max-width: 640px) {
    article { grid-template-columns: minmax(0, 1fr); gap: var(--space-3); }
    .controls { grid-area: 4 / 1; justify-content: flex-start; }
    a { min-height: 44px; }
  }
</style>
