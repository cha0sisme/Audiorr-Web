<script lang="ts">
  /**
   * Portada de un género (/genre/<g>): tres filas con «Ver todo».
   *   1. Álbumes del género (Navidrome `byGenre`, nombre exacto).
   *   2. Playlists relacionadas (backend, por contenido; visibles para el
   *      cuenta del Bearer).
   *   3. Artistas más escuchados del género (backend, scrobbles globales).
   *
   * Vista propia de la web (iOS no la tiene). Las filas 2 y 3 son
   * opcionales: si el backend no tiene los endpoints (404), la lista viene
   * vacía o la llamada falla, la fila no se pinta.
   *
   * Ojo: Navidrome filtra por nombre de género exacto y el backend tokeniza
   * («Hip Hop» == «Hip-Hop»), así que filas 1 y 2/3 pueden no coincidir al
   * 100 % en bibliotecas con etiquetas inconsistentes. Es esperado.
   */
  import PageTitle from '$components/shared/PageTitle.svelte';
  import { page } from '$app/state';
  import { createQuery } from '@tanstack/svelte-query';
  import SeeAllGrid from '$components/shared/SeeAllGrid.svelte';
  import HorizontalScrollSection from '$components/shared/HorizontalScrollSection.svelte';
  import AlbumCard from '$components/shared/AlbumCard.svelte';
  import PlaylistCard from '$components/shared/PlaylistCard.svelte';
  import RecentArtistCard from '$components/home/RecentArtistCard.svelte';
  import * as nav from '$services/NavidromeService';
  import { getGenrePlaylists, getGenreTopArtists, genrePlaylistCoverUrl } from '$services/genres';
  import { albumToCardProps } from '$utils/navidrome-mappers';
  import { credentials } from '$stores/credentials.svelte';
  import type { NavidromeAlbum } from '$types/navidrome';

  const genre = $derived(decodeURIComponent(page.params.name ?? ''));
  const base = $derived(`/genre/${encodeURIComponent(genre)}`);

  // Misma queryKey y tamaño que /genre/<g>/albums → al entrar en «Ver todo»
  // los álbumes ya están en caché.
  const albumsQ = createQuery(() => ({
    queryKey: ['albumsByGenre', genre],
    queryFn: () => nav.getAlbumsByGenre(genre, 500),
    enabled: credentials.isConfigured && genre.length > 0,
    staleTime: 5 * 60 * 1000
  }));

  // Mismas keys que las vistas «Ver todo» (limit 50) para compartir caché.
  const playlistsQ = createQuery(() => ({
    queryKey: ['genrePlaylists', genre, credentials.current?.username ?? ''],
    queryFn: () => getGenrePlaylists(genre, 50),
    enabled: credentials.isConfigured && genre.length > 0,
    staleTime: 10 * 60 * 1000,
    retry: false
  }));

  const artistsQ = createQuery(() => ({
    queryKey: ['genreTopArtists', genre],
    queryFn: () => getGenreTopArtists(genre, 50),
    enabled: credentials.isConfigured && genre.length > 0,
    staleTime: 10 * 60 * 1000,
    retry: false
  }));

  /** Más recientes primero (paridad con la vista de álbumes, orden por año). */
  const albums = $derived.by<NavidromeAlbum[]>(() =>
    [...(albumsQ.data ?? [])].sort((a, b) => {
      const ya = a.year ?? -Infinity;
      const yb = b.year ?? -Infinity;
      if (ya !== yb) return yb - ya;
      return a.name.localeCompare(b.name, 'es');
    })
  );
  const playlists = $derived(playlistsQ.data ?? []);
  const artists = $derived(artistsQ.data ?? []);

  const subtitle = $derived.by(() => {
    const n = albums.length;
    if (n === 0) return undefined;
    const songs = albums.reduce((sum, a) => sum + (a.songCount ?? 0), 0);
    const albumsLabel = `${n} ${n === 1 ? 'álbum' : 'álbumes'}`;
    if (songs === 0) return albumsLabel;
    return `${albumsLabel} · ${songs} ${songs === 1 ? 'canción' : 'canciones'}`;
  });
</script>

<PageTitle segments={[genre]} />

<SeeAllGrid title={genre} {subtitle} kind="album" wrapper="plain">
  <!-- HorizontalScrollSection recorta a lo que cabe en una fila y pinta la
       tarjeta «Ver todo» (+N) cuando sobran elementos. -->
  <div class="rows">
    {#if albums.length > 0}
      <HorizontalScrollSection
        title="Álbumes"
        items={albums}
        seeAllHref={`${base}/albums`}
      >
        {#snippet item(a)}
          {@const props = albumToCardProps(a)}
          <AlbumCard {...props} subtitleMode="year" />
        {/snippet}
      </HorizontalScrollSection>
    {/if}

    {#if playlists.length > 0}
      <HorizontalScrollSection
        title="Playlists"
        items={playlists}
        seeAllHref={`${base}/playlists`}
      >
        {#snippet item(p)}
          <PlaylistCard
            id={p.id}
            name={p.name}
            songCount={p.songCount}
            owner={p.owner ?? undefined}
            coverUrl={genrePlaylistCoverUrl(p)}
            href={`/playlist/${p.id}`}
          />
        {/snippet}
      </HorizontalScrollSection>
    {/if}

    {#if artists.length > 0}
      <HorizontalScrollSection
        title="Artistas más escuchados"
        items={artists}
        seeAllHref={`${base}/artists`}
        seeAllShape="round"
      >
        {#snippet item(a)}
          <RecentArtistCard id={a.id} name={a.name} />
        {/snippet}
      </HorizontalScrollSection>
    {/if}
  </div>
</SeeAllGrid>

<style>
  .rows {
    display: grid;
    gap: var(--space-8);
  }
</style>
