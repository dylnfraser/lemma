<script lang="ts">
    import { onMount } from "svelte";
    import { isSearchShortcut } from "$lib/search/searchOverlay.svelte";
    import { trail } from "$lib/trail.svelte";
    import type { FeaturedFeed } from "$lib/api/feed";
    import Masthead from "../components/home/Masthead.svelte";
    import HomeFeed from "../components/HomeFeed.svelte";
    import RandomButton from "../components/RandomButton.svelte";
    import Searchbar from "../components/search/Searchbar.svelte";

    const wordmark = [..."Lemma"];

    let searchbar: ReturnType<typeof Searchbar>;

    // coming home ends the reading thread; the next article starts a new one
    onMount(() => trail.clear());
    let feed = $state.raw<FeaturedFeed | null>(null);
    // the search's idle placeholder suggests what people are reading today
    let suggestions = $derived(feed?.mostRead.slice(0, 8).map((page) => page.title) ?? []);

    function handleWindowKeydown(event: KeyboardEvent) {
        if (!isSearchShortcut(event)) return;
        event.preventDefault();
        searchbar.focus();
    }
</script>

<svelte:head>
    <title>Lemma</title>
</svelte:head>

<svelte:window onkeydown={handleWindowKeydown} />

<!--
    A front page, set like a newspaper's: the folio and nameplate (the wordmark, its motto, a double rule), the search
    under it, then today's Wikipedia in columns below (HomeFeed).
-->
<main id="main">
    <header class="nameplate">
        <Masthead />

        <h1 id="header">
            <span class="sr-only">Lemma</span>
            <span aria-hidden="true">
                {#each wordmark as char, i}
                    <span class="char" style:--i={i}>{char}</span>
                {/each}
            </span>
        </h1>

        <p class="motto">Wiki without the noise</p>
    </header>

    <div class="search-row">
        <div class="search-slot">
            <Searchbar bind:this={searchbar} shortcutHint {suggestions} />
        </div>

        <nav class="quick-links" aria-label="More ways in">
            <RandomButton variant="text" label="Random article" />
            <span class="dot" aria-hidden="true">·</span>
            <a href="/library">Your library</a>
        </nav>

    </div>

    <HomeFeed onload={(result) => (feed = result)} />
</main>

<style>
    /* one sheet: the nameplate across the top, the search under it, the columns below, all on the same edges */
    main {
        /* the home page's own, gentler motion: everything but the search arrives slowly and eases in and out */
        --home-ease: cubic-bezier(0.33, 0, 0.2, 1);
        --home-dur: calc(var(--dur-slow) * 2);
        display: flex;
        flex-direction: column;
        align-items: center;
        width: min(70rem, calc(100% - 2.5rem));
        margin: 0 auto;
        padding: calc(var(--nav-height) + var(--space-2)) 0 var(--space-8);

        > :global(.front) {
            width: 100%;
        }
    }

    /* ---------- the nameplate ---------- */

    .nameplate {
        /* softer than the text, so the rule frames the name rather than outshouting it */
        --rule-ink: color-mix(in oklch, var(--text-color) 70%, var(--page-bg));
        display: flex;
        flex-direction: column;
        align-items: center;
        width: 100%;
        position: relative;
        padding-bottom: var(--space-5);
        text-align: center;

        /* A double rule under the name, as newspapers set it: two lines of the same weight and ink, a little apart.
           Drawn as the top and bottom borders of one box, which snap to whole pixels, so both lines always come out
           identical (a gradient lands between pixels and blends one line more than the other). */
        &::after {
            content: "";
            position: absolute;
            left: 0;
            right: 0;
            bottom: 0;
            box-sizing: content-box;
            height: 2px;
            border-block: 2px solid var(--rule-ink);
        }

        /* the motto: a line of italic serif under the name */
        .motto {
            max-width: 36rem;
            margin: 0;
            color: var(--muted);
            font-family: var(--display-font);
            font-size: var(--text-lg);
            font-style: italic;
        }
    }

    #header {
        margin: var(--space-6) 0 var(--space-2);
        font-family: default-serif;
        font-size: var(--text-nameplate);
        font-weight: var(--weight-display);
        line-height: 1;
        letter-spacing: -0.01em;
        user-select: none;

        .char {
            display: inline-block;
            font-weight: 300;

            /* letters blur in one after another, unhurried, then later a slow wave of weight runs through them */
            animation:
                enter-blur var(--home-dur) var(--home-ease) backwards,
                font-weight-wave 1.6s ease-in-out;
            animation-delay:
                calc(var(--i) * var(--stagger) * 2),
                calc(var(--i) * 0.12s + 2.4s);
            @media (prefers-reduced-motion: reduce) {
                animation: none;
            }
        }
    }

    /* ---------- the search, under the nameplate ---------- */

    .search-row {
        display: flex;
        flex-direction: column;
        align-items: center;
        width: min(36rem, 100%);
        /* more room below than above: the search belongs to the nameplate, then the paper starts */
        padding-block: var(--space-7) calc(var(--space-8) + var(--space-4));
    }

    /* Only the bar's height is reserved: as results appear the card grows over the content below instead of pushing
       the page around. */
    .search-slot {
        position: relative;
        z-index: 5;
        align-self: stretch;
        height: 46px;
        text-align: left;

        :global(.search) {
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            width: 100%;
            margin-inline: 0;
        }
    }

    /* quiet text links under the search: the search stays the one thing that stands out */
    .quick-links {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: var(--space-3);
        margin-top: var(--space-3);
        font-size: var(--text-sm);
        color: var(--muted);
        animation: fade-in var(--home-dur) var(--home-ease) 500ms backwards;

        a {
            color: inherit;
            text-decoration: none;
            transition: color var(--dur-fast);

            @media (pointer: coarse) {
                padding-block: var(--space-2);
            }

            &:hover {
                color: var(--link-hover);
            }
        }

        .dot {
            color: var(--faint);
        }
    }
</style>
