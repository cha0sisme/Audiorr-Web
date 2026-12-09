<script lang="ts">
  /**
   * Tu personalidad — aura de 2 colores (mood) + arquetipo + rasgos + BPM
   * medio (el dato DJ que solo tiene Audiorr). Mirrors PersonalitySlide
   * (RewindSlidesD.kt). Los colores del aura vienen en `data` (hex validado).
   */
  import { copyOf } from '../rewind';
  import type { RewindSlideOf } from '$types/rewind';

  let { slide }: { slide: RewindSlideOf<'personality'> } = $props();

  const traits = $derived(
    ['trait1', 'trait2', 'trait3'].map((k) => copyOf(slide.copy, k)).filter(Boolean)
  );
</script>

<div class="rw-slide">
  <div class="rw-glow" style:--glow={slide.data.auraFrom} style:top="calc(60 * var(--u))" style:width="95%"></div>
  <div class="rw-glow bottom" style:--glow={slide.data.auraTo} style:width="85%"></div>
  <div class="rw-layer scrim"></div>

  <div class="rw-column center">
    <span class="rw-label rw-muted">{copyOf(slide.copy, 'kicker')}</span>
    <h1 class="rw-hero archetype">{copyOf(slide.copy, 'archetype')}</h1>
    <p class="rw-body-lg descriptor">{copyOf(slide.copy, 'descriptor')}</p>
    {#if traits.length > 0}
      <ul class="traits">
        {#each traits as t, i (t)}
          <li class="trait rw-label rw-enter" style:--i={i}>{t}</li>
        {/each}
      </ul>
    {/if}
    {#if slide.data.avgBpm !== undefined}
      <div class="bpm">
        <span class="rw-hero bpm-value" style:color={slide.data.auraTo}>{Math.round(slide.data.avgBpm)}</span>
        <span class="rw-body">BPM medio · tu pulso del año</span>
      </div>
    {/if}
  </div>
</div>

<style>
  .rw-glow.bottom {
    top: auto;
    bottom: 0;
    animation-delay: -1.4s;
  }
  .scrim {
    background: linear-gradient(
      180deg,
      color-mix(in srgb, var(--rw-bg-base) 35%, transparent),
      transparent 50%,
      color-mix(in srgb, var(--rw-bg-base) 55%, transparent)
    );
  }
  .archetype {
    margin: calc(14 * var(--u)) 0 0;
    font-size: calc(46 * var(--u));
  }
  .descriptor {
    margin: calc(16 * var(--u)) 0 0;
    color: color-mix(in srgb, var(--rw-on-bg) 92%, transparent);
  }
  .traits {
    list-style: none;
    padding: 0;
    margin: calc(20 * var(--u)) 0 0;
    display: flex;
    flex-wrap: wrap;
    gap: calc(8 * var(--u));
  }
  .trait {
    padding: calc(8 * var(--u)) calc(14 * var(--u));
    border-radius: 999px;
    background: color-mix(in srgb, var(--rw-on-bg) 92%, transparent);
    color: var(--rw-bg-base);
  }
  .bpm {
    display: flex;
    align-items: baseline;
    gap: calc(8 * var(--u));
    margin-top: calc(22 * var(--u));
  }
  .bpm-value {
    font-size: calc(34 * var(--u));
  }
</style>
