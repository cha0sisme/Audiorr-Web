<script lang="ts">
  /** Cómo va una descarga: pastilla, explicación y barra si está bajando. */
  import AdminStatusPill from '$components/housekeeping/AdminStatusPill.svelte';
  import type { DownloadView } from '$utils/downloads';

  let { view, title }: { view: DownloadView; title: string } = $props();
</script>

<div class="state">
  <AdminStatusPill tone={view.tone} label={view.label} />
  {#if view.percent !== null}
    <div class="bar" role="progressbar" aria-label={`Progreso: ${title}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={view.percent}>
      <span style:width="{view.percent}%"></span>
    </div>
  {/if}
  {#if view.detail}<p>{view.detail}</p>{/if}
</div>

<style>
  .state { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; min-width: 0; }
  p { margin: 0; font-size: var(--text-xs); line-height: 1.4; color: var(--text-secondary); overflow-wrap: anywhere; }
  .bar { width: 100%; max-width: 280px; height: 4px; border-radius: var(--radius-full); background: var(--viz-track); overflow: hidden; }
  .bar span { display: block; height: 100%; border-radius: inherit; background: var(--accent); transition: width var(--duration-slow, 400ms) var(--ease-ios-default); }
  @media (max-width: 640px) { .bar { max-width: none; } }
  @media (prefers-reduced-motion: reduce) { .bar span { transition: none; } }
</style>
