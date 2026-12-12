<script lang="ts">
    import { onMount } from "svelte";
    import { dateLine } from "./today";

    // the page is prerendered, so the date is filled in on mount; the line keeps its height meanwhile
    let line = $state<ReturnType<typeof dateLine> | null>(null);
    let iso = $state("");

    onMount(() => {
        const now = new Date();
        line = dateLine(now);
        iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    });
</script>

<p class="folio">
    {#if line}<time datetime={iso}>{line.date}</time><span class="dot" aria-hidden="true">·</span><span>
            {line.edition}
        </span>{/if}
</p>

<style>
    /* a quiet line above the wordmark, not a strip across the page */
    .folio {
        display: flex;
        justify-content: center;
        gap: var(--space-2);
        height: 1lh;
        margin: 0;
        font-size: var(--text-xs);
        font-variant-numeric: lining-nums tabular-nums;
        letter-spacing: 0.02em;
        line-height: 1.4;
        color: var(--faint);
        animation: fade-in var(--home-dur, var(--dur-slow)) var(--home-ease, var(--ease-out)) backwards;
    }
</style>
