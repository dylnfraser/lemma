import { holdStills } from "./stillFrame";
import { MOVING_PICTURE_MAX_SECONDS, placeholderSrc } from "./wikimedia";

// skip blur-up for icons and flags
const MIN_BLUR_UP_PX = 60;

function reducedMotion(): boolean {
  return !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/** shows a blurred tiny copy under a loading image; unwraps once it has faded in */
export function blurUp(image: HTMLImageElement) {
  if (image.complete || image.closest(".blur-up-wrap, .blur-up")) return;
  if (image.matches(".inline-icon, .math-tinted, .stand-in, [class*='mwe-math']")) return;
  const width = Number(image.getAttribute("width"));
  const height = Number(image.getAttribute("height"));
  if (!width || !height || Math.min(width, height) < MIN_BLUR_UP_PX) return;
  const tiny = placeholderSrc(image.currentSrc || image.src);
  if (!tiny) return;

  const doc = image.ownerDocument;
  const wrap = doc.createElement("span");
  wrap.className = "blur-up-wrap";
  const standIn = doc.createElement("img");
  standIn.className = "stand-in";
  standIn.alt = "";
  standIn.setAttribute("aria-hidden", "true");
  standIn.decoding = "async";
  standIn.src = tiny;
  image.replaceWith(wrap);
  wrap.append(standIn, image);

  const settle = () => {
    wrap.classList.add("arrived");
    const fade = reducedMotion() ? 0 : Number.parseFloat(getComputedStyle(image).transitionDuration) * 1000 || 0;
    // moving an <img> in the document doesn't load it again
    setTimeout(() => wrap.isConnected && wrap.replaceWith(image), fade + 50);
  };
  image.addEventListener("load", settle, { once: true });
  image.addEventListener("error", settle, { once: true });
}

/** short clips autoplay muted and looped while on screen, controls on hover/focus; skipped under reduced motion */
function makeMovingPicture(video: HTMLVideoElement, observer: IntersectionObserver) {
  if (reducedMotion()) return;
  // need the duration to decide
  video.preload = "metadata";
  video.addEventListener(
    "loadedmetadata",
    () => {
      if (!(video.duration > 0) || video.duration > MOVING_PICTURE_MAX_SECONDS) return;
      video.muted = true;
      video.defaultMuted = true;
      video.loop = true;
      video.playsInline = true;
      video.controls = false;
      video.tabIndex = 0;
      video.classList.add("moving-picture");

      const show = () => (video.controls = true);
      const hide = () => {
        if (!video.matches(":hover, :focus-within")) video.controls = false;
      };
      video.addEventListener("pointerenter", show);
      video.addEventListener("focus", show);
      video.addEventListener("pointerleave", hide);
      video.addEventListener("blur", hide);
      // a manual pause sticks
      video.addEventListener("pause", () => {
        if (!video.dataset.autoPaused) observer.unobserve(video);
        delete video.dataset.autoPaused;
      });
      observer.observe(video);
    },
    { once: true },
  );
}

/** action for blocks of Wikipedia HTML (article blocks, the infobox) */
export function enhanceMedia(node: HTMLElement): { destroy: () => void } {
  for (const image of node.querySelectorAll<HTMLImageElement>("img")) blurUp(image);
  const stills = holdStills(node);

  const videos = [...node.querySelectorAll<HTMLVideoElement>("video")];
  if (videos.length === 0 || typeof IntersectionObserver === "undefined") return { destroy: () => stills.destroy() };

  const observer = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        const video = target as HTMLVideoElement;
        if (isIntersecting) {
          video.play().catch(() => {});
        } else if (!video.paused) {
          video.dataset.autoPaused = "1";
          video.pause();
        }
      }
    },
    { threshold: 0.25 },
  );
  for (const video of videos) makeMovingPicture(video, observer);
  return {
    destroy: () => {
      observer.disconnect();
      stills.destroy();
    },
  };
}
