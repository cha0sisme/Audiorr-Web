<script lang="ts">
  /**
   * Housekeeping › Curaduría › Tendencias — lista viva de canciones recientes,
   * agrupada por el motivo por el que destacan. La etiqueta es el título del
   * grupo: no se repite en cada fila ni lleva color (no es un estado).
   */
  import { createQuery, keepPreviousData } from '@tanstack/svelte-query';
  import PageTitle from '$components/shared/PageTitle.svelte';
  import Button from '$components/shared/Button.svelte';
  import FilterChips from '$components/shared/FilterChips.svelte';
  import Sparkline from '$components/diagnostics/Sparkline.svelte';
  import AdminPanel from '$components/housekeeping/AdminPanel.svelte';
  import AdminStatusPill from '$components/housekeeping/AdminStatusPill.svelte';
  import InfoPopover from '$components/housekeeping/InfoPopover.svelte';
  import CaptureState from '$components/housekeeping/curation/CaptureState.svelte';
  import DecisionActions from '$components/housekeeping/curation/DecisionActions.svelte';
  import PendingDrawer from '$components/housekeeping/curation/PendingDrawer.svelte';
  import SongCover from '$components/housekeeping/curation/SongCover.svelte';
  import { CURATION_KEYS, useDecisions } from '$components/housekeeping/curation/decisions.svelte';
  import { getTrends } from '$services/curation';
  import {
    TREND_LABELS,
    bestPosition,
    formatDay,
    groupTrends,
    loadError,
    plural,
    troubledSources,
    warmupDaysLeft
  } from '$utils/curation';
  import type { TrendItem } from '$types/curation';

  const ALL = 'all';
  let genre = $state<string>(ALL);

  const decisions = useDecisions();
  const trendsQ = createQuery(() => ({
    queryKey: [...CURATION_KEYS.trends, genre],
    queryFn: () => getTrends({ genre: genre === ALL ? null : genre }),
    placeholderData: keepPreviousData,
    retry: false
  }));
  const data = $derived(trendsQ.data);
  const items = $derived(data?.items ?? []);
  const groups = $derived(groupTrends(items));
  const status = $derived(data?.status);
  const chips = $derived([{ id: ALL, label: 'Todo' }, ...(data?.genres ?? [])]);
  const genreLabel = $derived(chips.find((c) => c.id === genre)?.label ?? genre);
  const trouble = $derived(troubledSources(status?.sources ?? []));
  const troubleCount = $derived(trouble.failing.length + trouble.stale.length);
  /** Escala común: una curva alta tiene que serlo frente a las demás. */
  const maxStrength = $derived(Math.max(1, ...items.flatMap((i) => i.history.map((h) => h.strength))));
  /** Con el filtro puesto, cero canciones no significa que falten capturas. */
  const hasData = $derived(items.length > 0 || (status?.daysCaptured ?? 0) > 0);

  function movement(delta: number | null): string {
    if (delta === null || delta === 0) return '';
    return delta > 0 ? `sube ${delta}` : `baja ${-delta}`;
  }
  function historyTitle(item: TrendItem): string {
    const first = item.history[0];
    const last = item.history[item.history.length - 1];
    if (!first || !last) return '';
    return `Presencia en listas, del ${formatDay(first.day)} al ${formatDay(last.day)} (${plural(item.history.length, 'día capturado', 'días capturados')})`;
  }
</script>

<PageTitle segments={['Tendencias', 'Housekeeping']} />

<AdminPanel
  title="Tendencias"
  subtitle="Canciones recientes que están ganando popularidad"
  loading={trendsQ.isPending}
  error={trendsQ.isError && !data ? loadError(trendsQ.error, 'No se han podido leer las tendencias.') : null}
  onRetry={() => trendsQ.refetch()}
>
  {#snippet action()}<PendingDrawer {decisions} />{/snippet}

  <CaptureState {hasData} emptyText="La última captura no ha traído ninguna canción." />

  {#if hasData && status}
    <FilterChips items={chips} value={genre} onChange={(g) => (genre = g)} ariaLabel="Filtrar por género" />

    {#if status.warmingUp}
      <section>
        <h3>{TREND_LABELS.rising}</h3>
        <p class="note">
          {warmupDaysLeft(status) === 1 ? 'Falta' : 'Faltan'}
          {plural(warmupDaysLeft(status), 'día', 'días')} de captura para saber qué canciones suben
          ({status.daysCaptured} de {status.daysNeeded}).
        </p>
      </section>
    {/if}

    <div class="groups" class:stale={trendsQ.isPlaceholderData} aria-busy={trendsQ.isPlaceholderData}>
      {#each groups as group (group.label)}
        <section>
          <h3>{TREND_LABELS[group.label]}</h3>
          <ul>
            {#each group.items as item (item.id)}
              {@const best = bestPosition(item)}
              <li class="row" class:closed={item.decision === 'dismissed' || item.decision === 'owned'}>
                <div class="art"><SongCover cover={item.cover} title={item.title} links={item.links} /></div>
                <div class="text">
                  <span class="title">{item.title}</span>
                  <span class="artist">{item.artist}</span>
                  <span class="reason">{item.reason}</span>
                </div>
                <div class="pos">
                  {#if best}
                    <span class="num">n.º {best.position}</span>
                    <span class="where">{best.label}{#if movement(best.delta)}{' · '}{movement(best.delta)}{/if}</span>
                  {/if}
                </div>
                {#if !status.warmingUp}
                  <div class="spark" title={historyTitle(item)}>
                    {#if item.history.length >= 2}
                      <Sparkline
                        points={item.history.map((h) => h.strength)}
                        min={0}
                        max={maxStrength}
                        smooth={false}
                        showLast={false}
                      />
                    {:else}—{/if}
                  </div>
                {/if}
                <div class="act">
                  <DecisionActions
                    title={item.title}
                    decision={item.decision}
                    busy={decisions.isBusy({ trendId: item.id })}
                    requested={decisions.wasRequested({ trendId: item.id })}
                    onDecide={(d) => decisions.set({ trendId: item.id }, item, item.decision, d)}
                    onUndo={() => decisions.undo({ trendId: item.id }, item)}
                  />
                </div>
              </li>
            {/each}
          </ul>
        </section>
      {/each}
    </div>

    {#if trendsQ.isError}
      <div class="none">
        <p>{loadError(trendsQ.error, 'No se han podido leer las tendencias.')}</p>
        <Button variant="secondary" size="sm" onclick={() => trendsQ.refetch()}>Reintentar</Button>
      </div>
    {:else if items.length === 0 && !trendsQ.isPlaceholderData}
      <div class="none">
        {#if genre === ALL}
          <p>No hay canciones que destacar ahora mismo.</p>
        {:else}
          <p>No hay canciones de «{genreLabel}» en tendencias ahora mismo.</p>
          <Button variant="secondary" size="sm" onclick={() => (genre = ALL)}>Ver todos los géneros</Button>
        {/if}
      </div>
    {/if}

    <footer>
      {#if status.lastCapture}<span>Última captura: {formatDay(status.lastCapture)}</span>{/if}
      {#if troubleCount > 0}
        <span class="trouble">
          <AdminStatusPill tone="warn" label={plural(troubleCount, 'fuente con fallos', 'fuentes con fallos')} />
          <InfoPopover label="Ver las fuentes con fallos">
            {#each trouble.failing as s (s.id)}
              <p class="src">{s.label} no responde desde hace {plural(s.failingDays, 'día', 'días')}.</p>
            {/each}
            {#each trouble.stale as s (s.id)}
              <p class="src">{s.label} ya no se actualiza: hay que cambiarla en el backend.</p>
            {/each}
          </InfoPopover>
        </span>
      {/if}
    </footer>
  {/if}
</AdminPanel>

<style>
  .groups { display: flex; flex-direction: column; gap: var(--space-6); transition: opacity var(--duration-fast) var(--ease-ios-default); }
  .groups:empty { display: none; }
  .stale { opacity: 0.5; }
  h3 { margin: 0 0 var(--space-1); font-size: var(--text-base); font-weight: 600; color: var(--text-primary); }
  .note, .none p { margin: 0; font-size: var(--text-sm); color: var(--text-secondary); }
  ul { list-style: none; margin: 0; padding: 0; }

  .row {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    padding: var(--space-3) 0;
    border-bottom: 1px solid var(--separator-subtle);
  }
  .row:last-child { border-bottom: 0; }
  .art { width: 48px; flex-shrink: 0; }
  .art, .text, .pos, .spark { transition: opacity var(--duration-fast) var(--ease-ios-default); }
  .closed :is(.art, .text, .pos, .spark) { opacity: 0.45; }
  .text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
  .title, .artist { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .title { font-size: var(--text-sm); font-weight: 600; color: var(--text-primary); }
  .artist { font-size: var(--text-sm); color: var(--text-secondary); }
  .reason { font-size: var(--text-xs); line-height: 1.4; color: var(--text-secondary); }
  .pos { width: 150px; flex-shrink: 0; display: flex; flex-direction: column; gap: 1px; }
  .num { font-size: var(--text-sm); font-weight: 600; color: var(--text-primary); font-variant-numeric: tabular-nums; }
  .where { font-size: var(--text-xs); color: var(--text-secondary); }
  .spark { width: 88px; height: 28px; flex-shrink: 0; color: var(--viz-focus); }
  .act { width: 208px; flex-shrink: 0; display: flex; justify-content: flex-end; }

  .none { display: flex; flex-direction: column; align-items: center; gap: var(--space-3); padding: var(--space-8) 0; text-align: center; }
  footer { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-4); font-size: var(--text-xs); color: var(--text-secondary); }
  .trouble { display: inline-flex; align-items: center; gap: var(--space-1); }
  .src { margin: 0; }
  .src + .src { margin-top: var(--space-2); }

  @media (max-width: 1280px) { .spark { display: none; } }
  @media (max-width: 860px) {
    .row { flex-wrap: wrap; }
    .text { flex-basis: calc(100% - 48px - var(--space-4)); }
    .pos { width: auto; flex: 1; padding-left: calc(48px + var(--space-4)); }
    .act { width: auto; }
  }
  @media (max-width: 640px) {
    .pos { flex-basis: 100%; }
    .act { width: 100%; justify-content: flex-start; padding-left: calc(48px + var(--space-4)); }
  }
</style>
