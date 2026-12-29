<script lang="ts">
  /** Historial de géneros añadidos, con «Deshacer» por disco. */
  import { createQuery } from '@tanstack/svelte-query';
  import Button from '$components/shared/Button.svelte';
  import DetailDrawer from '$components/housekeeping/DetailDrawer.svelte';
  import { getGenreHistory } from '$services/curation';
  import { loadError, plural, readGenreBatch } from '$utils/curation';
  import { CURATION_KEYS } from './decisions.svelte';
  import type { GenreIdeas } from './genres.svelte';

  let { ideas }: { ideas: GenreIdeas } = $props();
  let open = $state(false);

  const historyQ = createQuery(() => ({
    queryKey: CURATION_KEYS.genreHistory,
    queryFn: () => getGenreHistory(),
    enabled: open,
    staleTime: 0,
    retry: false
  }));
  const when = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeStyle: 'short' });
  const batches = $derived((historyQ.data?.items ?? []).map((b) => ({ ...b, ...readGenreBatch(b) })));
</script>

<Button variant="secondary" size="sm" onclick={() => (open = true)}>Historial</Button>

<DetailDrawer {open} title="Historial de géneros" onClose={() => (open = false)}>
  {#if historyQ.isPending}
    <p aria-busy="true">Cargando…</p>
  {:else if historyQ.isError && !historyQ.data}
    <p>{loadError(historyQ.error, 'No se ha podido leer el historial.')}</p>
    <Button variant="secondary" size="sm" onclick={() => historyQ.refetch()}>Reintentar</Button>
  {:else if batches.length === 0}
    <p>Aún no has añadido ningún género desde aquí.</p>
  {:else}
    {#each batches as batch (batch.batchId)}
      {@const error = ideas.errors.get(batch.batchId)}
      <section>
        <header>
          <span class="when">{when.format(new Date(batch.at))}</span>
          {#if batch.undoneAt}
            <span class="sub">Deshecho</span>
          {:else if batch.canUndo}
            <Button
              variant="ghost"
              size="sm"
              loading={ideas.busy.has(batch.batchId)}
              onclick={() => ideas.undoBatch(batch.batchId, batch.albumId)}>Deshacer</Button>
          {/if}
        </header>
        <p>
          <a href={`/album/${batch.albumId}`}>Disco de {batch.songs[0]?.artist ?? 'artista desconocido'}</a>
          · {plural(batch.changed, 'canción cambiada', 'canciones cambiadas')}
        </p>
        {#if batch.added.length > 0}<p class="added">+ {batch.added.join(', ')}</p>{/if}
        {#each batch.failed as song (song.songId)}
          <p class="error">{song.title}: {song.error}</p>
        {/each}
        {#if error}<p class="error" role="alert">{error}</p>{/if}
      </section>
    {/each}
  {/if}
</DetailDrawer>

<style>
  p { margin: 0 0 2px; font-size: var(--text-sm); line-height: 1.4; color: var(--text-secondary); overflow-wrap: anywhere; }
  section { padding: var(--space-3) 0; border-bottom: 1px solid var(--separator-subtle); }
  section:last-child { border-bottom: 0; }
  header { display: flex; align-items: center; justify-content: space-between; min-height: 32px; }
  .when { font-size: var(--text-sm); font-weight: 600; color: var(--text-primary); }
  .sub { font-size: var(--text-sm); color: var(--text-secondary); }
  a { color: var(--text-accent); text-decoration: none; }
  a:hover { text-decoration: underline; }
  .added { color: var(--text-primary); }
  .error { font-size: var(--text-xs); color: var(--status-danger-text); }
</style>
