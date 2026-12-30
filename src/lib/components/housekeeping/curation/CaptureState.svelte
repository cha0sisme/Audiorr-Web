<script lang="ts">
  /**
   * Estado de la captura diaria (bot `trends`), de la que salen Tendencias y
   * Recomendaciones. Sin datos ocupa el hueco del contenido; con datos, es una
   * línea discreta y solo si hay algo que decir.
   */
  import { createQuery, useQueryClient } from '@tanstack/svelte-query';
  import Button from '$components/shared/Button.svelte';
  import AdminStatusPill from '$components/housekeeping/AdminStatusPill.svelte';
  import { AdminApiError } from '$services/admin-request';
  import { enableTrendsBot, getTrendsBot, runTrendsBot } from '$services/curation';
  import { botRunRefusal, formatDay } from '$utils/curation';
  import { toasts } from '$stores/toasts.svelte';
  import { CURATION_KEYS } from './decisions.svelte';

  type Props = {
    hasData: boolean;
    /** Qué decir cuando la captura funciona pero no hay nada que enseñar. */
    emptyText: string;
  };
  let { hasData, emptyText }: Props = $props();

  const client = useQueryClient();
  const botQ = createQuery(() => ({
    queryKey: CURATION_KEYS.bot,
    queryFn: getTrendsBot,
    staleTime: 15_000,
    retry: false,
    refetchInterval: (q) => (q.state.data?.state === 'running' ? 10_000 : false)
  }));
  const bot = $derived(botQ.data);
  const running = $derived(bot?.state === 'running');
  let acting = $state(false);

  // Al terminar una captura hay listas nuevas que leer.
  let wasRunning = false;
  $effect(() => {
    if (wasRunning && !running) {
      void client.invalidateQueries({ queryKey: CURATION_KEYS.trends });
      void client.invalidateQueries({ queryKey: CURATION_KEYS.recommendations });
    }
    wasRunning = running;
  });

  async function start(enable: boolean) {
    if (acting) return;
    acting = true;
    let enabled = false;
    try {
      if (enable) {
        await enableTrendsBot();
        enabled = true;
      }
      await runTrendsBot();
    } catch (err) {
      const refused = err instanceof AdminApiError && err.status === 409;
      const detail = refused
        ? botRunRefusal(err.code, bot?.config.activeWindow?.start)
        : err instanceof Error
          ? err.message
          : undefined;
      if (enabled) toasts.info('Captura activada', detail);
      else if (refused) toasts.info('La captura no ha empezado', detail);
      else toasts.error('No se ha podido activar la captura', detail);
    } finally {
      await client.invalidateQueries({ queryKey: CURATION_KEYS.bot });
      acting = false;
    }
  }
</script>

{#if !hasData}
  <div class="empty">
    {#if botQ.isPending}
      <p aria-busy="true">Comprobando la captura diaria…</p>
    {:else if botQ.isError || !bot}
      <p>{emptyText}</p>
      <p>No se ha podido comprobar el estado de la captura diaria.</p>
    {:else if running}
      <AdminStatusPill tone="running" label="Capturando listas" />
      <p>La primera captura tarda unos 5 minutos. Las canciones aparecerán aquí al terminar.</p>
    {:else if !bot.config.enabled}
      <h3>La captura diaria está apagada</h3>
      <p>Actívala para empezar a seguir las listas. La primera captura tarda unos 5 minutos.</p>
      <Button size="sm" loading={acting} onclick={() => start(true)}>Activar captura</Button>
    {:else if bot.killAll}
      <h3>La captura diaria está en pausa</h3>
      <p>{botRunRefusal('kill_all')}</p>
    {:else if !bot.lastRun?.finishedAt}
      <p>La captura está activada, pero todavía no ha corrido.</p>
      <Button variant="secondary" size="sm" loading={acting} onclick={() => start(false)}>Capturar ahora</Button>
    {:else}
      <p>{emptyText}</p>
    {/if}
  </div>
{:else if bot && (running || !bot.config.enabled || bot.killAll)}
  <div class="line">
    {#if running}
      <AdminStatusPill tone="running" label="Capturando listas" />
    {:else}
      <AdminStatusPill tone="warn" label={bot.config.enabled ? 'Captura en pausa' : 'Captura apagada'} />
      {#if bot.lastRun?.finishedAt}<span>Última: {formatDay(bot.lastRun.finishedAt)}</span>{/if}
      {#if !bot.config.enabled}
        <Button variant="ghost" size="sm" loading={acting} onclick={() => start(true)}>Activar captura</Button>
      {/if}
    {/if}
  </div>
{/if}

<style>
  .empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-10) var(--space-4);
    text-align: center;
  }
  .empty h3 { margin: 0; font-size: var(--text-base); font-weight: 600; color: var(--text-primary); }
  .empty p { margin: 0; max-width: 44ch; font-size: var(--text-sm); color: var(--text-secondary); }
  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    font-size: var(--text-sm);
    color: var(--text-secondary);
  }
</style>
