<script lang="ts">
  /** Un disco recomendado: por qué, y qué canciones suyas faltan. */
  import { createQuery } from '@tanstack/svelte-query';
  import { Check, DownloadSimple } from 'phosphor-svelte';
  import { downloadsOnceQuery, orderId, type Downloads } from '$components/housekeeping/downloads/downloads.svelte';
  import { plural } from '$utils/curation';
  import type { AlbumIdea } from '$types/curation';
  import type { AlbumDecisions } from './albums.svelte';
  import DecisionActions from './DecisionActions.svelte';
  import SongCover from './SongCover.svelte';

  type Props = { album: AlbumIdea; genre: string | null; decisions: AlbumDecisions; downloads: Downloads };
  let { album, genre, decisions, downloads }: Props = $props();

  /** Tope del rank de Deezer. */
  const MAX_RANK = 1_000_000;
  const downloadsQ = createQuery(downloadsOnceQuery);
  const canAsk = $derived(downloadsQ.data?.configured ?? false);
  const order = (title: string) => ({ kind: 'song' as const, artist: album.artist, title });
  /** También lo pedido en otra visita, salvo lo que acabó en nada. */
  const asked = (title: string) =>
    downloads.asked.has(orderId(order(title))) ||
    (downloadsQ.data?.items ?? []).some(
      (d) => orderId(d) === orderId(order(title)) && d.status !== 'canceled' && d.status !== 'not_found'
    );
  const closed = $derived(album.decision === 'dismissed' || album.decision === 'owned');
  const facts = $derived([genre, plural(album.songs, 'canción', 'canciones')].filter(Boolean).join(' · '));
</script>

<li class="idea" class:closed>
  <div class="art">
    <SongCover cover={album.cover} title={album.title} links={{ deezer: album.links.deezer, apple: null }} />
  </div>
  <div class="text">
    <h5>{album.title}</h5>
    <span class="artist">{album.artist}</span>
    <span class="sub">{facts}</span>
    <p class="sub">{album.reason}</p>
  </div>
  {#if album.highlights.length > 0}
    <div class="missing">
      <span class="sub">Lo más escuchado que te falta</span>
      <ul>
        {#each album.highlights as song, i (i)}
          <li>
            <span class="song" title={song.title}>{song.title}</span>
            <span class="bar" aria-hidden="true">
              <span class="fill" style:width="{Math.min(100, (song.popularity / MAX_RANK) * 100)}%"></span>
            </span>
            {#if canAsk}
              {#if asked(song.title)}
                <a class="ask" href="/housekeeping/descargas" aria-label={`Pedida, ver en Descargas: ${song.title}`} title="Pedida"><Check size={14} weight="bold" /></a>
              {:else}
                <button
                  type="button"
                  class="ask"
                  disabled={downloads.busy.has(orderId(order(song.title)))}
                  onclick={() => downloads.request(order(song.title))}
                  aria-label={`Descargar solo esta canción: ${song.title}`}
                  title="Descargar solo esta canción"><DownloadSimple size={14} weight="bold" /></button>
              {/if}
            {/if}
          </li>
        {/each}
      </ul>
    </div>
  {/if}
  <div class="act">
    <DecisionActions
      title={album.title}
      what="album"
      decision={album.decision}
      busy={decisions.isBusy(album.key)}
      requested={decisions.wasRequested(album.key)}
      onDecide={(d) => decisions.set(album.key, d)}
      onUndo={() => decisions.set(album.key, null)}
    />
  </div>
</li>

<style>

  .idea {
    min-width: 0;
    display: grid;
    grid-template-columns: 96px minmax(0, 1fr);
    grid-template-rows: auto auto 1fr;
    align-items: start;
    gap: var(--space-3) var(--space-4);
  }
  .art { grid-row: 1 / span 3; }
  .text, .missing, .act { grid-column: 2; }
  .act { align-self: end; }
  .art, .text, .missing { transition: opacity var(--duration-fast) var(--ease-ios-default); }
  .closed :is(.art, .text, .missing) { opacity: 0.45; }

  .text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  h5 {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    margin: 0;
    overflow: hidden;
    font-size: var(--text-sm);
    font-weight: 600;
    line-height: 1.35;
    color: var(--text-primary);
    overflow-wrap: anywhere;
  }
  .artist { font-size: var(--text-sm); color: var(--text-secondary); overflow-wrap: anywhere; }
  .sub { font-size: var(--text-xs); line-height: 1.4; color: var(--text-secondary); }
  p { margin: var(--space-1) 0 0; }

  ul { list-style: none; margin: var(--space-1) 0 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
  ul li { display: flex; align-items: center; gap: var(--space-3); }
  .song { flex: 1; min-width: 0; font-size: var(--text-xs); color: var(--text-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bar { width: 56px; height: 4px; flex-shrink: 0; border-radius: var(--radius-full); background: var(--viz-track); overflow: hidden; }
  .fill { display: block; height: 100%; border-radius: inherit; background: var(--viz-neutral); }

  .ask {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    flex-shrink: 0;
    border: 0;
    border-radius: var(--radius-full);
    background: transparent;
    color: var(--text-secondary);
    cursor: pointer;
  }
  a.ask { color: var(--status-success); }
  .ask:hover:not(:disabled) { background: var(--bg-surface-hover); color: var(--text-primary); }
  .ask:focus-visible { outline: none; box-shadow: var(--focus-ring); }
  .ask:disabled { opacity: 0.5; cursor: progress; }

  @media (max-width: 640px) {
    .ask { width: 44px; height: 44px; }
    .idea { grid-template-columns: 64px minmax(0, 1fr); grid-template-rows: none; gap: var(--space-3); }
    .art { grid-row: auto; }
    .missing, .act { grid-column: 1 / -1; }
  }
</style>
