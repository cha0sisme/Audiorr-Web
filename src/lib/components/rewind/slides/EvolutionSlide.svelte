<script lang="ts">
  /**
   * Tu evolución — fases musicales del año en una línea de tiempo vertical
   * (nodo + eje). Mirrors EvolutionSlide (RewindSlidesD.kt).
   */
  import { accentVar, copyOf } from '../rewind';
  import type { RewindSlideOf } from '$types/rewind';

  let { slide }: { slide: RewindSlideOf<'evolution'> } = $props();
</script>

<div class="rw-slide">
  <div class="rw-pattern rw-dots" style:--tint="color-mix(in srgb, var(--rw-accent) 8%, transparent)"></div>

  <div class="rw-column center">
    <span class="rw-label" style:color="var(--rw-accent2)">{copyOf(slide.copy, 'kicker')}</span>
    <h1 class="rw-title title">{copyOf(slide.copy, 'title')}</h1>
    <ol class="phases">
      {#each slide.data.phases as p, i (i)}
        {@const color = accentVar(p.accentRole)}
        {@const last = i === slide.data.phases.length - 1}
        <li class="phase rw-enter" class:last style:--i={i}>
          <span class="axis">
            <span class="node" style:background={color}></span>
            {#if !last}<span class="line"></span>{/if}
          </span>
          <span class="text">
            <span class="rw-label period" style:color>{p.period}</span>
            <span class="rw-subtitle rw-ellipsis label">{p.label}</span>
            {#if p.artist}
              <span class="rw-body rw-ellipsis artist">{p.artist}</span>
            {/if}
          </span>
        </li>
      {/each}
    </ol>
  </div>
</div>

<style>
  .title {
    margin-top: calc(8 * var(--u));
    font-size: calc(28 * var(--u));
  }
  .phases {
    list-style: none;
    margin: calc(24 * var(--u)) 0 0;
    padding: 0;
  }
  .phase {
    display: flex;
    gap: calc(16 * var(--u));
    height: calc(92 * var(--u));
  }
  .phase.last {
    height: calc(70 * var(--u));
  }
  .axis {
    display: flex;
    flex-direction: column;
    align-items: center;
    flex: none;
  }
  .node {
    width: calc(16 * var(--u));
    height: calc(16 * var(--u));
    border-radius: 50%;
    flex: none;
  }
  .line {
    width: calc(2 * var(--u));
    flex: 1;
    background: color-mix(in srgb, var(--rw-on-bg) 14%, transparent);
  }
  .text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .period {
    font-size: calc(11 * var(--u));
  }
  .label {
    margin-top: calc(3 * var(--u));
  }
  .artist {
    margin-top: calc(2 * var(--u));
  }
</style>
