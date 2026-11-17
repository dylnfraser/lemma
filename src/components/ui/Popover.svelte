<!--
    @component
    The shell every floating panel shares (link previews, footnotes, reader settings, quote sharing, languages, cite):
    the same padding, --radius-lg corners, card colour, hairline and --shadow-popover, and the same entrance: it grows
    out of the control that opened it (pop() from src/lib/motion.ts; instant with reduced motion).

        {#if open}
            <Popover class="panel" origin="top right" label="Reader settings" bind:element={panel}>…</Popover>
        {/if}

    Props:
      - origin: where the trigger is, as a transform-origin ("top right" for a panel hanging from a button at its right
        edge; "bottom center" for one above its trigger). Default top centre. Can also be set from CSS as
        --pop-origin, e.g. when it changes with the layout.
      - label: aria-label for the dialog
      - role: "dialog" by default; "tooltip" or "region" for previews
      - element (bindable): the root element, for focus and outside-click checks
      - class, style and other attributes: passed through. Positioning (fixed/absolute, top, left) is the caller's;
        this sets none.
    Mount it inside an {#if}: it animates in and out with the block.
-->
<script lang="ts">
    import type { Snippet } from "svelte";
    import type { HTMLAttributes } from "svelte/elements";
    import { pop } from "$lib/motion";

    type Props = Omit<HTMLAttributes<HTMLDivElement>, "class" | "children"> & {
        origin?: string;
        label?: string;
        class?: string;
        element?: HTMLElement;
        children: Snippet;
    };

    let { origin, label, role = "dialog", class: className = "", element = $bindable(), children, ...rest }: Props = $props();
</script>

<div bind:this={element} class={["popover", className]} {role} aria-label={label} style:--pop-origin={origin} {...rest} transition:pop|global>
    {@render children()}
</div>

<style>
    .popover {
        box-sizing: border-box;
        padding: var(--space-4);
        border: 1px solid var(--rule);
        border-radius: var(--radius-lg);
        background: var(--bg-color);
        box-shadow: var(--shadow-popover);
        color: var(--text-color);
        /* pop() scales from here: the trigger */
        transform-origin: var(--pop-origin, top center);
    }
</style>
