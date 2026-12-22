<!--
    @component
    Page title block: optional eyebrow, title, description, actions. `titleContent` replaces the title text when it
    needs markup; `title` is still used for the accessible name.
-->
<script lang="ts">
    import type { Snippet } from "svelte";
    import Label from "./Label.svelte";

    type Props = {
        title: string;
        titleContent?: Snippet;
        eyebrow?: string;
        description?: string;
        /** Replaces the plain description when it needs markup. */
        descriptionContent?: Snippet;
        actions?: Snippet;
        /** Content after the actions. */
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
        margin: var(--space-6) 0 var(--space-6);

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
