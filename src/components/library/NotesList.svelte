<script lang="ts">
    import { getArticlePath } from "$lib/article/articleUtils";
    import { notes, type Annotation } from "$lib/notes.svelte";
    import Icon from "../icons/Icon.svelte";

    // A commonplace book: every highlight and note, gathered under its article (the most recently marked first). Each
    // quote links back to its place in the article.
    let { entries }: { entries: readonly Annotation[] } = $props();

    let groups = $derived.by(() => {
        const byTitle = new Map<string, Annotation[]>();
        for (const entry of entries) {
            const list = byTitle.get(entry.title);
            if (list) list.push(entry);
            else byTitle.set(entry.title, [entry]);
        }
        return [...byTitle].map(([title, list]) => ({ title, list }));
    });

    const quotePath = (entry: Annotation) => `${getArticlePath(entry.title)}?quote=${encodeURIComponent(entry.quote.slice(0, 300))}`;
    const marked = (at: number) => new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
</script>

<div class="book">
    {#each groups as group (group.title)}
        <section>
            <h2><a href={getArticlePath(group.title)}>{group.title}</a></h2>
            <ul>
                {#each group.list as entry (entry.id)}
                    <li>
                        <a class="quote" href={quotePath(entry)} class:highlight={entry.kind === "highlight"}>
                            <span class="text">{entry.quote}</span>
                        </a>
                        {#if entry.note}
                            <p class="note">{entry.note}</p>
                        {/if}
                        <div class="foot">
                            <time datetime={new Date(entry.at).toISOString()}>{entry.kind === "note" ? "Noted" : "Highlighted"} {marked(entry.at)}</time>
                            <button
                                type="button"
                                class="remove"
                                aria-label="Remove this {entry.kind} from {entry.title}"
                                title="Remove"
                                onclick={() => notes.remove(entry.id)}
                            >
                                <Icon name="x" size="0.8em" />
                            </button>
                        </div>
                    </li>
                {/each}
            </ul>
        </section>
    {/each}
</div>

<style>
    section {
        margin-top: var(--space-6);
        animation: enter var(--dur-enter) var(--ease-out) backwards;
    }

    h2 {
        margin: 0 0 var(--space-3);
        padding: 0;
        border: none;
        font-family: var(--display-font);
        font-size: var(--text-lg);
        font-weight: var(--weight-display-strong);

        a {
            color: inherit;
            text-decoration: none;

            &:hover {
                color: var(--link-hover);
            }

        }
    }

    ul {
        display: grid;
        gap: var(--space-4);
        margin: 0;
        padding: 0;
        list-style: none;
    }

    li {
        padding-left: var(--space-4);
        border-left: 1px solid var(--rule);

        &:hover .remove,
        &:focus-within .remove {
            opacity: 1;
        }
    }

    /* the quoted passage, in the article's face; highlights get a marker stroke behind them */
    .quote {
        display: block;
        font-family: var(--body-font, inherit);
        line-height: 1.6;
        color: inherit;
        text-decoration: none;
        text-wrap: pretty;

        &:hover .text {
            text-decoration: underline;
            text-decoration-color: color-mix(in oklch, currentColor 35%, transparent);
            text-underline-offset: 0.22em;
        }

        &.highlight .text {
            padding: 0 0.1em;
            background: linear-gradient(to bottom, transparent 12%, var(--highlighter) 12%, var(--highlighter) 88%, transparent 88%);
            box-decoration-break: clone;
            -webkit-box-decoration-break: clone;
        }
    }

    /* the reader's own words, in the pencil hand: the one place handwriting carries content, so it's never hidden */
    .note {
        margin: var(--space-2) 0 0;
        font-family: var(--hand-font);
        font-size: var(--text-lg);
        line-height: 1.25;
        color: var(--pencil);
    }

    .foot {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        margin-top: var(--space-1);
        font-size: var(--text-xs);
        color: var(--faint);
    }

    .remove {
        display: grid;
        place-items: center;
        width: 1.6rem;
        height: 1.6rem;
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
            var(--press-transition);

        &:hover {
            background: var(--hover-fill);
            color: var(--text-color);
        }

        @media (hover: none) {
            opacity: 1;
        }

        @media (pointer: coarse) {
            width: 2.4rem;
            height: 2.4rem;
        }
    }
</style>
