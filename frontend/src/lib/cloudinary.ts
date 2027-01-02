// =========================================================================
// MetaLearn AI v9.0 — Cloudinary Responsive Image Optimizer
// Injects automatic format/quality/DPR/width transformations on res.cloudinary.com
// URLs to cut 4G mobile bandwidth by 60-80%, leaving all other URLs untouched.
// =========================================================================

export interface CloudinaryTransformOptions {
  width?: number;
  height?: number;
  crop?: 'limit' | 'fill' | 'thumb' | 'fit' | 'scale';
  quality?: string;
  format?: string;
  dpr?: 'auto' | number;
  gravity?: string;
}

const CLOUDINARY_HOST_RE = /^https?:\/\/res\.cloudinary\.com\//i;
const UPLOAD_MARKER = '/image/upload/';
const EXISTING_AUTO_TRANSFORM_RE =
  /^(?:(?:f|q|dpr|w|h|c|g|ar|e|b|r)_[^/,]+(?:,|$))+\//i;

export function isCloudinaryUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  return CLOUDINARY_HOST_RE.test(trimmed) && trimmed.includes(UPLOAD_MARKER);
}

/**
 * Automatically injects `f_auto,q_auto:good,dpr_auto,w_<width>,c_limit` (plus optional height/crop)
 * into any `res.cloudinary.com` image upload URL. Non-Cloudinary URLs are returned verbatim.
 */
export function optimizeCloudinaryUrl(
  url: string | null | undefined,
  options: CloudinaryTransformOptions = {},
): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed || !isCloudinaryUrl(trimmed)) return trimmed;

  const markerIdx = trimmed.indexOf(UPLOAD_MARKER);
  if (markerIdx === -1) return trimmed;

  const prefix = trimmed.slice(0, markerIdx + UPLOAD_MARKER.length);
  let remainder = trimmed.slice(markerIdx + UPLOAD_MARKER.length);

  // Replace an existing transformation segment if present so transforms never duplicate.
  if (EXISTING_AUTO_TRANSFORM_RE.test(remainder)) {
    remainder = remainder.replace(EXISTING_AUTO_TRANSFORM_RE, '');
  }

  const format = options.format?.trim() || 'auto';
  const quality = options.quality?.trim() || 'auto:good';
  const dpr = options.dpr ?? 'auto';
  const crop = options.crop || 'limit';

  const parts: string[] = [`f_${format}`, `q_${quality}`, `dpr_${dpr}`];
  if (typeof options.width === 'number' && Number.isFinite(options.width) && options.width > 0) {
    parts.push(`w_${Math.round(options.width)}`);
  }
  if (typeof options.height === 'number' && Number.isFinite(options.height) && options.height > 0) {
    parts.push(`h_${Math.round(options.height)}`);
  }
  parts.push(`c_${crop}`);
  if (options.gravity?.trim()) {
    parts.push(`g_${options.gravity.trim()}`);
  }

  return `${prefix}${parts.join(',')}/${remainder}`;
}

/**
 * Generates a responsive `srcSet` string across target widths for Cloudinary images.
 * Returns an empty string for non-Cloudinary URLs so callers can safely do `srcSet || undefined`.
 */
export function buildCloudinarySrcSet(
  url: string | null | undefined,
  widths: readonly number[] = [64, 128, 256],
  options: Omit<CloudinaryTransformOptions, 'width'> = {},
): string {
  if (!url || !isCloudinaryUrl(url)) return '';
  const cleanWidths = Array.from(
    new Set(
      widths
        .filter((w) => typeof w === 'number' && Number.isFinite(w) && w > 0)
        .map((w) => Math.round(w)),
    ),
  ).sort((a, b) => a - b);

  if (cleanWidths.length === 0) return '';

  return cleanWidths
    .map((w) => `${optimizeCloudinaryUrl(url, { ...options, width: w })} ${w}w`)
    .join(', ');
}
