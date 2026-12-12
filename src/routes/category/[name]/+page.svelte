<script lang="ts">
    import { fetchCategory, type CategoryMember } from "$lib/api/pages";
    import { getWikipediaArticleUrl, WikipediaError } from "$lib/api/wikipedia";
    import { getArticlePath, getCategoryPath } from "$lib/article/articleUtils";
    import ErrorState from "../../../components/ErrorState.svelte";
    import ReaderLayout from "../../../components/ReaderLayout.svelte";
    import Icon from "../../../components/icons/Icon.svelte";
    import PageHeader from "../../../components/ui/PageHeader.svelte";

    let { data } = $props();

    let status = $state<"loading" | "ready" | "error">("loading");
    let error = $state<unknown>(null);
    let pages = $state.raw<CategoryMember[]>([]);
    let subcategories = $state.raw<string[]>([]);
    let next = $state<string | null>(null);
    let loadingMore = $state(false);
    let moreFailed = $state(false);
    let attempt = $state(0);
    let request: AbortController | undefined;

    $effect(() => {
        const name = data.name;
        void attempt;
        request?.abort();
        const controller = new AbortController();
        request = controller;
        status = "loading";
        pages = [];
        subcategories = [];
        next = null;

        fetchCategory(name, { signal: controller.signal }).then(
            (category) => {
                pages = category.pages;
                subcategories = category.subcategories;
                next = category.next;
                status = "ready";
            },
            (reason) => {
                if (controller.signal.aborted) return;
                error = reason;
                status = "error";
            },
        );
        return () => controller.abort();
    });

    async function loadMore() {
        if (!next || loadingMore) return;
        loadingMore = true;
        moreFailed = false;
        try {
            const more = await fetchCategory(data.name, { next, signal: request?.signal });
            pages = [...pages, ...more.pages];
            subcategories = [...subcategories, ...more.subcategories];
            next = more.next;
        } catch {
            moreFailed = true;
        } finally {
            loadingMore = false;
        }
    }

    let empty = $derived(status === "ready" && pages.length === 0 && subcategories.length === 0);
</script>

<svelte:head>
    <title>{data.name} — Category • Lemma</title>
</svelte:head>

<ReaderLayout>
    <PageHeader class="category-header" title={data.name} eyebrow="Category">
        {#if status === "ready" && !empty}
            <p class="meta">
                {pages.length}{next ? "+" : ""}
                {pages.length === 1 ? "article" : "articles"}
                {#if subcategories.length > 0}· {subcategories.length}{next ? "+" : ""} subcategories{/if}
                ·
                <a
                    class="with-icon"
                    href={getWikipediaArticleUrl(`Category:${data.name}`)}
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    Wikipedia<Icon name="arrow-up-right" size="0.85em" />
                </a>
            </p>
        {/if}
    </PageHeader>

    {#if status === "error"}
        <div class="error">
            {#if error instanceof WikipediaError && error.kind === "not_found"}
                <ErrorState
                    heading="No such category"
                    message={`Wikipedia doesn't have a category called “${data.name}”.`}
                />
            {:else}
                <ErrorState
                    heading="Something went sideways"
                    message={`We couldn't load the category “${data.name}” from Wikipedia. It's probably a blip, and trying again usually sorts it out.`}
                    retryLabel="Give it another go"
                    onRetry={() => attempt++}
                />
            {/if}
        </div>
    {:else if status === "loading"}
        <ul class="pages" role="status" aria-label="Loading the category">
            {#each { length: 8 } as _, i}
                <li class="skeleton-row" aria-hidden="true" style:--i={i}>
                    <span class="skeleton thumb"></span>
                    <span class="lines">
                        <span class="skeleton bar" style:--width="{40 + ((i * 17) % 35)}%"></span>
                        <span class="skeleton bar" style:--width="{55 + ((i * 23) % 30)}%"></span>
                    </span>
                </li>
            {/each}
        </ul>
    {:else if empty}
        <p class="empty">This category is empty, or doesn't exist on Wikipedia.</p>
    {:else}
        {#if subcategories.length > 0}
            <h2>Subcategories</h2>
            <ul class="subcategories">
                {#each subcategories as subcategory, i (subcategory)}
                    <li style:--i={i % 30}>
                        <a class="chip" href={getCategoryPath(subcategory)}>
                            <Icon name="folder" size="0.9em" />{subcategory}
                        </a>
                    </li>
                {/each}
            </ul>
        {/if}

        {#if pages.length > 0}
            {#if subcategories.length > 0}<h2>Articles</h2>{/if}
            <ul class="pages">
                {#each pages as page, i (page.title)}
                    <li style:--i={i % 60}>
                        <a href={getArticlePath(page.title)}>
                            {#if page.thumbnail}
                                <img src={page.thumbnail} alt="" loading="lazy" decoding="async" />
                            {:else}
                                <span class="placeholder" aria-hidden="true">{page.title.slice(0, 1)}</span>
                            {/if}
                            <span class="text">
                                <span class="title">{page.title}</span>
                                {#if page.description}<span class="description">{page.description}</span>{/if}
                            </span>
                        </a>
                    </li>
                {/each}
            </ul>
        {/if}

        {#if next}
            <div class="more">
                <button type="button" aria-busy={loadingMore} disabled={loadingMore} onclick={loadMore}>
                    {loadingMore ? "Loading…" : moreFailed ? "Couldn't load more. Try again" : "Show more"}
                </button>
            </div>
        {/if}
    {/if}
</ReaderLayout>

<style>
    /* matches the article header */
    :global(.category-header) {
        margin: var(--space-6) 0 var(--space-6);
        padding-bottom: var(--space-5);
        border-bottom: 1px solid var(--rule);
    }

    :global(.category-header h1) {
        font-family: var(--display-font);
        font-style: italic;
        font-weight: var(--weight-display);
        line-height: 1.15;
        letter-spacing: -0.02em;
    }

    .meta {
        margin: var(--space-3) 0 0;
        font-size: var(--text-sm);
        font-weight: var(--weight-regular);
        color: var(--muted);

        a {
            color: inherit;
            text-decoration: none;

            &:hover {
                color: var(--link-hover);
            }
        }
    }

    h2 {
        margin: 1.75rem 0 var(--space-3);
        padding: 0;
        border: none;
        font-family: default-sans;
        font-size: var(--text-sm);
        font-weight: var(--weight-medium);
        font-variant-caps: all-small-caps;
        letter-spacing: 0.06em;
        color: var(--muted);
    }

    ul {
        margin: 0;
        padding: 0;
        list-style: none;
    }

    li {
        animation: enter var(--dur-enter) var(--ease-out) backwards;
        animation-delay: min(min(var(--i), 10) * var(--stagger), var(--stagger-max));

        @media (prefers-reduced-motion: reduce) {
            animation: none;
        }
    }

    .subcategories {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-2);

        /* chips (app.css) with a folder icon */
        a :global(.icon) {
            color: var(--muted);
        }
    }

    .pages {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(17rem, 100%), 1fr));
        gap: var(--space-1) var(--space-4);

        a {
            display: flex;
            align-items: center;
            gap: var(--space-3);
            padding: var(--space-2) var(--space-2);
            margin-inline: -0.5rem;
            border-radius: var(--radius-md);
            color: inherit;
            text-decoration: none;
            transition: background-color var(--dur-fast);

            &:hover {
                background: var(--hover-fill);

                .title {
                    color: var(--link-hover);
                }

                img {
                    scale: 1.05;
                }
            }
        }

        img,
        .placeholder,
        .thumb {
            flex: none;
            width: 44px;
            height: 44px;
            border-radius: var(--media-radius);
            object-fit: cover;
            background: var(--secondary);
            outline: 1px solid var(--image-edge);
            outline-offset: -1px;
            transition: scale var(--dur-base) var(--ease-out);
        }

        .placeholder {
            display: grid;
            place-items: center;
            font-family: var(--display-font);
            font-weight: var(--weight-display-strong);
            color: var(--muted);
        }
    }

    .text {
        display: grid;
        min-width: 0;
        line-height: 1.3;
    }

    .title {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-family: var(--display-font);
        font-size: var(--text-base);
        font-weight: var(--weight-display-strong);
        transition: color var(--dur-fast);
    }

    .description {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: var(--text-xs);
        color: var(--muted);
    }

    .skeleton-row {
        display: flex;
        align-items: center;
        gap: var(--space-3);
        padding: var(--space-2) 0;
    }

    .lines {
        display: grid;
        flex: 1;
        gap: var(--space-2);
    }

    .skeleton {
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

        &.thumb {
            border-radius: var(--media-radius);
        }

        &.bar {
            width: var(--width);
            height: 0.6rem;
        }
    }

    .more {
        display: flex;
        justify-content: center;
        margin-top: var(--space-6);

        button {
            height: 2.25rem;
            padding: 0 var(--space-4);
            border: 1px solid var(--rule);
            border-radius: var(--radius-pill);
            background: var(--bg-color);
            font: inherit;
            font-size: var(--text-sm);
            font-weight: var(--weight-strong);
            color: var(--muted);
            cursor: pointer;
            transition:
                color var(--dur-fast),
                border-color var(--dur-fast),
                var(--press-transition);

            &:hover:not(:disabled) {
                color: var(--text-color);
                border-color: var(--secondary);
            }

            &:disabled {
                cursor: progress;
            }
        }
    }

    .empty {
        color: var(--muted);
    }

    .error {
        padding-top: 8vh;
    }
</style>
