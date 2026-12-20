// Hand-off for "Share to BrainTab": the service worker parks the shared content in a cache,
// the app picks it up here and pre-fills the Saved form.
export interface SharedPayload { title: string; text: string; url: string; files: File[] }

let pending: SharedPayload | null = null;
const scope = () => new URL(import.meta.env.BASE_URL, location.origin).href;

export async function loadShared(): Promise<void> {
  try {
    const cache = await caches.open('braintab-share');
    const metaRes = await cache.match(`${scope()}shared/meta`);
    if (!metaRes) return;
    const meta = await metaRes.json() as { title: string; text: string; url: string; count: number };
    const files: File[] = [];
    for (let i = 0; i < meta.count; i++) {
      const r = await cache.match(`${scope()}shared/file-${i}`);
      if (!r) continue;
      const name = decodeURIComponent(r.headers.get('x-filename') ?? `shared-${i}`);
      files.push(new File([await r.blob()], name, { type: r.headers.get('content-type') ?? '' }));
    }
    for (const k of await cache.keys()) await cache.delete(k);
    pending = { title: meta.title, text: meta.text, url: meta.url, files };
  } catch { /* sharing is a convenience; ignore failures */ }
}

export const hasShared = () => pending !== null;
export function takeShared(): SharedPayload | null { const p = pending; pending = null; return p; }
