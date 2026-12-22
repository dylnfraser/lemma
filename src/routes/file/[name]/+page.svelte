<script lang="ts">
    import { fetchFile, type FileDetails } from "$lib/api/pages";
    import { WikipediaError } from "$lib/api/wikipedia";
    import { getArticlePath } from "$lib/article/articleUtils";
    import ErrorState from "../../../components/ErrorState.svelte";
    import ReaderLayout from "../../../components/ReaderLayout.svelte";
    import Icon from "../../../components/icons/Icon.svelte";
    import BlurImage from "../../../components/article/media/BlurImage.svelte";
    import "$lib/media/media.css";

    let { data } = $props();

    let status = $state<"loading" | "ready" | "error">("loading");
    let error = $state<unknown>(null);
    let file = $state.raw<FileDetails | null>(null);
    let attempt = $state(0);

    $effect(() => {
        const name = data.name;
        void attempt;
        const controller = new AbortController();
        status = "loading";
        fetchFile(name, { signal: controller.signal }).then(
            (details) => {
                file = details;
                status = "ready";
            },
            (reason) => {
                if (controller.signal.aborted) return;
                error = reason;
                status = "error";
            },
        );
        return () => controller.abort();
    });

    let title = $derived(data.name.replace(/\.[a-z0-9]+$/i, ""));
    let isImage = $derived(file ? /^image\//.test(file.mime) : true);
    // blurred 20px placeholder while the details load (Special:FilePath redirects to the thumbnail)
    let standIn = $derived(
        `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(data.name)}?width=20`,
    );
    let standInFailed = $state(false);
</script>

<svelte:head>
    <title>{title} — File • Lemma</title>
</svelte:head>

<ReaderLayout>
    <header class="page-header">
        <p class="kicker"><Icon name="image" size="1.05em" /> File</p>
        <h1>{title}</h1>
    </header>

    {#if status === "error"}
        <div class="error">
            {#if error instanceof WikipediaError && error.kind === "not_found"}
                <ErrorState
                    heading="No such file"
                    message={`Wikipedia and Wikimedia Commons don't have a file called “${data.name}”.`}
                />
            {:else}
                <ErrorState
                    heading="Something went sideways"
                    message={`We couldn't load “${data.name}” from Wikipedia. It's probably a blip, and trying again usually sorts it out.`}
                    retryLabel="Give it another go"
                    onRetry={() => attempt++}
                />
            {/if}
        </div>
    {:else if status === "loading" || !file}
        <div class="picture skeleton media-smooth" role="status" aria-label="Loading the file">
            {#if !standInFailed}
                <img class="stand-in" src={standIn} alt="" aria-hidden="true" onerror={() => (standInFailed = true)} />
            {/if}
        </div>
    {:else}
        <figure
            class="picture media-smooth"
            class:image={isImage}
            style:--ar={file.width && file.height ? file.width / file.height : undefined}
        >
            {#if isImage}
                <a
                    href={file.originalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Open the original file"
                >
                    <BlurImage
                        src={file.src}
                        alt={title}
                        width={file.width}
                        height={file.height}
                        imageClass="file-picture"
                    />
                </a>
            {:else}
                <a class="download with-icon" href={file.originalUrl} target="_blank" rel="noopener noreferrer">
                    Open the file ({file.mime || "unknown type"})<Icon name="arrow-up-right" size="0.85em" />
                </a>
            {/if}
        </figure>

        {#if file.description}
            <div class="description">{@html file.description}</div>
        {/if}

        <dl class="facts">
            {#if file.author}
                <div>
                    <dt>Author</dt>
                    <dd>{@html file.author}</dd>
                </div>
            {/if}
            {#if file.date}
                <div>
                    <dt>Date</dt>
                    <dd>{file.date}</dd>
                </div>
            {/if}
            {#if file.license}
                <div>
                    <dt>Licence</dt>
                    <dd>
                        {#if file.licenseUrl}
                            <a href={file.licenseUrl} target="_blank" rel="license noopener noreferrer">
                                {file.license}
                            </a>
                        {:else}{file.license}{/if}
                    </dd>
                </div>
            {/if}
            {#if file.credit}
                <div>
                    <dt>Source</dt>
                    <dd class="credit">{@html file.credit}</dd>
                </div>
            {/if}
        </dl>

        <p class="links">
            <a class="with-icon" href={file.originalUrl} target="_blank" rel="noopener noreferrer">
                Original file<Icon name="arrow-up-right" size="0.85em" />
            </a>
            <a class="with-icon" href={file.sourcePage} target="_blank" rel="noopener noreferrer">
                {file.sourcePage.includes("commons.wikimedia.org") ? "Wikimedia Commons" : "Wikipedia"}<Icon
                    name="arrow-up-right"
                    size="0.85em"
                />
            </a>
        </p>

        {#if file.usedIn.length > 0}
            <h2>Used in</h2>
            <ul class="used-in">
                {#each file.usedIn as article}
                    <li><a class="chip" href={getArticlePath(article)}>{article}</a></li>
                {/each}
            </ul>
        {/if}
    {/if}
</ReaderLayout>

<style>
    .page-header {
        margin: var(--space-6) 0 var(--space-6);
    }

    .kicker {
        display: flex;
        align-items: center;
        gap: var(--space-1);
        margin: 0 0 var(--space-2);
        font-size: var(--text-sm);
        font-weight: var(--weight-medium);
        font-variant-caps: all-small-caps;
        letter-spacing: 0.06em;
        color: var(--muted);
    }

    h1 {
        margin: 0;
        font-size: var(--text-display);
        font-weight: var(--weight-strong);
        line-height: 1.15;
        overflow-wrap: anywhere;
        text-wrap: balance;
    }

    .picture {
        display: grid;
        place-items: center;
        margin: 0 0 var(--space-6);
        aspect-ratio: var(--ar, 1.5);
        max-height: 75vh;
        border-radius: var(--media-radius);
        overflow: hidden;
        background: color-mix(in oklch, var(--secondary) 35%, var(--bg-color));

        &.image {
            background: none;
        }

        a {
            display: contents;
            cursor: zoom-in;
        }

        .download {
            font-weight: var(--weight-strong);
        }

        /* scaled so the blurred edges don't show */
        .stand-in {
            width: 100%;
            height: 100%;
            object-fit: cover;
            filter: blur(var(--space-3));
            scale: 1.1;
        }
    }

    .description {
        font-size: var(--text-base);
        line-height: var(--leading);
        text-wrap: pretty;

        :global(p) {
            margin: 0 0 0.8em;
        }
    }

    .facts {
        display: grid;
        gap: 0;
        margin: var(--space-5) 0;
        border-top: 1px solid var(--rule);

        div {
            display: grid;
            grid-template-columns: minmax(5.5rem, 7rem) minmax(0, 1fr);
            gap: var(--space-4);
            padding: var(--space-2) 0;
            border-bottom: 1px solid var(--rule);
            font-size: var(--text-sm);
            line-height: 1.5;
        }

        dt {
            font-weight: var(--weight-strong);
            color: var(--muted);
        }

        dd {
            margin: 0;
            min-width: 0;
            overflow-wrap: anywhere;
        }
    }

    .links {
        display: flex;
        gap: var(--space-5);
        font-size: var(--text-sm);

        a {
            color: var(--muted);
            text-decoration: none;

            &:hover {
                color: var(--link-hover);
            }
        }
    }

    h2 {
        margin: var(--space-7) 0 var(--space-3);
        padding: 0;
        border: none;
        font-family: default-sans;
        font-size: var(--text-sm);
        font-weight: var(--weight-medium);
        font-variant-caps: all-small-caps;
        letter-spacing: 0.06em;
        color: var(--muted);
    }

    .used-in {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-2);
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .error {
        padding-top: 8vh;
    }
</style>
