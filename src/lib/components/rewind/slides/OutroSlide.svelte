<script lang="ts">
  /**
   * Cierre. Mirrors OutroSlide (RewindSlidesA.kt): blobs Lottie (gemelo del
   * intro) + cinta geométrica nativa + isotipo + CTAs.
   */
  import { Share, Repeat } from 'phosphor-svelte';
  import LottieBackground from '../LottieBackground.svelte';
  import RewindMark from '../RewindMark.svelte';
  import { copyOf } from '../rewind';
  import type { RewindSlideOf } from '$types/rewind';

  type Props = {
    slide: RewindSlideOf<'outro'>;
    onShare?: (() => void) | undefined;
    onReplay: () => void;
  };
  let { slide, onShare, onReplay }: Props = $props();
</script>

<div class="rw-slide">
  <LottieBackground name="outro-blobs" />
  <div class="ribbon" data-rw-anim aria-hidden="true"></div>

  <div class="rw-column center">
    <span class="mark"><RewindMark /></span>
    <h1 class="rw-title title">{copyOf(slide.copy, 'title')}</h1>
    <p class="rw-body-lg rw-muted caption">{copyOf(slide.copy, 'caption')}</p>
    <div class="ctas">
      {#if onShare}
        <button type="button" class="rw-pill primary" onclick={onShare}>
          <Share weight="fill" />{copyOf(slide.copy, 'ctaShare')}
        </button>
      {/if}
      <button type="button" class="rw-pill ghost" onclick={onReplay}>
        <Repeat weight="bold" />{copyOf(slide.copy, 'ctaReplay')}
      </button>
    </div>
  </div>
</div>

<style>
  /* Cinta (guiño al voxel-ribbon): polígono con gradiente, flotando. */
  .ribbon {
    position: absolute;
    /* Sangra por la derecha (HTML ref: top 6%, right -12%): leída como
       cinta que cruza el marco, no como polígono suelto. */
    top: 6%;
    right: -12%;
    width: 78%;
    aspect-ratio: 1.6;
    clip-path: polygon(0 22%, 62% 0, 100% 40%, 82% 100%, 20% 86%);
    background: linear-gradient(135deg, var(--rw-accent), var(--rw-accent5), var(--rw-ribbon-deep));
    animation: floaty 9s ease-in-out infinite alternate;
  }
  @keyframes floaty {
    from { transform: translateY(0) rotate(-4deg); }
    to { transform: translateY(calc(-12 * var(--u))) rotate(-1deg); }
  }
  .mark {
    font-size: calc(40 * var(--u));
    color: var(--rw-accent3);
    line-height: 0;
  }
  .title {
    margin-top: calc(14 * var(--u));
  }
  .caption {
    margin: calc(10 * var(--u)) 0 0;
  }
  .ctas {
    display: flex;
    flex-direction: column;
    gap: calc(10 * var(--u));
    margin-top: calc(20 * var(--u));
  }
</style>
