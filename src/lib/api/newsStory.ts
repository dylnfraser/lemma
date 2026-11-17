import DOMPurify from "dompurify";
import { rewriteArticleLink } from "$lib/article/articleLinks";
import { WIKIPEDIA_ORIGIN } from "./wikipedia";

/**
 * An "In the news" story from the feed, made safe to render: only links and bold/italic survive, and links point at
 * Lemma's own article routes. The feed's links are relative to the wiki ("./Jensen_Huang"), so they're resolved
 * against /wiki/ first. Runs in the browser (DOMPurify needs a DOM).
 */
export function newsStoryHtml(raw: string): string {
    const fragment = DOMPurify.sanitize(raw, {
        ALLOWED_TAGS: ["a", "b", "i", "em", "strong"],
        ALLOWED_ATTR: ["href", "title"],
        RETURN_DOM_FRAGMENT: true,
    });
    for (const anchor of fragment.querySelectorAll("a")) {
        const href = anchor.getAttribute("href");
        if (href) anchor.setAttribute("href", new URL(href, `${WIKIPEDIA_ORIGIN}/wiki/`).href);
        rewriteArticleLink(anchor);
    }
    // empty <i></i> placeholders (where Wikipedia had "(pictured)" templates) would leave double spaces behind
    for (const empty of fragment.querySelectorAll("i:empty, b:empty")) empty.remove();
    const holder = document.createElement("div");
    holder.append(fragment);
    return holder.innerHTML.replace(/\s{2,}/g, " ").trim();
}
