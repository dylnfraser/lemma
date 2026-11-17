<script lang="ts">
    import { matchParts } from "$lib/search/highlight";
    import Icon from "../icons/Icon.svelte";
    import ListRow from "../ui/ListRow.svelte";

    interface Props {
        id: string;
        title: string;
        /** What's been typed; the letters of the title that match it are drawn in the accent. */
        query?: string;
        desc?: string;
        imgsrc?: string;
        href: string;
        active?: boolean;
        onhover?: () => void;
        onselect?: () => void;
    }

    let { id, title, query = "", desc = "", imgsrc = "", href, active = false, onhover, onselect }: Props = $props();

    let parts = $derived(matchParts(title, query));
</script>

<ListRow
    {id}
    class="res{active ? ' active' : ''}"
    {href}
    {title}
    description={desc}
    thumbnail={imgsrc}
    role="option"
    aria-selected={active}
    tabindex={-1}
    onpointermove={onhover}
    onclick={onselect}
>
    {#snippet titleContent()}{#each parts as part}{#if part.match}<mark>{part.text}</mark>{:else}{part.text}{/if}{/each}{/snippet}
    {#snippet meta()}<kbd class="enter" aria-hidden="true"><Icon name="corner-down-left" size="0.75rem" /></kbd>{/snippet}
</ListRow>

<style>
    /* a dropdown row: smaller than a page list's, but the same row */
    :global(.list-row.res) {
        --list-thumb: 2.25rem;
        --bleed: var(--space-1);
        margin: 0;
        padding-block: var(--space-1);
        cursor: pointer;
        user-select: none;
        transition: background-color var(--dur-instant) ease;
    }

    :global(.list-row.res.active) {
        background: var(--hover-fill);
    }

    :global(.list-row.res .title) {
        font-size: var(--text-sm);
    }

    :global(.list-row.res .description) {
        font-size: var(--text-xs);
    }

    /* the typed letters, as they match, in the accent */
    :global(.list-row.res mark) {
        background: none;
        color: var(--accent);
        transition: color var(--dur-fast);
    }

    /* a keycap (app.css), shown on the active result */
    .enter {
        color: var(--muted);
        opacity: 0;
        transition: opacity var(--dur-fast) ease;
    }

    :global(.list-row.res.active) .enter {
        opacity: 1;
    }

    @media (pointer: coarse) {
        .enter {
            display: none;
        }
    }
</style>
