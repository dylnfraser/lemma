<!--
    @component
    A section eyebrow (FEATURED ARTICLE, MOST READ, SCIENTIFIC CLASSIFICATION): small caps of the sans, muted, instead
    of tracked-out uppercase. Write the text in normal case ("Most read"); small caps do the rest, and screen readers
    read it as written. The styles are the global `.eyebrow` class (app.css), so CSS-only places can use the class.

        <Label>Featured article</Label>
        <Label as="h2" id="mostread-heading">Most read</Label>

    `as` picks the element (span by default; a heading when the label names a section). Other attributes pass through.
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
    /* headings keep their place in the outline but not their heading look */
    :is(h2, h3, h4).eyebrow {
        margin: 0;
    }
</style>
