<!--
    @component
    What a page shows when it can't show what was asked for. Laid out like every page (PageHeader): the heading, a line
    of what happened, and what to do next.

    Two kinds get more than words:
      - kind="not-found" with a `subject` (the title asked for): the title struck through in pencil, "Wikipedia doesn't
        have a page by that name, yet.", and "Did you mean…" suggestions from Wikipedia's search, with a pencilled
        "try:" pointing at them.
      - kind="offline": the reader's saved and recently read articles, so there's still somewhere to go.
    `art` is drawn above the heading (the route 404's tilted logo).
-->
<script lang="ts">
    import type { Snippet } from "svelte";
    import { onMount } from "svelte";
    import { fetchPageCards, getSearchPath, searchFullText, type PageCard } from "$lib/api/search";
    import { getArticlePath, LIBRARY_THUMB_WIDTH, resizeWikimediaThumb } from "$lib/article/articleUtils";
    import { library, type LibraryEntry } from "$lib/library.svelte";
    import { pick } from "$lib/voice";
    import Mark from "./hand/Mark.svelte";
    import Button from "./ui/Button.svelte";
    import Label from "./ui/Label.svelte";
    import ListRow from "./ui/ListRow.svelte";
    import PageHeader from "./ui/PageHeader.svelte";

    interface Props {
        heading: string;
        message: string;
        onRetry?: () => void;
        /** Label for the retry action ("Try again", "Give it another go"…). */
        retryLabel?: string;
        kind?: "not-found" | "offline" | "other";
        /** The title that was asked for (a not-found article). */
        subject?: string;
        art?: Snippet;
    }

    let { heading, message, onRetry, retryLabel = "Try again", kind = "other", subject, art }: Props = $props();

    const homeText = pick(["Back to the front page", "Go home", "Start from the front page"]);

    let notFound = $derived(kind === "not-found" && !!subject);

    // ---------- not found: what Wikipedia's search makes of the title ----------

    type Suggestion = { title: string } & PageCard;
    let suggestions = $state<Suggestion[] | null>(null);
    let spelling = $state("");

    onMount(() => {
        if (kind !== "not-found" || !subject) return;
        const controller = new AbortController();
        const query = subject;
        (async () => {
            const search = await searchFullText(query, { limit: 5, signal: controller.signal });
            const titles = search.results.map((result) => result.title);
            if (search.suggestion && !titles.includes(search.suggestion)) titles.unshift(search.suggestion);
            const cards = await fetchPageCards(titles.slice(0, 5), { signal: controller.signal }).catch(() => new Map<string, PageCard>());
            spelling = search.suggestion;
            suggestions = titles.slice(0, 5).map((title) => ({ title, description: "", thumbnail: "", ...cards.get(title) }));
        })().catch(() => (suggestions = []));
        return () => controller.abort();
    });

    // ---------- offline: somewhere to go anyway ----------

    const offlineNow = typeof navigator !== "undefined" && navigator.onLine === false;
    let saved = $derived(library.saved.slice(0, 6));
    let recent = $derived(library.history.filter((entry) => !library.isSaved(entry.title)).slice(0, 5));
</script>

{#snippet row(entry: { title: string; description: string; thumbnail: string })}
    <li>
        <ListRow
            href={getArticlePath(entry.title)}
            title={entry.title}
            description={entry.description}
            thumbnail={entry.thumbnail ? resizeWikimediaThumb(entry.thumbnail, LIBRARY_THUMB_WIDTH) : ""}
        />
    </li>
{/snippet}

<section class="error-state" aria-labelledby="error-heading">
    {#if art}<div class="art">{@render art()}</div>{/if}

    {#if notFound}
        <PageHeader title={subject!} titleId="error-heading" eyebrow={heading} description="Wikipedia doesn't have a page by that name, yet.">
            {#snippet titleContent()}
                <span class="struck">{subject}<Mark name="strike" class="strike" delay={250} /></span>
            {/snippet}
        </PageHeader>
    {:else}
        <PageHeader title={heading} titleId="error-heading" description={message} />
    {/if}

    {#if notFound}
        <div class="suggestions" aria-live="polite">
            {#if suggestions && suggestions.length > 0}
                <Label as="h2">{spelling ? "Did you mean" : "Perhaps one of these"}</Label>
                <ul>
                    {#each suggestions as suggestion (suggestion.title)}
                        {@render row(suggestion)}
                    {/each}
                </ul>
            {:else if suggestions}
                <p class="plain">Nothing close turned up either. It might live under a broader topic.</p>
            {/if}
        </div>
    {/if}

    <div class="actions">
        {#if onRetry}
            <Button variant="filled" size="sm" onclick={onRetry}>{retryLabel}</Button>
        {/if}
        {#if notFound}
            <Button variant="outlined" size="sm" href={getSearchPath(subject!)}>Search for “{subject}”</Button>
        {/if}
        <Button variant="quiet" size="sm" href="/">{homeText}</Button>
    </div>

    {#if kind === "offline" && (saved.length > 0 || recent.length > 0)}
        <div class="offline">
            <p class="lead">
                {offlineNow ? "You're offline. Here's what you saved:" : "While you wait, here's what you saved:"}
            </p>
            {#if saved.length > 0}
                <ul>
                    {#each saved as entry (entry.title)}{@render row(entry)}{/each}
                </ul>
            {/if}
            {#if recent.length > 0}
                <Label as="h2">Recently read</Label>
                <ul>
                    {#each recent as entry (entry.title)}{@render row(entry as LibraryEntry)}{/each}
                </ul>
            {/if}
        </div>
    {/if}
</section>

<style>
    .error-state {
        animation: enter var(--dur-enter) var(--ease-out) backwards;
    }

    .art {
        margin-bottom: var(--space-5);
    }

    /* the asked-for title, with a pencil line through it */
    .struck {
        position: relative;
        display: inline;
        overflow-wrap: anywhere;

        :global(.strike) {
            position: absolute;
            left: -0.1em;
            top: 50%;
            width: calc(100% + 0.2em);
            height: 0.35em;
            translate: 0 -30%;
            --pen-width: 2px;
        }
    }

    .suggestions {
        position: relative;
        max-width: var(--measure);
        margin-top: var(--space-5);

    }

    ul {
        display: grid;
        margin: var(--space-2) 0 0;
        padding: 0;
        list-style: none;
    }

    .plain {
        margin: 0;
        color: var(--muted);
    }

    .actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-3);
        margin-top: var(--space-6);
    }

    .offline {
        max-width: var(--measure);
        margin-top: var(--space-7);
        padding-top: var(--space-5);
        border-top: 1px solid var(--rule);

        .lead {
            margin: 0 0 var(--space-2);
        }

        :global(.eyebrow) {
            display: block;
            margin-top: var(--space-5);
        }
    }
</style>
