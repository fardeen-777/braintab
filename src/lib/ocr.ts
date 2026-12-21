// On-phone OCR using tesseract.js. Loaded only when a screenshot is scanned, so it never slows the app.
// The first scan downloads the English language data (about 10 MB) and the phone caches it.
const OK_TYPES = /^image\/(png|jpe?g|webp|gif)$/i;
export const canScan = (f: { type?: string; name: string }) => OK_TYPES.test(f.type ?? '') || /\.(png|jpe?g|webp|gif)$/i.test(f.name);

/** Shrinks very large screenshots: faster scans, same accuracy for normal text. */
async function prepare(blob: Blob): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(blob);
    const max = 1800;
    if (Math.max(bmp.width, bmp.height) <= max) return blob;
    const k = max / Math.max(bmp.width, bmp.height);
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise<Blob>((res) => c.toBlob((b) => res(b ?? blob), 'image/png'));
  } catch { return blob; }
}

/** Rejects if the work takes too long, so a stalled download can never leave the app stuck on "Reading…". */
export function withTimeout<T>(work: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_, rej) => { timer = setTimeout(() => rej(new Error(`${what} timed out. Check your connection and try again`)), ms); });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

export async function readText(blobs: Blob[], onStatus?: (s: string) => void): Promise<string> {
  onStatus?.('Starting text reader…');
  const { createWorker } = await import('tesseract.js');
  let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
  try {
    // The first run downloads about 10 MB of language data; show that it is moving.
    // The reader's files are served from this app itself (public/tesseract), not a public CDN, so scanning does not depend on it.
    const base = `${import.meta.env.BASE_URL}tesseract`;
    worker = await withTimeout(createWorker('eng', 1, {
      workerPath: `${base}/worker.min.js`,
      corePath: `${base}/core`,
      langPath: `${base}/lang`,
      logger: (m: { status: string; progress: number }) => {
        if (/loading|initializ/i.test(m.status)) onStatus?.(`Preparing text reader ${Math.round((m.progress || 0) * 100)}%`);
        else if (/recogni/i.test(m.status)) onStatus?.(`Reading text ${Math.round((m.progress || 0) * 100)}%`);
      },
    }), 90_000, 'Loading the text reader');
    const w = worker;
    const parts: string[] = [];
    for (const b of blobs) parts.push((await withTimeout(w.recognize(await prepare(b)), 90_000, 'Reading the screenshot')).data.text);
    return parts.join('\n');
  } finally {
    await worker?.terminate().catch(() => {});
  }
}
