<!--
    @component
    The article's title, as a button that says it: Wikipedia's recording when the lead has one, otherwise the
    browser's own voice. A small bounce answers each press. Press it several times in quick succession and the letters
    come loose, fall, and settle back after a moment (the one playful thing on the page; none of it with reduced motion).
-->
<script lang="ts">
    import { prefersReducedMotion } from "svelte/motion";
    import { EASE_SPRING } from "$lib/motion";
    import { playPronunciation, stopPronunciation } from "$lib/pronunciation";

    let { title, audio = null }: { title: string; audio?: string | null } = $props();

    let button = $state<HTMLButtonElement>();
    let falling = $state(false);
    let presses: number[] = [];
    const RAPID_PRESSES = 5;
    const RAPID_WINDOW_MS = 2200;

    const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;

    const segmenter = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter("en", { granularity: "grapheme" }) : null;
    const letters = (word: string) => (segmenter ? [...segmenter.segment(word)].map((part) => part.segment) : Array.from(word));
    const words = $derived(title.split(" "));

    function say() {
        if (!button) return;
        if (audio) {
            playPronunciation(button);
        } else if (canSpeak) {
            speechSynthesis.cancel();
            const utterance = new SpeechSynthesisUtterance(title);
            utterance.lang = "en";
            utterance.rate = 0.95;
            speechSynthesis.speak(utterance);
        }
    }

    function handleClick() {
        say();
        if (prefersReducedMotion.current || falling) return;
        const now = performance.now();
        presses = [...presses.filter((at) => now - at < RAPID_WINDOW_MS), now];
        if (presses.length >= RAPID_PRESSES) {
            presses = [];
            fall();
            return;
        }
        button?.querySelector(".word-wrap")?.animate([{ scale: 1 }, { scale: 1.035 }, { scale: 1 }], { duration: 260, easing: EASE_SPRING });
    }

    /** Each letter drops with a little spin, bounces on the floor a couple of times, then goes back where it was. */
    async function fall() {
        falling = true;
        await new Promise(requestAnimationFrame);
        const spans = [...(button?.querySelectorAll<HTMLElement>(".letter") ?? [])];
        const floor = Math.min(window.innerHeight - 24, (button?.getBoundingClientRect().bottom ?? 0) + 220);
        const bodies = spans.map((span) => {
            const rect = span.getBoundingClientRect();
            return { span, x: 0, y: 0, vx: (Math.random() - 0.5) * 3, vy: -2 - Math.random() * 3, r: 0, vr: (Math.random() - 0.5) * 8, limit: floor - rect.bottom };
        });
        const started = performance.now();
        const step = () => {
            for (const body of bodies) {
                body.vy += 0.55;
                body.x += body.vx;
                body.y += body.vy;
                body.r += body.vr;
                if (body.y > body.limit) {
                    body.y = body.limit;
                    body.vy *= -0.35;
                    body.vx *= 0.7;
                    body.vr *= 0.5;
                }
                body.span.style.transform = `translate(${body.x}px, ${body.y}px) rotate(${body.r}deg)`;
            }
            if (performance.now() - started < 1800) requestAnimationFrame(step);
            else settle();
        };
        const settle = async () => {
            await Promise.all(
                bodies.map((body, i) =>
                    body.span
                        .animate([{ transform: body.span.style.transform }, { transform: "none" }], {
                            duration: 650,
                            delay: i * 25,
                            easing: EASE_SPRING,
                            fill: "forwards",
                        })
                        .finished.catch(() => {}),
                ),
            );
            falling = false;
        };
        requestAnimationFrame(step);
    }

    $effect(() => () => {
        stopPronunciation();
        if (canSpeak) speechSynthesis.cancel();
    });
</script>

{#if audio || canSpeak}
    <button bind:this={button} type="button" class="headword" data-audio={audio} title="Hear it said" onclick={handleClick}>
        <span class="word-wrap">
            {#if falling}
                {#each words as word, w}
                    {#if w > 0}{" "}{/if}<span class="word">{#each letters(word) as letter}<span class="letter">{letter}</span>{/each}</span>
                {/each}
            {:else}
                {title}
            {/if}
        </span>
        <span class="sr-only">(hear it said)</span>
    </button>
{:else}
    {title}
{/if}

<style>
    .headword {
        display: inline;
        padding: 0;
        border: none;
        background: none;
        font: inherit;
        letter-spacing: inherit;
        text-align: inherit;
        color: inherit;
        cursor: pointer;

        @media (hover: hover) {
            &:hover {
                text-decoration: underline dotted;
                text-decoration-thickness: 1px;
                text-decoration-color: var(--faint);
                text-underline-offset: 0.18em;
            }
        }
    }

    .word-wrap {
        display: inline-block;
    }

    .word {
        white-space: nowrap;
    }

    .letter {
        display: inline-block;
        will-change: transform;
    }
</style>
