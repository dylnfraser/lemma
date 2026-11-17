<script lang="ts">
    import { tick } from "svelte";
    import { prefersReducedMotion } from "svelte/motion";
    import type { Infobox } from "$lib/article/types";
    import { openLightboxFromClick, preventMouseFocusOnZoomImages } from "$lib/lightbox.svelte";
    import { enhanceMedia } from "$lib/media/enhanceMedia";
    import "$lib/media/media.css";
    import { handlePronunciationClick } from "$lib/pronunciation";
    import { layout } from "$lib/layout.svelte";
    import { DURATION, EASE_OUT } from "$lib/motion";
    import Icon from "../icons/Icon.svelte";

    // `expanded` is bindable so the article can keep it across back/forward navigation.
    let { infobox, expanded = $bindable(false) }: { infobox: Infobox; expanded?: boolean } = $props();

    // A long infobox starts folded, fading out after its first dozen rows with a "Show all" under it. On narrow
    // screens (inline, above the text) it starts shorter still: the picture and the first few key facts.
    const wide = $derived(layout.infoboxInMargin);
    const PREVIEW_DATA_ROWS = 5;
    const PREVIEW_ROWS_WIDE = 12;
    // not worth folding away just a couple of rows
    const MIN_HIDDEN = 3;

    let previewLength = $derived.by(() => {
        let length = infobox.rows.length;
        if (wide) {
            length = PREVIEW_ROWS_WIDE;
        } else {
            let dataRows = 0;
            const index = infobox.rows.findIndex((row) => row.kind === "data" && ++dataRows === PREVIEW_DATA_ROWS);
            if (index !== -1) length = index + 1;
        }
        return infobox.rows.length - length >= MIN_HIDDEN ? length : infobox.rows.length;
    });

    // Field-guide rows: a taxobox's classification ("Kingdom: Animalia…") set in small caps with dotted leaders.
    let taxonomyRows = $derived.by(() => {
        const indices = new Set<number>();
        let inTaxonomy = false;
        infobox.rows.forEach((row, i) => {
            if (row.kind === "header") inTaxonomy = /classification|taxonomy/i.test(row.html);
            else if (inTaxonomy && row.kind === "data") indices.add(i);
        });
        return indices;
    });
    // While the extra rows fold away they stay rendered, so the box can shrink over them.
    let collapsing = $state(false);
    let showAll = $derived(expanded || collapsing);
    let rows = $derived(showAll ? infobox.rows : infobox.rows.slice(0, previewLength));
    let hiddenCount = $derived(infobox.rows.length - previewLength);

    let rowsElement = $state<HTMLElement>();

    /**
     * Showing or hiding the extra facts animates the list's height as one block, with the extra rows fading in or out
     * together: one smooth change, rather than dozens of rows each animating (and any off screen snapping) at once.
     */
    async function toggleFacts() {
        const list = rowsElement;
        if (!list || prefersReducedMotion.current || collapsing) {
            expanded = !expanded;
            return;
        }

        const timing = { duration: DURATION.slow, easing: EASE_OUT };
        const from = list.offsetHeight;
        list.style.overflow = "clip";
        let extras: Element[];
        let to: number;
        if (!expanded) {
            expanded = true;
            await tick();
            to = list.offsetHeight;
            extras = [...list.children].slice(previewLength);
            for (const row of extras) row.animate([{ opacity: 0 }, { opacity: 1 }], timing);
        } else {
            collapsing = true;
            expanded = false;
            extras = [...list.children].slice(previewLength);
            to = extras[0] ? extras[0].getBoundingClientRect().top - list.getBoundingClientRect().top : from;
            for (const row of extras) row.animate([{ opacity: 1 }, { opacity: 0 }], { ...timing, fill: "forwards" });
        }

        await list.animate([{ height: `${from}px` }, { height: `${to}px` }], timing).finished.catch(() => {});
        collapsing = false;
        list.style.removeProperty("overflow");
    }

</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions (delegates clicks from the image buttons inside; see zoomableImages.ts) -->
<aside
    class="infobox"
    class:inline={!wide}
    aria-label="Quick facts"
    onmousedown={preventMouseFocusOnZoomImages}
    onclick={(event) => handlePronunciationClick(event) || openLightboxFromClick(event, infobox.images)}
    use:enhanceMedia
>
    {#if infobox.title}
        <div class="title">{@html infobox.title}</div>
    {/if}

    <div class="rows" class:clipped={!showAll && hiddenCount > 0} bind:this={rowsElement}>
        {#each rows as row, i (i)}
            <div class="row {row.kind}" class:sub={row.kind === "data" && row.sub} class:taxonomy={taxonomyRows.has(i)}>
                {#if row.kind === "data"}
                    <div class="label">{@html row.label}</div>
                    <div class="value">{@html row.html}</div>
                {:else if row.kind === "succession"}
                    {#each [{ label: "Preceded by", before: true, entries: row.before }, { label: "Succeeded by", before: false, entries: row.after }] as group (group.label)}
                        {#if group.entries.length}
                            <div class="succession-group">
                                <div class="succession-label">
                                    {#if group.before}<Icon name="arrow-left" />{/if}
                                    {group.label}
                                    {#if !group.before}<Icon name="arrow-right" />{/if}
                                </div>
                                <ul>
                                    {#each group.entries as entry}
                                        <li>
                                            <span class="flag">{@html entry.icon}</span>
                                            <span>{@html entry.html}</span>
                                        </li>
                                    {/each}
                                </ul>
                            </div>
                        {/if}
                    {/each}
                {:else}
                    {@html row.html}
                {/if}
            </div>
        {/each}
    </div>

    {#if hiddenCount > 0}
        <button type="button" class="toggle" aria-expanded={expanded} onclick={toggleFacts}>
            {expanded ? "Show fewer" : `Show all ${infobox.rows.length} rows`}
        </button>
    {/if}
</aside>

<style>
    .infobox {
        /* the toggle at the bottom sits this far in from the card's edges */
        --inset: 0.5rem;
        box-sizing: border-box;
        padding: var(--space-4) var(--space-4) var(--inset);
        /* a specimen card: its own paper tone, a single hairline edge and nearly square corners, like a museum label;
           pictures inside sit straight on it, unframed */
        border: 1px solid var(--rule);
        border-radius: var(--radius-sm);
        background: color-mix(in oklch, color-mix(in oklch, var(--bg-color) 70%, var(--page-bg)) 94%, oklch(0.85 0.05 85));
        font-size: var(--text-sm);
        line-height: 1.45;
        font-variant-numeric: lining-nums tabular-nums;
        /* break only words that can't fit at all; never split "languages" mid-word */
        overflow-wrap: break-word;
        hyphens: manual;

        &.inline {
            margin: 0 0 var(--space-7);
        }
    }

    .title {
        margin-bottom: var(--space-3);
        font-family: var(--display-font);
        font-size: var(--text-lg);
        font-weight: var(--weight-display-strong);
        line-height: 1.25;
        text-align: center;
        text-wrap: balance;

        /* native-language names and similar second lines */
        :global(div + div),
        :global(i),
        :global(.nickname) {
            display: block;
            font-family: default-sans;
            font-size: var(--text-sm);
            font-weight: var(--weight-regular);
            color: var(--muted);
        }
    }

    .rows {
        display: grid;

        /* folded: the last rows fade out above "Show all" */
        &.clipped {
            mask-image: linear-gradient(to bottom, black calc(100% - 4.5rem), transparent);
        }
    }

    /* field-guide classification: small-caps labels, a dotted leader running to the value */
    .row.taxonomy {
        padding: 0.12rem 0;
        border-top: none;
        grid-template-columns: auto minmax(0, 1fr);
        gap: 0;

        .label {
            display: flex;
            align-items: baseline;
            font-size: var(--text-sm);
            font-weight: var(--weight-regular);
            font-variant-caps: all-small-caps;
            letter-spacing: 0.04em;

            &::after {
                content: "";
                flex: 1;
                min-width: 1.5rem;
                margin: 0 var(--space-2);
                border-bottom: 1px dotted var(--faint);
                translate: 0 -0.25em;
            }
        }

        .value {
            text-align: right;
        }
    }

    .row {
        padding: var(--space-1) 0;
        border-top: 1px solid color-mix(in oklch, var(--rule) 45%, transparent);
    }

    .row.data {
        display: grid;
        /* wide enough for labels like "Official languages" on one line */
        grid-template-columns: minmax(6.75rem, 38%) minmax(0, 1fr);
        gap: var(--space-3);
        align-items: baseline;
        line-height: 1.4;
    }

    /* Details of the row above ("President" under "Government", the parts of a population breakdown): tucked under
       it as one group, no dividers, a small dot instead of Wikipedia's typed bullet. */
    .row.sub {
        padding: 0.06rem 0;
        border-top: none;

        .label {
            position: relative;
            padding-left: var(--space-3);
            font-weight: var(--weight-strong);

            &::before {
                content: "";
                position: absolute;
                left: 0.2rem;
                top: calc(0.5lh - 1.5px);
                width: 3px;
                height: 3px;
                border-radius: 50%;
                background: currentColor;
                opacity: 0.6;
            }
        }
    }

    /* the group's last sub-row leaves a little air before the next divider */
    .row.sub:has(+ .row:not(.sub)) {
        padding-bottom: var(--space-1);
    }

    /* rows straight after a section heading start the section; the heading already separates it */
    .row.header + .row {
        border-top: none;
    }

    .label {
        font-size: var(--text-xs);
        font-weight: var(--weight-strong);
        letter-spacing: 0.01em;
        line-height: 1.35;
        color: var(--muted);

        /* "and largest city" and similar qualifiers */
        :global(div) {
            font-weight: var(--weight-regular);
        }
    }

    .value {
        color: var(--text-color);
    }

    /* top-level lists in a value sit flush with the column (nested lists keep their indent) */
    .infobox .value > :global(:is(ul, ol)),
    .infobox .value > :global(div > :is(ul, ol)) {
        padding-left: 0;
        list-style: none;
    }

    .infobox .value :global(li + li) {
        margin-top: 0.15rem;
    }

    .row.header {
        margin-top: var(--space-1);
        padding: var(--space-2) 0 0.15rem;

        /* keep a heading's citation or qualifier on its line ("Racial makeup (2022)³") */
        :global(div) {
            display: inline;
        }

        border-top-color: var(--rule);
        font-size: var(--text-sm);
        font-weight: var(--weight-medium);
        font-variant-caps: all-small-caps;
        letter-spacing: 0.06em;
        color: var(--muted);
    }

    .row.full {
        text-align: center;
        color: var(--muted);

        /* centred lines (taxobox "Suborders"): bullets would hang at the card's left edge, far from their items */
        > :global(:is(ul, ol)) {
            padding-left: 0;
            list-style: none;
        }
    }

    /* "Preceded by / Succeeded by": two labelled groups, side by side when the card has room */
    .row.succession {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(8.5rem, 1fr));
        gap: var(--space-3) var(--space-4);
        margin-top: var(--space-1);
        padding-top: var(--space-3);
    }

    .succession-label {
        display: flex;
        align-items: center;
        gap: var(--space-1);
        margin-bottom: var(--space-2);
        font-size: var(--text-xs);
        font-weight: var(--weight-strong);
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--muted);
    }

    .succession-group ul {
        display: grid;
        gap: var(--space-1);
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .succession-group li {
        display: grid;
        grid-template-columns: 1.4rem minmax(0, 1fr);
        align-items: start;
        gap: var(--space-2);
        line-height: 1.35;
    }

    /* every flag in the same slot, aligned with the first line of its name */
    .flag {
        display: grid;
        place-items: center;
        height: 1.35em;

        :global(img) {
            display: block;
            width: auto;
            max-width: 100%;
            max-height: 0.95em;
            margin: 0;
            border-radius: var(--radius-sm);
            outline: 1px solid var(--image-edge);
            outline-offset: -1px;
        }
    }

    .rows > .row:first-child {
        border-top: none;
    }

    /* content from Wikipedia */
    .infobox {
        :global(a) {
            color: inherit;
            text-decoration-color: color-mix(in oklch, currentColor 30%, transparent);
            text-underline-offset: 0.18em;
        }

        :global(a:hover) {
            color: var(--link-hover);
        }

        :global(img) {
            max-width: 100%;
            height: auto;
        }

        :global(.zoom-image img) {
            border-radius: var(--media-radius);
        }

        /* a picture on its own (not a montage tile) is centred in the card, whatever its width */
        :global(.zoom-image:not(.tmulti .zoom-image)) {
            display: block;
            width: fit-content;
            margin-inline: auto;
        }

        /*
         * Photo montages ({{multiple image}}): rows of pictures side by side, each row filling the box and its pictures
         * cropped to one height, with short captions under them. Wikipedia's fixed pixel widths are let go.
         */
        :global(.tmulti) {
            width: 100%;
        }

        :global(.tmulti .multiimageinner) {
            display: grid;
            gap: var(--space-2);
            width: auto !important;
            max-width: none !important;
        }

        :global(.tmulti .trow) {
            display: flex;
            gap: var(--space-1);
        }

        :global(.tmulti .tsingle) {
            display: flex;
            flex: 1 1 0;
            flex-direction: column;
            gap: var(--space-1);
            min-width: 0;
            width: auto !important;
            max-width: none !important;
        }

        /* the picture's frame: one height per row (taller when a picture has the row to itself) */
        :global(.tmulti .tsingle > div:first-child) {
            height: 4.75rem !important;
            overflow: hidden;
            border-radius: var(--media-radius);
        }

        :global(.tmulti .trow:has(> .tsingle:only-child) .tsingle > div:first-child) {
            height: 9rem !important;
        }

        :global(.tmulti .tsingle :is(span, .zoom-image)) {
            display: block;
            width: 100%;
            height: 100%;
        }

        :global(.tmulti .tsingle img) {
            display: block;
            width: 100%;
            height: 100%;
            max-width: none;
            object-fit: cover;
            border-radius: 0;
            transition: scale var(--dur-slow) var(--ease-out);
        }

        :global(.tmulti .tsingle .zoom-image:hover img) {
            scale: 1.05;
        }

        :global(.tmulti .tsingle > div:not(:first-child)) {
            display: -webkit-box;
            -webkit-box-orient: vertical;
            -webkit-line-clamp: 2;
            line-clamp: 2;
            overflow: hidden;
            font-size: var(--text-xs);
            line-height: 1.3;
            text-align: center;
            text-wrap: balance;
            color: var(--muted);

            :global(a) {
                color: inherit;
                text-decoration: none;
            }

            :global(a:hover) {
                color: var(--link-hover);
            }
        }

        /* flags, trend arrows and similar icons stay at text height */
        :global(img.inline-icon) {
            width: auto;
            max-height: 1em;
            vertical-align: -0.25em;
            margin-inline-end: 0.3em;
        }

        :global(table) {
            width: 100%;
            margin: 0;
            border-collapse: collapse;
        }

        :global(:is(td, th)) {
            padding: 0.15rem;
            vertical-align: top;
        }

        :global([id]) {
            scroll-margin-top: calc(var(--nav-height) + 1.5rem);
        }






        :global(audio) {
            display: block;
            width: 100%;
            height: 36px;
            margin: var(--space-1) 0 0.15rem;
            accent-color: var(--accent);
        }

        :global(button.pronounce) {
            display: inline-grid;
            place-items: center;
            width: 1.4em;
            height: 1.4em;
            margin: 0 0.1em;
            padding: 0;
            vertical-align: -0.06em;
            border: 1px solid var(--rule);
            border-radius: 50%;
            background: var(--bg-color);
            color: var(--muted);
            cursor: pointer;
        }

        :global(button.pronounce::before) {
            content: "";
            width: 0.8em;
            height: 0.8em;
            background-color: currentColor;
            mask: var(--icon-volume) center / contain no-repeat;
            -webkit-mask: var(--icon-volume) center / contain no-repeat;
        }

        :global(button.pronounce:hover),
        :global(button.pronounce.playing) {
            color: var(--accent);
        }

        /* app.css sizes every <p> at 1rem; inside the card they should match it */
        :global(p) {
            margin: var(--space-1) 0 0;
            font-size: inherit;
            line-height: inherit;
        }

        /* captions in italic serif, as on a mounted specimen */
        :global(.infobox-caption),
        :global(.ib-country-map-caption),
        /* taxoboxes give the caption a full-width row of its own, straight after the picture's */
        :global(.row:has(img) + .row.full:not(:has(img, table, ul, ol))) {
            margin-top: var(--space-1);
            font-family: var(--display-font);
            font-size: var(--text-sm);
            font-style: italic;
            color: var(--muted);
        }

        :global(ul),
        :global(ol) {
            margin: 0;
            padding-left: 1.1em;
        }

        :global(.plainlist ul) {
            padding: 0;
            list-style: none;
        }

        /* Wikipedia's horizontal lists ("Polish · Pole") */
        :global(.hlist ul) {
            display: inline;
            padding: 0;
        }

        :global(.hlist li) {
            display: inline;
        }

        :global(.hlist li:not(:last-child)::after) {
            content: " · ";
            font-weight: var(--weight-strong);
        }

        :global(sup.reference) {
            font-size: var(--em-xs);
            line-height: 0;
        }

        :global(sup.reference .cite-bracket) {
            display: none;
        }

        :global(sup.reference a) {
            color: var(--muted);
            text-decoration: none;
        }

        :global(.mwe-math-mathml-a11y),
        :global(.sr-only) {
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip-path: inset(50%);
        }
    }

    :global([data-scheme="dark"]) .infobox :global(img.mw-invert),
    :global([data-scheme="dark"]) .infobox :global(img.skin-invert) {
        filter: invert(1) hue-rotate(180deg);
    }

    /* a quiet line of text under the fade, centred */
    .toggle {
        display: block;
        margin: var(--space-1) auto var(--space-1);
        padding: var(--space-1) var(--space-2);
        border: none;
        border-radius: var(--radius-md);
        background: none;
        font-size: var(--text-sm);
        font-style: italic;
        font-family: var(--display-font);
        color: var(--muted);
        cursor: pointer;
        transition:
            color var(--dur-fast),
            background-color var(--dur-fast),
            var(--press-transition);

        &:hover {
            color: var(--text-color);
            background: var(--hover-fill);
        }
    }
</style>
