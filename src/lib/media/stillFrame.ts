import { isAnimatedImage } from "./wikimedia";

// Reduced motion: GIFs get their first frame drawn on a canvas over them. The img stays (hidden) so layout is unchanged.
// Drawing a cross-origin image to a canvas is allowed; only reading pixels back isn't.

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/** false if the image hasn't loaded */
export function drawFrame(picture: HTMLImageElement, canvas: HTMLCanvasElement): boolean {
  if (!picture.naturalWidth) return false;
  canvas.width = picture.naturalWidth;
  canvas.height = picture.naturalHeight;
  canvas.getContext("2d")?.drawImage(picture, 0, 0);
  return true;
}

// decodes a fresh copy (from cache) so we get frame 0, not wherever the on-page one has got to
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

// `intact` is false once the img has moved away from its canvas (e.g. a blur-up wrapper being unwrapped)
function holdStill(image: HTMLImageElement): Hold {
  const canvas = image.ownerDocument.createElement("canvas");
  canvas.className = "media-still";
  canvas.setAttribute("aria-hidden", "true");
  image.classList.add(HELD);
  image.after(canvas);

  // canvas and img share an offsetParent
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

/** action: holds every GIF in the node still under reduced motion, including ones added later */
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
      if (held.has(image) || image.classList.contains("stand-in") || !isAnimatedImage(image.currentSrc || image.src))
        continue;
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
