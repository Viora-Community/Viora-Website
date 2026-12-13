/* Shared geometry for the 2048 × 768 community banner. */
export const BANNER_WIDTH = 2048;
export const BANNER_HEIGHT = 768;

/** Cover crop inside a 2048 × 768 frame. Returns null for invalid dimensions. */
export function bannerCrop(width, height) {
  const w = Number(width), h = Number(height);
  if (!(w > 0) || !(h > 0)) return null;
  const scale = Math.max(BANNER_WIDTH / w, BANNER_HEIGHT / h);
  const cw = Math.round(w * scale), ch = Math.round(h * scale);
  return { x: Math.round((BANNER_WIDTH - cw) / 2), y: Math.round((BANNER_HEIGHT - ch) / 2), w: cw, h: ch };
}
