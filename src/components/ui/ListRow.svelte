<!--
    @component
    One row of a list of articles: library, most read, related, read next, search results. Every list gets the same
    thumbnail size (--list-thumb, 3rem square, nearly square corners), a title in the display face, a line of
    description, and whatever metadata on the right (a time, a count, a view figure).

        <ListRow href={getArticlePath(title)} {title} description={entry.description} thumbnail={entry.thumbnail}>
            {#snippet meta()}2h ago{/snippet}
        </ListRow>

    Props:
      - title (string): also the fallback thumbnail's letter. Pass `titleContent` (a snippet) instead to mark it up
        (search matches), keeping `title` for the letter.
      - description?: one line, truncated
      - thumbnail?: an image URL (already sized: ask Wikimedia for ~2× --list-thumb); without one, a paper tile with
        the title's first letter
      - href?: renders the row as a link; otherwise a <div> (put your own button inside via `children`)
      - meta?: snippet, right-aligned, in --faint at --text-xs
      - children?: snippet, extra content under the description (a progress line, a note)
      - rest: passed to the root element (role, aria-*, onclick, data-sveltekit-*)
    Hovering a linked row colours its title (no background fill).
-->
<script lang="ts">
    import type { Snippet } from "svelte";
    import type { HTMLAttributes } from "svelte/elements";

    type Props = Omit<HTMLAttributes<HTMLElement>, "class" | "children" | "title"> & {
        title: string;
        titleContent?: Snippet;
        description?: string | null;
        thumbnail?: string | null;
        href?: string;
        meta?: Snippet;
        children?: Snippet;
        class?: string;
    };

    let { title, titleContent, description, thumbnail, href, meta, children, class: className = "", ...rest }: Props = $props();

    let failed = $state(false);
</script>

<svelte:element this={href ? "a" : "div"} {href} class={["list-row", { linked: !!href }, className]} {...rest}>
    {#if thumbnail && !failed}
        <img class="thumb" src={thumbnail} alt="" loading="lazy" decoding="async" onerror={() => (failed = true)} />
    {:else}
        <span class="thumb placeholder" aria-hidden="true">{title.trim().slice(0, 1)}</span>
    {/if}
    <span class="text">
        <span class="title">{#if titleContent}{@render titleContent()}{:else}{title}{/if}</span>
        {#if description}
            <span class="description">{description}</span>
        {/if}
        {#if children}{@render children()}{/if}
    </span>
    {#if meta}
        <span class="meta">{@render meta()}</span>
    {/if}
</svelte:element>

<style>
    .list-row {
        --list-thumb: 3rem;
        --bleed: var(--space-2);
        display: flex;
        align-items: center;
        gap: var(--space-3);
        margin-inline: calc(-1 * var(--bleed));
        padding: var(--space-2) var(--bleed);
        border-radius: var(--radius-md);
        color: inherit;
        text-decoration: none;
        transition: background-color var(--dur-fast) var(--ease-out);
    }

    /* hovering a row colours its title; no fill behind it */
    .linked:hover {
        color: inherit;

        .title {
            color: var(--link-hover);
        }
    }

    .thumb {
        flex: none;
        box-sizing: border-box;
        width: var(--list-thumb);
        height: var(--list-thumb);
        border-radius: var(--media-radius);
        object-fit: cover;
        background: var(--secondary);
        /* pale pictures don't bleed into the page */
        outline: 1px solid var(--image-edge);
        outline-offset: -1px;
    }

    .placeholder {
        display: grid;
        place-items: center;
        background: color-mix(in oklch, var(--secondary) 45%, var(--bg-color));
        font-family: var(--display-font);
        font-size: var(--text-lg);
        font-weight: var(--weight-display-strong);
        color: var(--muted);
    }

    .text {
        display: grid;
        flex: 1;
        min-width: 0;
        gap: var(--space-1);
        line-height: 1.3;
    }

    .title,
    .description {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .title {
        font-family: var(--display-font);
        font-size: var(--text-base);
        font-weight: var(--weight-display-strong);
        transition: color var(--dur-fast);
    }

    .description {
        font-size: var(--text-sm);
        color: var(--muted);
    }

    .meta {
        flex: none;
        margin-left: auto;
        font-size: var(--text-xs);
        font-variant-numeric: tabular-nums;
        color: var(--faint);
        text-align: right;
    }
</style>
