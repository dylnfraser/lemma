<script lang="ts">
    import type { Assessment } from "$lib/api/wikipedia";
    import { SOURCE_KINDS, SOURCE_LABELS, percentOf, totalSources, type SourceMix } from "$lib/article/sources";
    import Icon from "../icons/Icon.svelte";

    // Above the reference list, how far to trust the article: Wikipedia's own rating, how many sources it cites and of
    // what kind (one bar and a key; each reference below carries the same label and colour), and the claims its editors
    // have flagged as needing a source.
    interface Props {
        sources: SourceMix;
        assessment?: Assessment | null;
        /** Ids of the claims flagged as needing a source, in reading order. */
        claims?: string[];
        onJump?: (id: string) => void;
        /** Whether the reference list it sums up is open: folded, only the summary line and the bar show. */
        expanded?: boolean;
    }

    let { sources, assessment = null, claims = [], onJump, expanded = true }: Props = $props();

    const RATINGS = {
        featured: { icon: "star", label: "Featured article", help: "One of Wikipedia's best articles, as judged by its editors" },
        good: { icon: "badge-check", label: "Good article", help: "Meets Wikipedia's good article criteria, as reviewed by its editors" },
    } as const;

    // each press goes to the next flagged claim, round and round
    let nextClaim = 0;
    function goToNextClaim() {
        onJump?.(claims[nextClaim % claims.length]);
        nextClaim++;
    }

    let total = $derived(totalSources(sources));
    let kinds = $derived(
        SOURCE_KINDS.filter((kind) => sources[kind] > 0).map((kind) => ({
            kind,
            count: sources[kind],
            percent: percentOf(sources[kind], total),
        })),
    );
</script>

<div class="source-mix" role="group" aria-label="About the sources">
    <div class="summary">
        {#if assessment}
            <span class="rating" title={RATINGS[assessment].help}>
                <Icon name={RATINGS[assessment].icon} size="0.95em" />{RATINGS[assessment].label}
            </span>
        {/if}
        <span class="total">{total.toLocaleString()} {total === 1 ? "source" : "sources"}</span>
        {#if claims.length > 0 && onJump}
            <button
                type="button"
                class="flags"
                title="Claims Wikipedia's editors have flagged as needing a source: go to the next one"
                onclick={goToNextClaim}
            >
                {claims.length}
                {claims.length === 1 ? "citation" : "citations"} needed
            </button>
        {/if}
    </div>
    <!-- the bar and key compare kinds of source: with only one kind there's nothing to compare, and a single solid bar
         just looks like a scrollbar -->
    {#if kinds.length > 1}
        <div class="bar" aria-hidden="true">
            {#each kinds as { kind, count } (kind)}
                <span class="{kind}" style:flex-grow={count}></span>
            {/each}
        </div>
    {/if}
    {#if expanded && kinds.length > 1}
    <!-- plain elements: the article's own list and paragraph styles would reach a <ul> or <p> in here -->
    <div class="key" role="list">
        {#each kinds as { kind, count, percent } (kind)}
            <span class="item {kind}" role="listitem">
                <span class="dot" aria-hidden="true"></span>{SOURCE_LABELS[kind]}
                <span class="count">{count.toLocaleString()} · {percent}</span>
            </span>
        {/each}
    </div>
    <div class="note">Of {total.toLocaleString()} cited sources, judged from each citation's type and where it links</div>
    {:else}
        <span class="sr-only">{kinds.map(({ kind, percent }) => `${SOURCE_LABELS[kind]} ${percent}`).join(", ")}</span>
    {/if}
</div>

<style>
    .source-mix {
        margin: var(--space-1) 0 var(--space-5);
        font-size: var(--text-sm);
    }

    .summary {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-1) var(--space-4);
        margin-bottom: var(--space-3);

        > * {
            display: inline-flex;
            align-items: center;
            gap: var(--space-1);
        }
    }

    .total {
        font-weight: var(--weight-strong);
    }

    .rating {
        font-weight: var(--weight-strong);
    }

    .flags {
        padding: 0;
        border: none;
        background: none;
        font: inherit;
        color: color-mix(in oklch, var(--danger) 70%, var(--muted));
        cursor: pointer;
        text-decoration: underline;
        text-decoration-color: transparent;
        text-underline-offset: 0.2em;
        transition: text-decoration-color var(--dur-base) var(--ease-out);

        &:hover {
            text-decoration-color: color-mix(in oklch, currentColor 45%, transparent);
        }
    }

    .bar {
        display: flex;
        gap: 2px;
        height: 0.3rem;
        overflow: hidden;
        border-radius: var(--radius-pill);

        span {
            flex: 0 0 0;
            min-width: 3px;
            background: var(--source-color);
        }
    }

    .key {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-1) var(--space-4);
        margin-top: var(--space-2);
    }

    .item {
        display: inline-flex;
        align-items: center;
        gap: var(--space-2);
        font-weight: var(--weight-strong);
    }

    .dot {
        width: 0.5rem;
        height: 0.5rem;
        border-radius: 50%;
        background: var(--source-color);
    }

    .count {
        font-weight: var(--weight-regular);
        color: var(--muted);
        font-variant-numeric: tabular-nums;
    }

    .note {
        margin-top: var(--space-2);
        font-size: var(--text-xs);
        color: var(--muted);
    }

    .academic {
        --source-color: var(--source-academic);
    }

    .book {
        --source-color: var(--source-book);
    }

    .news {
        --source-color: var(--source-news);
    }

    .government {
        --source-color: var(--source-government);
    }

    .web {
        --source-color: var(--source-web);
    }
</style>
