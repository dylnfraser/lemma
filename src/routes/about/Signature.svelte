<script lang="ts">
    import { onMount } from "svelte";
    import { prefersReducedMotion } from "svelte/motion";

    // A signature in one pencil stroke, written out the first time it scrolls into view. Rendered already written (on
    // the server, without JS, with reduced motion), and only hidden once we know it will be drawn.
    // A stand-in: swap the path for a trace of the real one.
    const PATH =
        "M10 52C14 44 26 34 34 22C38 14 36 8 31 10C25 13 24 26 24 38C24 50 22 58 15 59C9 60 9 54 15 54C24 54 30 60 38 58" +
        "C44 56 50 50 51 46C52 42 48 41 45 44C41 48 42 57 50 57" +
        "C54 56 57 50 58 45C58 50 58 54 58 58C60 50 62 44 65 44C68 44 68 52 68 58C70 50 72 44 75 44C78 44 78 52 78 57" +
        "C81 57 84 52 86 45C86 50 86 54 86 58C88 50 90 44 93 44C96 44 96 52 96 58C98 50 100 44 103 44C106 44 106 52 106 57" +
        "C109 58 114 50 122 46C117 42 111 46 111 52C111 57 116 59 119 55C121 52 122 48 123 44C122 50 121 56 125 58" +
        "C135 61 160 54 196 44";

    let { name = "Lemma" }: { name?: string } = $props();

    let svg = $state<SVGSVGElement>();
    let phase = $state<"done" | "waiting" | "drawing">("done");

    onMount(() => {
        if (prefersReducedMotion.current || !svg || typeof IntersectionObserver === "undefined") return;
        // already on screen at load: leave it written rather than blanking it for a frame
        const box = svg.getBoundingClientRect();
        if (box.top < innerHeight) return;
        phase = "waiting";
        const observer = new IntersectionObserver(
            (entries) => {
                if (!entries.some((entry) => entry.isIntersecting)) return;
                observer.disconnect();
                phase = "drawing";
            },
            { rootMargin: "0px 0px -15% 0px" },
        );
        observer.observe(svg);
        return () => observer.disconnect();
    });
</script>

<svg bind:this={svg} class={["signature", phase]} viewBox="0 0 200 66" fill="none" role="img" aria-label="Signed, {name}">
    <path d={PATH} pathLength="1" />
</svg>

<style>
    .signature {
        display: block;
        width: 11rem;
        height: auto;
        overflow: visible;
        color: var(--pencil);

        path {
            stroke: currentColor;
            stroke-width: 2;
            stroke-linecap: round;
            stroke-linejoin: round;
        }
    }

    .waiting path {
        stroke-dasharray: 1;
        stroke-dashoffset: 1;
    }

    .drawing path {
        stroke-dasharray: 1;
        animation: write 1.8s cubic-bezier(0.45, 0.05, 0.4, 1) forwards;
    }

    @keyframes write {
        from {
            stroke-dashoffset: 1;
        }
        to {
            stroke-dashoffset: 0;
        }
    }
</style>
