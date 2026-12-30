<script lang="ts">
  import PageTitle from '$components/shared/PageTitle.svelte';
  import { page } from '$app/state';
  import { error } from '@sveltejs/kit';
  import { createQuery } from '@tanstack/svelte-query';
  import SeeAllGrid from '$components/shared/SeeAllGrid.svelte';
  import VirtualGrid from '$components/shared/VirtualGrid.svelte';
  import AlbumCard from '$components/shared/AlbumCard.svelte';
  import PlaylistCard from '$components/shared/PlaylistCard.svelte';
  import ArtistCard from '$components/shared/ArtistCard.svelte';
  import * as nav from '$services/NavidromeService';
  import { NEWEST_ALBUMS_REFRESH } from '$services/newest-albums';
  import { getDailyMixes } from '$services/dailyMixes';
  import { getSmartPlaylists } from '$services/smartPlaylists';
  import {
    albumToCardProps,
    playlistToCardProps,
    artistToCardProps
  } from '$utils/navidrome-mappers';
  import {
    dailyMixToProps,
    smartPlaylistToProps,
    filterMyPlaylists
  } from '$utils/playlist-section-mappers';
  import { credentials } from '$stores/credentials.svelte';
  import type { NavidromeAlbum } from '$types/navidrome';
  import CreatePlaylistButton from '$components/shared/CreatePlaylistButton.svelte';

  type LibraryType =
    | 'recent'
    | 'most-played'
    | 'random'
    | 'newest'
    | 'new-releases'
    | 'playlists'
    | 'artists'
    | 'daily-mixes'
    | 'smart-playlists'
    | 'my-playlists';

  type Kind = 'album' | 'playlist' | 'artist';

  // Títulos alineados con las secciones del Home (paridad iOS L.latestAlbums /
  // L.discoverSomethingNew / L.recentReleases).
  const ROUTES: Record<LibraryType, { title: string; kind: Kind }> = {
    'recent':           { title: 'Últimos álbumes añadidos',  kind: 'album' },
    'most-played':      { title: 'Más escuchado',             kind: 'album' },
    'random':           { title: 'Descubre algo nuevo',       kind: 'album' },
    'newest':           { title: 'Nuevos lanzamientos',       kind: 'album' },
    'new-releases':     { title: 'Lanzamientos recientes',    kind: 'album' },
    'playlists':        { title: 'Tus playlists',             kind: 'playlist' },
    'artists':          { title: 'Artistas',                  kind: 'artist' },
    'daily-mixes':      { title: 'Tus mixes diarios',         kind: 'playlist' },
    'smart-playlists':  { title: 'Hecho especialmente para ti', kind: 'playlist' },
    'my-playlists':     { title: 'Mis playlists',             kind: 'playlist' }
  };

  const type = $derived(page.params.type as LibraryType);

  // Validación: si type no existe en nuestro mapa, 404
  $effect(() => {
    if (type && !ROUTES[type]) {
      error(404, `Tipo de librería desconocido: ${type}`);
    }
  });

  const route = $derived(ROUTES[type]);
  const title = $derived(route?.title ?? '');
  const kind = $derived(route?.kind ?? 'album');

  /** Mapea el type al subsonic albumList type. `new-releases` no usa
      `getAlbumList2` directamente — usa `getAlbumsByYear` con el año actual,
      que es lo que la home también consume.

      Ojo: URL `/library/recent` (= "Recientemente añadido") debe pedir
      `newest` a Subsonic — `recent` en el spec significa recently PLAYED,
      no recently ADDED, y eso no es lo que la home consume bajo ese
      título. */
  const albumListType = $derived(
    type === 'recent' ? 'newest'
    : type === 'most-played' ? 'frequent'
    : type === 'newest' ? 'newest'
    : 'random'
  );

  // ============================================================================
  // Albums (recent / most-played / random / newest / new-releases)
  //
  // QueryKey + size alineados con los que usa la home (`+page.svelte`):
  //   - 'newest'    → ['albumList2', 'newest']          size 30
  //   - 'frequent'  → ['albumList2', 'frequent']        size 30
  //   - 'random'    → ['albumList2', 'random']          size 30
  //   - new-releases → ['recentReleases']               size 30
  //
  // Si pedimos un size distinto o una key distinta, el "Ver todo" carga
  // OTRO set de álbumes — eso era el bug: el contador "+25" de SeeAllCard
  // prometía 25 elementos extra (los que no entraban en el carrusel) y al
  // entrar a /library/random aparecían 100 random DISTINTOS porque se
  // disparaba un fetch fresco con otra queryKey. Reusando la cache, el
  // usuario ve exactamente los mismos N items que el carrusel anunciaba.
  // ============================================================================
  const HOME_SIZE = 30;
  const albumsQ = createQuery(() => ({
    queryKey:
      type === 'new-releases' ? ['recentReleases'] : ['albumList2', albumListType],
    queryFn: () =>
      type === 'new-releases'
        ? nav.getRecentReleases(6, HOME_SIZE)
        : nav.getAlbumList2(albumListType, HOME_SIZE),
    enabled: credentials.isConfigured && kind === 'album',
    staleTime: type === 'new-releases' ? 60 * 60 * 1000 : 0,
    ...(albumListType === 'newest' ? NEWEST_ALBUMS_REFRESH : {})
  }));

  // ============================================================================
  // Paginación ("cargar más") para listas de álbumes con orden estable.
  //
  // La primera página sale de la caché compartida con la Home (arriba); las
  // siguientes van en estado local con offset. NO se usa createInfiniteQuery
  // sobre ['albumList2', …] porque cambiaría la forma de esa caché y rompería
  // la Home. `random` no pagina (cada página sería otro sorteo) y
  // `new-releases` es una consulta por año ya acotada.
  // Dedupe por id: si entran álbumes nuevos entre páginas el offset se
  // desplaza y repetiría ítems (y las keys duplicadas del {#each} rompen).
  // ============================================================================
  const PAGE_SIZE = HOME_SIZE;
  const paginates = $derived(
    kind === 'album' && (type === 'recent' || type === 'most-played' || type === 'newest')
  );

  // Estado de paginación etiquetado con el tipo al que pertenece: al cambiar
  // de tipo (misma página, otro params.type) se ignora en el mismo render,
  // sin esperar a un $effect (evita un frame mezclando listas) y una petición
  // en vuelo del tipo anterior no bloquea el botón del nuevo.
  type PageState = {
    forType: LibraryType;
    extra: NavidromeAlbum[];
    /** Hasta dónde se ha pedido. */
    end: number;
    loading: boolean;
    exhausted: boolean;
    error: boolean;
  };
  const emptyPage = (t: LibraryType): PageState => ({
    forType: t,
    extra: [],
    end: 0,
    loading: false,
    exhausted: false,
    error: false
  });
  let pageState = $state<PageState>(emptyPage('recent'));
  const current = $derived(pageState.forType === type ? pageState : emptyPage(type));
  const extraAlbums = $derived(current.extra);
  const loadingMore = $derived(current.loading);
  const exhausted = $derived(current.exhausted);
  const loadMoreError = $derived(current.error);

  const albums = $derived.by<NavidromeAlbum[]>(() => {
    const first = albumsQ.data ?? [];
    if (extraAlbums.length === 0) return first;
    const seen = new Set(first.map((a) => a.id));
    const out = [...first];
    for (const a of extraAlbums) {
      if (seen.has(a.id)) continue;
      seen.add(a.id);
      out.push(a);
    }
    return out;
  });

  async function loadMore() {
    if (!paginates || loadingMore || exhausted || !albumsQ.data) return;
    const requestedType = type;
    const base = current;
    // La Home trae menos de una página → no hay más.
    if (albumsQ.data.length < PAGE_SIZE) {
      pageState = { ...base, exhausted: true };
      return;
    }
    pageState = { ...base, loading: true, error: false };
    // Lo ya pedido, no lo deduplicado, para no repetir la misma ventana; salvo
    // que hayan entrado álbumes nuevos por delante, que la desplazan.
    const offset = Math.max(albums.length, base.end);
    // La primera página se renueva sola: lo que salga de ella se conserva aquí.
    const shown = albums;
    try {
      const page = await nav.getAlbumList2(albumListType, PAGE_SIZE, offset);
      if (requestedType !== type) return; // la vista cambió de tipo
      pageState = {
        ...pageState,
        extra: [...shown, ...page],
        end: offset + PAGE_SIZE,
        loading: false,
        exhausted: page.length < PAGE_SIZE
      };
    } catch {
      if (requestedType !== type) return;
      pageState = { ...pageState, loading: false, error: true };
    }
  }

  /** Carga automática al acercarse al final (con botón de respaldo). */
  function autoLoad(node: HTMLElement) {
    if (typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) void loadMore();
      },
      { rootMargin: '600px 0px' }
    );
    io.observe(node);
    return { destroy: () => io.disconnect() };
  }

  // ============================================================================
  // Playlists — múltiples sub-tipos.
  // ============================================================================

  /** "playlists" legacy: lista raw de Navidrome (todas). Mantenemos por
      backward-compat con `seeAllHref` que aún usa /library/playlists desde
      la home. Las nuevas vistas dedicadas (daily-mixes, etc) tienen su
      propio query. */
  const allPlaylistsQ = createQuery(() => ({
    queryKey: ['library-grid', 'playlists'],
    queryFn: () => nav.getPlaylists(),
    enabled:
      credentials.isConfigured && (type === 'playlists' || type === 'my-playlists')
  }));

  const dailyMixesQ = createQuery(() => ({
    queryKey: ['dailyMixes', credentials.current?.username ?? ''],
    queryFn: () => getDailyMixes(credentials.current!.username),
    enabled: credentials.isConfigured && type === 'daily-mixes',
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000
  }));

  const smartPlaylistsQ = createQuery(() => ({
    queryKey: ['smartPlaylists', credentials.current?.username ?? ''],
    queryFn: () => getSmartPlaylists(credentials.current!.username),
    enabled: credentials.isConfigured && type === 'smart-playlists',
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000
  }));

  /** my-playlists usa el mismo filter que el tab playlists del library. */
  const myPlaylists = $derived(
    type === 'my-playlists'
      ? filterMyPlaylists(allPlaylistsQ.data ?? [], credentials.current?.username)
      : []
  );

  // ============================================================================
  // Artists
  // ============================================================================
  const artistsQ = createQuery(() => ({
    queryKey: ['library-grid', 'artists'],
    queryFn: () => nav.getArtists(),
    enabled: credentials.isConfigured && kind === 'artist'
  }));

  // Apariciones por artista en bulk ("X álbumes · Y apariciones" en las
  // cards). Deriva del catálogo completo (álbumes + canciones paginados) —
  // caro pero cacheable: el catálogo cambia despacio, staleTime generoso.
  // Mientras resuelve, las cards muestran solo los álbumes (label crece
  // reactivamente).
  const appearancesQ = createQuery(() => ({
    queryKey: ['artistAppearances'],
    queryFn: () => nav.getAppearanceCounts(),
    enabled: credentials.isConfigured && kind === 'artist',
    staleTime: 30 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
    retry: false
  }));
  const appearances = $derived(appearancesQ.data);

  // Para vistas con N potencialmente grande (cientos de items) virtualizamos
  // — bibliotecas serias pueden tener 500+ playlists o artistas. Para los
  // tipos cap-30 (recent, most-played, etc.) un grid normal es suficiente
  // y evita el overhead arquitectural del VirtualGrid.
  const shouldVirtualize = $derived(
    type === 'playlists' || type === 'my-playlists' || kind === 'artist'
  );
</script>

<PageTitle segments={[title]} />

{#snippet createPlaylistAction()}
  <CreatePlaylistButton />
{/snippet}

<SeeAllGrid
  {title}
  {kind}
  wrapper={shouldVirtualize ? 'plain' : 'grid'}
  headerAction={type === 'playlists' || type === 'my-playlists'
    ? createPlaylistAction
    : undefined}
>
  {#if type === 'playlists' && allPlaylistsQ.data}
    <VirtualGrid
      items={allPlaylistsQ.data}
      minItemWidth={180}
      estimateRowHeight={285}
      getKey={(p) => p.id}
    >
      {#snippet item(p)}
        {@const props = playlistToCardProps(p)}
        <PlaylistCard {...props} />
      {/snippet}
    </VirtualGrid>
  {:else if type === 'my-playlists'}
    <VirtualGrid
      items={myPlaylists}
      minItemWidth={180}
      estimateRowHeight={285}
      getKey={(p) => p.id}
    >
      {#snippet item(p)}
        {@const props = playlistToCardProps(p)}
        <PlaylistCard {...props} />
      {/snippet}
    </VirtualGrid>
  {:else if kind === 'artist' && artistsQ.data}
    <VirtualGrid
      items={artistsQ.data}
      minItemWidth={140}
      estimateRowHeight={230}
      gap={24}
      getKey={(a) => a.id}
    >
      {#snippet item(a)}
        {@const props = artistToCardProps(a)}
        <ArtistCard {...props} appearsCount={appearances?.get(a.id) ?? 0} />
      {/snippet}
    </VirtualGrid>
  {:else if kind === 'album'}
    {#if albumsQ.data}
      {#each albums as a (a.id)}
        {@const props = albumToCardProps(a)}
        <AlbumCard
          {...props}
          subtitleMode={type === 'new-releases' ? 'year' : 'artist'}
        />
      {/each}
    {/if}
  {:else if type === 'daily-mixes'}
    {#if dailyMixesQ.data}
      {#each dailyMixesQ.data as mix (mix.navidromeId ?? mix.mixNumber)}
        {@const props = dailyMixToProps(mix)}
        <PlaylistCard {...props} />
      {/each}
    {/if}
  {:else if type === 'smart-playlists'}
    {#if smartPlaylistsQ.data}
      {#each smartPlaylistsQ.data as sp (sp.navidromeId ?? sp.playlistKey)}
        {@const props = smartPlaylistToProps(sp)}
        <PlaylistCard {...props} />
      {/each}
    {/if}
  {/if}
</SeeAllGrid>

{#if paginates && albumsQ.data && !exhausted}
  <div class="load-more" use:autoLoad aria-live="polite">
    <button
      type="button"
      class="load-more-btn"
      onclick={() => void loadMore()}
      disabled={loadingMore}
    >
      {#if loadingMore}
        Cargando…
      {:else if loadMoreError}
        No se pudo cargar. Reintentar
      {:else}
        Cargar más
      {/if}
    </button>
  </div>
{/if}

<style>
  .load-more {
    display: flex;
    justify-content: center;
    padding: var(--space-6) var(--space-4) var(--space-8);
  }
  .load-more-btn {
    min-height: 36px;
    padding: 0 var(--space-5);
    border: 0;
    border-radius: var(--radius-full);
    background: var(--bg-surface-elevated);
    color: var(--text-secondary);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: 600;
    cursor: pointer;
    transition:
      background var(--duration-fast) var(--ease-ios-default),
      color var(--duration-fast) var(--ease-ios-default);
  }
  .load-more-btn:hover:not(:disabled) {
    background: var(--bg-surface-hover);
    color: var(--text-primary);
  }
  .load-more-btn:disabled {
    cursor: progress;
    opacity: 0.7;
  }
  .load-more-btn:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }
</style>

