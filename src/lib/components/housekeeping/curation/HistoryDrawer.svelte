<script lang="ts">
  /** Historial de aprobaciones, con «Deshacer» por lote. */
  import { createQuery } from '@tanstack/svelte-query';
  import Button from '$components/shared/Button.svelte';
  import DetailDrawer from '$components/housekeeping/DetailDrawer.svelte';
  import { getSelectionHistory } from '$services/curation';
  import { loadError } from '$utils/curation';
  import { CURATION_KEYS } from './decisions.svelte';

  type Props = {
    undoing: ReadonlySet<string>;
    onUndo: (batchId: string) => void;
  };
  let { undoing, onUndo }: Props = $props();
  let open = $state(false);

  const historyQ = createQuery(() => ({
    queryKey: CURATION_KEYS.history,
    queryFn: () => getSelectionHistory(),
    enabled: open,
    staleTime: 0,
    retry: false
  }));
  const when = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeStyle: 'short' });
  const batches = $derived(historyQ.data?.items ?? []);

  /** Solo se explica lo que NO acabó en «subida»: el resto ya lo dicen las cifras. */
  const NOTE: Record<string, string> = {
    undone: 'deshecha',
    failed: 'no aplicada',
    unverified: 'sin confirmar',
    writing: 'sin confirmar',
    undoing: 'a medio deshacer'
  };
</script>

<Button variant="secondary" size="sm" onclick={() => (open = true)}>Historial</Button>

<DetailDrawer {open} title="Historial de aprobaciones" onClose={() => (open = false)}>
  {#if historyQ.isPending}
    <p class="note" aria-busy="true">Cargando…</p>
  {:else if historyQ.isError && !historyQ.data}
    <p class="note">{loadError(historyQ.error, 'No se ha podido leer el historial.')}</p>
    <Button variant="secondary" size="sm" onclick={() => historyQ.refetch()}>Reintentar</Button>
  {:else if batches.length === 0}
    <p class="note">Aún no has aprobado ninguna canción desde aquí.</p>
  {:else}
    {#each batches as batch (batch.batchId)}
      <section>
        <header>
          <span class="when">{when.format(new Date(batch.at))}</span>
          {#if batch.canUndo}
            <Button
              variant="ghost"
              size="sm"
              loading={undoing.has(batch.batchId)}
              onclick={() => onUndo(batch.batchId)}>Deshacer</Button>
          {/if}
        </header>
        <ul>
          {#each batch.songs as song (song.songId)}
            <li>
              <span class="song">{song.title} <span class="artist">{song.artist}</span></span>
              <span class="count">
                {song.before} → {song.after}{#if NOTE[song.status]}{' · '}{NOTE[song.status]}{/if}
              </span>
            </li>
          {/each}
        </ul>
      </section>
    {/each}
  {/if}
</DetailDrawer>

<style>
  .note { margin: 0 0 var(--space-3); font-size: var(--text-sm); color: var(--text-secondary); }
  section { padding: var(--space-3) 0; border-bottom: 1px solid var(--separator-subtle); }
  section:last-child { border-bottom: 0; }
  header { display: flex; align-items: center; justify-content: space-between; min-height: 32px; }
  .when { font-size: var(--text-sm); font-weight: 600; color: var(--text-primary); }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; justify-content: space-between; gap: var(--space-3); padding: 3px 0; font-size: var(--text-sm); }
  .song { min-width: 0; color: var(--text-primary); overflow-wrap: anywhere; }
  .artist { color: var(--text-secondary); }
  .count { flex-shrink: 0; color: var(--text-secondary); font-variant-numeric: tabular-nums; }
</style>
