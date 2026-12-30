import { useQueryClient, type QueryClient } from '@tanstack/svelte-query';
import { SvelteMap } from 'svelte/reactivity';
import { CURATION_KEYS } from '$components/housekeeping/curation/decisions.svelte';
import { AdminApiError } from '$services/admin-request';
import { acceptArtistFix, commandBot, getArtistFixes, getBots, patchBot, setArtistFixDismissed, setKillAll, type BotPatch } from '$services/bots';
import { toasts } from '$stores/toasts.svelte';
import { botReason } from '$utils/bots';
import type { ArtistFix, ArtistFixKind, ArtistFixPage } from '$types/bots';

export const BOT_KEYS = {
  bots: ['hk-bots', 'state'],
  log: ['hk-bots', 'log'],
  fixes: ['hk-bots', 'fixes'],
  fixTotals: ['hk-bots', 'fix-totals'],
  dismissed: ['hk-bots', 'fixes-dismissed'],
  duos: ['hk-bots', 'duos']
} as const;

const message = (err: unknown) => (err instanceof Error ? err.message : 'No se ha podido completar la operación');

/** La comparten la cabecera, el aviso del freno y la lista. */
export const botsQuery = () => ({
  queryKey: BOT_KEYS.bots,
  queryFn: getBots,
  staleTime: 5_000,
  retry: false,
  refetchInterval: (q: { state: { data?: { bots: { state: string }[] } | undefined } }) =>
    q.state.data?.bots.some((b) => b.state === 'running') ? 3_000 : 20_000
});

export const fixTotalsQuery = () => ({
  queryKey: BOT_KEYS.fixTotals,
  queryFn: () => getArtistFixes({ limit: 1 }),
  staleTime: 30_000,
  retry: false
});

// ── Estado y control ───────────────────────────────────────────────────────

export class BotControl {
  /** Bot con una orden en marcha; `*` es el freno general. */
  busy = new SvelteMap<string, 'run' | 'stop' | 'enable' | 'settings' | 'brake'>();
  /** Lo que ha contestado el último intento, por bot. */
  notes = new SvelteMap<string, string>();
  #client: QueryClient;

  constructor(client: QueryClient) {
    this.#client = client;
  }

  run = (id: string) => this.#do(id, 'run', () => commandBot(id, 'run'));
  stop = (id: string) => this.#do(id, 'stop', () => commandBot(id, 'stop'));
  /** Apagar uno que está trabajando también corta su tanda. */
  enable = (id: string, on: boolean, running: boolean) =>
    this.#do(id, 'enable', () => (!on && running ? commandBot(id, 'pause') : patchBot(id, { enabled: on })));
  save = (id: string, patch: BotPatch) => this.#do(id, 'settings', () => patchBot(id, patch));

  async brake(on: boolean): Promise<void> {
    if (!(await this.#do('*', 'brake', () => setKillAll(on)))) {
      toasts.error(on ? 'No se ha podido poner el freno' : 'No se ha podido quitar el freno', this.notes.get('*'));
    }
  }

  async #do(id: string, action: 'run' | 'stop' | 'enable' | 'settings' | 'brake', fn: () => Promise<void>): Promise<boolean> {
    if (this.busy.has(id)) return false;
    this.busy.set(id, action);
    this.notes.delete(id);
    try {
      await fn();
      return true;
    } catch (err) {
      this.notes.set(id, err instanceof AdminApiError && err.status === 409 ? botReason(err.code) : message(err));
      return false;
    } finally {
      await this.#client.invalidateQueries({ queryKey: BOT_KEYS.bots });
      // Curaduría › Tendencias enseña el mismo bot.
      void this.#client.invalidateQueries({ queryKey: CURATION_KEYS.bot });
      this.busy.delete(id);
    }
  }
}
export const useBotControl = () => new BotControl(useQueryClient());

// ── Artistas por revisar ───────────────────────────────────────────────────

export type FixState = 'open' | 'applying' | 'applied' | 'dismissed';

/**
 * Lo decidido se queda en su sitio: el backend deja de devolverlo, pero la
 * lista de la pantalla no se recarga sola. Aceptar responde antes de escribir,
 * así que después se pregunta hasta que desaparece o trae un error.
 */
export class ArtistFixes {
  busy = new SvelteMap<string, 'accept' | 'dismiss' | 'restore'>();
  #state = new SvelteMap<string, FixState>();
  #errors = new SvelteMap<string, string | null>();
  /** Lo aceptado, si se corrigió la propuesta. */
  #corrected = new SvelteMap<string, string[]>();
  #settling = false;
  #client: QueryClient;

  constructor(client: QueryClient) {
    this.#client = client;
  }

  stateOf(fix: ArtistFix): FixState {
    return this.#state.get(fix.id) ?? (fix.applying ? 'applying' : 'open');
  }
  errorOf(fix: ArtistFix): string | null {
    const own = this.#errors.get(fix.id);
    return own === undefined ? fix.error : own;
  }
  resultOf(fix: ArtistFix): string[] {
    return this.#corrected.get(fix.id) ?? fix.after;
  }

  /** `names`: la propuesta corregida. Sin ella, reintenta con la que hubiera. */
  accept(fix: ArtistFix, names?: string[]): Promise<void> {
    if (names) this.#corrected.set(fix.id, names);
    return this.#run(fix.id, 'accept', async () => {
      await acceptArtistFix(fix.id, this.#corrected.get(fix.id));
      this.#state.set(fix.id, 'applying');
    });
  }
  dismiss(fix: ArtistFix): Promise<void> {
    return this.#run(fix.id, 'dismiss', async () => {
      await setArtistFixDismissed(fix.id, true);
      this.#state.set(fix.id, 'dismissed');
    });
  }
  restore(fix: ArtistFix): Promise<void> {
    return this.#run(fix.id, 'restore', async () => {
      await setArtistFixDismissed(fix.id, false);
      this.#state.delete(fix.id);
      const lists = this.#client.getQueriesData<{ pages: ArtistFixPage[] }>({ queryKey: BOT_KEYS.fixes });
      const onScreen = lists.some(([, d]) => d?.pages.some((p) => p.items.some((f) => f.id === fix.id)));
      // Recuperada desde el cajón: hay que ir a buscarla.
      if (!onScreen) await this.#client.invalidateQueries({ queryKey: BOT_KEYS.fixes });
    });
  }

  /** ¿Han terminado las que se estaban aplicando? */
  async settle(kind: ArtistFixKind, shown: readonly ArtistFix[]): Promise<void> {
    if (this.#settling) return;
    this.#settling = true;
    try {
      const waiting = shown.filter((f) => this.stateOf(f) === 'applying');
      const listed = new Map<string, ArtistFix>();
      for (let offset = 0; ; offset += 100) {
        const page = await getArtistFixes({ kind, offset, limit: 100 });
        for (const f of page.items) listed.set(f.id, f);
        if (page.items.length < 100) break;
      }
      for (const f of waiting) {
        const now = listed.get(f.id);
        if (now?.applying) continue;
        this.#errors.set(f.id, now ? (now.error ?? 'No se ha podido aplicar el cambio.') : null);
        this.#state.set(f.id, now ? 'open' : 'applied');
        this.#refreshTotals();
      }
    } finally {
      this.#settling = false;
    }
  }

  async #run(id: string, action: 'accept' | 'dismiss' | 'restore', fn: () => Promise<void>): Promise<void> {
    if (this.busy.has(id)) return;
    this.busy.set(id, action);
    this.#errors.set(id, null);
    try {
      await fn();
    } catch (err) {
      this.#errors.set(id, message(err));
    } finally {
      this.busy.delete(id);
      this.#refreshTotals();
      void this.#client.invalidateQueries({ queryKey: BOT_KEYS.dismissed });
    }
  }
  #refreshTotals() {
    void this.#client.invalidateQueries({ queryKey: BOT_KEYS.fixTotals });
  }
}
export const useArtistFixes = () => new ArtistFixes(useQueryClient());
