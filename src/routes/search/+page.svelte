<script lang="ts">
    import { fetchPageCards, getSearchPath, searchFullText, type FullTextResult, type PageCard } from "$lib/api/search";
    import { WikipediaError } from "$lib/api/wikipedia";
    import { getArticlePath } from "$lib/article/articleUtils";
    import { matchParts } from "$lib/search/highlight";
    import { pick } from "$lib/voice";
    import Button from "../../components/ui/Button.svelte";
    import ListRow from "../../components/ui/ListRow.svelte";
    import ErrorState from "../../components/ErrorState.svelte";
    import ReaderLayout from "../../components/ReaderLayout.svelte";
    import Searchbar from "../../components/search/Searchbar.svelte";

    let { data } = $props();

    type Status = "idle" | "loading" | "ready" | "error";

    let status = $state<Status>("idle");
    let results = $state.raw<FullTextResult[]>([]);
    let cards = $state.raw(new Map<string, PageCard>());
    let total = $state(0);
    let suggestion = $state("");
    // When the query finds nothing but Wikipedia suggests a spelling, results are shown for the suggestion instead.
    let shownQuery = $state("");
    let nextOffset = $state<number | null>(null);
    let loadingMore = $state(false);
    let moreFailed = $state(false);
    let request: AbortController | undefined;
    let attempt = $state(0);
    let busy = $state(false);

    const numberFormat = new Intl.NumberFormat("en");

    /** Descriptions and thumbnails are a nicety: a failure leaves results as they are. */
    async function addCards(page: FullTextResult[], signal: AbortSignal) {
        try {
            const fetched = await fetchPageCards(
                page.map((result) => result.title),
                { signal },
            );
            cards = new Map([...cards, ...fetched]);
        } catch {
            /* keep the plain results */
        }
    }

    // A new query (or a retry) starts over; leaving or searching again aborts what's in flight.
    $effect(() => {
        const query = data.query;
        void attempt;
        request?.abort();
        results = [];
        cards = new Map();
        nextOffset = null;
        suggestion = "";
        shownQuery = query;
        moreFailed = false;
        if (!query) {
            status = "idle";
            return;
        }

        const controller = new AbortController();
        request = controller;
        status = "loading";

        searchFullText(query, { signal: controller.signal })
            .then(async (first) => {
                let search = first;
                if (first.results.length === 0 && first.suggestion) {
                    search = await searchFullText(first.suggestion, { signal: controller.signal });
                    if (search.results.length > 0) shownQuery = first.suggestion;
                    else search = first;
                }
                if (controller.signal.aborted) return;
                results = search.results;
                total = search.total;
                suggestion = search.suggestion;
                nextOffset = search.nextOffset;
                status = "ready";
                addCards(search.results, controller.signal);
            })
            .catch((error) => {
                if (controller.signal.aborted) return;
                busy = error instanceof WikipediaError && error.kind === "busy";
                status = "error";
            });

        return () => controller.abort();
    });

    async function loadMore() {
        if (nextOffset === null || loadingMore || !request) return;
        const signal = request.signal;
        loadingMore = true;
        moreFailed = false;
        try {
            const search = await searchFullText(shownQuery, { offset: nextOffset, signal });
            if (signal.aborted) return;
            // pages can overlap as Wikipedia's index shifts; never list an article twice
            const seen = new Set(results.map((result) => result.title));
            const fresh = search.results.filter((result) => !seen.has(result.title));
            results = [...results, ...fresh];
            nextOffset = search.nextOffset;
            addCards(fresh, signal);
        } catch {
            if (!signal.aborted) moreFailed = true;
        } finally {
            loadingMore = false;
        }
    }

    const idleHint = pick([
        "Search the text of every Wikipedia article. Results appear as you type; press Enter to open one.",
        "Every word of every Wikipedia article, searchable. Type above; Enter opens the top result.",
    ]);
    let nothingFound = $derived(
        pick(
            [
                "Nothing by that name. Try fewer words, or check the spelling.",
                "No article mentions that. Fewer or broader words might find something.",
                "Wikipedia came back empty. Try a different spelling or a broader topic.",
            ],
            data.query,
        ),
    );

    const skeletonWidths = [92, 78, 85, 70, 88, 64];
</script>

<svelte:head>
    <title>{data.query ? `${data.query} — Search` : "Search"} • Lemma</title>
    <meta name="robots" content="noindex" />
</svelte:head>

<ReaderLayout>
    <h1 class="sr-only">Search results</h1>

    <div class="search-slot">
        {#key data.query}
            <Searchbar initialQuery={data.query} suggestInitialQuery={false} autofocus={!data.query} />
        {/key}
    </div>

    {#if status === "idle"}
        <p class="hint">{idleHint}</p>
    {:else if status === "error"}
        <div class="error">
            <ErrorState
                heading={busy ? "Wikipedia needs a breather" : "Search hit a snag"}
                message={busy
                    ? `Wikipedia is fielding a lot of requests right now and asked us to slow down for a moment. Give it a few seconds, then search for “${data.query}” again.`
                    : `We couldn't reach Wikipedia to search for “${data.query}”. It might be your connection, or a blip on their end. Give it another go in a moment.`}
                retryLabel="Search again"
                onRetry={() => attempt++}
            />
        </div>
    {:else}
        <div class="summary" aria-live="polite">
            {#if status === "loading"}
                <span class="skeleton bar" style:--width="14rem"></span>
            {:else}
                {#if shownQuery !== data.query}
                    <p class="suggestion">Showing results for <a href={getSearchPath(shownQuery)}><i>{shownQuery}</i></a></p>
                    <p class="count">
                        No results for “<b>{data.query}</b>” · {numberFormat.format(total)}
                        {total === 1 ? "result" : "results"} for the suggestion
                    </p>
                {:else}
                    <p class="count">
                        {#if total > 0}
                            {numberFormat.format(total)} {total === 1 ? "result" : "results"} for “<b>{data.query}</b>”
                        {:else}
                            No results for “<b>{data.query}</b>”
                        {/if}
                    </p>
                {/if}
                {#if suggestion && shownQuery === data.query}
                    <p class="suggestion">
                        Did you mean <a href={getSearchPath(suggestion)}><i>{suggestion}</i></a>?
                    </p>
                {/if}
                <p class="exact">
                    <a href={getArticlePath(data.query)}>Go to the article titled “{data.query}”</a>
                </p>
            {/if}
        </div>

        {#if status === "loading"}
            <div class="results" role="status" aria-label="Searching">
                {#each skeletonWidths as width}
                    <div class="row skeleton-row" aria-hidden="true">
                        <span class="skeleton bar title-bar" style:--width="{width * 0.45}%"></span>
                        <span class="skeleton bar" style:--width="{width}%"></span>
                        <span class="skeleton bar" style:--width="{width * 0.7}%"></span>
                    </div>
                {/each}
            </div>
        {:else if results.length > 0}
            <ol class="results">
                {#each results as result, i (result.title)}
                    {@const card = cards.get(result.title)}
                    <li class="row" style:--i={i % 20}>
                        <ListRow
                            class="search-result"
                            href={getArticlePath(result.title)}
                            title={result.title}
                            description={card?.description}
                            thumbnail={card?.thumbnail}
                        >
                            {#snippet titleContent()}{#each matchParts(result.title, shownQuery) as part}{#if part.match}<mark>{part.text}</mark>{:else}{part.text}{/if}{/each}{/snippet}
                            {#if result.snippet}<span class="snippet">…{@html result.snippet}…</span>{/if}
                            {#snippet meta()}{#if result.wordCount}{numberFormat.format(result.wordCount)} words{/if}{/snippet}
                        </ListRow>
                    </li>
                {/each}
            </ol>

            {#if nextOffset !== null}
                <div class="more">
                    <Button variant="outlined" aria-busy={loadingMore} disabled={loadingMore} onclick={loadMore}>
                        {loadingMore ? "Fetching more…" : moreFailed ? "Couldn't load more. Try again" : "More results"}
                    </Button>
                </div>
            {/if}
        {:else}
            <div class="empty">
                <p>{nothingFound}</p>
            </div>
        {/if}
    {/if}
</ReaderLayout>

<style>
    .search-slot {
        margin: var(--space-6) 0 var(--space-6);
        /* the bar's own entrance animation stays; it fills the reading column */
        :global(.search) {
            width: 100%;
        }
    }

    .hint,
    .empty p {
        color: var(--muted);
        font-size: var(--text-base);
        text-wrap: pretty;
    }

    .error {
        padding-top: 8vh;
    }

    .summary {
        display: grid;
        gap: var(--space-1);
        padding-bottom: var(--space-4);
        margin-bottom: var(--space-2);
        border-bottom: 1px solid var(--rule);
        font-size: var(--text-sm);
        line-height: 1.5;
        color: var(--muted);

        p {
            margin: 0;
            font-size: inherit;
        }

        b {
            color: var(--text-color);
            font-weight: var(--weight-strong);
        }
    }

    .suggestion {
        font-size: var(--text-base) !important;
        color: var(--text-color);

        a {
            font-weight: var(--weight-strong);
        }
    }

    .exact a {
        color: inherit;
    }

    .results {
        display: grid;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .row {
        padding: var(--space-2) 0;
        border-bottom: 1px solid color-mix(in oklch, var(--rule) 60%, transparent);

        /* a short cascade; "More results" pages cascade from their own first row (--i counts within each page) */
        animation: enter var(--dur-enter) var(--ease-out) backwards;
        animation-delay: min(min(var(--i), 8) * var(--stagger), var(--stagger-max));
        @media (prefers-reduced-motion: reduce) {
            animation: none;
        }
    }

    /* a full-text result: the list row, with room for the passage that matched */
    .results :global(.list-row.search-result) {
        --list-thumb: 4rem;
        align-items: flex-start;
    }

    .results :global(.search-result .title) {
        font-size: var(--text-lg);
    }

    /* the letters of the title that match the search, in the accent */
    .results :global(.search-result .title mark) {
        background: none;
        color: var(--accent);
    }

    .snippet {
        display: block;
        font-size: var(--text-sm);
        line-height: 1.55;
        text-wrap: pretty;
        color: var(--muted);

        :global(mark) {
            background: none;
            color: var(--text-color);
            font-weight: var(--weight-strong);
        }
    }

    .more {
        display: flex;
        justify-content: center;
        margin-top: var(--space-6);
    }

    /* loading placeholders, in the reader's skeleton style */
    .skeleton-row {
        display: grid;
        gap: var(--space-1);
        padding-block: var(--space-4);
        animation-delay: 120ms;
    }

    .bar {
        display: block;
        width: var(--width, 100%);
        height: 0.6rem;
        margin: var(--space-1) 0;
        border-radius: var(--radius-pill);
        background: linear-gradient(
            90deg,
            color-mix(in oklch, var(--secondary) 65%, transparent) 25%,
            color-mix(in oklch, var(--secondary) 35%, var(--page-bg)) 50%,
            color-mix(in oklch, var(--secondary) 65%, transparent) 75%
        );
        background-size: 200% 100%;
        animation: shimmer 1.4s ease-in-out infinite;

        @media (prefers-reduced-motion: reduce) {
            animation: none;
        }
    }

    .title-bar {
        height: 0.9rem;
        margin-bottom: var(--space-2);
    }

</style>
