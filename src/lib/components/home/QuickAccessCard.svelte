<script lang="ts">
  import type { HTMLAnchorAttributes } from 'svelte/elements';
  import { MusicNote, Play, User } from 'phosphor-svelte';
  import { createQuery } from '@tanstack/svelte-query';
  import EqualizerIcon from '$components/shared/EqualizerIcon.svelte';
  import CoverImage from '$components/shared/CoverImage.svelte';
  import { player, type PlaybackContext } from '$stores/player.svelte';
  import * as nav from '$services/NavidromeService';
  import { artistAvatarUrl } from '$utils/navidrome-mappers';

  type Props = HTMLAnchorAttributes & {
    /** ID del item — para detectar si el playback viene de aquí. */
    id: string;
    /** Tipo de contexto que representa esta card (album/playlist/etc). */
    contextType?: NonNullable<PlaybackContext>['type'];
    title: string;
    coverUrl?: string | undefined;
    href?: string | undefined;
    /** Pre-fetch del hero del cover on hover/focus. */
    prefetchHero?: () => void;
  };

  let {
    id,
    contextType = 'album',
    title,
    coverUrl,
    href = '#',
    prefetchHero,
    ...rest
  }: Props = $props();

  const isCurrent = $derived(player.isPlayingFrom(contextType, id));

  // Para items playlist del Jump Back In, el backend a veces envia `title`
  // con el nombre de la cancion en vez del nombre de la playlist (entries
  // construidas desde scrobbles donde el title del scrobble es de la
  // pista). Resolvemos el nombre real via Navidrome y override.
  // Reutiliza la queryKey ['playlist', id] que ya consumen PlaylistCard y
  // PlaylistDetail -- mismas fetches dedupeadas por TanStack.
  const playlistQ = createQuery(() => ({
    queryKey: ['playlist', id],
    queryFn: () => nav.getPlaylist(id),
    enabled: contextType === 'playlist' && !/^(?:mix-|smart-|top-weekly$)/.test(id),
    staleTime: 60 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    retry: false
  }));
  // Para items artist solo tenemos id + nombre — el avatar hay que resolverlo
  // (el `coverArtId` del backend apunta al cover de un álbum, no al avatar).
  // Mirror de iOS ArtistCardView. Reutiliza la queryKey ['artist', id] de
  // ArtistDetail → cache compartido.
  const artistQ = createQuery(() => ({
    queryKey: ['artist', id],
    queryFn: () => nav.getArtist(id),
    enabled: contextType === 'artist',
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    retry: false
  }));

  const resolvedTitle = $derived(
    contextType === 'playlist' && playlistQ.data?.name
      ? playlistQ.data.name
      : contextType === 'artist' && artistQ.data?.name
        ? artistQ.data.name
        : title
  );

  // Cover efectivo: para artist usamos el avatar resuelto; para el resto, el
  // coverUrl que llega por props.
  const resolvedCover = $derived(
    contextType === 'artist' && artistQ.data
      ? artistAvatarUrl(artistQ.data, 120)
      : coverUrl
  );

  let coverEl: HTMLDivElement | undefined = $state();

  /** Asigna el `view-transition-name` al cover usando el mismo prefijo que
      el Detail correspondiente (album-, playlist-, artist-). Esto encadena
      la View Transition card → hero del Detail (el cover crece al hero
      mientras el background hace cross-fade). Mirrors el comportamiento
      ya implementado en AlbumCard / PlaylistCard / ArtistCard. */
  function handleClick() {
    if (!coverEl) return;
    if (contextType === 'album' || contextType === 'playlist' || contextType === 'artist') {
      coverEl.style.viewTransitionName = `${contextType}-${id}`;
    }
  }
</script>

<a
  class="card"
  data-context={contextType}
  {href}
  onclick={handleClick}
  onmouseenter={prefetchHero}
  onfocus={prefetchHero}
  {...rest}
>
  <div bind:this={coverEl} class="cover">
    <CoverImage src={resolvedCover} alt="">
      {#snippet fallback()}
        {#if contextType === 'artist'}
          <User size="100%" weight="regular" />
        {:else}
          <MusicNote size="100%" weight="regular" />
        {/if}
      {/snippet}
    </CoverImage>

    {#if isCurrent}
      <div class="playing-overlay" aria-hidden="true">
        <EqualizerIcon color="#fff" height={18} />
      </div>
    {/if}
  </div>

  <span class="title">{resolvedTitle}</span>

  {#if !isCurrent}
    <span class="play-btn" aria-hidden="true">
      <Play size={16} weight="fill" />
    </span>
  {/if}
</a>

<style>
  .card {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: var(--space-3);
    padding-right: var(--space-3);

    background: var(--bg-surface);
    border-radius: var(--radius-sm);
    text-decoration: none;
    color: inherit;
    overflow: hidden;
    isolation: isolate;
    transition: background var(--duration-fast) var(--ease-ios-default);
  }
  .card:hover {
    background: var(--bg-surface-hover);
  }

  .cover {
    position: relative;
    width: 56px;
    height: 56px;
    flex-shrink: 0;
    overflow: hidden;
  }
  /* Artist tiene avatar redondo en /artist/[id] — el cover del card también
     redondo para que la View Transition card → hero anime cleanly sin
     "salto" de border-radius. */
  .card[data-context='artist'] .cover {
    border-radius: var(--radius-full);
  }
  .playing-overlay {
    position: absolute;
    inset: 0;
    background: var(--scrim-on-art);
    display: grid;
    place-items: center;
    pointer-events: none;
  }

  .title {
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--text-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .play-btn {
    width: 32px;
    height: 32px;
    border-radius: var(--radius-full);
    background: var(--play-bg);
    color: var(--play-fg);
    display: grid;
    place-items: center;
    box-shadow: var(--play-shadow);
    opacity: 0;
    transform: translateY(4px);
    transition:
      opacity var(--duration-fast) var(--ease-ios-default),
      transform var(--duration-fast) var(--ease-ios-default),
      background var(--duration-fast) var(--ease-ios-default);
  }
  .card:hover .play-btn:hover {
    background: var(--play-bg-hover);
  }
  .card:hover .play-btn,
  .card:focus-within .play-btn {
    opacity: 1;
    transform: translateY(0);
  }
</style>
