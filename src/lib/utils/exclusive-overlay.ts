/**
 * Coordinador global de overlays efímeros (menús de 3 puntos, menú de
 * cuenta, selector de dispositivos...). Solo puede haber UNO abierto: al
 * reclamar el turno se cierra el anterior.
 *
 * Existe porque cada menú gestionaba su propio click-outside y algunos se
 * abren sin disparar 'click' (clic derecho → `contextmenu`), así que se
 * podían acumular varios abiertos a la vez.
 *
 * Uso típico en un componente:
 *   $effect(() => {
 *     if (!open) return;
 *     return claimExclusiveOverlay(() => (open = false));
 *   });
 */

let activeClose: (() => void) | null = null;

/** Registra `close` como overlay activo y cierra el que hubiera. Devuelve la
    función de liberación (pensada como cleanup de un `$effect`). */
export function claimExclusiveOverlay(close: () => void): () => void {
  const previous = activeClose;
  activeClose = close;
  if (previous && previous !== close) previous();
  return () => {
    if (activeClose === close) activeClose = null;
  };
}
