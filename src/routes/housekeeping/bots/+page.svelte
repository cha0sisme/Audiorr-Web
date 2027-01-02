<script lang="ts">
  /** Housekeeping › Bots › Estado — quién está trabajando y quién no, y por qué. */
  import { createQuery, useQueryClient } from '@tanstack/svelte-query';
  import PageTitle from '$components/shared/PageTitle.svelte';
  import Button from '$components/shared/Button.svelte';
  import AdminPanel from '$components/housekeeping/AdminPanel.svelte';
  import BotRow from '$components/housekeeping/bots/BotRow.svelte';
  import DownloadsBotRow from '$components/housekeeping/downloads/DownloadsBotRow.svelte';
  import { BOT_KEYS, botsQuery, useBotControl } from '$components/housekeeping/bots/bots.svelte';
  import { botInfo, botsLoadError } from '$utils/bots';

  const client = useQueryClient();
  const botsQ = createQuery(botsQuery);
  const control = useBotControl();
  const working = $derived(botsQ.data?.bots.find((b) => b.state === 'running'));

  // El horario depende de la hora: se mira con cada lectura.
  const now = $derived(new Date(botsQ.dataUpdatedAt || Date.now()));

  // Al terminar una tanda puede haber cambios y propuestas nuevas.
  let was: string | undefined;
  $effect(() => {
    if (was && was !== working?.id) {
      void client.invalidateQueries({ queryKey: BOT_KEYS.log });
      void client.invalidateQueries({ queryKey: BOT_KEYS.fixTotals });
    }
    was = working?.id;
  });
</script>

<PageTitle segments={['Bots', 'Housekeeping']} />

<AdminPanel
  title="Bots"
  subtitle={working
    ? `Trabajando: ${botInfo(working.id, working.label).name}. Van de uno en uno.`
    : 'Ninguno está trabajando. Miran si hay algo que hacer cada 30 minutos.'}
  loading={botsQ.isPending}
  error={botsQ.isError && !botsQ.data ? botsLoadError(botsQ.error, 'No se ha podido leer el estado de los bots.') : null}
  onRetry={() => botsQ.refetch()}
>
  {#snippet action()}
    {#if botsQ.data && !botsQ.data.killAll}
      <Button variant="secondary" size="sm" loading={control.busy.has('*')} onclick={() => control.brake(true)}>Freno general</Button>
    {/if}
  {/snippet}

  {#if botsQ.data}
    {#if botsQ.isError}<p class="stale" role="status">No se ha podido actualizar. Esto es lo último que se sabe.</p>{/if}
    <div>
      {#each botsQ.data.bots as bot (bot.id)}
        <BotRow {bot} all={botsQ.data} {control} {now} />
      {/each}
      <DownloadsBotRow />
    </div>
  {/if}
</AdminPanel>

<style>
  .stale { margin: 0; font-size: var(--text-sm); color: var(--status-warning-text); }
</style>
