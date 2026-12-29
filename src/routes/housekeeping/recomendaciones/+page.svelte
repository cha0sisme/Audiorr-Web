<script lang="ts">
  /**
   * Housekeeping › Curaduría › Recomendaciones — lo que falta en la biblioteca:
   * discos enteros y canciones sueltas. Cada lista carga por su cuenta.
   */
  import PageTitle from '$components/shared/PageTitle.svelte';
  import AdminPanel from '$components/housekeeping/AdminPanel.svelte';
  import AlbumIdeasList from '$components/housekeeping/curation/AlbumIdeasList.svelte';
  import PendingDrawer from '$components/housekeeping/curation/PendingDrawer.svelte';
  import SongIdeasList from '$components/housekeeping/curation/SongIdeasList.svelte';
  import { useDecisions } from '$components/housekeeping/curation/decisions.svelte';

  const decisions = useDecisions();
</script>

<PageTitle segments={['Recomendaciones', 'Housekeeping']} />

<AdminPanel title="Recomendaciones" subtitle="Lo que falta en tu biblioteca">
  {#snippet action()}<PendingDrawer {decisions} />{/snippet}

  <section>
    <h3>Discos</h3>
    <AlbumIdeasList />
  </section>
  <section>
    <h3>Canciones</h3>
    <SongIdeasList {decisions} />
  </section>
</AdminPanel>

<style>
  section { display: flex; flex-direction: column; gap: var(--space-4); }
  section + section { margin-top: var(--space-4); padding-top: var(--space-6); border-top: 1px solid var(--separator-subtle); }
  h3 { margin: 0; font-size: var(--text-base); font-weight: 600; color: var(--text-primary); }
</style>
