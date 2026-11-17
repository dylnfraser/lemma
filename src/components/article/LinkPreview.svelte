<script lang="ts">
    import { onMount } from "svelte";
    import { preloadData } from "$app/navigation";
    import { fetchSummary, type ArticleSummary } from "$lib/api/wikipedia";
    import { getArticlePath, safeDecodeURIComponent } from "$lib/article/articleUtils";
    import { escapeCloses } from "$lib/layers";
    import { lightbox } from "$lib/lightbox.svelte";
    import { searchOverlay } from "$lib/search/searchOverlay.svelte";
    import Popover from "../ui/Popover.svelte";

    // Hover previews for article links, like Wikipedia's own: the summary starts loading once the pointer settles on a
    // link, and the card appears after a slightly longer pause, so sweeping across text neither flashes cards nor
    // downloads every link it crosses. A card that shows also preloads its article, so following the link is instant.
    // Also previews citations: hovering a footnote marker shows the reference it points to.
    let {
        currentTitle,
        getReference = () => null,
    }: {
        currentTitle: string;
        /** Sanitized HTML of the reference with this id (from the parsed article, so folded sections work too). */
        getReference?: (id: string) => string | null;
    } = $props();

    // pointer resting this long on a link is a reader looking at it, not passing over it
    const INTENT_MS = 100;
    const SHOW_DELAY_MS = 350;
    // from one card straight to another: the first goes before the next grows in
    const SWITCH_DELAY_MS = 160;
    const HIDE_DELAY_MS = 200;
    const CARD_WIDTH = 340;
    const GAP = 10;
    const EDGE = 12;
    // below the link unless there's less room than this and more above
    const ROOM_NEEDED = 320;

    type Loaded = {
        summary: ArticleSummary;
        /** The image has transparent edges (diagram, logo): show it whole on a light backing, not cropped. */
        diagram: boolean;
    };

    type Content = ({ kind: "article" } & Loaded) | { kind: "reference"; label: string; html: string };

    type Preview = Content & {
        href: string;
        left: number;
        width: number;
        /** Where the link's centre falls on the card, so the card grows out of the link. */
        originX: number;
        top?: number;
        bottom?: number;
        above: boolean;
    };

    // one load per title for the life of the page; failures resolve to null (no card)
    const loaded = new Map<string, Promise<Loaded | null>>();
    const TRANSPARENCY_WAIT_MS = 500;
    // Content and visibility are separate: hiding only flips `visible`, so the closing animation still has the last
    // card's data to render (nulling it mid-outro crashed and left the card stuck on screen).
    let preview = $state<Preview | null>(null);
    let visible = $state(false);
    let activeLink: HTMLAnchorElement | null = null;
    let showTimer: ReturnType<typeof setTimeout>;
    let intentTimer: ReturnType<typeof setTimeout>;
    let hideTimer: ReturnType<typeof setTimeout>;

    let banner = $derived(
        preview?.kind === "article" &&
            preview.summary.thumbnail &&
            preview.summary.thumbnail.width >= preview.summary.thumbnail.height * 1.15,
    );

    /**
     * Whether an image's edges are transparent. File types can't tell a diagram from a painting (both are often PNG),
     * but transparency can: those images look wrong cropped and enlarged, so they're shown whole instead.
     */
    function hasTransparentEdges(src: string): Promise<boolean> {
        return new Promise((resolve) => {
            const image = new Image();
            image.crossOrigin = "anonymous"; // Wikimedia allows it, which lets the canvas read pixels
            image.onerror = () => resolve(false);
            image.onload = () => {
                try {
                    const size = 24;
                    const canvas = document.createElement("canvas");
                    canvas.width = canvas.height = size;
                    const context = canvas.getContext("2d", { willReadFrequently: true })!;
                    context.drawImage(image, 0, 0, size, size);
                    const { data } = context.getImageData(0, 0, size, size);
                    let transparent = 0;
                    for (let i = 0; i < size; i++) {
                        for (const [x, y] of [[i, 0], [i, size - 1], [0, i], [size - 1, i]]) {
                            if (data[(y * size + x) * 4 + 3] < 250) transparent++;
                        }
                    }
                    resolve(transparent > 3);
                } catch {
                    resolve(false);
                }
            };
            image.src = src;
        });
    }

    function load(title: string) {
        if (!loaded.has(title)) {
            const result = fetchSummary(title).then(async (summary): Promise<Loaded> => {
                if (!summary.thumbnail) return { summary, diagram: false };
                // renders of SVGs are always illustrations (charts, maps, logos), even with a solid background
                if (/\.svg\.png(\?|$)/i.test(summary.thumbnail.src)) return { summary, diagram: true };
                // don't hold the card back for a slow image: fall back to the photo treatment
                const wait = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), TRANSPARENCY_WAIT_MS));
                return { summary, diagram: await Promise.race([hasTransparentEdges(summary.thumbnail.src), wait]) };
            });
            loaded.set(title, result.catch(() => null));
        }
        return loaded.get(title)!;
    }

    /** The article a link points to, if it's one worth previewing (not this article, not a section of it). */
    function previewTitle(link: HTMLAnchorElement): string | null {
        const href = link.getAttribute("href");
        if (!href?.startsWith("/wiki/") || link.closest(".link-preview")) return null;
        const title = safeDecodeURIComponent(href.slice("/wiki/".length).split("#")[0]).replaceAll("_", " ");
        if (!title || title === currentTitle) return null;
        return title;
    }

    const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (char) => `&${{ "&": "amp", "<": "lt", ">": "gt", '"': "quot" }[char]};`);

    /**
     * What a footnote marker points to: its label ("Reference 38") and the reference, with the page it cites when it
     * names one. A marker standing for a run of citations ("4–7") lists each of them.
     */
    function referenceFor(link: HTMLAnchorElement): { label: string; html: string } | null {
        const href = link.getAttribute("href");
        if (!href?.startsWith("#") || !link.closest("sup.reference")) return null;
        const marker = (link.textContent ?? "").replace(/[[\]]/g, "").trim();
        const ids = link.dataset.refs?.split(" ") ?? [safeDecodeURIComponent(href.slice(1))];
        const labels = link.dataset.labels?.split("|") ?? [marker];
        const ats = link.dataset.ats?.split("|") ?? [link.closest<HTMLElement>("sup.reference")?.dataset.at ?? ""];
        const at = (i: number) => (ats[i] ? `<p class="reference-at">${escapeHtml(ats[i])}</p>` : "");
        const items = ids.flatMap((id, i) => {
            const html = getReference(id);
            return html ? [{ label: labels[i] ?? "", html: html + at(i) }] : [];
        });
        if (items.length === 0) return null;
        if (items.length === 1) return { label: `Reference ${items[0].label}`, html: items[0].html };
        return {
            label: `References ${marker}`,
            html: items
                .map((item) => `<div class="reference-item"><span class="reference-number">${escapeHtml(item.label)}</span><div>${item.html}</div></div>`)
                .join(""),
        };
    }

    /** Where the card sits, and the point it grows from (the link: above or below it). */
    function placement(p: Preview): string {
        const origin = `${p.originX}px ${p.above ? "100%" : "0"}`;
        return [
            `left: ${p.left}px`,
            `width: ${p.width}px`,
            p.top !== undefined && `top: ${p.top}px`,
            p.bottom !== undefined && `bottom: ${p.bottom}px`,
            `--pop-origin: ${origin}`,
        ]
            .filter(Boolean)
            .join("; ");
    }

    function linkFrom(target: EventTarget | null): HTMLAnchorElement | null {
        const link = target instanceof Element ? target.closest<HTMLAnchorElement>("a[href]") : null;
        return link?.closest("article") ? link : null;
    }

    function place(link: HTMLAnchorElement, content: Content, pointerY?: number) {
        // wrapped links have several boxes; use the line under the pointer
        const rects = [...link.getClientRects()];
        const rect = (pointerY !== undefined && rects.find((r) => pointerY >= r.top - 2 && pointerY <= r.bottom + 2)) || rects[0];
        if (!rect) return;

        // centred on the link text, nudged inwards only as far as needed to stay on screen
        const anchorX = rect.left + rect.width / 2;
        const left = Math.min(Math.max(anchorX - CARD_WIDTH / 2, EDGE), window.innerWidth - CARD_WIDTH - EDGE);
        const originX = Math.min(Math.max(anchorX - left, 16), CARD_WIDTH - 16);
        const roomBelow = window.innerHeight - rect.bottom;
        const above = roomBelow < ROOM_NEEDED && rect.top > roomBelow;

        preview = {
            ...content,
            href: link.getAttribute("href")!,
            left,
            width: CARD_WIDTH,
            originX,
            ...(above ? { bottom: window.innerHeight - rect.top + GAP } : { top: rect.bottom + GAP }),
            above,
        };
        visible = true;
    }

    function show(link: HTMLAnchorElement, pointer?: { x: number; y: number }) {
        if (lightbox.open || searchOverlay.open) return;
        const reference = referenceFor(link);
        const title = reference ? null : previewTitle(link);
        if (!reference && !title) return;

        clearTimeout(hideTimer);
        if (activeLink === link && visible) return;
        activeLink = link;
        clearTimeout(showTimer);
        clearTimeout(intentTimer);

        // Another link's card is up: it goes now rather than pointing at the wrong link until this one is ready.
        const switching = visible;
        if (switching) visible = false;

        // load during the pause, once the pointer has settled
        let pending: Promise<Content | null> | undefined;
        const start = () =>
            (pending ??= reference
                ? Promise.resolve({ kind: "reference", ...reference })
                : load(title!).then((result) => (result ? { kind: "article", ...result } : null)));
        intentTimer = setTimeout(start, INTENT_MS);
        showTimer = setTimeout(
            async () => {
                const result = await start();
                if (activeLink !== link || !result || lightbox.open || searchOverlay.open) return;
                place(link, result, pointer?.y);
                if (result.kind === "article") preloadData(link.href).catch(() => {});
            },
            switching ? SWITCH_DELAY_MS : SHOW_DELAY_MS,
        );
    }

    function hideSoon() {
        clearTimeout(showTimer);
        clearTimeout(intentTimer);
        clearTimeout(hideTimer);
        hideTimer = setTimeout(hideNow, HIDE_DELAY_MS);
    }

    function hideNow() {
        clearTimeout(showTimer);
        clearTimeout(intentTimer);
        clearTimeout(hideTimer);
        activeLink = null;
        visible = false;
    }

    function handlePointerOver(event: PointerEvent) {
        if (event.pointerType === "touch") return; // touch has no hover; a tap should just follow the link
        const link = linkFrom(event.target);
        if (link) show(link, { x: event.clientX, y: event.clientY });
    }

    function handlePointerOut(event: PointerEvent) {
        const link = linkFrom(event.target);
        if (!link || link !== activeLink) return;
        // moving from the link into the card keeps it open
        const to = event.relatedTarget as Element | null;
        if (to && (link.contains(to) || to.closest?.(".link-preview"))) return;
        hideSoon();
    }

    // keyboard: show for links reached with Tab, as a visual aid (the link itself stays the thing you activate)
    function handleFocusIn(event: FocusEvent) {
        const link = linkFrom(event.target);
        if (link?.matches(":focus-visible")) show(link);
    }

    function handleFocusOut(event: FocusEvent) {
        if (linkFrom(event.target) === activeLink) hideSoon();
    }

    function handlePointerDown(event: PointerEvent) {
        if (!(event.target as Element).closest?.(".link-preview")) hideNow();
    }

    $effect(() => {
        if (visible) return escapeCloses(hideNow);
    });

    // the card follows the page closing other overlays (search, viewer) and disappears with them
    $effect(() => {
        if (lightbox.open || searchOverlay.open) hideNow();
    });

    onMount(() => {
        document.addEventListener("pointerover", handlePointerOver);
        document.addEventListener("pointerout", handlePointerOut);
        document.addEventListener("focusin", handleFocusIn);
        document.addEventListener("focusout", handleFocusOut);
        return () => {
            document.removeEventListener("pointerover", handlePointerOver);
            document.removeEventListener("pointerout", handlePointerOut);
            document.removeEventListener("focusin", handleFocusIn);
            document.removeEventListener("focusout", handleFocusOut);
            hideNow();
        };
    });
</script>

<svelte:window onscroll={hideNow} onresize={hideNow} onpointerdown={handlePointerDown} />

{#if visible && preview?.kind === "reference"}
    <!-- the reference stays readable and its links (sources, archives) clickable; the marker itself is what's announced -->
    <Popover
        class={["link-preview reference", preview.above && "above"].filter(Boolean).join(" ")}
        role="note"
        label={preview.label}
        style={placement(preview)}
        onpointerenter={() => clearTimeout(hideTimer)}
        onpointerleave={hideSoon}
    >
        <p class="reference-label">{preview.label}</p>
        <div class="reference-text">{@html preview.html}</div>
    </Popover>
{:else if visible && preview?.kind === "article"}
    {@const { summary } = preview}
    <!-- a visual aid for the hovered/focused link, which is what assistive tech already announces -->
    <Popover
        class={["link-preview", preview.above && "above"].filter(Boolean).join(" ")}
        role="presentation"
        aria-hidden="true"
        style={placement(preview)}
        onpointerenter={() => clearTimeout(hideTimer)}
        onpointerleave={hideSoon}
    >
        <a class="card" href={preview.href} tabindex="-1" onclick={hideNow}>
            {#if summary.thumbnail && banner}
                <img class="banner" class:diagram={preview.diagram} src={summary.thumbnail.src} alt="" />
            {/if}
            <div class="body">
                {#if summary.thumbnail && !banner}
                    <img class="portrait" class:diagram={preview.diagram} src={summary.thumbnail.src} alt="" />
                {/if}
                <p class="title">{summary.title}</p>
                {#if summary.description}
                    <p class="description">{summary.description}</p>
                {/if}
                {#if summary.disambiguation}
                    <p class="extract note">This title may refer to several topics. Open it to see them all.</p>
                {:else if summary.extract}
                    <p class="extract">{summary.extract}</p>
                {/if}
            </div>
        </a>
    </Popover>
{/if}

<style>
    /* the shell (card, corners, shadow, entrance) is <Popover>'s; here where it sits, and the card runs edge to edge */
    :global(div.popover.link-preview) {
        position: fixed;
        z-index: 35;
        overflow: hidden;
        padding: 0;

        &:hover {
            border-color: var(--secondary);
        }
    }

    .card {
        display: block;
        color: var(--text-color);
        text-decoration: none;

        &:hover {
            color: var(--text-color);
        }
    }

    .banner {
        display: block;
        width: 100%;
        height: 150px;
        object-fit: cover;
        background: var(--secondary);
    }

    /* img.diagram outranks .banner/.portrait, whichever order they're declared in */
    img.diagram {
        box-sizing: border-box;
        object-fit: contain;
        object-position: center;
        padding: var(--space-2);
        background: color-mix(in oklch, var(--secondary) 22%, var(--bg-color));

        :global([data-scheme="dark"]) & {
            background: oklch(0.95 0.006 var(--hue));
        }
    }

    .body {
        display: flow-root;
        padding: var(--space-3) var(--space-4) var(--space-4);
    }

    .portrait {
        float: right;
        width: 64px;
        height: 80px;
        margin: 0.1rem 0 var(--space-2) var(--space-3);
        border-radius: var(--media-radius);
        object-fit: cover;
        object-position: 50% 25%;
        background: var(--secondary);
    }

    p {
        margin: 0;
        font-size: inherit;
    }

    .title {
        font-family: var(--display-font);
        font-size: var(--text-base);
        font-weight: var(--weight-display-strong);
        line-height: 1.25;
        text-wrap: balance;
    }

    .description {
        margin-top: 0.15rem;
        font-size: var(--text-xs);
        line-height: 1.35;
        color: var(--muted);
    }

    .extract {
        margin-top: var(--space-2);
        font-size: var(--text-sm);
        line-height: 1.5;
        text-wrap: pretty;
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 6;
        line-clamp: 6;
        overflow: hidden;

        &.note {
            color: var(--muted);
            font-style: italic;
        }
    }

    /* citation previews */
    :global(div.popover.link-preview.reference) {
        padding: var(--space-3) var(--space-4);
    }

    /* small caps, like the site's other labels */
    .reference-label {
        font-size: var(--text-sm);
        font-variant-caps: all-small-caps;
        letter-spacing: 0.06em;
        color: var(--muted);
    }

    /* the page a citation points to, under its reference */
    .reference-text :global(.reference-at) {
        margin: var(--space-1) 0 0;
        font-size: var(--text-xs);
        font-weight: var(--weight-strong);
        color: var(--muted);
    }

    /* a run of citations: each reference numbered, one after another */
    .reference-text :global(.reference-item) {
        display: grid;
        grid-template-columns: 1.6rem 1fr;
        gap: var(--space-2);

        & + :global(.reference-item) {
            margin-top: var(--space-2);
            padding-top: var(--space-2);
            border-top: 1px solid color-mix(in oklch, var(--rule) 70%, transparent);
        }
    }

    .reference-text :global(.reference-number) {
        font-weight: var(--weight-strong);
        color: var(--muted);
        font-variant-numeric: tabular-nums;
    }

    .reference-text {
        margin-top: var(--space-1);
        max-height: 14rem;
        overflow-y: auto;
        overscroll-behavior: contain;
        font-size: var(--text-sm);
        line-height: 1.5;
        overflow-wrap: break-word;
        text-wrap: pretty;

        :global(a) {
            color: inherit;
            text-decoration-color: color-mix(in oklch, currentColor 30%, transparent);
            text-underline-offset: 0.18em;
        }

        :global(a:hover) {
            color: var(--link-hover);
        }

        :global(a.external::after) {
            display: none;
        }

        :global(cite) {
            font-style: normal;
        }
    }
</style>
