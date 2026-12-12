<script lang="ts" module>
    export type MarkName =
        "swash" | "bracket" | "asterisk" | "dogear" | "arrow" | "tick" | "circle" | "strike" | "corner" | "highlight";

    type Shape = {
        viewBox: string;
        /** fill the given box rather than keep the aspect ratio */
        stretch: boolean;
        paths: string[];
        /** wiped in rather than stroked */
        fill?: boolean;
    };

    const SHAPES: Record<MarkName, Shape> = {
        swash: {
            viewBox: "0 0 100 12",
            stretch: true,
            paths: ["M2 8.6C18 6.2 38 9.6 58 7.6S86 5.3 97 4.3q1.6-.3.3 1.7"],
        },
        strike: { viewBox: "0 0 100 10", stretch: true, paths: ["M1 6.3C20 5.2 45 6.5 70 5S92 4.6 99.2 3.7"] },
        bracket: {
            viewBox: "0 0 12 100",
            stretch: true,
            paths: ["M10.2 1.8C5.6 2.2 4.6 4.3 4.7 10.5L4.2 89.8C4.3 96 5.7 97.7 10.6 98.3"],
        },
        asterisk: {
            viewBox: "0 0 24 24",
            stretch: false,
            paths: ["M12.4 3.4 11.6 20.5", "M4.3 8.3 19.7 15.3", "M19.3 7.5 4.8 16.4"],
        },
        tick: {
            viewBox: "0 0 24 24",
            stretch: false,
            paths: ["M3.4 13.3C5.6 14.7 7.6 16.9 9.4 19.7 12.4 12.8 16.5 7.4 21.3 3.7"],
        },
        circle: {
            viewBox: "0 0 100 40",
            stretch: true,
            paths: [
                "M58 4.4C30 2.7 4 8 3.5 20.2 3 32.2 30 37.6 55 36.6 82 35.6 97.6 29 96.6 18.4 95.6 8.4 72 3 39 5.8",
            ],
        },
        // points right; use `flip` for other directions
        arrow: {
            viewBox: "0 0 48 32",
            stretch: false,
            paths: ["M3 28.4C10 14.6 23.6 7.8 41.8 7.1", "M35.6 2.6 42.4 7.1 36.6 12.7"],
        },
        dogear: {
            viewBox: "0 0 24 24",
            stretch: false,
            paths: ["M13.6 2.6 21.6 10.2", "M13.6 2.6C14 6 13.8 8.6 14.3 10.4 16.8 10 19 10.3 21.6 10.2"],
        },
        // top left; use `flip` for the others
        corner: { viewBox: "0 0 24 24", stretch: false, paths: ["M3.2 18.3C3 11 3.5 6.6 4.2 4.7 6 3.3 11 3 18.4 3.3"] },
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
    A hand-drawn mark that draws itself in the first time it scrolls into view. `id` limits that to once per session.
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
            // storage blocked
        }
    }

    // SSR renders the mark already drawn. On prerendered pages it can flash for a frame before hydration hides it,
    // so use `draw={false}` there or keep it below the fold.
    onMount(() => {
        if (
            !draw ||
            prefersReducedMotion.current ||
            alreadyDrawn() ||
            !svg ||
            typeof IntersectionObserver === "undefined"
        )
            return;
        phase = "waiting";
        const observer = new IntersectionObserver(
            (entries) => {
                if (!entries.some((entry) => entry.isIntersecting)) return;
                observer.disconnect();
                phase = "drawing";
                remember();
            },
            // start a little inside the viewport so the animation is actually seen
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
            vector-effect: non-scaling-stroke;
        }

        path.fill {
            stroke: none;
            fill: var(--highlighter);
            opacity: 0.75;
        }
    }

    /* default sizes; override with width/height */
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

    /* ---------- draw-in ---------- */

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

    /* the JS already skips drawing with reduced motion */
    @media (prefers-reduced-motion: reduce) {
        .hand-mark path {
            animation: none !important;
            stroke-dashoffset: 0 !important;
            clip-path: none !important;
        }
    }
</style>
