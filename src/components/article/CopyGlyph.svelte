<!--
    @component
    A copy button's icon that turns into a tick when the copy worked (or a cross when it didn't): the icon shrinks
    away as the tick draws itself in, in the same cell, so nothing beside it moves. Instant with reduced motion.
-->
<script lang="ts">
    import Icon, { type IconName } from "../icons/Icon.svelte";

    let { icon, state = "idle", size = "0.9em" }: { icon: IconName; state?: "idle" | "done" | "failed"; size?: string } = $props();
</script>

<span class="glyph" class:done={state === "done"} class:failed={state === "failed"} style:--size={size} aria-hidden="true">
    <span class="icon"><Icon name={icon} {size} /></span>
    <svg class="mark" viewBox="0 0 24 24" fill="none">
        {#if state === "failed"}
            <path d="M6 6 18 18" pathLength="1" />
            <path d="M18 6 6 18" pathLength="1" style:--delay="80ms" />
        {:else}
            <path d="M4.5 12.5 9.5 17.5 19.5 6.5" pathLength="1" />
        {/if}
    </svg>
</span>

<style>
    .glyph {
        display: inline-grid;
        place-items: center;
        width: var(--size);
        height: var(--size);
        vertical-align: -0.125em;

        > * {
            grid-area: 1 / 1;
        }
    }

    .icon {
        display: inline-flex;
        transition:
            opacity var(--dur-fast) var(--ease-out),
            scale var(--dur-fast) var(--ease-out);
    }

    .mark {
        width: 100%;
        height: 100%;
        overflow: visible;

        path {
            stroke: currentColor;
            stroke-width: 2.4;
            stroke-linecap: round;
            stroke-linejoin: round;
            stroke-dasharray: 1;
            stroke-dashoffset: 1;
            /* undrawn at once on the way back, so the icon returns cleanly */
            transition: stroke-dashoffset 0s;
        }
    }

    .done .icon,
    .failed .icon {
        opacity: 0;
        scale: 0.5;
    }

    .done .mark path,
    .failed .mark path {
        stroke-dashoffset: 0;
        transition: stroke-dashoffset var(--dur-fast) var(--ease-out) calc(60ms + var(--delay, 0ms));
    }
</style>
