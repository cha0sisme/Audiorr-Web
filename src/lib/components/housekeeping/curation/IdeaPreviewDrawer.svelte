<script lang="ts">
  /** Las canciones que tendría hoy una playlist sugerida, con «Crear» al pie. */
  import { createQuery } from '@tanstack/svelte-query';
  import Button from '$components/shared/Button.svelte';
  import CoverImage from '$components/shared/CoverImage.svelte';
  import DetailDrawer from '$components/housekeeping/DetailDrawer.svelte';
  import { previewPlaylistIdea } from '$services/curation';
  import { getCoverArtUrl } from '$services/NavidromeService';
  import { loadError, rotationText } from '$utils/curation';
  import { formatTime } from '$utils/format';
  import type { PlaylistIdea } from '$types/curation';
  import { CURATION_KEYS } from './decisions.svelte';

  type Props = {
    /** null = cerrado. */
    idea: PlaylistIdea | null;
    onCreate: (idea: PlaylistIdea) => void;
    onClose: () => void;
  };
  let { idea, onCreate, onClose }: Props = $props();

  const previewQ = createQuery(() => ({
    queryKey: [...CURATION_KEYS.ideaPreview, idea?.key ?? ''],
    queryFn: () => previewPlaylistIdea(idea!.key),
    enabled: idea !== null,
    retry: false
  }));
  const tracks = $derived(previewQ.data?.tracks ?? []);
</script>

<DetailDrawer open={idea !== null} title={idea?.name ?? ''} {onClose}>
  {#if idea}
    {#if previewQ.isPending}
      <p class="note" aria-busy="true">Cargando…</p>
    {:else if previewQ.isError}
      <p class="note">{loadError(previewQ.error, 'No se han podido leer las canciones.')}</p>
      <Button variant="secondary" size="sm" loading={previewQ.isFetching} onclick={() => previewQ.refetch()}>Reintentar</Button>
    {:else}
      <p class="note">{rotationText(idea, tracks.length)}</p>
      <ul>
        {#each tracks as t (t.id)}
          <li>
            <span class="art"><CoverImage src={getCoverArtUrl(t.albumId, 80)} alt="" priority="low" /></span>
            <span class="text">
              <span class="title" title={t.title}>{t.title}</span>
              <span class="artist" title={t.artist}>{t.artist}</span>
            </span>
            <span class="time">{formatTime(t.duration)}</span>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
  {#snippet footer()}
    {#if idea}
      <Button variant="secondary" size="sm" onclick={() => onCreate(idea)}>Crear</Button>
    {/if}
  {/snippet}
</DetailDrawer>

<style>
  .note { margin: 0 0 var(--space-3); font-size: var(--text-sm); color: var(--text-secondary); }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; gap: var(--space-3); padding: 6px 0; }
  .art { width: 40px; height: 40px; flex-shrink: 0; border-radius: var(--radius-xs); overflow: hidden; background: var(--artwork-placeholder-bg); }
  .text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .title, .artist { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--text-sm); }
  .title { color: var(--text-primary); }
  .artist { color: var(--text-secondary); }
  .time { flex-shrink: 0; font-size: var(--text-xs); color: var(--text-secondary); font-variant-numeric: tabular-nums; }
</style>
