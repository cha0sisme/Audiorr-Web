<script lang="ts">
  /**
   * Clímax 1 — artista nº1. Mirrors TopArtistSlide (RewindSlidesB.kt):
   * cónico girando MUY sutil + scrim radial (sin él el fondo queda "goofy")
   * + glow pulsante + disco grande arriba + texto abajo. El cónico es NATIVO
   * (CSS conic-gradient), no Lottie: Lottie no tiene gradiente cónico.
   */
  import { Crown } from 'phosphor-svelte';
  import RewindArt from '../RewindArt.svelte';
  import { accentVar, copyOf, imageUrl, initialOf } from '../rewind';
  import type { RewindSlideOf } from '$types/rewind';

  let { slide }: { slide: RewindSlideOf<'topArtist'> } = $props();

  const accent = $derived(accentVar(slide.accentRole));
</script>

<div class="rw-slide" style:--acc={accent}>
  <div class="rays-wrap">
    <div class="rays" data-rw-anim></div>
  </div>
  <div class="rw-layer scrim-radial"></div>
  <div class="rw-glow" style:--glow={accent} style:top="calc(26 * var(--u))" style:width="98%"></div>
  <div class="halo"></div>

  <div class="disc">
    <RewindArt
      src={imageUrl(slide.data.image, 600)}
      initial={initialOf(slide.data.name, '★')}
      shape="circle"
      from="color-mix(in srgb, var(--acc) 82%, var(--rw-on-bg))"
      to="color-mix(in srgb, var(--acc) 40%, var(--rw-bg-base))"
      initialOpacity={0.3}
      priority
    />
  </div>
  <div class="rw-layer scrim-bottom"></div>

  <div class="rw-column bottom">
    <div class="rw-row">
      <span class="rw-icon" style:color={accent}><Crown weight="fill" size="100%" /></span>
      <span class="rw-label">{copyOf(slide.copy, 'kicker')}</span>
    </div>
    <h1 class="rw-title name">{slide.data.name}</h1>
    <p class="rw-body-lg rw-muted stat">{copyOf(slide.copy, 'stat')}</p>
  </div>
</div>

<style>
  .rays-wrap {
    position: absolute;
    inset: 0;
    opacity: 0.22;
    overflow: hidden;
  }
  /* OVERSCAN: lienzo 3× la pantalla girando → las esquinas nunca quedan
     descubiertas al rotar (rotar un lienzo del tamaño justo las deja ver). */
  .rays {
    position: absolute;
    inset: -100%;
    background: conic-gradient(
      from 0deg,
      var(--acc),
      var(--rw-accent5),
      var(--rw-accent4),
      var(--acc)
    );
    filter: blur(calc(14 * var(--u)));
    animation: spin 15s linear infinite;
  }
  @keyframes spin {
    to { transform: rotate(360deg); }
  }
  .scrim-radial {
    background: radial-gradient(
      circle calc(392 * var(--u)) at 50% 30%,
      transparent 0%,
      color-mix(in srgb, var(--rw-bg-base) 55%, transparent) 60%,
      var(--rw-bg-base) 100%
    );
  }
  .halo {
    position: absolute;
    top: calc(40 * var(--u));
    left: 1%;
    width: 98%;
    aspect-ratio: 1;
    background: radial-gradient(
      closest-side,
      color-mix(in srgb, var(--acc) 55%, transparent),
      transparent
    );
    pointer-events: none;
  }
  .disc {
    position: absolute;
    z-index: 1;
    top: calc(70 * var(--u));
    left: 14%;
    width: 72%;
    aspect-ratio: 1;
    border-radius: 50%;
    font-size: calc(205 * var(--u));
    box-shadow: 0 0 calc(40 * var(--u)) calc(-6 * var(--u)) color-mix(in srgb, var(--acc) 60%, transparent);
    animation: disc-in 700ms var(--ease-ios-default) both;
  }
  @keyframes disc-in {
    from { opacity: 0; transform: scale(0.92); }
  }
  .scrim-bottom {
    z-index: 2;
    background: linear-gradient(
      180deg,
      transparent 42%,
      color-mix(in srgb, var(--rw-bg-base) 86%, transparent) 80%,
      var(--rw-bg-base)
    );
  }
  .name {
    margin-top: calc(10 * var(--u));
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .stat {
    margin: calc(10 * var(--u)) 0 0;
  }
  @media (prefers-reduced-motion: reduce) {
    .rays, .disc { animation: none; }
  }
</style>
