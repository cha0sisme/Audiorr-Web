<script lang="ts">
  /**
   * Capa de fondo Lottie a pantalla completa, en loop. Mirrors
   * LottieBackground (RewindLottie.kt): el MISMO `.json` que lottie-compose y
   * lottie-ios (public/rewind/lottie/, copiados de los assets de Android).
   *
   * lottie-web se importa en DIFERIDO y en su build "light" (solo renderer
   * SVG, sin expresiones): no entra en el bundle de la app, solo en /rewind.
   * `slice` = ContentScale.Crop: el JSON es 1080×1920 y el marco puede no ser
   * 9:16 exacto en móvil → recorta en vez de dejar franjas.
   */
  import { prefersReducedMotion } from './rewind';

  type Props = { name: 'intro-blobs' | 'bignumber-blob' | 'mesh-breathe' | 'outro-blobs' };
  let { name }: Props = $props();

  let host: HTMLDivElement | undefined = $state();

  $effect(() => {
    const el = host;
    const path = `/rewind/lottie/rewind-${name}.json`;
    if (!el) return;
    let disposed = false;
    let anim: { destroy(): void } | null = null;

    void import('lottie-web/build/player/lottie_light').then(({ default: lottie }) => {
      if (disposed) return;
      const still = prefersReducedMotion();
      const a = lottie.loadAnimation({
        container: el,
        renderer: 'svg',
        loop: !still,
        autoplay: !still,
        path,
        rendererSettings: { preserveAspectRatio: 'xMidYMid slice' }
      });
      anim = a;
    });

    return () => {
      disposed = true;
      anim?.destroy();
    };
  });
</script>

<div class="lottie" bind:this={host} aria-hidden="true"></div>

<style>
  .lottie {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .lottie :global(svg) {
    display: block;
  }
</style>
