<script lang="ts">
  /** Dúos fijos: artistas que cuentan como uno solo. */
  import { createQuery, useQueryClient } from '@tanstack/svelte-query';
  import Button from '$components/shared/Button.svelte';
  import Input from '$components/shared/Input.svelte';
  import DetailDrawer from '$components/housekeeping/DetailDrawer.svelte';
  import { addDuo, getDuos, removeDuo } from '$services/bots';
  import { botsLoadError, duoProblem } from '$utils/bots';
  import type { Duos } from '$types/bots';
  import { BOT_KEYS } from './bots.svelte';
  import NameList from './NameList.svelte';

  const client = useQueryClient();
  let open = $state(false);
  const duosQ = createQuery(() => ({ queryKey: BOT_KEYS.duos, queryFn: getDuos, retry: false }));

  let name = $state('');
  let members = $state(['', '']);
  let tried = $state(false);
  let busy = $state<string | null>(null);
  let error = $state<string | null>(null);
  const problem = $derived(duoProblem(name, members));

  async function change(what: string, fn: () => Promise<Duos>): Promise<boolean> {
    if (busy !== null) return false;
    busy = what;
    error = null;
    try {
      client.setQueryData(BOT_KEYS.duos, await fn());
      return true;
    } catch (err) {
      error = err instanceof Error ? err.message : 'No se ha podido guardar.';
      return false;
    } finally {
      busy = null;
    }
  }
  async function add(e: SubmitEvent) {
    e.preventDefault();
    tried = true;
    if (problem) return;
    if (await change('+', () => addDuo(name.trim(), members.map((m) => m.trim())))) {
      name = '';
      members = ['', ''];
      tried = false;
    }
  }
</script>

<Button variant="secondary" size="sm" onclick={() => (open = true)}>
  Dúos fijos{#if duosQ.data}{' · '}{duosQ.data.items.length}{/if}
</Button>

<DetailDrawer {open} title="Dúos fijos" onClose={() => (open = false)}>
  <p>Cuentan como un solo artista cuando están todos sus miembros. Si falta alguno, la canción no se toca.</p>

  {#if duosQ.isPending}
    <p aria-busy="true">Cargando…</p>
  {:else if duosQ.isError && !duosQ.data}
    <p>{botsLoadError(duosQ.error, 'No se han podido leer los dúos.')}</p>
    <Button variant="secondary" size="sm" onclick={() => duosQ.refetch()}>Reintentar</Button>
  {:else}
    {#if duosQ.data.items.length > 0}
      <ul>
        {#each duosQ.data.items as duo (duo.name)}
          <li>
            <div>
              <p class="title">{duo.name}</p>
              <p>{duo.members.join(' + ')}</p>
            </div>
            <Button variant="ghost" size="sm" loading={busy === duo.name} disabled={busy !== null} onclick={() => change(duo.name, () => removeDuo(duo.name))} aria-label={`Quitar: ${duo.name}`}>Quitar</Button>
          </li>
        {/each}
      </ul>
      <p>Quitar un dúo no separa las canciones ya unidas. Eso se deshace en el <a href="/housekeeping/bots/registro">registro</a>.</p>
    {/if}

    <form onsubmit={add} novalidate>
      <h3>Añadir dúo</h3>
      <Input label="Nombre" placeholder="Ca7riel & Paco Amoroso" bind:value={name} />
      <div class="members">
        <span>Miembros</span>
        <NameList bind:names={members} what="Miembro" min={2} />
      </div>
      {#if tried && problem}<p class="fail" role="alert">{problem}</p>{/if}
      {#if error}<p class="fail" role="alert">{error}</p>{/if}
      <div class="submit"><Button type="submit" variant="secondary" size="sm" loading={busy === '+'} disabled={busy !== null}>Añadir dúo</Button></div>
    </form>
  {/if}
</DetailDrawer>

<style>
  p { margin: 0; font-size: var(--text-sm); line-height: 1.45; color: var(--text-secondary); overflow-wrap: anywhere; }
  a { color: var(--text-accent); }
  ul { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--separator-subtle); }
  li { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); padding: var(--space-3) 0; border-bottom: 1px solid var(--separator-subtle); }
  .title { font-weight: 600; color: var(--text-primary); }
  form { display: flex; flex-direction: column; gap: var(--space-3); padding-top: var(--space-3); }
  h3 { margin: 0; font-size: var(--text-base); font-weight: 600; color: var(--text-primary); }
  .members { display: grid; gap: var(--space-2); }
  .members span { font-size: var(--text-sm); font-weight: 500; color: var(--text-primary); }
  .fail { color: var(--status-danger-text); }
  @media (max-width: 640px) {
    li :global(button[data-size]), .submit :global(button[data-size]) { height: 44px; }
  }
</style>
