<script lang="ts">
  /** «Ver todo» de playlists relacionadas con un género (backend, por
      contenido). Comparte queryKey con la portada del género. */
  import PageTitle from '$components/shared/PageTitle.svelte';
  import { page } from '$app/state';
  import { createQuery } from '@tanstack/svelte-query';
  import SeeAllGrid from '$components/shared/SeeAllGrid.svelte';
  import PlaylistCard from '$components/shared/PlaylistCard.svelte';
  import { getGenrePlaylists, genrePlaylistCoverUrl } from '$services/genres';
  import { credentials } from '$stores/credentials.svelte';

  const genre = $derived(decodeURIComponent(page.params.name ?? ''));

  const playlistsQ = createQuery(() => ({
    queryKey: ['genrePlaylists', genre, credentials.current?.username ?? ''],
    queryFn: () => getGenrePlaylists(genre, 50),
    enabled: credentials.isConfigured && genre.length > 0,
    staleTime: 10 * 60 * 1000,
    retry: false
  }));
</script>

<PageTitle segments={[genre, 'Playlists']} />

<SeeAllGrid title={`Playlists de ${genre}`} kind="playlist">
  {#each playlistsQ.data ?? [] as p (p.id)}
    <PlaylistCard
      id={p.id}
      name={p.name}
      songCount={p.songCount}
      owner={p.owner ?? undefined}
      coverUrl={genrePlaylistCoverUrl(p)}
      href={`/playlist/${p.id}`}
    />
  {/each}
</SeeAllGrid>
