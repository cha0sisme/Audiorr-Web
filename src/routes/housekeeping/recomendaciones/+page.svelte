<script lang="ts">
  /**
   * Housekeeping › Curaduría › Recomendaciones — lote semanal cerrado de
   * canciones que faltan en la biblioteca. El backend lo mantiene estable de
   * lunes a domingo, así que aquí no hay filtros ni «cargar más».
   */
  import { createQuery } from '@tanstack/svelte-query';
  import PageTitle from '$components/shared/PageTitle.svelte';
  import AdminPanel from '$components/housekeeping/AdminPanel.svelte';
  import CaptureState from '$components/housekeeping/curation/CaptureState.svelte';
  import DecisionActions from '$components/housekeeping/curation/DecisionActions.svelte';
  import PendingDrawer from '$components/housekeeping/curation/PendingDrawer.svelte';
  import SongCover from '$components/housekeeping/curation/SongCover.svelte';
  import { CURATION_KEYS, useDecisions } from '$components/housekeeping/curation/decisions.svelte';
  import { getRecommendations } from '$services/curation';
  import { formatDay, loadError } from '$utils/curation';

  const decisions = useDecisions();
  const recsQ = createQuery(() => ({
    queryKey: CURATION_KEYS.recommendations,
    queryFn: getRecommendations,
    retry: false
  }));
  const items = $derived(recsQ.data?.items ?? []);
</script>

<PageTitle segments={['Recomendaciones', 'Housekeeping']} />

<AdminPanel
  title="Recomendaciones"
  subtitle="Lo que falta en tu biblioteca, cada semana"
  loading={recsQ.isPending}
  error={recsQ.isError && !recsQ.data ? loadError(recsQ.error, 'No se han podido leer las recomendaciones.') : null}
  onRetry={() => recsQ.refetch()}
>
  {#snippet action()}<PendingDrawer {decisions} />{/snippet}

  <CaptureState
    hasData={items.length > 0}
    emptyText="No quedan recomendaciones esta semana. El lunes hay un lote nuevo."
  />

  {#if recsQ.data && items.length > 0}
    <p class="week">Semana del {formatDay(recsQ.data.week)}</p>
    <ul class="grid">
      {#each items as item (item.key)}
        <li class="card" class:closed={item.decision === 'dismissed' || item.decision === 'owned'}>
          <div class="art"><SongCover cover={item.cover} title={item.title} links={item.links} /></div>
          <div class="text">
            <span class="title" title={item.title}>{item.title}</span>
            <span class="artist" title={item.artist}>{item.artist}</span>
            <span class="reason">{item.reason}</span>
          </div>
          <div class="act">
            <DecisionActions
              title={item.title}
              decision={item.decision}
              busy={decisions.isBusy({ key: item.key })}
              onDecide={(d) => decisions.set({ key: item.key }, item, item.decision, d)}
              onUndo={() => decisions.undo({ key: item.key }, item)}
            />
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</AdminPanel>

<style>
  .week { margin: 0; font-size: var(--text-sm); color: var(--text-secondary); }
  .grid {
    display: grid;
    /* Como mucho 5 por fila: el lote son 10 y así cierra en dos filas. */
    grid-template-columns: repeat(auto-fill, minmax(max(180px, (100% - 4 * var(--space-4)) / 5), 1fr));
    gap: var(--space-6) var(--space-4);
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .card { display: flex; flex-direction: column; gap: var(--space-3); min-width: 0; }
  .art, .text { transition: opacity var(--duration-fast) var(--ease-ios-default); }
  .closed .art, .closed .text { opacity: 0.45; }
  .text { flex: 1; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .title, .artist { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .title { font-size: var(--text-sm); font-weight: 600; color: var(--text-primary); }
  .artist { font-size: var(--text-sm); color: var(--text-secondary); }
  .reason { margin-top: var(--space-1); font-size: var(--text-xs); line-height: 1.4; color: var(--text-secondary); }

  @media (max-width: 640px) {
    .grid { grid-template-columns: minmax(0, 1fr); gap: var(--space-5); }
    .card { display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: var(--space-2) var(--space-3); }
    .act { grid-column: 1 / -1; }
  }
</style>
