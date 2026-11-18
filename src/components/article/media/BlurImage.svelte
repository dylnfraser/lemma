<!--
    @component
    Image that fades in over a blurred 20px placeholder. Fills its container; size it from outside.
-->
<script lang="ts">
    import { onMount } from "svelte";
    import type { HTMLImgAttributes } from "svelte/elements";
    import { placeholderSrc } from "$lib/media/wikimedia";

    type Props = Omit<HTMLImgAttributes, "class" | "src" | "alt"> & {
        src: string;
        alt: string;
        fit?: "contain" | "cover";
        /** classes for the <img> (invert-dark, light-backing) */
        imageClass?: string;
        class?: string;
        /** the real <img>, e.g. for the lightbox transition */
        image?: HTMLImageElement;
        onloaded?: () => void;
    };

    let {
        src,
        alt,
        fit = "contain",
        imageClass = "",
        class: className = "",
        image = $bindable(),
        onloaded,
        width,
        height,
        ...rest
    }: Props = $props();

    let tiny = $derived(placeholderSrc(src));
    // set on mount, so the SSR image is never hidden
    let pending = $state(false);
    // remove the placeholder after the fade so it can't show through transparent images
    let settled = $state(false);

    onMount(() => {
        if (!image || image.complete) {
            settled = true;
            return;
        }
        pending = true;
    });

    function arrived() {
        pending = false;
        onloaded?.();
        // transition is 0s under reduced motion
        const fade = Number.parseFloat(getComputedStyle(image!).transitionDuration) * 1000 || 0;
        setTimeout(() => (settled = true), fade + 50);
    }
</script>

<span
    class={["blur-up", "media-smooth", `fit-${fit}`, className]}
    class:pending
    style:aspect-ratio={width && height ? `${width} / ${height}` : undefined}
>
    {#if tiny && !settled}
        <img class="stand-in" src={tiny} alt="" aria-hidden="true" decoding="async" draggable="false" />
    {/if}
    <img
        class={["picture", imageClass]}
        {src}
        {alt}
        {width}
        {height}
        bind:this={image}
        onload={arrived}
        onerror={arrived}
        {...rest}
    />
</span>

<style>
    .blur-up {
        position: relative;
        display: block;
        overflow: hidden;
        width: 100%;
        height: 100%;
        border-radius: inherit;
    }

    .stand-in,
    .picture {
        display: block;
        width: 100%;
        height: 100%;
        border-radius: inherit;
    }

    .fit-contain img {
        object-fit: contain;
    }

    .fit-cover img {
        object-fit: cover;
    }

    /* scaled so the blurred edges don't show */
    .stand-in {
        position: absolute;
        inset: 0;
        filter: blur(var(--space-3));
        scale: 1.1;
    }

    .picture {
        position: relative;
        transition: opacity var(--dur-slow) var(--ease-out);
    }

    .pending .picture {
        opacity: 0;
    }
</style>
