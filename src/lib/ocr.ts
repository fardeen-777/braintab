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

export async function readText(blobs: Blob[]): Promise<string> {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng');
  try {
    const parts: string[] = [];
    for (const b of blobs) parts.push((await worker.recognize(await prepare(b))).data.text);
    return parts.join('\n');
  } finally {
    await worker.terminate();
  }
}
