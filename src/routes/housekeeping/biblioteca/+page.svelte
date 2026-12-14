<script lang="ts">
  /**
   * Housekeeping › Biblioteca — qué hay en la biblioteca y cómo se escucha.
   *
   * Dos fuentes:
   *   - Catálogo: Navidrome (géneros, álbumes, artistas, último escaneo).
   *   - Escucha: `/api/admin/library-insights` (escuchas agregadas por
   *     periodo). Mientras el backend no lo exponga, los paneles de escucha
   *     muestran datos de ejemplo y lo dicen con un badge.
   *
   * Lenguaje visual: análisis descriptivo, no estado. Paneles neutros
   * (AdminPanel) y un solo acento de foco (--viz-focus); los colores de
   * estado solo aparecen en «Salud del catálogo».
   */
  import PageTitle from '$components/shared/PageTitle.svelte';
  import AdminPanel from '$components/housekeeping/AdminPanel.svelte';
  import SecCard from '$components/housekeeping/SecCard.svelte';
  import RangeSelect from '$components/housekeeping/RangeSelect.svelte';
  import DetailDrawer from '$components/housekeeping/DetailDrawer.svelte';
  import { createQuery } from '@tanstack/svelte-query';
  import { Heartbeat, MicrophoneStage, MusicNote, Playlist } from 'phosphor-svelte';
  import * as nav from '$services/NavidromeService';
  import { getLibraryInsights } from '$services/libraryInsights';
  import { getAdminUsers } from '$services/user';
  import { getPlaylistCoverUrl } from '$services/dailyMixes';
  import { artistAvatarUrl } from '$utils/navidrome-mappers';
  import { computeComposition, OTHER_GENRES } from '$utils/library-composition';
  import { buildSampleInsights } from '$utils/library-insights-sample';
  import { userAvatarColor, userAvatarInitial } from '$utils/avatar-color';
  import type { InsightsArtist } from '$types/library-insights';

  // ─── Periodo ───────────────────────────────────────────────────────────
  const PERIODS = [
    { value: 7, label: '7 días' },
    { value: 30, label: '30 días' },
    { value: 90, label: '90 días' },
    { value: 365, label: '12 meses' },
    { value: 0, label: 'Todo el histórico' }
  ];
  let days = $state(30);
  const periodLabel = $derived(
    days === 0 ? 'todo el histórico' : (PERIODS.find((p) => p.value === days)?.label ?? `${days} días`)
  );

  // ─── Catálogo (Navidrome) ──────────────────────────────────────────────
  const genresQ = createQuery(() => ({ queryKey: ['hk-lib', 'genres'], queryFn: nav.getGenres, staleTime: 10 * 60_000 }));
  const albumsQ = createQuery(() => ({ queryKey: ['hk-lib', 'albums'], queryFn: nav.getAllAlbums, staleTime: 10 * 60_000 }));
  const artistsQ = createQuery(() => ({ queryKey: ['hk-lib', 'artists'], queryFn: nav.getArtists, staleTime: 10 * 60_000 }));
  const scanQ = createQuery(() => ({ queryKey: ['hk-lib', 'scan'], queryFn: nav.getScanStatus, staleTime: 60_000 }));
  const playlistsQ = createQuery(() => ({ queryKey: ['hk-lib', 'playlists'], queryFn: nav.getPlaylists, staleTime: 10 * 60_000 }));
  // Misma clave que Personas: comparten caché.
  const usersQ = createQuery(() => ({ queryKey: ['adminUsers'], queryFn: getAdminUsers }));

  // TanStack solo notifica cambios de las props que se han LEÍDO (tracked
  // props). Un `a.data && b.data` en cortocircuito deja `b.data` sin leer
  // mientras `a` carga y su respuesta nunca re-renderiza: se leen todas
  // siempre, sin cortocircuito.
  const catalog = $derived({
    genres: genresQ.data,
    albums: albumsQ.data,
    artists: artistsQ.data,
    songCount: scanQ.data?.count,
    playlists: playlistsQ.data,
    users: usersQ.data
  });
  const catalogError = $derived([genresQ.isError, albumsQ.isError, artistsQ.isError].some(Boolean));
  const comp = $derived(
    catalog.genres && catalog.albums && catalog.artists
      ? computeComposition({
          albums: catalog.albums,
          genres: catalog.genres,
          artists: catalog.artists,
          songCount: catalog.songCount
        })
      : null
  );

  // ─── Escucha (backend; ejemplo si aún no existe) ───────────────────────
  const insightsQ = createQuery(() => ({
    queryKey: ['hk-lib', 'insights', days],
    queryFn: () => getLibraryInsights(days),
    staleTime: 60_000,
    placeholderData: (prev) => prev,
    retry: false
  }));
  const isSample = $derived.by(() => {
    const { isSuccess, data } = insightsQ;
    return isSuccess && data === null;
  });
  const INS_ERROR = 'No se pudieron leer las escuchas.';
  const CAT_ERROR = 'No se pudo leer el catálogo de Navidrome.';
  const ins = $derived.by(() => {
    const real = insightsQ.data;
    const { genres, artists, playlists, users } = catalog;
    if (real) return real;
    if (!isSample || !genres || !artists) return null;
    // Varias playlists de usuario se llaman igual («En Bucle»): una por nombre.
    const seen = new Set<string>();
    const distinct = (playlists ?? []).filter((p) => {
      const k = p.name.trim().toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    return buildSampleInsights({
      days,
      genres,
      artists,
      playlists: distinct.map((p) => ({ id: p.id, name: p.name })),
      usernames: (users ?? []).map((u) => u.username)
    });
  });

  /** Sin datos que enseñar y la petición falló (no un 404: eso es ejemplo). */
  const insError = $derived(!ins && insightsQ.isError);
  const insPh = $derived(insError ? '—' : '…');
  const catPh = $derived(catalogError ? '—' : '…');

  // ─── Imágenes: foto de usuario, imagen de artista, portada de playlist ──
  const userAvatars = $derived(
    new Map((catalog.users ?? []).map((u) => [u.username.toLowerCase(), u.avatarUrl ?? null]))
  );
  const artistIndex = $derived.by(() => {
    const byId = new Map<string, string>();
    const byName = new Map<string, string>();
    for (const a of catalog.artists ?? []) {
      const url = artistAvatarUrl(a, 96);
      if (!url) continue;
      byId.set(a.id, url);
      byName.set(a.name.toLowerCase(), url);
    }
    return { byId, byName };
  });
  const hideBroken = (e: Event) => ((e.currentTarget as HTMLImageElement).style.visibility = 'hidden');
  const userImg = (username: string) => userAvatars.get(username.toLowerCase()) ?? null;
  const artistImg = (a: { id?: string | null; name: string | null }) =>
    (a.id ? artistIndex.byId.get(a.id) : undefined) ??
    (a.name ? artistIndex.byName.get(a.name.toLowerCase()) : undefined) ??
    null;

  // ─── Formato ───────────────────────────────────────────────────────────
  const nf = new Intl.NumberFormat('es-ES');
  const pf = new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 1 });
  const pf0 = new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 0 });
  const rtf = new Intl.RelativeTimeFormat('es-ES', { numeric: 'auto' });
  const fmt = (n: number) => nf.format(Math.round(n));
  const fmtHours = (h: number) => (h >= 100 ? `${fmt(h)} h` : `${h.toFixed(1).replace('.', ',')} h`);
  function ago(iso: string | null): string {
    if (!iso) return '—';
    const diff = (Date.parse(iso) - Date.now()) / 1000;
    if (Number.isNaN(diff)) return '—';
    const abs = Math.abs(diff);
    if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
    if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
    return rtf.format(Math.round(diff / 86400), 'day');
  }
  /** El periodo anterior solo es comparable si cae entero dentro del
      histórico registrado; si no, el delta saldría disparatado. */
  const prevComparable = $derived.by(() => {
    if (!ins?.previous || !ins.range.from) return false;
    const start = ins.range.historyStart;
    if (!start) return true;
    return Date.parse(ins.range.from) - ins.range.days * 86_400_000 >= Date.parse(start);
  });
  function delta(cur: number, prev: number | undefined): string | null {
    if (prev === undefined) return null;
    if (!prevComparable) return 'sin histórico previo';
    if (prev <= 0) return null;
    const d = (cur - prev) / prev;
    if (Math.abs(d) < 0.005) return '= periodo anterior';
    return `${d > 0 ? '+' : '−'}${pf0.format(Math.abs(d))} vs. periodo anterior`;
  }

  // ─── Derivados de escucha ──────────────────────────────────────────────
  const coverage = $derived(
    ins && comp && comp.totals.songs > 0 ? Math.min(1, ins.everPlayed.songs / comp.totals.songs) : null
  );
  const topGenres = $derived(ins ? ins.genres.slice(0, 8) : []);
  const topGenreMax = $derived(Math.max(1, ...topGenres.map((g) => g.plays)));
  const topArtists = $derived(ins ? ins.artists.slice(0, 10) : []);
  const artistMax = $derived(Math.max(1, ...topArtists.map((a) => a.plays)));
  const topPlaylists = $derived(ins ? ins.playlists.slice(0, 8) : []);
  const playlistMax = $derived(Math.max(1, ...topPlaylists.map((p) => p.plays)));

  /** Catálogo frente a escuchas: % de canciones vs % de escuchas por género,
      para los géneros más grandes del catálogo. */
  const dumbbell = $derived.by(() => {
    if (!ins || !comp) return [];
    const totalPlays = ins.genres.reduce((s, g) => s + g.plays, 0) || 1;
    const byName = new Map(ins.genres.map((g) => [g.genre.toLowerCase(), g.plays]));
    return comp.genresBySongs
      .filter((g) => g.genre !== OTHER_GENRES)
      .slice(0, 8)
      .map((g) => ({
        genre: g.genre,
        lib: g.share,
        plays: (byName.get(g.genre.toLowerCase()) ?? 0) / totalPlays
      }));
  });
  const dumbbellMax = $derived(Math.max(0.05, ...dumbbell.flatMap((d) => [d.lib, d.plays])) * 1.08);

  const genreSongMax = $derived(Math.max(1, ...(comp?.genresBySongs ?? []).map((g) => g.songs)));
  const decadeMax = $derived(Math.max(1, ...(comp?.decades ?? []).map((d) => d.albums)));
  const decadePeak = $derived(comp?.decades.reduce((a, b) => (b.albums > a.albums ? b : a), comp.decades[0]!) ?? null);

  // ─── Salud ─────────────────────────────────────────────────────────────
  const health = $derived.by(() => {
    if (!comp) return null;
    const albums = comp.totals.albums || 1;
    const noGenre = comp.albumsWithoutGenre;
    const noYear = comp.albumsWithoutYear;
    const neverPlayed = ins ? Math.max(0, comp.totals.albums - ins.everPlayed.albums) : null;
    const worst = Math.max(noGenre, noYear) / albums;
    const state: 'good' | 'watch' | 'alert' = worst > 0.15 ? 'alert' : worst > 0.03 ? 'watch' : 'good';
    return { noGenre, noYear, neverPlayed, state };
  });

  // ─── Mapa de calor ─────────────────────────────────────────────────────
  const DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const heatMax = $derived(ins ? Math.max(1, ...ins.heatmap.flat()) : 1);
  /** 5 escalones de luminancia sobre el acento (0 = sin escuchas). */
  const heatStep = (v: number) => (v <= 0 ? 0 : Math.min(5, 1 + Math.floor((v / heatMax) * 4.999)));
  const heatPeak = $derived.by(() => {
    if (!ins) return null;
    let best = { d: 0, h: 0, v: -1 };
    ins.heatmap.forEach((row, d) => row.forEach((v, h) => { if (v > best.v) best = { d, h, v }; }));
    return best;
  });

  // ─── Tooltip compartido ────────────────────────────────────────────────
  let tip = $state<{ x: number; y: number; text: string } | null>(null);
  function showTip(e: PointerEvent | FocusEvent, text: string) {
    const el = e.currentTarget as HTMLElement;
    const r = el.getBoundingClientRect();
    tip = { x: r.left + r.width / 2, y: r.top, text };
  }
  const hideTip = () => (tip = null);
  function tipAttrs(node: HTMLElement, text: string) {
    let t = text;
    const enter = (e: Event) => showTip(e as PointerEvent, t);
    node.addEventListener('pointerenter', enter);
    node.addEventListener('focus', enter);
    node.addEventListener('pointerleave', hideTip);
    node.addEventListener('blur', hideTip);
    return {
      update(next: string) { t = next; },
      destroy() {
        node.removeEventListener('pointerenter', enter);
        node.removeEventListener('focus', enter);
        node.removeEventListener('pointerleave', hideTip);
        node.removeEventListener('blur', hideTip);
      }
    };
  }

  // ─── Drawer de artista ─────────────────────────────────────────────────
  let openArtist = $state<InsightsArtist | null>(null);
</script>

<PageTitle segments={['Biblioteca', 'Housekeeping']} />

<!-- Foto de usuario con inicial de respaldo -->
{#snippet userAvatar(username: string, size: number)}
  {@const url = userImg(username)}
  <span class="uav" style:width="{size}px" style:height="{size}px" style:font-size="{Math.round(size * 0.42)}px" style:background={url ? undefined : userAvatarColor(username).css} aria-hidden="true">
    {#if url}<img src={url} alt="" loading="lazy" decoding="async" onerror={hideBroken} />{:else}{userAvatarInitial(username)}{/if}
  </span>
{/snippet}

<!-- Compuesto «quién + qué», como en Escuchando ahora: imagen principal y,
     en la esquina, la del otro elemento -->
{#snippet stack(main: string | null, shape: 'round' | 'square', badge: { username: string } | null)}
  <span class="stack" aria-hidden="true">
    <span class="stack-main" class:square={shape === 'square'}>
      {#if main}
        <!-- Navidrome devuelve URL de imagen también para artistas sin foto:
             si falla, queda el fondo neutro. -->
        <img src={main} alt="" loading="lazy" decoding="async" onerror={hideBroken} />
      {:else if shape === 'square'}
        <Playlist size={16} weight="fill" />
      {:else}
        <MicrophoneStage size={16} weight="fill" />
      {/if}
    </span>
    {#if badge}
      <span class="stack-badge">
        {@render userAvatar(badge.username, 18)}
      </span>
    {/if}
  </span>
{/snippet}

<div class="lib">
  <!-- Filtro único: el periodo afecta solo a los paneles de escucha -->
  <header class="lib-toolbar">
    <div class="lib-toolbar-left">
      <span class="lib-toolbar-label">Periodo de escucha</span>
      <RangeSelect value={days} options={PERIODS} onChange={(v) => (days = v)} />
    </div>
    {#if isSample}
      <span class="sample-badge" title="El backend aún no expone las escuchas agregadas: cifras sintéticas sobre géneros y artistas reales">
        Datos de ejemplo
      </span>
    {/if}
  </header>

  <!-- ─── KPIs ──────────────────────────────────────────────────────────── -->
  <section class="kpis" aria-label="Resumen">
    <div class="kpi-group">
      <h2 class="kpi-group-label">
        Catálogo
        {#if catalogError}<span class="kpi-error">· {CAT_ERROR}</span>{/if}
      </h2>
      <div class="kpi-row">
        {#each [
          { label: 'canciones', value: comp ? fmt(comp.totals.songs) : catPh },
          { label: 'álbumes', value: comp ? fmt(comp.totals.albums) : catPh, sub: comp && comp.addedLast30 > 0 ? `+${fmt(comp.addedLast30)} en 30 días` : null },
          { label: 'artistas', value: comp ? fmt(comp.totals.artists) : catPh },
          { label: 'de música', value: comp ? fmtHours(comp.totals.hours) : catPh, sub: comp ? `${fmt(comp.totals.genres)} géneros` : null }
        ] as k (k.label)}
          <div class="kpi">
            <span class="kpi-value">{k.value}</span>
            <span class="kpi-label">{k.label}</span>
            {#if k.sub}<span class="kpi-sub">{k.sub}</span>{/if}
          </div>
        {/each}
      </div>
    </div>

    <div class="kpi-group">
      <h2 class="kpi-group-label">
        Escucha · {periodLabel}
        {#if insError}<span class="kpi-error">· {INS_ERROR} <button type="button" onclick={() => insightsQ.refetch()}>Reintentar</button></span>{/if}
        {#if isSample}<span class="sample-dot" title="Datos de ejemplo" aria-label="Datos de ejemplo"></span>{/if}
      </h2>
      <div class="kpi-row" class:refetching={insightsQ.isFetching && !!ins}>
        {#each [
          { label: 'escuchas', value: ins ? fmt(ins.totals.plays) : insPh, sub: ins ? delta(ins.totals.plays, ins.previous?.plays) : null },
          { label: 'oyentes activos', value: ins ? fmt(ins.totals.listeners) : insPh, sub: ins ? delta(ins.totals.listeners, ins.previous?.listeners) : null },
          { label: 'escuchadas', value: ins ? fmtHours(ins.totals.hours) : insPh, sub: ins ? delta(ins.totals.hours, ins.previous?.hours) : null },
          { label: 'del catálogo escuchado', value: coverage !== null ? pf0.format(coverage) : insPh, sub: 'alguna vez', star: true }
        ] as k (k.label)}
          <div class="kpi" class:kpi-star={k.star}>
            <span class="kpi-value">{k.value}</span>
            <span class="kpi-label">{k.label}</span>
            {#if k.sub}<span class="kpi-sub">{k.sub}</span>{/if}
          </div>
        {/each}
      </div>
    </div>
  </section>

  <!-- ─── Escucha ───────────────────────────────────────────────────────── -->
  <div class="grid" class:refetching={insightsQ.isFetching && !!ins}>
    <AdminPanel
      title="Géneros más escuchados"
      subtitle={`Escuchas por género · ${periodLabel}`}
      loading={!ins && !insError}
      error={insError ? INS_ERROR : null}
      onRetry={() => insightsQ.refetch()}
      empty={!!ins && topGenres.length === 0}
      emptyText="Sin escuchas en este periodo."
    >
      {#snippet action()}{#if isSample}<span class="sample-badge sm">Ejemplo</span>{/if}{/snippet}
      <ol class="hbars">
        {#each topGenres as g, i (g.genre)}
          <li class="hbar-row">
            <a class="hbar-name" href={`/genre/${encodeURIComponent(g.genre)}`}>{g.genre}</a>
            <span class="hbar-track">
              <span
                class="hbar-fill"
                class:focus={i === 0}
                style:width="{(g.plays / topGenreMax) * 100}%"
                use:tipAttrs={`${g.genre} · ${fmt(g.plays)} escuchas · ${g.listeners} oyentes`}
              ></span>
            </span>
            <span class="hbar-value">{fmt(g.plays)}</span>
          </li>
        {/each}
      </ol>
    </AdminPanel>

    <AdminPanel
      title="Catálogo frente a escuchas"
      subtitle="Peso de cada género en el catálogo y en lo que suena"
      loading={(!ins && !insError) || (!comp && !catalogError)}
      error={insError ? INS_ERROR : catalogError ? CAT_ERROR : null}
      onRetry={() => insightsQ.refetch()}
      empty={!!ins && !!comp && dumbbell.length === 0}
    >
      {#snippet action()}{#if isSample}<span class="sample-badge sm">Ejemplo</span>{/if}{/snippet}
      <div class="legend">
        <span class="legend-item"><span class="mark mark-lib"></span>% de canciones</span>
        <span class="legend-item"><span class="mark mark-plays"></span>% de escuchas</span>
      </div>
      <ol class="dumbbell">
        {#each dumbbell as d (d.genre)}
          {@const lo = Math.min(d.lib, d.plays)}
          {@const hi = Math.max(d.lib, d.plays)}
          <li
            class="db-row"
            use:tipAttrs={`${d.genre} · ${pf.format(d.lib)} del catálogo · ${pf.format(d.plays)} de las escuchas`}
            aria-label={`${d.genre}: ${pf.format(d.lib)} del catálogo, ${pf.format(d.plays)} de las escuchas`}
          >
            <span class="db-name">{d.genre}</span>
            <span class="db-plot">
              <span class="db-link" style:left="{(lo / dumbbellMax) * 100}%" style:width="{((hi - lo) / dumbbellMax) * 100}%"></span>
              <span class="db-dot mark-lib" style:left="{(d.lib / dumbbellMax) * 100}%"></span>
              <span class="db-dot mark-plays" style:left="{(d.plays / dumbbellMax) * 100}%"></span>
            </span>
            <span class="db-value">{pf0.format(d.plays)}</span>
          </li>
        {/each}
      </ol>
    </AdminPanel>

    <AdminPanel
      title="Artistas más escuchados"
      subtitle={`Escuchas, oyentes y quién lo escucha más · ${periodLabel}`}
      loading={!ins && !insError}
      error={insError ? INS_ERROR : null}
      onRetry={() => insightsQ.refetch()}
      empty={!!ins && topArtists.length === 0}
      emptyText="Sin escuchas en este periodo."
    >
      {#snippet action()}{#if isSample}<span class="sample-badge sm">Ejemplo</span>{/if}{/snippet}
      <ol class="ranked">
        {#each topArtists as a, i (a.id ?? `name:${a.name}`)}
          {@const top = a.topListeners[0]}
          <li>
            <button type="button" class="ranked-row" onclick={() => (openArtist = a)} aria-label={`${a.name}: ${fmt(a.plays)} escuchas, ver quién lo escucha`}>
              <span class="ranked-pos">{i + 1}</span>
              {@render stack(artistImg(a), 'round', top ? { username: top.username } : null)}
              <span class="ranked-main">
                <span class="ranked-name">{a.name}</span>
                <span class="ranked-bar"><span class="ranked-fill" class:focus={i === 0} style:width="{(a.plays / artistMax) * 100}%"></span></span>
              </span>
              {#if top}
                <span class="ranked-who">
                  <span class="ranked-who-name">{top.username}</span>
                  <span class="ranked-sub">{pf0.format(top.plays / Math.max(1, a.plays))} de sus escuchas</span>
                </span>
              {/if}
              <span class="ranked-meta">
                <span class="ranked-value">{fmt(a.plays)}</span>
                <span class="ranked-sub">{a.listeners} {a.listeners === 1 ? 'oyente' : 'oyentes'}</span>
              </span>
            </button>
          </li>
        {/each}
      </ol>
    </AdminPanel>

    <AdminPanel
      title="Playlists más escuchadas"
      subtitle={`Escuchas lanzadas desde cada playlist · ${periodLabel}`}
      loading={!ins && !insError}
      error={insError ? INS_ERROR : null}
      onRetry={() => insightsQ.refetch()}
      empty={!!ins && topPlaylists.length === 0}
      emptyText="Nadie ha reproducido playlists en este periodo."
    >
      {#snippet action()}{#if isSample}<span class="sample-badge sm">Ejemplo</span>{/if}{/snippet}
      <ol class="ranked">
        {#each topPlaylists as p, i (p.id)}
          {@const top = p.topListeners[0]}
          <li>
            <a class="ranked-row" href={`/playlist/${p.id}`}>
              <span class="ranked-pos">{i + 1}</span>
              {@render stack(getPlaylistCoverUrl(p.id), 'square', top ? { username: top.username } : null)}
              <span class="ranked-main">
                <span class="ranked-name">{p.name}</span>
                <span class="ranked-bar"><span class="ranked-fill" class:focus={i === 0} style:width="{(p.plays / playlistMax) * 100}%"></span></span>
              </span>
              {#if top}
                <span class="ranked-who">
                  <span class="ranked-who-name">{top.username}</span>
                  <span class="ranked-sub">{pf0.format(top.plays / Math.max(1, p.plays))} de sus escuchas</span>
                </span>
              {/if}
              <span class="ranked-meta">
                <span class="ranked-value">{fmt(p.plays)}</span>
                <span class="ranked-sub">{p.listeners} {p.listeners === 1 ? 'oyente' : 'oyentes'}</span>
              </span>
            </a>
          </li>
        {/each}
      </ol>
    </AdminPanel>

    <div class="span-2">
      <AdminPanel
        title="Oyentes"
        subtitle={`Quién escucha y qué · ${periodLabel}`}
        loading={!ins && !insError}
      error={insError ? INS_ERROR : null}
      onRetry={() => insightsQ.refetch()}
        empty={!!ins && ins.users.length === 0}
        emptyText="Sin actividad en este periodo."
      >
        {#snippet action()}{#if isSample}<span class="sample-badge sm">Ejemplo</span>{/if}{/snippet}
        {#if ins}
          {@const userMax = Math.max(1, ...ins.users.map((u) => u.plays))}
          <div class="table-wrap">
            <table class="users">
              <thead>
                <tr>
                  <th scope="col">Oyente</th>
                  <th scope="col" class="num">Escuchas</th>
                  <th scope="col" class="num">Horas</th>
                  <th scope="col">Género favorito</th>
                  <th scope="col">Artista favorito</th>
                  <th scope="col" class="num">Última escucha</th>
                </tr>
              </thead>
              <tbody>
                {#each ins.users as u, i (u.username)}
                  <tr>
                    <th scope="row">
                      <span class="user-cell">
                        <span class="stack" aria-hidden="true">
                          <span class="stack-main">{@render userAvatar(u.username, 36)}</span>
                          {#if u.topArtist}
                            <span class="stack-badge round">
                              {#if artistImg({ name: u.topArtist })}
                                <img src={artistImg({ name: u.topArtist })} alt="" loading="lazy" decoding="async" />
                              {:else}
                                <MusicNote size={9} weight="fill" />
                              {/if}
                            </span>
                          {/if}
                        </span>
                        <span class="user-name">{u.username}</span>
                      </span>
                    </th>
                    <td class="num">
                      <span class="cell-bar">
                        <span class="cell-bar-track"><span class="ranked-fill" class:focus={i === 0} style:width="{(u.plays / userMax) * 100}%"></span></span>
                        {fmt(u.plays)}
                      </span>
                    </td>
                    <td class="num">{fmtHours(u.hours)}</td>
                    <td>{u.topGenre ?? '—'}</td>
                    <td>
                      {#if u.topArtist}
                        <span class="inline-artist">
                          <span class="inline-artist-img">
                            {#if artistImg({ name: u.topArtist })}<img src={artistImg({ name: u.topArtist })} alt="" loading="lazy" decoding="async" />{:else}<MicrophoneStage size={11} weight="fill" />{/if}
                          </span>
                          {u.topArtist}
                        </span>
                      {:else}—{/if}
                    </td>
                    <td class="num muted">{ago(u.lastPlayedAt)}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {/if}
      </AdminPanel>
    </div>
  </div>

  <!-- ─── Catálogo ──────────────────────────────────────────────────────── -->
  <h2 class="block-label">Catálogo</h2>
  <div class="grid">
    <AdminPanel
      title="Géneros por canciones"
      subtitle={comp ? `${fmt(comp.totals.genres)} géneros en la biblioteca` : 'Reparto del catálogo'}
      loading={!comp && !catalogError}
      error={catalogError ? CAT_ERROR : null}
      empty={!!comp && comp.genresBySongs.length === 0}
      emptyText="Ninguna canción tiene género."
    >
      <ol class="hbars">
        {#each comp?.genresBySongs ?? [] as g, i (g.genre)}
          {@const other = g.genre === OTHER_GENRES}
          <li class="hbar-row" class:other>
            {#if other}
              <span class="hbar-name">{g.genre}</span>
            {:else}
              <a class="hbar-name" href={`/genre/${encodeURIComponent(g.genre)}`}>{g.genre}</a>
            {/if}
            <span class="hbar-track">
              <span
                class="hbar-fill"
                class:focus={i === 0}
                class:muted={other}
                style:width="{(g.songs / genreSongMax) * 100}%"
                use:tipAttrs={`${g.genre} · ${fmt(g.songs)} canciones · ${fmt(g.albums)} álbumes`}
              ></span>
            </span>
            <span class="hbar-value">{fmt(g.songs)} <span class="muted">{pf0.format(g.share)}</span></span>
          </li>
        {/each}
      </ol>
    </AdminPanel>

    <AdminPanel
      title="Álbumes por década"
      subtitle={decadePeak ? `La década con más álbumes: los ${String(decadePeak.decade).slice(2)}` : 'Año de lanzamiento'}
      loading={!comp && !catalogError}
      error={catalogError ? CAT_ERROR : null}
      empty={!!comp && comp.decades.length === 0}
      emptyText="Ningún álbum tiene año."
    >
      <div
        class="columns"
        role="img"
        aria-label={`Álbumes por década: ${(comp?.decades ?? []).map((d) => `${d.decade}: ${d.albums}`).join(', ')}`}
      >
        <div class="columns-plot">
          {#each comp?.decades ?? [] as d (d.decade)}
            <span class="col" use:tipAttrs={`Años ${d.decade} · ${fmt(d.albums)} álbumes`}>
              {#if decadePeak && d.decade === decadePeak.decade}
                <span class="col-label">{fmt(d.albums)}</span>
              {/if}
              <span class="col-fill" class:focus={decadePeak?.decade === d.decade} style:height="{(d.albums / decadeMax) * 100}%"></span>
            </span>
          {/each}
        </div>
        <div class="columns-axis" aria-hidden="true">
          {#each comp?.decades ?? [] as d (d.decade)}
            <span>{String(d.decade).slice(2)}</span>
          {/each}
        </div>
      </div>
      {#if comp && comp.albumsWithoutYear > 0}
        <p class="footnote">{fmt(comp.albumsWithoutYear)} álbumes sin año no aparecen.</p>
      {/if}
    </AdminPanel>
  </div>

  <!-- ─── Salud y hábitos ──────────────────────────────────────────────── -->
  <div class="grid">
    {#if health}
      <SecCard state={health.state} Icon={Heartbeat} kicker="Salud del catálogo" arch="tiles">
        <div class="tiles">
          <div class="tile" data-tone={health.noGenre > 0 ? 'watch' : 'good'}>
            <span class="tile-num">{fmt(health.noGenre)}</span>
            <span class="tile-label">álbumes sin género</span>
          </div>
          <div class="tile" data-tone={health.noYear > 0 ? 'watch' : 'good'}>
            <span class="tile-num">{fmt(health.noYear)}</span>
            <span class="tile-label">álbumes sin año</span>
          </div>
          <div class="tile">
            <span class="tile-num">{health.neverPlayed !== null ? fmt(health.neverPlayed) : '…'}</span>
            <span class="tile-label">álbumes nunca escuchados{isSample ? ' · ejemplo' : ''}</span>
          </div>
        </div>
        {#snippet peek()}
          <span class="sec-peek-text">
            Último escaneo: {scanQ.data?.lastScan ? ago(scanQ.data.lastScan) : '—'}{scanQ.data?.scanning ? ' · escaneando ahora' : ''}
          </span>
        {/snippet}
      </SecCard>
    {/if}

    <AdminPanel
      title="Cuándo se escucha"
      subtitle={heatPeak && heatPeak.v > 0 ? `Pico: ${DAYS[heatPeak.d]} a las ${heatPeak.h} h · ${periodLabel}` : `Día de la semana × hora · ${periodLabel}`}
      loading={!ins && !insError}
      error={insError ? INS_ERROR : null}
      onRetry={() => insightsQ.refetch()}
    >
      {#snippet action()}{#if isSample}<span class="sample-badge sm">Ejemplo</span>{/if}{/snippet}
      {#if ins}
        <div class="heat" role="img" aria-label={`Mapa de calor de escuchas por día y hora. ${heatPeak ? `Pico el ${DAYS[heatPeak.d]} a las ${heatPeak.h} h.` : ''}`}>
          {#each ins.heatmap as row, d (d)}
            <span class="heat-day">{DAYS[d]}</span>
            {#each row as v, h (h)}
              <span class="heat-cell" data-step={heatStep(v)} use:tipAttrs={`${DAYS[d]} ${h}:00 · ${fmt(v)} escuchas`}></span>
            {/each}
          {/each}
          <span></span>
          {#each Array.from({ length: 24 }, (_, h) => h) as h (h)}
            <span class="heat-hour">{h % 6 === 0 ? h : ''}</span>
          {/each}
        </div>
        <div class="heat-legend" aria-hidden="true">
          <span>Menos</span>
          {#each [0, 1, 2, 3, 4, 5] as s (s)}<span class="heat-cell" data-step={s}></span>{/each}
          <span>Más</span>
        </div>
      {/if}
    </AdminPanel>
  </div>
</div>

{#if tip}
  <div class="viz-tip" style:left="{tip.x}px" style:top="{tip.y}px" role="tooltip">{tip.text}</div>
{/if}

<DetailDrawer open={openArtist !== null} title={openArtist?.name ?? ''} Icon={MicrophoneStage} onClose={() => (openArtist = null)}>
  {#if openArtist}
    {@const a = openArtist}
    {@const lmax = Math.max(1, ...a.topListeners.map((l) => l.plays))}
    <div class="drawer-hero">
      <span class="drawer-hero-img">
        {#if artistImg(a)}<img src={artistImg(a)} alt="" />{:else}<MicrophoneStage size={28} weight="fill" />{/if}
      </span>
    </div>
    <p class="drawer-lead">
      {fmt(a.plays)} escuchas de {a.listeners} {a.listeners === 1 ? 'oyente' : 'oyentes'} · {periodLabel}{isSample ? ' · datos de ejemplo' : ''}
    </p>
    <h3 class="drawer-h">Quién lo escucha</h3>
    <ol class="ranked">
      {#each a.topListeners as l, i (l.username)}
        <li class="ranked-row static">
          {@render userAvatar(l.username, 32)}
          <span class="ranked-main">
            <span class="ranked-name">{l.username}</span>
            <span class="ranked-bar"><span class="ranked-fill" class:focus={i === 0} style:width="{(l.plays / lmax) * 100}%"></span></span>
          </span>
          <span class="ranked-meta">
            <span class="ranked-value">{fmt(l.plays)}</span>
            <span class="ranked-sub">{pf0.format(l.plays / Math.max(1, a.plays))}</span>
          </span>
        </li>
      {/each}
    </ol>
    {#if a.id}
      <a class="drawer-link" href={`/artist/${a.id}`}>Abrir artista</a>
    {/if}
  {/if}
</DetailDrawer>

<style>
  .lib {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }

  /* ─── Toolbar ─────────────────────────────────────────────────────────── */
  .lib-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    flex-wrap: wrap;
  }
  .lib-toolbar-left {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }
  .lib-toolbar-label {
    font-size: var(--text-xs);
    font-weight: 600;
    color: var(--text-tertiary);
    letter-spacing: var(--tracking-label);
    text-transform: uppercase;
  }
  .sample-badge {
    display: inline-flex;
    align-items: center;
    padding: 3px 10px;
    border-radius: var(--radius-full);
    border: 1px dashed var(--border-default);
    color: var(--text-secondary);
    font-size: var(--text-xs);
    font-weight: 600;
    white-space: nowrap;
  }
  .sample-badge.sm { padding: 1px 8px; font-size: 11px; }
  .sample-dot {
    display: inline-block;
    width: 6px;
    height: 6px;
    margin-left: 6px;
    vertical-align: middle;
    border-radius: 50%;
    border: 1px dashed var(--text-tertiary);
  }

  /* ─── KPIs ────────────────────────────────────────────────────────────── */
  .kpis {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(420px, 100%), 1fr));
    gap: var(--space-4);
  }
  .kpi-group {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-5) var(--hk-card-padding);
    background: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    border-radius: var(--hk-card-radius);
    min-width: 0;
  }
  .kpi-group-label, .block-label {
    margin: 0;
    font-size: var(--text-xs);
    font-weight: 600;
    color: var(--text-tertiary);
    letter-spacing: var(--tracking-label);
    text-transform: uppercase;
  }
  .block-label { margin-top: var(--space-2); margin-bottom: calc(var(--space-2) * -1); }
  .kpi-row {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--space-4);
    transition: opacity var(--duration-fast) var(--ease-ios-default);
  }
  @media (max-width: 560px) {
    .kpi-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  .kpi {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .kpi-value {
    font-size: var(--text-2xl);
    font-weight: 700;
    letter-spacing: var(--tracking-display);
    color: var(--text-primary);
    line-height: 1.1;
    white-space: nowrap;
  }
  .kpi-star .kpi-value { color: var(--viz-focus); }
  .kpi-label {
    font-size: var(--text-sm);
    color: var(--text-secondary);
  }
  .kpi-error {
    margin-left: 4px;
    text-transform: none;
    letter-spacing: normal;
    font-weight: 500;
    color: var(--text-secondary);
  }
  .kpi-error button {
    padding: 0;
    border: 0;
    background: none;
    color: var(--accent);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
  .kpi-sub {
    font-size: var(--text-xs);
    color: var(--text-tertiary);
    font-variant-numeric: tabular-nums;
  }

  /* ─── Rejilla de paneles ─────────────────────────────────────────────── */
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(420px, 100%), 1fr));
    gap: var(--space-4);
    transition: opacity var(--duration-fast) var(--ease-ios-default);
  }
  .span-2 { grid-column: 1 / -1; min-width: 0; }
  .refetching { opacity: 0.6; }

  /* ─── Barras horizontales ────────────────────────────────────────────── */
  .hbars, .ranked, .dumbbell {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
  }
  .hbars { gap: 6px; }
  .hbar-row {
    display: grid;
    grid-template-columns: minmax(80px, 9rem) 1fr auto;
    align-items: center;
    gap: var(--space-3);
    min-height: 26px;
  }
  .hbar-name {
    font-size: var(--text-sm);
    color: var(--text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    text-decoration: none;
  }
  a.hbar-name:hover { text-decoration: underline; text-underline-offset: 3px; }
  .hbar-row.other .hbar-name { color: var(--text-tertiary); }
  .hbar-track {
    position: relative;
    height: 12px;
  }
  .hbar-fill {
    position: absolute;
    inset: 0 auto 0 0;
    min-width: 2px;
    background: var(--viz-neutral);
    border-radius: 0 4px 4px 0;
    outline: none;
  }
  .hbar-fill.focus { background: var(--viz-focus); }
  .hbar-fill.muted { background: var(--viz-muted); }
  .hbar-value {
    font-size: var(--text-sm);
    color: var(--text-secondary);
    font-variant-numeric: tabular-nums;
    text-align: right;
    white-space: nowrap;
  }
  .muted { color: var(--text-tertiary); }

  /* ─── Mancuerna ──────────────────────────────────────────────────────── */
  .legend {
    display: flex;
    gap: var(--space-4);
    font-size: var(--text-xs);
    color: var(--text-secondary);
  }
  .legend-item { display: inline-flex; align-items: center; gap: 6px; }
  .mark {
    width: 9px;
    height: 9px;
    border-radius: 50%;
  }
  .mark-lib { background: var(--viz-neutral); }
  .mark-plays { background: var(--viz-focus); }
  .dumbbell { gap: 2px; }
  .db-row {
    display: grid;
    grid-template-columns: minmax(80px, 9rem) 1fr 3rem;
    align-items: center;
    gap: var(--space-3);
    min-height: 28px;
    border-radius: var(--radius-sm);
    outline: none;
  }
  .db-name {
    font-size: var(--text-sm);
    color: var(--text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .db-plot {
    position: relative;
    height: 14px;
    background: linear-gradient(var(--viz-grid), var(--viz-grid)) left center / 100% 1px no-repeat;
  }
  .db-link {
    position: absolute;
    top: 50%;
    height: 2px;
    margin-top: -1px;
    background: var(--viz-muted);
  }
  .db-dot {
    position: absolute;
    top: 50%;
    width: 10px;
    height: 10px;
    margin: -5px 0 0 -5px;
    border-radius: 50%;
    box-shadow: 0 0 0 2px var(--bg-surface);
  }
  .db-value {
    font-size: var(--text-sm);
    color: var(--text-secondary);
    font-variant-numeric: tabular-nums;
    text-align: right;
  }

  /* ─── Rankings ───────────────────────────────────────────────────────── */
  .ranked { gap: 2px; }
  .ranked-row {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    width: 100%;
    padding: 7px var(--space-2);
    margin: 0 calc(var(--space-2) * -1);
    box-sizing: content-box;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    text-decoration: none;
    cursor: pointer;
    transition: background var(--duration-fast) var(--ease-ios-default);
  }
  .ranked-row:hover { background: var(--bg-surface-hover); }
  .ranked-row:focus-visible { outline: none; box-shadow: var(--focus-ring); }
  .ranked-row.static { cursor: default; }
  .ranked-row.static:hover { background: none; }
  .ranked-pos {
    width: 1.25rem;
    flex-shrink: 0;
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--text-tertiary);
    font-variant-numeric: tabular-nums;
    text-align: right;
  }
  .ranked-main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .ranked-name {
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .ranked-bar, .cell-bar-track {
    position: relative;
    height: 4px;
    border-radius: 2px;
    background: var(--viz-track);
  }
  .ranked-fill {
    position: absolute;
    inset: 0 auto 0 0;
    border-radius: 2px;
    background: var(--viz-neutral);
  }
  .ranked-fill.focus { background: var(--viz-focus); }
  .ranked-meta {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    flex-shrink: 0;
    min-width: 4.5rem;
  }
  .ranked-value {
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--text-primary);
    font-variant-numeric: tabular-nums;
  }
  .ranked-sub {
    font-size: var(--text-xs);
    color: var(--text-tertiary);
  }
  /* Compuesto «quién + qué» (mismo patrón que Escuchando ahora) */
  .stack {
    position: relative;
    flex-shrink: 0;
    width: 40px;
    height: 40px;
  }
  .stack-main {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    overflow: hidden;
    border-radius: var(--radius-full);
    background: var(--bg-surface-elevated);
    color: var(--text-tertiary);
  }
  .stack-main.square { border-radius: var(--radius-sm); }
  .stack-main img, .stack-badge img, .uav img, .inline-artist-img img, .drawer-hero-img img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .stack-badge {
    position: absolute;
    right: -3px;
    bottom: -3px;
    display: grid;
    place-items: center;
    width: 18px;
    height: 18px;
    overflow: hidden;
    border-radius: var(--radius-full);
    background: var(--bg-surface-elevated);
    color: var(--text-tertiary);
    box-shadow: 0 0 0 2px var(--bg-surface);
  }
  .uav {
    display: inline-grid;
    place-items: center;
    flex-shrink: 0;
    overflow: hidden;
    border-radius: var(--radius-full);
    color: var(--hero-text-primary);
    font-weight: 700;
    line-height: 1;
  }
  .ranked-who {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    flex-shrink: 0;
    max-width: 9rem;
    min-width: 0;
  }
  .ranked-who-name {
    max-width: 100%;
    font-size: var(--text-xs);
    font-weight: 600;
    color: var(--text-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  @media (max-width: 640px) {
    .ranked-who { display: none; }
  }
  .inline-artist { display: inline-flex; align-items: center; gap: var(--space-2); }
  .inline-artist-img {
    display: inline-grid;
    place-items: center;
    width: 22px;
    height: 22px;
    overflow: hidden;
    border-radius: var(--radius-full);
    background: var(--bg-surface-elevated);
    color: var(--text-tertiary);
  }
  .drawer-hero { display: flex; justify-content: center; margin-bottom: var(--space-4); }
  .drawer-hero-img {
    display: grid;
    place-items: center;
    width: 96px;
    height: 96px;
    overflow: hidden;
    border-radius: var(--radius-full);
    background: var(--bg-surface-elevated);
    color: var(--text-tertiary);
    box-shadow: var(--shadow-md);
  }
  .drawer-lead { text-align: center; }

  /* ─── Tabla de oyentes ───────────────────────────────────────────────── */
  .table-wrap { overflow-x: auto; margin: 0 calc(var(--space-2) * -1); }
  .users {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--text-sm);
  }
  .users th, .users td {
    padding: 9px var(--space-2);
    text-align: left;
    white-space: nowrap;
    border-bottom: 1px solid var(--separator-subtle);
  }
  .users tbody tr:last-child th, .users tbody tr:last-child td { border-bottom: 0; }
  .users thead th {
    font-size: var(--text-xs);
    font-weight: 600;
    color: var(--text-tertiary);
    letter-spacing: var(--tracking-label);
    text-transform: uppercase;
  }
  .users tbody th { font-weight: 600; color: var(--text-primary); }
  .users td { color: var(--text-secondary); }
  .users .num { text-align: right; font-variant-numeric: tabular-nums; }
  .user-cell { display: inline-flex; align-items: center; gap: var(--space-2); }
  .cell-bar { display: inline-flex; align-items: center; gap: var(--space-2); color: var(--text-primary); }
  .cell-bar-track { width: 64px; }

  /* ─── Columnas por década ────────────────────────────────────────────── */
  .columns { display: flex; flex-direction: column; gap: 6px; }
  .columns-plot {
    display: flex;
    align-items: flex-end;
    gap: 2px;
    height: 180px;
    padding-top: 18px;
    border-bottom: 1px solid var(--viz-grid);
  }
  .col {
    position: relative;
    flex: 1;
    height: 100%;
    display: flex;
    align-items: flex-end;
    justify-content: center;
  }
  .col-fill {
    width: 100%;
    max-width: 24px;
    min-height: 2px;
    background: var(--viz-neutral);
    border-radius: 4px 4px 0 0;
  }
  .col:hover .col-fill { background: var(--text-secondary); }
  .col-fill.focus, .col:hover .col-fill.focus { background: var(--viz-focus); }
  .col-label {
    position: absolute;
    top: -18px;
    font-size: var(--text-xs);
    font-weight: 600;
    color: var(--text-secondary);
    font-variant-numeric: tabular-nums;
  }
  .columns-axis {
    display: flex;
    gap: 2px;
    font-size: var(--text-xs);
    color: var(--text-tertiary);
    font-variant-numeric: tabular-nums;
  }
  .columns-axis span { flex: 1; text-align: center; }
  .footnote {
    margin: 0;
    font-size: var(--text-xs);
    color: var(--text-tertiary);
  }

  /* ─── Salud (tiles dentro de la SecCard) ─────────────────────────────── */
  .tiles {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-2);
  }
  .tile {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: var(--space-3);
    border-radius: var(--radius-md);
    background: var(--sec-surface-raised);
  }
  .tile-num {
    font-size: var(--text-xl);
    font-weight: 700;
    color: var(--sec-fg);
  }
  .tile[data-tone='watch'] .tile-num { color: var(--sec-watch); }
  .tile[data-tone='good'] .tile-num { color: var(--sec-good); }
  .tile-label {
    font-size: var(--text-xs);
    color: var(--sec-fg-secondary);
  }
  .sec-peek-text {
    font-size: var(--text-xs);
    color: var(--sec-fg-secondary);
  }

  /* ─── Mapa de calor ──────────────────────────────────────────────────── */
  .heat {
    display: grid;
    grid-template-columns: 2.25rem repeat(24, minmax(0, 1fr));
    gap: 2px;
    align-items: center;
  }
  .heat-day, .heat-hour {
    font-size: 11px;
    color: var(--text-tertiary);
    font-variant-numeric: tabular-nums;
  }
  .heat-hour { text-align: left; }
  .heat-cell {
    aspect-ratio: 1;
    border-radius: 3px;
    background: var(--viz-track);
  }
  .heat-cell[data-step='1'] { background: color-mix(in oklab, var(--viz-focus) 18%, var(--bg-surface)); }
  .heat-cell[data-step='2'] { background: color-mix(in oklab, var(--viz-focus) 36%, var(--bg-surface)); }
  .heat-cell[data-step='3'] { background: color-mix(in oklab, var(--viz-focus) 56%, var(--bg-surface)); }
  .heat-cell[data-step='4'] { background: color-mix(in oklab, var(--viz-focus) 78%, var(--bg-surface)); }
  .heat-cell[data-step='5'] { background: var(--viz-focus); }
  .heat-legend {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 3px;
    font-size: 11px;
    color: var(--text-tertiary);
  }
  .heat-legend .heat-cell { width: 11px; }
  .heat-legend span:first-child { margin-right: 4px; }
  .heat-legend span:last-child { margin-left: 4px; }

  /* ─── Tooltip ────────────────────────────────────────────────────────── */
  .viz-tip {
    position: fixed;
    z-index: 60;
    transform: translate(-50%, calc(-100% - 8px));
    padding: 6px 10px;
    border-radius: var(--radius-sm);
    background: var(--bg-surface-elevated);
    border: 1px solid var(--border-subtle);
    box-shadow: var(--shadow-md);
    color: var(--text-primary);
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    pointer-events: none;
  }

  /* ─── Drawer ─────────────────────────────────────────────────────────── */
  .drawer-lead { margin: 0 0 var(--space-4); font-size: var(--text-sm); color: var(--text-secondary); }
  .drawer-h {
    margin: 0 0 var(--space-2);
    font-size: var(--text-xs);
    font-weight: 600;
    color: var(--text-tertiary);
    letter-spacing: var(--tracking-label);
    text-transform: uppercase;
  }
  .drawer-link {
    display: inline-block;
    margin-top: var(--space-4);
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--accent);
    text-decoration: none;
  }
  .drawer-link:hover { text-decoration: underline; text-underline-offset: 3px; }
</style>
