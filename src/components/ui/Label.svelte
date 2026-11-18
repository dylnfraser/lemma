<!--
    @component
    Small-caps section label (the global `.eyebrow` class). Write the text in normal case.
-->
<script lang="ts">
    import type { Snippet } from "svelte";
    import type { HTMLAttributes } from "svelte/elements";

    type Props = Omit<HTMLAttributes<HTMLElement>, "class" | "children"> & {
        as?: "span" | "p" | "div" | "h2" | "h3" | "h4" | "dt" | "legend";
        class?: string;
        children: Snippet;
    };

    let { as = "span", class: className = "", children, ...rest }: Props = $props();
</script>

<svelte:element this={as} class={["eyebrow", className]} {...rest}>{@render children()}</svelte:element>

<style>
    /* reset heading styles; the element still counts in the document outline */
    :is(h2, h3, h4).eyebrow {
        margin: 0;
    }
</style>
