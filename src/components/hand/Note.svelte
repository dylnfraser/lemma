<!--
    @component
    A short handwritten note with an optional Mark. Hidden from screen readers unless `announce` is set.
-->
<script lang="ts">
    import type { HTMLAttributes } from "svelte/elements";
    import { seededBetween } from "$lib/seeded";
    import Mark, { type MarkName } from "./Mark.svelte";

    type Props = Omit<HTMLAttributes<HTMLElement>, "class" | "children"> & {
        text: string;
        mark?: MarkName;
        markPosition?: "before" | "after" | "below";
        markFlip?: "x" | "y" | "xy";
        id?: string;
        tilt?: number;
        as?: "span" | "p" | "div";
        announce?: boolean;
        class?: string;
    };

    let {
        text,
        mark,
        markPosition = "after",
        markFlip,
        id,
        tilt,
        as = "span",
        announce = false,
        class: className = "",
        ...rest
    }: Props = $props();

    const angle = $derived(tilt ?? Math.round(seededBetween(text, -1.5, 1.5) * 10) / 10);
</script>

<svelte:element
    this={as}
    class={["hand-note", `mark-${markPosition}`, className]}
    style:--tilt="{angle}deg"
    aria-hidden={announce ? undefined : "true"}
    {...rest}
>
    {#if mark && markPosition === "before"}<Mark name={mark} flip={markFlip} {id} delay={0} />{/if}
    <span class="words">{text}</span>
    {#if mark && markPosition !== "before"}<Mark name={mark} flip={markFlip} {id} delay={150} />{/if}
</svelte:element>

<style>
    .hand-note {
        display: inline-flex;
        align-items: center;
        gap: 0.3em;
        font-family: var(--hand-font);
        /* Caveat runs small, so step it up to match the surrounding text */
        font-size: var(--text-lg);
        font-weight: var(--weight-regular);
        font-style: normal;
        font-variant-numeric: normal;
        line-height: 1.1;
        letter-spacing: 0.01em;
        color: var(--pencil);
        rotate: var(--tilt);
        transform-origin: left center;
        /* keep notes out of selections and copied quotes */
        -webkit-user-select: none;
        user-select: none;
    }

    :is(p, div).hand-note {
        display: flex;
        margin: 0;
    }

    .mark-below {
        flex-direction: column;
        align-items: stretch;
        gap: 0;
    }

    .words {
        white-space: nowrap;
    }
</style>
