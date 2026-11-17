# Lemma's voice

Write every bit of interface text the way a person would say it to someone reading beside them: **plain, warm, a little dry, never cute.**

- **Plain.** Short words, short sentences. Say what happened, not what the system did. No "successfully", "please note", "oops" or "uh-oh".
- **Warm.** Talk to the reader, not about them. Assume they know what they're doing.
- **A little dry.** An understatement is fine now and then ("Wikipedia is slow today"). A joke that has to be explained isn't.
- **Never cute.** No exclamation marks, no emoji, no mascots, no "Whoops!". Don't make the reader feel managed.
- **Brief.** A toast is two or three words. An empty state is one sentence, and maybe a second one that says what to do.
- **Sentence case.** Labels, buttons and headings: "Clear history", not "Clear History". Eyebrow labels are written in normal case and set in small caps by CSS (`<Label>`).
- **Honest.** If something failed, say so, and say whose fault it is if it's not the reader's ("Couldn't reach Wikipedia.").

## Examples

| Instead of | Write |
| --- | --- |
| Article added to library successfully! | Saved |
| Are you sure you want to clear your history? | Cleared 23 articles · Undo |
| No results found for your query. | Nothing by that name. |
| Oops! Something went wrong. | Couldn't reach Wikipedia. Try again? |
| Loading content, please wait… | Fetching from Wikipedia… |
| Your library is empty! Start saving articles 📚 | Nothing saved yet. Press S on any article to keep it. |
| Link copied to clipboard! | Copied |

## Variation

Repeat visitors shouldn't read the exact same line every time. For toasts and empty states, write two or three phrasings that say the same thing and choose one with `pick` from `src/lib/voice.ts`:

```ts
import { pick } from "$lib/voice";

pick(["Saved", "Kept for later", "On the shelf"]);   // random each time
pick(["A blank page. Start anywhere.", "Nothing here yet."], today);   // stable for the seed
```

Pass a seed (a title, a date) when the text is rendered on the server too, or shouldn't change while it's on screen. Every variant must work on its own: if one of them would confuse a first-time reader, drop it.

## Handwritten notes

Pencilled notes (`<Note>`, `src/components/hand`) are the most personal voice in the app: lower case, a few words, like something scribbled in a margin ("start anywhere", "you stopped here", "mostly books, nice"). They're decoration, so they never carry anything the page doesn't say elsewhere, and readers can turn them off.
