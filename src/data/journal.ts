import { useCallback, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { useToast } from '../components/Toast';
import { readText } from '../lib/ocr';
import { classifyImage } from '../lib/imageClass';
import { CATEGORY_NAMES } from '../lib/categories';
import { isGenericTitle, parseProduct } from '../lib/productParse';

export interface JournalEntry { id: string; entry_date: string; body: string; created_at: string }
export interface SavedFile { id: string; saved_id: string; path: string; name: string; mime: string | null; size: number | null }
export interface SavedItem {
  id: string; title: string; url: string | null; note: string | null; price: number | null; category: string | null;
  ocr_text: string | null; sizes: string[] | null; store: string | null; product_type: string | null;
  bought: boolean; bought_at: string | null; created_at: string;
}
export interface JournalData { entries: JournalEntry[]; items: SavedItem[]; files: SavedFile[] }

export const JOURNAL_KEY = ['journal'] as const;
export const MAX_BYTES = 10 * 1024 * 1024;
export const ALLOWED_EXT = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'heic'];
export const ACCEPT = ALLOWED_EXT.map((e) => `.${e}`).join(',');

const extOf = (name: string) => (name.split('.').pop() ?? '').toLowerCase();

/** Returns a reason the file can't be saved, or null when it is fine. */
export function fileProblem(f: File): string | null {
  if (!ALLOWED_EXT.includes(extOf(f.name))) return `${f.name}: only PDF, Word, Excel and images are allowed`;
  if (f.size > MAX_BYTES) return `${f.name}: over the 10 MB limit`;
  return null;
}

/** Only http(s) links are ever made clickable. */
export function safeUrl(u: string | null): string | null {
  if (!u) return null;
  const t = u.trim();
  const full = /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`;
  try { const p = new URL(full); return p.protocol === 'http:' || p.protocol === 'https:' ? p.href : null; } catch { return null; }
}

type Res = { error: { message: string } | null };
const check = <T extends Res>(r: T): T => { if (r.error) throw new Error(r.error.message); return r; };

async function fetchJournal(): Promise<JournalData> {
  const [e, i, f] = await Promise.all([
    supabase.from('journal_entries').select('*').order('entry_date', { ascending: false }).order('created_at', { ascending: false }),
    supabase.from('saved_items').select('*').order('created_at', { ascending: false }),
    supabase.from('saved_files').select('id, saved_id, path, name, mime, size'),
  ]);
  [e, i, f].forEach(check);
  return {
    entries: (e.data ?? []) as JournalEntry[],
    items: ((i.data ?? []) as SavedItem[]).map((x) => ({
      ...x,
      price: x.price === null ? null : Number(x.price),
      ocr_text: x.ocr_text ?? null, sizes: x.sizes ?? null, store: x.store ?? null, product_type: x.product_type ?? null,
    })),
    files: (f.data ?? []) as SavedFile[],
  };
}

export function useJournal() {
  const q = useQuery({ queryKey: JOURNAL_KEY, queryFn: fetchJournal });
  const empty = useMemo<JournalData>(() => ({ entries: [], items: [], files: [] }), []);
  return { data: q.data ?? empty, isError: q.isError, error: q.error as Error | null, isLoading: q.isLoading };
}

export function useJournalActions() {
  const qc = useQueryClient();
  const toast = useToast();
  const refresh = useCallback(() => qc.invalidateQueries({ queryKey: JOURNAL_KEY }), [qc]);
  const run = useCallback(async (fn: () => Promise<unknown>) => {
    try { await fn(); } catch (e) { toast(`Couldn't save: ${(e as Error).message}`, 'error'); }
    refresh();
  }, [toast, refresh]);
  const patch = useCallback((fn: (d: JournalData) => JournalData) => {
    void qc.cancelQueries({ queryKey: JOURNAL_KEY });
    qc.setQueryData<JournalData>(JOURNAL_KEY, (d) => (d ? fn(d) : d));
  }, [qc]);

  return useMemo(() => {
    const addEntry = (entry_date: string, body: string) =>
      run(async () => check(await supabase.from('journal_entries').insert({ entry_date, body })));
    const updateEntry = (id: string, body: string) => {
      patch((d) => ({ ...d, entries: d.entries.map((e) => (e.id === id ? { ...e, body } : e)) }));
      return run(async () => check(await supabase.from('journal_entries').update({ body }).eq('id', id)));
    };
    const deleteEntry = (id: string) => {
      patch((d) => ({ ...d, entries: d.entries.filter((e) => e.id !== id) }));
      return run(async () => check(await supabase.from('journal_entries').delete().eq('id', id)));
    };

    const uploadFiles = async (savedId: string, files: File[]) => {
      const { data: s } = await supabase.auth.getSession();
      const uid = s.session?.user.id;
      if (!uid) throw new Error('Not signed in');
      for (const f of files) {
        const path = `${uid}/${savedId}/${crypto.randomUUID()}.${extOf(f.name)}`;
        check(await supabase.storage.from('journal-files').upload(path, f, { contentType: f.type || undefined }));
        check(await supabase.from('saved_files').insert({ saved_id: savedId, path, name: f.name, mime: f.type || null, size: f.size }));
      }
    };

    const addItem = async (v: { title: string; url: string; note: string; price: string; category?: string | null }, files: File[]): Promise<string> => {
      const id = crypto.randomUUID();
      await run(async () => {
        const price = v.price.trim() === '' ? null : Number(v.price);
        check(await supabase.from('saved_items').insert({
          id, title: v.title.trim(), url: v.url.trim() || null, note: v.note.trim() || null,
          price: price !== null && Number.isFinite(price) ? price : null,
          ...(v.category ? { category: v.category } : {}),
        }));
        await uploadFiles(id, files);
      });
      return id;
    };

    const updateItem = (id: string, p: Partial<Pick<SavedItem, 'title' | 'url' | 'note' | 'price' | 'category' | 'sizes' | 'store' | 'product_type'>>) => {
      patch((d) => ({ ...d, items: d.items.map((i) => (i.id === id ? { ...i, ...p } : i)) }));
      return run(async () => check(await supabase.from('saved_items').update(p).eq('id', id)));
    };
    const setBought = (id: string, bought: boolean) => {
      const bought_at = bought ? new Date().toISOString() : null;
      patch((d) => ({ ...d, items: d.items.map((i) => (i.id === id ? { ...i, bought, bought_at } : i)) }));
      return run(async () => check(await supabase.from('saved_items').update({ bought, bought_at }).eq('id', id)));
    };
    const addFiles = (id: string, files: File[]) => run(() => uploadFiles(id, files));
    const removeFile = (f: SavedFile) => {
      patch((d) => ({ ...d, files: d.files.filter((x) => x.id !== f.id) }));
      return run(async () => {
        check(await supabase.storage.from('journal-files').remove([f.path]));
        check(await supabase.from('saved_files').delete().eq('id', f.id));
      });
    };
    const deleteItem = (id: string, files: SavedFile[]) => {
      patch((d) => ({ ...d, items: d.items.filter((i) => i.id !== id), files: d.files.filter((f) => f.saved_id !== id) }));
      return run(async () => {
        if (files.length) await supabase.storage.from('journal-files').remove(files.map((f) => f.path));
        check(await supabase.from('saved_items').delete().eq('id', id));
      });
    };
    /** Reads text off screenshots on the phone and fills price, sizes, store, type and (for plain file names) the title. */
    const scanItem = async (item: Pick<SavedItem, 'id' | 'title' | 'price' | 'category' | 'store'>, blobs: Blob[], onStatus?: (s: string) => void) => {
      try {
        const text = (await readText(blobs, onStatus)).trim();
        const info = parseProduct(text);
        const upd: Partial<SavedItem> = text ? { ocr_text: text.slice(0, 8000) } : {};
        const found: string[] = [];
        if (info.price !== null && item.price === null) { upd.price = info.price; found.push('price'); }
        if (info.sizes.length) { upd.sizes = info.sizes; found.push('sizes'); }
        if (info.store && !item.store) { upd.store = info.store; found.push('store'); }
        if (info.productType) { upd.product_type = info.productType; found.push('type'); }
        if (info.titleGuess && isGenericTitle(item.title)) upd.title = info.titleGuess;
        if (!item.category && (info.productType || (info.price !== null && info.sizes.length))) upd.category = 'Shopping';
        // Still no category? Let the on-phone image classifier look at the picture itself.
        if (!item.category && !upd.category) {
          try {
            const extra = new Set((qc.getQueryData<JournalData>(JOURNAL_KEY)?.items ?? []).map((i) => i.category).filter((c): c is string => !!c && !CATEGORY_NAMES.includes(c)));
            const guess = await classifyImage(blobs[0], [...CATEGORY_NAMES, ...extra], onStatus);
            if (guess) { upd.category = guess; found.push(`category ${guess}`); }
          } catch { /* the model could not load (offline?): keep the OCR result */ }
        }
        patch((d) => ({ ...d, items: d.items.map((i) => (i.id === item.id ? { ...i, ...upd } : i)) }));
        check(await supabase.from('saved_items').update(upd).eq('id', item.id));
        toast(found.length ? `Read screenshot ✓ found ${found.join(', ')}` : text ? 'Read screenshot ✓ (text saved for search)' : 'No text or category found in the screenshot');
      } catch (e) {
        toast(`Couldn't read screenshot: ${(e as Error).message}`, 'error');
      }
      refresh();
    };
    const fileBlob = async (f: SavedFile): Promise<Blob> => {
      const { data, error } = await supabase.storage.from('journal-files').createSignedUrl(f.path, 600);
      if (error || !data) throw new Error(error?.message ?? 'no link');
      return (await fetch(data.signedUrl)).blob();
    };
    const openFile = async (f: SavedFile) => {
      const { data, error } = await supabase.storage.from('journal-files').createSignedUrl(f.path, 3600);
      if (error || !data) { toast(`Couldn't open file: ${error?.message ?? 'unknown error'}`, 'error'); return; }
      window.open(data.signedUrl, '_blank', 'noopener');
    };
    return { addEntry, updateEntry, deleteEntry, addItem, updateItem, setBought, addFiles, removeFile, deleteItem, openFile, scanItem, fileBlob };
  }, [run, patch, toast, qc]);
}
