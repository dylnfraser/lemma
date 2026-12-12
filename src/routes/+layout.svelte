<script lang="ts">
    import "../app.css";
    import { flushSync, onMount } from "svelte";
    import { prefersReducedMotion } from "svelte/motion";
    import { onNavigate } from "$app/navigation";
    import { navigating, page } from "$app/state";
    import { permanentUrl } from "$lib/citation";
    import { library } from "$lib/library.svelte";
    import { installParallax } from "$lib/media/parallax";
    import { rise } from "$lib/motion";
    import { lateHour } from "$lib/settings.svelte";
    import { storageTrouble } from "$lib/storage.svelte";
    import { articleOnScreen } from "$lib/trail.svelte";
    import { pick } from "$lib/voice";
    import Navbar from "../components/Navbar.svelte";
    import PageScrollbar from "../components/PageScrollbar.svelte";
    import ShortcutsSheet from "../components/ShortcutsSheet.svelte";
    import SiteFooter from "../components/SiteFooter.svelte";
    import GlobalSearch from "../components/search/GlobalSearch.svelte";

    let { children } = $props();

    let canonicalUrl = $derived(`${page.url.origin}${page.url.pathname}`);
    let article = $derived(articleOnScreen(page.route.id, page.url.pathname));

    // ---------- link-to-title view transition ----------

    // the clicked link and the next article's h1 share a view-transition name. Skipped for links that wrap lines
    const HEADWORD = "lemma-headword";
    let followed: { link: HTMLAnchorElement; path: string; at: number } | null = null;

    function rememberLink(event: MouseEvent) {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const link = (event.target as Element | null)?.closest?.<HTMLAnchorElement>("article a[href]");
        if (!link || link.origin !== location.origin || !link.pathname.startsWith("/wiki/") || link.hash) return;
        followed = { link, path: link.pathname, at: performance.now() };
    }

    /** Resolves with the next article's h1, or null if it isn't there within `within` ms. */
    function titleArrives(previous: Element | null, within: number): Promise<HTMLElement | null> {
        return new Promise((resolve) => {
            const started = performance.now();
            const look = () => {
                const heading = document.querySelector<HTMLElement>("article h1");
                if (heading && heading !== previous) return resolve(heading);
                if (performance.now() - started > within) return resolve(null);
                // not rAF: rendering (and so rAF) is paused during the transition's update
                setTimeout(look, 16);
            };
            look();
        });
    }

    onNavigate((navigation) => {
        const clicked = followed;
        followed = null;
        if (!clicked || navigation.type !== "link" || navigation.to?.url.pathname !== clicked.path) return;
        if (performance.now() - clicked.at > 5000 || prefersReducedMotion.current || !document.startViewTransition)
            return;
        const { link } = clicked;
        if (!link.isConnected || link.getClientRects().length !== 1 || link.textContent!.length > 80) return;

        const previousTitle = document.querySelector("article h1");
        link.style.viewTransitionName = HEADWORD;
        return new Promise<void>((resolve) => {
            let heading: HTMLElement | null = null;
            const transition = document.startViewTransition(async () => {
                resolve();
                try {
                    await navigation.complete;
                } catch {
                    return;
                }
                heading = await titleArrives(previousTitle, 300);
                if (heading) heading.style.viewTransitionName = HEADWORD;
            });
            transition.finished.finally(() => {
                link.style.viewTransitionName = "";
                if (heading) heading.style.viewTransitionName = "";
            });
        });
    });

    // ---------- tab title and favicon ----------

    let saved = $derived(article ? library.isSaved(article) : false);
    let partway = $derived.by(() => {
        const progress = article ? (library.position(article)?.progress ?? 0) : 0;
        return progress > 0.02 && progress < 0.97;
    });

    // the page sets the title; this only adds or removes the prefix
    const PARTWAY = "◐ ";
    function syncTitle() {
        const base = document.title.startsWith(PARTWAY) ? document.title.slice(PARTWAY.length) : document.title;
        const next = partway && article ? PARTWAY + base : base;
        if (document.title !== next) document.title = next;
    }

    $effect(() => {
        void partway;
        void article;
        syncTitle();
    });

    // saved articles get a dot on the favicon
    let defaultIcon = "";
    let iconSvg: Promise<string | null> | null = null;
    let iconRequest = 0;

    async function showIcon(marked: boolean) {
        const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
        if (!link) return;
        defaultIcon ||= link.href;
        const request = ++iconRequest;
        if (!marked) {
            if (link.href !== defaultIcon) link.href = defaultIcon;
            return;
        }
        iconSvg ??= fetch(defaultIcon)
            .then((response) => (response.ok ? response.text() : null))
            .catch(() => null);
        const svg = await iconSvg;
        if (!svg || request !== iconRequest) return;
        const dot = '<circle cx="86" cy="22" r="19" fill="#b5541c" stroke="#F9F6F1" stroke-width="6"/>';
        link.href = `data:image/svg+xml,${encodeURIComponent(svg.replace("</svg>", `${dot}</svg>`))}`;
    }

    $effect(() => {
        showIcon(saved);
    });

    // ---------- reading late ----------

    let lateNote = $state<string | null>(null);
    let lateNoteTimer: ReturnType<typeof setTimeout>;

    // shown once ever, whether or not it's answered
    $effect(() => {
        if (!lateHour.noteDue) return;
        lateHour.dismiss();
        lateNote = pick(["Dimmed a little for the late hour.", "Dimmed a little, for the hour."]);
        clearTimeout(lateNoteTimer);
        lateNoteTimer = setTimeout(() => (lateNote = null), 10000);
    });

    function undoLate() {
        lateHour.undo();
        lateNote = null;
    }

    // ---------- storage refused ----------

    // the browser wouldn't keep a note, a save or the library (storage full, or blocked): said once, then left alone
    let storageNote = $state(false);
    let storageNoteTimer: ReturnType<typeof setTimeout>;

    $effect(() => {
        if (!storageTrouble.noteDue) return;
        storageTrouble.dismiss();
        storageNote = true;
        clearTimeout(storageNoteTimer);
        storageNoteTimer = setTimeout(() => (storageNote = false), 12000);
    });

    // ---------- print title page ----------

    let revisionId = $state<number | null>(null);
    let printed = $state<{ title: string; description: string; date: string; source: string } | null>(null);

    // reuses the page's own article promise, so this doesn't fetch again
    $effect(() => {
        revisionId = null;
        const data = page.data as { article?: () => Promise<{ meta: { revisionId: number | null } }> };
        if (!article || typeof data.article !== "function") return;
        let active = true;
        data.article().then(
            (result) => active && (revisionId = result.meta.revisionId ?? null),
            () => {},
        );
        return () => (active = false);
    });

    function handleBeforePrint() {
        if (!article) return;
        const read = library.history.find((entry) => entry.title === article)?.at ?? Date.now();
        flushSync(() => {
            printed = {
                title: document.querySelector("article h1")?.textContent?.trim() || article!,
                description: document.querySelector("article .description")?.textContent?.trim() ?? "",
                date: new Date(read).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }),
                source: permanentUrl(article!, revisionId),
            };
        });
    }

    onMount(installParallax);

    onMount(() => {
        const clock = setInterval(lateHour.refresh, 5 * 60 * 1000);
        // <svelte:head> rewrites the title on navigation
        const titleWatch = new MutationObserver(syncTitle);
        titleWatch.observe(document.head, { childList: true, subtree: true, characterData: true });
        document.addEventListener("click", rememberLink, true);
        return () => {
            clearInterval(clock);
            clearTimeout(lateNoteTimer);
            clearTimeout(storageNoteTimer);
            titleWatch.disconnect();
            document.removeEventListener("click", rememberLink, true);
        };
    });
</script>

<svelte:head>
    <link rel="canonical" href={canonicalUrl} />
    <meta property="og:url" content={canonicalUrl} />
</svelte:head>

<svelte:window onbeforeprint={handleBeforePrint} onafterprint={() => (printed = null)} />

{#if printed}
    <section class="print-title-page" aria-hidden="true">
        <p class="print-kicker">Printed from Lemma</p>
        <h1>{printed.title}</h1>
        {#if printed.description}<p class="print-description">{printed.description}</p>{/if}
        <p class="print-date">Read on {printed.date}</p>
        <p class="print-credit">From Wikipedia, the free encyclopedia, and the people who wrote it.<sup>1</sup></p>
        <p class="print-footnote"><sup>1</sup> This revision: {printed.source}. Text under CC BY-SA 4.0.</p>
    </section>
{/if}

<a class="skip-link" href="#main">Skip to content</a>
<Navbar />
{#if navigating.to}
    <!-- while the next page loads (the current one stays up meanwhile): a hairline creeping across under the navbar -->
    <div class="navigation-progress" aria-hidden="true"></div>
{/if}
<PageScrollbar />
<ShortcutsSheet />
{#if page.route.id !== "/"}
    <!-- The landing page has its own search box, so the overlay would only duplicate it. -->
    <GlobalSearch />
{/if}

{@render children()}

<SiteFooter />

{#if lateNote}
    <div class="quiet-note" role="status" transition:rise={{ y: -8 }}>
        <span>{lateNote}</span>
        <button type="button" onclick={undoLate}>Undo</button>
    </div>
{:else if storageNote}
    <div class="quiet-note" role="status" transition:rise={{ y: -8 }}>
        <span>This browser isn’t keeping your notes and saves. Its storage may be full or turned off.</span>
        <button type="button" onclick={() => (storageNote = false)}>OK</button>
    </div>
{/if}

<style>
    .navigation-progress {
        position: fixed;
        z-index: 22;
        top: calc(var(--nav-height) - 1px);
        left: 0;
        right: 0;
        height: 2px;
        background: color-mix(in oklch, var(--text-color) 55%, transparent);
        transform-origin: 0 50%;
        /* held back a moment, so quick navigations don't flicker it */
        animation:
            navigation-progress 2.5s cubic-bezier(0.1, 0.7, 0.2, 1) 120ms both,
            fade-in var(--dur-enter) var(--ease-out) 120ms both;
    }

    @keyframes navigation-progress {
        from {
            transform: scaleX(0);
        }

        to {
            transform: scaleX(0.9);
        }
    }

    .quiet-note {
        position: fixed;
        z-index: 30;
        top: calc(var(--nav-height) + var(--space-3));
        left: 50%;
        translate: -50% 0;
        display: flex;
        align-items: center;
        gap: var(--space-3);
        width: max-content;
        max-width: calc(100vw - 2rem);
        box-sizing: border-box;
        padding: var(--space-1) var(--space-1) var(--space-1) var(--space-4);
        border: 1px solid var(--rule);
        border-radius: var(--radius-pill);
        background: var(--bg-color);
        box-shadow: var(--shadow-popover);
        font-size: var(--text-sm);
        color: var(--text-color);

        button {
            height: 2rem;
            padding: 0 var(--space-3);
            border: none;
            border-radius: var(--radius-pill);
            background: none;
            font: inherit;
            font-weight: var(--weight-strong);
            color: var(--text-color);
            cursor: pointer;
            transition:
                background-color var(--dur-fast),
                var(--press-transition);

            &:hover {
                background: var(--hover-fill);
            }
        }
    }
</style>
