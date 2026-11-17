<script lang="ts">
    import { onMount } from "svelte";
    import { fetchFeaturedFeed, type FeaturedFeed } from "$lib/api/feed";
    import { newsStoryHtml } from "$lib/api/newsStory";
    import { getArticlePath, getFilePath, resizeWikimediaThumb } from "$lib/article/articleUtils";

    // Today's Wikipedia, set as a newspaper's front page under the nameplate:
    //
    //   the lead story (today's featured article)   | In the news
    //   picture of the day                          | On this day
    //   most read, in three columns across the foot
    //
    // Hairline rules between columns and rows, section heads under a heavier rule, text in the reading face, set
    // justified. No cards and no shadows: the type and the rules do the work. Fetched in the browser after the
    // (prerendered) page loads; if it fails, nothing appears.
    const NEWS = 4;
    const MOST_READ = 9;
    const ON_THIS_DAY = 4;
    const LEAD_WIDTH = 960;
    const PICTURE_WIDTH = 960;

    // the home page passes today's feed on to its tagline and search
    let { onload }: { onload?: (feed: FeaturedFeed) => void } = $props();

    let feed = $state.raw<FeaturedFeed | null>(null);
    let status = $state<"loading" | "ready" | "failed">("loading");
    let news = $state<string[]>([]);
    let mostRead = $derived(feed?.mostRead.slice(0, MOST_READ) ?? []);
    let onThisDay = $derived(feed?.onThisDay.filter((event) => event.year !== null).slice(0, ON_THIS_DAY) ?? []);

    // the featured picture at a size worth looking at (Wikimedia won't scale a picture past its original)
    let leadImage = $derived.by(() => {
        const page = feed?.featured;
        if (!page?.thumbnail) return null;
        const { image, thumbnail } = page;
        if (image && image.width <= LEAD_WIDTH) return image;
        return {
            src: resizeWikimediaThumb(thumbnail.src, LEAD_WIDTH),
            width: image?.width ?? thumbnail.width,
            height: image?.height ?? thumbnail.height,
        };
    });
    let pictureSrc = $state("");

    const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

    onMount(() => {
        const controller = new AbortController();
        fetchFeaturedFeed(new Date(), { signal: controller.signal })
            .then((result) => {
                feed = result;
                news = result.news.slice(0, NEWS).map((item) => newsStoryHtml(item.storyHtml)).filter(Boolean);
                pictureSrc = result.picture ? resizeWikimediaThumb(result.picture.src, PICTURE_WIDTH) : "";
                onload?.(result);
                status = "ready";
            })
            .catch(() => {
                if (!controller.signal.aborted) status = "failed";
            });
        return () => controller.abort();
    });
</script>

{#if status === "loading"}
    <div class="front loading" role="status" aria-label="Loading today's front page">
        <div class="lead" aria-hidden="true">
            <span class="skeleton bar" style:--width="25%"></span>
            <span class="skeleton bar headline" style:--width="70%"></span>
            <span class="skeleton image"></span>
        </div>
        <div class="rail" aria-hidden="true">
            <span class="skeleton bar" style:--width="40%"></span>
            {#each [95, 88, 92, 60, 90, 75] as width}
                <span class="skeleton bar" style:--width="{width}%"></span>
            {/each}
        </div>
    </div>
{:else if status === "ready" && feed && (feed.featured || feed.picture || mostRead.length > 0)}
    <div class="front">
        {#if feed.featured}
            {@const page = feed.featured}
            <article class="lead" aria-labelledby="lead-heading">
                <p class="kicker">Today's featured article</p>
                <h2 id="lead-heading" class="headline"><a href={getArticlePath(page.title)}>{page.title}</a></h2>
                {#if page.description}
                    <p class="deck">{page.description}</p>
                {/if}
                {#if leadImage}
                    <a class="lead-image" href={getArticlePath(page.title)} tabindex="-1" aria-hidden="true">
                        <img src={leadImage.src} alt="" width={leadImage.width} height={leadImage.height} decoding="async" />
                    </a>
                {/if}
                {#if page.extract}
                    <div class="story">
                        <p>{page.extract}</p>
                    </div>
                {/if}
                <a class="jump" href={getArticlePath(page.title)}>Read the article <span aria-hidden="true">→</span></a>
            </article>
        {/if}

        {#if news.length > 0 || onThisDay.length > 0}
            <div class="rail">
            {#if news.length > 0}
                <section class="news" aria-labelledby="news-heading">
                    <h2 id="news-heading" class="section-head">In the news</h2>
                    <ul>
                        {#each news as story}
                            <!-- sanitized and link-rewritten in newsStoryHtml -->
                            <li>{@html story}</li>
                        {/each}
                    </ul>
                </section>
            {/if}

            {#if onThisDay.length > 0}
                <section class="on-this-day" aria-labelledby="onthisday-heading">
                    <h2 id="onthisday-heading" class="section-head">On this day</h2>
                    <ol>
                        {#each onThisDay as event}
                            {@const target = event.pages[0]}
                            <li>
                                <span class="year">{event.year}</span>
                                {#if target}
                                    <a href={getArticlePath(target.title)}>{event.text}</a>
                                {:else}
                                    {event.text}
                                {/if}
                            </li>
                        {/each}
                    </ol>
                </section>
            {/if}

            </div>
        {/if}

        {#if feed.picture}
            {@const picture = feed.picture}
            <figure class="picture">
                <h2 class="section-head">Picture of the day</h2>
                <a
                    class="picture-frame"
                    href={getFilePath(picture.file)}
                    style:--ratio={picture.width / picture.height}
                    aria-label="Picture of the day: {picture.description || picture.file}"
                >
                    <img
                        src={pictureSrc || picture.src}
                        alt=""
                        width={picture.width}
                        height={picture.height}
                        loading="lazy"
                        decoding="async"
                        onerror={() => (pictureSrc = picture.src)}
                    />
                </a>
                <figcaption>
                    {#if picture.description}<span class="caption">{picture.description}</span>{/if}
                    {#if picture.artist}<span class="credit">{picture.artist}{picture.license ? `, ${picture.license}` : ""}</span>{/if}
                </figcaption>
            </figure>
        {/if}

        {#if mostRead.length > 0}
            <section class="most-read" aria-labelledby="mostread-heading">
                <h2 id="mostread-heading" class="section-head">Most read yesterday</h2>
                <ol>
                    {#each mostRead as page, i}
                        <li>
                            <span class="rank" aria-hidden="true">{i + 1}</span>
                            <a href={getArticlePath(page.title)}>
                                <span class="title">{page.title}</span>
                                {#if page.description}<span class="description">{page.description}</span>{/if}
                            </a>
                            <span class="views">{compact.format(page.views)}<span class="sr-only"> views</span></span>
                        </li>
                    {/each}
                </ol>
            </section>
        {/if}
    </div>
{/if}

<style>
    /*
     * Two columns, two to one, with a hairline between them and between each band. The left column is the paper's
     * main story and picture; the right is the narrow column of briefs. Most read runs across the foot.
     */
    .front {
        --gutter: var(--space-6);
        display: grid;
        grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
        text-align: left;
        /* the page settles in slowly under the search: a long, soft fade and the smallest rise */
        animation: enter var(--home-dur, var(--dur-enter)) var(--home-ease, var(--ease-out)) 200ms backwards;

        @media (max-width: 820px) {
            grid-template-columns: minmax(0, 1fr);
        }
    }

    /* the left column's pieces and the right column's, either side of the column rule */
    .lead,
    .picture {
        padding-right: var(--gutter);
    }

    .rail {
        padding-left: var(--gutter);
        border-left: 1px solid var(--rule);
    }

    /* later sections start a little way down; their heads' rules mark the break */
    .picture,
    .on-this-day,
    .most-read {
        margin-top: var(--space-7);
    }

    /* the foot runs across both columns */
    .most-read {
        grid-column: 1 / -1;
    }

    /* the first section in the right-hand column starts level with the lead, whichever it is */
    .rail > :first-child {
        margin-top: 0;
    }

    /* the right-hand column runs down beside both the lead and the picture */
    .rail {
        grid-row: 1 / span 2;
        grid-column: 2;
    }

    .picture {
        grid-column: 1;
    }

    @media (max-width: 820px) {
        .lead,
        .picture {
            padding-right: 0;
        }

        .rail {
            grid-row: auto;
            grid-column: auto;
            margin-top: var(--space-7);
            padding-left: 0;
            border-left: none;
        }

        .picture {
            grid-column: auto;
        }
    }

    /* a section's name in small capitals under a heavier rule, as a newspaper heads its columns */
    .section-head {
        margin: 0 0 var(--space-4);
        padding-top: var(--space-2);
        border-top: 2px solid var(--text-color);
        font-family: default-sans;
        font-size: var(--text-sm);
        font-weight: var(--weight-strong);
        font-variant-caps: all-small-caps;
        letter-spacing: 0.06em;
        line-height: 1.2;
        color: var(--text-color);
    }

    /* ---------- the lead story ---------- */

    .kicker {
        margin: 0 0 var(--space-2);
        font-size: var(--text-sm);
        font-weight: var(--weight-strong);
        font-variant-caps: all-small-caps;
        letter-spacing: 0.06em;
        color: var(--muted);
    }

    .headline {
        margin: 0;
        font-family: var(--display-font);
        font-size: var(--text-headline);
        font-weight: var(--weight-display);
        line-height: 1.05;
        letter-spacing: -0.01em;
        text-wrap: balance;

        a {
            text-decoration: none;

            &:hover {
                text-decoration: underline;
                text-decoration-thickness: 1px;
                text-underline-offset: 0.12em;
                text-decoration-color: var(--rule);
            }
        }
    }

    /* the standfirst: one line of italic under the headline */
    .deck {
        margin: var(--space-2) 0 0;
        font-family: var(--display-font);
        font-size: var(--text-lg);
        font-style: italic;
        line-height: 1.4;
        color: var(--muted);
        text-wrap: balance;
    }

    .lead-image {
        display: block;
        margin-top: var(--space-5);
        overflow: hidden;
        aspect-ratio: 16 / 9;
        border-radius: var(--media-radius);
        background: var(--secondary);
        outline: 1px solid var(--image-edge);
        outline-offset: -1px;

        img {
            display: block;
            width: 100%;
            height: 100%;
            object-fit: cover;
            object-position: 50% 30%;
        }
    }

    /* the story itself: the reading face, justified in two columns with a rule between, opening on a drop cap */
    .story {
        margin-top: var(--space-5);
        columns: 2;
        column-gap: var(--space-6);
        column-rule: 1px solid var(--rule);

        @media (max-width: 560px) {
            columns: 1;
        }

        p {
            margin: 0;
            font-family: var(--body-font);
            font-size: var(--text-base);
            line-height: 1.6;
            text-align: justify;
            hyphens: auto;
            text-wrap: pretty;

            /* a phone's measure is too short to justify without rivers */
            @media (max-width: 560px) {
                text-align: left;
            }

            &::first-letter {
                float: left;
                margin: 0.06em 0.08em 0 0;
                font-family: var(--display-font);
                font-size: var(--drop-cap-size);
                font-weight: var(--weight-display);
                line-height: 0.8;
            }
        }
    }

    .jump {
        display: inline-block;
        margin-top: var(--space-4);
        font-size: var(--text-sm);
        font-weight: var(--weight-strong);
        color: var(--text-color);
        text-decoration: none;

        &:hover {
            color: var(--link-hover);
        }

    }

    /* ---------- the briefs: in the news, on this day ---------- */

    .rail ul,
    .rail ol,
    .most-read ol {
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .rail li {
        padding-block: var(--space-3);
        font-family: var(--body-font);
        font-size: var(--text-sm);
        line-height: 1.55;
        text-wrap: pretty;
        hyphens: auto;

        &:first-child {
            padding-top: 0;
        }

        & + li {
            border-top: 1px solid var(--rule);
        }

        :global(a) {
            text-decoration-color: var(--rule);
            text-underline-offset: 0.15em;
        }

        :global(b) {
            font-weight: var(--weight-display-strong);
        }
    }

    /* the first story leads the column, a size up */
    .news li:first-child {
        font-size: var(--text-base);
    }

    .on-this-day a {
        text-decoration: none;
    }

    .year {
        display: block;
        font-family: var(--display-font);
        font-weight: var(--weight-display-strong);
        font-variant-numeric: lining-nums;
        color: var(--text-color);
    }

    /* ---------- picture of the day ---------- */

    .picture {
        display: grid;
        align-content: start;
        gap: var(--space-3);
        margin-inline: 0;
        margin-bottom: 0;

        .section-head {
            margin-bottom: var(--space-1);
        }
    }

    .picture-frame {
        display: block;
        /* as wide as the column, unless a tall picture would run off the screen */
        width: min(100%, calc(60vh * var(--ratio)));
        overflow: hidden;
        border-radius: var(--media-radius);
        outline: 1px solid var(--image-edge);
        outline-offset: -1px;

        img {
            display: block;
            width: 100%;
            height: auto;
            background: var(--secondary);
        }
    }

    figcaption {
        display: grid;
        gap: var(--space-1);
        font-size: var(--text-sm);
        line-height: 1.5;

        .caption {
            font-family: var(--body-font);
            font-style: italic;
            color: var(--muted);
            text-wrap: pretty;
        }

        .credit {
            font-size: var(--text-xs);
            color: var(--faint);
        }
    }

    /* ---------- most read, across the foot in three columns ---------- */

    .most-read ol {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        column-gap: var(--gutter);

        @media (max-width: 820px) {
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }

        @media (max-width: 520px) {
            grid-template-columns: minmax(0, 1fr);
        }
    }

    .most-read li {
        display: grid;
        grid-template-columns: 2rem minmax(0, 1fr) auto;
        align-items: baseline;
        gap: var(--space-2);
        padding-block: var(--space-3);
        border-bottom: 1px solid var(--rule);

        a {
            display: grid;
            min-width: 0;
            text-decoration: none;

            &:hover .title {
                text-decoration: underline;
                text-decoration-color: var(--rule);
            }
        }
    }

    .rank {
        font-family: var(--display-font);
        font-size: var(--text-xl);
        font-weight: var(--weight-display);
        line-height: 1;
        color: var(--faint);
    }

    .title {
        font-family: var(--display-font);
        font-size: var(--text-base);
        font-weight: var(--weight-display-strong);
        line-height: 1.3;
        text-wrap: balance;
    }

    .description {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: var(--text-xs);
        color: var(--muted);
    }

    .views {
        font-size: var(--text-xs);
        font-variant-numeric: tabular-nums;
        color: var(--faint);
    }

    /* ---------- loading ---------- */

    .loading .lead,
    .loading .rail {
        display: grid;
        align-content: start;
        gap: var(--space-2);
    }

    .skeleton {
        display: block;
        border-radius: var(--radius-pill);
        background: linear-gradient(
            90deg,
            color-mix(in oklch, var(--secondary) 65%, transparent) 25%,
            color-mix(in oklch, var(--secondary) 35%, var(--page-bg)) 50%,
            color-mix(in oklch, var(--secondary) 65%, transparent) 75%
        );
        background-size: 200% 100%;
        animation: shimmer 1.4s ease-in-out infinite;

        @media (prefers-reduced-motion: reduce) {
            animation: none;
        }

        &.image {
            aspect-ratio: 16 / 9;
            margin-top: var(--space-3);
            border-radius: var(--media-radius);
        }
    }

    .bar {
        width: var(--width, 100%);
        height: 0.6rem;

        &.headline {
            height: 2rem;
        }
    }
</style>
