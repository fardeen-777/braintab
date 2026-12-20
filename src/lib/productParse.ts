// Pulls product details out of text read from a screenshot. Rule-based and forgiving:
// it fills what it can find and leaves the rest empty for you to fix.
export interface ProductInfo {
  price: number | null;
  sizes: string[];
  store: string | null;
  productType: string | null;
  titleGuess: string | null;
}

const SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', '3XL', '4XL', '5XL'];
const SIZE_RE = /XXXL|XXL|XL|[2-5]XL|XXS|XS|S|M|L/g;
const SIZE_WORDS: Record<string, string> = { small: 'S', medium: 'M', large: 'L', 'extra large': 'XL', 'free size': 'FREE' };

const PRODUCT_TYPES: [string, string[]][] = [
  ['Drop shoulder tee', ['drop shoulder', 'drop-shoulder']],
  ['T-shirt', ['t-shirt', 't shirt', 'tshirt', ' tee', 'tee ']],
  ['Polo', ['polo']],
  ['Hoodie', ['hoodie', 'sweatshirt']],
  ['Jacket', ['jacket', 'coat', 'blazer']],
  ['Shirt', ['shirt']],
  ['Panjabi', ['panjabi', 'punjabi', 'kurta']],
  ['Jeans', ['jeans', 'denim']],
  ['Pants', ['pant', 'trouser', 'chino', 'jogger', 'cargo']],
  ['Shoes', ['shoe', 'sneaker', 'sandal', 'loafer', 'boot', 'slipper']],
  ['Watch', ['watch']],
  ['Bag', ['backpack', 'handbag', ' bag']],
  ['Headphones', ['headphone', 'earbud', 'airpod', 'earphone']],
  ['Phone', ['smartphone', 'iphone', 'galaxy', 'redmi', 'realme', 'mobile phone']],
  ['Laptop', ['laptop', 'notebook pc', 'macbook']],
  ['Dress', ['dress', 'kurti', 'saree', 'sari', 'three piece', '3 piece', 'gown']],
];

const STORES = ['daraz', 'amazon', 'aliexpress', 'shein', 'ajkerdeal', 'rokomari', 'pickaboo', 'startech', 'ryans', 'chaldal', 'bata', 'apex', 'aarong', 'yellow', 'ecstasy', 'richman', 'otobi', 'evaly', 'bikroy', 'temu', 'etsy', 'ebay', 'walmart', 'nike', 'adidas', 'zara', 'h&m'];

const sortSizes = (s: string[]) => [...new Set(s)].sort((a, b) => (SIZE_ORDER.indexOf(a) + 99) % 99 - (SIZE_ORDER.indexOf(b) + 99) % 99 || a.localeCompare(b));

/** The lowest plausible price on the page (original and discounted prices both appear). */
export function findPrice(text: string): number | null {
  const found: number[] = [];
  const num = '(\\d{1,3}(?:,\\d{2,3})+|\\d+)(?:\\.\\d{1,2})?';
  const before = new RegExp(`(?:৳|tk\\.?|bdt|taka|\\$|usd|rs\\.?|inr)\\s*${num}`, 'gi');
  const after = new RegExp(`${num}\\s*(?:৳|tk\\b|bdt|taka|/-)`, 'gi');
  for (const re of [before, after]) {
    for (const m of text.matchAll(re)) {
      const v = Number(m[0].replace(/[^\d.]/g, '').replace(/^\./, ''));
      if (Number.isFinite(v) && v >= 10 && v < 10_000_000) found.push(v);
    }
  }
  return found.length ? Math.min(...found) : null;
}

export function findSizes(text: string): string[] {
  const out: string[] = [];
  const lines = text.split(/\r?\n/);
  const lower = text.toLowerCase();
  for (const [w, s] of Object.entries(SIZE_WORDS)) if (new RegExp(`\\b${w}\\b`).test(lower) && /size/.test(lower)) out.push(s);
  lines.forEach((line, i) => {
    const hasKeyword = /\bsizes?\b/i.test(line);
    const scope = hasKeyword ? `${line.replace(/^.*?\bsizes?\b/i, '')} ${lines[i + 1] ?? ''}` : line;
    const toks = scope.toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
    const sizeToks = toks.filter((t) => /^(XXXL|XXL|XL|[2-5]XL|XXS|XS|S|M|L)+$/.test(t) && t.replace(SIZE_RE, '') === '');
    // a size line is either labelled "Size: ..." or is made only of size tokens (S M L XL)
    const onlySizes = toks.length > 0 && sizeToks.length === toks.length && toks.length >= 2;
    if (hasKeyword || onlySizes) sizeToks.forEach((t) => out.push(...(t.match(SIZE_RE) ?? [])));
    // numeric sizes after the word "size", e.g. "Size: 40 41 42"
    if (hasKeyword) for (const t of toks) if (/^(3\d|4\d)$/.test(t)) out.push(t);
  });
  return sortSizes(out.map((s) => (s === 'XXXL' ? '3XL' : s)));
}

export function findProductType(text: string): string | null {
  const t = ` ${text.toLowerCase()} `;
  for (const [name, words] of PRODUCT_TYPES) if (words.some((w) => t.includes(w))) return name;
  return null;
}

export function findStore(text: string): string | null {
  const m = text.match(/(?:sold by|seller|store|shop|from|brand)\s*[:\-]\s*([^\n]{2,40})/i);
  if (m) return m[1].trim().replace(/[|•·].*$/, '').trim();
  const lower = text.toLowerCase();
  const known = STORES.find((s) => lower.includes(s));
  return known ? known[0].toUpperCase() + known.slice(1) : null;
}

/** A readable name guess: the first decent line that isn't a price, size or label. */
export function guessTitle(text: string): string | null {
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.length < 8 || line.length > 70) continue;
    if (!/[A-Za-z]{3,}/.test(line)) continue;
    if (/^(size|sold|price|tk|৳|\$|colou?r|brand|seller|store|shop|add to|buy|order|delivery|free shipping)/i.test(line)) continue;
    if ((line.match(/[A-Za-z]/g) ?? []).length < line.length * 0.6) continue;
    return line.replace(/\s+/g, ' ');
  }
  return null;
}

export function parseProduct(text: string): ProductInfo {
  return { price: findPrice(text), sizes: findSizes(text), store: findStore(text), productType: findProductType(text), titleGuess: guessTitle(text) };
}

/** "Screenshot_2025-01-01.png", "IMG_1234" and similar are not real names. */
export const isGenericTitle = (t: string) => /^(screenshot|screen shot|img|image|photo|whatsapp|pxl|dsc|received)[\s_\-.\d]/i.test(t.trim()) || /\.(png|jpe?g|webp|gif|heic)$/i.test(t.trim());
