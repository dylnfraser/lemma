<script lang="ts">
    import { tick } from "svelte";
    import { MediaQuery } from "svelte/reactivity";
    import { isKeyboardClick } from "$lib/focus";
    import { escapeCloses } from "$lib/layers";
    import { BODY_FONTS, CITATION_STYLES, LINE_WIDTHS, SOUNDS, TEXT_SIZES, THEMES, settings, type Theme } from "$lib/settings.svelte";
    import { slidingTabs } from "$lib/slidingTabs";
    import { playSound } from "$lib/sound";
    import Icon from "./icons/Icon.svelte";
    import Button from "./ui/Button.svelte";
    import Label from "./ui/Label.svelte";
    import Popover from "./ui/Popover.svelte";

    // How articles read: theme, text size, body font, line width, citations, margin notes and sound. A popover from the
    // navbar ("Aa"). On narrow screens it's the navbar's one menu, so it carries the way to the library as well.
    let { open = $bindable(false) }: { open?: boolean } = $props();
    const uid = $props.id();
    /** Matches the navbar's breakpoint, where the library link moves in here. */
    const narrow = new MediaQuery("max-width: 600px");
    let root = $state<HTMLElement>();
    let panel = $state<HTMLElement>();

    const THEME_NAMES = { system: "Auto", light: "Light", sepia: "Sepia", dark: "Dark" } as const;
    const FONT_NAMES = { mixed: "Mixed", serif: "Serif", sans: "Sans" } as const;
    const WIDTH_NAMES = { narrow: "Narrow", normal: "Normal", wide: "Wide" } as const;
    const CITATION_NAMES = { show: "Show", subtle: "Subtle", hidden: "Hidden" } as const;

    // The text size previews on a line of what's being read: the article's first proper sentence, or a stand-in.
    const FALLBACK_SAMPLE = "The octopus has three hearts, blue blood and a brain that wraps around its throat.";
    let sample = $state(FALLBACK_SAMPLE);

    function readSample(): string {
        // the body first (the header's lines are short anyway), then anything in the article
        const paragraphs = [...document.querySelectorAll<HTMLElement>("article .article-body p"), ...document.querySelectorAll<HTMLElement>("article p")];
        for (const paragraph of paragraphs) {
            const text = (paragraph.textContent ?? "").replace(/\[[^\]]*\]/g, "").replace(/\s+/g, " ").trim();
            if (text.length < 60) continue;
            const sentence = text.match(/^.{40,180}?[.!?](?=\s|$)/)?.[0] ?? text.slice(0, 140).replace(/\s\S*$/, "…");
            return sentence;
        }
        return FALLBACK_SAMPLE;
    }

    $effect(() => {
        if (open) sample = readSample();
    });

    /** The circle of the new theme spreads out from the swatch that was chosen (its centre, for keyboard choices). */
    function chooseTheme(theme: Theme, event?: Event) {
        const target = (event?.currentTarget as HTMLElement | null)?.querySelector(".swatch") ?? null;
        const rect = target?.getBoundingClientRect();
        const pointer = event instanceof MouseEvent && event.detail > 0 ? event : null;
        const origin = pointer ? { x: pointer.clientX, y: pointer.clientY } : rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : undefined;
        settings.setTheme(theme, origin);
    }

    function chooseSound(sound: (typeof SOUNDS)[number]) {
        settings.setSound(sound);
        // a sample of how quiet it is
        if (sound === "on") playSound("save");
    }

    async function toggle(event: MouseEvent) {
        open = !open;
        if (open && isKeyboardClick(event)) {
            await tick();
            panel?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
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

    /** Arrow keys move the choice within a radio group (and focus with it), as in a native one. */
    function radioKeys<T>(event: KeyboardEvent, options: readonly T[], current: T, choose: (value: T) => void) {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        const next = options[(options.indexOf(current) + step + options.length) % options.length];
        choose(next);
        const group = (event.currentTarget as HTMLElement).closest('[role="radiogroup"]');
        tick().then(() => group?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus());
    }
</script>

<svelte:window onpointerdown={handleWindowPointerDown} />

<span class="reader-settings" bind:this={root}>
    <button
        type="button"
        class="toggle"
        aria-label={narrow.current ? "Reader settings and library" : "Reader settings"}
        title={narrow.current ? "Reader settings and library" : "Reader settings"}
        aria-expanded={open}
        aria-controls="{uid}-panel"
        onmousedown={(event) => event.preventDefault()}
        onclick={toggle}
    >
        <span class="glyph" aria-hidden="true">Aa</span>
    </button>

    {#if open}
        <Popover class="panel" id="{uid}-panel" label="Reader settings" bind:element={panel}>
            {#if narrow.current}
            <!-- narrow screens: the navbar's library button folds into this menu -->
            <a class="library-row" href="/library" onclick={() => (open = false)}>
                <Icon name="bookmark" size="1.1em" />
                <span>Your library</span>
                <Icon name="arrow-right" size="0.9em" />
            </a>
            {/if}
            <div class="setting">
                <Label id="{uid}-theme">Theme</Label>
                <div class="themes" role="radiogroup" aria-labelledby="{uid}-theme">
                    {#each THEMES as theme}
                        {@const checked = settings.theme === theme}
                        <button
                            type="button"
                            role="radio"
                            class="theme"
                            aria-checked={checked}
                            tabindex={checked ? 0 : -1}
                            onclick={(event) => chooseTheme(theme, event)}
                            onkeydown={(event) => radioKeys(event, THEMES, settings.theme, (next) => chooseTheme(next, event))}
                        >
                            <span class="swatch {theme}" aria-hidden="true">Aa</span>
                            {THEME_NAMES[theme]}
                        </button>
                    {/each}
                </div>
            </div>

            <div class="setting">
                <Label id="{uid}-size">Text size</Label>
                <div class="size" role="group" aria-labelledby="{uid}-size">
                    <button
                        type="button"
                        class="step smaller"
                        aria-label="Smaller text"
                        disabled={settings.textSize === 0}
                        onclick={() => settings.stepTextSize(-1)}>A</button
                    >
                    <span class="dots" role="img" aria-label="{Math.round(TEXT_SIZES[settings.textSize] * 100)}%">
                        {#each TEXT_SIZES as _, i}
                            <span class="dot" class:on={i <= settings.textSize}></span>
                        {/each}
                    </span>
                    <button
                        type="button"
                        class="step larger"
                        aria-label="Larger text"
                        disabled={settings.textSize === TEXT_SIZES.length - 1}
                        onclick={() => settings.stepTextSize(1)}>A</button
                    >
                </div>
                <!-- live: the line is set at the article's own size and font, so each step shows what it does -->
                <p class="sample">{sample}</p>
            </div>

            <div class="setting">
                <Label id="{uid}-font">Font</Label>
                <div class="segments segmented" role="radiogroup" aria-labelledby="{uid}-font" use:slidingTabs={settings.font}>
                    {#each BODY_FONTS as font}
                        {@const checked = settings.font === font}
                        <button
                            type="button"
                            role="radio"
                            class="font-{font}"
                            aria-checked={checked}
                            tabindex={checked ? 0 : -1}
                            onclick={() => settings.setFont(font)}
                            onkeydown={(event) => radioKeys(event, BODY_FONTS, settings.font, settings.setFont)}
                            >{FONT_NAMES[font]}</button
                        >
                    {/each}
                </div>
            </div>

            <div class="setting">
                <Label id="{uid}-width">Line width</Label>
                <div class="segments segmented" role="radiogroup" aria-labelledby="{uid}-width" use:slidingTabs={settings.width}>
                    {#each LINE_WIDTHS as width}
                        {@const checked = settings.width === width}
                        <button
                            type="button"
                            role="radio"
                            aria-checked={checked}
                            tabindex={checked ? 0 : -1}
                            onclick={() => settings.setWidth(width)}
                            onkeydown={(event) => radioKeys(event, LINE_WIDTHS, settings.width, settings.setWidth)}
                            >{WIDTH_NAMES[width]}</button
                        >
                    {/each}
                </div>
            </div>

            <div class="setting">
                <Label id="{uid}-citations">Citations</Label>
                <div class="segments segmented" role="radiogroup" aria-labelledby="{uid}-citations" use:slidingTabs={settings.citations}>
                    {#each CITATION_STYLES as style}
                        {@const checked = settings.citations === style}
                        <button
                            type="button"
                            role="radio"
                            aria-checked={checked}
                            tabindex={checked ? 0 : -1}
                            onclick={() => settings.setCitations(style)}
                            onkeydown={(event) => radioKeys(event, CITATION_STYLES, settings.citations, settings.setCitations)}
                            >{CITATION_NAMES[style]}</button
                        >
                    {/each}
                </div>
            </div>

            <!-- on/off settings: a row each, a switch at its end -->
            <div class="switches">
                <button
                    type="button"
                    role="switch"
                    class="switch-row"
                    aria-checked={settings.notes === "on"}
                    onclick={() => settings.setNotes(settings.notes === "on" ? "off" : "on")}
                >
                    <span class="switch-text">
                        <span class="switch-name">Margin notes</span>
                        <span class="switch-hint">Pencilled marks beside the text</span>
                    </span>
                    <span class="switch" aria-hidden="true"></span>
                </button>
                <button
                    type="button"
                    role="switch"
                    class="switch-row"
                    aria-checked={settings.sound === "on"}
                    onclick={() => chooseSound(settings.sound === "on" ? "off" : "on")}
                >
                    <span class="switch-text">
                        <span class="switch-name">Sound</span>
                        <span class="switch-hint">A soft tick on save and finish</span>
                    </span>
                    <span class="switch" aria-hidden="true"></span>
                </button>
            </div>

            <div class="footer">
                <span class="note">Saved in this browser</span>
                <Button variant="outlined" size="sm" class="reset" disabled={settings.isDefault} onclick={() => settings.reset()}>Reset</Button>
            </div>
        </Popover>
    {/if}
</span>

<style>
    .reader-settings {
        display: contents;
    }

    /* the navbar's icon-button box, like the library link beside it */
    .toggle {
        display: grid;
        place-items: center;
        box-sizing: border-box;
        width: 36px;
        height: 36px;
        padding: 0;
        border: 1px solid transparent;
        border-radius: var(--radius-md);
        background: none;
        color: var(--muted);
        cursor: pointer;
        transition:
            color var(--dur-base) var(--ease-out),
            border-color var(--dur-fast),
            var(--press-transition);

        &:hover,
        &[aria-expanded="true"] {
            color: var(--text-color);
            border-color: var(--secondary);
        }
    }

    /* px, like the navbar's other icons: the bar doesn't grow with the text size */
    .glyph {
        font-family: default-serif;
        font-size: var(--text-fixed);
        font-weight: var(--weight-display);
        line-height: 1;
        letter-spacing: -0.02em;
    }

    /* the shell (card, corners, shadow, entrance) is <Popover>'s; here only where it sits, and its size */
    .reader-settings :global(.panel) {
        position: fixed;
        z-index: 35;
        top: calc(var(--nav-height) + 0.5rem);
        right: max(0.5rem, env(safe-area-inset-right));
        width: min(calc(19rem / var(--text-scale)), calc(100vw - 1rem));
        max-height: calc(100dvh - var(--nav-height) - 1rem);
        overflow-y: auto;
        overscroll-behavior: contain;
        padding: 1.15em 1.15em 0.9em;
        /* grown out of the "Aa" button above its right edge */
        --pop-origin: calc(100% - 1.67em) 0;
        /* the panel itself stays one size while the reader tries text sizes */
        font-size: calc(var(--text-sm) / var(--text-scale));

        @media (max-width: 600px) {
            left: max(0.75rem, env(safe-area-inset-left));
            right: max(0.75rem, env(safe-area-inset-right));
            width: auto;
            --pop-origin: 50% 0;
        }
    }

    .setting + .setting {
        margin-top: 1.2em;
    }

    /* the settings' names: plain words, quietly, a block above each control (the panel is calmer without a stack of
       small-caps headings) */
    .setting > :global(.eyebrow) {
        display: block;
        margin-bottom: 0.5em;
        font-size: var(--em-sm);
        font-weight: var(--weight-medium);
        font-variant-caps: normal;
        letter-spacing: normal;
        color: var(--muted);
    }

    /* ---------- theme: a swatch of each page ---------- */

    .themes {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 0.44em;
    }

    .theme {
        display: grid;
        justify-items: center;
        gap: 0.39em;
        padding: 0;
        border: none;
        background: none;
        font: inherit;
        font-size: var(--em-xs);
        font-weight: var(--weight-medium);
        color: var(--muted);
        cursor: pointer;
        transition: color var(--dur-base) var(--ease-out);

        &:hover,
        &[aria-checked="true"] {
            color: var(--text-color);
        }

        &:focus-visible {
            outline: none;

            .swatch {
                outline: 2px solid var(--accent);
                outline-offset: 2px;
            }
        }
    }

    /* each swatch shows its own page, whatever the current theme; the chosen one is ringed in the text colour */
    .swatch {
        display: grid;
        place-items: center;
        box-sizing: border-box;
        width: 100%;
        height: 2.6em;
        border-radius: var(--radius-md);
        border: 1px solid var(--rule);
        font-family: default-serif;
        font-size: var(--em-lg);
        font-weight: var(--weight-display);
        outline: 1.5px solid transparent;
        outline-offset: 2px;
        transition: outline-color var(--dur-base) var(--ease-out);

        &.light {
            background: var(--light-page);
            color: var(--light-text);
        }

        &.sepia {
            background: var(--sepia-page);
            color: var(--sepia-text);
        }

        &.dark {
            background: var(--dark-page);
            color: var(--dark-text);
        }

        /* "Auto": half light, half dark */
        &.system {
            background: linear-gradient(135deg, var(--light-page) 50%, var(--dark-page) 50%);
            color: color-mix(in oklch, var(--light-text), var(--dark-text));
        }
    }

    /* the chosen page: a fine ring a little way out */
    [aria-checked="true"] > .swatch {
        outline-color: var(--text-color);
    }

    /* ---------- text size: smaller A, the steps, larger A ---------- */

    .size {
        display: flex;
        align-items: center;
        gap: 0.56em;
        padding: 0.22em;
        /* outlined like the segmented controls below */
        border: 1px solid var(--rule);
        border-radius: var(--radius-md);
    }

    .step {
        display: grid;
        place-items: center;
        width: 2.67em;
        height: 2.22em;
        padding: 0;
        border: none;
        border-radius: var(--radius-md);
        background: none;
        font-family: default-serif;
        line-height: 1;
        color: var(--text-color);
        cursor: pointer;
        transition:
            background-color var(--dur-fast) ease,
            opacity var(--dur-fast) ease;

        &.smaller {
            font-size: var(--em-sm);
        }

        &.larger {
            font-size: var(--em-lg);
        }

        &:hover:not(:disabled) {
            background: var(--hover-fill);
        }

        &:disabled {
            opacity: 0.35;
            cursor: default;
        }
    }

    .dots {
        flex: 1;
        display: flex;
        justify-content: center;
        gap: 0.5em;
    }

    .dot {
        width: 0.44em;
        height: 0.44em;
        border-radius: 50%;
        background: color-mix(in oklch, var(--muted) 35%, transparent);
        transition:
            background-color var(--dur-base) var(--ease-out),
            scale var(--dur-base) var(--ease-spring);

        /* the text colour, not the accent: the accent is kept for links and the one primary action */
        &.on {
            background: var(--text-color);
        }
    }

    /* the text-size preview: the article's own face and size (rem, so it follows the steps), three lines at most */
    .sample {
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        overflow: hidden;
        margin: 0.75em 0 0;
        padding-left: 0.75em;
        border-left: 2px solid var(--rule);
        font-family: var(--body-font);
        font-size: var(--text-read);
        line-height: 1.45;
        color: var(--text-color);
        text-wrap: pretty;
        transition: font-size var(--dur-fast) var(--ease-out);
    }

    /* narrow screens: the library, first in the menu */
    .library-row {
        display: flex;
        align-items: center;
        gap: 0.6em;
        margin: -0.25em -0.25em 0.9em;
        padding: 0.6em 0.6em;
        border-radius: var(--radius-md);
        color: var(--text-color);
        text-decoration: none;
        font-weight: var(--weight-strong);
        background: var(--hover-fill);
        transition: var(--press-transition);

        span {
            flex: 1;
        }

        > :global(.icon) {
            color: var(--muted);
        }

    }

    /* ---------- font and width: segmented, with a sliding highlight (as in Cite) ---------- */

    /* a segmented control (app.css), outlined rather than filled, its chosen segment a soft raised fill */
    .segments {
        gap: 0.22em;
        padding: 0.22em;
        border: 1px solid var(--rule);
        /* the same corners as the text-size track above */
        border-radius: var(--radius-md);
        --tab-radius: var(--radius-sm);
        background: none;

        button {
            flex: 1;
            padding: 0.4em 0;
            font-size: var(--em-sm);
            font-weight: var(--weight-medium);
        }

        :global(.tab-indicator) {
            background: var(--hover-fill);
            box-shadow: none;
        }

        /* each choice's name is set in it ("Mixed" in both: a serif capital, sans after) */
        .font-sans,
        .font-mixed {
            font-family: default-sans;
        }

        .font-serif,
        .font-mixed::first-letter {
            font-family: default-serif;
        }

    }

    /* ---------- on/off settings: rows with a switch ---------- */

    .switches {
        display: grid;
        margin-top: 1.1em;
        border-top: 1px solid var(--rule);
    }

    .switch-row {
        display: flex;
        align-items: center;
        gap: 0.8em;
        padding: 0.7em 0;
        border: none;
        border-bottom: 1px solid var(--rule);
        background: none;
        font: inherit;
        color: var(--text-color);
        text-align: left;
        cursor: pointer;
    }

    .switch-text {
        flex: 1;
        display: grid;
        gap: 0.1em;
    }

    .switch-name {
        font-size: var(--em-sm);
        font-weight: var(--weight-medium);
    }

    .switch-hint {
        font-size: var(--em-xs);
        color: var(--muted);
    }

    /* the switch: a small track with a knob that slides across when on */
    .switch {
        flex: none;
        position: relative;
        width: 2.3em;
        height: 1.35em;
        border-radius: var(--radius-pill);
        background: color-mix(in oklch, var(--secondary) 70%, var(--bg-color));
        transition: background-color var(--dur-base) var(--ease-out);

        &::after {
            content: "";
            position: absolute;
            top: 0.15em;
            left: 0.15em;
            width: 1.05em;
            height: 1.05em;
            border-radius: 50%;
            /* off: a mid tone, visible on the track in either theme; on: the card colour on the dark-ink track */
            background: color-mix(in oklch, var(--text-color) 55%, var(--bg-color));
            box-shadow: var(--shadow-1);
            transition:
                translate var(--dur-base) var(--ease-spring),
                background-color var(--dur-base) var(--ease-out);
        }
    }

    [aria-checked="true"] > .switch {
        background: var(--text-color);

        &::after {
            translate: 0.95em 0;
            background: var(--bg-color);
        }
    }

    .switch-row:focus-visible {
        outline: none;

        .switch {
            outline: 2px solid var(--accent);
            outline-offset: 2px;
        }
    }

    .footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.83em;
        margin-top: 0.8em;
    }

    .note {
        font-size: var(--em-xs);
        color: var(--muted);
    }

    /* a small outlined <Button>, kept in the panel's own (fixed) size */
    .footer :global(.reset) {
        height: 2.2em;
        font-size: var(--em-sm);
    }
</style>
