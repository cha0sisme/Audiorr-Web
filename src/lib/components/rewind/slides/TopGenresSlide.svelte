<script lang="ts">
  /**
   * Tus géneros — barras de proporción que crecen al entrar.
   * Mirrors TopGenresSlide (RewindSlidesD.kt). Ancho mínimo 6% (= Android)
   * para que el último género no quede como una raya invisible.
   */
  import { copyOf } from '../rewind';
  import type { RewindSlideOf } from '$types/rewind';

  let { slide }: { slide: RewindSlideOf<'topGenres'> } = $props();

  const colors = [
    'var(--rw-accent)',
    'var(--rw-accent2)',
    'var(--rw-accent3)',
    'var(--rw-accent4)',
    'var(--rw-accent5)'
  ];
  const clamp = (n: number) => Math.min(1, Math.max(0.06, n));
</script>

<div class="rw-slide">
  <div class="rw-pattern rw-dots" style:--tint="color-mix(in srgb, var(--rw-accent3) 10%, transparent)"></div>

  <div class="rw-column center">
    <span class="rw-label" style:color="var(--rw-accent3)">{copyOf(slide.copy, 'kicker')}</span>
    <h1 class="rw-title title">{copyOf(slide.copy, 'title')}</h1>
    <ul class="bars">
      {#each slide.data.items as g, i (g.name)}
        {@const color = colors[i % colors.length]}
        <li class="bar">
          <div class="head rw-subtitle">
            <span class="rw-ellipsis">{g.name}</span>
            <span style:color>{Math.round(g.share * 100)}%</span>
          </div>
          <div class="track">
            <div
              class="fill"
              data-rw-anim
              style:background={color}
              style:width="{clamp(g.share) * 100}%"
              style:animation-delay="{i * 90}ms"
            ></div>
          </div>
        </li>
      {/each}
    </ul>
  </div>
</div>

<style>
  .title {
    margin-top: calc(8 * var(--u));
    font-size: calc(28 * var(--u));
  }
  .bars {
    list-style: none;
    margin: calc(22 * var(--u)) 0 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: calc(14 * var(--u));
  }
  .head {
    display: flex;
    justify-content: space-between;
    gap: calc(12 * var(--u));
    font-size: calc(18 * var(--u));
  }
  .track {
    margin-top: calc(7 * var(--u));
    height: calc(10 * var(--u));
    border-radius: calc(6 * var(--u));
    background: color-mix(in srgb, var(--rw-on-bg) 7%, transparent);
    overflow: hidden;
  }
  .fill {
    height: 100%;
    border-radius: inherit;
    transform-origin: left center;
    animation: grow 900ms cubic-bezier(0.33, 1, 0.68, 1) both;
  }
  @keyframes grow {
    from { transform: scaleX(0); }
  }
</style>
