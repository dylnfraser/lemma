<script lang="ts">
    import { goto } from "$app/navigation";
    import { page } from "$app/state";
    import { onMount } from "svelte";
    import { prefersReducedMotion } from "svelte/motion";
    import { getSearchPath } from "$lib/api/search";
    import { searchArticles, WikipediaError, type WikipediaSearchResult } from "$lib/api/wikipedia";
    import { getArticlePath } from "$lib/article/articleUtils";
    import { preventMouseFocus } from "$lib/focus";
    import { library } from "$lib/library.svelte";
    import { pop } from "$lib/motion";
    import { recentSearches } from "$lib/search/recentSearches.svelte";
    import { isTypingTarget } from "$lib/search/searchOverlay.svelte";
    import { trail } from "$lib/trail.svelte";
    import Label from "../ui/Label.svelte";
    import ListRow from "../ui/ListRow.svelte";
    import SearchIcon from "../icons/SearchIcon.svelte";
    import Icon from "../icons/Icon.svelte";
    import Result from "./Result.svelte";

    interface Props {
        autofocus?: boolean;
        initialQuery?: string;
        /** Fetch suggestions for `initialQuery` straight away (off for the search page, which already shows results). */
        suggestInitialQuery?: boolean;
        onDismiss?: () => void;
        /** Show the "/" shortcut in the empty field (for pages where the shortcut focuses this bar). */
        shortcutHint?: boolean;
        /** Titles cycled through the placeholder ("Try Ramayana") while the field is idle. */
        suggestions?: readonly string[];
    }

    let {
        autofocus = false,
        initialQuery = "",
        suggestInitialQuery = true,
        onDismiss,
        shortcutHint = false,
        suggestions = [],
    }: Props = $props();

    const debounceMs = 200;
    const uid = $props.id();
    const listboxId = `${uid}-results`;
    const optionId = (index: number) => `${uid}-option-${index}`;

    let inputBox: HTMLInputElement;
    // svelte-ignore state_referenced_locally
    let query = $state(initialQuery);
    let results = $state<WikipediaSearchResult[]>([]);
    let isLoading = $state(false);
    let errorMessage = $state("");
    let activeIndex = $state(-1);
    let searchedQuery = $state("");
    let debounceTimer: ReturnType<typeof setTimeout>;
    let activeRequest: AbortController | undefined;

    let trimmedQuery = $derived(query.trim());
    let focused = $state(false);

    // with nothing typed: recent searches, then the trail (or recent history), minus the current page
    const RECENT = 3;
    let recentQueries = $derived(recentSearches.queries.slice(0, RECENT));
    let recentArticles = $derived.by(() => {
        const here = page.url.pathname;
        const fromTrail = [...trail.titles].reverse();
        const titles = (fromTrail.length > 0 ? fromTrail : library.history.map((entry) => entry.title))
            .filter((title) => getArticlePath(title) !== here)
            .slice(0, RECENT);
        return titles.map(
            (title) =>
                library.history.find((entry) => entry.title === title) ?? { title, description: "", thumbnail: "" },
        );
    });
    let recentFromTrail = $derived(trail.titles.length > 0);
    let showRecent = $derived(focused && !trimmedQuery && recentQueries.length + recentArticles.length > 0);

    let showPanel = $derived(
        showRecent || (trimmedQuery.length > 0 && (isLoading || !!errorMessage || !!searchedQuery)),
    );
    // Previous results stay visible while the next query loads so the list doesn't flicker on every keystroke.
    // The last option is always "Search all of Wikipedia", so there's something to choose even with no title matches.
    let showOptions = $derived(showRecent || (showPanel && !errorMessage && !!searchedQuery));
    let searchAllIndex = $derived(results.length);
    let lastIndex = $derived(showRecent ? recentQueries.length + recentArticles.length - 1 : searchAllIndex);

    function rememberQuery() {
        if (trimmedQuery) recentSearches.add(trimmedQuery);
    }

    function useRecent(recent: string) {
        query = recent;
        clearTimeout(debounceTimer);
        activeIndex = -1;
        search(recent);
        inputBox?.focus();
    }

    function removeRecent(recent: string) {
        const index = recentQueries.indexOf(recent);
        recentSearches.remove(recent);
        // keep the highlight on the same row after removal
        if (activeIndex > lastIndex) activeIndex = lastIndex;
        else if (index < activeIndex) activeIndex--;
    }

    // placeholder typewriter; stops on focus or input. Reduced motion swaps whole titles, less often
    const PLACEHOLDER = "Search Wikipedia";
    let placeholder = $state(PLACEHOLDER);
    let idle = $derived(!focused && query === "");
    let ideas = $derived(suggestions.filter((title) => title.length <= 30));

    $effect(() => {
        placeholder = PLACEHOLDER;
        if (!idle || ideas.length === 0) return;
        const titles = ideas;
        const still = prefersReducedMotion.current;
        let timer: ReturnType<typeof setTimeout>;
        let next = 0;

        const show = () => {
            if (document.hidden) {
                timer = setTimeout(show, 2000);
                return;
            }
            const text = `Try ${titles[next++ % titles.length]}`;
            if (still) {
                placeholder = text;
                timer = setTimeout(show, 9000);
                return;
            }
            let typed = 4; // skip "Try "
            const type = () => {
                placeholder = text.slice(0, ++typed);
                timer = typed < text.length ? setTimeout(type, 45 + Math.random() * 50) : setTimeout(show, 3200);
            };
            type();
        };
        timer = setTimeout(show, 2500);
        return () => clearTimeout(timer);
    });

    let slashDown = $state(false);
    function handleWindowKey(event: KeyboardEvent) {
        if (!shortcutHint || event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
        if (event.type === "keydown" && isTypingTarget(event.target) && event.target !== inputBox) return;
        slashDown = event.type === "keydown";
    }

    function clearQuery() {
        query = "";
        clearTimeout(debounceTimer);
        clearResults();
        inputBox?.focus();
    }

    export function focus() {
        inputBox?.focus();
        inputBox?.select();
    }

    function clearResults() {
        activeRequest?.abort();
        results = [];
        activeIndex = -1;
        errorMessage = "";
        isLoading = false;
        searchedQuery = "";
    }

    function scheduleSearch() {
        clearTimeout(debounceTimer);

        if (!trimmedQuery) {
            clearResults();
            return;
        }

        const nextQuery = trimmedQuery;
        debounceTimer = setTimeout(() => search(nextQuery), debounceMs);
    }

    async function search(searchQuery: string) {
        activeRequest?.abort();
        const request = new AbortController();
        activeRequest = request;
        isLoading = true;
        errorMessage = "";

        try {
            results = await searchArticles(searchQuery, { signal: request.signal });
            // with no title matches, the "search all" option is the natural choice
            activeIndex = 0;
            searchedQuery = searchQuery;
        } catch (error) {
            if (request.signal.aborted) return;
            results = [];
            activeIndex = -1;
            errorMessage =
                error instanceof WikipediaError && error.kind === "busy"
                    ? "Wikipedia's busy for a moment. Keep typing, or try again shortly."
                    : "Couldn't load results. Try again.";
        } finally {
            if (activeRequest === request) isLoading = false;
        }
    }

    async function openArticle(title: string) {
        const trimmedTitle = title.trim();
        if (!trimmedTitle) return;

        clearTimeout(debounceTimer);
        activeRequest?.abort();
        rememberQuery();
        // the overlay goes as soon as the choice is made (as clicking a result does), not once the article arrives
        onDismiss?.();
        await goto(getArticlePath(trimmedTitle));
    }

    async function searchEverything() {
        if (!trimmedQuery) return;
        clearTimeout(debounceTimer);
        activeRequest?.abort();
        rememberQuery();
        onDismiss?.();
        await goto(getSearchPath(trimmedQuery));
    }

    // The top suggestion, when it starts with what's been typed: its remaining letters show faintly after the caret
    // (Tab or → takes them), and its picture takes the search icon's place.
    let top = $derived(results[0]);
    let completion = $derived(
        top && query && top.title.toLowerCase().startsWith(query.toLowerCase()) ? top.title.slice(query.length) : "",
    );
    // a long query scrolls inside the field, where the faint ending would no longer line up
    let overflowing = $state(false);

    function acceptCompletion(): boolean {
        if (!completion || !inputBox || inputBox.selectionStart !== query.length) return false;
        query = top!.title;
        activeIndex = 0;
        scheduleSearch();
        return true;
    }

    function handleKeydown(event: KeyboardEvent) {
        if ((event.key === "Tab" && !event.shiftKey) || event.key === "ArrowRight") {
            if (acceptCompletion()) event.preventDefault();
            return;
        }
        if (showRecent) {
            handleRecentKeydown(event);
            return;
        }
        if (event.key === "Enter") {
            event.preventDefault();
            if (showOptions && activeIndex === searchAllIndex) searchEverything();
            // before suggestions arrive, Enter treats the query as a title (the article page offers search if it isn't one)
            else openArticle(results[activeIndex]?.title ?? query);
        } else if (event.key === "ArrowDown") {
            event.preventDefault();
            if (showOptions) activeIndex = Math.min(activeIndex + 1, searchAllIndex);
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            if (showOptions) activeIndex = Math.max(activeIndex - 1, 0);
        } else if (event.key === "Escape") {
            // handled here: the page's other layers leave this press alone
            event.preventDefault();
            if (onDismiss) {
                onDismiss();
            } else {
                query = "";
                clearResults();
            }
        }
    }

    function handleRecentKeydown(event: KeyboardEvent) {
        const recent = recentQueries[activeIndex];
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            activeIndex =
                event.key === "ArrowDown" ? Math.min(activeIndex + 1, lastIndex) : Math.max(activeIndex - 1, -1);
        } else if (event.key === "Enter" && activeIndex >= 0) {
            event.preventDefault();
            if (recent !== undefined) useRecent(recent);
            else openArticle(recentArticles[activeIndex - recentQueries.length].title);
        } else if ((event.key === "Delete" || (event.key === "Backspace" && event.shiftKey)) && recent !== undefined) {
            event.preventDefault();
            removeRecent(recent);
        } else if (event.key === "Escape") {
            event.preventDefault();
            if (onDismiss) onDismiss();
            else inputBox?.blur();
        }
    }

    $effect(() => {
        if (showRecent) activeIndex = -1;
    });

    onMount(() => {
        if (autofocus) focus();
        if (trimmedQuery && suggestInitialQuery) search(trimmedQuery);

        return () => {
            clearTimeout(debounceTimer);
            activeRequest?.abort();
        };
    });
</script>

<svelte:window onkeydown={handleWindowKey} onkeyup={handleWindowKey} onblur={() => (slashDown = false)} />

<div
    class="search"
    class:open={showPanel}
    onfocusin={() => (focused = true)}
    onfocusout={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) focused = false;
    }}
>
    <div class="searchbar">
        <span class="search-icon" class:loading={isLoading} class:has-thumb={!!(completion && top?.thumbnail)}>
            <SearchIcon />
            {#if completion && top?.thumbnail}
                {#key top.thumbnail}
                    <img class="top-thumb" src={top.thumbnail} alt="" transition:pop={{ start: 0.7 }} />
                {/key}
            {/if}
        </span>
        <span class="field">
            <input
                bind:this={inputBox}
                bind:value={query}
                oninput={() => {
                    overflowing = !!inputBox && inputBox.scrollWidth > inputBox.clientWidth;
                    scheduleSearch();
                }}
                onkeydown={handleKeydown}
                type="search"
                role="combobox"
                {placeholder}
                aria-label="Search Wikipedia articles"
                aria-autocomplete="list"
                aria-controls={listboxId}
                aria-expanded={showOptions}
                aria-activedescendant={showOptions && activeIndex >= 0 ? optionId(activeIndex) : undefined}
                autocomplete="off"
                spellcheck="false"
            />
            {#if completion && !overflowing}
                <span class="ghost" aria-hidden="true"><span class="typed">{query}</span>{completion}</span>
            {/if}
        </span>
        {#if query}
            <button
                type="button"
                class="clear"
                aria-label="Clear search"
                onmousedown={preventMouseFocus}
                onclick={clearQuery}
            >
                <Icon name="x" size="0.75rem" />
            </button>
        {:else if shortcutHint}
            <kbd class="shortcut-hint" class:pressed={slashDown} aria-hidden="true" title="Press / to search">/</kbd>
        {/if}
    </div>

    <div class="results" class:open={showPanel}>
        {#if showPanel && !showRecent}
            {#if isLoading && results.length === 0}
                <p class="status" role="status">
                    <span class="status-icon"><span class="spinner"></span></span>
                    <span>Searching Wikipedia…</span>
                </p>
            {:else if errorMessage}
                <p class="status error" role="alert">
                    <span class="status-icon">!</span>
                    <span>{errorMessage}</span>
                </p>
            {:else if results.length === 0 && !isLoading}
                <p class="status no-titles" role="status">
                    <span>No article titles match “<b>{searchedQuery}</b>”</span>
                </p>
            {/if}
        {/if}

        <div
            id={listboxId}
            role="listbox"
            aria-label={showRecent ? "Recent searches and articles" : "Search results"}
            hidden={!showOptions}
        >
            {#if showRecent}
                {#if recentQueries.length > 0}
                    <div class="group" role="group" aria-labelledby="{uid}-recent">
                        <div class="group-head">
                            <Label id="{uid}-recent">Recent searches</Label>
                            <button
                                type="button"
                                class="clear-recent"
                                tabindex="-1"
                                onmousedown={(event) => event.preventDefault()}
                                onclick={() => recentSearches.clear()}
                            >
                                Clear
                            </button>
                        </div>
                        {#each recentQueries as recent, i (recent)}
                            <!-- svelte-ignore a11y_click_events_have_key_events (the field handles the keys: arrows, Enter, Delete) -->
                            <div
                                id={optionId(i)}
                                class="recent"
                                class:active={i === activeIndex}
                                role="option"
                                aria-selected={i === activeIndex}
                                tabindex="-1"
                                onmousedown={(event) => event.preventDefault()}
                                onpointermove={() => (activeIndex = i)}
                                onclick={() => useRecent(recent)}
                            >
                                <span class="recent-icon" aria-hidden="true">
                                    <Icon name="history" size="0.875rem" />
                                </span>
                                <span class="recent-text">{recent}</span>
                                <button
                                    type="button"
                                    class="remove"
                                    tabindex="-1"
                                    aria-label="Remove “{recent}” from recent searches"
                                    title="Remove (Shift+Delete)"
                                    onmousedown={(event) => event.preventDefault()}
                                    onclick={(event) => {
                                        event.stopPropagation();
                                        removeRecent(recent);
                                    }}
                                >
                                    <Icon name="x" size="0.75rem" />
                                </button>
                            </div>
                        {/each}
                    </div>
                {/if}
                {#if recentArticles.length > 0}
                    <div class="group" role="group" aria-labelledby="{uid}-trail">
                        <div class="group-head">
                            <Label id="{uid}-trail">{recentFromTrail ? "On your trail" : "Recently read"}</Label>
                        </div>
                        {#each recentArticles as article, j (article.title)}
                            {@const i = recentQueries.length + j}
                            <ListRow
                                id={optionId(i)}
                                class="res{i === activeIndex ? ' active' : ''}"
                                href={getArticlePath(article.title)}
                                title={article.title}
                                description={article.description}
                                thumbnail={article.thumbnail}
                                role="option"
                                aria-selected={i === activeIndex}
                                tabindex={-1}
                                onpointermove={() => (activeIndex = i)}
                                onclick={onDismiss}
                            />
                        {/each}
                    </div>
                {/if}
            {:else if showOptions}
                {#each results as result, i (result.title)}
                    <Result
                        id={optionId(i)}
                        title={result.title}
                        query={searchedQuery}
                        desc={result.description}
                        imgsrc={result.thumbnail}
                        href={getArticlePath(result.title)}
                        active={i === activeIndex}
                        onhover={() => (activeIndex = i)}
                        onselect={() => {
                            rememberQuery();
                            onDismiss?.();
                        }}
                    />
                {/each}
                <a
                    id={optionId(searchAllIndex)}
                    class="search-all"
                    class:active={activeIndex === searchAllIndex}
                    href={getSearchPath(searchedQuery)}
                    role="option"
                    aria-selected={activeIndex === searchAllIndex}
                    tabindex="-1"
                    onpointermove={() => (activeIndex = searchAllIndex)}
                    onclick={() => {
                        rememberQuery();
                        onDismiss?.();
                    }}
                >
                    <span class="search-all-icon" aria-hidden="true"><SearchIcon size={18} /></span>
                    <span class="search-all-text">Search all of Wikipedia for “<b>{searchedQuery}</b>”</span>
                    <kbd class="enter" aria-hidden="true"><Icon name="corner-down-left" size="0.75rem" /></kbd>
                </a>
            {/if}
        </div>

        {#if showPanel}
            <div class="hints" aria-hidden="true">
                {#if showOptions}<span>
                        <kbd><Icon name="arrow-up" /></kbd><kbd><Icon name="arrow-down" /></kbd> navigate
                    </span>{/if}
                {#if showRecent && activeIndex >= 0 && activeIndex < recentQueries.length}<span>
                        <kbd>shift</kbd><kbd>del</kbd> remove
                    </span>{/if}
                <span><kbd><Icon name="corner-down-left" /></kbd> open</span>
                <span><kbd>esc</kbd> {onDismiss || showRecent ? "close" : "clear"}</span>
            </div>
        {/if}
    </div>
</div>

<style>
    /* One card: the search field on top, results growing out beneath it. */
    .search {
        position: relative;
        width: min(55ch, 100%);
        margin-inline: auto;
        overflow: hidden;
        background: var(--bg-color);
        border: 1px solid var(--rule);
        border-radius: var(--radius-md);
        box-shadow: var(--shadow-1);
        transition:
            border-color var(--dur-fast) ease,
            box-shadow var(--dur-base) var(--ease-out);

        animation: enter var(--dur-enter) var(--ease-out) backwards;
        @media (prefers-reduced-motion: reduce) {
            animation: none;
        }

        &:focus-within {
            border-color: var(--secondary);
            box-shadow: var(--shadow-2);
        }
    }

    .searchbar {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        height: 44px;
        padding: 0 var(--space-2) 0 var(--search-inset, var(--space-3));
        box-sizing: border-box;
    }

    .search-icon {
        position: relative;
        display: grid;
        flex: none;
        color: var(--muted);

        :global(svg) {
            transition: opacity var(--dur-fast) ease;
        }

        /* spinner that takes the icon's place while a search is in flight */
        &::after {
            content: "";
            position: absolute;
            inset: 4px;
            /* the same stroke as the results' spinner */
            border: 1.5px solid currentColor;
            border-right-color: transparent;
            border-radius: 50%;
            opacity: 0;
            transition: opacity var(--dur-fast) ease;
            animation: spin 0.7s linear infinite;

            @media (prefers-reduced-motion: reduce) {
                animation: none;
                border-style: dotted;
                border-right-color: currentColor;
            }
        }

        /* only for searches slow enough to notice: quick responses never swap the icon */
        &.loading {
            :global(svg) {
                opacity: 0;
                transition-delay: 150ms;
            }

            &::after {
                opacity: 1;
                transition-delay: 150ms;
            }
        }
    }

    @keyframes spin {
        to {
            rotate: 1turn;
        }
    }

    /* the input with its faint completion laid over it, letter for letter */
    .field {
        position: relative;
        display: flex;
        flex: 1;
        min-width: 0;
    }

    .ghost {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        overflow: hidden;
        font: inherit;
        font-size: var(--text-fixed);
        line-height: 1;
        white-space: pre;
        color: var(--faint);
        pointer-events: none;
        animation: fade-in var(--dur-enter) var(--ease-out) backwards;

        .typed {
            visibility: hidden;
        }
    }

    /* the top result's picture in the search icon's place */
    .search-icon {
        :global(svg) {
            transition: opacity var(--dur-base) var(--ease-out);
        }

        &.has-thumb:not(.loading) :global(svg) {
            opacity: 0;
        }
    }

    .top-thumb {
        position: absolute;
        inset: 1px;
        width: calc(100% - 2px);
        height: calc(100% - 2px);
        border-radius: var(--media-radius);
        object-fit: cover;
        background: var(--secondary);
    }

    .loading .top-thumb {
        opacity: 0;
    }

    input {
        flex: 1;
        min-width: 0;
        height: 24px;
        padding: 0;
        margin: 0;
        font: inherit;
        font-size: var(--text-fixed);
        line-height: 1;
        background: none;
        border: none;
        color: inherit;

        &::placeholder {
            color: var(--muted);
        }

        &:focus,
        &:focus-visible {
            outline: none;
        }

        &::-webkit-search-cancel-button {
            display: none;
        }
    }

    /* the "/" shortcut: fades out once the field has focus, and isn't shown where there's no keyboard to press it */
    .shortcut-hint {
        flex: none;
        margin-right: 0.15rem;
        animation: clear-in var(--dur-base) var(--ease-out) backwards;
        transition:
            opacity var(--dur-fast),
            scale var(--dur-fast) var(--ease-out);

        box-shadow: 0 1px 0 var(--rule);

        .search:focus-within &:not(.pressed) {
            opacity: 0;
            scale: 0.85;
        }

        &.pressed {
            translate: 0 1px;
            box-shadow: none;
            background: color-mix(in oklch, var(--secondary) 35%, var(--bg-color));
            transition-duration: var(--dur-instant);
        }

        @media (hover: none) {
            display: none;
        }

        @media (prefers-reduced-motion: reduce) {
            &.pressed {
                translate: none;
            }
        }
    }

    .clear {
        position: relative;
        display: grid;
        place-items: center;
        flex: none;

        /* a fingertip-sized target around the small button */
        @media (pointer: coarse) {
            &::after {
                content: "";
                position: absolute;
                inset: -0.6rem;
            }
        }
        box-sizing: border-box;
        width: 1.5rem;
        height: 1.5rem;
        padding: 0;
        border: 1px solid var(--rule);
        border-radius: var(--radius-md);
        background: var(--bg-color);
        color: var(--muted);
        cursor: pointer;
        animation: clear-in var(--dur-base) var(--ease-out) backwards;
        transition:
            background-color var(--dur-fast),
            border-color var(--dur-fast),
            color var(--dur-fast),
            var(--press-transition);

        &:hover {
            border-color: var(--secondary);
            background: color-mix(in oklch, var(--secondary) 25%, var(--bg-color));
            color: var(--text-color);
        }
    }

    /* small controls grow in from a little smaller */
    @keyframes clear-in {
        from {
            opacity: 0;
            scale: 0.7;
        }
    }

    .results {
        display: none;
        border-top: 1px solid var(--rule);

        &.open {
            display: block;
            animation: fade-in var(--dur-enter) var(--ease-out) backwards;
        }
    }

    [role="listbox"]:not([hidden]) {
        display: grid;
        gap: 0;
        padding: var(--space-1) var(--list-pad, var(--space-1)) var(--list-pad, var(--space-1));
    }

    /* --search-inset: everything in the card lines up on this edge (search icon, group labels, thumbnails, key hints).
       --list-pad: how far the listbox sits in from the card, so a highlighted row has a margin round it.
       Both can be set by a page around the search (the home page does).
       Result rows: the thumbnail starts on the card's inset, the highlight stops short of the card's edge */
    .search :global(.list-row.res) {
        --bleed: 0px;
        margin-inline: 0;
        padding-inline: calc(var(--search-inset, var(--space-3)) - var(--list-pad, var(--space-1)));
    }

    /* ---------- recent searches and trail ---------- */

    .group + .group {
        margin-top: var(--space-2);
    }

    .group-head {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        padding: var(--space-2) calc(var(--search-inset, var(--space-3)) - var(--list-pad, var(--space-1)))
            var(--space-1);
    }

    .clear-recent {
        padding: 0;
        border: none;
        background: none;
        font: inherit;
        font-size: var(--text-xs);
        color: var(--muted);
        cursor: pointer;

        &:hover {
            color: var(--text-color);
        }
    }

    .recent {
        display: flex;
        align-items: center;
        gap: var(--space-3);
        min-height: 2.25rem;
        padding: 0 var(--space-1) 0 calc(var(--search-inset, var(--space-3)) - var(--list-pad, var(--space-1)));
        border-radius: var(--radius-md);
        cursor: pointer;
        user-select: none;
        transition: background-color var(--dur-instant) ease;

        &.active {
            background: var(--hover-fill);
        }
    }

    .recent-icon {
        display: grid;
        place-items: center;
        flex: none;
        color: var(--faint);
    }

    .recent-text {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: var(--text-sm);
    }

    .remove {
        display: grid;
        place-items: center;
        flex: none;
        width: 1.75rem;
        height: 1.75rem;
        padding: 0;
        border: none;
        border-radius: var(--radius-md);
        background: none;
        color: var(--faint);
        cursor: pointer;
        opacity: 0;
        transition:
            opacity var(--dur-fast),
            color var(--dur-fast),
            var(--press-transition);

        .recent.active &,
        .recent:hover & {
            opacity: 1;
        }

        &:hover {
            color: var(--text-color);
        }

        @media (hover: none) {
            opacity: 1;
        }
    }

    .status {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        margin: 0;
        padding: var(--space-2) var(--space-3);
        font-size: var(--text-sm);
        line-height: 1.4;
        color: var(--muted);

        b {
            color: var(--text-color);
            font-weight: var(--weight-strong);
        }
    }

    .status-icon {
        display: grid;
        place-items: center;
        flex: none;
        width: 1.85rem;
        height: 1.85rem;
        border-radius: var(--radius-md);
        background: color-mix(in oklch, var(--secondary) 45%, transparent);
        font-weight: var(--weight-strong);
    }

    .spinner {
        width: 14px;
        height: 14px;
        border: 1.5px solid currentColor;
        border-right-color: transparent;
        border-radius: 50%;
        animation: spin 0.7s linear infinite;

        @media (prefers-reduced-motion: reduce) {
            animation: none;
            border-style: dotted;
            border-right-color: currentColor;
        }
    }

    .error {
        color: var(--danger);

        .status-icon {
            background: color-mix(in oklch, var(--danger) 15%, transparent);
        }
    }

    .no-titles {
        padding: var(--space-2) var(--space-3) 0.15rem;
        font-size: var(--text-sm);
    }

    /* drawn like a result row (see Result.svelte) so the list reads as one set of choices */
    .search-all {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        min-height: 44px;
        padding: var(--space-1) var(--space-2) var(--space-1) var(--space-1);
        box-sizing: border-box;
        border-radius: var(--radius-md);
        color: inherit;
        text-decoration: none;
        cursor: pointer;
        transition: background-color var(--dur-instant) ease;

        &.active {
            background: var(--hover-fill);
        }

        &:hover {
            color: inherit;
        }
    }

    .search-all-icon {
        display: grid;
        place-items: center;
        flex: none;
        width: 34px;
        height: 34px;
        border-radius: var(--radius-md);
        background: color-mix(in oklch, var(--secondary) 45%, transparent);
        color: var(--muted);
    }

    .search-all-text {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: var(--text-sm);
        color: var(--muted);

        b {
            color: var(--text-color);
            font-weight: var(--weight-strong);
        }
    }

    .search-all .enter {
        flex: none;
        opacity: 0;
        color: var(--muted);
        transition: opacity var(--dur-fast) ease;
    }

    .search-all.active .enter {
        opacity: 1;
    }

    @media (pointer: coarse) {
        .search-all .enter {
            display: none;
        }
    }

    .hints {
        display: flex;
        justify-content: flex-end;
        align-items: center;
        gap: var(--space-4);
        padding: var(--space-2) var(--search-inset, var(--space-3));
        border-top: 1px solid color-mix(in oklch, var(--rule) 70%, transparent);
        background: color-mix(in oklch, var(--secondary) 12%, transparent);
        font-size: var(--text-xs);
        line-height: 1;
        color: var(--muted);

        span {
            display: inline-flex;
            align-items: center;
            gap: var(--space-1);
        }

        /* the arrow pair reads as one key group */
        kbd + kbd {
            margin-left: -0.125rem;
        }

        /* touch screens have no arrow keys */
        @media (pointer: coarse) {
            display: none;
        }
    }

    kbd :global(.icon) {
        --size: 0.75rem;
    }
</style>
