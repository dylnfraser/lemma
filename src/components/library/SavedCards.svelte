<script lang="ts">
    import { flip } from "svelte/animate";
    import { getArticlePath, LIBRARY_THUMB_WIDTH, resizeWikimediaThumb } from "$lib/article/articleUtils";
    import { library, type LibraryEntry } from "$lib/library.svelte";
    import { DURATION, cubicOut, motion, rise } from "$lib/motion";
    import Mark from "../hand/Mark.svelte";
    import Icon from "../icons/Icon.svelte";

    let { entries }: { entries: readonly LibraryEntry[] } = $props();

    const savedOn = (at: number) => new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
</script>

<ul class="cards">
    {#each entries as entry, i (entry.title)}
        {@const finished = library.isFinished(entry.title)}
        <li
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
                        <img
                            src={resizeWikimediaThumb(entry.thumbnail, LIBRARY_THUMB_WIDTH)}
                            alt=""
                            loading="lazy"
                            decoding="async"
                        />
                    {/if}
                </span>
                {#if entry.description}<span class="description">{entry.description}</span>{/if}
                <span class="foot">
                    <span class="when">Saved {savedOn(entry.at)}</span>
                </span>
            </a>
            <button
                type="button"
                class="remove"
                aria-label="Remove {entry.title} from saved"
                title="Remove"
                onclick={() => library.toggleSaved(entry)}
            >
                <Icon name="x" size="0.8em" />
            </button>
        </li>
    {/each}
</ul>

<style>
    .cards {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(15rem, 100%), 1fr));
        gap: var(--space-3);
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

    .card {
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
        min-height: 8.5rem;
        padding: var(--space-5) var(--space-5) var(--space-4);
        border-radius: var(--radius-lg);
        background: color-mix(in oklch, var(--secondary) 22%, transparent);
        color: inherit;
        text-decoration: none;
        transition:
            background-color var(--dur-base) var(--ease-out),
            scale var(--dur-instant) var(--ease-out);

        &:hover,
        &:focus-visible {
            background: color-mix(in oklch, var(--secondary) 38%, transparent);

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
        align-items: center;
        justify-content: space-between;
        gap: var(--space-2);
        margin-top: auto;
        padding: var(--space-1) var(--space-7) 0 0;
    }

    .when {
        font-size: var(--text-xs);
        color: var(--faint);
    }

    .remove {
        position: absolute;
        bottom: var(--space-3);
        right: var(--space-4);
        display: grid;
        place-items: center;
        width: 1.75rem;
        height: 1.75rem;
        padding: 0;
        border: none;
        border-radius: var(--radius-pill);
        background: none;
        color: var(--muted);
        cursor: pointer;
        opacity: 0;
        transition:
            opacity var(--dur-fast),
            background-color var(--dur-fast),
            color var(--dur-fast),
            var(--press-transition);

        &:hover {
            background: var(--hover-fill);
            color: var(--text-color);
        }

        @media (hover: none) {
            opacity: 1;
        }

        @media (pointer: coarse) {
            bottom: var(--space-2);
            right: var(--space-3);
            width: 2.25rem;
            height: 2.25rem;
        }
    }
</style>
