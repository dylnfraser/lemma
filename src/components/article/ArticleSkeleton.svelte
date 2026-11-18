<script lang="ts">
    import { pick } from "$lib/voice";
    import ReaderLayout from "../ReaderLayout.svelte";

    let { seed }: { seed: string } = $props();

    // Waiting gets a word after a while: a gentle line at 2s, and an honest one at 6s if Wikipedia is still slow.
    let waited = $state<0 | 1 | 2>(0);
    $effect(() => {
        void seed;
        waited = 0;
        const first = setTimeout(() => (waited = 1), 2000);
        const second = setTimeout(() => (waited = 2), 6000);
        return () => (clearTimeout(first), clearTimeout(second));
    });
    let waitLine = $derived(
        waited === 2
            ? pick(["Still going, Wikipedia is slow today.", "Still going. Wikipedia is taking its time."], seed)
            : pick(["Fetching from Wikipedia…", "Asking Wikipedia…"], seed),
    );

    // Lines per paragraph, and how many entries the placeholder outline shows.
    const PARAGRAPHS = [5, 7, 6, 4];
    const OUTLINE_ENTRIES = 9;

    // Stable, title-seeded widths (as percentages) so the skeleton doesn't jitter between renders.
    let layout = $derived.by(() => {
        let state = 2166136261;
        for (const character of seed) {
            state ^= character.charCodeAt(0);
            state = Math.imul(state, 16777619);
        }
        const random = (min: number, max: number) => {
            state = Math.imul(state, 1664525) + 1013904223;
            return min + ((state >>> 0) % (max - min + 1));
        };

        return {
            // full lines run nearly to the measure; each paragraph's last line stops short
            paragraphs: PARAGRAPHS.map((lines) =>
                Array.from({ length: lines }, (_, i) => (i === lines - 1 ? random(35, 70) : random(92, 100))),
            ),
            outline: Array.from({ length: OUTLINE_ENTRIES }, () => random(40, 85)),
        };
    });
</script>

<!-- Mirrors ArticleView's layout (outline, header, margin infobox, body) so nothing jumps when the article lands. -->
<ReaderLayout>
    {#snippet outline()}
        <div class="outline-skeleton" aria-hidden="true">
            <p class="outline-title">Contents</p>
            <div class="track">
                {#each layout.outline as width}
                    <div class="outline-row"><span class="skeleton bar" style:--width="{width}%"></span></div>
                {/each}
            </div>
        </div>
    {/snippet}

    <div class="article-skeleton" role="status" aria-label="Loading article">
        <div class="header" aria-hidden="true">
            <!-- the real title, where the article's heading will be -->
            <p class="title">{seed}</p>
            <div class="skeleton bar description"></div>
            {#if waited === 0}
                <div class="skeleton bar meta"></div>
            {:else}
                <!-- in place of the action row, the same height, so nothing shifts when it appears -->
                {#key waitLine}<p class="waiting">{waitLine}</p>{/key}
            {/if}
        </div>
        <p class="sr-only" aria-live="polite">{waited > 0 ? waitLine : ""}</p>

        <div class="infobox-skeleton" aria-hidden="true">
            <div class="skeleton bar infobox-title"></div>
            <div class="skeleton infobox-image"></div>
            {#each { length: 6 } as _}
                <div class="infobox-row">
                    <span class="skeleton bar"></span>
                    <span class="skeleton bar"></span>
                </div>
            {/each}
        </div>

        <div class="body" aria-hidden="true">
            {#each layout.paragraphs as lines}
                <div class="paragraph">
                    {#each lines as width}
                        <div class="skeleton bar line" style:--width="{width}%"></div>
                    {/each}
                </div>
            {/each}
        </div>
    </div>
</ReaderLayout>

<style>
    .article-skeleton,
    .outline-skeleton {
        /* no hold-back: it only shows on a cold start or once an article is already slow (the route's load) */
        animation: fade-in var(--dur-enter) var(--ease-out) backwards;
    }

    .article-skeleton {
        position: relative;
    }

    /* a bar paints its strip on ::before (below); everything else paints its own box */
    .skeleton:not(.bar),
    .bar::before {
        background: linear-gradient(
            90deg,
            color-mix(in oklch, var(--secondary) 65%, transparent) 25%,
            color-mix(in oklch, var(--secondary) 35%, var(--page-bg)) 50%,
            color-mix(in oklch, var(--secondary) 65%, transparent) 75%
        );
        background-size: 200% 100%;
        border-radius: var(--radius-sm);

        animation: shimmer 1.4s ease-in-out infinite;
        @media (prefers-reduced-motion: reduce) {
            animation: none;
        }
    }

    /*
     * A bar takes up a whole line box (--line) like the text it stands in for, but only paints a --bar-thick strip in
     * its middle. The strip is its own box rather than a content-box-clipped background: a border-radius on the whole
     * line box would leave the strip with flattened, elliptical ends.
     */
    .bar {
        display: block;
        position: relative;
        width: var(--width, 100%);
        height: var(--line);

        &::before {
            content: "";
            position: absolute;
            inset: calc((var(--line) - var(--bar)) / 2) 0;
            border-radius: var(--radius-pill);
        }
    }

    .waiting {
        height: 1.9rem;
        margin: var(--space-4) 0 0;
        font-size: var(--text-sm);
        font-style: italic;
        line-height: 1.9rem;
        color: var(--muted);
        animation: fade-in var(--dur-slow) var(--ease-out) backwards;
    }

    /* the same boxes as .article-header in ArticleView */
    .header {
        margin: var(--space-6) 0 1.75rem;
        padding-bottom: 1.75rem;
        border-bottom: 1px solid var(--rule);
    }

    /* set exactly like ArticleView's #title */
    .title {
        margin: 0;
        font-family: var(--display-font);
        font-size: var(--text-display);
        font-weight: var(--weight-display-strong);
        line-height: 1.1;
        letter-spacing: -0.01em;
        text-wrap: balance;
        color: var(--text-color);
    }

    .description {
        --line: calc(1.15rem * 1.4);
        --bar: 0.7rem;
        width: min(55%, 17rem);
        margin-top: var(--space-2);
    }

    /* stands in for the row of action pills */
    .meta {
        --line: 1.9rem;
        --bar: 1.9rem;
        width: min(60%, 20rem);
        margin-top: var(--space-4);
    }

    .paragraph {
        margin-bottom: 1.15em;
    }

    .line {
        --line: calc(1em * var(--leading));
        --bar: 0.6em;
    }

    /* the opening paragraph reads as a standfirst on wider screens, as in ArticleContent */
    @media (min-width: 640px) {
        .paragraph:first-child {
            font-size: var(--em-lg);
        }
    }

    /* Only in the right margin, where it can't push the text around; inline, it would shift articles without one. */
    .infobox-skeleton {
        display: none;
    }

    :global(.infobox-in-margin) .infobox-skeleton {
        display: block;
        position: absolute;
        top: 1.5rem;
        left: calc(100% + var(--gap));
        box-sizing: border-box;
        width: min(21rem, var(--side-width));
        padding: var(--space-4);
        border: 1px solid var(--rule);
        border-radius: var(--radius-sm);
        background: color-mix(in oklch, var(--bg-color) 70%, var(--page-bg));
    }

    .infobox-title {
        --line: 1.45rem;
        --bar: 0.9rem;
        width: 60%;
        margin: 0 auto var(--space-3);
    }

    .infobox-image {
        aspect-ratio: 4 / 3;
        margin-bottom: var(--space-3);
        border-radius: var(--media-radius);
    }

    .infobox-row {
        display: grid;
        grid-template-columns: 38% 1fr;
        gap: var(--space-4);
        padding: var(--space-2) 0;
        border-top: 1px solid color-mix(in oklch, var(--rule) 60%, transparent);

        .bar {
            --line: 1.15rem;
            --bar: 0.6rem;
        }

        .bar:first-child {
            width: 80%;
        }
    }

    /* matches the outline in ArticleBreadcrumbs: label, then entries beside a faint rail */
    .outline-title {
        margin: 0 0 0.6rem calc(8px + 1.1rem + 0.2rem);
        font-size: var(--text-xs);
        font-weight: var(--weight-strong);
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--muted);
    }

    .track {
        position: relative;
        /* bars start where the real entries' text does */
        padding-left: calc(8px + 1.1rem + 0.2rem);

        &::before {
            content: "";
            position: absolute;
            top: 0;
            bottom: 0;
            left: 3px;
            width: 1px;
            background: var(--rule);
        }
    }

    .outline-row {
        .bar {
            --line: 1.5rem;
            --bar: 0.6rem;
        }
    }
</style>
