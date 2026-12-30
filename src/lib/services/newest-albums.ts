/**
 * Opciones de la lista de últimos álbumes añadidos (`['albumList2', 'newest']`),
 * que comparten el Home y «Ver todo». Navidrome no avisa de los cambios: se
 * pregunta cada minuto con la pestaña a la vista, y al volver a ella.
 */
export const NEWEST_ALBUMS_REFRESH = {
  staleTime: 30_000,
  refetchInterval: 60_000,
  refetchOnWindowFocus: true
} as const;
