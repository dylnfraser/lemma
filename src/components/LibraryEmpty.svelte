<script lang="ts">
    import { pick } from "$lib/voice";
    import RandomButton from "./RandomButton.svelte";

    // The library's empty states: a small pencil drawing, one plain sentence, and what to do.
    let { kind }: { kind: "saved" | "history" | "notes" } = $props();

    const historyLine = pick(["A blank page. Start anywhere.", "Nothing read yet. Start anywhere.", "A blank page. Anywhere is a fine place to start."]);
</script>

<div class="empty">
    <svg class="scene" viewBox="0 0 220 130" fill="none" aria-hidden="true">
        {#if kind === "saved"}
            <!-- an empty bookshelf: one book left, leaning against the end -->
            <g class="ink">
                <path d="M22 104.6c40-.8 120-.4 176 .3" />
                <path d="M24 111.4c36-.5 110-.3 172 .4" />
                <path d="M22 104.6l2 6.8M198 104.9l-2 6.9" />
                <path d="M196.6 104.6c.4-22 .2-60-.3-84.2" />
                <path d="M188.4 104.8c.3-21 .6-58 .2-84.1" />
                <path d="M188.6 20.6c2.7-.4 5.3-.4 8 0" />
            </g>
            <g class="book" transform="rotate(-17 186 104)">
                <rect x="166.5" y="40" width="19" height="64.5" rx="2" />
                <path class="ink" d="M170 52.5c4-.3 8.4-.2 12.4.2M170 92c4-.2 8.4-.3 12.4 0" />
            </g>
            <path class="ink faint" d="M40 98.6c10-.2 26-.3 38 .2M96 99c6 0 12-.1 18 .3" />
        {:else if kind === "history"}
            <!-- a blank sheet, a corner turned down -->
            <g class="ink">
                <path d="M68 16.4c26-.6 52-.4 72 .2l13 13.2c.5 28 .2 62-.4 88.6-28 .6-58 .4-84.6-.2-.5-34-.3-70 0-101.8z" />
                <path d="M140 16.6c.3 4.8.1 9.4.6 13.4 4.2-.4 8.4-.3 12.4-.2" />
            </g>
            <path class="ink faint" d="M82 46c18-.3 36-.2 54 .3" />
        {:else}
            <!-- a sheet with one line marked, and a pencil resting on it -->
            <g class="ink">
                <path d="M62 18.2c30-.5 64-.3 94 .3.6 33 .4 66-.3 98.4-31 .5-63 .3-93.5-.3-.6-33-.5-66-.2-98.4z" />
                <path class="faint" d="M76 42c22-.3 44-.2 66 .2M76 56c20-.2 42-.1 62 .3M76 84c22-.2 44-.2 64 .1M76 98c16-.1 30 0 44 .2" />
            </g>
            <path class="highlight" d="M73 64.4c24-1.2 48-.8 70-1.4.6 3.2.4 6.6.8 9.6-24 .8-48 .4-70.6 1-.5-3-.3-6-.2-9.2z" />
            <path class="ink faint" d="M76 69c20-.2 42-.1 62 .3" />
            <g class="ink" transform="rotate(-32 170 100)">
                <path d="M150 96.4h44.6l8 4-8 4H150z" />
                <path d="M194.6 96.4v8" />
            </g>
        {/if}
    </svg>

    {#if kind === "saved"}
        <p>Nothing saved yet. Press <kbd>S</kbd> on any article to keep it.</p>
    {:else if kind === "history"}
        <p>{historyLine}</p>
        <div class="action"><RandomButton variant="pill" label="Random article" /></div>
    {:else}
        <p>No notes yet. Select a passage in any article to highlight it or write beside it.</p>
    {/if}
</div>

<style>
    .empty {
        display: grid;
        justify-items: center;
        padding: var(--space-7) var(--space-4) var(--space-8);
        text-align: center;
        animation: enter var(--dur-enter) var(--ease-out) backwards;
    }

    .scene {
        width: min(14rem, 70%);
        height: auto;
        overflow: visible;
    }

    /* drawn in the pencil, like the rest of the hand-drawn layer; the one fill is the book's spine */
    .ink,
    .ink path {
        stroke: var(--pencil);
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
        fill: none;
    }

    .faint {
        opacity: 0.55;
    }

    .book rect {
        fill: color-mix(in oklch, var(--secondary) 55%, var(--bg-color));
        stroke: var(--pencil);
        stroke-width: 2;
    }

    .highlight {
        fill: var(--highlighter);
        opacity: 0.8;
    }

    p {
        max-width: 34ch;
        margin: 0;
        text-wrap: pretty;
        color: var(--muted);
    }

    kbd {
        font-size: var(--em-sm);
    }

    .action {
        margin-top: var(--space-4);
    }
</style>
