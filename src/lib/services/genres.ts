/**
 * Datos de la vista de género que calcula el backend Audiorr: playlists
 * relacionadas y top de artistas global. Los álbumes salen de Navidrome
 * (`getAlbumsByGenre`).
 *
 * Endpoints opcionales a efectos de UI: si el backend aún no los tiene (404),
 * devuelven lista vacía o fallan, la vista oculta la fila sin mostrar error.
 */

import { backendService } from './BackendService.svelte';
import {
  GenrePlaylistsResponseSchema,
  GenreTopArtistsResponseSchema,
  type GenrePlaylist,
  type GenreTopArtist
} from '$types/backend';

export async function getGenrePlaylists(genre: string, limit = 20): Promise<GenrePlaylist[]> {
  const res = await backendService.get(
    `/api/genres/${encodeURIComponent(genre)}/playlists?limit=${limit}`,
    GenrePlaylistsResponseSchema
  );
  return res?.playlists ?? [];
}

export async function getGenreTopArtists(genre: string, limit = 20): Promise<GenreTopArtist[]> {
  const res = await backendService.get(
    `/api/genres/${encodeURIComponent(genre)}/top-artists?limit=${limit}`,
    GenreTopArtistsResponseSchema
  );
  return res?.artists ?? [];
}

/** URL de la cover personalizada (regla: nunca la de Navidrome). El backend
    entrega su `coverVersion`; si es null pedimos sin `?v`. */
export function genrePlaylistCoverUrl(p: GenrePlaylist): string {
  const base = backendService.fileUrl(`/api/playlists/${encodeURIComponent(p.id)}/cover.png`);
  return p.coverVersion ? `${base}?v=${encodeURIComponent(p.coverVersion)}` : base;
}
