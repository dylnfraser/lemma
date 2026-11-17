import { normalizeImageSrc, resizeWikimediaThumb } from "$lib/article/articleUtils";

/**
 * Helpers for how Lemma shows Wikipedia's pictures: the tiny blurred stand-in each one arrives over, and how much room
 * a picture is given by its shape.
 */

/** The placeholder's width: one of the sizes Wikimedia keeps ready, tiny enough to arrive almost at once. */
export const PLACEHOLDER_WIDTH = 20;

const UPLOAD_HOST = "upload.wikimedia.org";

/**
 * A ~20px copy of a Wikimedia picture, to show blurred while the real one loads; null when the picture isn't a
 * Wikimedia upload (rendered maths, maps), where there's no small copy to ask for.
 */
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

/**
 * How much room a picture takes, by its shape. Portrait and ordinary landscape pictures stay in the text column; wide
 * ones (and maps, and opened galleries) reach a little past it on both sides, and panoramas run the width of the
 * screen. Only as far as there's room: see media.css.
 */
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

/** An animated picture (Wikimedia serves GIF thumbnails animated). */
export function isAnimatedImage(src: string): boolean {
  return /\.gif(?:$|\?)/i.test(src.split("#")[0]);
}

/** Clips at most this long play as moving pictures (muted, looping); longer videos keep their player. */
export const MOVING_PICTURE_MAX_SECONDS = 30;
