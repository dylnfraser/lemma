<script lang="ts" module>
    /**
     * The hand-drawn marks, all in one pencil: the same stroke weight (--pen-width, kept constant however a mark is
     * stretched) and the same slightly unsteady line. Coordinates are drawn by hand, not generated, so each mark has
     * its own small wobbles; keep new ones in that spirit (no perfect curves, ends that overshoot a little).
     */
    export type MarkName = "swash" | "bracket" | "asterisk" | "dogear" | "arrow" | "tick" | "circle" | "strike" | "corner" | "highlight";

    type Shape = {
        viewBox: string;
        /** stretch to whatever box the mark is given (underlines, rings, brackets), or keep its shape (icons) */
        stretch: boolean;
        paths: string[];
        /** filled shapes (the highlighter) wipe in rather than being drawn as strokes */
        fill?: boolean;
    };

    const SHAPES: Record<MarkName, Shape> = {
        // an underline that drifts up a little and flicks at the end
        swash: { viewBox: "0 0 100 12", stretch: true, paths: ["M2 8.6C18 6.2 38 9.6 58 7.6S86 5.3 97 4.3q1.6-.3.3 1.7"] },
        // a pencil line through words, not quite level
        strike: { viewBox: "0 0 100 10", stretch: true, paths: ["M1 6.3C20 5.2 45 6.5 70 5S92 4.6 99.2 3.7"] },
        // a margin bracket: the ends turn in toward the text
        bracket: { viewBox: "0 0 12 100", stretch: true, paths: ["M10.2 1.8C5.6 2.2 4.6 4.3 4.7 10.5L4.2 89.8C4.3 96 5.7 97.7 10.6 98.3"] },
        // three strokes, not quite meeting at one centre
        asterisk: { viewBox: "0 0 24 24", stretch: false, paths: ["M12.4 3.4 11.6 20.5", "M4.3 8.3 19.7 15.3", "M19.3 7.5 4.8 16.4"] },
        // a tick: a short dip, then a long confident stroke
        tick: { viewBox: "0 0 24 24", stretch: false, paths: ["M3.4 13.3C5.6 14.7 7.6 16.9 9.4 19.7 12.4 12.8 16.5 7.4 21.3 3.7"] },
        // a loose ring that overshoots where it started, as when circling something quickly
        circle: {
            viewBox: "0 0 100 40",
            stretch: true,
            paths: ["M58 4.4C30 2.7 4 8 3.5 20.2 3 32.2 30 37.6 55 36.6 82 35.6 97.6 29 96.6 18.4 95.6 8.4 72 3 39 5.8"],
        },
        // a curved arrow, rising left to right; flip it for other directions
        arrow: { viewBox: "0 0 48 32", stretch: false, paths: ["M3 28.4C10 14.6 23.6 7.8 41.8 7.1", "M35.6 2.6 42.4 7.1 36.6 12.7"] },
        // a folded-down page corner, top right
        dogear: { viewBox: "0 0 24 24", stretch: false, paths: ["M13.6 2.6 21.6 10.2", "M13.6 2.6C14 6 13.8 8.6 14.3 10.4 16.8 10 19 10.3 21.6 10.2"] },
        // a corner mark, top left (flip for the others), like crop marks pencilled on a print
        corner: { viewBox: "0 0 24 24", stretch: false, paths: ["M3.2 18.3C3 11 3.5 6.6 4.2 4.7 6 3.3 11 3 18.4 3.3"] },
        // a marker stroke: two uneven passes, darker where they overlap
        highlight: {
            viewBox: "0 0 100 20",
            stretch: true,
            fill: true,
            paths: [
                "M2 6.2C20 3.6 60 4.6 97 3.1 98.6 7 98 12 98.6 16.1 70 17.6 30 15.6 3 17.6 1.6 13 2.6 9 2 6.2Z",
                "M5 4.2C35 3 65 5.6 94.2 4.6 95 8 94.6 11 95.6 14.2 65 15.1 35 13.6 4.6 15.1 4 11 5.6 8 5 4.2Z",
            ],
        },
    };

    const STORAGE_PREFIX = "lemma:drawn:";
</script>

<!--
    @component
    A hand-drawn mark, pencilled in the margin or over text. It draws itself in once, the first time it scrolls into
    view (once per session when given an `id`; at once, already drawn, with reduced motion), and disappears with the
    rest of the hand-drawn layer when the reader turns margin notes off (.hand-mark, app.css).

        <Mark name="swash" />                                  under a word (position it yourself)
        <Mark name="tick" id="finished:{title}" label="Finished" />
        <Mark name="arrow" flip="x" style="width: 3em" />

    Props:
      - name: swash, strike, bracket, asterisk, tick, circle, arrow, dogear, corner, highlight
      - id?: remembered in sessionStorage, so the mark only draws itself in the first time this session
      - draw?: false to show it already drawn (default true)
      - delay?: ms to wait after coming into view (e.g. after a note's text)
      - flip?: "x" | "y" | "xy", to point arrows and corners the other ways
      - label?: an accessible name, when the mark means something (a tick for "finished"); otherwise it's hidden from
        assistive tech, as decoration
      - class, style and other attributes: passed to the <svg>. Size it with width/height (each mark has a default in
        ems); stretchy marks (swash, strike, bracket, circle, highlight) fill whatever box they're given and keep an
        even line.
    Colours: strokes in --pencil, the highlighter in --highlighter. --pen-width sets the line (default 1.5px).
-->
<script lang="ts">
    import { onMount } from "svelte";
    import type { SVGAttributes } from "svelte/elements";
    import { prefersReducedMotion } from "svelte/motion";

    type Props = Omit<SVGAttributes<SVGSVGElement>, "class"> & {
        name: MarkName;
        id?: string;
        draw?: boolean;
        delay?: number;
        flip?: "x" | "y" | "xy";
        label?: string;
        class?: string;
    };

    let { name, id, draw = true, delay = 0, flip, label, class: className = "", ...rest }: Props = $props();

    const shape = $derived(SHAPES[name]);
    let svg = $state<SVGSVGElement>();
    // waiting: hidden until it comes into view; drawing: playing the draw-in
    let phase = $state<"done" | "waiting" | "drawing">("done");

    function alreadyDrawn(): boolean {
        if (!id) return false;
        try {
            return sessionStorage.getItem(STORAGE_PREFIX + id) !== null;
        } catch {
            return false;
        }
    }

    function remember() {
        if (!id) return;
        try {
            sessionStorage.setItem(STORAGE_PREFIX + id, "1");
        } catch {
            // storage blocked: it just draws again next time
        }
    }

    // Rendered already drawn (on the server, and without JS), so no mark is ever missing; hidden only once we know it
    // will be drawn in. Mounted in the browser, that's decided before the first paint; on a prerendered page (home,
    // About) it can show for a frame before hydration hides it to draw it: give those marks a `draw={false}` or place
    // them below the fold.
    onMount(() => {
        if (!draw || prefersReducedMotion.current || alreadyDrawn() || !svg || typeof IntersectionObserver === "undefined") return;
        phase = "waiting";
        const observer = new IntersectionObserver(
            (entries) => {
                if (!entries.some((entry) => entry.isIntersecting)) return;
                observer.disconnect();
                phase = "drawing";
                remember();
            },
            // a little way in, so the reader sees it happen rather than it finishing just off screen
            { rootMargin: "0px 0px -10% 0px" },
        );
        observer.observe(svg);
        return () => observer.disconnect();
    });
</script>

<svg
    bind:this={svg}
    class={["hand-mark", `mark-${name}`, phase, flip && `flip-${flip}`, className]}
    viewBox={shape.viewBox}
    preserveAspectRatio={shape.stretch ? "none" : "xMidYMid meet"}
    fill="none"
    role={label ? "img" : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : "true"}
    focusable="false"
    style:--draw-delay="{delay}ms"
    {...rest}
>
    {#each shape.paths as d, i}
        <path {d} pathLength="1" class:fill={shape.fill} style:--i={i} />
    {/each}
</svg>

<style>
    .hand-mark {
        display: inline-block;
        flex: none;
        overflow: visible;
        vertical-align: middle;
        pointer-events: none;
        color: var(--pencil);

        path {
            stroke: currentColor;
            stroke-width: var(--pen-width, 1.5px);
            stroke-linecap: round;
            stroke-linejoin: round;
            /* the line stays the same weight however far a stretchy mark is pulled */
            vector-effect: non-scaling-stroke;
        }

        path.fill {
            stroke: none;
            fill: var(--highlighter);
            /* two passes of a marker: each translucent, so the overlap is darker */
            opacity: 0.75;
        }
    }

    /* each mark's natural size, in the text's ems; override with width/height */
    .mark-swash,
    .mark-strike {
        width: 100%;
        height: 0.5em;
    }

    .mark-highlight {
        width: 100%;
        height: 1.3em;
    }

    .mark-bracket {
        width: 0.6em;
        height: 100%;
    }

    .mark-circle {
        width: 100%;
        height: 100%;
    }

    .mark-asterisk,
    .mark-tick,
    .mark-corner {
        width: 1em;
        height: 1em;
    }

    .mark-dogear {
        width: 1.5em;
        height: 1.5em;
    }

    .mark-arrow {
        width: 2.5em;
        height: 1.7em;
    }

    .flip-x {
        scale: -1 1;
    }

    .flip-y {
        scale: 1 -1;
    }

    .flip-xy {
        scale: -1 -1;
    }

    /* ---------- drawing in: each stroke after the one before, like a hand going back for the next ---------- */

    .waiting path:not(.fill),
    .drawing path:not(.fill) {
        stroke-dasharray: 1;
        stroke-dashoffset: 1;
    }

    .drawing path:not(.fill) {
        animation: hand-draw var(--draw-duration, 520ms) cubic-bezier(0.45, 0.05, 0.3, 1) forwards;
        animation-delay: calc(var(--draw-delay) + var(--i) * 180ms);
    }

    .waiting path.fill {
        clip-path: inset(0 100% 0 0);
    }

    .drawing path.fill {
        clip-path: inset(0 100% 0 0);
        animation: hand-wipe 420ms var(--ease-out) forwards;
        animation-delay: calc(var(--draw-delay) + var(--i) * 120ms);
    }

    @keyframes hand-draw {
        to {
            stroke-dashoffset: 0;
        }
    }

    @keyframes hand-wipe {
        to {
            clip-path: inset(0 0 0 0);
        }
    }

    /* belt and braces: the JS already skips drawing with reduced motion */
    @media (prefers-reduced-motion: reduce) {
        .hand-mark path {
            animation: none !important;
            stroke-dashoffset: 0 !important;
            clip-path: none !important;
        }
    }
</style>
