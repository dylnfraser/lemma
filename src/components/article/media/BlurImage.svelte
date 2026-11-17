<!--
    @component
    A Wikipedia picture that arrives over a blurred stand-in of itself rather than an empty box: a ~20px copy (asked of
    Wikimedia first, a few hundred bytes) is shown blurred and scaled up a little, and the real picture fades in over it
    once it has loaded. The box takes the picture's shape from `width`/`height` before either arrives, so nothing shifts.
    Pictures already loaded (cached, or loaded before the page woke up) just show. Without JS it's a plain image.

    The box fills whatever it's given (size it from outside); `fit` is how the picture sits in it.
-->
<script lang="ts">
    import { onMount } from "svelte";
    import type { HTMLImgAttributes } from "svelte/elements";
    import { placeholderSrc } from "$lib/media/wikimedia";

    type Props = Omit<HTMLImgAttributes, "class" | "src" | "alt"> & {
        src: string;
        alt: string;
        fit?: "contain" | "cover";
        /** Classes for the <img> itself (invert-dark, light-backing). */
        imageClass?: string;
        class?: string;
        /** The real <img>, e.g. for the lightbox to fly out of. */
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
    // waiting for the real picture (decided on mount, so the server-rendered picture is never hidden)
    let pending = $state(false);
    // the crossfade is over: the stand-in goes, so it never shows through a see-through diagram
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
        // after the fade (zero with reduced motion)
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

    /* the only blur in an entrance: the stand-in, softened and scaled past its edges so they don't show */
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
