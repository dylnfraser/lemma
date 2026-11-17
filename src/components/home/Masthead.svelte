<script lang="ts">
    import { onMount } from "svelte";
    import { dateLine } from "./today";

    // The folio over the nameplate, as on a newspaper: the date on the left and the edition (the day of the year) on the
    // right. The page is prerendered, so the date is the reader's, filled in once it's running; the line keeps its
    // height until then so nothing shifts.
    let line = $state<ReturnType<typeof dateLine> | null>(null);
    let iso = $state("");

    onMount(() => {
        const now = new Date();
        line = dateLine(now);
        iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    });
</script>

<p class="folio">
    <span class="date">{#if line}<time datetime={iso}>{line.date}</time>{/if}</span>
    <span class="edition">{line?.edition ?? ""}</span>
</p>

<style>
    .folio {
        display: grid;
        grid-template-columns: 1fr auto;
        align-items: baseline;
        gap: var(--space-4);
        width: 100%;
        height: 1lh;
        box-sizing: content-box;
        margin: 0;
        padding-block: var(--space-2);
        border-bottom: 1px solid var(--rule);
        font-size: var(--text-xs);
        font-variant-numeric: lining-nums tabular-nums;
        line-height: 1.4;
        color: var(--muted);

        > * {
            animation: fade-in var(--home-dur, var(--dur-slow)) var(--home-ease, var(--ease-out)) backwards;
        }
    }

    .date {
        text-align: left;
    }

    .edition {
        text-align: right;
    }
</style>
