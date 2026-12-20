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
import { formatDay } from '../lib/dates';
import { hasShared, takeShared } from '../lib/share';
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
  data.entries.forEach((e) => days.set(e.entry_date, [...(days.get(e.entry_date) ?? []), e]));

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
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const matches = (i: SavedItem) => cat === 'all' || (cat === 'none' ? !i.category : i.category === cat);
  const active = data.items.filter((i) => !i.bought && matches(i));
  const bought = data.items.filter((i) => i.bought && matches(i));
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
        <div className="chips cat-filter">
          <button className={`chip ${cat === 'all' ? 'on' : ''}`} onClick={() => setCat('all')}>All {data.items.length}</button>
          {[...counts.entries()].sort().map(([name, n]) => (
            <button key={name} className={`chip ${cat === name ? 'on' : ''}`} onClick={() => setCat(name)}>{name} {n}</button>
          ))}
          {uncategorised > 0 && <button className={`chip ${cat === 'none' ? 'on' : ''}`} onClick={() => setCat('none')}>No category {uncategorised}</button>}
        </div>
      )}
      {!data.items.length && !adding && <p className="empty">Save links, screenshots, documents and things to buy.</p>}
      {data.items.length > 0 && !active.length && !bought.length && <p className="empty">Nothing in this category.</p>}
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
    await act.addItem({ title: t, url, note, price, category }, files);
    setBusy(false);
    toast('Saved');
    onClose();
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
          <span className="card-meta">
            {item.category && <span className="cat-badge">{item.category}</span>}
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
          <BlurInput multiline value={item.note ?? ''} placeholder="Note" onSave={(note) => act.updateItem(item.id, { note: note || null })} />
          {link && <a className="btn" href={link} target="_blank" rel="noopener noreferrer">Open link ↗</a>}
          {files.map((f) => (
            <div key={f.id} className="file-row">
              <button className="link-btn" onClick={() => act.openFile(f)}>📎 {f.name}{size(f.size)}</button>
              <button className="link-btn" onClick={() => { if (confirm(`Remove ${f.name}?`)) act.removeFile(f); }}>Remove</button>
            </div>
          ))}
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
