<!--
    @component
    One picture in the article, as Lemma sets it: arriving over a blurred stand-in (BlurImage), given room by its shape
    (wide pictures reach past the text column, panoramas run the width of the screen; see media.css), opening the
    viewer on click with pencilled corner marks on hover, and captioned as a field note ("– fig. 3 …").

    The article's lead picture is set as a print: a paper border with a soft shadow under it.
    An animated GIF plays as usual, unless the reader prefers reduced motion: then it shows its first frame, with a
    button to play it.
-->
<script lang="ts">
    import { prefersReducedMotion } from "svelte/motion";
    import "$lib/media/media.css";
    import type { ArticleImage } from "$lib/article/types";
    import { isKeyboardClick, preventMouseFocus } from "$lib/focus";
    import { openLightbox } from "$lib/lightbox.svelte";
    import { drawFrame } from "$lib/media/stillFrame";
    import { isAnimatedImage, mediaShape } from "$lib/media/wikimedia";
    import BlurImage from "./BlurImage.svelte";

    interface Props {
        image: ArticleImage;
        /** Sanitized caption HTML (the picture's own, or its block's). */
        caption?: string;
        /** Its figure number in the article, shown as "fig. 3". */
        number?: number;
        /** The article's lead picture: fetched first, and set as a print (unless `print` says otherwise). */
        lead?: boolean;
        /** Set as a print; defaults to `lead`. */
        print?: boolean;
    }

    let { image, caption = "", number, lead = false, print = lead }: Props = $props();

    let picture = $state<HTMLImageElement>();
    let canvas = $state<HTMLCanvasElement>();
    let shape = $derived(mediaShape(image.width, image.height));
    let ratio = $derived(image.width && image.height ? image.width / image.height : undefined);

    // ---------- a GIF under reduced motion: a still frame, played on request ----------

    let animated = $derived(isAnimatedImage(image.src));
    let held = $derived(animated && prefersReducedMotion.current);
    let playing = $state(false);
    let frozen = $state(false);

    /** Draws the picture's current (first) frame onto the canvas laid over it (drawFrame, stillFrame.ts). */
    function freeze() {
        if (!held || playing || !picture || !canvas) return;
        if (drawFrame(picture, canvas)) frozen = true;
    }

    $effect(() => {
        if (held && picture?.complete) freeze();
    });
</script>

<figure class="media-figure" data-shape={shape} class:print>
    <div class="frame" style:--ar={ratio} style:--max-w={image.pixelWidth ? `${image.pixelWidth}px` : undefined}>
        <button
            type="button"
            class={["trigger media-corners media-smooth", print && "media-print"]}
            aria-label={image.alt ? `View full screen: ${image.alt}` : "View image full screen"}
            onmousedown={preventMouseFocus}
            onclick={(event) => openLightbox([image], 0, [picture ?? null], isKeyboardClick(event))}
        >
            <BlurImage
                src={image.src}
                alt={image.alt}
                width={image.width}
                height={image.height}
                imageClass={[image.invertInDarkMode && "invert-dark", image.lightBacking && "light-backing", frozen && "held"]
                    .filter(Boolean)
                    .join(" ")}
                loading={lead ? "eager" : "lazy"}
                fetchpriority={lead ? "high" : "auto"}
                decoding="async"
                bind:image={picture}
                onloaded={freeze}
            />
            {#if held && !playing}
                <canvas class="still" class:frozen bind:this={canvas} aria-hidden="true"></canvas>
            {/if}
        </button>
        {#if held}
            <button
                type="button"
                class="play"
                aria-pressed={playing}
                onclick={() => {
                    playing = !playing;
                    frozen = false;
                }}>{playing ? "Pause" : "Play"}</button
            >
        {/if}
    </div>
    {#if caption}
        <figcaption class="field-note">
            {#if number}<span class="fig-number">fig. {number}</span>{/if}
            <span class="caption-text">{@html caption}</span>
        </figcaption>
    {/if}
</figure>

<style>
    /* (its width and margins are media.css's: they depend on its shape) */
    .media-figure {
        /* the print's paper border (none for other pictures) */
        --edge: 0px;

        &.print {
            --edge: var(--space-3);
        }
    }

    /*
     * The picture takes its final size before it loads (from Wikipedia's width/height), so the page never jumps: as
     * wide as fits, no taller than the height cap, never stretched past the file's own pixels. A print adds its border.
     */
    .frame {
        position: relative;
        width: min(
            100%,
            calc(var(--max-w, 100vw) + 2 * var(--edge)),
            calc(min(28rem, 65dvh) * var(--ar, 1.5) + 2 * var(--edge))
        );
        margin-inline: auto;
    }

    .trigger {
        position: relative;
        display: block;
        box-sizing: border-box;
        width: 100%;
        padding: var(--edge);
        border: none;
        border-radius: var(--media-radius, var(--radius-sm));
        background: none;
        cursor: zoom-in;
        -webkit-tap-highlight-color: transparent;

        :global(.blur-up) {
            outline: 1px solid var(--image-edge);
            outline-offset: -1px;
        }

        &:focus-visible {
            outline-offset: 3px;
        }
    }

    /* the lead picture as a print: the paper, its edge and shadow are media.css's (.media-print); these only win back
       what the plain .trigger rules above would take away */
    .trigger:global(.media-print) {
        padding: var(--edge);
        background: var(--paper);

        :global(.blur-up) {
            border-radius: 0;
            box-shadow: inset 0 0 0 1px oklch(0 0 0 / 8%);
        }
    }

    /* ---------- a GIF held still ---------- */

    .still {
        position: absolute;
        inset: var(--edge);
        width: calc(100% - 2 * var(--edge));
        height: calc(100% - 2 * var(--edge));
        object-fit: contain;
        visibility: hidden;

        &.frozen {
            visibility: visible;
        }
    }

    .trigger :global(img.held) {
        visibility: hidden;
    }

    .play {
        position: absolute;
        left: calc(var(--edge) + var(--space-2));
        bottom: calc(var(--edge) + var(--space-2));
        padding: var(--space-1) var(--space-3);
        border: 1px solid var(--rule);
        border-radius: var(--radius-pill);
        background: color-mix(in oklch, var(--bg-color) 88%, transparent);
        font-size: var(--text-xs);
        font-weight: var(--weight-strong);
        color: var(--text-color);
        cursor: pointer;
    }

    /* ---------- the caption, as a field note ---------- */

    figcaption {
        max-width: 52ch;
        margin: var(--space-3) auto 0;
        text-align: center;
    }
</style>
