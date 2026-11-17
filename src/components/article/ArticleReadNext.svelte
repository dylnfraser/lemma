<script lang="ts">
    import { onMount, tick } from "svelte";
    import { DURATION, EASE_OUT, motion, rise } from "$lib/motion";
    import { fetchRelatedArticles, type RelatedArticle } from "$lib/api/wikipedia";
    import { getArticlePath, getCategoryPath } from "$lib/article/articleUtils";
    import type { SisterLink } from "$lib/article/types";
    import Icon from "../icons/Icon.svelte";

    // The end of the article: articles like this one, then its categories. Related articles are only requested once
    // the reader scrolls near the end, so most article views never make the extra request.
    let { title, categories, sisters = [] }: { title: string; categories: string[]; sisters?: SisterLink[] } = $props();

    // long category lists (some articles have 60+) start trimmed
    const CATEGORY_PREVIEW = 12;
    let showAllCategories = $state(false);
    let shownCategories = $derived(showAllCategories ? categories : categories.slice(0, CATEGORY_PREVIEW));
    let categoryList = $state<HTMLElement>();
    // the extra chips rise in one after another on "Show all" (not on first render, nor on "Show fewer")
    let revealing = $state(false);

    /**
     * Showing all (or fewer) categories: the list grows or shrinks to its new height in one smooth change, rather
     * than jumping, while the extra chips rise in a few at a time.
     */
    async function toggleCategories() {
        const list = categoryList;
        const from = list?.offsetHeight ?? 0;
        revealing = !showAllCategories;
        showAllCategories = !showAllCategories;
        await tick();
        if (!list) return;
        const to = list.offsetHeight;
        const duration = motion(DURATION.slow);
        if (!duration || from === to) return;
        list.animate([{ height: `${from}px`, overflow: "clip" }, { height: `${to}px`, overflow: "clip" }], {
            duration,
            easing: EASE_OUT,
        });
    }

    let section = $state<HTMLElement>();
    let related = $state<RelatedArticle[] | null>(null);

    onMount(() => {
        const controller = new AbortController();
        const observer = new IntersectionObserver(
            async ([entry]) => {
                if (!entry.isIntersecting) return;
                observer.disconnect();
                try {
                    related = await fetchRelatedArticles(title, { signal: controller.signal });
                } catch {
                    related = []; // quietly leave the section out
                }
            },
            { rootMargin: "800px 0px" },
        );
        if (section) observer.observe(section);
        return () => {
            observer.disconnect();
            controller.abort();
        };
    });
</script>

<section class="read-next" bind:this={section}>
    {#if related === null || related.length > 0}
        <h2>Read next</h2>
        <ul class="cards" aria-busy={related === null}>
            {#if related === null}
                {#each { length: 4 } as _}
                    <li class="card skeleton" aria-hidden="true"><span></span></li>
                {/each}
            {:else}
                {#each related as article, i (article.title)}
                    <li class="arrived" style:--i={i}>
                        <a class="card" href={getArticlePath(article.title)}>
                            {#if article.thumbnail}
                                <img src={article.thumbnail} alt="" loading="lazy" decoding="async" />
                            {:else}
                                <span class="placeholder" aria-hidden="true">{article.title.slice(0, 1)}</span>
                            {/if}
                            <span class="text">
                                <span class="title">{article.title}</span>
                                {#if article.description}<span class="description">{article.description}</span>{/if}
                            </span>
                        </a>
                    </li>
                {/each}
            {/if}
        </ul>
    {/if}

    {#if sisters.length > 0}
        <h2>Elsewhere on Wikimedia</h2>
        <ul class="sisters">
            {#each sisters as sister}
                <li>
                    <a href={sister.url} target="_blank" rel="noopener noreferrer">
                        <span class="sister-what">{sister.description}</span>
                        <span class="sister-where">on {sister.project}</span>
                        <Icon name="arrow-up-right" size="0.75em" />
                    </a>
                </li>
            {/each}
        </ul>
    {/if}

    {#if categories.length > 0}
        <h2>Categories</h2>
        <ul class="categories" bind:this={categoryList}>
            {#each shownCategories as category, i (category)}
                <li in:rise={{ y: 6, delay: revealing ? Math.min((i - CATEGORY_PREVIEW) * 18, 240) : 0, duration: revealing ? DURATION.base : 0 }}>
                    <a class="chip" href={getCategoryPath(category)}>{category}</a>
                </li>
            {/each}
            {#if categories.length > CATEGORY_PREVIEW}
                <li>
                    <button type="button" class="more" aria-expanded={showAllCategories} onclick={toggleCategories}>
                        {showAllCategories ? "Show fewer" : `Show all ${categories.length}`}
                    </button>
                </li>
            {/if}
        </ul>
    {/if}
</section>

<style>
    .read-next {
        margin-top: var(--space-8);
    }

    h2 {
        margin: var(--space-7) 0 var(--space-3);
        padding: 0;
        border: none;
        font-family: default-sans;
        font-size: var(--text-xs);
        font-weight: var(--weight-strong);
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--muted);
    }

    ul {
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .cards {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(15rem, 100%), 1fr));
        gap: var(--space-2);
    }

    /* every card the same height: room for a title and a two-line description, shorter ones centred in it */
    .cards {
        --card-height: calc(2 * 0.6rem + 0.95rem * 1.3 + 2 * 0.78rem * 1.3);
    }

    .card {
        display: flex;
        align-items: center;
        gap: var(--space-3);
        height: var(--card-height);
        padding: var(--space-2);
        box-sizing: border-box;
        border: 1px solid var(--rule);
        border-radius: var(--radius-sm);
        background: var(--bg-color);
        color: inherit;
        text-decoration: none;
        transition:
            border-color var(--dur-base) var(--ease-out),
            translate var(--dur-base) var(--ease-out),
            box-shadow var(--dur-base) var(--ease-out);

        &:hover {
            color: inherit;
            border-color: var(--secondary);
            translate: 0 -1px;
            box-shadow: var(--shadow-1);

            img {
                scale: 1.05;
            }

            .title {
                color: var(--link-hover);
            }
        }
    }

    /* loaded cards replace the skeletons in a short cascade */
    .arrived {
        animation: enter var(--dur-enter) var(--ease-out) backwards;
        animation-delay: min(var(--i) * var(--stagger), var(--stagger-max));

        @media (prefers-reduced-motion: reduce) {
            animation: none;
        }
    }


    img,
    .placeholder {
        flex: none;
        width: 48px;
        height: 48px;
        border-radius: var(--radius-sm);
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

    .text {
        display: grid;
        min-width: 0;
        line-height: 1.3;
    }

    .title {
        overflow: hidden;
        font-family: var(--display-font);
        font-size: var(--text-base);
        font-weight: var(--weight-display-strong);
        text-overflow: ellipsis;
        white-space: nowrap;
        transition: color var(--dur-base) var(--ease-out);
    }

    .description {
        display: -webkit-box;
        overflow: hidden;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        font-size: var(--text-xs);
        color: var(--muted);
    }

    .skeleton {
        height: var(--card-height);
        background: color-mix(in oklch, var(--secondary) 25%, var(--bg-color));
        animation: pulse 1.4s ease-in-out infinite;

        @media (prefers-reduced-motion: reduce) {
            animation: none;
        }
    }


    .sisters {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-2);

        a {
            display: inline-flex;
            align-items: baseline;
            gap: var(--space-1);
            padding: var(--space-2) var(--space-3);
            border: 1px solid var(--rule);
            border-radius: var(--radius-md);
            background: var(--bg-color);
            font-size: var(--text-sm);
            color: inherit;
            text-decoration: none;
            transition:
                color var(--dur-base) var(--ease-out),
                border-color var(--dur-base) var(--ease-out),
                translate var(--dur-base) var(--ease-out);

            :global(.icon) {
                align-self: center;
                color: var(--muted);
                transition:
                    color var(--dur-base) var(--ease-out),
                    translate var(--dur-base) var(--ease-out);
            }

            &:hover {
                border-color: var(--secondary);
                translate: 0 -1px;

                :global(.icon) {
                    color: var(--text-color);
                    translate: 1px -1px;
                }
            }
        }
    }

    .sister-what {
        font-weight: var(--weight-strong);
    }

    .sister-where {
        color: var(--muted);
    }

    .categories {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-2);
    }

    /* sized like the chips beside it (app.css) */
    .more {
        padding: var(--space-1) var(--space-3);
        border: 1px dashed var(--rule);
        border-radius: var(--radius-pill);
        background: none;
        font: inherit;
        font-size: var(--text-sm);
        font-weight: var(--weight-strong);
        color: var(--muted);
        cursor: pointer;
        transition:
            color var(--dur-base) var(--ease-out),
            border-color var(--dur-base) var(--ease-out),
            var(--press-transition);

        &:hover {
            color: var(--text-color);
            border-color: var(--secondary);
        }
    }
</style>
