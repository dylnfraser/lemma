<!--
    @component
    Shared floating panel shell. Mount inside an {#if}; positioning is up to the caller. `origin` (or --pop-origin)
    should point at the trigger.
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

    let {
        origin,
        label,
        role = "dialog",
        class: className = "",
        element = $bindable(),
        children,
        ...rest
    }: Props = $props();
</script>

<div
    bind:this={element}
    class={["popover", className]}
    {role}
    aria-label={label}
    style:--pop-origin={origin}
    {...rest}
    transition:pop|global
>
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
        /* pop() scales from here */
        transform-origin: var(--pop-origin, top center);
    }
</style>
