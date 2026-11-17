<script lang="ts" module>
    export type ArticleViewState = {
        scrollY: number;
        collapsedSections: string[];
        /** Whether the inline infobox was showing all facts (optional: older snapshots don't have it). */
        infoboxExpanded?: boolean;
    };
</script>

<script lang="ts">
    import { flushSync, onMount, tick } from "svelte";
    import { prefersReducedMotion } from "svelte/motion";
    import { SvelteSet } from "svelte/reactivity";
    import { page } from "$app/state";
    import { replaceState } from "$app/navigation";
    import { fetchEditActivity, type EditActivity } from "$lib/api/wikipedia";
    import { getCollapsibleHeadingIds } from "$lib/article/articleNavigation";
    import { anchorForRange, type TextAnchor } from "$lib/article/anchors";
    import { collectText, findTextRanges, normalizeQuery } from "$lib/article/findText";
    import { foldedBackMatterIds } from "$lib/article/reading";
    import { isTypingTarget } from "$lib/search/searchOverlay.svelte";
    import {
        getArticlePath,
        isFoldableHeadingLevel,
        LIBRARY_THUMB_WIDTH,
        resizeWikimediaThumb,
        safeDecodeURIComponent,
    } from "$lib/article/articleUtils";
    import type { ArticleMeta, ParsedArticle } from "$lib/article/types";
    import { sampleTint } from "$lib/imageTint";
    import { layout } from "$lib/layout.svelte";
    import { library, type ReadingPosition } from "$lib/library.svelte";
    import { playSound } from "$lib/sound";
    import { trail } from "$lib/trail.svelte";
    import { DURATION, EASE_OUT, motionPaused, rise } from "$lib/motion";
    import ReaderLayout from "../ReaderLayout.svelte";
    import ArticleActions from "./ArticleActions.svelte";
    import ArticleBreadcrumbs from "./ArticleBreadcrumbs.svelte";
    import ArticleContent from "./ArticleContent.svelte";
    import Icon from "../icons/Icon.svelte";
    import PageHeader from "../ui/PageHeader.svelte";
    import ArticleFooter from "./ArticleFooter.svelte";
    import ArticleInfobox from "./ArticleInfobox.svelte";
    import ArticleMarginalia from "./ArticleMarginalia.svelte";
    import Headword from "./Headword.svelte";
    import ArticleReadNext from "./ArticleReadNext.svelte";
    import ArticleRelated from "./ArticleRelated.svelte";
    import QuoteShare from "./QuoteShare.svelte";
    import Lightbox from "./Lightbox.svelte";
    import LinkPreview from "./LinkPreview.svelte";

    interface Props {
        article: ParsedArticle;
        /** Section a redirect pointed at (e.g. "Alan Turing#Early life"), used when the URL has no hash. */
        redirectFragment?: string;
        /** Scroll position and folds from a back/forward snapshot. */
        restoreState?: ArticleViewState | null;
        meta?: ArticleMeta;
    }

    let {
        article,
        redirectFragment = "",
        restoreState = null,
        meta = { redirectedFrom: "", languages: [], categories: [] },
    }: Props = $props();


    // A heading counts as "current" once its top passes this far below the viewport top (under the navbar).
    const ACTIVE_OFFSET = 140;
    // While the page settles after loading (scroll restore, a hash jump), moves don't count as the reader's own.
    const LOAD_HIGHLIGHT_MS = 1500;

    // This component is re-created for every article ({#key} in the route), so per-article state is set up once.
    // svelte-ignore state_referenced_locally
    const { title, description, blocks, headings, anchors, coordinates } = article;
    // a small picture for the reader's history and saved list
    // svelte-ignore state_referenced_locally
    const firstImage = article.infobox?.images[0] ?? blocks.find((block) => block.type === "images")?.images[0];
    const thumbnail = firstImage ? resizeWikimediaThumb(firstImage.src, LIBRARY_THUMB_WIDTH) : "";
    const headingsById = new Map(headings.map((heading) => [heading.id, heading]));
    // the long back matter (References, Further reading, External links) starts folded; the source summary stays out
    const collapsedSections = new SvelteSet<string>(foldedBackMatterIds(blocks));
    const collapsedOutline = new SvelteSet<string>(getCollapsibleHeadingIds(headings));
    // branches opened automatically (to follow the reader), as opposed to ones the reader opened
    const autoExpandedOutline = new Set<string>();

    let activeHeadingId = $state(headings[0]?.id ?? "");
    // hidden as the article opens (it would only say "you're at the start"); it appears once the reader moves
    let highlightActive = $state(false);
    // True while the page is still settling after load (initial scroll, hash or snapshot restore).
    let settling = true;
    let articleElement = $state() as HTMLElement;
    let frame = 0;
    let restoredFrom: ArticleViewState | null = null;
    let infoboxExpanded = $state(false);

    // Recent editing, for the header (how busy it is) and the footer (when it was last edited): one best-effort request
    // after the article, which never holds it up.
    let activity = $state<EditActivity | null>(null);
    $effect(() => {
        const controller = new AbortController();
        fetchEditActivity(title, { signal: controller.signal }).then((result) => {
            if (!controller.signal.aborted) activity = result;
        });
        return () => controller.abort();
    });
    // Set when goToAnchor changes the hash itself, so the hashchange listener doesn't handle that jump twice.
    let ownHashChange: string | null = null;

    export function captureState(): ArticleViewState {
        return { scrollY: window.scrollY, collapsedSections: [...collapsedSections], infoboxExpanded };
    }

    function toggle(set: Set<string>, id: string) {
        if (set.has(id)) set.delete(id);
        else set.add(id);
    }

    function toggleSection(id: string) {
        toggle(collapsedSections, id);
        scheduleActiveUpdate();
    }

    function toggleOutline(id: string) {
        autoExpandedOutline.delete(id);
        toggle(collapsedOutline, id);
    }

    // The outline opens the branches around the section being read and folds them again once the reader has moved on,
    // without touching folds the reader toggled themselves.
    function syncOutlineToActive(id: string) {
        const ancestors = new Set(headingsById.get(id)?.ancestorIds ?? []);
        for (const sectionId of [...autoExpandedOutline]) {
            if (!ancestors.has(sectionId)) {
                collapsedOutline.add(sectionId);
                autoExpandedOutline.delete(sectionId);
            }
        }
        for (const sectionId of ancestors) {
            if (collapsedOutline.has(sectionId)) {
                collapsedOutline.delete(sectionId);
                autoExpandedOutline.add(sectionId);
            }
        }
    }

    // While the reader scrolls, only the marker moves; the branches follow once scrolling pauses, all in one change, so
    // rows never jump about under a moving page. A deliberate jump to a section opens them straight away.
    const OUTLINE_IDLE_MS = 260;
    let outlineTimer: ReturnType<typeof setTimeout>;

    function setActiveHeading(id: string, fromScroll = false) {
        if (id === activeHeadingId) return;
        activeHeadingId = id;
        if (!fromScroll) {
            clearTimeout(outlineTimer);
            syncOutlineToActive(id);
        }
        if (!settling) highlightActive = true;
    }

    function syncOutlineWhenIdle() {
        clearTimeout(outlineTimer);
        outlineTimer = setTimeout(() => syncOutlineToActive(activeHeadingId), OUTLINE_IDLE_MS);
    }

    // The rendered section headings. A live collection, so it follows sections folding and unfolding without the
    // whole article being searched on every scroll frame.
    let headingElements: HTMLCollectionOf<HTMLElement> | undefined;
    const sectionHeadings = () =>
        (headingElements ??= articleElement.getElementsByClassName("section-heading") as HTMLCollectionOf<HTMLElement>);

    // The last heading scrolled past the offset. They're in page order, so it's found by halving: a handful of position
    // reads per scroll frame, however many sections the article has.
    function updateActiveHeading() {
        const elements = sectionHeadings();
        let low = 0;
        let high = elements.length - 1;
        let found = -1;
        while (low <= high) {
            const middle = (low + high) >> 1;
            if (elements[middle].getBoundingClientRect().top <= ACTIVE_OFFSET) {
                found = middle;
                low = middle + 1;
            } else {
                high = middle - 1;
            }
        }
        setActiveHeading(found >= 0 ? elements[found].id : (headings[0]?.id ?? ""), true);
    }

    function scheduleActiveUpdate() {
        if (frame) return;
        frame = requestAnimationFrame(() => {
            frame = 0;
            updateActiveHeading();
        });
    }

    // Reference text for citation previews, read from the parsed article so it works while the list is folded away.
    // Each list is parsed once, on the first preview into it (Moon's has ~400 entries; a marker like "4–7" reads four).
    const references = new Map<string, string | null>();
    const referenceLists = new Map<number, Document>();
    function referenceHtml(id: string): string | null {
        if (references.has(id)) return references.get(id)!;
        let html: string | null = null;
        const index = anchors[id];
        const block = blocks[index];
        if (block?.type === "html") {
            let list = referenceLists.get(index);
            if (!list) referenceLists.set(index, (list = new DOMParser().parseFromString(block.html, "text/html")));
            const item = list.getElementById(id);
            html = (item?.querySelector(".reference-text") ?? item)?.innerHTML.trim() || null;
        }
        references.set(id, html);
        return html;
    }

    /** Briefly lights up the element the reader jumped to, so the eye can find it after the scroll. */
    function flash(element: HTMLElement) {
        element.classList.remove("jump-flash");
        void element.offsetWidth; // restart the animation when jumping to the same target twice
        element.classList.add("jump-flash");
        const clear = () => element.classList.remove("jump-flash");
        element.addEventListener("animationend", clear, { once: true });
        setTimeout(clear, 2000); // in case the animation never runs
    }

    /** Opens any folded sections hiding `id` and returns its element once rendered. */
    async function reveal(id: string): Promise<HTMLElement | null> {
        const blockIndex = anchors[id];
        // not in the article body (e.g. a citation inside the infobox): nothing to unfold
        if (blockIndex === undefined) return document.getElementById(id);

        for (const sectionId of blocks[blockIndex].sectionIds) collapsedSections.delete(sectionId);
        for (const ancestorId of headingsById.get(id)?.ancestorIds ?? []) {
            collapsedOutline.delete(ancestorId);
            autoExpandedOutline.delete(ancestorId);
        }

        await tick();
        return document.getElementById(id);
    }

    async function goToAnchor(id: string) {
        const element = await reveal(id);
        if (!element) return;

        if (safeDecodeURIComponent(location.hash.slice(1)) === id) {
            element.scrollIntoView();
        } else {
            // A native hash change scrolls (respecting scroll-margin), sets :target and adds a history entry.
            ownHashChange = id;
            location.hash = id;
        }
        flash(element);

        if (headingsById.has(id)) {
            // A deliberate jump always shows where the reader landed, even during the load fade.
            settling = false;
            highlightActive = true;
            setActiveHeading(id);
        }
    }

    // On small screens the outline stays open after a jump, so the reader can hop between sections.
    function openFromOutline(id: string, event: MouseEvent) {
        event.preventDefault();
        goToAnchor(id);
    }

    // Same-page links (citations, "see below") may point into folded sections, so route them through goToAnchor.
    function handleArticleClick(event: MouseEvent) {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;

        const link = (event.target as Element).closest?.<HTMLAnchorElement>('a[href^="#"]');
        if (!link) return;

        const id = safeDecodeURIComponent(link.getAttribute("href")!.slice(1));
        if (anchors[id] === undefined && !document.getElementById(id)) return;

        event.preventDefault();
        goToAnchor(id);
    }

    function canonicalizeUrl(fragment: string) {
        const canonicalPath = getArticlePath(title);
        const pathChanged = safeDecodeURIComponent(page.url.pathname) !== safeDecodeURIComponent(canonicalPath);
        if (!pathChanged && !(fragment && !page.url.hash)) return;

        const hash = fragment ? `#${encodeURIComponent(fragment)}` : "";
        replaceState(`${canonicalPath}${page.url.search}${hash}`, page.state);
    }

    /** Unfolds whatever hides `id`, then scrolls to it and flashes it. */
    async function showTarget(id: string) {
        const element = await reveal(id);
        if (!element) return;
        element.scrollIntoView();
        flash(element);
        if (headingsById.has(id)) setActiveHeading(id);
        else scheduleActiveUpdate();
    }

    // Back/forward between hash entries: the target may sit in a section folded since, which the browser can't reach.
    function handleHashChange() {
        const id = safeDecodeURIComponent(location.hash.slice(1));
        if (!id) return;
        if (id === ownHashChange) {
            ownHashChange = null;
            return;
        }
        showTarget(id);
    }

    async function applyRestoreState(state: ArticleViewState) {
        restoredFrom = state;
        collapsedSections.clear();
        state.collapsedSections.forEach((id) => collapsedSections.add(id));
        // restore the infobox's height before the scroll position, or the page could be too short to scroll back
        infoboxExpanded = state.infoboxExpanded ?? false;
        await tick();
        easeScrollTo(state.scrollY);
        scheduleActiveUpdate();
    }

    /**
     * Back to a remembered place: the last stretch eases in (a short glide, never the whole length of the page), so
     * the page arrives rather than appears. At once with reduced motion.
     */
    function easeScrollTo(top: number) {
        const reach = 90;
        if (prefersReducedMotion.current || Math.abs(top - window.scrollY) < 4) {
            window.scrollTo({ top });
            return;
        }
        const from = Math.max(0, top - reach);
        window.scrollTo({ top: from });
        const start = performance.now();
        const ease = (t: number) => 1 - Math.pow(1 - t, 3);
        const step = (now: number) => {
            const t = Math.min(1, (now - start) / DURATION.slow);
            window.scrollTo({ top: from + (top - from) * ease(t) });
            if (t < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    }

    $effect(() => {
        if (restoreState && restoreState !== restoredFrom) applyRestoreState(restoreState);
    });

    // ---------- reading position ----------

    // Where the reader is, anchored to the section heading above them (so it survives layout changes better than a
    // raw scroll offset).
    function currentPosition(): Omit<ReadingPosition, "at"> {
        const heading = activeHeadingId ? document.getElementById(activeHeadingId) : null;
        const headingTop = heading ? heading.getBoundingClientRect().top + window.scrollY : 0;
        const scrollable = document.documentElement.scrollHeight - window.innerHeight;
        return {
            headingId: heading ? activeHeadingId : "",
            headingText: heading ? (headingsById.get(activeHeadingId)?.text ?? "") : "",
            offset: Math.round(window.scrollY - headingTop),
            // through the article proper (to its closing ornament), so reaching the end counts as finished even
            // with the references and footer still below
            progress: scrollable > 0 ? Math.round(readProgress * 1000) / 1000 : 1,
        };
    }

    let positionTimer: ReturnType<typeof setTimeout> | undefined;
    function rememberPosition() {
        clearTimeout(positionTimer);
        positionTimer = setTimeout(savePositionNow, 700);
    }

    function savePositionNow() {
        clearTimeout(positionTimer);
        positionTimer = undefined;
        // only while the article is on screen: after navigating away the scroll position belongs to the next page
        if (settling || !articleElement?.isConnected) return;
        // Finished stays finished: going back over it doesn't undo that (the library shows it with a tick).
        const finished = (library.position(title)?.progress ?? 0) >= FINISHED;
        const position = currentPosition();
        if (finished && position.progress < FINISHED) library.savePosition(title, { ...position, progress: 1 });
        // back near the top: next time starts from the beginning anyway
        else if (window.scrollY < 400 && !finished) library.clearPosition(title);
        else library.savePosition(title, position);
    }

    // ---------- the article's mood ----------

    // Lemma's own warm hue; an article's accents lean most of the way toward its lead picture's colour from it
    const BASE_HUE = 75;
    // (only part of the way: a faint colour of its own, never a costume)
    const TINT_STRENGTH = 0.55;

    // the first photograph: logos, maps and diagrams (SVGs) say little about an article's mood
    // svelte-ignore state_referenced_locally
    const leadPhoto = [...(article.infobox?.images ?? []), ...blocks.flatMap((block) => (block.type === "images" ? block.images : []))].find(
        (image) => !/\.svg/i.test(image.fileName ?? image.src),
    );

    // Changing the hue restyles the whole page (in Safari a visible stall), so it waits for the entrance to finish.
    const TINT_AFTER_MS = DURATION.slow + 120;

    $effect(() => {
        if (!leadPhoto) return;
        const controller = new AbortController();
        const root = document.documentElement;
        const entered = new Promise((resolve) => setTimeout(resolve, TINT_AFTER_MS));
        // sampled once the page has settled, so its download doesn't compete with the lead image's
        entered.then(() => (controller.signal.aborted ? null : sampleTint(resizeWikimediaThumb(leadPhoto.src, 120), controller.signal))).then((tint) => {
            if (!tint || controller.signal.aborted) return;
            // the short way round the colour wheel
            const delta = ((tint.hue - BASE_HUE + 540) % 360) - 180;
            root.style.setProperty("--accent-hue", String(Math.round(BASE_HUE + delta * TINT_STRENGTH)));
        });
        return () => {
            controller.abort();
            root.style.removeProperty("--accent-hue");
        };
    });

    // ---------- quotes, shortcuts, printing ----------

    // each block's searchable text, worked out the first time a quote link needs it
    const blockTexts = new Map<number, string>();
    function blockText(index: number): string {
        let text = blockTexts.get(index);
        if (text === undefined) {
            const block = blocks[index];
            const html =
                block.type === "heading" ? block.heading.text : block.type === "html" ? block.html : block.images.map((image) => image.caption).join(" ");
            text = collectText(new DOMParser().parseFromString(html, "text/html").body).text;
            blockTexts.set(index, text);
        }
        return text;
    }

    /** Unfolds any folded sections whose text contains `query`, and waits for them to render. */
    async function revealMatches(query: string) {
        const needle = normalizeQuery(query);
        let opened = false;
        blocks.forEach((block, index) => {
            if (!block.sectionIds.some((id) => collapsedSections.has(id))) return;
            if (!blockText(index).includes(needle)) return;
            for (const id of block.sectionIds) opened = collapsedSections.delete(id) || opened;
        });
        if (opened) await tick();
    }

    // A shared quote link (?quote=…): find the passage, open its section, and mark it.
    async function showQuote(quote: string): Promise<boolean> {
        await revealMatches(quote);
        const body = articleElement.querySelector(".article-body");
        const [range] = body ? findTextRanges(body, quote, { limit: 1 }) : [];
        if (!range) return false;
        const rect = range.getBoundingClientRect();
        window.scrollTo({ top: window.scrollY + rect.top - window.innerHeight / 3 });
        // a highlighter stroke drawn across it, as if someone marked it for you (ArticleMarginalia); it stays until
        // the reader clicks or starts selecting elsewhere
        quoteMark = body ? anchorForRange(body, range) : null;
        window.addEventListener("pointerdown", () => (quoteMark = null), { once: true });
        settling = false;
        scheduleActiveUpdate();
        return true;
    }

    /** The foldable section the reader is in: the current heading, or its nearest foldable ancestor. */
    function currentFoldableSection(): string | null {
        const heading = headingsById.get(activeHeadingId);
        if (!heading) return null;
        const chain = [heading.id, ...[...heading.ancestorIds].reverse()];
        return chain.find((id) => isFoldableHeadingLevel(headingsById.get(id)?.level ?? 0)) ?? null;
    }

    function jumpToSection(direction: 1 | -1) {
        const elements = [...sectionHeadings()];
        // relative to where a jump puts a heading (its scroll margin), so the heading just jumped to counts as "here"
        const tops = elements.map(
            (element) => element.getBoundingClientRect().top - (Number.parseFloat(getComputedStyle(element).scrollMarginTop) || 0),
        );
        const index = direction === 1 ? tops.findIndex((top) => top > 2) : tops.findLastIndex((top) => top < -2);
        const target = elements[index];
        if (!target) {
            if (direction === -1) window.scrollTo({ top: 0, behavior: prefersReducedMotion.current ? "auto" : "smooth" });
            return;
        }
        target.scrollIntoView({ behavior: prefersReducedMotion.current ? "auto" : "smooth" });
        settling = false;
        highlightActive = true;
        setActiveHeading(target.id);
    }

    function handleKeydown(event: KeyboardEvent) {
        if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented || isTypingTarget(event.target)) return;

        switch (event.key) {
            case "j":
                jumpToSection(1);
                break;
            case "k":
                jumpToSection(-1);
                break;
            case "[":
            case "]": {
                const id = currentFoldableSection();
                if (!id) return;
                const folding = event.key === "[";
                if (folding === collapsedSections.has(id)) return;
                toggleSection(id);
                if (folding) document.getElementById(id)?.scrollIntoView({ block: "nearest" });
                break;
            }
            case "s":
                if (library.toggleSaved({ title, description, thumbnail })) playSound("save");
                break;
            case "f":
                toggleFocusMode();
                break;
            case "Escape":
                if (!focusMode) return;
                toggleFocusMode();
                break;
            case "t":
                window.scrollTo({ top: 0, behavior: prefersReducedMotion.current ? "auto" : "smooth" });
                break;
            default:
                return;
        }
        event.preventDefault();
    }

    // Printing shows everything: folded sections and the infobox's hidden facts open for the printout, then go back.
    let beforePrint: { collapsed: string[]; infoboxExpanded: boolean } | null = null;
    function handleBeforePrint() {
        beforePrint = { collapsed: [...collapsedSections], infoboxExpanded };
        motionPaused.current = true;
        flushSync(() => {
            collapsedSections.clear();
            infoboxExpanded = true;
        });
    }

    function handleAfterPrint() {
        motionPaused.current = false;
        if (!beforePrint) return;
        const { collapsed, infoboxExpanded: expanded } = beforePrint;
        beforePrint = null;
        collapsed.forEach((id) => collapsedSections.add(id));
        infoboxExpanded = expanded;
    }

    // An offer to start over, shown after the article reopens where the reader left it.
    let resumed = $state<ReadingPosition | null>(null);
    let resumeTimer: ReturnType<typeof setTimeout>;

    async function resume(position: ReadingPosition) {
        let top = position.offset;
        if (position.headingId) {
            const heading = await reveal(position.headingId);
            if (!heading) return;
            top += heading.getBoundingClientRect().top + window.scrollY;
        }
        easeScrollTo(top);
        scheduleActiveUpdate();
        stoppedAt = { headingId: position.headingId, offset: position.offset };
        resumed = position;
        resumeTimer = setTimeout(() => (resumed = null), 7000);
    }

    function startOver() {
        resumed = null;
        clearTimeout(resumeTimer);
        library.clearPosition(title);
        window.scrollTo({ top: 0, behavior: prefersReducedMotion.current ? "auto" : "smooth" });
    }

    // the lead's (or infobox's) pronunciation recording, which the title plays when pressed
    const AUDIO = /class="pronounce"[^>]*data-audio="([^"]+)"|data-audio="([^"]+)"[^>]*class="pronounce"/;
    // svelte-ignore state_referenced_locally
    const headwordAudio = (() => {
        const lead = blocks.find((block) => block.type === "html" && block.kind === "paragraph");
        const sources = [lead?.type === "html" ? lead.html : "", ...(article.infobox?.rows ?? []).map((row) => ("html" in row ? row.html : ""))];
        for (const html of sources) {
            const match = AUDIO.exec(html);
            if (match) return (match[1] ?? match[2]).replaceAll("&amp;", "&");
        }
        return null;
    })();

    // ---------- reading time, finishing ----------

    // reaching the closing ornament (or near enough) counts as finished
    const FINISHED = 0.98;
    let readProgress = $state(0);
    let body = $state<HTMLElement>();
    let finishedAt = $state<number | null>(null);
    let scrolledByReader = false;

    function measureProgress() {
        const end = body?.querySelector<HTMLElement>(".end-mark");
        if (!end || !body) return;
        // 1 when the end of the article proper comes up into the lower part of the window
        const endTop = end.getBoundingClientRect().top + window.scrollY;
        const span = endTop - window.innerHeight * 0.85;
        readProgress = span <= 0 ? 1 : Math.max(0, Math.min(1, window.scrollY / span));
        if (readProgress >= FINISHED && scrolledByReader && !settling && !finishedAt) {
            finishedAt = Date.now();
            playSound("finish");
            savePositionNow();
        }
    }

    // ---------- links already read ----------

    const historyBefore = library.history.find((entry) => entry.title === title)?.at ?? null;
    let readLinks = $state(0);

    function markReadLinks() {
        if (!body) return;
        const read = new Set(library.history.map((entry) => entry.title));
        read.delete(title);
        const seen = new Set<string>();
        for (const link of body.querySelectorAll<HTMLAnchorElement>('a[href^="/wiki/"]')) {
            const target = safeDecodeURIComponent(link.getAttribute("href")!.slice(6).split("#")[0]).replaceAll("_", " ");
            const before = read.has(target);
            link.classList.toggle("read-before", before);
            if (before) seen.add(target);
        }
        readLinks = seen.size;
    }

    $effect(() => {
        void library.history;
        void collapsedKey;
        const timer = setTimeout(markReadLinks, 120);
        return () => clearTimeout(timer);
    });

    // ---------- the bookmark ribbon ----------

    let saved = $derived(library.isSaved(title));
    // it drops in when the reader saves; an article opened already saved just has it there
    let ribbonDrops = $state(false);
    let wasSaved: boolean | null = null;
    $effect(() => {
        if (wasSaved !== null && saved && !wasSaved) ribbonDrops = true;
        wasSaved = saved;
    });

    // ---------- marks on the text ----------

    let quoteMark = $state<TextAnchor | null>(null);
    let stoppedAt = $state<{ headingId: string; offset: number } | null>(null);
    let collapsedKey = $derived([...collapsedSections].join("|"));

    // ---------- focus mode (F) ----------

    let focusMode = $state(false);
    let focusFrame = 0;

    function toggleFocusMode() {
        focusMode = !focusMode;
        document.documentElement.toggleAttribute("data-focus-mode", focusMode);
        if (focusMode) updateFocusParagraph();
        else body?.querySelector(".focus-current")?.classList.remove("focus-current");
    }

    // the block under the reading line (a little above the middle of the window) is the one in focus
    function updateFocusParagraph() {
        if (!focusMode || focusFrame) return;
        focusFrame = requestAnimationFrame(() => {
            focusFrame = 0;
            if (!body) return;
            const rect = body.getBoundingClientRect();
            const hit = document.elementFromPoint(rect.left + rect.width / 2, window.innerHeight * 0.4);
            let block = hit?.closest(".article-body > *");
            if (!block || !body.contains(block)) return;
            const current = body.querySelector(".focus-current");
            if (current === block) return;
            current?.classList.remove("focus-current");
            block.classList.add("focus-current");
        });
    }

    $effect(() => () => {
        document.documentElement.removeAttribute("data-focus-mode");
        cancelAnimationFrame(focusFrame);
    });

    // ---------- reveal once ----------

    /**
     * Section headings and figures below the fold fade up once as they first come into view. Never what's already
     * on screen or scrolled past (a jump lands without anything appearing behind it), and not with reduced motion.
     */
    function revealOnce(root: HTMLElement) {
        if (prefersReducedMotion.current || typeof IntersectionObserver === "undefined") return () => {};
        const targets = [...root.querySelectorAll<HTMLElement>(".article-body > :is(h2, .wiki-images, .block.images, .block.figure, .table-scroll, .pull-quote)")].filter(
            (element) => element.getBoundingClientRect().top > window.innerHeight,
        );
        for (const element of targets) element.classList.add("reveal-pending");
        const observer = new IntersectionObserver(
            (entries) => {
                for (const entry of entries) {
                    if (!entry.isIntersecting) continue;
                    const element = entry.target as HTMLElement;
                    observer.unobserve(element);
                    // arriving from below, as the reader scrolls down onto it: it fades up; otherwise it's just there
                    const fromBelow = entry.boundingClientRect.top > (entry.rootBounds?.height ?? window.innerHeight) * 0.5;
                    element.classList.remove("reveal-pending");
                    if (fromBelow) element.classList.add("revealing");
                }
            },
            { rootMargin: "0px 0px -6% 0px" },
        );
        for (const element of targets) observer.observe(element);
        return () => {
            observer.disconnect();
            for (const element of targets) element.classList.remove("reveal-pending");
        };
    }

    onMount(() => {
        body = articleElement.querySelector<HTMLElement>(".article-body") ?? undefined;
        const previous = library.position(title);
        if (previous && previous.progress >= FINISHED) finishedAt = previous.at;
        const unreveal = revealOnce(articleElement);

        const hashTarget = safeDecodeURIComponent(page.url.hash.slice(1));
        const fragment = hashTarget || redirectFragment.replaceAll(" ", "_");

        canonicalizeUrl(fragment);

        library.recordVisit({ title, description, thumbnail, categories: meta.categories });
        trail.visit(title);

        // reopening an article picks up where the reader left off (unless the link points somewhere specific)
        const quote = page.url.searchParams.get("quote")?.trim() ?? "";
        const saved = !restoreState && !fragment && !quote ? library.position(title) : null;
        if (!restoreState && fragment) {
            showTarget(fragment);
        } else if (!restoreState && quote) {
            showQuote(quote).then((found) => found || scheduleActiveUpdate());
        } else if (saved && saved.progress < 0.97) {
            resume(saved);
        } else {
            scheduleActiveUpdate();
        }

        const fadeTimer = setTimeout(() => {
            if (!settling) return;
            settling = false;
            highlightActive = false;
        }, LOAD_HIGHLIGHT_MS);

        // leaving the page (or the tab closing) records the position straight away
        const handlePageHide = () => savePositionNow();
        window.addEventListener("pagehide", handlePageHide);

        requestAnimationFrame(measureProgress);
        const markReader = () => (scrolledByReader = true);
        window.addEventListener("wheel", markReader, { passive: true, once: true });
        window.addEventListener("touchmove", markReader, { passive: true, once: true });
        window.addEventListener("keydown", markReader, { once: true });

        return () => {
            unreveal();
            window.removeEventListener("wheel", markReader);
            window.removeEventListener("touchmove", markReader);
            window.removeEventListener("keydown", markReader);
            // a scroll just before leaving hasn't been saved yet
            if (positionTimer) savePositionNow();
            window.removeEventListener("pagehide", handlePageHide);
            cancelAnimationFrame(frame);
            clearTimeout(fadeTimer);
            clearTimeout(resumeTimer);
            clearTimeout(outlineTimer);
        };
    });

    function handleScroll() {
        scheduleActiveUpdate();
        syncOutlineWhenIdle();
        rememberPosition();
        // any scroll once the page has settled is the reader's own (scrollbar drags included)
        if (!settling) scrolledByReader = true;
        measureProgress();
        updateFocusParagraph();
    }
</script>

<svelte:head>
    <title>{title} • Lemma</title>
</svelte:head>

<svelte:window
    onscroll={handleScroll}
    onresize={() => {
        scheduleActiveUpdate();
        measureProgress();
    }}
    onhashchange={handleHashChange}
    onkeydown={handleKeydown}
    onbeforeprint={handleBeforePrint}
    onafterprint={handleAfterPrint}
/>

<!-- the article's mood: a faint wash of its colour across the top of the page -->
<div class="mood" aria-hidden="true"></div>
<!-- its mirror image above the page, only seen when the page is pulled down past the top (macOS rubber-banding) -->
<div class="mood above" aria-hidden="true"></div>

<ReaderLayout outlineLabel={highlightActive ? headingsById.get(activeHeadingId)?.text : undefined}>
    {#snippet outline()}
        {#if headings.length > 0}
            <ArticleBreadcrumbs
                {headings}
                activeId={activeHeadingId}
                {highlightActive}
                collapsedIds={collapsedOutline}
                onToggle={toggleOutline}
                onOpen={openFromOutline}
            />
        {/if}
    {/snippet}

    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions (delegates clicks on same-page links in the body and infobox) -->
    <!-- article links preload on press, not hover: prose is dense with links, and passing over them shouldn't download
         every article (a card that shows preloads its own; see LinkPreview) -->
    <article bind:this={articleElement} lang="en" data-sveltekit-preload-data="tap" class:disambiguation={meta.disambiguation} onclick={handleArticleClick}>
        <PageHeader class="article-header" {title} titleId="title" eyebrow={meta.disambiguation ? "Disambiguation" : undefined} {description}>
            {#snippet titleContent()}
                <Headword {title} audio={headwordAudio} />
            {/snippet}
            {#snippet actions()}
                <ArticleActions
                    {title}
                    {description}
                    {thumbnail}
                    spoken={article.spoken}
                    revisionId={meta.revisionId ?? null}
                    lastEdited={activity?.lastEdited ?? null}
                />
            {/snippet}
            {#if meta.redirectedFrom && meta.redirectedFrom !== title}
                <p class="redirected">
                    <Icon name="corner-down-right" size="0.9em" />
                    Redirected from <span class="from">{meta.redirectedFrom}</span>
                </p>
            {/if}
            {#if saved}
                <!-- a bookmark ribbon hanging from the top edge of the page, by the title -->
                <span class="ribbon" class:drops={ribbonDrops} aria-hidden="true"></span>
            {/if}
        </PageHeader>

        {#if article.infobox}
            <div class="infobox-slot">
                <ArticleInfobox infobox={article.infobox} bind:expanded={infoboxExpanded} />
            </div>
        {/if}

        <ArticleContent
            {blocks}
            collapsedSectionIds={collapsedSections}
            onToggleSection={toggleSection}
            styles={article.styles}
            sources={article.sources}
            assessment={meta.assessment ?? null}
            claimsNeedingSources={article.claimsNeedingSources}
            onJump={goToAnchor}
            words={article.stats.words}
            printLead={!article.infobox?.images.length}
        >
            <ArticleMarginalia
                {title}
                {body}
                version={collapsedKey}
                claims={article.claimsNeedingSources}
                wide={layout.infoboxInMargin}
                stopped={stoppedAt}
                quote={quoteMark}
                eyeLine={ACTIVE_OFFSET}
            />
        </ArticleContent>

        {#if article.related.length > 0}
            <ArticleRelated topics={article.related} />
        {/if}

        <ArticleReadNext {title} categories={meta.categories} sisters={article.sisters} />

        <ArticleFooter {title} {activity} protection={meta.protection ?? null} languages={meta.languages} {coordinates} />
    </article>
</ReaderLayout>

{#if focusMode}
    <div class="resume-toast focus-toast" role="status" transition:rise={{ y: 8 }}>
        <span>Focus mode. Press F or Esc to leave.</span>
    </div>
{:else if resumed}
    <div
        class="resume-toast"
        role="status"
        transition:rise={{ y: 16 }}
    >
        <Icon name="history" size="0.95em" />
        <span>
            Picked up where you left off{#if resumed.headingText}, in <b>{resumed.headingText}</b>{/if}
        </span>
        <button type="button" onclick={startOver}>Start from the top</button>
        <button type="button" class="dismiss" aria-label="Dismiss" onclick={() => (resumed = null)}>
            <Icon name="x" size="0.8em" />
        </button>
    </div>
{/if}

<!-- Overlays come last: in Safari, adding an element ahead of the article restyles the whole article after it (a
     visible stall when the image viewer or a preview appears). -->
<Lightbox />
<LinkPreview currentTitle={title} getReference={referenceHtml} />
<QuoteShare {title} root={articleElement} />

<style>
    /*
     * The article fades in as a whole, and what's on screen at first (the header, infobox and opening blocks) also
     * rises a few pixels, like every page (no blur: see the motion vocabulary in app.css). Moving the whole article
     * instead would make the browser recomposite every element of a long article on each frame of the entrance;
     * opacity alone is free. `backwards` so no translate lingers afterwards (it would trap fixed/sticky children).
     */
    article {
        position: relative;
        animation: article-fade var(--dur-enter) var(--ease-out) backwards;
    }

    article :global(.article-header),
    .infobox-slot,
    article :global(.article-body > :nth-child(-n + 6)) {
        animation: article-settle var(--dur-enter) var(--ease-out) backwards;
    }

    @keyframes article-fade {
        from {
            opacity: 0;
        }
    }

    @keyframes article-settle {
        from {
            /* literal value, like the shared enter keyframes (keep in step with --rise) */
            translate: 0 3px;
        }
    }

    /*
     * The article's colour (its accent, tinted by the lead photo) laid across the top of the page in a few soft,
     * overlapping washes, fading out as the page goes on: faint, with a visible grain over it, so it reads as a tint in
     * the paper rather than a gradient on a screen.
     */
    .mood {
        position: absolute;
        z-index: -1;
        top: 0;
        left: 0;
        right: 0;
        height: 115vh;
        pointer-events: none;
        /* spread across the whole width, but unevenly: denser on the left, a different tone toward the right */
        background:
            radial-gradient(75% 55% at 18% 6%, color-mix(in oklch, var(--accent) 6%, transparent), transparent 78%),
            radial-gradient(70% 50% at 88% 2%, color-mix(in oklch, var(--link-hover) 4%, transparent), transparent 78%),
            radial-gradient(130% 70% at 55% 22%, color-mix(in oklch, var(--accent) 2.5%, transparent), transparent 82%);
        mask-image: linear-gradient(to bottom, black 35%, transparent);

        /* colour carries further on a dark page: half as strong there */
        :global([data-scheme="dark"]) & {
            opacity: 0.5;
        }

        &::after {
            content: "";
            position: absolute;
            inset: 0;
            opacity: 0.11;
            background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
            mix-blend-mode: multiply;
        }

        :global([data-scheme="dark"]) &::after {
            mix-blend-mode: screen;
            opacity: 0.06;
        }

        @media print {
            display: none;
        }

        /* reflected about the page's top edge, so the colour runs on seamlessly instead of stopping at a hard line */
        &.above {
            top: -115vh;
            transform: scaleY(-1);
        }
    }

    /* (the reading-progress hairline lives in the Navbar, with the rest of the chrome) */

    /* With room in the right margin (ReaderLayout measures it), the infobox sits there, level with the title.
       Otherwise: inline under the header. */
    :global(.infobox-in-margin) .infobox-slot {
        position: absolute;
        top: 1.5rem;
        left: calc(100% + var(--gap));
        width: min(21rem, var(--side-width));
    }

    /* Title → standfirst → one quiet action line, close together on the column's left edge (PageHeader), and the
       text starting a line below: one block, not three bands. */
    article :global(.article-header) {
        position: relative;
        max-width: none;
        margin: var(--space-6) 0 var(--space-6);
    }

    /* the title (and dates) in italic display serif, set a little tighter, as on a title page */
    article :global(#title) {
        font-family: var(--display-font);
        font-size: var(--text-display);
        font-style: italic;
        font-weight: var(--weight-display);
        line-height: 1.1;
        letter-spacing: -0.02em;
        /* clear of the bookmark ribbon */
        padding-right: var(--space-7);
    }

    /* the standfirst: Wikipedia's short description in italic serif, a step under the title rather than a second one */
    article :global(.article-header .description) {
        margin-top: var(--space-1);
        font-family: var(--display-font);
        font-size: var(--text-lg);
        font-style: italic;
        line-height: 1.35;
    }

    /* one line: Save · Cite · Listen, on a shared baseline */
    article :global(.article-header .actions) {
        align-items: baseline;
        gap: 0;
        margin-top: var(--space-3);
    }

    .redirected {
        display: flex;
        align-items: center;
        gap: var(--space-1);
        margin: var(--space-2) 0 0;
        font-size: var(--text-sm);
        line-height: 1.4;
        color: var(--muted);

        .from {
            font-style: italic;
        }
    }

    /* A bookmark ribbon hanging from the top edge of the page, near the title's end, while the article is saved. It
       drops in from under the navbar when the reader saves (the one other gesture on the page, with the headword). */
    .ribbon {
        position: absolute;
        z-index: -1;
        right: var(--space-4);
        /* from the very top of the page (the header sits below the navbar and the page's top padding) */
        top: calc(-1 * (var(--nav-height) + var(--space-8) + var(--space-6)));
        width: 1.1rem;
        height: calc(var(--nav-height) + var(--space-8) + var(--space-6) + 2.6rem);
        background: color-mix(in oklch, var(--accent) 75%, var(--text-color));
        clip-path: polygon(0 0, 100% 0, 100% 100%, 50% calc(100% - 0.55rem), 0 100%);
        pointer-events: none;

        &.drops {
            animation: ribbon-drop var(--dur-slow) var(--ease-spring) backwards;
        }

        @media print {
            display: none;
        }
    }

    @keyframes ribbon-drop {
        from {
            translate: 0 -100%;
        }
    }


    /* Two colours for text in the dark: warm off-white headings over a warm grey body, instead of both tinted alike. */
    :global([data-scheme="dark"]) article {
        color: oklch(0.8 0.018 75);

        :global(:is(h1, h2, h3, h4)) {
            color: oklch(0.94 0.014 85);
        }
    }

    /* ---------- reveal once (see revealOnce) ---------- */

    article :global(.reveal-pending) {
        opacity: 0;
    }

    @media print {
        article :global(.reveal-pending) {
            opacity: 1;
        }
    }

    article :global(.revealing) {
        animation: enter var(--dur-enter) var(--ease-out) backwards;
    }

    /* ---------- focus mode (F): only the text column, the block being read in full ink ---------- */

    :global(html[data-focus-mode]) {
        :global(.outline),
        :global(.outline-toggle),
        .infobox-slot,
        article :global(.article-header .actions),
        :global(.related),
        :global(.read-next),
        :global(.article-footer),
        .mood {
            opacity: 0;
            pointer-events: none;
            transition: opacity var(--dur-slow) var(--ease-out);
        }

        article :global(.article-body > :not(.focus-current)) {
            opacity: 0.35;
            transition: opacity var(--dur-slow) var(--ease-out);
        }

        article :global(.article-body > .focus-current) {
            transition: opacity var(--dur-base) var(--ease-out);
        }
    }

    /* Disambiguation pages are lists of meanings: each entry reads as a row, its main link leading. */
    .disambiguation :global(.article-body .block.list) {
        /* rows bleed into the margin so their text lines up with the paragraphs around them */
        > :global(ul) {
            margin-inline: -0.65rem;
            padding-left: 0;
            list-style: none;
        }

        :global(li) {
            margin: 0;
            padding: var(--space-1) var(--space-3);
            border-radius: var(--radius-md);
            line-height: 1.5;
            transition: background-color var(--dur-fast);
        }

        :global(li:hover) {
            background: var(--hover-fill);
        }

        :global(li > a:first-child) {
            font-weight: var(--weight-strong);
        }

        :global(li ul) {
            margin-top: var(--space-1);
            padding-left: var(--space-4);
        }
    }

    /* Toasts sit centred at the foot of the window, above the floating Contents pill where there is one (narrow
       screens). (`translate` centres it; the entrance animates `transform`, so the two don't fight.) */
    .resume-toast {
        position: fixed;
        z-index: 30;
        left: 50%;
        translate: -50% 0;
        bottom: calc(1.25rem + env(safe-area-inset-bottom));

        @media (max-width: 1050px) {
            /* the pill's height and gap (ReaderLayout) */
            bottom: calc(1.25rem + env(safe-area-inset-bottom) + 2.6rem + 0.6rem);
        }
        /* concentric: the buttons sit the same --inset from the top, bottom and end, so their round ends follow the
           toast's own (outer radius = inner radius + inset) */
        --inset: 5px;
        --control: 2rem;
        display: flex;
        align-items: center;
        gap: var(--space-2);
        width: max-content;
        max-width: min(40rem, calc(100vw - 2rem));
        box-sizing: border-box;
        padding: var(--inset) var(--inset) var(--inset) var(--space-4);
        border: 1px solid var(--rule);
        border-radius: calc(var(--control) / 2 + var(--inset));
        background: var(--bg-color);
        box-shadow: var(--shadow-2);
        font-size: var(--text-sm);
        line-height: 1.35;
        color: var(--text-color);

        > :global(.icon) {
            color: var(--muted);
        }

        /* one line, so the toast keeps the height that makes it concentric; a long section name is shortened */
        span {
            min-width: 0;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        b {
            font-weight: var(--weight-strong);
        }

        button {
            flex: none;
            height: var(--control);
            padding: 0 var(--space-3);
            border: none;
            border-radius: calc(var(--control) / 2);
            background: var(--hover-fill);
            font: inherit;
            font-weight: var(--weight-strong);
            color: var(--text-color);
            cursor: pointer;
            transition:
                background-color var(--dur-fast),
                var(--press-transition);

            &:hover {
                background: color-mix(in oklch, var(--secondary) 60%, transparent);
            }
        }

        /* sharing the toast's last stretch with "Start from the top", tucked close */
        .dismiss {
            display: grid;
            place-items: center;
            width: var(--control);
            margin-left: -0.35rem;
            padding: 0;
            background: none;
            color: var(--muted);

            &:hover {
                background: var(--hover-fill);
                color: var(--text-color);
            }
        }

    }

</style>
