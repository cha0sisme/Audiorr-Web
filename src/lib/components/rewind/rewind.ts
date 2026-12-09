/**
 * Helpers puros del Rewind compartidos por las plantillas.
 * Mirrors RewindTheme.kt (palette.role, formatThousands) y RewindSlide.copy().
 */
import { getCoverArtUrl } from '$services/NavidromeService';
import type { ImageRef, LocalizedCopy, RewindColors } from '$types/rewind';

/**
 * Idioma del copy. Divergencia consciente vs Android (que sigue el locale del
 * dispositivo): la UI web es solo castellano, así que el Rewind también — si
 * no, un navegador en inglés mezclaría idiomas dentro de la misma app.
 */
export const REWIND_LANG = 'es' as const;

export function copyOf(copy: Record<string, LocalizedCopy>, key: string): string {
  return copy[key]?.[REWIND_LANG] ?? '';
}

/** Acento de un slide como CSS var. 'artwork' aún no extrae color → accent (= Android). */
export function accentVar(role: string): string {
  switch (role) {
    case 'accent2':
      return 'var(--rw-accent2)';
    case 'accent3':
      return 'var(--rw-accent3)';
    default:
      return 'var(--rw-accent)';
  }
}

/**
 * Separador de miles con punto, SIEMPRE (87.420, 1.847). A mano porque
 * `Intl` es-ES no agrupa 4 cifras (minimumGroupingDigits=2) y Android sí.
 */
export function formatThousands(n: number): string {
  const sign = n < 0 ? '-' : '';
  return sign + String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Tokens del manifiesto → inline style sobre los `--rw-*` de semantic.css. */
export function themeStyle(colors: RewindColors): string {
  const vars: [string, string | undefined][] = [
    ['--rw-bg-base', colors.bgBase],
    ['--rw-bg-elevated', colors.bgElevated],
    ['--rw-on-bg', colors.onBg],
    ['--rw-on-bg-muted', colors.onBgMuted],
    ['--rw-accent', colors.accent],
    ['--rw-accent2', colors.accent2],
    ['--rw-accent3', colors.accent3]
  ];
  return vars
    .filter((v): v is [string, string] => v[1] !== undefined)
    .map(([k, v]) => `${k}:${v}`)
    .join(';');
}

/**
 * Portada real del ImageRef. Divergencia consciente vs Android, que pinta
 * iniciales sobre gradiente (allí aún sin covers): la web ya tiene
 * la infraestructura de covers. Sin albumId → undefined → fallback inicial.
 */
export function imageUrl(image: ImageRef | undefined, size: number): string | undefined {
  const id = image?.albumId;
  if (!id) return undefined;
  const url = getCoverArtUrl(id, size);
  return url || undefined;
}

export function initialOf(s: string, fallback = '?'): string {
  return s.trim().charAt(0).toUpperCase() || fallback;
}

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
