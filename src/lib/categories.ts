// Free, on-phone categorising: keyword matching on the title, link, note and file names.
// It only suggests; the user confirms with a tap.
export const CATEGORIES: { name: string; words: string[] }[] = [
  { name: 'Shopping', words: ['buy', 'price', 'order', 'cart', 'shop', 'daraz', 'amazon', 'aliexpress', 'ebay', 'sale', 'offer', 'discount', 'laptop', 'phone', 'watch', 'shoes', 'shirt', 'bag', 'headphone', 'ডেল', 'কিনতে'] },
  { name: 'Learning', words: ['course', 'tutorial', 'learn', 'lesson', 'udemy', 'coursera', 'khan', 'python', 'sql', 'excel', 'power bi', 'study', 'class', 'lecture', 'how to', 'guide'] },
  { name: 'Work', words: ['report', 'meeting', 'policy', 'circular', 'proposal', 'invoice', 'office', 'pmuk', 'hr', 'appraisal', 'kpi', 'docx', 'xlsx'] },
  { name: 'Finance', words: ['bank', 'bkash', 'nagad', 'loan', 'budget', 'tax', 'invest', 'stock', 'salary', 'bill', 'payment', 'insurance'] },
  { name: 'Health', words: ['health', 'doctor', 'medicine', 'workout', 'gym', 'diet', 'fitness', 'hospital', 'yoga', 'sleep'] },
  { name: 'Food', words: ['recipe', 'restaurant', 'cook', 'food', 'cafe', 'biryani', 'menu', 'kitchen'] },
  { name: 'Travel', words: ['travel', 'trip', 'hotel', 'flight', 'ticket', 'booking', 'visa', 'tour', 'maps', 'airbnb'] },
  { name: 'Ideas', words: ['idea', 'inspiration', 'design', 'startup', 'concept', 'project', 'app'] },
  { name: 'Reading', words: ['article', 'blog', 'news', 'book', 'medium.com', 'pdf', 'paper', 'read'] },
  { name: 'Videos', words: ['youtube', 'youtu.be', 'video', 'watch', 'reel', 'tiktok', 'netflix'] },
];
export const CATEGORY_NAMES = [...CATEGORIES.map((c) => c.name), 'Other'];

export interface SuggestParts { title?: string; url?: string | null; note?: string | null; files?: string[] }
export interface HistoryItem { category: string; parts: SuggestParts }

const STOP = new Set(['the', 'and', 'for', 'with', 'from', 'this', 'that', 'www', 'com', 'http', 'https', 'html', 'net', 'org', 'jpg', 'jpeg', 'png', 'img', 'image', 'screenshot', 'অথবা']);

/** Words from the title, note, link host and file names. */
export function tokens(parts: SuggestParts): string[] {
  let host = '';
  try { if (parts.url) host = new URL(/^[a-z]+:/i.test(parts.url) ? parts.url : `https://${parts.url}`).hostname; } catch { host = parts.url ?? ''; }
  const text = [parts.title ?? '', parts.note ?? '', host, ...(parts.files ?? [])].join(' ').toLowerCase();
  const out = text.match(/[\p{L}\p{N}]{3,}/gu) ?? [];
  return out.filter((w) => !STOP.has(w) && !/^\d+$/.test(w));
}

/** Keyword guess, or null when nothing matches. Title words count double. */
export function keywordCategory(parts: SuggestParts): string | null {
  const title = (parts.title ?? '').toLowerCase();
  const rest = [parts.url ?? '', parts.note ?? '', ...(parts.files ?? [])].join(' ').toLowerCase();
  let best: string | null = null;
  let top = 0;
  for (const c of CATEGORIES) {
    let score = 0;
    for (const w of c.words) {
      if (title.includes(w)) score += 2;
      if (rest.includes(w)) score += 1;
    }
    if (score > top) { top = score; best = c.name; }
  }
  return best;
}

/**
 * Learns from the items you already filed (naive Bayes on words, all on the phone).
 * Returns the category only when it is clearly ahead; otherwise null.
 */
export function learnedCategory(parts: SuggestParts, history: HistoryItem[]): string | null {
  if (history.length < 3) return null;
  const counts = new Map<string, Map<string, number>>();
  const totals = new Map<string, number>();
  const docs = new Map<string, number>();
  const vocab = new Set<string>();
  for (const h of history) {
    docs.set(h.category, (docs.get(h.category) ?? 0) + 1);
    const m = counts.get(h.category) ?? new Map<string, number>();
    for (const w of new Set(tokens(h.parts))) {
      m.set(w, (m.get(w) ?? 0) + 1);
      totals.set(h.category, (totals.get(h.category) ?? 0) + 1);
      vocab.add(w);
    }
    counts.set(h.category, m);
  }
  const known = [...new Set(tokens(parts))].filter((w) => vocab.has(w));
  if (!known.length) return null;
  const V = vocab.size;
  const logs = [...docs.entries()].map(([c, n]) => {
    let l = Math.log(n / history.length);
    for (const w of known) l += Math.log(((counts.get(c)?.get(w) ?? 0) + 1) / ((totals.get(c) ?? 0) + V));
    return [c, l] as const;
  });
  const max = Math.max(...logs.map(([, l]) => l));
  const exps = logs.map(([c, l]) => [c, Math.exp(l - max)] as const);
  const sum = exps.reduce((a, [, e]) => a + e, 0);
  const [best, e] = exps.reduce((a, b) => (b[1] > a[1] ? b : a));
  // must have matched at least one word that really belongs to the winner, and be clearly ahead
  const hit = known.some((w) => (counts.get(best)?.get(w) ?? 0) > 0);
  return hit && e / sum >= 0.6 ? best : null;
}

/** Your own habits first, then the built-in keywords. */
export function suggestCategory(parts: SuggestParts, history: HistoryItem[] = []): string | null {
  return learnedCategory(parts, history) ?? keywordCategory(parts);
}
