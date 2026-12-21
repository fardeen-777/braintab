import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useToday } from '../data/store';
import {
  ACCEPT, fileProblem, safeUrl, useJournal, useJournalActions,
  type JournalEntry, type SavedFile, type SavedItem,
} from '../data/journal';
import { BlurInput } from '../components/Fields';
import { BinIcon } from '../components/TaskRow';
import { useToast } from '../components/Toast';
import { formatDay, formatStamp, byCreated } from '../lib/dates';
import { hasShared, takeShared } from '../lib/share';
import { canScan } from '../lib/ocr';
import { CATEGORY_NAMES, suggestCategory, type HistoryItem, type SuggestParts } from '../lib/categories';

type Tab = 'log' | 'saved';

/** Suggests a category, learning from items the user already filed. */
function useSuggester() {
  const { data } = useJournal();
  const history = useMemo<HistoryItem[]>(
    () => data.items.filter((i) => i.category).map((i) => ({
      category: i.category!,
      parts: { title: i.title, url: i.url, note: i.note, files: data.files.filter((f) => f.saved_id === i.id).map((f) => f.name) },
    })),
    [data],
  );
  const ref = useRef(history);
  ref.current = history;
  return { suggest: (p: SuggestParts) => suggestCategory(p, ref.current), history };
}

/** Built-in categories plus any custom ones already in use. */
function useCategoryNames(current?: string | null) {
  const { data } = useJournal();
  return useMemo(() => {
    const extra = new Set(data.items.map((i) => i.category).filter((c): c is string => !!c && !CATEGORY_NAMES.includes(c)));
    if (current && !CATEGORY_NAMES.includes(current)) extra.add(current);
    return [...CATEGORY_NAMES, ...[...extra].sort()];
  }, [data, current]);
}

export function Journal() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'saved' || hasShared() ? 'saved' : 'log';
  const { isError, error } = useJournal();
  const setTab = (t: Tab) => setParams({ tab: t }, { replace: true });

  return (
    <div>
      <h1 className="page-title">Journal</h1>
      <div className="segmented">
        <button className={tab === 'log' ? 'on' : ''} onClick={() => setTab('log')}>Log</button>
        <button className={tab === 'saved' ? 'on' : ''} onClick={() => setTab('saved')}>Saved</button>
      </div>
      {isError && (
        <p className="banner bad" style={{ marginTop: 12 }}>
          Journal isn't set up yet ({error?.message}). Run supabase/migrations/0005_journal.sql in the Supabase SQL Editor.
        </p>
      )}
      <div style={{ marginTop: 14 }}>{tab === 'log' ? <Log /> : <Saved />}</div>
    </div>
  );
}

/* ---------------------------------------------------------------- Log */

function Log() {
  const { data } = useJournal();
  const act = useJournalActions();
  const today = useToday();
  const [body, setBody] = useState('');

  const add = () => {
    if (!body.trim()) return;
    act.addEntry(today, body.trim());
    setBody('');
  };

  const days = new Map<string, JournalEntry[]>();
  [...data.entries].sort((a, b) => a.entry_date.localeCompare(b.entry_date) || byCreated(a, b))
    .forEach((e) => days.set(e.entry_date, [...(days.get(e.entry_date) ?? []), e]));

  return (
    <div>
      <div className="field">
        <textarea rows={3} placeholder="Write about your day…" value={body} onChange={(e) => setBody(e.target.value)} />
        <button className="btn primary" onClick={add} disabled={!body.trim()}>Add to today</button>
      </div>
      {!data.entries.length && <p className="empty">Nothing logged yet.</p>}
      {[...days.entries()].map(([date, entries]) => (
        <section key={date}>
          <h2 className="section-title">{formatDay(date)}</h2>
          <div className="cards">
            {entries.map((e) => (
              <div key={e.id} className="card journal-entry">
                <div className="stamp">{formatStamp(e.created_at)}</div>
                <BlurInput multiline value={e.body} required onSave={(b) => act.updateEntry(e.id, b)} />
                <button
                  className="row-bin"
                  aria-label="Delete entry"
                  onClick={() => { if (confirm('Delete this entry?')) act.deleteEntry(e.id); }}
                ><BinIcon /></button>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------- Saved */

const SIZE_WORD: Record<string, string> = { small: 'S', medium: 'M', large: 'L', xl: 'XL', xxl: 'XXL', xs: 'XS', '2xl': '2XL', '3xl': '3XL' };

/** Every search word must match somewhere: title, note, link, store, type, category, sizes, file names or text read from the screenshot. */
function matchesQuery(i: SavedItem, fileNames: string[], q: string): boolean {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = [i.title, i.note, i.url, i.store, i.product_type, i.category, i.ocr_text, ...(i.sizes ?? []), ...fileNames].join(' ').toLowerCase();
  return words.every((w) => {
    const stem = w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w;
    const sz = SIZE_WORD[w];
    return hay.includes(stem) || (!!sz && !!i.sizes?.includes(sz));
  });
}

const money = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });
const size = (b: number | null) => (b === null ? '' : b >= 1048576 ? ` · ${(b / 1048576).toFixed(1)} MB` : ` · ${Math.max(1, Math.round(b / 1024))} KB`);

function Saved() {
  const { data } = useJournal();
  const act = useJournalActions();
  const toast = useToast();
  const { suggest } = useSuggester();
  const [adding, setAdding] = useState(false);
  const [showBought, setShowBought] = useState(false);
  const [cat, setCat] = useState<string>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [size, setSize] = useState<string | null>(null);
  const [type, setType] = useState<string | null>(null);
  const [pmin, setPmin] = useState('');
  const [pmax, setPmax] = useState('');

  // Something was shared into the app: save it straight away with a suggested category.
  useEffect(() => {
    const shared = takeShared();
    if (!shared) return;
    const link = shared.url || shared.text.match(/https?:\/\/\S+/)?.[0] || '';
    const note = shared.text.replace(link, '').trim();
    const title = shared.title.trim() || shared.files[0]?.name || (link ? new URL(safeUrl(link) ?? 'https://link').hostname.replace(/^www\./, '') : note.slice(0, 60));
    if (!title && !link && !shared.files.length) return;
    const files = shared.files.filter((f) => { const p = fileProblem(f); if (p) toast(p, 'error'); return !p; });
    const category = suggest({ title, url: link, note, files: files.map((f) => f.name) });
    void act.addItem({ title: title || 'Shared item', url: link, note, price: '', category }, files).then((id) => {
      setOpenId(id);
      toast(category ? `Saved ✓ · filed under ${category} (tap the card to change)` : 'Saved ✓');
      const imgs = files.filter(canScan);
      if (imgs.length) void act.scanItem({ id, title: title || 'Shared item', price: null, category, store: null }, imgs);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const matches = (i: SavedItem) => {
    if (!(cat === 'all' || (cat === 'none' ? !i.category : i.category === cat))) return false;
    if (size && !i.sizes?.includes(size)) return false;
    if (type && i.product_type !== type) return false;
    if (pmin !== '' && (i.price === null || i.price < Number(pmin))) return false;
    if (pmax !== '' && (i.price === null || i.price > Number(pmax))) return false;
    return matchesQuery(i, data.files.filter((f) => f.saved_id === i.id).map((f) => f.name), q);
  };
  const allSizes = [...new Set(data.items.flatMap((i) => i.sizes ?? []))];
  const types = new Map<string, number>();
  data.items.forEach((i) => { if (i.product_type) types.set(i.product_type, (types.get(i.product_type) ?? 0) + 1); });
  const filtersOn = [size, type, pmin, pmax].filter((v) => v !== null && v !== '').length;
  const clearAll = () => { setQ(''); setCat('all'); setSize(null); setType(null); setPmin(''); setPmax(''); };
  const active = data.items.filter((i) => !i.bought && matches(i)).sort(byCreated);
  const bought = data.items.filter((i) => i.bought && matches(i)).sort(byCreated);
  const counts = new Map<string, number>();
  data.items.forEach((i) => { if (i.category) counts.set(i.category, (counts.get(i.category) ?? 0) + 1); });
  const uncategorised = data.items.filter((i) => !i.category).length;
  const card = (i: SavedItem) => (
    <SavedCard key={i.id} item={i} files={data.files.filter((f) => f.saved_id === i.id)} defaultOpen={i.id === openId} />
  );

  return (
    <div>
      {adding
        ? <AddSaved onClose={() => setAdding(false)} />
        : <button className="btn primary block" style={{ marginTop: 0 }} onClick={() => setAdding(true)}>+ Save something</button>}
      {data.items.length > 0 && (
        <input className="search-box" type="search" placeholder="Search: drop shoulder tee, shoes, daraz…" value={q} onChange={(e) => setQ(e.target.value)} />
      )}
      {data.items.length > 0 && (
        <div className="chips cat-filter">
          <button className={`chip ${cat === 'all' ? 'on' : ''}`} onClick={() => setCat('all')}>All {data.items.length}</button>
          {[...counts.entries()].sort().map(([name, n]) => (
            <button key={name} className={`chip ${cat === name ? 'on' : ''}`} onClick={() => setCat(name)}>{name} {n}</button>
          ))}
          {uncategorised > 0 && <button className={`chip ${cat === 'none' ? 'on' : ''}`} onClick={() => setCat('none')}>No category {uncategorised}</button>}
        </div>
      )}
      {data.items.length > 0 && (
        <details className="more-filters" open={filtersOn > 0}>
          <summary>Size, type, price{filtersOn ? ` · ${filtersOn} on` : ''}</summary>
          {allSizes.length > 0 && (
            <div className="chips">
              <span className="label">Size</span>
              {allSizes.map((z) => <button key={z} className={`chip ${size === z ? 'on' : ''}`} onClick={() => setSize(size === z ? null : z)}>{z}</button>)}
            </div>
          )}
          {types.size > 0 && (
            <div className="chips">
              <span className="label">Type</span>
              {[...types.entries()].sort().map(([t, n]) => <button key={t} className={`chip ${type === t ? 'on' : ''}`} onClick={() => setType(type === t ? null : t)}>{t} {n}</button>)}
            </div>
          )}
          <div className="price-range">
            <span className="label">Price</span>
            <input type="number" inputMode="decimal" min="0" placeholder="Min" value={pmin} onChange={(e) => setPmin(e.target.value)} />
            <span>to</span>
            <input type="number" inputMode="decimal" min="0" placeholder="Max" value={pmax} onChange={(e) => setPmax(e.target.value)} />
          </div>
        </details>
      )}
      {(q || filtersOn > 0 || cat !== 'all') && <button className="link-btn" onClick={clearAll}>Clear search and filters</button>}
      {!data.items.length && !adding && <p className="empty">Save links, screenshots, documents and things to buy.</p>}
      {data.items.length > 0 && !active.length && !bought.length && <p className="empty">Nothing matches.</p>}
      <div className="cards" style={{ marginTop: 14 }}>{active.map(card)}</div>
      {bought.length > 0 && (
        <>
          <button className="link-btn section-toggle" onClick={() => setShowBought(!showBought)}>
            {showBought ? 'Hide' : 'Show'} bought ({bought.length})
          </button>
          {showBought && <div className="cards">{bought.map(card)}</div>}
        </>
      )}
    </div>
  );
}

function CategorySelect({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const names = useCategoryNames(value);
  return (
    <select
      aria-label="Category"
      value={value ?? ''}
      onChange={(e) => {
        if (e.target.value !== '__new') return onChange(e.target.value || null);
        const name = prompt('New category name')?.trim();
        if (name) onChange(name.slice(0, 30));
      }}
    >
      <option value="">No category</option>
      {names.map((c) => <option key={c} value={c}>{c}</option>)}
      <option value="__new">+ New category…</option>
    </select>
  );
}

function FilePicker({ files, onChange }: { files: File[]; onChange: (f: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const pick = (list: FileList | null) => {
    if (!list) return;
    const ok: File[] = [];
    [...list].forEach((f) => { const p = fileProblem(f); if (p) toast(p, 'error'); else ok.push(f); });
    if (ok.length) onChange([...files, ...ok]);
    if (input.current) input.current.value = '';
  };
  return (
    <div className="field">
      <span className="label">Files · PDF, Word, Excel, images · max 10 MB each</span>
      <input ref={input} type="file" multiple accept={ACCEPT} onChange={(e) => pick(e.target.files)} />
      {files.map((f, i) => (
        <div key={i} className="file-row">
          <span>📎 {f.name}{size(f.size)}</span>
          <button className="link-btn" onClick={() => onChange(files.filter((_, j) => j !== i))}>Remove</button>
        </div>
      ))}
    </div>
  );
}

function AddSaved({ onClose }: { onClose: () => void }) {
  const act = useJournalActions();
  const { suggest } = useSuggester();
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [note, setNote] = useState('');
  const [price, setPrice] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [category, setCategory] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const ready = title.trim() || url.trim() || files.length;
  const suggestion = suggest({ title, url, note, files: files.map((f) => f.name) });

  const save = async () => {
    setBusy(true);
    const t = title.trim() || (files[0]?.name ?? url.trim());
    const id = await act.addItem({ title: t, url, note, price, category }, files);
    setBusy(false);
    toast('Saved');
    onClose();
    const imgs = files.filter(canScan);
    if (imgs.length) {
      toast('Reading screenshot…');
      const p = price.trim() === '' ? null : Number(price);
      void act.scanItem({ id, title: t, price: p !== null && Number.isFinite(p) ? p : null, category, store: null }, imgs);
    }
  };

  return (
    <div className="card saved-form">
      <input className="big-input" placeholder="Title (what is it?)" value={title} onChange={(e) => setTitle(e.target.value)} />
      <input type="url" inputMode="url" placeholder="Link (optional)" value={url} onChange={(e) => setUrl(e.target.value)} />
      <input type="number" inputMode="decimal" min="0" placeholder="Price (optional)" value={price} onChange={(e) => setPrice(e.target.value)} />
      <textarea rows={2} placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="field">
        <span className="label">Category</span>
        <CategorySelect value={category} onChange={setCategory} />
        {suggestion && category !== suggestion && (
          <button type="button" className="pill suggest" onClick={() => setCategory(suggestion)}>Suggested: {suggestion} · tap to use</button>
        )}
      </div>
      <FilePicker files={files} onChange={setFiles} />
      <div className="row-actions" style={{ marginTop: 4 }}>
        <button className="btn ghost" onClick={onClose} disabled={busy}>Cancel</button>
        <button className="btn primary" onClick={save} disabled={!ready || busy}>{busy ? 'Saving…' : 'Save'}</button>
      </div>
    </div>
  );
}

function SavedCard({ item, files, defaultOpen }: { item: SavedItem; files: SavedFile[]; defaultOpen?: boolean }) {
  const act = useJournalActions();
  const toast = useToast();
  const { suggest } = useSuggester();
  const [open, setOpen] = useState(!!defaultOpen);
  const adder = useRef<HTMLInputElement>(null);
  const link = safeUrl(item.url);
  const [scanning, setScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState('');
  const imageFile = files.find((f) => canScan({ name: f.name, type: f.mime ?? '' }));
  const rescan = async () => {
    setScanning(true);
    try {
      const blobs = await Promise.all(files.filter((f) => canScan({ name: f.name, type: f.mime ?? '' })).slice(0, 3).map(act.fileBlob));
      await act.scanItem(item, blobs, setScanStatus);
    } catch (e) {
      toast(`Couldn't open the screenshot: ${(e as Error).message}`, 'error');
    }
    setScanning(false);
  };
  const suggestion = item.category ? null : suggest({ title: item.title, url: item.url, note: item.note, files: files.map((f) => f.name) });

  const onAddFiles = (list: FileList | null) => {
    if (!list) return;
    const ok: File[] = [];
    [...list].forEach((f) => { const p = fileProblem(f); if (p) toast(p, 'error'); else ok.push(f); });
    if (ok.length) act.addFiles(item.id, ok);
    if (adder.current) adder.current.value = '';
  };

  return (
    <div className={`card saved-card ${item.bought ? 'is-done' : ''}`}>
      <div className="saved-top">
        <button
          className={`check ${item.bought ? 'checked' : ''}`}
          aria-label={item.bought ? 'Mark not bought' : 'Mark bought'}
          onClick={() => act.setBought(item.id, !item.bought)}
        >{item.bought ? '✓' : ''}</button>
        <button className="saved-main" onClick={() => setOpen(!open)}>
          <span className="card-title">{item.title}</span>
          <span className="stamp">{formatStamp(item.created_at)}</span>
          <span className="card-meta">
            {item.category && <span className="cat-badge">{item.category}</span>}
            {item.product_type && <span>{item.product_type}</span>}
            {item.sizes?.length ? <span>{item.sizes.join(' / ')}</span> : null}
            {item.store && <span>@ {item.store}</span>}
            {item.price !== null && <span>{money(item.price)}</span>}
            {files.length > 0 && <span>📎 {files.length}</span>}
            {link && <span>🔗 {new URL(link).hostname.replace(/^www\./, '')}</span>}
          </span>
        </button>
      </div>
      {suggestion && (
        <button className="pill suggest" style={{ marginLeft: 46, marginTop: 8 }} onClick={() => act.updateItem(item.id, { category: suggestion })}>
          Category: {suggestion}? tap to confirm
        </button>
      )}
      {item.note && !open && <p className="saved-note">{item.note}</p>}
      {open && (
        <div className="saved-edit">
          <BlurInput value={item.title} required onSave={(title) => act.updateItem(item.id, { title })} />
          <CategorySelect value={item.category} onChange={(category) => act.updateItem(item.id, { category })} />
          <BlurInput value={item.url ?? ''} placeholder="Link" onSave={(url) => act.updateItem(item.id, { url: url || null })} />
          <BlurInput
            value={item.price === null ? '' : String(item.price)}
            placeholder="Price"
            onSave={(p) => { const n = Number(p); act.updateItem(item.id, { price: p && Number.isFinite(n) ? n : null }); }}
          />
          <BlurInput value={item.product_type ?? ''} placeholder="Product type (e.g. Drop shoulder tee)" onSave={(v) => act.updateItem(item.id, { product_type: v || null })} />
          <BlurInput value={(item.sizes ?? []).join(', ')} placeholder="Sizes (e.g. M, L, XL)" onSave={(v) => act.updateItem(item.id, { sizes: v ? v.split(/[,\s/]+/).filter(Boolean).map((x) => x.toUpperCase()) : null })} />
          <BlurInput value={item.store ?? ''} placeholder="Store" onSave={(v) => act.updateItem(item.id, { store: v || null })} />
          <BlurInput multiline value={item.note ?? ''} placeholder="Note" onSave={(note) => act.updateItem(item.id, { note: note || null })} />
          {link && <a className="btn" href={link} target="_blank" rel="noopener noreferrer">Open link ↗</a>}
          {files.map((f) => (
            <div key={f.id} className="file-row">
              <button className="link-btn" onClick={() => act.openFile(f)}>📎 {f.name}{size(f.size)}</button>
              <button className="link-btn" onClick={() => { if (confirm(`Remove ${f.name}?`)) act.removeFile(f); }}>Remove</button>
            </div>
          ))}
          {imageFile && (
            <button className="btn" disabled={scanning} onClick={rescan}>
              {scanning ? (scanStatus || 'Reading…') : item.ocr_text ? '↻ Scan screenshot again' : '🔍 Scan screenshot for details'}
            </button>
          )}
          {item.ocr_text && <details><summary className="hint">Text read from screenshot</summary><p className="saved-note" style={{ marginLeft: 0 }}>{item.ocr_text}</p></details>}
          <input ref={adder} type="file" multiple accept={ACCEPT} onChange={(e) => onAddFiles(e.target.files)} />
          <div className="row-actions tight">
            <button
              className="btn danger icon-label"
              onClick={() => { if (confirm('Delete this saved item and its files?')) act.deleteItem(item.id, files); }}
            ><BinIcon size={16} /> Delete</button>
          </div>
        </div>
      )}
    </div>
  );
}
