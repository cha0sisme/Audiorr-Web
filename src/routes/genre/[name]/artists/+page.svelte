<script lang="ts">
  /** «Ver todo» de los artistas más escuchados de un género (top GLOBAL del
      servidor, backend). Comparte queryKey con la portada del género. */
  import PageTitle from '$components/shared/PageTitle.svelte';
  import { page } from '$app/state';
  import { createQuery } from '@tanstack/svelte-query';
  import SeeAllGrid from '$components/shared/SeeAllGrid.svelte';
  import RecentArtistCard from '$components/home/RecentArtistCard.svelte';
  import { getGenreTopArtists } from '$services/genres';
  import { credentials } from '$stores/credentials.svelte';

  const genre = $derived(decodeURIComponent(page.params.name ?? ''));

  const artistsQ = createQuery(() => ({
    queryKey: ['genreTopArtists', genre],
    queryFn: () => getGenreTopArtists(genre, 50),
    enabled: credentials.isConfigured && genre.length > 0,
    staleTime: 10 * 60 * 1000,
    retry: false
  }));
</script>

<PageTitle segments={[genre, 'Artistas']} />

<SeeAllGrid title={`Artistas más escuchados de ${genre}`} kind="artist">
  {#each artistsQ.data ?? [] as a (a.id)}
    <RecentArtistCard id={a.id} name={a.name} />
  {/each}
</SeeAllGrid>
