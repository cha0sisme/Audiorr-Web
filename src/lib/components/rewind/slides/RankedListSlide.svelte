<script lang="ts">
  /**
   * Top-5 — artistas (circle) / canciones (square). Una plantilla, dos
   * variantes. Mirrors RankedListSlide (RewindSlidesB.kt): circle = rejilla
   * técnica, square = puntos; lista ARRIBA.
   */
  import RewindArt from '../RewindArt.svelte';
  import { accentVar, copyOf, imageUrl, initialOf } from '../rewind';
  import type { RewindSlideOf } from '$types/rewind';

  let { slide }: { slide: RewindSlideOf<'rankedList'> } = $props();

  const accent = $derived(accentVar(slide.accentRole));
  const circle = $derived(slide.data.variant === 'circle');
  const title = $derived(copyOf(slide.copy, 'title'));
</script>

<div class="rw-slide">
  {#if circle}
    <div class="rw-pattern rw-grid" style:--tint="color-mix(in srgb, var(--rw-accent3) 12%, transparent)"></div>
  {:else}
    <div class="rw-pattern rw-dots" style:--tint="color-mix(in srgb, {accent} 10%, transparent)"></div>
  {/if}

  <div class="rw-column top">
    <span class="rw-label" style:color={accent}>{copyOf(slide.copy, 'kicker')}</span>
    {#if title}
      <h1 class="rw-title title">{title}</h1>
    {/if}
    <ol class="list">
      {#each slide.data.items as item, i (item.rank)}
        <li class="item rw-enter" style:--i={i}>
          <span class="rw-rank" style:color={accent}>{String(item.rank).padStart(2, '0')}</span>
          <span class="thumb" class:circle>
            <RewindArt
              src={imageUrl(item.image, 120)}
              initial={initialOf(item.primary)}
              shape={circle ? 'circle' : 'rounded'}
              from="color-mix(in srgb, var(--rw-bg-elevated) 60%, var(--rw-accent4))"
            />
          </span>
          <span class="text">
            <span class="rw-body-lg rw-ellipsis primary">{item.primary}</span>
            <span class="rw-body rw-ellipsis">
              {circle ? item.metric : [item.secondary, item.metric].filter(Boolean).join(' · ')}
            </span>
          </span>
        </li>
      {/each}
    </ol>
  </div>
</div>

<style>
  .title {
    margin-top: calc(8 * var(--u));
    font-size: calc(26 * var(--u));
  }
  .list {
    list-style: none;
    margin: calc(16 * var(--u)) 0 0;
    padding: 0;
  }
  .item {
    display: flex;
    align-items: center;
    gap: calc(14 * var(--u));
    padding: calc(9 * var(--u)) 0;
  }
  .thumb {
    flex: none;
    width: calc(42 * var(--u));
    height: calc(42 * var(--u));
    border-radius: calc(11 * var(--u));
    overflow: hidden;
    font-size: calc(42 * var(--u));
  }
  .thumb.circle {
    border-radius: 50%;
  }
  .text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .primary {
    color: var(--rw-on-bg);
  }
</style>
