<script lang="ts">
    import { page } from "$app/state";
    import ErrorState from "../components/ErrorState.svelte";
    import Logo from "../components/icons/Logo.svelte";

    let isNotFound = $derived(page.status === 404);
    let heading = $derived(isNotFound ? "This page wandered off" : "Something went sideways");
    let message = $derived(
        isNotFound
            ? "There's nothing at this address. It may have moved, or never existed in the first place."
            : `Something broke on our end${page.error?.message ? ` (${page.error.message})` : ""}. A reload usually sorts it out.`,
    );
</script>

<svelte:head>
    <title>{isNotFound ? "Not found" : page.status} • Lemma</title>
    <meta name="robots" content="noindex" />
</svelte:head>

<main id="main">
    <ErrorState {heading} {message} onRetry={isNotFound ? undefined : () => location.reload()} retryLabel="Reload the page">
        {#snippet art()}
            <!-- the logo tile, knocked askew -->
            <span class="tilted" class:still={!isNotFound}><Logo size={56} /></span>
        {/snippet}
    </ErrorState>
</main>

<style>
    main {
        width: min(var(--measure, 55ch), calc(100% - 2.5rem));
        margin: 0 auto;
        padding-top: max(calc(var(--nav-height) + 2rem), 15vh);
        /* the page is short: hold the colophon down at the foot of the window rather than halfway up it */
        box-sizing: border-box;
        min-height: calc(100dvh - 2 * var(--space-8));
    }

    .tilted {
        display: inline-block;
        rotate: 8deg;

        &.still {
            rotate: 0deg;
        }
    }
</style>
