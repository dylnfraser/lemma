import { isAnimatedImage } from "./wikimedia";

/**
 * Animated GIFs held still for readers who prefer reduced motion: their first frame is drawn onto a canvas laid over
 * the picture, which stays in place (hidden) underneath so layouts, measuring and the viewer are unchanged. Drawing a
 * cross-origin picture onto a canvas is fine (it's only reading pixels back that isn't).
 *
 *   - drawFrame: one frame of a loaded picture onto a canvas (Figure.svelte, which brings its own canvas and a Play
 *     button)
 *   - holdStills: an action for markup Lemma doesn't own one by one (the image fan, the infobox, Wikipedia's HTML):
 *     every animated picture inside, now and as they're added, gets a still laid over it
 */

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/** Draws a loaded picture's current frame onto the canvas, at the picture's own resolution. False if it isn't loaded. */
export function drawFrame(picture: HTMLImageElement, canvas: HTMLCanvasElement): boolean {
  if (!picture.naturalWidth) return false;
  canvas.width = picture.naturalWidth;
  canvas.height = picture.naturalHeight;
  canvas.getContext("2d")?.drawImage(picture, 0, 0);
  return true;
}

/**
 * The first frame of an animated picture: a fresh copy of the file (from the cache) is decoded and drawn before it has
 * had a chance to move on, so it's the opening frame rather than wherever the one on the page has got to.
 */
async function drawFirstFrame(src: string, canvas: HTMLCanvasElement): Promise<boolean> {
  const fresh = new Image();
  fresh.src = src;
  try {
    await fresh.decode();
  } catch {
    return false;
  }
  return drawFrame(fresh, canvas);
}

const HELD = "media-held";

type Hold = { release: () => void; intact: () => boolean };

/**
 * Lays a still of one animated picture over it, following its size. `release` shows the picture again; `intact` says
 * whether the still is still beside it (a blur-up wrapper giving way moves the picture and leaves the canvas behind).
 */
function holdStill(image: HTMLImageElement): Hold {
  const canvas = image.ownerDocument.createElement("canvas");
  canvas.className = "media-still";
  canvas.setAttribute("aria-hidden", "true");
  image.classList.add(HELD);
  image.after(canvas);

  // over the picture's own box, with its fit and corners (offsets are from the same positioned ancestor)
  const place = () => {
    const style = getComputedStyle(image);
    canvas.style.left = `${image.offsetLeft}px`;
    canvas.style.top = `${image.offsetTop}px`;
    canvas.style.width = `${image.offsetWidth}px`;
    canvas.style.height = `${image.offsetHeight}px`;
    canvas.style.objectFit = style.objectFit;
    canvas.style.objectPosition = style.objectPosition;
    canvas.style.borderRadius = style.borderRadius;
  };
  const resized = new ResizeObserver(place);
  resized.observe(image);

  let gone = false;
  const draw = () => {
    if (gone) return;
    void drawFirstFrame(image.currentSrc || image.src, canvas).then((drawn) => {
      if (!gone && drawn) {
        place();
        canvas.classList.add("drawn");
      }
    });
  };
  if (image.complete && image.naturalWidth) draw();
  else image.addEventListener("load", draw, { once: true });

  return {
    release: () => {
      gone = true;
      resized.disconnect();
      image.removeEventListener("load", draw);
      image.classList.remove(HELD);
      canvas.remove();
    },
    intact: () => canvas.isConnected && image.nextElementSibling === canvas,
  };
}

/**
 * Action: under reduced motion, every animated picture inside the node shows a still first frame instead of playing.
 * Pictures added later (a gallery opening, a blurred stand-in giving way) are held as they arrive.
 */
export function holdStills(node: HTMLElement): { destroy: () => void } {
  if (!prefersReducedMotion()) return { destroy() {} };
  const held = new Map<HTMLImageElement, Hold>();

  const scan = () => {
    for (const [image, hold] of held) {
      if (node.contains(image) && hold.intact()) continue;
      hold.release();
      held.delete(image);
    }
    for (const image of node.querySelectorAll<HTMLImageElement>("img")) {
      if (held.has(image) || image.classList.contains("stand-in") || !isAnimatedImage(image.currentSrc || image.src)) continue;
      held.set(image, holdStill(image));
    }
  };
  scan();
  const observer = new MutationObserver(scan);
  observer.observe(node, { childList: true, subtree: true });

  return {
    destroy() {
      observer.disconnect();
      for (const hold of held.values()) hold.release();
      held.clear();
    },
  };
}
