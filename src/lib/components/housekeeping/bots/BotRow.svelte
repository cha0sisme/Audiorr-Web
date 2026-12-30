<script lang="ts">
  /** Un bot: qué hace, cómo está, qué hizo la última vez, y sus mandos. */
  import Button from '$components/shared/Button.svelte';
  import Toggle from '$components/shared/Toggle.svelte';
  import AdminStatusPill from '$components/housekeeping/AdminStatusPill.svelte';
  import { botInfo, botView, clock, dayLabel, lastRunText, settingsProblem } from '$utils/bots';
  import { plural } from '$utils/curation';
  import type { BotsResponse, BotStatus } from '$types/bots';
  import type { BotControl } from './bots.svelte';

  type Props = { bot: BotStatus; all: BotsResponse; control: BotControl; now: Date };
  let { bot, all, control, now }: Props = $props();

  const uid = $props.id();
  const info = $derived(botInfo(bot.id, bot.label));
  const view = $derived(botView(bot, all, now));
  const running = $derived(bot.state === 'running');
  const busy = $derived(control.busy.get(bot.id) ?? null);
  const note = $derived(control.notes.get(bot.id) ?? null);
  const at = $derived(bot.lastRun?.finishedAt ?? bot.lastRun?.startedAt ?? null);

  // Parar no es inmediato: acaba la canción que tiene entre manos.
  let stopping = $state(false);
  $effect(() => {
    if (!running) stopping = false;
  });
  async function stop() {
    stopping = true;
    await control.stop(bot.id);
    if (control.notes.has(bot.id)) stopping = false;
  }

  let editing = $state(false);
  let form = $state({ start: '', end: '', max: '' });
  let tried = $state(false);
  /** Tendencias no trabaja por tandas. */
  const capped = $derived(bot.config.maxPerRun > 0);
  const problem = $derived(settingsProblem({ ...form, capped }));
  function edit() {
    const w = bot.config.activeWindow;
    form = { start: w?.start ?? '', end: w?.end ?? '', max: String(bot.config.maxPerRun) };
    tried = false;
    editing = !editing;
  }
  async function save(e: SubmitEvent) {
    e.preventDefault();
    tried = true;
    if (problem) return;
    const tz = bot.config.activeWindow?.tz ?? 'Europe/Madrid';
    const saved = await control.save(bot.id, {
      activeWindow: { start: form.start, end: form.end, tz },
      ...(capped ? { maxPerRun: Number(form.max) } : {})
    });
    if (saved) editing = false;
  }
</script>

<article>
  <div class="who">
    <h3>{info.name}</h3>
    <p>{info.what}</p>
  </div>

  <div class="state">
    <span role="status"><AdminStatusPill tone={stopping ? 'idle' : view.tone} label={stopping ? 'Parando…' : view.label} /></span>
    {#if view.detail && !stopping}<p>{view.detail}</p>{/if}
  </div>

  <div class="last">
    {#if at && !running}<p class="when">{dayLabel(at, now)}, {clock(at)}</p>{/if}
    {#if !running}<p>{lastRunText(bot)}</p>{/if}
    {#if bot.pending && bot.pending.ready > 0}<p>{plural(bot.pending.ready, 'canción pendiente', 'canciones pendientes')}.</p>{/if}
    {#if bot.pending && bot.pending.resting > 0}
      <p>{plural(bot.pending.resting, 'recién cambiada', 'recién cambiadas')}: espera 2 horas por si la{bot.pending.resting === 1 ? '' : 's'} retocas.</p>
    {/if}
  </div>

  <div class="controls">
    {#if running}
      <Button variant="secondary" size="sm" loading={stopping} onclick={stop} aria-label={`Parar: ${info.name}`}>Parar</Button>
    {:else}
      <Button
        variant="secondary"
        size="sm"
        loading={busy === 'run'}
        disabled={!view.canRun || busy !== null}
        onclick={() => control.run(bot.id)}
        aria-label={`Ejecutar ahora: ${info.name}`}>Ejecutar ahora</Button>
    {/if}
    <Button variant="ghost" size="sm" onclick={edit} aria-expanded={editing} aria-controls={`${uid}-settings`} aria-label={`Ajustes: ${info.name}`}>Ajustes</Button>
    <Toggle
      ariaLabel={`${info.name}: encendido`}
      disabled={busy !== null}
      bind:checked={() => bot.config.enabled, (on) => void control.enable(bot.id, on, running)}
    />
  </div>

  {#if note}<p class="note" role="alert">{note}</p>{/if}

  {#if editing}
    <form id={`${uid}-settings`} onsubmit={save} novalidate>
      <label>Desde <input type="time" bind:value={form.start} /></label>
      <label>Hasta <input type="time" bind:value={form.end} /></label>
      {#if capped}<label>Tope por tanda <input class="max" inputmode="numeric" bind:value={form.max} /></label>{/if}
      <div class="buttons">
        <Button type="submit" variant="secondary" size="sm" loading={busy === 'settings'}>Guardar</Button>
        <Button variant="ghost" size="sm" onclick={() => (editing = false)}>Cancelar</Button>
      </div>
      {#if tried && problem}<p class="note" role="alert">{problem}</p>{/if}
    </form>
  {/if}
</article>

<style>
  article {
    display: grid;
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1.2fr) minmax(290px, auto);
    align-items: start;
    gap: var(--space-2) var(--space-5);
    padding: var(--space-4) 0;
    border-bottom: 1px solid var(--separator-subtle);
  }
  article:last-child { border-bottom: 0; padding-bottom: 0; }
  h3 { margin: 0 0 2px; font-size: var(--text-base); font-weight: 600; color: var(--text-primary); }
  p { margin: 0; font-size: var(--text-sm); line-height: 1.4; color: var(--text-secondary); }
  .state { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
  .when { color: var(--text-primary); font-variant-numeric: tabular-nums; }
  .controls { display: flex; align-items: center; justify-content: flex-end; gap: var(--space-2); }
  .note { grid-column: 1 / -1; color: var(--status-warning-text); }
  form {
    grid-column: 1 / -1;
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--space-3) var(--space-4);
    margin-top: var(--space-2);
    padding: var(--space-4);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-md);
  }
  form .note { flex-basis: 100%; }
  label { display: grid; gap: 4px; font-size: var(--text-xs); font-weight: 500; color: var(--text-secondary); }
  input {
    height: 36px;
    padding: 0 var(--space-3);
    border: 1px solid var(--border-default);
    border-radius: var(--radius-md);
    background: var(--bg-input);
    color: var(--text-primary);
    font: inherit;
    font-size: var(--text-sm);
    color-scheme: light;
  }
  /* El reloj nativo sigue al sistema; aquí manda el tema de la app. */
  :global(:root.dark) input { color-scheme: dark; }
  input:focus { outline: none; border-color: var(--border-focus); box-shadow: var(--focus-ring); }
  .max { width: 96px; }
  .buttons { display: flex; gap: var(--space-2); }

  @media (max-width: 1280px) {
    article { grid-template-columns: minmax(0, 1fr) auto; }
    .who { grid-area: 1 / 1; }
    .state { grid-area: 2 / 1; }
    .last { grid-area: 3 / 1; }
    .controls { grid-area: 1 / 2; }
  }
  @media (max-width: 640px) {
    article { grid-template-columns: minmax(0, 1fr); gap: var(--space-3); }
    .controls { grid-area: 4 / 1; justify-content: flex-start; }
    .controls :global(button[data-size]), .buttons :global(button[data-size]) { height: 44px; }
    .controls :global(.row) { margin-left: auto; }
    input { height: 44px; }
  }
</style>
