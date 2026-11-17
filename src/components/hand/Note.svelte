<!--
    @component
    A pencilled note: a few words in the hand (--hand-font, Caveat), in the pencil colour, tilted a little as written
    notes are. The tilt (between -1.5° and 1.5°) comes from the text itself, so a note never jitters between renders
    and is the same on the server and in the browser. Optionally with a hand-drawn mark (an arrow toward what it's
    about, a tick, an asterisk), which draws itself in after the words.

        <Note text="start anywhere" mark="arrow" markPosition="before" markFlip="y" />
        <Note text="you stopped here" mark="swash" markPosition="below" id="resume:{title}" />

    Notes are decoration: they never say anything the page doesn't say elsewhere, so by default they're hidden from
    assistive tech (`announce` to expose one), and they all vanish when the reader turns margin notes off
    (.hand-note, app.css).

    Props:
      - text: the words (short: a few words, lower case reads most like a note)
      - mark?: a Mark name; markPosition?: "before" | "after" (default) | "below"; markFlip?: Mark's flip
      - id?: passed to the mark, so it draws in once per session
      - tilt?: degrees, to override the seeded tilt (0 for a level note)
      - as?: the element ("span" by default; "p" or "div" for a block)
      - announce?: true to let screen readers read it
      - class, style and other attributes: passed to the root. Position it yourself (in a margin, beside a heading).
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

    let { text, mark, markPosition = "after", markFlip, id, tilt, as = "span", announce = false, class: className = "", ...rest }: Props = $props();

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
        /* the hand runs small for its size: a step up keeps it as legible as the text around it */
        font-size: var(--text-lg);
        font-weight: var(--weight-regular);
        font-style: normal;
        font-variant-numeric: normal;
        line-height: 1.1;
        letter-spacing: 0.01em;
        color: var(--pencil);
        rotate: var(--tilt);
        transform-origin: left center;
        /* a note is never part of a selection or a copied quote */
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
