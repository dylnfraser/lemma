<!--
    @component
    The one button. Three variants and two sizes, so Save, Cite, Clear history, Random article and the search submit
    stop styling themselves:
      - quiet: text only (a quiet action line, "Save · Cite"); muted, darkening on hover
      - outlined: a hairline pill on the card colour, for secondary actions
      - filled: the accent, for the one primary action on a screen (accent is for links and that action only)
    Sizes: sm (inline with text, 2rem tall) and md (2.5rem). Controls are pills; content is square-ish (see the radius
    tokens in app.css).

    Renders an <a> when `href` is given, else a <button type="button">; every other attribute (onclick, aria-*,
    disabled, title, data-*) is passed through. Put an <Icon> in the children for an icon; the gap is set.

        <Button variant="quiet" size="sm" onclick={save}><Icon name="bookmark" /> Save</Button>
        <Button href="/library" variant="outlined">Library</Button>

    Presses like every button (app.css): it sinks and springs back.
-->
<script lang="ts">
    import type { Snippet } from "svelte";
    import type { HTMLAnchorAttributes, HTMLButtonAttributes } from "svelte/elements";

    type Common = {
        variant?: "quiet" | "outlined" | "filled";
        size?: "sm" | "md";
        class?: string;
        children: Snippet;
    };

    type Props = Common & ((Omit<HTMLButtonAttributes, "class" | "children"> & { href?: undefined }) | (Omit<HTMLAnchorAttributes, "class" | "children"> & { href: string }));

    let { variant = "outlined", size = "md", class: className = "", href, children, ...rest }: Props = $props();
</script>

{#if href !== undefined}
    <a {href} class={["button", variant, size, className]} {...rest as Omit<HTMLAnchorAttributes, "class" | "children">}>{@render children()}</a>
{:else}
    <button type="button" class={["button", variant, size, className]} {...rest as Omit<HTMLButtonAttributes, "class" | "children">}>{@render children()}</button>
{/if}

<style>
    .button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: var(--space-2);
        box-sizing: border-box;
        margin: 0;
        border: 1px solid transparent;
        border-radius: var(--radius-pill);
        background: none;
        font: inherit;
        font-weight: var(--weight-strong);
        line-height: 1;
        white-space: nowrap;
        color: inherit;
        text-decoration: none;
        cursor: pointer;
        transition:
            color var(--dur-fast),
            border-color var(--dur-fast),
            background-color var(--dur-fast),
            var(--press-transition);

        &:disabled,
        &[aria-disabled="true"] {
            color: var(--faint);
            cursor: default;
        }
    }

    .sm {
        height: 2rem;
        padding: 0 var(--space-3);
        font-size: var(--text-sm);

        /* a fingertip needs more than 2rem */
        @media (pointer: coarse) {
            height: 2.25rem;
        }
    }

    .md {
        height: 2.5rem;
        padding: 0 var(--space-5);
        font-size: var(--text-sm);
    }

    /* text-like: no box at rest, so the padding only widens the target */
    .quiet {
        padding-inline: var(--space-1);
        border-radius: var(--radius-md);
        font-weight: var(--weight-regular);
        color: var(--muted);

        &:hover:not(:disabled, [aria-disabled="true"]),
        &[aria-expanded="true"],
        &[aria-pressed="true"] {
            color: var(--text-color);
        }
    }

    .outlined {
        border-color: var(--rule);
        background: var(--bg-color);
        color: var(--text-color);

        &:hover:not(:disabled, [aria-disabled="true"]),
        &[aria-expanded="true"] {
            border-color: var(--secondary);
        }
    }

    .filled {
        background: var(--accent);
        color: var(--page-bg);

        &:hover:not(:disabled, [aria-disabled="true"]) {
            background: var(--link-hover);
            color: var(--page-bg);
        }

        &:disabled,
        &[aria-disabled="true"] {
            background: var(--secondary);
        }
    }
</style>
