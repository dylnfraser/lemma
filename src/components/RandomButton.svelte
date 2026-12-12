<script lang="ts">
    import { goto } from "$app/navigation";
    import { prefersReducedMotion } from "svelte/motion";
    import { fetchRandomTitle } from "$lib/api/feed";
    import { getArticlePath } from "$lib/article/articleUtils";
    import Button from "./ui/Button.svelte";

    interface Props {
        /** "text": a plain text link; "pill": a bordered pill for page content. */
        variant?: "text" | "pill";
        label?: string;
    }

    let { variant = "text", label = "Random article" }: Props = $props();

    let busy = $state(false);
    let failed = $state(false);
    let failTimer: ReturnType<typeof setTimeout>;

    const PIPS: Record<number, [number, number][]> = {
        1: [[12, 12]],
        2: [
            [8, 8],
            [16, 16],
        ],
        3: [
            [7.5, 7.5],
            [12, 12],
            [16.5, 16.5],
        ],
        4: [
            [8, 8],
            [16, 8],
            [8, 16],
            [16, 16],
        ],
        5: [
            [7.5, 7.5],
            [16.5, 7.5],
            [12, 12],
            [7.5, 16.5],
            [16.5, 16.5],
        ],
        6: [
            [8, 7],
            [16, 7],
            [8, 12],
            [16, 12],
            [8, 17],
            [16, 17],
        ],
    };
    let face = $state(5);
    let rolling = $state(false);
    let landTimer: ReturnType<typeof setTimeout>;

    // keep in step with the 820ms in the CSS; the face swaps halfway
    const ROLL_MS = 820;

    function roll() {
        const next = 1 + Math.floor(Math.random() * 5);
        const landed = next >= face ? next + 1 : next; // any face but this one
        if (prefersReducedMotion.current) {
            face = landed;
            return;
        }
        if (rolling) return;
        rolling = true;
        clearTimeout(landTimer);
        landTimer = setTimeout(() => (face = landed), ROLL_MS / 2);
    }

    // mouse only, so a tap doesn't roll twice
    function rollOnHover(event: PointerEvent) {
        if (event.pointerType === "mouse") roll();
    }

    async function openRandom() {
        roll();
        if (busy) return;
        busy = true;
        failed = false;
        clearTimeout(failTimer);

        try {
            await goto(getArticlePath(await fetchRandomTitle()));
        } catch {
            failed = true;
            failTimer = setTimeout(() => (failed = false), 2500);
        } finally {
            busy = false;
        }
    }
</script>

<Button
    variant={variant === "pill" ? "outlined" : "quiet"}
    size="sm"
    class="random {variant}{busy ? ' busy' : ''}"
    aria-busy={busy}
    title="Open a random article"
    onclick={openRandom}
    onpointerenter={rollOnHover}
>
    <svg
        class="die"
        class:rolling
        onanimationend={(event) => event.target === event.currentTarget && (rolling = false)}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
    >
        <rect x="2.5" y="2.5" width="19" height="19" rx="4.5" stroke="currentColor" stroke-width="1.75" />
        <g class="pips">
            {#each PIPS[face] as [cx, cy]}
                <circle {cx} {cy} r="1.7" fill="currentColor" />
            {/each}
        </g>
    </svg>
    <span>{failed ? "Try again" : label}</span>
</Button>
<span class="sr-only" role="status">{failed ? "Couldn't reach Wikipedia for a random article." : ""}</span>

<style>
    :global(.button.random) {
        gap: var(--space-2);
    }

    :global(.button.random.busy) {
        cursor: progress;
    }

    /* doubled class to outrank the button's own variant styles */
    :global(.button.button.random.text) {
        height: auto;
        padding: 0;
        font-size: inherit;
        color: inherit;

        @media (pointer: coarse) {
            padding-block: var(--space-2);
        }

        &:hover {
            color: var(--link-hover);
        }
    }

    .die {
        flex: none;
        width: 1.05em;
        height: 1.05em;
    }

    .rolling {
        animation: roll 820ms cubic-bezier(0.37, 0, 0.25, 1);

        .pips {
            animation: pips-swap 820ms ease-in-out;
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .rolling,
        .rolling .pips {
            animation: none;
        }
    }

    /* the same functions in every step, so the turn interpolates as a turn (mismatched lists fall back to matrix
       interpolation, which takes the short way back from 180°) */
    @keyframes roll {
        from {
            transform: translateY(0) rotate(0deg);
        }

        50% {
            transform: translateY(-1.5px) rotate(180deg);
        }

        to {
            transform: translateY(0) rotate(360deg);
        }
    }

    @keyframes pips-swap {
        0%,
        100% {
            opacity: 1;
        }

        40%,
        60% {
            opacity: 0.15;
        }
    }
</style>
