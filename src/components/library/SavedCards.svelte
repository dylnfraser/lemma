<script lang="ts">
    import { flip } from "svelte/animate";
    import { getArticlePath, LIBRARY_THUMB_WIDTH, resizeWikimediaThumb } from "$lib/article/articleUtils";
    import { library, type LibraryEntry } from "$lib/library.svelte";
    import { DURATION, cubicOut, motion, rise } from "$lib/motion";
    import { seededBetween } from "$lib/seeded";
    import Mark from "../hand/Mark.svelte";
    import Icon from "../icons/Icon.svelte";

    // Saved articles as index cards on a desk: each sits a hair off straight (fixed per title, ±0.4°) and squares up
    // under the pointer.
    let { entries }: { entries: readonly LibraryEntry[] } = $props();

    const savedOn = (at: number) => new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
</script>

<ul class="cards">
    {#each entries as entry, i (entry.title)}
        {@const position = library.position(entry.title)}
        {@const finished = library.isFinished(entry.title)}
        <li
            style:--tilt="{seededBetween(entry.title, -0.4, 0.4).toFixed(2)}deg"
            style:--i={Math.min(i, 12)}
            animate:flip={{ duration: motion(DURATION.base), easing: cubicOut }}
            out:rise={{ duration: DURATION.base }}
        >
            <a class="card" href={getArticlePath(entry.title)}>
                <span class="head">
                    <span class="title">
                        {entry.title}
                        {#if finished}<Mark name="tick" class="tick" label="Finished" draw={false} />{/if}
                    </span>
                    {#if entry.thumbnail}
                        <img src={resizeWikimediaThumb(entry.thumbnail, LIBRARY_THUMB_WIDTH)} alt="" loading="lazy" decoding="async" />
                    {/if}
                </span>
                {#if entry.description}<span class="description">{entry.description}</span>{/if}
                <span class="foot">
                    <span class="when">Saved {savedOn(entry.at)}</span>
                </span>
            </a>
            <button type="button" class="remove" aria-label="Remove {entry.title} from saved" title="Remove" onclick={() => library.toggleSaved(entry)}>
                <Icon name="x" size="0.8em" />
            </button>
        </li>
    {/each}
</ul>

<style>
    .cards {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(15rem, 100%), 1fr));
        gap: var(--space-5);
        margin: 0;
        padding: var(--space-3) 0 0;
        list-style: none;
    }

    li {
        position: relative;
        display: grid;
        animation: enter var(--dur-enter) var(--ease-out) backwards;
        animation-delay: min(var(--i) * var(--stagger), var(--stagger-max));

        @media (prefers-reduced-motion: reduce) {
            animation: none;
        }

        &:hover .remove,
        &:focus-within .remove {
            opacity: 1;
        }
    }

    /* an index card: paper, square-ish corners, a ruled line under the heading, a shadow as if lying on the desk */
    .card {
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
        min-height: 8.5rem;
        padding: var(--space-4) var(--space-4) var(--space-3);
        border: 1px solid var(--rule);
        border-radius: var(--radius-sm);
        background: var(--bg-color);
        box-shadow: var(--shadow-1);
        color: inherit;
        text-decoration: none;
        rotate: var(--tilt);
        transition:
            rotate var(--dur-base) var(--ease-spring),
            translate var(--dur-base) var(--ease-spring),
            box-shadow var(--dur-base) var(--ease-out),
            scale var(--dur-instant) var(--ease-out);

        &:hover,
        &:focus-visible {
            rotate: 0deg;
            translate: 0 -1px;
            box-shadow: var(--shadow-2);

            .title {
                color: var(--link-hover);
            }
        }

        @media (prefers-reduced-motion: reduce) {
            transition: none;
        }
    }

    .head {
        display: flex;
        align-items: flex-start;
        gap: var(--space-3);
        padding-bottom: var(--space-2);
        border-bottom: 1px solid color-mix(in oklch, var(--danger) 30%, transparent);
    }

    .title {
        flex: 1;
        min-width: 0;
        font-family: var(--display-font);
        font-size: var(--text-lg);
        font-weight: var(--weight-display-strong);
        line-height: 1.25;
        text-wrap: balance;
        overflow-wrap: anywhere;
        transition: color var(--dur-fast);

        :global(.tick) {
            width: 0.9em;
            height: 0.9em;
            margin-left: var(--space-1);
            vertical-align: -0.05em;
        }
    }

    img {
        flex: none;
        width: 2.5rem;
        height: 2.5rem;
        border-radius: var(--media-radius);
        object-fit: cover;
        outline: 1px solid var(--image-edge);
        outline-offset: -1px;
    }

    .description {
        display: -webkit-box;
        overflow: hidden;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        font-size: var(--text-sm);
        line-height: 1.45;
        color: var(--muted);
    }

    .foot {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        justify-content: space-between;
        gap: var(--space-2);
        margin-top: auto;
        padding-top: var(--space-1);
    }

    .when {
        font-size: var(--text-xs);
        color: var(--faint);
    }

    .remove {
        position: absolute;
        top: calc(-1 * var(--space-2));
        right: calc(-1 * var(--space-2));
        display: grid;
        place-items: center;
        width: 1.75rem;
        height: 1.75rem;
        padding: 0;
        border: 1px solid var(--rule);
        border-radius: var(--radius-pill);
        background: var(--bg-color);
        color: var(--muted);
        cursor: pointer;
        opacity: 0;
        transition:
            opacity var(--dur-fast),
            color var(--dur-fast),
            var(--press-transition);

        &:hover {
            color: var(--text-color);
        }

        @media (hover: none) {
            opacity: 1;
        }

        @media (pointer: coarse) {
            width: 2.25rem;
            height: 2.25rem;
        }
    }
</style>
