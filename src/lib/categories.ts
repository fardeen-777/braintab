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

/** Best guess, or null when nothing matches. Title words count double. */
export function suggestCategory(parts: { title?: string; url?: string | null; note?: string | null; files?: string[] }): string | null {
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
