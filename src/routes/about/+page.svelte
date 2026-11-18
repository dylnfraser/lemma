<script lang="ts">
    import ReaderLayout from "../../components/ReaderLayout.svelte";
    import Label from "../../components/ui/Label.svelte";
    import PageHeader from "../../components/ui/PageHeader.svelte";
    import Signature from "./Signature.svelte";
</script>

<svelte:head>
    <title>About • Lemma</title>
</svelte:head>

<ReaderLayout>
    <article class="about">
        <PageHeader title="About Lemma" titleId="title" />

        <p>
            Lemma is a Wikipedia reader. It shows you the article and leaves out most of everything else: no edit links,
            banners or sidebars, just the text, its pictures and its sources, set in type that’s comfortable to read for a
            while.
        </p>
        <p>I’m a little obsessed with that last part.</p>

        <p class="pause" aria-hidden="true">/</p>

        <section aria-labelledby="why">
            <Label as="h2" id="why">Why it exists</Label>
            <p>
                Wikipedia is wonderful, but its pages are busy, and a lot of what’s on them is there for editors rather
                than readers. Lemma is for the reading side: looking something up quickly, or settling in with a long
                article and following wherever the links take you.
            </p>
        </section>

        <p class="pause" aria-hidden="true">/</p>

        <section aria-labelledby="how">
            <Label as="h2" id="how">How it works</Label>
            <p>
                Your browser fetches each article straight from Wikipedia: there’s no Lemma server fetching them for
                you, no account and no tracking. The articles you save, your history and your settings stay in this
                browser.
            </p>
            <p>It’s built with SvelteKit, Svelte 5, Vite, TypeScript, and Bun.</p>
        </section>

        <p class="pause" aria-hidden="true">/</p>

        <footer class="signed">
            <p>
                It’s early. Tell me where it breaks: <a href="https://github.com/dylnfraser/lemma/issues">open an issue</a>, and
                I’ll take a look.
            </p>
            <Signature />
        </footer>
    </article>
</ReaderLayout>

<style>
    .about {
        animation: enter var(--dur-enter) var(--ease-out) backwards;

        /* PageHeader sits a little lower here, with nothing above it */
        :global(.page-header) {
            margin-top: var(--space-6);
        }
    }

    p {
        margin: 0 0 1em;
        text-wrap: pretty;
    }

    section :global(.eyebrow) {
        display: block;
        margin-bottom: var(--space-2);
    }

    /* a pause between parts, as if spoken: a single slash, centred and quiet */
    .pause {
        margin: var(--space-6) 0;
        text-align: center;
        color: var(--faint);
    }


    .signed {
        margin-top: var(--space-2);

        a {
            color: var(--accent);

            &:hover {
                color: var(--link-hover);
            }

        }

        :global(.signature) {
            margin-top: var(--space-5);
        }
    }
</style>
