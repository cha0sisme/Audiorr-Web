<script lang="ts">
  /**
   * Housekeeping › Curaduría › Géneros — discos con un género muy general y los
   * que se les podrían añadir. Nada se escribe en los archivos sin aceptarlo.
   *
   * La lista no se recarga sola: lo decidido conserva su sitio y lo que va
   * encontrando la búsqueda se ofrece con «Ver N nuevos».
   */
  import { createInfiniteQuery, createQuery } from '@tanstack/svelte-query';
  import PageTitle from '$components/shared/PageTitle.svelte';
  import Button from '$components/shared/Button.svelte';
  import AdminPanel from '$components/housekeeping/AdminPanel.svelte';
  import AdminStatusPill from '$components/housekeeping/AdminStatusPill.svelte';
  import DismissedGenresDrawer from '$components/housekeeping/curation/DismissedGenresDrawer.svelte';
  import GenreHistoryDrawer from '$components/housekeeping/curation/GenreHistoryDrawer.svelte';
  import GenreIdeaRow from '$components/housekeeping/curation/GenreIdeaRow.svelte';
  import { CURATION_KEYS } from '$components/housekeeping/curation/decisions.svelte';
  import { useGenreIdeas } from '$components/housekeeping/curation/genres.svelte';
  import { getGenreHistory, getGenreIdeas } from '$services/curation';
  import { genreAlbums, loadError, nextGenreOffset, plural, readGenreBatch } from '$utils/curation';
  import type { GenrePage } from '$types/curation';

  const PAGE = 20;
  const ideas = useGenreIdeas();

  const listQ = createInfiniteQuery(() => ({
    queryKey: CURATION_KEYS.genres,
    queryFn: async ({ pageParam }: { pageParam: number }): Promise<GenrePage> => {
      if (pageParam > 0) return getGenreIdeas('suggested', pageParam, PAGE);
      // Lo que quedó a medias, delante.
      const [writing, partial, open] = await Promise.all([
        getGenreIdeas('applying'),
        getGenreIdeas('partial'),
        getGenreIdeas('suggested', 0, PAGE)
      ]);
      return { ...open, items: [...writing.items, ...partial.items, ...open.items] };
    },
    initialPageParam: 0,
    getNextPageParam: (_last: GenrePage, pages: GenrePage[]) => nextGenreOffset(pages),
    staleTime: Infinity,
    // Cada entrada empieza de cero: lo decidido la vez anterior ya no está.
    gcTime: 0,
    retry: false
  }));
  const items = $derived(genreAlbums(listQ.data));
  const listed = $derived(listQ.data?.pages[listQ.data.pages.length - 1]);

  /** Solo totales y progreso. */
  const statusQ = createQuery(() => ({
    queryKey: CURATION_KEYS.genreStatus,
    queryFn: () => getGenreIdeas('suggested', 0, 1),
    enabled: listQ.isSuccess,
    gcTime: 0,
    retry: false,
    // Vacía puede ser que la primera búsqueda aún no haya empezado.
    refetchInterval: (q) => (q.state.data?.scanning ? 10_000 : items.length === 0 ? 30_000 : false)
  }));
  const status = $derived(statusQ.data ?? listed);
  /** Un total leído antes que la lista no dice nada nuevo. */
  const fresh = $derived(
    statusQ.data && listed && statusQ.dataUpdatedAt >= listQ.dataUpdatedAt
      ? statusQ.data.totals.suggested - listed.totals.suggested
      : 0
  );
  const progress = $derived(status?.progress?.total ? status.progress : null);

  // Sin nada en pantalla no hay sitio que respetar: lo nuevo entra directamente.
  $effect(() => {
    if (items.length === 0 && fresh > 0 && !listQ.isFetching) void listQ.refetch();
  });

  const writing = $derived(items.some((i) => i.status === 'applying'));
  const applied = $derived(items.some((i) => i.status === 'applied'));
  $effect(() => {
    if (!writing) return;
    // Un fallo suelto no importa: se vuelve a preguntar.
    const timer = setInterval(() => void ideas.settle().catch(() => {}), 3000);
    return () => clearInterval(timer);
  });

  // Por qué quedó a medias solo lo cuenta el historial.
  const historyQ = createQuery(() => ({
    queryKey: [...CURATION_KEYS.genreHistory, 'failures'],
    queryFn: () => getGenreHistory(100),
    enabled: items.some((i) => i.status === 'partial'),
    retry: false
  }));
  function failureOf(albumId: string): string | null {
    const batch = historyQ.data?.items.find((b) => b.albumId === albumId);
    const failed = batch ? readGenreBatch(batch).failed : [];
    const first = failed[0];
    return first ? `${plural(failed.length, 'canción ha fallado', 'canciones han fallado')}. ${first.title}: ${first.error}` : null;
  }
</script>

<PageTitle segments={['Géneros sugeridos', 'Housekeeping']} />

<AdminPanel
  title="Géneros sugeridos"
  subtitle="Afina los discos con un género demasiado general"
  loading={listQ.isPending}
  error={listQ.isError && !listQ.data ? loadError(listQ.error, 'No se han podido leer los géneros sugeridos.') : null}
  onRetry={() => listQ.refetch()}
>
  {#snippet action()}
    {#if status}
      <div class="tools">
        <GenreHistoryDrawer {ideas} />
        <DismissedGenresDrawer {ideas} count={status.totals.dismissed} />
      </div>
    {/if}
  {/snippet}

  {#if status?.scanning}
    <div class="scan">
      <AdminStatusPill tone="running" label="Buscando géneros" />
      {#if progress}
        <progress value={progress.done} max={progress.total} aria-label="Discos consultados"></progress>
        <span>{progress.done} de {progress.total} discos</span>
      {/if}
      <span>La primera vez tarda cerca de una hora. Puedes ir decidiendo.</span>
    </div>
  {:else if status?.scanError && items.length > 0}
    <p class="note">La última búsqueda no ha terminado: {status.scanError}</p>
  {/if}

  {#if items.length > 0}
    <p class="note">Solo se añaden géneros, nunca se quitan.</p>
    {#if listed && !listed.playlistsKnown}
      <p class="note">No se han podido leer las playlists: no se sabe en cuáles entrarían.</p>
    {/if}
    {#if applied}
      <p class="note" role="status">
        Navidrome tarda hasta 24 horas en ver los géneros añadidos, y las playlists hasta 6 horas más.
      </p>
    {/if}
    {#if fresh > 0}
      <div>
        <Button variant="secondary" size="sm" loading={listQ.isRefetching} onclick={() => listQ.refetch()}>
          Ver {plural(fresh, 'nuevo', 'nuevos')}
        </Button>
      </div>
    {/if}
    <div>
      {#each items as idea (idea.albumId)}
        <GenreIdeaRow
          {idea}
          {ideas}
          playlistsKnown={listed?.playlistsKnown ?? true}
          failure={idea.status === 'partial' ? failureOf(idea.albumId) : null}
        />
      {/each}
    </div>
    {#if listQ.isFetchNextPageError}
      <p class="note center">{loadError(listQ.error, 'No se han podido leer más discos.')}</p>
    {/if}
    {#if listQ.hasNextPage}
      <div class="center">
        <Button
          variant="secondary"
          size="sm"
          loading={listQ.isFetchingNextPage}
          disabled={ideas.busy.size > 0}
          onclick={() => listQ.fetchNextPage()}>Cargar más</Button>
      </div>
    {/if}
  {:else if !status?.scanning}
    <p class="note center none">
      {status?.scanError ? `No se han podido buscar géneros: ${status.scanError}` : 'No quedan géneros por sugerir.'}
    </p>
  {/if}
</AdminPanel>

<style>
  .tools { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--space-2); }
  .scan { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2) var(--space-3); font-size: var(--text-sm); color: var(--text-secondary); font-variant-numeric: tabular-nums; }
  progress { appearance: none; width: 140px; height: 4px; border: 0; border-radius: var(--radius-full); background: var(--viz-track); overflow: hidden; }
  progress::-webkit-progress-bar { background: var(--viz-track); }
  progress::-webkit-progress-value { background: var(--viz-focus); }
  progress::-moz-progress-bar { background: var(--viz-focus); }
  .note { margin: 0; font-size: var(--text-sm); color: var(--text-secondary); }
  .center { display: flex; justify-content: center; text-align: center; }
  .none { padding: var(--space-8) 0; }

  @media (max-width: 640px) {
    /* En fila no dejan sitio al título. */
    .tools { flex-direction: column; align-items: flex-end; }
  }
</style>
