// Free on-phone image classifier (zero-shot CLIP). Looks at a screenshot and picks the best-fitting category.
// Loaded only when a screenshot is saved, so it never slows the app. The first run downloads the model
// (about 50 MB from the Hugging Face CDN); the browser caches it after that. Nothing is sent to any server of ours.
import { withTimeout } from './ocr';

const MODEL = 'Xenova/clip-vit-base-patch32';

/** What each built-in category looks like in a picture. Custom categories fall back to their own name. */
const LOOKS: Record<string, string> = {
  Shopping: 'a product for sale, such as clothes, shoes, a watch, a bag or a gadget',
  Learning: 'a course, tutorial, lesson or study notes',
  Work: 'an office document, report, spreadsheet or business chart',
  Finance: 'a bank, payment, bill or money screen',
  Health: 'a workout, fitness, medicine or health topic',
  Food: 'a plate of food, a recipe or a restaurant menu',
  Travel: 'a travel place, hotel, flight ticket or holiday',
  Ideas: 'a design, concept sketch or inspiration board',
  Reading: 'an article, blog post, book page or news story',
  Videos: 'a video thumbnail or video player screen',
};

export interface Candidate { name: string; prompt: string }
export interface Scored { label: string; score: number }

/** One text prompt per category (Other is skipped: it is a fallback, not something a picture looks like). */
export function candidatesFor(names: string[]): Candidate[] {
  return names.filter((n) => n !== 'Other').map((name) => ({ name, prompt: LOOKS[name] ?? `something about ${name.toLowerCase()}` }));
}

/**
 * Picks the category only when the model is clearly sure: the top score must be at least `minScore`
 * and ahead of the runner-up by `minLead`. Otherwise null, so a wrong guess never gets filed.
 */
export function pickCategory(scores: Scored[], cands: Candidate[], minScore = 0.4, minLead = 0.15): string | null {
  if (!scores.length) return null;
  const sorted = [...scores].sort((a, b) => b.score - a.score);
  const [top, next] = sorted;
  if (top.score < minScore) return null;
  if (next && top.score - next.score < minLead) return null;
  return cands.find((c) => c.prompt === top.label)?.name ?? null;
}

let classifier: Promise<(img: string, labels: string[]) => Promise<Scored[]>> | null = null;

function load(onStatus?: (s: string) => void) {
  classifier ??= (async () => {
    const { pipeline, env } = await import('@huggingface/transformers');
    env.allowLocalModels = false;
    const pipe = await pipeline('zero-shot-image-classification', MODEL, {
      dtype: 'q8',
      progress_callback: (m: { status?: string; progress?: number }) => {
        if (m.status === 'progress' && typeof m.progress === 'number') onStatus?.(`Downloading image model ${Math.round(m.progress)}% (first time only)`);
      },
    });
    return async (img: string, labels: string[]) => {
      const out = (await pipe(img, labels)) as Scored[];
      return out.map((o) => ({ label: o.label, score: o.score }));
    };
  })().catch((e) => { classifier = null; throw e; });
  return classifier;
}

/** Classifies one screenshot into one of the given category names, or null when unsure. */
export async function classifyImage(blob: Blob, names: string[], onStatus?: (s: string) => void): Promise<string | null> {
  const cands = candidatesFor(names);
  if (cands.length < 2) return null;
  onStatus?.('Loading image model…');
  const run = await withTimeout(load(onStatus), 240_000, 'Loading the image model');
  onStatus?.('Looking at the picture…');
  const url = URL.createObjectURL(blob);
  try {
    return pickCategory(await run(url, cands.map((c) => c.prompt)), cands);
  } finally {
    URL.revokeObjectURL(url);
  }
}
