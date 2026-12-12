import DOMPurify from "dompurify";
import { rewriteArticleLink } from "$lib/article/articleLinks";
import { WIKIPEDIA_ORIGIN } from "./wikipedia";

/** Sanitises an "In the news" story to links and bold/italic, rewriting links to /wiki/ routes. Browser only (DOMPurify). */
export function newsStoryHtml(raw: string): string {
    const fragment = DOMPurify.sanitize(raw, {
        ALLOWED_TAGS: ["a", "b", "i", "em", "strong"],
        ALLOWED_ATTR: ["href", "title"],
        RETURN_DOM_FRAGMENT: true,
    });
    if (!fragment) return "";
    for (const anchor of fragment.querySelectorAll("a")) {
        const href = anchor.getAttribute("href");
        if (href) anchor.setAttribute("href", new URL(href, `${WIKIPEDIA_ORIGIN}/wiki/`).href);
        rewriteArticleLink(anchor);
    }
    // empty <i></i> left by "(pictured)" templates would leave double spaces
    for (const empty of fragment.querySelectorAll("i:empty, b:empty")) empty.remove();
    const holder = document.createElement("div");
    holder.append(fragment);
    return holder.innerHTML.replace(/\s{2,}/g, " ").trim();
}
