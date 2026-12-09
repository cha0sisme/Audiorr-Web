<script lang="ts">
  /**
   * Cifra que cuenta de `from` al valor (number-roll), easeOutCubic 1200ms.
   * Mirrors RollingNumber (RewindCommon.kt). Con reduced-motion pinta el
   * valor final directamente.
   */
  import { formatThousands, prefersReducedMotion } from './rewind';

  type Props = { value: number; from?: number; durationMs?: number; delayMs?: number };
  let { value, from = 0, durationMs = 1200, delayMs = 0 }: Props = $props();

  let shown = $state(0);

  $effect(() => {
    const to = value;
    const start = from;
    if (prefersReducedMotion()) {
      shown = to;
      return;
    }
    shown = start;
    let raf = 0;
    let t0 = 0;
    const step = (now: number) => {
      if (t0 === 0) t0 = now + delayMs;
      const p = Math.min(1, Math.max(0, (now - t0) / durationMs));
      const e = 1 - Math.pow(1 - p, 3);
      shown = start + (to - start) * e;
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  });
</script>

<span class="roll" aria-label={formatThousands(value)}>{formatThousands(shown)}</span>

<style>
  .roll {
    font-variant-numeric: tabular-nums;
  }
</style>
