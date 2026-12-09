<script lang="ts">
  /**
   * La gran cifra (minutos). Mirrors BigNumberSlide (RewindSlidesA.kt):
   * rayas en deriva + año fantasma recortado + wash Lottie + number-roll.
   */
  import { Clock } from 'phosphor-svelte';
  import LottieBackground from '../LottieBackground.svelte';
  import RollingNumber from '../RollingNumber.svelte';
  import { accentVar, copyOf } from '../rewind';
  import type { RewindSlideOf } from '$types/rewind';

  let { slide, year }: { slide: RewindSlideOf<'bigNumber'>; year: number } = $props();

  const accent = $derived(accentVar(slide.accentRole));
  const caption = $derived(copyOf(slide.copy, 'caption'));
</script>

<div
  class="rw-slide bg"
  style:--acc={accent}
>
  <div class="rw-pattern rw-stripes" style:--tint="color-mix(in srgb, var(--acc) 13%, transparent)"></div>
  <!-- Año gigante anclado a la DERECHA: el primer dígito se sale por la
       izquierda → se lee "026" (igual en todas las plataformas). -->
  <div class="ghost rw-hero" aria-hidden="true">{year}</div>
  <LottieBackground name="bignumber-blob" />

  <div class="rw-column center">
    <div class="rw-row">
      <span class="rw-icon" style:color={accent}><Clock weight="bold" size="100%" /></span>
      <span class="rw-label">{copyOf(slide.copy, 'kicker')}</span>
    </div>
    <div class="value rw-hero" style:color={accent}>
      <RollingNumber value={slide.data.value} from={slide.data.rollFrom} />
    </div>
    {#if caption}
      <p class="caption rw-body-lg">{caption}</p>
    {/if}
  </div>
</div>

<style>
  .bg {
    background: linear-gradient(
      180deg,
      color-mix(in srgb, var(--acc) 16%, var(--rw-bg-base)),
      var(--rw-bg-base) 50%,
      var(--rw-bg-base)
    );
  }
  .ghost {
    position: absolute;
    top: calc(82 * var(--u));
    right: calc(6 * var(--u));
    font-size: calc(220 * var(--u));
    line-height: 1;
    white-space: nowrap;
    color: color-mix(in srgb, var(--rw-on-bg) 16%, transparent);
    pointer-events: none;
    user-select: none;
  }
  .value {
    margin-top: calc(8 * var(--u));
    font-size: calc(72 * var(--u));
  }
  .caption {
    margin: calc(16 * var(--u)) 0 0;
  }
</style>
