<script lang="ts">
    import { onMount } from "svelte";
    import { flip } from "svelte/animate";
    import type { TransitionConfig } from "svelte/transition";
    import { page } from "$app/state";
    import { openSearch } from "$lib/search/searchOverlay.svelte";
    import { getArticlePath } from "$lib/article/articleUtils";
    import { DURATION, cubicOut, motion } from "$lib/motion";
    import { articleOnScreen, trail } from "$lib/trail.svelte";
    import ReaderSettings from "./ReaderSettings.svelte";
    import Icon from "./icons/Icon.svelte";
    import Logo from "./icons/Logo.svelte";
    import SearchIcon from "./icons/SearchIcon.svelte";

    const wordmark = [..."Lemma"];

    let onArticleRoute = $derived(page.route.id === "/wiki/[title]");
    let current = $derived(articleOnScreen(page.route.id, page.url.pathname));

    // ---------- the trail: the few articles read just before this one, as a ribbon ----------

    const TRAIL_SHOWN = 3;
    // What the ribbon shows: the thread up to this article. While the next article loads, the thread still ends at the
    // previous one, so the ribbon holds still until it arrives (rather than vanishing and coming back).
    let steps = $state<string[]>([]);
    let stepsCut = $state(false);
    $effect(() => {
        if (!onArticleRoute) {
            steps = [];
            return;
        }
        if (!current) return;
        const titles = trail.titles;
        steps = titles.length > 1 ? titles.slice(-(TRAIL_SHOWN + 1)) : [];
        stepsCut = titles.length > TRAIL_SHOWN + 1;
    });

    // A new article slides in from the right; the oldest folds away to the left.
    function enterRight(_node: Element): TransitionConfig {
        return { duration: motion(DURATION.base), easing: cubicOut, css: (t, u) => `opacity: ${t}; transform: translateX(${u * 14}px);` };
    }

    function leaveLeft(node: Element): TransitionConfig {
        const width = (node as HTMLElement).offsetWidth;
        return {
            duration: motion(DURATION.base),
            easing: cubicOut,
            css: (t, u) => `opacity: ${t}; transform: translateX(${-u * 14}px); max-width: ${t * width}px; margin-right: ${-u * 6}px;`,
        };
    }

    // ---------- reading: the bar stays put, with a progress hairline under it ----------

    let settingsOpen = $state(false);

    // reading progress, a hairline under the bar, ending in a dot that pulses once when you reach the end
    let progress = $state(0);
    let finished = $state(false);
    // after a few seconds of steady scrolling it fades back (to 30%), until the pointer moves or the scrolling stops
    let dim = $state(false);

    const STEADY_MS = 3000;
    const PAUSE_MS = 700;

    let frame = 0;
    let streakStart = 0;
    let lastScrollAt = 0;
    let pauseTimer: ReturnType<typeof setTimeout>;

    function measure() {
        frame = 0;
        const y = Math.max(0, scrollY);
        const range = document.documentElement.scrollHeight - innerHeight;
        progress = range > innerHeight / 2 ? Math.min(1, y / range) : 0;
        if (progress >= 0.995) finished = true;
        else if (progress < 0.9) finished = false;
    }

    function handleScroll() {
        if (!onArticleRoute) return;
        frame ||= requestAnimationFrame(measure);

        const now = performance.now();
        if (now - lastScrollAt > PAUSE_MS) streakStart = now;
        lastScrollAt = now;
        if (now - streakStart > STEADY_MS) dim = true;
        clearTimeout(pauseTimer);
        pauseTimer = setTimeout(() => (dim = false), PAUSE_MS);
    }

    function handlePointerMove(event: PointerEvent) {
        if (event.pointerType !== "mouse") return;
        dim = false;
        streakStart = performance.now();
    }

    // a fresh page starts unread
    $effect(() => {
        void page.url.pathname;
        finished = false;
    });

    onMount(() => () => {
        cancelAnimationFrame(frame);
        clearTimeout(pauseTimer);
    });
</script>

<svelte:window onscroll={handleScroll} onpointermove={handlePointerMove} />

<header id="navbar">
    <div class="bar">
        <a id="header" href="/" aria-label="Lemma home">
            <Logo seasonal />
            <span class="wordmark" aria-hidden="true">
                {#each wordmark as char, i}
                    <span class="char" style:--i={i}>{char}</span>
                {/each}
            </span>
        </a>

        {#if steps.length > 1}
            <nav class="thread" aria-label="Articles you've just read">
                {#if stepsCut}<span class="thread-more" aria-hidden="true">…</span>{/if}
                {#each steps as step, i (step)}
                    <span class="step" animate:flip={{ duration: motion(DURATION.base), easing: cubicOut }} in:enterRight out:leaveLeft>
                        {#if i < steps.length - 1}
                            <a href={getArticlePath(step)}>{step}</a>
                            <span class="thread-arrow" aria-hidden="true"><Icon name="arrow-right" size="0.8em" /></span>
                        {:else}
                            <span class="thread-current" aria-current="page">{step}</span>
                        {/if}
                    </span>
                {/each}
            </nav>
        {/if}

        <nav aria-label="Primary">
            {#if page.route.id !== "/"}
                <button type="button" class="search-button" onclick={() => openSearch()} aria-keyshortcuts="Control+K Meta+K /">
                    <SearchIcon size={20} />
                    <span>Search</span>
                    <kbd aria-hidden="true">/</kbd>
                </button>
            {/if}
            <ReaderSettings bind:open={settingsOpen} />
            <a
                class="library-link"
                href="/library"
                aria-label="Your library"
                title="Your library"
                aria-current={page.route.id === "/library" ? "page" : undefined}
            >
                <Icon name="bookmark" size="18px" />
            </a>
        </nav>
    </div>

    {#if onArticleRoute}
        <div class="progress" class:dim class:finished aria-hidden="true" style:--progress={progress}>
            <span class="line"></span>
            <span class="dot"></span>
        </div>
    {/if}
</header>

<style>
    #navbar {
        position: fixed;
        inset: 0 0 auto;
        z-index: 20;
        height: var(--nav-height);
        user-select: none;
    }

    .bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        height: 100%;
        /* symmetric insets: the logo and the search button each sit 8px from their edge (and from top and bottom) */
        --inset: 8px;
        padding: 0 max(var(--inset), env(safe-area-inset-right)) 0 max(var(--inset), env(safe-area-inset-left));
        box-sizing: border-box;
        background: color-mix(in oklch, var(--page-bg) 80%, transparent);
        border-bottom: 1px solid color-mix(in oklch, var(--secondary) 70%, transparent);
        backdrop-filter: blur(6px);
        transition:
            opacity var(--dur-base) var(--ease-out),
            translate var(--dur-base) var(--ease-out),
            visibility 0s linear 0s;

        /* phones: blurring the text scrolling under the bar is a steady cost on every frame, so the bar is close to
           opaque instead */
        @media (pointer: coarse) {
            background: color-mix(in oklch, var(--page-bg) 94%, transparent);
            backdrop-filter: none;
        }
    }

    /* ---------- reading progress: a hairline under the bar, finishing in a dot ---------- */

    .progress {
        position: absolute;
        left: 0;
        right: 0;
        top: calc(var(--nav-height) - 1px);
        height: 2px;
        pointer-events: none;
        transition:
            translate var(--dur-base) var(--ease-out),
            opacity var(--dur-slow) var(--ease-out);

        /* the chrome keeps to the text's colours: the accent is for links */
        --ink: color-mix(in oklch, var(--text-color) 55%, transparent);

        &.dim {
            opacity: 0.3;
            transition-duration: var(--dur-base), 1.2s;
        }
    }

    .line {
        position: absolute;
        inset: 0;
        background: var(--ink);
        transform-origin: 0 50%;
        transform: scaleX(var(--progress));
    }

    .dot {
        position: absolute;
        top: 50%;
        right: 2px;
        width: 6px;
        height: 6px;
        margin-top: -3px;
        border-radius: 50%;
        background: var(--ink);
        opacity: 0;
        scale: 0;
    }

    /* reaching the end: the dot appears and pulses once (just appears, with reduced motion) */
    .finished .dot {
        opacity: 1;
        scale: 1;
        animation: progress-flourish 600ms var(--ease-out);

        @media (prefers-reduced-motion: reduce) {
            animation: none;
        }
    }

    @keyframes progress-flourish {
        0% {
            scale: 0;
            box-shadow: 0 0 0 0 var(--ink);
        }

        35% {
            scale: 1.5;
        }

        60% {
            scale: 1;
            box-shadow: 0 0 0 0 var(--ink);
        }

        100% {
            box-shadow: 0 0 0 6px transparent;
        }
    }

    #header {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        height: 100%;
        color: inherit;
        text-decoration: none;

        :global(.logo) {
            flex: none;
        }
    }

    .wordmark {
        display: flex;
        white-space: nowrap;
        font-family: default-serif;
        font-size: var(--text-xl);
        line-height: 1;
        font-weight: 300;

        .char {
            display: inline-block;
        }
    }

    #header:hover .char {
        animation: font-weight-wave 0.8s ease-in-out;
        animation-delay: calc(0.5s + var(--i) * 0.04s);
        @media (prefers-reduced-motion: reduce) {
            animation: none;
        }
    }

    nav {
        display: flex;
        align-items: center;
        gap: var(--space-1);

        button {
            font-size: var(--text-sm);
        }
    }

    /* the thread of articles read just before this one, in secondary text (the links don't fade further: any fainter
       and they'd fall below a readable contrast) */
    .thread {
        display: flex;
        flex: 1;
        align-items: center;
        gap: 0;
        min-width: 0;
        margin: 0 var(--space-6);
        overflow: hidden;
        font-size: var(--text-sm);
        color: var(--muted);
        white-space: nowrap;
        mask-image: linear-gradient(to left, transparent, black 1.5rem);

        a {
            min-width: 0;
            overflow: hidden;
            text-overflow: ellipsis;
            color: inherit;
            text-decoration: none;
            transition: color var(--dur-base) var(--ease-out);

            &:hover {
                color: var(--text-color);
            }
        }

        @media (max-width: 900px) {
            display: none;
        }
    }

    /* one article and the arrow after it: the ribbon moves a step at a time */
    .step {
        display: flex;
        flex: 0 1 auto;
        align-items: center;
        gap: var(--space-2);
        min-width: 0;
        max-width: 15rem;
        margin-right: var(--space-2);
        overflow: hidden;
    }

    .thread-arrow {
        display: inline-flex;
        flex: none;
        color: var(--faint);
    }

    /* where the reader is now: the end of the thread, a touch stronger than the way there */
    .thread-current {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        font-weight: var(--weight-strong);
        color: var(--text-color);
    }

    .thread-more {
        margin-right: var(--space-2);
        color: var(--faint);
    }

    .library-link {
        display: grid;
        place-items: center;
        box-sizing: border-box;
        width: 36px;
        height: 36px;
        border: 1px solid transparent;
        border-radius: var(--radius-md);
        color: var(--muted);
        transition:
            color var(--dur-base) var(--ease-out),
            border-color var(--dur-fast),
            var(--press-transition);

        &:hover,
        &[aria-current="page"] {
            color: var(--text-color);
            border-color: var(--secondary);
        }

        /* narrow screens: one menu ("Aa") carries the library too */
        @media (max-width: 600px) {
            display: none;
        }
    }

    /* the same 36px box as the logo, so both ends of the bar mirror each other */
    .search-button {
        display: flex;
        align-items: center;
        gap: var(--space-1);
        box-sizing: border-box;
        height: 36px;
        padding: 0 var(--space-2) 0 var(--space-2);
        background: none;
        border: 1px solid transparent;
        border-radius: var(--radius-md);
        cursor: pointer;
        color: var(--muted);
        transition:
            color var(--dur-base) var(--ease-out),
            border-color var(--dur-fast),
            var(--press-transition);

        &:hover {
            color: var(--text-color);
            border-color: var(--secondary);
        }

        /* the keycap follows the button's colour */
        kbd {
            color: inherit;
        }

        @media (max-width: 600px) {
            kbd {
                display: none;
            }
        }
    }
</style>
