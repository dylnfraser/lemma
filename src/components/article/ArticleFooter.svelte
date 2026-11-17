<script lang="ts">
    import Icon from "../icons/Icon.svelte";
    import { prefersReducedMotion } from "svelte/motion";
    import {
        getWikipediaArticleUrl,
        getWikipediaHistoryUrl,
        WIKIPEDIA_ORIGIN,
        type ArticleLanguage,
        type EditActivity,
        type Protection,
    } from "$lib/api/wikipedia";
    import { openStreetMapUrl } from "$lib/article/mapsAndMath";
    import type { Coordinates } from "$lib/article/types";
    import { isKeyboardClick } from "$lib/focus";
    import ArticleLanguages from "./ArticleLanguages.svelte";

    interface Props {
        title: string;
        /** The article's recent editing (ArticleView fetches it), once it arrives. */
        activity: EditActivity | null;
        /** Who may edit it, when that's restricted. */
        protection: Protection | null;
        /** The same article in other languages. */
        languages?: ArticleLanguage[];
        /** Where the subject is, for places. */
        coordinates?: Coordinates | null;
    }

    let { title, activity, protection, languages = [], coordinates = null }: Props = $props();

    // How many people have edited it, from Wikipedia's history counts (best-effort: left out if it doesn't answer).
    let editors = $state<number | null>(null);
    $effect(() => {
        const controller = new AbortController();
        const url = `${WIKIPEDIA_ORIGIN}/w/rest.php/v1/page/${encodeURIComponent(title.replaceAll(" ", "_"))}/history/counts/editors`;
        fetch(url, { signal: controller.signal })
            .then((response) => (response.ok ? response.json() : null))
            .then((json: { count?: unknown } | null) => {
                if (typeof json?.count === "number" && json.count > 1) editors = json.count;
            })
            .catch(() => {});
        return () => controller.abort();
    });

    const lastEditedDate = $derived(
        activity?.lastEdited.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) ?? "",
    );

    // how the article is being edited, beside when it last was
    const PROTECTIONS = {
        semi: "Semi-protected: only established accounts can edit it",
        extended: "Extended protected: only experienced editors can edit it",
        full: "Fully protected: only administrators can edit it",
        pending: "Edits by new accounts are reviewed before they show",
    } as const;

    let edits = $derived(activity?.editsThisWeek ?? 0);

    const CC_BY_SA_URL = "https://creativecommons.org/licenses/by-sa/4.0/";

    function backToTop(event: MouseEvent) {
        window.scrollTo({ top: 0, behavior: prefersReducedMotion.current ? "auto" : "smooth" });
        // keyboard users land on the title rather than staying on a button that has scrolled away
        if (isKeyboardClick(event)) {
            const title = document.querySelector<HTMLElement>("#title .headword") ?? document.getElementById("title");
            if (title && !title.matches("button")) title.tabIndex = -1;
            title?.focus({ preventScroll: true });
        }
    }
</script>

<footer class="article-footer">
    <!-- credit the people who wrote it -->
    <p class="credit">
        <a href={getWikipediaHistoryUrl(title)} target="_blank" rel="noopener noreferrer"
            >Written by Wikipedia's editors<span class="sr-only"> (its history, opens in a new tab)</span></a
        >{#if editors}<span class="shaped">, shaped by {editors.toLocaleString()} people</span>{/if}
    </p>

    <div class="actions">
        <a class="wikipedia-link with-icon" href={getWikipediaArticleUrl(title)} target="_blank" rel="noopener noreferrer"
            >Read or edit on Wikipedia<Icon name="arrow-up-right" size="0.85em" /><span class="sr-only">
                (opens in a new tab)</span
            ></a
        >
        <span class="more">
            {#if languages.length > 0}
                <ArticleLanguages {languages} />
            {/if}
            {#if coordinates}
                <a class="action-pill" href={openStreetMapUrl(coordinates, 14)} target="_blank" rel="noopener noreferrer">
                    <Icon name="map-pin" size="0.9em" />
                    {Math.abs(coordinates.lat).toFixed(2)}° {coordinates.lat >= 0 ? "N" : "S"},
                    {Math.abs(coordinates.lon).toFixed(2)}° {coordinates.lon >= 0 ? "E" : "W"}<span class="sr-only">
                        (map, opens in a new tab)</span
                    >
                </a>
            {/if}
            <button type="button" class="action-pill" onclick={() => window.print()}>
                <Icon name="printer" size="0.9em" />Print
            </button>
            <button type="button" class="action-pill top-button" onclick={backToTop}>
                Back to top<Icon name="arrow-up" size="0.9em" />
            </button>
        </span>
    </div>

    {#if activity || protection}
        <p class="edited">
            {#if activity}
                <span>Last edited on <time class="date" datetime={activity.lastEdited.toISOString()}>{lastEditedDate}</time></span>
                {#if edits > 0}
                    <span
                        >{edits >= 50 ? "50+" : edits} {edits === 1 ? "edit" : "edits"} in the past week{#if activity.editorsThisWeek > 1}&nbsp;by
                            {activity.editorsThisWeek} editors{/if}</span
                    >
                {/if}
            {/if}
            {#if protection}
                <span class="protection"><Icon name="lock" size="0.9em" />{PROTECTIONS[protection]}</span>
            {/if}
        </p>
    {/if}

    <p class="license">
        Text from the Wikipedia article
        “<a href={getWikipediaArticleUrl(title)} target="_blank" rel="noopener noreferrer">{title}</a>” by
        <a href={getWikipediaHistoryUrl(title)} target="_blank" rel="noopener noreferrer">its contributors</a>,
        available under
        <a href={CC_BY_SA_URL} target="_blank" rel="license noopener noreferrer">CC BY-SA 4.0</a>. Lemma has
        reformatted it and left out some elements. Images are licensed separately; see each file’s page on Wikipedia for
        its terms.
    </p>
</footer>

<style>
    .article-footer {
        margin-top: 4rem;
        padding-top: var(--space-6);
        border-top: 1px solid var(--rule);
        font-size: var(--text-sm);
        line-height: 1.55;
        color: var(--muted);
    }

    .credit {
        margin: 0 0 var(--space-4);
        font-family: var(--display-font);
        font-size: var(--text-base);
        font-style: italic;
        color: var(--muted);

        a {
            color: var(--text-color);
            text-decoration-color: color-mix(in oklch, currentColor 35%, transparent);
            text-underline-offset: 0.2em;

            &:hover {
                color: var(--link-hover);
            }

            &:active {
                opacity: 0.7;
            }
        }
    }

    .shaped {
        font-variant-numeric: oldstyle-nums;
    }

    .more {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-2);
    }

    /* dates in italic serif, like the title */
    .date {
        font-family: var(--display-font);
        font-style: italic;
    }

    .actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-3) var(--space-6);
    }

    .wikipedia-link {
        font-family: var(--display-font);
        font-size: var(--text-lg);
        font-weight: var(--weight-display);
        color: var(--text-color);
        text-decoration: none;

        &:hover {
            color: var(--link-hover);
        }
    }

    /* the arrow sits a touch closer to the edge than the text does: icons carry their own whitespace */
    .top-button {
        padding-right: var(--space-2);
    }

    p {
        margin: var(--space-4) 0 0;
        font-size: inherit;
        text-wrap: pretty;
    }

    /* when and how it's being edited, as one line of facts (wrapping between them, not inside) */
    .edited {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-1) var(--space-4);
        font-weight: var(--weight-regular);
        /* it arrives after the article, so ease it in rather than popping */
        animation: fade-in var(--dur-enter) var(--ease-out) backwards;
    }

    .protection {
        display: inline-flex;
        align-items: center;
        gap: var(--space-1);
    }

    .license a {
        text-decoration-color: color-mix(in oklch, currentColor 40%, transparent);
    }
</style>
