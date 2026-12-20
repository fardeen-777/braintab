import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/** Text input that saves when you leave it (or press Enter on single-line). */
export function BlurInput({
  value, onSave, placeholder, className, multiline, required,
}: {
  value: string; onSave: (v: string) => void; placeholder?: string; className?: string; multiline?: boolean; required?: boolean;
}) {
  const [v, setV] = useState(value);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => setV(value), [value]);
  // Grow with the text so long titles and notes are never cut off.
  useLayoutEffect(() => {
    const el = ref.current;
    if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px`; }
  }, [v]);
  const commit = () => {
    const t = v.trim();
    if (required && !t) { setV(value); return; }
    if (t !== value.trim()) onSave(t);
  };
  return (
    <textarea
      ref={ref}
      className={className}
      value={v}
      placeholder={placeholder}
      rows={multiline ? 3 : 1}
      onChange={(e) => setV(multiline ? e.target.value : e.target.value.replace(/\n/g, ' '))}
      onBlur={commit}
      onKeyDown={(e) => {
        if (!multiline && e.key === 'Enter') { e.preventDefault(); (e.target as HTMLTextAreaElement).blur(); }
      }}
    />
  );
}

export function DateField({
  label, value, onChange, quick,
}: {
  label: string; value: string | null; onChange: (v: string | null) => void; quick?: { label: string; value: string }[];
}) {
  return (
    <div className="field">
      <span className="label">{label}</span>
      <div className="date-row">
        <input type="date" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)} />
        {quick?.map((q) => (
          <button key={q.label} type="button" className={`pill ${value === q.value ? 'on' : ''}`} onClick={() => onChange(q.value)}>{q.label}</button>
        ))}
        {value && <button type="button" className="pill" onClick={() => onChange(null)}>Clear</button>}
      </div>
    </div>
  );
}

export function Segmented<T extends string>({
  options, value, onChange,
}: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="segmented small">
      {options.map((o) => (
        <button key={o.value} type="button" className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

/** Time picker with every 5 minutes: hour, minute and AM/PM dropdowns. value/onChange use 'HH:MM'. */
export function TimeField({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const [h24, m] = value ? value.split(':').map(Number) : [NaN, NaN];
  const has = value !== null && !Number.isNaN(h24);
  const pm = has && h24 >= 12;
  const h12 = has ? (h24 % 12 === 0 ? 12 : h24 % 12) : '';
  const minutes = Array.from({ length: 12 }, (_, i) => i * 5);
  if (has && !minutes.includes(m)) minutes.push(m); // keep an older odd minute (e.g. 10:07) visible
  minutes.sort((a, b) => a - b);
  const emit = (hh: number, mm: number, isPm: boolean) => {
    const h = (hh % 12) + (isPm ? 12 : 0);
    onChange(`${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`);
  };
  return (
    <div className="time-field">
      <select aria-label="Hour" value={h12} onChange={(e) => e.target.value ? emit(Number(e.target.value), has ? m : 0, pm) : onChange(null)}>
        <option value="">--</option>
        {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => <option key={h} value={h}>{h}</option>)}
      </select>
      <span>:</span>
      <select aria-label="Minute" value={has ? m : ''} disabled={!has} onChange={(e) => emit(h12 as number, Number(e.target.value), pm)}>
        {minutes.map((mm) => <option key={mm} value={mm}>{String(mm).padStart(2, '0')}</option>)}
      </select>
      <select aria-label="AM or PM" value={pm ? 'pm' : 'am'} disabled={!has} onChange={(e) => emit(h12 as number, m, e.target.value === 'pm')}>
        <option value="am">AM</option>
        <option value="pm">PM</option>
      </select>
    </div>
  );
}

/** Small pop-up to rename something fast. */
export function RenameSheet({ title, onSave, onClose }: { title: string; onSave: (t: string) => void; onClose: () => void }) {
  const [v, setV] = useState(title);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); input.current?.select(); }, []);
  const save = () => { const t = v.trim(); if (t) { if (t !== title) onSave(t); onClose(); } };
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Rename">
        <div className="sheet-title">Edit name</div>
        <input ref={input} className="big-input" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} enterKeyHint="done" />
        <div className="row-actions">
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" onClick={save} disabled={!v.trim()}>Save</button>
        </div>
      </div>
    </div>
  );
}
