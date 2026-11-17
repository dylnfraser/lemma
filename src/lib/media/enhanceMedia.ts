import { holdStills } from "./stillFrame";
import { MOVING_PICTURE_MAX_SECONDS, placeholderSrc } from "./wikimedia";

/**
 * Media inside Wikipedia's HTML, after render (the counterparts of what Figure/BlurImage do for Lemma's own figures):
 *   - pictures still loading arrive over a blurred 20px copy of themselves (see .blur-up-wrap in media.css)
 *   - short clips play as moving pictures: muted, looping, inline, only while on screen, with controls on hover
 *   - with reduced motion, animated GIFs show a still first frame (holdStills, stillFrame.ts)
 * Returns a cleanup for when the block goes.
 */

// Pictures smaller than this (icons, flags in tables) just load: a blur on something that small is noise.
const MIN_BLUR_UP_PX = 60;

function reducedMotion(): boolean {
  return !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/** Wraps a picture that's still loading in a box showing a blurred tiny copy, unwrapped again once it has faded in. */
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

/**
 * A short clip (a few seconds of an animation, an experiment) plays like a moving picture rather than sitting in a
 * player: muted, looping and inline, playing while on screen and paused off it, its controls showing only while
 * hovered or focused. Longer videos keep their player. With reduced motion nothing plays by itself: the clip keeps
 * its poster frame and its controls.
 */
function makeMovingPicture(video: HTMLVideoElement, observer: IntersectionObserver) {
  if (reducedMotion()) return;
  // its length is needed to decide; the poster stays up meanwhile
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
      // once the reader pauses it themselves, it stays paused
      video.addEventListener("pause", () => {
        if (!video.dataset.autoPaused) observer.unobserve(video);
        delete video.dataset.autoPaused;
      });
      observer.observe(video);
    },
    { once: true },
  );
}

/** Svelte action: enhances the media in a rendered block (Wikipedia HTML: article blocks, the infobox). */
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
