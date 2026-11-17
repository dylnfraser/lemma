<!--
    @component
    The top of every page, in the same order with the same spacing on every route (article, library, category,
    search, About, errors): an optional eyebrow, the title, a one-line description, then actions.

        <PageHeader title="Library" description="What you've read and kept, on this device only.">
            {#snippet actions()}<Button variant="quiet">Clear history</Button>{/snippet}
        </PageHeader>

    `titleContent` replaces the plain title text when the title needs markup (a pencil strike, a play button); `title`
    is still required for the accessible name. Everything aligns to the left edge of the text column (`--measure`).
-->
<script lang="ts">
    import type { Snippet } from "svelte";
    import Label from "./Label.svelte";

    type Props = {
        title: string;
        titleContent?: Snippet;
        eyebrow?: string;
        description?: string;
        /** Markup in place of the plain description (a standfirst with links, say). */
        descriptionContent?: Snippet;
        actions?: Snippet;
        /** Extra content after the actions (notes, a date line). */
        children?: Snippet;
        titleId?: string;
        class?: string;
    };

    let {
        title,
        titleContent,
        eyebrow,
        description,
        descriptionContent,
        actions,
        children,
        titleId,
        class: className = "",
    }: Props = $props();
</script>

<header class={["page-header", className]}>
    {#if eyebrow}
        <Label as="p">{eyebrow}</Label>
    {/if}
    <h1 id={titleId} aria-label={titleContent ? title : undefined}>
        {#if titleContent}{@render titleContent()}{:else}{title}{/if}
    </h1>
    {#if descriptionContent}
        <div class="description">{@render descriptionContent()}</div>
    {:else if description}
        <p class="description">{description}</p>
    {/if}
    {#if actions}
        <div class="actions">{@render actions()}</div>
    {/if}
    {@render children?.()}
</header>

<style>
    .page-header {
        max-width: var(--measure);
        margin-bottom: var(--line);

        h1 {
            margin: 0;
            font-size: var(--text-display);
            text-wrap: balance;
        }
    }

    .description {
        margin: var(--space-2) 0 0;
        color: var(--muted);
        font-size: var(--text-lg);
        text-wrap: balance;
    }

    .actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-3);
        margin-top: var(--space-4);
    }
</style>
