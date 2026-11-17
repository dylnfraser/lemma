<script lang="ts">
    import { onMount, tick } from "svelte";
    import { page } from "$app/state";
    import { library, type HistorySnapshot } from "$lib/library.svelte";
    import { notes } from "$lib/notes.svelte";
    import { slidingTabs } from "$lib/slidingTabs";
    import { DURATION, EASE_OUT, motion } from "$lib/motion";
    import { pick } from "$lib/voice";
    import Icon from "../../components/icons/Icon.svelte";
    import HistoryLedger from "../../components/library/HistoryLedger.svelte";
    import NotesList from "../../components/library/NotesList.svelte";
    import { monthInProse } from "../../components/library/readingProse";
    import SavedCards from "../../components/library/SavedCards.svelte";
    import LibraryEmpty from "../../components/LibraryEmpty.svelte";
    import ReaderLayout from "../../components/ReaderLayout.svelte";
    import Button from "../../components/ui/Button.svelte";
    import PageHeader from "../../components/ui/PageHeader.svelte";

    type Tab = "saved" | "history" | "notes";
    const requested = page.url.searchParams.get("tab");
    let tab = $state<Tab>(
        requested === "saved" || requested === "history" || requested === "notes"
            ? requested
            : library.saved.length > 0 || library.history.length === 0
              ? "saved"
              : "history",
    );

    // Reading 100 articles hangs a small ribbon on the heading, once: it's shown on this visit and never again.
    const ribbon = library.ribbonDue;
    onMount(() => {
        if (ribbon) library.markRibbonShown();
    });

    let month = $derived(monthInProse(library.readIn()));

    // ---------- clear history, with undo instead of a confirmation ----------

    const UNDO_MS = 8000;
    let cleared = $state<{ snapshot: HistorySnapshot; message: string } | null>(null);
    let undoTimer: ReturnType<typeof setTimeout> | undefined;

    let clearing = false;
    let panelArea = $state<HTMLElement>();

    /**
     * Swaps what the tab shows (the ledger for the empty page, or back) without a jump: the area eases from the old
     * content's height to the new one's while the new content fades in.
     */
    async function morphPanel(change: () => void) {
        const area = panelArea;
        const from = area?.offsetHeight ?? 0;
        change();
        await tick();
        if (!area) return;
        const to = area.offsetHeight;
        const duration = motion(DURATION.slow);
        if (!duration || from === to) return;
        area.animate([{ height: `${from}px`, overflow: "clip" }, { height: `${to}px`, overflow: "clip" }], {
            duration,
            easing: EASE_OUT,
        });
    }

    /**
     * Clearing animates before it happens: the rows on screen fade and lift away one after another, top to bottom;
     * then the history is cleared and the area eases to the empty page's height as it fades in. Rows off screen just
     * go. With reduced motion, it clears at once.
     */
    async function clearHistory() {
        if (clearing) return;
        const ledger = document.querySelector<HTMLElement>(".ledger");
        const duration = motion(240);
        if (ledger && duration) {
            clearing = true;
            const rows = [...ledger.querySelectorAll<HTMLElement>("li, section > :is(h2, .month)")].filter((row) => {
                const box = row.getBoundingClientRect();
                return box.bottom > 0 && box.top < innerHeight;
            });
            const STAGGER = 30;
            await Promise.allSettled(
                rows.slice(0, 14).map((row, i) =>
                    row.animate([{ opacity: 1, translate: "0 0" }, { opacity: 0, translate: "0 -6px" }], {
                        duration,
                        delay: i * STAGGER,
                        easing: "cubic-bezier(0.4, 0, 1, 1)",
                        fill: "forwards",
                    }).finished,
                ),
            );
            clearing = false;
        }
        const count = library.history.length;
        await morphPanel(() => {
            const snapshot = library.clearHistory();
            const articles = `${count} ${count === 1 ? "article" : "articles"}`;
            cleared = { snapshot, message: pick([`Cleared ${articles}`, `Cleared ${articles} from your history`, `History cleared, ${articles}`]) };
        });
        clearTimeout(undoTimer);
        undoTimer = setTimeout(() => (cleared = null), UNDO_MS);
    }

    // switching tabs: the area eases to the new tab's height rather than jumping
    function selectTab(next: Tab) {
        if (next === tab) return;
        morphPanel(() => (tab = next));
    }

    function undo() {
        if (!cleared) return;
        const { snapshot } = cleared;
        clearTimeout(undoTimer);
        morphPanel(() => {
            library.restoreHistory(snapshot);
            cleared = null;
        });
    }

    onMount(() => () => clearTimeout(undoTimer));

    // ---------- export ----------

    function exportLibrary() {
        const data = { from: "Lemma", version: 1, exportedAt: new Date().toISOString(), ...library.snapshot(), notes: $state.snapshot(notes.all) };
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = Object.assign(document.createElement("a"), { href: url, download: `lemma-library-${new Date().toISOString().slice(0, 10)}.json` });
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    let hasAnything = $derived(library.saved.length + library.history.length + notes.all.length > 0);
</script>

<svelte:head>
    <title>Your library • Lemma</title>
    <meta name="robots" content="noindex" />
</svelte:head>

<ReaderLayout>
    <PageHeader title="Your library" description="Kept only in this browser. Nothing here is sent anywhere.">
        {#snippet titleContent()}
            Your library
            {#if ribbon}
                <!-- a thank-you for the 100th article: shown once -->
                <span class="ribbon" title="100 articles read. Thank you for reading."><span>100</span></span>
            {/if}
        {/snippet}
    </PageHeader>

    <div class="toolbar">
        <div class="tabs segmented" role="tablist" use:slidingTabs={tab} aria-label="Library">
            <button type="button" role="tab" aria-selected={tab === "saved"} onclick={() => selectTab("saved")}>
                Saved <span class="count">{library.saved.length}</span>
            </button>
            <button type="button" role="tab" aria-selected={tab === "history"} onclick={() => selectTab("history")}>
                History <span class="count">{library.history.length}</span>
            </button>
            <button type="button" role="tab" aria-selected={tab === "notes"} onclick={() => selectTab("notes")}>
                Notes <span class="count">{notes.all.length}</span>
            </button>
        </div>

        <div class="actions">
            {#if tab === "history" && library.history.length > 0}
                <Button variant="quiet" size="sm" onclick={clearHistory}>Clear history</Button>
            {/if}
            {#if hasAnything}
                <Button variant="quiet" size="sm" onclick={exportLibrary} title="Download your saved articles, history and notes as JSON">
                    <Icon name="arrow-down" size="0.9em" /> Export
                </Button>
            {/if}
        </div>
    </div>

    <div class="panel-area" bind:this={panelArea}>
        <p class="undo" class:shown={cleared && tab === "history"} role="status">
            {#if cleared && tab === "history"}
                <span>{cleared.message}</span>
                <span class="dot" aria-hidden="true">·</span>
                <button type="button" onclick={undo}>Undo</button>
            {/if}
        </p>

        <div role="tabpanel">
            {#key tab}
                {#if tab === "saved"}
                    {#if library.saved.length === 0}<LibraryEmpty kind="saved" />{:else}<SavedCards entries={library.saved} />{/if}
                {:else if tab === "history"}
                    {#if library.history.length === 0}<LibraryEmpty kind="history" />{:else}<HistoryLedger entries={library.history} />{/if}
                {:else if notes.all.length === 0}
                    <LibraryEmpty kind="notes" />
                {:else}
                    <NotesList entries={notes.all} />
                {/if}
            {/key}
        </div>
    </div>

    {#if month}
        <p class="month">{month}</p>
    {/if}
</ReaderLayout>

<style>
    .toolbar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-3);
        padding-bottom: var(--space-3);
        border-bottom: 1px solid var(--rule);
    }

    .tabs {
        /* a segmented control (app.css) */
        gap: var(--space-1);
        padding: var(--space-1);

        button {
            display: inline-flex;
            align-items: center;
            gap: var(--space-2);
            padding: var(--space-2) var(--space-3);
            font-size: var(--text-sm);
        }

        .count {
            font-weight: var(--weight-regular);
            color: var(--faint);
            font-variant-numeric: tabular-nums;
        }
    }

    .actions {
        display: flex;
        gap: var(--space-3);
    }

    /* what the tab shows, and the undo line over its top */
    .panel-area {
        position: relative;
    }

    /* the undo line: always there (so screen readers hear it arrive), empty most of the time. It floats in the empty
       page's top margin rather than taking a line of its own, so showing it moves nothing. */
    .undo {
        position: absolute;
        z-index: 1;
        top: var(--space-3);
        left: 0;
        display: flex;
        align-items: baseline;
        gap: var(--space-2);
        margin: 0;
        font-size: var(--text-sm);
        color: var(--muted);

        span:first-child {
            animation: enter var(--dur-enter) var(--ease-out) backwards;
        }

        .dot {
            color: var(--faint);
        }

        button {
            padding: 0;
            border: none;
            background: none;
            font: inherit;
            font-weight: var(--weight-strong);
            color: var(--accent);
            text-decoration: underline;
            text-decoration-color: color-mix(in oklch, currentColor 40%, transparent);
            text-underline-offset: 0.22em;
            cursor: pointer;

            &:hover {
                color: var(--link-hover);
            }
        }
    }

    /* the month's reading, in a sentence, closing the page */
    .month {
        margin: var(--space-8) 0 var(--space-4);
        padding-top: var(--space-4);
        border-top: 1px solid color-mix(in oklch, var(--rule) 60%, transparent);
        font-family: var(--display-font);
        font-style: italic;
        color: var(--muted);
        text-align: center;
        text-wrap: balance;
    }

    /* the 100th-article ribbon: a little bookmark hung off the title */
    .ribbon {
        display: inline-grid;
        place-items: start center;
        width: 1.5em;
        height: 1.9em;
        margin-left: var(--space-2);
        padding-top: 0.25em;
        box-sizing: border-box;
        vertical-align: top;
        background: var(--accent);
        clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%);
        font-family: default-sans;
        font-size: var(--em-xs);
        font-weight: var(--weight-strong);
        font-variant-numeric: lining-nums tabular-nums;
        color: var(--page-bg);
        transform-origin: top center;
        animation: ribbon-drop var(--dur-slow) var(--ease-spring) 300ms backwards;

        span {
            font-size: var(--em-sm);
        }

        @media (prefers-reduced-motion: reduce) {
            animation: none;
        }
    }

    @keyframes ribbon-drop {
        from {
            translate: 0 -60%;
            opacity: 0;
        }
    }
</style>
