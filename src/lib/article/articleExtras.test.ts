import { afterEach, describe, expect, it, vi } from "vitest";
import { convertPronunciations } from "./articleExtras";

const widget = (href: string) => {
  const root = document.createElement("div");
  const config = JSON.stringify({ href }).replaceAll('"', "&quot;");
  root.innerHTML = `<p>Pi <span class="ext-phonos"><span data-ooui="${config}"></span></span></p>`;
  convertPronunciations(root);
  return root.querySelector<HTMLButtonElement>("button.pronounce");
};

describe("pronunciation buttons", () => {
  it("play Wikimedia's own clips", () => {
    expect(widget("//upload.wikimedia.org/wikipedia/commons/a/ab/Pi.ogg")?.dataset.audio).toBe(
      "https://upload.wikimedia.org/wikipedia/commons/a/ab/Pi.ogg",
    );
  });

  it("are dropped for clips from anywhere else", () => {
    expect(widget("https://example.org/Pi.ogg")).toBeNull();
    expect(widget("https://upload.wikimedia.org.example.org/Pi.ogg")).toBeNull();
    expect(widget("javascript:alert(1)")).toBeNull();
    expect(widget("http://upload.wikimedia.org/Pi.ogg")).toBeNull();
  });
});

describe("playing a pronunciation", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("refuses a clip from anywhere but Wikimedia, however the button got it", async () => {
    const { playPronunciation, stopPronunciation } = await import("$lib/pronunciation");
    const played: string[] = [];
    vi.stubGlobal(
      "Audio",
      class {
        constructor(src: string) {
          played.push(src);
        }
        addEventListener() {}
        pause() {}
        play() {
          return Promise.resolve();
        }
      },
    );
    for (const src of ["https://example.org/Pi.ogg", "javascript:alert(1)", "https://upload.wikimedia.org/Pi.ogg"]) {
      const button = document.createElement("button");
      button.dataset.audio = src;
      playPronunciation(button);
      stopPronunciation();
    }
    expect(played).toEqual(["https://upload.wikimedia.org/Pi.ogg"]);
  });
});
