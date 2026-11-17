<script lang="ts" module>
    // Links to a passage carry its opening words; more isn't needed to find it, and keeps links short.
    const QUOTE_LINK_CHARS = 160;

    /** A link to the article that scrolls to (and marks) the quoted passage. */
    export function quoteUrl(articlePath: string, text: string): string {
        let words = text.replace(/\s+/g, " ").trim();
        if (words.length > QUOTE_LINK_CHARS) words = words.slice(0, QUOTE_LINK_CHARS).replace(/\s+\S*$/, "");
        const url = new URL(articlePath, window.location.origin);
        url.searchParams.set("quote", words);
        return url.href;
    }
</script>

<script lang="ts">
    import { getArticlePath } from "$lib/article/articleUtils";
    import { tick } from "svelte";
    import { DURATION, EASE_OUT, motion } from "$lib/motion";
    import { anchorForRange, type TextAnchor } from "$lib/article/anchors";
    import { quoted } from "$lib/article/quoted.svelte";
    import { HIGHLIGHT_COLORS, notes, type HighlightColor } from "$lib/notes.svelte";
    import Icon from "../icons/Icon.svelte";
    import CopyGlyph from "./CopyGlyph.svelte";
    import Popover from "../ui/Popover.svelte";

    // Select text in the article to highlight it, write a note beside it, or copy it as a quote (with where it's from)
    // or as a link straight to it.
    interface Props {
        title: string;
        /** Selections inside this element count. */
        root: HTMLElement | undefined;
    }

    let { title, root }: Props = $props();

    const MIN_CHARS = 3;
    const MAX_CHARS = 1500;

    let text = $state("");
    let position = $state<{ x: number; y: number; below: boolean } | null>(null);
    let copied = $state<"quote" | "link" | null>(null);
    // writing a note about the selection: the toolbar becomes a small form
    let writing = $state(false);
    let noteText = $state("");
    // the selection, anchored in the article body (null outside it, e.g. in the infobox: no highlight or note there)
    let anchor = $state<(TextAnchor & { headingId: string }) | null>(null);
    let toolbar = $state<HTMLElement>();
    let range: Range | null = null;
    let selectionTimer: ReturnType<typeof setTimeout>;
    let copiedTimer: ReturnType<typeof setTimeout>;
    // touch screens show their own menu above a selection, so the toolbar goes underneath
    const coarse = typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;

    function readSelection() {
        const selection = getSelection();
        const selected = selection?.toString().replace(/\s+/g, " ").trim() ?? "";
        if (!selection || selection.rangeCount === 0 || selected.length < MIN_CHARS || selected.length > MAX_CHARS || !root) {
            hide();
            return;
        }
        const candidate = selection.getRangeAt(0);
        const container = candidate.commonAncestorContainer;
        const element = container instanceof Element ? container : container.parentElement;
        // only the article's own text: not its header controls, inputs or the find bar
        if (!element || !root.contains(element) || element.closest("input, textarea, button, .article-header")) {
            hide();
            return;
        }
        if (writing) return;
        range = candidate;
        text = selected;
        copied = null;
        const body = root.querySelector(".article-body");
        const found = body?.contains(element) ? anchorForRange(body, candidate) : null;
        anchor = found ? { ...found, headingId: headingBefore(body!, candidate) } : null;
        place();
    }

    function place() {
        if (!range) return;
        const rect = range.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) return hide();
        const half = (toolbar?.offsetWidth ?? 200) / 2;
        const x = Math.min(Math.max(rect.left + rect.width / 2, half + 8), window.innerWidth - half - 8);
        const below = coarse || rect.top < 110;
        // in page coordinates, so the toolbar scrolls with the text instead of being chased from a scroll handler
        position = { x: x + window.scrollX, y: (below ? rect.bottom + 10 : rect.top - 10) + window.scrollY, below };
    }

    /** The section heading the passage sits under, for the library's list of notes. */
    function headingBefore(body: Element, selection: Range): string {
        let id = "";
        for (const heading of body.querySelectorAll<HTMLElement>(".section-heading")) {
            if (selection.comparePoint(heading, 0) > 0) break;
            id = heading.id;
        }
        return id;
    }

    function hide() {
        range = null;
        position = null;
        writing = false;
        noteText = "";
    }

    function highlight(color: HighlightColor) {
        if (!anchor) return;
        notes.add({ title, kind: "highlight", color, ...anchor });
        getSelection()?.removeAllRanges();
        hide();
    }

    /**
     * Writing a note: the toolbar turns into the note form. The card eases from the toolbar's size to the form's (it's
     * anchored at the selection, so it grows out from there) while the form fades up inside it.
     */
    async function startNote() {
        const card = toolbar;
        const from = card?.getBoundingClientRect();
        writing = true;
        await tick();
        const textarea = card?.querySelector("textarea");
        textarea?.focus({ preventScroll: true });
        const duration = motion(DURATION.base);
        if (!card || !from || !duration) return;
        const to = card.getBoundingClientRect();
        card.animate(
            [
                { width: `${from.width}px`, height: `${from.height}px`, overflow: "clip" },
                { width: `${to.width}px`, height: `${to.height}px`, overflow: "clip" },
            ],
            { duration, easing: EASE_OUT },
        );
        card.querySelector(".note-form")?.animate([{ opacity: 0, translate: "0 4px" }, { opacity: 1, translate: "0 0" }], {
            duration,
            delay: duration * 0.35,
            easing: EASE_OUT,
            fill: "backwards",
        });
    }

    function saveNote() {
        const note = noteText.trim();
        if (anchor && note) notes.add({ title, kind: "note", note, ...anchor });
        getSelection()?.removeAllRanges();
        hide();
    }

    function handleSelectionChange() {
        if (writing) return;
        clearTimeout(selectionTimer);
        // wait for the selection to settle (dragging fires this continuously)
        selectionTimer = setTimeout(readSelection, 180);
    }

    async function copy(kind: "quote" | "link") {
        const link = quoteUrl(getArticlePath(title), text);
        const value = kind === "link" ? link : `“${text}”\n— ${title}, Wikipedia (via Lemma)\n${link}`;
        try {
            await navigator.clipboard.writeText(value);
            copied = kind;
            // remembered, so a pencil bracket marks the passage next time
            if (anchor) quoted.add(title, { quote: anchor.quote, prefix: anchor.prefix, suffix: anchor.suffix });
            clearTimeout(copiedTimer);
            copiedTimer = setTimeout(hide, 1500);
        } catch {
            copied = null;
        }
    }

    $effect(() => () => {
        clearTimeout(selectionTimer);
        clearTimeout(copiedTimer);
    });
</script>

<svelte:document onselectionchange={handleSelectionChange} />
<svelte:window onresize={() => position && place()} />

{#if position}
    <Popover
        class={["quote-toolbar", position.below && "below"].filter(Boolean).join(" ")}
        bind:element={toolbar}
        style="left: {position.x}px; top: {position.y}px"
        role="toolbar"
        label="Mark or share the selected text"
    >
        {#if writing}
            <form
                class="note-form"
                onsubmit={(event) => {
                    event.preventDefault();
                    saveNote();
                }}
            >
                <textarea
                    rows="2"
                    bind:value={noteText}
                    aria-label="Your note"
                    placeholder="A note in the margin"
                    onkeydown={(event) => {
                        if (event.key === "Enter" && !event.shiftKey) {
                            event.preventDefault();
                            saveNote();
                        } else if (event.key === "Escape") {
                            event.stopPropagation();
                            hide();
                        }
                    }}
                ></textarea>
                <button type="submit">Save</button>
            </form>
        {:else}
            {#if anchor}
                <!-- highlighting is choosing its colour: three swatches, one click each -->
                <span class="swatches" role="group" aria-label="Highlight">
                    {#each HIGHLIGHT_COLORS as color (color.id)}
                        <button
                            type="button"
                            class="swatch"
                            style:--swatch="var(--hl-{color.id})"
                            aria-label="Highlight in {color.label.toLowerCase()}"
                            title={color.label}
                            onmousedown={(event) => event.preventDefault()}
                            onclick={() => highlight(color.id)}
                        ></button>
                    {/each}
                </span>
                <button type="button" onmousedown={(event) => event.preventDefault()} onclick={startNote}>
                    <Icon name="pencil" size="0.9em" />Note
                </button>
                <span class="divider" aria-hidden="true"></span>
            {/if}
            {#each [["quote", "Copy quote"], ["link", "Copy link"]] as const as [kind, label], i}
                {#if i > 0}<span class="divider" aria-hidden="true"></span>{/if}
                <!-- the icon turns into a tick and the label slides to "Copied", in place, so the toolbar (centred on
                     the selection) doesn't shift -->
                <button type="button" onmousedown={(event) => event.preventDefault()} onclick={() => copy(kind)}>
                    <CopyGlyph icon={kind} state={copied === kind ? "done" : "idle"} />
                    <span class="swap">
                        <span class:off={copied === kind} aria-hidden={copied === kind}>{label}</span>
                        <span class:off={copied !== kind} aria-hidden={copied !== kind}>Copied</span>
                    </span>
                </button>
            {/each}
        {/if}
    </Popover>
{/if}

<p class="sr-only" role="status">{copied ? (copied === "quote" ? "Quote copied" : "Link to the quote copied") : ""}</p>

<style>
    /* The shell (corners, shadow, entrance) is <Popover>'s. The toolbar is the one inverted popover, ink on the page
       colour, so it reads as a tool over the text rather than a card of content; it grows out of the selection. */
    :global(div.popover.quote-toolbar) {
        position: absolute;
        z-index: 26;
        display: flex;
        align-items: center;
        padding: var(--space-1);
        border-color: var(--text-color);
        background: var(--text-color);
        translate: -50% -100%;
        --pop-origin: 50% 100%;
        color: var(--bg-color);

        &.below {
            translate: -50% 0;
            --pop-origin: 50% 0;
        }
    }

    button {
        display: inline-flex;
        align-items: center;
        gap: var(--space-1);
        height: 1.9rem;
        padding: 0 var(--space-3);
        border: none;
        border-radius: var(--radius-md);
        background: none;
        font: inherit;
        font-size: var(--text-xs);
        font-weight: var(--weight-strong);
        white-space: nowrap;
        color: inherit;
        cursor: pointer;
        transition:
            background-color var(--dur-base) var(--ease-out),
            var(--press-transition);

        &:hover {
            background: color-mix(in oklch, var(--bg-color) 16%, transparent);
        }
    }

    /* the highlight colours: small round swatches, each ink laid over the page colour so it shows exactly as it will
       on the text (the inks are translucent) */
    .swatches {
        display: inline-flex;
        align-items: center;
        gap: var(--space-1);
        padding: 0 var(--space-2);
    }

    button.swatch {
        width: 1.1rem;
        height: 1.1rem;
        padding: 0;
        border-radius: var(--radius-pill);
        background: linear-gradient(var(--swatch), var(--swatch)), var(--page-bg);
        box-shadow: inset 0 0 0 1px color-mix(in oklch, var(--bg-color) 25%, transparent);
        transition:
            scale var(--dur-fast) var(--ease-spring),
            var(--press-transition);

        &:hover {
            background: linear-gradient(var(--swatch), var(--swatch)), var(--page-bg);
            scale: 1.15;
        }
    }

    /* the labels share one cell; changing, the old slides up and away as the new slides up into place */
    .swap {
        display: inline-grid;
        justify-items: start;
        overflow: hidden;

        > span {
            grid-area: 1 / 1;
            display: inline-flex;
            transition:
                opacity var(--dur-base) var(--ease-out),
                translate var(--dur-base) var(--ease-out);
        }

        > .off {
            opacity: 0;
            translate: 0 0.8em;
        }

        > span:first-child.off {
            translate: 0 -0.8em;
        }
    }

    .note-form {
        display: flex;
        align-items: flex-end;
        gap: var(--space-1);
        padding: var(--space-1);

        textarea {
            width: min(16rem, 60vw);
            padding: var(--space-1) var(--space-2);
            border: none;
            border-radius: var(--radius-md);
            background: color-mix(in oklch, var(--bg-color) 14%, transparent);
            font-family: var(--hand-font);
            font-size: var(--text-lg);
            line-height: 1.2;
            color: inherit;
            resize: none;

            &::placeholder {
                color: color-mix(in oklch, var(--bg-color) 55%, transparent);
            }

            &:focus {
                outline: none;
            }
        }
    }

    .divider {
        width: 1px;
        height: 1rem;
        background: color-mix(in oklch, var(--bg-color) 25%, transparent);
        transition: opacity var(--dur-base) var(--ease-out);
    }

    /* a hovered button's highlight would butt against it */
    :global(.quote-toolbar:has(button:hover)) .divider {
        opacity: 0;
    }

    @media print {
        :global(.quote-toolbar) {
            display: none;
        }
    }
</style>
