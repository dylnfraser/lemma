/**
 * The library's sentences about the reader's own reading: the month in prose ("You've read 14 articles this month,
 * mostly about cephalopods."), the ledger's day groups, and the pencilled notes on index cards. Pure functions, so
 * they're tested without a browser.
 */

/** Categories that say how Wikipedia files an article, not what it's about. */
const NOT_A_TOPIC = /\d|living people|births|deaths|articles|pages|wikipedia|stub|disambiguation|redirects|use .* dates|english|lists? of/i;

/** The month's most common topic, when one stands out (at least two articles, and a fair share of the month's). */
export function topTopic(reads: readonly { categories: readonly string[] }[]): string | null {
  const counts = new Map<string, number>();
  for (const read of reads) {
    for (const category of new Set(read.categories)) {
      if (NOT_A_TOPIC.test(category)) continue;
      counts.set(category, (counts.get(category) ?? 0) + 1);
    }
  }
  let best: [string, number] | null = null;
  for (const entry of counts) if (!best || entry[1] > best[1]) best = entry;
  if (!best || best[1] < 2 || best[1] < reads.length / 4) return null;
  return best[0];
}

const NUMBERS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

/** "You've read 14 articles this month, mostly about cephalopods." or null before the first one. */
export function monthInProse(reads: readonly { categories: readonly string[] }[]): string | null {
  if (reads.length === 0) return null;
  const count = reads.length <= 10 ? NUMBERS[reads.length] : String(reads.length);
  const articles = reads.length === 1 ? "article" : "articles";
  const topic = reads.length > 1 ? topTopic(reads) : null;
  // categories are capitalised as titles ("Cephalopods"); in a sentence they read better lower-cased, unless they're
  // names (every word capitalised, or an acronym)
  const phrase = topic && (/^[A-Z][a-z]+(\s[a-z].*)?$/.test(topic) ? topic[0].toLowerCase() + topic.slice(1) : topic);
  return `You've read ${count} ${articles} this month${phrase ? `, mostly about ${phrase}` : ""}.`;
}

export type DayGroup = "Today" | "Yesterday" | "Last week" | "Earlier";

function startOfDay(at: number): number {
  const date = new Date(at);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

/** Which part of the ledger a visit belongs in. */
export function dayGroup(at: number, now = Date.now()): DayGroup {
  const today = startOfDay(now);
  if (at >= today) return "Today";
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (at >= yesterday.getTime()) return "Yesterday";
  const weekAgo = new Date(today);
  weekAgo.setDate(weekAgo.getDate() - 7);
  if (at >= weekAgo.getTime()) return "Last week";
  return "Earlier";
}

/** The time written in the ledger's margin: the clock today and yesterday, the weekday last week, else the date. */
export function marginTime(at: number, group: DayGroup): string {
  const date = new Date(at);
  if (group === "Today" || group === "Yesterday") return date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  if (group === "Last week") return date.toLocaleDateString("en-GB", { weekday: "short" });
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

