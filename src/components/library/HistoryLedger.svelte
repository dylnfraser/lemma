<script lang="ts">
    import { getArticlePath, LIBRARY_THUMB_WIDTH, resizeWikimediaThumb } from "$lib/article/articleUtils";
    import { FINISHED_PROGRESS, library, type LibraryEntry } from "$lib/library.svelte";
    import { fold } from "$lib/motion";
    import Mark from "../hand/Mark.svelte";
    import Note from "../hand/Note.svelte";
    import Icon from "../icons/Icon.svelte";
    import Label from "../ui/Label.svelte";
    import ListRow from "../ui/ListRow.svelte";
    import { dayGroup, marginTime, type DayGroup } from "./readingProse";

    // The history as a ledger: Today, Yesterday, Last week, then month by month under a pencilled month name, with the
    // time each article was read written in the margin.
    let { entries }: { entries: readonly LibraryEntry[] } = $props();

    type Section = { key: string; label: string; hand: boolean; group: DayGroup; entries: LibraryEntry[] };

    let sections = $derived.by(() => {
        const now = Date.now();
        const thisYear = new Date(now).getFullYear();
        const out: Section[] = [];
        for (const entry of entries) {
            const group = dayGroup(entry.at, now);
            let key: string = group;
            let label: string = group;
            if (group === "Earlier") {
                const date = new Date(entry.at);
                key = `${date.getFullYear()}-${date.getMonth()}`;
                label = date.toLocaleDateString("en-GB", { month: "long", year: date.getFullYear() === thisYear ? undefined : "numeric" });
            }
            const last = out.at(-1);
            if (last?.key === key) last.entries.push(entry);
            else out.push({ key, label, hand: group === "Earlier", group, entries: [entry] });
        }
        return out;
    });
</script>

<div class="ledger">
    {#each sections as section (section.key)}
        <section out:fold>
            {#if section.hand}
                <!-- a month written across the ledger, as if dividing a notebook -->
                <div class="month">
                    <Note text={section.label.toLowerCase()} as="p" />
                    <h2 class="sr-only">{section.label}</h2>
                </div>
            {:else}
                <Label as="h2" class="day">{section.label}</Label>
            {/if}
            <ul>
                {#each section.entries as entry (entry.title)}
                    {@const position = library.position(entry.title)}
                    {@const finished = library.isFinished(entry.title)}
                    <li out:fold>
                        <time class="margin" datetime={new Date(entry.at).toISOString()}>{marginTime(entry.at, section.group)}</time>
                        <ListRow
                            class="row"
                            href={getArticlePath(entry.title)}
                            title={entry.title}
                            description={entry.description}
                            thumbnail={entry.thumbnail ? resizeWikimediaThumb(entry.thumbnail, LIBRARY_THUMB_WIDTH) : ""}
                        >
                            {#snippet titleContent()}
                                {entry.title}{#if finished}<Mark name="tick" class="ledger-tick" label="Finished" draw={false} />{/if}
                            {/snippet}
                            {#if position && !finished && position.progress >= 0.03 && position.progress < FINISHED_PROGRESS}
                                <span class="progress" title="{Math.round(position.progress * 100)}% read">
                                    <span style:--progress={position.progress}></span>
                                </span>
                            {/if}
                        </ListRow>
                        <button
                            type="button"
                            class="remove"
                            aria-label="Remove {entry.title} from history"
                            title="Remove"
                            onclick={() => library.removeFromHistory(entry.title)}
                        >
                            <Icon name="x" size="0.8em" />
                        </button>
                    </li>
                {/each}
            </ul>
        </section>
    {/each}
</div>

<style>
    .ledger {
        --margin: 3.25rem;
    }

    section {
        margin-top: var(--space-5);
        animation: enter var(--dur-enter) var(--ease-out) backwards;
    }

    .ledger :global(.day) {
        display: block;
        padding-left: var(--margin);
        margin-bottom: var(--space-1);
    }

    .month {
        display: flex;
        align-items: center;
        gap: var(--space-3);
        padding-left: var(--space-2);
        margin: var(--space-6) 0 var(--space-2);

        /* the rest of the line, ruled faintly after the month's name */
        &::after {
            content: "";
            flex: 1;
            border-top: 1px dashed color-mix(in oklch, var(--pencil) 50%, transparent);
        }
    }

    ul {
        margin: 0;
        padding: 0;
        list-style: none;
    }

    li {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        border-bottom: 1px solid color-mix(in oklch, var(--rule) 60%, transparent);

        &:hover .remove,
        &:focus-within .remove {
            opacity: 1;
        }
    }

    /* the time, in the ledger's margin, like an entry in a log */
    .margin {
        flex: none;
        width: var(--margin);
        padding-right: var(--space-2);
        box-sizing: border-box;
        font-size: var(--text-xs);
        font-variant-numeric: tabular-nums;
        text-align: right;
        color: var(--faint);
        border-right: 1px solid color-mix(in oklch, var(--danger) 25%, transparent);
        align-self: stretch;
        display: grid;
        align-items: center;
    }

    li :global(.row) {
        flex: 1;
        min-width: 0;
        margin-inline: 0;
    }

    li :global(.ledger-tick) {
        width: 0.95em;
        height: 0.95em;
        margin-left: var(--space-1);
        vertical-align: -0.05em;
    }

    .progress {
        display: block;
        width: 3.5rem;
        height: 3px;
        margin-top: var(--space-1);
        border-radius: var(--radius-pill);
        overflow: hidden;
        background: color-mix(in oklch, var(--secondary) 55%, transparent);

        span {
            display: block;
            height: 100%;
            width: calc(var(--progress) * 100%);
            border-radius: inherit;
            background: var(--muted);
        }
    }

    .remove {
        display: grid;
        place-items: center;
        flex: none;
        width: 1.9rem;
        height: 1.9rem;
        padding: 0;
        border: none;
        border-radius: var(--radius-md);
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
            width: 2.6rem;
            height: 2.6rem;
        }
    }

    @media (max-width: 30rem) {
        .ledger {
            --margin: 2.75rem;
        }
    }
</style>
