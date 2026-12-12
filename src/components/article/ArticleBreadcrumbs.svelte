<script lang="ts">
    import { untrack } from "svelte";
    import { prefersReducedMotion } from "svelte/motion";
    import { headingHasChildren, isHeadingHiddenByCollapsed } from "$lib/article/articleNavigation";
    import type { ArticleHeading } from "$lib/article/types";
    import { DURATION, fold } from "$lib/motion";
    import ChevronIcon from "../icons/ChevronIcon.svelte";

    interface Props {
        headings: ArticleHeading[];
        activeId: string;
        /** Whether the active entry is visually highlighted; it stays marked as current for assistive tech either way. */
        highlightActive: boolean;
        collapsedIds: ReadonlySet<string>;
        onToggle: (id: string) => void;
        onOpen: (id: string, event: MouseEvent) => void;
    }

    let { headings, activeId, highlightActive, collapsedIds, onToggle, onOpen }: Props = $props();

    let list: HTMLElement;
    let track: HTMLElement;

    // Accent bar that glides along a fixed rail to the active entry. Positioned from the link's layout box.
    let indicator = $state<{ y: number; height: number } | null>(null);
    // No gliding into place on first render; only later moves animate.
    let indicatorReady = $state(false);

    // The entry the marker sits on: the current section, or (while it's inside a folded branch) the nearest heading
    // above it that's showing, so the marker never blinks out between folds.
    let byId = $derived(new Map(headings.map((heading) => [heading.id, heading])));
    let markedId = $derived.by(() => {
        const active = byId.get(activeId);
        if (!active) return "";
        if (!isHeadingHiddenByCollapsed(active, collapsedIds)) return active.id;
        return (
            [...active.ancestorIds].reverse().find((id) => {
                const ancestor = byId.get(id);
                return ancestor && !isHeadingHiddenByCollapsed(ancestor, collapsedIds);
            }) ?? ""
        );
    });

    // The headings showing once any folding settles (rows on their way out don't count).
    let visibleIds = $derived(
        headings.filter((heading) => !isHeadingHiddenByCollapsed(heading, collapsedIds)).map((heading) => heading.id),
    );

    // The rows' spacing, measured when sizes change (fonts, text size, folding) rather than on every section change.
    let rows = { top: 0, pitch: 0, height: 0 };
    function measureRows() {
        const first = track?.querySelector<HTMLElement>(".breadcrumb-row");
        const link = first?.querySelector<HTMLElement>(".breadcrumb");
        if (!first || !link) rows = { top: 0, pitch: 0, height: 0 };
        // the first row is top-level and so never folds: its spacing is the settled spacing
        else {
            const height = link.offsetHeight;
            rows = {
                top: first.offsetTop,
                pitch: height + (Number.parseFloat(getComputedStyle(first).marginBottom) || 0),
                height,
            };
        }
        placeIndicator();
    }

    // Where the marker should be, worked out from where its row will end up rather than where it is mid-animation:
    // every row has the same height, so that's its place in the list times the row pitch. The marker can then glide
    // straight there alongside the folding rows instead of chasing its row frame by frame.
    function placeIndicator() {
        const index = visibleIds.indexOf(markedId);
        if (index < 0 || !rows.pitch) {
            indicator = null;
            return;
        }
        const next = { y: rows.top + index * rows.pitch, height: rows.height };
        if (next.y !== indicator?.y || next.height !== indicator?.height) indicator = next;
        if (!indicatorReady) requestAnimationFrame(() => (indicatorReady = true));
    }

    // When folds change, the marker moves in step with the rows (same duration and easing); otherwise it glides
    // between entries at its own, slower pace.
    let syncing = $state(false);
    let syncTimer: ReturnType<typeof setTimeout>;
    let lastFolds: number | null = null;
    $effect(() => {
        const folds = collapsedIds.size;
        if (lastFolds !== null && folds !== lastFolds) {
            syncing = true;
            clearTimeout(syncTimer);
            syncTimer = setTimeout(() => (syncing = false), DURATION.base);
        }
        lastFolds = folds;
        return () => clearTimeout(syncTimer);
    });

    $effect(() => {
        void markedId;
        void visibleIds;
        // untracked: placing the indicator reads and writes its own state, which must not re-trigger this effect
        untrack(placeIndicator);
    });

    // Text size can change the row pitch (fonts loading, zoom). The observer also takes the first measurement.
    $effect(() => {
        const observer = new ResizeObserver(() => measureRows());
        observer.observe(track);
        return () => observer.disconnect();
    });

    // Keep the active entry visible by scrolling the outline itself (never the page), towards where it will settle.
    $effect(() => {
        if (!indicator || !list) return;
        const { y, height } = indicator;
        untrack(() => {
            // hidden (a closed card on small screens): no smooth scroll to run unseen, just be in place when it opens
            const hidden = list.checkVisibility?.({ visibilityProperty: true }) === false;
            const padding = 40;
            const top = track.offsetTop + y - list.scrollTop;
            let by = 0;
            if (top < padding) by = top - padding;
            else if (top + height > list.clientHeight - padding) by = top + height - (list.clientHeight - padding);
            if (by) list.scrollBy({ top: by, behavior: hidden || prefersReducedMotion.current ? "instant" : "smooth" });
        });
    });
</script>

<p class="outline-title" aria-hidden="true">Contents</p>
<nav class="crumbs" bind:this={list} aria-label="Article sections">
    <div class="track" bind:this={track}>
        <span
            class="indicator"
            class:on={indicator && highlightActive}
            class:ready={indicatorReady}
            class:syncing
            style:--y="{indicator?.y ?? 0}px"
            style:--h="{indicator?.height ?? 0}px"
            aria-hidden="true"
        ></span>
        <ul>
            {#each headings as heading (heading.id)}
                {#if !isHeadingHiddenByCollapsed(heading, collapsedIds)}
                    {@const collapsed = collapsedIds.has(heading.id)}
                    {@const depth = Math.max(0, Number(heading.tag.slice(1)) - 2)}
                    <li
                        class="breadcrumb-row"
                        class:nested={depth > 0}
                        style:--depth={depth}
                        transition:fold={{ duration: DURATION.base }}
                    >
                        {#if headingHasChildren(heading)}
                            <button
                                class="breadcrumb-fold"
                                type="button"
                                aria-label={`${collapsed ? "Expand" : "Collapse"} ${heading.text}`}
                                aria-expanded={!collapsed}
                                onclick={() => onToggle(heading.id)}
                            >
                                <ChevronIcon {collapsed} size={14} />
                            </button>
                        {:else}
                            <span class="breadcrumb-fold-spacer"></span>
                        {/if}
                        <a
                            class="breadcrumb breadcrumb-{heading.tag.toLowerCase()}"
                            class:active={activeId === heading.id && highlightActive}
                            class:faded={activeId === heading.id && !highlightActive}
                            aria-current={activeId === heading.id ? "location" : undefined}
                            data-marked={markedId === heading.id ? "" : undefined}
                            href="#{encodeURIComponent(heading.id)}"
                            onclick={(event) => onOpen(heading.id, event)}
                        >
                            {heading.text}
                        </a>
                    </li>
                {/if}
            {/each}
        </ul>
    </div>
</nav>

<style>
    /* the fold chevrons' column, which is also each level's indent */
    .outline-title,
    .crumbs {
        --fold: 1.1rem;
    }

    .outline-title {
        /* aligned with the top-level entries */
        margin: 0 0 0.6rem calc(8px + var(--fold) + 0.2rem);
        font-size: var(--text-sm);
        font-weight: var(--weight-medium);
        font-variant-caps: all-small-caps;
        letter-spacing: 0.06em;
        color: var(--muted);
    }

    .crumbs {
        flex: 1;
        min-height: 0;
        overflow-x: hidden;
        overflow-y: auto;
        overscroll-behavior: contain;
        padding: 2px var(--space-2) var(--space-8) 2px;
        scrollbar-gutter: stable;
        mask-image: linear-gradient(to bottom, black calc(100% - 3rem), transparent);
    }

    /* entries sit right of a faint rail; the active marker always rides that same rail, at every level */
    .track {
        position: relative;
        padding-left: var(--space-2);

        &::before {
            content: "";
            position: absolute;
            top: 0;
            bottom: 0;
            left: 1px;
            width: 1px;
            background: var(--rule);
        }
    }

    .indicator {
        position: absolute;
        top: 0;
        left: 0;
        width: 3px;
        height: var(--h);
        border-radius: var(--radius-sm);
        background: var(--text-color);
        transform: translateY(var(--y));
        opacity: 0;
        pointer-events: none;
        /* fades out as slowly as the text highlight after load */
        transition: opacity var(--dur-fade) ease;

        &.on {
            opacity: 1;
            transition: opacity var(--dur-fast) ease;
        }

        &.ready {
            transition:
                transform var(--dur-slow) var(--ease-out),
                height var(--dur-slow) var(--ease-out),
                opacity var(--dur-fade) ease;
        }

        &.ready.on {
            transition:
                transform var(--dur-slow) var(--ease-out),
                height var(--dur-slow) var(--ease-out),
                opacity var(--dur-fast) ease;
        }

        /* in step with folding rows: the fold transition's duration and easing (cubicOut) */
        &.ready.syncing {
            transition-duration: var(--dur-base), var(--dur-base), var(--dur-fast);
            transition-timing-function: cubic-bezier(0.33, 1, 0.68, 1), cubic-bezier(0.33, 1, 0.68, 1), ease;
        }
    }

    ul {
        margin: 0;
        padding: 0;
        list-style: none;
    }

    /*
     * Every row is the same height (the marker's position is worked out from that), whatever its level. Levels are told
     * apart by indent, size and weight. Each level steps in by one fold-chevron's width, so a nested group's chevrons sit
     * under its parent's name and a faint guide line runs down from the parent's chevron, like a tree.
     */
    .breadcrumb-row {
        --row: 1.5rem;
        --indent: calc(var(--depth) * var(--fold));
        position: relative;
        display: flex;
        align-items: center;
        gap: var(--space-1);
        min-width: 0;
        height: var(--row);
        padding-left: var(--indent);

        /* fingers need taller rows than a pointer does */
        @media (pointer: coarse) {
            --row: 2.1rem;
        }

        &.nested::before {
            content: "";
            position: absolute;
            top: 0;
            bottom: 0;
            left: calc(var(--indent) - var(--fold) / 2);
            width: 1px;
            background: color-mix(in oklch, var(--rule) 80%, transparent);
        }
    }

    .breadcrumb {
        flex: 1;
        display: block;
        min-width: 0;
        line-height: var(--row);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        text-decoration: none;
        color: var(--muted);
        transition:
            color var(--dur-fast) ease,
            font-weight var(--dur-fast) ease;

        &:hover {
            color: var(--text-color);
        }

        /* the post-load highlight eases out slowly rather than snapping off */
        &.faded {
            transition-duration: var(--dur-fade);
        }
    }

    .breadcrumb.active {
        color: var(--text-color);
        font-weight: var(--weight-strong);
    }

    /* top-level sections lead; each level down is a step smaller and quieter */
    .breadcrumb-h1,
    .breadcrumb-h2 {
        font-size: var(--text-sm);
        font-weight: var(--weight-strong);
    }

    .breadcrumb-h3 {
        font-size: var(--text-sm);
        font-weight: var(--weight-regular);
        color: var(--muted);
    }

    .breadcrumb-h4,
    .breadcrumb-h5,
    .breadcrumb-h6 {
        font-size: var(--text-xs);
        font-weight: var(--weight-regular);
        color: var(--faint);
    }

    .breadcrumb-fold,
    .breadcrumb-fold-spacer {
        flex: none;
        width: var(--fold);
        height: var(--fold);
    }

    .breadcrumb-fold {
        display: grid;
        place-items: center;
        margin: 0;
        padding: 0;
        border: none;
        border-radius: var(--radius-sm);
        background: none;
        color: var(--faint);
        cursor: pointer;
        transition:
            color var(--dur-base) var(--ease-out),
            background-color var(--dur-base) var(--ease-out);

        &:hover {
            color: var(--text-color);
            background: var(--hover-fill);
        }

        /* folded branches point at where they'd open (right), open ones down */
        :global(svg.collapsed) {
            transform: rotate(-90deg);
        }
    }
</style>
