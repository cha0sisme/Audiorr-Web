<script lang="ts">
  /** Portada externa (CDN de Deezer/Apple). Con enlace, abre la canción allí
      para poder escucharla antes de decidir. */
  import { ArrowSquareOut, MusicNote } from 'phosphor-svelte';
  import CoverImage from '$components/shared/CoverImage.svelte';

  type Props = {
    cover: string | null;
    title: string;
    links: { deezer: string | null; apple: string | null };
  };
  let { cover, title, links }: Props = $props();

  const target = $derived(
    links.deezer
      ? { url: links.deezer, name: 'Deezer' }
      : links.apple
        ? { url: links.apple, name: 'Apple Music' }
        : null
  );
</script>

{#snippet art()}
  <CoverImage src={cover ?? undefined} alt="" priority="low">
    {#snippet fallback()}<MusicNote size={20} />{/snippet}
  </CoverImage>
{/snippet}

{#if target}
  <a
    class="cover"
    href={target.url}
    target="_blank"
    rel="noopener noreferrer"
    title={`Escuchar en ${target.name}`}
    aria-label={`Escuchar «${title}» en ${target.name}`}
  >
    {@render art()}
    <span class="out" aria-hidden="true"><ArrowSquareOut size={14} weight="bold" /></span>
  </a>
{:else}
  <span class="cover">{@render art()}</span>
{/if}

<style>
  .cover {
    position: relative;
    display: block;
    width: 100%;
    aspect-ratio: 1;
    border-radius: var(--radius-sm);
    overflow: hidden;
    background: var(--artwork-placeholder-bg);
    color: var(--artwork-placeholder-fg);
  }
  .cover:focus-visible { outline: none; box-shadow: var(--focus-ring); }
  .out {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    background: var(--scrim);
    color: var(--text-primary);
    opacity: 0;
    transition: opacity var(--duration-fast) var(--ease-ios-default);
  }
  .cover:hover .out,
  .cover:focus-visible .out { opacity: 1; }
</style>
