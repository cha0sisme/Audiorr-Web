<script lang="ts">
  /**
   * Housekeeping › Curaduría › Playlists — el backend propone playlists y las
   * mantiene; aquí solo se aceptan. Nada llega a Navidrome sin pulsar «Crear».
   */
  import { createQuery } from '@tanstack/svelte-query';
  import PageTitle from '$components/shared/PageTitle.svelte';
  import Button from '$components/shared/Button.svelte';
  import AdminPanel from '$components/housekeeping/AdminPanel.svelte';
  import AdminStatusPill from '$components/housekeeping/AdminStatusPill.svelte';
  import DismissedIdeasDrawer from '$components/housekeeping/curation/DismissedIdeasDrawer.svelte';
  import IdeaPreviewDrawer from '$components/housekeeping/curation/IdeaPreviewDrawer.svelte';
  import IdeaRow from '$components/housekeeping/curation/IdeaRow.svelte';
  import { CURATION_KEYS } from '$components/housekeeping/curation/decisions.svelte';
  import { loadIdeas, useIdeas } from '$components/housekeeping/curation/ideas.svelte';
  import { MAX_WAITING_IDEAS, loadError } from '$utils/curation';

  const POLL_MS = 10_000;
  /** La primera tanda empieza un minuto después de arrancar el backend y tarda
      hasta otro: pasado este margen, algo ha fallado. */
  const FIRST_BATCH_MS = 3 * 60_000;

  const ideas = useIdeas();
  let waitingSince = $state(Date.now());
  let previewKey = $state<string | null>(null);

  const ideasQ = createQuery(() => ({
    queryKey: CURATION_KEYS.ideas,
    queryFn: loadIdeas,
    // Se vuelve a leer al entrar; mientras tanto lo decidido no se mueve.
    staleTime: Infinity,
    refetchOnMount: 'always' as const,
    retry: false,
    refetchInterval: (q) => {
      const d = q.state.data;
      if (!d) return false;
      const starting = d.ideas.length === 0 && Date.now() - waitingSince < FIRST_BATCH_MS;
      return d.proposing || starting ? POLL_MS : false;
    }
  }));

  const all = $derived(ideasQ.data?.ideas ?? []);
  const pending = $derived(all.filter((i) => ideas.section(i) === 'suggested'));
  const created = $derived(
    all
      .filter((i) => ideas.section(i) === 'active')
      .sort((a, b) => Number(!!b.lastError) - Number(!!a.lastError) || a.name.localeCompare(b.name, 'es'))
  );
  const dismissed = $derived(all.filter((i) => i.status === 'dismissed'));
  const undecided = $derived(all.filter((i) => i.status === 'suggested').length);
  const proposeError = $derived(ideasQ.data?.proposing ? null : (ideasQ.data?.proposeError ?? null));
  const starting = $derived(
    !!ideasQ.data?.proposing || (!proposeError && ideasQ.dataUpdatedAt - waitingSince < FIRST_BATCH_MS)
  );
  const previewed = $derived(all.find((i) => i.key === previewKey) ?? null);

  function retry() {
    waitingSince = Date.now();
    void ideasQ.refetch();
  }
</script>

<PageTitle segments={['Playlists sugeridas', 'Housekeeping']} />

<AdminPanel
  title="Playlists sugeridas"
  subtitle="Las creas y se renuevan solas"
  loading={ideasQ.isPending}
  error={ideasQ.isError && !ideasQ.data ? loadError(ideasQ.error, 'No se han podido leer las playlists sugeridas.') : null}
  onRetry={() => ideasQ.refetch()}
>
  {#snippet action()}
    {#if all.length > 0}<DismissedIdeasDrawer items={dismissed} {ideas} />{/if}
  {/snippet}

  {#if all.length === 0}
    <div class="none">
      {#if starting}
        <AdminStatusPill tone="running" label="Preparando las primeras propuestas" />
        <p>Tarda un par de minutos desde que arranca el backend.</p>
      {:else}
        <p>
          {proposeError ? `No se han podido buscar propuestas: ${proposeError}.` : 'Aún no hay propuestas.'}
          Se reintenta solo.
        </p>
        <Button variant="secondary" size="sm" loading={ideasQ.isFetching} onclick={retry}>Volver a comprobar</Button>
      {/if}
    </div>
  {:else}
    <section>
      <h3>Por decidir</h3>
      {#if proposeError}
        <p class="note">No se han podido buscar propuestas nuevas: {proposeError}.</p>
      {:else if undecided >= MAX_WAITING_IDEAS}
        <p class="note">No llegarán más propuestas hasta que decidas alguna.</p>
      {/if}
      {#if pending.length > 0}
        <ul>
          {#each pending as idea (idea.key)}
            <IdeaRow {idea} {ideas} onPreview={() => (previewKey = idea.key)} />
          {/each}
        </ul>
      {:else}
        <p class="note">Nada por decidir. Llegan como mucho tres nuevas por semana.</p>
      {/if}
    </section>
    {#if created.length > 0}
      <section>
        <h3>Creadas</h3>
        <ul>
          {#each created as idea (idea.key)}
            <IdeaRow {idea} {ideas} onPreview={() => (previewKey = idea.key)} />
          {/each}
        </ul>
      </section>
    {/if}
  {/if}
</AdminPanel>

<IdeaPreviewDrawer
  idea={previewed}
  onCreate={(idea) => {
    previewKey = null;
    void ideas.act(idea, 'accept');
  }}
  onClose={() => (previewKey = null)}
/>

<style>
  section + section { margin-top: var(--space-4); }
  h3 { margin: 0 0 var(--space-1); font-size: var(--text-sm); font-weight: 600; color: var(--text-secondary); }
  ul { list-style: none; margin: 0; padding: 0; }
  .note, .none p { margin: 0; font-size: var(--text-sm); color: var(--text-secondary); }
  .none { display: flex; flex-direction: column; align-items: center; gap: var(--space-3); padding: var(--space-8) 0; text-align: center; }
</style>
