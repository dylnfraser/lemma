<!--
    @component
    Highlights, notes, quote brackets, citation flags and the "stopped here" line, positioned over .article-body.
-->
<script lang="ts">
    import { tick } from "svelte";
    import { lineBoxes, rangesForAnchors, type TextAnchor } from "$lib/article/anchors";
    import { quoted } from "$lib/article/quoted.svelte";
    import { HIGHLIGHT_COLORS, notes, type Annotation, type HighlightColor } from "$lib/notes.svelte";
    import { seededBetween } from "$lib/seeded";
    import Mark from "../hand/Mark.svelte";
    import Icon from "../icons/Icon.svelte";
    import Note from "../hand/Note.svelte";
    import Popover from "../ui/Popover.svelte";

    type Box = { left: number; top: number; width: number; height: number };

    interface Props {
        title: string;
        body: HTMLElement | undefined;
        /** changes when sections fold or unfold, to trigger a relayout */
        version: unknown;
        /** ids of the "citation needed" flags */
        claims: string[];
        /** right margin has room for notes */
        wide: boolean;
        /** last reading position: heading id and offset past it */
        stopped: { headingId: string; offset: number } | null;
        /** passage from a shared link */
        quote: TextAnchor | null;
        /** px from the top of the viewport taken as the reading line */
        eyeLine?: number;
    }

    let { title, body, version, claims, wide, stopped, quote, eyeLine = 140 }: Props = $props();

    const mountedAt = Date.now();

    let highlights = $state<{ id: string; lines: Box[]; fresh: boolean; note: boolean; color: HighlightColor }[]>([]);
    // roomy: wide screen and clear of the infobox, so the note gets a bracket and margin text
    let marginNotes = $state<
        { id: string; top: number; height: number; noteTop: number; text: string; roomy: boolean }[]
    >([]);
    let noteBrackets = $state<{ key: string; top: number; height: number }[]>([]);
    let roomyIds = $derived(new Set(marginNotes.filter((note) => note.roomy).map((note) => note.id)));
    let brackets = $state<{ key: string; top: number; height: number }[]>([]);
    let flags = $state<{ id: string; box: Box; inMargin: boolean }[]>([]);
    let stoppedY = $state<number | null>(null);
    let stoppedGone = $state(false);
    let quoteLines = $state<Box[]>([]);

    // CSS Custom Highlight API where supported (ranges don't drift on reflow), SVG strokes otherwise.
    // one highlight per colour (styled in app.css), plus plain "lemma-highlight" for a shared quote
    const HIGHLIGHT_NAME = "lemma-highlight";
    const nativeHighlights = typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight !== "undefined";
    const highlightNames = [HIGHLIGHT_NAME, ...HIGHLIGHT_COLORS.map((color) => `${HIGHLIGHT_NAME}-${color.id}`)];

    $effect(() => () => {
        if (nativeHighlights) for (const name of highlightNames) CSS.highlights.delete(name);
    });

    // native highlights can't animate, so new ones wipe in as plain boxes first
    const WIPE_MS = 300;
    const WIPE_STAGGER = 80;
    let wiping = $state<{ id: string; color: HighlightColor; lines: Box[] }[]>([]);
    // wipe boxes are measured relative to this layer, not the body
    let inkLayer = $state<HTMLElement>();
    const wiped = new Set<string>();

    // for hit-testing the pointer; ranges stay valid across reflow
    const liveRanges = new Map<string, Range>();

    let editing = $state<{ annotation: Annotation; top: number; text: string } | null>(null);
    let hovered = $state<{ id: string; top: number; left: number } | null>(null);
    let editor = $state<HTMLElement>();

    function relativeTop(element: Element, origin: DOMRect) {
        return element.getBoundingClientRect().top - origin.top;
    }

    function layout() {
        if (!body?.isConnected) return;
        const origin = body.getBoundingClientRect();
        const own = notes.forArticle(title);
        const shared = quoted.forArticle(title);
        const anchors: TextAnchor[] = [
            ...own.map((a) => ({ quote: a.quote, prefix: a.prefix ?? "", suffix: a.suffix ?? "" })),
            ...shared,
        ];
        if (quote) anchors.push(quote);
        const ranges = rangesForAnchors(body, anchors);
        liveRanges.clear();

        highlights = own.flatMap((annotation, i) => {
            const range = ranges[i];
            if (!range) return [];
            liveRanges.set(annotation.id, range);
            return [
                {
                    id: annotation.id,
                    lines: lineBoxes(range, origin),
                    fresh: annotation.at > mountedAt,
                    note: annotation.kind === "note",
                    color: annotation.color ?? "yellow",
                },
            ];
        });

        // notes go below the infobox when it's in the same margin
        const infobox = wide ? document.querySelector(".infobox-slot") : null;
        const infoboxFloor = infobox ? infobox.getBoundingClientRect().bottom - origin.top + 16 : -Infinity;
        const spans = own
            .flatMap((annotation) => {
                const lines = highlights.find((h) => h.id === annotation.id)?.lines;
                if (annotation.kind !== "note" || !annotation.note || !lines?.length) return [];
                const last = lines[lines.length - 1];
                return [
                    {
                        id: annotation.id,
                        top: lines[0].top,
                        height: last.top + last.height - lines[0].top,
                        text: annotation.note,
                    },
                ];
            })
            .sort((a, b) => a.top - b.top);

        // overlapping or touching passages share one bracket so brackets don't cross
        const groups: (typeof spans)[] = [];
        for (const span of spans) {
            const group = groups.at(-1);
            const bottom = group ? Math.max(...group.map((each) => each.top + each.height)) : -Infinity;
            if (group && span.top <= bottom + 6) group.push(span);
            else groups.push([span]);
        }

        // rough handwritten height: 22px per ~22 chars
        const textHeight = (text: string) => 22 * Math.ceil(Math.max(1, text.length) / 22);
        const GAP = 8;
        let floor = -Infinity;
        const placedNotes: typeof marginNotes = [];
        const placedBrackets: typeof noteBrackets = [];
        for (const group of groups) {
            const top = group[0].top;
            const height = Math.max(...group.map((each) => each.top + each.height)) - top;
            const total = group.reduce((sum, each) => sum + textHeight(each.text), 0) + GAP * (group.length - 1);
            // centred on the bracket unless that would overlap the previous note
            const centred = top + height / 2 - total / 2;
            // no room beside the infobox: use the compact form
            const roomy = wide && centred >= infoboxFloor;
            let y = Math.max(centred, floor);
            for (const span of group) {
                placedNotes.push({ ...span, noteTop: roomy ? y : span.top, roomy });
                y += textHeight(span.text) + GAP;
            }
            if (roomy) {
                floor = y + GAP;
                placedBrackets.push({ key: group.map((each) => each.id).join("|"), top, height });
            }
        }
        marginNotes = placedNotes;
        noteBrackets = placedBrackets;

        brackets = shared.flatMap((entry, i) => {
            const range = ranges[own.length + i];
            const lines = range ? lineBoxes(range, origin) : [];
            if (!lines.length) return [];
            const top = lines[0].top;
            const last = lines[lines.length - 1];
            return [{ key: `${entry.prefix}|${entry.quote}`, top, height: last.top + last.height - top }];
        });

        const quoteRange = quote ? ranges[ranges.length - 1] : null;
        quoteLines = quoteRange && !nativeHighlights ? lineBoxes(quoteRange, origin) : [];

        if (nativeHighlights) {
            // fresh ones wipe in first (see `wiping`), then join the native highlight
            const motionOk = !matchMedia("(prefers-reduced-motion: reduce)").matches;
            for (const highlight of highlights) {
                if (highlight.note || !highlight.fresh || wiped.has(highlight.id)) continue;
                wiped.add(highlight.id);
                if (!motionOk) continue;
                const range = liveRanges.get(highlight.id);
                const layerBox = inkLayer?.getBoundingClientRect();
                const lines = range && layerBox ? lineBoxes(range, layerBox) : highlight.lines;
                wiping = [...wiping, { id: highlight.id, color: highlight.color, lines }];
                const total = WIPE_MS + WIPE_STAGGER * (highlight.lines.length - 1);
                setTimeout(() => {
                    wiping = wiping.filter((each) => each.id !== highlight.id);
                    schedule(0);
                }, total);
            }
            const sweeping = new Set(wiping.map((each) => each.id));
            for (const color of HIGHLIGHT_COLORS) {
                const marked = own.flatMap((annotation, i) =>
                    annotation.kind === "highlight" &&
                    (annotation.color ?? "yellow") === color.id &&
                    ranges[i] &&
                    !sweeping.has(annotation.id)
                        ? [ranges[i]!]
                        : [],
                );
                CSS.highlights.set(`${HIGHLIGHT_NAME}-${color.id}`, new Highlight(...marked));
            }
            CSS.highlights.set(HIGHLIGHT_NAME, new Highlight(...(quoteRange ? [quoteRange] : [])));
        }

        const infoboxBottom = infobox ? infobox.getBoundingClientRect().bottom - origin.top : -Infinity;
        flags = claims.flatMap((id) => {
            const element = body!.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
            if (!element) return [];
            const rect = element.getBoundingClientRect();
            if (rect.width === 0) return [];
            const box = {
                left: rect.left - origin.left,
                top: rect.top - origin.top,
                width: rect.width,
                height: rect.height,
            };
            return [{ id, box, inMargin: wide && box.top > infoboxBottom }];
        });

        if (stopped && !stoppedGone) {
            const heading = stopped.headingId ? document.getElementById(stopped.headingId) : null;
            stoppedY = heading
                ? relativeTop(heading, origin) + stopped.offset + eyeLine
                : stopped.offset + eyeLine - (origin.top + window.scrollY);
        } else {
            stoppedY = null;
        }
    }

    let timer: ReturnType<typeof setTimeout>;
    function schedule(delay = 150) {
        clearTimeout(timer);
        timer = setTimeout(layout, delay);
    }

    let lastVersion: unknown = undefined;
    $effect(() => {
        // include note text so editing a note relayouts immediately
        void notes.forArticle(title).map((annotation) => `${annotation.kind}:${annotation.note ?? ""}`);
        void quoted.forArticle(title);
        void wide;
        void stopped;
        void quote;
        void claims;
        // wait for the fold animation
        const folded = version !== lastVersion && lastVersion !== undefined;
        lastVersion = version;
        schedule(folded ? 340 : 0);
    });

    $effect(() => {
        if (!body) return;
        // images loading, font size changes, resizes
        const observer = new ResizeObserver(() => schedule(200));
        observer.observe(body);
        document.fonts?.ready.then(() => schedule(0));
        return () => {
            observer.disconnect();
            clearTimeout(timer);
        };
    });

    function handleScroll() {
        if (stoppedY === null || stoppedGone || !body) return;
        // hide for good once scrolled past
        const viewportY = body.getBoundingClientRect().top + stoppedY;
        if (viewportY < 0) stoppedGone = true;
    }

    function openNote(id: string) {
        const annotation = notes.forArticle(title).find((a) => a.id === id);
        const note = marginNotes.find((n) => n.id === id);
        if (!annotation || !note) return;
        hovered = null;
        editing = { annotation, top: note.top, text: annotation.note ?? "" };
        tick().then(() => editor?.querySelector("textarea")?.focus());
    }

    function saveNote() {
        if (!editing) return;
        const text = editing.text.trim();
        if (text) notes.update(editing.annotation.id, { note: text });
        else notes.remove(editing.annotation.id);
        editing = null;
    }

    function deleteNote() {
        if (editing) notes.remove(editing.annotation.id);
        editing = null;
    }

    let hideTimer: ReturnType<typeof setTimeout>;
    let hoverFrame = 0;

    /** highlight under a client point, and the line rect hit */
    function highlightAt(x: number, y: number) {
        for (const highlight of highlights) {
            if (highlight.note) continue;
            const range = liveRanges.get(highlight.id);
            if (!range) continue;
            for (const rect of range.getClientRects()) {
                if (x >= rect.left && x <= rect.right && y >= rect.top - 2 && y <= rect.bottom + 2)
                    return { id: highlight.id, rect };
            }
        }
        return null;
    }

    function showToolsAt(x: number, y: number) {
        if (!body) return;
        const hit = highlightAt(x, y);
        if (!hit) return hideToolsSoon();
        clearTimeout(hideTimer);
        if (hovered?.id === hit.id) return;
        const origin = body.getBoundingClientRect();
        // centred on the whole passage, above its first line
        const range = liveRanges.get(hit.id)!;
        const first = range.getClientRects()[0] ?? hit.rect;
        const whole = range.getBoundingClientRect();
        hovered = {
            id: hit.id,
            top: first.top - origin.top - 6,
            left: Math.max(90, Math.min(whole.left + whole.width / 2 - origin.left, origin.width - 90)),
        };
    }

    function hideToolsSoon() {
        clearTimeout(hideTimer);
        if (hovered) hideTimer = setTimeout(() => (hovered = null), 260);
    }

    function handleBodyPointerMove(event: PointerEvent) {
        if (event.pointerType !== "mouse") return;
        // pointer is on the toolbar, which is inside the body
        if ((event.target as Element).closest?.(".marginalia-popover")) return clearTimeout(hideTimer);
        if (getSelection()?.isCollapsed === false) return;
        const { clientX, clientY } = event;
        hoverFrame ||= requestAnimationFrame(() => {
            hoverFrame = 0;
            showToolsAt(clientX, clientY);
        });
    }

    // touch has no hover, so a tap opens the toolbar
    function handleBodyClick(event: MouseEvent) {
        if ((event.target as Element).closest?.("a, button, input, textarea, .marginalia-popover")) return;
        if (getSelection()?.isCollapsed === false) return;
        showToolsAt(event.clientX, event.clientY);
    }

    function recolour(id: string, color: HighlightColor) {
        notes.update(id, { color });
    }

    function handleOutside(event: PointerEvent) {
        const target = event.target as Element;
        if (target.closest?.(".marginalia-popover, .margin-note")) return;
        if (editing) saveNote();
        if (hovered && !target.closest?.(".article-body")) hovered = null;
    }

    $effect(() => {
        if (!body) return;
        const element = body;
        element.addEventListener("click", handleBodyClick);
        element.addEventListener("pointermove", handleBodyPointerMove);
        element.addEventListener("pointerleave", hideToolsSoon);
        return () => {
            element.removeEventListener("click", handleBodyClick);
            element.removeEventListener("pointermove", handleBodyPointerMove);
            element.removeEventListener("pointerleave", hideToolsSoon);
            cancelAnimationFrame(hoverFrame);
            clearTimeout(hideTimer);
        };
    });

    function keydown(event: KeyboardEvent) {
        if (event.key !== "Escape") return;
        if (editing) {
            editing = null;
            event.stopPropagation();
        } else if (hovered) {
            hovered = null;
        }
    }

    // seeded per stroke so the tilt is stable across renders
    const tiltOf = (id: string, i: number) => seededBetween(`${id}:${i}`, -0.6, 0.6).toFixed(2);
</script>

<svelte:window onscroll={handleScroll} onpointerdown={handleOutside} onkeydown={keydown} />

<div class="ink" aria-hidden="true" bind:this={inkLayer}>
    {#each wiping as sweep (sweep.id)}
        {#each sweep.lines as line, i}
            <span
                class="wipe"
                style:left="{line.left}px"
                style:top="{line.top}px"
                style:width="{line.width}px"
                style:height="{line.height}px"
                style:background="var(--hl-{sweep.color})"
                style:animation-delay="{i * WIPE_STAGGER}ms"
                style:animation-duration="{WIPE_MS}ms"
            ></span>
        {/each}
    {/each}
    {#each highlights as highlight (highlight.id)}
        {#if !highlight.note && !nativeHighlights}
            {#each highlight.lines as line, i}
                <svg
                    class="stroke"
                    class:fresh={highlight.fresh}
                    viewBox="0 0 100 20"
                    preserveAspectRatio="none"
                    style:left="{line.left - 3}px"
                    style:top="{line.top + line.height * 0.08}px"
                    style:width="{line.width + 6}px"
                    style:height="{line.height * 0.88}px"
                    style:rotate="{tiltOf(highlight.id, i)}deg"
                    style:--i={i}
                    style:--ink="var(--hl-{highlight.color})"
                >
                    <path
                        d="M2 6.2C20 3.6 60 4.6 97 3.1 98.6 7 98 12 98.6 16.1 70 17.6 30 15.6 3 17.6 1.6 13 2.6 9 2 6.2Z"
                    />
                    <path
                        d="M5 4.2C35 3 65 5.6 94.2 4.6 95 8 94.6 11 95.6 14.2 65 15.1 35 13.6 4.6 15.1 4 11 5.6 8 5 4.2Z"
                    />
                </svg>
            {/each}
        {/if}
    {/each}
    {#each quoteLines as line, i (i)}
        <svg
            class="stroke fresh"
            viewBox="0 0 100 20"
            preserveAspectRatio="none"
            style:left="{line.left - 3}px"
            style:top="{line.top + line.height * 0.08}px"
            style:width="{line.width + 6}px"
            style:height="{line.height * 0.88}px"
            style:--i={i}
        >
            <path d="M2 6.2C20 3.6 60 4.6 97 3.1 98.6 7 98 12 98.6 16.1 70 17.6 30 15.6 3 17.6 1.6 13 2.6 9 2 6.2Z" />
            <path d="M5 4.2C35 3 65 5.6 94.2 4.6 95 8 94.6 11 95.6 14.2 65 15.1 35 13.6 4.6 15.1 4 11 5.6 8 5 4.2Z" />
        </svg>
    {/each}
</div>

<div class="pencil" aria-hidden="true">
    {#each highlights as highlight (highlight.id)}
        {#if highlight.note && !roomyIds.has(highlight.id)}
            {#each highlight.lines as line}
                <svg
                    class="underline"
                    viewBox="0 0 100 6"
                    preserveAspectRatio="none"
                    style:left="{line.left}px"
                    style:top="{line.top + line.height - 3}px"
                    style:width="{line.width}px"
                >
                    <path d="M1 3.6C25 2.6 50 4.2 75 3S95 2.8 99 2.4" />
                </svg>
            {/each}
        {/if}
    {/each}

    {#each noteBrackets as bracket (bracket.key)}
        <span class="note-bracket" style:top="{bracket.top}px" style:height="{Math.max(bracket.height, 16)}px">
            <Mark name="bracket" flip="x" draw={false} />
        </span>
    {/each}

    {#each brackets as bracket (bracket.key)}
        <span class="bracket" style:top="{bracket.top}px" style:height="{Math.max(bracket.height, 16)}px">
            <Mark name="bracket" />
        </span>
    {/each}

    {#each flags as flag (flag.id)}
        <span
            class="flag-circle"
            style:left="{flag.box.left - 5}px"
            style:top="{flag.box.top - 3}px"
            style:width="{flag.box.width + 10}px"
            style:height="{flag.box.height + 6}px"
        >
            <Mark name="circle" id="flag:{title}:{flag.id}" />
        </span>
        {#if flag.inMargin}
            <Note class="flag-query" text="?" tilt={-4} style="top: {flag.box.top - 4}px" />
        {/if}
    {/each}

    {#if stoppedY !== null}
        <div class="stopped" class:gone={stoppedGone} class:wide style:top="{stoppedY}px">
            <Mark name="strike" id="stopped:{title}" />
            <Note class="stopped-note" text="you stopped here" />
        </div>
    {/if}
</div>

{#each marginNotes as note (note.id)}
    <button
        type="button"
        class="margin-note"
        class:wide={note.roomy}
        style:top="{note.noteTop}px"
        onclick={() => openNote(note.id)}
        aria-label="Your note: {note.text}. Edit"
    >
        {#if note.roomy}{note.text}{:else}<span aria-hidden="true">✱</span>{/if}
    </button>
{/each}

{#if editing}
    <Popover
        class="marginalia-popover editor {wide ? 'wide' : ''}"
        origin="top left"
        label="Your note"
        bind:element={editor}
        style="top: {editing.top + (wide ? 0 : 28)}px"
    >
        <textarea
            rows="3"
            bind:value={editing.text}
            aria-label="Note"
            onkeydown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    saveNote();
                }
            }}></textarea>
        <div class="row">
            <button type="button" class="quiet" onclick={deleteNote}>Delete</button>
            <button type="button" class="primary" onclick={saveNote}>Done</button>
        </div>
    </Popover>
{/if}

{#if hovered}
    {@const id = hovered.id}
    {@const current = notes.forArticle(title).find((annotation) => annotation.id === id)?.color ?? "yellow"}
    <Popover
        class="marginalia-popover highlight-tools"
        role="toolbar"
        label="Highlight"
        style="top: {hovered.top}px; left: {hovered.left}px"
        onpointerenter={() => clearTimeout(hideTimer)}
        onpointerleave={hideToolsSoon}
    >
        {#each HIGHLIGHT_COLORS as color (color.id)}
            <button
                type="button"
                class="swatch"
                class:current={current === color.id}
                style:--swatch="var(--hl-{color.id})"
                aria-label="{color.label}{current === color.id ? ' (current)' : ''}"
                aria-pressed={current === color.id}
                title={color.label}
                onclick={() => recolour(id, color.id)}
            ></button>
        {/each}
        <span class="divider" aria-hidden="true"></span>
        <button
            type="button"
            class="remove"
            onclick={() => {
                notes.remove(id);
                hovered = null;
            }}
        >
            <Icon name="x" size="0.85em" />Remove
        </button>
    </Popover>
{/if}

<style>
    .ink,
    .pencil {
        position: absolute;
        inset: 0;
        pointer-events: none;
    }

    /* .article-body isolates, so this stays within it */
    .ink {
        z-index: -1;
    }

    .wipe {
        position: absolute;
        animation-name: highlight-sweep;
        animation-timing-function: cubic-bezier(0.33, 0, 0.2, 1);
        animation-fill-mode: both;
    }

    @keyframes highlight-sweep {
        from {
            clip-path: inset(0 100% 0 0);
        }

        to {
            clip-path: inset(0 0 0 0);
        }
    }

    .stroke {
        position: absolute;
        overflow: visible;

        path {
            fill: var(--ink, var(--highlighter));
            /* translucent so overlaps darken */
            opacity: 0.7;
        }

        &.fresh {
            animation: highlight-wipe var(--dur-slow) var(--ease-out) backwards;
            animation-delay: calc(min(var(--i) * 90ms, var(--stagger-max)) + 120ms);
        }
    }

    @keyframes highlight-wipe {
        from {
            clip-path: inset(0 100% 0 0);
        }

        to {
            clip-path: inset(0 0 0 0);
        }
    }

    .underline {
        position: absolute;
        height: 5px;
        overflow: visible;

        path {
            fill: none;
            stroke: var(--pencil);
            stroke-width: 1.2px;
            stroke-linecap: round;
            vector-effect: non-scaling-stroke;
        }
    }

    .note-bracket {
        position: absolute;
        left: calc(100% + var(--space-2));
        width: 0.6rem;
        display: flex;

        :global(.hand-mark) {
            width: 100%;
            height: 100%;
        }
    }

    .bracket {
        position: absolute;
        left: -0.95rem;
        width: 0.55rem;
        display: flex;

        :global(.hand-mark) {
            width: 100%;
            height: 100%;
            opacity: 0.7;
        }
    }

    .flag-circle {
        position: absolute;
        display: flex;

        :global(.hand-mark) {
            width: 100%;
            height: 100%;
        }
    }

    .pencil :global(.flag-query) {
        position: absolute;
        left: calc(100% + 0.9rem);
    }

    .stopped {
        position: absolute;
        left: -0.5rem;
        right: -0.5rem;
        height: 0;
        transition: opacity var(--dur-slow) var(--ease-out);

        &.wide {
            right: calc(-1 * min(12rem, var(--side-width, 0px)));
        }

        &.gone {
            opacity: 0;
        }

        :global(.mark-strike) {
            position: absolute;
            left: 0;
            top: -0.25em;
            width: 100%;
            opacity: 0.85;
        }

        :global(.stopped-note) {
            position: absolute;
            right: 0;
            bottom: 0.2rem;
        }
    }

    .margin-note,
    .note-bracket {
        animation: fade-in var(--dur-base) var(--ease-out) backwards;
    }

    .margin-note {
        position: absolute;
        left: -1.35rem;
        width: 1.1rem;
        padding: 0;
        border: none;
        background: none;
        font-family: var(--hand-font);
        font-size: var(--text-base);
        line-height: 1.2;
        color: var(--pencil);
        text-align: left;
        cursor: pointer;

        &.wide {
            left: calc(100% + var(--space-2) + 0.6rem + var(--space-3));
            width: min(12rem, var(--side-width, 12rem));
            font-size: var(--text-lg);
            line-height: 22px;
            overflow-wrap: break-word;
        }

        &:hover {
            color: var(--text-color);
        }
    }

    :global(.marginalia-popover) {
        position: absolute;
        z-index: 20;
        font-size: var(--text-sm);
    }

    :global(.marginalia-popover.editor) {
        left: 0;
        width: min(20rem, 100%);
    }

    :global(.marginalia-popover.editor.wide) {
        left: calc(100% + var(--gap, 2rem));
        width: min(16rem, var(--side-width, 16rem));
    }

    :global(div.popover.marginalia-popover.highlight-tools) {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        padding: var(--space-1) var(--space-1) var(--space-1) var(--space-3);
        border-color: var(--text-color);
        border-radius: var(--radius-pill);
        background: var(--text-color);
        color: var(--bg-color);
        font-family: default-sans;
        translate: -50% -100%;
        --pop-origin: 50% 100%;

        .swatch {
            width: 1.1rem;
            height: 1.1rem;
            padding: 0;
            border: none;
            border-radius: var(--radius-pill);
            /* over the page colour, as it renders on the text */
            background: linear-gradient(var(--swatch), var(--swatch)), var(--page-bg);
            cursor: pointer;
            transition:
                scale var(--dur-fast) var(--ease-spring),
                box-shadow var(--dur-fast) var(--ease-out),
                var(--press-transition);

            &:hover {
                scale: 1.15;
            }

            &.current {
                outline: 1.5px solid var(--bg-color);
                outline-offset: 2px;
            }
        }

        .divider {
            width: 1px;
            height: 1.1rem;
            margin: 0 0 0 var(--space-1);
            background: color-mix(in oklch, var(--bg-color) 25%, transparent);
        }

        .remove {
            display: inline-flex;
            align-items: center;
            gap: var(--space-1);
            height: 1.75rem;
            padding: 0 var(--space-3);
            border: none;
            border-radius: var(--radius-pill);
            background: none;
            font: inherit;
            font-size: var(--text-xs);
            font-weight: var(--weight-strong);
            color: inherit;
            cursor: pointer;
            transition:
                background-color var(--dur-base) var(--ease-out),
                var(--press-transition);

            &:hover {
                background: color-mix(in oklch, var(--bg-color) 16%, transparent);
            }
        }
    }

    :global(.marginalia-popover) textarea {
        display: block;
        box-sizing: border-box;
        width: 100%;
        padding: var(--space-2);
        border: 1px solid var(--rule);
        border-radius: var(--radius-md);
        background: var(--page-bg);
        font-family: var(--hand-font);
        font-size: var(--text-lg);
        line-height: 1.2;
        color: var(--text-color);
        resize: vertical;
    }

    :global(div.popover.marginalia-popover.editor) {
        width: min(17rem, 70vw);
        padding: var(--space-2);
        border-color: var(--text-color);
        background: var(--text-color);
        color: var(--bg-color);
        font-family: default-sans;

        textarea {
            border: none;
            background: color-mix(in oklch, var(--bg-color) 9%, transparent);
            color: inherit;
            resize: none;
            outline: none;
            transition: background-color var(--dur-fast) var(--ease-out);

            &:focus-visible {
                background: color-mix(in oklch, var(--bg-color) 18%, transparent);
            }
        }

        .row {
            gap: var(--space-1);
        }

        button {
            height: 1.9rem;
            padding: 0 var(--space-3);
            font-size: var(--text-xs);
            color: color-mix(in oklch, var(--bg-color) 75%, transparent);

            &:hover {
                background: color-mix(in oklch, var(--bg-color) 16%, transparent);
                color: var(--bg-color);
            }

            &.primary {
                background: var(--bg-color);
                color: var(--text-color);

                &:hover {
                    background: color-mix(in oklch, var(--bg-color) 88%, var(--text-color));
                    color: var(--text-color);
                }
            }
        }
    }

    :global(.marginalia-popover) .row {
        display: flex;
        justify-content: flex-end;
        gap: var(--space-2);
        margin-top: var(--space-2);
    }

    :global(.marginalia-popover) button {
        padding: var(--space-1) var(--space-3);
        border: none;
        border-radius: var(--radius-pill);
        background: none;
        font: inherit;
        font-weight: var(--weight-strong);
        color: var(--muted);
        cursor: pointer;
        transition:
            background-color var(--dur-fast),
            color var(--dur-fast),
            var(--press-transition);

        &:hover {
            background: var(--hover-fill);
            color: var(--text-color);
        }

        &.primary {
            background: var(--text-color);
            color: var(--bg-color);
        }
    }

    @media print {
        .pencil,
        .margin-note {
            display: none;
        }
    }
</style>
