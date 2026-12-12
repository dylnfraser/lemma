import { describe, expect, it } from "vitest";
import { isAnimatedImage, mediaShape, placeholderSrc } from "./wikimedia";

const base = "https://upload.wikimedia.org/wikipedia/commons";

describe("placeholderSrc", () => {
  it("asks for a 20px copy of a thumbnail", () => {
    expect(placeholderSrc(`${base}/thumb/a/ab/Octopus.jpg/960px-Octopus.jpg`)).toBe(
      `${base}/thumb/a/ab/Octopus.jpg/20px-Octopus.jpg`,
    );
    expect(placeholderSrc(`//upload.wikimedia.org/wikipedia/commons/thumb/a/ab/D.svg/250px-D.svg.png`)).toBe(
      `${base}/thumb/a/ab/D.svg/20px-D.svg.png`,
    );
  });

  it("builds a thumbnail path for an original", () => {
    expect(placeholderSrc(`${base}/a/ab/Octopus.jpg`)).toBe(`${base}/thumb/a/ab/Octopus.jpg/20px-Octopus.jpg`);
    expect(placeholderSrc(`${base}/a/ab/Diagram.svg`)).toBe(`${base}/thumb/a/ab/Diagram.svg/20px-Diagram.svg.png`);
  });

  it("has nothing for pictures that aren't uploads", () => {
    expect(placeholderSrc("https://wikimedia.org/api/rest_v1/media/math/render/svg/abc")).toBeNull();
    expect(placeholderSrc("https://maps.wikimedia.org/img/osm-intl,13,1,2,300x200.png")).toBeNull();
    expect(placeholderSrc("")).toBeNull();
    expect(placeholderSrc("not a url")).toBeNull();
  });
});

describe("mediaShape", () => {
  it("keeps portrait and ordinary pictures in the column", () => {
    expect(mediaShape(600, 800)).toBe("column");
    expect(mediaShape(1500, 1000)).toBe("column");
    expect(mediaShape(undefined, 100)).toBe("column");
  });

  it("lets wide pictures and panoramas out", () => {
    expect(mediaShape(1920, 1080)).toBe("wide");
    expect(mediaShape(3000, 800)).toBe("panorama");
  });
});

describe("isAnimatedImage", () => {
  it("spots GIFs", () => {
    expect(isAnimatedImage(`${base}/thumb/a/ab/Walk.gif/300px-Walk.gif`)).toBe(true);
    expect(isAnimatedImage(`${base}/a/ab/Photo.jpg`)).toBe(false);
  });
});
