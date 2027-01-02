/** downloads — capa de datos de Housekeeping › Descargas. Todo cuelga de `/api/admin/downloads`. */
import { adminRequest as request } from './admin-request';
import {
  DownloadPreviewSchema,
  DownloadSchema,
  DownloadsPageSchema,
  FlacArtistsSchema,
  type Download,
  type DownloadKind,
  type DownloadPreview,
  type DownloadsPage,
  type FlacArtists,
  type Wanted
} from '$types/downloads';

const BASE = '/api/admin/downloads';

/** Máximo del backend por petición. */
export const MAX_DOWNLOADS = 200;

/** Lo activo va primero. */
export function getDownloads(limit: number): Promise<DownloadsPage> {
  return request('GET', `${BASE}?limit=${limit}`, DownloadsPageSchema);
}

/** Sin `format` decide la lista de artistas en FLAC. */
export type DownloadOrder = { kind: DownloadKind; artist: string; title: string; format?: Wanted; force?: boolean };
const body = ({ kind, title, ...rest }: DownloadOrder) => ({ ...rest, [kind]: title });

/** Repetir algo en marcha devuelve la misma descarga. */
export function requestDownload(order: DownloadOrder): Promise<Download> {
  return request('POST', BASE, DownloadSchema, body(order));
}

/** Qué encontraría, sin bajar nada. Tarda de 5 a 60 segundos. */
export function previewDownload(order: DownloadOrder): Promise<DownloadPreview> {
  return request('POST', `${BASE}/preview`, DownloadPreviewSchema, body(order));
}

export function commandDownload(id: number, command: 'cancel' | 'retry'): Promise<Download> {
  return request('POST', `${BASE}/${id}/${command}`, DownloadSchema);
}

export function getFlacArtists(): Promise<FlacArtists> {
  return request('GET', `${BASE}/flac-artists`, FlacArtistsSchema);
}

export function setFlacArtist(name: string, on: boolean): Promise<FlacArtists> {
  return request('POST', `${BASE}/flac-artists${on ? '' : '/remove'}`, FlacArtistsSchema, { name });
}
