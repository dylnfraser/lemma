<script lang="ts">
    import { tick } from "svelte";
    import type { ArticleLanguage } from "$lib/api/wikipedia";
    import { isKeyboardClick } from "$lib/focus";
    import { languageTag } from "$lib/languageTags";
    import { escapeCloses } from "$lib/layers";
    import Icon from "../icons/Icon.svelte";
    import SearchIcon from "../icons/SearchIcon.svelte";
    import Popover from "../ui/Popover.svelte";

    // "Read in another language": the same article on other Wikipedias. Lemma reads English Wikipedia, so these open
    // the other edition in a new tab.
    let { languages }: { languages: ArticleLanguage[] } = $props();

    const uid = $props.id();
    let open = $state(false);
    let filter = $state("");
    // the first rows cascade in when the panel opens, and not again as filtering moves rows up
    let cascade = $state(false);
    let root = $state<HTMLElement>();
    let input = $state<HTMLInputElement>();
    let list = $state<HTMLElement>();

    const sorted = $derived(languages.toSorted((a, b) => a.name.localeCompare(b.name)));
    let shown = $derived.by(() => {
        const query = filter.trim().toLocaleLowerCase();
        if (!query) return sorted;
        return sorted.filter((language) =>
            [language.name, language.autonym, language.code].some((value) => value.toLocaleLowerCase().includes(query)),
        );
    });

    // Opening the panel shows its first rows at once and adds the rest a few dozen a frame. Each name is in its own
    // script and marked with its language (for screen readers, and the right glyphs), and styling a few hundred of those
    // in one go stalled Safari for a few hundred milliseconds the first time the panel opened.
    const FIRST_ROWS = 24;
    const ROWS_PER_FRAME = 40;
    let rendered = $state(FIRST_ROWS);
    $effect(() => {
        if (!open) return;
        rendered = FIRST_ROWS;
        let frame = requestAnimationFrame(function more() {
            rendered += ROWS_PER_FRAME;
            if (rendered < languages.length) frame = requestAnimationFrame(more);
        });
        return () => cancelAnimationFrame(frame);
    });

    async function toggle(event: MouseEvent) {
        open = !open;
        filter = "";
        cascade = open;
        if (open && isKeyboardClick(event)) {
            await tick();
            input?.focus();
        }
    }

    function close() {
        open = false;
        root?.querySelector<HTMLButtonElement>(".toggle")?.focus();
    }

    function handleWindowPointerDown(event: PointerEvent) {
        if (open && root && !root.contains(event.target as Node)) open = false;
    }

    $effect(() => {
        if (open) return escapeCloses(close);
    });

    // Up and down move between the filter and the languages, like a menu.
    function handlePanelKeydown(event: KeyboardEvent) {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        const links = [...(list?.querySelectorAll<HTMLAnchorElement>("a") ?? [])];
        const stops: HTMLElement[] = [input!, ...links].filter(Boolean);
        const index = stops.indexOf(document.activeElement as HTMLElement);
        const next = stops[Math.min(Math.max(index + (event.key === "ArrowDown" ? 1 : -1), 0), stops.length - 1)];
        if (!next) return;
        event.preventDefault();
        next.focus();
        next.scrollIntoView({ block: "nearest" });
    }
</script>

<svelte:window onpointerdown={handleWindowPointerDown} />

<span class="languages" bind:this={root}>
    <button
        type="button"
        class="toggle action-pill"
        aria-expanded={open}
        aria-controls="{uid}-panel"
        onmousedown={(event) => event.preventDefault()}
        onclick={toggle}
    >
        <Icon name="globe" size="0.9em" />
        {languages.length} languages
    </button>

    {#if open}
        <!-- svelte-ignore a11y_no_noninteractive_element_interactions (arrow keys move between the field and the links inside) -->
        <Popover class="panel" id="{uid}-panel" label="Read in another language" tabindex={-1} onkeydown={handlePanelKeydown}>
            <label class="field">
                <SearchIcon size={16} />
                <input
                    bind:this={input}
                    bind:value={filter}
                    oninput={() => (cascade = false)}
                    type="search"
                    placeholder="Find a language"
                    aria-label="Find a language"
                    autocomplete="off"
                    spellcheck="false"
                />
                <!-- on phones the sheet covers its pill, so it closes from here -->
                <button type="button" class="close" aria-label="Close" onclick={close}><Icon name="x" size="0.85em" /></button>
            </label>

            <ul bind:this={list}>
                {#each shown.slice(0, rendered) as language, i (language.code)}
                    <li style:--i={Math.min(i, 10)} class:cascade={cascade && i < 12}>
                        <a href={language.url} target="_blank" rel="noopener noreferrer" hreflang={languageTag(language.code)}>
                            <!-- only the language's own name is in it (the English name beside it isn't) -->
                            <span class="autonym" lang={languageTag(language.code)}>{language.autonym}</span>
                            {#if language.name !== language.autonym}<span class="name">{language.name}</span>{/if}
                        </a>
                    </li>
                {:else}
                    <li class="empty">No language matches “{filter}”</li>
                {/each}
            </ul>

            <p class="note"><Icon name="arrow-up-right" size="0.9em" />Opens Wikipedia in that language</p>
        </Popover>
    {/if}
</span>

<style>
    .languages {
        position: relative;
    }

    /* the shell (card, corners, shadow, entrance) is <Popover>'s; here where it sits and its size. It grows out of the
       pill it belongs to, and its rows run to its edges (no padding of its own). */
    .languages :global(.panel) {
        position: absolute;
        z-index: 15;
        top: calc(100% + var(--space-2));
        left: 0;
        display: flex;
        flex-direction: column;
        width: min(19rem, calc(100vw - 2.5rem));
        overflow: hidden;
        padding: 0;
        --pop-origin: 1.5rem 0;
        font-style: normal;
        letter-spacing: normal;

        /* on phones the pill may sit near the right edge: the panel becomes a sheet under the navbar instead (at the
           top, so the on-screen keyboard can't cover its field) */
        @media (max-width: 600px) {
            position: fixed;
            /* above the floating Sections button */
            z-index: 35;
            top: calc(var(--nav-height) + 0.75rem);
            left: max(1.25rem, env(safe-area-inset-left));
            right: max(1.25rem, env(safe-area-inset-right));
            width: auto;
            max-height: min(34rem, calc(100dvh - var(--nav-height) - 6rem));
            --pop-origin: 50% 0;

            ul {
                max-height: none;
                flex: 1;
            }
        }
    }

    .field {
        display: flex;
        align-items: center;
        gap: var(--space-2);
        padding: 0 var(--space-3);
        height: 2.75rem;
        border-bottom: 1px solid var(--rule);
        color: var(--muted);

        /* the filter's focus shows on its row, as the search field's does */
        transition: background-color var(--dur-fast) var(--ease-out);

        &:focus-within {
            background: var(--hover-fill);
        }

        input {
            flex: 1;
            min-width: 0;
            padding: 0;
            border: none;
            outline: none;
            background: none;
            font: inherit;
            font-size: var(--text-sm);
            color: var(--text-color);

            /* iOS zooms into fields smaller than 16px */
            @media (pointer: coarse) {
                font-size: var(--text-fixed);
            }

            &::placeholder {
                color: var(--muted);
            }

            &::-webkit-search-cancel-button {
                display: none;
            }
        }
    }

    .close {
        display: none;
        place-items: center;
        flex: none;
        width: 2rem;
        height: 2rem;
        margin-right: -0.4rem;
        padding: 0;
        border: none;
        border-radius: var(--radius-md);
        background: none;
        color: var(--muted);
        cursor: pointer;

        @media (max-width: 600px) {
            display: grid;
        }
    }

    ul {
        max-height: min(17rem, 50dvh);
        margin: 0;
        padding: var(--space-1);
        overflow-y: auto;
        list-style: none;
        overscroll-behavior: contain;
        scrollbar-width: thin;
    }

    /* only the rows that show without scrolling cascade in: animating all of a long list (300 languages) at once
       stalls the opening, especially in Safari. Only on opening, too: filtering shouldn't replay it on the rows that
       move up into the first twelve. */
    /* rows scrolled out of the list skip rendering (see `rendered` above) */
    li {
        content-visibility: auto;
        contain-intrinsic-size: auto 2.1rem;
    }

    li.cascade {
        animation: enter var(--dur-enter) var(--ease-out) backwards;
        animation-delay: min(var(--i) * var(--stagger) * 0.4 + var(--stagger), var(--stagger-max));
    }

    a {
        display: flex;
        align-items: baseline;
        gap: var(--space-3);
        padding: var(--space-2) var(--space-2);
        border-radius: var(--radius-md);
        font-size: var(--text-sm);
        color: inherit;
        text-decoration: none;
        outline: none;
        transition:
            background-color var(--dur-base) var(--ease-out),
            color var(--dur-base) var(--ease-out);

        &:hover,
        &:focus-visible {
            background: var(--hover-fill);
            color: inherit;

            .name {
                color: var(--text-color);
            }
        }
    }

    .autonym {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-weight: var(--weight-strong);
    }

    .name {
        flex: none;
        font-size: var(--text-xs);
        color: var(--muted);
        transition: color var(--dur-base) var(--ease-out);
    }

    .empty {
        padding: var(--space-4) var(--space-2);
        font-size: var(--text-sm);
        color: var(--muted);
        animation: fade-in var(--dur-enter) var(--ease-out) backwards;
    }

    .note {
        display: flex;
        align-items: center;
        gap: var(--space-1);
        margin: 0;
        padding: var(--space-2) var(--space-3);
        border-top: 1px solid var(--rule);
        font-size: var(--text-xs);
        color: var(--muted);
    }
</style>
