<script lang="ts">
    import { tick, untrack } from "svelte";
    import { CITATION_STYLES, formatCitation, type CitationStyle } from "$lib/citation";
    import { isKeyboardClick } from "$lib/focus";
    import { escapeCloses } from "$lib/layers";
    import { library } from "$lib/library.svelte";
    import { DURATION, EASE_OUT, fold, motion } from "$lib/motion";
    import type { SpokenAudio } from "$lib/article/types";
    import type { Snippet } from "svelte";
    import { slidingTabs } from "$lib/slidingTabs";
    import { playSound } from "$lib/sound";
    import Icon from "../icons/Icon.svelte";
    import CopyGlyph from "./CopyGlyph.svelte";
    import Popover from "../ui/Popover.svelte";

    // The row of things to do with an article: keep it, listen to it, cite it, print it.
    interface Props {
        title: string;
        description: string;
        thumbnail: string;
        spoken: SpokenAudio | null;
        revisionId: number | null;
        /** When the article was last edited (for the citation's date), once the page has fetched it. */
        lastEdited?: Date | null;
        /** More items for the end of the line. */
        children?: Snippet;
    }

    let { title, description, thumbnail, spoken, revisionId, lastEdited = null, children }: Props = $props();

    const uid = $props.id();

    /**
     * Swaps a pill's label ("Save" → "Saved") with the label easing to its new width: the pill fits whichever label is
     * showing, and the buttons beside it slide over rather than jumping.
     */
    async function easeLabel(button: Element | null | undefined, change: () => void) {
        const swap = button?.querySelector<HTMLElement>(".label-swap");
        const duration = motion(DURATION.base);
        if (!swap || !duration) return change();
        const from = swap.offsetWidth;
        change();
        await tick();
        const to = swap.offsetWidth;
        if (from !== to) swap.animate([{ width: `${from}px` }, { width: `${to}px` }], { duration, easing: EASE_OUT });
    }

    // ---------- save ----------

    let saved = $derived(library.isSaved(title));
    // only animate the bookmark when the reader toggles it, not when the page loads already saved
    let justSaved = $state(false);

    function toggleSaved(event: MouseEvent) {
        easeLabel(event.currentTarget as Element, () => {
            justSaved = library.toggleSaved({ title, description, thumbnail });
            if (justSaved) playSound("save");
        });
    }

    // ---------- listen ----------

    let listening = $state(false);
    let player = $state<HTMLAudioElement>();

    async function toggleListening() {
        listening = !listening;
        if (listening) {
            await tick();
            player?.play().catch(() => {});
        }
    }

    // ---------- cite ----------

    let citeOpen = $state(false);
    let style = $state<CitationStyle>("APA");
    let citePanel = $state<HTMLElement>();

    /** Makes a change to the citation, with the panel easing to its new height rather than snapping. */
    async function easeHeight(change: () => void) {
        const panel = citePanel;
        const duration = motion(DURATION.base);
        if (!panel || !duration) return change();
        // measure the panel before and after the new citation renders, then ease from one height to the other
        const from = panel.offsetHeight;
        change();
        await tick();
        const to = panel.offsetHeight;
        if (from !== to) panel.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration, easing: EASE_OUT });
    }

    function selectStyle(next: CitationStyle) {
        if (next === style) return;
        easeHeight(() => {
            style = next;
            copied = false;
        });
    }
    let revised = $state<Date | null>(null);
    // the date can arrive while the citation is showing, and add a line to it
    $effect(() => {
        const next = lastEdited;
        untrack(() => {
            if (next === revised) return;
            if (citeOpen) easeHeight(() => (revised = next));
            else revised = next;
        });
    });
    let copied = $state(false);
    let copyTimer: ReturnType<typeof setTimeout>;
    let citeRoot = $state<HTMLElement>();
    let citeText = $state<HTMLElement>();
    const accessed = new Date();

    let citation = $derived(formatCitation(style, { title, revisionId, revised, accessed }));

    async function toggleCite(event: MouseEvent) {
        citeOpen = !citeOpen;
        copied = false;
        if (!citeOpen) return;
        if (isKeyboardClick(event)) {
            await tick();
            citeRoot?.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]')?.focus();
        }
    }

    async function copyCitation() {
        try {
            await navigator.clipboard.writeText(citation);
            easeLabel(citeRoot?.querySelector(".copy"), () => (copied = true));
        } catch {
            // no clipboard access: select the text so it can be copied by hand
            const range = document.createRange();
            if (citeText) range.selectNodeContents(citeText);
            getSelection()?.removeAllRanges();
            getSelection()?.addRange(range);
        }
        clearTimeout(copyTimer);
        copyTimer = setTimeout(() => easeLabel(citeRoot?.querySelector(".copy"), () => (copied = false)), 1500);
    }

    function handleTabKeydown(event: KeyboardEvent) {
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
        event.preventDefault();
        const index = CITATION_STYLES.indexOf(style);
        const next = (index + (event.key === "ArrowRight" ? 1 : -1) + CITATION_STYLES.length) % CITATION_STYLES.length;
        selectStyle(CITATION_STYLES[next]);
        citeRoot?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
    }

    function handleWindowPointerDown(event: PointerEvent) {
        if (citeOpen && citeRoot && !citeRoot.contains(event.target as Node)) citeOpen = false;
    }

    $effect(() => {
        if (!citeOpen) return;
        return escapeCloses(() => {
            citeOpen = false;
            citeRoot?.querySelector<HTMLButtonElement>(".cite-toggle")?.focus();
        });
    });
</script>

<svelte:window onpointerdown={handleWindowPointerDown} />

<!-- one quiet line of text: Save · Cite · Listen. Each item's icon shows in the gap before it on hover or focus (the
     first one's hangs into the margin), and the bookmark stays once the article is saved. -->
<div class="actions">
    <button type="button" class="item save" class:saved class:bounce={justSaved && saved} aria-pressed={saved} onclick={toggleSaved}>
        <!-- the bookmark fills from the bottom when saved, and drains back down when not -->
        <span class="lead-icon save-icon" aria-hidden="true">
            <Icon name="bookmark" size="0.95em" />
            <span class="fill"><Icon name="bookmark-filled" size="0.95em" /></span>
        </span>
        <span class="label-swap">
            <span class:off={saved} aria-hidden={saved}>Save</span>
            <span class:off={!saved} aria-hidden={!saved}>Saved</span>
        </span>
    </button>

    <span class="cite" bind:this={citeRoot}>
        <button type="button" class="item cite-toggle" aria-expanded={citeOpen} aria-controls="{uid}-cite" onclick={toggleCite}>
            <span class="dot" aria-hidden="true">·</span>
            <span class="lead-icon" aria-hidden="true"><Icon name="quote" size="0.9em" /></span>
            Cite
        </button>

        {#if citeOpen}
            <Popover class="cite-panel" bind:element={citePanel} id="{uid}-cite" label="Cite this page">
                <div class="tabs segmented" role="tablist" use:slidingTabs={style} aria-label="Citation style">
                    {#each CITATION_STYLES as option}
                        <button
                            type="button"
                            role="tab"
                            aria-selected={style === option}
                            tabindex={style === option ? 0 : -1}
                            onclick={() => selectStyle(option)}
                            onkeydown={handleTabKeydown}>{option}</button
                        >
                    {/each}
                </div>
                <div role="tabpanel" aria-label="{style} citation">
                    <pre class="cite-text" class:code={style === "BibTeX"} bind:this={citeText}>{citation}</pre>
                </div>
                <div class="cite-footer">
                    <span class="note">{revisionId ? "Links to the exact version you're reading" : "Links to the live article"}</span>
                    <button type="button" class="copy" class:copied onclick={copyCitation}>
                        <CopyGlyph icon="copy" state={copied ? "done" : "idle"} size="0.85em" />
                        <span class="label-swap">
                            <span class:off={copied} aria-hidden={copied}>Copy</span>
                            <span class:off={!copied} aria-hidden={!copied}>Copied</span>
                        </span>
                    </button>
                </div>
            </Popover>
        {/if}
    </span>

    {#if spoken}
        <button type="button" class="item" aria-expanded={listening} aria-controls="{uid}-listen" onclick={toggleListening}>
            <span class="dot" aria-hidden="true">·</span>
            <span class="lead-icon" aria-hidden="true"><Icon name="headphones" size="0.95em" /></span>
            Listen{#if spoken.minutes}<span class="detail">&nbsp;({spoken.minutes} min)</span>{/if}
        </button>
    {/if}

    {@render children?.()}
</div>

{#if spoken && listening}
    <div class="listen" id="{uid}-listen" transition:fold>
        <!-- svelte-ignore a11y_media_has_caption (Spoken Wikipedia recordings have no caption files) -->
        <audio bind:this={player} controls preload="none">
            {#each spoken.sources as source}
                <source src={source.src} type={source.type} />
            {/each}
        </audio>
        <p class="recorded">
            A volunteer's reading from <a href="https://en.wikipedia.org/wiki/Wikipedia:Spoken_articles" target="_blank" rel="noopener noreferrer"
                >Spoken Wikipedia</a
            >{#if spoken.recorded}, recorded from the article as it was on {spoken.recorded}; it may not match the text below{/if}.
        </p>
    </div>
{/if}

<p class="sr-only" role="status">{copied ? "Citation copied" : ""}</p>

<style>
    .actions {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        gap: 0 var(--space-1);
        font-size: var(--text-sm);
        color: var(--muted);
    }

    /* plain words, not pills: the focus ring still applies (app.css) */
    .item {
        position: relative;
        display: inline-flex;
        align-items: baseline;
        padding: var(--space-1) 0;
        border: none;
        background: none;
        font: inherit;
        color: inherit;
        cursor: pointer;
        transition:
            color var(--dur-fast) var(--ease-out),
            var(--press-transition);

        &:hover,
        &[aria-expanded="true"] {
            color: var(--text-color);
        }
    }

    /* the separator, and in its place on hover or focus the item's icon */
    .dot {
        display: inline-block;
        width: 1.4em;
        text-align: center;
        transition: opacity var(--dur-fast) var(--ease-out);
    }

    .lead-icon {
        position: absolute;
        left: 0.22em;
        top: 50%;
        display: inline-grid;
        translate: 0 -50%;
        opacity: 0;
        scale: 0.85;
        transition:
            opacity var(--dur-fast) var(--ease-out),
            scale var(--dur-fast) var(--ease-out);

        > :global(*) {
            grid-area: 1 / 1;
        }
    }

    .item:is(:hover, :focus-visible) {
        .dot {
            opacity: 0;
        }

        .lead-icon {
            opacity: 1;
            scale: 1;
        }
    }

    /* the first item has no separator: its icon hangs in the margin, like hanging punctuation */
    .save .lead-icon {
        left: -1.35em;
    }

    .save.saved .lead-icon {
        opacity: 1;
        scale: 1;
    }

    .save.saved {
        color: var(--text-color);
    }

    .detail {
        color: var(--faint);
    }

    /* The showing label sets the width; the other lies over it, out of the layout. Changing, the old label slides
       up and away as the new one slides up into place. */
    .label-swap {
        position: relative;
        display: inline-grid;
        overflow: hidden;

        > span {
            grid-area: 1 / 1;
            text-align: start;
            white-space: nowrap;
            transition:
                opacity var(--dur-base) var(--ease-out),
                translate var(--dur-base) var(--ease-out);
        }

        > .off {
            position: absolute;
            top: 0;
            left: 0;
            opacity: 0;
            translate: 0 0.7em;
        }

        > span:first-child.off {
            translate: 0 -0.7em;
        }
    }

    /* the filled bookmark over the outline one, revealed from the bottom up */
    .save-icon .fill {
        display: inline-flex;
        clip-path: inset(100% 0 0 0);
        transition: clip-path var(--dur-base) var(--ease-out);
    }

    .saved .save-icon .fill {
        clip-path: inset(0 0 0 0);
    }

    /* one small bounce as it fills, only when the reader saves (not when the page opens already saved) */
    .save.bounce .save-icon {
        animation: bookmark-bounce var(--dur-base) var(--ease-spring);
    }

    @keyframes bookmark-bounce {
        50% {
            scale: 1.15;
        }
    }

    /* ---------- cite ---------- */

    .cite {
        position: relative;
    }

    /* the shell (card, corners, shadow, entrance) is <Popover>'s; here only where it sits, its size and padding */
    .cite :global(.cite-panel) {
        position: absolute;
        /* clips the citation while the panel eases between heights (border-box, so those heights include the padding) */
        overflow: hidden;
        z-index: 15;
        top: calc(100% + var(--space-2));
        left: 0;
        width: min(30rem, calc(100vw - 2.5rem));
        padding: var(--space-2);
        /* grown out of the Cite button */
        --pop-origin: 1.5rem 0;

        @media (max-width: 600px) {
            position: fixed;
            /* above the floating Sections button */
            z-index: 35;
            top: auto;
            bottom: calc(1rem + env(safe-area-inset-bottom));
            left: 1.25rem;
            --pop-origin: 50% 100%;
        }
    }

    /* a segmented control (app.css) */
    .tabs {
        gap: var(--space-1);
        padding: var(--space-1);

        button {
            flex: 1;
            padding: var(--space-1) 0;
            font-size: var(--text-xs);
        }
    }

    .cite-text {
        margin: var(--space-2) 0 0;
        padding: var(--space-3) var(--space-3);
        max-height: 12rem;
        overflow: auto;
        border-radius: var(--radius-md);
        background: var(--page-bg);
        font-family: inherit;
        font-size: var(--text-sm);
        line-height: 1.55;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        user-select: all;

        &.code {
            font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
            font-size: var(--text-xs);
        }
    }

    .cite-footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-3);
        margin-top: var(--space-2);
    }

    .note {
        font-size: var(--text-xs);
        color: var(--muted);
    }

    .copy {
        display: inline-flex;
        align-items: center;
        gap: var(--space-1);
        height: 1.8rem;
        padding: 0 var(--space-3);
        border: none;
        border-radius: var(--radius-pill);
        background: var(--text-color);
        font: inherit;
        font-size: var(--text-xs);
        font-weight: var(--weight-strong);
        color: var(--bg-color);
        cursor: pointer;
        transition:
            background-color var(--dur-fast),
            var(--press-transition);

    }

    /* ---------- listen ---------- */

    .listen {
        margin-top: var(--space-4);

        audio {
            display: block;
            width: 100%;
            height: 40px;
        }
    }

    .recorded {
        margin: var(--space-2) 0 0;
        font-size: var(--text-xs);
        line-height: 1.5;
        color: var(--muted);

        a {
            color: inherit;
        }
    }

    @media print {
        .actions,
        .listen {
            display: none;
        }
    }
</style>
