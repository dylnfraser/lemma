<script lang="ts">
    import { isBlockHiddenByCollapsed } from "$lib/article/articleNavigation";
    import { isFoldableHeadingLevel } from "$lib/article/articleUtils";
    import { enhanceContent } from "$lib/article/enhanceContent";
    import type { ArticleBlock } from "$lib/article/types";
    import { figureNumber } from "$lib/media/figures";
    import { fold } from "$lib/motion";
    import { handlePronunciationClick, stopPronunciation } from "$lib/pronunciation";
    import ChevronIcon from "../icons/ChevronIcon.svelte";
    import CopyGlyph from "./CopyGlyph.svelte";
    import ImageFan from "./ImageFan.svelte";
    import Figure from "./media/Figure.svelte";
    import SourceMix from "./SourceMix.svelte";
    import type { Assessment } from "$lib/api/wikipedia";
    import { totalSources, type SourceMix as Sources } from "$lib/article/sources";
    import { BACK_MATTER, pullQuote } from "$lib/article/reading";
    import type { Snippet } from "svelte";

    interface Props {
        blocks: ArticleBlock[];
        collapsedSectionIds: ReadonlySet<string>;
        onToggleSection: (id: string) => void;
        onclick?: (event: MouseEvent) => void;
        /** Wikipedia's TemplateStyles for this article (scoped to .mw-parser-output, which this body carries). */
        styles?: string;
        /** The kinds of source the footnotes cite, summed up above the reference list (with the article's rating and
            its flagged claims; see SourceMix). */
        sources?: Sources;
        assessment?: Assessment | null;
        claimsNeedingSources?: string[];
        onJump?: (id: string) => void;
        /** The article's length, for deciding on a pull quote. */
        words?: number;
        /** Set a lead picture in the text as a print. Off when the infobox's picture is the lead (and the print). */
        printLead?: boolean;
        /** Drawn over (and under) the body: highlights, notes, pencil marks (ArticleMarginalia). */
        children?: Snippet;
    }

    let {
        blocks,
        collapsedSectionIds,
        onToggleSection,
        onclick,
        styles = "",
        sources,
        assessment = null,
        claimsNeedingSources = [],
        onJump,
        words = 0,
        printLead = true,
        children,
    }: Props = $props();

    // the summary goes before the first reference list that cites anything (not a list of explanatory notes)
    let sourcesAt = $derived(
        sources && totalSources(sources) > 0
            ? blocks.findIndex((block) => block.type === "html" && block.kind === "references" && block.html.includes("data-source="))
            : -1,
    );

    // The source summary stays in sight when its section (References) is folded: it goes under that section's heading.
    let sourcesHeadingId = $derived(sourcesAt >= 0 ? (blocks[sourcesAt].sectionIds[0] ?? "") : "");

    // One sentence lifted out of a long article, set large between two of its middle sections.
    let pulled = $derived(pullQuote(blocks, words));

    // A picture among the first few blocks is on screen as the article opens: it loads straight away, and first.
    const LEAD_BLOCKS = 4;
    let leadImageIndex = $derived(blocks.slice(0, LEAD_BLOCKS).findIndex((block) => block.type === "images"));

    /** Adds the article's template CSS to the page while it's shown. textContent keeps it inert as markup. */
    function templateStyles(_node: HTMLElement, css: string) {
        const element = document.createElement("style");
        element.dataset.lemma = "template-styles";
        element.textContent = css;
        document.head.append(element);
        return {
            update: (next: string) => (element.textContent = next),
            destroy: () => element.remove(),
        };
    }

    function handleClick(event: MouseEvent) {
        if (!handlePronunciationClick(event)) onclick?.(event);
    }

    $effect(() => stopPronunciation);

    // Sections are told apart by their headings and the space above them, with a small fleuron between them; a
    // different ornament marks where the reading ends and the back matter (See also, Notes, References…) begins.
    let backMatterId = $derived(
        blocks
            .flatMap((block) => (block.type === "heading" ? [block.heading] : []))
            .find((heading) => heading.level === 2 && BACK_MATTER.test(heading.text.trim()))?.id ?? "",
    );

    // The opening paragraph gets the drop cap.
    let leadIndex = $derived(blocks.findIndex((block) => block.type === "html" && block.kind === "paragraph"));

    // The blocks showing just before a section heading (an h2), counting folds: they leave the spacing to the heading
    // (see .before-section). Worked out here rather than with a `:has(+ h2)` rule, which Safari re-checks across the
    // whole article whenever a section folds.
    // The article proper's sections, numbered in the margin (not the back matter)
    let backMatterIndex = $derived(backMatterId ? blocks.findIndex((block) => block.type === "heading" && block.heading.id === backMatterId) : blocks.length);
    let firstSectionIndex = $derived(blocks.findIndex((block) => block.type === "heading" && block.heading.level === 2));

    let beforeSection = $derived.by(() => {
        const indices = new Set<number>();
        let nextIsSection = false;
        for (let i = blocks.length - 1; i >= 0; i--) {
            const block = blocks[i];
            if (isBlockHiddenByCollapsed(block, collapsedSectionIds)) continue;
            if (nextIsSection) indices.add(i);
            nextIsSection = block.type === "heading" && block.heading.tag === "H2";
        }
        return indices;
    });

    // Blocks out of view skip rendering (see .skip-offscreen below), but only once the whole article has been laid out
    // and each block's height remembered, so the page keeps its length and every section stays where it is.
    let skipOffscreen = $state(false);
    $effect.pre(() => {
        void blocks;
        skipOffscreen = false;
        let frame = requestAnimationFrame(() => (frame = requestAnimationFrame(() => (skipOffscreen = true))));
        return () => cancelAnimationFrame(frame);
    });

    let copyStatus = $state<{ id: string; ok: boolean } | null>(null);
    let copiedResetTimer: ReturnType<typeof setTimeout>;

    async function copySectionLink(id: string) {
        const url = new URL(window.location.href);
        url.hash = id;

        let ok = true;
        try {
            await navigator.clipboard.writeText(url.toString());
        } catch {
            ok = false;
        }

        copyStatus = { id, ok };
        clearTimeout(copiedResetTimer);
        copiedResetTimer = setTimeout(() => (copyStatus = null), 1500);
    }


</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (delegates clicks on in-article links) -->
<div class="article-body mw-parser-output" class:skip-offscreen={skipOffscreen} onclick={handleClick} use:templateStyles={styles}>
    {#each blocks as block, i (i)}
        {#if pulled?.before === i && !isBlockHiddenByCollapsed(block, collapsedSectionIds)}
            <!-- a repeat of a sentence in the text, for the eye only -->
            <aside class="pull-quote" aria-hidden="true" transition:fold><p>{pulled.text}</p></aside>
        {/if}
        {#if i === backMatterIndex && !isBlockHiddenByCollapsed(block, collapsedSectionIds)}
            <div class="end-mark" aria-hidden="true"></div>
        {/if}
        <!-- each element sits directly in its own {#if shown}: Svelte's (local) transitions only play when the
             block immediately around an element is added or removed, so this is what lets folding animate -->
        {@const shown = !isBlockHiddenByCollapsed(block, collapsedSectionIds)}
        {#if block.type === "heading"}
            {@const heading = block.heading}
            {@const collapsed = collapsedSectionIds.has(heading.id)}
            {#if shown}
                {@const copied = copyStatus?.id === heading.id ? copyStatus : null}
                <svelte:element
                    this={heading.tag.toLowerCase()}
                    id={heading.id}
                    class="section-heading"
                    class:before-section={beforeSection.has(i)}
                    class:numbered={heading.level === 2 && i < backMatterIndex}
                    class:folded={collapsed}
                    class:fleuron={heading.level === 2 && i < backMatterIndex && i !== firstSectionIndex && pulled?.before !== i}
                    data-heading
                    transition:fold
                >
                    {#if isFoldableHeadingLevel(heading.level)}
                        <button
                            class="chev"
                            type="button"
                            aria-label={`${collapsed ? "Expand" : "Collapse"} section ${heading.text}`}
                            aria-expanded={!collapsed}
                            onclick={() => onToggleSection(heading.id)}
                        >
                            <ChevronIcon {collapsed} />
                        </button>
                    {/if}{heading.text}
                    <button
                        class="copy-section"
                        class:copied
                        type="button"
                        aria-label={`Copy link to ${heading.text}`}
                        title="Copy link to section"
                        onclick={() => copySectionLink(heading.id)}
                    >
                        <!-- the link icon turns into a tick (or a cross) -->
                        <CopyGlyph icon="link" state={copied ? (copied.ok ? "done" : "failed") : "idle"} size="0.95em" />
                    </button
                    ><span class="copy-note" class:on={copied} aria-hidden="true">{copied && !copied.ok ? "Couldn't copy" : "Copied"}</span>
                </svelte:element>
            {/if}
            {#if shown && heading.id === sourcesHeadingId && sources}
                <SourceMix {sources} {assessment} claims={claimsNeedingSources} {onJump} expanded={!collapsed} />
            {/if}
        {:else if block.type === "images" && block.images.length > 1}
            {#if shown}
                <div class="block images" class:before-section={beforeSection.has(i)} transition:fold>
                    <ImageFan images={block.images} caption={block.caption} number={figureNumber(blocks, block)} />
                </div>
            {/if}
        {:else if block.type === "images"}
            {@const image = block.images[0]}
            {@const caption = image.caption || block.caption}
            {#if shown}
                <div class="wiki-images" class:before-section={beforeSection.has(i)} transition:fold>
                    <Figure {image} {caption} lead={i === leadImageIndex} print={printLead && i === leadImageIndex} number={figureNumber(blocks, block)} />
                </div>
            {/if}
        {:else if block.kind === "table"}
            {#if shown}<div class="table-scroll" class:before-section={beforeSection.has(i)} transition:fold use:enhanceContent>{@html block.html}</div>{/if}
        {:else}
            <!-- spacing lives on this wrapper (not the HTML inside) so folding never jumps by a collapsed margin -->
            {#if shown && i === sourcesAt && sources && !sourcesHeadingId}
                <SourceMix {sources} {assessment} claims={claimsNeedingSources} {onJump} />
            {/if}
            {#if shown}
                <div class="block {block.kind}" class:lead={i === leadIndex} class:before-section={beforeSection.has(i)} transition:fold use:enhanceContent>
                    {@html block.html}
                </div>
            {/if}
        {/if}
    {/each}
    {#if backMatterIndex === blocks.length}
        <div class="end-mark" aria-hidden="true"></div>
    {/if}
    {@render children?.()}
</div>

<p class="sr-only" role="status">
    {#if copyStatus}{copyStatus.ok ? "Section link copied" : "Couldn't copy the section link"}{/if}
</p>

<style>
    /* ---------- body text ---------- */

    .article-body {
        /* the drop cap: the article's colour (its accent, tinted by the lead picture) at low chroma */
        --drop-cap-color: oklch(0.5 0.07 var(--accent-hue));

        :global([data-scheme="dark"]) & {
            --drop-cap-color: oklch(0.8 0.06 var(--accent-hue));
        }

        /* the box the reader's highlights and notes are placed in (ArticleMarginalia); isolated so highlights can sit
           behind the words without going behind the page */
        position: relative;
        isolation: isolate;
        /* fewer lone words on a paragraph's last line (inherited by lists, quotes and captions) */
        text-wrap: pretty;
        /* sans or serif, as the reader chose (reader settings) */
        font-family: var(--body-font);
        font-size: var(--text-read);
        line-height: var(--leading);
        font-variant-numeric: oldstyle-nums proportional-nums;
        hanging-punctuation: first;
        /* Long unbroken runs (digit sequences, URLs) must wrap rather than widen the page on phones. */
        overflow-wrap: break-word;

        /* Safari's pretty wrapping re-balances every paragraph whenever the article lays out again (an image loading, a
           section folding): about five times plain wrapping on a long article, enough to stall the animations. */
        @supports (font: -apple-system-body) {
            text-wrap: wrap;
        }

        /* Templates like {{gaps}} nest no-wrap digit groups inside a no-wrap run; let the run break between groups
           (marked when the article is parsed). */
        :global(.nowrap-groups) {
            white-space: normal !important;
        }

        :global([id]) {
            scroll-margin-top: calc(var(--nav-height) + 1.5rem);
        }


        :global(p) {
            margin: 0 0 1.15em;
            /* the body font (app.css sets paragraphs in sans everywhere else) */
            font-family: inherit;
        }

        /* The opening paragraph is the article's first paragraph, in the same face, size and setting as the rest, so
           the text reads as one piece; only a drop cap (on wider screens) marks where it starts. */
        @media (min-width: 640px) {

            /* three lines deep, in the article's colour (tinted by its lead picture) at low chroma */
            .lead :global(p:first-of-type::first-letter) {
                float: left;
                /* clear of the lines beside it by about a word space */
                margin: 0.06em 0.14em 0 0;
                font-size: var(--drop-cap-size);
                font-weight: var(--weight-display-strong);
                line-height: 0.85;
                color: var(--drop-cap-color);
            }

            /* where the browser can sink the letter by lines itself, it sits exactly three lines deep */
            @supports (initial-letter: 3) or (-webkit-initial-letter: 3) {
                .lead :global(p:first-of-type::first-letter) {
                    float: none;
                    /* here the letter keeps the text's size, so em is the text's: about a word space and a half */
                    margin: 0 0.4em 0 0;
                    font-size: inherit;
                    line-height: inherit;
                    -webkit-initial-letter: 3;
                    initial-letter: 3;
                }
            }
        }

        :global(b),
        :global(strong) {
            font-weight: var(--weight-strong);
        }

        :global(cite) {
            font-style: normal;
        }

        /* links: quiet underlines so dense paragraphs stay readable (the "Archived" and identifier chips in
           references are boxed labels instead, app.css) */
        :global(a:not(.archived, .identifier)) {
            color: inherit;
            text-decoration-line: underline;
            text-decoration-thickness: 1px;
            /* underlines carry a little of the article's accent */
            text-decoration-color: color-mix(in oklch, color-mix(in oklch, var(--accent) 45%, currentColor) 32%, transparent);
            text-underline-offset: 0.22em;
            transition:
                color var(--dur-fast),
                text-decoration-color var(--dur-fast);
        }

        :global(a:not(.archived, .identifier):hover) {
            color: var(--link-hover);
            text-decoration-color: currentColor;
        }

        :global(a.external:not(.map-frame)::after) {
            content: "";
            display: inline-block;
            width: 0.62em;
            height: 0.62em;
            margin-left: 0.15em;
            vertical-align: 0.05em;
            background-color: var(--muted);
            mask: var(--icon-arrow-up-right) center / contain no-repeat;
            -webkit-mask: var(--icon-arrow-up-right) center / contain no-repeat;
        }

        :global(.redlink) {
            text-decoration: underline dotted;
            text-decoration-color: color-mix(in oklch, var(--danger) 60%, transparent);
            text-underline-offset: 0.22em;
            cursor: help;
        }

        /* citations: small and quiet (they darken when reached for), no brackets; adjacent ones are separated by commas */
        :global(sup.reference),
        :global(.mw-ref) {
            line-height: 0;
            font-size: var(--em-xs);
            font-variant-numeric: lining-nums tabular-nums;
            padding-left: 0.08em;
        }

        :global(sup.reference.follows-citation::before) {
            content: ",";
            color: var(--muted);
        }

        :global(sup.reference .cite-bracket) {
            display: none;
        }

        /* quiet, but no fainter than other secondary text (fainter falls below a readable contrast) */
        :global(sup.reference a) {
            position: relative;
            color: var(--muted);
            text-decoration: none;
            font-weight: var(--weight-strong);
            transition: color var(--dur-fast) ease;
        }

        /* a number is a few pixels wide: an invisible margin around it makes it something a finger can hit */
        :global(sup.reference a::after) {
            content: "";
            position: absolute;
            inset: -0.9em -0.5em;
        }

        /* reached for, the number lifts a pixel (its preview grows out of it: LinkPreview) */
        :global(sup.reference a) {
            top: 0;
            transition:
                color var(--dur-fast) ease,
                top var(--dur-fast) var(--ease-out);
        }

        :global(sup.reference a:is(:hover, :focus-visible)) {
            top: -1px;
            color: var(--text-color);
        }

        /* "citation needed": an editor's flag, not part of the text. Quiet here; Lemma circles it in pencil. */
        :global(.Template-Fact) {
            font-size: var(--em-xs);
            font-style: italic;
            color: var(--faint);
            white-space: nowrap;
        }

        :global(.Template-Fact a) {
            color: inherit;
            text-decoration: none;
        }

        /* links to articles the reader has read before (from Lemma's history): a dotted underline instead */
        :global(a.read-before) {
            text-decoration-style: dotted;
            text-decoration-thickness: 1.5px;
        }

        /* lists */
        :global(ul),
        :global(ol) {
            margin: 0 0 1.15em;
            padding-left: 1.4em;
        }

        :global(li) {
            margin-bottom: 0.35em;
            padding-left: 0.15em;
        }

        :global(li > :is(ul, ol)) {
            margin: 0.35em 0 0;
        }

        :global(li::marker) {
            color: var(--muted);
        }

        :global(dl) {
            margin: 0 0 1.15em;
        }

        :global(dt) {
            font-weight: var(--weight-strong);
        }

        :global(dd) {
            margin-left: var(--space-6);
        }

        /* pull quotes */
        :global(blockquote) {
            margin: 1.75em 0;
            padding: 0.1em 0 0.1em 1.25em;
            border-left: 2px solid var(--rule);
            font-family: var(--display-font);
            font-size: inherit;
            line-height: 1.6;
            color: var(--muted);

            /* app.css sets a font on every <p>, so quote paragraphs must opt back into the serif */
            :global(p) {
                font-family: inherit;
                font-size: inherit;
            }

            :global(p:last-child) {
                margin-bottom: 0;
            }

            :global(.templatequotecite) {
                margin-top: 0.5em;
                font-family: default-sans;
                font-size: var(--em-sm);
                color: var(--muted);
            }
        }

        /* references and notes: compact, muted, without the external-link markers */
        :global(ol.references) {
            font-size: var(--text-sm);
            line-height: 1.55;
            color: var(--muted);
            padding-left: 2em;

            :global(li) {
                margin-bottom: 0.5em;
            }

            :global(li::marker) {
                font-variant-numeric: tabular-nums;
            }

            :global(a.external::after) {
                display: none;
            }

            :global(.mw-cite-backlink),
            :global(.mw-cite-backlink a) {
                color: var(--muted);
                text-decoration: none;
            }

            :global(.mw-cite-backlink sup) {
                font-size: var(--em-xs);
            }
        }

        /* math */
        /* MathML kept for screen readers; the rendered formula is the fallback image beside it. */
        :global(.mwe-math-mathml-a11y) {
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip-path: inset(50%);
        }

        :global(.mwe-math-fallback-image-inline) {
            display: inline-block;
            vertical-align: middle;
        }

        :global(.mwe-math-fallback-image-display) {
            display: block;
            margin: 1.25em auto;
            max-width: 100%;
            height: auto !important;
        }

        /* Wikipedia ships these template layouts as TemplateStyles, which Lemma strips. */
        :global(.sfrac) {
            white-space: nowrap;
        }

        :global(.sfrac .tion) {
            display: inline-block;
            vertical-align: -0.5em;
            margin: 0 0.1em;
            font-size: var(--em-sm);
            line-height: 1.2;
            text-align: center;
        }

        :global(.sfrac .num) {
            display: block;
            border-bottom: 1px solid;
        }

        :global(.sfrac .den) {
            display: block;
        }
    }

    :global([data-scheme="dark"]) .article-body :global(img.mw-invert),
    :global([data-scheme="dark"]) .article-body :global(img.skin-invert) {
        filter: invert(1) hue-rotate(180deg);
    }

    /* ---------- hatnotes ("Main article: …", "For other uses, see …") ---------- */

    .block.hatnote {
        position: relative;
        margin: 0.25em 0 1.9em;
        padding-left: 1.35em;
        font-size: var(--em-sm);
        line-height: 1.5;
        color: var(--muted);
        /* an opening quote mustn't hang toward the arrow (the body text hangs its punctuation) */
        hanging-punctuation: none;

        /* a run of hatnotes reads as one group, set apart from the text that follows */
        &:has(+ .block.hatnote) {
            margin-bottom: 0.45em;
        }

        /* a small arrow marks it as a pointer elsewhere, not article text */
        &::before {
            content: "";
            position: absolute;
            left: 0;
            top: calc(0.5lh - 0.45em);
            width: 0.9em;
            height: 0.9em;
            background-color: currentColor;
            mask: var(--icon-corner-down-right) center / contain no-repeat;
            -webkit-mask: var(--icon-corner-down-right) center / contain no-repeat;
        }

        :global(div.hatnote) {
            font-style: normal;
            padding: 0;
            margin: 0;
        }

        :global(a) {
            color: var(--text-color);
        }
    }

    /* a heading's hatnote sits close under it */
    .article-body :is(h2, h3, h4, h5, h6) + .block.hatnote {
        margin-top: -0.1em;
    }

    /* ---------- audio, video and pronunciation ---------- */

    .block.media {
        margin: 1.75rem 0;

        :global(figure) {
            margin: 0;
        }

        :global(video) {
            display: block;
            width: 100%;
            max-height: 70dvh;
            border-radius: var(--media-radius);
            background: black;
        }

        :global(audio) {
            display: block;
            width: 100%;
            height: 40px;
            accent-color: var(--accent);
        }

        :global(figcaption) {
            margin-top: var(--space-2);
            font-size: var(--text-sm);
            line-height: 1.5;
            text-align: center;
            color: var(--muted);
        }

        :global(.media-audio) {
            padding: var(--space-3) var(--space-3);
            border: 1px solid var(--rule);
            border-radius: var(--radius-md);
            background: color-mix(in oklch, var(--secondary) 14%, var(--bg-color));
        }

        :global(.media-audio figcaption) {
            margin-top: var(--space-2);
            text-align: left;
        }
    }

    .article-body :global(button.pronounce) {
        display: inline-grid;
        place-items: center;
        width: 1.4em;
        height: 1.4em;
        margin: 0 0.1em;
        padding: 0;
        /* centred on the text's height (its middle level with the middle of the letters beside it) */
        vertical-align: -0.06em;
        border: 1px solid var(--rule);
        border-radius: 50%;
        background: var(--bg-color);
        color: var(--muted);
        cursor: pointer;
        transition:
            color var(--dur-fast),
            border-color var(--dur-fast),
            var(--press-transition);

        &::before {
            content: "";
            width: 0.8em;
            height: 0.8em;
            background-color: currentColor;
            mask: var(--icon-volume) center / contain no-repeat;
            -webkit-mask: var(--icon-volume) center / contain no-repeat;
        }

    }

    .article-body :global(button.pronounce:hover),
    .article-body :global(button.pronounce.playing) {
        color: var(--text-color);
        border-color: var(--muted);
    }

    .article-body :global(button.pronounce.playing::before) {
        animation: pronounce-pulse 0.9s ease-in-out infinite;
    }

    @keyframes pronounce-pulse {
        50% {
            opacity: 0.45;
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .article-body :global(button.pronounce.playing::before) {
            animation: none;
        }
    }

    /* ---------- unwrapped layout tables, legacy frames ---------- */

    /* columns of links (e.g. "See also" in two columns) flow as one list on narrow screens */
    .article-body :global(.layout-columns) {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(14rem, 100%), 1fr));
        column-gap: var(--space-6);
    }

    .block.figure {
        display: flex;
        justify-content: center;
        margin: 1.75rem 0;

        :global(.thumbinner) {
            display: flex;
            flex-direction: column;
            align-items: center;
            max-width: 100%;
            overflow-x: auto;
        }

        :global(.thumbcaption) {
            max-width: 52ch;
            margin-top: var(--space-2);
            font-size: var(--text-sm);
            line-height: 1.5;
            text-align: center;
            color: var(--muted);
        }
    }

    /* ---------- sortable and collapsible tables ---------- */

    .article-body :global(.sort-button) {
        display: inline-flex;
        align-items: center;
        gap: 0.3em;
        padding: 0;
        border: none;
        background: none;
        font: inherit;
        font-weight: inherit;
        text-align: inherit;
        color: inherit;
        cursor: pointer;

        /* a faint up/down pair until the column is sorted, then one direction in the accent colour */
        &::after {
            content: "";
            flex: none;
            width: 0.75em;
            height: 0.75em;
            background-color: var(--muted);
            mask: var(--icon-chevron-right) center / contain no-repeat;
            -webkit-mask: var(--icon-chevron-right) center / contain no-repeat;
            rotate: 90deg;
            transition:
                rotate var(--dur-base) var(--ease-out),
                background-color var(--dur-base) var(--ease-out);
        }

        &:hover::after {
            background-color: var(--text-color);
        }
    }

    .article-body :global(th[aria-sort="ascending"] .sort-button::after) {
        rotate: -90deg;
        background-color: var(--text-color);
    }

    .article-body :global(th[aria-sort="descending"] .sort-button::after) {
        rotate: 90deg;
        background-color: var(--text-color);
    }

    .article-body :global(.collapse-toggle) {
        float: right;
        margin-left: 0.75em;
        padding: 0.05em 0.6em;
        border: 1px solid var(--rule);
        border-radius: var(--radius-pill);
        background: var(--bg-color);
        font: inherit;
        font-size: var(--text-xs);
        font-weight: var(--weight-strong);
        line-height: 1.6;
        color: var(--muted);
        cursor: pointer;
        transition:
            color var(--dur-fast),
            border-color var(--dur-fast);

        &:hover {
            color: var(--text-color);
            border-color: var(--secondary);
        }
    }

    /* ---------- lists inside image captions ---------- */

    /*
     * Captions are centred, but a list in one (e.g. a map's numbered key) reads badly centred line by line: its
     * numbers stay at the left while each label drifts. Centre the list as one block instead, text left-aligned
     * beside its numbers. (Covers standalone images and the fan's grid, which both render inside .article-body.)
     */
    .article-body :global(figcaption :is(ul, ol)) {
        margin: 0.3em 0 0;
        padding-left: 1.5em;
        text-align: left;
    }

    /* top-level lists shrink-wrap and sit centred; Wikipedia's inline left margin would pin them left */
    .article-body :global(figcaption :is(ul, ol):not(li *)) {
        display: table;
        margin-inline: auto !important;
    }

    .article-body :global(figcaption li) {
        margin: 0.1em 0 0;
        padding-left: 0.15em;
    }

    .article-body :global(figcaption li :is(ul, ol)) {
        margin-top: 0.1em;
        padding-left: 1.3em;
    }

    /* ---------- small icons and portal links ---------- */

    /* flags, portal and sister-project logos inside text (tagged by the parser) */
    .article-body :global(img.inline-icon) {
        display: inline-block;
        width: auto;
        max-height: 1.35em;
        vertical-align: -0.25em;
        margin-inline-end: 0.35em;
        border-radius: var(--radius-sm);
    }

    /* "See also" portal box: a row of chips, each icon in the same-sized slot */
    .article-body :global(ul.portalbox) {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-2);
        padding: 0;
        list-style: none;
    }

    .article-body :global(li.portalbox-entry) {
        position: relative;
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
        margin: 0;
        padding: var(--space-1) var(--space-4) var(--space-1) var(--space-2);
        border: 1px solid var(--rule);
        border-radius: var(--radius-pill);
        background: color-mix(in oklch, var(--secondary) 18%, transparent);
        font-size: var(--em-sm);
        line-height: 1.3;
        transition:
            border-color var(--dur-fast),
            background-color var(--dur-fast);

        &:hover {
            border-color: var(--secondary);
            background: var(--hover-fill);
        }

        &:has(a:focus-visible) {
            outline: 2px solid var(--accent);
            outline-offset: 2px;
        }
    }

    .article-body :global(.portalbox-image) {
        display: grid;
        place-items: center;
        flex: none;
        width: 1.6rem;
        height: 1.6rem;

        :global(img) {
            max-width: 100%;
            max-height: 100%;
            width: auto;
            height: auto;
            margin: 0;
            vertical-align: 0;
            object-fit: contain;
        }
    }

    .article-body :global(.portalbox-link a) {
        font-weight: var(--weight-strong);
        text-decoration: none;

        /* the whole chip is the link */
        &::after {
            content: "";
            position: absolute;
            inset: 0;
            border-radius: inherit;
        }

        &:focus-visible {
            outline: none;
        }
    }

    /* ---------- skipping what's out of view ---------- */

    /*
     * Safari repaints the whole article whenever anything on the page lays out again (an image loading, a panel
     * opening): half a second on a long article, a stall in every animation. Text blocks out of view skip rendering
     * instead, using the height they were last laid out at. A skipped block's painting is clipped to its box, so only
     * text blocks do this, with room at the sides for hanging quote marks; inner margins stay inside it.
     */
    .article-body > :is(.block:is(.paragraph, .list, .references, .bibliography):not(.lead), .table-scroll) {
        /* the width too: a table's box fits its table */
        contain-intrinsic-size: auto 0px auto 10rem;
    }

    .article-body > .block:is(.paragraph, .list, .references, .bibliography):not(.lead) {
        padding-inline: var(--space-4);
        margin-inline: -1rem;

        > :global(:first-child) {
            margin-top: 0;
        }

        > :global(:last-child),
        :global(:is(ul, ol):last-child > li:last-child) {
            margin-bottom: 0;
        }
    }

    .skip-offscreen > :is(.block:is(.paragraph, .list, .references, .bibliography):not(.lead), .table-scroll) {
        content-visibility: auto;
    }

    /* ---------- block spacing ---------- */

    .block {
        margin: 0 0 1.15em;


        &.quote {
            margin: 1.75em 0;
        }

        &.images {
            margin: 2.25rem 0;
        }
    }

    /* anchored under .article-body so it outranks the element rules above (p, ul, blockquote…) */
    .article-body .block > :global(*) {
        margin-block: 0;
    }

    /* Whatever comes just before a section rule leaves the spacing to the heading, so the gap above the rule is the
       same after a paragraph, a picture or a table; and nothing pads the very top of the article. */
    .article-body > :global(.before-section) {
        margin-bottom: 0 !important;
    }

    .article-body > :global(:first-child) {
        margin-top: 0 !important;
    }

    /* ---------- headings ---------- */

    .article-body :global(:is(h1, h2, h3, h4, h5, h6)) {
        position: relative;
        margin: 2em 0 0.6em;
        line-height: 1.25;
        text-wrap: balance;
    }

    .article-body :global(h2) {
        margin-top: 3.25rem;
        font-size: var(--text-xl);
        font-weight: var(--weight-display);
        letter-spacing: -0.005em;
    }

    /* ---------- ornaments, numbers, the end ---------- */

    /* a small fleuron in the space above each major section after the first */
    .article-body :global(h2.fleuron) {
        margin-top: 5rem;

        &::before {
            content: "❧";
            position: absolute;
            left: 0;
            right: 0;
            bottom: calc(100% + 1.4rem);
            font-family: var(--display-font);
            font-size: var(--text-base);
            font-weight: var(--weight-regular);
            line-height: 1;
            text-align: center;
            color: var(--faint);
            pointer-events: none;
        }
    }

    /* Section numbers hung in the left margin, light and in old-style figures, where the fold button sits; it takes
       their place when the heading is hovered or folded. Wide screens only (narrow ones have no margin). */
    .article-body {
        counter-reset: section;
    }

    .article-body :global(h2.numbered) {
        counter-increment: section;
    }

    @media (min-width: 1051px) {
        .article-body :global(h2.numbered::after) {
            content: counter(section);
            position: absolute;
            top: 0;
            right: calc(100% + 0.85rem);
            font-weight: var(--weight-regular);
            font-variant-numeric: oldstyle-nums;
            color: var(--faint);
            pointer-events: none;
            transition: opacity var(--dur-fast) var(--ease-out);
        }

        .article-body :global(h2.numbered:is(:hover, :focus-within, .folded)::after) {
            opacity: 0;
        }

        .article-body :global(h2.numbered:not(:hover, :focus-within, .folded) .chev) {
            opacity: 0;
        }
    }

    /* the end of the article proper, before the back matter: nothing to see, just the point reading progress is
       measured to (ArticleView) */
    .end-mark {
        height: 0;
    }

    /* ---------- pull quote ---------- */

    .pull-quote {
        margin: 4rem 0 0;
        padding: 0 var(--space-5);

        p {
            margin: 0;
            font-family: var(--display-font);
            font-size: var(--text-xl);
            font-style: italic;
            font-weight: var(--weight-display);
            line-height: 1.35;
            letter-spacing: -0.005em;
            text-align: center;
            text-wrap: balance;
            color: var(--muted);
        }

        /* a short rule with a dot in it, under the quote */
        &::after {
            content: "";
            display: block;
            width: 4.5rem;
            height: 6px;
            margin: var(--space-5) auto 0;
            background:
                radial-gradient(circle, var(--faint) 0 2px, transparent 2.5px) center / 6px 6px no-repeat,
                linear-gradient(to right, var(--rule) 0 38%, transparent 38% 62%, var(--rule) 62%) center / 100% 1px no-repeat;
        }
    }

    .article-body > .pull-quote + :global(h2) {
        margin-top: var(--space-8);
    }

    /* ---------- J / K: the heading jumped to gets a highlighter sweep, left to right, that fades ---------- */

    @property --sweep {
        syntax: "<percentage>";
        inherits: false;
        initial-value: 0%;
    }

    @property --sweep-ink {
        syntax: "<number>";
        inherits: false;
        initial-value: 0;
    }

    .article-body :global(.section-heading.jump-flash) {
        border-radius: var(--radius-sm);
        background-image: linear-gradient(
            to right,
            color-mix(in oklch, var(--highlighter) calc(var(--sweep-ink) * 100%), transparent) var(--sweep),
            transparent var(--sweep)
        );
        animation: heading-sweep 1.5s var(--ease-out);

        @media (prefers-reduced-motion: reduce) {
            animation-name: heading-fade;
        }
    }

    @keyframes heading-sweep {
        from {
            --sweep: 0%;
            --sweep-ink: 1;
        }

        18% {
            --sweep: 100%;
            --sweep-ink: 1;
        }

        to {
            --sweep: 100%;
            --sweep-ink: 0;
        }
    }

    @keyframes heading-fade {
        from {
            --sweep: 100%;
            --sweep-ink: 1;
        }

        to {
            --sweep: 100%;
            --sweep-ink: 0;
        }
    }

    .article-body :global(h3) {
        margin-top: 2em;
        font-size: var(--text-h3);
        font-weight: var(--weight-display);
    }

    .article-body :global(h4) {
        margin-top: 1.75em;
        font-size: var(--text-lg);
        font-weight: var(--weight-strong);
    }

    .article-body :global(:is(h5, h6)) {
        margin-top: 1.5em;
        font-family: default-sans;
        font-size: var(--text-sm);
        font-weight: var(--weight-strong);
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--muted);
    }

    /* A heading followed directly by its subsection shouldn't leave a gap between them. */
    .article-body :global(:is(h2, h3, h4) + :is(h3, h4, h5, h6)) {
        margin-top: 0.75em;
    }

    .chev {
        position: absolute;
        left: -2rem;
        /* centred on the heading's last line, whatever padding the heading has */
        bottom: calc((1.25em - 1.5rem) / 2);
        display: grid;
        place-items: center;
        width: 1.5rem;
        height: 1.5rem;
        padding: 0;
        border: none;
        border-radius: var(--radius-md);
        background: none;
        color: var(--muted);
        cursor: pointer;
        transition:
            opacity var(--dur-fast) var(--ease-out),
            color var(--dur-base) var(--ease-out),
            background-color var(--dur-base) var(--ease-out),
            var(--press-transition);

        /* hover-capable pointers only: a tap would leave the background stuck on */
        @media (hover: hover) {
            &:hover {
                color: var(--text-color);
                background: var(--hover-fill);
            }
        }

        /* no margin to sit in: it moves to the heading's right edge */
        @media (max-width: 1050px) {
            left: auto;
            right: 0;
        }
    }

    .copy-section {
        position: absolute;
        right: 0;
        bottom: calc((1.25em - 1.6rem) / 2);
        display: grid;
        place-items: center;
        width: 1.6rem;
        height: 1.6rem;
        padding: 0;
        border: none;
        border-radius: var(--radius-md);
        background: none;
        font-size: var(--text-base);
        color: var(--muted);
        cursor: pointer;
        opacity: 0;
        transition:
            opacity var(--dur-base) var(--ease-out),
            color var(--dur-base) var(--ease-out),
            background-color var(--dur-base) var(--ease-out),
            var(--press-transition);

        @media (hover: hover) {
            &:hover {
                color: var(--text-color);
                background: var(--hover-fill);
            }
        }

        @media (hover: none) {
            opacity: 0.6;
        }

        /* narrow screens: the fold button has the right edge, so the link sits just after the heading's text, like an
           anchor mark */
        @media (max-width: 1050px) {
            position: relative;
            right: auto;
            bottom: auto;
            display: inline-grid;
            vertical-align: middle;
            margin: -0.2em 0 0 var(--space-1);
        }
    }

    @media (max-width: 1050px) {
        /* clear of the fold button at the right edge */
        .article-body :global(.section-heading) {
            padding-right: 2.25rem;
        }
    }

    [data-heading]:hover .copy-section,
    .copy-section:focus-visible,
    .copy-section.copied {
        opacity: 1;
    }

    .copy-section.copied {
        color: var(--text-color);
    }

    /* "Copied", just left of the button's icon */
    .copy-note {
        position: absolute;
        right: 1.6rem;
        bottom: calc((1.25em - 1.6rem) / 2);
        display: flex;
        align-items: center;
        height: 1.6rem;
        font-family: default-sans;
        font-size: var(--text-xs);
        font-weight: var(--weight-strong);
        letter-spacing: normal;
        text-transform: none;
        white-space: nowrap;
        color: var(--muted);
        pointer-events: none;
        opacity: 0;
        translate: 0 0.4em;
        transition:
            opacity var(--dur-base) var(--ease-out),
            translate var(--dur-base) var(--ease-out);

        &.on {
            opacity: 1;
            translate: none;
        }

        /* wide screens: the tick alone says it */
        @media (min-width: 1051px) {
            display: none;
        }

        /* narrow screens: inline, just after the link button */
        @media (max-width: 1050px) {
            position: static;
            display: inline-flex;
            vertical-align: middle;
            margin: -0.2em 0 0 0;

            /* out of the line while hidden, so the heading doesn't carry its space */
            &:not(.on) {
                position: absolute;
            }
        }
    }

    /* ---------- works cited, sources, bibliography ---------- */

    /* compact like the reference list: each work as a hanging-indented entry, its links quiet until hovered */
    /* ---------- back matter (see backMatter.ts) ---------- */

    /* explanatory notes are asides, not sources: they read as footnotes at the body's colour, the way back at the end */
    .article-body :global(ol.references.explanatory) {
        color: var(--text-color);

        :global(.mw-cite-backlink) {
            margin-left: 0.15em;
        }
    }

    /* "See also": each link a small card, its description (if any) beneath it */
    .article-body :global(ul.see-also) {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(15rem, 100%), 1fr));
        gap: var(--space-2);
        padding: 0;
        list-style: none;

        :global(li) {
            display: grid;
            align-content: center;
            gap: 0.1rem;
            margin: 0;
            padding: var(--space-2) var(--space-3);
            border: 1px solid var(--rule);
            border-radius: var(--radius-md);
            background: var(--bg-color);
            line-height: 1.35;
        }

        :global(li > a:first-child) {
            font-weight: var(--weight-strong);
        }

        :global(.see-also-description) {
            font-size: var(--em-sm);
            color: var(--muted);
        }
    }

    /* "External links": the site each one goes to, in small type after it */
    .article-body :global(ul.external-links .site) {
        margin-left: 0.15em;
        font-size: var(--em-xs);
        color: var(--muted);
        white-space: nowrap;
    }

    /* lists of "1921 – Nobel Prize…": the years as a column of their own */
    .article-body :global(ul.year-list) {
        padding: 0;
        list-style: none;

        :global(li) {
            display: grid;
            grid-template-columns: 5.5em 1fr;
            gap: 0 1em;
            margin-bottom: 0.4em;
        }

        :global(.year) {
            font-weight: var(--weight-strong);
            font-variant-numeric: tabular-nums lining-nums;
            color: var(--muted);
        }
    }

    .block.bibliography {
        font-size: var(--text-sm);
        line-height: 1.55;
        color: var(--muted);

        :global(ul),
        :global(ol) {
            margin: 0;
            padding: 0;
            list-style: none;
        }

        > :global(ul > li),
        > :global(ol > li) {
            margin: 0 0 0.6em;
            padding-left: 1.5em;
            text-indent: -1.5em;
        }

        :global(a) {
            color: inherit;
            text-decoration-color: transparent;
        }

        :global(a:hover) {
            color: var(--link-hover);
            text-decoration-color: currentColor;
        }

        /* the work's title (italic) leads; identifiers trail off */
        :global(cite i) {
            color: var(--text-color);
        }

        :global(a.external::after) {
            display: none;
        }
    }

    /* ---------- figures ---------- */

    /* a single picture (Figure.svelte sizes and sets it) */
    .wiki-images {
        display: flex;
        justify-content: center;
        margin: 2.25rem 0;
    }

    /* ---------- tables ---------- */

    .table-scroll {
        width: fit-content;
        max-width: 100%;
        margin: var(--space-7) auto;
        overflow-x: auto;
        border: 1px solid var(--rule);
        border-radius: var(--radius-sm);
        /* edge shadows appear only while there's more table to scroll to */
        background:
            linear-gradient(to right, var(--page-bg) 30%, transparent) left / 2.5rem 100% no-repeat local,
            linear-gradient(to left, var(--page-bg) 30%, transparent) right / 2.5rem 100% no-repeat local,
            radial-gradient(farthest-side at 0 50%, var(--shadow-color), transparent) left / 0.9rem 100% no-repeat scroll,
            radial-gradient(farthest-side at 100% 50%, var(--shadow-color), transparent) right / 0.9rem 100% no-repeat
                scroll;

        :global(table) {
            margin: 0 !important;
            /* Wikipedia floats small tables (e.g. a historical population) to the side; here they sit in the column.
               A float inside the scroller would hang off its left edge, out of reach of scrolling. */
            float: none !important;
            /* small tables (a few narrow columns) shouldn't read as a sliver down the page */
            min-width: min(20rem, calc(100vw - 3rem));
            border-collapse: collapse;
            font-size: var(--text-sm);
            line-height: 1.45;
            font-variant-numeric: lining-nums tabular-nums;
        }

        /* the frame is the table's outline: a table's own (Wikipedia's toccolours boxes, timelines) would double it.
           Tables inside cells keep theirs. */
        > :global(table) {
            border: none !important;
        }

        /* Tables take the width their content needs (up to the column, then they scroll). Wikipedia's own widths don't
           fit here: fixed ones (15em) were sized for its smaller text, and percentages ("70%") would be a share of this
           wrapper, which itself shrinks to the table, leaving an empty strip beside it. */
        :global(table:is([width], [style*="width:"], [style*="width :"], [style*="width: "])) {
            width: auto !important;
        }

        :global(caption) {
            padding: var(--space-3) var(--space-3) var(--space-2);
            font-weight: var(--weight-strong);
            text-align: left;
            border-bottom: 1px solid var(--rule);
        }

        :global(:is(th, td)) {
            padding: var(--space-2) var(--space-3);
            border: 1px solid var(--rule);
            vertical-align: top;
        }

        /* the wrapper draws the outer frame */
        :global(tr > :first-child) {
            border-left: none;
        }

        :global(tr > :last-child) {
            border-right: none;
        }

        :global(tr:first-child > *) {
            border-top: none;
        }

        :global(tr:last-child > *) {
            border-bottom: none;
        }

        :global(th) {
            background: color-mix(in oklch, var(--secondary) 30%, transparent);
            font-weight: var(--weight-strong);
            text-align: left;
        }

        :global(p) {
            margin: 0;
        }

        /* rules inside a cell: a thin full-width divider, not a heavy bar */
        :global(td hr),
        :global(th hr) {
            height: 0;
            margin: var(--space-2) 0;
            border: none;
            border-top: 1px solid var(--rule);
        }

        /* lists and definitions inside cells sit flush, without the page's indents */
        :global(:is(td, th) :is(ul, ol)) {
            margin: var(--space-1) 0;
            padding-left: 1.1em;
        }

        :global(:is(td, th) dl) {
            margin: 0;
        }

        :global(:is(td, th) dd) {
            margin: 0 0 var(--space-1);
        }
    }

    /* Glaring cell colours (pure blues and reds: club and party colours) calm to the same hue, less saturated. */
    .article-body :global([style*="--light-bg"]:not(.legend-color, .legend-color *)) {
        background: var(--light-bg) !important;
    }

    /*
     * Dark mode: Wikipedia's light cell colours swap for their dark counterparts (--dark-bg, worked out when the article
     * is parsed: same hue, darker; whites become the card colour), and the text on them follows the page's palette.
     * Legend swatches keep their real colour: they're a key, not a background.
     */
    :global([data-scheme="dark"]) {
        .article-body :global([style*="--dark-bg"]:not(.legend-color, .legend-color *)) {
            background: var(--dark-bg) !important;
            color: var(--text-color) !important;
        }

        .article-body :global([style*="--dark-bg"]:not(.legend-color) a) {
            color: inherit !important;
        }

        /* anything coloured that couldn't be converted (gradients, images) keeps dark text, so it stays legible */
        .article-body
            :global(
                :is([bgcolor], [style*="background"]):not([style*="--dark-bg"], [style*="var(--"], [style*="transparent"], [style*="background:none"], [style*="background: none"], [style*="inherit"])
            ) {
            color: oklch(0.25 0.02 var(--hue));
        }
    }
</style>
