import type { Photo } from './api';

export const PLACES = 5;

export type Ranked = { photo: Photo; total: number };

/** Fotos com mais reações. Empate: fica na frente quem enviou primeiro. */
export function topPhotos(newestFirst: Photo[]): Ranked[] {
  return [...newestFirst]
    .reverse()
    .map((photo) => ({ photo, total: Object.values(photo.counts).reduce((sum, n) => sum + n, 0) }))
    .filter((item) => item.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, PLACES);
}
