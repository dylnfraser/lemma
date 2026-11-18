import { normalizeImageSrc, resizeWikimediaThumb } from "$lib/article/articleUtils";

// one of the thumbnail widths Wikimedia pre-renders
export const PLACEHOLDER_WIDTH = 20;

const UPLOAD_HOST = "upload.wikimedia.org";

/** tiny thumbnail for the blur-up placeholder; null for non-upload images (maths, maps) */
export function placeholderSrc(src: string): string | null {
  if (!src) return null;
  let url: URL;
  try {
    url = new URL(normalizeImageSrc(src));
  } catch {
    return null;
  }
  if (url.hostname !== UPLOAD_HOST) return null;

  if (url.pathname.includes("/thumb/")) {
    const tiny = resizeWikimediaThumb(url.href, PLACEHOLDER_WIDTH);
    // names without a plain "NNNpx-" width (multi-page files) can't simply be resized
    return tiny === url.href ? null : tiny;
  }

  // an original (…/commons/a/ab/File.jpg): its thumbnails live at …/commons/thumb/a/ab/File.jpg/20px-File.jpg
  const match = url.pathname.match(/^(.*?\/)([0-9a-f]\/[0-9a-f]{2}\/)([^/]+)$/);
  if (!match) return null;
  const [, base, hash, file] = match;
  // vectors and some formats come back as PNG thumbnails
  const suffix = /\.(svg|tiff?|pdf|xcf)$/i.test(file) ? ".png" : "";
  return `${url.origin}${base}thumb/${hash}${file}/${PLACEHOLDER_WIDTH}px-${file}${suffix}`;
}

/** how far a picture may bleed past the text column, by aspect ratio (see media.css) */
export type MediaShape = "column" | "wide" | "panorama";

export const WIDE_FROM = 1.6;
export const PANORAMA_FROM = 2.4;

export function mediaShape(width: number | undefined, height: number | undefined): MediaShape {
  if (!width || !height) return "column";
  const ratio = width / height;
  if (ratio >= PANORAMA_FROM) return "panorama";
  if (ratio >= WIDE_FROM) return "wide";
  return "column";
}

/** Wikimedia serves GIF thumbnails animated */
export function isAnimatedImage(src: string): boolean {
  return /\.gif(?:$|\?)/i.test(src.split("#")[0]);
}

/** shorter clips play muted and looped, without a player */
export const MOVING_PICTURE_MAX_SECONDS = 30;
