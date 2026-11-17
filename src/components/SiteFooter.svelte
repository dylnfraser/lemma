<script lang="ts">
    import { page } from "$app/state";
    // The colophon, at the foot of every page: what it's set in and where the words come from. Quiet on purpose.
</script>

<footer class="site-footer">
    <p>
        Text from Wikipedia,
        <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer license">CC BY-SA</a>.
        {#if page.route.id !== "/about"}
            <span class="sep" aria-hidden="true">·</span>
            <a href="/about">About Lemma</a>
        {/if}
    </p>
</footer>

<style>
    .site-footer {
        padding: var(--space-7) max(var(--space-6), env(safe-area-inset-right)) calc(var(--space-7) + env(safe-area-inset-bottom))
            max(var(--space-6), env(safe-area-inset-left));
        text-align: center;
    }

    p {
        margin: 0;
        font-family: default-serif;
        font-style: italic;
        font-size: var(--text-xs);
        color: var(--muted);
        text-wrap: balance;
    }

    a {
        color: inherit;
        text-decoration: underline;
        text-decoration-color: var(--rule);
        text-underline-offset: 0.2em;
        transition: color var(--dur-fast);

        &:hover {
            color: var(--text-color);
        }
    }

    .sep {
        margin: 0 0.3em;
        color: var(--faint);
    }

    @media print {
        .site-footer {
            display: none;
        }
    }
</style>
